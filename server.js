// server.js
const express = require('express');
const path = require('path');
const quais = require('quais');

const {
    RPC_URL,
    SESSION_TIMEOUT_MINUTES,
    SESSION_TIMEOUT_MS,
    TX_WAIT_TIMEOUT_MS
} = require('./core/config');
const { decryptSeedPhrase } = require('./core/crypto');
const {
    ensureDataDir,
    clearWalletEnvVars,
    getWalletType,
    loadWalletEnv
} = require('./core/storage');
const { verifyDerivedPassphrase } = require('./core/quai');
const {
    deriveQiWallet,
    hasCompanionQiWallet,
    decryptCompanionQiSeed,
    saveQiPublicCacheEntry
} = require('./core/qi');
const { stopAllActiveIntervalJobs } = require('./core/qi-intervals');
const { hasLedgerQiLinked } = require('./core/ledger-qi');
const { registerWalletRoutes } = require('./routes/wallet');
const { registerHardwareRoutes } = require('./routes/hardware');
const { registerQiRoutes } = require('./routes/qi');

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function isAllowedLocalOrigin(req) {
    const secFetchSite = String(req.headers?.['sec-fetch-site'] || '').toLowerCase();
    if (secFetchSite === 'cross-site') {
        return false;
    }

    const hostHeader = String(req.headers?.host || '');
    const hostPortMatch = hostHeader.match(/:(\d+)$/);
    const hostPort = hostPortMatch ? hostPortMatch[1] : null;

    const checkUrl = (rawUrl) => {
        let parsed;
        try {
            parsed = new URL(rawUrl);
        } catch (_) {
            return false;
        }
        const hostname = parsed.hostname.toLowerCase();
        if (!LOCAL_HOSTS.has(hostname)) {
            return false;
        }
        if (parsed.port && hostPort && parsed.port !== hostPort) {
            return false;
        }
        return true;
    };

    const origin = req.headers?.origin;
    if (origin !== undefined) {
        return checkUrl(String(origin));
    }
    const referer = req.headers?.referer;
    if (referer !== undefined) {
        return checkUrl(String(referer));
    }
    // Non-browser local callers (CLI / curl / Node fetch tests) send no Origin/Referer
    return true;
}

