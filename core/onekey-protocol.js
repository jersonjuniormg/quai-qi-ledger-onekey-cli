// core/onekey-protocol.js
// Zero-dependency OneKey / Trezor Protocol V1 encoder, decoder, WebUSB & Bridge transport,
// and interactive session state machine (PIN Matrix, Web Passphrase + On-Device Confirm,
// Public Key Export for Quai BIP-44 m/44'/994'/0', and Future-Ready Chain ID 9 Tx Signing).
// UMD module: works in both Node.js (CommonJS) and Browser (window.OneKeyProtocol).

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.OneKeyProtocol = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const HARDENED_OFFSET = 0x80000000;
    const PACKET_SIZE = 64;
    const QUAI_COIN_TYPE = 994;
    const QUAI_CHAIN_ID = 9;
    const QUAI_ACCOUNT_PATH = "m/44'/994'/0'";
    const ETH_OWNER_PATH = "m/44'/60'/0'/0/0";

    // Standard OneKey / Trezor USB Vendor & Product IDs (including Classic 1S)
    const ONEKEY_WEBUSB_FILTERS = [
        { vendorId: 0x1209, productId: 0x4f4b }, // OneKey Classic 1S (Firmware)
        { vendorId: 0x1209, productId: 0x4f4a }, // OneKey Classic 1S (Bootloader)
        { vendorId: 0x1209, productId: 0x53c1 }, // OneKey Classic / Mini / Touch / Pro (Firmware)
        { vendorId: 0x1209, productId: 0x53c0 }, // OneKey Bootloader
        { vendorId: 0x1209 }                     // Fallback for any OneKey PID revision
    ];

    // Standard OneKey BLE GATT Service & Characteristics (Classic / Classic 1S / Touch / Pro)
    const ONEKEY_BLE_SERVICE_UUID = '00000001-0000-1000-8000-00805f9b34fb';
    const ONEKEY_BLE_WRITE_CHAR_UUID = '00000002-0000-1000-8000-00805f9b34fb';
    const ONEKEY_BLE_NOTIFY_CHAR_UUID = '00000003-0000-1000-8000-00805f9b34fb';

    const ONEKEY_BLE_REQUEST_OPTIONS = {
        filters: [
            { services: [ONEKEY_BLE_SERVICE_UUID] },
            { namePrefix: 'OneKey' },
            { namePrefix: 'K' },
            { namePrefix: 'E' },
            { namePrefix: 'B' },
            { namePrefix: 'T' }
        ],
        optionalServices: [ONEKEY_BLE_SERVICE_UUID]
    };

    // Protocol V1 MessageType enum numbers (messages.proto / messages-ethereum.proto)
    const MessageType = {
        Initialize: 0,
        Ping: 1,
        Success: 2,
        Failure: 3,
        GetPublicKey: 11,
        PublicKey: 12,
        Features: 17,
        PinMatrixRequest: 18,
        PinMatrixAck: 19,
        Cancel: 20,
        ClearSession: 24,
        ButtonRequest: 26,
        ButtonAck: 27,
        PassphraseRequest: 41,
        PassphraseAck: 42,
        EndSession: 53,
        GetFeatures: 55,
        EthereumGetAddress: 56,
        EthereumAddress: 57,
        EthereumSignTx: 58,
        EthereumTxRequest: 59,
        EthereumTxAck: 60,
        EthereumSignMessage: 64,
        EthereumVerifyMessage: 65,
        EthereumMessageSignature: 66,
        Deprecated_PassphraseStateRequest: 77,
        Deprecated_PassphraseStateAck: 78,
        EthereumGetPublicKey: 450,
        EthereumPublicKey: 451,
        EthereumSignTxEIP1559: 452
    };

    const FailureCode = {
        UnexpectedMessage: 1,
        ButtonExpected: 2,
        DataError: 3,
        ActionCancelled: 4,
        PinExpected: 5,
        PinCancelled: 6,
        PinInvalid: 7,
        InvalidSignature: 8,
        ProcessError: 9,
        NotEnoughFunds: 10,
        NotInitialized: 11,
        PinMismatch: 12,
        WipeCodeMismatch: 13,
        InvalidSession: 14,
        FirmwareError: 99
    };

    const ButtonRequestCode = {
        Other: 1,
        FeeOverThreshold: 2,
        ConfirmOutput: 3,
        ResetDevice: 4,
        ConfirmWord: 5,
        WipeDevice: 6,
        ProtectCall: 7,
        SignTx: 8,
        FirmwareCheck: 9,
        Address: 10,
        PublicKey: 11,
        MnemonicWordCount: 12,
        MnemonicInput: 13,
        PassphraseType: 14,
        UnknownDerivationPath: 15,
        PinEntry: 18
    };

    // ==========================================
    // BYTE / HEX / UTF-8 HELPERS
    // ==========================================
    function bytesToHex(bytes) {
        if (!bytes) return '';
        const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        let out = '';
        for (let i = 0; i < arr.length; i++) {
            out += arr[i].toString(16).padStart(2, '0');
        }
        return out;
    }

    function hexToBytes(hex) {
        const clean = String(hex || '').replace(/^0x/i, '').trim();
        if (clean.length === 0) return new Uint8Array(0);
        const padded = clean.length % 2 === 1 ? '0' + clean : clean;
        const out = new Uint8Array(padded.length / 2);
        for (let i = 0; i < out.length; i++) {
            out[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    function bigIntToMinimalBytes(value) {
        let v = typeof value === 'bigint' ? value : BigInt(value || 0);
        if (v === 0n) return new Uint8Array(0);
        let hex = v.toString(16);
        if (hex.length % 2 === 1) hex = '0' + hex;
        return hexToBytes(hex);
    }

    function utf8Encode(str) {
        if (typeof TextEncoder !== 'undefined') {
            return new TextEncoder().encode(String(str));
        }
        return new Uint8Array(Buffer.from(String(str), 'utf8'));
    }

    function utf8Decode(bytes) {
        if (typeof TextDecoder !== 'undefined') {
            return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        }
        return Buffer.from(bytes).toString('utf8');
    }

    function concatBytes(arrays) {
        let total = 0;
        for (let i = 0; i < arrays.length; i++) total += arrays[i].length;
        const out = new Uint8Array(total);
        let offset = 0;
        for (let i = 0; i < arrays.length; i++) {
            out.set(arrays[i], offset);
            offset += arrays[i].length;
        }
        return out;
    }

    // ==========================================
    // MINIMAL PROTOBUF WIRE ENCODER / DECODER
    // ==========================================
    function encodeVarint(val) {
        let n = typeof val === 'bigint' ? val : BigInt(val >>> 0);
        if (n < 0n) {
            // 64-bit two's complement
            n = BigInt.asUintN(64, n);
        }
        const out = [];
        while (n >= 0x80n) {
            out.push(Number((n & 0x7fn) | 0x80n));
            n >>= 7n;
        }
        out.push(Number(n));
        return new Uint8Array(out);
    }

    function decodeVarint(bytes, offset) {
        let result = 0n;
        let shift = 0n;
        let pos = offset;
        while (pos < bytes.length) {
            const b = bytes[pos++];
            result |= BigInt(b & 0x7f) << shift;
            if ((b & 0x80) === 0) {
                return { value: result, nextOffset: pos };
            }
            shift += 7n;
            if (shift > 70n) {
                throw new Error('Malformed protobuf varint');
            }
        }
        throw new Error('Unexpected EOF reading protobuf varint');
    }

    function pbVarint(fieldNum, value) {
        const tag = encodeVarint((fieldNum << 3) | 0);
        const val = encodeVarint(value);
        return concatBytes([tag, val]);
    }

    function pbBool(fieldNum, value) {
        return pbVarint(fieldNum, value ? 1 : 0);
    }

    function pbBytes(fieldNum, data) {
        const bytes = data instanceof Uint8Array ? data : new Uint8Array(data || 0);
        const tag = encodeVarint((fieldNum << 3) | 2);
        const len = encodeVarint(bytes.length);
        return concatBytes([tag, len, bytes]);
    }

    function pbString(fieldNum, str) {
        return pbBytes(fieldNum, utf8Encode(str));
    }

    function decodeProtobufFields(bytes) {
        const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
        const fields = [];
        let offset = 0;
        while (offset < arr.length) {
            const tagRes = decodeVarint(arr, offset);
            offset = tagRes.nextOffset;
            const tag = Number(tagRes.value);
            const fieldNum = tag >>> 3;
            const wireType = tag & 0x7;

            if (wireType === 0) {
                const valRes = decodeVarint(arr, offset);
                offset = valRes.nextOffset;
                fields.push({ fieldNum, wireType, value: valRes.value });
            } else if (wireType === 1) {
                if (offset + 8 > arr.length) throw new Error('Unexpected EOF reading 64-bit field');
                fields.push({ fieldNum, wireType, value: arr.slice(offset, offset + 8) });
                offset += 8;
            } else if (wireType === 2) {
                const lenRes = decodeVarint(arr, offset);
                offset = lenRes.nextOffset;
                const len = Number(lenRes.value);
                if (offset + len > arr.length) throw new Error('Unexpected EOF reading length-delimited field');
                fields.push({ fieldNum, wireType, value: arr.slice(offset, offset + len) });
                offset += len;
            } else if (wireType === 5) {
                if (offset + 4 > arr.length) throw new Error('Unexpected EOF reading 32-bit field');
                fields.push({ fieldNum, wireType, value: arr.slice(offset, offset + 4) });
                offset += 4;
            } else {
                throw new Error(`Unsupported protobuf wireType: ${wireType}`);
            }
        }
        return fields;
    }

    // ==========================================
    // BIP-32 PATH PARSING
    // ==========================================
    function parseDerivationPath(pathStr) {
        if (!pathStr || typeof pathStr !== 'string') {
            throw new Error('Derivation path is required');
        }
        const cleaned = pathStr.trim().replace(/^m\/?/i, '');
        if (!cleaned) return [];
        return cleaned.split('/').map((part) => {
            const trimmed = part.trim();
            const isHardened = trimmed.endsWith("'") || trimmed.endsWith('h') || trimmed.endsWith('H');
            const numStr = isHardened ? trimmed.slice(0, -1) : trimmed;
            if (!/^\d+$/.test(numStr)) {
                throw new Error(`Invalid derivation path segment: ${part}`);
            }
            const index = parseInt(numStr, 10);
            if (index < 0 || index >= HARDENED_OFFSET) {
                throw new Error(`Derivation path index out of range: ${part}`);
            }
            return isHardened ? (index | HARDENED_OFFSET) >>> 0 : index >>> 0;
        });
    }

    // ==========================================
    // MESSAGE ENCODERS
    // ==========================================
    function encodeInitialize({ sessionId = null, skipPassphrase = false } = {}) {
        const parts = [];
        if (sessionId && sessionId.length > 0) {
            parts.push(pbBytes(1, sessionId instanceof Uint8Array ? sessionId : hexToBytes(sessionId)));
        }
        if (skipPassphrase) {
            parts.push(pbBool(2, true));
        }
        return concatBytes(parts);
    }

    function encodePinMatrixAck(pin) {
        return pbString(1, String(pin || ''));
    }

    function encodePassphraseAck({ passphrase = '', onDevice = false, state = null } = {}) {
        const parts = [];
        if (!onDevice) {
            parts.push(pbString(1, String(passphrase || '')));
        }
        if (state && state.length > 0) {
            parts.push(pbBytes(2, state instanceof Uint8Array ? state : hexToBytes(state)));
        }
        if (onDevice) {
            parts.push(pbBool(3, true));
        }
        return concatBytes(parts);
    }

    function encodeEthereumGetPublicKey({ path = QUAI_ACCOUNT_PATH, showDisplay = false } = {}) {
        const parts = [];
        const addressN = Array.isArray(path) ? path : parseDerivationPath(path);
        for (let i = 0; i < addressN.length; i++) {
            parts.push(pbVarint(1, addressN[i]));
        }
        if (showDisplay) {
            parts.push(pbBool(2, true));
        }
        return concatBytes(parts);
    }

    function encodeGetPublicKey({
        path = QUAI_ACCOUNT_PATH,
        ecdsaCurveName = 'secp256k1',
        showDisplay = false,
        coinName = null,
        ignoreXpubMagic = true
    } = {}) {
        const parts = [];
        const addressN = Array.isArray(path) ? path : parseDerivationPath(path);
        for (let i = 0; i < addressN.length; i++) {
            parts.push(pbVarint(1, addressN[i]));
        }
        if (ecdsaCurveName) {
            parts.push(pbString(2, ecdsaCurveName));
        }
        if (showDisplay) {
            parts.push(pbBool(3, true));
        }
        if (coinName) {
            parts.push(pbString(4, coinName));
        }
        if (ignoreXpubMagic) {
            parts.push(pbBool(6, true));
        }
        return concatBytes(parts);
    }

    function encodeEthereumGetAddress({ path, showDisplay = false } = {}) {
        const parts = [];
        const addressN = Array.isArray(path) ? path : parseDerivationPath(path);
        for (let i = 0; i < addressN.length; i++) {
            parts.push(pbVarint(1, addressN[i]));
        }
        if (showDisplay) {
            parts.push(pbBool(2, true));
        }
        return concatBytes(parts);
    }

    function encodeEthereumSignTx({
        path,
        nonce = 0n,
        gasPrice = 0n,
        gasLimit = 21000n,
        to = '',
        value = 0n,
        data = new Uint8Array(0),
        chainId = QUAI_CHAIN_ID,
        txType = null,
        useLegacyBinaryTo = false
    }) {
        const parts = [];
        const addressN = Array.isArray(path) ? path : parseDerivationPath(path);
        for (let i = 0; i < addressN.length; i++) {
            parts.push(pbVarint(1, addressN[i]));
        }
        const nonceBytes = bigIntToMinimalBytes(nonce);
        const gasPriceBytes = bigIntToMinimalBytes(gasPrice);
        const gasLimitBytes = bigIntToMinimalBytes(gasLimit);
        const valueBytes = bigIntToMinimalBytes(value);
        const dataBytes = data instanceof Uint8Array ? data : hexToBytes(data);

        // Always encode nonce, gas_price, gas_limit, and value (0n encodes as empty bytes per Trezor/OneKey proto)
        parts.push(pbBytes(2, nonceBytes));
        parts.push(pbBytes(3, gasPriceBytes));
        parts.push(pbBytes(4, gasLimitBytes));
        if (to) {
            const cleanTo = String(to).trim();
            const hexTo = cleanTo.startsWith('0x') ? cleanTo : '0x' + cleanTo;
            if (useLegacyBinaryTo) {
                parts.push(pbBytes(5, hexToBytes(hexTo)));
            } else {
                // OneKey Classic 1S / Trezor >= 1.9 uses string to = 11 ("0x...")
                parts.push(pbString(11, hexTo));
            }
        }
        parts.push(pbBytes(6, valueBytes));
        if (dataBytes.length > 0) {
            const initialChunk = dataBytes.slice(0, 1024);
            parts.push(pbBytes(7, initialChunk));
            parts.push(pbVarint(8, dataBytes.length));
        }
        parts.push(pbVarint(9, BigInt(chainId)));
        if (txType !== null && txType !== undefined) {
            parts.push(pbVarint(10, Number(txType)));
        }
        return concatBytes(parts);
    }

    function encodeEthereumSignTxEIP1559({
        path,
        nonce = 0n,
        maxGasFee = 0n,
        maxPriorityFee = 0n,
        gasLimit = 21000n,
        to = '',
        value = 0n,
        data = new Uint8Array(0),
        chainId = QUAI_CHAIN_ID
    }) {
        const parts = [];
        const addressN = Array.isArray(path) ? path : parseDerivationPath(path);
        for (let i = 0; i < addressN.length; i++) {
            parts.push(pbVarint(1, addressN[i]));
        }
        parts.push(pbBytes(2, bigIntToMinimalBytes(nonce)));
        parts.push(pbBytes(3, bigIntToMinimalBytes(maxGasFee)));
        parts.push(pbBytes(4, bigIntToMinimalBytes(maxPriorityFee)));
        parts.push(pbBytes(5, bigIntToMinimalBytes(gasLimit)));
        if (to) {
            const cleanTo = String(to).trim();
            parts.push(pbString(6, cleanTo.startsWith('0x') ? cleanTo : '0x' + cleanTo));
        }
        parts.push(pbBytes(7, bigIntToMinimalBytes(value)));
        const dataBytes = data instanceof Uint8Array ? data : hexToBytes(data);
        if (dataBytes.length > 0) {
            parts.push(pbBytes(8, dataBytes.slice(0, 1024)));
            parts.push(pbVarint(9, dataBytes.length));
        }
        parts.push(pbVarint(11, BigInt(chainId)));
        return concatBytes(parts);
    }

    function encodeEthereumTxAck(chunk) {
        return pbBytes(1, chunk instanceof Uint8Array ? chunk : hexToBytes(chunk));
    }

    function encodeEthereumSignMessage({ path = ETH_OWNER_PATH, message = '' } = {}) {
        const parts = [];
        const addressN = Array.isArray(path) ? path : parseDerivationPath(path);
        for (let i = 0; i < addressN.length; i++) {
            parts.push(pbVarint(1, addressN[i]));
        }
        const msgBytes = message instanceof Uint8Array ? message : utf8Encode(String(message));
        parts.push(pbBytes(2, msgBytes));
        return concatBytes(parts);
    }

    /**
     * Builds the exact canonical human-readable ASCII transfer authorization string
     * verified on-chain by QuaiOneKeyVault.sol via EIP-191 personal_sign.
     */
    function buildQuaiVaultTransferMessage({
        chainId = QUAI_CHAIN_ID,
        vaultAddress,
        toAddress,
        amountWei,
        nonce,
        deadline
    }) {
        const cleanVault = String(vaultAddress || '').trim().toLowerCase();
        const cleanTo = String(toAddress || '').trim().toLowerCase();
        const cleanAmount = typeof amountWei === 'bigint' ? amountWei.toString(10) : String(amountWei);
        const cleanNonce = typeof nonce === 'bigint' ? nonce.toString(10) : String(nonce);
        const cleanDeadline = typeof deadline === 'bigint' ? deadline.toString(10) : String(deadline);

        return (
            `QuaiVault\n` +
            `Chain: ${String(chainId)}\n` +
            `Vault: ${cleanVault}\n` +
            `To: ${cleanTo}\n` +
            `Wei: ${cleanAmount}\n` +
            `Nonce: ${cleanNonce}\n` +
            `Exp: ${cleanDeadline}`
        );
    }

    // ==========================================
    // MESSAGE DECODERS
    // ==========================================
    function decodeFeatures(bytes) {
        const fields = decodeProtobufFields(bytes);
        const f = {
            vendor: '',
            majorVersion: 0,
            minorVersion: 0,
            patchVersion: 0,
            bootloaderMode: false,
            deviceId: '',
            pinProtection: false,
            passphraseProtection: false,
            language: '',
            label: '',
            initialized: false,
            model: '',
            firmwarePresent: true,
            passphraseCached: false,
            pinCached: false,
            onekeyModel: '',
            onekeyVersion: '',
            sessionId: null
        };
        for (const field of fields) {
            switch (field.fieldNum) {
                case 1: f.vendor = utf8Decode(field.value); break;
                case 2: f.majorVersion = Number(field.value); break;
                case 3: f.minorVersion = Number(field.value); break;
                case 4: f.patchVersion = Number(field.value); break;
                case 5: f.bootloaderMode = field.value !== 0n; break;
                case 6: f.deviceId = utf8Decode(field.value); break;
                case 7: f.pinProtection = field.value !== 0n; break;
                case 8: f.passphraseProtection = field.value !== 0n; break;
                case 9: f.language = utf8Decode(field.value); break;
                case 10: f.label = utf8Decode(field.value); break;
                case 12: f.initialized = field.value !== 0n; break;
                case 20: f.model = utf8Decode(field.value); break;
                case 21: f.firmwarePresent = field.value !== 0n; break;
                case 24: f.passphraseCached = field.value !== 0n; break;
                case 25: f.pinCached = field.value !== 0n; break;
                case 35: f.sessionId = bytesToHex(field.value); break;
                case 502: f.onekeyModel = utf8Decode(field.value); break;
                case 519: f.onekeyVersion = utf8Decode(field.value); break;
                default: break;
            }
        }
        f.firmwareVersion = f.onekeyVersion || `${f.majorVersion}.${f.minorVersion}.${f.patchVersion}`;
        if (!f.model) f.model = f.onekeyModel || 'Classic 1S';
        if (!f.label) f.label = 'OneKey Classic 1S';
        return f;
    }

    function decodeFailure(bytes) {
        const fields = decodeProtobufFields(bytes);
        let code = 0;
        let message = '';
        for (const field of fields) {
            if (field.fieldNum === 1) code = Number(field.value);
            if (field.fieldNum === 2) message = utf8Decode(field.value);
        }
        return { code, message: message || `Hardware failure (code ${code})` };
    }

    function decodePinMatrixRequest(bytes) {
        const fields = decodeProtobufFields(bytes);
        let type = 1; // 1 = Current, 2 = NewFirst, 3 = NewSecond
        for (const field of fields) {
            if (field.fieldNum === 1) type = Number(field.value);
        }
        return { type };
    }

    function decodePassphraseRequest(bytes) {
        const fields = decodeProtobufFields(bytes);
        let onDevice = false;
        for (const field of fields) {
            if (field.fieldNum === 1) onDevice = field.value !== 0n;
        }
        return { onDevice };
    }

    function decodeButtonRequest(bytes) {
        const fields = decodeProtobufFields(bytes);
        let code = ButtonRequestCode.Other;
        let data = '';
        for (const field of fields) {
            if (field.fieldNum === 1) code = Number(field.value);
            if (field.fieldNum === 2) data = utf8Decode(field.value);
        }
        return { code, data };
    }

    function decodeHDNodeType(bytes) {
        const fields = decodeProtobufFields(bytes);
        const node = {
            depth: 0,
            fingerprint: 0,
            childNum: 0,
            chainCode: null,
            publicKey: null
        };
        for (const field of fields) {
            if (field.fieldNum === 1) node.depth = Number(field.value);
            if (field.fieldNum === 2) node.fingerprint = Number(field.value);
            if (field.fieldNum === 3) node.childNum = Number(field.value);
            if (field.fieldNum === 4) node.chainCode = field.value;
            if (field.fieldNum === 6) node.publicKey = field.value;
        }
        return {
            ...node,
            chainCodeHex: node.chainCode ? '0x' + bytesToHex(node.chainCode) : null,
            publicKeyHex: node.publicKey ? '0x' + bytesToHex(node.publicKey) : null
        };
    }

    function decodePublicKeyResponse(bytes) {
        // Same protobuf layout for both EthereumPublicKey (451) and PublicKey (12):
        // field 1: HDNodeType node, field 2: string xpub
        const fields = decodeProtobufFields(bytes);
        let node = null;
        let xpub = '';
        for (const field of fields) {
            if (field.fieldNum === 1) node = decodeHDNodeType(field.value);
            if (field.fieldNum === 2) xpub = utf8Decode(field.value);
        }
        return {
            node,
            xpub,
            publicKeyHex: node ? node.publicKeyHex : null,
            chainCodeHex: node ? node.chainCodeHex : null
        };
    }

    function decodeEthereumTxRequest(bytes) {
        const fields = decodeProtobufFields(bytes);
        const out = {
            dataLength: null,
            signatureV: null,
            signatureR: null,
            signatureS: null
        };
        for (const field of fields) {
            if (field.fieldNum === 1) out.dataLength = Number(field.value);
            if (field.fieldNum === 2) out.signatureV = Number(field.value);
            if (field.fieldNum === 3) out.signatureR = '0x' + bytesToHex(field.value);
            if (field.fieldNum === 4) out.signatureS = '0x' + bytesToHex(field.value);
        }
        return out;
    }

    function decodeEthereumAddress(bytes) {
        const fields = decodeProtobufFields(bytes);
        let oldAddress = null;
        let hexAddress = null;
        for (const field of fields) {
            if (field.fieldNum === 1 && field.value && field.value.length === 20) {
                oldAddress = '0x' + bytesToHex(field.value);
            }
            if (field.fieldNum === 2 && field.value && field.value.length > 0) {
                hexAddress = utf8Decode(field.value);
            }
        }
        const address = hexAddress || oldAddress;
        if (!address) {
            throw new Error('EthereumAddress response did not contain an address');
        }
        return { address: address.startsWith('0x') ? address : `0x${address}` };
    }

    function decodeEthereumMessageSignature(bytes) {
        const fields = decodeProtobufFields(bytes);
        let addrBin = null;
        let addrHex = null;
        let sigBytes = null;
        for (const field of fields) {
            if (field.fieldNum === 1 && field.value && field.value.length === 20) {
                addrBin = '0x' + bytesToHex(field.value);
            }
            if (field.fieldNum === 2 && field.value) {
                sigBytes = field.value;
            }
            if (field.fieldNum === 3 && field.value && field.value.length > 0) {
                addrHex = utf8Decode(field.value);
            }
        }
        if (!sigBytes || sigBytes.length !== 65) {
            throw new Error(`Invalid EthereumMessageSignature length: expected 65 bytes, got ${sigBytes ? sigBytes.length : 0}`);
        }
        const r = '0x' + bytesToHex(sigBytes.subarray(0, 32));
        const s = '0x' + bytesToHex(sigBytes.subarray(32, 64));
        let v = sigBytes[64];
        if (v < 27) v += 27;
        const normalizedSig = new Uint8Array(65);
        normalizedSig.set(sigBytes.subarray(0, 64), 0);
        normalizedSig[64] = v;

        const address = addrHex || addrBin || '';
        return {
            address: address ? (address.startsWith('0x') ? address : `0x${address}`) : '',
            signatureHex: '0x' + bytesToHex(normalizedSig),
            r,
            s,
            v
        };
    }

    // ==========================================
    // PROTOCOL V1 FRAMING (64-BYTE USB, RAW ##, BLE STREAM & BRIDGE HEX)
    // ==========================================
    function withTimeout(promise, ms, timeoutMessage) {
        if (!ms || ms <= 0) return promise;
        let timer;
        return Promise.race([
            promise,
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    const err = new Error(timeoutMessage || `Operation timed out after ${ms}ms`);
                    err.code = 'ONEKEY_TIMEOUT';
                    reject(err);
                }, ms);
            })
        ]).finally(() => {
            if (timer) clearTimeout(timer);
        });
    }

    function encodeV1Packets(msgType, payloadBytes) {
        const payload = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes || 0);
        const header = new Uint8Array(9);
        header[0] = 0x3f; // '?'
        header[1] = 0x23; // '#'
        header[2] = 0x23; // '#'
        header[3] = (msgType >>> 8) & 0xff;
        header[4] = msgType & 0xff;
        header[5] = (payload.length >>> 24) & 0xff;
        header[6] = (payload.length >>> 16) & 0xff;
        header[7] = (payload.length >>> 8) & 0xff;
        header[8] = payload.length & 0xff;

        const packets = [];
        const firstPacket = new Uint8Array(PACKET_SIZE);
        firstPacket.set(header, 0);
        const firstChunkLen = Math.min(payload.length, PACKET_SIZE - 9);
        firstPacket.set(payload.subarray(0, firstChunkLen), 9);
        packets.push(firstPacket);

        let offset = firstChunkLen;
        while (offset < payload.length) {
            const contPacket = new Uint8Array(PACKET_SIZE);
            contPacket[0] = 0x3f; // '?' continuation marker
            const chunkLen = Math.min(payload.length - offset, PACKET_SIZE - 1);
            contPacket.set(payload.subarray(offset, offset + chunkLen), 1);
            packets.push(contPacket);
            offset += chunkLen;
        }
        return packets;
    }

    /**
     * Raw V1 framing without leading 0x3f ('?') report byte:
     * [0x23, 0x23, typeHi, typeLo, len3, len2, len1, len0, ...payload]
     * Used by OneKey Classic / 1S BLE UART and some WebUSB firmware configurations.
     */
    function encodeV1RawFrame(msgType, payloadBytes) {
        const payload = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes || 0);
        const frame = new Uint8Array(8 + payload.length);
        frame[0] = 0x23; // '#'
        frame[1] = 0x23; // '#'
        frame[2] = (msgType >>> 8) & 0xff;
        frame[3] = msgType & 0xff;
        frame[4] = (payload.length >>> 24) & 0xff;
        frame[5] = (payload.length >>> 16) & 0xff;
        frame[6] = (payload.length >>> 8) & 0xff;
        frame[7] = payload.length & 0xff;
        frame.set(payload, 8);
        return frame;
    }

    function encodeV1RawPackets(msgType, payloadBytes, chunkSize = PACKET_SIZE) {
        const raw = encodeV1RawFrame(msgType, payloadBytes);
        const packets = [];
        for (let offset = 0; offset < raw.length; offset += chunkSize) {
            const slice = raw.subarray(offset, Math.min(raw.length, offset + chunkSize));
            if (chunkSize === PACKET_SIZE) {
                const padded = new Uint8Array(PACKET_SIZE);
                padded.set(slice, 0);
                packets.push(padded);
            } else {
                packets.push(new Uint8Array(slice));
            }
        }
        return packets;
    }

    /**
     * Detects EITHER '?##' (0x3f 0x23 0x23) OR '##' (0x23 0x23) header in an incoming packet.
     */
    function parseV1PacketHeader(packet) {
        const arr = packet instanceof Uint8Array ? packet : new Uint8Array(packet);
        if (arr.length >= 9 && arr[0] === 0x3f && arr[1] === 0x23 && arr[2] === 0x23) {
            const msgType = ((arr[3] << 8) | arr[4]) >>> 0;
            const payloadLen = (((arr[5] << 24) >>> 0) | (arr[6] << 16) | (arr[7] << 8) | arr[8]) >>> 0;
            return { format: 'hid_v1', headerLen: 9, msgType, payloadLen };
        }
        if (arr.length >= 8 && arr[0] === 0x23 && arr[1] === 0x23) {
            const msgType = ((arr[2] << 8) | arr[3]) >>> 0;
            const payloadLen = (((arr[4] << 24) >>> 0) | (arr[5] << 16) | (arr[6] << 8) | arr[7]) >>> 0;
            return { format: 'raw_v1', headerLen: 8, msgType, payloadLen };
        }
        return null;
    }

    function decodeV1FirstPacketHeader(packet) {
        const parsed = parseV1PacketHeader(packet);
        if (!parsed) {
            const arr = packet instanceof Uint8Array ? packet : new Uint8Array(packet);
            throw new Error(`Invalid OneKey Protocol V1 header: ${bytesToHex(arr.slice(0, 9))}`);
        }
        return parsed;
    }

    function decodeV1Packets(packets) {
        if (!packets || packets.length === 0) {
            throw new Error('No Protocol V1 packets provided');
        }
        const first = packets[0] instanceof Uint8Array ? packets[0] : new Uint8Array(packets[0]);
        const { format, headerLen, msgType, payloadLen } = decodeV1FirstPacketHeader(first);
        const payload = new Uint8Array(payloadLen);
        const firstCopyLen = Math.min(payloadLen, first.length - headerLen);
        payload.set(first.subarray(headerLen, headerLen + firstCopyLen), 0);

        let offset = firstCopyLen;
        for (let i = 1; i < packets.length && offset < payloadLen; i++) {
            const p = packets[i] instanceof Uint8Array ? packets[i] : new Uint8Array(packets[i]);
            if (format === 'hid_v1') {
                const start = (p.length >= 1 && p[0] === 0x3f) ? 1 : 0;
                const copyLen = Math.min(payloadLen - offset, p.length - start);
                payload.set(p.subarray(start, start + copyLen), offset);
                offset += copyLen;
            } else {
                const copyLen = Math.min(payloadLen - offset, p.length);
                payload.set(p.subarray(0, copyLen), offset);
                offset += copyLen;
            }
        }
        if (offset < payloadLen) {
            throw new Error(`Incomplete Protocol V1 payload: got ${offset} of ${payloadLen} bytes`);
        }
        return { msgType, payload, format };
    }

    /**
     * Stateful streaming frame reassembler for BLE notifications (handles arbitrary
     * 20B / 64B / 192B MTU chunks and both '?##' and '##' V1 framing seamlessly).
     */
    class BleV1FrameReassembler {
        constructor() {
            this.reset();
        }

        reset() {
            this.buffer = new Uint8Array(0);
            this.active = null; // { format, msgType, payloadLen, payloadChunks, collected }
        }

        push(chunkBytes) {
            const chunk = chunkBytes instanceof Uint8Array ? chunkBytes : new Uint8Array(chunkBytes || 0);
            if (chunk.length === 0) return null;

            // If we are not yet inside a message, accumulate until header is detected
            if (!this.active) {
                this.buffer = concatBytes([this.buffer, chunk]);
                // Locate '?##' or '##' in accumulated buffer (skip any stray leading bytes)
                let headerStart = -1;
                let parsed = null;
                for (let i = 0; i <= this.buffer.length - 8; i++) {
                    const candidate = parseV1PacketHeader(this.buffer.subarray(i));
                    if (candidate) {
                        headerStart = i;
                        parsed = candidate;
                        break;
                    }
                }
                if (!parsed) {
                    if (this.buffer.length > 256) {
                        this.buffer = this.buffer.subarray(this.buffer.length - 16);
                    }
                    return null;
                }

                const rest = this.buffer.subarray(headerStart + parsed.headerLen);
                this.buffer = new Uint8Array(0);
                this.active = {
                    format: parsed.format,
                    msgType: parsed.msgType,
                    payloadLen: parsed.payloadLen,
                    collected: new Uint8Array(0)
                };
                return this._appendPayload(rest);
            }

            // Continuation chunk: for hid_v1 64-byte packets starting with 0x3f, strip leading 0x3f
            if (this.active.format === 'hid_v1' && chunk[0] === 0x3f && chunk.length === PACKET_SIZE) {
                return this._appendPayload(chunk.subarray(1));
            }
            return this._appendPayload(chunk);
        }

        _appendPayload(bytes) {
            if (bytes.length > 0) {
                this.active.collected = concatBytes([this.active.collected, bytes]);
            }
            if (this.active.collected.length >= this.active.payloadLen) {
                const result = {
                    msgType: this.active.msgType,
                    payload: this.active.collected.slice(0, this.active.payloadLen),
                    format: this.active.format
                };
                this.reset();
                return result;
            }
            return null;
        }
    }

    function encodeBridgeFrame(msgType, payloadBytes) {
        const payload = payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes || 0);
        const header = new Uint8Array(6);
        header[0] = (msgType >>> 8) & 0xff;
        header[1] = msgType & 0xff;
        header[2] = (payload.length >>> 24) & 0xff;
        header[3] = (payload.length >>> 16) & 0xff;
        header[4] = (payload.length >>> 8) & 0xff;
        header[5] = payload.length & 0xff;
        return bytesToHex(concatBytes([header, payload]));
    }

    function decodeBridgeFrame(hexFrame) {
        const raw = hexToBytes(hexFrame);
        if (raw.length < 6) {
            throw new Error('Invalid OneKey Bridge frame (too short)');
        }
        const msgType = ((raw[0] << 8) | raw[1]) >>> 0;
        const payloadLen = (((raw[2] << 24) >>> 0) | (raw[3] << 16) | (raw[4] << 8) | raw[5]) >>> 0;
        const payload = raw.slice(6, 6 + payloadLen);
        return { msgType, payload };
    }

    // ==========================================
    // TRANSPORTS: WEBUSB, WEB BLUETOOTH (BLE) & BRIDGE
    // ==========================================
    class WebUsbTransport {
        constructor(usbDevice, { onLog = null } = {}) {
            this.device = usbDevice;
            this.onLog = typeof onLog === 'function' ? onLog : () => {};
            this.interfaceNumber = 0;
            this.alternateSetting = 0;
            this.endpointIn = 1;
            this.endpointOut = 1;
            this.packetSize = PACKET_SIZE;
            this.framingMode = 'hid_v1'; // 'hid_v1' (?##) or 'raw_v1' (##), auto-probed on Initialize
            this.opened = false;
        }

        static isSupported() {
            return typeof navigator !== 'undefined' && Boolean(navigator.usb);
        }

        static async requestDevice({ onLog = null } = {}) {
            if (!WebUsbTransport.isSupported()) {
                throw new Error('WebUSB is not supported in this browser. Please use Google Chrome, Brave, or Microsoft Edge on localhost/HTTPS.');
            }
            const device = await navigator.usb.requestDevice({ filters: ONEKEY_WEBUSB_FILTERS });
            return new WebUsbTransport(device, { onLog });
        }

        async open() {
            const vid = this.device.vendorId ? this.device.vendorId.toString(16).padStart(4, '0') : '????';
            const pid = this.device.productId ? this.device.productId.toString(16).padStart(4, '0') : '????';
            this.onLog(`[WebUSB] Device selected: ${this.device.productName || 'OneKey'} (VID:0x${vid} PID:0x${pid})`);

            if (!this.device.opened) {
                this.onLog('[WebUSB] Opening USB device...');
                await withTimeout(this.device.open(), 6000, 'Timeout opening OneKey USB device.');
            }
            if (this.device.configuration === null) {
                this.onLog('[WebUSB] Selecting USB configuration #1...');
                await withTimeout(this.device.selectConfiguration(1), 5000, 'Timeout selecting USB configuration.');
            }

            const interfaces = this.device.configuration?.interfaces || [];
            this.onLog(
                `[WebUSB] Found ${interfaces.length} USB interface(s): ` +
                interfaces.map((i) => {
                    const alts = i.alternates.map((a) => `cls=0x${a.interfaceClass.toString(16)},eps=${a.endpoints.length}`).join('|');
                    return `#${i.interfaceNumber}[${alts}]`;
                }).join(', ')
            );

            // Prefer vendor-specific interface (0xff) with IN+OUT endpoints, then any non-HID interface with IN+OUT, then fallback
            let chosenIface = null;
            let chosenAlt = null;
            const pickFrom = (predicate) => {
                for (const iface of interfaces) {
                    for (const alt of iface.alternates) {
                        const hasIn = alt.endpoints.some((e) => e.direction === 'in');
                        const hasOut = alt.endpoints.some((e) => e.direction === 'out');
                        if (hasIn && hasOut && predicate(iface, alt)) {
                            return { iface, alt };
                        }
                    }
                }
                return null;
            };

            const match =
                pickFrom((_, alt) => alt.interfaceClass === 0xff) ||
                pickFrom((_, alt) => alt.interfaceClass !== 0x03) ||
                pickFrom(() => true);

            if (!match) {
                throw new Error('Could not find a usable USB interface with IN/OUT endpoints on the OneKey device.');
            }

            chosenIface = match.iface;
            chosenAlt = match.alt;
            this.interfaceNumber = chosenIface.interfaceNumber;
            this.alternateSetting = chosenAlt.alternateSetting || 0;

            const epIn = chosenAlt.endpoints.find((e) => e.direction === 'in');
            const epOut = chosenAlt.endpoints.find((e) => e.direction === 'out');
            this.endpointIn = epIn ? epIn.endpointNumber : 1;
            this.endpointOut = epOut ? epOut.endpointNumber : 1;
            this.packetSize = (epIn && epIn.packetSize) ? epIn.packetSize : PACKET_SIZE;

            this.onLog(`[WebUSB] Claiming interface #${this.interfaceNumber} (alt ${this.alternateSetting}, epOut=${this.endpointOut}, epIn=${this.endpointIn}, pkt=${this.packetSize})...`);
            try {
                await withTimeout(
                    this.device.claimInterface(this.interfaceNumber),
                    6000,
                    'Timeout claiming OneKey USB interface. Close OneKey App/Bridge or try Bluetooth mode.'
                );
            } catch (err) {
                const msg = err && err.message ? err.message : String(err);
                throw new Error(
                    `Unable to claim OneKey USB interface (${msg}). On Windows, close OneKey App / OneKey Bridge, check WinUSB driver, or switch to Bluetooth (BLE) mode.`
                );
            }

            try {
                await this.device.selectAlternateInterface(this.interfaceNumber, this.alternateSetting);
            } catch (_) {
                // Not all interfaces require explicit alternate selection
            }

            // Clear any stalled USB endpoints from prior interrupted sessions
            try { await this.device.clearHalt('in', this.endpointIn); } catch (_) {}
            try { await this.device.clearHalt('out', this.endpointOut); } catch (_) {}

            this.opened = true;
            this.onLog('[WebUSB] Interface claimed and ready.');
        }

        async close() {
            try {
                if (this.device && this.device.opened) {
                    try {
                        await this.device.releaseInterface(this.interfaceNumber);
                    } catch (_) {
                        // ignore
                    }
                    await this.device.close();
                }
            } finally {
                this.opened = false;
            }
        }

        async _exchangeWithMode(msgType, payloadBytes, mode, readTimeoutMs) {
            const outPackets = mode === 'raw_v1'
                ? encodeV1RawPackets(msgType, payloadBytes, this.packetSize)
                : encodeV1Packets(msgType, payloadBytes);

            this.onLog(`[WebUSB] TX msgType=${msgType} mode=${mode} packets=${outPackets.length} hdr=${bytesToHex(outPackets[0].subarray(0, 9))}`);
            for (let i = 0; i < outPackets.length; i++) {
                const res = await withTimeout(
                    this.device.transferOut(this.endpointOut, outPackets[i]),
                    6000,
                    'WebUSB write timed out. Try reconnecting USB cable or use Bluetooth (BLE) mode.'
                );
                if (res.status !== 'ok') {
                    throw new Error(`WebUSB transferOut failed with status: ${res.status}`);
                }
            }

            // Read first packet (accepts BOTH '?##' and '##' automatically!)
            let firstPacket = null;
            let firstHeader = null;
            for (let attempt = 0; attempt < 6; attempt++) {
                const inRes = await withTimeout(
                    this.device.transferIn(this.endpointIn, this.packetSize),
                    readTimeoutMs,
                    `WebUSB read timed out after ${Math.round(readTimeoutMs / 1000)}s waiting for OneKey response.`
                );
                if (inRes.status !== 'ok' || !inRes.data) {
                    throw new Error(`WebUSB transferIn failed with status: ${inRes.status}`);
                }
                const arr = new Uint8Array(inRes.data.buffer, inRes.data.byteOffset, inRes.data.byteLength);
                const parsed = parseV1PacketHeader(arr);
                if (parsed) {
                    firstPacket = arr;
                    firstHeader = parsed;
                    this.onLog(`[WebUSB] RX msgType=${parsed.msgType} len=${parsed.payloadLen} format=${parsed.format}`);
                    break;
                }
                this.onLog(`[WebUSB] Skipped non-header USB packet: ${bytesToHex(arr.subarray(0, 12))}`);
            }

            if (!firstPacket || !firstHeader) {
                throw new Error('Did not receive a valid OneKey Protocol V1 response header over WebUSB.');
            }

            const { payloadLen, headerLen, format } = firstHeader;
            const packets = [firstPacket];
            let received = Math.min(payloadLen, firstPacket.length - headerLen);

            while (received < payloadLen) {
                const inRes = await withTimeout(
                    this.device.transferIn(this.endpointIn, this.packetSize),
                    10000,
                    'WebUSB timed out reading continuation packet.'
                );
                if (inRes.status !== 'ok' || !inRes.data) {
                    throw new Error(`WebUSB continuation transferIn failed: ${inRes.status}`);
                }
                const arr = new Uint8Array(inRes.data.buffer, inRes.data.byteOffset, inRes.data.byteLength);
                packets.push(arr);
                const dataStart = format === 'hid_v1' && arr[0] === 0x3f ? 1 : 0;
                received += Math.min(payloadLen - received, arr.length - dataStart);
            }

            return decodeV1Packets(packets);
        }

        async exchange(msgType, payloadBytes = new Uint8Array(0)) {
            if (!this.opened) {
                await this.open();
            }

            // Initialize gets a short timeout + automatic fallback between '?##' and '##' framing
            const isInit = msgType === MessageType.Initialize || msgType === MessageType.GetFeatures;
            const timeoutMs = isInit ? 4500 : 120000;

            try {
                const result = await this._exchangeWithMode(msgType, payloadBytes, this.framingMode, timeoutMs);
                if (result.format) this.framingMode = result.format;
                return result;
            } catch (err) {
                if (isInit && err.code === 'ONEKEY_TIMEOUT') {
                    const altMode = this.framingMode === 'hid_v1' ? 'raw_v1' : 'hid_v1';
                    this.onLog(`[WebUSB] No reply in ${this.framingMode} mode; retrying Initialize in ${altMode} mode...`);
                    try { await this.device.clearHalt('in', this.endpointIn); } catch (_) {}
                    try { await this.device.clearHalt('out', this.endpointOut); } catch (_) {}
                    try {
                        const retry = await this._exchangeWithMode(msgType, payloadBytes, altMode, 4500);
                        this.framingMode = retry.format || altMode;
                        return retry;
                    } catch (err2) {
                        throw new Error(
                            'OneKey Classic 1S did not respond over WebUSB. Make sure: (1) OneKey App / OneKey Bridge is completely closed, (2) the OneKey screen is awake, (3) on Windows WinUSB driver is bound, or use Bluetooth (BLE) mode directly!'
                        );
                    }
                }
                throw err;
            }
        }
    }

    class WebBluetoothTransport {
        /**
         * Direct browser Web Bluetooth (BLE) transport for OneKey Classic 1S / Classic / Touch / Pro.
         * Service: 00000001-0000-1000-8000-00805f9b34fb
         * Write:   00000002-0000-1000-8000-00805f9b34fb
         * Notify:  00000003-0000-1000-8000-00805f9b34fb
         */
        constructor(bleDevice, { onLog = null } = {}) {
            this.device = bleDevice;
            this.onLog = typeof onLog === 'function' ? onLog : () => {};
            this.server = null;
            this.writeChar = null;
            this.notifyChar = null;
            this.reassembler = new BleV1FrameReassembler();
            this.messageQueue = [];
            this.pendingResolver = null;
            this.framingMode = 'raw_v1'; // OneKey BLE UART typically uses raw '##' or '?##' — auto-probed on Initialize!
            this.writeChunkSize = 192;   // Automatically steps down to 64 -> 20 bytes if BLE MTU rejects larger write
            this._boundNotifyHandler = this._handleNotification.bind(this);
            this.opened = false;
        }

        static isSupported() {
            return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
        }

        static async requestDevice({ onLog = null } = {}) {
            if (!WebBluetoothTransport.isSupported()) {
                throw new Error('Web Bluetooth is not supported in this browser. Please use Chrome or Edge on Windows/macOS/Android with Bluetooth enabled.');
            }
            const device = await navigator.bluetooth.requestDevice(ONEKEY_BLE_REQUEST_OPTIONS);
            return new WebBluetoothTransport(device, { onLog });
        }

        _handleNotification(event) {
            const dv = event.target.value;
            if (!dv) return;
            const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
            this.onLog(`[BLE] Notify RX (${bytes.length}B): ${bytesToHex(bytes.subarray(0, 12))}`);
            const complete = this.reassembler.push(bytes);
            if (complete) {
                this.onLog(`[BLE] Assembled msgType=${complete.msgType} len=${complete.payload.length} format=${complete.format}`);
                if (this.pendingResolver) {
                    const resolver = this.pendingResolver;
                    this.pendingResolver = null;
                    resolver(complete);
                } else {
                    this.messageQueue.push(complete);
                }
            }
        }

        async open() {
            this.onLog(`[BLE] Device selected: ${this.device.name || this.device.id}`);
            this.onLog('[BLE] Connecting to GATT server...');
            this.server = await withTimeout(
                this.device.gatt.connect(),
                15000,
                'Bluetooth GATT connection timed out. Make sure Bluetooth is ON in your OneKey Classic 1S settings.'
            );

            this.onLog(`[BLE] Discovering OneKey service (${ONEKEY_BLE_SERVICE_UUID})...`);
            const service = await withTimeout(
                this.server.getPrimaryService(ONEKEY_BLE_SERVICE_UUID),
                10000,
                'OneKey BLE GATT service (00000001) not found on this device. Make sure you selected your OneKey Classic 1S.'
            );

            this.notifyChar = await service.getCharacteristic(ONEKEY_BLE_NOTIFY_CHAR_UUID);
            this.writeChar = await service.getCharacteristic(ONEKEY_BLE_WRITE_CHAR_UUID);

            // OneKey SDK requirement: subscribe to notifications BEFORE writing any command
            this.onLog('[BLE] Subscribing to Notify characteristic (00000003)...');
            this.notifyChar.addEventListener('characteristicvaluechanged', this._boundNotifyHandler);
            await withTimeout(
                this.notifyChar.startNotifications(),
                10000,
                'Failed to enable BLE notifications. If Windows/OneKey prompted for a Bluetooth pairing code, accept pairing and try again.'
            );

            // Allow CCCD subscription & BLE link encryption/pairing to settle
            await new Promise((r) => setTimeout(r, 150));
            this.opened = true;
            this.onLog('[BLE] Connected and listening for OneKey notifications.');
        }

        async close() {
            try {
                if (this.notifyChar) {
                    try {
                        this.notifyChar.removeEventListener('characteristicvaluechanged', this._boundNotifyHandler);
                        await this.notifyChar.stopNotifications();
                    } catch (_) {
                        // ignore
                    }
                }
                if (this.device && this.device.gatt && this.device.gatt.connected) {
                    this.device.gatt.disconnect();
                }
            } finally {
                this.opened = false;
                this.reassembler.reset();
                this.messageQueue = [];
                this.pendingResolver = null;
            }
        }

        async _writeBytes(rawBytes) {
            const chunkSizes = [this.writeChunkSize, 64, 20].filter((v, idx, arr) => v <= this.writeChunkSize && arr.indexOf(v) === idx);
            let lastErr = null;

            for (const chunkSize of chunkSizes) {
                try {
                    for (let offset = 0; offset < rawBytes.length; offset += chunkSize) {
                        const chunk = rawBytes.subarray(offset, Math.min(rawBytes.length, offset + chunkSize));
                        if (this.writeChar.properties && this.writeChar.properties.writeWithoutResponse && typeof this.writeChar.writeValueWithoutResponse === 'function') {
                            await this.writeChar.writeValueWithoutResponse(chunk);
                        } else if (typeof this.writeChar.writeValueWithResponse === 'function') {
                            await this.writeChar.writeValueWithResponse(chunk);
                        } else {
                            await this.writeChar.writeValue(chunk);
                        }
                        if (offset + chunkSize < rawBytes.length) {
                            await new Promise((r) => setTimeout(r, 15));
                        }
                    }
                    this.writeChunkSize = chunkSize;
                    return;
                } catch (err) {
                    lastErr = err;
                    this.onLog(`[BLE] Write with chunkSize=${chunkSize} failed (${err.message}); stepping down MTU chunk...`);
                }
            }
            throw lastErr || new Error('BLE write failed');
        }

        _waitForNextMessage(timeoutMs) {
            if (this.messageQueue.length > 0) {
                return Promise.resolve(this.messageQueue.shift());
            }
            return withTimeout(
                new Promise((resolve) => {
                    this.pendingResolver = resolve;
                }),
                timeoutMs,
                `Bluetooth read timed out after ${Math.round(timeoutMs / 1000)}s waiting for OneKey response.`
            ).catch((err) => {
                this.pendingResolver = null;
                throw err;
            });
        }

        async _exchangeWithMode(msgType, payloadBytes, mode, timeoutMs) {
            this.reassembler.reset();
            this.messageQueue = [];

            let outBytes;
            if (mode === 'hid_v1') {
                outBytes = concatBytes(encodeV1Packets(msgType, payloadBytes));
            } else {
                outBytes = encodeV1RawFrame(msgType, payloadBytes);
            }

            this.onLog(`[BLE] TX msgType=${msgType} mode=${mode} bytes=${outBytes.length} hdr=${bytesToHex(outBytes.subarray(0, 9))}`);
            await this._writeBytes(outBytes);
            return await this._waitForNextMessage(timeoutMs);
        }

        async exchange(msgType, payloadBytes = new Uint8Array(0)) {
            if (!this.opened) {
                await this.open();
            }

            const isInit = msgType === MessageType.Initialize || msgType === MessageType.GetFeatures;
            const timeoutMs = isInit ? 5000 : 120000;

            try {
                const res = await this._exchangeWithMode(msgType, payloadBytes, this.framingMode, timeoutMs);
                if (res.format) this.framingMode = res.format;
                return res;
            } catch (err) {
                if (isInit && err.code === 'ONEKEY_TIMEOUT') {
                    const altMode = this.framingMode === 'raw_v1' ? 'hid_v1' : 'raw_v1';
                    this.onLog(`[BLE] No reply in ${this.framingMode} mode; retrying Initialize in ${altMode} mode...`);
                    try {
                        const retry = await this._exchangeWithMode(msgType, payloadBytes, altMode, 5000);
                        this.framingMode = retry.format || altMode;
                        return retry;
                    } catch (_) {
                        throw new Error(
                            'OneKey Classic 1S did not respond over Bluetooth (BLE). Make sure Bluetooth is enabled on your OneKey 1S, pair it in Windows Bluetooth settings if prompted, and disconnect OneKey App on your phone/PC.'
                        );
                    }
                }
                throw err;
            }
        }
    }

    class BridgeTransport {
        /**
         * Communicates with OneKey Bridge (http://127.0.0.1:21320) directly (Node.js)
         * or via backend proxy endpoint (e.g. '/api/onekey/bridge-proxy') in Browser.
         */
        constructor({ baseUrl = 'http://127.0.0.1:21320', fetchImpl = null, onLog = null } = {}) {
            this.baseUrl = baseUrl.replace(/\/+$/, '');
            this.fetchImpl = fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
            this.onLog = typeof onLog === 'function' ? onLog : () => {};
            this.session = null;
            this.devicePath = null;
        }

        async _post(endpoint, body = '') {
            if (!this.fetchImpl) {
                throw new Error('Fetch implementation not available for OneKey Bridge transport');
            }
            const res = await this.fetchImpl(`${this.baseUrl}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body
            });
            const text = await res.text();
            if (!res.ok) {
                throw new Error(text || `OneKey Bridge HTTP error ${res.status}`);
            }
            return text;
        }

        async open() {
            this.onLog(`[Bridge] Enumerating devices via ${this.baseUrl}...`);
            const enumText = await this._post('/enumerate');
            let devices;
            try {
                devices = JSON.parse(enumText);
            } catch (_) {
                throw new Error('Invalid response from OneKey Bridge /enumerate');
            }
            if (!Array.isArray(devices) || devices.length === 0) {
                throw new Error('No OneKey device detected by OneKey Bridge. Make sure your OneKey Classic 1S is plugged in and unlocked.');
            }
            const dev = devices[0];
            this.devicePath = dev.path;
            const prev = dev.session ? encodeURIComponent(dev.session) : 'null';
            const acqText = await this._post(`/acquire/${encodeURIComponent(dev.path)}/${prev}`);
            const acq = JSON.parse(acqText);
            if (!acq.session) {
                throw new Error('Failed to acquire OneKey Bridge session');
            }
            this.session = acq.session;
            this.onLog(`[Bridge] Acquired session ${this.session} on path ${this.devicePath}`);
        }

        async close() {
            if (this.session) {
                const s = this.session;
                this.session = null;
                try {
                    await this._post(`/release/${encodeURIComponent(s)}`);
                } catch (_) {
                    // ignore
                }
            }
        }

        async exchange(msgType, payloadBytes = new Uint8Array(0)) {
            if (!this.session) {
                await this.open();
            }
            const hexReq = encodeBridgeFrame(msgType, payloadBytes);
            this.onLog(`[Bridge] TX msgType=${msgType} len=${payloadBytes.length}`);
            const hexRes = await this._post(`/call/${encodeURIComponent(this.session)}`, hexReq);
            const decoded = decodeBridgeFrame(hexRes.trim());
            this.onLog(`[Bridge] RX msgType=${decoded.msgType} len=${decoded.payload.length}`);
            return decoded;
        }
    }

    // ==========================================
    // HIGH-LEVEL INTERACTIVE ONEKEY SESSION
    // ==========================================
    class OneKeySession {
        constructor(transport) {
            this.transport = transport;
            this.features = null;
        }

        async open() {
            await this.transport.open();
        }

        async close() {
            await this.transport.close();
        }

        async initialize(options = {}) {
            const res = await this.transport.exchange(MessageType.Initialize, encodeInitialize(options));
            if (res.msgType === MessageType.Failure) {
                const fail = decodeFailure(res.payload);
                const err = new Error(fail.message);
                err.failureCode = fail.code;
                throw err;
            }
            if (res.msgType !== MessageType.Features) {
                throw new Error(`Unexpected response to Initialize (msgType=${res.msgType})`);
            }
            this.features = decodeFeatures(res.payload);
            return this.features;
        }

        async clearSession() {
            try {
                await this.transport.exchange(MessageType.ClearSession, new Uint8Array(0));
            } catch (_) {
                // Some firmware versions use EndSession (53) instead of ClearSession (24)
                try {
                    await this.transport.exchange(MessageType.EndSession, new Uint8Array(0));
                } catch (_) {
                    // ignore
                }
            }
        }

        async cancel() {
            try {
                await this.transport.exchange(MessageType.Cancel, new Uint8Array(0));
            } catch (_) {
                // ignore
            }
        }

        /**
         * Generic interactive exchange loop handling PinMatrixRequest, PassphraseRequest,
         * ButtonRequest, Deprecated_PassphraseStateRequest, and Failure responses.
         */
        async callInteractive(msgType, payloadBytes, callbacks = {}) {
            let res = await this.transport.exchange(msgType, payloadBytes);

            for (let guard = 0; guard < 32; guard++) {
                if (res.msgType === MessageType.PinMatrixRequest) {
                    const req = decodePinMatrixRequest(res.payload);
                    if (typeof callbacks.onPinRequest !== 'function') {
                        throw new Error('Device requires PIN entry, but no PIN handler was provided.');
                    }
                    let pin;
                    try {
                        pin = await callbacks.onPinRequest(req);
                    } catch (cancelErr) {
                        await this.cancel();
                        throw cancelErr;
                    }
                    if (!pin) {
                        await this.cancel();
                        const err = new Error('PIN entry cancelled by user.');
                        err.failureCode = FailureCode.PinCancelled;
                        throw err;
                    }
                    res = await this.transport.exchange(MessageType.PinMatrixAck, encodePinMatrixAck(pin));
                    continue;
                }

                if (res.msgType === MessageType.PassphraseRequest) {
                    const req = decodePassphraseRequest(res.payload);
                    let passphraseValue = '';
                    let onDevice = Boolean(req.onDevice);

                    if (typeof callbacks.onPassphraseRequest === 'function') {
                        try {
                            const ans = await callbacks.onPassphraseRequest(req);
                            if (typeof ans === 'string') {
                                passphraseValue = ans;
                                onDevice = false;
                            } else if (ans && typeof ans === 'object') {
                                passphraseValue = ans.passphrase !== undefined ? String(ans.passphrase) : '';
                                onDevice = Boolean(ans.onDevice);
                            }
                        } catch (cancelErr) {
                            await this.cancel();
                            throw cancelErr;
                        }
                    }

                    if (typeof callbacks.onPassphraseSent === 'function') {
                        callbacks.onPassphraseSent({ isEmpty: passphraseValue.length === 0, onDevice });
                    }

                    res = await this.transport.exchange(
                        MessageType.PassphraseAck,
                        encodePassphraseAck({ passphrase: passphraseValue, onDevice })
                    );
                    continue;
                }

                if (res.msgType === MessageType.Deprecated_PassphraseStateRequest) {
                    res = await this.transport.exchange(MessageType.Deprecated_PassphraseStateAck, new Uint8Array(0));
                    continue;
                }

                if (res.msgType === MessageType.ButtonRequest) {
                    const btn = decodeButtonRequest(res.payload);
                    if (typeof callbacks.onButtonRequest === 'function') {
                        callbacks.onButtonRequest(btn);
                    }
                    res = await this.transport.exchange(MessageType.ButtonAck, new Uint8Array(0));
                    continue;
                }

                if (res.msgType === MessageType.Failure) {
                    const fail = decodeFailure(res.payload);
                    const err = new Error(fail.message);
                    err.failureCode = fail.code;
                    err.isOneKeyFailure = true;
                    throw err;
                }

                return res;
            }

            throw new Error('Exceeded maximum interactive message exchanges with OneKey device.');
        }

        /**
         * Requests the BIP-44 account extended public key for m/44'/994'/0' (Quai Network).
         * Tries EthereumGetPublicKey (450) first and falls back to generic GetPublicKey (11)
         * if firmware restricts non-60 coin types in the Ethereum handler.
         */
        async getQuaiAccountPublicKey({ path = QUAI_ACCOUNT_PATH, showDisplay = false, callbacks = {} } = {}) {
            try {
                const res = await this.callInteractive(
                    MessageType.EthereumGetPublicKey,
                    encodeEthereumGetPublicKey({ path, showDisplay }),
                    callbacks
                );
                if (res.msgType === MessageType.EthereumPublicKey || res.msgType === MessageType.PublicKey) {
                    return {
                        ...decodePublicKeyResponse(res.payload),
                        path,
                        methodUsed: 'EthereumGetPublicKey'
                    };
                }
                throw new Error(`Unexpected response to EthereumGetPublicKey (msgType=${res.msgType})`);
            } catch (err) {
                // Do not fallback on user cancel or PIN error
                if (
                    err.failureCode === FailureCode.ActionCancelled ||
                    err.failureCode === FailureCode.PinCancelled ||
                    err.failureCode === FailureCode.PinInvalid ||
                    err.failureCode === FailureCode.NotInitialized
                ) {
                    throw err;
                }

                // Fallback: generic BIP-32 GetPublicKey on secp256k1
                const res = await this.callInteractive(
                    MessageType.GetPublicKey,
                    encodeGetPublicKey({
                        path,
                        ecdsaCurveName: 'secp256k1',
                        showDisplay,
                        ignoreXpubMagic: true
                    }),
                    callbacks
                );
                if (res.msgType === MessageType.PublicKey || res.msgType === MessageType.EthereumPublicKey) {
                    return {
                        ...decodePublicKeyResponse(res.payload),
                        path,
                        methodUsed: 'GetPublicKey'
                    };
                }
                throw err;
            }
        }

        /**
         * Complete OneKey Classic 1S onboarding flow:
         * 1. Initialize & read device Features
         * 2. Enter PIN (if locked) -> fetch Main wallet (empty passphrase) m/44'/994'/0' public key
         * 3. Optionally switch session -> user types Passphrase on Web -> confirms on OneKey 1S ->
         *    fetch Hidden/Passphrase wallet m/44'/994'/0' public key
         */
        async fetchMainAndPassphraseAccountKeys({
            includePassphrase = true,
            accountPath = QUAI_ACCOUNT_PATH,
            callbacks = {}
        } = {}) {
            if (typeof callbacks.onStep === 'function') callbacks.onStep('initializing');
            const features = await this.initialize();

            if (features.bootloaderMode) {
                throw new Error('OneKey device is in Bootloader mode. Please reconnect in normal firmware mode.');
            }
            if (!features.initialized) {
                throw new Error('OneKey device is not initialized with a seed phrase yet.');
            }

            // STEP 1: Main Wallet (no passphrase) -> triggers PIN first if locked!
            if (typeof callbacks.onStep === 'function') callbacks.onStep('main_wallet', features);
            const mainKey = await this.getQuaiAccountPublicKey({
                path: accountPath,
                showDisplay: false,
                callbacks: {
                    onPinRequest: callbacks.onPinRequest,
                    onButtonRequest: (btn) => {
                        if (typeof callbacks.onButtonRequest === 'function') {
                            callbacks.onButtonRequest({ ...btn, phase: 'main' });
                        }
                    },
                    onPassphraseRequest: async () => {
                        // Main wallet always uses empty passphrase (confirmed on device if prompted)
                        return { passphrase: '', onDevice: false };
                    },
                    onPassphraseSent: (info) => {
                        if (typeof callbacks.onPassphraseSent === 'function') {
                            callbacks.onPassphraseSent({ ...info, phase: 'main' });
                        }
                    }
                }
            });

            if (!includePassphrase) {
                return { features, mainKey, derivedKey: null, passphraseSkippedReason: 'user_disabled' };
            }

            if (!features.passphraseProtection) {
                return { features, mainKey, derivedKey: null, passphraseSkippedReason: 'passphrase_disabled_on_device' };
            }

            // STEP 2: Passphrase (25th word) Wallet -> typed on Web, confirmed on OneKey 1S!
            if (typeof callbacks.onStep === 'function') callbacks.onStep('passphrase_wallet', features);

            let typedPassphrase = null;
            const resolveWebPassphrase = async () => {
                if (typedPassphrase !== null) {
                    return { passphrase: typedPassphrase, onDevice: false };
                }
                if (typeof callbacks.onWebPassphrasePrompt !== 'function') {
                    throw new Error('Passphrase prompt handler is required for hidden wallet derivation.');
                }
                const entered = await callbacks.onWebPassphrasePrompt();
                if (entered === null || entered === undefined || String(entered).length === 0) {
                    return null; // user chose to skip passphrase wallet
                }
                typedPassphrase = String(entered);
                return { passphrase: typedPassphrase, onDevice: false };
            };

            const passphraseChoice = await resolveWebPassphrase();
            if (passphraseChoice === null) {
                return { features, mainKey, derivedKey: null, passphraseSkippedReason: 'empty_passphrase' };
            }

            // Reset session so device prompts for new Passphrase (keeps PIN cached on Classic 1S)
            await this.initialize();

            const fetchHiddenOnce = async () => {
                return await this.getQuaiAccountPublicKey({
                    path: accountPath,
                    showDisplay: false,
                    callbacks: {
                        onPinRequest: callbacks.onPinRequest,
                        onButtonRequest: (btn) => {
                            if (typeof callbacks.onButtonRequest === 'function') {
                                callbacks.onButtonRequest({ ...btn, phase: 'passphrase' });
                            }
                        },
                        onPassphraseRequest: async () => ({
                            passphrase: typedPassphrase,
                            onDevice: false
                        }),
                        onPassphraseSent: (info) => {
                            if (typeof callbacks.onPassphraseSent === 'function') {
                                callbacks.onPassphraseSent({ ...info, phase: 'passphrase' });
                            }
                        }
                    }
                });
            };

            let derivedKey = await fetchHiddenOnce();

            // Safety check: if older firmware kept empty passphrase cached across Initialize,
            // force ClearSession and re-derive so Main & Passphrase addresses are never accidentally identical.
            const samePub = derivedKey.publicKeyHex && mainKey.publicKeyHex &&
                derivedKey.publicKeyHex.toLowerCase() === mainKey.publicKeyHex.toLowerCase();
            const sameXpub = derivedKey.xpub && mainKey.xpub && derivedKey.xpub === mainKey.xpub;

            if (samePub || sameXpub) {
                if (typeof callbacks.onStep === 'function') callbacks.onStep('passphrase_retry_clear_session', features);
                await this.clearSession();
                await this.initialize();
                derivedKey = await fetchHiddenOnce();
            }

            return {
                features,
                mainKey,
                derivedKey,
                passphraseSkippedReason: null
            };
        }

        /**
         * Future-ready Quai Network (Chain ID 9) transaction signing on OneKey Classic 1S.
         * Note: Current OneKey Classic 1S firmware maps Chain ID 9 to Ubiq Testnet (TUBQ)
         * and does not yet natively support Quai's sharded transaction signing format.
         * Once OneKey releases Quai firmware support, this method streams the exact
         * m/44'/994'/0'/0/{index} transaction for hardware confirmation and returns { v, r, s }.
         */
        async signQuaiTransaction({
            derivationPath,
            nonce,
            gasPrice,
            maxFeePerGas,
            maxPriorityFeePerGas,
            gasLimit,
            to,
            value,
            data = '0x',
            chainId = QUAI_CHAIN_ID,
            useEip1559 = false,
            passphrase = '',
            isHiddenWallet = false,
            callbacks = {}
        }) {
            const features = await this.initialize();
            const dataBytes = hexToBytes(data);

            // If signing from Passphrase (hidden) wallet and firmware needs passphrase prompt,
            // capture the passphrase up front so user types it on Web and confirms on OneKey 1S.
            let resolvedPassphrase = passphrase || '';
            if (isHiddenWallet && features.passphraseProtection && !resolvedPassphrase && typeof callbacks.onWebPassphrasePrompt === 'function') {
                const entered = await callbacks.onWebPassphrasePrompt();
                if (!entered) {
                    throw new Error('Passphrase is required to sign from the Hidden (25th word) wallet.');
                }
                resolvedPassphrase = String(entered);
            }

            const interactiveCallbacks = {
                onPinRequest: callbacks.onPinRequest,
                onButtonRequest: callbacks.onButtonRequest,
                onPassphraseRequest: async () => {
                    if (!isHiddenWallet) return { passphrase: '', onDevice: false };
                    return { passphrase: resolvedPassphrase, onDevice: false };
                },
                onPassphraseSent: callbacks.onPassphraseSent
            };

            const sendSignRequest = async (useLegacyBinaryTo = false) => {
                const msgType = useEip1559 ? MessageType.EthereumSignTxEIP1559 : MessageType.EthereumSignTx;
                const payload = useEip1559
                    ? encodeEthereumSignTxEIP1559({
                        path: derivationPath,
                        nonce,
                        maxGasFee: maxFeePerGas || gasPrice || 0n,
                        maxPriorityFee: maxPriorityFeePerGas || 0n,
                        gasLimit,
                        to,
                        value,
                        data: dataBytes,
                        chainId
                    })
                    : encodeEthereumSignTx({
                        path: derivationPath,
                        nonce,
                        gasPrice,
                        gasLimit,
                        to,
                        value,
                        data: dataBytes,
                        chainId,
                        useLegacyBinaryTo
                    });
                return await this.callInteractive(msgType, payload, interactiveCallbacks);
            };

            let res;
            try {
                res = await sendSignRequest(false);
            } catch (err) {
                // Retry with legacy binary `to` (field 5) only if device returned DataError (3)
                if (!useEip1559 && err && err.failureCode === FailureCode.DataError) {
                    res = await sendSignRequest(true);
                } else {
                    throw err;
                }
            }

            let dataOffset = Math.min(dataBytes.length, 1024);
            while (res.msgType === MessageType.EthereumTxRequest) {
                const txReq = decodeEthereumTxRequest(res.payload);
                if (txReq.dataLength && txReq.dataLength > 0) {
                    const chunk = dataBytes.slice(dataOffset, dataOffset + txReq.dataLength);
                    dataOffset += chunk.length;
                    res = await this.callInteractive(
                        MessageType.EthereumTxAck,
                        encodeEthereumTxAck(chunk),
                        interactiveCallbacks
                    );
                    continue;
                }
                if (txReq.signatureR && txReq.signatureS && txReq.signatureV !== null) {
                    return {
                        v: txReq.signatureV,
                        r: txReq.signatureR,
                        s: txReq.signatureS
                    };
                }
                break;
            }

            throw new Error(`Unexpected signing response from OneKey (msgType=${res.msgType})`);
        }

        /**
         * Reads the standard Ethereum owner address (m/44'/60'/0'/0/0) from OneKey Classic 1S
         * for controlling a QuaiOneKeyVault smart contract (no Forbidden key path, no TUBQ).
         */
        async getEthereumOwnerAddress({
            path = ETH_OWNER_PATH,
            isHiddenWallet = false,
            showDisplay = true,
            callbacks = {}
        } = {}) {
            const features = await this.initialize();
            if (features.bootloaderMode) {
                throw new Error('OneKey device is in Bootloader mode.');
            }
            if (!features.initialized) {
                throw new Error('OneKey device is not initialized.');
            }

            let resolvedPassphrase = '';
            if (isHiddenWallet) {
                if (!features.passphraseProtection) {
                    throw new Error('Passphrase protection is disabled on your OneKey Classic 1S.');
                }
                if (typeof callbacks.onWebPassphrasePrompt === 'function') {
                    const entered = await callbacks.onWebPassphrasePrompt();
                    if (!entered) {
                        throw new Error('Passphrase is required for hidden wallet owner.');
                    }
                    resolvedPassphrase = String(entered);
                }
            }

            const res = await this.callInteractive(
                MessageType.EthereumGetAddress,
                encodeEthereumGetAddress({ path, showDisplay }),
                {
                    onPinRequest: callbacks.onPinRequest,
                    onButtonRequest: callbacks.onButtonRequest,
                    onPassphraseRequest: async () => ({
                        passphrase: isHiddenWallet ? resolvedPassphrase : '',
                        onDevice: false
                    }),
                    onPassphraseSent: callbacks.onPassphraseSent
                }
            );

            if (res.msgType !== MessageType.EthereumAddress) {
                throw new Error(`Unexpected response to EthereumGetAddress (msgType=${res.msgType})`);
            }
            const decoded = decodeEthereumAddress(res.payload);
            return {
                address: decoded.address,
                path,
                isHiddenWallet,
                features
            };
        }

        /**
         * Signs a human-readable EIP-191 personal_sign message on OneKey Classic 1S
         * (standard path m/44'/60'/0'/0/0) to authorize a QuaiOneKeyVault transfer.
         * Displays the exact Quai destination address and amount on the Classic 1S screen.
         */
        async signEthereumPersonalMessage({
            path = ETH_OWNER_PATH,
            message,
            isHiddenWallet = false,
            passphrase = '',
            callbacks = {}
        }) {
            const features = await this.initialize();
            if (features.bootloaderMode) {
                throw new Error('OneKey device is in Bootloader mode.');
            }
            if (!features.initialized) {
                throw new Error('OneKey device is not initialized.');
            }

            let resolvedPassphrase = passphrase || '';
            if (isHiddenWallet && features.passphraseProtection && !resolvedPassphrase && typeof callbacks.onWebPassphrasePrompt === 'function') {
                const entered = await callbacks.onWebPassphrasePrompt();
                if (!entered) {
                    throw new Error('Passphrase is required to sign from the Hidden (25th word) OneKey owner.');
                }
                resolvedPassphrase = String(entered);
            }

            const res = await this.callInteractive(
                MessageType.EthereumSignMessage,
                encodeEthereumSignMessage({ path, message }),
                {
                    onPinRequest: callbacks.onPinRequest,
                    onButtonRequest: callbacks.onButtonRequest,
                    onPassphraseRequest: async () => ({
                        passphrase: isHiddenWallet ? resolvedPassphrase : '',
                        onDevice: false
                    }),
                    onPassphraseSent: callbacks.onPassphraseSent
                }
            );

            if (res.msgType !== MessageType.EthereumMessageSignature) {
                throw new Error(`Unexpected response to EthereumSignMessage (msgType=${res.msgType})`);
            }
            return decodeEthereumMessageSignature(res.payload);
        }
    }

    return {
        HARDENED_OFFSET,
        PACKET_SIZE,
        QUAI_COIN_TYPE,
        QUAI_CHAIN_ID,
        QUAI_ACCOUNT_PATH,
        ETH_OWNER_PATH,
        ONEKEY_WEBUSB_FILTERS,
        ONEKEY_BLE_SERVICE_UUID,
        ONEKEY_BLE_WRITE_CHAR_UUID,
        ONEKEY_BLE_NOTIFY_CHAR_UUID,
        ONEKEY_BLE_REQUEST_OPTIONS,
        MessageType,
        FailureCode,
        ButtonRequestCode,
        bytesToHex,
        hexToBytes,
        bigIntToMinimalBytes,
        parseDerivationPath,
        encodeInitialize,
        encodePinMatrixAck,
        encodePassphraseAck,
        encodeEthereumGetPublicKey,
        encodeGetPublicKey,
        encodeEthereumGetAddress,
        encodeEthereumSignTx,
        encodeEthereumSignTxEIP1559,
        encodeEthereumTxAck,
        encodeEthereumSignMessage,
        buildQuaiVaultTransferMessage,
        decodeFeatures,
        decodeFailure,
        decodePinMatrixRequest,
        decodePassphraseRequest,
        decodeButtonRequest,
        decodeHDNodeType,
        decodePublicKeyResponse,
        decodeEthereumTxRequest,
        decodeEthereumAddress,
        decodeEthereumMessageSignature,
        encodeV1Packets,
        encodeV1RawFrame,
        encodeV1RawPackets,
        parseV1PacketHeader,
        decodeV1Packets,
        BleV1FrameReassembler,
        encodeBridgeFrame,
        decodeBridgeFrame,
        WebUsbTransport,
        WebBluetoothTransport,
        BridgeTransport,
        OneKeySession
    };
});
