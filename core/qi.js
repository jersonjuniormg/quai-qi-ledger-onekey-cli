// core/qi.js
// Native Quai Network Qi (UTXO / BIP-44 969' / BIP-47 Payment Codes) + Conversions + Wrapped Qi (wQI)
// Compatible with Pelagus Wallet 1.0 mainnet protocol specifications.

const fs = require('fs');
const path = require('path');
const quais = require('quais');
const { DATA_DIR, EXPLORER_URL, EXPLORER_API_URL, TX_WAIT_TIMEOUT_MS } = require('./config');
const { createProvider, formatQuaiExact, waitWithTimeout } = require('./quai');
const { encryptSeedPhrase, decryptSeedPhrase } = require('./crypto');

const QI_COIN_TYPE = 969;
const QI_DECIMALS = 3; // 1 Qi = 1000 qits
const DEFAULT_MAX_SLIPPAGE_BPS = 100; // 1.00% (100 basis points)
const CONVERT_QUAI_TO_QI_GAS_LIMIT = 1000000n;
const UNWRAP_QI_GAS_LIMIT = 1100000n;
const WQI_TRANSFER_GAS_LIMIT = 100000n;

// Pelagus 1.0 Mainnet contract addresses (Quai Cyprus-1, Chain ID 9)
const MAILBOX_CONTRACT_ADDRESS = '0x004C82298b3ED69a949008d7037918B13A4260c5';
const WRAPPED_QI_CONTRACT_ADDRESS = '0x002b2596EcF05C93a31ff916E8b456DF6C77c750';
const WRAPPED_QI_CONTRACT_ADDRESS_BYTES = new Uint8Array(
    Buffer.from(WRAPPED_QI_CONTRACT_ADDRESS.replace(/^0x/i, ''), 'hex')
);

const MOCK_QI_ADDRESS = '0x0090000000000000000000000000000000000000';
const MOCK_QUAI_ADDRESS = '0x0010000000000000000000000000000000000000';

const MAILBOX_ABI = [
    'function notify(string senderPaymentCode, string receiverPaymentCode)',
    'function getNotifications(string receiverPaymentCode) view returns (string[])',
    'event NotificationSent(string senderPaymentCode, string receiverPaymentCode)'
];

const WRAPPED_QI_ABI = [
    'function balanceOf(address owner) view returns (uint256)',
    'function decimals() view returns (uint8)',
    'function symbol() view returns (string)',
    'function transfer(address to, uint256 amount) external returns (bool)',
    'function claimDeposit() external returns (uint256)',
    'function unwrapQi(address to, uint256 amount, uint64 gasLimit) external'
];

// Non-sensitive public Qi cache (paymentCode, last known balances, channels, local tx history)
// NEVER stores seed phrases or private keys!
function getQiPublicCachePath() {
    return path.join(DATA_DIR, 'qi-public-cache.json');
}

// Companion encrypted Qi wallet (used when main wallet is a Hardware Wallet like Ledger / OneKey)
function getCompanionQiPath() {
    return path.join(DATA_DIR, 'qi-companion.enc.json');
}

function ensureQiDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
}

function formatQiExact(qitsValue) {
    const val = BigInt(qitsValue || 0n);
    const formatted = quais.formatQi(val);
    if (!formatted.includes('.')) return formatted;
    return formatted.replace(/\.?0+$/, '') || '0';
}

function parseQiAmount(amountStr) {
    const normalized = String(amountStr ?? '').trim().replace(',', '.');
    if (!normalized || isNaN(parseFloat(normalized)) || parseFloat(normalized) <= 0) {
        throw new Error('Invalid Qi amount / Valor em Qi inválido.');
    }
    const qits = quais.parseQi(normalized);
    if (qits <= 0n) {
        throw new Error('Qi amount must be greater than 0.001 Qi / O valor deve ser maior que 0.001 Qi.');
    }
    return qits;
}

function encodeTwoBytesBigEndian(value) {
    const num = Number(value);
    if (!Number.isInteger(num) || num < 0 || num > 65535) {
        throw new Error(`Invalid slippage basis points: ${value} (expected integer 0..65535)`);
    }
    const buf = new ArrayBuffer(2);
    const view = new DataView(buf);
    view.setUint16(0, num, false); // big-endian
    return new Uint8Array(buf);
}

function encodeQuaiToQiSlippageHex(maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS) {
    const bytes = encodeTwoBytesBigEndian(maxSlippageBps);
    return '0x' + Buffer.from(bytes).toString('hex');
}

function encodeQiToQuaiConversionData(maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS, refundQiAddress) {
    if (!refundQiAddress || !quais.isQiAddress(refundQiAddress)) {
        throw new Error(`Invalid Qi refund address: ${refundQiAddress}`);
    }
    const slippageBytes = encodeTwoBytesBigEndian(maxSlippageBps);
    const addrBytes = Buffer.from(refundQiAddress.replace(/^0x/i, ''), 'hex');
    if (addrBytes.length !== 20) {
        throw new Error('Qi refund address must be 20 bytes');
    }
    const combined = new Uint8Array(slippageBytes.length + addrBytes.length);
    combined.set(slippageBytes, 0);
    combined.set(addrBytes, slippageBytes.length);
    return combined;
}

function isValidPaymentCode(code) {
    if (!code || typeof code !== 'string') return false;
    const trimmed = code.trim();
    if (!trimmed.startsWith('PM8T')) return false;
    try {
        const paymentCodes = require('quais/lib/commonjs/wallet/payment-codes.js');
        if (typeof paymentCodes.validatePaymentCode === 'function') {
            return Boolean(paymentCodes.validatePaymentCode(trimmed));
        }
    } catch (_) {
        // Fallback length/alphabet validation if internal subpath changes
    }
    return /^PM8T[1-9A-HJ-NP-Za-km-z]{100,120}$/.test(trimmed);
}

