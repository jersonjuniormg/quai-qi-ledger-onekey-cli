// core/ledger-qi.js
// 100% Hardware-Backed Quai Qi Wallet Engine for Ledger ("Quai Qi" BOLOS App: m/44'/969' + BIP-47 m/47'/969')
// - Zero seed phrase / zero private keys ever stored on disk or in host RAM!
// - Stores ONLY public account keys (m/44'/969'/0' & m/47'/969'/0') in data/qi-ledger.json
// - Watch-only UTXO scanning works offline/without Ledger plugged in
// - Transaction signing uses Ledger Secure Element BIP-340 Schnorr (1 input) & BIP-327 MuSig2 (multi-input)

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const quais = require('quais');
const { schnorr, secp256k1 } = require('@noble/curves/secp256k1');
const { MuSigFactory } = require('@brandonblack/musig');
const musigCrypto = quais.musigCrypto;
const { DATA_DIR, EXPLORER_URL } = require('./config');
const { createProvider } = require('./quai');
const {
    DEFAULT_MAX_SLIPPAGE_BPS,
    WRAPPED_QI_CONTRACT_ADDRESS_BYTES,
    formatQiExact,
    parseQiAmount,
    encodeQiToQuaiConversionData,
    isValidPaymentCode,
    isValidQuaiAddress,
    fetchMailboxNotifications,
    saveQiPublicCacheEntry
} = require('./qi');

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const QI_GAP_LIMIT = 20;
const MAX_DERIVE_ATTEMPTS = 250000;

function denominateQits(amount, maxDenominationIndex = quais.denominations.length - 1) {
    let remaining = BigInt(amount);
    const out = [];
    for (let i = maxDenominationIndex; i >= 0 && remaining > 0n; i--) {
        const d = BigInt(quais.denominations[i]);
        while (remaining >= d) {
            out.push(i);
            remaining -= d;
        }
    }
    return out;
}

class ConversionCoinSelector extends quais.FewestCoinSelector {
    createSpendOutputs(amount) {
        return denominateQits(amount).map((denIdx) => {
            const u = new quais.UTXO();
            u.denomination = denIdx;
            return u;
        });
    }
}

class LedgerAggregateCoinSelector {
    constructor(utxos) {
        this.availableUTXOs = utxos;
    }

    performSelection({ fee = 0n, maxDenominationAggregate = 6, maxDenominationOutput = quais.denominations.length - 1 } = {}) {
        const eligible = this.availableUTXOs.filter(u => u.denomination <= maxDenominationAggregate);
        if (eligible.length === 0) {
            throw new Error('No eligible small Qi UTXOs available for aggregation / Nenhum UTXO pequeno elegível para agregação.');
        }
        const totalEligible = eligible.reduce((s, u) => s + BigInt(quais.denominations[u.denomination]), 0n);
        let inputs = [...eligible];
        let totalIn = totalEligible;
        if (totalIn <= BigInt(fee)) {
            // Pull smallest larger UTXO to cover fee if needed
            const bigger = this.availableUTXOs
                .filter(u => u.denomination > maxDenominationAggregate)
                .sort((a, b) => a.denomination - b.denomination);
            for (const b of bigger) {
                inputs.push(b);
                totalIn += BigInt(quais.denominations[b.denomination]);
                if (totalIn > BigInt(fee)) break;
            }
        }
        const net = totalIn - BigInt(fee);
        if (net <= 0n) {
            throw new Error('Insufficient Qi balance to cover aggregation fee / Saldo Qi insuficiente para taxa de agregação.');
        }
        const spendOutputs = denominateQits(net, maxDenominationOutput).map(denIdx => {
            const u = new quais.UTXO();
            u.denomination = denIdx;
            return u;
        });
        return { inputs, spendOutputs, changeOutputs: [] };
    }
}

function getLedgerQiPath() {
    return path.join(DATA_DIR, 'qi-ledger.json');
}

function ensureDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
}

function encodeBase58Check(payloadBuf) {
    const chk = crypto.createHash('sha256')
        .update(crypto.createHash('sha256').update(payloadBuf).digest())
        .digest()
        .subarray(0, 4);
    const full = Buffer.concat([payloadBuf, chk]);
    let value = 0n;
    for (let i = 0; i < full.length; i++) value = (value << 8n) | BigInt(full[i]);
    let encoded = '';
    while (value > 0n) {
        encoded = BASE58_ALPHABET[Number(value % 58n)] + encoded;
        value /= 58n;
    }
    for (let i = 0; i < full.length && full[i] === 0; i++) encoded = '1' + encoded;
    return encoded;
}

