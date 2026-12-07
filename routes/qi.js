// routes/qi.js
// Native Quai Qi (UTXO / BIP-47 Payment Code / Conversions / Wrapped Qi wQI / Ledger Native Qi) Routes
const crypto = require('crypto');
const quais = require('quais');
const {
    MIN_PASSWORD_LENGTH,
    validatePasswordStrength
} = require('../core/crypto');
const {
    getWalletType,
    isLedgerWallet
} = require('../core/storage');
const {
    formatQuaiExact,
    createProvider,
    verifyDerivedPassphrase,
    estimateTransferFee
} = require('../core/quai');
const {
    DEFAULT_MAX_SLIPPAGE_BPS,
    CONVERT_QUAI_TO_QI_GAS_LIMIT,
    UNWRAP_QI_GAS_LIMIT,
    WQI_TRANSFER_GAS_LIMIT,
    MAILBOX_CONTRACT_ADDRESS,
    WRAPPED_QI_CONTRACT_ADDRESS,
    formatQiExact,
    encodeQuaiToQiSlippageHex,
    encodeTransferWqiData,
    encodeClaimWrappedQiData,
    encodeUnwrapQiData,
    isValidPaymentCode,
    isValidQiAddress,
    isValidQuaiAddress,
    deriveQiWallet,
    syncQiWalletState,
    getConversionQuote,
    findOptimalQuaiToQiAmount,
    getWrappedQiInfo,
    sendQiPayment,
    convertQuaiToQi,
    convertQiToQuai,
    wrapQiToWqi,
    transferWqi,
    claimWrappedQiDeposit,
    unwrapWqiToQi,
    aggregateQiUtxos,
    loadQiPublicCache,
    saveQiPublicCacheEntry,
    recordQiLocalTx,
    reconcileSlotRecentTxs,
    hasCompanionQiWallet,
    loadCompanionQiMetadata,
    saveCompanionQiWallet,
    decryptCompanionQiSeed,
    removeCompanionQiWallet
} = require('../core/qi');
const {
    loadIntervalPlans,
    startSoftwareIntervalConversion,
    createLedgerIntervalPlan,
    recordLedgerIntervalTx,
    cancelIntervalPlan
} = require('../core/qi-intervals');
const {
    parseCounterpartyPaymentCode,
    decompressPubkeyHex,
    deriveStealthQiFromSharedSecret,
    loadLedgerQiStore,
    hasLedgerQiLinked,
    saveLedgerQiSlot,
    removeLedgerQiStore,
    addLedgerQiBip47ReceiveAddresses,
    syncLedgerQiSlot,
    prepareUnsignedLedgerQiTx,
    computeMuSig2Round2Params,
    finalizeAndBroadcastLedgerQiTx
} = require('../core/ledger-qi');

