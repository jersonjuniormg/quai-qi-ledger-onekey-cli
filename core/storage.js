// core/storage.js
const fs = require('fs');
const dotenv = require('dotenv');
const { DATA_DIR, ENV_PATH, WALLET_ENV_KEYS, HARDWARE_REQUIRED_ENV_KEYS, VAULT_REQUIRED_ENV_KEYS, OPTIONAL_ENV_KEYS } = require('./config');

const ALL_ENV_KEYS = Array.from(new Set([...WALLET_ENV_KEYS, ...HARDWARE_REQUIRED_ENV_KEYS, ...VAULT_REQUIRED_ENV_KEYS, ...OPTIONAL_ENV_KEYS]));

function ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
}

function clearWalletEnvVars() {
    for (const key of ALL_ENV_KEYS) {
        delete process.env[key];
    }
}

function getWalletType(envData = process.env) {
    const raw = (envData.WALLET_TYPE || 'software').toLowerCase();
    if (raw === 'onekey-vault') return 'onekey-vault';
    if (raw === 'onekey') return 'onekey';
    if (raw === 'ledger') return 'ledger';
    return 'software';
}

function isHardwareWallet(envData = process.env) {
    const type = getWalletType(envData);
    return type === 'onekey' || type === 'ledger';
}

function isLedgerWallet(envData = process.env) {
    return getWalletType(envData) === 'ledger';
}

function isOneKeyVaultWallet(envData = process.env) {
    return getWalletType(envData) === 'onekey-vault';
}

function getHardwareMetadata(envData = process.env) {
    const type = getWalletType(envData);
    if (type === 'onekey') {
        return {
            vendor: envData.HW_VENDOR || 'OneKey',
            model: envData.HW_MODEL || 'Classic 1S',
            label: envData.HW_LABEL || 'OneKey Classic 1S',
            deviceId: envData.HW_DEVICE_ID || '',
            firmwareVersion: envData.HW_FIRMWARE_VERSION || '',
            mainDerivationPath: envData.MAIN_DERIVATION_PATH || "m/44'/994'/0'/0/0",
            derivedDerivationPath: envData.DERIVED_DERIVATION_PATH || null,
            hasMainXpub: Boolean(envData.MAIN_XPUB),
            hasDerivedXpub: Boolean(envData.DERIVED_XPUB),
            chainId: 9,
            signingReady: false
        };
    }
    if (type === 'ledger') {
        return {
            vendor: envData.HW_VENDOR || 'Ledger',
            model: envData.HW_MODEL || 'Nano S Plus',
            label: envData.HW_LABEL || `Ledger ${envData.HW_MODEL || 'Nano S Plus'}`,
            deviceId: envData.HW_DEVICE_ID || '',
            firmwareVersion: envData.HW_FIRMWARE_VERSION || '',
            mainDerivationPath: envData.MAIN_DERIVATION_PATH || "m/44'/994'/0'/0/0",
            derivedDerivationPath: envData.DERIVED_DERIVATION_PATH || null,
            hasMainXpub: false,
            hasDerivedXpub: false,
            chainId: 9,
            signingReady: true
        };
    }
    if (type === 'onekey-vault') {
        return {
            vendor: envData.HW_VENDOR || 'OneKey',
            model: envData.HW_MODEL || 'Classic 1S',
            label: envData.HW_LABEL || 'OneKey Classic 1S',
            deviceId: envData.HW_DEVICE_ID || '',
            firmwareVersion: envData.HW_FIRMWARE_VERSION || '',
            vaultAddress: envData.VAULT_ADDRESS || envData.DERIVED_ADDRESS || null,
            vaultDeployed: Boolean(envData.VAULT_ADDRESS || envData.DERIVED_ADDRESS),
            vaultOwnerEth: envData.VAULT_OWNER_ETH || null,
            vaultOwnerPath: envData.VAULT_OWNER_PATH || "m/44'/60'/0'/0/0",
            vaultUsePassphrase: String(envData.VAULT_USE_PASSPHRASE || 'false').toLowerCase() === 'true',
            relayerAddress: envData.MAIN_ADDRESS || null,
            chainId: 9,
            signingReady: true
        };
    }
    return null;
}

/**
 * Loads wallet configuration from ENV_PATH into process.env.
 * Supports:
 * - software (encrypted seed phrase)
 * - onekey (watch-only hardware addresses & xpub metadata)
 * - onekey-vault (encrypted gas relayer seed + OneKey EIP-191 Smart Contract Vault metadata)
 */