function decodeBase58Check(str) {
    let value = 0n;
    for (let i = 0; i < str.length; i++) {
        const idx = BASE58_ALPHABET.indexOf(str[i]);
        if (idx < 0) throw new Error(`Invalid Base58 char: ${str[i]}`);
        value = value * 58n + BigInt(idx);
    }
    const bytes = [];
    while (value > 0n) { bytes.push(Number(value & 0xffn)); value >>= 8n; }
    for (let i = 0; i < str.length && str[i] === '1'; i++) bytes.push(0);
    bytes.reverse();
    const buf = Buffer.from(bytes);
    if (buf.length < 5) throw new Error('Base58Check too short');
    const payload = buf.subarray(0, buf.length - 4);
    const chk = buf.subarray(buf.length - 4);
    const expected = crypto.createHash('sha256')
        .update(crypto.createHash('sha256').update(payload).digest())
        .digest()
        .subarray(0, 4);
    if (!chk.equals(expected)) throw new Error('Invalid Base58Check checksum');
    return payload;
}

function buildStandardXpub(pub33Hex, chain32Hex, account = 0) {
    const pubBuf = Buffer.from(String(pub33Hex).replace(/^0x/i, ''), 'hex');
    const chainBuf = Buffer.from(String(chain32Hex).replace(/^0x/i, ''), 'hex');
    if (pubBuf.length !== 33) throw new Error(`Expected 33B compressed pubkey, got ${pubBuf.length}`);
    if (chainBuf.length !== 32) throw new Error(`Expected 32B chainCode, got ${chainBuf.length}`);
    const header = Buffer.alloc(13);
    header.writeUInt32BE(0x0488b21e, 0); // BIP-32 xpub magic
    header.writeUInt8(3, 4);             // depth 3
    header.writeUInt32BE(0, 5);
    header.writeUInt32BE((0x80000000 | (account >>> 0)) >>> 0, 9);
    return encodeBase58Check(Buffer.concat([header, chainBuf, pubBuf]));
}

/**
 * Builds the exact Pelagus/BIP-47 Base58Check Payment Code (PM8T...) from m/47'/969'/account' public key + chainCode.
 */
function buildPaymentCodeFromBip47(pub33Hex, chain32Hex) {
    const pubBuf = Buffer.from(String(pub33Hex).replace(/^0x/i, ''), 'hex');
    const chainBuf = Buffer.from(String(chain32Hex).replace(/^0x/i, ''), 'hex');
    if (pubBuf.length !== 33 || chainBuf.length !== 32) {
        throw new Error('Invalid BIP-47 public key or chainCode length');
    }
    const buf = Buffer.alloc(81);
    buf[0] = 0x47; // BIP-47 version prefix -> PM8T...
    buf[1] = 0x01; // Payment code v1
    buf[2] = 0x00; // Features
    pubBuf.copy(buf, 3);
    chainBuf.copy(buf, 36);
    return encodeBase58Check(buf);
}

/**
 * Parses a counterparty BIP-47 Payment Code (PM8T...) to get its xpub and 65-byte uncompressed notification pubkey (index 0).
 */
function parseCounterpartyPaymentCode(paymentCode) {
    const clean = String(paymentCode || '').trim();
    if (!isValidPaymentCode(clean)) {
        throw new Error('Invalid BIP-47 Payment Code');
    }
    const decoded = decodeBase58Check(clean); // 81 bytes: [0x47][80B payload]
    const payload = decoded.subarray(1);
    const pub33Hex = '0x' + payload.subarray(2, 35).toString('hex');
    const chain32Hex = '0x' + payload.subarray(35, 67).toString('hex');
    const xpub = buildStandardXpub(pub33Hex, chain32Hex, 0);
    const rootNode = quais.HDNodeWallet.fromExtendedKey(xpub);
    const notifChild = rootNode.deriveChild(0);
    const notifPub65Hex = '0x' + secp256k1.ProjectivePoint.fromHex(notifChild.publicKey.slice(2)).toHex(false);
    return {
        paymentCode: clean,
        pub33Hex,
        chain32Hex,
        rootNode,
        notifPub33Hex: notifChild.publicKey,
        notifPub65Hex
    };
}

function decompressPubkeyHex(pub33Hex) {
    const clean = String(pub33Hex).replace(/^0x/i, '');
    return '0x' + secp256k1.ProjectivePoint.fromHex(clean).toHex(false);
}

