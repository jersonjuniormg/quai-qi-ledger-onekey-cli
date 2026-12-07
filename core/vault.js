// core/vault.js
// Manages QuaiOneKeyVault smart contract compilation artifact, EIP-191 message building,
// local signature verification, on-chain inspection, Quai Cyprus-1 deployment, and gas relaying.

const fs = require('fs');
const path = require('path');
const quais = require('quais');
const { TX_WAIT_TIMEOUT_MS } = require('./config');
const { QUAI_CHAIN_ID, createProvider, formatQuaiExact, waitWithTimeout, getExplorerTxUrl } = require('./quai');
const OneKeyProtocol = require('./onekey-protocol');

const ARTIFACT_PATH = path.join(__dirname, 'vault-artifact.json');
let cachedArtifact = null;

function getVaultArtifact() {
    if (!cachedArtifact) {
        if (!fs.existsSync(ARTIFACT_PATH)) {
            throw new Error('Vault artifact (core/vault-artifact.json) not found. Run: node scripts/compile-vault.js');
        }
        cachedArtifact = JSON.parse(fs.readFileSync(ARTIFACT_PATH, 'utf8'));
    }
    return cachedArtifact;
}

function buildVaultTransferMessage({ chainId = QUAI_CHAIN_ID, vaultAddress, toAddress, amountWei, nonce, deadline }) {
    return OneKeyProtocol.buildQuaiVaultTransferMessage({
        chainId,
        vaultAddress,
        toAddress,
        amountWei,
        nonce,
        deadline
    });
}

/**
 * Verifies an EIP-191 personal_sign signature locally before paying any gas on Quai Network.
 */
function verifyVaultSignatureLocally({ message, signatureHex, expectedOwner }) {
    if (!message || !signatureHex || !expectedOwner) {
        return { valid: false, recovered: null, reason: 'Missing signature parameters' };
    }
    try {
        const recovered = quais.verifyMessage(message, signatureHex);
        const valid = recovered.toLowerCase() === expectedOwner.toLowerCase();
        return {
            valid,
            recovered,
            reason: valid ? null : `Signature recovered ${recovered}, expected owner ${expectedOwner}`
        };
    } catch (err) {
        return { valid: false, recovered: null, reason: err.message };
    }
}

/**
 * Creates a quais.Wallet instance for the Cyprus-1 Relayer (gas) wallet from its decrypted seed phrase.
 */
async function createRelayerSigner(relayerSeedPhrase, provider = null) {
    const rpc = provider || createProvider();
    const mnemonic = quais.Mnemonic.fromPhrase(relayerSeedPhrase);
    const hdWallet = quais.QuaiHDWallet.fromMnemonic(mnemonic);
    const addrInfo = await hdWallet.getNextAddress(0, quais.Zone.Cyprus1);
    const privKey = hdWallet.getPrivateKey(addrInfo.address);
    const signer = new quais.Wallet(privKey, rpc);
    return { signer, address: addrInfo.address };
}

/**
 * Reads live on-chain owner, nonce, and QUAI balance of an existing QuaiOneKeyVault contract.
 */
async function inspectVaultOnChain(vaultAddress, provider = null) {
    if (!vaultAddress || !quais.isAddress(vaultAddress)) {
        throw new Error('Invalid Quai vault contract address / Endereço de contrato do Cofre inválido.');
    }
    const rpc = provider || createProvider();
    const artifact = getVaultArtifact();

    const [code, balanceWei] = await Promise.all([
        rpc.getCode(vaultAddress),
        rpc.getBalance(vaultAddress)
    ]);

    if (!code || code === '0x' || code.length <= 2) {
        throw new Error('No smart contract bytecode found at this address on Quai Cyprus-1 / Nenhum contrato encontrado neste endereço na Quai Cyprus-1.');
    }

    const contract = new quais.Contract(vaultAddress, artifact.abi, rpc);
    const [owner, nonce] = await Promise.all([
        contract.owner(),
        contract.nonce()
    ]);

    return {
        vaultAddress,
        owner,
        nonce: BigInt(nonce),
        balanceWei,
        balanceQuai: formatQuaiExact(balanceWei)
    };
}

/**
 * Deploys a new immutable QuaiOneKeyVault contract on Quai Cyprus-1 owned by ownerEthAddress,
 * funded for gas by the encrypted software Relayer wallet.
 */