function isValidQiAddress(address) {
    if (!address || typeof address !== 'string') return false;
    try {
        return Boolean(quais.isQiAddress(address.trim()));
    } catch (_) {
        return false;
    }
}

function isValidQuaiAddress(address) {
    if (!address || typeof address !== 'string') return false;
    try {
        return Boolean(quais.isQuaiAddress(address.trim()));
    } catch (_) {
        return false;
    }
}

/**
 * Derives a QiHDWallet from a BIP-39 mnemonic phrase + optional BIP-39 passphrase.
 * Matches Pelagus Wallet 1.0 derivation (m/44'/969'/0' + BIP-47 m/47'/969').
 */
async function deriveQiWallet(seedPhrase, bip39Passphrase = '', provider = null) {
    const mnemonic = quais.Mnemonic.fromPhrase(seedPhrase, bip39Passphrase || '');
    const qiWallet = quais.QiHDWallet.fromMnemonic(mnemonic);
    if (provider) {
        qiWallet.connect(provider);
    }
    const paymentCode = qiWallet.getPaymentCode(0);
    const firstAddrInfo = await qiWallet.getNextAddress(0, quais.Zone.Cyprus1);
    return {
        qiWallet,
        paymentCode,
        receiveAddress: firstAddrInfo.address
    };
}

/**
 * Queries the Pelagus Payment Channel Mailbox contract on Cyprus-1 for incoming notifications.
 */
async function fetchMailboxNotifications(receiverPaymentCode, provider = null) {
    const rpc = provider || createProvider();
    try {
        const mailbox = new quais.Contract(MAILBOX_CONTRACT_ADDRESS, MAILBOX_ABI, rpc);
        const list = await mailbox.getNotifications(receiverPaymentCode);
        if (!Array.isArray(list)) return [];
        return list.filter(pc => typeof pc === 'string' && isValidPaymentCode(pc));
    } catch (_) {
        return [];
    }
}

async function doesMailboxChannelExist(senderPaymentCode, receiverPaymentCode, provider = null) {
    const notifications = await fetchMailboxNotifications(receiverPaymentCode, provider);
    return notifications.includes(senderPaymentCode);
}

/**
 * Picks an unused external Qi address from gap addresses or derives a fresh one.
 */
async function getUnusedQiReceiveAddress(qiWallet) {
    const gapAddresses = qiWallet.getGapAddressesForZone(quais.Zone.Cyprus1) || [];
    if (gapAddresses.length > 0 && gapAddresses[0].address) {
        return gapAddresses[0].address;
    }
    const next = await qiWallet.getNextAddress(0, quais.Zone.Cyprus1);
    return next.address;
}

/**
 * Synchronizes a QiHDWallet against the Quai Cyprus-1 RPC and Pelagus Mailbox contract.
 * Computes spendable, locked, total balances, UTXO count, and denomination distribution.
 */
async function syncQiWalletState(qiWallet, { provider = null, fullScan = false, extraPaymentCodes = [] } = {}) {
    const rpc = provider || createProvider();
    qiWallet.connect(rpc);

    const paymentCode = qiWallet.getPaymentCode(0);

    // 1. Discover incoming BIP-47 payment channels via Pelagus Mailbox contract
    const mailboxNotifs = await fetchMailboxNotifications(paymentCode, rpc);
    const allCounterparties = Array.from(new Set([...mailboxNotifs, ...(extraPaymentCodes || [])]));
    for (const pc of allCounterparties) {
        if (pc && pc !== paymentCode && isValidPaymentCode(pc) && !qiWallet.channelIsOpen(pc)) {
            try {
                qiWallet.openChannel(pc);
            } catch (_) {
                // Ignore invalid counterparty payment codes
            }
        }
    }

    // 2. Scan or sync UTXOs in Cyprus-1
    const existingExternal = qiWallet.getAddressesForZone(quais.Zone.Cyprus1) || [];
    if (fullScan || existingExternal.length <= 1) {
        await qiWallet.scan(quais.Zone.Cyprus1, 0);
    } else {
        await qiWallet.sync(quais.Zone.Cyprus1, 0);
    }

    // 3. Query current block height & compute spendable/locked balances
    let currentBlockNumber;
    try {
        currentBlockNumber = await rpc.getBlockNumber(quais.Shard.Cyprus1);
    } catch (_) {
        currentBlockNumber = undefined;
    }

    const [spendableQits, lockedQits] = await Promise.all([
        qiWallet.getSpendableBalance(quais.Zone.Cyprus1, currentBlockNumber, true),
        qiWallet.getLockedBalance(quais.Zone.Cyprus1, currentBlockNumber, true)
    ]);
    const totalQits = spendableQits + lockedQits;

    const outpoints = qiWallet.getOutpoints(quais.Zone.Cyprus1) || [];
    const denominationDistribution = {};
    for (const item of outpoints) {
        const denom = item?.outpoint?.denomination;
        if (denom !== undefined && denom !== null) {
            denominationDistribution[denom] = (denominationDistribution[denom] || 0) + 1;
        }
    }

    const receiveAddress = await getUnusedQiReceiveAddress(qiWallet);

    return {
        paymentCode,
        receiveAddress,
        spendableQits,
        lockedQits,
        totalQits,
        spendableQi: formatQiExact(spendableQits),
        lockedQi: formatQiExact(lockedQits),
        totalQi: formatQiExact(totalQits),
        utxoCount: outpoints.length,
        denominationDistribution,
        openChannels: qiWallet.openChannels || [],
        syncedAt: Date.now(),
        blockNumber: currentBlockNumber ?? null
    };
}

