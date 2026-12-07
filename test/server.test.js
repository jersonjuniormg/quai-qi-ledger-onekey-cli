// test/server.test.js
// HTTP integration tests for server.js modular routes, CSRF origin guard,
// Qi optimal batch conversion, Ledger prepare/broadcast flows, and Qi activity reconciliation.
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const TEMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-server-test-'));
const ORIG_WALLET_DATA_DIR = process.env.WALLET_DATA_DIR;
const ORIG_RPC_URL = process.env.QUAI_RPC_URL;
const ORIG_EXPLORER_API_URL = process.env.QUAI_EXPLORER_API_URL;
const ORIG_ENV_SNAPSHOT = { ...process.env };

process.env.WALLET_DATA_DIR = TEMP_DATA_DIR;

const test = require('node:test');
const assert = require('node:assert/strict');
const quais = require('quais');

// Deterministic test wallet derived from standard mnemonic (Test-only, never real funds)
const TEST_MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const testQuaiWallet = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(TEST_MNEMONIC, ''));
const testQiWallet = quais.QiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(TEST_MNEMONIC, ''));

let mockRpcServer;
let mockRpcPort;
let TEST_QUAI_ADDR;
let TEST_QI_ADDR;
let TEST_PRIV_KEY;

// Simulated on-chain state for mock RPC & QuaiScan
const mockState = {
    blockNumber: 11410500,
    balanceHex: '0x3635c9adc5dea00000', // 1000 QUAI
    nonce: 7,
    broadcastedRawTxs: [],
    txReceipts: new Map(),
    txByHash: new Map(),
    explorerTxList: []
};

