// core/quai.js
const crypto = require('crypto');
const quais = require('quais');
const axios = require('axios');
const { RPC_URL, EXPLORER_URL, EXPLORER_API_URL, TX_WAIT_TIMEOUT_MS } = require('./config');

const DEFAULT_TRANSFER_GAS_LIMIT = 21000n;
const QUAI_COIN_TYPE = 994;
const QUAI_CHAIN_ID = 9;
const MAX_PUBKEY_DERIVE_ATTEMPTS = 250000;
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeBase58Check(payloadBuf) {
    const checksum = crypto.createHash('sha256')
        .update(crypto.createHash('sha256').update(payloadBuf).digest())
        .digest()
        .subarray(0, 4);
    const full = Buffer.concat([payloadBuf, checksum]);

    let value = 0n;
    for (let i = 0; i < full.length; i++) {
        value = (value << 8n) | BigInt(full[i]);
    }
    let encoded = '';
    while (value > 0n) {
        encoded = BASE58_ALPHABET[Number(value % 58n)] + encoded;
        value /= 58n;
    }
    for (let i = 0; i < full.length && full[i] === 0; i++) {
        encoded = '1' + encoded;
    }
    return encoded;
}

function decodeBase58Check(str) {
    if (!str || typeof str !== 'string') {
        throw new Error('Invalid Base58Check input');
    }
    let value = 0n;
    for (let i = 0; i < str.length; i++) {
        const idx = BASE58_ALPHABET.indexOf(str[i]);
        if (idx < 0) throw new Error(`Invalid Base58 character: ${str[i]}`);
        value = value * 58n + BigInt(idx);
    }

    const bytes = [];
    while (value > 0n) {
        bytes.push(Number(value & 0xffn));
        value >>= 8n;
    }
    for (let i = 0; i < str.length && str[i] === '1'; i++) {
        bytes.push(0);
    }
    bytes.reverse();

    const buf = Buffer.from(bytes);
    if (buf.length < 5) {
        throw new Error('Base58Check payload too short');
    }

    const payload = buf.subarray(0, buf.length - 4);
    const checksum = buf.subarray(buf.length - 4);
    const expected = crypto.createHash('sha256')
        .update(crypto.createHash('sha256').update(payload).digest())
        .digest()
        .subarray(0, 4);

    if (!checksum.equals(expected)) {
        throw new Error('Invalid Base58Check checksum in extended public key');
    }
    return payload;
}

/**
 * Parses a BIP-32 extended public key (xpub / ypub / zpub) and extracts
 * the 32-byte chainCode and 33-byte compressed secp256k1 publicKey.
 */
function parseXpub(xpub) {
    const payload = decodeBase58Check(String(xpub || '').trim());
    if (payload.length !== 78) {
        throw new Error(`Invalid xpub length: expected 78 bytes, got ${payload.length}`);
    }
    const depth = payload[4];
    const fingerprint = '0x' + payload.subarray(5, 9).toString('hex');
    const childNum = payload.readUInt32BE(9);
    const chainCode = '0x' + payload.subarray(13, 45).toString('hex');
    const publicKey = '0x' + payload.subarray(45, 78).toString('hex');

    if (payload[45] !== 0x02 && payload[45] !== 0x03) {
        throw new Error('Extended key does not contain a compressed secp256k1 public key');
    }

    return { depth, fingerprint, childNum, chainCode, publicKey };
}

