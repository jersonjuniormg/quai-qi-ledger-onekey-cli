// wallet.js
const fs = require('fs');
const path = require('path');
const quais = require('quais');
const { SESSION_TIMEOUT_MS, TX_WAIT_TIMEOUT_MS } = require('./core/config');
const { decryptSeedPhrase } = require('./core/crypto');
const { removeWalletEnv, isHardwareWallet, isLedgerWallet, isOneKeyVaultWallet, getHardwareMetadata, saveLedgerWalletEnv } = require('./core/storage');
const {
    QUAI_CHAIN_ID,
    formatQuaiExact,
    createProvider,
    isInsufficientFundsError,
    verifyDerivedPassphrase,
    resolveOneKeyCyprus1Address,
    getBalances,
    estimateTransferFee,
    buildUnsignedQuaiTx,
    serializeUnsignedQuaiProtoTx,
    assembleSignedQuaiProtoTx,
    broadcastSignedTx,
    waitWithTimeout,
    fetchTransactions,
    getExplorerTxUrl,
    getExplorerAddressUrl
} = require('./core/quai');
const LedgerProtocol = require('./core/ledger-protocol');
const { LedgerNodeHIDTransport } = require('./core/ledger-node-hid');
const { renderAscii } = require('./core/qrcode');
const crypto = require('crypto');
const {
    DEFAULT_MAX_SLIPPAGE_BPS,
    CONVERT_QUAI_TO_QI_GAS_LIMIT,
    UNWRAP_QI_GAS_LIMIT,
    WQI_TRANSFER_GAS_LIMIT,
    WRAPPED_QI_CONTRACT_ADDRESS,
    encodeQuaiToQiSlippageHex,
    encodeTransferWqiData,
    encodeClaimWrappedQiData,
    encodeUnwrapQiData,
    isValidPaymentCode,
    isValidQiAddress,
    isValidQuaiAddress,
    deriveQiWallet,
    syncQiWalletState,
    getConversionQuote,
    findOptimalQuaiToQiAmount,
    getWrappedQiInfo,
    sendQiPayment,
    convertQuaiToQi,
    convertQiToQuai,
    wrapQiToWqi,
    transferWqi,
    claimWrappedQiDeposit,
    unwrapWqiToQi,
    aggregateQiUtxos,
    loadQiPublicCache,
    saveQiPublicCacheEntry,
    recordQiLocalTx,
    reconcileSlotRecentTxs,
    hasCompanionQiWallet,
    loadCompanionQiMetadata,
    saveCompanionQiWallet,
    decryptCompanionQiSeed
} = require('./core/qi');
const {
    startSoftwareIntervalConversion,
    createLedgerIntervalPlan,
    recordLedgerIntervalTx
} = require('./core/qi-intervals');
const {
    parseCounterpartyPaymentCode,
    decompressPubkeyHex,
    deriveStealthQiFromSharedSecret,
    loadLedgerQiStore,
    hasLedgerQiLinked,
    saveLedgerQiSlot,
    syncLedgerQiSlot,
    prepareUnsignedLedgerQiTx,
    computeMuSig2Round2Params,
    finalizeAndBroadcastLedgerQiTx
} = require('./core/ledger-qi');
const { MIN_PASSWORD_LENGTH, validatePasswordStrength } = require('./core/crypto');

let walletCache = {
    decryptedPhrase: null,
    bip39Passphrase: null,
    companionQiPhrase: null,
    qiWalletInstance: null,
    lastActivityAt: null
};

function clearWalletCache() {
    walletCache = {
        decryptedPhrase: null,
        bip39Passphrase: null,
        companionQiPhrase: null,
        qiWalletInstance: null,
        lastActivityAt: null
    };
}

function checkSessionExpiration(chalk, strings) {
    if (walletCache.decryptedPhrase !== null && walletCache.lastActivityAt !== null) {
        if (Date.now() - walletCache.lastActivityAt > SESSION_TIMEOUT_MS) {
            clearWalletCache();
            if (chalk && strings) {
                console.log(chalk.yellow(`\n${strings.sessionExpiredNotice}`));
            }
            return true;
        }
    }
    return false;
}

function touchSession() {
    if (walletCache.decryptedPhrase !== null) {
        walletCache.lastActivityAt = Date.now();
    }
}

function isCancelInput(input) {
    const clean = (input || '').trim().toLowerCase();
    return clean === '' || clean === '0' || clean === 'cancel' || clean === 'cancelar' || clean === 'voltar' || clean === 'back';
}

function lockWallet({ chalk, strings }) {
    clearWalletCache();
    console.log(chalk.yellow.bold(`\n${strings.walletLocked}`));
}

async function getDecryptedSeedPhrase({ inquirer, chalk, ora, strings }) {
    checkSessionExpiration(chalk, strings);
    if (walletCache.decryptedPhrase) {
        touchSession();
        return walletCache.decryptedPhrase;
    }

    console.log(chalk.yellow(strings.walletIsLocked));
    const { decryptionPassword } = await inquirer.prompt([
        { type: 'password', name: 'decryptionPassword', message: strings.unlockPrompt, mask: '*' }
    ]);

    if (!decryptionPassword) {
        console.log(chalk.yellow(strings.opCancelled));
        return null;
    }

    const spinner = ora(strings.decryptingWallet).start();
    try {
        const decryptedSeed = decryptSeedPhrase(decryptionPassword, process.env);
        walletCache.decryptedPhrase = decryptedSeed;
        walletCache.lastActivityAt = Date.now();
        spinner.succeed(chalk.green(strings.decryptionSuccess));
        return decryptedSeed;
    } catch (_) {
        if (spinner.isSpinning) {
            spinner.fail(chalk.red(strings.decryptionFailed));
        }
        throw new Error(strings.incorrectPassword);
    } finally {
        if (spinner.isSpinning) {
            spinner.stop();
        }
    }
}

async function getVerifiedBip39Passphrase(modules, seedPhrase) {
    const { inquirer, chalk, strings } = modules;

    if (walletCache.bip39Passphrase !== null) {
        const cachedCheck = await verifyDerivedPassphrase(seedPhrase, walletCache.bip39Passphrase, process.env.DERIVED_ADDRESS);
        if (cachedCheck.valid) {
            console.log(chalk.blue(strings.usingBip39FromSession));
            return walletCache.bip39Passphrase;
        }
        walletCache.bip39Passphrase = null;
    }

    const { bip39 } = await inquirer.prompt([
        { type: 'password', name: 'bip39', message: strings.enterBip39, mask: '*' }
    ]);

    const candidate = bip39 || '';
    const check = await verifyDerivedPassphrase(seedPhrase, candidate, process.env.DERIVED_ADDRESS);
    if (!check.valid) {
        if (candidate === '') {
            console.log(chalk.yellow(strings.opCancelled));
            return null;
        }
        console.log(chalk.red.bold(`\n${strings.bip39MismatchError}`));
        return null;
    }

    walletCache.bip39Passphrase = candidate;
    return candidate;
}

async function checkBalance({ ora, chalk, boxen, strings }) {
    const spinner = ora(strings.fetchingBalances).start();
    try {
        const mainAddress = process.env.MAIN_ADDRESS || null;
        const derivedAddress = process.env.DERIVED_ADDRESS || null;
        if (!mainAddress && !derivedAddress) {
            throw new Error(strings.addressesNotFound);
        }

        const balances = await getBalances(mainAddress, derivedAddress);
        spinner.succeed(strings.balancesFetched);

        const mainBlock = balances.main
            ? `${chalk.bold(strings.mainWallet)}\n  ${chalk.dim(strings.address)} ${balances.main.address}\n  ${chalk.dim(strings.balance)} ${chalk.green(balances.main.balanceQuai + ' QUAI')}`
            : `${chalk.bold(strings.mainWallet)}\n  ${chalk.dim(strings.derivedNotLinked)}`;

        const derivedBlock = balances.derived
            ? `${chalk.bold(strings.derivedWalletWithBip39)}\n  ${chalk.dim(strings.address)} ${balances.derived.address}\n  ${chalk.dim(strings.balance)} ${chalk.green(balances.derived.balanceQuai + ' QUAI')}`
            : `${chalk.bold(strings.derivedWalletWithBip39)}\n  ${chalk.dim(strings.derivedNotLinked)}`;

        const balanceBox = boxen(
            `${mainBlock}\n\n${derivedBlock}`,
            {
                title: isLedgerWallet()
                    ? `${strings.balanceSummary} [Ledger]`
                    : (isHardwareWallet()
                        ? `${strings.balanceSummary} [OneKey Classic 1S]`
                        : (isOneKeyVaultWallet() ? `${strings.balanceSummary} [OneKey Smart Vault]` : strings.balanceSummary)),
                padding: 1,
                margin: 1,
                borderStyle: 'round',
                borderColor: 'cyan'
            }
        );
        console.log(balanceBox);
    } catch (error) {
        if (spinner && spinner.isSpinning) {
            spinner.fail(chalk.red(strings.failedToFetchBalances));
        }
        console.error(chalk.red(`\n${strings.errorCheckingBalance}`), error.shortMessage || error.message);
    } finally {
        if (spinner && spinner.isSpinning) {
            spinner.stop();
        }
    }
}

async function showReceiveAddresses({ inquirer, chalk, boxen, strings }) {
    try {
        const mainAddress = process.env.MAIN_ADDRESS || null;
        const derivedAddress = process.env.DERIVED_ADDRESS || null;
        if (!mainAddress && !derivedAddress) {
            throw new Error(strings.addressesNotFound);
        }

        const choices = [];
        if (mainAddress) {
            choices.push({ name: `${strings.mainWallet} (${mainAddress})`, value: 'main' });
        }
        if (derivedAddress) {
            choices.push({ name: `${strings.derivedWalletWithBip39} (${derivedAddress})`, value: 'derived' });
        }
        choices.push({ name: chalk.dim(strings.backToMenuOpt), value: 'back' });

        const { choice } = await inquirer.prompt([{
            type: 'list',
            name: 'choice',
            message: strings.whichReceiveAddress,
            choices,
            loop: false
        }]);

        if (choice === 'back') return;

        const address = choice === 'main' ? mainAddress : derivedAddress;
        const label = choice === 'main' ? strings.mainWallet : strings.derivedWalletWithBip39;
        const qrAscii = renderAscii(address, 2);

        console.log(boxen(
            `${chalk.bold.cyan(label)}\n\n` +
            `${chalk.bold(strings.address)} ${chalk.white.bold(address)}\n` +
            `${chalk.dim(strings.explorerLinkLabel)} ${chalk.underline(getExplorerAddressUrl(address))}`,
            {
                title: strings.receiveTitle,
                padding: 1,
                margin: { top: 1, bottom: 1 },
                borderStyle: 'round',
                borderColor: 'green'
            }
        ));
        console.log(qrAscii);
    } catch (error) {
        console.error(chalk.red(`\n${strings.error}:`), error.message);
    }
}