function startMockRpcAndExplorerServer() {
    return new Promise((resolve) => {
        const srv = http.createServer((req, res) => {
            const urlObj = new URL(req.url, 'http://127.0.0.1');
            // Mock QuaiScan Blockscout v2 & v1 explorer APIs
            if (req.method === 'GET' && urlObj.pathname.startsWith('/api')) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                if (urlObj.pathname.includes('/v2/addresses/') && urlObj.pathname.endsWith('/transactions')) {
                    return res.end(JSON.stringify({ items: mockState.explorerTxList }));
                }
                const action = urlObj.searchParams.get('action');
                if (action === 'txlist') {
                    return res.end(JSON.stringify({ status: '1', message: 'OK', result: mockState.explorerTxList }));
                }
                return res.end(JSON.stringify({ status: '1', message: 'OK', result: [] }));
            }

            if (req.method !== 'POST') {
                res.writeHead(404);
                return res.end();
            }

            let body = '';
            req.on('data', chunk => { body += chunk; });
            req.on('end', () => {
                let parsed;
                try {
                    parsed = JSON.parse(body || '{}');
                } catch (_) {
                    res.writeHead(400);
                    return res.end();
                }

                const handleSingle = (rpcReq) => {
                    const { id, method, params = [] } = rpcReq;
                    const ok = (result) => ({ jsonrpc: '2.0', id, result });

                    if (method === 'quai_chainId' || method === 'eth_chainId') return ok('0x9');
                    if (method === 'quai_listRunningChains' || method === 'quai_getRunningLocations') return ok([[0, 0]]);
                    if (method === 'quai_getProtocolExpansionNumber') return ok('0x0');
                    if (method === 'quai_quaiToQi') return ok('0x9');
                    if (method === 'quai_qiToQuai') return ok('0xde0b6b3a7640000');
                    if (method === 'quai_blockNumber' || method === 'eth_blockNumber') {
                        return ok('0x' + mockState.blockNumber.toString(16));
                    }
                    if (method === 'quai_getBalance' || method === 'eth_getBalance') {
                        return ok(mockState.balanceHex);
                    }
                    if (method === 'quai_getTransactionCount' || method === 'eth_getTransactionCount') {
                        return ok('0x' + mockState.nonce.toString(16));
                    }
                    if (method === 'quai_gasPrice' || method === 'eth_gasPrice') {
                        return ok('0x77359400'); // 2 Gwei
                    }
                    if (method === 'quai_maxPriorityFeePerGas' || method === 'eth_maxPriorityFeePerGas') {
                        return ok('0x3b9aca00'); // 1 Gwei
                    }
                    if (method === 'quai_getBlockByNumber' || method === 'eth_getBlockByNumber') {
                        return ok({
                            number: '0x' + mockState.blockNumber.toString(16),
                            hash: '0x' + '11'.repeat(32),
                            parentHash: '0x' + '00'.repeat(32),
                            timestamp: '0x' + Math.floor(Date.now() / 1000).toString(16),
                            baseFeePerGas: '0x3b9aca00',
                            transactions: []
                        });
                    }
                    if (method === 'quai_estimateGas' || method === 'eth_estimateGas') {
                        return ok('0x5208'); // 21000
                    }
                    if (method === 'quai_call' || method === 'eth_call') {
                        // uint256 = 0 for balanceOf / pendingDeposit lookups
                        return ok('0x' + '00'.repeat(32));
                    }
                    if (method === 'quai_calculateConversionAmount' || method === 'quai_calculateConvertAmount') {
                        // Simulate realistic Cyprus-1 slippage curve:
                        // <= 250 QUAI -> ~0.5% slippage; > 250 QUAI -> ~89% slippage!
                        const txArg = params[0] || {};
                        const valHex = txArg.value || '0x0';
                        const valWei = BigInt(valHex);
                        const valQuai = Number(valWei) / 1e18;
                        const baseQitsPerQuai = 9; // 0.009 Qi per QUAI
                        const outQits = valQuai <= 250
                            ? BigInt(Math.max(1, Math.round(valQuai * baseQitsPerQuai * 0.995)))
                            : BigInt(Math.max(1, Math.round(valQuai * baseQitsPerQuai * 0.11)));
                        return ok('0x' + outQits.toString(16));
                    }
                    if (method === 'quai_sendRawTransaction' || method === 'eth_sendRawTransaction') {
                        const rawHex = params[0];
                        mockState.broadcastedRawTxs.push(rawHex);
                        const parsedTx = quais.QuaiTransaction.from(rawHex);
                        const txHash = parsedTx.hash;
                        mockState.txReceipts.set(txHash, {
                            transactionHash: txHash,
                            transactionIndex: '0x0',
                            blockNumber: '0x' + mockState.blockNumber.toString(16),
                            blockHash: '0x' + '22'.repeat(32),
                            status: '0x1',
                            type: '0x0',
                            from: parsedTx.from || TEST_QUAI_ADDR,
                            to: parsedTx.to,
                            gasUsed: '0x5208',
                            cumulativeGasUsed: '0x5208',
                            effectiveGasPrice: '0x77359400',
                            logs: [],
                            logsBloom: '0x' + '00'.repeat(256)
                        });
                        mockState.txByHash.set(txHash, {
                            hash: txHash,
                            from: parsedTx.from || TEST_QUAI_ADDR,
                            to: parsedTx.to,
                            value: '0x' + BigInt(parsedTx.value || 0).toString(16),
                            blockNumber: '0x' + mockState.blockNumber.toString(16),
                            blockHash: '0x' + '22'.repeat(32),
                            transactionIndex: '0x0',
                            nonce: '0x' + (parsedTx.nonce || 0).toString(16),
                            gas: '0x5208',
                            gasPrice: '0x77359400',
                            input: parsedTx.data || '0x',
                            type: '0x0',
                            etxType: quais.isQiAddress(parsedTx.to) ? '0x2' : '0x0'
                        });
                        return ok(txHash);
                    }
                    if (method === 'quai_getTransactionReceipt' || method === 'eth_getTransactionReceipt') {
                        return ok(mockState.txReceipts.get(params[0]) || null);
                    }
                    if (method === 'quai_getTransactionByHash' || method === 'eth_getTransactionByHash') {
                        return ok(mockState.txByHash.get(params[0]) || null);
                    }
                    return ok('0x0');
                };

                res.writeHead(200, { 'Content-Type': 'application/json' });
                if (Array.isArray(parsed)) {
                    res.end(JSON.stringify(parsed.map(handleSingle)));
                } else {
                    res.end(JSON.stringify(handleSingle(parsed)));
                }
            });
        });

        srv.listen(0, '127.0.0.1', () => {
            mockRpcServer = srv;
            mockRpcPort = srv.address().port;
            process.env.QUAI_RPC_URL = `http://127.0.0.1:${mockRpcPort}`;
            process.env.QUAI_EXPLORER_API_URL = `http://127.0.0.1:${mockRpcPort}/api`;
            resolve();
        });
    });
}

