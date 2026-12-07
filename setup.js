// setup.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const quais = require('quais');
const { ONEKEY_BRIDGE_URL } = require('./core/config');
const { MIN_PASSWORD_LENGTH, validatePasswordStrength, encryptSeedPhrase } = require('./core/crypto');
const { deriveAddresses, resolveOneKeyCyprus1Address } = require('./core/quai');
const { saveWalletEnv, saveHardwareWalletEnv, saveLedgerWalletEnv } = require('./core/storage');
const OneKeyProtocol = require('./core/onekey-protocol');
const LedgerProtocol = require('./core/ledger-protocol');
const { LedgerNodeHIDTransport } = require('./core/ledger-node-hid');

async function readLedgerAccountFromUsb({ ora, chalk, strings }, accountIndex = 0, verifyOnDevice = true) {
    const transport = new LedgerNodeHIDTransport();
    const session = new LedgerProtocol.LedgerQuaiSession(transport);
    let spinner = ora(strings.ledgerConnectingUsb).start();
    try {
        const deviceInfo = await session.connect();
        spinner.text = strings.ledgerReadingAccount.replace('{account}', accountIndex);
        const acct = await session.getQuaiAccountPublicKey(accountIndex);
        const resolved = resolveOneKeyCyprus1Address({
            publicKey: acct.publicKeyHex,
            chainCode: acct.chainCodeHex,
            account: accountIndex
        });
        spinner.succeed(chalk.green(`${resolved.address} (${resolved.path})`));

        if (verifyOnDevice) {
            spinner = ora(strings.ledgerVerifyOnScreen.replace('{address}', resolved.address)).start();
            await session.verifyAddressOnDevice(resolved.path, 9);
            spinner.succeed(chalk.green(strings.ledgerVerifiedOnScreen));
        }
        return { resolved, deviceInfo };
    } catch (err) {
        if (spinner && spinner.isSpinning) spinner.fail(chalk.red(err.message));
        throw err;
    } finally {
        try { await session.disconnect(); } catch (_) {}
    }
}