async function listTransactions(modules, transactionType) {
    const { inquirer, ora, chalk, boxen, strings } = modules;
    let spinner;
    try {
        const mainAddress = process.env.MAIN_ADDRESS || null;
        const derivedAddress = process.env.DERIVED_ADDRESS || null;
        if (!mainAddress && !derivedAddress) {
            throw new Error(strings.addressesNotFound);
        }

        const choices = [];
        if (mainAddress) {
            choices.push({ name: `${strings.mainWallet} (${mainAddress})`, value: '1' });
        }
        if (derivedAddress) {
            choices.push({ name: `${strings.derivedWalletWithBip39} (${derivedAddress})`, value: '2' });
        }
        choices.push({ name: chalk.dim(strings.backToMenuOpt), value: 'back' });

        const { choice } = await inquirer.prompt([{
            type: 'list',
            name: 'choice',
            message: strings.whichAddress,
            choices,
            loop: false
        }]);

        if (choice === 'back') return;

        const targetAddress = choice === '1' ? mainAddress : derivedAddress;
        const walletName = choice === '1' ? strings.mainWallet : strings.derivedWalletWithBip39;

        spinner = ora(strings.fetchingTransactions.replace('{walletName}', walletName)).start();
        const result = await fetchTransactions(targetAddress, transactionType, 'desc');

        if (result.empty) {
            spinner.succeed(chalk.yellow(strings.noTransactionsFound));
            return;
        }

        spinner.succeed(strings.historyFetched);
        const filteredTransactions = result.transactions;
        const title = transactionType === 'received' ? strings.receivedHistory : strings.sentHistory;

        console.log(chalk.bold.cyan(`\n${title}`));

        if (filteredTransactions.length === 0) {
            const typeString = transactionType === 'received' ? strings.typeReceived : strings.typeSent;
            console.log(chalk.yellow(strings.noTransactionsOfType.replace('{type}', typeString)));
        } else {
            filteredTransactions.forEach(tx => {
                const date = new Date(tx.timeStamp * 1000).toLocaleString(strings.goodbye === 'Até mais!' ? 'pt-BR' : 'en-US');

                let amountDisplay;
                let fromToDisplay;
                if (transactionType === 'received') {
                    amountDisplay = chalk.green(`+ ${tx.value} QUAI`);
                    fromToDisplay = `${chalk.bold(strings.from)} ${tx.from}`;
                } else {
                    amountDisplay = chalk.red(`- ${tx.value} QUAI`);
                    fromToDisplay = `${chalk.bold(strings.to)} ${tx.to}`;
                }

                const txBox = boxen(
                    `${chalk.bold(strings.date)} ${date}\n` +
                    `${fromToDisplay}\n` +
                    `${chalk.bold(strings.value)} ${amountDisplay}\n` +
                    `${chalk.dim(strings.explorerLinkLabel)} ${getExplorerTxUrl(tx.hash)}`,
                    {
                        padding: 1,
                        margin: { top: 1 },
                        borderStyle: 'round',
                        title: `${strings.hash} ${tx.hash}`
                    }
                );
                console.log(txBox);
            });
        }
    } catch (error) {
        if (spinner && spinner.isSpinning) {
            spinner.fail(chalk.red(strings.failedToFetchTx));
        }

        if (error.response && error.response.status === 502) {
            console.error(chalk.red(`\n${strings.quaiscanError}`));
        } else {
            console.error(chalk.red(`\n${strings.errorListingTx}`), error.message);
        }
    } finally {
        if (spinner && spinner.isSpinning) {
            spinner.stop();
        }
    }
}

async function sendLedgerTransactionFlow(modules, { source, presetDestination = null }) {
    const { inquirer, chalk, ora, strings } = modules;
    const hw = getHardwareMetadata();
    const senderAddress = source === 'derived' ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;
    const derivationPath = source === 'derived'
        ? (hw.derivedDerivationPath || process.env.DERIVED_DERIVATION_PATH)
        : (hw.mainDerivationPath || process.env.MAIN_DERIVATION_PATH);

    if (!senderAddress || !derivationPath) {
        const slotName = source === 'derived' ? strings.derivedWalletWithBip39 : strings.mainWallet;
        console.log(chalk.yellow(`\n${strings.ledgerSourceNotLinked.replace('{slot}', slotName)}`));
        return;
    }

    let spinner;
    let session = null;
    try {
        const provider = createProvider();
        spinner = ora(strings.estimatingFee).start();
        const senderBalance = await provider.getBalance(senderAddress);
        const senderBalanceQuai = formatQuaiExact(senderBalance);

        let initialFee = await estimateTransferFee({
            from: senderAddress,
            to: presetDestination || senderAddress,
            valueWei: 0n,
            balanceWei: senderBalance,
            provider
        });
        spinner.succeed(strings.feeEstimated);

        console.log(chalk.yellow(`\n${source === 'derived' ? strings.sourceWalletDerived : strings.sourceWallet} [Ledger ${hw.model}]`));
        console.log(`  ${strings.address} ${senderAddress}`);
        console.log(`  ${chalk.dim('Path:')} ${derivationPath}`);
        console.log(`  ${strings.balance} ${chalk.green(senderBalanceQuai + ' QUAI')}`);
        console.log(`  ${strings.estimatedFeeLabel} ${chalk.cyan('~' + initialFee.estimatedFeeQuai + ' QUAI')}`);
        console.log(`  ${strings.maxSendableLabel} ${chalk.green(initialFee.maxSendableQuai + ' QUAI')}`);

        if (senderBalance === 0n) {
            console.log(chalk.red(`\n${strings.insufficientBalance}`));
            return;
        }
        if (initialFee.maxSendableWei === 0n) {
            console.log(chalk.red(`\n${strings.insufficientBalanceForAnyTx.replace('{fee}', initialFee.estimatedFeeQuai)}`));
            return;
        }

        let toAddress = presetDestination;
        if (toAddress) {
            console.log(chalk.blue(`\n${strings.destinationIsDerived.replace('{toAddress}', toAddress)}`));
        } else {
            const destResp = await inquirer.prompt([
                {
                    type: 'input',
                    name: 'toAddress',
                    message: strings.enterDestination,
                    validate: (input) => {
                        if (isCancelInput(input)) return true;
                        return quais.isAddress((input || '').trim()) ? true : strings.invalidAddress;
                    }
                }
            ]);
            if (isCancelInput(destResp.toAddress)) {
                console.log(chalk.yellow(strings.opCancelled));
                return;
            }
            toAddress = destResp.toAddress.trim();
        }

        initialFee = await estimateTransferFee({
            from: senderAddress,
            to: toAddress,
            valueWei: 0n,
            balanceWei: senderBalance,
            provider
        });

        const { amount } = await inquirer.prompt([
            {
                type: 'input',
                name: 'amount',
                message: strings.enterAmountWithMax.replace('{maxAmount}', initialFee.maxSendableQuai),
                validate: (input) => {
                    if (isCancelInput(input)) return true;
                    const clean = (input || '').trim().toLowerCase();
                    if (clean === 'max') return true;
                    const parsed = parseFloat(clean.replace(',', '.'));
                    return (!isNaN(parsed) && parsed > 0) ? true : strings.invalidNumber;
                }
            }
        ]);

        if (isCancelInput(amount)) {
            console.log(chalk.yellow(strings.opCancelled));
            return;
        }

        let amountToSendWei;
        let displayAmount;
        if (amount.trim().toLowerCase() === 'max') {
            amountToSendWei = initialFee.maxSendableWei;
            displayAmount = initialFee.maxSendableQuai;
        } else {
            displayAmount = amount.trim().replace(',', '.');
            amountToSendWei = quais.parseQuai(displayAmount);
        }

        if (amountToSendWei <= 0n) {
            throw new Error(strings.invalidAmountPositive);
        }
        if (amountToSendWei > senderBalance) {
            throw new Error(strings.insufficientBalanceError.replace('{balanceQuai}', senderBalanceQuai));
        }

        const prepared = await buildUnsignedQuaiTx({
            from: senderAddress,
            to: toAddress,
            valueWei: amountToSendWei,
            provider
        });

        if (amountToSendWei + prepared.fee.estimatedFeeWei > prepared.balanceWei) {
            throw new Error(
                strings.insufficientFundsWithFeeDetail
                    .replace('{fee}', prepared.fee.estimatedFeeQuai)
                    .replace('{maxAmount}', prepared.fee.maxSendableQuai)
            );
        }

        const { confirm } = await inquirer.prompt([
            {
                type: 'confirm',
                name: 'confirm',
                message: strings.confirmSendWithFee
                    .replace('{amount}', displayAmount)
                    .replace('{fee}', prepared.fee.estimatedFeeQuai)
                    .replace('{toAddress}', toAddress),
                default: false
            }
        ]);
        if (!confirm) {
            console.log(chalk.yellow(strings.opCancelled));
            return;
        }

        const pinHint = source === 'derived' ? strings.ledgerPin2Hint : strings.ledgerPin1Hint;
        await inquirer.prompt([
            { type: 'input', name: 'ready', message: chalk.cyan(strings.ledgerSignReadyPrompt.replace('{pinHint}', pinHint)) }
        ]);

        spinner = ora(strings.ledgerConnectingUsb).start();
        const transport = new LedgerNodeHIDTransport();
        session = new LedgerProtocol.LedgerQuaiSession(transport);
        await session.connect();

        const txParams = {
            from: prepared.from,
            to: prepared.to,
            valueWei: prepared.valueWei,
            gasPrice: prepared.gasPrice,
            gasLimit: prepared.gasLimit,
            nonce: prepared.nonce,
            chainId: prepared.chainId || QUAI_CHAIN_ID,
            data: '0x'
        };
        const { rawTxHex } = serializeUnsignedQuaiProtoTx(txParams);

        spinner.text = strings.ledgerSigningOnDevice;
        const ledgerSig = await session.signProtoTransaction(derivationPath, rawTxHex, txParams.chainId, { toAddress: txParams.to });

        spinner.text = strings.ledgerSignedBroadcasting;
        const { signedTx } = assembleSignedQuaiProtoTx({
            txParams,
            r: ledgerSig.r,
            s: ledgerSig.s,
            yParity: ledgerSig.yParity
        });

        const tx = await broadcastSignedTx(signedTx, provider);
        const explorerLink = getExplorerTxUrl(tx.hash);
        spinner.text = strings.txSent.replace('{hash}', tx.hash);

        try {
            const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
            spinner.succeed(chalk.green(strings.txConfirmed.replace('{blockNumber}', receipt.blockNumber)));
            console.log(chalk.cyan(`  ${strings.explorerLinkLabel} ${explorerLink}`));
        } catch (waitErr) {
            if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
                if (spinner.isSpinning) spinner.warn(chalk.yellow(strings.txTimeoutWarning));
                console.log(chalk.cyan(`  ${strings.hash} ${tx.hash}`));
                console.log(chalk.cyan(`  ${strings.explorerLinkLabel} ${explorerLink}`));
                return;
            }
            throw waitErr;
        }
    } catch (error) {
        if (spinner && spinner.isSpinning) spinner.fail(chalk.red(strings.txFailed));
        if (isInsufficientFundsError(error)) {
            console.error(chalk.red(`\n${strings.insufficientFundsForGas}`));
        } else {
            console.error(chalk.red(`\n${strings.errorDuringSend}`), error.shortMessage || error.message);
        }
    } finally {
        if (spinner && spinner.isSpinning) spinner.stop();
        if (session) {
            try { await session.disconnect(); } catch (_) {}
        }
    }
}