let appServer;
let baseUrl;
let appPort;
let serverModule;
let storageModule;
let qiModule;
let quaiModule;

test.before(async () => {
    await startMockRpcAndExplorerServer();

    const quaiAddrInfo = await testQuaiWallet.getNextAddress(0, quais.Zone.Cyprus1);
    TEST_QUAI_ADDR = quaiAddrInfo.address;
    TEST_PRIV_KEY = testQuaiWallet.getPrivateKey(TEST_QUAI_ADDR);
    const qiAddrInfo = await testQiWallet.getNextAddress(0, quais.Zone.Cyprus1);
    TEST_QI_ADDR = qiAddrInfo.address;

    serverModule = require('../server');
    storageModule = require('../core/storage');
    qiModule = require('../core/qi');
    quaiModule = require('../core/quai');

    // Configure an isolated Ledger wallet in TEMP_DATA_DIR/.env
    storageModule.saveLedgerWalletEnv({
        mainAddress: TEST_QUAI_ADDR,
        mainDerivationPath: "m/44'/994'/0'/0/0",
        mainXpub: 'xpub_test_main',
        hwModel: 'Ledger Nano S Plus',
        hwFirmwareVersion: '1.2.0',
        hwLabel: 'Test Ledger'
    });
    storageModule.loadWalletEnv();

    const expressApp = serverModule.createServerApp({ autoInitEnv: false, startAutoSweep: false });
    await new Promise((resolve) => {
        appServer = expressApp.listen(0, '127.0.0.1', () => {
            appPort = appServer.address().port;
            baseUrl = `http://127.0.0.1:${appPort}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (appServer) {
        try { appServer.closeAllConnections?.(); } catch (_) {}
        await new Promise(resolve => appServer.close(resolve));
    }
    if (mockRpcServer) {
        try { mockRpcServer.closeAllConnections?.(); } catch (_) {}
        await new Promise(resolve => mockRpcServer.close(resolve));
    }
    // Restore environment & clean temp dir
    for (const k of Object.keys(process.env)) {
        if (!(k in ORIG_ENV_SNAPSHOT)) delete process.env[k];
    }
    Object.assign(process.env, ORIG_ENV_SNAPSHOT);
    if (ORIG_WALLET_DATA_DIR === undefined) delete process.env.WALLET_DATA_DIR;
    else process.env.WALLET_DATA_DIR = ORIG_WALLET_DATA_DIR;
    if (ORIG_RPC_URL === undefined) delete process.env.QUAI_RPC_URL;
    else process.env.QUAI_RPC_URL = ORIG_RPC_URL;
    if (ORIG_EXPLORER_API_URL === undefined) delete process.env.QUAI_EXPLORER_API_URL;
    else process.env.QUAI_EXPLORER_API_URL = ORIG_EXPLORER_API_URL;
    try { fs.rmSync(TEMP_DATA_DIR, { recursive: true, force: true }); } catch (_) {}
});

test('isAllowedLocalOrigin accepts local matching origins and blocks cross-site or foreign origins', () => {
    const { isAllowedLocalOrigin } = serverModule;
    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' } }), true);
    assert.equal(isAllowedLocalOrigin({ headers: { host: 'localhost:3000', origin: 'http://localhost:3000' } }), true);
    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000', referer: 'http://127.0.0.1:3000/' } }), true);
    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000' } }), true);

    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000', origin: 'https://evil.example' } }), false);
    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000', origin: 'http://localhost:9999' } }), false);
    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000', origin: 'not-a-valid-url' } }), false);
    assert.equal(isAllowedLocalOrigin({ headers: { host: '127.0.0.1:3000', 'sec-fetch-site': 'cross-site' } }), false);
});

test('CSRF guard rejects cross-origin POST /api/qi/convert with 403 while allowing localhost', async () => {
    const blockedOriginRes = await fetch(`${baseUrl}/api/qi/convert`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Origin: 'https://attacker.tld'
        },
        body: JSON.stringify({ direction: 'quai-to-qi', amount: '10' })
    });
    assert.equal(blockedOriginRes.status, 403);
    const blockedBody = await blockedOriginRes.json();
    assert.match(blockedBody.error, /Cross-origin/i);

    const blockedFetchSiteRes = await fetch(`${baseUrl}/api/qi/convert`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Sec-Fetch-Site': 'cross-site'
        },
        body: JSON.stringify({ direction: 'quai-to-qi', amount: '10' })
    });
    assert.equal(blockedFetchSiteRes.status, 403);

    const allowedRes = await fetch(`${baseUrl}/api/qi/convert`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Origin: baseUrl
        },
        body: JSON.stringify({ direction: 'quai-to-qi', toAddress: TEST_QI_ADDR, amount: '50', maxSlippageBps: 100 })
    });
    assert.equal(allowedRes.status, 200);
    const okData = await allowedRes.json();
    assert.equal(okData.requiresLedgerSign, true);
    assert.equal(okData.ledgerTxParams.toAddress, TEST_QI_ADDR);
    assert.equal(okData.ledgerTxParams.data, '0x0064');
});

test('GET /api/qi/status returns Ledger wQI balances and mode metadata cleanly', async () => {
    const res = await fetch(`${baseUrl}/api/qi/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.mode, 'hardware-no-qi');
    assert.equal(data.qiUnlocked, false);
    assert.ok(data.wqi && data.wqi.main);
    assert.equal(data.wqi.main.address, TEST_QUAI_ADDR);
});

test('GET /api/qi/optimal-convert finds max safe QUAI batch within selected slippage', async () => {
    const res = await fetch(`${baseUrl}/api/qi/optimal-convert?maxSlippageBps=100`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    const rec = parseFloat(data.recommendedQuai);
    assert.ok(rec > 0 && rec <= 250.5, `Expected safe batch <= 250 QUAI, got ${rec}`);
    assert.equal(data.withinLimit, true);
    assert.ok(data.expectedSlippagePct <= 1);
});

test('POST /api/ledger/prepare-tx + /api/ledger/broadcast-tx signs, broadcasts, and records Qi & wQI activity', async () => {
    // 1. Native QUAI -> Qi conversion flow
    const prepRes = await fetch(`${baseUrl}/api/ledger/prepare-tx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
            source: 'main',
            toAddress: TEST_QI_ADDR,
            amountQuai: '100',
            data: '0x0064',
            gasLimit: '1000000'
        })
    });
    assert.equal(prepRes.status, 200);
    const prepData = await prepRes.json();
    assert.equal(prepData.success, true);
    assert.equal(prepData.tx.to, TEST_QI_ADDR);

    // Sign unsignedHash using deterministic ECDSA private key matching TEST_QUAI_ADDR
    const sigObj = new quais.SigningKey(TEST_PRIV_KEY).sign(prepData.tx.unsignedHash);
    const bcastRes = await fetch(`${baseUrl}/api/ledger/broadcast-tx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
            txParams: {
                from: prepData.tx.from,
                to: prepData.tx.to,
                valueWei: prepData.tx.valueWei,
                gasPriceWei: prepData.tx.gasPriceWei,
                gasLimit: prepData.tx.gasLimit,
                nonce: prepData.tx.nonce,
                chainId: prepData.tx.chainId,
                data: prepData.tx.data
            },
            signature: {
                r: sigObj.r,
                s: sigObj.s,
                yParity: sigObj.yParity
            }
        })
    });
    assert.equal(bcastRes.status, 200);
    const bcastData = await bcastRes.json();
    assert.equal(bcastData.success, true);
    assert.equal(bcastData.from.toLowerCase(), TEST_QUAI_ADDR.toLowerCase());

    // 2. wQI unwrapQi flow
    const unwrapEncoded = qiModule.encodeUnwrapQiData(TEST_QI_ADDR, '5');
    const prepUnwrap = await fetch(`${baseUrl}/api/ledger/prepare-tx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
            source: 'main',
            toAddress: qiModule.WRAPPED_QI_CONTRACT_ADDRESS,
            amountQuai: '0',
            data: unwrapEncoded.data,
            gasLimit: qiModule.UNWRAP_QI_GAS_LIMIT.toString()
        })
    });
    assert.equal(prepUnwrap.status, 200);
    const unwrapPrepData = await prepUnwrap.json();
    const sigUnwrap = new quais.SigningKey(TEST_PRIV_KEY).sign(unwrapPrepData.tx.unsignedHash);
    const bcastUnwrap = await fetch(`${baseUrl}/api/ledger/broadcast-tx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
            txParams: {
                from: unwrapPrepData.tx.from,
                to: unwrapPrepData.tx.to,
                valueWei: unwrapPrepData.tx.valueWei,
                gasPriceWei: unwrapPrepData.tx.gasPriceWei,
                gasLimit: unwrapPrepData.tx.gasLimit,
                nonce: unwrapPrepData.tx.nonce,
                chainId: unwrapPrepData.tx.chainId,
                data: unwrapPrepData.tx.data
            },
            signature: { r: sigUnwrap.r, s: sigUnwrap.s, yParity: sigUnwrap.yParity }
        })
    });
    assert.equal(bcastUnwrap.status, 200);
    const unwrapBcastData = await bcastUnwrap.json();
    assert.equal(unwrapBcastData.success, true);

    const cache = qiModule.loadQiPublicCache();
    const recent = cache.main?.recentTxs || [];
    const convTx = recent.find(t => t.hash === bcastData.hash);
    const unwrapTx = recent.find(t => t.hash === unwrapBcastData.hash);
    assert.ok(convTx, 'Ledger QUAI -> Qi conversion must be recorded in recentTxs');
    assert.equal(convTx.type, 'convert-quai-to-qi');
    assert.equal(convTx.status, 'lockup');
    assert.ok(unwrapTx, 'Ledger unwrapQi must be recorded in recentTxs');
    assert.equal(unwrapTx.type, 'unwrap-wqi');
    assert.equal(unwrapTx.status, 'lockup');
});