function registerQiRoutes(app, ctx) {
    function getConfiguredQuaiAddrs() {
        return [process.env.MAIN_ADDRESS, process.env.DERIVED_ADDRESS, process.env.VAULT_ADDRESS].filter(Boolean);
    }

    // 27. Qi Status + Cached Balances + Live Wrapped Qi (wQI)
    app.get('/api/qi/status', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const mode = ctx.getActiveQiMode();
            const quaiAddrs = getConfiguredQuaiAddrs();
            await Promise.allSettled([
                reconcileSlotRecentTxs('main', { quaiAddresses: quaiAddrs }),
                reconcileSlotRecentTxs('derived', { quaiAddresses: quaiAddrs }),
                reconcileSlotRecentTxs('companion', { quaiAddresses: quaiAddrs })
            ]);
            const cache = loadQiPublicCache();
            const companionMeta = loadCompanionQiMetadata();
            const ledgerQiStore = loadLedgerQiStore();
            const hasLedgerQi = hasLedgerQiLinked();
            const rpc = createProvider();
            const session = ctx.getSession();

            if (mode === 'software' && session.decryptedPhrase) {
                if (!cache.main?.paymentCode) {
                    try {
                        const derived = await deriveQiWallet(session.decryptedPhrase, '');
                        session.qiWallets.main = derived.qiWallet;
                        cache.main = saveQiPublicCacheEntry('main', {
                            paymentCode: derived.paymentCode,
                            receiveAddress: derived.receiveAddress
                        });
                    } catch (_) {}
                }
                if (session.bip39Passphrase && !cache.derived?.paymentCode) {
                    try {
                        const derived25 = await deriveQiWallet(session.decryptedPhrase, session.bip39Passphrase);
                        session.qiWallets.derived = derived25.qiWallet;
                        cache.derived = saveQiPublicCacheEntry('derived', {
                            paymentCode: derived25.paymentCode,
                            receiveAddress: derived25.receiveAddress
                        });
                    } catch (_) {}
                }
            }

            const [mainWqi, derivedWqi] = await Promise.all([
                process.env.MAIN_ADDRESS ? getWrappedQiInfo(process.env.MAIN_ADDRESS, rpc) : Promise.resolve(null),
                (process.env.DERIVED_ADDRESS || process.env.VAULT_ADDRESS)
                    ? getWrappedQiInfo(process.env.DERIVED_ADDRESS || process.env.VAULT_ADDRESS, rpc)
                    : Promise.resolve(null)
            ]);

            const qiUnlocked = mode === 'software'
                ? session.decryptedPhrase !== null
                : (mode === 'ledger-qi'
                    ? true
                    : (mode === 'companion' ? session.companionQiPhrase !== null : false));

            const serializeWqi = (info) => info ? {
                address: info.address,
                contractAddress: info.contractAddress,
                balanceWqi: info.balanceWqi,
                balanceWei: info.balanceWei.toString(),
                pendingDepositWqi: info.pendingDepositWqi,
                pendingDepositWei: info.pendingDepositWei.toString()
            } : null;

            const summarizeLedgerQiSlot = (cfg) => cfg ? {
                account: cfg.account || 0,
                paymentCode: cfg.paymentCode,
                receiveAddress: cfg.receiveAddress,
                bip47ChannelCount: Object.keys(cfg.bip47Receive || {}).length,
                unscannedMailboxSenders: cfg.unscannedMailboxSenders || [],
                linkedAt: cfg.linkedAt || null
            } : null;

            const buildLedgerFallbackSlot = (cfg) => cfg ? {
                paymentCode: cfg.paymentCode,
                receiveAddress: cfg.receiveAddress,
                spendableQi: '0',
                lockedQi: '0',
                totalQi: '0',
                utxoCount: 0,
                denominationDistribution: {},
                openChannels: Object.keys(cfg.bip47Receive || {}),
                unscannedMailboxSenders: cfg.unscannedMailboxSenders || [],
                syncedAt: null,
                recentTxs: [],
                hardwareBacked: true
            } : null;

            res.json({
                mode,
                qiUnlocked,
                hasLedgerQi,
                ledgerQiSlots: {
                    main: summarizeLedgerQiSlot(ledgerQiStore.main),
                    derived: summarizeLedgerQiSlot(ledgerQiStore.derived)
                },
                hasCompanionQi: Boolean(companionMeta),
                companionMeta,
                slots: {
                    main: cache.main || (mode === 'ledger-qi' ? buildLedgerFallbackSlot(ledgerQiStore.main) : null),
                    derived: cache.derived || (mode === 'ledger-qi' ? buildLedgerFallbackSlot(ledgerQiStore.derived) : null),
                    companion: cache.companion || (companionMeta ? {
                        paymentCode: companionMeta.paymentCode,
                        receiveAddress: companionMeta.receiveAddress,
                        spendableQi: '0',
                        lockedQi: '0',
                        totalQi: '0',
                        utxoCount: 0,
                        denominationDistribution: {},
                        openChannels: [],
                        syncedAt: null,
                        recentTxs: []
                    } : null)
                },
                wqi: {
                    main: serializeWqi(mainWqi),
                    derived: serializeWqi(derivedWqi)
                },
                contracts: {
                    mailbox: MAILBOX_CONTRACT_ADDRESS,
                    wrappedQi: WRAPPED_QI_CONTRACT_ADDRESS
                }
            });
        } catch (err) {
            console.error('Qi status error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to load Qi status.' });
        }
    });

    // 28. Companion Qi Wallet Setup
    app.post('/api/qi/companion/setup', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { action = 'create', wordCount = 12, seedPhrase: providedSeed, bip39Passphrase = '', password } = req.body || {};

            const pwdCheck = validatePasswordStrength(password);
            if (!pwdCheck.valid) {
                return res.status(400).json({
                    error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters / A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`
                });
            }

            let seedPhrase = '';
            if (action === 'create') {
                const entropyBytes = parseInt(wordCount, 10) === 24 ? 32 : 16;
                seedPhrase = quais.Mnemonic.fromEntropy(crypto.randomBytes(entropyBytes)).phrase;
            } else if (action === 'restore') {
                const cleaned = String(providedSeed || '').trim().replace(/\s+/g, ' ');
                if (cleaned.split(' ').length < 12) {
                    return res.status(400).json({ error: 'Invalid seed phrase (12 or 24 words required) / Frase semente inválida (12 ou 24 palavras).' });
                }
                quais.Mnemonic.fromPhrase(cleaned, bip39Passphrase || '');
                seedPhrase = cleaned;
            } else {
                return res.status(400).json({ error: 'Invalid companion Qi setup action.' });
            }

            const saved = await saveCompanionQiWallet({ seedPhrase, password, bip39Passphrase: bip39Passphrase || '' });
            const session = ctx.getSession();
            session.companionQiPhrase = seedPhrase;
            session.companionQiBip39 = bip39Passphrase || '';
            delete session.qiWallets.companion;
            session.lastActivityAt = Date.now();

            res.json({
                success: true,
                paymentCode: saved.paymentCode,
                receiveAddress: saved.receiveAddress,
                seedPhrase: action === 'create' ? seedPhrase : undefined
            });
        } catch (err) {
            console.error('Companion Qi setup error:', err);
            res.status(500).json({ error: err.message || 'Failed to configure Companion Qi wallet.' });
        }
    });

    // 29. Unlock Companion Qi Wallet
    app.post('/api/qi/companion/unlock', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!ctx.checkAuthRateLimit(req, res)) return;
            const { password, bip39Passphrase = '' } = req.body || {};
            if (!password) {
                return res.status(400).json({ error: 'Password required / Senha obrigatória.' });
            }
            try {
                const phrase = decryptCompanionQiSeed(password);
                ctx.resetAuthFailures(req);
                const session = ctx.getSession();
                session.companionQiPhrase = phrase;
                session.companionQiBip39 = bip39Passphrase || '';
                delete session.qiWallets.companion;
                session.lastActivityAt = Date.now();
                const derived = await deriveQiWallet(phrase, session.companionQiBip39);
                session.qiWallets.companion = derived.qiWallet;
                saveQiPublicCacheEntry('companion', {
                    paymentCode: derived.paymentCode,
                    receiveAddress: derived.receiveAddress
                });
                res.json({ success: true, paymentCode: derived.paymentCode, receiveAddress: derived.receiveAddress });
            } catch (_) {
                ctx.recordAuthFailure(req);
                res.status(401).json({ error: 'Incorrect Companion Qi password / Senha da carteira Qi incorreta.' });
            }
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to unlock Companion Qi wallet.' });
        }
    });

    // 30. Remove Companion Qi Wallet
    app.post('/api/qi/companion/remove', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            removeCompanionQiWallet();
            const session = ctx.getSession();
            session.companionQiPhrase = null;
            session.companionQiBip39 = '';
            delete session.qiWallets.companion;
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to remove Companion Qi wallet.' });
        }
    });

    // 31. Sync or Full Scan Qi UTXOs
    app.post('/api/qi/sync', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', fullScan = false, password, bip39Passphrase, extraPaymentCode } = req.body || {};
            const resolved = await ctx.resolveQiWalletForRequest(req, res, { slot, password, bip39Passphrase });
            if (!resolved) return;

            const extraCodes = [];
            if (extraPaymentCode && isValidPaymentCode(extraPaymentCode)) {
                extraCodes.push(extraPaymentCode.trim());
            }

            const synced = await syncQiWalletState(resolved.qiWallet, {
                fullScan: Boolean(fullScan),
                extraPaymentCodes: extraCodes
            });

            saveQiPublicCacheEntry(resolved.slot, {
                paymentCode: synced.paymentCode,
                receiveAddress: synced.receiveAddress,
                spendableQi: synced.spendableQi,
                lockedQi: synced.lockedQi,
                totalQi: synced.totalQi,
                utxoCount: synced.utxoCount,
                denominationDistribution: synced.denominationDistribution,
                openChannels: synced.openChannels,
                syncedAt: synced.syncedAt,
                blockNumber: synced.blockNumber
            });

            const cached = await reconcileSlotRecentTxs(resolved.slot, {
                quaiAddresses: getConfiguredQuaiAddrs(),
                includeHistoryImport: true
            }).catch(() => loadQiPublicCache()[resolved.slot]);

            res.json({
                success: true,
                slot: resolved.slot,
                ...cached,
                blockNumber: synced.blockNumber
            });
        } catch (err) {
            console.error('Qi sync error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to sync Qi UTXOs.' });
        }
    });

    // 32. Open Manual BIP-47 Payment Code Channel
    app.post('/api/qi/open-channel', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', paymentCode, password, bip39Passphrase } = req.body || {};
            if (!isValidPaymentCode(paymentCode)) {
                return res.status(400).json({ error: 'Invalid BIP-47 Payment Code (must start with PM8T...) / Código de Pagamento BIP-47 inválido.' });
            }
            const resolved = await ctx.resolveQiWalletForRequest(req, res, { slot, password, bip39Passphrase });
            if (!resolved) return;

            resolved.qiWallet.openChannel(paymentCode.trim());
            const synced = await syncQiWalletState(resolved.qiWallet, { fullScan: false, extraPaymentCodes: [paymentCode.trim()] });
            const cached = saveQiPublicCacheEntry(resolved.slot, {
                paymentCode: synced.paymentCode,
                receiveAddress: synced.receiveAddress,
                spendableQi: synced.spendableQi,
                lockedQi: synced.lockedQi,
                totalQi: synced.totalQi,
                utxoCount: synced.utxoCount,
                denominationDistribution: synced.denominationDistribution,
                openChannels: synced.openChannels,
                syncedAt: synced.syncedAt
            });

            res.json({ success: true, slot: resolved.slot, ...cached });
        } catch (err) {
            console.error('Qi open-channel error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to open Payment Code channel.' });
        }
    });

    // 33. Live QUAI <-> Qi Conversion Quote
    app.get('/api/qi/quote', async (req, res) => {
        try {
            const direction = req.query.direction === 'qi-to-quai' ? 'qi-to-quai' : 'quai-to-qi';
            const amount = req.query.amount !== undefined ? String(req.query.amount) : '1';
            const quote = await getConversionQuote({ direction, amount });
            res.json({ success: true, ...quote });
        } catch (err) {
            console.error('Qi quote error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to fetch conversion quote.' });
        }
    });

    // 33a. Live Optimal Safe Single-TX Batch Amount for QUAI -> Qi
    app.get('/api/qi/optimal-convert', async (req, res) => {
        try {
            const maxSlippageBps = Math.max(0, Math.min(5000, parseInt(req.query.maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS));
            const opt = await findOptimalQuaiToQiAmount({ maxSlippageBps });
            res.json({ success: true, ...opt });
        } catch (err) {
            console.error('Qi optimal-convert error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to find optimal conversion amount.' });
        }
    });

    // 33b. Live QUAI <-> Qi Conversion Available Balance + Gas/UTXO Fee Estimate
    app.post('/api/qi/estimate-convert-fee', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const {
                direction = 'quai-to-qi',
                slot = 'main',
                quaiSource = 'main',
                toAddress,
                amount,
                maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS
            } = req.body || {};

            const slippage = Math.max(0, Math.min(5000, parseInt(maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS));
            const rpc = createProvider();

            if (direction === 'quai-to-qi') {
                const fromAddress = quaiSource === 'derived'
                    ? (process.env.DERIVED_ADDRESS || process.env.VAULT_ADDRESS || process.env.MAIN_ADDRESS)
                    : (process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS);
                if (!fromAddress) {
                    return res.status(400).json({ error: 'Source QUAI address not found.', configured: false });
                }

                let valueWei = 0n;
                if (amount !== undefined && amount !== null && String(amount).trim() !== '') {
                    try {
                        const norm = String(amount).trim().replace(',', '.');
                        if (!isNaN(parseFloat(norm)) && parseFloat(norm) > 0) {
                            valueWei = quais.parseQuai(norm);
                        }
                    } catch (_) {}
                }

                const fee = await estimateTransferFee({
                    from: fromAddress,
                    to: (toAddress && isValidQiAddress(toAddress)) ? toAddress.trim() : '0x0090000000000000000000000000000000000000',
                    valueWei,
                    gasLimit: CONVERT_QUAI_TO_QI_GAS_LIMIT,
                    data: encodeQuaiToQiSlippageHex(slippage),
                    provider: rpc
                });

                return res.json({
                    success: true,
                    direction: 'quai-to-qi',
                    fromAddress,
                    availableBalance: fee.balanceQuai,
                    estimatedFee: fee.estimatedFeeQuai,
                    maxConvertible: fee.maxSendableQuai,
                    balanceAsset: 'QUAI',
                    feeAsset: 'QUAI',
                    gasLimit: fee.gasLimit.toString()
                });
            }

            const mode = ctx.getActiveQiMode();
            const cache = loadQiPublicCache();
            const key = mode === 'companion' ? 'companion' : (slot === 'derived' ? 'derived' : 'main');
            const cachedSlot = cache[key] || {};
            const spendableQi = cachedSlot.spendableQi || '0';
            let estimatedFeeQi = null;

            if (mode === 'ledger-qi') {
                try {
                    const cleanAmt = String(amount || '').trim().replace(',', '.');
                    if (cleanAmt && !isNaN(parseFloat(cleanAmt)) && parseFloat(cleanAmt) > 0) {
                        const prep = await prepareUnsignedLedgerQiTx({
                            slot: key,
                            mode: 'convert-to-quai',
                            amountQi: cleanAmt,
                            toQuaiAddress: process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS || '0x0010000000000000000000000000000000000000',
                            maxSlippageBps: slippage,
                            provider: rpc
                        });
                        estimatedFeeQi = formatQiExact(prep.estimatedFeeQits || 0n);
                    }
                } catch (_) {}
            }

            return res.json({
                success: true,
                direction: 'qi-to-quai',
                availableBalance: spendableQi,
                estimatedFee: estimatedFeeQi,
                maxConvertible: spendableQi,
                balanceAsset: 'Qi',
                feeAsset: 'Qi'
            });
        } catch (err) {
            console.error('Qi estimate-convert-fee error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to estimate conversion fee.' });
        }
    });

    // 34. Send Native Qi (BIP-47 Payment Code)
    app.post('/api/qi/send', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', receiverPaymentCode, amount, notifyMailbox = true, password, bip39Passphrase } = req.body || {};
            if (!isValidPaymentCode(receiverPaymentCode)) {
                return res.status(400).json({ error: 'Invalid receiver BIP-47 Payment Code (must start with PM8T...) / Payment Code do destinatário inválido.' });
            }

            const resolved = await ctx.resolveQiWalletForRequest(req, res, { slot, password, bip39Passphrase });
            if (!resolved) return;

            if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                await syncQiWalletState(resolved.qiWallet, { fullScan: true });
            }

            let mailboxQuaiWallet = null;
            let mailboxFromAddr = null;
            if (notifyMailbox && !resolved.isCompanion) {
                const mn = quais.Mnemonic.fromPhrase(resolved.phrase, resolved.usedBip39);
                mailboxQuaiWallet = quais.QuaiHDWallet.fromMnemonic(mn);
                mailboxFromAddr = (await mailboxQuaiWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;
            }

            const result = await sendQiPayment({
                qiWallet: resolved.qiWallet,
                receiverPaymentCode: receiverPaymentCode.trim(),
                amountQi: amount,
                quaiWalletForMailbox: mailboxQuaiWallet,
                quaiFromAddress: mailboxFromAddr
            });

            recordQiLocalTx(resolved.slot, {
                type: 'send-qi',
                hash: result.hash,
                amount: `${result.amountQi} Qi`,
                to: result.to,
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Qi send error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to send Qi payment.' });
        }
    });

    function resolveLedgerDefaultDestQi(quaiSource) {
        const lqStore = loadLedgerQiStore();
        const lqSlot = quaiSource === 'derived' ? 'derived' : 'main';
        const cache = loadQiPublicCache();
        return lqStore[lqSlot]?.receiveAddress
            || lqStore.main?.receiveAddress
            || cache.companion?.receiveAddress
            || loadCompanionQiMetadata()?.receiveAddress
            || '';
    }

    // 35. Convert QUAI <-> Qi
    app.post('/api/qi/convert', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const {
                direction = 'quai-to-qi',
                slot = 'main',
                quaiSource = 'main',
                toAddress,
                amount,
                maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
                password,
                bip39Passphrase
            } = req.body || {};

            const slippage = Math.max(0, Math.min(5000, parseInt(maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS));

            if (direction === 'quai-to-qi') {
                const walletType = getWalletType(process.env);
                if (walletType === 'ledger') {
                    let destQi = toAddress ? String(toAddress).trim() : '';
                    if (!destQi) {
                        destQi = resolveLedgerDefaultDestQi(quaiSource);
                    }
                    if (!isValidQiAddress(destQi)) {
                        return res.status(400).json({ error: 'Valid destination Qi address required / Endereço Qi de destino válido é obrigatório.' });
                    }
                    return res.json({
                        success: true,
                        requiresLedgerSign: true,
                        ledgerTxParams: {
                            source: quaiSource === 'derived' ? 'derived' : 'main',
                            toAddress: destQi,
                            amount: String(amount).trim().replace(',', '.'),
                            data: encodeQuaiToQiSlippageHex(slippage),
                            gasLimit: CONVERT_QUAI_TO_QI_GAS_LIMIT.toString()
                        }
                    });
                }

                if (walletType === 'onekey') {
                    return res.status(400).json({
                        error: 'OneKey Classic 1S watch-only mode cannot sign Quai transactions yet / Modo OneKey watch-only ainda não assina transações Quai.'
                    });
                }

                const phrase = ctx.resolveSeedFromSessionOrPassword(req, res, password);
                if (!phrase) return;

                let usedBip39 = '';
                const isDerivedQuai = walletType === 'software' && quaiSource === 'derived';
                if (isDerivedQuai) {
                    const session = ctx.getSession();
                    usedBip39 = (bip39Passphrase !== undefined && bip39Passphrase !== null)
                        ? String(bip39Passphrase)
                        : (session.bip39Passphrase !== null ? session.bip39Passphrase : '');
                    const check = await verifyDerivedPassphrase(phrase, usedBip39, process.env.DERIVED_ADDRESS);
                    if (!check.valid) {
                        return res.status(401).json({ error: 'Incorrect BIP-39 Passphrase / Passphrase BIP-39 incorreta.', requiresBip39: true });
                    }
                    session.bip39Passphrase = usedBip39;
                }

                const quaiMnemonic = quais.Mnemonic.fromPhrase(phrase, usedBip39);
                const quaiHD = quais.QuaiHDWallet.fromMnemonic(quaiMnemonic);
                const fromAddr = (await quaiHD.getNextAddress(0, quais.Zone.Cyprus1)).address;

                let destQi = toAddress ? String(toAddress).trim() : '';
                if (!destQi) {
                    const qiDerived = await deriveQiWallet(phrase, usedBip39);
                    destQi = qiDerived.receiveAddress;
                    saveQiPublicCacheEntry(isDerivedQuai ? 'derived' : 'main', {
                        paymentCode: qiDerived.paymentCode,
                        receiveAddress: qiDerived.receiveAddress
                    });
                }

                const result = await convertQuaiToQi({
                    quaiWallet: quaiHD,
                    fromAddress: fromAddr,
                    toQiAddress: destQi,
                    amountQuai: amount,
                    maxSlippageBps: slippage
                });

                recordQiLocalTx(walletType === 'software' ? (isDerivedQuai ? 'derived' : 'main') : 'companion', {
                    type: 'convert-quai-to-qi',
                    hash: result.hash,
                    from: fromAddr,
                    amount: `${result.amountQuai} QUAI → Qi`,
                    to: result.to,
                    blockNumber: result.blockNumber ?? null,
                    status: result.pending ? 'pending' : 'lockup',
                    explorerUrl: result.explorerUrl
                });

                return res.json({ success: true, ...result });
            }

            const destQuai = toAddress
                ? String(toAddress).trim()
                : (quaiSource === 'derived' ? (process.env.DERIVED_ADDRESS || process.env.MAIN_ADDRESS) : (process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS));

            if (!isValidQuaiAddress(destQuai)) {
                return res.status(400).json({ error: 'Invalid destination QUAI address / Endereço QUAI de destino inválido.' });
            }

            const resolved = await ctx.resolveQiWalletForRequest(req, res, { slot, password, bip39Passphrase });
            if (!resolved) return;

            if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                await syncQiWalletState(resolved.qiWallet, { fullScan: true });
            }

            const result = await convertQiToQuai({
                qiWallet: resolved.qiWallet,
                toQuaiAddress: destQuai,
                amountQi: amount,
                maxSlippageBps: slippage
            });

            recordQiLocalTx(resolved.slot, {
                type: 'convert-qi-to-quai',
                hash: result.hash,
                amount: `${result.amountQi} Qi → QUAI`,
                to: result.to,
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Qi convert error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Conversion failed / Conversão falhou.' });
        }
    });

    // 36. Wrap Qi -> wQI
    app.post('/api/qi/wrap', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', toQuaiAddress, amount, password, bip39Passphrase } = req.body || {};
            const destQuai = toQuaiAddress
                ? String(toQuaiAddress).trim()
                : (process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS);

            if (!isValidQuaiAddress(destQuai)) {
                return res.status(400).json({ error: 'Invalid destination QUAI address / Endereço QUAI de destino inválido.' });
            }

            const resolved = await ctx.resolveQiWalletForRequest(req, res, { slot, password, bip39Passphrase });
            if (!resolved) return;

            if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                await syncQiWalletState(resolved.qiWallet, { fullScan: true });
            }

            const result = await wrapQiToWqi({
                qiWallet: resolved.qiWallet,
                toQuaiAddress: destQuai,
                amountQi: amount
            });

            recordQiLocalTx(resolved.slot, {
                type: 'wrap-qi',
                hash: result.hash,
                amount: `${result.amountQi} Qi → wQI`,
                to: result.to,
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Qi wrap error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to wrap Qi into wQI.' });
        }
    });

    // 37. Claim Pending Wrapped Qi (wQI) Deposit
    app.post('/api/qi/claim-wqi', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { quaiSource = 'main', password, bip39Passphrase } = req.body || {};
            const walletType = getWalletType(process.env);

            if (walletType === 'ledger') {
                return res.json({
                    success: true,
                    requiresLedgerSign: true,
                    ledgerTxParams: {
                        source: quaiSource === 'derived' ? 'derived' : 'main',
                        toAddress: WRAPPED_QI_CONTRACT_ADDRESS,
                        amount: '0',
                        data: encodeClaimWrappedQiData(),
                        gasLimit: '250000'
                    }
                });
            }

            if (walletType === 'onekey') {
                return res.status(400).json({ error: 'OneKey Classic 1S watch-only mode cannot sign EVM transactions yet.' });
            }

            const phrase = ctx.resolveSeedFromSessionOrPassword(req, res, password);
            if (!phrase) return;

            const session = ctx.getSession();
            const usedBip39 = (walletType === 'software' && quaiSource === 'derived')
                ? (bip39Passphrase !== undefined ? String(bip39Passphrase) : (session.bip39Passphrase || ''))
                : '';
            const quaiHD = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase, usedBip39));
            const fromAddr = (await quaiHD.getNextAddress(0, quais.Zone.Cyprus1)).address;

            const result = await claimWrappedQiDeposit({ quaiWallet: quaiHD, fromAddress: fromAddr });
            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Claim wQI error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to claim wQI deposit.' });
        }
    });

    // 38. Unwrap wQI -> Native Qi
    app.post('/api/qi/unwrap', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { quaiSource = 'main', toQiAddress, amount, password, bip39Passphrase } = req.body || {};
            const walletType = getWalletType(process.env);

            let destQi = toQiAddress ? String(toQiAddress).trim() : '';
            if (!destQi) {
                const cache = loadQiPublicCache();
                const slotKey = walletType === 'software' ? (quaiSource === 'derived' ? 'derived' : 'main') : 'companion';
                const lqStore = walletType === 'ledger' ? loadLedgerQiStore() : {};
                const lqSlot = quaiSource === 'derived' ? 'derived' : 'main';
                destQi = (walletType === 'ledger' ? (lqStore[lqSlot]?.receiveAddress || lqStore.main?.receiveAddress) : '')
                    || cache[slotKey]?.receiveAddress
                    || loadCompanionQiMetadata()?.receiveAddress
                    || '';
            }
            if (!isValidQiAddress(destQi)) {
                return res.status(400).json({ error: 'Valid destination Qi address required / Endereço Qi de destino válido obrigatório.' });
            }

            if (walletType === 'ledger') {
                const encoded = encodeUnwrapQiData(destQi, amount);
                return res.json({
                    success: true,
                    requiresLedgerSign: true,
                    ledgerTxParams: {
                        source: quaiSource === 'derived' ? 'derived' : 'main',
                        toAddress: WRAPPED_QI_CONTRACT_ADDRESS,
                        amount: '0',
                        data: encoded.data,
                        gasLimit: UNWRAP_QI_GAS_LIMIT.toString()
                    }
                });
            }

            if (walletType === 'onekey') {
                return res.status(400).json({ error: 'OneKey Classic 1S watch-only mode cannot sign EVM transactions yet.' });
            }

            const phrase = ctx.resolveSeedFromSessionOrPassword(req, res, password);
            if (!phrase) return;

            const session = ctx.getSession();
            const usedBip39 = (walletType === 'software' && quaiSource === 'derived')
                ? (bip39Passphrase !== undefined ? String(bip39Passphrase) : (session.bip39Passphrase || ''))
                : '';
            const quaiHD = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase, usedBip39));
            const fromAddr = (await quaiHD.getNextAddress(0, quais.Zone.Cyprus1)).address;

            const result = await unwrapWqiToQi({
                quaiWallet: quaiHD,
                fromAddress: fromAddr,
                toQiAddress: destQi,
                amountWqi: amount
            });

            recordQiLocalTx(walletType === 'software' ? (quaiSource === 'derived' ? 'derived' : 'main') : 'companion', {
                type: 'unwrap-wqi',
                hash: result.hash,
                amount: `${amount} wQI → Qi`,
                to: destQi,
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Unwrap wQI error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to unwrap wQI.' });
        }
    });

    // 39. Aggregate Fragmented Qi UTXOs
    app.post('/api/qi/aggregate', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', maxDenominationAggregate = 6, password, bip39Passphrase } = req.body || {};
            const resolved = await ctx.resolveQiWalletForRequest(req, res, { slot, password, bip39Passphrase });
            if (!resolved) return;

            if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                await syncQiWalletState(resolved.qiWallet, { fullScan: true });
            }

            const result = await aggregateQiUtxos({
                qiWallet: resolved.qiWallet,
                maxDenominationAggregate: parseInt(maxDenominationAggregate, 10) || 6
            });

            recordQiLocalTx(resolved.slot, {
                type: 'aggregate-qi',
                hash: result.hash,
                amount: 'UTXO Aggregate',
                to: resolved.qiWallet.getPaymentCode(0),
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Qi aggregate error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to aggregate Qi UTXOs.' });
        }
    });

    // 40. Transfer Wrapped Qi (wQI QRC-20)
    app.post('/api/qi/transfer-wqi', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { quaiSource = 'main', toAddress, amount, password, bip39Passphrase } = req.body || {};
            const walletType = getWalletType(process.env);
            const sourceSlot = quaiSource === 'derived' ? 'derived' : 'main';
            const fromAddress = sourceSlot === 'derived' ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;

            if (!fromAddress) {
                return res.status(400).json({ error: 'Source QUAI address not linked / Endereço QUAI de origem não vinculado.' });
            }

            const encoded = encodeTransferWqiData(toAddress, amount);
            const wqiInfo = await getWrappedQiInfo(fromAddress);
            if (encoded.amountWei > wqiInfo.balanceWei) {
                return res.status(400).json({
                    error: `Insufficient wQI balance (available: ${wqiInfo.balanceWqi} wQI) / Saldo wQI insuficiente (disponível: ${wqiInfo.balanceWqi} wQI).`
                });
            }

            if (walletType === 'ledger') {
                return res.json({
                    success: true,
                    requiresLedgerSign: true,
                    ledgerTxParams: {
                        source: sourceSlot,
                        toAddress: WRAPPED_QI_CONTRACT_ADDRESS,
                        amount: '0',
                        data: encoded.data,
                        gasLimit: WQI_TRANSFER_GAS_LIMIT.toString()
                    },
                    wqiMeta: {
                        from: fromAddress,
                        to: toAddress.trim(),
                        amountWqi: encoded.amountWqi
                    }
                });
            }

            if (walletType === 'onekey') {
                return res.status(400).json({ error: 'OneKey Classic 1S watch-only mode cannot sign EVM transactions yet.' });
            }

            const phrase = ctx.resolveSeedFromSessionOrPassword(req, res, password);
            if (!phrase) return;

            let usedBip39 = '';
            if (walletType === 'software' && sourceSlot === 'derived') {
                const session = ctx.getSession();
                usedBip39 = (bip39Passphrase !== undefined && bip39Passphrase !== null)
                    ? String(bip39Passphrase)
                    : (session.bip39Passphrase !== null ? session.bip39Passphrase : '');
                const check = await verifyDerivedPassphrase(phrase, usedBip39, process.env.DERIVED_ADDRESS);
                if (!check.valid) {
                    return res.status(401).json({ error: 'Incorrect BIP-39 Passphrase / Passphrase BIP-39 incorreta.', requiresBip39: true });
                }
                session.bip39Passphrase = usedBip39;
            }

            const quaiHD = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase, usedBip39));
            const signerAddr = (await quaiHD.getNextAddress(0, quais.Zone.Cyprus1)).address;

            const result = await transferWqi({
                quaiWallet: quaiHD,
                fromAddress: signerAddr,
                toQuaiAddress: toAddress,
                amountWqi: amount
            });

            recordQiLocalTx(walletType === 'software' ? sourceSlot : 'companion', {
                type: 'send-wqi',
                hash: result.hash,
                amount: `${result.amountWqi} wQI`,
                to: result.to,
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Transfer wQI error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to transfer wQI.' });
        }
    });

    // ==========================================
    // LEDGER NATIVE QI ("Quai Qi" BOLOS APP: m/44'/969' + BIP-47 m/47'/969')
    // ==========================================

    // 41. Link Ledger Native Qi Public Account Keys
    app.post('/api/ledger/qi/link', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const {
                slot = 'main',
                account = 0,
                bip44PublicKey,
                bip44ChainCode,
                bip47PublicKey,
                bip47ChainCode
            } = req.body || {};

            if (!isLedgerWallet(process.env)) {
                return res.status(400).json({ error: 'Active wallet is not a Ledger hardware wallet.' });
            }
            if (!bip44PublicKey || !bip44ChainCode || !bip47PublicKey || !bip47ChainCode) {
                return res.status(400).json({ error: 'Missing BIP-44/BIP-47 public keys or chainCodes from Ledger.' });
            }

            const saved = saveLedgerQiSlot({
                slot: slot === 'derived' ? 'derived' : 'main',
                account: parseInt(account, 10) || 0,
                bip44PublicKey,
                bip44ChainCode,
                bip47PublicKey,
                bip47ChainCode
            });

            res.json({
                success: true,
                slot: slot === 'derived' ? 'derived' : 'main',
                paymentCode: saved.paymentCode,
                receiveAddress: saved.receiveAddress
            });
        } catch (err) {
            console.error('Ledger Qi link error:', err);
            res.status(500).json({ error: err.message || 'Failed to link Ledger Qi account.' });
        }
    });

    // 42. Watch-Only Sync of Ledger Native Qi UTXOs
    app.post('/api/ledger/qi/sync', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main' } = req.body || {};
            const effectiveSlot = slot === 'derived' ? 'derived' : 'main';
            const synced = await syncLedgerQiSlot(effectiveSlot);
            await reconcileSlotRecentTxs(effectiveSlot, {
                quaiAddresses: getConfiguredQuaiAddrs(),
                includeHistoryImport: true
            }).catch(() => {});
            res.json({
                success: true,
                slot: effectiveSlot,
                paymentCode: synced.paymentCode,
                receiveAddress: synced.receiveAddress,
                spendableQi: synced.spendableQi,
                lockedQi: synced.lockedQi,
                totalQi: synced.totalQi,
                utxoCount: synced.utxoCount,
                lockedUtxoCount: synced.lockedUtxoCount,
                nearestUnlockBlock: synced.nearestUnlockBlock,
                denominationDistribution: synced.denominationDistribution,
                openChannels: synced.openChannels,
                unscannedMailboxSenders: synced.unscannedMailboxSenders,
                blockNumber: synced.blockNumber,
                syncedAt: synced.syncedAt,
                hardwareBacked: true
            });
        } catch (err) {
            console.error('Ledger Qi sync error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to sync Ledger Qi UTXOs.' });
        }
    });

    // 43. Prepare BIP-47 Receive Channel Scan
    app.post('/api/ledger/qi/bip47-prepare-scan', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', counterpartyPaymentCode, startIndex = 0, count = 20 } = req.body || {};
            const key = slot === 'derived' ? 'derived' : 'main';
            const store = loadLedgerQiStore();
            const cfg = store[key];
            if (!cfg) return res.status(400).json({ error: `Ledger Qi slot "${key}" not linked.` });

            const parsed = parseCounterpartyPaymentCode(counterpartyPaymentCode);
            const start = Math.max(0, parseInt(startIndex, 10) || 0);
            const n = Math.min(50, Math.max(1, parseInt(count, 10) || 20));
            const bip47Node = quais.HDNodeVoidWallet.fromExtendedKey(cfg.bip47Xpub);
            const indices = [];
            for (let i = start; i < start + n; i++) {
                const child = bip47Node.deriveChild(i);
                indices.push({ index: i, selfPubKey33Hex: child.publicKey });
            }

            res.json({
                success: true,
                slot: key,
                account: cfg.account || 0,
                counterpartyPaymentCode: parsed.paymentCode,
                senderNotifPub65Hex: parsed.notifPub65Hex,
                indices
            });
        } catch (err) {
            res.status(400).json({ error: err.message || 'Failed to prepare BIP-47 scan.' });
        }
    });

    // 44. Commit BIP-47 Receive Channel Scan
    app.post('/api/ledger/qi/bip47-commit-scan', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', counterpartyPaymentCode, entries = [] } = req.body || {};
            const key = slot === 'derived' ? 'derived' : 'main';
            const store = loadLedgerQiStore();
            const cfg = store[key];
            if (!cfg) return res.status(400).json({ error: `Ledger Qi slot "${key}" not linked.` });

            const parsed = parseCounterpartyPaymentCode(counterpartyPaymentCode);
            const bip47Node = quais.HDNodeVoidWallet.fromExtendedKey(cfg.bip47Xpub);

            const derivedEntries = [];
            for (const e of entries) {
                const idx = parseInt(e.index, 10);
                if (!Number.isFinite(idx) || idx < 0 || !e.sharedSecretHex) continue;
                const selfPub33 = bip47Node.deriveChild(idx).publicKey;
                const stealth = deriveStealthQiFromSharedSecret(selfPub33, e.sharedSecretHex);
                if (!stealth.isCyprus1) continue;
                derivedEntries.push({
                    address: stealth.address,
                    pubKey: stealth.pubKey,
                    index: idx,
                    senderNotifPub65Hex: parsed.notifPub65Hex,
                    sharedSecretHex: e.sharedSecretHex
                });
            }

            addLedgerQiBip47ReceiveAddresses(key, parsed.paymentCode, derivedEntries);
            const synced = await syncLedgerQiSlot(key);
            res.json({
                success: true,
                slot: key,
                addedCyprus1Addresses: derivedEntries.length,
                ...synced
            });
        } catch (err) {
            console.error('Ledger Qi BIP-47 commit error:', err);
            res.status(500).json({ error: err.message || 'Failed to commit BIP-47 scan.' });
        }
    });

    // 45. Prepare BIP-47 Send Addresses
    app.post('/api/ledger/qi/bip47-prepare-send', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { receiverPaymentCode, startIndex = 0, count = 25 } = req.body || {};
            const parsed = parseCounterpartyPaymentCode(receiverPaymentCode);
            const node = quais.HDNodeVoidWallet.fromExtendedKey(parsed.xpub);
            const start = Math.max(0, parseInt(startIndex, 10) || 0);
            const n = Math.min(80, Math.max(1, parseInt(count, 10) || 25));

            const targets = [];
            for (let i = start; i < start + n; i++) {
                const child = node.deriveChild(i);
                targets.push({
                    index: i,
                    recipientPub33Hex: child.publicKey,
                    recipientPub65Hex: decompressPubkeyHex(child.publicKey)
                });
            }

            res.json({
                success: true,
                receiverPaymentCode: parsed.paymentCode,
                targets
            });
        } catch (err) {
            res.status(400).json({ error: err.message || 'Invalid recipient Payment Code.' });
        }
    });

    // 46. Derive Recipient Stealth Qi Addresses
    app.post('/api/ledger/qi/bip47-derive-send', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { entries = [] } = req.body || {};
            const rpc = createProvider();
            const cyprus1 = [];
            for (const e of entries) {
                if (!e.recipientPub33Hex || !e.sharedSecretHex) continue;
                const stealth = deriveStealthQiFromSharedSecret(e.recipientPub33Hex, e.sharedSecretHex);
                if (!stealth.isCyprus1) continue;
                cyprus1.push({ index: e.index, address: stealth.address, pubKey: stealth.pubKey });
            }
            const unused = [];
            for (const c of cyprus1) {
                try {
                    const outs = await rpc.getOutpointsByAddress(c.address);
                    if (!outs || outs.length === 0) unused.push(c.address);
                } catch (_) {
                    unused.push(c.address);
                }
            }
            res.json({ success: true, addresses: unused.length > 0 ? unused : cyprus1.map(c => c.address) });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to derive stealth send addresses.' });
        }
    });

    // 47. Prepare Unsigned Ledger Qi Transaction
    app.post('/api/ledger/qi/prepare-tx', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const {
                slot = 'main',
                mode = 'send',
                amount,
                sendAddresses = [],
                toQuaiAddress = null,
                maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
                maxDenominationAggregate = 6
            } = req.body || {};

            const prepared = await prepareUnsignedLedgerQiTx({
                slot: slot === 'derived' ? 'derived' : 'main',
                mode,
                amountQi: amount,
                sendAddresses,
                toQuaiAddress,
                maxSlippageBps: Math.max(0, Math.min(5000, parseInt(maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS)),
                maxDenominationAggregate: parseInt(maxDenominationAggregate, 10) || 6
            });

            res.json({ success: true, ...prepared });
        } catch (err) {
            console.error('Ledger Qi prepare-tx error:', err);
            res.status(err.neededSendAddressCount ? 409 : 400).json({
                error: err.shortMessage || err.message || 'Failed to prepare Ledger Qi transaction.',
                neededSendAddressCount: err.neededSendAddressCount || undefined
            });
        }
    });

    // 48. Compute MuSig2 Round 2 Parameters
    app.post('/api/ledger/qi/musig-round2', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { txHashHex, inputPubKeysHex, pubNoncesHex } = req.body || {};
            const params = computeMuSig2Round2Params({ txHashHex, inputPubKeysHex, pubNoncesHex });
            res.json({ success: true, ...params });
        } catch (err) {
            console.error('Ledger Qi musig-round2 error:', err);
            res.status(400).json({ error: err.message || 'Failed to compute MuSig2 Round 2 parameters.' });
        }
    });

    // 49. Verify Ledger Schnorr / MuSig2 Signature & Broadcast Qi Transaction
    app.post('/api/ledger/qi/broadcast-tx', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const {
                slot = 'main',
                mode = 'send',
                toLabel = '',
                amountLabel = '',
                unsignedTxPayload,
                txHashHex,
                inputPubKeysHex,
                signatureHex = null,
                pubNoncesHex = null,
                partialSigsHex = null
            } = req.body || {};

            const result = await finalizeAndBroadcastLedgerQiTx({
                unsignedTxPayload,
                txHashHex,
                inputPubKeysHex,
                signatureHex,
                pubNoncesHex,
                partialSigsHex
            });

            const key = slot === 'derived' ? 'derived' : 'main';
            const txTypeMap = {
                send: 'send-qi',
                'convert-to-quai': 'convert-qi-to-quai',
                wrap: 'wrap-qi',
                aggregate: 'aggregate-qi'
            };
            recordQiLocalTx(key, {
                type: txTypeMap[mode] || 'send-qi',
                hash: result.hash,
                amount: amountLabel || 'Qi',
                to: toLabel || '',
                status: mode === 'convert-to-quai' ? 'lockup' : 'confirmed',
                explorerUrl: result.explorerUrl
            });

            res.json({ success: true, ...result });
        } catch (err) {
            console.error('Ledger Qi broadcast-tx error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to broadcast Ledger Qi transaction.' });
        }
    });

    // 50. Unlink Ledger Native Qi Public Metadata
    app.post('/api/ledger/qi/unlink', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            removeLedgerQiStore();
            res.json({ success: true });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to unlink Ledger Qi.' });
        }
    });

    // 51. List Multi-Block Interval Conversions (Pelagus-style Prime Block batching)
    app.get('/api/qi/intervals', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            res.json({ success: true, plans: loadIntervalPlans() });
        } catch (err) {
            res.status(500).json({ error: err.message || 'Failed to list interval plans.' });
        }
    });

    // 52. Start Multi-Block Interval Conversion
    app.post('/api/qi/intervals/start', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const {
                direction = 'quai-to-qi',
                slot = 'main',
                quaiSource = 'main',
                toAddress,
                amountPerTx,
                maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
                transactionCount = 4,
                intervalMinutes = 15,
                password,
                bip39Passphrase
            } = req.body || {};

            const slippage = Math.max(0, Math.min(5000, parseInt(maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS));
            const walletType = getWalletType(process.env);
            const activeMode = ctx.getActiveQiMode();

            if (walletType === 'ledger') {
                let resolvedTo = toAddress ? String(toAddress).trim() : '';
                if (!resolvedTo) {
                    if (direction === 'quai-to-qi') {
                        resolvedTo = resolveLedgerDefaultDestQi(quaiSource);
                    } else {
                        resolvedTo = quaiSource === 'derived'
                            ? (process.env.DERIVED_ADDRESS || process.env.MAIN_ADDRESS || '')
                            : (process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS || '');
                    }
                }
                const targetSlot = activeMode === 'companion' ? 'companion' : (quaiSource === 'derived' ? 'derived' : 'main');
                const plan = createLedgerIntervalPlan({
                    direction,
                    quaiSource,
                    slot: targetSlot,
                    toAddress: resolvedTo,
                    amountPerTx,
                    maxSlippageBps: slippage,
                    transactionCount,
                    intervalMinutes
                });
                return res.json({
                    success: true,
                    requiresLedgerSign: true,
                    plan,
                    ledgerTxParams: direction === 'quai-to-qi' ? {
                        source: plan.quaiSource,
                        toAddress: plan.toAddress,
                        amount: plan.amountPerTx,
                        data: encodeQuaiToQiSlippageHex(slippage),
                        gasLimit: CONVERT_QUAI_TO_QI_GAS_LIMIT.toString()
                    } : null
                });
            }

            if (walletType === 'onekey') {
                return res.status(400).json({ error: 'OneKey Classic 1S watch-only mode cannot sign conversion intervals.' });
            }

            const phrase = ctx.resolveSeedFromSessionOrPassword(req, res, password);
            if (!phrase) return;

            const session = ctx.getSession();
            const isDerivedQuai = walletType === 'software' && quaiSource === 'derived';
            let usedBip39 = '';
            if (isDerivedQuai) {
                usedBip39 = (bip39Passphrase !== undefined && bip39Passphrase !== null)
                    ? String(bip39Passphrase)
                    : (session.bip39Passphrase !== null ? session.bip39Passphrase : '');
                const check = await verifyDerivedPassphrase(phrase, usedBip39, process.env.DERIVED_ADDRESS);
                if (!check.valid) {
                    return res.status(401).json({ error: 'Incorrect BIP-39 Passphrase / Passphrase BIP-39 incorreta.', requiresBip39: true });
                }
                session.bip39Passphrase = usedBip39;
            }

            let resolvedTo = toAddress ? String(toAddress).trim() : '';
            if (!resolvedTo) {
                if (direction === 'quai-to-qi') {
                    const qiDerived = await deriveQiWallet(phrase, usedBip39);
                    resolvedTo = qiDerived.receiveAddress;
                    saveQiPublicCacheEntry(isDerivedQuai ? 'derived' : 'main', {
                        paymentCode: qiDerived.paymentCode,
                        receiveAddress: resolvedTo
                    });
                } else {
                    const qhd = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase, usedBip39));
                    resolvedTo = (await qhd.getNextAddress(0, quais.Zone.Cyprus1)).address;
                }
            }

            const targetSlot = activeMode === 'companion' ? 'companion' : (slot === 'derived' ? 'derived' : 'main');
            const plan = await startSoftwareIntervalConversion({
                direction,
                quaiSource,
                slot: targetSlot,
                toAddress: resolvedTo,
                amountPerTx,
                maxSlippageBps: slippage,
                transactionCount,
                intervalMinutes,
                phrase,
                bip39Passphrase: usedBip39,
                isSessionActiveFn: () => ctx.getSession().decryptedPhrase !== null,
                touchSessionFn: () => ctx.touchSession()
            });

            res.json({ success: true, requiresLedgerSign: false, plan });
        } catch (err) {
            console.error('Qi interval start error:', err);
            res.status(400).json({ error: err.shortMessage || err.message || 'Failed to start interval conversion.' });
        }
    });

    // 53. Advance Guided Ledger Interval Plan after device signing
    app.post('/api/qi/intervals/:id/record-tx', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { hash, amount, explorerUrl } = req.body || {};
            const plan = recordLedgerIntervalTx(req.params.id, { hash, amount, explorerUrl });
            res.json({ success: true, plan });
        } catch (err) {
            res.status(400).json({ error: err.message || 'Failed to record interval batch.' });
        }
    });

    // 54. Cancel Interval Conversion Plan
    app.post('/api/qi/intervals/:id/cancel', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const plan = cancelIntervalPlan(req.params.id);
            if (!plan) return res.status(404).json({ error: 'Interval plan not found.' });
            res.json({ success: true, plan });
        } catch (err) {
            res.status(400).json({ error: err.message || 'Failed to cancel interval plan.' });
        }
    });

    // 55. Quick Reconcile Recent Qi Activity Status (without full UTXO scan)
    app.post('/api/qi/reconcile', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { slot = 'main', includeHistoryImport = true } = req.body || {};
            const mode = ctx.getActiveQiMode();
            const targetSlot = mode === 'companion' ? 'companion' : (slot === 'derived' ? 'derived' : 'main');
            const quaiAddrs = getConfiguredQuaiAddrs();
            const updated = await reconcileSlotRecentTxs(targetSlot, {
                quaiAddresses: quaiAddrs,
                includeHistoryImport: Boolean(includeHistoryImport)
            });
            res.json({
                success: true,
                slot: targetSlot,
                recentTxs: updated?.recentTxs || []
            });
        } catch (err) {
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to reconcile Qi activity.' });
        }
    });
}

module.exports = { registerQiRoutes };
