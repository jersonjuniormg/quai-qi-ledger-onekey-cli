// scripts/compile-vault.js
// Compiles contracts/QuaiOneKeyVault.sol using solc 0.8.19 targeting EVM "london"
// (required for Quai Cyprus-1 compatibility — avoids Shanghai PUSH0 opcode)
// and writes core/vault-artifact.json with ABI, bytecode, and deterministic 46-char CIDv0 IPFS hash.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const solc = require('solc');

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeBase58(buf) {
    let value = 0n;
    for (let i = 0; i < buf.length; i++) {
        value = (value << 8n) | BigInt(buf[i]);
    }
    let out = '';
    while (value > 0n) {
        out = BASE58_ALPHABET[Number(value % 58n)] + out;
        value /= 58n;
    }
    for (let i = 0; i < buf.length && buf[i] === 0; i++) {
        out = '1' + out;
    }
    return out;
}

/**
 * Generates a valid 46-character CIDv0 IPFS multihash (sha2-256) required by quais.ContractFactory.
 */
function computeCidV0(contentBuffer) {
    const digest = crypto.createHash('sha256').update(contentBuffer).digest();
    const multihash = Buffer.concat([Buffer.from([0x12, 0x20]), digest]);
    return encodeBase58(multihash);
}

const contractPath = path.join(__dirname, '..', 'contracts', 'QuaiOneKeyVault.sol');
const outputPath = path.join(__dirname, '..', 'core', 'vault-artifact.json');
const source = fs.readFileSync(contractPath, 'utf8');

const input = {
    language: 'Solidity',
    sources: {
        'QuaiOneKeyVault.sol': {
            content: source
        }
    },
    settings: {
        evmVersion: 'london',
        optimizer: {
            enabled: true,
            runs: 200
        },
        outputSelection: {
            '*': {
                '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'metadata']
            }
        }
    }
};

const compiled = JSON.parse(solc.compile(JSON.stringify(input)));
if (compiled.errors) {
    const fatal = compiled.errors.filter((e) => e.severity === 'error');
    for (const err of compiled.errors) {
        console.error(err.formattedMessage || err.message);
    }
    if (fatal.length > 0) {
        process.exit(1);
    }
}

const contract = compiled.contracts['QuaiOneKeyVault.sol'].QuaiOneKeyVault;
const bytecode = '0x' + contract.evm.bytecode.object;
const deployedBytecode = '0x' + contract.evm.deployedBytecode.object;
const ipfsHash = computeCidV0(Buffer.from(contract.metadata || source, 'utf8'));

if (ipfsHash.length !== 46) {
    throw new Error(`Expected 46-char CIDv0 IPFS hash, got ${ipfsHash.length}: ${ipfsHash}`);
}

const artifact = {
    contractName: 'QuaiOneKeyVault',
    compilerVersion: solc.version(),
    evmVersion: 'london',
    ipfsHash,
    abi: contract.abi,
    bytecode,
    deployedBytecode
};

fs.writeFileSync(outputPath, JSON.stringify(artifact, null, 2));
console.log(`Compiled QuaiOneKeyVault successfully!`);
console.log(`  Compiler: ${artifact.compilerVersion} (evmVersion: ${artifact.evmVersion})`);
console.log(`  Bytecode length: ${(bytecode.length - 2) / 2} bytes`);
console.log(`  IPFS Hash (CIDv0): ${ipfsHash} (len=${ipfsHash.length})`);
console.log(`  Output: ${outputPath}`);