function buildStandardXpub(publicKeyHex, chainCodeHex, account = 0) {
    const pubBuf = Buffer.from(String(publicKeyHex).replace(/^0x/i, ''), 'hex');
    const chainBuf = Buffer.from(String(chainCodeHex).replace(/^0x/i, ''), 'hex');
    if (pubBuf.length !== 33) {
        throw new Error(`Invalid compressed publicKey length: expected 33 bytes, got ${pubBuf.length}`);
    }
    if (chainBuf.length !== 32) {
        throw new Error(`Invalid chainCode length: expected 32 bytes, got ${chainBuf.length}`);
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(0x0488b21e, 0); // Standard BIP-32 mainnet xpub magic
    header.writeUInt8(3, 4);             // depth 3 (m/44'/994'/0')
    header.writeUInt32BE(0, 5);          // parent fingerprint placeholder
    header.writeUInt32BE((0x80000000 | (account >>> 0)) >>> 0, 9);
    return encodeBase58Check(Buffer.concat([header, chainBuf, pubBuf]));
}

/**
 * Derives the exact first valid Quai Cyprus-1 address from a BIP-44 account-level
 * public key and chain code (e.g. from OneKey Classic 1S at m/44'/994'/0').
 * Uses only public quais APIs and matches QuaiHDWallet.fromMnemonic(mnemonic).getNextAddress(0, Zone.Cyprus1) 100%.
 */
function deriveCyprus1AddressFromAccountPublicKey(publicKeyHex, chainCodeHex, account = 0, change = 0) {
    if (!publicKeyHex || !chainCodeHex) {
        throw new Error('Both publicKey and chainCode are required to derive a Quai Cyprus-1 address');
    }
    const xpub = buildStandardXpub(publicKeyHex, chainCodeHex, account);
    const accountNode = quais.HDNodeWallet.fromExtendedKey(xpub);
    const changeNode = accountNode.deriveChild(change);

    for (let index = 0; index < MAX_PUBKEY_DERIVE_ATTEMPTS; index++) {
        const child = changeNode.deriveChild(index);
        if (quais.getZoneForAddress(child.address) === quais.Zone.Cyprus1 && quais.isQuaiAddress(child.address)) {
            return {
                address: child.address,
                publicKey: child.publicKey,
                account,
                change,
                index,
                zone: quais.Zone.Cyprus1,
                path: `m/44'/${QUAI_COIN_TYPE}'/${account}'/${change}/${index}`
            };
        }
    }

    throw new Error(`Could not derive a valid Quai Cyprus-1 address within ${MAX_PUBKEY_DERIVE_ATTEMPTS} indices`);
}

function deriveCyprus1AddressFromXpub(xpub, account = 0, change = 0) {
    const parsed = parseXpub(xpub);
    return deriveCyprus1AddressFromAccountPublicKey(parsed.publicKey, parsed.chainCode, account, change);
}

/**
 * Resolves a Quai Cyprus-1 address from OneKey account key material
 * (accepts either { publicKey, chainCode } or { xpub }).
 */
function resolveOneKeyCyprus1Address({ publicKey, chainCode, xpub, account = 0, change = 0 }) {
    if (publicKey && chainCode) {
        return deriveCyprus1AddressFromAccountPublicKey(publicKey, chainCode, account, change);
    }
    if (xpub) {
        return deriveCyprus1AddressFromXpub(xpub, account, change);
    }
    throw new Error('Missing OneKey account public key/chain code or xpub');
}

function formatQuaiExact(weiValue) {
    const formatted = quais.formatUnits(weiValue || 0n, 18);
    if (!formatted.includes('.')) return formatted;
    return formatted.replace(/\.?0+$/, '') || '0';
}

function createProvider() {
    return new quais.JsonRpcProvider(RPC_URL, undefined, { usePathing: true });
}

function isInsufficientFundsError(error) {
    if (!error) return false;
    if (error.code === 'INSUFFICIENT_FUNDS') return true;
    const msg = `${error.shortMessage || ''} ${error.message || ''} ${error.info?.error?.message || ''}`;
    return /insufficient funds|base fee exceeds gas limit|exceeds balance/i.test(msg);
}

async function deriveAddresses(seedPhrase, bip39Passphrase = '') {
    const mainMnemonic = quais.Mnemonic.fromPhrase(seedPhrase);
    const mainWallet = quais.QuaiHDWallet.fromMnemonic(mainMnemonic);
    const mainAddress = (await mainWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;

    const derivedMnemonic = quais.Mnemonic.fromPhrase(seedPhrase, bip39Passphrase || '');
    const derivedWallet = quais.QuaiHDWallet.fromMnemonic(derivedMnemonic);
    const derivedAddress = (await derivedWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;

    return { mainAddress, derivedAddress };
}

async function verifyDerivedPassphrase(seedPhrase, bip39Passphrase, expectedDerivedAddress) {
    const derivedMnemonic = quais.Mnemonic.fromPhrase(seedPhrase, bip39Passphrase || '');
    const derivedWallet = quais.QuaiHDWallet.fromMnemonic(derivedMnemonic);
    const derivedAddress = (await derivedWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;

    if (!expectedDerivedAddress) {
        return { valid: true, derivedAddress };
    }

    return {
        valid: derivedAddress.toLowerCase() === expectedDerivedAddress.toLowerCase(),
        derivedAddress
    };
}

async function getBalances(mainAddress, derivedAddress) {
    const provider = createProvider();
    const [mainWei, derivedWei] = await Promise.all([
        mainAddress ? provider.getBalance(mainAddress) : Promise.resolve(0n),
        derivedAddress ? provider.getBalance(derivedAddress) : Promise.resolve(0n)
    ]);

    return {
        main: mainAddress ? {
            address: mainAddress,
            balanceWei: mainWei,
            balanceQuai: formatQuaiExact(mainWei)
        } : null,
        derived: derivedAddress ? {
            address: derivedAddress,
            balanceWei: derivedWei,
            balanceQuai: formatQuaiExact(derivedWei)
        } : null
    };
}

/**
 * Estimates gas limit, fee price, total network fee (with a 15% safety margin for fee fluctuations),
 * and maximum sendable amount from a given balance.
 */
async function estimateTransferFee({ from, to, valueWei = 0n, balanceWei = null, provider = null, gasLimit: customGasLimit = null, data = '0x' }) {
    const rpc = provider || createProvider();
    const resolvedBalance = balanceWei !== null ? balanceWei : await rpc.getBalance(from);

    let gasLimit = DEFAULT_TRANSFER_GAS_LIMIT;
    if (customGasLimit !== undefined && customGasLimit !== null) {
        const parsed = BigInt(customGasLimit);
        if (parsed >= DEFAULT_TRANSFER_GAS_LIMIT) {
            gasLimit = parsed;
        }
    } else {
        try {
            const estimateTarget = to && quais.isAddress(to) ? to : from;
            const estimated = await rpc.estimateGas({
                from,
                to: estimateTarget,
                value: valueWei > 0n && valueWei <= resolvedBalance ? valueWei : 0n,
                data: data && data !== '0x' ? data : undefined
            });
            if (estimated && estimated > 0n) {
                gasLimit = estimated;
            }
        } catch (_) {
            // Fallback to standard 21000 gas transfer limit when estimateGas fails (e.g., full balance)
            gasLimit = DEFAULT_TRANSFER_GAS_LIMIT;
        }
    }

    let gasPrice = 1000000000n; // 1 Gwei safe fallback
    try {
        const zone = (typeof quais.getZoneForAddress === 'function' && from && quais.getZoneForAddress(from)) || quais.Zone.Cyprus1;
        const feeData = await rpc.getFeeData(zone, true);
        const candidate = feeData?.gasPrice || feeData?.maxFeePerGas;
        if (candidate && candidate > 0n) {
            gasPrice = candidate;
        }
    } catch (_) {
        // Keep fallback gasPrice
    }

    // Apply 15% safety buffer to avoid failure if base fee ticks upward before broadcast
    const rawFeeWei = gasLimit * gasPrice;
    const estimatedFeeWei = (rawFeeWei * 115n) / 100n;
    const maxSendableWei = resolvedBalance > estimatedFeeWei ? resolvedBalance - estimatedFeeWei : 0n;

    return {
        balanceWei: resolvedBalance,
        balanceQuai: formatQuaiExact(resolvedBalance),
        gasLimit,
        gasPrice,
        estimatedFeeWei,
        estimatedFeeQuai: formatQuaiExact(estimatedFeeWei),
        maxSendableWei,
        maxSendableQuai: formatQuaiExact(maxSendableWei)
    };
}

async function waitWithTimeout(tx, confirmations = 1, timeoutMs = TX_WAIT_TIMEOUT_MS) {
    let timer;
    try {
        const receipt = await Promise.race([
            tx.wait(confirmations),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    const err = new Error(`Transaction confirmation timed out after ${Math.round(timeoutMs / 1000)}s`);
                    err.code = 'TX_CONFIRMATION_TIMEOUT';
                    err.txHash = tx.hash;
                    err.explorerTxUrl = `${EXPLORER_URL}/tx/${tx.hash}`;
                    reject(err);
                }, timeoutMs);
            })
        ]);
        return receipt;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

const TX_CACHE_TTL_MS = 8000;
const txHistoryCache = new Map();

function mapExplorerTxItem(tx, lowerAddress, isV2 = false) {
    if (isV2) {
        const fromAddr = tx?.from?.hash || '';
        const toAddr = tx?.to?.hash || '';
        const valStr = String(tx?.value || '0');
        const tsSec = tx?.timestamp ? Math.floor(Date.parse(tx.timestamp) / 1000) : 0;
        const isReceived = Boolean(toAddr && toAddr.toLowerCase() === lowerAddress);
        const isSent = Boolean(fromAddr && fromAddr.toLowerCase() === lowerAddress);
        return {
            hash: tx.hash,
            blockNumber: tx.block_number != null ? String(tx.block_number) : '',
            timeStamp: Number.isFinite(tsSec) && tsSec > 0 ? String(tsSec) : '',
            from: fromAddr,
            to: toAddr,
            value: formatQuaiExact(valStr),
            valueWei: valStr,
            isError: tx.status === 'error' || tx.result === 'error',
            txType: isReceived ? 'received' : isSent ? 'sent' : 'other'
        };
    }
    const isReceived = Boolean(tx.to && tx.to.toLowerCase() === lowerAddress);
    const isSent = Boolean(tx.from && tx.from.toLowerCase() === lowerAddress);
    return {
        hash: tx.hash,
        blockNumber: tx.blockNumber,
        timeStamp: tx.timeStamp,
        from: tx.from,
        to: tx.to,
        value: formatQuaiExact(tx.value || '0'),
        valueWei: tx.value,
        isError: tx.isError === '1',
        txType: isReceived ? 'received' : isSent ? 'sent' : 'other'
    };
}

function filterMappedTxs(mappedTxs, type) {
    if (type === 'received') return mappedTxs.filter(t => t.txType === 'received');
    if (type === 'sent') return mappedTxs.filter(t => t.txType === 'sent');
    return mappedTxs;
}

async function fetchTransactions(address, type = 'all', sort = 'desc', { bypassCache = false, fetchFn = null } = {}) {
    const lowerAddress = String(address || '').toLowerCase();
    const cacheKey = `${lowerAddress}|${sort}`;
    const now = Date.now();
    if (!bypassCache) {
        const cached = txHistoryCache.get(cacheKey);
        if (cached && (now - cached.at) < TX_CACHE_TTL_MS) {
            return {
                transactions: filterMappedTxs(cached.mappedTxs, type),
                empty: cached.mappedTxs.length === 0,
                source: cached.source
            };
        }
    }

    const v1Url = `${EXPLORER_API_URL}?module=account&action=txlist&address=${encodeURIComponent(address)}&startblock=0&endblock=99999999&sort=${sort}`;
    const v2Url = `${EXPLORER_API_URL}/v2/addresses/${encodeURIComponent(address)}/transactions`;
    const httpGet = fetchFn || ((url) => axios.get(url, { timeout: 10000 }));

    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await httpGet(v1Url);
            const payload = response?.data || {};
            if (payload.status === '0' && payload.message && payload.message.includes('No transactions found')) {
                txHistoryCache.set(cacheKey, { at: Date.now(), mappedTxs: [], source: 'v1' });
                return { transactions: [], empty: true, source: 'v1' };
            }
            if (payload.status === '1') {
                const allTxs = Array.isArray(payload.result) ? payload.result : [];
                const mappedTxs = allTxs.map(tx => mapExplorerTxItem(tx, lowerAddress, false));
                txHistoryCache.set(cacheKey, { at: Date.now(), mappedTxs, source: 'v1' });
                return { transactions: filterMappedTxs(mappedTxs, type), empty: mappedTxs.length === 0, source: 'v1' };
            }
            const err = new Error(`${payload.message || 'API error'} | ${payload.result || ''}`);
            err.isApiError = true;
            throw err;
        } catch (err) {
            if (err.isApiError) throw err;
            lastErr = err;
            if (attempt === 0) {
                await new Promise(r => setTimeout(r, 350));
            }
        }
    }

    // Fallback to Blockscout v2 API if v1 returned transient 500/502 or network timeout
    try {
        const v2Res = await httpGet(v2Url);
        const items = Array.isArray(v2Res?.data?.items) ? v2Res.data.items : [];
        let mappedTxs = items.map(tx => mapExplorerTxItem(tx, lowerAddress, true));
        if (sort === 'asc') mappedTxs = [...mappedTxs].reverse();
        txHistoryCache.set(cacheKey, { at: Date.now(), mappedTxs, source: 'v2' });
        return { transactions: filterMappedTxs(mappedTxs, type), empty: mappedTxs.length === 0, source: 'v2' };
    } catch (v2Err) {
        if (v2Err?.response?.status === 404) {
            txHistoryCache.set(cacheKey, { at: Date.now(), mappedTxs: [], source: 'v2' });
            return { transactions: [], empty: true, source: 'v2' };
        }
        const upstreamErr = lastErr || v2Err;
        if (upstreamErr?.response?.status) {
            upstreamErr.statusCode = upstreamErr.response.status;
        }
        throw upstreamErr;
    }
}