/**
 * Fetches live Pelagus-style conversion rate & expected output with slippage estimate.
 * direction: 'quai-to-qi' | 'qi-to-quai'
 */
async function getConversionQuote({ direction = 'quai-to-qi', amount = '1', provider = null }) {
    const rpc = provider || createProvider();
    const normalized = String(amount ?? '1').trim().replace(',', '.');
    const numericAmt = parseFloat(normalized);

    if (direction === 'qi-to-quai') {
        const rateWei = await rpc.getLatestQiToQuaiRate(quais.Zone.Cyprus1, quais.parseQi('1'));
        const rateFormatted = formatQuaiExact(rateWei);
        let expectedWei = 0n;
        let expectedFormatted = '0';
        let expectedSlippagePct = 0;

        if (!isNaN(numericAmt) && numericAmt > 0) {
            const parsedQits = quais.parseQi(normalized);
            expectedWei = await rpc.calculateConversionAmount({
                from: MOCK_QI_ADDRESS,
                to: MOCK_QUAI_ADDRESS,
                value: parsedQits
            });
            expectedFormatted = formatQuaiExact(expectedWei);
            const ideal = parseFloat(rateFormatted) * numericAmt;
            if (ideal > 0) {
                expectedSlippagePct = Math.max(0, ((ideal - parseFloat(expectedFormatted)) / ideal) * 100);
            }
        }

        return {
            direction: 'qi-to-quai',
            fromAsset: 'Qi',
            toAsset: 'QUAI',
            inputAmount: normalized,
            rate: rateFormatted,
            rateLabel: `1 Qi ≈ ${rateFormatted} QUAI`,
            expectedOutput: expectedFormatted,
            expectedOutputRaw: expectedWei.toString(),
            expectedSlippagePct: Number(expectedSlippagePct.toFixed(4)),
            lockupDays: 14
        };
    }

    // Default: quai-to-qi
    const rateQits = await rpc.getLatestQuaiToQiRate(quais.Zone.Cyprus1, quais.parseQuai('1'));
    const rateFormatted = formatQiExact(rateQits);
    let expectedQits = 0n;
    let expectedFormatted = '0';
    let expectedSlippagePct = 0;

    if (!isNaN(numericAmt) && numericAmt > 0) {
        const parsedWei = quais.parseQuai(normalized);
        expectedQits = await rpc.calculateConversionAmount({
            from: MOCK_QUAI_ADDRESS,
            to: MOCK_QI_ADDRESS,
            value: parsedWei
        });
        expectedFormatted = formatQiExact(expectedQits);
        const ideal = parseFloat(rateFormatted) * numericAmt;
        if (ideal > 0) {
            expectedSlippagePct = Math.max(0, ((ideal - parseFloat(expectedFormatted)) / ideal) * 100);
        }
    }

    return {
        direction: 'quai-to-qi',
        fromAsset: 'QUAI',
        toAsset: 'Qi',
        inputAmount: normalized,
        rate: rateFormatted,
        rateLabel: `1 QUAI ≈ ${rateFormatted} Qi`,
        expectedOutput: expectedFormatted,
        expectedOutputRaw: expectedQits.toString(),
        expectedSlippagePct: Number(expectedSlippagePct.toFixed(4)),
        lockupDays: 14
    };
}

/**
 * Binary-searches [minQuai..maxQuai] on the live RPC conversion curve to find the largest
 * single-TX QUAI amount whose estimated slippage stays within maxSlippageBps.
 */
