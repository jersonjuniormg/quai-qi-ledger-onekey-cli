// ledger-app-qi/verify-speculos-crypto.js
// Cross-verifies compiled Quai Qi Ledger app Speculos output against quais, BIP-340 Schnorr, and MuSig2!
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const quais = require('quais');
const { schnorr, secp256k1 } = require('@noble/curves/secp256k1');
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encodeBase58Check(payload) {
    const chk = crypto.createHash('sha256').update(crypto.createHash('sha256').update(payload).digest()).digest().subarray(0, 4);
    const full = Buffer.concat([payload, chk]);
    let v = 0n;
    for (const b of full) v = (v << 8n) | BigInt(b);
    let out = '';
    while (v > 0n) { out = BASE58[Number(v % 58n)] + out; v /= 58n; }
    for (let i = 0; i < full.length && full[i] === 0; i++) out = '1' + out;
    return out;
}

const res = JSON.parse(fs.readFileSync(path.join(__dirname, 'dist', 'speculos-output.json'), 'utf8'));
const phrase = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const mn = quais.Mnemonic.fromPhrase(phrase);

// 1. Verify m/44'/969'/0' pubkey & chainCode match quais
const n44 = quais.HDNodeWallet.fromMnemonic(mn, "m/44'/969'/0'");
if ('0x' + res.bip44_pub33 !== n44.publicKey) throw new Error('44 pub mismatch');
if ('0x' + res.bip44_chain32 !== n44.chainCode) throw new Error('44 chain mismatch');
console.log("[CRYPTO PASS] m/44'/969'/0' pubkey & chainCode match quais 100%!");

// 2. Verify m/47'/969'/0' pubkey & chainCode match Pelagus/quais BIP-47 Payment Code
const n47 = quais.HDNodeWallet.fromMnemonic(mn, "m/47'/969'/0'");
if ('0x' + res.bip47_pub33 !== n47.publicKey) throw new Error('47 pub mismatch');
if ('0x' + res.bip47_chain32 !== n47.chainCode) throw new Error('47 chain mismatch');
const pcBuf = Buffer.alloc(81);
pcBuf[0] = 0x47;
pcBuf[1] = 0x01;
pcBuf[2] = 0x00;
Buffer.from(res.bip47_pub33, 'hex').copy(pcBuf, 3);
Buffer.from(res.bip47_chain32, 'hex').copy(pcBuf, 36);
const ledgerPc = encodeBase58Check(pcBuf);
const expectedPc = quais.QiHDWallet.fromMnemonic(mn).getPaymentCode(0);
if (ledgerPc !== expectedPc) throw new Error(`PaymentCode mismatch: ${ledgerPc} vs ${expectedPc}`);
console.log('[CRYPTO PASS] BIP-47 Payment Code matches Pelagus/quais 100%:', ledgerPc);

// 3. Verify BIP-47 ECDH(idx=0, G) == sha256((b0 * G).x) == sha256(B0.x)
const b0 = n47.deriveChild(0);
const expectedS = crypto.createHash('sha256').update(Buffer.from(b0.publicKey.slice(4), 'hex')).digest('hex');
if (res.bip47_s_G_idx0 !== expectedS) throw new Error('BIP47 ECDH mismatch');
console.log('[CRYPTO PASS] BIP-47 ECDH shared secret matches 100%!');

// 4. Verify BIP-340 Schnorr signature from Ledger Secure Element!
const okSchnorr = schnorr.verify(res.schnorr_sig64, res.tx_hash, res.bip44_0_0_pub33.slice(2));
if (!okSchnorr) throw new Error('BIP-340 Schnorr signature FAILED verification!');
console.log('[CRYPTO PASS] BIP-340 Schnorr signature from Ledger PASSED schnorr.verify!');

// 5. Verify MuSig2 partial signatures s0 (BIP-44) & s1 (BIP-47 stealth key) mathematically:
// s_i * G == (-R1_i - b*R2_i) + e*a_i*(-P_i)  (flags = 0x03 => negR=1, negQ=1)
const P = secp256k1.ProjectivePoint;
const N = secp256k1.CURVE.n;
const bBig = BigInt('0x' + res.musig_b) % N;
const eBig = BigInt('0x' + res.musig_e) % N;
const a0Big = BigInt('0x' + res.musig_a0) % N;
const a1Big = BigInt('0x' + res.musig_a1) % N;

function verifyPartial(sHex, nonceHex, pubHex, aBig) {
    const sG = P.BASE.multiply(BigInt('0x' + sHex));
    const R1 = P.fromHex(nonceHex.slice(0, 66));
    const R2 = P.fromHex(nonceHex.slice(66, 132));
    const Rsum = R1.add(R2.multiply(bBig)).negate(); // negR=1
    const Q = P.fromHex(pubHex).negate();            // negQ=1
    const rhs = Rsum.add(Q.multiply((eBig * aBig) % N));
    return sG.equals(rhs);
}

if (!verifyPartial(res.musig_s0, res.musig_nonce0, res.bip44_0_0_pub33, a0Big)) {
    throw new Error('MuSig s0 FAILED!');
}
const B0pt = P.fromHex(b0.publicKey.slice(2));
const P1 = B0pt.add(P.BASE.multiply(BigInt('0x' + res.bip47_s_G_idx0))).toHex(true);
if (!verifyPartial(res.musig_s1, res.musig_nonce1, P1, a1Big)) {
    throw new Error('MuSig s1 (BIP-47) FAILED!');
}
console.log('[CRYPTO PASS] MuSig2 partial sigs s0 (BIP-44) & s1 (BIP-47 stealth key) PASSED 100%!');

// 6. Verify INS 0x08 (SIGN_QUAI_PROTO) signature recovers m/44'/994'/0'/0/0 address on keccak256(protoBytes)!
if (res.quai_proto_sig65 && res.quai_proto_hex) {
    const quaiNode = quais.HDNodeWallet.fromMnemonic(mn, "m/44'/994'/0'/0/0");
    const protoBuf = Buffer.from(res.quai_proto_hex, 'hex');
    const unsignedHash = quais.keccak256(protoBuf);
    const sigBuf = Buffer.from(res.quai_proto_sig65, 'hex');
    const vVal = sigBuf[0];
    const yParity = vVal - (9 * 2 + 35);
    if (yParity !== 0 && yParity !== 1) throw new Error(`Invalid Quai EIP-155 v=${vVal}`);
    const recovered = quais.recoverAddress(unsignedHash, {
        r: '0x' + sigBuf.subarray(1, 33).toString('hex'),
        s: '0x' + sigBuf.subarray(33, 65).toString('hex'),
        yParity
    });
    if (recovered.toLowerCase() !== quaiNode.address.toLowerCase()) {
        throw new Error(`Quai Proto signer mismatch: ${recovered} vs ${quaiNode.address}`);
    }
    console.log('[CRYPTO PASS] INS 0x08 Quai Protobuf QUAI->Qi conversion recovered exact m/44\'/994\'/0\'/0/0:', recovered);
}