test('reconcileSlotRecentTxs imports QuaiScan conversions and flags ConversionRevert (0x5) as reverted', async () => {
    const revHash = '0x0001' + 'aa'.repeat(30);
    const revSettledHash = '0x0002' + 'a5'.repeat(30);
    const okConvHash = '0x0003' + 'bb'.repeat(30);
    const okSettledHash = '0x0004' + 'b2'.repeat(30);

    mockState.explorerTxList = [
        {
            hash: revHash,
            from: { hash: TEST_QUAI_ADDR },
            to: { hash: TEST_QI_ADDR },
            value: quais.parseQuai('8000').toString(),
            block_number: mockState.blockNumber - 10,
            timestamp: new Date(Date.now() - 600000).toISOString(),
            tx_types: ['coin_transfer']
        },
        {
            hash: revSettledHash,
            from: { hash: TEST_QI_ADDR },
            to: { hash: TEST_QUAI_ADDR },
            value: quais.parseQuai('8000').toString(),
            block_number: mockState.blockNumber - 8,
            timestamp: new Date(Date.now() - 550000).toISOString(),
            tx_types: ['conversion']
        },
        {
            hash: okConvHash,
            from: { hash: TEST_QUAI_ADDR },
            to: { hash: TEST_QI_ADDR },
            value: quais.parseQuai('100').toString(),
            block_number: mockState.blockNumber - 5,
            timestamp: new Date(Date.now() - 300000).toISOString(),
            tx_types: ['coin_transfer']
        },
        {
            hash: okSettledHash,
            from: { hash: TEST_QUAI_ADDR },
            to: { hash: TEST_QI_ADDR },
            value: '999',
            block_number: mockState.blockNumber - 3,
            timestamp: new Date(Date.now() - 250000).toISOString(),
            tx_types: ['conversion']
        }
    ];
    mockState.txReceipts.set(revHash, {
        transactionHash: revHash,
        transactionIndex: '0x0',
        blockNumber: '0x' + (mockState.blockNumber - 10).toString(16),
        blockHash: '0x' + '22'.repeat(32),
        status: '0x1',
        type: '0x0',
        from: TEST_QUAI_ADDR,
        to: TEST_QI_ADDR,
        gasUsed: '0x5208',
        cumulativeGasUsed: '0x5208',
        effectiveGasPrice: '0x77359400',
        logs: [],
        logsBloom: '0x' + '00'.repeat(256)
    });
    mockState.txByHash.set(revSettledHash, {
        hash: revSettledHash,
        originatingTxHash: revHash,
        etxType: '0x5',
        etxIndex: '0x0',
        from: TEST_QI_ADDR,
        to: TEST_QUAI_ADDR,
        value: '0x' + quais.parseQuai('8000').toString(16),
        gas: '0x5208',
        gasPrice: '0x77359400',
        input: '0x',
        blockNumber: '0x' + (mockState.blockNumber - 8).toString(16),
        blockHash: '0x' + '22'.repeat(32),
        transactionIndex: '0x0',
        type: '0x1'
    });
    mockState.txReceipts.set(okConvHash, {
        transactionHash: okConvHash,
        transactionIndex: '0x0',
        blockNumber: '0x' + (mockState.blockNumber - 5).toString(16),
        blockHash: '0x' + '22'.repeat(32),
        status: '0x1',
        type: '0x0',
        from: TEST_QUAI_ADDR,
        to: TEST_QI_ADDR,
        gasUsed: '0x5208',
        cumulativeGasUsed: '0x5208',
        effectiveGasPrice: '0x77359400',
        logs: [],
        logsBloom: '0x' + '00'.repeat(256)
    });
    mockState.txByHash.set(okSettledHash, {
        hash: okSettledHash,
        originatingTxHash: okConvHash,
        etxType: '0x2',
        etxIndex: '0x0',
        from: TEST_QUAI_ADDR,
        to: TEST_QI_ADDR,
        value: '0x3e7', // 999 qits = 0.999 Qi
        gas: '0x5208',
        gasPrice: '0x77359400',
        input: '0x',
        blockNumber: '0x' + (mockState.blockNumber - 3).toString(16),
        blockHash: '0x' + '22'.repeat(32),
        transactionIndex: '0x0',
        type: '0x1'
    });

    const provider = quaiModule.createProvider();
    try {
        const entry = await qiModule.reconcileSlotRecentTxs('main', {
            quaiAddresses: [TEST_QUAI_ADDR],
            provider,
            includeHistoryImport: true
        });

        const importedRev = entry.recentTxs.find(t => t.hash === revHash);
        const importedOk = entry.recentTxs.find(t => t.hash === okConvHash);
        assert.ok(importedRev, 'Expected historical reverted conversion imported');
        assert.equal(importedRev.status, 'reverted');
        assert.equal(importedRev.settledHash, revSettledHash);

        assert.ok(importedOk, 'Expected historical minted conversion imported');
        assert.equal(importedOk.status, 'lockup');
        assert.equal(importedOk.settledHash, okSettledHash);
        assert.equal(importedOk.convertedQi, '0.999');
    } finally {
        try { provider.destroy?.(); } catch (_) {}
    }
});