/**
 * Derives Cyprus-1 valid Qi addresses from m/44'/969'/account' public xpub (external change=0 or change=1).
 * Matches quais.QiHDWallet BIP-44 derivation 100%!
 */
function deriveLedgerQiBip44Batch(bip44Pub33Hex, bip44Chain32Hex, { account = 0, change = 0, count = 20, startIndex = 0 } = {}) {
    const xpub = buildStandardXpub(bip44Pub33Hex, bip44Chain32Hex, account);
    const accountNode = quais.HDNodeWallet.fromExtendedKey(xpub);
    const changeNode = accountNode.deriveChild(change);
    const found = [];
    let index = startIndex;
    let attempts = 0;

    while (found.length < count && attempts < MAX_DERIVE_ATTEMPTS) {
        const child = changeNode.deriveChild(index);
        if (quais.getZoneForAddress(child.address) === quais.Zone.Cyprus1 && quais.isQiAddress(child.address)) {
            found.push({
                address: child.address,
                pubKey: child.publicKey,
                account,
                change,
                index,
                path: `m/44'/969'/${account}'/${change}/${index}`,
                keyDescriptor: {
                    keyMode: 0,
                    path: `m/44'/969'/${account}'/${change}/${index}`
                }
            });
        }
        index++;
        attempts++;
    }
    return { addresses: found, nextIndex: index };
}

/**
 * Computes stealth Qi public key & address P = B + s*G given B (compressed 33B) and s (32B ECDH sha256 tweak from Ledger).
 */
function deriveStealthQiFromSharedSecret(basePub33Hex, sharedSecretHex) {
    const B = secp256k1.ProjectivePoint.fromHex(String(basePub33Hex).replace(/^0x/i, ''));
    const sBig = BigInt(String(sharedSecretHex).startsWith('0x') ? sharedSecretHex : '0x' + sharedSecretHex);
    const P = B.add(secp256k1.ProjectivePoint.BASE.multiply(sBig));
    const pubKey = '0x' + P.toHex(true);
    const address = quais.computeAddress(pubKey);
    return {
        pubKey,
        address,
        isCyprus1Qi: quais.getZoneForAddress(address) === quais.Zone.Cyprus1 && quais.isQiAddress(address)
    };
}

// ==========================================
// PERSISTENCE (PUBLIC XPUBS ONLY — ZERO SECRETS!)
// ==========================================
function loadLedgerQiStore() {
    const p = getLedgerQiPath();
    if (!fs.existsSync(p)) return {};
    try {
        const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
        return raw && typeof raw === 'object' ? raw : {};
    } catch (_) {
        return {};
    }
}

function saveLedgerQiStore(store) {
    ensureDir();
    fs.writeFileSync(getLedgerQiPath(), JSON.stringify(store, null, 2), { mode: 0o600 });
}

function hasLedgerQiLinked(slot = null) {
    const store = loadLedgerQiStore();
    if (slot) return Boolean(store[slot] && store[slot].bip44PublicKey && store[slot].bip47PublicKey);
    return Boolean(
        (store.main && store.main.bip44PublicKey && store.main.bip47PublicKey) ||
        (store.derived && store.derived.bip44PublicKey && store.derived.bip47PublicKey)
    );
}

function saveLedgerQiSlot({ slot = 'main', account = 0, bip44PublicKey, bip44ChainCode, bip47PublicKey, bip47ChainCode }) {
    const key = slot === 'derived' ? 'derived' : 'main';
    const paymentCode = buildPaymentCodeFromBip47(bip47PublicKey, bip47ChainCode);
    const firstBatch = deriveLedgerQiBip44Batch(bip44PublicKey, bip44ChainCode, { account, change: 0, count: 1, startIndex: 0 });
    const receiveAddress = firstBatch.addresses[0]?.address || null;

    const store = loadLedgerQiStore();
    const prev = store[key] || {};
    store[key] = {
        account,
        bip44PublicKey,
        bip44ChainCode,
        bip47PublicKey,
        bip47ChainCode,
        paymentCode,
        receiveAddress,
        bip47ReceiveAddresses: Array.isArray(prev.bip47ReceiveAddresses) ? prev.bip47ReceiveAddresses : [],
        cachedUtxos: Array.isArray(prev.cachedUtxos) ? prev.cachedUtxos : [],
        linkedAt: Date.now()
    };
    saveLedgerQiStore(store);

    saveQiPublicCacheEntry(key, {
        paymentCode,
        receiveAddress
    });

    return store[key];
}