function loadWalletEnv(onWalletChanged) {
    if (!fs.existsSync(ENV_PATH)) {
        const hadWallet = Boolean(process.env.ENCRYPTED_SEED_PHRASE || process.env.MAIN_ADDRESS);
        clearWalletEnvVars();
        if (hadWallet && typeof onWalletChanged === 'function') {
            onWalletChanged();
        }
        return false;
    }

    try {
        const parsed = dotenv.parse(fs.readFileSync(ENV_PATH));
        const parsedType = (parsed.WALLET_TYPE || 'software').toLowerCase();

        let isValid = false;
        if (parsedType === 'onekey') {
            isValid = HARDWARE_REQUIRED_ENV_KEYS.every(
                key => typeof parsed[key] === 'string' && parsed[key].trim().length > 0
            );
        } else if (parsedType === 'ledger') {
            const hasMain = typeof parsed.MAIN_ADDRESS === 'string' && parsed.MAIN_ADDRESS.trim().length > 0;
            const hasDerived = typeof parsed.DERIVED_ADDRESS === 'string' && parsed.DERIVED_ADDRESS.trim().length > 0;
            isValid = hasMain || hasDerived;
        } else if (parsedType === 'onekey-vault') {
            const hasReq = VAULT_REQUIRED_ENV_KEYS.every(
                key => typeof parsed[key] === 'string' && parsed[key].trim().length > 0
            );
            const isGcm = (parsed.CIPHER_ALGO || '').toLowerCase() === 'aes-256-gcm';
            const hasValidTag = !isGcm || (typeof parsed.AUTH_TAG === 'string' && parsed.AUTH_TAG.trim().length > 0);
            isValid = hasReq && hasValidTag;
        } else {
            const hasAllRequired = WALLET_ENV_KEYS.every(
                key => typeof parsed[key] === 'string' && parsed[key].trim().length > 0
            );
            const isGcm = (parsed.CIPHER_ALGO || '').toLowerCase() === 'aes-256-gcm';
            const hasValidTag = !isGcm || (typeof parsed.AUTH_TAG === 'string' && parsed.AUTH_TAG.trim().length > 0);
            isValid = hasAllRequired && hasValidTag;
        }

        if (!isValid) {
            clearWalletEnvVars();
            if (typeof onWalletChanged === 'function') {
                onWalletChanged();
            }
            return false;
        }

        const prevIdentity = `${process.env.WALLET_TYPE || ''}|${process.env.ENCRYPTED_SEED_PHRASE || ''}|${process.env.MAIN_ADDRESS || ''}|${process.env.DERIVED_ADDRESS || ''}|${process.env.VAULT_ADDRESS || ''}`;
        const nextIdentity = `${parsed.WALLET_TYPE || ''}|${parsed.ENCRYPTED_SEED_PHRASE || ''}|${parsed.MAIN_ADDRESS || ''}|${parsed.DERIVED_ADDRESS || ''}|${parsed.VAULT_ADDRESS || ''}`;
        const walletChanged = Boolean(
            (process.env.ENCRYPTED_SEED_PHRASE || process.env.MAIN_ADDRESS) &&
            prevIdentity !== nextIdentity
        );

        clearWalletEnvVars();
        for (const key of ALL_ENV_KEYS) {
            if (typeof parsed[key] === 'string' && parsed[key].trim().length > 0) {
                process.env[key] = parsed[key].trim();
            }
        }

        if (walletChanged && typeof onWalletChanged === 'function') {
            onWalletChanged();
        }

        return true;
    } catch (err) {
        clearWalletEnvVars();
        if (typeof onWalletChanged === 'function') {
            onWalletChanged();
        }
        return false;
    }
}

function saveWalletEnv({ encryptedSeed, salt, iv, cipherAlgo, authTag, mainAddress, derivedAddress }) {
    ensureDataDir();

    const lines = [
        `WALLET_TYPE=software`,
        `ENCRYPTED_SEED_PHRASE=${encryptedSeed}`,
        `SALT=${salt}`,
        `IV=${iv}`,
        `CIPHER_ALGO=${cipherAlgo || 'aes-256-gcm'}`
    ];

    if (authTag) {
        lines.push(`AUTH_TAG=${authTag}`);
    }

    lines.push(
        `# Public (non-sensitive) addresses`,
        `MAIN_ADDRESS=${mainAddress}`,
        `DERIVED_ADDRESS=${derivedAddress}`
    );

    fs.writeFileSync(ENV_PATH, lines.join('\n'), { mode: 0o600 });
    try {
        fs.chmodSync(ENV_PATH, 0o600);
    } catch (_) {
        // Ignore chmod errors on Windows filesystems where POSIX modes are not supported
    }

    loadWalletEnv();
    return ENV_PATH;
}

function sanitizeEnvValue(val) {
    return String(val || '').replace(/[\r\n]/g, ' ').trim();
}

