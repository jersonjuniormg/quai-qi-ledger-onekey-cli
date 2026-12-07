// core/crypto.js
const crypto = require('crypto');

const PBKDF2_ITERATIONS = 200000;
const KEY_LENGTH = 32;
const PBKDF2_DIGEST = 'sha512';
const MIN_PASSWORD_LENGTH = 6;

function validatePasswordStrength(password) {
    if (!password || typeof password !== 'string' || password.trim().length === 0) {
        return { valid: false, code: 'EMPTY' };
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
        return { valid: false, code: 'TOO_SHORT', minLength: MIN_PASSWORD_LENGTH };
    }
    return { valid: true };
}

/**
 * Encrypts a seed phrase using authenticated encryption (AES-256-GCM)
 * with PBKDF2-HMAC-SHA512 (200,000 iterations).
 */
function encryptSeedPhrase(seedPhrase, password) {
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12); // Recommended 96-bit nonce for GCM
    const key = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LENGTH, PBKDF2_DIGEST);

    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encryptedSeed = cipher.update(seedPhrase, 'utf8', 'hex');
    encryptedSeed += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');

    return {
        encryptedSeed,
        salt: salt.toString('hex'),
        iv: iv.toString('hex'),
        cipherAlgo: 'aes-256-gcm',
        authTag
    };
}

/**
 * Decrypts a seed phrase supporting both AES-256-GCM (new) and legacy AES-256-CBC (.env files created earlier).
 */
function decryptSeedPhrase(password, envData = process.env) {
    const { ENCRYPTED_SEED_PHRASE, SALT, IV, CIPHER_ALGO, AUTH_TAG } = envData;
    if (!ENCRYPTED_SEED_PHRASE || !SALT || !IV) {
        throw new Error('Wallet data not found in .env');
    }

    const key = crypto.pbkdf2Sync(
        password,
        Buffer.from(SALT, 'hex'),
        PBKDF2_ITERATIONS,
        KEY_LENGTH,
        PBKDF2_DIGEST
    );

    const algo = (CIPHER_ALGO || 'aes-256-cbc').toLowerCase();

    if (algo === 'aes-256-gcm') {
        if (!AUTH_TAG) {
            throw new Error('Missing authentication tag in .env');
        }
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(IV, 'hex'));
        decipher.setAuthTag(Buffer.from(AUTH_TAG, 'hex'));
        let decrypted = decipher.update(ENCRYPTED_SEED_PHRASE, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    }

    // Legacy AES-256-CBC compatibility
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, Buffer.from(IV, 'hex'));
    let decrypted = decipher.update(ENCRYPTED_SEED_PHRASE, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

module.exports = {
    PBKDF2_ITERATIONS,
    MIN_PASSWORD_LENGTH,
    validatePasswordStrength,
    encryptSeedPhrase,
    decryptSeedPhrase
};