async function linkLedgerAccount({ inquirer, chalk, ora, strings }) {
    if (!isLedgerWallet()) return;
    const linkingMain = !process.env.MAIN_ADDRESS && Boolean(process.env.DERIVED_ADDRESS);
    const promptMsg = linkingMain ? strings.ledgerUnlockMainPrompt : strings.ledgerUnlockPassPrompt;
    await inquirer.prompt([{ type: 'input', name: 'ready', message: chalk.cyan(promptMsg) }]);

    const transport = new LedgerNodeHIDTransport();
    const session = new LedgerProtocol.LedgerQuaiSession(transport);
    let spinner = ora(strings.ledgerConnectingUsb).start();
    try {
        await session.connect();
        spinner.text = strings.ledgerReadingAccount.replace('{account}', '0');
        const acct = await session.getQuaiAccountPublicKey(0);
        const resolved = resolveOneKeyCyprus1Address({
            publicKey: acct.publicKeyHex,
            chainCode: acct.chainCodeHex,
            account: 0
        });

        const otherAddr = linkingMain ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;
        if (otherAddr && resolved.address.toLowerCase() === otherAddr.toLowerCase()) {
            throw new Error(
                linkingMain
                    ? 'O endereço lido é igual ao da Passphrase! Desbloqueie com o PIN 1 (sem Passphrase).'
                    : 'O endereço lido é igual ao Principal! Desbloqueie com o PIN 2 (Passphrase).'
            );
        }

        spinner.text = strings.ledgerVerifyOnScreen.replace('{address}', resolved.address);
        await session.verifyAddressOnDevice(resolved.path, 9);

        const hw = getHardwareMetadata();
        saveLedgerWalletEnv({
            mainAddress: linkingMain ? resolved.address : (process.env.MAIN_ADDRESS || ''),
            mainDerivationPath: linkingMain ? resolved.path : (process.env.MAIN_DERIVATION_PATH || ''),
            derivedAddress: linkingMain ? (process.env.DERIVED_ADDRESS || '') : resolved.address,
            derivedDerivationPath: linkingMain ? (process.env.DERIVED_DERIVATION_PATH || '') : resolved.path,
            vendor: 'Ledger',
            model: hw.model || 'Nano S Plus',
            label: hw.label || 'Ledger Nano S Plus',
            deviceId: hw.deviceId || ''
        });

        spinner.succeed(chalk.green(`${strings.ledgerLinkedSuccess} ${resolved.address} (${resolved.path})`));
    } catch (err) {
        if (spinner && spinner.isSpinning) spinner.fail(chalk.red(err.message));
        console.error(chalk.red(`\n${strings.error}:`), err.message);
    } finally {
        try { await session.disconnect(); } catch (_) {}
    }
}

