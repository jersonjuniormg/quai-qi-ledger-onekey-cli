// test/core.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
    validatePasswordStrength,
    encryptSeedPhrase,
    decryptSeedPhrase,
    PBKDF2_ITERATIONS
} = require('../core/crypto');
const {
    formatQuaiExact,
    isInsufficientFundsError,
    estimateTransferFee,
    parseXpub,
    deriveCyprus1AddressFromAccountPublicKey,
    deriveCyprus1AddressFromXpub,
    serializeUnsignedQuaiProtoTx,
    assembleSignedQuaiProtoTx,
    broadcastSignedTx,
    fetchQuaiPrice
} = require('../core/quai');
const quais = require('quais');
const { generateMatrix, renderAscii } = require('../core/qrcode');
const OneKeyProtocol = require('../core/onekey-protocol');
const LedgerProtocol = require('../core/ledger-protocol');
const { selectLedgerHidDevice, LedgerNodeHIDTransport } = require('../core/ledger-node-hid');
const VaultCore = require('../core/vault');

test('validatePasswordStrength enforces non-empty and minimum length', () => {
    assert.equal(validatePasswordStrength('').valid, false);
    assert.equal(validatePasswordStrength('   ').valid, false);
    assert.equal(validatePasswordStrength('12345').code, 'TOO_SHORT');
    assert.equal(validatePasswordStrength('123456').valid, true);
});

test('encryptSeedPhrase / decryptSeedPhrase round-trip with AES-256-GCM', () => {
    const seed = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const password = 'strong-password-123';
    const enc = encryptSeedPhrase(seed, password);

    assert.equal(enc.cipherAlgo, 'aes-256-gcm');
    assert.ok(enc.authTag && enc.authTag.length === 32);

    const decrypted = decryptSeedPhrase(password, {
        ENCRYPTED_SEED_PHRASE: enc.encryptedSeed,
        SALT: enc.salt,
        IV: enc.iv,
        CIPHER_ALGO: enc.cipherAlgo,
        AUTH_TAG: enc.authTag
    });
    assert.equal(decrypted, seed);

    // Wrong password must fail authentication
    assert.throws(() => {
        decryptSeedPhrase('wrong-password', {
            ENCRYPTED_SEED_PHRASE: enc.encryptedSeed,
            SALT: enc.salt,
            IV: enc.iv,
            CIPHER_ALGO: enc.cipherAlgo,
            AUTH_TAG: enc.authTag
        });
    });

    // Tampered ciphertext must fail GCM authentication
    const tampered = (enc.encryptedSeed[0] === '0' ? '1' : '0') + enc.encryptedSeed.slice(1);
    assert.throws(() => {
        decryptSeedPhrase(password, {
            ENCRYPTED_SEED_PHRASE: tampered,
            SALT: enc.salt,
            IV: enc.iv,
            CIPHER_ALGO: enc.cipherAlgo,
            AUTH_TAG: enc.authTag
        });
    });
});

test('decryptSeedPhrase remains backward compatible with legacy AES-256-CBC .env files', () => {
    const seed = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const password = 'legacy-password';
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(16);
    const key = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha512');
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encryptedSeed = cipher.update(seed, 'utf8', 'hex');
    encryptedSeed += cipher.final('hex');

    const decrypted = decryptSeedPhrase(password, {
        ENCRYPTED_SEED_PHRASE: encryptedSeed,
        SALT: salt.toString('hex'),
        IV: iv.toString('hex')
    });
    assert.equal(decrypted, seed);
});