async function findOptimalQuaiToQiAmount({
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    minQuai = 10,
    maxQuai = 600,
    provider = null
} = {}) {
    const rpc = provider || createProvider();
    const maxPct = Math.max(0, Math.min(5000, parseInt(maxSlippageBps, 10) || DEFAULT_MAX_SLIPPAGE_BPS)) / 100;
    const rateQits = await rpc.getLatestQuaiToQiRate(quais.Zone.Cyprus1, quais.parseQuai('1'));
    const rateFormatted = formatQiExact(rateQits);
    const rateNum = parseFloat(rateFormatted) || 0;

    async function evalAmount(amtInt) {
        const expectedQits = await rpc.calculateConversionAmount({
            from: MOCK_QUAI_ADDRESS,
            to: MOCK_QI_ADDRESS,
            value: quais.parseQuai(String(amtInt))
        });
        const expectedFormatted = formatQiExact(expectedQits);
        const ideal = rateNum * amtInt;
        const slippagePct = ideal > 0
            ? Math.max(0, ((ideal - parseFloat(expectedFormatted)) / ideal) * 100)
            : 0;
        return {
            amount: amtInt,
            expectedQi: expectedFormatted,
            slippagePct: Number(slippagePct.toFixed(4)),
            ok: slippagePct <= maxPct
        };
    }

    let best = await evalAmount(minQuai);
    if (!best.ok) {
        return {
            recommendedQuai: String(minQuai),
            expectedQi: best.expectedQi,
            expectedSlippagePct: best.slippagePct,
            maxSlippagePct: maxPct,
            rate: rateFormatted,
            withinLimit: false
        };
    }

    let lo = minQuai;
    let hi = maxQuai;
    while (hi - lo > 5) {
        const mid = Math.floor((lo + hi) / 2);
        const res = await evalAmount(mid);
        if (res.ok) {
            best = res;
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }

    return {
        recommendedQuai: String(best.amount),
        expectedQi: best.expectedQi,
        expectedSlippagePct: best.slippagePct,
        maxSlippagePct: maxPct,
        rate: rateFormatted,
        withinLimit: true
    };
}

/**
 * Fetches Wrapped Qi (wQI QRC-20) balance and claimable deposit for a Quai address.
 */
async function getWrappedQiInfo(quaiAddress, provider = null) {
    if (!quaiAddress || !quais.isAddress(quaiAddress)) {
        return {
            address: quaiAddress || null,
            contractAddress: WRAPPED_QI_CONTRACT_ADDRESS,
            balanceWei: 0n,
            balanceWqi: '0',
            pendingDepositWei: 0n,
            pendingDepositWqi: '0'
        };
    }
    const rpc = provider || createProvider();
    const wqiContract = new quais.Contract(WRAPPED_QI_CONTRACT_ADDRESS, WRAPPED_QI_ABI, rpc);

    const [balanceWei, pendingDepositWei] = await Promise.all([
        wqiContract.balanceOf(quaiAddress).then(v => BigInt(v || 0n)).catch(() => 0n),
        rpc.send('quai_getWrappedQiDeposit', [WRAPPED_QI_CONTRACT_ADDRESS, quaiAddress, 'latest'], quais.Shard.Cyprus1)
            .then(v => BigInt(v || 0n))
            .catch(() => 0n)
    ]);

    return {
        address: quaiAddress,
        contractAddress: WRAPPED_QI_CONTRACT_ADDRESS,
        balanceWei,
        balanceWqi: formatQuaiExact(balanceWei),
        pendingDepositWei,
        pendingDepositWqi: formatQuaiExact(pendingDepositWei)
    };
}

/**
 * Sends native Qi to a recipient BIP-47 Payment Code (Pelagus compatible).
 * Optionally notifies the on-chain Mailbox contract on first send so the recipient's Pelagus discovers it.
 */
async function sendQiPayment({
    qiWallet,
    receiverPaymentCode,
    amountQi,
    quaiPrivateKeyForMailbox = null,
    notifyMailbox = true,
    provider = null
}) {
    const rpc = provider || createProvider();
    const cleanCode = String(receiverPaymentCode || '').trim();
    if (!isValidPaymentCode(cleanCode)) {
        throw new Error('Invalid recipient BIP-47 Payment Code (must start with PM8T...) / Código de Pagamento BIP-47 inválido (deve começar com PM8T...).');
    }

    const amountQits = parseQiAmount(amountQi);
    qiWallet.connect(rpc);

    const senderPaymentCode = qiWallet.getPaymentCode(0);
    if (!qiWallet.channelIsOpen(cleanCode)) {
        qiWallet.openChannel(cleanCode);
    }

    const tx = await qiWallet.sendTransaction(
        cleanCode,
        amountQits,
        quais.Zone.Cyprus1,
        quais.Zone.Cyprus1
    );

    if (!tx || !tx.hash) {
        throw new Error('Qi broadcast did not return a transaction hash.');
    }

    let mailboxNotified = false;
    let mailboxAlreadyOpen = false;
    let mailboxWarning = null;

    if (notifyMailbox) {
        try {
            mailboxAlreadyOpen = await doesMailboxChannelExist(senderPaymentCode, cleanCode, rpc);
            if (!mailboxAlreadyOpen && quaiPrivateKeyForMailbox) {
                const signer = new quais.Wallet(quaiPrivateKeyForMailbox, rpc);
                const mailbox = new quais.Contract(MAILBOX_CONTRACT_ADDRESS, MAILBOX_ABI, signer);
                const notifyTx = await mailbox.notify(senderPaymentCode, cleanCode);
                await waitWithTimeout(notifyTx, 1, Math.min(TX_WAIT_TIMEOUT_MS, 45000));
                mailboxNotified = true;
            } else if (!mailboxAlreadyOpen && !quaiPrivateKeyForMailbox) {
                mailboxWarning = 'Qi sent! First-time recipient notification via Mailbox requires a small QUAI gas tx — share your Payment Code with the recipient or open channel manually.';
            }
        } catch (notifyErr) {
            mailboxWarning = `Qi sent, but Mailbox notification could not be sent (check QUAI gas balance): ${notifyErr.shortMessage || notifyErr.message}`;
        }
    }

    return {
        hash: tx.hash,
        explorerUrl: `${EXPLORER_URL}/tx/${tx.hash}`,
        amountQi: formatQiExact(amountQits),
        amountQits: amountQits.toString(),
        senderPaymentCode,
        receiverPaymentCode: cleanCode,
        mailboxNotified,
        mailboxAlreadyOpen,
        mailboxWarning
    };
}

/**
 * Converts QUAI -> Qi (protocol-level conversion via Quai Type-0 tx to a Qi address with 2-byte BE slippage data).
 */
async function convertQuaiToQi({
    quaiWallet,
    fromAddress,
    toQiAddress,
    amountQuai,
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    provider = null
}) {
    if (!isValidQiAddress(toQiAddress)) {
        throw new Error('Invalid destination Qi address / Endereço Qi de destino inválido.');
    }
    const normalized = String(amountQuai ?? '').trim().replace(',', '.');
    if (!normalized || isNaN(parseFloat(normalized)) || parseFloat(normalized) <= 0) {
        throw new Error('Invalid QUAI amount / Valor em QUAI inválido.');
    }

    const rpc = provider || createProvider();
    quaiWallet.connect(rpc);

    const amountWei = quais.parseQuai(normalized);
    const slippageDataHex = encodeQuaiToQiSlippageHex(maxSlippageBps);

    const tx = await quaiWallet.sendTransaction({
        from: fromAddress,
        to: toQiAddress,
        value: amountWei,
        gasLimit: CONVERT_QUAI_TO_QI_GAS_LIMIT,
        data: slippageDataHex
    });

    const explorerUrl = `${EXPLORER_URL}/tx/${tx.hash}`;
    try {
        const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
        return {
            hash: tx.hash,
            pending: false,
            blockNumber: receipt.blockNumber,
            explorerUrl,
            from: fromAddress,
            to: toQiAddress,
            amountQuai: normalized,
            maxSlippageBps
        };
    } catch (waitErr) {
        if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
            return {
                hash: tx.hash,
                pending: true,
                blockNumber: null,
                explorerUrl,
                from: fromAddress,
                to: toQiAddress,
                amountQuai: normalized,
                maxSlippageBps
            };
        }
        throw waitErr;
    }
}