function removeLedgerQiStore() {
    const p = getLedgerQiPath();
    if (fs.existsSync(p)) fs.unlinkSync(p);
}

/**
 * Registers discovered BIP-47 receive addresses (computed using Ledger INS 0x03 ECDH — only public address info stored!).
 */
function addLedgerQiBip47ReceiveAddresses(slot, entries) {
    const key = slot === 'derived' ? 'derived' : 'main';
    const store = loadLedgerQiStore();
    if (!store[key]) throw new Error(`Ledger Qi slot ${key} not linked.`);
    const existing = new Map((store[key].bip47ReceiveAddresses || []).map(e => [e.address.toLowerCase(), e]));
    for (const entry of entries || []) {
        if (entry && entry.address && entry.pubKey && entry.keyDescriptor) {
            existing.set(entry.address.toLowerCase(), entry);
        }
    }
    store[key].bip47ReceiveAddresses = Array.from(existing.values());
    saveLedgerQiStore(store);
    return store[key].bip47ReceiveAddresses;
}

// ==========================================
// WATCH-ONLY SYNC (NO LEDGER NEEDED TO CHECK BALANCES!)
// ==========================================
async function syncLedgerQiSlot(slot = 'main', { provider = null } = {}) {
    const key = slot === 'derived' ? 'derived' : 'main';
    const store = loadLedgerQiStore();
    const cfg = store[key];
    if (!cfg || !cfg.bip44PublicKey || !cfg.bip47PublicKey) {
        throw new Error(`Ledger Qi (${key}) not linked yet / Qi nativo na Ledger (${key}) ainda não vinculado.`);
    }

    const rpc = provider || createProvider();

    async function scanChain(change) {
        const allAddrs = [];
        const addrMap = new Map();
        let startIndex = 0;
        let consecutiveUnused = 0;
        const foundUtxos = [];
        let firstUnusedAddr = null;

        while (consecutiveUnused < QI_GAP_LIMIT) {
            const batch = deriveLedgerQiBip44Batch(cfg.bip44PublicKey, cfg.bip44ChainCode, {
                account: cfg.account || 0,
                change,
                count: QI_GAP_LIMIT,
                startIndex
            });
            startIndex = batch.nextIndex;
            if (batch.addresses.length === 0) break;

            const addrStrings = batch.addresses.map(a => a.address);
            const outpointsMap = await rpc.getOutpointsByAddresses(addrStrings);

            for (const info of batch.addresses) {
                allAddrs.push(info);
                addrMap.set(info.address, info);
                const outpoints = outpointsMap.get(info.address) || [];
                if (outpoints.length > 0) {
                    consecutiveUnused = 0;
                    for (const op of outpoints) {
                        foundUtxos.push({
                            txhash: op.txhash,
                            index: op.index,
                            denomination: op.denomination,
                            lock: op.lock ?? 0,
                            address: info.address,
                            pubKey: info.pubKey,
                            keyDescriptor: info.keyDescriptor
                        });
                    }
                } else {
                    if (!firstUnusedAddr) firstUnusedAddr = info.address;
                    consecutiveUnused++;
                }
            }
            // Safety cap to avoid infinite RPC loops on extreme wallets
            if (allAddrs.length >= 400) break;
        }
        return { foundUtxos, firstUnusedAddr, unusedPool: allAddrs.filter(a => !foundUtxos.some(u => u.address === a.address)) };
    }

    const [extScan, chgScan, mailboxNotifs, blockNumber] = await Promise.all([
        scanChain(0),
        scanChain(1),
        fetchMailboxNotifications(cfg.paymentCode, rpc),
        rpc.getBlockNumber(quais.Shard.Cyprus1).catch(() => 0)
    ]);

    // Also scan any already-derived BIP-47 receive addresses
    const bip47Utxos = [];
    const bip47Addrs = cfg.bip47ReceiveAddresses || [];
    if (bip47Addrs.length > 0) {
        const outpointsMap = await rpc.getOutpointsByAddresses(bip47Addrs.map(a => a.address));
        for (const info of bip47Addrs) {
            const outpoints = outpointsMap.get(info.address) || [];
            for (const op of outpoints) {
                bip47Utxos.push({
                    txhash: op.txhash,
                    index: op.index,
                    denomination: op.denomination,
                    lock: op.lock ?? 0,
                    address: info.address,
                    pubKey: info.pubKey,
                    keyDescriptor: info.keyDescriptor
                });
            }
        }
    }

    const allUtxos = [...extScan.foundUtxos, ...chgScan.foundUtxos, ...bip47Utxos];
    let spendableQits = 0n;
    let lockedQits = 0n;
    let lockedUtxoCount = 0;
    let nearestUnlockBlock = null;
    const denominationDistribution = {};

    for (const u of allUtxos) {
        const val = quais.denominations[u.denomination] || 0n;
        denominationDistribution[u.denomination] = (denominationDistribution[u.denomination] || 0) + 1;
        if (u.lock && Number(u.lock) > Number(blockNumber)) {
            lockedQits += val;
            lockedUtxoCount++;
            if (nearestUnlockBlock === null || Number(u.lock) < nearestUnlockBlock) {
                nearestUnlockBlock = Number(u.lock);
            }
        } else {
            spendableQits += val;
        }
    }

    const receiveAddress = extScan.firstUnusedAddr || cfg.receiveAddress;
    const changePool = chgScan.unusedPool.slice(0, 40).map(a => a.address);

    // Check which Mailbox counterparties have NOT yet been scanned with Ledger BIP-47 ECDH
    const scannedSenders = new Set(bip47Addrs.map(a => a.senderPaymentCode));
    const unscannedMailboxSenders = mailboxNotifs.filter(pc => pc !== cfg.paymentCode && !scannedSenders.has(pc));

    // Persist non-sensitive cached UTXOs & unused change pool
    cfg.receiveAddress = receiveAddress;
    cfg.cachedUtxos = allUtxos;
    cfg.cachedChangePool = changePool;
    cfg.openChannels = Array.from(new Set([...mailboxNotifs, ...scannedSenders]));
    cfg.lastSyncedBlock = blockNumber;
    saveLedgerQiStore(store);

    const summary = {
        paymentCode: cfg.paymentCode,
        receiveAddress,
        spendableQi: formatQiExact(spendableQits),
        lockedQi: formatQiExact(lockedQits),
        totalQi: formatQiExact(spendableQits + lockedQits),
        utxoCount: allUtxos.length,
        lockedUtxoCount,
        nearestUnlockBlock,
        denominationDistribution,
        openChannels: cfg.openChannels,
        unscannedMailboxSenders,
        syncedAt: Date.now(),
        blockNumber
    };
    saveQiPublicCacheEntry(key, summary);
    return { ...summary, utxos: allUtxos };
}