function createServerApp({ autoInitEnv = true, startAutoSweep = false } = {}) {
    const app = express();

    let sessionCache = {
        decryptedPhrase: null,
        bip39Passphrase: null,
        companionQiPhrase: null,
        companionQiBip39: '',
        qiWallets: {},
        unlockedAt: null,
        lastActivityAt: null
    };

    function getSession() {
        return sessionCache;
    }

    function setSession(nextSession) {
        sessionCache = nextSession;
    }

    function clearSession() {
        stopAllActiveIntervalJobs();
        sessionCache = {
            decryptedPhrase: null,
            bip39Passphrase: null,
            companionQiPhrase: null,
            companionQiBip39: '',
            qiWallets: {},
            unlockedAt: null,
            lastActivityAt: null
        };
    }

    function enforceSessionTimeout() {
        const hasSecret = sessionCache.decryptedPhrase !== null || sessionCache.companionQiPhrase !== null;
        if (hasSecret && sessionCache.lastActivityAt !== null) {
            if (Date.now() - sessionCache.lastActivityAt > SESSION_TIMEOUT_MS) {
                clearSession();
                return true;
            }
        }
        return false;
    }

    function touchSession() {
        if (sessionCache.decryptedPhrase !== null || sessionCache.companionQiPhrase !== null) {
            sessionCache.lastActivityAt = Date.now();
        }
    }

    function getSessionRemainingSeconds() {
        enforceSessionTimeout();
        const hasSecret = sessionCache.decryptedPhrase !== null || sessionCache.companionQiPhrase !== null;
        if (!hasSecret || sessionCache.lastActivityAt === null) {
            return 0;
        }
        const elapsed = Date.now() - sessionCache.lastActivityAt;
        return Math.max(0, Math.ceil((SESSION_TIMEOUT_MS - elapsed) / 1000));
    }

    const AUTH_WINDOW_MS = 5 * 60 * 1000;
    const AUTH_MAX_FAILURES = 5;
    const authAttemptsByIp = new Map();

    function getClientIp(req) {
        return req.ip || req.socket?.remoteAddress || 'unknown';
    }

    function checkAuthRateLimit(req, res) {
        const ip = getClientIp(req);
        const now = Date.now();
        const record = authAttemptsByIp.get(ip);
        if (!record) return true;

        const recent = record.filter(ts => now - ts < AUTH_WINDOW_MS);
        if (recent.length === 0) {
            authAttemptsByIp.delete(ip);
            return true;
        }

        authAttemptsByIp.set(ip, recent);
        if (recent.length >= AUTH_MAX_FAILURES) {
            const retryAfterSec = Math.max(1, Math.ceil((AUTH_WINDOW_MS - (now - recent[0])) / 1000));
            res.set('Retry-After', String(retryAfterSec));
            res.status(429).json({
                error: `Too many failed attempts. Try again in ${retryAfterSec}s / Muitas tentativas incorretas. Tente novamente em ${retryAfterSec}s.`,
                retryAfterSeconds: retryAfterSec
            });
            return false;
        }
        return true;
    }

    function recordAuthFailure(req) {
        const ip = getClientIp(req);
        const now = Date.now();
        const recent = (authAttemptsByIp.get(ip) || []).filter(ts => now - ts < AUTH_WINDOW_MS);
        recent.push(now);
        authAttemptsByIp.set(ip, recent);
    }

    function resetAuthFailures(req) {
        authAttemptsByIp.delete(getClientIp(req));
    }

    function requireConfiguredWallet(res) {
        const isConfigured = loadWalletEnv(clearSession);
        if (!isConfigured) {
            clearSession();
            res.status(400).json({
                error: 'Wallet not configured / Carteira não configurada.',
                configured: false
            });
            return false;
        }
        return true;
    }

    function resolveSeedFromSessionOrPassword(req, res, password, {
        lockedMsg = 'Wallet is locked. Password required / Carteira bloqueada. Digite a senha.'
    } = {}) {
        if (sessionCache.decryptedPhrase) {
            touchSession();
            return sessionCache.decryptedPhrase;
        }
        if (!checkAuthRateLimit(req, res)) return null;
        if (!password) {
            res.status(401).json({ error: lockedMsg, requiresUnlock: true });
            return null;
        }
        try {
            const decrypted = decryptSeedPhrase(password, process.env);
            resetAuthFailures(req);
            const now = Date.now();
            sessionCache.decryptedPhrase = decrypted;
            sessionCache.unlockedAt = now;
            sessionCache.lastActivityAt = now;
            return decrypted;
        } catch (_) {
            recordAuthFailure(req);
            res.status(401).json({ error: 'Incorrect password / Senha incorreta.' });
            return null;
        }
    }

    function getActiveQiMode() {
        const type = getWalletType(process.env);
        if (type === 'software') return 'software';
        if (type === 'ledger' && hasLedgerQiLinked()) return 'ledger-qi';
        if (hasCompanionQiWallet()) return 'companion';
        return 'hardware-no-qi';
    }

    async function resolveQiWalletForRequest(req, res, { slot = 'main', password, bip39Passphrase } = {}) {
        const mode = getActiveQiMode();
        if (mode === 'hardware-no-qi') {
            res.status(400).json({
                error: 'Hardware wallets (Ledger/OneKey) do not support native Qi UTXO signing. Create or import a Companion Qi Wallet in the Qi tab / Carteiras físicas (Ledger/OneKey) não suportam assinatura nativa Qi UTXO. Crie ou importe uma Carteira Qi Complementar na aba Qi.'
            });
            return null;
        }

        const effectiveSlot = mode === 'companion' ? 'companion' : (slot === 'derived' ? 'derived' : 'main');
        const { createProvider } = require('./core/quai');
        const rpc = createProvider();

        if (mode === 'companion') {
            let phrase = sessionCache.companionQiPhrase;
            let usedBip39 = sessionCache.companionQiBip39 || '';
            if (!phrase) {
                if (!password) {
                    res.status(401).json({ error: 'Companion Qi wallet is locked / Carteira Qi complementar bloqueada.', requiresQiUnlock: true });
                    return null;
                }
                if (!checkAuthRateLimit(req, res)) return null;
                try {
                    phrase = decryptCompanionQiSeed(password);
                    resetAuthFailures(req);
                    sessionCache.companionQiPhrase = phrase;
                    sessionCache.companionQiBip39 = bip39Passphrase || '';
                    usedBip39 = sessionCache.companionQiBip39;
                    sessionCache.lastActivityAt = Date.now();
                } catch (_) {
                    recordAuthFailure(req);
                    res.status(401).json({ error: 'Incorrect Companion Qi wallet password / Senha da carteira Qi complementar incorreta.' });
                    return null;
                }
            } else {
                touchSession();
            }

            if (!sessionCache.qiWallets.companion) {
                const derived = await deriveQiWallet(phrase, usedBip39, rpc);
                sessionCache.qiWallets.companion = derived.qiWallet;
            } else {
                sessionCache.qiWallets.companion.connect(rpc);
            }
            return { mode, slot: 'companion', qiWallet: sessionCache.qiWallets.companion, isCompanion: true };
        }

        let phrase = sessionCache.decryptedPhrase;
        if (!phrase) {
            if (!password) {
                res.status(401).json({ error: 'Wallet is locked / Carteira bloqueada.', requiresUnlock: true });
                return null;
            }
            if (!checkAuthRateLimit(req, res)) return null;
            try {
                phrase = decryptSeedPhrase(password, process.env);
                resetAuthFailures(req);
                sessionCache.decryptedPhrase = phrase;
                sessionCache.unlockedAt = Date.now();
                sessionCache.lastActivityAt = Date.now();
            } catch (_) {
                recordAuthFailure(req);
                res.status(401).json({ error: 'Incorrect wallet password / Senha da carteira incorreta.' });
                return null;
            }
        } else {
            touchSession();
        }

        let usedBip39 = '';
        if (effectiveSlot === 'derived') {
            if (bip39Passphrase !== undefined && bip39Passphrase !== null) {
                usedBip39 = String(bip39Passphrase);
            } else if (sessionCache.bip39Passphrase !== null) {
                usedBip39 = sessionCache.bip39Passphrase;
            } else {
                res.status(401).json({ error: 'BIP-39 Passphrase required for derived Qi wallet / Passphrase BIP-39 necessária.', requiresBip39: true });
                return null;
            }
            const check = await verifyDerivedPassphrase(phrase, usedBip39, process.env.DERIVED_ADDRESS);
            if (!check.valid) {
                res.status(401).json({ error: 'Incorrect BIP-39 Passphrase / Passphrase BIP-39 incorreta.', requiresBip39: true });
                return null;
            }
            sessionCache.bip39Passphrase = usedBip39;
        }

        if (!sessionCache.qiWallets[effectiveSlot]) {
            const derived = await deriveQiWallet(phrase, usedBip39, rpc);
            sessionCache.qiWallets[effectiveSlot] = derived.qiWallet;
            saveQiPublicCacheEntry(effectiveSlot, {
                paymentCode: derived.paymentCode,
                receiveAddress: derived.receiveAddress
            });
        } else {
            sessionCache.qiWallets[effectiveSlot].connect(rpc);
        }

        return { mode, slot: effectiveSlot, qiWallet: sessionCache.qiWallets[effectiveSlot], isCompanion: false, phrase, usedBip39 };
    }

    if (autoInitEnv) {
        ensureDataDir();
        clearWalletEnvVars();
        clearSession();
        loadWalletEnv(clearSession);
    }

    if (startAutoSweep) {
        setInterval(enforceSessionTimeout, 30 * 1000).unref();
    }

    app.use(express.json({ limit: '100kb' }));

    app.use('/api', (req, res, next) => {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');

        if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
            if (!isAllowedLocalOrigin(req)) {
                return res.status(403).json({
                    error: 'Cross-origin request blocked by local CSRF policy / Requisição cross-site bloqueada por segurança CSRF.'
                });
            }
        }
        enforceSessionTimeout();
        next();
    });

    app.get('/qrcode.js', (req, res) => {
        res.sendFile(path.join(__dirname, 'core', 'qrcode.js'));
    });
    app.get('/onekey-protocol.js', (req, res) => {
        res.sendFile(path.join(__dirname, 'core', 'onekey-protocol.js'));
    });
    app.get('/ledger-protocol.js', (req, res) => {
        res.sendFile(path.join(__dirname, 'core', 'ledger-protocol.js'));
    });

    app.use(express.static(path.join(__dirname, 'public')));

    const ctx = {
        TX_WAIT_TIMEOUT_MS,
        getWalletType,
        getSession,
        setSession,
        clearSession,
        enforceSessionTimeout,
        touchSession,
        getSessionRemainingSeconds,
        checkAuthRateLimit,
        recordAuthFailure,
        resetAuthFailures,
        requireConfiguredWallet,
        resolveSeedFromSessionOrPassword,
        getActiveQiMode,
        resolveQiWalletForRequest
    };

    registerWalletRoutes(app, ctx);
    registerHardwareRoutes(app, ctx);
    registerQiRoutes(app, ctx);

    app.use((req, res) => {
        res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });

    return app;
}

const app = createServerApp({
    autoInitEnv: true,
    startAutoSweep: require.main === module
});

if (require.main === module) {
    app.listen(PORT, HOST, () => {
        console.log(`=========================================`);
        console.log(`  QUAI NETWORK WEB WALLET IS RUNNING!    `);
        console.log(`  Access URL: http://localhost:${PORT}   `);
        console.log(`  Bind Host: ${HOST} | Auto-lock: ${SESSION_TIMEOUT_MINUTES}m`);
        console.log(`  Network: Quai Cyprus-1 (RPC: ${RPC_URL})`);
        console.log(`=========================================`);
    });
}

module.exports = { app, createServerApp, isAllowedLocalOrigin };