/**
 * Persists a OneKey Hardware Wallet configuration (watch-only public addresses,
 * BIP-44 derivation paths, and optional non-sensitive xpubs). Private keys never leave the OneKey device.
 */
function saveHardwareWalletEnv({
    mainAddress,
    derivedAddress = '',
    mainDerivationPath = "m/44'/994'/0'/0/0",
    derivedDerivationPath = '',
    mainXpub = '',
    derivedXpub = '',
    vendor = 'OneKey',
    model = 'Classic 1S',
    label = 'OneKey Classic 1S',
    deviceId = '',
    firmwareVersion = ''
}) {
    ensureDataDir();

    const lines = [
        `# OneKey Hardware Wallet Configuration (No private keys or seed stored on disk)`,
        `WALLET_TYPE=onekey`,
        `HW_VENDOR=${sanitizeEnvValue(vendor || 'OneKey')}`,
        `HW_MODEL=${sanitizeEnvValue(model || 'Classic 1S')}`,
        `HW_LABEL=${sanitizeEnvValue(label || 'OneKey Classic 1S')}`
    ];

    if (deviceId) lines.push(`HW_DEVICE_ID=${sanitizeEnvValue(deviceId)}`);
    if (firmwareVersion) lines.push(`HW_FIRMWARE_VERSION=${sanitizeEnvValue(firmwareVersion)}`);

    lines.push(
        `# Public (non-sensitive) Quai Cyprus-1 addresses and BIP-44 derivation paths`,
        `MAIN_ADDRESS=${sanitizeEnvValue(mainAddress)}`,
        `MAIN_DERIVATION_PATH=${sanitizeEnvValue(mainDerivationPath)}`
    );

    if (mainXpub) lines.push(`MAIN_XPUB=${sanitizeEnvValue(mainXpub)}`);

    if (derivedAddress) {
        lines.push(`DERIVED_ADDRESS=${sanitizeEnvValue(derivedAddress)}`);
        if (derivedDerivationPath) {
            lines.push(`DERIVED_DERIVATION_PATH=${sanitizeEnvValue(derivedDerivationPath)}`);
        }
        if (derivedXpub) {
            lines.push(`DERIVED_XPUB=${sanitizeEnvValue(derivedXpub)}`);
        }
    }

    fs.writeFileSync(ENV_PATH, lines.join('\n'), { mode: 0o600 });
    try {
        fs.chmodSync(ENV_PATH, 0o600);
    } catch (_) {
        // Ignore chmod errors on Windows
    }

    loadWalletEnv();
    return ENV_PATH;
}

/**
 * Persists a OneKey Smart Contract Vault + Encrypted Gas Relayer configuration.
 * - Relayer (MAIN_ADDRESS): small hot wallet used ONLY for gas fees and exchange bridging
 * - Vault (VAULT_ADDRESS / DERIVED_ADDRESS): immutable QuaiOneKeyVault contract controlled ONLY by OneKey Classic 1S
 */
function saveOneKeyVaultWalletEnv({
    encryptedSeed,
    salt,
    iv,
    cipherAlgo,
    authTag,
    relayerAddress,
    vaultAddress = '',
    vaultOwnerEth,
    vaultOwnerPath = "m/44'/60'/0'/0/0",
    vaultUsePassphrase = false,
    vendor = 'OneKey',
    model = 'Classic 1S',
    label = 'OneKey Classic 1S',
    deviceId = '',
    firmwareVersion = ''
}) {
    ensureDataDir();

    const lines = [
        `# OneKey Smart Contract Vault + Gas Relayer Configuration`,
        `WALLET_TYPE=onekey-vault`,
        `ENCRYPTED_SEED_PHRASE=${encryptedSeed}`,
        `SALT=${salt}`,
        `IV=${iv}`,
        `CIPHER_ALGO=${cipherAlgo || 'aes-256-gcm'}`
    ];

    if (authTag) lines.push(`AUTH_TAG=${authTag}`);

    lines.push(
        `HW_VENDOR=${sanitizeEnvValue(vendor || 'OneKey')}`,
        `HW_MODEL=${sanitizeEnvValue(model || 'Classic 1S')}`,
        `HW_LABEL=${sanitizeEnvValue(label || 'OneKey Classic 1S')}`
    );
    if (deviceId) lines.push(`HW_DEVICE_ID=${sanitizeEnvValue(deviceId)}`);
    if (firmwareVersion) lines.push(`HW_FIRMWARE_VERSION=${sanitizeEnvValue(firmwareVersion)}`);

    lines.push(
        `# Public Relayer (Gas) EOA & OneKey Vault Contract`,
        `MAIN_ADDRESS=${sanitizeEnvValue(relayerAddress)}`,
        `VAULT_OWNER_ETH=${sanitizeEnvValue(vaultOwnerEth)}`,
        `VAULT_OWNER_PATH=${sanitizeEnvValue(vaultOwnerPath)}`,
        `VAULT_USE_PASSPHRASE=${vaultUsePassphrase ? 'true' : 'false'}`
    );

    if (vaultAddress) {
        lines.push(`VAULT_ADDRESS=${sanitizeEnvValue(vaultAddress)}`);
        lines.push(`DERIVED_ADDRESS=${sanitizeEnvValue(vaultAddress)}`);
    }

    fs.writeFileSync(ENV_PATH, lines.join('\n'), { mode: 0o600 });
    try {
        fs.chmodSync(ENV_PATH, 0o600);
    } catch (_) {
        // Ignore chmod errors on Windows
    }

    loadWalletEnv();
    return ENV_PATH;
}

