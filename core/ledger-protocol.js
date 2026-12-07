// core/ledger-protocol.js
// Self-contained UMD module (Browser + Node.js) for Ledger Hardware Wallets on Quai Network:
// - WebHID transport (Vendor ID 0x2c97, 64-byte HID APDU framing)
// - Pure-JS SHA-256, HMAC-SHA256, AES-128-CBC (no padding), and BigInt secp256k1 (ECDH + RFC 6979 DER ECDSA)
// - Ledger Secure Channel Protocol (SCP v2/v3) for listing, deleting, and sideloading the Quai Ledger app
// - Native Quai Ledger app commands: getQuaiAccountPublicKey (m/44'/994'/0'), verifyAddressOnDevice (Chain ID 9),
//   and signProtoTransaction (E0 04, Protobuf QuaiTransaction signing)

(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.LedgerProtocol = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // ==========================================
    // CONSTANTS & DEVICE DETECTION
    // ==========================================
    const LEDGER_VENDOR_ID = 0x2c97;
    const LEDGER_HID_CHANNEL = 0x0101;
    const LEDGER_HID_TAG_APDU = 0x05;
    const SCP_MAC_LENGTH = 0x0e;
    const QUAI_CHAIN_ID = 9;
    const QUAI_APP_NAME = 'Quai';
    const QUAI_QI_APP_NAME = 'Quai Qi';

    const TARGET_IDS = {
        NANOS: 0x31100002,
        NANOS_14: 0x31100003,
        NANOS_15: 0x31100004,
        NANOX: 0x33000004,
        NANOSP: 0x33100004,
        STAX: 0x33200004,
        FLEX: 0x33300004
    };

    function detectLedgerModel(productId, productName = '') {
        const pid = Number(productId) || 0;
        const hi = pid >> 8;
        const name = String(productName || '');
        if (pid === 0x0005 || pid === 0x5000 || hi === 0x50 || /nano\s*s\s*(\+|plus)/i.test(name)) {
            return {
                model: 'Nano S Plus',
                apduFile: '/ledger-apps/quai-nanos2.apdu',
                qiApduFile: '/ledger-apps/quai-qi-nanos2.apdu',
                supportsSideload: true
            };
        }
        if (pid === 0x0007 || pid === 0x7000 || hi === 0x70 || /flex/i.test(name)) {
            return {
                model: 'Flex',
                apduFile: '/ledger-apps/quai-flex.apdu',
                qiApduFile: '/ledger-apps/quai-qi-flex.apdu',
                supportsSideload: true
            };
        }
        if (pid === 0x0006 || pid === 0x6000 || hi === 0x60 || /stax/i.test(name)) {
            return {
                model: 'Stax',
                apduFile: '/ledger-apps/quai-stax.apdu',
                qiApduFile: '/ledger-apps/quai-qi-stax.apdu',
                supportsSideload: true
            };
        }
        if (pid === 0x0004 || pid === 0x4000 || hi === 0x40 || /nano\s*x/i.test(name)) {
            return { model: 'Nano X', apduFile: null, qiApduFile: null, supportsSideload: false };
        }
        if (pid === 0x0001 || pid === 0x1000 || hi === 0x10 || /nano\s*s\b/i.test(name)) {
            return {
                model: 'Nano S',
                apduFile: '/ledger-apps/quai-nanos2.apdu',
                qiApduFile: '/ledger-apps/quai-qi-nanos2.apdu',
                supportsSideload: true
            };
        }
        return { model: name || `Ledger (0x${pid.toString(16)})`, apduFile: null, qiApduFile: null, supportsSideload: false };
    }

    // ==========================================
    // BYTE / HEX HELPERS
    // ==========================================
    function bytesToHex(bytes) {
        let out = '';
        for (let i = 0; i < bytes.length; i++) {
            out += bytes[i].toString(16).padStart(2, '0');
        }
        return out;
    }

    function hexToBytes(hex) {
        const clean = String(hex || '').replace(/^0x/i, '').replace(/\s+/g, '');
        if (clean.length % 2 !== 0) {
            throw new Error('Invalid hex string length');
        }
        const out = new Uint8Array(clean.length / 2);
        for (let i = 0; i < out.length; i++) {
            out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
        }
        return out;
    }

    function concatBytes(arrays) {
        let total = 0;
        for (const a of arrays) total += a.length;
        const out = new Uint8Array(total);
        let offset = 0;
        for (const a of arrays) {
            out.set(a, offset);
            offset += a.length;
        }
        return out;
    }

    function utf8Encode(str) {
        if (typeof TextEncoder !== 'undefined') {
            return new TextEncoder().encode(str);
        }
        return new Uint8Array(Buffer.from(str, 'utf8'));
    }

    function utf8Decode(bytes) {
        if (typeof TextDecoder !== 'undefined') {
            return new TextDecoder().decode(bytes);
        }
        return Buffer.from(bytes).toString('utf8');
    }

    function randomBytes(length) {
        const out = new Uint8Array(length);
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            crypto.getRandomValues(out);
            return out;
        }
        if (typeof require === 'function') {
            const nodeCrypto = require('crypto');
            out.set(nodeCrypto.randomBytes(length));
            return out;
        }
        throw new Error('No secure random number generator available');
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // ==========================================
    // PURE-JS SHA-256 & HMAC-SHA256
    // ==========================================
    const SHA256_K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);

    function sha256(data) {
        const msg = data instanceof Uint8Array ? data : new Uint8Array(data);
        const bitLen = msg.length * 8;
        const padLen = ((msg.length + 9 + 63) & ~63);
        const buf = new Uint8Array(padLen);
        buf.set(msg);
        buf[msg.length] = 0x80;
        const view = new DataView(buf.buffer);
        view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
        view.setUint32(padLen - 4, bitLen >>> 0, false);

        let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
        let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
        const w = new Uint32Array(64);

        for (let off = 0; off < padLen; off += 64) {
            for (let i = 0; i < 16; i++) {
                w[i] = view.getUint32(off + i * 4, false);
            }
            for (let i = 16; i < 64; i++) {
                const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
                const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
            }
            let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
            for (let i = 0; i < 64; i++) {
                const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
                const ch = (e & f) ^ (~e & g);
                const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
                const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
                const maj = (a & b) ^ (a & c) ^ (b & c);
                const temp2 = (S0 + maj) >>> 0;
                h = g; g = f; f = e; e = (d + temp1) >>> 0;
                d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
            }
            h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
            h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
        }

        const out = new Uint8Array(32);
        const ov = new DataView(out.buffer);
        ov.setUint32(0, h0, false); ov.setUint32(4, h1, false); ov.setUint32(8, h2, false); ov.setUint32(12, h3, false);
        ov.setUint32(16, h4, false); ov.setUint32(20, h5, false); ov.setUint32(24, h6, false); ov.setUint32(28, h7, false);
        return out;
    }

    function hmacSha256(key, ...messages) {
        let k = key instanceof Uint8Array ? key : new Uint8Array(key);
        if (k.length > 64) k = sha256(k);
        const ipad = new Uint8Array(64);
        const opad = new Uint8Array(64);
        for (let i = 0; i < 64; i++) {
            const kb = i < k.length ? k[i] : 0;
            ipad[i] = kb ^ 0x36;
            opad[i] = kb ^ 0x5c;
        }
        const inner = sha256(concatBytes([ipad, ...messages]));
        return sha256(concatBytes([opad, inner]));
    }

    // ==========================================
    // PURE-JS AES-128-CBC (NO PADDING)
    // ==========================================
    const AES_SBOX = new Uint8Array([
        0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67, 0x2b, 0xfe, 0xd7, 0xab, 0x76,
        0xca, 0x82, 0xc9, 0x7d, 0xfa, 0x59, 0x47, 0xf0, 0xad, 0xd4, 0xa2, 0xaf, 0x9c, 0xa4, 0x72, 0xc0,
        0xb7, 0xfd, 0x93, 0x26, 0x36, 0x3f, 0xf7, 0xcc, 0x34, 0xa5, 0xe5, 0xf1, 0x71, 0xd8, 0x31, 0x15,
        0x04, 0xc7, 0x23, 0xc3, 0x18, 0x96, 0x05, 0x9a, 0x07, 0x12, 0x80, 0xe2, 0xeb, 0x27, 0xb2, 0x75,
        0x09, 0x83, 0x2c, 0x1a, 0x1b, 0x6e, 0x5a, 0xa0, 0x52, 0x3b, 0xd6, 0xb3, 0x29, 0xe3, 0x2f, 0x84,
        0x53, 0xd1, 0x00, 0xed, 0x20, 0xfc, 0xb1, 0x5b, 0x6a, 0xcb, 0xbe, 0x39, 0x4a, 0x4c, 0x58, 0xcf,
        0xd0, 0xef, 0xaa, 0xfb, 0x43, 0x4d, 0x33, 0x85, 0x45, 0xf9, 0x02, 0x7f, 0x50, 0x3c, 0x9f, 0xa8,
        0x51, 0xa3, 0x40, 0x8f, 0x92, 0x9d, 0x38, 0xf5, 0xbc, 0xb6, 0xda, 0x21, 0x10, 0xff, 0xf3, 0xd2,
        0xcd, 0x0c, 0x13, 0xec, 0x5f, 0x97, 0x44, 0x17, 0xc4, 0xa7, 0x7e, 0x3d, 0x64, 0x5d, 0x19, 0x73,
        0x60, 0x81, 0x4f, 0xdc, 0x22, 0x2a, 0x90, 0x88, 0x46, 0xee, 0xb8, 0x14, 0xde, 0x5e, 0x0b, 0xdb,
        0xe0, 0x32, 0x3a, 0x0a, 0x49, 0x06, 0x24, 0x5c, 0xc2, 0xd3, 0xac, 0x62, 0x91, 0x95, 0xe4, 0x79,
        0xe7, 0xc8, 0x37, 0x6d, 0x8d, 0xd5, 0x4e, 0xa9, 0x6c, 0x56, 0xf4, 0xea, 0x65, 0x7a, 0xae, 0x08,
        0xba, 0x78, 0x25, 0x2e, 0x1c, 0xa6, 0xb4, 0xc6, 0xe8, 0xdd, 0x74, 0x1f, 0x4b, 0xbd, 0x8b, 0x8a,
        0x70, 0x3e, 0xb5, 0x66, 0x48, 0x03, 0xf6, 0x0e, 0x61, 0x35, 0x57, 0xb9, 0x86, 0xc1, 0x1d, 0x9e,
        0xe1, 0xf8, 0x98, 0x11, 0x69, 0xd9, 0x8e, 0x94, 0x9b, 0x1e, 0x87, 0xe9, 0xce, 0x55, 0x28, 0xdf,
        0x8c, 0xa1, 0x89, 0x0d, 0xbf, 0xe6, 0x42, 0x68, 0x41, 0x99, 0x2d, 0x0f, 0xb0, 0x54, 0xbb, 0x16
    ]);

    const AES_INV_SBOX = new Uint8Array(256);
    for (let i = 0; i < 256; i++) AES_INV_SBOX[AES_SBOX[i]] = i;

    const AES_RCON = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36];

    function gmul(a, b) {
        let p = 0;
        for (let i = 0; i < 8; i++) {
            if (b & 1) p ^= a;
            const hi = a & 0x80;
            a = (a << 1) & 0xff;
            if (hi) a ^= 0x1b;
            b >>= 1;
        }
        return p;
    }

    function aes128ExpandKey(key) {
        if (key.length !== 16) throw new Error('AES-128 requires a 16-byte key');
        const rk = new Uint8Array(176);
        rk.set(key, 0);
        for (let i = 16; i < 176; i += 4) {
            let t0 = rk[i - 4], t1 = rk[i - 3], t2 = rk[i - 2], t3 = rk[i - 1];
            if (i % 16 === 0) {
                const tmp = t0;
                t0 = AES_SBOX[t1] ^ AES_RCON[i / 16];
                t1 = AES_SBOX[t2];
                t2 = AES_SBOX[t3];
                t3 = AES_SBOX[tmp];
            }
            rk[i] = rk[i - 16] ^ t0;
            rk[i + 1] = rk[i - 15] ^ t1;
            rk[i + 2] = rk[i - 14] ^ t2;
            rk[i + 3] = rk[i - 13] ^ t3;
        }
        return rk;
    }

    function aes128EncryptBlock(block, rk) {
        const s = new Uint8Array(16);
        for (let i = 0; i < 16; i++) s[i] = block[i] ^ rk[i];
        for (let round = 1; round <= 10; round++) {
            // SubBytes
            for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
            // ShiftRows
            let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
            t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
            t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
            // MixColumns (rounds 1..9)
            if (round < 10) {
                for (let c = 0; c < 16; c += 4) {
                    const a0 = s[c], a1 = s[c + 1], a2 = s[c + 2], a3 = s[c + 3];
                    s[c] = gmul(a0, 2) ^ gmul(a1, 3) ^ a2 ^ a3;
                    s[c + 1] = a0 ^ gmul(a1, 2) ^ gmul(a2, 3) ^ a3;
                    s[c + 2] = a0 ^ a1 ^ gmul(a2, 2) ^ gmul(a3, 3);
                    s[c + 3] = gmul(a0, 3) ^ a1 ^ a2 ^ gmul(a3, 2);
                }
            }
            // AddRoundKey
            const off = round * 16;
            for (let i = 0; i < 16; i++) s[i] ^= rk[off + i];
        }
        return s;
    }

    function aes128DecryptBlock(block, rk) {
        const s = new Uint8Array(16);
        for (let i = 0; i < 16; i++) s[i] = block[i] ^ rk[160 + i];
        for (let round = 9; round >= 0; round--) {
            // InvShiftRows
            let t = s[13]; s[13] = s[9]; s[9] = s[5]; s[5] = s[1]; s[1] = t;
            t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
            t = s[3]; s[3] = s[7]; s[7] = s[11]; s[11] = s[15]; s[15] = t;
            // InvSubBytes
            for (let i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
            // AddRoundKey
            const off = round * 16;
            for (let i = 0; i < 16; i++) s[i] ^= rk[off + i];
            // InvMixColumns (rounds 9..1)
            if (round > 0) {
                for (let c = 0; c < 16; c += 4) {
                    const a0 = s[c], a1 = s[c + 1], a2 = s[c + 2], a3 = s[c + 3];
                    s[c] = gmul(a0, 14) ^ gmul(a1, 11) ^ gmul(a2, 13) ^ gmul(a3, 9);
                    s[c + 1] = gmul(a0, 9) ^ gmul(a1, 14) ^ gmul(a2, 11) ^ gmul(a3, 13);
                    s[c + 2] = gmul(a0, 13) ^ gmul(a1, 9) ^ gmul(a2, 14) ^ gmul(a3, 11);
                    s[c + 3] = gmul(a0, 11) ^ gmul(a1, 13) ^ gmul(a2, 9) ^ gmul(a3, 14);
                }
            }
        }
        return s;
    }

    function aes128CbcEncryptNoPadding(key, iv, data) {
        if (data.length % 16 !== 0) {
            throw new Error('AES-CBC input length must be a multiple of 16 bytes');
        }
        const rk = aes128ExpandKey(key);
        const out = new Uint8Array(data.length);
        let prev = new Uint8Array(iv);
        const block = new Uint8Array(16);
        for (let off = 0; off < data.length; off += 16) {
            for (let i = 0; i < 16; i++) block[i] = data[off + i] ^ prev[i];
            const enc = aes128EncryptBlock(block, rk);
            out.set(enc, off);
            prev = enc;
        }
        return out;
    }

    function aes128CbcDecryptNoPadding(key, iv, data) {
        if (data.length % 16 !== 0) {
            throw new Error('AES-CBC ciphertext length must be a multiple of 16 bytes');
        }
        const rk = aes128ExpandKey(key);
        const out = new Uint8Array(data.length);
        let prev = new Uint8Array(iv);
        for (let off = 0; off < data.length; off += 16) {
            const cipherBlock = data.subarray(off, off + 16);
            const dec = aes128DecryptBlock(cipherBlock, rk);
            for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
            prev = cipherBlock;
        }
        return out;
    }

    // ==========================================
    // PURE-JS SECP256K1 (BigInt ECDH + RFC 6979 DER ECDSA)
    // ==========================================
    const SECP_P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
    const SECP_N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
    const SECP_HALF_N = SECP_N >> 1n;
    const SECP_GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
    const SECP_GY = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;

    function mod(a, m = SECP_P) {
        const r = a % m;
        return r >= 0n ? r : r + m;
    }

    function modPow(base, exp, m) {
        let res = 1n;
        let b = mod(base, m);
        let e = exp;
        while (e > 0n) {
            if (e & 1n) res = (res * b) % m;
            b = (b * b) % m;
            e >>= 1n;
        }
        return res;
    }

    function modInv(a, m = SECP_P) {
        return modPow(a, m - 2n, m);
    }

    function bytesToBigInt(bytes) {
        let v = 0n;
        for (let i = 0; i < bytes.length; i++) {
            v = (v << 8n) | BigInt(bytes[i]);
        }
        return v;
    }

    function bigIntTo32Bytes(n) {
        const out = new Uint8Array(32);
        let v = n;
        for (let i = 31; i >= 0; i--) {
            out[i] = Number(v & 0xffn);
            v >>= 8n;
        }
        return out;
    }

    function jacDouble(p) {
        if (!p || p.z === 0n || p.y === 0n) return null;
        const { x, y, z } = p;
        const y2 = mod(y * y);
        const s = mod(4n * x * y2);
        const m = mod(3n * x * x); // a = 0 for secp256k1
        const x3 = mod(m * m - 2n * s);
        const y3 = mod(m * (s - x3) - 8n * y2 * y2);
        const z3 = mod(2n * y * z);
        return { x: x3, y: y3, z: z3 };
    }

    function jacAdd(p, q) {
        if (!p) return q;
        if (!q) return p;
        const z1z1 = mod(p.z * p.z);
        const z2z2 = mod(q.z * q.z);
        const u1 = mod(p.x * z2z2);
        const u2 = mod(q.x * z1z1);
        const s1 = mod(p.y * q.z * z2z2);
        const s2 = mod(q.y * p.z * z1z1);
        const h = mod(u2 - u1);
        const r = mod(s2 - s1);
        if (h === 0n) {
            if (r === 0n) return jacDouble(p);
            return null;
        }
        const hh = mod(h * h);
        const hhh = mod(h * hh);
        const v = mod(u1 * hh);
        const x3 = mod(r * r - hhh - 2n * v);
        const y3 = mod(r * (v - x3) - s1 * hhh);
        const z3 = mod(p.z * q.z * h);
        return { x: x3, y: y3, z: z3 };
    }

    function jacToAffine(p) {
        if (!p || p.z === 0n) throw new Error('Point at infinity');
        const zInv = modInv(p.z, SECP_P);
        const zInv2 = mod(zInv * zInv);
        const zInv3 = mod(zInv2 * zInv);
        return { x: mod(p.x * zInv2), y: mod(p.y * zInv3) };
    }

    function pointMultiply(scalar, affinePoint = { x: SECP_GX, y: SECP_GY }) {
        let k = mod(scalar, SECP_N);
        if (k === 0n) throw new Error('Invalid zero scalar');
        let result = null;
        let addend = { x: affinePoint.x, y: affinePoint.y, z: 1n };
        while (k > 0n) {
            if (k & 1n) result = jacAdd(result, addend);
            addend = jacDouble(addend);
            k >>= 1n;
        }
        return jacToAffine(result);
    }

    function encodePoint(pt, compressed = false) {
        const xBytes = bigIntTo32Bytes(pt.x);
        if (compressed) {
            const out = new Uint8Array(33);
            out[0] = (pt.y & 1n) === 0n ? 0x02 : 0x03;
            out.set(xBytes, 1);
            return out;
        }
        const out = new Uint8Array(65);
        out[0] = 0x04;
        out.set(xBytes, 1);
        out.set(bigIntTo32Bytes(pt.y), 33);
        return out;
    }

    function decodePoint(pubBytes) {
        const bytes = pubBytes instanceof Uint8Array ? pubBytes : hexToBytes(pubBytes);
        if (bytes.length === 65 && bytes[0] === 0x04) {
            return {
                x: bytesToBigInt(bytes.subarray(1, 33)),
                y: bytesToBigInt(bytes.subarray(33, 65))
            };
        }
        if (bytes.length === 33 && (bytes[0] === 0x02 || bytes[0] === 0x03)) {
            const x = bytesToBigInt(bytes.subarray(1, 33));
            const y2 = mod(mod(x * x) * x + 7n);
            let y = modPow(y2, (SECP_P + 1n) >> 2n, SECP_P);
            const isOdd = (y & 1n) === 1n;
            const wantOdd = bytes[0] === 0x03;
            if (isOdd !== wantOdd) y = SECP_P - y;
            return { x, y };
        }
        throw new Error(`Invalid secp256k1 public key format (len=${bytes.length})`);
    }

    function secpRandomPrivateKey() {
        while (true) {
            const k = randomBytes(32);
            const v = bytesToBigInt(k);
            if (v >= 1n && v < SECP_N) return k;
        }
    }

    function secpGetPublicKey(privBytes, compressed = false) {
        const d = bytesToBigInt(privBytes);
        return encodePoint(pointMultiply(d), compressed);
    }

    function secpGetSharedSecret(privBytes, pubBytes, compressed = true) {
        const d = bytesToBigInt(privBytes);
        const pt = decodePoint(pubBytes);
        return encodePoint(pointMultiply(d, pt), compressed);
    }

    function derEncodeInt(n) {
        const full = bigIntTo32Bytes(n);
        let start = 0;
        while (start < 31 && full[start] === 0) start++;
        const trimmed = full.subarray(start);
        if (trimmed[0] & 0x80) {
            const out = new Uint8Array(trimmed.length + 1);
            out[0] = 0x00;
            out.set(trimmed, 1);
            return out;
        }
        return trimmed;
    }

    function secpSignDerCanonical(msgHash32, privBytes) {
        const h1 = msgHash32 instanceof Uint8Array ? msgHash32 : hexToBytes(msgHash32);
        const xBytes = privBytes instanceof Uint8Array ? privBytes : hexToBytes(privBytes);
        const d = bytesToBigInt(xBytes);
        const z = bytesToBigInt(h1) % SECP_N;

        // RFC 6979 deterministic nonce generation with HMAC-SHA256
        let V = new Uint8Array(32).fill(0x01);
        let K = new Uint8Array(32).fill(0x00);
        const h1Mod = bigIntTo32Bytes(z);

        K = hmacSha256(K, V, new Uint8Array([0x00]), xBytes, h1Mod);
        V = hmacSha256(K, V);
        K = hmacSha256(K, V, new Uint8Array([0x01]), xBytes, h1Mod);
        V = hmacSha256(K, V);

        while (true) {
            V = hmacSha256(K, V);
            const k = bytesToBigInt(V);
            if (k >= 1n && k < SECP_N) {
                const R = pointMultiply(k);
                const r = R.x % SECP_N;
                if (r !== 0n) {
                    let s = mod(modInv(k, SECP_N) * mod(z + r * d, SECP_N), SECP_N);
                    if (s !== 0n) {
                        if (s > SECP_HALF_N) s = SECP_N - s; // canonical low-S
                        const rDer = derEncodeInt(r);
                        const sDer = derEncodeInt(s);
                        const bodyLen = 2 + rDer.length + 2 + sDer.length;
                        const der = new Uint8Array(2 + bodyLen);
                        let p = 0;
                        der[p++] = 0x30;
                        der[p++] = bodyLen;
                        der[p++] = 0x02;
                        der[p++] = rDer.length;
                        der.set(rDer, p); p += rDer.length;
                        der[p++] = 0x02;
                        der[p++] = sDer.length;
                        der.set(sDer, p);
                        return der;
                    }
                }
            }
            K = hmacSha256(K, V, new Uint8Array([0x00]));
            V = hmacSha256(K, V);
        }
    }

    // ==========================================
    // BIP-32 PATH & PUBLIC KEY HELPERS
    // ==========================================
    function parseBip32Path(path) {
        const clean = String(path || '').trim().replace(/^m\//i, '');
        const parts = clean.split('/').filter(Boolean);
        return parts.map(part => {
            const hardened = part.endsWith("'") || part.endsWith('h') || part.endsWith('H');
            const num = parseInt(hardened ? part.slice(0, -1) : part, 10);
            if (!Number.isInteger(num) || num < 0) {
                throw new Error(`Invalid BIP-32 path segment: ${part}`);
            }
            return hardened ? ((num | 0x80000000) >>> 0) : (num >>> 0);
        });
    }

    function encodeBip32PathWithLength(path) {
        const indices = parseBip32Path(path);
        const out = new Uint8Array(1 + indices.length * 4);
        out[0] = indices.length;
        const view = new DataView(out.buffer);
        for (let i = 0; i < indices.length; i++) {
            view.setUint32(1 + i * 4, indices[i], false); // big-endian
        }
        return out;
    }

    function compressPublicKeyHex(pubKeyHex) {
        const clean = String(pubKeyHex || '').replace(/^0x/i, '').toLowerCase();
        if (clean.startsWith('04') && clean.length === 130) {
            const x = clean.slice(2, 66);
            const yLastByte = parseInt(clean.slice(-2), 16);
            return ((yLastByte & 1) === 0 ? '02' : '03') + x;
        }
        if ((clean.startsWith('02') || clean.startsWith('03')) && clean.length === 66) {
            return clean;
        }
        throw new Error(`Unexpected public key format (len=${clean.length})`);
    }

    function isQiScopedAddressHex(addr) {
        const clean = String(addr || '').trim().replace(/^0x/i, '');
        if (!/^[0-9a-fA-F]{40}$/.test(clean)) return false;
        const b0 = parseInt(clean.slice(0, 2), 16);
        const b1 = parseInt(clean.slice(2, 4), 16);
        return b0 === 0x00 && (b1 & 0x80) !== 0;
    }

    function parseQuaiProtoResponseSig(response, chainId = QUAI_CHAIN_ID) {
        if (!response || response.length < 65) {
            throw new Error(`Assinatura inválida da Ledger (len=${response ? response.length : 0})`);
        }
        const vRaw = response[0];
        const r = '0x' + bytesToHex(response.subarray(1, 33));
        const s = '0x' + bytesToHex(response.subarray(33, 65));

        const eip155Base = Number(chainId) * 2 + 35;
        let yParity;
        if (vRaw === eip155Base || vRaw === eip155Base + 1) {
            yParity = vRaw - eip155Base;
        } else if (vRaw === 0 || vRaw === 1) {
            yParity = vRaw;
        } else if (vRaw === 27 || vRaw === 28) {
            yParity = vRaw - 27;
        } else {
            yParity = (vRaw - eip155Base) & 1;
        }
        return { v: vRaw, yParity, r, s };
    }

    // ==========================================
    // LEDGER HID 64-BYTE FRAMING
    // ==========================================
    function wrapHidApduFrames(apdu, channel = LEDGER_HID_CHANNEL) {
        const frames = [];
        let offset = 0;
        let seq = 0;

        // First frame: [channel(2)][tag=0x05][seq=0(2)][apduLen(2)][data(<=57)]
        const first = new Uint8Array(64);
        first[0] = (channel >> 8) & 0xff;
        first[1] = channel & 0xff;
        first[2] = LEDGER_HID_TAG_APDU;
        first[3] = 0x00;
        first[4] = 0x00;
        first[5] = (apdu.length >> 8) & 0xff;
        first[6] = apdu.length & 0xff;
        const firstLen = Math.min(apdu.length, 57);
        first.set(apdu.subarray(0, firstLen), 7);
        frames.push(first);
        offset += firstLen;
        seq++;

        // Continuation frames: [channel(2)][tag=0x05][seq(2)][data(<=59)]
        while (offset < apdu.length) {
            const frame = new Uint8Array(64);
            frame[0] = (channel >> 8) & 0xff;
            frame[1] = channel & 0xff;
            frame[2] = LEDGER_HID_TAG_APDU;
            frame[3] = (seq >> 8) & 0xff;
            frame[4] = seq & 0xff;
            const len = Math.min(apdu.length - offset, 59);
            frame.set(apdu.subarray(offset, offset + len), 5);
            frames.push(frame);
            offset += len;
            seq++;
        }

        return frames;
    }

    function unwrapHidApduFrames(frames) {
        if (!frames || frames.length === 0) {
            throw new Error('No HID frames to unwrap');
        }
        const totalLength = (frames[0][5] << 8) | frames[0][6];
        const result = new Uint8Array(totalLength);
        let offset = 0;

        const firstLen = Math.min(totalLength, 57);
        result.set(frames[0].subarray(7, 7 + firstLen), 0);
        offset += firstLen;

        for (let i = 1; i < frames.length && offset < totalLength; i++) {
            const len = Math.min(totalLength - offset, 59);
            result.set(frames[i].subarray(5, 5 + len), offset);
            offset += len;
        }
        return result;
    }

    // ==========================================
    // LEDGER STATUS ERROR
    // ==========================================
    class LedgerStatusError extends Error {
        constructor(statusCode, message) {
            const hex = '0x' + Number(statusCode).toString(16).padStart(4, '0');
            super(message || `Ledger error (${hex})`);
            this.name = 'LedgerStatusError';
            this.statusCode = statusCode;
            this.statusHex = hex;
        }
    }

    function mapStatusCodeToMessage(sw) {
        switch (sw) {
            case 0x5515:
            case 0x6983:
                return 'LEDGER_LOCKED: Desbloqueie sua Ledger com o PIN / Unlock your Ledger device with PIN.';
            case 0x6985:
                return 'USER_REJECTED: Ação recusada nos botões da Ledger / Action rejected on Ledger device.';
            case 0x6a82:
            case 0x6807:
                return 'APP_NOT_FOUND (0x6807): Aplicativo não encontrado na Ledger. Instale-o via SCP (Passo 2) ou abra o aplicativo manualmente na tela da Ledger (confirmando "Open application").';
            case 0x6a80:
                return 'INVALID_DATA (0x6a80): Dados rejeitados pela Ledger. Se for contrato/calldata, ative Blind Signing no app Quai; se for conversão QUAI → Qi, o app oficial "Quai" (v1.19.0-dev) rejeita endereços Qi (0x0080..0x00ff) — atualize o app "Quai Qi" para v1.1.0+.';
            case 0x6e00:
                return 'WRONG_APP: Abra o aplicativo Quai na sua Ledger / Wrong app open on Ledger — open the Quai app.';
            case 0x6d00:
                return 'UNSUPPORTED_INS: Instrução não suportada pelo app aberto na Ledger.';
            case 0x6982:
                return 'SECURITY_ERROR: Condição de segurança não satisfeita na Ledger.';
            case 0x6700:
                return 'WRONG_LENGTH: Tamanho de comando APDU inválido.';
            case 0x6603:
                return 'SCP_REJECTED (0x6603): Certificado efêmero rejeitado pela Ledger (verifique se está no Dashboard, sem Custom CA conflitante, e confirme "Allow unsafe manager" — NÃO "Deny").';
            case 0x69d5:
                return 'SIDELOAD_BLOCKED (0x69d5): Este dispositivo bloqueia canais SCP customizados (ex.: Nano X).';
            case 0x511f:
                return 'API_LEVEL_MISMATCH (0x511f): A versão do Ledger OS (firmware) não é compatível com o API_LEVEL com que este app foi compilado.';
            case 0x6a84:
            case 0x6a85:
                return 'NOT_ENOUGH_SPACE: Espaço insuficiente na memória da Ledger. Remova outro app antes de instalar.';
            default:
                return `Ledger status error 0x${sw.toString(16).padStart(4, '0')}`;
        }
    }

    // ==========================================
    // PARSE INSTALLED APPS RESPONSE
    // ==========================================
    function parseAppList(data) {
        const apps = [];
        if (!data || data.length === 0) return apps;

        let offset = 1; // byte 0 is version (0x01)
        while (offset < data.length) {
            const entrySize = data[offset];
            if (entrySize === 0 || offset + entrySize > data.length) break;
            if (entrySize < 71) {
                offset++;
                continue;
            }
            // 1(size) + 4(flags) + 32(code_hash) + 32(full_hash) = 69
            const nameOffset = offset + 69;
            if (nameOffset < data.length) {
                const nameLen = data[nameOffset];
                if (nameLen > 0 && nameLen < 50 && nameOffset + 1 + nameLen <= data.length) {
                    const name = utf8Decode(data.subarray(nameOffset + 1, nameOffset + 1 + nameLen));
                    if (/^[\x20-\x7E]+$/.test(name)) {
                        apps.push(name);
                    }
                }
            }
            offset += entrySize;
        }
        return apps;
    }

    // ==========================================
    // WEB-HID TRANSPORT
    // ==========================================
    class LedgerWebHIDTransport {
        constructor(device = null, onLog = null) {
            this.device = device;
            this.onLog = typeof onLog === 'function' ? onLog : () => {};
            this._queue = Promise.resolve();
        }

        static isSupported() {
            return typeof navigator !== 'undefined' && Boolean(navigator.hid);
        }

        static async requestDevice() {
            if (!LedgerWebHIDTransport.isSupported()) {
                throw new Error('WebHID não suportado neste navegador. Use Chrome, Edge ou Brave.');
            }
            const devices = await navigator.hid.requestDevice({
                filters: [{ vendorId: LEDGER_VENDOR_ID }]
            });
            if (!devices || devices.length === 0) {
                throw new Error('Nenhuma Ledger selecionada.');
            }
            return devices[0];
        }

        static async getPermittedLedgerDevice() {
            if (!LedgerWebHIDTransport.isSupported()) return null;
            const devices = await navigator.hid.getDevices();
            return devices.find(d => d.vendorId === LEDGER_VENDOR_ID) || null;
        }

        async open() {
            if (!this.device) {
                const existing = await LedgerWebHIDTransport.getPermittedLedgerDevice();
                this.device = existing || await LedgerWebHIDTransport.requestDevice();
            }
            if (this.device.opened) {
                try {
                    await this.device.close();
                    await sleep(120);
                } catch (_) {}
            }
            await this.device.open();
            // Drain any stale HID input reports
            const drain = () => {};
            this.device.addEventListener('inputreport', drain);
            await sleep(180);
            this.device.removeEventListener('inputreport', drain);
            this.onLog(`WebHID connected: ${this.device.productName || 'Ledger'} (PID 0x${(this.device.productId || 0).toString(16)})`);
            return this.device;
        }

        async close() {
            if (this.device) {
                try {
                    if (this.device.opened) await this.device.close();
                } catch (_) {}
            }
        }

        isOpen() {
            return Boolean(this.device && this.device.opened);
        }

        getDeviceInfo() {
            if (!this.device) return null;
            const detected = detectLedgerModel(this.device.productId, this.device.productName);
            return {
                vendorId: this.device.vendorId,
                productId: this.device.productId,
                productName: this.device.productName || detected.model,
                model: detected.model,
                apduFile: detected.apduFile,
                qiApduFile: detected.qiApduFile || null,
                supportsSideload: detected.supportsSideload
            };
        }

        async exchange(apdu, timeoutMs = 30000) {
            const run = async () => {
                if (!this.device || !this.device.opened) {
                    throw new Error('Ledger WebHID transport is not open');
                }
                return new Promise((resolve, reject) => {
                    const frames = [];
                    let expectedLength = null;
                    let settled = false;

                    const cleanup = () => {
                        clearTimeout(timer);
                        try {
                            this.device && this.device.removeEventListener('inputreport', handleInput);
                        } catch (_) {}
                    };

                    const timer = setTimeout(() => {
                        if (settled) return;
                        settled = true;
                        cleanup();
                        reject(new Error(`Ledger response timeout (${Math.round(timeoutMs / 1000)}s)`));
                    }, timeoutMs);

                    const handleInput = (event) => {
                        if (settled) return;
                        const frame = new Uint8Array(event.data.buffer, event.data.byteOffset || 0, event.data.byteLength);
                        // Verify channel and tag
                        if (frame.length < 7) return;
                        const ch = (frame[0] << 8) | frame[1];
                        if (ch !== LEDGER_HID_CHANNEL || frame[2] !== LEDGER_HID_TAG_APDU) return;

                        frames.push(new Uint8Array(frame));
                        if (frames.length === 1) {
                            expectedLength = (frame[5] << 8) | frame[6];
                        }
                        if (expectedLength === null) return;

                        let received = 0;
                        for (let i = 0; i < frames.length; i++) {
                            received += i === 0
                                ? Math.min(expectedLength, 57)
                                : Math.min(expectedLength - received, 59);
                        }

                        if (received >= expectedLength) {
                            settled = true;
                            cleanup();
                            resolve(unwrapHidApduFrames(frames));
                        }
                    };

                    this.device.addEventListener('inputreport', handleInput);

                    const outFrames = wrapHidApduFrames(apdu, LEDGER_HID_CHANNEL);
                    (async () => {
                        for (const f of outFrames) {
                            await this.device.sendReport(0, f);
                        }
                    })().catch(err => {
                        if (settled) return;
                        settled = true;
                        cleanup();
                        reject(err);
                    });
                });
            };

            const next = this._queue.then(run, run);
            this._queue = next.catch(() => {});
            return next;
        }

        async send(cla, ins, p1, p2, data = new Uint8Array(0), timeoutMs = 30000) {
            const payload = data instanceof Uint8Array ? data : hexToBytes(data);
            const apdu = new Uint8Array(5 + payload.length);
            apdu[0] = cla & 0xff;
            apdu[1] = ins & 0xff;
            apdu[2] = p1 & 0xff;
            apdu[3] = p2 & 0xff;
            apdu[4] = payload.length & 0xff;
            if (payload.length > 0) apdu.set(payload, 5);

            const res = await this.exchange(apdu, timeoutMs);
            if (!res || res.length < 2) {
                throw new Error('Empty response from Ledger device');
            }
            const sw = (res[res.length - 2] << 8) | res[res.length - 1];
            if (sw !== 0x9000) {
                throw new LedgerStatusError(sw, mapStatusCodeToMessage(sw));
            }
            return res.subarray(0, res.length - 2);
        }
    }

    // ==========================================
    // LEDGER SECURE CHANNEL PROTOCOL (JS SCP v2/v3)
    // ==========================================
    class LedgerSecureChannel {
        constructor(onLog = null) {
            this.onLog = typeof onLog === 'function' ? onLog : () => {};
            this.scpVersion = 3;
            this.encKey = null;
            this.macKey = null;
            this.encIv = new Uint8Array(16);
            this.macIv = new Uint8Array(16);
            this.secure = false;
        }

        deriveKey(ecdhSecret, keyIndex) {
            let retry = 0;
            while (retry <= 255) {
                const input = new Uint8Array(5 + ecdhSecret.length);
                const dv = new DataView(input.buffer);
                dv.setUint32(0, keyIndex, false);
                input[4] = retry;
                input.set(ecdhSecret, 5);

                const hash = sha256(input);
                if (bytesToBigInt(hash) < SECP_N) {
                    const pubKey = secpGetPublicKey(hash, false); // uncompressed 65B
                    return sha256(pubKey);
                }
                retry++;
            }
            throw new Error('Failed to derive SCP key');
        }

        async initialize(transport, targetId, rootPrivateKey = null) {
            if ((targetId & 0x0f) < 2) {
                throw new Error(`Target ID 0x${targetId.toString(16)} does not support SCP v2/v3`);
            }

            const rootPriv = rootPrivateKey || secpRandomPrivateKey();
            const testMasterPublic = secpGetPublicKey(rootPriv, false);

            // Step 1: Identify target ID (E0 04 00 00 04 <targetId>)
            const targetIdBytes = new Uint8Array(4);
            new DataView(targetIdBytes.buffer).setUint32(0, targetId >>> 0, false);
            const idRes = await transport.exchange(new Uint8Array([0xe0, 0x04, 0x00, 0x00, 0x04, ...targetIdBytes]), 20000);
            const idSw = (idRes[idRes.length - 2] << 8) | idRes[idRes.length - 1];
            if (idSw !== 0x9000) {
                throw new LedgerStatusError(idSw, `Target ID identify failed (${mapStatusCodeToMessage(idSw)})`);
            }

            // Step 2: Initialize authentication with 8-byte host nonce (E0 50 00 00 08 <nonce>)
            const hostNonce = randomBytes(8);
            const authInfo = await transport.exchange(new Uint8Array([0xe0, 0x50, 0x00, 0x00, 0x08, ...hostNonce]), 20000);
            const authSw = (authInfo[authInfo.length - 2] << 8) | authInfo[authInfo.length - 1];
            this.onLog(`SCP E050 len=${authInfo.length} sw=0x${authSw.toString(16).padStart(4, '0')} data=${bytesToHex(authInfo.subarray(0, Math.max(0, authInfo.length - 2)))}`);
            if (authSw !== 0x9000 || authInfo.length < 14) {
                throw new LedgerStatusError(authSw, `SCP init auth failed (${mapStatusCodeToMessage(authSw)})`);
            }
            const deviceNonce = authInfo.subarray(4, 12);

            // Step 3: Send self-signed master certificate (E0 51 00 00)
            // NOTE: On Ledger Nano S Plus / Flex / Stax this may prompt "Allow unsafe manager?" on screen!
            const sig1Der = secpSignDerCanonical(sha256(concatBytes([new Uint8Array([0x01]), testMasterPublic])), rootPriv);
            const masterCert = concatBytes([
                new Uint8Array([testMasterPublic.length]),
                testMasterPublic,
                new Uint8Array([sig1Der.length]),
                sig1Der
            ]);
            this.onLog(`Enviando certificado Master SCP (len=${masterCert.length}) — confirme "Allow unsafe manager" na tela da Ledger se aparecer...`);
            const cert1Res = await transport.exchange(
                concatBytes([new Uint8Array([0xe0, 0x51, 0x00, 0x00, masterCert.length]), masterCert]),
                60000
            );
            const cert1Sw = (cert1Res[cert1Res.length - 2] << 8) | cert1Res[cert1Res.length - 1];
            this.onLog(`SCP Master cert (E051 00) sw=0x${cert1Sw.toString(16).padStart(4, '0')}`);
            if (cert1Sw !== 0x9000) {
                throw new LedgerStatusError(cert1Sw, `SCP Master cert rejected: ${mapStatusCodeToMessage(cert1Sw)}`);
            }

            // Step 4: Send ephemeral certificate (E0 51 80 00)
            const ephemeralPrivate = secpRandomPrivateKey();
            const ephemeralPublic = secpGetPublicKey(ephemeralPrivate, false);
            const sig2Der = secpSignDerCanonical(
                sha256(concatBytes([new Uint8Array([0x11]), hostNonce, deviceNonce, ephemeralPublic])),
                rootPriv
            );
            const ephCert = concatBytes([
                new Uint8Array([ephemeralPublic.length]),
                ephemeralPublic,
                new Uint8Array([sig2Der.length]),
                sig2Der
            ]);
            this.onLog(`Enviando certificado Efêmero SCP (E051 80, len=${ephCert.length})...`);
            const ephRes = await transport.exchange(
                concatBytes([new Uint8Array([0xe0, 0x51, 0x80, 0x00, ephCert.length]), ephCert]),
                60000
            );
            const ephSw = (ephRes[ephRes.length - 2] << 8) | ephRes[ephRes.length - 1];
            this.onLog(`SCP Ephemeral cert (E051 80) sw=0x${ephSw.toString(16).padStart(4, '0')}`);
            if (ephSw !== 0x9000) {
                throw new LedgerStatusError(ephSw, `SCP Ephemeral cert rejected: ${mapStatusCodeToMessage(ephSw)}`);
            }

            // Step 5: Retrieve device certificate(s) (E0 52 00 00 / E0 52 80 00)
            let lastDevicePublicKey = testMasterPublic;

            const devCert1 = await transport.exchange(new Uint8Array([0xe0, 0x52, 0x00, 0x00, 0x00]), 20000);
            if (devCert1.length > 2) {
                const sw = (devCert1[devCert1.length - 2] << 8) | devCert1[devCert1.length - 1];
                if (sw === 0x9000) {
                    const certData = devCert1.subarray(0, -2);
                    let offset = 0;
                    if (certData[0] === 0x07) {
                        offset = 8;
                    } else {
                        offset++; // totalLen
                        if (offset < certData.length) {
                            const headerLen = certData[offset++];
                            offset += headerLen;
                        }
                    }
                    if (offset < certData.length) {
                        const keyLen = certData[offset++];
                        if (keyLen === 0x41 && offset + keyLen <= certData.length) {
                            const candidate = certData.subarray(offset, offset + keyLen);
                            if (candidate[0] === 0x04) lastDevicePublicKey = new Uint8Array(candidate);
                        }
                    }
                }
            }

            try {
                const devCert2 = await transport.exchange(new Uint8Array([0xe0, 0x52, 0x80, 0x00, 0x00]), 20000);
                if (devCert2.length > 2) {
                    const sw = (devCert2[devCert2.length - 2] << 8) | devCert2[devCert2.length - 1];
                    if (sw === 0x9000) {
                        const certData = devCert2.subarray(0, -2);
                        let offset = certData[0] === 0x00 ? 1 : 0;
                        if (offset < certData.length) {
                            const keyLen = certData[offset++];
                            if (keyLen === 0x41 && offset + keyLen <= certData.length) {
                                const candidate = certData.subarray(offset, offset + keyLen);
                                if (candidate[0] === 0x04) lastDevicePublicKey = new Uint8Array(candidate);
                            }
                        }
                    }
                }
            } catch (_) {
                // Optional second certificate
            }

            // Step 6: Commit ECDH channel (E0 53 00 00 00) — may also trigger confirmation on some firmwares
            const commitRes = await transport.exchange(new Uint8Array([0xe0, 0x53, 0x00, 0x00, 0x00]), 60000);
            const commitSw = (commitRes[commitRes.length - 2] << 8) | commitRes[commitRes.length - 1];
            if (commitSw !== 0x9000) {
                throw new LedgerStatusError(commitSw, `SCP commit failed: ${mapStatusCodeToMessage(commitSw)}`);
            }

            // Step 7: Compute ECDH shared secret and derive AES-128 enc & mac keys
            const sharedPoint = secpGetSharedSecret(ephemeralPrivate, lastDevicePublicKey, true); // 33B compressed
            const ecdhSecret = sha256(sharedPoint);

            if ((targetId & 0x0f) >= 0x03) {
                this.encKey = this.deriveKey(ecdhSecret, 0).subarray(0, 16);
                this.macKey = this.deriveKey(ecdhSecret, 1).subarray(0, 16);
                this.encIv = new Uint8Array(16);
                this.macIv = new Uint8Array(16);
                this.scpVersion = 3;
                this.secure = true;
            } else {
                this.encKey = ecdhSecret.subarray(0, 16);
                this.macKey = ecdhSecret.subarray(0, 16);
                this.encIv = new Uint8Array(16);
                this.macIv = new Uint8Array(16);
                this.scpVersion = 2;
                this.secure = true;
            }

            this.onLog(`Canal seguro SCP v${this.scpVersion} estabelecido com sucesso!`);
            return true;
        }

        wrap(data) {
            if (!this.secure || !data || data.length === 0) return data;

            // Pad with 0x80 followed by zeros to 16-byte boundary
            const paddedLen = Math.ceil((data.length + 1) / 16) * 16;
            const padded = new Uint8Array(paddedLen);
            padded.set(data, 0);
            padded[data.length] = 0x80;

            const encrypted = aes128CbcEncryptNoPadding(this.encKey, this.encIv, padded);
            this.encIv = new Uint8Array(encrypted.subarray(encrypted.length - 16));

            if (this.scpVersion === 3) {
                const macBlocks = aes128CbcEncryptNoPadding(this.macKey, this.macIv, encrypted);
                this.macIv = new Uint8Array(macBlocks.subarray(macBlocks.length - 16));
                const out = new Uint8Array(encrypted.length + SCP_MAC_LENGTH);
                out.set(encrypted, 0);
                out.set(this.macIv.subarray(16 - SCP_MAC_LENGTH), encrypted.length);
                return out;
            }
            return encrypted;
        }

        unwrap(data) {
            if (!this.secure || !data || data.length === 0 || data.length === 2) return data;

            let encrypted = data;
            if (this.scpVersion === 3) {
                if (data.length < 16 + SCP_MAC_LENGTH) {
                    throw new Error('SCP v3 response too short');
                }
                encrypted = data.subarray(0, data.length - SCP_MAC_LENGTH);
                const receivedMac = data.subarray(data.length - SCP_MAC_LENGTH);
                const macBlocks = aes128CbcEncryptNoPadding(this.macKey, this.macIv, encrypted);
                this.macIv = new Uint8Array(macBlocks.subarray(macBlocks.length - 16));
                const expectedMac = this.macIv.subarray(16 - SCP_MAC_LENGTH);
                for (let i = 0; i < SCP_MAC_LENGTH; i++) {
                    if (expectedMac[i] !== receivedMac[i]) {
                        throw new Error('Invalid SCP MAC');
                    }
                }
            }

            const nextIv = new Uint8Array(encrypted.subarray(encrypted.length - 16));
            const decrypted = aes128CbcDecryptNoPadding(this.encKey, this.encIv, encrypted);
            this.encIv = nextIv;

            let idx = decrypted.length - 1;
            while (idx >= 0 && decrypted[idx] === 0x00) idx--;
            if (idx < 0 || decrypted[idx] !== 0x80) {
                throw new Error('Invalid SCP padding');
            }
            return decrypted.subarray(0, idx);
        }
    }

    // ==========================================
    // HIGH-LEVEL LEDGER QUAI SESSION
    // ==========================================
    class LedgerQuaiSession {
        constructor(transport, onLog = null) {
            this.transport = transport;
            this.onLog = typeof onLog === 'function' ? onLog : () => {};
            this.scp = null;
            this.targetId = null;
        }

        async connect() {
            await this.transport.open();
            return this.transport.getDeviceInfo();
        }

        async disconnect() {
            this.scp = null;
            await this.transport.close();
        }

        async getVersion() {
            const res = await this.transport.exchange(new Uint8Array([0xe0, 0x01, 0x00, 0x00, 0x00]), 15000);
            const sw = (res[res.length - 2] << 8) | res[res.length - 1];
            if (sw !== 0x9000 || res.length < 6) {
                throw new LedgerStatusError(sw, mapStatusCodeToMessage(sw));
            }
            const targetId = ((res[0] << 24) | (res[1] << 16) | (res[2] << 8) | res[3]) >>> 0;
            this.targetId = targetId;
            return { targetId, rawHex: bytesToHex(res.subarray(0, -2)) };
        }

        async getCurrentApp() {
            try {
                const data = await this.transport.send(0xb0, 0x01, 0x00, 0x00, new Uint8Array(0), 10000);
                let i = 0;
                const format = data[i++];
                if (format !== 1) return null;
                const nameLen = data[i++];
                const name = utf8Decode(data.subarray(i, i + nameLen));
                i += nameLen;
                const verLen = data[i++];
                const version = utf8Decode(data.subarray(i, i + verLen));
                return { name, version };
            } catch (err) {
                if (err instanceof LedgerStatusError && (err.statusCode === 0x6e00 || err.statusCode === 0x6d00 || err.statusCode === 0x6a82)) {
                    return null;
                }
                throw err;
            }
        }

        async closeCurrentApp() {
            try {
                await this.transport.exchange(new Uint8Array([0xb0, 0xa7, 0x00, 0x00, 0x00]), 10000);
                await sleep(1200);
            } catch (_) {
                // Already on dashboard
            }
        }

        async openQuaiApp() {
            const current = await this.getCurrentApp();
            if (current && current.name === QUAI_APP_NAME) {
                this.onLog(`App ${QUAI_APP_NAME} v${current.version} já está aberto.`);
                return current;
            }
            if (current && current.name && current.name !== 'BOLOS') {
                this.onLog(`Fechando app ${current.name}...`);
                await this.closeCurrentApp();
            }

            this.onLog('Abrindo aplicativo Quai na Ledger — confirme na tela se solicitado...');
            const nameBytes = utf8Encode(QUAI_APP_NAME);
            try {
                await this.transport.send(0xe0, 0xd8, 0x00, 0x00, nameBytes, 30000);
            } catch (err) {
                if (err instanceof LedgerStatusError && err.statusCode === 0x6e00) {
                    // Sometimes app is already open
                } else {
                    throw err;
                }
            }
            await sleep(1400);
            return await this.getCurrentApp();
        }

        async initializeSCP() {
            // Must be on Dashboard (BOLOS) to establish SCP
            const current = await this.getCurrentApp();
            if (current && current.name && current.name !== 'BOLOS') {
                this.onLog(`Saindo do app ${current.name} para o Dashboard da Ledger...`);
                await this.closeCurrentApp();
            }
            const ver = await this.getVersion();
            this.onLog(`Dashboard Target ID: 0x${ver.targetId.toString(16)} (raw=${ver.rawHex})`);

            const scp = new LedgerSecureChannel(this.onLog);
            await scp.initialize(this.transport, ver.targetId);
            this.scp = scp;
            return { targetId: ver.targetId, scpVersion: scp.scpVersion };
        }

        async exchangeSCP(apduBytes, timeoutMs = 60000) {
            if (!this.scp || !this.scp.secure) {
                throw new Error('SCP não inicializado. Conecte no Dashboard da Ledger primeiro.');
            }
            const apdu = apduBytes instanceof Uint8Array ? apduBytes : hexToBytes(apduBytes);
            const data = apdu.subarray(5);
            const wrapped = this.scp.wrap(data);
            const finalApdu = new Uint8Array(5 + wrapped.length);
            finalApdu[0] = apdu[0];
            finalApdu[1] = apdu[1];
            finalApdu[2] = apdu[2];
            finalApdu[3] = apdu[3];
            finalApdu[4] = wrapped.length;
            if (wrapped.length > 0) finalApdu.set(wrapped, 5);

            let res = await this.transport.exchange(finalApdu, timeoutMs);
            if (!res || res.length < 2) {
                throw new Error('Empty SCP response from Ledger');
            }
            const sw = (res[res.length - 2] << 8) | res[res.length - 1];
            const encData = res.subarray(0, res.length - 2);
            const plainData = (wrapped.length > 0 && encData.length > 0) ? this.scp.unwrap(encData) : encData;
            return { sw, data: plainData };
        }

        async listInstalledApps() {
            let chunks = [];
            let first = true;
            while (true) {
                const cmd = first ? new Uint8Array([0xe0, 0x00, 0x00, 0x00, 0x01, 0x0e]) : new Uint8Array([0xe0, 0x00, 0x00, 0x00, 0x01, 0x0f]);
                const { sw, data } = await this.exchangeSCP(cmd, 30000);
                if (sw !== 0x9000) break;
                if (!data || data.length === 0) break;
                chunks.push(data);
                first = false;
            }
            return parseAppList(concatBytes(chunks));
        }

        async deleteApp(appName) {
            const nameBytes = utf8Encode(appName);
            const payload = concatBytes([new Uint8Array([0x0c, nameBytes.length]), nameBytes]);
            const apdu = concatBytes([new Uint8Array([0xe0, 0x00, 0x00, 0x00, payload.length]), payload]);
            const { sw } = await this.exchangeSCP(apdu, 60000);
            if (sw !== 0x9000) {
                throw new LedgerStatusError(sw, `Erro ao remover ${appName}: ${mapStatusCodeToMessage(sw)}`);
            }
            return true;
        }

        async installQuaiAppFromApduText(apduScriptText, onProgress = null, appLabel = 'Quai') {
            const commands = String(apduScriptText || '')
                .split(/\r?\n/)
                .map(l => l.trim().replace(/\s+/g, ''))
                .filter(l => l.length >= 10 && !l.startsWith('#') && /^[0-9a-fA-F]+$/.test(l));

            if (commands.length === 0) {
                throw new Error(`Arquivo .apdu do app ${appLabel} vazio ou inválido.`);
            }

            this.onLog(`Instalando app ${appLabel} (${commands.length} pacotes APDU via SCP)... Confirme na tela da Ledger quando aparecer "Install app ${appLabel}"!`);
            for (let i = 0; i < commands.length; i++) {
                const { sw } = await this.exchangeSCP(hexToBytes(commands[i]), 90000);
                if (sw === 0x6985) {
                    throw new LedgerStatusError(sw, `Instalação do app ${appLabel} cancelada nos botões da Ledger.`);
                }
                // Command 0 is delete-existing-app which may return 0x6a80/0x6984/0x6a82 if app isn't installed yet
                if (i === 0) {
                    if (sw !== 0x9000) {
                        this.onLog(`Passo 1 (limpeza prévia de "${appLabel}"): SW=0x${sw.toString(16).padStart(4, '0')} (ok se ainda não instalado)`);
                    }
                } else if (sw !== 0x9000) {
                    throw new LedgerStatusError(
                        sw,
                        `Falha ao instalar "${appLabel}" (passo ${i + 1}/${commands.length}): ${mapStatusCodeToMessage(sw)}`
                    );
                }
                if (typeof onProgress === 'function') {
                    onProgress(i + 1, commands.length);
                }
            }
            this.onLog(`App ${appLabel} instalado com sucesso na Ledger!`);
            return { totalCommands: commands.length };
        }

        /**
         * Reads the account-level public key + chain code for m/44'/994'/<accountIndex>'
         * from the Quai app on Ledger (APDU: E0 02 00 01).
         */
        async getQuaiAccountPublicKey(accountIndex = 0) {
            await this.openQuaiApp();
            const accountPath = `44'/994'/${accountIndex}'`;
            const pathData = encodeBip32PathWithLength(accountPath);

            // E0 02 00 01: P1=00 (no display), P2=01 (return chain code)
            const res = await this.transport.send(0xe0, 0x02, 0x00, 0x01, pathData, 30000);
            if (!res || res.length < 36) {
                throw new Error('Resposta inválida do app Quai ao ler chave pública.');
            }

            const pubKeyLen = res[0];
            const pubKeyBytes = res.subarray(1, 1 + pubKeyLen);
            const addrLen = res[1 + pubKeyLen];
            const chainCodeStart = 2 + pubKeyLen + addrLen;
            if (res.length < chainCodeStart + 32) {
                throw new Error('Chain code não retornado pelo app Quai da Ledger.');
            }
            const chainCodeBytes = res.subarray(chainCodeStart, chainCodeStart + 32);

            const uncompressedHex = bytesToHex(pubKeyBytes);
            const compressedHex = compressPublicKeyHex(uncompressedHex);
            const chainCodeHex = bytesToHex(chainCodeBytes);

            return {
                accountPath: `m/${accountPath}`,
                publicKeyHex: '0x' + compressedHex,
                chainCodeHex: '0x' + chainCodeHex
            };
        }

        /**
         * Displays the derived Quai Cyprus-1 address on the Ledger screen for physical verification (Chain ID 9).
         */
        async verifyAddressOnDevice(path, chainId = QUAI_CHAIN_ID) {
            await this.openQuaiApp();
            const pathData = encodeBip32PathWithLength(path);
            const chainIdBytes = new Uint8Array(8);
            let cid = BigInt(chainId);
            for (let i = 7; i >= 0; i--) {
                chainIdBytes[i] = Number(cid & 0xffn);
                cid >>= 8n;
            }
            const data = concatBytes([pathData, chainIdBytes]);
            this.onLog(`Verifique o endereço (${path}) na tela da Ledger e confirme nos botões...`);
            // E0 02 01 00: P1=01 (display), P2=00 (no chain code)
            await this.transport.send(0xe0, 0x02, 0x01, 0x00, data, 60000);
            return true;
        }

        async _sendProtoChunks(ins, useLastP2Flag, path, rawTxHex, logLabel) {
            const pathData = encodeBip32PathWithLength(path);
            const rawTxBytes = rawTxHex instanceof Uint8Array ? rawTxHex : hexToBytes(rawTxHex);
            const fullPayload = concatBytes([pathData, rawTxBytes]);

            const maxChunk = 150;
            const chunks = [];
            for (let off = 0; off < fullPayload.length; off += maxChunk) {
                chunks.push(fullPayload.subarray(off, Math.min(fullPayload.length, off + maxChunk)));
            }

            this.onLog(`${logLabel} (${chunks.length} pacote(s))... Confira no visor da Ledger!`);
            let response = null;
            for (let i = 0; i < chunks.length; i++) {
                const isFirst = i === 0;
                const isLast = i === chunks.length - 1;
                const p1 = isFirst ? 0x00 : 0x80;
                const p2 = useLastP2Flag ? (isLast ? 0x00 : 0x01) : 0x00;
                response = await this.transport.send(
                    0xe0,
                    ins,
                    p1,
                    p2,
                    chunks[i],
                    isLast ? 120000 : 30000
                );
            }
            return response;
        }

        /**
         * Signs a native Quai Protobuf transaction using "Quai Qi" v1.1.0+ (INS 0x08),
         * enabling hardware-confirmed QUAI -> Qi conversions (destination 0x0080..0x00ff)
         * which Pelagus's Quai v1.19.0-dev app rejects with 0x6a80.
         */
        async signQuaiProtoInQiApp(path, rawTxHex, chainId = QUAI_CHAIN_ID) {
            const info = await this.getQiAppInfo();
            if (!info || (info.flags & 0x04) === 0) {
                const err = new Error(
                    `O app "Quai Qi" v${info ? info.version : '?'} instalado na Ledger não suporta conversão QUAI → Qi (INS 0x08). Atualize o app "Quai Qi" para v1.1.0+.`
                );
                err.code = 'QI_APP_UPGRADE_REQUIRED';
                throw err;
            }

            const response = await this._sendProtoChunks(
                0x08,
                true,
                path,
                rawTxHex,
                'Enviando conversão Quai → Qi Protobuf para o app Quai Qi'
            );
            return parseQuaiProtoResponseSig(response, chainId);
        }

        /**
         * Signs a native Quai Protobuf transaction (rawTxHex = encodeProtoTransaction(quaiTx.toProtobuf(false)))
         * using the Ledger Quai app (CLA=0xE0, INS=0x04, chunked at 150 bytes).
         * Automatically routes Qi-scoped destinations (0x0080..0x00ff) through Quai Qi v1.1.0+ when available.
         */
        async signProtoTransaction(path, rawTxHex, chainId = QUAI_CHAIN_ID, options = {}) {
            const isQiDest = isQiScopedAddressHex(options && options.toAddress);
            if (isQiDest && options.preferQiAppForQiDest !== false) {
                try {
                    return await this.signQuaiProtoInQiApp(path, rawTxHex, chainId);
                } catch (qiErr) {
                    const recoverable = (qiErr && (
                        qiErr.code === 'QI_APP_UPGRADE_REQUIRED' ||
                        (qiErr instanceof LedgerStatusError && (qiErr.statusCode === 0x6d00 || qiErr.statusCode === 0x6807 || qiErr.statusCode === 0x6a82))
                    ));
                    if (!recoverable) {
                        throw qiErr;
                    }
                    this.onLog(`App "Quai Qi" sem INS 0x08 (${qiErr.message}). Tentando fallback no app "Quai"...`);
                }
            }

            await this.openQuaiApp();
            let response = null;
            try {
                response = await this._sendProtoChunks(
                    0x04,
                    false,
                    path,
                    rawTxHex,
                    'Enviando transação Quai Protobuf para a Ledger'
                );
            } catch (err) {
                if (isQiDest && err instanceof LedgerStatusError && err.statusCode === 0x6a80) {
                    const custom = new Error(
                        'O app oficial "Quai" (v1.19.0-dev) rejeita endereços Qi de destino (0x0080..0x00ff) com erro 0x6a80 antes de exibir na tela. Instale/atualize o app "Quai Qi" para v1.1.0+ no painel da carteira para assinar conversões QUAI → Qi diretamente na Ledger.'
                    );
                    custom.code = 'QUAI_APP_QI_DEST_UNSUPPORTED';
                    custom.statusCode = 0x6a80;
                    throw custom;
                }
                throw err;
            }

            return parseQuaiProtoResponseSig(response, chainId);
        }

        // ==========================================
        // NATIVE QUAI QI LEDGER APP ("Quai Qi" — 969', BIP-47, Schnorr, MuSig2)
        // ==========================================

        async openQiApp() {
            const current = await this.getCurrentApp();
            if (current && current.name === QUAI_QI_APP_NAME) {
                this.onLog(`App ${QUAI_QI_APP_NAME} v${current.version} já está aberto.`);
                return current;
            }
            if (current && current.name && current.name !== 'BOLOS') {
                this.onLog(`Fechando app ${current.name}...`);
                await this.closeCurrentApp();
            }

            this.onLog(`Abrindo aplicativo "${QUAI_QI_APP_NAME}" na Ledger — confirme na tela se solicitado...`);
            const nameBytes = utf8Encode(QUAI_QI_APP_NAME);
            try {
                await this.transport.send(0xe0, 0xd8, 0x00, 0x00, nameBytes, 30000);
            } catch (err) {
                if (err instanceof LedgerStatusError && err.statusCode === 0x6e00) {
                    // Already open
                } else {
                    throw err;
                }
            }
            await sleep(1400);
            return await this.getCurrentApp();
        }

        async installQiAppFromApduText(apduScriptText, onProgress = null) {
            return await this.installQuaiAppFromApduText(apduScriptText, onProgress, QUAI_QI_APP_NAME);
        }

        async getQiAppInfo() {
            await this.openQiApp();
            const res = await this.transport.send(0xe0, 0x01, 0x00, 0x00, new Uint8Array(0), 15000);
            if (!res || res.length < 5) {
                throw new Error('Resposta inválida do app Quai Qi (INS 0x01).');
            }
            const major = res[0], minor = res[1], patch = res[2], flags = res[3], nlen = res[4];
            const name = utf8Decode(res.subarray(5, 5 + nlen));
            return { name, version: `${major}.${minor}.${patch}`, flags };
        }

        /**
         * Reads compressed 33B public key + optional 32B chain code from "Quai Qi" app
         * for m/44'/969'/... or m/47'/969'/... (APDU: E0 02 P1 P2).
         */
        async getQiPublicKey(path, { display = false, returnChainCode = true } = {}) {
            await this.openQiApp();
            const pathData = encodeBip32PathWithLength(path);
            const p1 = display ? 0x01 : 0x00;
            const p2 = returnChainCode ? 0x01 : 0x00;
            const res = await this.transport.send(0xe0, 0x02, p1, p2, pathData, display ? 60000 : 30000);
            const expectedLen = returnChainCode ? 65 : 33;
            if (!res || res.length < expectedLen) {
                throw new Error(`Resposta inválida do app Quai Qi ao ler chave (${path}).`);
            }
            const pubHex = '0x' + bytesToHex(res.subarray(0, 33));
            const chainHex = returnChainCode ? ('0x' + bytesToHex(res.subarray(33, 65))) : null;
            return {
                path: path.startsWith('m/') ? path : `m/${path}`,
                publicKey: pubHex,
                publicKeyHex: pubHex,
                chainCode: chainHex,
                chainCodeHex: chainHex
            };
        }

        /**
         * Reads BOTH BIP-44 (m/44'/969'/account') and BIP-47 (m/47'/969'/account') public keys + chain codes
         * from the "Quai Qi" Ledger app (zero private keys leave the Secure Element!).
         */
        async getQiAccountKeys(accountIndex = 0, { verifyOnDevice = false } = {}) {
            await this.openQiApp();
            const bip44 = await this.getQiPublicKey(`44'/969'/${accountIndex}'`, {
                display: false,
                returnChainCode: true
            });
            const bip47 = await this.getQiPublicKey(`47'/969'/${accountIndex}'`, {
                display: Boolean(verifyOnDevice),
                returnChainCode: true
            });
            return {
                account: accountIndex,
                bip44,
                bip47
            };
        }

        /**
         * Computes BIP-47 shared secret s = sha256(ECDH(priv, counterpartyPub65)_x) inside Ledger Secure Element.
         */
        async getQiBip47SharedSecret({ account = 0, index = 0, isSend = false, counterpartyPub65Hex }) {
            await this.openQiApp();
            const pub65 = counterpartyPub65Hex instanceof Uint8Array
                ? counterpartyPub65Hex
                : hexToBytes(counterpartyPub65Hex);
            if (pub65.length !== 65 || pub65[0] !== 0x04) {
                throw new Error('counterpartyPub65 must be 65-byte uncompressed secp256k1 point (0x04...)');
            }
            const hdr = new Uint8Array(8);
            const dv = new DataView(hdr.buffer);
            dv.setUint32(0, account >>> 0, false);
            dv.setUint32(4, index >>> 0, false);
            const payload = concatBytes([hdr, pub65]);
            const res = await this.transport.send(0xe0, 0x03, isSend ? 0x01 : 0x00, 0x00, payload, 30000);
            if (!res || res.length !== 32) {
                throw new Error('Resposta inválida do app Quai Qi em BIP47_SHARED_SECRET.');
            }
            return '0x' + bytesToHex(res);
        }

        /**
         * Signs a single-input Qi transaction hash with BIP-340 Schnorr inside the Ledger Secure Element (INS 0x04).
         */
        async signQiSchnorr({ txHashHex, keyDescriptor, amountQits = 0n, summary = 'Send Qi' }) {
            await this.openQiApp();
            const txHash = txHashHex instanceof Uint8Array ? txHashHex : hexToBytes(txHashHex);
            if (txHash.length !== 32) throw new Error('txHash must be 32 bytes');

            const isBip47 = keyDescriptor && keyDescriptor.keyMode === 1;
            let keyBytes;
            if (!isBip47) {
                keyBytes = encodeBip32PathWithLength(keyDescriptor.path);
            } else {
                const hdr = new Uint8Array(8);
                const dv = new DataView(hdr.buffer);
                dv.setUint32(0, (keyDescriptor.account || 0) >>> 0, false);
                dv.setUint32(4, (keyDescriptor.index || 0) >>> 0, false);
                const pub65 = hexToBytes(keyDescriptor.senderNotifPub65);
                if (pub65.length !== 65 || pub65[0] !== 0x04) {
                    throw new Error('senderNotifPub65 must be 65-byte uncompressed point');
                }
                keyBytes = concatBytes([hdr, pub65]);
            }

            const amtBuf = new Uint8Array(8);
            let q = BigInt(amountQits || 0n);
            for (let i = 7; i >= 0; i--) { amtBuf[i] = Number(q & 0xffn); q >>= 8n; }

            const sumBytes = utf8Encode(String(summary || 'Send Qi').slice(0, 32));
            const payload = concatBytes([txHash, keyBytes, amtBuf, new Uint8Array([sumBytes.length]), sumBytes]);

            this.onLog('Confira a transação Qi no visor da Ledger (App Quai Qi) e aprove nos dois botões...');
            const res = await this.transport.send(0xe0, 0x04, isBip47 ? 0x01 : 0x00, 0x00, payload, 120000);
            if (!res || res.length !== 64) {
                throw new Error(`Assinatura Schnorr inválida da Ledger (len=${res ? res.length : 0})`);
            }
            return '0x' + bytesToHex(res);
        }

        /**
         * Initializes a multi-input MuSig2 signing session on the Ledger (user approves ONCE on screen — INS 0x05).
         */
        async musigInitSession({ txHashHex, numInputs, amountQits = 0n, summary = 'Send Qi' }) {
            await this.openQiApp();
            const txHash = txHashHex instanceof Uint8Array ? txHashHex : hexToBytes(txHashHex);
            if (txHash.length !== 32) throw new Error('txHash must be 32 bytes');

            const meta = new Uint8Array(10);
            const dv = new DataView(meta.buffer);
            dv.setUint16(0, numInputs & 0xffff, false);
            let q = BigInt(amountQits || 0n);
            for (let i = 9; i >= 2; i--) { meta[i] = Number(q & 0xffn); q >>= 8n; }

            const sumBytes = utf8Encode(String(summary || 'Send Qi').slice(0, 32));
            const payload = concatBytes([txHash, meta, new Uint8Array([sumBytes.length]), sumBytes]);

            this.onLog(`Confira a transação MuSig2 (${numInputs} inputs) na tela da Ledger (App Quai Qi) e aprove nos botões...`);
            await this.transport.send(0xe0, 0x05, 0x00, 0x00, payload, 120000);
            return true;
        }

        /**
         * MuSig2 Round 1: fetches 66-byte public nonce (R1 || R2) for input index `inputIdx` (INS 0x06).
         */
        async musigGenNonce(inputIdx) {
            const buf = new Uint8Array(2);
            buf[0] = (inputIdx >> 8) & 0xff;
            buf[1] = inputIdx & 0xff;
            const res = await this.transport.send(0xe0, 0x06, 0x00, 0x00, buf, 30000);
            if (!res || res.length !== 66) {
                throw new Error(`Nonce MuSig2 inválido da Ledger para input ${inputIdx}`);
            }
            return '0x' + bytesToHex(res);
        }

        /**
         * MuSig2 Round 2: computes 32-byte partial signature s_i inside Ledger Secure Element (INS 0x07).
         */
        async musigPartialSign({ inputIdx, flags, bCoeffHex, eChalHex, aCoeffHex, keyDescriptor }) {
            const isBip47 = keyDescriptor && keyDescriptor.keyMode === 1;
            const hdr = new Uint8Array(3);
            hdr[0] = (inputIdx >> 8) & 0xff;
            hdr[1] = inputIdx & 0xff;
            hdr[2] = flags & 0xff;

            const bBytes = hexToBytes(bCoeffHex);
            const eBytes = hexToBytes(eChalHex);
            const aBytes = hexToBytes(aCoeffHex);

            let keyBytes;
            if (!isBip47) {
                keyBytes = encodeBip32PathWithLength(keyDescriptor.path);
            } else {
                const b47 = new Uint8Array(8);
                const dv = new DataView(b47.buffer);
                dv.setUint32(0, (keyDescriptor.account || 0) >>> 0, false);
                dv.setUint32(4, (keyDescriptor.index || 0) >>> 0, false);
                const pub65 = hexToBytes(keyDescriptor.senderNotifPub65);
                keyBytes = concatBytes([b47, pub65]);
            }

            const payload = concatBytes([hdr, bBytes, eBytes, aBytes, keyBytes]);
            const res = await this.transport.send(0xe0, 0x07, isBip47 ? 0x01 : 0x00, 0x00, payload, 30000);
            if (!res || res.length !== 32) {
                throw new Error(`Assinatura parcial MuSig2 inválida da Ledger para input ${inputIdx}`);
            }
            return '0x' + bytesToHex(res);
        }
    }

    return {
        LEDGER_VENDOR_ID,
        TARGET_IDS,
        QUAI_CHAIN_ID,
        QUAI_APP_NAME,
        QUAI_QI_APP_NAME,
        detectLedgerModel,
        bytesToHex,
        hexToBytes,
        sha256,
        hmacSha256,
        aes128CbcEncryptNoPadding,
        aes128CbcDecryptNoPadding,
        secpRandomPrivateKey,
        secpGetPublicKey,
        secpGetSharedSecret,
        secpSignDerCanonical,
        parseBip32Path,
        encodeBip32PathWithLength,
        compressPublicKeyHex,
        isQiScopedAddressHex,
        wrapHidApduFrames,
        unwrapHidApduFrames,
        parseAppList,
        LedgerStatusError,
        LedgerWebHIDTransport,
        LedgerSecureChannel,
        LedgerQuaiSession
    };
}));