async function sendTransactionFlow(modules, { source, presetDestination = null }) {
    const { inquirer, chalk, ora, boxen, strings } = modules;
    if (isLedgerWallet()) {
        return await sendLedgerTransactionFlow(modules, { source, presetDestination });
    }
    if (isHardwareWallet()) {
        const hw = getHardwareMetadata();
        const path = source === 'derived'
            ? (hw.derivedDerivationPath || strings.derivedNotLinked)
            : hw.mainDerivationPath;
        console.log(boxen(
            chalk.yellow(strings.oneKeySendBlockedMsg.replace('{path}', path)),
            {
                title: strings.oneKeySendBlockedTitle,
                padding: 1,
                margin: 1,
                borderStyle: 'round',
                borderColor: 'yellow'
            }
        ));
        return;
    }
    if (isOneKeyVaultWallet() && source === 'derived') {
        console.log(boxen(
            chalk.yellow(strings.vaultCliSendMsg),
            {
                title: strings.vaultCliSendTitle,
                padding: 1,
                margin: 1,
                borderStyle: 'round',
                borderColor: 'yellow'
            }
        ));
        return;
    }
    let spinner;
    try {
        const phrase = await getDecryptedSeedPhrase(modules);
        if (!phrase) return;

        let bip39Passphrase = '';
        if (source === 'derived') {
            const verified = await getVerifiedBip39Passphrase(modules, phrase);
            if (verified === null) return;
            bip39Passphrase = verified;
        }

        const provider = createProvider();
        const senderMnemonic = source === 'derived'
            ? quais.Mnemonic.fromPhrase(phrase, bip39Passphrase)
            : quais.Mnemonic.fromPhrase(phrase);
        const senderWallet = quais.QuaiHDWallet.fromMnemonic(senderMnemonic);
        await senderWallet.connect(provider);

        const senderAddress = (await senderWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;

        spinner = ora(strings.estimatingFee).start();
        const senderBalance = await provider.getBalance(senderAddress);
        const senderBalanceQuai = formatQuaiExact(senderBalance);

        let initialFee = await estimateTransferFee({
            from: senderAddress,
            to: presetDestination || senderAddress,
            valueWei: 0n,
            balanceWei: senderBalance,
            provider
        });
        spinner.succeed(strings.feeEstimated);

        console.log(chalk.yellow(`\n${source === 'derived' ? strings.sourceWalletDerived : strings.sourceWallet}`));
        console.log(`  ${strings.address} ${senderAddress}`);
        console.log(`  ${strings.balance} ${chalk.green(senderBalanceQuai + ' QUAI')}`);
        console.log(`  ${strings.estimatedFeeLabel} ${chalk.cyan('~' + initialFee.estimatedFeeQuai + ' QUAI')}`);
        console.log(`  ${strings.maxSendableLabel} ${chalk.green(initialFee.maxSendableQuai + ' QUAI')}`);

        if (senderBalance === 0n) {
            console.log(chalk.red(`\n${strings.insufficientBalance}`));
            return;
        }
        if (initialFee.maxSendableWei === 0n) {
            console.log(chalk.red(`\n${strings.insufficientBalanceForAnyTx.replace('{fee}', initialFee.estimatedFeeQuai)}`));
            return;
        }

        let toAddress = presetDestination;
        if (toAddress) {
            console.log(chalk.blue(`\n${strings.destinationIsDerived.replace('{toAddress}', toAddress)}`));
        } else {
            const destResp = await inquirer.prompt([
                {
                    type: 'input',
                    name: 'toAddress',
                    message: strings.enterDestination,
                    validate: (input) => {
                        if (isCancelInput(input)) return true;
                        return quais.isAddress((input || '').trim()) ? true : strings.invalidAddress;
                    }
                }
            ]);
            if (isCancelInput(destResp.toAddress)) {
                console.log(chalk.yellow(strings.opCancelled));
                return;
            }
            toAddress = destResp.toAddress.trim();
        }

        // Re-estimate fee for exact destination address
        initialFee = await estimateTransferFee({
            from: senderAddress,
            to: toAddress,
            valueWei: 0n,
            balanceWei: senderBalance,
            provider
        });

        const { amount } = await inquirer.prompt([
            {
                type: 'input',
                name: 'amount',
                message: strings.enterAmountWithMax.replace('{maxAmount}', initialFee.maxSendableQuai),
                validate: (input) => {
                    if (isCancelInput(input)) return true;
                    const clean = (input || '').trim().toLowerCase();
                    if (clean === 'max') return true;
                    const parsed = parseFloat(clean.replace(',', '.'));
                    return (!isNaN(parsed) && parsed > 0) ? true : strings.invalidNumber;
                }
            }
        ]);

        if (isCancelInput(amount)) {
            console.log(chalk.yellow(strings.opCancelled));
            return;
        }

        let amountToSendWei;
        let displayAmount;
        if (amount.trim().toLowerCase() === 'max') {
            amountToSendWei = initialFee.maxSendableWei;
            displayAmount = initialFee.maxSendableQuai;
        } else {
            displayAmount = amount.trim().replace(',', '.');
            amountToSendWei = quais.parseQuai(displayAmount);
        }

        if (amountToSendWei <= 0n) {
            throw new Error(strings.invalidAmountPositive);
        }
        if (amountToSendWei > senderBalance) {
            throw new Error(strings.insufficientBalanceError.replace('{balanceQuai}', senderBalanceQuai));
        }

        // Check total cost including estimated gas fee
        const finalFee = await estimateTransferFee({
            from: senderAddress,
            to: toAddress,
            valueWei: amountToSendWei,
            balanceWei: senderBalance,
            provider
        });

        if (amountToSendWei + finalFee.estimatedFeeWei > senderBalance) {
            throw new Error(
                strings.insufficientFundsWithFeeDetail
                    .replace('{fee}', finalFee.estimatedFeeQuai)
                    .replace('{maxAmount}', finalFee.maxSendableQuai)
            );
        }

        const { confirm } = await inquirer.prompt([
            {
                type: 'confirm',
                name: 'confirm',
                message: strings.confirmSendWithFee
                    .replace('{amount}', displayAmount)
                    .replace('{fee}', finalFee.estimatedFeeQuai)
                    .replace('{toAddress}', toAddress),
                default: false
            }
        ]);
        if (!confirm) {
            console.log(chalk.yellow(strings.opCancelled));
            return;
        }

        touchSession();
        spinner = ora(strings.broadcastingTx).start();
        const tx = await senderWallet.sendTransaction({
            from: senderAddress,
            to: toAddress,
            value: amountToSendWei
        });

        const explorerLink = getExplorerTxUrl(tx.hash);
        spinner.text = strings.txSent.replace('{hash}', tx.hash);

        try {
            const receipt = await waitWithTimeout(tx, 1, TX_WAIT_TIMEOUT_MS);
            spinner.succeed(chalk.green(strings.txConfirmed.replace('{blockNumber}', receipt.blockNumber)));
            console.log(chalk.cyan(`  ${strings.explorerLinkLabel} ${explorerLink}`));
        } catch (waitErr) {
            if (waitErr.code === 'TX_CONFIRMATION_TIMEOUT') {
                if (spinner.isSpinning) {
                    spinner.warn(chalk.yellow(strings.txTimeoutWarning));
                }
                console.log(chalk.cyan(`  ${strings.hash} ${tx.hash}`));
                console.log(chalk.cyan(`  ${strings.explorerLinkLabel} ${explorerLink}`));
                return;
            }
            throw waitErr;
        }
    } catch (error) {
        if (spinner && spinner.isSpinning) {
            spinner.fail(chalk.red(strings.txFailed));
        }
        if (isInsufficientFundsError(error)) {
            console.error(chalk.red(`\n${strings.insufficientFundsForGas}`));
        } else {
            console.error(chalk.red(`\n${strings.errorDuringSend}`), error.shortMessage || error.message);
        }
    } finally {
        if (spinner && spinner.isSpinning) {
            spinner.stop();
        }
    }
}

async function sendFromMainWallet(modules) {
    return sendTransactionFlow(modules, { source: 'main' });
}

async function sendFromDerivedWallet(modules) {
    return sendTransactionFlow(modules, { source: 'derived' });
}

async function sendToDerivedWallet(modules) {
    const { chalk, strings } = modules;
    const toAddress = process.env.DERIVED_ADDRESS;
    if (!toAddress) {
        console.error(chalk.red(`\n${strings.error}:`), strings.addressesNotFound);
        return;
    }
    return sendTransactionFlow(modules, { source: 'main', presetDestination: toAddress });
}

async function revealSeedPhrase({ inquirer, chalk, ora, boxen, strings }) {
    if (isHardwareWallet()) {
        const title = isLedgerWallet() ? 'Ledger Hardware Wallet' : 'OneKey Classic 1S';
        console.log(boxen(chalk.cyan(strings.oneKeyRevealSeedNotSupported), {
            title,
            padding: 1,
            margin: 1,
            borderStyle: 'round',
            borderColor: 'cyan'
        }));
        await inquirer.prompt([{ type: 'input', name: 'key', message: chalk.dim(strings.pressEnterToContinue) }]);
        return;
    }
    let spinner;
    try {
        console.log(chalk.yellow.bold(`\n${strings.revealSeedWarning}\n`));
        const { password } = await inquirer.prompt([
            { type: 'password', name: 'password', message: strings.verifyPasswordPrompt, mask: '*' }
        ]);

        if (!password) {
            console.log(chalk.yellow(strings.opCancelled));
            return;
        }

        spinner = ora(strings.decryptingWallet).start();
        const seedPhrase = decryptSeedPhrase(password, process.env);
        spinner.succeed(chalk.green(strings.decryptionSuccess));

        console.log(boxen(
            chalk.cyan.bold(seedPhrase),
            {
                title: strings.revealSeedTitle,
                padding: 1,
                margin: 1,
                borderStyle: 'double',
                borderColor: 'red'
            }
        ));

        await inquirer.prompt([{ type: 'input', name: 'key', message: chalk.dim(strings.pressEnterToHideSeed) }]);
        console.clear();
    } catch (_) {
        if (spinner && spinner.isSpinning) {
            spinner.fail(chalk.red(strings.decryptionFailed));
        }
        console.error(chalk.red(`\n${strings.incorrectPassword}`));
    } finally {
        if (spinner && spinner.isSpinning) {
            spinner.stop();
        }
    }
}

async function resetWallet({ inquirer, chalk, strings }) {
    try {
        const isHw = isHardwareWallet();
        console.log(chalk.red.bold(`\n${isHw ? strings.oneKeyResetWarning : strings.resetWalletWarning}\n`));
        const { confirm } = await inquirer.prompt([
            { type: 'confirm', name: 'confirm', message: strings.confirmResetWallet, default: false }
        ]);
        if (!confirm) {
            console.log(chalk.yellow(strings.opCancelled));
            return false;
        }

        if (!isHw) {
            const { password } = await inquirer.prompt([
                { type: 'password', name: 'password', message: strings.verifyPasswordPrompt, mask: '*' }
            ]);

            if (!password) {
                console.log(chalk.yellow(strings.opCancelled));
                return false;
            }

            try {
                decryptSeedPhrase(password, process.env);
            } catch (_) {
                console.error(chalk.red(`\n${strings.incorrectPassword}`));
                return false;
            }
        }

        removeWalletEnv(clearWalletCache);
        console.log(chalk.green.bold(`\n${strings.walletResetSuccess}`));
        return true;
    } catch (error) {
        console.error(chalk.red(`\n${strings.error}:`), error.message);
        return false;
    }
}

// ==========================================
// CLI QI WALLET (UTXO / BIP-47 / CONVERSIONS / wQI)
// ==========================================
async function resolveCliQiWallet(modules) {
    const { inquirer, chalk, strings } = modules;
    const isHw = isHardwareWallet() || isOneKeyVaultWallet();

    if (isHw) {
        if (!hasCompanionQiWallet()) {
            console.log(chalk.yellow(`\n${strings.qiHwNotSupportedNotice}\n`));
            return null;
        }
        if (!walletCache.companionQiPhrase) {
            const { pwd } = await inquirer.prompt([
                { type: 'password', name: 'pwd', message: strings.qiEnterCompanionPwd, mask: '*' }
            ]);
            if (!pwd) return null;
            walletCache.companionQiPhrase = decryptCompanionQiSeed(pwd);
            walletCache.lastActivityAt = Date.now();
        }
        if (!walletCache.qiWalletInstance) {
            const d = await deriveQiWallet(walletCache.companionQiPhrase, '', createProvider());
            walletCache.qiWalletInstance = d.qiWallet;
        }
        return { qiWallet: walletCache.qiWalletInstance, seedPhrase: walletCache.companionQiPhrase, bip39Passphrase: '', slot: 'companion' };
    }

    const seedPhrase = await getDecryptedSeedPhrase(modules);
    if (!seedPhrase) return null;
    if (!walletCache.qiWalletInstance) {
        const d = await deriveQiWallet(seedPhrase, '', createProvider());
        walletCache.qiWalletInstance = d.qiWallet;
    }
    return { qiWallet: walletCache.qiWalletInstance, seedPhrase, bip39Passphrase: '', slot: 'main' };
}

async function setupCliCompanionQi(modules) {
    const { inquirer, chalk, boxen, strings } = modules;
    const { action } = await inquirer.prompt([{
        type: 'list',
        name: 'action',
        message: strings.qiCompanionSetupAction,
        choices: [
            { name: strings.qiCompanionCreate, value: 'create' },
            { name: strings.qiCompanionRestore, value: 'restore' },
            { name: chalk.dim(strings.backToMenuOpt), value: 'back' }
        ],
        loop: false
    }]);
    if (action === 'back') return;

    let seedPhrase = '';
    let bip39Passphrase = '';
    if (action === 'create') {
        seedPhrase = quais.Mnemonic.fromEntropy(crypto.randomBytes(16)).phrase;
        console.log(boxen(chalk.yellow.bold(seedPhrase), {
            title: '⚠️ BACKUP QI SEED PHRASE',
            padding: 1,
            margin: 1,
            borderStyle: 'double',
            borderColor: 'yellow'
        }));
    } else {
        const ans = await inquirer.prompt([
            { type: 'input', name: 'seed', message: strings.pasteSeedPrompt || 'Seed (12/24 words):' },
            { type: 'password', name: 'bip39', message: strings.enterBip39, mask: '*' }
        ]);
        seedPhrase = String(ans.seed || '').trim().replace(/\s+/g, ' ');
        bip39Passphrase = ans.bip39 || '';
        quais.Mnemonic.fromPhrase(seedPhrase, bip39Passphrase);
    }

    const { pwd, pwd2 } = await inquirer.prompt([
        { type: 'password', name: 'pwd', message: `${strings.qiEnterCompanionPwd} (min ${MIN_PASSWORD_LENGTH})`, mask: '*' },
        { type: 'password', name: 'pwd2', message: strings.confirmPasswordPrompt || 'Confirm:', mask: '*' }
    ]);
    if (pwd !== pwd2 || !validatePasswordStrength(pwd).valid) {
        console.log(chalk.red(strings.error));
        return;
    }

    const saved = await saveCompanionQiWallet({ seedPhrase, password: pwd, bip39Passphrase });
    walletCache.companionQiPhrase = seedPhrase;
    walletCache.qiWalletInstance = null;
    console.log(chalk.green.bold(`\n${strings.qiCompanionSaved}`));
    console.log(chalk.cyan(`  Payment Code: ${saved.paymentCode}`));
    console.log(chalk.cyan(`  Qi Address:   ${saved.receiveAddress}\n`));
}

async function signLedgerCustomTxCli(modules, { source, toAddress, amountQuai = '0', data = '0x', gasLimit }) {
    const { inquirer, ora, chalk, strings } = modules;
    const fromAddress = source === 'derived' ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;
    const derivationPath = source === 'derived' ? process.env.DERIVED_DERIVATION_PATH : process.env.MAIN_DERIVATION_PATH;
    if (!fromAddress || !derivationPath) {
        throw new Error(strings.ledgerSourceNotLinked.replace('{slot}', source));
    }

    const pinHint = source === 'derived' ? strings.ledgerPin2Hint : strings.ledgerPin1Hint;
    await inquirer.prompt([{ type: 'input', name: 'go', message: strings.ledgerSignReadyPrompt.replace('{pinHint}', pinHint) }]);

    const spinner = ora(strings.ledgerConnectingUsb).start();
    let session = null;
    try {
        const valueWei = quais.parseQuai(String(amountQuai || '0').trim().replace(',', '.'));
        const prepared = await buildUnsignedQuaiTx({ from: fromAddress, to: toAddress, valueWei });
        const finalGasLimit = gasLimit ? BigInt(gasLimit) : prepared.gasLimit;
        const serialized = serializeUnsignedQuaiProtoTx({
            from: prepared.from,
            to: prepared.to,
            valueWei: prepared.valueWei,
            gasPrice: prepared.gasPrice,
            gasLimit: finalGasLimit,
            nonce: prepared.nonce,
            chainId: prepared.chainId,
            data: data || '0x'
        });

        const transport = new LedgerNodeHIDTransport();
        session = new LedgerProtocol.LedgerQuaiSession(transport);
        await session.connect();

        spinner.text = strings.ledgerSigningOnDevice;
        const sig = await session.signProtoTransaction(derivationPath, serialized.rawTxHex, QUAI_CHAIN_ID, { toAddress: prepared.to });

        spinner.text = strings.ledgerSignedBroadcasting;
        const { signedTx } = assembleSignedQuaiProtoTx({
            txParams: {
                from: prepared.from,
                to: prepared.to,
                valueWei: prepared.valueWei,
                gasPrice: prepared.gasPrice,
                gasLimit: finalGasLimit,
                nonce: prepared.nonce,
                chainId: prepared.chainId,
                data: data || '0x'
            },
            r: sig.r,
            s: sig.s,
            yParity: sig.yParity
        });

        const tx = await broadcastSignedTx(signedTx);
        spinner.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${tx.hash}`));
        console.log(chalk.cyan(`  QuaiScan: ${getExplorerTxUrl(tx.hash)}`));
        return tx;
    } finally {
        if (spinner.isSpinning) spinner.stop();
        if (session) { try { await session.disconnect(); } catch (_) {} }
    }
}

async function installLedgerQuaiQiAppCli(modules) {
    const { inquirer, ora, chalk, strings } = modules;
    await inquirer.prompt([{
        type: 'input',
        name: 'go',
        message: 'Deixe sua Ledger no Dashboard (tela inicial) desbloqueada no USB e pressione Enter / Keep Ledger unlocked on Dashboard and press Enter...'
    }]);

    const spinner = ora(strings.ledgerConnectingUsb).start();
    let session = null;
    try {
        const transport = new LedgerNodeHIDTransport();
        session = new LedgerProtocol.LedgerQuaiSession(transport);
        const info = await session.connect();
        if (!info.qiApduFile) {
            throw new Error(`No Quai Qi APDU binary available for ${info.model}.`);
        }
        const localApduPath = path.join(__dirname, 'public', info.qiApduFile.replace(/^\//, ''));
        if (!fs.existsSync(localApduPath)) {
            throw new Error(`APDU binary not found: ${localApduPath}`);
        }
        const apduText = fs.readFileSync(localApduPath, 'utf8');

        spinner.text = '🔒 Confirm "Allow unsafe manager" on your Ledger screen...';
        await session.initializeSCP();

        spinner.text = `${strings.qiLedgerAppInstalling} (${info.model})`;
        await session.installQiAppFromApduText(apduText, (cur, total) => {
            const pct = Math.min(100, Math.round((cur / total) * 100));
            spinner.text = `${strings.qiLedgerAppInstalling} ${pct}% (${cur}/${total})`;
        });
        spinner.succeed(chalk.green(strings.qiLedgerAppInstalledOk));
    } finally {
        if (spinner.isSpinning) spinner.stop();
        if (session) { try { await session.disconnect(); } catch (_) {} }
    }
}

async function linkLedgerQiCli(modules) {
    const { inquirer, ora, chalk, strings } = modules;
    const { slot } = await inquirer.prompt([{
        type: 'list',
        name: 'slot',
        message: 'Slot Ledger Qi:',
        choices: [
            { name: strings.ledgerPin1Hint, value: 'main' },
            { name: strings.ledgerPin2Hint, value: 'derived' }
        ],
        loop: false
    }]);
    await inquirer.prompt([{ type: 'input', name: 'go', message: strings.qiLedgerLinkReadyPrompt }]);

    const spinner = ora(strings.ledgerConnectingUsb).start();
    let session = null;
    try {
        const transport = new LedgerNodeHIDTransport();
        session = new LedgerProtocol.LedgerQuaiSession(transport);
        await session.connect();
        try { await session.openQiApp(); } catch (_) {}

        spinner.text = '👀 Confirm public Qi key export on your Ledger ("Quai Qi" app)...';
        const keys = await session.getQiAccountKeys(0, { verifyOnDevice: true });

        const saved = saveLedgerQiSlot({
            slot,
            account: 0,
            bip44PublicKey: keys.bip44.publicKeyHex || keys.bip44.publicKey,
            bip44ChainCode: keys.bip44.chainCodeHex || keys.bip44.chainCode,
            bip47PublicKey: keys.bip47.publicKeyHex || keys.bip47.publicKey,
            bip47ChainCode: keys.bip47.chainCodeHex || keys.bip47.chainCode
        });
        spinner.text = strings.qiSyncing;
        await syncLedgerQiSlot(slot);
        spinner.succeed(chalk.green(strings.qiLedgerLinkedOk));
        console.log(chalk.cyan(`  Payment Code: ${saved.paymentCode}`));
        console.log(chalk.cyan(`  Qi Address:   ${saved.receiveAddress}\n`));
    } finally {
        if (spinner.isSpinning) spinner.stop();
        if (session) { try { await session.disconnect(); } catch (_) {} }
    }
}

async function signLedgerQiTxCli(modules, {
    slot = 'main',
    mode = 'send',
    amountQi = null,
    receiverPaymentCode = null,
    toQuaiAddress = null,
    maxSlippageBps = DEFAULT_MAX_SLIPPAGE_BPS,
    maxDenominationAggregate = 6
}) {
    const { inquirer, ora, chalk, strings } = modules;
    await inquirer.prompt([{ type: 'input', name: 'go', message: strings.qiLedgerLinkReadyPrompt }]);

    const spinner = ora(strings.ledgerConnectingUsb).start();
    let session = null;
    try {
        const transport = new LedgerNodeHIDTransport();
        session = new LedgerProtocol.LedgerQuaiSession(transport);
        await session.connect();
        try { await session.openQiApp(); } catch (_) {}

        let sendAddresses = [];
        if (mode === 'send') {
            spinner.text = '🔐 Computing BIP-47 stealth recipient addresses on Ledger...';
            const parsed = parseCounterpartyPaymentCode(receiverPaymentCode);
            const node = quais.HDNodeVoidWallet.fromExtendedKey(parsed.xpub);
            const rpc = createProvider();
            for (let i = 0; i < 35; i++) {
                const child = node.deriveChild(i);
                const pub65 = decompressPubkeyHex(child.publicKey);
                const sec = await session.getQiBip47SharedSecret({
                    account: 0,
                    index: 0,
                    counterpartyPubKey65Hex: pub65,
                    isSend: true
                });
                const stealth = deriveStealthQiFromSharedSecret(child.publicKey, sec.sharedSecretHex);
                if (!stealth.isCyprus1) continue;
                try {
                    const outs = await rpc.getOutpointsByAddress(stealth.address);
                    if (!outs || outs.length === 0) sendAddresses.push(stealth.address);
                } catch (_) {
                    sendAddresses.push(stealth.address);
                }
            }
        }

        spinner.text = 'Building Qi UTXO transaction...';
        const prep = await prepareUnsignedLedgerQiTx({
            slot,
            mode,
            amountQi,
            sendAddresses,
            toQuaiAddress,
            maxSlippageBps,
            maxDenominationAggregate
        });
        const inputPubKeysHex = prep.inputs.map(i => i.pubKey);
        let signatureHex = null;
        let pubNoncesHex = null;
        let partialSigsHex = null;

        if (prep.signingMode === 'schnorr') {
            spinner.text = `👀 Review & approve on Ledger ("Quai Qi"): ${prep.summary} (${prep.amountQi} Qi)...`;
            const sig = await session.signQiSchnorr({
                txHashHex: prep.txHashHex,
                keyDescriptor: prep.inputs[0].keyDescriptor,
                amountQits: BigInt(prep.amountQits),
                summary: prep.summary
            });
            signatureHex = sig.signatureHex;
        } else {
            spinner.text = `👀 Review & approve MuSig2 (${prep.inputs.length} inputs) on Ledger ("Quai Qi"): ${prep.summary} (${prep.amountQi} Qi)...`;
            await session.musigInitSession({
                txHashHex: prep.txHashHex,
                numInputs: prep.inputs.length,
                amountQits: BigInt(prep.amountQits),
                summary: prep.summary
            });
            pubNoncesHex = [];
            for (let i = 0; i < prep.inputs.length; i++) {
                const n = await session.musigGenNonce(i);
                pubNoncesHex.push(n.pubNonceHex);
            }
            const r2 = computeMuSig2Round2Params({ txHashHex: prep.txHashHex, inputPubKeysHex, pubNoncesHex });
            partialSigsHex = [];
            for (let i = 0; i < prep.inputs.length; i++) {
                const ps = await session.musigPartialSign({
                    index: i,
                    flags: r2.flags,
                    bCoeffHex: r2.bCoeffHex,
                    eChalHex: r2.eChalHex,
                    aCoeffHex: r2.aCoeffsHex[i],
                    keyDescriptor: prep.inputs[i].keyDescriptor
                });
                partialSigsHex.push(ps.partialSigHex);
            }
        }

        spinner.text = strings.ledgerSignedBroadcasting;
        const result = await finalizeAndBroadcastLedgerQiTx({
            unsignedTxPayload: prep.unsignedTxPayload,
            txHashHex: prep.txHashHex,
            inputPubKeysHex,
            signatureHex,
            pubNoncesHex,
            partialSigsHex
        });
        spinner.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${result.hash}`));
        console.log(chalk.cyan(`  QuaiScan: ${result.explorerUrl}`));
        return result;
    } finally {
        if (spinner.isSpinning) spinner.stop();
        if (session) { try { await session.disconnect(); } catch (_) {} }
    }
}