async function runLedgerSetup({ inquirer, chalk, ora, boxen, strings }) {
    console.clear();
    console.log(chalk.bold.yellow(`\n${strings.ledgerSetupTitle}`));
    console.log(boxen(chalk.cyan(strings.ledgerSetupGuide), {
        padding: 1,
        margin: { top: 1, bottom: 1 },
        borderStyle: 'round',
        borderColor: 'cyan'
    }));

    // Optional step: Install/Update Quai app via JS SCP over USB HID
    const { installChoice } = await inquirer.prompt([
        {
            type: 'list',
            name: 'installChoice',
            message: strings.ledgerInstallAppPrompt,
            choices: [
                { name: strings.ledgerInstallAppNo, value: 'skip' },
                { name: strings.ledgerInstallAppYes, value: 'install' }
            ],
            loop: false
        }
    ]);

    if (installChoice === 'install') {
        await inquirer.prompt([{ type: 'input', name: 'ready', message: strings.ledgerScpDashboardPrompt }]);
        const transport = new LedgerNodeHIDTransport();
        const session = new LedgerProtocol.LedgerQuaiSession(transport);
        let spinner = ora(strings.ledgerConnectingUsb).start();
        try {
            const devInfo = await session.connect();
            if (!devInfo.supportsSideload || !devInfo.apduFile) {
                throw new Error(`Modelo ${devInfo.model} não suporta sideload SCP do app Quai.`);
            }
            spinner.text = strings.ledgerScpApproveNotice;
            await session.initializeSCP();
            spinner.succeed(chalk.green(`SCP OK — Ledger ${devInfo.model}`));

            const apduDiskPath = path.join(__dirname, 'public', devInfo.apduFile.replace(/^\/+/, ''));
            const apduText = fs.readFileSync(apduDiskPath, 'utf8');

            spinner = ora(strings.ledgerInstallApproveNotice).start();
            await session.installQuaiAppFromApduText(apduText, (cur, total) => {
                const pct = Math.min(100, Math.round((cur / total) * 100));
                spinner.text = `${strings.ledgerInstallApproveNotice} [${pct}% — ${cur}/${total}]`;
            });
            spinner.succeed(chalk.green('App Quai instalado na Ledger com sucesso!'));
        } catch (err) {
            if (spinner && spinner.isSpinning) spinner.fail(chalk.red(err.message));
            throw err;
        } finally {
            try { await session.disconnect(); } catch (_) {}
        }
    }

    const { restoreMode, accountStr, verifyOnDevice } = await inquirer.prompt([
        {
            type: 'list',
            name: 'restoreMode',
            message: strings.ledgerRestoreModePrompt,
            choices: [
                { name: strings.ledgerRestoreBoth, value: 'both' },
                { name: strings.ledgerRestoreMainOnly, value: 'main' },
                { name: strings.ledgerRestoreDerivedOnly, value: 'derived' }
            ],
            loop: false
        },
        {
            type: 'list',
            name: 'accountStr',
            message: strings.ledgerAccountPrompt,
            choices: [
                { name: "Account 0 — m/44'/994'/0'/0/X (Pelagus padrão)", value: '0' },
                { name: "Account 1 — m/44'/994'/1'/0/X", value: '1' },
                { name: "Account 2 — m/44'/994'/2'/0/X", value: '2' },
                { name: "Account 3 — m/44'/994'/3'/0/X", value: '3' }
            ],
            loop: false
        },
        {
            type: 'confirm',
            name: 'verifyOnDevice',
            message: strings.ledgerVerifyPrompt,
            default: true
        }
    ]);

    const accountIndex = parseInt(accountStr, 10) || 0;
    let resolvedMain = null;
    let resolvedDerived = null;
    let lastDeviceInfo = { model: 'Nano S Plus' };

    if (restoreMode === 'main' || restoreMode === 'both') {
        await inquirer.prompt([{ type: 'input', name: 'k', message: chalk.cyan(strings.ledgerUnlockMainPrompt) }]);
        const res = await readLedgerAccountFromUsb({ ora, chalk, strings }, accountIndex, verifyOnDevice);
        resolvedMain = res.resolved;
        lastDeviceInfo = res.deviceInfo || lastDeviceInfo;
    }

    if (restoreMode === 'derived' || restoreMode === 'both') {
        const promptMsg = restoreMode === 'both' ? strings.ledgerSwitchToPassPrompt : strings.ledgerUnlockPassPrompt;
        await inquirer.prompt([{ type: 'input', name: 'k', message: chalk.cyan(promptMsg) }]);
        const res = await readLedgerAccountFromUsb({ ora, chalk, strings }, accountIndex, verifyOnDevice);
        if (resolvedMain && res.resolved.address.toLowerCase() === resolvedMain.address.toLowerCase()) {
            throw new Error(
                'O endereço lido para Passphrase é igual ao Principal! Certifique-se de desbloquear a Ledger com o PIN 2 (Passphrase) antes de prosseguir.'
            );
        }
        resolvedDerived = res.resolved;
        lastDeviceInfo = res.deviceInfo || lastDeviceInfo;
    }

    const summaryLines = [
        `${chalk.bold('Device:')} Ledger ${lastDeviceInfo.model}`,
        `${chalk.bold(strings.mainAddress)} ${resolvedMain ? resolvedMain.address : chalk.dim(strings.derivedNotLinked)}`
    ];
    if (resolvedMain) summaryLines.push(`  ${chalk.dim('Path:')} ${resolvedMain.path}`);
    summaryLines.push(`${chalk.bold(strings.derivedAddress)} ${resolvedDerived ? resolvedDerived.address : chalk.dim(strings.derivedNotLinked)}`);
    if (resolvedDerived) summaryLines.push(`  ${chalk.dim('Path:')} ${resolvedDerived.path}`);

    console.log(boxen(summaryLines.join('\n'), {
        title: strings.configuredAddresses,
        padding: 1,
        margin: 1,
        borderStyle: 'round',
        borderColor: 'green'
    }));

    const savedPath = saveLedgerWalletEnv({
        mainAddress: resolvedMain ? resolvedMain.address : '',
        mainDerivationPath: resolvedMain ? resolvedMain.path : '',
        derivedAddress: resolvedDerived ? resolvedDerived.address : '',
        derivedDerivationPath: resolvedDerived ? resolvedDerived.path : '',
        vendor: 'Ledger',
        model: lastDeviceInfo.model || 'Nano S Plus',
        label: `Ledger ${lastDeviceInfo.model || 'Nano S Plus'}`,
        deviceId: lastDeviceInfo.productId ? `0x${lastDeviceInfo.productId.toString(16)}` : ''
    });

    console.log(chalk.green.bold(`\n${strings.ledgerSavedSuccess} ${savedPath}`));
}

