// routes/hardware.js
// OneKey Classic 1S, Bridge Proxy, and Ledger Native QUAI Routes
const express = require('express');
const axios = require('axios');
const quais = require('quais');
const { ONEKEY_BRIDGE_URL } = require('../core/config');
const {
    isHardwareWallet,
    isLedgerWallet,
    getHardwareMetadata,
    loadWalletEnv,
    saveHardwareWalletEnv,
    saveLedgerWalletEnv
} = require('../core/storage');
const {
    QUAI_CHAIN_ID,
    formatQuaiExact,
    createProvider,
    resolveOneKeyCyprus1Address,
    buildUnsignedQuaiTx,
    serializeUnsignedQuaiProtoTx,
    assembleSignedQuaiProtoTx,
    broadcastSignedTx,
    waitWithTimeout,
    getExplorerTxUrl
} = require('../core/quai');
const {
    CONVERT_QUAI_TO_QI_GAS_LIMIT,
    WRAPPED_QI_CONTRACT_ADDRESS,
    WRAPPED_QI_ABI,
    recordQiLocalTx
} = require('../core/qi');
const { loadLedgerQiStore } = require('../core/ledger-qi');

function registerHardwareRoutes(app, ctx) {
    // ==========================================
    // ONEKEY HARDWARE WALLET API ROUTES
    // ==========================================

    // 11. Derive Quai Cyprus-1 addresses from OneKey account public keys
    app.post('/api/onekey/derive', (req, res) => {
        try {
            const { main, derived } = req.body || {};
            if (!main || (!main.xpub && (!main.publicKey || !main.chainCode))) {
                return res.status(400).json({
                    error: 'Main OneKey account public key (or xpub) is required / Chave pública da carteira principal OneKey é obrigatória.'
                });
            }

            const resolvedMain = resolveOneKeyCyprus1Address(main);
            let resolvedDerived = null;
            if (derived && (derived.xpub || (derived.publicKey && derived.chainCode))) {
                resolvedDerived = resolveOneKeyCyprus1Address(derived);
            }

            res.json({ success: true, main: resolvedMain, derived: resolvedDerived });
        } catch (err) {
            console.error('OneKey derive error:', err);
            res.status(400).json({ error: err.message || 'Failed to derive Quai Cyprus-1 address from OneKey public key.' });
        }
    });

    // 12. Save OneKey Hardware Wallet setup
    app.post('/api/onekey/setup', (req, res) => {
        try {
            if (loadWalletEnv(ctx.clearSession)) {
                return res.status(409).json({
                    error: 'A wallet is already configured. Remove the current wallet before connecting OneKey / Já existe uma carteira configurada. Exclua a carteira atual antes de conectar a OneKey.'
                });
            }

            const { main, derived, device = {} } = req.body || {};
            if (!main || (!main.xpub && (!main.publicKey || !main.chainCode))) {
                return res.status(400).json({
                    error: 'Main OneKey public key material is required / Chave pública da carteira principal OneKey é obrigatória.'
                });
            }

            const resolvedMain = resolveOneKeyCyprus1Address(main);
            let resolvedDerived = null;
            if (derived && (derived.xpub || (derived.publicKey && derived.chainCode))) {
                resolvedDerived = resolveOneKeyCyprus1Address(derived);
            }

            saveHardwareWalletEnv({
                mainAddress: resolvedMain.address,
                mainDerivationPath: resolvedMain.path,
                mainXpub: main.xpub || '',
                derivedAddress: resolvedDerived ? resolvedDerived.address : '',
                derivedDerivationPath: resolvedDerived ? resolvedDerived.path : '',
                derivedXpub: derived && derived.xpub ? derived.xpub : '',
                vendor: device.vendor || 'OneKey',
                model: device.model || 'Classic 1S',
                label: device.label || 'OneKey Classic 1S',
                deviceId: device.deviceId || '',
                firmwareVersion: device.firmwareVersion || ''
            });

            ctx.clearSession();

            res.json({
                success: true,
                walletType: 'onekey',
                mainAddress: resolvedMain.address,
                derivedAddress: resolvedDerived ? resolvedDerived.address : null,
                mainDerivationPath: resolvedMain.path,
                derivedDerivationPath: resolvedDerived ? resolvedDerived.path : null,
                hardware: getHardwareMetadata(process.env)
            });
        } catch (err) {
            console.error('OneKey setup error:', err);
            res.status(500).json({ error: err.message || 'OneKey setup failed / Falha na configuração da OneKey.' });
        }
    });

    // 13. Add or update Passphrase address for OneKey
    app.post('/api/onekey/update-derived', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!isHardwareWallet(process.env)) {
                return res.status(400).json({ error: 'Active wallet is not a OneKey hardware wallet.' });
            }

            const { derived } = req.body || {};
            if (!derived || (!derived.xpub && (!derived.publicKey || !derived.chainCode))) {
                return res.status(400).json({ error: 'Derived OneKey public key (or xpub) is required.' });
            }

            const resolvedDerived = resolveOneKeyCyprus1Address(derived);
            if (resolvedDerived.address.toLowerCase() === (process.env.MAIN_ADDRESS || '').toLowerCase()) {
                return res.status(400).json({
                    error: 'Derived address matches the Main address. Make sure you entered a non-empty Passphrase on Web and confirmed on your OneKey Classic 1S / O endereço derivado ficou igual ao Principal. Verifique se digitou a Passphrase na Web e confirmou na OneKey Classic 1S.'
                });
            }

            saveHardwareWalletEnv({
                mainAddress: process.env.MAIN_ADDRESS,
                mainDerivationPath: process.env.MAIN_DERIVATION_PATH || "m/44'/994'/0'/0/0",
                mainXpub: process.env.MAIN_XPUB || '',
                derivedAddress: resolvedDerived.address,
                derivedDerivationPath: resolvedDerived.path,
                derivedXpub: derived.xpub || '',
                vendor: process.env.HW_VENDOR || 'OneKey',
                model: process.env.HW_MODEL || 'Classic 1S',
                label: process.env.HW_LABEL || 'OneKey Classic 1S',
                deviceId: process.env.HW_DEVICE_ID || '',
                firmwareVersion: process.env.HW_FIRMWARE_VERSION || ''
            });

            res.json({
                success: true,
                derivedAddress: resolvedDerived.address,
                derivedDerivationPath: resolvedDerived.path,
                hardware: getHardwareMetadata(process.env)
            });
        } catch (err) {
            console.error('OneKey update-derived error:', err);
            res.status(500).json({ error: err.message || 'Failed to update OneKey passphrase address.' });
        }
    });

    // 14. Prepare unsigned Quai Cyprus-1 tx for OneKey
    app.post('/api/onekey/prepare-tx', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!isHardwareWallet(process.env)) {
                return res.status(400).json({ error: 'Active wallet is not a OneKey hardware wallet.' });
            }

            const { source = 'main', toAddress, amount } = req.body || {};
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

            const fromAddress = source === 'derived' ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;
            const derivationPath = source === 'derived'
                ? process.env.DERIVED_DERIVATION_PATH
                : process.env.MAIN_DERIVATION_PATH;

            if (!fromAddress || !derivationPath) {
                return res.status(400).json({
                    error: 'Source OneKey address or derivation path not configured / Endereço de origem ou caminho de derivação OneKey não configurado.'
                });
            }

            const prepared = await buildUnsignedQuaiTx({
                from: fromAddress,
                to: toAddress,
                valueWei: amountToSendWei
            });

            if (amountToSendWei + prepared.fee.estimatedFeeWei > prepared.balanceWei) {
                return res.status(400).json({
                    error: `Insufficient balance for amount + gas fee (~${prepared.fee.estimatedFeeQuai} QUAI). Max sendable: ${prepared.fee.maxSendableQuai} QUAI / Saldo insuficiente para valor + taxa (~${prepared.fee.estimatedFeeQuai} QUAI). Máximo enviável: ${prepared.fee.maxSendableQuai} QUAI.`
                });
            }

            res.json({
                success: true,
                tx: {
                    from: prepared.from,
                    to: prepared.to,
                    valueWei: prepared.valueWei.toString(),
                    amountQuai: normalizedAmount,
                    nonce: prepared.nonce,
                    gasLimit: prepared.gasLimit.toString(),
                    gasPriceWei: prepared.gasPrice.toString(),
                    estimatedFeeQuai: prepared.fee.estimatedFeeQuai,
                    chainId: prepared.chainId,
                    derivationPath,
                    isHiddenWallet: source === 'derived'
                },
                firmwareWarning: 'Chain ID 9 is currently mapped to TUBQ (Ubiq) in outdated OneKey Classic 1S firmware and awaits an official OneKey firmware update for Quai Network.'
            });
        } catch (err) {
            console.error('OneKey prepare-tx error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to prepare Quai transaction for OneKey.' });
        }
    });

    // 15. Broadcast raw transaction signed by OneKey
    app.post('/api/onekey/broadcast-tx', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            const { signedTx } = req.body || {};
            if (!signedTx || typeof signedTx !== 'string' || !signedTx.startsWith('0x')) {
                return res.status(400).json({ error: 'Invalid signed transaction hex payload.' });
            }

            const tx = await broadcastSignedTx(signedTx);
            const explorerTxUrl = getExplorerTxUrl(tx.hash);

            try {
                const receipt = await waitWithTimeout(tx, 1, ctx.TX_WAIT_TIMEOUT_MS);
                return res.json({
                    success: true,
                    pending: false,
                    hash: tx.hash,
                    blockNumber: receipt.blockNumber,
                    explorerUrl: explorerTxUrl
                });
            } catch (waitErr) {
                if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
                    return res.status(202).json({
                        success: true,
                        pending: true,
                        hash: tx.hash,
                        explorerUrl: explorerTxUrl,
                        message: 'Transaction broadcast, still awaiting confirmation on QuaiScan / Transação transmitida, aguardando confirmação no QuaiScan.'
                    });
                }
                throw waitErr;
            }
        } catch (err) {
            console.error('OneKey broadcast-tx error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to broadcast OneKey signed transaction.' });
        }
    });

    // 16. Strict local OneKey Bridge proxy
    const bridgeTextParser = express.text({ type: '*/*', limit: '64kb' });
    async function forwardOneKeyBridge(req, res, targetPath) {
        try {
            const response = await axios.post(`${ONEKEY_BRIDGE_URL}${targetPath}`, req.body || '', {
                headers: {
                    'Content-Type': 'text/plain',
                    Origin: 'https://wallet.onekey.so'
                },
                timeout: 120000,
                responseType: 'text',
                transformResponse: [(data) => data],
                validateStatus: () => true
            });
            res.status(response.status).type('text/plain').send(response.data);
        } catch (err) {
            const msg = err.code === 'ECONNREFUSED'
                ? `OneKey Bridge not running at ${ONEKEY_BRIDGE_URL}. Start OneKey Bridge or use direct WebUSB mode / OneKey Bridge não encontrado em ${ONEKEY_BRIDGE_URL}. Inicie o OneKey Bridge ou use o modo WebUSB direto.`
                : (err.message || 'OneKey Bridge request failed');
            res.status(502).type('text/plain').send(msg);
        }
    }

    app.post('/api/onekey/bridge-proxy/enumerate', bridgeTextParser, (req, res) => {
        forwardOneKeyBridge(req, res, '/enumerate');
    });
    app.post('/api/onekey/bridge-proxy/acquire/:devicePath/:previous', bridgeTextParser, (req, res) => {
        const devPath = encodeURIComponent(req.params.devicePath);
        const prev = encodeURIComponent(req.params.previous);
        forwardOneKeyBridge(req, res, `/acquire/${devPath}/${prev}`);
    });
    app.post('/api/onekey/bridge-proxy/release/:session', bridgeTextParser, (req, res) => {
        const session = encodeURIComponent(req.params.session);
        forwardOneKeyBridge(req, res, `/release/${session}`);
    });
    app.post('/api/onekey/bridge-proxy/call/:session', bridgeTextParser, (req, res) => {
        const session = encodeURIComponent(req.params.session);
        forwardOneKeyBridge(req, res, `/call/${session}`);
    });

    // ==========================================
    // LEDGER HARDWARE WALLET (NATIVE QUAI PROTOBUF) API ROUTES
    // ==========================================

    // 22. Derive Quai Cyprus-1 addresses from Ledger Quai app
    app.post('/api/ledger/derive', (req, res) => {
        try {
            const { main, derived, account = 0 } = req.body || {};
            const accountIdx = Math.max(0, parseInt(account, 10) || 0);
            const hasMain = Boolean(main && main.publicKey && main.chainCode);
            const hasDerived = Boolean(derived && derived.publicKey && derived.chainCode);
            if (!hasMain && !hasDerived) {
                return res.status(400).json({
                    error: 'Ledger account public key and chain code are required / Chave pública e chain code da Ledger são obrigatórios.'
                });
            }

            const resolvedMain = hasMain ? resolveOneKeyCyprus1Address({ ...main, account: accountIdx }) : null;
            const resolvedDerived = hasDerived ? resolveOneKeyCyprus1Address({ ...derived, account: accountIdx }) : null;

            res.json({ success: true, main: resolvedMain, derived: resolvedDerived });
        } catch (err) {
            console.error('Ledger derive error:', err);
            res.status(400).json({ error: err.message || 'Failed to derive Quai Cyprus-1 address from Ledger public key.' });
        }
    });

    // 23. Save Ledger Hardware Wallet setup
    app.post('/api/ledger/setup', (req, res) => {
        try {
            if (loadWalletEnv(ctx.clearSession)) {
                return res.status(409).json({
                    error: 'A wallet is already configured. Remove the current wallet before connecting Ledger / Já existe uma carteira configurada. Exclua a carteira atual antes de conectar a Ledger.'
                });
            }

            const { main, derived, device = {} } = req.body || {};
            const hasMain = Boolean(main && main.publicKey && main.chainCode);
            const hasDerived = Boolean(derived && derived.publicKey && derived.chainCode);
            if (!hasMain && !hasDerived) {
                return res.status(400).json({
                    error: 'At least one Ledger wallet (Main or Passphrase) is required / Leia ao menos uma carteira (Principal ou Passphrase) na Ledger.'
                });
            }

            const resolvedMain = hasMain ? resolveOneKeyCyprus1Address({ ...main, account: Number(main.account || 0) }) : null;
            const resolvedDerived = hasDerived ? resolveOneKeyCyprus1Address({ ...derived, account: Number(derived.account || 0) }) : null;

            saveLedgerWalletEnv({
                mainAddress: resolvedMain ? resolvedMain.address : '',
                mainDerivationPath: resolvedMain ? resolvedMain.path : '',
                derivedAddress: resolvedDerived ? resolvedDerived.address : '',
                derivedDerivationPath: resolvedDerived ? resolvedDerived.path : '',
                vendor: 'Ledger',
                model: device.model || 'Nano S Plus',
                label: device.label || `Ledger ${device.model || 'Nano S Plus'}`,
                deviceId: device.deviceId || '',
                firmwareVersion: device.firmwareVersion || ''
            });

            ctx.clearSession();

            res.json({
                success: true,
                walletType: 'ledger',
                mainAddress: resolvedMain ? resolvedMain.address : null,
                derivedAddress: resolvedDerived ? resolvedDerived.address : null,
                mainDerivationPath: resolvedMain ? resolvedMain.path : null,
                derivedDerivationPath: resolvedDerived ? resolvedDerived.path : null,
                hardware: getHardwareMetadata(process.env)
            });
        } catch (err) {
            console.error('Ledger setup error:', err);
            res.status(500).json({ error: err.message || 'Ledger setup failed / Falha na configuração da Ledger.' });
        }
    });

    // 24. Link or update Main or Passphrase address for Ledger
    app.post('/api/ledger/update-derived', (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!isLedgerWallet(process.env)) {
                return res.status(400).json({ error: 'Active wallet is not a Ledger hardware wallet.' });
            }

            const { main, derived } = req.body || {};
            const updatingMain = Boolean(main && main.publicKey && main.chainCode);
            const updatingDerived = Boolean(derived && derived.publicKey && derived.chainCode);
            if (!updatingMain && !updatingDerived) {
                return res.status(400).json({ error: 'Ledger public key and chain code are required.' });
            }

            let nextMainAddr = process.env.MAIN_ADDRESS || '';
            let nextMainPath = process.env.MAIN_DERIVATION_PATH || '';
            let nextDerivedAddr = process.env.DERIVED_ADDRESS || '';
            let nextDerivedPath = process.env.DERIVED_DERIVATION_PATH || '';

            if (updatingMain) {
                const resolvedMain = resolveOneKeyCyprus1Address({ ...main, account: Number(main.account || 0) });
                if (nextDerivedAddr && resolvedMain.address.toLowerCase() === nextDerivedAddr.toLowerCase()) {
                    return res.status(400).json({
                        error: 'Read address matches the Passphrase wallet. Unlock your Ledger with your Main PIN (no passphrase) first / O endereço lido é igual ao da Passphrase. Desbloqueie a Ledger com o PIN Principal (sem passphrase) antes.'
                    });
                }
                nextMainAddr = resolvedMain.address;
                nextMainPath = resolvedMain.path;
            }

            if (updatingDerived) {
                const resolvedDerived = resolveOneKeyCyprus1Address({ ...derived, account: Number(derived.account || 0) });
                if (nextMainAddr && resolvedDerived.address.toLowerCase() === nextMainAddr.toLowerCase()) {
                    return res.status(400).json({
                        error: 'Derived address matches the Main address. Unlock your Ledger with your Passphrase (secondary PIN or temporary passphrase) first / O endereço derivado ficou igual ao Principal. Desbloqueie sua Ledger com a Passphrase (25ª palavra / PIN secundário) antes de ler.'
                    });
                }
                nextDerivedAddr = resolvedDerived.address;
                nextDerivedPath = resolvedDerived.path;
            }

            saveLedgerWalletEnv({
                mainAddress: nextMainAddr,
                mainDerivationPath: nextMainPath,
                derivedAddress: nextDerivedAddr,
                derivedDerivationPath: nextDerivedPath,
                vendor: 'Ledger',
                model: process.env.HW_MODEL || 'Nano S Plus',
                label: process.env.HW_LABEL || 'Ledger Nano S Plus',
                deviceId: process.env.HW_DEVICE_ID || '',
                firmwareVersion: process.env.HW_FIRMWARE_VERSION || ''
            });

            res.json({
                success: true,
                mainAddress: nextMainAddr || null,
                mainDerivationPath: nextMainPath || null,
                derivedAddress: nextDerivedAddr || null,
                derivedDerivationPath: nextDerivedPath || null,
                hardware: getHardwareMetadata(process.env)
            });
        } catch (err) {
            console.error('Ledger update-derived error:', err);
            res.status(500).json({ error: err.message || 'Failed to update Ledger wallet address.' });
        }
    });

    // 25. Prepare unsigned native Quai Protobuf transaction for Ledger signing
    app.post('/api/ledger/prepare-tx', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!isLedgerWallet(process.env)) {
                return res.status(400).json({ error: 'Active wallet is not a Ledger hardware wallet.' });
            }

            const { source = 'main', toAddress, amount, data = '0x', gasLimit: customGasLimit } = req.body || {};
            if (!toAddress || !quais.isAddress(toAddress)) {
                return res.status(400).json({ error: 'Invalid destination Quai/Qi address / Endereço Quai/Qi inválido.' });
            }

            const cleanData = (typeof data === 'string' && /^0x[0-9a-fA-F]*$/.test(data.trim())) ? data.trim() : '0x';
            const isContractOrConversion = cleanData !== '0x' || quais.isQiAddress(toAddress);

            const normalizedAmount = amount !== undefined && amount !== null && String(amount).trim() !== ''
                ? String(amount).trim().replace(',', '.')
                : (isContractOrConversion ? '0' : '');
            if (normalizedAmount === '' || isNaN(parseFloat(normalizedAmount)) || (!isContractOrConversion && parseFloat(normalizedAmount) <= 0) || parseFloat(normalizedAmount) < 0) {
                return res.status(400).json({ error: 'Invalid transfer amount / Valor de transferência inválido.' });
            }

            let amountToSendWei;
            try {
                amountToSendWei = quais.parseQuai(normalizedAmount);
            } catch (_) {
                return res.status(400).json({ error: 'Invalid transfer amount format / Formato de valor inválido.' });
            }

            const fromAddress = source === 'derived' ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;
            const derivationPath = source === 'derived'
                ? process.env.DERIVED_DERIVATION_PATH
                : process.env.MAIN_DERIVATION_PATH;

            if (!fromAddress || !derivationPath) {
                return res.status(400).json({
                    error: 'Source Ledger address or derivation path not configured / Endereço de origem ou caminho de derivação Ledger não configurado.'
                });
            }

            const prepared = await buildUnsignedQuaiTx({
                from: fromAddress,
                to: toAddress,
                valueWei: amountToSendWei
            });

            let finalGasLimit = prepared.gasLimit;
            if (customGasLimit !== undefined && customGasLimit !== null && String(customGasLimit).trim() !== '') {
                try {
                    const parsedLimit = BigInt(customGasLimit);
                    if (parsedLimit >= 21000n && parsedLimit <= 10000000n) {
                        finalGasLimit = parsedLimit;
                    }
                } catch (_) {}
            } else if (quais.isQiAddress(toAddress)) {
                finalGasLimit = CONVERT_QUAI_TO_QI_GAS_LIMIT;
            }

            const finalEstimatedFeeWei = (finalGasLimit * prepared.gasPrice * 115n) / 100n;
            if (amountToSendWei + finalEstimatedFeeWei > prepared.balanceWei) {
                return res.status(400).json({
                    error: `Insufficient balance for amount + gas fee (~${formatQuaiExact(finalEstimatedFeeWei)} QUAI) / Saldo insuficiente para valor + taxa (~${formatQuaiExact(finalEstimatedFeeWei)} QUAI).`
                });
            }

            const serialized = serializeUnsignedQuaiProtoTx({
                from: prepared.from,
                to: prepared.to,
                valueWei: prepared.valueWei,
                gasPrice: prepared.gasPrice,
                gasLimit: finalGasLimit,
                nonce: prepared.nonce,
                chainId: prepared.chainId,
                data: cleanData
            });

            res.json({
                success: true,
                tx: {
                    from: prepared.from,
                    to: prepared.to,
                    valueWei: prepared.valueWei.toString(),
                    amountQuai: normalizedAmount,
                    nonce: prepared.nonce,
                    gasLimit: finalGasLimit.toString(),
                    gasPriceWei: prepared.gasPrice.toString(),
                    estimatedFeeQuai: formatQuaiExact(finalEstimatedFeeWei),
                    chainId: prepared.chainId,
                    data: cleanData,
                    derivationPath,
                    isHiddenWallet: source === 'derived',
                    rawTxHex: serialized.rawTxHex,
                    unsignedHash: serialized.unsignedHash
                }
            });
        } catch (err) {
            console.error('Ledger prepare-tx error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to prepare Quai Protobuf transaction for Ledger.' });
        }
    });

    function recordLedgerBroadcastQiActivity({ txParams, txHash, blockNumber = null, pending = false }) {
        try {
            const toAddr = String(txParams?.to || '').trim();
            if (!toAddr) return;

            const mode = ctx.getActiveQiMode();
            const fromLower = String(txParams?.from || '').toLowerCase();
            const isDerivedFrom = Boolean(process.env.DERIVED_ADDRESS && fromLower === process.env.DERIVED_ADDRESS.toLowerCase());
            let slotKey = isDerivedFrom ? 'derived' : 'main';
            if (mode === 'companion') {
                slotKey = 'companion';
            } else if (mode === 'ledger-qi') {
                const lqStore = loadLedgerQiStore();
                if (!lqStore[slotKey]) {
                    slotKey = lqStore.derived ? 'derived' : (lqStore.main ? 'main' : slotKey);
                }
            }

            const explorerUrl = getExplorerTxUrl(txHash);
            if (quais.isQiAddress(toAddr)) {
                const amtQuai = formatQuaiExact(BigInt(txParams.valueWei || 0));
                recordQiLocalTx(slotKey, {
                    type: 'convert-quai-to-qi',
                    hash: txHash,
                    from: txParams.from || null,
                    amount: `${amtQuai} QUAI → Qi`,
                    to: toAddr,
                    blockNumber,
                    status: pending ? 'pending' : 'lockup',
                    explorerUrl
                });
                return;
            }

            if (toAddr.toLowerCase() === WRAPPED_QI_CONTRACT_ADDRESS.toLowerCase() && txParams.data && txParams.data !== '0x') {
                const parsed = new quais.Interface(WRAPPED_QI_ABI).parseTransaction({ data: txParams.data });
                if (!parsed) return;
                if (parsed.name === 'unwrapQi') {
                    const destQi = parsed.args[0];
                    const amtWei = BigInt(parsed.args[1] || 0);
                    recordQiLocalTx(slotKey, {
                        type: 'unwrap-wqi',
                        hash: txHash,
                        amount: `${formatQuaiExact(amtWei)} wQI → Qi`,
                        to: destQi,
                        blockNumber,
                        status: pending ? 'pending' : 'lockup',
                        explorerUrl
                    });
                } else if (parsed.name === 'transfer') {
                    const destQuai = parsed.args[0];
                    const amtWei = BigInt(parsed.args[1] || 0);
                    recordQiLocalTx(slotKey, {
                        type: 'send-wqi',
                        hash: txHash,
                        amount: `${formatQuaiExact(amtWei)} wQI`,
                        to: destQuai,
                        blockNumber,
                        status: pending ? 'pending' : 'confirmed',
                        explorerUrl
                    });
                } else if (parsed.name === 'claimDeposit') {
                    recordQiLocalTx(slotKey, {
                        type: 'claim-wqi',
                        hash: txHash,
                        amount: 'Claim wQI',
                        to: txParams.from || toAddr,
                        blockNumber,
                        status: pending ? 'pending' : 'confirmed',
                        explorerUrl
                    });
                }
            }
        } catch (err) {
            console.warn('Could not record Ledger Qi activity:', err.message);
        }
    }

    // 26. Verify Ledger Protobuf signature and broadcast signed Quai tx
    app.post('/api/ledger/broadcast-tx', async (req, res) => {
        try {
            if (!ctx.requireConfiguredWallet(res)) return;
            if (!isLedgerWallet(process.env)) {
                return res.status(400).json({ error: 'Active wallet is not a Ledger hardware wallet.' });
            }

            const { txParams, signature } = req.body || {};
            if (!txParams || !signature || !signature.r || !signature.s || signature.yParity === undefined) {
                return res.status(400).json({ error: 'Missing Ledger transaction parameters or signature.' });
            }

            const { signedTx, recoveredAddress } = assembleSignedQuaiProtoTx({
                txParams: {
                    from: txParams.from,
                    to: txParams.to,
                    valueWei: BigInt(txParams.valueWei),
                    gasPrice: BigInt(txParams.gasPriceWei),
                    gasLimit: BigInt(txParams.gasLimit),
                    nonce: Number(txParams.nonce),
                    chainId: Number(txParams.chainId || QUAI_CHAIN_ID),
                    data: txParams.data || '0x'
                },
                r: signature.r,
                s: signature.s,
                yParity: Number(signature.yParity)
            });

            const tx = await broadcastSignedTx(signedTx);
            const explorerTxUrl = getExplorerTxUrl(tx.hash);

            try {
                const receipt = await waitWithTimeout(tx, 1, ctx.TX_WAIT_TIMEOUT_MS);
                recordLedgerBroadcastQiActivity({
                    txParams: { ...txParams, from: recoveredAddress },
                    txHash: tx.hash,
                    blockNumber: receipt.blockNumber,
                    pending: false
                });
                return res.json({
                    success: true,
                    pending: false,
                    hash: tx.hash,
                    blockNumber: receipt.blockNumber,
                    explorerUrl: explorerTxUrl,
                    from: recoveredAddress,
                    to: txParams.to
                });
            } catch (waitErr) {
                if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
                    recordLedgerBroadcastQiActivity({
                        txParams: { ...txParams, from: recoveredAddress },
                        txHash: tx.hash,
                        blockNumber: null,
                        pending: true
                    });
                    return res.status(202).json({
                        success: true,
                        pending: true,
                        hash: tx.hash,
                        explorerUrl: explorerTxUrl,
                        from: recoveredAddress,
                        to: txParams.to,
                        message: 'Ledger transaction broadcast, still awaiting confirmation on QuaiScan / Transação Ledger transmitida, aguardando confirmação no QuaiScan.'
                    });
                }
                throw waitErr;
            }
        } catch (err) {
            console.error('Ledger broadcast-tx error:', err);
            res.status(500).json({ error: err.shortMessage || err.message || 'Failed to broadcast Ledger signed transaction.' });
        }
    });
}

module.exports = { registerHardwareRoutes };