const PRICE_CACHE_TTL_MS = 60000;
let quaiPriceCache = null;

function resolveFallbackBrl(usd) {
    if (quaiPriceCache?.data?.usd && quaiPriceCache?.data?.brl) {
        return Number((usd * (quaiPriceCache.data.brl / quaiPriceCache.data.usd)).toFixed(6));
    }
    return null;
}

async function fetchQuaiRpcRate(provider = null, timeoutMs = 4000) {
    try {
        const rpc = provider || createProvider();
        const rateQits = await Promise.race([
            rpc.getLatestQuaiToQiRate(quais.Zone.Cyprus1, quais.parseQuai('1')),
            new Promise((_, reject) => setTimeout(() => reject(new Error('RPC timeout')), timeoutMs))
        ]);
        if (rateQits == null) return null;
        return quais.formatQi(rateQits);
    } catch (_) {
        return null;
    }
}

/**
 * Fetches live QUAI market spot price (USD, BRL, 24h %) with 60s TTL cache,
 * resilient exchange fallback (CoinGecko -> Gate.io -> MEXC),
 * plus on-chain Quai RPC QUAI->Qi conversion rate.
 */
async function fetchQuaiPrice({ bypassCache = false, fetchFn = null, provider = null } = {}) {
    const now = Date.now();
    if (!bypassCache && quaiPriceCache && (now - quaiPriceCache.at) < PRICE_CACHE_TTL_MS) {
        return { ...quaiPriceCache.data, stale: false };
    }

    const httpGet = fetchFn || ((url) => axios.get(url, { timeout: 6000 }));
    const rpcRatePromise = (!fetchFn || provider) ? fetchQuaiRpcRate(provider) : Promise.resolve(null);
    const providers = [
        {
            name: 'coingecko',
            url: 'https://api.coingecko.com/api/v3/simple/price?ids=quai-network&vs_currencies=usd,brl&include_24hr_change=true',
            parse: (payload) => {
                const q = payload?.['quai-network'];
                const usd = Number(q?.usd);
                if (!Number.isFinite(usd) || usd <= 0) return null;
                const brl = Number(q?.brl);
                const chg = Number(q?.usd_24h_change);
                return {
                    usd,
                    brl: Number.isFinite(brl) && brl > 0 ? brl : null,
                    change24h: Number.isFinite(chg) ? chg : null
                };
            }
        },
        {
            name: 'gate.io',
            url: 'https://api.gateio.ws/api/v4/spot/tickers?currency_pair=QUAI_USDT',
            parse: (payload) => {
                const row = Array.isArray(payload) ? payload[0] : null;
                const usd = Number(row?.last);
                if (!Number.isFinite(usd) || usd <= 0) return null;
                const chg = Number(row?.change_percentage);
                return {
                    usd,
                    brl: resolveFallbackBrl(usd),
                    change24h: Number.isFinite(chg) ? chg : null
                };
            }
        },
        {
            name: 'mexc',
            url: 'https://api.mexc.com/api/v3/ticker/24hr?symbol=QUAIUSDT',
            parse: (payload) => {
                const usd = Number(payload?.lastPrice);
                if (!Number.isFinite(usd) || usd <= 0) return null;
                const rawChg = Number(payload?.priceChangePercent);
                return {
                    usd,
                    brl: resolveFallbackBrl(usd),
                    change24h: Number.isFinite(rawChg) ? rawChg * 100 : null
                };
            }
        }
    ];

    let lastErr = null;
    for (const src of providers) {
        try {
            const response = await httpGet(src.url);
            const parsed = src.parse(response?.data);
            if (parsed) {
                const rpcQuaiToQi = await rpcRatePromise;
                const data = {
                    ...parsed,
                    rpcQuaiToQi: rpcQuaiToQi || quaiPriceCache?.data?.rpcQuaiToQi || null,
                    source: src.name,
                    updatedAt: Date.now()
                };
                quaiPriceCache = { at: data.updatedAt, data };
                return { ...data, stale: false };
            }
        } catch (err) {
            lastErr = err;
        }
    }

    const rpcQuaiToQi = await rpcRatePromise;
    if (quaiPriceCache) {
        return {
            ...quaiPriceCache.data,
            rpcQuaiToQi: rpcQuaiToQi || quaiPriceCache.data.rpcQuaiToQi || null,
            stale: true
        };
    }
    throw lastErr || new Error('Unable to fetch QUAI market price');
}