test('Multi-block interval conversion routes support guided Ledger plans and cancellation', async () => {
    const startRes = await fetch(`${baseUrl}/api/qi/intervals/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
            direction: 'quai-to-qi',
            quaiSource: 'main',
            toAddress: TEST_QI_ADDR,
            amountPerTx: '200',
            maxSlippageBps: 100,
            transactionCount: 3,
            intervalMinutes: 15
        })
    });
    assert.equal(startRes.status, 200);
    const startData = await startRes.json();
    assert.equal(startData.success, true);
    assert.equal(startData.requiresLedgerSign, true);
    assert.equal(startData.plan.transactionCount, 3);
    assert.equal(startData.plan.totalTargetAmount, '600');
    assert.equal(startData.ledgerTxParams.data, '0x0064');

    const recRes = await fetch(`${baseUrl}/api/qi/intervals/${encodeURIComponent(startData.plan.id)}/record-tx`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
            hash: '0x0011' + 'cc'.repeat(30),
            amount: '200'
        })
    });
    assert.equal(recRes.status, 200);
    const recData = await recRes.json();
    assert.equal(recData.plan.executedCount, 1);
    assert.equal(recData.plan.status, 'waiting_ledger');
    assert.ok(recData.plan.nextRunAt > Date.now());

    const listRes = await fetch(`${baseUrl}/api/qi/intervals`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.plans.some(p => p.id === startData.plan.id && p.executedCount === 1));

    const cancelRes = await fetch(`${baseUrl}/api/qi/intervals/${encodeURIComponent(startData.plan.id)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl }
    });
    assert.equal(cancelRes.status, 200);
    const cancelData = await cancelRes.json();
    assert.equal(cancelData.plan.status, 'cancelled');
});