/**
 * Converts Qi -> QUAI (protocol-level conversion via QiHDWallet.convertToQuai with 2-byte slippage + 20-byte refund Qi addr).
 */
async function convertQiToQuai({
    qiWallet,
    toQuaiAddress,
    amountQi,
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    provider = null
}) {
    if (!isValidQuaiAddress(toQuaiAddress)) {
        throw new Error('Invalid destination QUAI address / Endereço QUAI de destino inválido.');
    }
    const amountQits = parseQiAmount(amountQi);
    const rpc = provider || createProvider();
    qiWallet.connect(rpc);

    const refundAddress = await getUnusedQiReceiveAddress(qiWallet);
    const combinedData = encodeQiToQuaiConversionData(maxSlippageBps, refundAddress);

    const tx = await qiWallet.convertToQuai(toQuaiAddress, amountQits, {
        data: combinedData
    });

    if (!tx || !tx.hash) {
        throw new Error('Qi-to-QUAI conversion broadcast did not return a transaction hash.');
    }

    return {
        hash: tx.hash,
        explorerUrl: `${EXPLORER_URL}/tx/${tx.hash}`,
        to: toQuaiAddress,
        refundAddress,
        amountQi: formatQiExact(amountQits),
        amountQits: amountQits.toString(),
        maxSlippageBps
    };
}

/**
 * Wraps native Qi -> wQI (QRC-20) on Quai Cyprus-1 (Pelagus 1.0 exact method).
 */
async function wrapQiToWqi({ qiWallet, toQuaiAddress, amountQi, provider = null }) {
    if (!isValidQuaiAddress(toQuaiAddress)) {
        throw new Error('Invalid destination QUAI address for wQI / Endereço QUAI inválido para wQI.');
    }
    const amountQits = parseQiAmount(amountQi);
    const rpc = provider || createProvider();
    qiWallet.connect(rpc);

    const tx = await qiWallet.convertToQuai(toQuaiAddress, amountQits, {
        data: WRAPPED_QI_CONTRACT_ADDRESS_BYTES
    });

    if (!tx || !tx.hash) {
        throw new Error('Wrap Qi broadcast did not return a transaction hash.');
    }

    return {
        hash: tx.hash,
        explorerUrl: `${EXPLORER_URL}/tx/${tx.hash}`,
        to: toQuaiAddress,
        amountQi: formatQiExact(amountQits),
        contractAddress: WRAPPED_QI_CONTRACT_ADDRESS
    };
}

/**
 * Encodes calldata for wQI ERC-20/QRC-20 transfer(toQuaiAddress, amountWei) — usable by both Ledger and Software!
 */
function encodeTransferWqiData(toQuaiAddress, amountWqi) {
    if (!isValidQuaiAddress(toQuaiAddress)) {
        throw new Error('Invalid destination QUAI address for wQI transfer / Endereço QUAI de destino inválido para envio de wQI.');
    }
    const normalized = String(amountWqi ?? '').trim().replace(',', '.');
    if (!normalized || isNaN(parseFloat(normalized)) || parseFloat(normalized) <= 0) {
        throw new Error('Invalid wQI transfer amount / Valor de envio em wQI inválido.');
    }
    const amountWei = quais.parseQuai(normalized);
    if (amountWei <= 0n) {
        throw new Error('wQI amount must be greater than 0 / O valor em wQI deve ser maior que 0.');
    }
    const iface = new quais.Interface(WRAPPED_QI_ABI);
    return {
        data: iface.encodeFunctionData('transfer', [toQuaiAddress.trim(), amountWei]),
        amountWei,
        amountWqi: normalized,
        gasLimit: WQI_TRANSFER_GAS_LIMIT
    };
}

/**
 * Transfers wQI (QRC-20) from a Software QuaiHDWallet.
 */
async function transferWqi({ quaiWallet, fromAddress, toQuaiAddress, amountWqi, provider = null }) {
    const rpc = provider || createProvider();
    quaiWallet.connect(rpc);
    const { data, gasLimit, amountWqi: cleanAmount } = encodeTransferWqiData(toQuaiAddress, amountWqi);
    const tx = await quaiWallet.sendTransaction({
        from: fromAddress,
        to: WRAPPED_QI_CONTRACT_ADDRESS,
        data,
        gasLimit
    });
    const explorerUrl = `${EXPLORER_URL}/tx/${tx.hash}`;
    try {
        const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
        return { hash: tx.hash, pending: false, blockNumber: receipt.blockNumber, explorerUrl, to: toQuaiAddress.trim(), amountWqi: cleanAmount };
    } catch (waitErr) {
        if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
            return { hash: tx.hash, pending: true, blockNumber: null, explorerUrl, to: toQuaiAddress.trim(), amountWqi: cleanAmount };
        }
        throw waitErr;
    }
}

/**
 * Encodes calldata for wQI claimDeposit() — usable by both Software Wallet and Ledger Hardware Wallet!
 */
function encodeClaimWrappedQiData() {
    const iface = new quais.Interface(WRAPPED_QI_ABI);
    return iface.encodeFunctionData('claimDeposit', []);
}

/**
 * Encodes calldata for wQI unwrapQi(toQiAddress, amountWei, 1000000) — usable by both Software and Ledger!
 */