/**
 * Prepares an unsigned Quai Cyprus-1 transfer payload for hardware wallet signing
 * (OneKey Classic 1S future firmware compatibility).
 */
async function buildUnsignedQuaiTx({ from, to, valueWei, provider = null }) {
    const rpc = provider || createProvider();
    const [nonce, balanceWei] = await Promise.all([
        rpc.getTransactionCount(from, 'pending'),
        rpc.getBalance(from)
    ]);
    const fee = await estimateTransferFee({
        from,
        to,
        valueWei,
        balanceWei,
        provider: rpc
    });

    return {
        from,
        to,
        valueWei,
        nonce,
        gasLimit: fee.gasLimit,
        gasPrice: fee.gasPrice,
        chainId: QUAI_CHAIN_ID,
        balanceWei,
        fee
    };
}

/**
 * Serializes an unsigned Quai Type-0 transaction to canonical Protobuf bytes
 * for native hardware signing (e.g., Ledger Quai app E0 04).
 */
function serializeUnsignedQuaiProtoTx({
    from,
    to,
    valueWei,
    gasPrice,
    gasLimit,
    nonce,
    chainId = QUAI_CHAIN_ID,
    data = '0x'
}) {
    const quaiTx = quais.QuaiTransaction.from({
        type: 0,
        from,
        to,
        value: BigInt(valueWei),
        gasPrice: BigInt(gasPrice),
        gasLimit: BigInt(gasLimit),
        nonce: Number(nonce),
        chainId: Number(chainId),
        data: data || '0x'
    });
    const protoTx = quaiTx.toProtobuf(false);
    const protoBytes = quais.encodeProtoTransaction(protoTx);
    const rawTxHex = quais.hexlify(protoBytes).slice(2);
    const unsignedHash = quais.keccak256(protoBytes);
    return { quaiTx, protoBytes, rawTxHex, unsignedHash };
}