// ==========================================
// UNSIGNED QI TX BUILDER + MUSIG2 COORDINATOR FOR LEDGER
// ==========================================
function buildFeeEstTx(selection, utxoByKey, sendAddrs, changeAddrs) {
    const txIn = selection.inputs.map(inp => {
        const meta = utxoByKey.get(`${inp.txhash}:${inp.index}`);
        return {
            previousOutpoint: { txHash: inp.txhash, index: quais.toQuantity(inp.index) },
            pubkey: meta.pubKey
        };
    });
    const txOut = [
        ...selection.spendOutputs.map((o, i) => ({ address: sendAddrs[i], denomination: quais.toQuantity(o.denomination) })),
        ...selection.changeOutputs.map((o, i) => ({ address: changeAddrs[i], denomination: quais.toQuantity(o.denomination) }))
    ];
    return { txType: 2, txIn, txOut };
}

async function prepareUnsignedLedgerQiTx({
    slot = 'main',
    mode = 'send', // 'send' | 'convert-to-quai' | 'wrap' | 'aggregate'
    amountQi,
    sendAddresses = [],
    toQuaiAddress = null,
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    maxDenominationAggregate = 6,
    provider = null
}) {
    const key = slot === 'derived' ? 'derived' : 'main';
    const rpc = provider || createProvider();

    // Always sync fresh UTXOs before building a Qi tx
    const synced = await syncLedgerQiSlot(key, { provider: rpc });
    const store = loadLedgerQiStore();
    const cfg = store[key];
    const currentBlock = synced.blockNumber || await rpc.getBlockNumber(quais.Shard.Cyprus1);

    const unlocked = synced.utxos.filter(u => !u.lock || Number(u.lock) <= Number(currentBlock));
    if (unlocked.length === 0) {
        throw new Error('No spendable Qi UTXOs available on Ledger / Nenhum UTXO Qi disponível na Ledger.');
    }

    const utxoByKey = new Map();
    const quaisUtxos = unlocked.map(u => {
        utxoByKey.set(`${u.txhash}:${u.index}`, u);
        const q = new quais.UTXO();
        q.txhash = u.txhash;
        q.index = u.index;
        q.address = u.address;
        q.denomination = u.denomination;
        q.lock = u.lock || 0;
        return q;
    });

    let selector;
    let amountQits = 0n;
    let txData = null;
    let summary = 'Send Qi';
    let destAddrResolver;

    const changePool = (cfg.cachedChangePool && cfg.cachedChangePool.length >= 20)
        ? cfg.cachedChangePool
        : deriveLedgerQiBip44Batch(cfg.bip44PublicKey, cfg.bip44ChainCode, { account: cfg.account || 0, change: 1, count: 40 }).addresses.map(a => a.address);

    if (mode === 'aggregate') {
        selector = new LedgerAggregateCoinSelector(quaisUtxos);
        amountQits = unlocked.reduce((s, u) => s + BigInt(quais.denominations[u.denomination] || 0n), 0n);
        summary = 'Aggregate Qi';
        destAddrResolver = (count) => changePool.slice(0, count);
    } else {
        amountQits = parseQiAmount(amountQi);
        if (mode === 'convert-to-quai') {
            if (!isValidQuaiAddress(toQuaiAddress)) throw new Error('Invalid destination QUAI address.');
            selector = new ConversionCoinSelector(quaisUtxos);
            txData = encodeQiToQuaiConversionData(maxSlippageBps, cfg.receiveAddress);
            summary = 'Qi -> QUAI';
            destAddrResolver = (count) => Array(count).fill(toQuaiAddress.trim());
        } else if (mode === 'wrap') {
            if (!isValidQuaiAddress(toQuaiAddress)) throw new Error('Invalid destination QUAI address for wQI.');
            selector = new ConversionCoinSelector(quaisUtxos);
            txData = WRAPPED_QI_CONTRACT_ADDRESS_BYTES;
            summary = 'Wrap Qi -> wQI';
            destAddrResolver = (count) => Array(count).fill(toQuaiAddress.trim());
        } else {
            // Standard Qi send
            selector = new quais.FewestCoinSelector(quaisUtxos);
            summary = 'Send Qi';
            destAddrResolver = (count) => {
                if (sendAddresses.length < count) {
                    const err = new Error(`NEED_SEND_ADDRESSES:${count}`);
                    err.neededSendAddressCount = count;
                    throw err;
                }
                return sendAddresses.slice(0, count);
            };
        }
    }

    let selection = mode === 'aggregate'
        ? selector.performSelection({ maxDenominationAggregate, maxDenominationOutput: quais.denominations.length - 1 })
        : selector.performSelection({ target: amountQits });

    let destAddrs = destAddrResolver(selection.spendOutputs.length);
    let chgAddrs = changePool.slice(mode === 'aggregate' ? selection.spendOutputs.length : 0, (mode === 'aggregate' ? selection.spendOutputs.length : 0) + selection.changeOutputs.length);

    // Fee estimation loop (matches quais.QiHDWallet!)
    let finalEstFee = 0n;
    for (let attempt = 0; attempt < 5; attempt++) {
        const feeTx = buildFeeEstTx(selection, utxoByKey, destAddrs, chgAddrs);
        let estFee = await rpc.estimateFeeForQi(feeTx);
        estFee = mode === 'aggregate'
            ? (estFee < 10n ? 10n : (estFee * 11n) / 10n)
            : (((estFee * 11n) / 10n) * 2n);
        finalEstFee = estFee;

        const nextSel = mode === 'aggregate'
            ? selector.performSelection({ fee: estFee, maxDenominationAggregate, maxDenominationOutput: quais.denominations.length - 1 })
            : selector.performSelection({ target: amountQits, fee: estFee });

        const needMoreDest = nextSel.spendOutputs.length - destAddrs.length;
        const needMoreChg = nextSel.changeOutputs.length - chgAddrs.length;
        selection = nextSel;
        destAddrs = destAddrResolver(selection.spendOutputs.length);
        const chgStart = mode === 'aggregate' ? selection.spendOutputs.length : 0;
        chgAddrs = changePool.slice(chgStart, chgStart + selection.changeOutputs.length);
        if (needMoreDest <= 0 && needMoreChg <= 0) break;
    }

    const network = await rpc.getNetwork();
    const tx = new quais.QiTransaction();
    tx.chainId = Number(network.chainId || 9);
    tx.txInputs = selection.inputs.map(inp => {
        const meta = utxoByKey.get(`${inp.txhash}:${inp.index}`);
        return { txhash: inp.txhash, index: inp.index, pubkey: meta.pubKey };
    });
    tx.txOutputs = [
        ...selection.spendOutputs.map((o, i) => ({ address: destAddrs[i], denomination: o.denomination })),
        ...selection.changeOutputs.map((o, i) => ({ address: chgAddrs[i], denomination: o.denomination }))
    ];
    if (txData) tx.data = txData;

    const txHashHex = quais.keccak256(tx.unsignedSerialized);
    const inputs = selection.inputs.map(inp => {
        const meta = utxoByKey.get(`${inp.txhash}:${inp.index}`);
        return {
            txhash: inp.txhash,
            index: inp.index,
            pubKey: meta.pubKey,
            address: meta.address,
            keyDescriptor: meta.keyDescriptor
        };
    });

    return {
        txHashHex,
        amountQits: amountQits.toString(),
        amountQi: formatQiExact(amountQits),
        estimatedFeeQits: finalEstFee.toString(),
        estimatedFeeQi: formatQiExact(finalEstFee),
        summary,
        signingMode: inputs.length === 1 ? 'schnorr' : 'musig2',
        inputs,
        unsignedTxPayload: {
            chainId: tx.chainId,
            txInputs: tx.txInputs,
            txOutputs: tx.txOutputs,
            dataHex: txData ? ('0x' + Buffer.from(txData).toString('hex')) : null
        }
    };
}