async function runOneKeySetup({ inquirer, chalk, ora, boxen, strings }) {
    console.clear();
    console.log(chalk.bold.cyan(`\n${strings.oneKeySetupTitle}`));
    console.log(boxen(chalk.yellow(strings.oneKeyFirmwareNotice), {
        padding: 1,
        margin: { top: 1, bottom: 1 },
        borderStyle: 'round',
        borderColor: 'yellow'
    }));

    const { includePassphrase } = await inquirer.prompt([
        {
            type: 'confirm',
            name: 'includePassphrase',
            message: strings.oneKeyIncludePassphrasePrompt,
            default: true
        }
    ]);

    const bridgeFetch = async (url, options = {}) => {
        const res = await axios.post(url, options.body || '', {
            headers: {
                'Content-Type': 'text/plain',
                'Origin': 'https://wallet.onekey.so'
            },
            timeout: 120000,
            responseType: 'text',
            transformResponse: [(d) => d],
            validateStatus: () => true
        });
        return {
            ok: res.status >= 200 && res.status < 300,
            status: res.status,
            text: async () => String(res.data || '')
        };
    };

    const transport = new OneKeyProtocol.BridgeTransport({
        baseUrl: ONEKEY_BRIDGE_URL,
        fetchImpl: bridgeFetch
    });
    const session = new OneKeyProtocol.OneKeySession(transport);
    let spinner = ora(strings.oneKeyConnectingBridge).start();

    try {
        await session.open();
        spinner.succeed(chalk.green('OneKey Bridge conectado!'));

        const hwResult = await session.fetchMainAndPassphraseAccountKeys({
            includePassphrase,
            callbacks: {
                onStep: (step) => {
                    if (step === 'main_wallet') {
                        console.log(chalk.cyan(`\n${strings.oneKeyMainStep}`));
                    } else if (step === 'passphrase_wallet') {
                        console.log(chalk.cyan(`\n${strings.oneKeyPassStep}`));
                    }
                },
                onPinRequest: async () => {
                    console.log(chalk.yellow(`\n${strings.oneKeyPinMatrixGuide}\n`));
                    const { pin } = await inquirer.prompt([
                        {
                            type: 'password',
                            name: 'pin',
                            message: strings.oneKeyEnterPinPrompt,
                            mask: '*'
                        }
                    ]);
                    return (pin || '').trim();
                },
                onWebPassphrasePrompt: async () => {
                    const { pass } = await inquirer.prompt([
                        {
                            type: 'password',
                            name: 'pass',
                            message: strings.oneKeyEnterPassPrompt,
                            mask: '*'
                        }
                    ]);
                    return pass || '';
                },
                onPassphraseSent: ({ isEmpty, phase }) => {
                    if (phase === 'passphrase' && !isEmpty) {
                        console.log(chalk.yellow.bold(`\n${strings.oneKeyConfirmPassOnDevice}`));
                    }
                },
                onButtonRequest: ({ phase }) => {
                    if (phase === 'passphrase') {
                        console.log(chalk.yellow.bold(`\n${strings.oneKeyConfirmPassOnDevice}`));
                    } else {
                        console.log(chalk.yellow(`\n${strings.oneKeyConfirmOnDevice}`));
                    }
                }
            }
        });

        const resolvedMain = resolveOneKeyCyprus1Address({
            publicKey: hwResult.mainKey.publicKeyHex,
            chainCode: hwResult.mainKey.chainCodeHex,
            xpub: hwResult.mainKey.xpub
        });

        const resolvedDerived = hwResult.derivedKey
            ? resolveOneKeyCyprus1Address({
                publicKey: hwResult.derivedKey.publicKeyHex,
                chainCode: hwResult.derivedKey.chainCodeHex,
                xpub: hwResult.derivedKey.xpub
            })
            : null;

        if (hwResult.passphraseSkippedReason === 'passphrase_disabled_on_device') {
            console.log(chalk.yellow(`\n${strings.oneKeyPassDisabledOnDevice}`));
        }

        const summaryLines = [
            `${chalk.bold('Device:')} ${hwResult.features.label} (${hwResult.features.model}) | FW v${hwResult.features.firmwareVersion}`,
            `${chalk.bold(strings.mainAddress)} ${resolvedMain.address}`,
            `  ${chalk.dim('Path:')} ${resolvedMain.path}`,
            `${chalk.bold(strings.derivedAddress)} ${resolvedDerived ? resolvedDerived.address : chalk.dim(strings.derivedNotLinked)}`
        ];
        if (resolvedDerived) {
            summaryLines.push(`  ${chalk.dim('Path:')} ${resolvedDerived.path}`);
        }

        console.log(boxen(summaryLines.join('\n'), {
            title: strings.configuredAddresses,
            padding: 1,
            margin: 1,
            borderStyle: 'round',
            borderColor: 'cyan'
        }));

        const savedPath = saveHardwareWalletEnv({
            mainAddress: resolvedMain.address,
            mainDerivationPath: resolvedMain.path,
            mainXpub: hwResult.mainKey.xpub || '',
            derivedAddress: resolvedDerived ? resolvedDerived.address : '',
            derivedDerivationPath: resolvedDerived ? resolvedDerived.path : '',
            derivedXpub: hwResult.derivedKey ? (hwResult.derivedKey.xpub || '') : '',
            vendor: hwResult.features.vendor || 'OneKey',
            model: hwResult.features.model || 'Classic 1S',
            label: hwResult.features.label || 'OneKey Classic 1S',
            deviceId: hwResult.features.deviceId || '',
            firmwareVersion: hwResult.features.firmwareVersion || ''
        });

        console.log(chalk.green.bold(`\n${strings.oneKeySavedSuccess} ${savedPath}`));
    } catch (err) {
        if (spinner && spinner.isSpinning) {
            spinner.fail(chalk.red(err.message));
        }
        console.log(chalk.yellow(`\n${strings.oneKeyBridgeHint}\n`));
        throw err;
    } finally {
        try { await session.close(); } catch (_) {}
    }
}