test('storage loadWalletEnv clears state when .env is missing or removed', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-wallet-test-'));
    const prevDir = process.env.WALLET_DATA_DIR;
    try {
        process.env.WALLET_DATA_DIR = tmpDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/storage')];
        const storage = require('../core/storage');

        process.env.MAIN_ADDRESS = '0xstale';
        process.env.ENCRYPTED_SEED_PHRASE = 'stale';

        assert.equal(storage.loadWalletEnv(), false);
        assert.equal(process.env.MAIN_ADDRESS, undefined);
        assert.equal(process.env.ENCRYPTED_SEED_PHRASE, undefined);

        storage.saveWalletEnv({
            encryptedSeed: 'abc',
            salt: '00'.repeat(16),
            iv: '11'.repeat(12),
            cipherAlgo: 'aes-256-gcm',
            authTag: '22'.repeat(16),
            mainAddress: '0x00112233',
            derivedAddress: '0x00445566'
        });

        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(process.env.MAIN_ADDRESS, '0x00112233');

        let clearedCallbackFired = false;
        storage.removeWalletEnv(() => { clearedCallbackFired = true; });
        assert.equal(clearedCallbackFired, true);
        assert.equal(storage.loadWalletEnv(), false);
        assert.equal(process.env.MAIN_ADDRESS, undefined);
    } finally {
        if (prevDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevDir;
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('isInsufficientFundsError detects RPC and quais gas errors', () => {
    assert.equal(isInsufficientFundsError({ code: 'INSUFFICIENT_FUNDS' }), true);
    assert.equal(isInsufficientFundsError({ message: 'insufficient funds for intrinsic transaction cost' }), true);
    assert.equal(isInsufficientFundsError({ message: 'base fee exceeds gas limit' }), true);
    assert.equal(isInsufficientFundsError({ message: 'network timeout' }), false);
});

test('QR Code encoder generates valid ISO/IEC 18004 matrix for Quai addresses', () => {
    const addr = '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1';
    const matrix = generateMatrix(addr);
    // 42-byte Quai address fits in Version 3 (29x29)
    assert.equal(matrix.length, 29);
    assert.equal(matrix[0].length, 29);

    // Top-left finder pattern corners (7x7 outer ring dark, inner 5x5 light, center 3x3 dark)
    assert.equal(matrix[0][0], true);
    assert.equal(matrix[0][6], true);
    assert.equal(matrix[1][1], false);
    assert.equal(matrix[3][3], true);
    // Fixed dark module at (size - 8, 8) = (21, 8)
    assert.equal(matrix[21][8], true);

    const ascii = renderAscii(addr, 2);
    assert.ok(ascii.length > 100);
    assert.ok(ascii.includes('█'));
});

test('estimateTransferFee passes valid Zone to provider.getFeeData', async () => {
    let receivedZone = null;
    const mockProvider = {
        async getBalance() { return 1000000000000000000n; }, // 1 QUAI
        async estimateGas() { return 21000n; },
        async getFeeData(zone) {
            receivedZone = zone;
            return { gasPrice: 2000000000n }; // 2 Gwei
        }
    };

    const result = await estimateTransferFee({
        from: '0x0040B9F32C399e9a867A54DD68E578C469536cD4',
        to: '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1',
        valueWei: 0n,
        provider: mockProvider
    });

    assert.equal(receivedZone, quais.Zone.Cyprus1);
    assert.equal(result.gasLimit, 21000n);
    assert.equal(result.gasPrice, 2000000000n);
    assert.ok(result.estimatedFeeWei > 0n);
    assert.equal(result.maxSendableWei, result.balanceWei - result.estimatedFeeWei);
});

test('CLI and Web translations have full PT/EN key parity and cover all HTML data-i18n attributes', () => {
    const pt = require('../locales/pt');
    const en = require('../locales/en');
    const ptKeys = Object.keys(pt).sort();
    const enKeys = Object.keys(en).sort();
    assert.deepEqual(ptKeys, enKeys);

    const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
    const match = appJs.match(/const i18nData = (\{[\s\S]*?\n\});/);
    assert.ok(match, 'i18nData dictionary should be present in public/app.js');

    const i18n = Function(`return ${match[1]}`)();
    assert.deepEqual(Object.keys(i18n.pt).sort(), Object.keys(i18n.en).sort());

    const htmlKeys = [...html.matchAll(/data-i18n(?:-title)?="([^"]+)"/g)].map(m => m[1]);
    assert.ok(htmlKeys.length > 50);
    for (const key of htmlKeys) {
        assert.ok(key in i18n.pt, `Missing PT web translation key: ${key}`);
        assert.ok(key in i18n.en, `Missing EN web translation key: ${key}`);
    }
});

test('formatQuaiExact strips trailing .0 for whole numbers and preserves fractional values', () => {
    assert.equal(formatQuaiExact(0n), '0');
    assert.equal(formatQuaiExact(124000000000000000000n), '124');
    assert.equal(formatQuaiExact(124500000000000000000n), '124.5');
    assert.equal(formatQuaiExact(124123400000000000000n), '124.1234');
});

test('OneKey Protocol V1 64-byte USB packet framing and Bridge hex framing round-trip (single and multi-chunk)', () => {
    const smallPayload = OneKeyProtocol.encodeEthereumGetPublicKey({ path: "m/44'/994'/0'" });
    const smallPackets = OneKeyProtocol.encodeV1Packets(OneKeyProtocol.MessageType.EthereumGetPublicKey, smallPayload);
    assert.equal(smallPackets.length, 1);
    assert.equal(smallPackets[0].length, 64);
    assert.equal(smallPackets[0][0], 0x3f);
    assert.equal(smallPackets[0][1], 0x23);
    assert.equal(smallPackets[0][2], 0x23);
    const decodedSmall = OneKeyProtocol.decodeV1Packets(smallPackets);
    assert.equal(decodedSmall.msgType, OneKeyProtocol.MessageType.EthereumGetPublicKey);
    assert.deepEqual(decodedSmall.payload, smallPayload);

    // Multi-chunk payload (> 55 bytes)
    const largePayload = new Uint8Array(180);
    for (let i = 0; i < largePayload.length; i++) largePayload[i] = i & 0xff;
    const multiPackets = OneKeyProtocol.encodeV1Packets(OneKeyProtocol.MessageType.EthereumPublicKey, largePayload);
    assert.equal(multiPackets.length, 3);
    assert.equal(multiPackets[1][0], 0x3f);
    assert.equal(multiPackets[2][0], 0x3f);
    const decodedLarge = OneKeyProtocol.decodeV1Packets(multiPackets);
    assert.equal(decodedLarge.msgType, OneKeyProtocol.MessageType.EthereumPublicKey);
    assert.deepEqual(decodedLarge.payload, largePayload);

    // OneKey Bridge hex frame round-trip
    const bridgeHex = OneKeyProtocol.encodeBridgeFrame(OneKeyProtocol.MessageType.EthereumSignTx, largePayload);
    const decodedBridge = OneKeyProtocol.decodeBridgeFrame(bridgeHex);
    assert.equal(decodedBridge.msgType, OneKeyProtocol.MessageType.EthereumSignTx);
    assert.deepEqual(decodedBridge.payload, largePayload);
});

test('OneKey parseDerivationPath encodes Quai BIP-44 paths accurately', () => {
    assert.deepEqual(
        OneKeyProtocol.parseDerivationPath("m/44'/994'/0'"),
        [0x8000002c, 0x800003e2, 0x80000000]
    );
    assert.deepEqual(
        OneKeyProtocol.parseDerivationPath("m/44'/994'/0'/0/139"),
        [0x8000002c, 0x800003e2, 0x80000000, 0, 139]
    );
});

test('Quai Cyprus-1 derivation from OneKey account publicKey/chainCode and xpub matches QuaiHDWallet 100%', () => {
    const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const passphrase = 'onekey-test-25th-word';

    const mainMnemonic = quais.Mnemonic.fromPhrase(phrase);
    const expectedMain = quais.QuaiHDWallet.fromMnemonic(mainMnemonic).getNextAddressSync(0, quais.Zone.Cyprus1);
    const mainAcctNode = quais.HDNodeWallet.fromMnemonic(mainMnemonic, "m/44'/994'/0'");

    const derivedFromPub = deriveCyprus1AddressFromAccountPublicKey(mainAcctNode.publicKey, mainAcctNode.chainCode);
    assert.equal(derivedFromPub.address, expectedMain.address);
    assert.equal(derivedFromPub.index, expectedMain.index);
    assert.equal(derivedFromPub.path, `m/44'/994'/0'/0/${expectedMain.index}`);

    const mainXpub = mainAcctNode.neuter().extendedKey;
    const parsed = parseXpub(mainXpub);
    assert.equal(parsed.publicKey, mainAcctNode.publicKey);
    assert.equal(parsed.chainCode, mainAcctNode.chainCode);
    const derivedFromXpub = deriveCyprus1AddressFromXpub(mainXpub);
    assert.equal(derivedFromXpub.address, expectedMain.address);
    assert.equal(derivedFromXpub.index, expectedMain.index);

    // Passphrase / hidden wallet parity
    const passMnemonic = quais.Mnemonic.fromPhrase(phrase, passphrase);
    const expectedPass = quais.QuaiHDWallet.fromMnemonic(passMnemonic).getNextAddressSync(0, quais.Zone.Cyprus1);
    const passAcctNode = quais.HDNodeWallet.fromMnemonic(passMnemonic, "m/44'/994'/0'");
    const derivedPass = deriveCyprus1AddressFromAccountPublicKey(passAcctNode.publicKey, passAcctNode.chainCode);
    assert.equal(derivedPass.address, expectedPass.address);
    assert.equal(derivedPass.index, expectedPass.index);
    assert.notEqual(derivedPass.address, derivedFromPub.address);
});

test('OneKeySession executes PIN -> Main wallet -> Web Passphrase + On-Device Confirm -> Derived wallet flow', async () => {
    const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const expectedPass = 'my-secret-25';
    const mainNode = quais.HDNodeWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase), "m/44'/994'/0'");
    const passNode = quais.HDNodeWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase, expectedPass), "m/44'/994'/0'");

    function encodeMockFeatures() {
        const encVarint = (v) => {
            const out = [];
            let n = v >>> 0;
            while (n >= 0x80) {
                out.push((n & 0x7f) | 0x80);
                n >>>= 7;
            }
            out.push(n);
            return Buffer.from(out);
        };
        const encStr = (f, s) => {
            const b = Buffer.from(s, 'utf8');
            return Buffer.concat([encVarint((f << 3) | 2), encVarint(b.length), b]);
        };
        const encVar = (f, v) => Buffer.concat([encVarint((f << 3) | 0), encVarint(v)]);
        return new Uint8Array(Buffer.concat([
            encStr(1, 'OneKey'),
            encVar(2, 3),
            encVar(3, 10),
            encVar(4, 0),
            encStr(6, 'OK1S-TEST-001'),
            encVar(7, 1), // pin_protection = true
            encVar(8, 1), // passphrase_protection = true
            encStr(10, 'My OneKey 1S'),
            encVar(12, 1), // initialized = true
            encStr(20, 'Classic 1S')
        ]));
    }

    function encodeMockEthPubKey(hdNode) {
        const chainCode = Buffer.from(hdNode.chainCode.slice(2), 'hex');
        const pubKey = Buffer.from(hdNode.publicKey.slice(2), 'hex');
        const nodePayload = Buffer.concat([
            Buffer.from([0x08, 3]), // depth = 3
            Buffer.from([0x22, chainCode.length]), chainCode, // field 4: chain_code
            Buffer.from([0x32, pubKey.length]), pubKey // field 6: public_key
        ]);
        const xpubBuf = Buffer.from(hdNode.neuter().extendedKey, 'utf8');
        return new Uint8Array(Buffer.concat([
            Buffer.from([0x0a, nodePayload.length]), nodePayload,
            Buffer.from([0x12, xpubBuf.length]), xpubBuf
        ]));
    }

    // Mock Classic 1S transport state machine
    let pinUnlocked = false;
    let activePassphrase = null;
    let awaitingButtonConfirmForPassphrase = null;
    const events = [];

    const mockTransport = {
        async open() {},
        async close() {},
        async exchange(msgType, payload) {
            if (msgType === OneKeyProtocol.MessageType.Initialize) {
                activePassphrase = null; // Initialize resets passphrase session while keeping PIN cached
                return { msgType: OneKeyProtocol.MessageType.Features, payload: encodeMockFeatures() };
            }
            if (msgType === OneKeyProtocol.MessageType.EthereumGetPublicKey) {
                if (!pinUnlocked) {
                    return { msgType: OneKeyProtocol.MessageType.PinMatrixRequest, payload: new Uint8Array([0x08, 0x01]) };
                }
                if (activePassphrase === null) {
                    return { msgType: OneKeyProtocol.MessageType.PassphraseRequest, payload: new Uint8Array(0) };
                }
                const target = activePassphrase === expectedPass ? passNode : mainNode;
                return { msgType: OneKeyProtocol.MessageType.EthereumPublicKey, payload: encodeMockEthPubKey(target) };
            }
            if (msgType === OneKeyProtocol.MessageType.PinMatrixAck) {
                pinUnlocked = true;
                events.push('pin_ack');
                // After PIN, device asks for passphrase
                return { msgType: OneKeyProtocol.MessageType.PassphraseRequest, payload: new Uint8Array(0) };
            }
            if (msgType === OneKeyProtocol.MessageType.PassphraseAck) {
                // Decode field 1 string
                const pass = payload.length >= 2 ? Buffer.from(payload.slice(2)).toString('utf8') : '';
                awaitingButtonConfirmForPassphrase = pass;
                events.push(`pass_ack:${pass}`);
                // Classic 1S requires physical confirmation on device!
                return { msgType: OneKeyProtocol.MessageType.ButtonRequest, payload: new Uint8Array([0x08, 14]) };
            }
            if (msgType === OneKeyProtocol.MessageType.ButtonAck) {
                activePassphrase = awaitingButtonConfirmForPassphrase;
                awaitingButtonConfirmForPassphrase = null;
                events.push(`button_confirm:${activePassphrase}`);
                const target = activePassphrase === expectedPass ? passNode : mainNode;
                return { msgType: OneKeyProtocol.MessageType.EthereumPublicKey, payload: encodeMockEthPubKey(target) };
            }
            throw new Error(`Unexpected mock msgType=${msgType}`);
        }
    };

    const session = new OneKeyProtocol.OneKeySession(mockTransport);
    let pinPrompts = 0;
    let buttonPrompts = 0;

    const result = await session.fetchMainAndPassphraseAccountKeys({
        includePassphrase: true,
        callbacks: {
            onPinRequest: async () => {
                pinPrompts++;
                return '7412';
            },
            onWebPassphrasePrompt: async () => expectedPass,
            onButtonRequest: () => {
                buttonPrompts++;
            }
        }
    });

    assert.equal(pinPrompts, 1, 'PIN should be requested once first before Main and Passphrase');
    assert.equal(buttonPrompts, 2, 'Both empty Main confirmation and Passphrase on-device confirmation handled');
    assert.equal(result.features.label, 'My OneKey 1S');
    assert.equal(result.features.firmwareVersion, '3.10.0');
    assert.equal(result.mainKey.publicKeyHex, mainNode.publicKey);
    assert.equal(result.derivedKey.publicKeyHex, passNode.publicKey);
    assert.deepEqual(events, [
        'pin_ack',
        'pass_ack:',
        'button_confirm:',
        `pass_ack:${expectedPass}`,
        `button_confirm:${expectedPass}`
    ]);
});