function encodeUnwrapQiData(toQiAddress, amountWqi) {
    if (!isValidQiAddress(toQiAddress)) {
        throw new Error('Invalid destination Qi address for unwrap / Endereço Qi inválido para unwrap.');
    }
    const normalized = String(amountWqi ?? '').trim().replace(',', '.');
    if (!normalized || isNaN(parseFloat(normalized)) || parseFloat(normalized) <= 0) {
        throw new Error('Invalid wQI amount / Valor em wQI inválido.');
    }
    const amountWei = quais.parseQuai(normalized);
    const iface = new quais.Interface(WRAPPED_QI_ABI);
    return {
        data: iface.encodeFunctionData('unwrapQi', [toQiAddress, amountWei, 1000000]),
        amountWei,
        gasLimit: UNWRAP_QI_GAS_LIMIT
    };
}

/**
 * Claims pending Wrapped Qi (wQI) deposit on-chain using a Software QuaiHDWallet.
 */
async function claimWrappedQiDeposit({ quaiWallet, fromAddress, provider = null }) {
    const rpc = provider || createProvider();
    quaiWallet.connect(rpc);
    const data = encodeClaimWrappedQiData();
    const tx = await quaiWallet.sendTransaction({
        from: fromAddress,
        to: WRAPPED_QI_CONTRACT_ADDRESS,
        data
    });
    const explorerUrl = `${EXPLORER_URL}/tx/${tx.hash}`;
    try {
        const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
        return { hash: tx.hash, pending: false, blockNumber: receipt.blockNumber, explorerUrl };
    } catch (waitErr) {
        if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
            return { hash: tx.hash, pending: true, blockNumber: null, explorerUrl };
        }
        throw waitErr;
    }
}

/**
 * Unwraps wQI (QRC-20) -> native Qi UTXO using a Software QuaiHDWallet.
 */
async function unwrapWqiToQi({ quaiWallet, fromAddress, toQiAddress, amountWqi, provider = null }) {
    const rpc = provider || createProvider();
    quaiWallet.connect(rpc);
    const { data, gasLimit } = encodeUnwrapQiData(toQiAddress, amountWqi);
    const tx = await quaiWallet.sendTransaction({
        from: fromAddress,
        to: WRAPPED_QI_CONTRACT_ADDRESS,
        data,
        gasLimit
    });
    const explorerUrl = `${EXPLORER_URL}/tx/${tx.hash}`;
    try {
        const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
        return { hash: tx.hash, pending: false, blockNumber: receipt.blockNumber, explorerUrl, to: toQiAddress };
    } catch (waitErr) {
        if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
            return { hash: tx.hash, pending: true, blockNumber: null, explorerUrl, to: toQiAddress };
        }
        throw waitErr;
    }
}

/**
 * Consolidates small Qi UTXOs into larger denominations (Pelagus Aggregate).
 */
async function aggregateQiUtxos({
    qiWallet,
    maxDenominationAggregate = 6,
    maxDenominationOutput = quais.denominations.length - 1,
    provider = null
}) {
    const rpc = provider || createProvider();
    qiWallet.connect(rpc);
    const tx = await qiWallet.aggregate(
        quais.Zone.Cyprus1,
        {},
        maxDenominationAggregate,
        maxDenominationOutput
    );
    if (!tx || !tx.hash) {
        throw new Error('Qi aggregation broadcast did not return a transaction hash.');
    }
    return {
        hash: tx.hash,
        explorerUrl: `${EXPLORER_URL}/tx/${tx.hash}`
    };
}

// ==========================================
// NON-SENSITIVE PUBLIC QI CACHE
// ==========================================
function loadQiPublicCache() {
    const filePath = getQiPublicCachePath();
    if (!fs.existsSync(filePath)) return {};
    try {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        return raw && typeof raw === 'object' ? raw : {};
    } catch (_) {
        return {};
    }
}

function saveQiPublicCacheEntry(slotKey, entry) {
    ensureQiDataDir();
    const cache = loadQiPublicCache();
    const prev = cache[slotKey] || {};
    const mergedTxs = Array.isArray(entry.recentTxs)
        ? entry.recentTxs.slice(0, 50)
        : (Array.isArray(prev.recentTxs) ? prev.recentTxs.slice(0, 50) : []);

    cache[slotKey] = {
        paymentCode: entry.paymentCode ?? prev.paymentCode ?? null,
        receiveAddress: entry.receiveAddress ?? prev.receiveAddress ?? null,
        spendableQi: entry.spendableQi ?? prev.spendableQi ?? '0',
        lockedQi: entry.lockedQi ?? prev.lockedQi ?? '0',
        totalQi: entry.totalQi ?? prev.totalQi ?? '0',
        utxoCount: entry.utxoCount ?? prev.utxoCount ?? 0,
        lockedUtxoCount: entry.lockedUtxoCount ?? prev.lockedUtxoCount ?? 0,
        nearestUnlockBlock: entry.nearestUnlockBlock ?? prev.nearestUnlockBlock ?? null,
        blockNumber: entry.blockNumber ?? prev.blockNumber ?? null,
        denominationDistribution: entry.denominationDistribution ?? prev.denominationDistribution ?? {},
        openChannels: entry.openChannels ?? prev.openChannels ?? [],
        syncedAt: entry.syncedAt ?? prev.syncedAt ?? null,
        recentTxs: mergedTxs
    };

    fs.writeFileSync(getQiPublicCachePath(), JSON.stringify(cache, null, 2), { mode: 0o600 });
    return cache[slotKey];
}

function recordQiLocalTx(slotKey, txRecord) {
    ensureQiDataDir();
    const cache = loadQiPublicCache();
    const prev = cache[slotKey] || {};
    const list = Array.isArray(prev.recentTxs) ? prev.recentTxs : [];
    const next = [{ ...txRecord, timestamp: txRecord.timestamp || Date.now() }, ...list].slice(0, 50);
    return saveQiPublicCacheEntry(slotKey, { ...prev, recentTxs: next });
}