/**
 * Verifies a hardware signature (r, s, yParity) against the unsigned Quai Protobuf hash
 * and returns the serialized signed transaction ready for broadcastTransaction().
 */
function assembleSignedQuaiProtoTx({ txParams, r, s, yParity }) {
    const { quaiTx, unsignedHash } = serializeUnsignedQuaiProtoTx(txParams);
    const parity = Number(yParity);
    if (parity !== 0 && parity !== 1) {
        throw new Error(`Invalid signature yParity (${yParity}). Expected 0 or 1.`);
    }
    const cleanR = String(r || '').startsWith('0x') ? String(r) : `0x${r}`;
    const cleanS = String(s || '').startsWith('0x') ? String(s) : `0x${s}`;
    const sig = quais.Signature.from({
        r: cleanR,
        s: cleanS,
        yParity: parity
    });

    const recoveredAddress = quais.recoverAddress(unsignedHash, sig);
    if (txParams.from && recoveredAddress.toLowerCase() !== String(txParams.from).toLowerCase()) {
        throw new Error(
            `Ledger signature recovered ${recoveredAddress}, expected ${txParams.from}. Check that you unlocked the right Ledger wallet / Passphrase (25th word) / Assinatura da Ledger recuperou ${recoveredAddress}, esperado ${txParams.from}. Verifique se desbloqueou a carteira / Passphrase correta na Ledger.`
        );
    }

    quaiTx.signature = sig;
    return {
        signedTx: quaiTx.serialized,
        recoveredAddress,
        unsignedHash
    };
}