async function deployQuaiOneKeyVault({ ownerEthAddress, relayerSeedPhrase, provider = null }) {
    if (!ownerEthAddress || !/^0x[0-9a-fA-F]{40}$/.test(ownerEthAddress)) {
        throw new Error('Invalid OneKey Ethereum owner address.');
    }

    const rpc = provider || createProvider();
    const artifact = getVaultArtifact();
    const { signer, address: relayerAddress } = await createRelayerSigner(relayerSeedPhrase, rpc);

    const relayerBalance = await rpc.getBalance(relayerAddress);
    if (relayerBalance === 0n) {
        throw new Error(
            `Relayer wallet (${relayerAddress}) has 0 QUAI. Send a small amount (e.g. 0.5 QUAI) for gas before deploying the Vault / A carteira Relayer (${relayerAddress}) está com saldo 0 QUAI. Envie uma pequena quantia (ex.: 0.5 QUAI) para pagar o gás do deploy do Cofre.`
        );
    }

    const factory = new quais.ContractFactory(artifact.abi, artifact.bytecode, signer, artifact.ipfsHash);
    const contract = await factory.deploy(ownerEthAddress);
    const deployTx = contract.deploymentTransaction();
    const txHash = deployTx ? deployTx.hash : null;

    if (deployTx) {
        await waitWithTimeout(deployTx, 1, TX_WAIT_TIMEOUT_MS);
    }
    const vaultAddress = await contract.getAddress();

    return {
        vaultAddress,
        ownerEthAddress,
        relayerAddress,
        txHash,
        explorerUrl: txHash ? getExplorerTxUrl(txHash) : null
    };
}

/**
 * Verifies a OneKey EIP-191 withdrawal signature locally and relays executeTransfer(...)
 * on Quai Cyprus-1 using the Relayer wallet for gas.
 */
async function relayVaultTransfer({
    vaultAddress,
    ownerEthAddress,
    toAddress,
    amountWei,
    nonce,
    deadline,
    v,
    r,
    s,
    signatureHex,
    relayerSeedPhrase,
    provider = null
}) {
    if (!vaultAddress || !quais.isAddress(vaultAddress)) {
        throw new Error('Invalid vault contract address.');
    }
    if (!toAddress || !quais.isAddress(toAddress)) {
        throw new Error('Invalid destination Quai address.');
    }
    if (amountWei <= 0n) {
        throw new Error('Transfer amount must be greater than zero.');
    }

    const message = buildVaultTransferMessage({
        chainId: QUAI_CHAIN_ID,
        vaultAddress,
        toAddress,
        amountWei,
        nonce,
        deadline
    });

    const sigCheck = verifyVaultSignatureLocally({
        message,
        signatureHex,
        expectedOwner: ownerEthAddress
    });
    if (!sigCheck.valid) {
        throw new Error(
            `OneKey signature verification failed (${sigCheck.reason}). Check that you unlocked the matching OneKey wallet / Passphrase / A assinatura da OneKey não corresponde ao dono do Cofre (${sigCheck.reason}). Verifique se desbloqueou a carteira / Passphrase correta na OneKey.`
        );
    }

    const rpc = provider || createProvider();
    const artifact = getVaultArtifact();

    // Verify live on-chain balance & nonce before spending gas
    const onChain = await inspectVaultOnChain(vaultAddress, rpc);
    if (onChain.owner.toLowerCase() !== ownerEthAddress.toLowerCase()) {
        throw new Error(`On-chain vault owner (${onChain.owner}) does not match configured OneKey owner (${ownerEthAddress}).`);
    }
    if (onChain.nonce !== BigInt(nonce)) {
        throw new Error(`Vault nonce changed (expected ${onChain.nonce}, signed ${nonce}). Please try again.`);
    }
    if (amountWei > onChain.balanceWei) {
        throw new Error(`Insufficient Vault balance (${onChain.balanceQuai} QUAI).`);
    }

    const { signer, address: relayerAddress } = await createRelayerSigner(relayerSeedPhrase, rpc);
    const relayerBalance = await rpc.getBalance(relayerAddress);
    if (relayerBalance === 0n) {
        throw new Error(
            `Relayer wallet (${relayerAddress}) has 0 QUAI for gas. Fund the Relayer wallet with a small amount of QUAI / A carteira Relayer (${relayerAddress}) está sem QUAI para o gás.`
        );
    }

    const contract = new quais.Contract(vaultAddress, artifact.abi, signer);
    const normalizedV = Number(v) < 27 ? Number(v) + 27 : Number(v);
    const tx = await contract.executeTransfer(toAddress, amountWei, BigInt(deadline), normalizedV, r, s);
    const explorerTxUrl = getExplorerTxUrl(tx.hash);

    try {
        const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
        return {
            success: true,
            pending: false,
            hash: tx.hash,
            blockNumber: receipt.blockNumber,
            explorerUrl: explorerTxUrl,
            from: vaultAddress,
            to: toAddress,
            relayer: relayerAddress
        };
    } catch (waitErr) {
        if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
            return {
                success: true,
                pending: true,
                hash: tx.hash,
                explorerUrl: explorerTxUrl,
                from: vaultAddress,
                to: toAddress,
                relayer: relayerAddress
            };
        }
        throw waitErr;
    }
}

module.exports = {
    getVaultArtifact,
    buildVaultTransferMessage,
    verifyVaultSignatureLocally,
    createRelayerSigner,
    inspectVaultOnChain,
    deployQuaiOneKeyVault,
    relayVaultTransfer
};