/**
 * Reconciles pending/lockup QUAI->Qi conversion entries against on-chain receipts and settled ETXs:
 * - etxType '0x5' (ConversionRevert) => status = 'reverted'
 * - etxType '0x2' (Conversion)       => status = 'lockup' + convertedQi
 * - receipt.status === 0             => status = 'reverted'
 */
async function reconcileQiRecentTxs({
    txs = [],
    quaiAddresses = [],
    provider = null,
    fetchFn = (typeof fetch === 'function' ? fetch : null),
    explorerApiUrl = EXPLORER_API_URL,
    includeHistoryImport = false
} = {}) {
    const baseList = Array.isArray(txs) ? [...txs] : [];
    const rpc = provider || createProvider();
    const fallbackAddrs = (quaiAddresses || []).filter(a => a && quais.isAddress(a));
    const explorerByAddr = new Map();
    const txByHash = new Map();

    async function getTxCached(h) {
        const key = String(h || '').toLowerCase();
        if (!key) return null;
        if (txByHash.has(key)) return txByHash.get(key);
        const res = await rpc.getTransaction(h).catch(() => null);
        txByHash.set(key, res);
        return res;
    }

    async function getExplorerItems(addr) {
        const key = String(addr || '').toLowerCase();
        if (!key || !fetchFn) return [];
        if (explorerByAddr.has(key)) return explorerByAddr.get(key);
        let items = [];
        try {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
            const resp = await fetchFn(`${explorerApiUrl}/v2/addresses/${addr}/transactions`, ctrl ? { signal: ctrl.signal } : undefined);
            if (timer) clearTimeout(timer);
            if (resp && resp.ok) {
                const json = await resp.json();
                if (Array.isArray(json?.items)) items = json.items;
            }
        } catch (_) {}
        explorerByAddr.set(key, items);
        return items;
    }

    let changed = false;
    if (includeHistoryImport && fallbackAddrs.length > 0) {
        const knownHashes = new Set(baseList.filter(t => t && t.hash).map(t => t.hash.toLowerCase()));
        for (const addr of fallbackAddrs) {
            const items = await getExplorerItems(addr);
            for (const it of items) {
                const h = it?.hash;
                const toAddr = it?.to?.hash || '';
                const fromAddr = it?.from?.hash || '';
                const txTypes = it?.tx_types || it?.transaction_types || [];
                const isSettledEtx = Array.isArray(txTypes) && (txTypes.includes('conversion') || txTypes.includes(null));
                if (!h || knownHashes.has(h.toLowerCase())) continue;
                if (fromAddr.toLowerCase() !== addr.toLowerCase()) continue;
                if (!quais.isQiAddress(toAddr)) continue;
                // Skip settled ETX rows (which carry 999 qits or duplicate reverted value) by checking rpc originatingTxHash
                const rpcTx = isSettledEtx ? await getTxCached(h) : null;
                if (rpcTx && (rpcTx.originatingTxHash || rpcTx.type === 1)) continue;
                const valWei = BigInt(it.value || 0);
                if (valWei <= 0n) continue;
                const ts = it.timestamp ? Date.parse(it.timestamp) : Date.now();
                baseList.push({
                    type: 'convert-quai-to-qi',
                    hash: h,
                    from: fromAddr,
                    amount: `${formatQuaiExact(valWei)} QUAI → Qi`,
                    to: toAddr,
                    blockNumber: it.block_number ?? null,
                    status: 'lockup',
                    explorerUrl: `${EXPLORER_URL}/tx/${h}`,
                    timestamp: Number.isFinite(ts) ? ts : Date.now()
                });
                knownHashes.add(h.toLowerCase());
                changed = true;
            }
        }
        if (changed) {
            baseList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        }
    }

    const candidates = baseList.filter(t =>
        t && t.hash && t.status !== 'reverted' && !t.settledHash &&
        (t.type === 'convert-quai-to-qi' || t.type === 'unwrap-wqi' || t.status === 'pending')
    );
    if (candidates.length === 0) {
        return { changed, txs: baseList.slice(0, 50) };
    }

    const updated = [];
    for (const entry of baseList) {
        if (!entry || !entry.hash || entry.status === 'reverted' || entry.settledHash ||
            (entry.type !== 'convert-quai-to-qi' && entry.type !== 'unwrap-wqi' && entry.status !== 'pending')) {
            updated.push(entry);
            continue;
        }

        const copy = { ...entry };
        try {
            const receipt = await rpc.getTransactionReceipt(copy.hash).catch(() => null);
            if (receipt) {
                if (copy.blockNumber == null && receipt.blockNumber != null) {
                    copy.blockNumber = Number(receipt.blockNumber);
                    changed = true;
                }
                if (Number(receipt.status) === 0) {
                    copy.status = 'reverted';
                    changed = true;
                    updated.push(copy);
                    continue;
                }
                if (copy.status === 'pending' && copy.type !== 'convert-quai-to-qi') {
                    copy.status = copy.type === 'unwrap-wqi' ? 'lockup' : 'confirmed';
                    changed = true;
                }
            }

            if (copy.type === 'convert-quai-to-qi' && receipt && Number(receipt.status) === 1) {
                let fromAddr = copy.from;
                if (!fromAddr) {
                    const origTx = await getTxCached(copy.hash);
                    if (origTx && origTx.from) {
                        fromAddr = origTx.from;
                        copy.from = fromAddr;
                        changed = true;
                    }
                }
                const searchAddrs = Array.from(new Set([fromAddr, ...fallbackAddrs].filter(Boolean)));
                const candidateHashes = [];
                for (const addr of searchAddrs) {
                    const items = await getExplorerItems(addr);
                    for (const it of items) {
                        if (it && it.hash && it.hash.toLowerCase() !== copy.hash.toLowerCase()) {
                            candidateHashes.push(it.hash);
                        }
                    }
                }
                for (const ch of candidateHashes.slice(0, 25)) {
                    const etx = await getTxCached(ch);
                    if (!etx || !etx.originatingTxHash) continue;
                    if (etx.originatingTxHash.toLowerCase() !== copy.hash.toLowerCase()) continue;
                    const etxType = String(etx.etxType || '').toLowerCase();
                    if (etxType === '0x5') {
                        copy.status = 'reverted';
                        copy.settledHash = etx.hash;
                        copy.settledBlock = etx.blockNumber != null ? Number(etx.blockNumber) : null;
                        changed = true;
                        break;
                    }
                    if (etxType === '0x2') {
                        copy.status = 'lockup';
                        copy.settledHash = etx.hash;
                        copy.settledBlock = etx.blockNumber != null ? Number(etx.blockNumber) : null;
                        if (etx.value != null) {
                            copy.convertedQi = formatQiExact(BigInt(etx.value));
                        }
                        changed = true;
                        break;
                    }
                }
            }
        } catch (_) {}
        updated.push(copy);
    }

    return { changed, txs: updated.slice(0, 50) };
}