/**
 * Broadcasts a raw signed transaction hex string to the Quai Network RPC.
 * Note: quais JsonRpcProvider.broadcastTransaction expects (zone, signedTx).
 */
async function broadcastSignedTx(signedRawTx, provider = null, zone = quais.Zone.Cyprus1) {
    const rpc = provider || createProvider();
    return await rpc.broadcastTransaction(zone, signedRawTx);
}

function getExplorerTxUrl(hash) {
    return `${EXPLORER_URL}/tx/${hash}`;
}

function getExplorerAddressUrl(address) {
    return `${EXPLORER_URL}/address/${address}`;
}

module.exports = {
    QUAI_COIN_TYPE,
    QUAI_CHAIN_ID,
    formatQuaiExact,
    createProvider,
    isInsufficientFundsError,
    deriveAddresses,
    verifyDerivedPassphrase,
    parseXpub,
    deriveCyprus1AddressFromAccountPublicKey,
    deriveCyprus1AddressFromXpub,
    resolveOneKeyCyprus1Address,
    getBalances,
    estimateTransferFee,
    buildUnsignedQuaiTx,
    serializeUnsignedQuaiProtoTx,
    assembleSignedQuaiProtoTx,
    broadcastSignedTx,
    waitWithTimeout,
    fetchTransactions,
    fetchQuaiPrice,
    getExplorerTxUrl,
    getExplorerAddressUrl
};