/**
 * Persists a Ledger Hardware Wallet configuration (public Quai Cyprus-1 addresses and
 * BIP-44 m/44'/994'/0'/0/X derivation paths). Private keys never leave the Ledger device.
 */
function saveLedgerWalletEnv({
    mainAddress = '',
    derivedAddress = '',
    mainDerivationPath = '',
    derivedDerivationPath = '',
    vendor = 'Ledger',
    model = 'Nano S Plus',
    label = '',
    deviceId = '',
    firmwareVersion = ''
}) {
    ensureDataDir();

    const resolvedModel = sanitizeEnvValue(model || 'Nano S Plus');
    const resolvedLabel = sanitizeEnvValue(label || `Ledger ${resolvedModel}`);
    const lines = [
        `# Ledger Hardware Wallet Configuration (No private keys or seed stored on disk)`,
        `WALLET_TYPE=ledger`,
        `HW_VENDOR=${sanitizeEnvValue(vendor || 'Ledger')}`,
        `HW_MODEL=${resolvedModel}`,
        `HW_LABEL=${resolvedLabel}`
    ];

    if (deviceId) lines.push(`HW_DEVICE_ID=${sanitizeEnvValue(deviceId)}`);
    if (firmwareVersion) lines.push(`HW_FIRMWARE_VERSION=${sanitizeEnvValue(firmwareVersion)}`);

    lines.push(`# Public (non-sensitive) Quai Cyprus-1 addresses and BIP-44 derivation paths`);

    if (mainAddress) {
        lines.push(`MAIN_ADDRESS=${sanitizeEnvValue(mainAddress)}`);
        lines.push(`MAIN_DERIVATION_PATH=${sanitizeEnvValue(mainDerivationPath || "m/44'/994'/0'/0/0")}`);
    }

    if (derivedAddress) {
        lines.push(`DERIVED_ADDRESS=${sanitizeEnvValue(derivedAddress)}`);
        if (derivedDerivationPath) {
            lines.push(`DERIVED_DERIVATION_PATH=${sanitizeEnvValue(derivedDerivationPath)}`);
        }
    }

    fs.writeFileSync(ENV_PATH, lines.join('\n'), { mode: 0o600 });
    try {
        fs.chmodSync(ENV_PATH, 0o600);
    } catch (_) {
        // Ignore chmod errors on Windows
    }

    loadWalletEnv();
    return ENV_PATH;
}

function removeWalletEnv(onWalletChanged) {
    if (fs.existsSync(ENV_PATH)) {
        fs.unlinkSync(ENV_PATH);
    }
    try {
        const qiCachePath = require('path').join(DATA_DIR, 'qi-public-cache.json');
        if (fs.existsSync(qiCachePath)) fs.unlinkSync(qiCachePath);
        const qiCompanionPath = require('path').join(DATA_DIR, 'qi-companion.enc.json');
        if (fs.existsSync(qiCompanionPath)) fs.unlinkSync(qiCompanionPath);
        const qiLedgerPath = require('path').join(DATA_DIR, 'qi-ledger.json');
        if (fs.existsSync(qiLedgerPath)) fs.unlinkSync(qiLedgerPath);
    } catch (_) {
        // Ignore optional Qi cache cleanup errors
    }
    clearWalletEnvVars();
    if (typeof onWalletChanged === 'function') {
        onWalletChanged();
    }
}

module.exports = {
    DATA_DIR,
    ENV_PATH,
    ensureDataDir,
    clearWalletEnvVars,
    getWalletType,
    isHardwareWallet,
    isLedgerWallet,
    isOneKeyVaultWallet,
    getHardwareMetadata,
    loadWalletEnv,
    saveWalletEnv,
    saveHardwareWalletEnv,
    saveLedgerWalletEnv,
    saveOneKeyVaultWalletEnv,
    removeWalletEnv
};