async function promptConfirmedPassword({ inquirer, chalk, strings }) {
    while (true) {
        const { password } = await inquirer.prompt([
            { type: 'password', name: 'password', message: strings.createPassword, mask: '*' }
        ]);

        const check = validatePasswordStrength(password);
        if (!check.valid) {
            if (check.code === 'TOO_SHORT') {
                console.log(chalk.red(strings.passwordTooShort.replace('{minLength}', MIN_PASSWORD_LENGTH)));
            } else {
                console.log(chalk.red(strings.passwordCantBeEmpty));
            }
            continue;
        }

        const { confirmPassword } = await inquirer.prompt([
            { type: 'password', name: 'confirmPassword', message: strings.confirmPassword, mask: '*' }
        ]);

        if (password !== confirmPassword) {
            console.log(chalk.red(strings.passwordsDoNotMatch));
            continue;
        }

        return password;
    }
}

async function runSetup({ inquirer, chalk, ora, boxen, strings }) {
    let seedPhrase = '';

    console.clear();
    const logo = chalk.red(`
              ████████
          ██████    ██████
        ████          ██████
      ████              ████
     ████                ████
     ████                ████
      ████              ████
       ████          ████████
         ██████    ██████  ██
              ████████      ██`);

    console.log(logo);
    console.log(chalk.bold.white("\n             QUAI NETWORK"));
    console.log(chalk.bold.white(`\n${strings.walletSetup}`));

    const { initialChoice } = await inquirer.prompt([
        {
            type: 'list',
            name: 'initialChoice',
            message: strings.createOrRestore,
            choices: [
                { name: strings.createWallet, value: '1' },
                { name: strings.restoreWallet, value: '2' },
                { name: strings.restoreLedgerWallet, value: '3' },
                { name: strings.restoreOneKeyWallet, value: '4' },
            ],
            loop: false
        },
    ]);

    if (initialChoice === '3') {
        return await runLedgerSetup({ inquirer, chalk, ora, boxen, strings });
    }
    if (initialChoice === '4') {
        return await runOneKeySetup({ inquirer, chalk, ora, boxen, strings });
    }

    if (initialChoice === '1') {
        console.clear();
        console.log(chalk.bold.white(`\n${strings.createWalletTitle}`));
        const { wordCountStr } = await inquirer.prompt([
            {
                type: 'list',
                name: 'wordCountStr',
                message: strings.wordCountPrompt,
                choices: ['12', '24'],
                loop: false
            }
        ]);
        const wordCount = parseInt(wordCountStr, 10);

        const spinner = ora(strings.generatingSeed).start();
        try {
            const entropyBytes = wordCount === 12 ? 16 : 32;
            const entropy = crypto.randomBytes(entropyBytes);
            const mnemonic = quais.Mnemonic.fromEntropy(entropy);
            seedPhrase = mnemonic.phrase;
            spinner.succeed(strings.seedGenerated);
        } catch (err) {
            if (spinner.isSpinning) spinner.fail();
            throw err;
        }

        console.clear();
        console.log(boxen(chalk.red.bold(strings.importantWriteDown), { padding: 1, margin: { top: 1, bottom: 1 }, borderStyle: 'double', borderColor: 'red' }));
        console.log(strings.seedWarning);
        console.log(`${strings.storeOffline}\n`);
        console.log(chalk.cyan.bold(`   ${seedPhrase}\n`));
        await inquirer.prompt([{ type: 'input', name: 'key', message: strings.pressEnterAfterWriting }]);
        console.clear();
    } else {
        console.clear();
        console.log(chalk.bold.white(`\n${strings.restoreWalletTitle}`));
        const { choice } = await inquirer.prompt([
            {
                type: 'list',
                name: 'choice',
                message: strings.howToEnterSeed,
                choices: [
                    { name: strings.pasteFullPhrase, value: '1' },
                    { name: strings.typeWordByWord, value: '2' },
                ],
                loop: false
            },
        ]);

        if (choice === '1') {
            const { pastedPhrase } = await inquirer.prompt([{ type: 'password', name: 'pastedPhrase', message: strings.pasteYourSeed, mask: '*' }]);
            seedPhrase = (pastedPhrase || '').trim().replace(/\s+/g, ' ');
        } else {
            const { wordCountStr } = await inquirer.prompt([
                {
                    type: 'list',
                    name: 'wordCountStr',
                    message: strings.words12or24,
                    choices: ['12', '24'],
                    loop: false
                }
            ]);
            const wordCount = parseInt(wordCountStr, 10);
            const words = [];
            console.log(`\n${strings.enterYourWords.replace('{wordCount}', wordCount)}`);
            for (let i = 0; i < wordCount; i++) {
                const { word } = await inquirer.prompt([{ type: 'password', name: 'word', message: `${strings.word} ${i + 1}:`, mask: '*' }]);
                words.push((word || '').trim());
            }
            seedPhrase = words.join(' ').trim().replace(/\s+/g, ' ');
        }
    }

    if (!seedPhrase || seedPhrase.split(' ').length < 12) {
        throw new Error(strings.incompleteSeed);
    }
    console.log(chalk.green(strings.seedReceived));

    console.log(`\n${strings.setupDerived}`);
    const { bip39Passphrase } = await inquirer.prompt([{ type: 'password', name: 'bip39Passphrase', message: strings.enterBip39, mask: '*' }]);

    const { mainAddress, derivedAddress } = await deriveAddresses(seedPhrase, bip39Passphrase || '');

    console.log(boxen(
        `${chalk.bold(strings.mainAddress)} ${mainAddress}\n${chalk.bold(strings.derivedAddress)} ${derivedAddress}`,
        { title: strings.configuredAddresses, padding: 1, margin: 1, borderStyle: 'round' }
    ));

    const password = await promptConfirmedPassword({ inquirer, chalk, strings });

    const encrypted = encryptSeedPhrase(seedPhrase, password);
    console.log(chalk.green.bold(`\n${strings.walletEncrypted}`));

    const savedPath = saveWalletEnv({
        ...encrypted,
        mainAddress,
        derivedAddress
    });
    console.log(chalk.green.bold(`${strings.walletSaved} ${savedPath}`));
}

module.exports = { runSetup };
