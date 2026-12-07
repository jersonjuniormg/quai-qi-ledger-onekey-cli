// core/qi-intervals.js
// Pelagus-style Multi-Block Interval Conversion Engine for QUAI <-> Qi
// Splits large conversions across Prime Block intervals (~15 min) to avoid the Cubic Conversion Flow ~90% penalty.

const fs = require('fs');
const path = require('path');
const quais = require('quais');
const { DATA_DIR, EXPLORER_URL } = require('./config');
const { createProvider, verifyDerivedPassphrase } = require('./quai');
const {
    DEFAULT_MAX_SLIPPAGE_BPS,
    deriveQiWallet,
    syncQiWalletState,
    getConversionQuote,
    convertQuaiToQi,
    convertQiToQuai,
    isValidQiAddress,
    isValidQuaiAddress,
    recordQiLocalTx
} = require('./qi');

const MAX_INTERVAL_PLANS_STORED = 25;
const activeIntervalJobs = new Map();

function getIntervalsPath() {
    const dir = process.env.WALLET_DATA_DIR ? path.resolve(process.env.WALLET_DATA_DIR) : DATA_DIR;
    return path.join(dir, 'qi-intervals.json');
}

function ensureDataDirExists() {
    const filePath = getIntervalsPath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
}

function loadIntervalPlans() {
    const filePath = getIntervalsPath();
    if (!fs.existsSync(filePath)) return [];
    try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
}

function saveIntervalPlans(plans) {
    ensureDataDirExists();
    const trimmed = (Array.isArray(plans) ? plans : []).slice(0, MAX_INTERVAL_PLANS_STORED);
    fs.writeFileSync(getIntervalsPath(), JSON.stringify(trimmed, null, 2), { mode: 0o600 });
    try { fs.chmodSync(getIntervalsPath(), 0o600); } catch (_) {}
    return trimmed;
}

function getIntervalPlan(id) {
    return loadIntervalPlans().find(p => p.id === id) || null;
}

function upsertIntervalPlan(plan) {
    const all = loadIntervalPlans();
    const idx = all.findIndex(p => p.id === plan.id);
    if (idx >= 0) {
        all[idx] = plan;
    } else {
        all.unshift(plan);
    }
    saveIntervalPlans(all);
    return plan;
}

function updateIntervalPlan(id, patch) {
    const all = loadIntervalPlans();
    const idx = all.findIndex(p => p.id === id);
    if (idx < 0) return null;
    const updated = { ...all[idx], ...patch };
    all[idx] = updated;
    saveIntervalPlans(all);
    return updated;
}

function stopActiveJob(id) {
    const job = activeIntervalJobs.get(id);
    if (!job) return;
    if (job.timer) clearInterval(job.timer);
    activeIntervalJobs.delete(id);
}

function stopAllActiveIntervalJobs() {
    for (const id of Array.from(activeIntervalJobs.keys())) {
        stopActiveJob(id);
        const cur = getIntervalPlan(id);
        if (cur && cur.mode === 'auto' && cur.status === 'running') {
            updateIntervalPlan(id, {
                status: 'cancelled',
                completedAt: Date.now(),
                lastError: 'Session locked or reset / Sessão bloqueada ou reiniciada.'
            });
        }
    }
}