async function reconcileSlotRecentTxs(slotKey, opts = {}) {
    const cache = loadQiPublicCache();
    const prev = cache[slotKey] || {};
    const txs = Array.isArray(prev.recentTxs) ? prev.recentTxs : [];
    if (txs.length === 0 && !opts.includeHistoryImport) {
        return prev || null;
    }
    const res = await reconcileQiRecentTxs({ txs, ...opts });
    if (res.changed) {
        return saveQiPublicCacheEntry(slotKey, { ...prev, recentTxs: res.txs });
    }
    return prev;
}

function clearQiPublicCache() {
    const filePath = getQiPublicCachePath();
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
}

// ==========================================
// COMPANION ENCRYPTED QI WALLET (FOR HARDWARE WALLETS)
// ==========================================
function hasCompanionQiWallet() {
    return fs.existsSync(getCompanionQiPath());
}

function loadCompanionQiMetadata() {
    const filePath = getCompanionQiPath();
    if (!fs.existsSync(filePath)) return null;
    try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (!parsed || !parsed.encryptedSeed || !parsed.salt || !parsed.iv) return null;
        return {
            paymentCode: parsed.paymentCode || null,
            receiveAddress: parsed.receiveAddress || null,
            cipherAlgo: parsed.cipherAlgo || 'aes-256-gcm',
            createdAt: parsed.createdAt || null
        };
    } catch (_) {
        return null;
    }
}

async function saveCompanionQiWallet({ seedPhrase, password, bip39Passphrase = '' }) {
    ensureQiDataDir();
    const { paymentCode, receiveAddress } = await deriveQiWallet(seedPhrase, bip39Passphrase);
    const enc = encryptSeedPhrase(seedPhrase, password);
    const payload = {
        version: 1,
        encryptedSeed: enc.encryptedSeed,
        salt: enc.salt,
        iv: enc.iv,
        cipherAlgo: enc.cipherAlgo,
        authTag: enc.authTag,
        hasBip39Passphrase: Boolean(bip39Passphrase),
        paymentCode,
        receiveAddress,
        createdAt: Date.now()
    };
    const filePath = getCompanionQiPath();
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), { mode: 0o600 });
    try { fs.chmodSync(filePath, 0o600); } catch (_) {}
    saveQiPublicCacheEntry('companion', { paymentCode, receiveAddress });
    return { paymentCode, receiveAddress };
}

function decryptCompanionQiSeed(password) {
    const filePath = getCompanionQiPath();
    if (!fs.existsSync(filePath)) {
        throw new Error('Companion Qi wallet not configured / Carteira Qi complementar não configurada.');
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return decryptSeedPhrase(password, {
        ENCRYPTED_SEED_PHRASE: parsed.encryptedSeed,
        SALT: parsed.salt,
        IV: parsed.iv,
        CIPHER_ALGO: parsed.cipherAlgo,
        AUTH_TAG: parsed.authTag
    });
}

function removeCompanionQiWallet() {
    const filePath = getCompanionQiPath();
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
}

module.exports = {
    QI_COIN_TYPE,
    QI_DECIMALS,
    DEFAULT_MAX_SLIPPAGE_BPS,
    CONVERT_QUAI_TO_QI_GAS_LIMIT,
    UNWRAP_QI_GAS_LIMIT,
    WQI_TRANSFER_GAS_LIMIT,
    MAILBOX_CONTRACT_ADDRESS,
    WRAPPED_QI_CONTRACT_ADDRESS,
    WRAPPED_QI_CONTRACT_ADDRESS_BYTES,
    MAILBOX_ABI,
    WRAPPED_QI_ABI,
    formatQiExact,
    parseQiAmount,
    encodeTwoBytesBigEndian,
    encodeQuaiToQiSlippageHex,
    encodeQiToQuaiConversionData,
    encodeTransferWqiData,
    encodeClaimWrappedQiData,
    encodeUnwrapQiData,
    isValidPaymentCode,
    isValidQiAddress,
    isValidQuaiAddress,
    deriveQiWallet,
    fetchMailboxNotifications,
    doesMailboxChannelExist,
    getUnusedQiReceiveAddress,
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
    reconcileQiRecentTxs,
    reconcileSlotRecentTxs,
    clearQiPublicCache,
    hasCompanionQiWallet,
    loadCompanionQiMetadata,
    saveCompanionQiWallet,
    decryptCompanionQiSeed,
    removeCompanionQiWallet
};
