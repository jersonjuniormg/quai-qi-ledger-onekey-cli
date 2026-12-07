// core/config.js
const path = require('path');

const DATA_DIR = process.env.WALLET_DATA_DIR
    ? path.resolve(process.env.WALLET_DATA_DIR)
    : path.join(process.cwd(), 'data');

const ENV_PATH = path.join(DATA_DIR, '.env');
const RPC_URL = process.env.QUAI_RPC_URL || 'https://rpc.quai.network';
const EXPLORER_URL = (process.env.QUAI_EXPLORER_URL || 'https://quaiscan.io').replace(/\/+$/, '');
const EXPLORER_API_URL = process.env.QUAI_EXPLORER_API_URL || `${EXPLORER_URL}/api`;

const parsedTimeoutMin = parseFloat(process.env.WALLET_SESSION_TIMEOUT_MINUTES);
const SESSION_TIMEOUT_MINUTES = !isNaN(parsedTimeoutMin) && parsedTimeoutMin > 0 ? parsedTimeoutMin : 15;
const SESSION_TIMEOUT_MS = Math.floor(SESSION_TIMEOUT_MINUTES * 60 * 1000);

const parsedTxTimeoutSec = parseFloat(process.env.WALLET_TX_WAIT_TIMEOUT_SECONDS);
const TX_WAIT_TIMEOUT_MS = Math.floor((!isNaN(parsedTxTimeoutSec) && parsedTxTimeoutSec > 0 ? parsedTxTimeoutSec : 120) * 1000);

const WALLET_ENV_KEYS = [
    'ENCRYPTED_SEED_PHRASE',
    'SALT',
    'IV',
    'MAIN_ADDRESS',
    'DERIVED_ADDRESS'
];

const HARDWARE_REQUIRED_ENV_KEYS = [
    'WALLET_TYPE',
    'MAIN_ADDRESS'
];

const VAULT_REQUIRED_ENV_KEYS = [
    'WALLET_TYPE',
    'ENCRYPTED_SEED_PHRASE',
    'SALT',
    'IV',
    'MAIN_ADDRESS',
    'VAULT_OWNER_ETH'
];

const OPTIONAL_ENV_KEYS = [
    'WALLET_TYPE',
    'CIPHER_ALGO',
    'AUTH_TAG',
    'HW_VENDOR',
    'HW_MODEL',
    'HW_LABEL',
    'HW_DEVICE_ID',
    'HW_FIRMWARE_VERSION',
    'MAIN_DERIVATION_PATH',
    'DERIVED_DERIVATION_PATH',
    'MAIN_XPUB',
    'DERIVED_XPUB',
    'VAULT_ADDRESS',
    'VAULT_OWNER_ETH',
    'VAULT_OWNER_PATH',
    'VAULT_USE_PASSPHRASE'
];

const ONEKEY_BRIDGE_URL = (process.env.ONEKEY_BRIDGE_URL || 'http://127.0.0.1:21320').replace(/\/+$/, '');

module.exports = {
    DATA_DIR,
    ENV_PATH,
    RPC_URL,
    EXPLORER_URL,
    EXPLORER_API_URL,
    ONEKEY_BRIDGE_URL,
    SESSION_TIMEOUT_MINUTES,
    SESSION_TIMEOUT_MS,
    TX_WAIT_TIMEOUT_MS,
    WALLET_ENV_KEYS,
    HARDWARE_REQUIRED_ENV_KEYS,
    VAULT_REQUIRED_ENV_KEYS,
    OPTIONAL_ENV_KEYS
};