test('storage saveHardwareWalletEnv / loadWalletEnv persists OneKey watch-only config without seed phrase', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-onekey-test-'));
    const prevDir = process.env.WALLET_DATA_DIR;
    try {
        process.env.WALLET_DATA_DIR = tmpDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/storage')];
        const storage = require('../core/storage');

        storage.saveHardwareWalletEnv({
            mainAddress: '0x000B2E36297c1b133Ca1DCA9881Dc820018f1F79',
            mainDerivationPath: "m/44'/994'/0'/0/139",
            derivedAddress: '0x0011223344556677889900112233445566778899',
            derivedDerivationPath: "m/44'/994'/0'/0/42",
            model: 'Classic 1S',
            label: 'Jerson 1S',
            firmwareVersion: '3.10.0'
        });

        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(storage.isHardwareWallet(), true);
        assert.equal(process.env.ENCRYPTED_SEED_PHRASE, undefined);
        const hw = storage.getHardwareMetadata();
        assert.equal(hw.model, 'Classic 1S');
        assert.equal(hw.label, 'Jerson 1S');
        assert.equal(hw.mainDerivationPath, "m/44'/994'/0'/0/139");
        assert.equal(hw.derivedDerivationPath, "m/44'/994'/0'/0/42");

        // Also test Main-only OneKey (no derivedAddress)
        storage.saveHardwareWalletEnv({
            mainAddress: '0x000B2E36297c1b133Ca1DCA9881Dc820018f1F79',
            mainDerivationPath: "m/44'/994'/0'/0/139"
        });
        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(process.env.DERIVED_ADDRESS, undefined);

        storage.removeWalletEnv();
        assert.equal(storage.loadWalletEnv(), false);
    } finally {
        if (prevDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevDir;
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('BleV1FrameReassembler reassembles fragmented 20-byte BLE notifications for both raw ## and ?## V1 frames', () => {
    const payload = new Uint8Array(110);
    for (let i = 0; i < payload.length; i++) payload[i] = (i * 7) & 0xff;

    // 1. Raw '##' framing fragmented into 20-byte BLE MTU chunks
    const rawFrame = OneKeyProtocol.encodeV1RawFrame(OneKeyProtocol.MessageType.Features, payload);
    const r1 = new OneKeyProtocol.BleV1FrameReassembler();
    let assembled = null;
    for (let i = 0; i < rawFrame.length; i += 20) {
        const res = r1.push(rawFrame.subarray(i, Math.min(rawFrame.length, i + 20)));
        if (res) assembled = res;
    }
    assert.ok(assembled, 'Raw ## BLE stream should reassemble cleanly');
    assert.equal(assembled.msgType, OneKeyProtocol.MessageType.Features);
    assert.equal(assembled.format, 'raw_v1');
    assert.deepEqual(assembled.payload, payload);

    // 2. '?##' 64-byte HID-V1 packets delivered over BLE notifications
    const hidPackets = OneKeyProtocol.encodeV1Packets(OneKeyProtocol.MessageType.EthereumPublicKey, payload);
    const r2 = new OneKeyProtocol.BleV1FrameReassembler();
    let assembled2 = null;
    for (const pkt of hidPackets) {
        const res = r2.push(pkt);
        if (res) assembled2 = res;
    }
    assert.ok(assembled2, '?## V1 packets over BLE should reassemble cleanly');
    assert.equal(assembled2.msgType, OneKeyProtocol.MessageType.EthereumPublicKey);
    assert.equal(assembled2.format, 'hid_v1');
    assert.deepEqual(assembled2.payload, payload);
});

test('WebBluetoothTransport subscribes to Notify before writing and steps down BLE chunk size on MTU error', async () => {
    const order = [];
    let notifyCb = null;

    const mockNotifyChar = {
        addEventListener(evt, fn) {
            if (evt === 'characteristicvaluechanged') notifyCb = fn;
        },
        removeEventListener() {},
        async startNotifications() {
            order.push('startNotifications');
        },
        async stopNotifications() {}
    };

    const mockWriteChar = {
        properties: { writeWithoutResponse: true },
        async writeValueWithoutResponse(chunk) {
            order.push(`write:${chunk.length}`);
            if (chunk.length > 20) {
                throw new Error('GATT Error: Value too long for MTU');
            }
            // Reply with a Features message split into 20-byte notifications once header is written
            const featPayload = new Uint8Array([0x0a, 0x06, ...Buffer.from('OneKey')]);
            const rawReply = OneKeyProtocol.encodeV1RawFrame(OneKeyProtocol.MessageType.Features, featPayload);
            setTimeout(() => {
                for (let i = 0; i < rawReply.length; i += 20) {
                    const slice = rawReply.subarray(i, Math.min(rawReply.length, i + 20));
                    notifyCb({ target: { value: new DataView(slice.buffer, slice.byteOffset, slice.byteLength) } });
                }
            }, 10);
        }
    };

    const mockBleDevice = {
        name: 'K1234',
        gatt: {
            connected: true,
            async connect() {
                order.push('gatt.connect');
                return {
                    async getPrimaryService(uuid) {
                        assert.equal(uuid, OneKeyProtocol.ONEKEY_BLE_SERVICE_UUID);
                        return {
                            async getCharacteristic(charUuid) {
                                if (charUuid === OneKeyProtocol.ONEKEY_BLE_NOTIFY_CHAR_UUID) return mockNotifyChar;
                                if (charUuid === OneKeyProtocol.ONEKEY_BLE_WRITE_CHAR_UUID) return mockWriteChar;
                                throw new Error('Unknown char');
                            }
                        };
                    }
                };
            },
            disconnect() {}
        }
    };

    const transport = new OneKeyProtocol.WebBluetoothTransport(mockBleDevice);
    await transport.open();
    const res = await transport.exchange(OneKeyProtocol.MessageType.Initialize, new Uint8Array(0));
    await transport.close();

    assert.equal(order[0], 'gatt.connect');
    assert.equal(order[1], 'startNotifications');
    assert.equal(res.msgType, OneKeyProtocol.MessageType.Features);
    assert.equal(OneKeyProtocol.decodeFeatures(res.payload).vendor, 'OneKey');
});

test('encodeEthereumSignTx encodes field 11 string to, explicit nonce/value, chainId 9, and supports legacy field 5 fallback', () => {
    const toAddr = '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1';
    const modern = OneKeyProtocol.encodeEthereumSignTx({
        path: "m/44'/994'/0'/0/139",
        nonce: 0n,
        gasPrice: 1000000000n,
        gasLimit: 21000n,
        to: toAddr,
        value: 1000000000000000000n,
        chainId: 9
    });
    const modernStr = Buffer.from(modern).toString('utf8');
    assert.ok(modernStr.includes(toAddr), 'Modern EthereumSignTx should encode hex string address in field 11');
    // Tag for field 11 length-delimited = (11 << 3) | 2 = 0x5a
    assert.ok(modern.includes(0x5a));

    const legacy = OneKeyProtocol.encodeEthereumSignTx({
        path: "m/44'/994'/0'/0/139",
        nonce: 0n,
        gasPrice: 1000000000n,
        gasLimit: 21000n,
        to: toAddr,
        value: 1000000000000000000n,
        chainId: 9,
        useLegacyBinaryTo: true
    });
    const legacyHex = Buffer.from(legacy).toString('hex');
    assert.ok(legacyHex.includes(toAddr.slice(2).toLowerCase()), 'Legacy fallback should encode 20-byte binary to in field 5');
});

test('QuaiOneKeyVault compiled artifact targets London EVM with valid ABI, bytecode, and CIDv0 ipfsHash', () => {
    const artifact = VaultCore.getVaultArtifact();
    assert.equal(artifact.contractName, 'QuaiOneKeyVault');
    assert.equal(artifact.evmVersion, 'london');
    assert.ok(Array.isArray(artifact.abi) && artifact.abi.length >= 6);
    assert.ok(typeof artifact.bytecode === 'string' && artifact.bytecode.startsWith('0x') && artifact.bytecode.length > 200);
    assert.ok(typeof artifact.ipfsHash === 'string' && artifact.ipfsHash.length === 46 && artifact.ipfsHash.startsWith('Qm'));
    const fnNames = artifact.abi.filter(x => x.type === 'function').map(x => x.name);
    assert.ok(fnNames.includes('owner'));
    assert.ok(fnNames.includes('nonce'));
    assert.ok(fnNames.includes('executeTransfer'));
    assert.ok(fnNames.includes('buildTransferMessage'));
});

test('OneKey Ethereum personal_sign codecs encode/decode cleanly and normalize v', () => {
    const msg = OneKeyProtocol.buildQuaiVaultTransferMessage({
        chainId: 9,
        vaultAddress: '0x0011223344556677889900112233445566778899',
        toAddress: '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1',
        amountWei: 1000000000000000000n,
        nonce: 0n,
        deadline: 1800000000n
    });
    assert.equal(
        msg,
        'QuaiVault\nChain: 9\nVault: 0x0011223344556677889900112233445566778899\nTo: 0x003d09d08fd59241eb1c9ea4f450a1dd11a0adf1\nWei: 1000000000000000000\nNonce: 0\nExp: 1800000000'
    );

    const encodedReq = OneKeyProtocol.encodeEthereumSignMessage({
        path: OneKeyProtocol.ETH_OWNER_PATH,
        message: msg
    });
    assert.ok(Buffer.from(encodedReq).toString('utf8').includes('QuaiVault'));

    // Decode EthereumAddress from field 2 (string) and field 1 (20-byte binary)
    const sampleAddr = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';
    const strBytes = Buffer.from(sampleAddr, 'utf8');
    const addrField2 = new Uint8Array(Buffer.concat([Buffer.from([0x12, strBytes.length]), strBytes]));
    assert.equal(OneKeyProtocol.decodeEthereumAddress(addrField2).address, sampleAddr);

    const binBytes = Buffer.from(sampleAddr.slice(2), 'hex');
    const addrField1 = new Uint8Array(Buffer.concat([Buffer.from([0x0a, binBytes.length]), binBytes]));
    assert.equal(OneKeyProtocol.decodeEthereumAddress(addrField1).address.toLowerCase(), sampleAddr.toLowerCase());

    // Decode EthereumMessageSignature (field 2 = 65-byte sig with v=0 -> normalized v=27; field 3 = string address)
    const fakeSig = Buffer.alloc(65, 0x11);
    fakeSig[64] = 0;
    const sigMsgPayload = new Uint8Array(Buffer.concat([
        Buffer.from([0x12, 65]), fakeSig,
        Buffer.from([0x1a, strBytes.length]), strBytes
    ]));
    const decodedSig = OneKeyProtocol.decodeEthereumMessageSignature(sigMsgPayload);
    assert.equal(decodedSig.address, sampleAddr);
    assert.equal(decodedSig.v, 27);
    assert.equal(decodedSig.r.length, 66);
    assert.equal(decodedSig.s.length, 66);
    assert.equal(decodedSig.signatureHex.length, 132);
});

test('Vault EIP-191 personal_sign verification succeeds for owner and rejects wrong signer or tampered params', async () => {
    const ownerWallet = new quais.Wallet('0x' + crypto.randomBytes(32).toString('hex'));
    const attackerWallet = new quais.Wallet('0x' + crypto.randomBytes(32).toString('hex'));
    const params = {
        chainId: 9,
        vaultAddress: '0x0011223344556677889900112233445566778899',
        toAddress: '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1',
        amountWei: 2500000000000000000n,
        nonce: 3n,
        deadline: 1899999999n
    };
    const message = VaultCore.buildVaultTransferMessage(params);
    const signatureHex = await ownerWallet.signMessage(message);

    const ok = VaultCore.verifyVaultSignatureLocally({
        message,
        signatureHex,
        expectedOwner: ownerWallet.address
    });
    assert.equal(ok.valid, true);
    assert.equal(ok.recovered.toLowerCase(), ownerWallet.address.toLowerCase());

    // Wrong expected owner must fail
    const wrongOwner = VaultCore.verifyVaultSignatureLocally({
        message,
        signatureHex,
        expectedOwner: attackerWallet.address
    });
    assert.equal(wrongOwner.valid, false);

    // Tampered amount must fail
    const tamperedMsg = VaultCore.buildVaultTransferMessage({ ...params, amountWei: 9999999999999999999n });
    const tamperedCheck = VaultCore.verifyVaultSignatureLocally({
        message: tamperedMsg,
        signatureHex,
        expectedOwner: ownerWallet.address
    });
    assert.equal(tamperedCheck.valid, false);
});

test('createRelayerSigner produces a quais.Wallet matching QuaiHDWallet Cyprus-1 main address', async () => {
    const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const expected = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase)).getNextAddressSync(0, quais.Zone.Cyprus1);
    const { signer, address } = await VaultCore.createRelayerSigner(phrase, {});
    assert.ok(signer instanceof quais.Wallet);
    assert.equal(address, expected.address);
    assert.equal(signer.address, expected.address);
});

test('storage saveOneKeyVaultWalletEnv / loadWalletEnv persists Relayer + OneKey Owner + optional Vault address', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-vault-test-'));
    const prevDir = process.env.WALLET_DATA_DIR;
    try {
        process.env.WALLET_DATA_DIR = tmpDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/storage')];
        const storage = require('../core/storage');

        // 1. Pre-deploy (vaultAddress not deployed yet)
        storage.saveOneKeyVaultWalletEnv({
            encryptedSeed: 'abc123',
            salt: '00'.repeat(16),
            iv: '11'.repeat(12),
            cipherAlgo: 'aes-256-gcm',
            authTag: '22'.repeat(16),
            relayerAddress: '0x0040B9F32C399e9a867A54DD68E578C469536cD4',
            vaultAddress: '',
            vaultOwnerEth: '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01',
            vaultOwnerPath: "m/44'/60'/0'/0/0",
            vaultUsePassphrase: true,
            model: 'Classic 1S',
            label: 'Meu 1S',
            firmwareVersion: '3.10.0'
        });

        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(storage.isOneKeyVaultWallet(), true);
        assert.equal(storage.isHardwareWallet(), false);
        assert.equal(process.env.MAIN_ADDRESS, '0x0040B9F32C399e9a867A54DD68E578C469536cD4');
        assert.equal(process.env.DERIVED_ADDRESS, undefined);
        const hwPre = storage.getHardwareMetadata();
        assert.equal(hwPre.vaultOwnerEth, '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01');
        assert.equal(hwPre.vaultUsePassphrase, true);
        assert.equal(hwPre.vaultAddress, null);
        assert.equal(hwPre.vaultDeployed, false);

        // 2. Post-deploy / attach existing vault
        storage.saveOneKeyVaultWalletEnv({
            encryptedSeed: 'abc123',
            salt: '00'.repeat(16),
            iv: '11'.repeat(12),
            cipherAlgo: 'aes-256-gcm',
            authTag: '22'.repeat(16),
            relayerAddress: '0x0040B9F32C399e9a867A54DD68E578C469536cD4',
            vaultAddress: '0x0011223344556677889900112233445566778899',
            vaultOwnerEth: '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01',
            vaultOwnerPath: "m/44'/60'/0'/0/0",
            vaultUsePassphrase: true,
            model: 'Classic 1S',
            label: 'Meu 1S',
            firmwareVersion: '3.10.0'
        });

        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(process.env.DERIVED_ADDRESS, '0x0011223344556677889900112233445566778899');
        assert.equal(storage.getHardwareMetadata().vaultAddress, '0x0011223344556677889900112233445566778899');
        assert.equal(storage.getHardwareMetadata().vaultDeployed, true);

        storage.removeWalletEnv();
        assert.equal(storage.loadWalletEnv(), false);
    } finally {
        if (prevDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevDir;
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('LedgerProtocol pure-JS SHA-256, HMAC-SHA256, and AES-128-CBC match Node crypto bit-for-bit', () => {
    const msg = Buffer.from('Quai Network Ledger SCP test message 1234567890!', 'utf8');
    const key = crypto.randomBytes(16);
    const iv = crypto.randomBytes(16);
    const plaintext = crypto.randomBytes(48); // multiple of 16 bytes

    // SHA-256
    const expectedSha = crypto.createHash('sha256').update(msg).digest('hex');
    assert.equal(LedgerProtocol.bytesToHex(LedgerProtocol.sha256(msg)), expectedSha);

    // HMAC-SHA256
    const expectedHmac = crypto.createHmac('sha256', key).update(msg).digest('hex');
    assert.equal(LedgerProtocol.bytesToHex(LedgerProtocol.hmacSha256(key, msg)), expectedHmac);

    // AES-128-CBC (no padding)
    const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
    cipher.setAutoPadding(false);
    const expectedEnc = Buffer.concat([cipher.update(plaintext), cipher.final()]).toString('hex');

    const actualEnc = LedgerProtocol.aes128CbcEncryptNoPadding(key, iv, plaintext);
    assert.equal(LedgerProtocol.bytesToHex(actualEnc), expectedEnc);

    const actualDec = LedgerProtocol.aes128CbcDecryptNoPadding(key, iv, actualEnc);
    assert.equal(LedgerProtocol.bytesToHex(actualDec), plaintext.toString('hex'));
});

test('LedgerProtocol pure-JS secp256k1 pubkey, ECDH shared secret, and DER ECDSA match quais.SigningKey', () => {
    const privA = crypto.randomBytes(32);
    const privB = crypto.randomBytes(32);
    const skA = new quais.SigningKey('0x' + privA.toString('hex'));
    const skB = new quais.SigningKey('0x' + privB.toString('hex'));

    // Public keys (uncompressed and compressed)
    assert.equal('0x' + LedgerProtocol.bytesToHex(LedgerProtocol.secpGetPublicKey(privA, false)), skA.publicKey);
    assert.equal('0x' + LedgerProtocol.bytesToHex(LedgerProtocol.secpGetPublicKey(privA, true)), skA.compressedPublicKey);

    // ECDH shared secret symmetry & match with quais.SigningKey (both compressed and uncompressed)
    const sharedAB = LedgerProtocol.secpGetSharedSecret(privA, LedgerProtocol.secpGetPublicKey(privB, false), true);
    const sharedBA = LedgerProtocol.secpGetSharedSecret(privB, LedgerProtocol.secpGetPublicKey(privA, true), true);
    const sharedABUncompressed = LedgerProtocol.secpGetSharedSecret(privA, LedgerProtocol.secpGetPublicKey(privB, false), false);
    assert.deepEqual(sharedAB, sharedBA);
    assert.equal('0x' + LedgerProtocol.bytesToHex(sharedABUncompressed), skA.computeSharedSecret(skB.publicKey));
    assert.equal('0x' + LedgerProtocol.bytesToHex(sharedAB), '0x' + LedgerProtocol.compressPublicKeyHex(skA.computeSharedSecret(skB.publicKey)));

    // DER canonical ECDSA signature parses cleanly and verifies against pubkey A
    const hash = LedgerProtocol.sha256(Buffer.from('Ledger SCP master certificate payload'));
    const der = LedgerProtocol.secpSignDerCanonical(hash, privA);
    assert.equal(der[0], 0x30);
    // Extract r and s from ASN.1 DER
    assert.equal(der[2], 0x02);
    const rLen = der[3];
    const rBytes = der.subarray(4, 4 + rLen);
    assert.equal(der[4 + rLen], 0x02);
    const sLen = der[5 + rLen];
    const sBytes = der.subarray(6 + rLen, 6 + rLen + sLen);

    const pad32 = (b) => {
        const clean = b[0] === 0x00 && b.length === 33 ? b.subarray(1) : b;
        const out = new Uint8Array(32);
        out.set(clean, 32 - clean.length);
        return '0x' + LedgerProtocol.bytesToHex(out);
    };
    const rHex = pad32(rBytes);
    const sHex = pad32(sBytes);
    const digestHex = '0x' + LedgerProtocol.bytesToHex(hash);
    const addrA = quais.computeAddress(skA.publicKey);
    const rec0 = quais.recoverAddress(digestHex, { r: rHex, s: sHex, yParity: 0 });
    const rec1 = quais.recoverAddress(digestHex, { r: rHex, s: sHex, yParity: 1 });
    assert.ok(
        rec0.toLowerCase() === addrA.toLowerCase() || rec1.toLowerCase() === addrA.toLowerCase(),
        'DER ECDSA signature must recover exact signer address'
    );
});

test('LedgerProtocol HID 64-byte framing, SCP v3 wrap/unwrap, and parseAppList work cleanly', () => {
    // 1. Multi-frame HID APDU round-trip (> 150 bytes)
    const apdu = new Uint8Array(175);
    for (let i = 0; i < apdu.length; i++) apdu[i] = (i * 13) & 0xff;
    const frames = LedgerProtocol.wrapHidApduFrames(apdu);
    assert.equal(frames.length, 3);
    assert.equal(frames[0].length, 64);
    assert.deepEqual(LedgerProtocol.unwrapHidApduFrames(frames), apdu);

    // 2. SCP v3 wrap / unwrap round-trip and MAC verification
    const senderScp = new LedgerProtocol.LedgerSecureChannel();
    const receiverScp = new LedgerProtocol.LedgerSecureChannel();
    const encKey = crypto.randomBytes(16);
    const macKey = crypto.randomBytes(16);
    for (const s of [senderScp, receiverScp]) {
        s.scpVersion = 3;
        s.encKey = new Uint8Array(encKey);
        s.macKey = new Uint8Array(macKey);
        s.encIv = new Uint8Array(16);
        s.macIv = new Uint8Array(16);
        s.secure = true;
    }
    const plain = new Uint8Array([0x0c, 0x04, 0x51, 0x75, 0x61, 0x69]);
    const wrapped = senderScp.wrap(plain);
    assert.deepEqual(receiverScp.unwrap(wrapped), plain);

    // Tampered MAC must throw
    const bad = new Uint8Array(wrapped);
    bad[bad.length - 1] ^= 0xff;
    assert.throws(() => receiverScp.unwrap(bad), /Invalid SCP MAC/);

    // 3. parseAppList structured binary parser
    const buildEntry = (name) => {
        const nb = Buffer.from(name, 'ascii');
        const entrySize = 1 + 4 + 32 + 32 + 1 + nb.length;
        return Buffer.concat([
            Buffer.from([entrySize]),
            Buffer.alloc(4, 0),
            Buffer.alloc(32, 0xaa),
            Buffer.alloc(32, 0xbb),
            Buffer.from([nb.length]),
            nb
        ]);
    };
    const appData = new Uint8Array(Buffer.concat([Buffer.from([0x01]), buildEntry('Ethereum'), buildEntry('Quai')]));
    assert.deepEqual(LedgerProtocol.parseAppList(appData), ['Ethereum', 'Quai']);
});

test('Ledger native Quai Protobuf signing (E0 04 chunking + EIP-155 v) produces valid signed QuaiTransaction', async () => {
    const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const hdWallet = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase));
    const addrInfo = await hdWallet.getNextAddress(0, quais.Zone.Cyprus1);
    const signingKey = new quais.SigningKey(hdWallet.getPrivateKey(addrInfo.address));

    const txParams = {
        from: addrInfo.address,
        to: '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1',
        valueWei: 500000000000000000n,
        gasPrice: 1000000000n,
        gasLimit: 21000n,
        nonce: 2,
        chainId: 9,
        data: '0x'
    };

    const { rawTxHex, unsignedHash } = serializeUnsignedQuaiProtoTx(txParams);
    assert.ok(rawTxHex.length > 40);

    // Mock Ledger Quai app transport receiving E0 04 chunks
    const receivedChunks = [];
    const mockTransport = {
        async open() {},
        async close() {},
        async send(cla, ins, p1, p2, data) {
            if (cla === 0xb0 && ins === 0x01) {
                // getCurrentApp -> "Quai" v1.0.0
                return new Uint8Array([1, 4, ...Buffer.from('Quai'), 5, ...Buffer.from('1.0.0'), 1, 0]);
            }
            if (cla === 0xe0 && ins === 0x04) {
                receivedChunks.push({ p1, data: new Uint8Array(data) });
                // Reassemble path + rawTx and sign keccak256(rawTx) with EIP-155 v
                const full = Buffer.concat(receivedChunks.map(c => Buffer.from(c.data)));
                const numPath = full[0];
                const rawTx = full.subarray(1 + numPath * 4);
                const digest = quais.keccak256(rawTx);
                const sig = signingKey.sign(digest);
                const eip155V = 9 * 2 + 35 + sig.yParity; // 53 or 54
                return new Uint8Array(Buffer.concat([
                    Buffer.from([eip155V]),
                    Buffer.from(sig.r.slice(2), 'hex'),
                    Buffer.from(sig.s.slice(2), 'hex')
                ]));
            }
            throw new Error(`Unexpected mock APDU ${cla.toString(16)} ${ins.toString(16)}`);
        }
    };

    const session = new LedgerProtocol.LedgerQuaiSession(mockTransport);
    const ledgerSig = await session.signProtoTransaction(`m/44'/994'/0'/0/${addrInfo.index}`, rawTxHex, 9);
    assert.ok(ledgerSig.v === 53 || ledgerSig.v === 54);
    assert.ok(ledgerSig.yParity === 0 || ledgerSig.yParity === 1);

    const assembled = assembleSignedQuaiProtoTx({
        txParams,
        r: ledgerSig.r,
        s: ledgerSig.s,
        yParity: ledgerSig.yParity
    });
    assert.equal(assembled.unsignedHash, unsignedHash);
    assert.equal(assembled.recoveredAddress.toLowerCase(), addrInfo.address.toLowerCase());
    assert.ok(assembled.signedTx.startsWith('0x') && assembled.signedTx.length > 120);

    // Verify broadcastSignedTx passes (zone, signedTx) in quais argument order
    let capturedArgs = null;
    await broadcastSignedTx(assembled.signedTx, {
        async broadcastTransaction(zone, raw) {
            capturedArgs = { zone, raw };
            return { hash: '0x00deadbeef' };
        }
    });
    assert.equal(capturedArgs.zone, quais.Zone.Cyprus1);
    assert.equal(capturedArgs.raw, assembled.signedTx);

    // Mismatched expected sender must fail verification
    assert.throws(() => {
        assembleSignedQuaiProtoTx({
            txParams: { ...txParams, from: '0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1' },
            r: ledgerSig.r,
            s: ledgerSig.s,
            yParity: ledgerSig.yParity
        });
    }, /Ledger signature recovered/);
});

test('storage saveLedgerWalletEnv / loadWalletEnv and downloaded Ledger Quai APDU binaries are valid', () => {
    // Check downloaded APDU binaries
    for (const file of ['quai-nanos2.apdu', 'quai-flex.apdu', 'quai-stax.apdu']) {
        const fullPath = path.join(__dirname, '..', 'public', 'ledger-apps', file);
        assert.ok(fs.existsSync(fullPath), `${file} should exist`);
        const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
        assert.ok(lines.length > 500, `${file} should contain full APDU script`);
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-ledger-test-'));
    const prevDir = process.env.WALLET_DATA_DIR;
    try {
        process.env.WALLET_DATA_DIR = tmpDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/storage')];
        const storage = require('../core/storage');

        storage.saveLedgerWalletEnv({
            mainAddress: '0x000B2E36297c1b133Ca1DCA9881Dc820018f1F79',
            mainDerivationPath: "m/44'/994'/0'/0/139",
            derivedAddress: '0x0011223344556677889900112233445566778899',
            derivedDerivationPath: "m/44'/994'/0'/0/42",
            model: 'Nano S Plus',
            label: 'Ledger Nano S Plus'
        });

        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(storage.isLedgerWallet(), true);
        assert.equal(storage.isHardwareWallet(), true);
        assert.equal(process.env.ENCRYPTED_SEED_PHRASE, undefined);
        const hw = storage.getHardwareMetadata();
        assert.equal(hw.vendor, 'Ledger');
        assert.equal(hw.model, 'Nano S Plus');
        assert.equal(hw.signingReady, true);
        assert.equal(hw.mainDerivationPath, "m/44'/994'/0'/0/139");
        assert.equal(hw.derivedDerivationPath, "m/44'/994'/0'/0/42");

        // Also test Passphrase-only Ledger restore (no mainAddress)
        storage.saveLedgerWalletEnv({
            derivedAddress: '0x0011223344556677889900112233445566778899',
            derivedDerivationPath: "m/44'/994'/0'/0/42",
            model: 'Nano S Plus'
        });
        assert.equal(storage.loadWalletEnv(), true);
        assert.equal(storage.isLedgerWallet(), true);
        assert.equal(process.env.MAIN_ADDRESS, undefined);
        assert.equal(process.env.DERIVED_ADDRESS, '0x0011223344556677889900112233445566778899');

        storage.removeWalletEnv();
        assert.equal(storage.loadWalletEnv(), false);
    } finally {
        if (prevDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevDir;
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('LedgerNodeHIDTransport selects Windows 0xffa0 endpoint, prepends 0x00 report ID, and exchanges APDUs cleanly', async () => {
    const EventEmitter = require('events');
    const mockDevices = [
        { vendorId: 0x1234, productId: 0x0001, usagePage: 0xffa0, path: 'other' },
        { vendorId: 0x2c97, productId: 0x5011, usagePage: 0xf1d0, interface: 1, product: 'Nano S Plus', path: 'ledger-fido' },
        { vendorId: 0x2c97, productId: 0x5011, usagePage: 0xffa0, interface: 0, product: 'Nano S Plus', path: 'ledger-apdu' }
    ];
    const picked = selectLedgerHidDevice(mockDevices);
    assert.equal(picked.path, 'ledger-apdu');

    const writtenPackets = [];
    let closed = false;

    class MockHidDevice extends EventEmitter {
        constructor(devPath) {
            super();
            assert.equal(devPath, 'ledger-apdu');
        }
        write(packet) {
            writtenPackets.push(packet);
            // Simulate Windows 65-byte incoming HID response (leading 0x00 report ID + 64-byte Ledger frame)
            // Respond to B0 01 00 00 (getCurrentApp -> "Quai" v1.0.0 + SW 9000)
            const replyPayload = new Uint8Array([1, 4, ...Buffer.from('Quai'), 5, ...Buffer.from('1.0.0'), 1, 0, 0x90, 0x00]);
            const replyFrames = LedgerProtocol.wrapHidApduFrames(replyPayload);
            setImmediate(() => {
                for (const f of replyFrames) {
                    const withReportId = Buffer.concat([Buffer.from([0x00]), Buffer.from(f)]);
                    this.emit('data', withReportId);
                }
            });
            return packet.length;
        }
        close() {
            closed = true;
        }
    }

    const mockHidModule = {
        devices: () => mockDevices,
        HID: MockHidDevice
    };

    const transport = new LedgerNodeHIDTransport({ hidModule: mockHidModule });
    const session = new LedgerProtocol.LedgerQuaiSession(transport);
    const info = await session.connect();
    assert.equal(info.model, 'Nano S Plus');

    const app = await session.getCurrentApp();
    assert.deepEqual(app, { name: 'Quai', version: '1.0.0' });
    assert.equal(writtenPackets.length, 1);
    assert.equal(writtenPackets[0].length, 65, 'Should prepend 0x00 Report ID for Windows node-hid');
    assert.equal(writtenPackets[0][0], 0x00);

    await session.disconnect();
    assert.equal(closed, true);
});

test('Qi wallet derivation matches quais QiHDWallet BIP-44 969\' & BIP-47 Payment Code standard', async () => {
    const qi = require('../core/qi');
    const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
    const passphrase = 'pelagus-qi-passphrase';

    const mainQi = await qi.deriveQiWallet(phrase, '');
    assert.equal(qi.isValidPaymentCode(mainQi.paymentCode), true, 'Main BIP-47 payment code should be valid');
    assert.equal(mainQi.paymentCode.startsWith('PM8T'), true);
    assert.equal(qi.isValidQiAddress(mainQi.receiveAddress), true, 'Derived receive address must be a valid Qi address');
    assert.equal(quais.getZoneForAddress(mainQi.receiveAddress), quais.Zone.Cyprus1);

    // Deterministic parity with direct quais.QiHDWallet
    const expectedWallet = quais.QiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(phrase));
    assert.equal(mainQi.paymentCode, expectedWallet.getPaymentCode(0));

    // Passphrase produces distinct Payment Code & Qi address
    const passQi = await qi.deriveQiWallet(phrase, passphrase);
    assert.equal(qi.isValidPaymentCode(passQi.paymentCode), true);
    assert.notEqual(passQi.paymentCode, mainQi.paymentCode);
    assert.notEqual(passQi.receiveAddress, mainQi.receiveAddress);
});

test('Pelagus 1.0 Qi conversion slippage, refund payload, wQI calldata, and unit formatting match spec', () => {
    const qi = require('../core/qi');

    // Mainnet Pelagus 1.0 contract addresses
    assert.equal(qi.MAILBOX_CONTRACT_ADDRESS, '0x004C82298b3ED69a949008d7037918B13A4260c5');
    assert.equal(qi.WRAPPED_QI_CONTRACT_ADDRESS, '0x002b2596EcF05C93a31ff916E8b456DF6C77c750');
    assert.equal(qi.WRAPPED_QI_CONTRACT_ADDRESS_BYTES.length, 20);

    // Slippage 100 bps (1%) -> 0x0064 big-endian
    assert.equal(qi.encodeQuaiToQiSlippageHex(100), '0x0064');
    assert.equal(qi.encodeQuaiToQiSlippageHex(500), '0x01f4');

    // Qi -> QUAI conversion data: 2-byte BE slippage + 20-byte Qi refund address
    const refundQiAddr = '0x0090000000000000000000000000000000000001';
    const combined = qi.encodeQiToQuaiConversionData(100, refundQiAddr);
    assert.equal(combined.length, 22);
    assert.equal(Buffer.from(combined.subarray(0, 2)).toString('hex'), '0064');
    assert.equal('0x' + Buffer.from(combined.subarray(2)).toString('hex'), refundQiAddr);

    // wQI calldata encoding (claimDeposit & unwrapQi)
    const claimData = qi.encodeClaimWrappedQiData();
    assert.equal(claimData.startsWith('0x'), true);
    assert.equal(claimData.length, 10); // 4-byte selector

    const unwrapEncoded = qi.encodeUnwrapQiData(refundQiAddr, '2.5');
    assert.equal(unwrapEncoded.data.startsWith('0x'), true);
    assert.equal(unwrapEncoded.amountWei, quais.parseQuai('2.5'));
    assert.equal(unwrapEncoded.gasLimit, 1100000n);

    // wQI ERC-20 transfer(address,uint256) calldata encoding (selector 0xa9059cbb)
    const destQuaiAddr = '0x0010000000000000000000000000000000000001';
    const transferEncoded = qi.encodeTransferWqiData(destQuaiAddr, '12.5');
    assert.equal(transferEncoded.data.startsWith('0xa9059cbb'), true);
    assert.equal(transferEncoded.amountWei, quais.parseQuai('12.5'));
    assert.equal(transferEncoded.gasLimit, 100000n);
    assert.throws(() => qi.encodeTransferWqiData(refundQiAddr, '1'), /Invalid destination QUAI address/i);

    // Qi formatting & parsing (3 decimals: 1 Qi = 1000 qits)
    assert.equal(qi.formatQiExact(1000n), '1');
    assert.equal(qi.formatQiExact(1250n), '1.25');
    assert.equal(qi.formatQiExact(5n), '0.005');
    assert.equal(qi.parseQiAmount('1,25'), 1250n);
});

test('Companion Qi wallet encrypts seed with AES-256-GCM and public cache never leaks secrets', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-qi-test-'));
    const prevDir = process.env.WALLET_DATA_DIR;
    process.env.WALLET_DATA_DIR = tmpDir;

    try {
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/qi')];
        const qi = require('../core/qi');
        const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

        assert.equal(qi.hasCompanionQiWallet(), false);
        const saved = await qi.saveCompanionQiWallet({
            seedPhrase: phrase,
            password: 'StrongQiPassword123!'
        });
        assert.equal(qi.hasCompanionQiWallet(), true);
        assert.equal(qi.isValidPaymentCode(saved.paymentCode), true);
        assert.equal(qi.isValidQiAddress(saved.receiveAddress), true);

        // Verify plaintext seed is NEVER stored on disk in either file
        const encFileContent = fs.readFileSync(path.join(tmpDir, 'qi-companion.enc.json'), 'utf8');
        const cacheFileContent = fs.readFileSync(path.join(tmpDir, 'qi-public-cache.json'), 'utf8');
        assert.equal(encFileContent.includes('abandon abandon'), false);
        assert.equal(cacheFileContent.includes('abandon abandon'), false);

        // Decrypt with correct password succeeds; wrong password fails
        assert.equal(qi.decryptCompanionQiSeed('StrongQiPassword123!'), phrase);
        assert.throws(() => qi.decryptCompanionQiSeed('WrongPassword!'));

        // Cleanup
        qi.removeCompanionQiWallet();
        qi.clearQiPublicCache();
        assert.equal(qi.hasCompanionQiWallet(), false);
    } finally {
        if (prevDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/qi')];
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('Ledger Quai Qi APDU binaries (Nano S Plus, Flex, Stax) authorize 44\'/969\' & 47\'/969\' while preserving Quai EVM app', () => {
    const appsDir = path.join(__dirname, '..', 'public', 'ledger-apps');

    // 1. Existing Quai EVM app binaries remain preserved and intact
    for (const file of ['quai-nanos2.apdu', 'quai-flex.apdu', 'quai-stax.apdu']) {
        const full = path.join(appsDir, file);
        assert.ok(fs.existsSync(full), `Preserved EVM binary missing: ${file}`);
        assert.ok(fs.statSync(full).size > 50000, `Preserved EVM binary too small: ${file}`);
    }

    // 2. New standalone "Quai Qi" binaries exist and authorize both 44'/969' and 47'/969'
    const hexQuaiQiName = Buffer.from('Quai Qi', 'ascii').toString('hex'); // 51756169205169
    for (const file of ['quai-qi-nanos2.apdu', 'quai-qi-flex.apdu', 'quai-qi-stax.apdu']) {
        const full = path.join(appsDir, file);
        assert.ok(fs.existsSync(full), `Quai Qi binary missing: ${file}`);
        const content = fs.readFileSync(full, 'utf8').toLowerCase();
        const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
        assert.ok(lines.length >= 100, `${file} should have >= 100 APDU lines, got ${lines.length}`);
        assert.ok(content.includes(hexQuaiQiName), `${file} must target app name "Quai Qi"`);
        assert.ok(content.includes('8000002c800003c9'), `${file} must authorize BIP-44 path 44'/969'`);
        assert.ok(content.includes('8000002f800003c9'), `${file} must authorize BIP-47 path 47'/969'`);
    }

    // 3. detectLedgerModel exposes both apduFile (Quai EVM) and qiApduFile (Quai Qi)
    const nanos2 = LedgerProtocol.detectLedgerModel(0x5011, 'Nano S Plus');
    assert.equal(nanos2.apduFile, '/ledger-apps/quai-nanos2.apdu');
    assert.equal(nanos2.qiApduFile, '/ledger-apps/quai-qi-nanos2.apdu');
    const flex = LedgerProtocol.detectLedgerModel(0x7011, 'Ledger Flex');
    assert.equal(flex.qiApduFile, '/ledger-apps/quai-qi-flex.apdu');
    const stax = LedgerProtocol.detectLedgerModel(0x6011, 'Ledger Stax');
    assert.equal(stax.qiApduFile, '/ledger-apps/quai-qi-stax.apdu');
});

test('Ledger Native Qi engine matches Pelagus Payment Code, BIP-44 Cyprus-1 address, and public-only storage', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-ledger-qi-test-'));
    const prevDir = process.env.WALLET_DATA_DIR;
    process.env.WALLET_DATA_DIR = tmpDir;

    try {
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/qi')];
        delete require.cache[require.resolve('../core/ledger-qi')];
        const ledgerQi = require('../core/ledger-qi');

        const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
        const mnemonic = quais.Mnemonic.fromPhrase(phrase);
        const refQi = quais.QiHDWallet.fromMnemonic(mnemonic);
        const refPaymentCode = refQi.getPaymentCode(0);
        const refRecvAddr = (await refQi.getNextAddress(0, quais.Zone.Cyprus1)).address;

        // Simulate public keys + chainCodes exported by Ledger "Quai Qi" INS 0x02
        const root = quais.HDNodeWallet.fromMnemonic(mnemonic, 'm');
        const acct44 = root.derivePath("44'/969'/0'");
        const acct47 = root.derivePath("47'/969'/0'");

        assert.equal(
            ledgerQi.buildPaymentCodeFromBip47(acct47.publicKey, acct47.chainCode),
            refPaymentCode,
            'BIP-47 Payment Code from Ledger pubkey+chainCode must match QiHDWallet 100%'
        );

        const batch = ledgerQi.deriveLedgerQiBip44Batch(acct44.publicKey, acct44.chainCode, { account: 0, change: 0, count: 5 });
        assert.equal(batch.addresses[0].address, refRecvAddr, 'First Cyprus-1 Qi address must match QiHDWallet 100%');

        // Parse counterparty Payment Code + derive stealth address via shared secret
        const parsedPc = ledgerQi.parseCounterpartyPaymentCode(refPaymentCode);
        assert.equal(parsedPc.notifPub65Hex.length, 132); // 0x04 + 64B
        const fakeSecret = crypto.createHash('sha256').update('test-ecdh-secret').digest('hex');
        const stealth = ledgerQi.deriveStealthQiFromSharedSecret(acct47.deriveChild(0).publicKey, fakeSecret);
        assert.equal(stealth.pubKey.length, 68); // 0x + 33B compressed
        assert.equal(stealth.address.length, 42);

        // Save public-only Ledger Qi slot and verify ZERO private keys / seed on disk
        assert.equal(ledgerQi.hasLedgerQiLinked(), false);
        const saved = ledgerQi.saveLedgerQiSlot({
            slot: 'main',
            account: 0,
            bip44PublicKey: acct44.publicKey,
            bip44ChainCode: acct44.chainCode,
            bip47PublicKey: acct47.publicKey,
            bip47ChainCode: acct47.chainCode
        });
        assert.equal(ledgerQi.hasLedgerQiLinked(), true);
        assert.equal(saved.paymentCode, refPaymentCode);
        assert.equal(saved.receiveAddress, refRecvAddr);

        const rawJson = fs.readFileSync(path.join(tmpDir, 'qi-ledger.json'), 'utf8');
        assert.equal(rawJson.includes('abandon'), false);
        assert.equal(rawJson.includes(acct44.privateKey.slice(2)), false);
        assert.equal(rawJson.includes(acct47.privateKey.slice(2)), false);

        ledgerQi.removeLedgerQiStore();
        assert.equal(ledgerQi.hasLedgerQiLinked(), false);
    } finally {
        if (prevDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/qi')];
        delete require.cache[require.resolve('../core/ledger-qi')];
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('Ledger Native Qi MuSig2 Round 2 + Schnorr verification assembles and validates QiTransaction', async () => {
    const ledgerQi = require('../core/ledger-qi');
    const { schnorr, secp256k1 } = require('@noble/curves/secp256k1');
    const N = secp256k1.CURVE.n;
    const mod = (a) => ((a % N) + N) % N;
    const toBig = (b) => BigInt('0x' + Buffer.from(b).toString('hex'));
    const toHex32 = (v) => '0x' + v.toString(16).padStart(64, '0');

    // Create 2 input keypairs
    const d0 = BigInt('0x1111111111111111111111111111111111111111111111111111111111111111');
    const d1 = BigInt('0x2222222222222222222222222222222222222222222222222222222222222222');
    const P0 = secp256k1.ProjectivePoint.BASE.multiply(d0).toRawBytes(true);
    const P1 = secp256k1.ProjectivePoint.BASE.multiply(d1).toRawBytes(true);
    const pubKeysHex = ['0x' + Buffer.from(P0).toString('hex'), '0x' + Buffer.from(P1).toString('hex')];

    // Build a minimal 2-input unsigned QiTransaction
    const tx = new quais.QiTransaction();
    tx.chainId = 9;
    tx.txInputs = [
        { txhash: '0x' + 'aa'.repeat(32), index: 0, pubkey: pubKeysHex[0] },
        { txhash: '0x' + 'bb'.repeat(32), index: 1, pubkey: pubKeysHex[1] }
    ];
    tx.txOutputs = [{ address: '0x0090000000000000000000000000000000000001', denomination: 6 }];
    const txHashHex = quais.keccak256(tx.unsignedSerialized);

    // Simulate Ledger INS 0x06 deterministic nonces
    const k1 = [0x3333333333333333333333333333333333333333333333333333333333333333n, 0x5555555555555555555555555555555555555555555555555555555555555555n];
    const k2 = [0x4444444444444444444444444444444444444444444444444444444444444444n, 0x6666666666666666666666666666666666666666666666666666666666666666n];
    const pubNoncesHex = [0, 1].map(i => {
        const R1 = secp256k1.ProjectivePoint.BASE.multiply(k1[i]).toRawBytes(true);
        const R2 = secp256k1.ProjectivePoint.BASE.multiply(k2[i]).toRawBytes(true);
        return '0x' + Buffer.from(Buffer.concat([R1, R2])).toString('hex');
    });

    const r2 = ledgerQi.computeMuSig2Round2Params({ txHashHex, inputPubKeysHex: pubKeysHex, pubNoncesHex });
    const b = toBig(Buffer.from(r2.bCoeffHex.slice(2), 'hex'));
    const e = toBig(Buffer.from(r2.eChalHex.slice(2), 'hex'));
    const negR = (r2.flags & 1) !== 0;
    const negQ = (r2.flags & 2) !== 0;

    // Simulate Ledger INS 0x07 partial signatures: s_i = (negR ? -k1 : k1) + b*(negR ? -k2 : k2) + e*a_i*(negQ ? -d : d)
    const privs = [d0, d1];
    const partialSigsHex = [0, 1].map(i => {
        const a = toBig(Buffer.from(r2.aCoeffsHex[i].slice(2), 'hex'));
        const k1Eff = negR ? mod(-k1[i]) : k1[i];
        const k2Eff = negR ? mod(-k2[i]) : k2[i];
        const dEff = negQ ? mod(-privs[i]) : privs[i];
        const s = mod(k1Eff + mod(b * k2Eff) + mod(mod(e * a) * dEff));
        return toHex32(s);
    });

    const mockProvider = {
        broadcastTransaction: async (zone, serialized) => {
            assert.equal(zone, quais.Zone.Cyprus1);
            assert.ok(serialized && serialized.startsWith('0x'));
            return { hash: '0x' + '99'.repeat(32) };
        }
    };

    const res = await ledgerQi.finalizeAndBroadcastLedgerQiTx({
        unsignedTxPayload: { chainId: 9, txInputs: tx.txInputs, txOutputs: tx.txOutputs, dataHex: null },
        txHashHex,
        inputPubKeysHex: pubKeysHex,
        pubNoncesHex,
        partialSigsHex,
        provider: mockProvider
    });
    assert.equal(res.hash, '0x' + '99'.repeat(32));
    assert.equal(res.signature.length, 130); // 0x + 64B Schnorr sig

    // Tampered partial sig MUST be rejected before broadcast
    await assert.rejects(
        () => ledgerQi.finalizeAndBroadcastLedgerQiTx({
            unsignedTxPayload: { chainId: 9, txInputs: tx.txInputs, txOutputs: tx.txOutputs, dataHex: null },
            txHashHex,
            inputPubKeysHex: pubKeysHex,
            pubNoncesHex,
            partialSigsHex: ['0x' + '00'.repeat(31) + '01', partialSigsHex[1]],
            provider: mockProvider
        }),
        /partial signature #0 failed verification/i
    );

    // Single-input BIP-340 Schnorr path
    const tx1 = new quais.QiTransaction();
    tx1.chainId = 9;
    tx1.txInputs = [{ txhash: '0x' + 'cc'.repeat(32), index: 0, pubkey: pubKeysHex[0] }];
    tx1.txOutputs = [{ address: '0x0090000000000000000000000000000000000001', denomination: 6 }];
    const tx1Hash = quais.keccak256(tx1.unsignedSerialized);
    const sig1 = '0x' + Buffer.from(schnorr.sign(tx1Hash.slice(2), d0.toString(16).padStart(64, '0'))).toString('hex');
    const res1 = await ledgerQi.finalizeAndBroadcastLedgerQiTx({
        unsignedTxPayload: { chainId: 9, txInputs: tx1.txInputs, txOutputs: tx1.txOutputs, dataHex: null },
        txHashHex: tx1Hash,
        inputPubKeysHex: [pubKeysHex[0]],
        signatureHex: sig1,
        provider: mockProvider
    });
    assert.equal(res1.signature, sig1);
});

test('LedgerProtocol.isQiScopedAddressHex detects Qi (0x0080..0x00ff) vs QUAI (0x0000..0x007f) addresses and routes Protobuf conversion TXs', async () => {
    const LedgerProtocol = require('../core/ledger-protocol');
    assert.equal(LedgerProtocol.isQiScopedAddressHex('0x00f75961936d2aaFbbD238891f530147faD2916c'), true);
    assert.equal(LedgerProtocol.isQiScopedAddressHex('0x0080000000000000000000000000000000000000'), true);
    assert.equal(LedgerProtocol.isQiScopedAddressHex('0x007f000000000000000000000000000000000000'), false);
    assert.equal(LedgerProtocol.isQiScopedAddressHex('0x003d09d08Fd59241EB1C9EA4F450A1dD11a0adf1'), false);
    assert.equal(LedgerProtocol.isQiScopedAddressHex('0x01f75961936d2aaFbbD238891f530147faD2916c'), false);

    const fakeSigResp = new Uint8Array(65);
    fakeSigResp[0] = 53; // chainId=9 -> 9*2+35+0 = 53
    fakeSigResp.fill(0x11, 1, 33);
    fakeSigResp.fill(0x22, 33, 65);

    const calls = [];
    const mockTransportV110 = {
        async send(cla, ins, p1, p2, data) {
            calls.push({ cla, ins, p1, p2, len: data.length });
            if (cla === 0xb0 && ins === 0x01) {
                const name = Buffer.from('Quai Qi');
                const ver = Buffer.from('1.1.0');
                return new Uint8Array([1, name.length, ...name, ver.length, ...ver]);
            }
            if (cla === 0xe0 && ins === 0x01) {
                const name = Buffer.from('Quai Qi');
                return new Uint8Array([1, 1, 0, 0x07, name.length, ...name]);
            }
            if (cla === 0xe0 && ins === 0x08) {
                return p2 === 0x00 ? fakeSigResp : new Uint8Array(0);
            }
            throw new Error(`Unexpected APDU ${cla.toString(16)} ${ins.toString(16)}`);
        }
    };

    const sess = new LedgerProtocol.LedgerQuaiSession(mockTransportV110);
    // 139B payload = single chunk -> INS 0x08 P1=0x00 P2=0x00
    const sig1 = await sess.signProtoTransaction("44'/994'/0'/0/0", '0800'.repeat(59), 9, {
        toAddress: '0x00f75961936d2aaFbbD238891f530147faD2916c'
    });
    assert.equal(sig1.yParity, 0);
    const ins08Calls = calls.filter(c => c.cla === 0xe0 && c.ins === 0x08);
    assert.equal(ins08Calls.length, 1);
    assert.equal(ins08Calls[0].p1, 0x00);
    assert.equal(ins08Calls[0].p2, 0x00);

    // Fallback when Quai Qi v1.0.0 returns flags=0x03 and Quai app rejects with 0x6a80
    const mockTransportV100 = {
        async send(cla, ins) {
            if (cla === 0xb0 && ins === 0x01) {
                const name = Buffer.from('Quai');
                const ver = Buffer.from('1.19.0-dev');
                return new Uint8Array([1, name.length, ...name, ver.length, ...ver]);
            }
            if (cla === 0xe0 && ins === 0xd8) return new Uint8Array(0);
            if (cla === 0xe0 && ins === 0x01) {
                const name = Buffer.from('Quai Qi');
                return new Uint8Array([1, 0, 0, 0x03, name.length, ...name]);
            }
            if (cla === 0xe0 && ins === 0x04) {
                throw new LedgerProtocol.LedgerStatusError(0x6a80, 'INVALID_DATA');
            }
            return new Uint8Array(0);
        },
        async exchange() { return new Uint8Array([0x90, 0x00]); }
    };

    const sessFallback = new LedgerProtocol.LedgerQuaiSession(mockTransportV100);
    await assert.rejects(
        () => sessFallback.signProtoTransaction("44'/994'/0'/0/0", '08001214', 9, {
            toAddress: '0x00f75961936d2aaFbbD238891f530147faD2916c'
        }),
        (err) => err.code === 'QUAI_APP_QI_DEST_UNSUPPORTED' && err.statusCode === 0x6a80
    );
});

test('Qi public cache preserves lockup metadata and local conversion status fields', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quai-qi-cache-'));
    const prevEnvDir = process.env.WALLET_DATA_DIR;
    process.env.WALLET_DATA_DIR = tmpDir;
    delete require.cache[require.resolve('../core/config')];
    delete require.cache[require.resolve('../core/qi')];
    try {
        const qiFresh = require('../core/qi');
        qiFresh.recordQiLocalTx('derived', {
            type: 'convert-quai-to-qi',
            hash: '0x' + 'aa'.repeat(32),
            amount: '150 QUAI → Qi',
            to: '0x00f75961936d2aaFbbD238891f530147faD2916c',
            blockNumber: 11405205,
            status: 'lockup'
        });
        const merged = qiFresh.saveQiPublicCacheEntry('derived', {
            spendableQi: '0',
            lockedQi: '1.479',
            totalQi: '1.479',
            utxoCount: 2,
            lockedUtxoCount: 2,
            nearestUnlockBlock: 11647000,
            blockNumber: 11405205
        });
        assert.equal(merged.lockedUtxoCount, 2);
        assert.equal(merged.nearestUnlockBlock, 11647000);
        assert.equal(merged.recentTxs.length, 1);
        assert.equal(merged.recentTxs[0].status, 'lockup');
        assert.equal(merged.recentTxs[0].blockNumber, 11405205);
    } finally {
        if (prevEnvDir === undefined) delete process.env.WALLET_DATA_DIR;
        else process.env.WALLET_DATA_DIR = prevEnvDir;
        delete require.cache[require.resolve('../core/config')];
        delete require.cache[require.resolve('../core/qi')];
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

test('reconcileQiRecentTxs marks ConversionRevert (etxType 0x5) as reverted and Conversion (etxType 0x2) with minted Qi', async () => {
    const { reconcileQiRecentTxs } = require('../core/qi');
    const revertHash = '0x' + '11'.repeat(32);
    const okHash = '0x' + '22'.repeat(32);
    const settledRevert = '0x' + 'aa'.repeat(32);
    const settledOk = '0x' + 'bb'.repeat(32);
    const fromAddr = '0x00061Fad98769Db17A792f7857db19f5D496498d';

    const mockProvider = {
        async getTransactionReceipt(h) {
            return { status: 1, blockNumber: h === revertHash ? 11410422 : 11410399 };
        },
        async getTransaction(h) {
            if (h === settledRevert) {
                return { hash: settledRevert, blockNumber: 11410426, originatingTxHash: revertHash, etxType: '0x5', value: 8000n * 10n ** 18n };
            }
            if (h === settledOk) {
                return { hash: settledOk, blockNumber: 11410407, originatingTxHash: okHash, etxType: '0x2', value: 999n };
            }
            return null;
        }
    };
    const mockFetch = async () => ({
        ok: true,
        async json() {
            return { items: [{ hash: settledRevert }, { hash: settledOk }] };
        }
    });

    const out = await reconcileQiRecentTxs({
        txs: [
            { type: 'convert-quai-to-qi', hash: revertHash, from: fromAddr, amount: '8000 QUAI → Qi', status: 'lockup' },
            { type: 'convert-quai-to-qi', hash: okHash, from: fromAddr, amount: '100 QUAI → Qi', status: 'lockup' }
        ],
        provider: mockProvider,
        fetchFn: mockFetch
    });

    assert.equal(out.changed, true);
    assert.equal(out.txs[0].status, 'reverted');
    assert.equal(out.txs[0].settledBlock, 11410426);
    assert.equal(out.txs[1].status, 'lockup');
    assert.equal(out.txs[1].convertedQi, '0.999');
    assert.equal(out.txs[1].settledHash, settledOk);
});

test('fetchQuaiPrice parses CoinGecko primary, falls back to Gate.io / MEXC, and reuses BRL ratio', async () => {
    const cgPrice = await fetchQuaiPrice({
        bypassCache: true,
        fetchFn: async (url) => {
            assert.match(url, /coingecko\.com/);
            return { data: { 'quai-network': { usd: 0.006, brl: 0.0342, usd_24h_change: 4.5 } } };
        }
    });
    assert.equal(cgPrice.source, 'coingecko');
    assert.equal(cgPrice.usd, 0.006);
    assert.equal(cgPrice.brl, 0.0342);
    assert.equal(cgPrice.change24h, 4.5);

    const mexcFallback = await fetchQuaiPrice({
        bypassCache: true,
        fetchFn: async (url) => {
            if (url.includes('coingecko.com') || url.includes('gateio.ws')) {
                throw new Error('upstream timeout');
            }
            return { data: { lastPrice: '0.007', priceChangePercent: '-0.025' } };
        }
    });
    assert.equal(mexcFallback.source, 'mexc');
    assert.equal(mexcFallback.usd, 0.007);
    assert.ok(Math.abs(mexcFallback.change24h - (-2.5)) < 1e-9);
    assert.ok(Math.abs(mexcFallback.brl - 0.0399) < 1e-6);
});