async function openQiMenu(modules) {
    const { inquirer, ora, chalk, boxen, strings } = modules;
    const isHw = isHardwareWallet() || isOneKeyVaultWallet();

    while (true) {
        const isLedger = isLedgerWallet();
        const ledgerQiActive = isLedger && hasLedgerQiLinked();
        const ledgerQiStore = ledgerQiActive ? loadLedgerQiStore() : {};
        const defaultLedgerQiSlot = ledgerQiStore.main ? 'main' : 'derived';

        const choices = [
            { name: strings.qiOptSyncBalance, value: 'sync' },
            { name: strings.qiOptSendWqi, value: 'send-wqi' },
            { name: strings.qiOptReceive, value: 'receive' },
            { name: strings.qiOptSend, value: 'send' },
            { name: strings.qiOptConvert, value: 'convert' },
            { name: strings.qiOptWrapUnwrap, value: 'wrap' },
            { name: strings.qiOptAggregate, value: 'aggregate' }
        ];
        if (isLedger) {
            choices.push({ name: strings.qiOptInstallLedgerQiApp, value: 'install-ledger-qi' });
            choices.push({ name: strings.qiOptLinkLedgerQi, value: 'link-ledger-qi' });
        }
        if (isHw) {
            choices.push({ name: strings.qiOptSetupCompanion, value: 'companion' });
        }
        choices.push({ name: chalk.dim(strings.backToMenuOpt), value: 'back' });

        const { action } = await inquirer.prompt([{
            type: 'list',
            name: 'action',
            message: strings.qiMenuTitle,
            choices,
            loop: false
        }]);

        if (action === 'back') return;

        try {
            if (action === 'install-ledger-qi') {
                await installLedgerQuaiQiAppCli(modules);
                continue;
            }
            if (action === 'link-ledger-qi') {
                await linkLedgerQiCli(modules);
                continue;
            }
            if (action === 'companion') {
                await setupCliCompanionQi(modules);
                continue;
            }

            if (action === 'sync') {
                const rpc = createProvider();
                const quaiAddrs = [process.env.MAIN_ADDRESS, process.env.DERIVED_ADDRESS].filter(Boolean);
                const [mainWqi, derivedWqi] = await Promise.all([
                    process.env.MAIN_ADDRESS ? getWrappedQiInfo(process.env.MAIN_ADDRESS, rpc) : Promise.resolve(null),
                    process.env.DERIVED_ADDRESS ? getWrappedQiInfo(process.env.DERIVED_ADDRESS, rpc) : Promise.resolve(null)
                ]);

                let qiSummary = chalk.dim('Native Qi not configured');
                let activeRecentTxs = [];
                if (ledgerQiActive) {
                    const sp = ora(strings.qiSyncing).start();
                    const synced = await syncLedgerQiSlot(defaultLedgerQiSlot, { provider: rpc });
                    const updatedCache = await reconcileSlotRecentTxs(defaultLedgerQiSlot, {
                        quaiAddresses: quaiAddrs,
                        provider: rpc,
                        includeHistoryImport: true
                    }).catch(() => synced);
                    activeRecentTxs = Array.isArray(updatedCache?.recentTxs) ? updatedCache.recentTxs : [];
                    sp.succeed(chalk.green(`${strings.qiSyncedOk} (100% Ledger Native Qi)`));
                    qiSummary = [
                        `${chalk.bold.green('Spendable Qi (Ledger):')} ${synced.spendableQi} Qi`,
                        `${chalk.bold.yellow('Locked Qi:')}             ${synced.lockedQi} Qi`,
                        `${chalk.dim('UTXOs:')}                 ${synced.utxoCount} | Channels: ${synced.openChannels.length}`,
                        `${chalk.dim('Payment Code:')}          ${synced.paymentCode}`,
                        `${chalk.dim('Qi Address:')}            ${synced.receiveAddress}`
                    ].join('\n');
                } else {
                    const resolved = await resolveCliQiWallet(modules);
                    if (resolved) {
                        const sp = ora(strings.qiSyncing).start();
                        try {
                            const synced = await syncQiWalletState(resolved.qiWallet, { provider: rpc, fullScan: true });
                            saveQiPublicCacheEntry(resolved.slot, synced);
                            const updatedCache = await reconcileSlotRecentTxs(resolved.slot, {
                                quaiAddresses: quaiAddrs,
                                provider: rpc,
                                includeHistoryImport: true
                            }).catch(() => synced);
                            activeRecentTxs = Array.isArray(updatedCache?.recentTxs) ? updatedCache.recentTxs : [];
                            sp.succeed(chalk.green(strings.qiSyncedOk));
                            qiSummary = [
                                `${chalk.bold.green('Spendable Qi:')} ${synced.spendableQi} Qi`,
                                `${chalk.bold.yellow('Locked Qi:')}    ${synced.lockedQi} Qi`,
                                `${chalk.dim('UTXOs:')}        ${synced.utxoCount} | Channels: ${synced.openChannels.length}`,
                                `${chalk.dim('Payment Code:')} ${synced.paymentCode}`,
                                `${chalk.dim('Qi Address:')}   ${synced.receiveAddress}`
                            ].join('\n');
                        } catch (e) {
                            sp.fail(e.message);
                            throw e;
                        }
                    }
                }

                const wqiLines = [
                    `${chalk.bold.cyan('Wrapped Qi (wQI QRC-20):')}`,
                    mainWqi ? `  Main:    ${mainWqi.balanceWqi} wQI (Pending claim: ${mainWqi.pendingDepositWqi} wQI)` : null,
                    derivedWqi ? `  Derived: ${derivedWqi.balanceWqi} wQI (Pending claim: ${derivedWqi.pendingDepositWqi} wQI)` : null
                ].filter(Boolean).join('\n');

                console.log(boxen(`${qiSummary}\n\n${wqiLines}`, {
                    title: '◈ QI + wQI BALANCE',
                    padding: 1,
                    margin: 1,
                    borderStyle: 'round',
                    borderColor: 'green'
                }));

                if (activeRecentTxs.length > 0) {
                    console.log(chalk.bold.cyan('  Recent Qi Activity (UTXO & Conversions):'));
                    for (const t of activeRecentTxs.slice(0, 8)) {
                        const st = String(t.status || 'pending').toLowerCase();
                        const badge = st === 'reverted'
                            ? chalk.bgRed.white(' REVERTED ')
                            : st === 'lockup'
                                ? chalk.bgYellow.black(' LOCKUP ~2wks ')
                                : st === 'confirmed'
                                    ? chalk.bgGreen.black(' CONFIRMED ')
                                    : chalk.bgGray.white(` ${st.toUpperCase()} `);
                        const mintedSuffix = t.convertedQi ? chalk.green(` (+${t.convertedQi} Qi)`) : '';
                        const hashShort = t.hash ? `${String(t.hash).slice(0, 14)}...` : '—';
                        console.log(`  ${badge} ${chalk.white(t.type || 'tx')} | ${t.amount || '—'}${mintedSuffix} | ${chalk.cyan(hashShort)}`);
                    }
                    console.log('');
                }
            } else if (action === 'send-wqi') {
                const sourceChoices = [];
                if (process.env.MAIN_ADDRESS) sourceChoices.push({ name: `${strings.mainWallet} (${process.env.MAIN_ADDRESS})`, value: 'main' });
                if (process.env.DERIVED_ADDRESS) sourceChoices.push({ name: `${strings.derivedWalletWithBip39} (${process.env.DERIVED_ADDRESS})`, value: 'derived' });
                if (sourceChoices.length === 0) throw new Error(strings.addressesNotFound);

                let source = sourceChoices[0].value;
                if (sourceChoices.length > 1) {
                    const picked = await inquirer.prompt([{
                        type: 'list',
                        name: 'source',
                        message: strings.whichReceiveAddress || 'Source wallet:',
                        choices: [...sourceChoices, { name: chalk.dim(strings.backToMenuOpt), value: 'back' }],
                        loop: false
                    }]);
                    if (picked.source === 'back') continue;
                    source = picked.source;
                }

                const fromAddr = source === 'derived' ? process.env.DERIVED_ADDRESS : process.env.MAIN_ADDRESS;
                const wqiInfo = await getWrappedQiInfo(fromAddr);
                console.log(chalk.green(`  wQI Balance (${source}): ${wqiInfo.balanceWqi} wQI`));

                const { toAddr, amt } = await inquirer.prompt([
                    { type: 'input', name: 'toAddr', message: 'Destination QUAI address (0x00..., or 0 to cancel):' },
                    { type: 'input', name: 'amt', message: 'Amount in wQI (0 to cancel):' }
                ]);
                if (isCancelInput(toAddr) || isCancelInput(amt)) continue;

                const encoded = encodeTransferWqiData(toAddr.trim(), amt.trim());
                if (encoded.amountWei > wqiInfo.balanceWei) {
                    throw new Error(`Insufficient wQI balance (available: ${wqiInfo.balanceWqi} wQI).`);
                }

                if (isLedgerWallet()) {
                    await signLedgerCustomTxCli(modules, {
                        source,
                        toAddress: WRAPPED_QI_CONTRACT_ADDRESS,
                        amountQuai: '0',
                        data: encoded.data,
                        gasLimit: WQI_TRANSFER_GAS_LIMIT
                    });
                } else if (!isHardwareWallet()) {
                    const seed = await getDecryptedSeedPhrase(modules);
                    if (!seed) continue;
                    let usedBip39 = '';
                    if (source === 'derived') {
                        const verified = await getVerifiedBip39Passphrase(modules, seed);
                        if (verified === null) continue;
                        usedBip39 = verified;
                    }
                    const qhd = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(seed, usedBip39));
                    const signerAddr = (await qhd.getNextAddress(0, quais.Zone.Cyprus1)).address;
                    const sp = ora(strings.qiSendingTx).start();
                    const res = await transferWqi({ quaiWallet: qhd, fromAddress: signerAddr, toQuaiAddress: toAddr.trim(), amountWqi: amt.trim() });
                    sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                    console.log(chalk.cyan(`  QuaiScan: ${res.explorerUrl}`));
                } else {
                    console.log(chalk.yellow(strings.qiHwNotSupportedNotice));
                }
            } else if (action === 'receive') {
                if (ledgerQiActive) {
                    const cfg = ledgerQiStore[defaultLedgerQiSlot];
                    console.log(boxen(
                        `${chalk.bold.green('BIP-47 Payment Code (100% Ledger "Quai Qi" App):')}\n${chalk.white(cfg.paymentCode)}\n\n` +
                        `${chalk.bold.cyan('Qi Address (QUAI->Qi / Unwrap / Mining):')}\n${chalk.white(cfg.receiveAddress)}`,
                        { title: '◈ RECEIVE QI (LEDGER)', padding: 1, margin: 1, borderStyle: 'round', borderColor: 'green' }
                    ));
                    console.log(renderAscii(cfg.paymentCode, 2));
                    continue;
                }
                const resolved = await resolveCliQiWallet(modules);
                if (!resolved) continue;
                const pc = resolved.qiWallet.getPaymentCode(0);
                const addrInfo = await resolved.qiWallet.getNextAddress(0, quais.Zone.Cyprus1);
                console.log(boxen(
                    `${chalk.bold.green('BIP-47 Payment Code (Pelagus Qi -> Qi):')}\n${chalk.white(pc)}\n\n` +
                    `${chalk.bold.cyan('Qi Address (QUAI->Qi / Unwrap / Mining):')}\n${chalk.white(addrInfo.address)}`,
                    { title: '◈ RECEIVE QI', padding: 1, margin: 1, borderStyle: 'round', borderColor: 'green' }
                ));
                console.log(renderAscii(pc, 2));
            } else if (action === 'send') {
                if (ledgerQiActive) {
                    const { pc } = await inquirer.prompt([{ type: 'input', name: 'pc', message: strings.qiEnterRecipientPc }]);
                    if (isCancelInput(pc)) continue;
                    if (!isValidPaymentCode(pc)) {
                        console.log(chalk.red(strings.qiInvalidPc));
                        continue;
                    }
                    const { amt } = await inquirer.prompt([{ type: 'input', name: 'amt', message: strings.qiEnterAmount }]);
                    if (isCancelInput(amt)) continue;
                    await signLedgerQiTxCli(modules, {
                        slot: defaultLedgerQiSlot,
                        mode: 'send',
                        amountQi: amt.trim(),
                        receiverPaymentCode: pc.trim()
                    });
                    continue;
                }
                const resolved = await resolveCliQiWallet(modules);
                if (!resolved) continue;
                const { pc } = await inquirer.prompt([{ type: 'input', name: 'pc', message: strings.qiEnterRecipientPc }]);
                if (isCancelInput(pc)) continue;
                if (!isValidPaymentCode(pc)) {
                    console.log(chalk.red(strings.qiInvalidPc));
                    continue;
                }
                const { amt } = await inquirer.prompt([{ type: 'input', name: 'amt', message: strings.qiEnterAmount }]);
                if (isCancelInput(amt)) continue;

                const sp = ora(strings.qiSendingTx).start();
                try {
                    if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                        await syncQiWalletState(resolved.qiWallet, { fullScan: true });
                    }
                    let quaiPrivKey = null;
                    if (resolved.slot === 'main' && !isHw) {
                        const qhd = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(resolved.seedPhrase, ''));
                        const a = await qhd.getNextAddress(0, quais.Zone.Cyprus1);
                        quaiPrivKey = qhd.getPrivateKey(a.address);
                    }
                    const res = await sendQiPayment({
                        qiWallet: resolved.qiWallet,
                        receiverPaymentCode: pc.trim(),
                        amountQi: amt.trim(),
                        quaiPrivateKeyForMailbox: quaiPrivKey,
                        notifyMailbox: true
                    });
                    sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                    console.log(chalk.cyan(`  QuaiScan: ${res.explorerUrl}`));
                    if (res.mailboxWarning) console.log(chalk.yellow(`  ⚠️ ${res.mailboxWarning}`));
                } catch (e) {
                    sp.fail(e.message);
                }
            } else if (action === 'convert') {
                const { direction } = await inquirer.prompt([{
                    type: 'list',
                    name: 'direction',
                    message: strings.qiConvertDirPrompt,
                    choices: [
                        { name: strings.qiDirQuaiToQi, value: 'quai-to-qi' },
                        { name: strings.qiDirQiToQuai, value: 'qi-to-quai' },
                        { name: chalk.dim(strings.backToMenuOpt), value: 'back' }
                    ],
                    loop: false
                }]);
                if (direction === 'back') continue;

                const { amt, slippage } = await inquirer.prompt([
                    { type: 'input', name: 'amt', message: direction === 'quai-to-qi' ? 'QUAI amount (0 to cancel):' : strings.qiEnterAmount },
                    { type: 'input', name: 'slippage', message: strings.qiSlippagePrompt, default: String(DEFAULT_MAX_SLIPPAGE_BPS) }
                ]);
                if (isCancelInput(amt)) continue;

                const qSp = ora(strings.qiFetchingQuote).start();
                const quote = await getConversionQuote({ direction, amount: amt });
                qSp.succeed(chalk.cyan(`${quote.rateLabel} | Est: ~${quote.expectedOutput} ${quote.toAsset} (Slippage: ${quote.expectedSlippagePct}%, Lockup: ~14d)`));

                const maxSlippageBps = parseInt(slippage, 10) || DEFAULT_MAX_SLIPPAGE_BPS;
                let finalAmtStr = String(amt).trim().replace(',', '.');

                if (direction === 'quai-to-qi') {
                    const maxSlipPct = maxSlippageBps / 100;
                    const estSlipPct = Number(quote.expectedSlippagePct || 0);
                    if (estSlipPct > maxSlipPct) {
                        const optSp = ora('Slippage exceeds limit — computing optimal safe QUAI batch...').start();
                        const optimal = await findOptimalQuaiToQiAmount({ maxSlippageBps }).catch(() => null);
                        optSp.stop();
                        console.log(chalk.yellow(
                            `\n⚠️ Estimated slippage (${estSlipPct}%) exceeds max (${maxSlipPct}%) — Prime Block pool will REVERT and consume gas!`
                        ));
                        const slipChoices = [];
                        if (optimal?.recommendedQuai) {
                            slipChoices.push({
                                name: `⚡ Adjust to safe optimal batch: ${optimal.recommendedQuai} QUAI (~${optimal.expectedQi} Qi, slippage ${optimal.expectedSlippagePct}%)`,
                                value: 'optimal'
                            });
                        }
                        slipChoices.push({ name: '✖ Cancel conversion (recommended)', value: 'cancel' });
                        slipChoices.push({ name: 'Proceed anyway (risk revert)', value: 'proceed' });
                        const { slipChoice } = await inquirer.prompt([{
                            type: 'list',
                            name: 'slipChoice',
                            message: 'How do you want to proceed?',
                            choices: slipChoices,
                            loop: false
                        }]);
                        if (slipChoice === 'cancel') continue;
                        if (slipChoice === 'optimal' && optimal?.recommendedQuai) {
                            finalAmtStr = String(optimal.recommendedQuai);
                        }
                    }

                    let source = process.env.MAIN_ADDRESS ? 'main' : 'derived';
                    if (process.env.MAIN_ADDRESS && process.env.DERIVED_ADDRESS) {
                        const { pickedSource } = await inquirer.prompt([{
                            type: 'list',
                            name: 'pickedSource',
                            message: strings.whichReceiveAddress || 'Select QUAI source wallet:',
                            choices: [
                                { name: `${strings.mainWallet} (${process.env.MAIN_ADDRESS})`, value: 'main' },
                                { name: `${strings.derivedWalletWithBip39} (${process.env.DERIVED_ADDRESS})`, value: 'derived' }
                            ],
                            loop: false
                        }]);
                        source = pickedSource;
                    }

                    const compMeta = loadCompanionQiMetadata();
                    let defaultQi = (ledgerQiActive ? (ledgerQiStore[source]?.receiveAddress || ledgerQiStore[defaultLedgerQiSlot]?.receiveAddress) : '') || compMeta?.receiveAddress || '';
                    if (!defaultQi && !isHw) {
                        const r = await resolveCliQiWallet(modules);
                        if (r) defaultQi = (await r.qiWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;
                    }
                    const { destQi } = await inquirer.prompt([
                        { type: 'input', name: 'destQi', message: 'Destination Qi address:', default: defaultQi }
                    ]);
                    if (!isValidQiAddress(destQi)) throw new Error('Invalid Qi address.');

                    const activitySlot = ledgerQiActive
                        ? (ledgerQiStore[source] ? source : defaultLedgerQiSlot)
                        : (compMeta ? 'companion' : source);

                    const { intervalMode } = await inquirer.prompt([{
                        type: 'list',
                        name: 'intervalMode',
                        message: 'Execution mode:',
                        choices: [
                            { name: `Single transaction (${finalAmtStr} QUAI)`, value: 'single' },
                            { name: `Multi-Block Interval Conversion (${finalAmtStr} QUAI per Prime Block batch)`, value: 'interval' }
                        ],
                        loop: false
                    }]);

                    if (intervalMode === 'interval') {
                        const { txCountStr, intMinStr } = await inquirer.prompt([
                            { type: 'input', name: 'txCountStr', message: 'Number of batches (1-100):', default: '4' },
                            { type: 'input', name: 'intMinStr', message: 'Interval in minutes between Prime Blocks:', default: '15' }
                        ]);
                        const transactionCount = Math.max(1, Math.min(100, parseInt(txCountStr, 10) || 4));
                        const intervalMinutes = Math.max(1, Math.min(120, parseInt(intMinStr, 10) || 15));

                        if (isLedgerWallet()) {
                            const plan = createLedgerIntervalPlan({
                                direction: 'quai-to-qi',
                                quaiSource: source,
                                slot: activitySlot,
                                toAddress: destQi.trim(),
                                amountPerTx: finalAmtStr,
                                maxSlippageBps,
                                transactionCount,
                                intervalMinutes
                            });
                            console.log(chalk.cyan(`\n⏱️ Guided Ledger Interval Plan created: ${transactionCount} batches × ${finalAmtStr} QUAI (${intervalMinutes} min/batch). Signing batch #1 now...`));
                            const tx1 = await signLedgerCustomTxCli(modules, {
                                source,
                                toAddress: destQi.trim(),
                                amountQuai: finalAmtStr,
                                data: encodeQuaiToQiSlippageHex(maxSlippageBps),
                                gasLimit: CONVERT_QUAI_TO_QI_GAS_LIMIT
                            });
                            if (tx1?.hash) {
                                recordLedgerIntervalTx(plan.id, { hash: tx1.hash, amount: finalAmtStr, explorerUrl: getExplorerTxUrl(tx1.hash) });
                                recordQiLocalTx(activitySlot, {
                                    type: 'convert-quai-to-qi',
                                    hash: tx1.hash,
                                    amount: `${finalAmtStr} QUAI -> Qi`,
                                    to: destQi.trim(),
                                    status: 'lockup',
                                    explorerUrl: getExplorerTxUrl(tx1.hash)
                                });
                            }
                            console.log(chalk.green(`✅ Batch #1/${transactionCount} sent! Sign remaining batches every ${intervalMinutes}m in the Web UI Interval Panel or repeat when ready.`));
                            continue;
                        }

                        if (!isHardwareWallet()) {
                            const seed = await getDecryptedSeedPhrase(modules);
                            if (!seed) continue;
                            let usedBip39 = '';
                            if (source === 'derived') {
                                const verified = await getVerifiedBip39Passphrase(modules, seed);
                                if (verified === null) continue;
                                usedBip39 = verified;
                            }
                            const sp = ora(`Starting ${transactionCount}-batch interval conversion (batch #1)...`).start();
                            const plan = await startSoftwareIntervalConversion({
                                direction: 'quai-to-qi',
                                quaiSource: source,
                                slot: activitySlot,
                                toAddress: destQi.trim(),
                                amountPerTx: finalAmtStr,
                                maxSlippageBps,
                                transactionCount,
                                intervalMinutes,
                                phrase: seed,
                                bip39Passphrase: usedBip39
                            });
                            const firstTx = plan.transactions?.[0];
                            if (firstTx?.hash) {
                                sp.succeed(chalk.green(`Interval started! Batch #1/${transactionCount} Hash: ${firstTx.hash}`));
                            } else {
                                sp.warn(chalk.yellow(plan.lastError || `Batch #1 deferred (${plan.status}).`));
                            }
                            console.log(chalk.cyan(`⏱️ Remaining batches run automatically in background while wallet CLI stays open (or monitor via Web UI).`));
                            continue;
                        }
                    }

                    if (isLedgerWallet()) {
                        const tx = await signLedgerCustomTxCli(modules, {
                            source,
                            toAddress: destQi.trim(),
                            amountQuai: finalAmtStr,
                            data: encodeQuaiToQiSlippageHex(maxSlippageBps),
                            gasLimit: CONVERT_QUAI_TO_QI_GAS_LIMIT
                        });
                        if (tx?.hash) {
                            recordQiLocalTx(activitySlot, {
                                type: 'convert-quai-to-qi',
                                hash: tx.hash,
                                amount: `${finalAmtStr} QUAI -> Qi`,
                                to: destQi.trim(),
                                status: 'lockup',
                                explorerUrl: getExplorerTxUrl(tx.hash)
                            });
                        }
                    } else if (!isHardwareWallet()) {
                        const seed = await getDecryptedSeedPhrase(modules);
                        if (!seed) continue;
                        let usedBip39 = '';
                        if (source === 'derived') {
                            const verified = await getVerifiedBip39Passphrase(modules, seed);
                            if (verified === null) continue;
                            usedBip39 = verified;
                        }
                        const qhd = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(seed, usedBip39));
                        const fromAddr = (await qhd.getNextAddress(0, quais.Zone.Cyprus1)).address;
                        const sp = ora(strings.qiSendingTx).start();
                        const res = await convertQuaiToQi({ quaiWallet: qhd, fromAddress: fromAddr, toQiAddress: destQi.trim(), amountQuai: finalAmtStr, maxSlippageBps });
                        recordQiLocalTx(activitySlot, {
                            type: 'convert-quai-to-qi',
                            hash: res.hash,
                            amount: `${finalAmtStr} QUAI -> Qi`,
                            to: destQi.trim(),
                            status: 'lockup',
                            explorerUrl: res.explorerUrl
                        });
                        sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                        console.log(chalk.cyan(`  QuaiScan: ${res.explorerUrl}`));
                    } else {
                        console.log(chalk.yellow(strings.qiHwNotSupportedNotice));
                    }
                } else {
                    const defaultQuai = process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS || '';
                    const { destQuai } = await inquirer.prompt([
                        { type: 'input', name: 'destQuai', message: 'Destination QUAI address:', default: defaultQuai }
                    ]);
                    if (!isValidQuaiAddress(destQuai)) throw new Error('Invalid QUAI address.');
                    if (ledgerQiActive) {
                        await signLedgerQiTxCli(modules, {
                            slot: defaultLedgerQiSlot,
                            mode: 'convert-to-quai',
                            amountQi: finalAmtStr,
                            toQuaiAddress: destQuai.trim(),
                            maxSlippageBps
                        });
                        continue;
                    }
                    const resolved = await resolveCliQiWallet(modules);
                    if (!resolved) continue;
                    const sp = ora(strings.qiSendingTx).start();
                    if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                        await syncQiWalletState(resolved.qiWallet, { fullScan: true });
                    }
                    const res = await convertQiToQuai({ qiWallet: resolved.qiWallet, toQuaiAddress: destQuai.trim(), amountQi: finalAmtStr, maxSlippageBps });
                    recordQiLocalTx(resolved.slot, {
                        type: 'convert-qi-to-quai',
                        hash: res.hash,
                        amount: `${finalAmtStr} Qi -> QUAI`,
                        to: destQuai.trim(),
                        status: 'lockup',
                        explorerUrl: res.explorerUrl
                    });
                    sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                    console.log(chalk.cyan(`  QuaiScan: ${res.explorerUrl}`));
                }
            } else if (action === 'wrap') {
                const { wAction } = await inquirer.prompt([{
                    type: 'list',
                    name: 'wAction',
                    message: 'Wrapped Qi (wQI QRC-20):',
                    choices: [
                        { name: '🎁 Wrap Qi ➔ wQI', value: 'wrap' },
                        { name: '✨ Claim Pending wQI Deposit', value: 'claim' },
                        { name: '📤 Unwrap wQI ➔ Qi', value: 'unwrap' },
                        { name: chalk.dim(strings.backToMenuOpt), value: 'back' }
                    ],
                    loop: false
                }]);
                if (wAction === 'back') continue;

                if (wAction === 'wrap') {
                    const { amt, toQuai } = await inquirer.prompt([
                        { type: 'input', name: 'amt', message: strings.qiEnterAmount },
                        { type: 'input', name: 'toQuai', message: 'Destination QUAI address:', default: process.env.MAIN_ADDRESS || process.env.DERIVED_ADDRESS || '' }
                    ]);
                    if (isCancelInput(amt)) continue;
                    if (ledgerQiActive) {
                        await signLedgerQiTxCli(modules, {
                            slot: defaultLedgerQiSlot,
                            mode: 'wrap',
                            amountQi: amt.trim(),
                            toQuaiAddress: toQuai.trim()
                        });
                        continue;
                    }
                    const resolved = await resolveCliQiWallet(modules);
                    if (!resolved) continue;
                    const sp = ora(strings.qiSendingTx).start();
                    if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                        await syncQiWalletState(resolved.qiWallet, { fullScan: true });
                    }
                    const res = await wrapQiToWqi({ qiWallet: resolved.qiWallet, toQuaiAddress: toQuai.trim(), amountQi: amt.trim() });
                    sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                    console.log(chalk.cyan(`  QuaiScan: ${res.explorerUrl}`));
                } else if (wAction === 'claim') {
                    if (isLedgerWallet()) {
                        await signLedgerCustomTxCli(modules, {
                            source: process.env.MAIN_ADDRESS ? 'main' : 'derived',
                            toAddress: WRAPPED_QI_CONTRACT_ADDRESS,
                            amountQuai: '0',
                            data: encodeClaimWrappedQiData(),
                            gasLimit: 250000n
                        });
                    } else if (!isHardwareWallet()) {
                        const seed = await getDecryptedSeedPhrase(modules);
                        if (!seed) continue;
                        const qhd = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(seed, ''));
                        const fromAddr = (await qhd.getNextAddress(0, quais.Zone.Cyprus1)).address;
                        const sp = ora(strings.qiSendingTx).start();
                        const res = await claimWrappedQiDeposit({ quaiWallet: qhd, fromAddress: fromAddr });
                        sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                    }
                } else if (wAction === 'unwrap') {
                    const compMeta = loadCompanionQiMetadata();
                    let defaultQi = (ledgerQiActive ? ledgerQiStore[defaultLedgerQiSlot]?.receiveAddress : '') || compMeta?.receiveAddress || '';
                    if (!defaultQi && !isHw) {
                        const r = await resolveCliQiWallet(modules);
                        if (r) defaultQi = (await r.qiWallet.getNextAddress(0, quais.Zone.Cyprus1)).address;
                    }
                    const { amt, toQi } = await inquirer.prompt([
                        { type: 'input', name: 'amt', message: 'wQI amount to unwrap (0 to cancel):' },
                        { type: 'input', name: 'toQi', message: 'Destination Qi address:', default: defaultQi }
                    ]);
                    if (isCancelInput(amt)) continue;
                    if (isLedgerWallet()) {
                        const enc = encodeUnwrapQiData(toQi.trim(), amt.trim());
                        await signLedgerCustomTxCli(modules, {
                            source: process.env.MAIN_ADDRESS ? 'main' : 'derived',
                            toAddress: WRAPPED_QI_CONTRACT_ADDRESS,
                            amountQuai: '0',
                            data: enc.data,
                            gasLimit: UNWRAP_QI_GAS_LIMIT
                        });
                    } else if (!isHardwareWallet()) {
                        const seed = await getDecryptedSeedPhrase(modules);
                        if (!seed) continue;
                        const qhd = quais.QuaiHDWallet.fromMnemonic(quais.Mnemonic.fromPhrase(seed, ''));
                        const fromAddr = (await qhd.getNextAddress(0, quais.Zone.Cyprus1)).address;
                        const sp = ora(strings.qiSendingTx).start();
                        const res = await unwrapWqiToQi({ quaiWallet: qhd, fromAddress: fromAddr, toQiAddress: toQi.trim(), amountWqi: amt.trim() });
                        sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                    }
                }
            } else if (action === 'aggregate') {
                if (ledgerQiActive) {
                    await signLedgerQiTxCli(modules, { slot: defaultLedgerQiSlot, mode: 'aggregate', maxDenominationAggregate: 6 });
                    continue;
                }
                const resolved = await resolveCliQiWallet(modules);
                if (!resolved) continue;
                const sp = ora(strings.qiSendingTx).start();
                if ((resolved.qiWallet.getOutpoints(quais.Zone.Cyprus1) || []).length === 0) {
                    await syncQiWalletState(resolved.qiWallet, { fullScan: true });
                }
                const res = await aggregateQiUtxos({ qiWallet: resolved.qiWallet });
                sp.succeed(chalk.green(`${strings.qiTxBroadcastOk} Hash: ${res.hash}`));
                console.log(chalk.cyan(`  QuaiScan: ${res.explorerUrl}`));
            }
        } catch (err) {
            console.error(chalk.red(`\n${strings.error}:`), err.shortMessage || err.message);
        }
    }
}

module.exports = {
    checkBalance,
    showReceiveAddresses,
    lockWallet,
    clearWalletCache,
    sendFromMainWallet,
    sendFromDerivedWallet,
    sendToDerivedWallet,
    linkLedgerAccount,
    openQiMenu,
    listTransactions,
    revealSeedPhrase,
    resetWallet
};