test('startSoftwareIntervalConversion automates multiple safe batches and defers on excessive slippage', async () => {
    const intervalsModule = require('../core/qi-intervals');
    const provider = quaiModule.createProvider();
    try {
        // 1. Over-limit amount (500 QUAI triggers ~89% slippage in mock) should defer rather than broadcast
        const deferredPlan = await intervalsModule.startSoftwareIntervalConversion({
            direction: 'quai-to-qi',
            quaiSource: 'main',
            slot: 'main',
            toAddress: TEST_QI_ADDR,
            amountPerTx: '500',
            maxSlippageBps: 100,
            transactionCount: 2,
            intervalMinutes: 15,
            phrase: TEST_MNEMONIC,
            provider,
            intervalMsOverride: 5000
        });
        assert.equal(deferredPlan.executedCount, 0);
        assert.equal(deferredPlan.deferredCount, 1);
        assert.match(deferredPlan.lastError, /deferred/i);
        intervalsModule.cancelIntervalPlan(deferredPlan.id);

        // 2. Safe amount (100 QUAI within 1% slippage) should auto-execute both batches cleanly
        const autoPlan = await intervalsModule.startSoftwareIntervalConversion({
            direction: 'quai-to-qi',
            quaiSource: 'main',
            slot: 'main',
            toAddress: TEST_QI_ADDR,
            amountPerTx: '100',
            maxSlippageBps: 100,
            transactionCount: 2,
            intervalMinutes: 15,
            phrase: TEST_MNEMONIC,
            provider,
            intervalMsOverride: 30
        });
        assert.equal(autoPlan.executedCount, 1);

        // Wait briefly for 2nd batch timer (~30ms + broadcast)
        let finalPlan = autoPlan;
        for (let i = 0; i < 40; i++) {
            await new Promise(r => setTimeout(r, 50));
            finalPlan = intervalsModule.getIntervalPlan(autoPlan.id);
            if (finalPlan && finalPlan.status === 'completed') break;
        }
        assert.equal(finalPlan.status, 'completed');
        assert.equal(finalPlan.executedCount, 2);
        assert.equal(finalPlan.transactions.length, 2);
    } finally {
        intervalsModule.stopAllActiveIntervalJobs();
        try { provider.destroy?.(); } catch (_) {}
    }
});