/**
 * Computes exact BIP-327 MuSig2 session parameters (b_coeff, e_chal, a_coeffs[], flags)
 * matching @brandonblack/musig for Ledger INS 0x07 (MUSIG_PARTIAL_SIGN).
 */
function computeMuSig2Round2Params({ txHashHex, inputPubKeysHex, pubNoncesHex }) {
    const musig = MuSigFactory(musigCrypto);
    const msg = Buffer.from(String(txHashHex).replace(/^0x/i, ''), 'hex');
    const pubKeys = inputPubKeysHex.map(h => new Uint8Array(Buffer.from(String(h).replace(/^0x/i, ''), 'hex')));
    const pubNonces = pubNoncesHex.map(h => new Uint8Array(Buffer.from(String(h).replace(/^0x/i, ''), 'hex')));

    const aggNonce = musig.nonceAgg(pubNonces);
    const keyAggCtx = musig.keyAgg(pubKeys);
    const aggPubKey = keyAggCtx.aggPublicKey;
    const pubKeyX = musigCrypto.pointX(aggPubKey);

    // Recompute exact MuSig2 coefficient b, finalNonce R, challenge e, and per-key coefficients a_i
    const bCoeff = musigCrypto.taggedHash('MuSig/noncecoef', aggNonce, pubKeyX, msg);
    const R1 = aggNonce.subarray(0, 33);
    const R2 = aggNonce.subarray(33, 66);
    const finalNonce = musigCrypto.pointMultiplyAndAddUnsafe(R2, bCoeff, R1, false);
    if (!finalNonce) throw new Error('MuSig2 finalNonce at infinity');
    const eChal = musigCrypto.scalarMod(
        musigCrypto.taggedHash('BIP0340/challenge', musigCrypto.pointX(finalNonce), pubKeyX, msg)
    );

    const negR = !musigCrypto.hasEvenY(finalNonce);
    const negQ = !musigCrypto.hasEvenY(aggPubKey);
    const flags = (negR ? 1 : 0) | (negQ ? 2 : 0);

    // Compute exact BIP-327 KeyAgg coefficients a_i (matches musig/lib/index.js!)
    const pkHash = musigCrypto.taggedHash('KeyAgg list', ...pubKeys);
    const secondIdx = pubKeys.findIndex(pk => Buffer.compare(pk, pubKeys[0]) !== 0);
    const secondPk = secondIdx >= 0 ? pubKeys[secondIdx] : null;
    const SCALAR_1 = new Uint8Array(32); SCALAR_1[31] = 1;

    const aCoeffsHex = pubKeys.map(pk => {
        if (secondPk && Buffer.compare(pk, secondPk) === 0) {
            return '0x' + Buffer.from(SCALAR_1).toString('hex');
        }
        const coef = musigCrypto.taggedHash('KeyAgg coefficient', pkHash, pk);
        return '0x' + Buffer.from(coef).toString('hex');
    });

    return {
        flags,
        bCoeffHex: '0x' + Buffer.from(bCoeff).toString('hex'),
        eChalHex: '0x' + Buffer.from(eChal).toString('hex'),
        aCoeffsHex,
        aggNonceHex: '0x' + Buffer.from(aggNonce).toString('hex'),
        aggPubKeyXHex: '0x' + Buffer.from(pubKeyX).toString('hex')
    };
}

