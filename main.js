// main.js
const setup = require('./setup');
const wallet = require('./wallet');
const { SESSION_TIMEOUT_MINUTES, RPC_URL } = require('./core/config');
const { ensureDataDir, clearWalletEnvVars, loadWalletEnv, isHardwareWallet, isLedgerWallet, getHardwareMetadata } = require('./core/storage');

function clearAllWalletState() {
    clearWalletEnvVars();
    wallet.clearWalletCache();
}

// Função de inicialização do aplicativo
async function main() {
    const { default: inquirer } = await import('inquirer');

    // Pergunta inicial de idioma
    const { language } = await inquirer.prompt([
        {
            type: 'list',
            name: 'language',
            message: 'Please select a language / Por favor selecione um idioma:',
            choices: [
                { name: 'English', value: 'en' },
                { name: 'Português', value: 'pt' }
            ],
            loop: false
        }
    ]);
    const strings = require(`./locales/${language}.js`);

    const { default: chalk } = await import('chalk');
    const { default: boxen } = await import('boxen');
    const { default: ora } = await import('ora');

    const modules = { chalk, boxen, inquirer, ora, strings };

    ensureDataDir();
    // Garante que variáveis antigas do ambiente não carreguem uma carteira inexistente
    clearAllWalletState();

    while (true) {
        if (!loadWalletEnv(wallet.clearWalletCache)) {
            console.clear();
            console.log(boxen(chalk.bold.yellow(strings.welcome), { padding: 1, margin: 1, borderStyle: 'round' }));
            try {
                await setup.runSetup(modules);

                if (!loadWalletEnv(wallet.clearWalletCache)) {
                    throw new Error(strings.failedToLoadEnv);
                }

                console.log(chalk.green(`\n${strings.setupComplete}`));
                await pressEnterToContinue(modules);
            } catch (error) {
                console.error(chalk.red(`\n${strings.error}:`), error.message);
                return;
            }
        }

        const menuResult = await showMainMenu(modules);
        if (menuResult !== 'setup') {
            return;
        }
    }
}

async function pressEnterToContinue({ inquirer, chalk, strings }) {
    console.log('\n');
    await inquirer.prompt([
        {
            type: 'input',
            name: 'key',
            message: chalk.dim(strings.pressEnterToContinue),
        },
    ]);
}

async function showMainMenu(modules) {
    const { inquirer, chalk, boxen, strings } = modules;

    while (true) {
        if (!loadWalletEnv(wallet.clearWalletCache)) {
            console.clear();
            console.log(chalk.yellow.bold(`\n${strings.walletRemovedRestartSetup}`));
            await pressEnterToContinue(modules);
            return 'setup';
        }

        const ledgerMissingSlot = isLedgerWallet() && (!process.env.MAIN_ADDRESS || !process.env.DERIVED_ADDRESS);
        const totalOptions = ledgerMissingSlot ? 13 : 12;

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
        console.log(chalk.bold.white("             QUAI NETWORK WALLET"));
        if (isHardwareWallet()) {
            const hw = getHardwareMetadata();
            const icon = isLedgerWallet() ? '🔐' : '🔌';
            console.log(chalk.cyan(`   ${icon} Hardware: ${hw.label} (${hw.model})${hw.firmwareVersion ? ' v' + hw.firmwareVersion : ''}`));
        }
        console.log(chalk.dim(`      RPC: ${RPC_URL} | Auto-lock: ${SESSION_TIMEOUT_MINUTES}m`));

        const isOneKeyOnly = isHardwareWallet() && !isLedgerWallet();
        const menuLines = [
            ` 1. ${strings.checkBalanceOpt}`,
            ` 2. ${strings.receiveOpt}`,
            ``,
            ` 3. ${strings.sendMainOpt}`,
            ` 4. ${strings.sendDerivedOpt}`,
            ` 5. ${strings.sendToDerivedOpt}`,
            ``,
            ` 6. ${strings.listReceivedOpt}`,
            ` 7. ${strings.listSentOpt}`,
            ``,
            ...(isOneKeyOnly ? [] : [` 8. ${chalk.green.bold(strings.qiMenuOpt)}`, ``]),
            ` 9. ${chalk.cyan(strings.revealSeedOpt)}`,
            `10. ${chalk.yellow(strings.lockWalletOpt)}`,
            `11. ${chalk.red(strings.resetWalletOpt)}`,
            `12. ${chalk.red(strings.exitOpt)}`
        ];
        if (ledgerMissingSlot) {
            const linkLabel = !process.env.MAIN_ADDRESS ? strings.linkLedgerMainOpt : strings.linkLedgerDerivedOpt;
            menuLines.push(``, `13. ${chalk.green(linkLabel)}`);
        }
        const menuOptions = menuLines.join('\n');

        console.log(boxen(menuOptions, {
            title: strings.mainMenuTitle,
            padding: 1,
            margin: 1,
            borderStyle: 'round',
            titleAlignment: 'center'
        }));

        const { choice } = await inquirer.prompt([
            {
                type: 'input',
                name: 'choice',
                message: `${strings.mainMenuTitle.replace(/---/g, '').trim()}:`,
                validate: function (value) {
                    const trimmed = (value || '').trim();
                    if (!/^\d+$/.test(trimmed)) return strings.invalidOption;
                    const num = parseInt(trimmed, 10);
                    return (num >= 1 && num <= totalOptions) || strings.invalidOption;
                }
            }
        ]);

        console.clear();

        switch (choice.trim()) {
            case '1':
                await wallet.checkBalance(modules);
                await pressEnterToContinue(modules);
                break;
            case '2':
                await wallet.showReceiveAddresses(modules);
                await pressEnterToContinue(modules);
                break;
            case '3':
                await wallet.sendFromMainWallet(modules);
                await pressEnterToContinue(modules);
                break;
            case '4':
                await wallet.sendFromDerivedWallet(modules);
                await pressEnterToContinue(modules);
                break;
            case '5':
                await wallet.sendToDerivedWallet(modules);
                await pressEnterToContinue(modules);
                break;
            case '6':
                await wallet.listTransactions(modules, 'received');
                await pressEnterToContinue(modules);
                break;
            case '7':
                await wallet.listTransactions(modules, 'sent');
                await pressEnterToContinue(modules);
                break;
            case '8':
                if (isOneKeyOnly) {
                    console.log(chalk.yellow(strings.invalidOption));
                    break;
                }
                await wallet.openQiMenu(modules);
                break;
            case '9':
                await wallet.revealSeedPhrase(modules);
                break;
            case '10':
                wallet.lockWallet(modules);
                await pressEnterToContinue(modules);
                break;
            case '11': {
                const wasReset = await wallet.resetWallet(modules);
                await pressEnterToContinue(modules);
                if (wasReset) {
                    return 'setup';
                }
                break;
            }
            case '12':
                console.log(chalk.blue(strings.goodbye));
                return 'exit';
            case '13':
                if (ledgerMissingSlot) {
                    await wallet.linkLedgerAccount(modules);
                    await pressEnterToContinue(modules);
                } else {
                    console.log(chalk.red(strings.invalidOption));
                    await pressEnterToContinue(modules);
                }
                break;
            default:
                console.log(chalk.red(strings.invalidOption));
                await pressEnterToContinue(modules);
                break;
        }
    }
}

main().catch(err => console.error(err));