test('fetchTransactions and GET /api/transactions fall back to Blockscout v2 when v1 returns 500 and POST /api/qi/reconcile works', async () => {
    const freshAddr = '0x0012' + 'cd'.repeat(18);
    // Simulate QuaiScan v1 outage returning 500 while v2 works
    let v1Calls = 0;
    const result = await quaiModule.fetchTransactions(freshAddr, 'all', 'desc', {
        bypassCache: true,
        fetchFn: async (url) => {
            if (url.includes('action=txlist')) {
                v1Calls++;
                const err = new Error('Request failed with status code 500');
                err.response = { status: 500 };
                throw err;
            }
            return {
                data: {
                    items: [
                        {
                            hash: '0x0099' + 'ee'.repeat(30),
                            block_number: 11410999,
                            timestamp: new Date('2026-12-01T12:00:00Z').toISOString(),
                            from: { hash: freshAddr },
                            to: { hash: TEST_QI_ADDR },
                            value: quais.parseQuai('42').toString(),
                            status: 'ok'
                        }
                    ]
                }
            };
        }
    });
    assert.equal(v1Calls, 2); // 1 initial + 1 retry
    assert.equal(result.source, 'v2');
    assert.equal(result.transactions.length, 1);
    assert.equal(result.transactions[0].value, '42');
    assert.equal(result.transactions[0].txType, 'sent');

    // Verify POST /api/qi/reconcile endpoint returns success and recentTxs array
    const recRes = await fetch(`${baseUrl}/api/qi/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({ slot: 'main', includeHistoryImport: true })
    });
    assert.equal(recRes.status, 200);
    const recData = await recRes.json();
    assert.equal(recData.success, true);
    assert.ok(Array.isArray(recData.recentTxs));

    // Prime price cache deterministically and verify GET /api/quai/price
    const primed = await quaiModule.fetchQuaiPrice({
        bypassCache: true,
        fetchFn: async () => ({
            data: { 'quai-network': { usd: 0.00568, brl: 0.0324, usd_24h_change: -1.16 } }
        })
    });
    assert.equal(primed.usd, 0.00568);

    const priceRes = await fetch(`${baseUrl}/api/quai/price`);
    assert.equal(priceRes.status, 200);
    const priceData = await priceRes.json();
    assert.equal(priceData.usd, 0.00568);
    assert.equal(priceData.brl, 0.0324);
    assert.equal(priceData.source, 'coingecko');
});