/**
 * Verifies Ledger Schnorr or MuSig2 signatures cryptographically, assembles the signed QiTransaction,
 * and broadcasts it to Quai Cyprus-1!
 */
async function finalizeAndBroadcastLedgerQiTx({
    unsignedTxPayload,
    txHashHex,
    inputPubKeysHex,
    signatureHex = null,
    pubNoncesHex = null,
    partialSigsHex = null,
    provider = null
}) {
    const tx = new quais.QiTransaction();
    tx.chainId = Number(unsignedTxPayload.chainId || 9);
    tx.txInputs = unsignedTxPayload.txInputs;
    tx.txOutputs = unsignedTxPayload.txOutputs;
    if (unsignedTxPayload.dataHex) {
        tx.data = new Uint8Array(Buffer.from(unsignedTxPayload.dataHex.replace(/^0x/i, ''), 'hex'));
    }

    const recomputedHash = quais.keccak256(tx.unsignedSerialized);
    if (recomputedHash.toLowerCase() !== String(txHashHex).toLowerCase()) {
        throw new Error('Qi transaction unsigned hash mismatch');
    }

    const msgHex = recomputedHash.replace(/^0x/i, '');
    let finalSigHex;

    if (tx.txInputs.length === 1) {
        const sigClean = String(signatureHex || '').replace(/^0x/i, '');
        if (sigClean.length !== 128) throw new Error('Invalid 64-byte Schnorr signature from Ledger');
        const pubX = String(inputPubKeysHex[0]).replace(/^0x/i, '').slice(2);
        if (!schnorr.verify(sigClean, msgHex, pubX)) {
            throw new Error('Ledger BIP-340 Schnorr signature failed verification! Check that you unlocked the right Ledger PIN/Passphrase.');
        }
        finalSigHex = '0x' + sigClean;
    } else {
        const musig = MuSigFactory(musigCrypto);
        const msgBytes = new Uint8Array(Buffer.from(msgHex, 'hex'));
        const pubKeys = inputPubKeysHex.map(h => new Uint8Array(Buffer.from(String(h).replace(/^0x/i, ''), 'hex')));
        const pubNonces = pubNoncesHex.map(h => new Uint8Array(Buffer.from(String(h).replace(/^0x/i, ''), 'hex')));
        const partialSigs = partialSigsHex.map(h => new Uint8Array(Buffer.from(String(h).replace(/^0x/i, ''), 'hex')));

        const aggNonce = musig.nonceAgg(pubNonces);
        const sessionKey = musig.startSigningSession(aggNonce, msgBytes, pubKeys);

        for (let i = 0; i < partialSigs.length; i++) {
            const valid = musig.partialVerify({
                sig: partialSigs[i],
                publicKey: pubKeys[i],
                publicNonce: pubNonces[i],
                sessionKey
            });
            if (!valid) {
                throw new Error(`Ledger MuSig2 partial signature #${i} failed verification! Check Ledger PIN/Passphrase.`);
            }
        }

        const aggSig = musig.signAgg(partialSigs, sessionKey);
        const aggSigHex = Buffer.from(aggSig).toString('hex');
        const aggPubXHex = Buffer.from(musig.getXOnlyPubkey(sessionKey)).toString('hex');
        if (!schnorr.verify(aggSigHex, msgHex, aggPubXHex)) {
            throw new Error('Aggregated MuSig2 signature failed BIP-340 Schnorr verification!');
        }
        finalSigHex = '0x' + aggSigHex;
    }

    tx.signature = finalSigHex;
    const rpc = provider || createProvider();
    const resp = await rpc.broadcastTransaction(quais.Zone.Cyprus1, tx.serialized);
    return {
        hash: resp.hash,
        explorerUrl: `${EXPLORER_URL}/tx/${resp.hash}`,
        signature: finalSigHex
    };
}

module.exports = {
    buildPaymentCodeFromBip47,
    parseCounterpartyPaymentCode,
    decompressPubkeyHex,
    deriveLedgerQiBip44Batch,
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
};