function normalizeIntervalParams({
    direction = 'quai-to-qi',
    quaiSource = 'main',
    slot = 'main',
    toAddress,
    amountPerTx,
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    transactionCount = 4,
    intervalMinutes = 15
}) {
    if (direction !== 'quai-to-qi' && direction !== 'qi-to-quai') {
        throw new Error('Invalid conversion direction.');
    }
    const cleanAmt = String(amountPerTx ?? '').trim().replace(',', '.');
    const amtNum = parseFloat(cleanAmt);
    if (!cleanAmt || isNaN(amtNum) || amtNum <= 0) {
        throw new Error('Invalid per-batch conversion amount / Valor por lote inválido.');
    }
    const txCount = Math.max(1, Math.min(100, parseInt(transactionCount, 10) || 1));
    const intMin = Math.max(1, Math.min(120, parseInt(intervalMinutes, 10) || 15));
    const slippage = Math.max(0, Math.min(5000, parseInt(maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS));

    const cleanTo = String(toAddress || '').trim();
    if (direction === 'quai-to-qi' && !isValidQiAddress(cleanTo)) {
        throw new Error('Valid destination Qi address (0x008...) required / Endereço Qi de destino válido é obrigatório.');
    }
    if (direction === 'qi-to-quai' && !isValidQuaiAddress(cleanTo)) {
        throw new Error('Valid destination QUAI address required / Endereço QUAI de destino válido é obrigatório.');
    }

    return {
        direction,
        quaiSource: quaiSource === 'derived' ? 'derived' : 'main',
        slot: slot === 'companion' ? 'companion' : (slot === 'derived' ? 'derived' : 'main'),
        toAddress: cleanTo,
        amountPerTx: cleanAmt,
        totalTargetAmount: Number((amtNum * txCount).toFixed(6)).toString(),
        maxSlippageBps: slippage,
        transactionCount: txCount,
        intervalMinutes: intMin
    };
}

/**
 * Starts an automated Pelagus-style multi-block interval conversion for Software / Companion wallets.
 * Runs batch #1 immediately (after validating slippage) and schedules remaining batches every intervalMinutes.
 */
async function startSoftwareIntervalConversion({
    direction = 'quai-to-qi',
    quaiSource = 'main',
    slot = 'main',
    toAddress,
    amountPerTx,
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    transactionCount = 4,
    intervalMinutes = 15,
    phrase,
    bip39Passphrase = '',
    qiSeedPhrase = null,
    qiBip39Passphrase = '',
    isSessionActiveFn = () => true,
    touchSessionFn = () => {},
    provider = null,
    intervalMsOverride = null
}) {
    const norm = normalizeIntervalParams({
        direction, quaiSource, slot, toAddress, amountPerTx, maxSlippageBps, transactionCount, intervalMinutes
    });
    const rpc = provider || createProvider();
    const id = `interval_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const intervalMs = typeof intervalMsOverride === 'number' && intervalMsOverride > 0
        ? intervalMsOverride
        : norm.intervalMinutes * 60 * 1000;

    if (norm.direction === 'quai-to-qi') {
        if (!phrase) throw new Error('Unlocked software wallet phrase required.');
        if (norm.quaiSource === 'derived' && process.env.DERIVED_ADDRESS) {
            const check = await verifyDerivedPassphrase(phrase, bip39Passphrase || '', process.env.DERIVED_ADDRESS);
            if (!check.valid) throw new Error('Incorrect BIP-39 Passphrase.');
        }
    } else if (!qiSeedPhrase && !phrase) {
        throw new Error('Unlocked Qi wallet seed required.');
    }

    const plan = upsertIntervalPlan({
        id,
        mode: 'auto',
        ...norm,
        executedCount: 0,
        deferredCount: 0,
        status: 'running',
        startedAt: Date.now(),
        nextRunAt: Date.now(),
        completedAt: null,
        lastError: null,
        transactions: []
    });

    const jobState = { timer: null, isExecuting: false };
    activeIntervalJobs.set(id, jobState);

    async function executeTick() {
        if (jobState.isExecuting) return null;
        jobState.isExecuting = true;
        try {
            const cur = getIntervalPlan(id);
            if (!cur || cur.status === 'cancelled' || cur.status === 'completed') {
                stopActiveJob(id);
                return cur;
            }
            if (cur.executedCount >= cur.transactionCount) {
                stopActiveJob(id);
                return updateIntervalPlan(id, { status: 'completed', completedAt: Date.now(), nextRunAt: null });
            }
            if (!isSessionActiveFn()) {
                stopActiveJob(id);
                return updateIntervalPlan(id, {
                    status: 'failed',
                    completedAt: Date.now(),
                    nextRunAt: null,
                    lastError: 'Wallet session locked before all batches finished / Sessão bloqueada antes do fim dos lotes.'
                });
            }

            touchSessionFn();

            // Pre-flight slippage check before burning gas on a doomed batch
            const quote = await getConversionQuote({
                direction: cur.direction,
                amount: cur.amountPerTx,
                provider: rpc
            });
            const maxPct = cur.maxSlippageBps / 100;
            if (Number(quote.expectedSlippagePct || 0) > maxPct) {
                const deferred = (cur.deferredCount || 0) + 1;
                return updateIntervalPlan(id, {
                    deferredCount: deferred,
                    nextRunAt: Date.now() + intervalMs,
                    lastError: `Batch deferred: pool slippage ${quote.expectedSlippagePct}% > limit ${maxPct}%. Waiting next block window.`
                });
            }

            let res;
            if (cur.direction === 'quai-to-qi') {
                const usedBip39 = cur.quaiSource === 'derived' ? (bip39Passphrase || '') : '';
                const quaiWallet = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase, usedBip39));
                const fromAddr = (await quaiWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;
                res = await convertQuaiToQi({
                    quaiWallet,
                    fromAddress: fromAddr,
                    toQiAddress: cur.toAddress,
                    amountQuai: cur.amountPerTx,
                    maxSlippageBps: cur.maxSlippageBps,
                    provider: rpc
                });
                recordQiLocalTx(cur.slot, {
                    type: 'convert-quai-to-qi',
                    hash: res.hash,
                    from: fromAddr,
                    amount: `${cur.amountPerTx} QUAI → Qi`,
                    to: cur.toAddress,
                    blockNumber: res.blockNumber ?? null,
                    status: res.pending ? 'pending' : 'lockup',
                    explorerUrl: res.explorerUrl || `${EXPLORER_URL}/tx/${res.hash}`
                });
            } else {
                const seedForQi = qiSeedPhrase || phrase;
                const bip39ForQi = qiSeedPhrase ? (qiBip39Passphrase || '') : (cur.slot === 'derived' ? (bip39Passphrase || '') : '');
                const derivedQi = await deriveQiWallet(seedForQi, bip39ForQi, rpc);
                await syncQiWalletState(derivedQi.qiWallet, { provider: rpc, fullScan: false });
                res = await convertQiToQuai({
                    qiWallet: derivedQi.qiWallet,
                    toQuaiAddress: cur.toAddress,
                    amountQi: cur.amountPerTx,
                    maxSlippageBps: cur.maxSlippageBps,
                    provider: rpc
                });
                recordQiLocalTx(cur.slot, {
                    type: 'convert-qi-to-quai',
                    hash: res.hash,
                    amount: `${cur.amountPerTx} Qi → QUAI`,
                    to: cur.toAddress,
                    blockNumber: res.blockNumber ?? null,
                    status: res.pending ? 'pending' : 'lockup',
                    explorerUrl: res.explorerUrl || `${EXPLORER_URL}/tx/${res.hash}`
                });
            }

            const fresh = getIntervalPlan(id) || cur;
            const nextExecuted = fresh.executedCount + 1;
            const txs = Array.isArray(fresh.transactions) ? [...fresh.transactions] : [];
            txs.push({
                index: nextExecuted,
                hash: res.hash,
                amount: cur.amountPerTx,
                explorerUrl: res.explorerUrl || `${EXPLORER_URL}/tx/${res.hash}`,
                timestamp: Date.now()
            });

            const done = nextExecuted >= fresh.transactionCount;
            if (done) stopActiveJob(id);
            return updateIntervalPlan(id, {
                executedCount: nextExecuted,
                transactions: txs,
                lastError: null,
                status: done ? 'completed' : 'running',
                nextRunAt: done ? null : (Date.now() + intervalMs),
                completedAt: done ? Date.now() : null
            });
        } catch (err) {
            stopActiveJob(id);
            return updateIntervalPlan(id, {
                status: 'failed',
                completedAt: Date.now(),
                nextRunAt: null,
                lastError: err.shortMessage || err.message || 'Interval batch failed'
            });
        } finally {
            jobState.isExecuting = false;
        }
    }

    const firstResult = await executeTick();
    if (firstResult && firstResult.status === 'running' && firstResult.executedCount < firstResult.transactionCount) {
        const timer = setInterval(() => {
            executeTick().catch(() => {});
        }, intervalMs);
        if (typeof timer.unref === 'function') timer.unref();
        jobState.timer = timer;
    }

    return getIntervalPlan(id) || plan;
}

/**
 * Creates a guided Prime-Block interval plan for Hardware Wallets (Ledger) where each batch
 * requires physical confirmation on the device.
 */
function createLedgerIntervalPlan(params) {
    const norm = normalizeIntervalParams(params);
    const id = `interval_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return upsertIntervalPlan({
        id,
        mode: 'ledger',
        ...norm,
        executedCount: 0,
        deferredCount: 0,
        status: 'waiting_ledger',
        startedAt: Date.now(),
        nextRunAt: Date.now(),
        completedAt: null,
        lastError: null,
        transactions: []
    });
}

function recordLedgerIntervalTx(id, { hash, amount, explorerUrl = null } = {}) {
    const cur = getIntervalPlan(id);
    if (!cur) throw new Error('Interval plan not found.');
    if (cur.status === 'cancelled' || cur.status === 'completed') {
        return cur;
    }
    const nextExecuted = cur.executedCount + 1;
    const txs = Array.isArray(cur.transactions) ? [...cur.transactions] : [];
    txs.push({
        index: nextExecuted,
        hash: hash || null,
        amount: amount || cur.amountPerTx,
        explorerUrl: explorerUrl || (hash ? `${EXPLORER_URL}/tx/${hash}` : null),
        timestamp: Date.now()
    });
    const done = nextExecuted >= cur.transactionCount;
    const intervalMs = (cur.intervalMinutes || 15) * 60 * 1000;
    return updateIntervalPlan(id, {
        executedCount: nextExecuted,
        transactions: txs,
        status: done ? 'completed' : 'waiting_ledger',
        nextRunAt: done ? null : (Date.now() + intervalMs),
        completedAt: done ? Date.now() : null,
        lastError: null
    });
}

function cancelIntervalPlan(id) {
    stopActiveJob(id);
    const cur = getIntervalPlan(id);
    if (!cur) return null;
    if (cur.status === 'completed' || cur.status === 'cancelled') return cur;
    return updateIntervalPlan(id, {
        status: 'cancelled',
        completedAt: Date.now(),
        nextRunAt: null
    });
}

module.exports = {
    loadIntervalPlans,
    getIntervalPlan,
    normalizeIntervalParams,
    startSoftwareIntervalConversion,
    createLedgerIntervalPlan,
    recordLedgerIntervalTx,
    cancelIntervalPlan,
    stopAllActiveIntervalJobs
};
