// routes/wallet.js
// Core Software Wallet & Shared Status / Balance / Fee / History / Send Routes
const crypto = require('crypto');
const quais = require('quais');
const {
    RPC_URL,
    EXPLORER_URL,
    SESSION_TIMEOUT_MINUTES
} = require('../core/config');
const {
    MIN_PASSWORD_LENGTH,
    validatePasswordStrength,
    encryptSeedPhrase,
    decryptSeedPhrase
} = require('../core/crypto');
const {
    isHardwareWallet,
    isLedgerWallet,
    isOneKeyVaultWallet,
    getHardwareMetadata,
    loadWalletEnv,
    saveWalletEnv,
    removeWalletEnv
} = require('../core/storage');
const {
    QUAI_CHAIN_ID,
    formatQuaiExact,
    createProvider,
    isInsufficientFundsError,
    deriveAddresses,
    verifyDerivedPassphrase,
    getBalances,
    estimateTransferFee,
    fetchTransactions,
    fetchQuaiPrice,
    waitWithTimeout,
    getExplorerTxUrl
} = require('../core/quai');
const {
    deriveQiWallet,
    loadQiPublicCache,
    saveQiPublicCacheEntry
} = require('../core/qi');

function registerWalletRoutes(app, ctx) {
    // 1. Wallet Status
    app.get('/api/status', (req, res) => {
        const isConfigured = loadWalletEnv(ctx.clearSession);
        const sessionExpired = ctx.enforceSessionTimeout();
        const walletType = isConfigured ? ctx.getWalletType(process.env) : null;
        const isOneKey = walletType === 'onekey';
        const isLedger = walletType === 'ledger';
        const isVault = walletType === 'onekey-vault';
        const isHardware = isOneKey || isLedger;
        const session = ctx.getSession();
        const isUnlocked = isConfigured && !isHardware && session.decryptedPhrase !== null;

        res.json({
            configured: isConfigured,
            walletType,
            isHardware,
            isLedger,
            isVault,
            hardware: isConfigured && (isHardware || isVault) ? getHardwareMetadata(process.env) : null,
            isUnlocked,
            sessionExpired,
            sessionTimeoutMinutes: SESSION_TIMEOUT_MINUTES,
            sessionRemainingSeconds: isUnlocked ? ctx.getSessionRemainingSeconds() : 0,
            mainAddress: isConfigured ? (process.env.MAIN_ADDRESS || null) : null,
            derivedAddress: isConfigured ? (process.env.DERIVED_ADDRESS || process.env.VAULT_ADDRESS || null) : null,
            hasDerivedWallet: isConfigured && Boolean(process.env.DERIVED_ADDRESS || process.env.VAULT_ADDRESS),
            hasBip39InSession: isUnlocked && session.bip39Passphrase !== null,
            cipherAlgo: isConfigured ? (isLedger ? 'hardware-ledger' : (isOneKey ? 'hardware-onekey' : (process.env.CIPHER_ALGO || 'aes-256-cbc'))) : null,
            zone: 'Cyprus1',
            chainId: QUAI_CHAIN_ID,
            rpcUrl: RPC_URL,
            explorerUrl: EXPLORER_URL
        });
    });

    // 2. Setup (Create new or restore wallet) - Protected against overwriting existing wallet
    app.post('/api/setup', async (req, res) => {
        try {
            if (loadWalletEnv(ctx.clearSession)) {
                return res.status(409).json({
                    error: 'A wallet is already configured. Delete/reset the current wallet before creating or restoring a new one / Já existe uma carteira configurada. Exclua a carteira atual antes de criar ou restaurar outra.'
                });
            }

            const { action, wordCount = 12, seedPhrase: providedSeed, bip39Passphrase = '', password } = req.body || {};

            const pwdCheck = validatePasswordStrength(password);
            if (!pwdCheck.valid) {
                if (pwdCheck.code === 'TOO_SHORT') {
                    return res.status(400).json({
                        error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters / A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
                    });
                }
                return res.status(400).json({ error: 'Password is required / Senha é obrigatória.' });
            }

            let seedPhrase = '';
            if (action === 'create') {
                const entropyBytes = parseInt(wordCount, 10) === 24 ? 32 : 16;
                const mnemonic = quais.Mnemonic.fromEntropy(crypto.randomBytes(entropyBytes));
                seedPhrase = mnemonic.phrase;
            } else if (action === 'restore') {
                if (!providedSeed || providedSeed.trim().split(/\s+/).length < 12) {
                    return res.status(400).json({ error: 'Invalid seed phrase / Frase semente inválida (12 ou 24 palavras).' });
                }
                seedPhrase = providedSeed.trim().replace(/\s+/g, ' ');
            } else {
                return res.status(400).json({ error: 'Invalid action.' });
            }

            const { mainAddress, derivedAddress } = await deriveAddresses(seedPhrase, bip39Passphrase || '');
            const encrypted = encryptSeedPhrase(seedPhrase, password);

            saveWalletEnv({
                ...encrypted,
                mainAddress,
                derivedAddress
            });

            const now = Date.now();
            ctx.setSession({
                decryptedPhrase: seedPhrase,
                bip39Passphrase: bip39Passphrase || '',
                companionQiPhrase: null,
                companionQiBip39: '',
                qiWallets: {},
                unlockedAt: now,
                lastActivityAt: now
            });

            try {
                const mainQi = await deriveQiWallet(seedPhrase, '');
                ctx.getSession().qiWallets.main = mainQi.qiWallet;
                saveQiPublicCacheEntry('main', {
                    paymentCode: mainQi.paymentCode,
                    receiveAddress: mainQi.receiveAddress
                });
                if (bip39Passphrase) {
                    const derivedQi = await deriveQiWallet(seedPhrase, bip39Passphrase);
                    ctx.getSession().qiWallets.derived = derivedQi.qiWallet;
                    saveQiPublicCacheEntry('derived', {
                        paymentCode: derivedQi.paymentCode,
                        receiveAddress: derivedQi.receiveAddress
                    });
                }
            } catch (_) {
                // Non-fatal: Qi can be derived on-demand during sync
            }

            res.json({
                success: true,
                mainAddress,
                derivedAddress,
                seedPhrase: action === 'create' ? seedPhrase : undefined
            });
        } catch (err) {
            console.error('Setup error:', err);
            res.status(500).json({ error: err.message || 'Setup failed / Falha na configuração.' });
        }
    });

    // 3. Unlock Wallet (with rate limiting & optional BIP-39 validation)
    app.post('/api/unlock', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!ctx.checkAuthRateLimit(req, res)) return;

            const { password, bip39Passphrase } = req.body || {};
            if (!password) {
                return res.status(400).json({ error: 'Password is required / Senha é obrigatória.' });
            }

            let decrypted;
            try {
                decrypted = decryptSeedPhrase(password, process.env);
            } catch (_) {
                ctx.recordAuthFailure(req);
                return res.status(401).json({ error: 'Incorrect password or corrupted wallet file / Senha incorreta ou arquivo .env corrompido.' });
            }

            const session = ctx.getSession();
            if (bip39Passphrase !== undefined && bip39Passphrase !== '') {
                const check = await verifyDerivedPassphrase(decrypted, bip39Passphrase, process.env.DERIVED_ADDRESS);
                if (!check.valid) {
                    return res.status(400).json({
                        error: 'BIP-39 passphrase does not match the configured derived wallet / A senha BIP-39 (25ª palavra) não corresponde à carteira derivada configurada.'
                    });
                }
                session.bip39Passphrase = bip39Passphrase;
            }

            ctx.resetAuthFailures(req);
            const now = Date.now();
            session.decryptedPhrase = decrypted;
            session.unlockedAt = now;
            session.lastActivityAt = now;

            try {
                const cache = loadQiPublicCache();
                if (!cache.main?.paymentCode) {
                    const mainQi = await deriveQiWallet(decrypted, '');
                    session.qiWallets.main = mainQi.qiWallet;
                    saveQiPublicCacheEntry('main', {
                        paymentCode: mainQi.paymentCode,
                        receiveAddress: mainQi.receiveAddress
                    });
                }
                if (session.bip39Passphrase && !cache.derived?.paymentCode) {
                    const derivedQi = await deriveQiWallet(decrypted, session.bip39Passphrase);
                    session.qiWallets.derived = derivedQi.qiWallet;
                    saveQiPublicCacheEntry('derived', {
                        paymentCode: derivedQi.paymentCode,
                        receiveAddress: derivedQi.receiveAddress
                    });
                }
            } catch (_) {}

            res.json({
                success: true,
                isUnlocked: true,
                hasBip39InSession: session.bip39Passphrase !== null,
                sessionRemainingSeconds: ctx.getSessionRemainingSeconds()
            });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Unlock failed.' });
        }
    });

    // 4. Lock Wallet
    app.post('/api/lock', (req, res) => {
        ctx.clearSession();
        res.json({ success: true, isUnlocked: false });
    });

    // 5. Check Balances
    app.get('/api/balances', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const mainAddress = process.env.MAIN_ADDRESS;
            const derivedAddress = process.env.DERIVED_ADDRESS || null;

            const balances = await getBalances(mainAddress, derivedAddress);

            res.json({
                main: balances.main ? {
                    address: balances.main.address,
                    balanceQuai: balances.main.balanceQuai,
                    balanceWei: balances.main.balanceWei.toString()
                } : null,
                derived: balances.derived ? {
                    address: balances.derived.address,
                    balanceQuai: balances.derived.balanceQuai,
                    balanceWei: balances.derived.balanceWei.toString()
                } : null
            });
        } catch (err) {
            console.error('Balance check error:', err);
            res.status(500).json({ error: 'Failed to fetch balances from Quai Network: ' + err.message });
        }
    });

    // 5b. Live QUAI Market Price (USD / BRL / 24h change)
    app.get('/api/quai/price', async (req, res) => {
        try {
            const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
            const price = await fetchQuaiPrice({ bypassCache: refresh });
            res.json(price);
        } catch (err) {
            res.status(502).json({ error: 'Failed to fetch QUAI market price: ' + err.message });
        }
    });

    // 6. Estimate Gas Fee & Max Sendable Amount
    app.post('/api/estimate-fee', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { source = 'main', toAddress, amount, gasLimit: customGasLimit, data = '0x' } = req.body || {};

            const fromAddress = source === 'derived' ? (process.env.DERIVED_ADDRESS || process.env.VAULT_ADDRESS) : process.env.MAIN_ADDRESS;
            if (!fromAddress) {
                return res.status(400).json({ error: 'Source wallet address not found.', configured: false });
            }

            if (isOneKeyVaultWallet(process.env) && source === 'derived') {
                const rpc = createProvider();
                const [vaultBalanceWei, relayerBalanceWei] = await Promise.all([
                    rpc.getBalance(fromAddress),
                    rpc.getBalance(process.env.MAIN_ADDRESS)
                ]);
                const feeData = await estimateTransferFee({
                    from: process.env.MAIN_ADDRESS,
                    to: fromAddress,
                    valueWei: 0n,
                    balanceWei: relayerBalanceWei,
                    provider: rpc
                });
                const vaultGasLimit = 120000n;
                const vaultRelayFeeWei = (vaultGasLimit * feeData.gasPrice * 115n) / 100n;
                const vaultBalQuai = formatQuaiExact(vaultBalanceWei);
                return res.json({
                    source,
                    fromAddress,
                    balanceQuai: vaultBalQuai,
                    balanceWei: vaultBalanceWei.toString(),
                    gasLimit: vaultGasLimit.toString(),
                    gasPriceWei: feeData.gasPrice.toString(),
                    estimatedFeeQuai: formatQuaiExact(vaultRelayFeeWei),
                    estimatedFeeWei: vaultRelayFeeWei.toString(),
                    feePaidByRelayer: true,
                    relayerBalanceQuai: formatQuaiExact(relayerBalanceWei),
                    maxSendableQuai: vaultBalQuai,
                    maxSendableWei: vaultBalanceWei.toString()
                });
            }

            let valueWei = 0n;
            if (amount !== undefined && amount !== null && String(amount).trim() !== '') {
                try {
                    const normalized = String(amount).trim().replace(',', '.');
                    if (!isNaN(parseFloat(normalized)) && parseFloat(normalized) > 0) {
                        valueWei = quais.parseQuai(normalized);
                    }
                } catch (_) {
                    valueWei = 0n;
                }
            }

            let parsedGasLimit = null;
            if (customGasLimit !== undefined && customGasLimit !== null && String(customGasLimit).trim() !== '') {
                try {
                    const candidate = BigInt(customGasLimit);
                    if (candidate >= 21000n && candidate <= 10000000n) {
                        parsedGasLimit = candidate;
                    }
                } catch (_) {}
            }

            const fee = await estimateTransferFee({
                from: fromAddress,
                to: toAddress,
                valueWei,
                gasLimit: parsedGasLimit,
                data: typeof data === 'string' ? data : '0x'
            });

            res.json({
                source,
                fromAddress,
                balanceQuai: fee.balanceQuai,
                balanceWei: fee.balanceWei.toString(),
                gasLimit: fee.gasLimit.toString(),
                gasPriceWei: fee.gasPrice.toString(),
                estimatedFeeQuai: fee.estimatedFeeQuai,
                estimatedFeeWei: fee.estimatedFeeWei.toString(),
                maxSendableQuai: fee.maxSendableQuai,
                maxSendableWei: fee.maxSendableWei.toString()
            });
        } catch (err) {
            console.error('Fee estimate error:', err);
            res.status(500).json({ error: 'Failed to estimate network fee: ' + (err.shortMessage || err.message) });
        }
    });

    // 7. List Transactions (QuaiScan with v2 fallback & short TTL cache)
    app.get('/api/transactions', async (req, res) => {
        try {
            const { address, type = 'all', refresh } = req.query;
            if (!address) {
                return res.status(400).json({ error: 'Address parameter is required' });
            }

            const result = await fetchTransactions(address, type, 'desc', {
                bypassCache: refresh === '1' || refresh === 'true'
            });
            res.json({ transactions: result.transactions, source: result.source });
        } catch (err) {
            if (err.isApiError) {
                return res.json({ transactions: [], message: err.message });
            }
            const status = err.response?.status || err.statusCode;
            if (status >= 500 || err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
                return res.status(502).json({
                    error: `QuaiScan explorer temporarily unavailable (HTTP ${status || err.code || 'timeout'}). Please try again shortly.`
                });
            }
            res.status(500).json({ error: 'Error fetching transactions: ' + (err.message || 'Unknown error') });
        }
    });

    // 8. Send QUAI
    app.post('/api/send', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (isHardwareWallet(process.env)) {
                return res.status(400).json({
                    error: 'OneKey hardware wallet requires device signing (/api/onekey/prepare-tx). Note: Chain ID 9 is currently mapped to TUBQ on outdated OneKey Classic 1S firmware and awaits an official OneKey firmware update for Quai Network / Carteira física OneKey exige assinatura no dispositivo. Aviso: o Chain ID 9 ainda aparece como TUBQ no firmware atual da OneKey Classic 1S e aguarda atualização da OneKey para a Quai Network.',
                    walletType: 'onekey'
                });
            }

            const { source, toAddress, amount, password, bip39Passphrase } = req.body || {};

            if (isOneKeyVaultWallet(process.env) && source === 'derived') {
                return res.status(400).json({
                    error: 'Vault withdrawals must be signed on your OneKey Classic 1S via /api/vault/execute-transfer / Saques do Cofre OneKey precisam ser assinados na OneKey Classic 1S.',
                    walletType: 'onekey-vault'
                });
            }

            if (!toAddress || !quais.isAddress(toAddress)) {
                return res.status(400).json({ error: 'Invalid destination Quai address / Endereço Quai inválido.' });
            }

            const normalizedAmount = amount !== undefined && amount !== null ? String(amount).trim().replace(',', '.') : '';
            if (!normalizedAmount || isNaN(parseFloat(normalizedAmount)) || parseFloat(normalizedAmount) <= 0) {
                return res.status(400).json({ error: 'Invalid transfer amount / Valor de transferência inválido.' });
            }

            let amountToSendWei;
            try {
                amountToSendWei = quais.parseQuai(normalizedAmount);
            } catch (_) {
                return res.status(400).json({ error: 'Invalid transfer amount format / Formato de valor inválido.' });
            }
            if (amountToSendWei <= 0n) {
                return res.status(400).json({ error: 'Invalid transfer amount / Valor de transferência inválido.' });
            }

            const seedPhrase = ctx.resolveSeedFromSessionOrPassword(req, res, password);
            if (!seedPhrase) return;

            const session = ctx.getSession();
            let resolvedBip39 = session.bip39Passphrase;
            if (source === 'derived') {
                if (bip39Passphrase !== undefined) {
                    resolvedBip39 = bip39Passphrase;
                }
                if (resolvedBip39 === null) {
                    return res.status(400).json({ error: 'BIP-39 passphrase is required for derived wallet / Senha BIP-39 é obrigatória para carteira derivada.' });
                }

                const check = await verifyDerivedPassphrase(seedPhrase, resolvedBip39, process.env.DERIVED_ADDRESS);
                if (!check.valid) {
                    return res.status(400).json({
                        error: 'BIP-39 passphrase does not match the configured derived wallet address / A senha BIP-39 (25ª palavra) não corresponde ao endereço da carteira derivada configurada.'
                    });
                }
                session.bip39Passphrase = resolvedBip39;
            }

            const provider = createProvider();
            const mnemonic = source === 'derived'
                ? quais.Mnemonic.fromPhrase(seedPhrase, resolvedBip39 || '')
                : quais.Mnemonic.fromPhrase(seedPhrase);

            const wallet = quais.QuaiHDWallet.fromMnemonic(mnemonic);
            await wallet.connect(provider);

            const senderAddress = (await wallet.getNextAddress(0, quais.Zone.Cyprus1)).address;
            const senderBalance = await provider.getBalance(senderAddress);

            if (amountToSendWei > senderBalance) {
                const currentQuai = formatQuaiExact(senderBalance);
                return res.status(400).json({
                    error: `Insufficient balance / Saldo insuficiente. Saldo atual: ${currentQuai} QUAI`
                });
            }

            const fee = await estimateTransferFee({
                from: senderAddress,
                to: toAddress,
                valueWei: amountToSendWei,
                balanceWei: senderBalance,
                provider
            });

            if (amountToSendWei + fee.estimatedFeeWei > senderBalance) {
                return res.status(400).json({
                    error: `Insufficient balance for network gas fee (~${fee.estimatedFeeQuai} QUAI). Max sendable: ${fee.maxSendableQuai} QUAI / Saldo insuficiente para taxa de rede (~${fee.estimatedFeeQuai} QUAI). Máximo enviável: ${fee.maxSendableQuai} QUAI.`
                });
            }

            const tx = await wallet.sendTransaction({
                from: senderAddress,
                to: toAddress,
                value: amountToSendWei
            });

            const explorerTxUrl = getExplorerTxUrl(tx.hash);

            try {
                const receipt = await waitWithTimeout(tx, 1, ctx.TX_WAIT_TIMEOUT_MS);
                return res.json({
                    success: true,
                    pending: false,
                    hash: tx.hash,
                    blockNumber: receipt.blockNumber,
                    explorerUrl: explorerTxUrl,
                    from: senderAddress,
                    to: toAddress,
                    amount: normalizedAmount
                });
            } catch (waitErr) {
                if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
                    return res.status(202).json({
                        success: true,
                        pending: true,
                        hash: tx.hash,
                        explorerUrl: explorerTxUrl,
                        from: senderAddress,
                        to: toAddress,
                        amount: normalizedAmount,
                        message: 'Transaction broadcast, still awaiting confirmation on QuaiScan / Transação transmitida, aguardando confirmação no QuaiScan.'
                    });
                }
                throw waitErr;
            }
        } catch (err) {
            console.error('Send error:', err);
            if (isInsufficientFundsError(err)) {
                return res.status(400).json({
                    error: 'Insufficient balance to cover the transaction amount and network gas fee / Saldo insuficiente para cobrir o valor da transação e a taxa da rede (gas).'
                });
            }
            res.status(500).json({ error: err.shortMessage || err.message || 'Transaction failed / Falha na transação.' });
        }
    });

    // 9. Reveal Seed Phrase
    app.post('/api/reveal-seed', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (isHardwareWallet(process.env)) {
                return res.status(400).json({
                    error: 'Private keys and seed phrase are stored securely inside your physical OneKey device and cannot be exported / A frase semente e as chaves privadas ficam armazenadas somente na sua carteira física OneKey e não podem ser exportadas.'
                });
            }
            if (!ctx.checkAuthRateLimit(req, res)) return;

            const { password } = req.body || {};
            if (!password) {
                return res.status(400).json({ error: 'Password required / Senha obrigatória.' });
            }

            let decrypted;
            try {
                decrypted = decryptSeedPhrase(password, process.env);
                ctx.resetAuthFailures(req);
            } catch (_) {
                ctx.recordAuthFailure(req);
                return res.status(401).json({ error: 'Incorrect password / Senha incorreta.' });
            }

            res.json({
                success: true,
                seedPhrase: decrypted,
                bip39Passphrase: ctx.getSession().bip39Passphrase || ''
            });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to reveal seed.' });
        }
    });

    // 10. Reset Wallet
    app.post('/api/reset-wallet', (req, res) => {
        try {
            if (!loadWalletEnv(ctx.clearSession)) {
                ctx.clearSession();
                return res.json({ success: true, configured: false, message: 'Wallet already removed / Carteira já removida.' });
            }

            if (isHardwareWallet(process.env)) {
                removeWalletEnv(ctx.clearSession);
                return res.json({ success: true, message: 'OneKey watch-only wallet disconnected and removed / Carteira física OneKey removida com sucesso.' });
            }

            if (!ctx.checkAuthRateLimit(req, res)) return;

            const { password } = req.body || {};
            if (!password) {
                return res.status(400).json({ error: 'Password required / Senha obrigatória.' });
            }

            try {
                decryptSeedPhrase(password, process.env);
                ctx.resetAuthFailures(req);
            } catch (_) {
                ctx.recordAuthFailure(req);
                return res.status(401).json({ error: 'Incorrect password / Senha incorreta.' });
            }

            removeWalletEnv(ctx.clearSession);
            res.json({ success: true, message: 'Wallet removed / Carteira removida com sucesso.' });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to reset wallet.' });
        }
    });
}

module.exports = { registerWalletRoutes };
