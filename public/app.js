// ============================================================
// QUAI NETWORK WEB WALLET - FRONTEND APPLICATION
// ============================================================

// Translation dictionary
const i18nData = {
    pt: {
        introEnterWallet: "ACESSAR CARTEIRA",
        introMegaTitle: "RECONSTRUINDO A MOEDA",
        introRailLeft: "UMA NOVA MOEDA",
        introRailCenter: "UM NOVO SISTEMA FINANCEIRO",
        introRailRight: "UM NOVO MUNDO",
        introTelemetryAction: "/ MOVA O MOUSE • CLIQUE OU ROLE PARA ENTRAR",
        introEnterCta: "ENTRAR NA CARTEIRA",
        introManifesto: "> QUAI NETWORK É UMA BLOCKCHAIN CONSTRUÍDA PARA A ECONOMIA DO FUTURO — ONDE ENERGIA, IA E COMPUTAÇÃO SE TORNAM MOEDA. SEM INTERMEDIÁRIOS. SEM BANCOS.",
        titleReplayIntro: "Ver Animação 3D Quai",
        setupTitle: "Configuração da Carteira",
        setupSubtitle: "Crie uma nova frase semente segura ou restaure uma carteira Quai existente.",
        tabCreate: "Criar Nova Carteira",
        tabRestore: "Restaurar Carteira",
        seedLengthLabel: "Tamanho da Frase Semente:",
        words12: "12 Palavras",
        words24: "24 Palavras",
        createNotice: "Uma nova frase semente aleatória e criptograficamente segura será gerada no padrão Quai Network.",
        pasteSeedLabel: "Cole sua Frase Semente (12 ou 24 palavras):",
        placeholderSeed: "palavra1 palavra2 palavra3 ... palavra12/palavra24",
        bip39Label: "Senha BIP-39 (Passphrase - 25 palavras):",
        bip39Desc: "Opcional. Gera uma segunda carteira com Passphrase (25 palavras), mantendo sua carteira principal (sem Passphrase) intacta.",
        placeholderBip39Optional: "Senha BIP-39 adicional (opcional)",
        walletPasswordLabel: "Crie uma Senha para Criptografar a Carteira:",
        walletPasswordHint: "Esta senha criptografa seus dados localmente via AES-256-GCM e PBKDF2 (200.000 iterações). Não a perca!",
        placeholderStrongPassword: "Senha forte da carteira",
        confirmPasswordLabel: "Confirme a Senha:",
        placeholderRepeatPassword: "Repita a senha",
        btnFinishSetup: "Concluir Configuração",
        btnConfiguring: "Configurando...",
        lockWallet: "🔒 Bloquear",
        titleToggleTheme: "Alternar Tema (Escuro / Claro)",
        titleTogglePrivacy: "Camuflar Saldos e Endereços",
        titleShowPrivacy: "Mostrar Saldos e Endereços",
        titleQuaiPricePill: "Cotação QUAI em tempo real (clique para atualizar)",
        titleHeroQuaiPrice: "Cotação QUAI em tempo real (USD / BRL)",
        quaiPriceCardTitle: "COTAÇÃO QUAI",
        titleSettings: "Configurações",
        titleRefreshBalances: "Atualizar Saldos",
        titleCopyAddress: "Copiar Endereço",
        titleViewExplorer: "Ver no QuaiScan",
        titleRefreshTx: "Recarregar Transações",
        titleSetDerived: "Usar endereço da carteira com Passphrase (25 palavras)",
        statusLocked: "Bloqueada",
        statusUnlocked: "Desbloqueada",
        totalBalanceLabel: "Saldo Total Estimado",
        btnSendQuai: "Enviar QUAI",
        btnTransferDerived: "⇄ Entre Carteiras",
        mainWalletBadge: "Carteira Principal (sem Passphrase)",
        derivedWalletBadge: "Carteira com Passphrase (25 palavras)",
        addressLabel: "Endereço Público:",
        btnSendFromMain: "Enviar (sem Passphrase)",
        btnSendToDerived: "Enviar p/ 25 Palavras ➔",
        btnSendFromDerived: "Enviar (com Passphrase)",
        protectionTag: "🔐 Passphrase (25 palavras)",
        protectionTagTitle: "Protegida por Passphrase BIP-39 (25 palavras)",
        ecoHeader: "ECOSSISTEMA & TECNOLOGIA QUAI",
        ecoEnergyDesc: "Mineração Proof-of-Work vinculada à eletricidade e computação global.",
        ecoTokenomicsDesc: "Estrutura piramidal com Prime, Region e Zone chains interdependentes.",
        ecoDefiDesc: "Execução EVM paralela sem gargalos e com taxas mínimas.",
        txHistoryTitle: "Histórico de Transações",
        mainWalletShort: "Sem Passphrase",
        derivedWalletShort: "Com Passphrase (25)",
        filterAll: "Todas as transações",
        filterReceived: "Recebidas",
        filterSent: "Enviadas",
        thType: "Tipo",
        thHash: "Hash / Bloco",
        thAddress: "Endereço",
        thValue: "Valor",
        thDate: "Data",
        loadingTx: "Carregando transações do QuaiScan...",
        noTxFound: "Nenhuma transação encontrada para este endereço.",
        footerSecurity: "🛡️ Criptografia AES-256-GCM local • PBKDF2 200k rounds",
        modalSendTitle: "Enviar QUAI",
        labelSourceWallet: "Carteira de Origem:",
        optMainWallet: "Carteira Principal (sem Passphrase)",
        optDerivedWallet: "Carteira com Passphrase (25 palavras)",
        availableBalanceLabel: "Saldo disponível:",
        labelDestAddress: "Endereço de Destino (Cyprus-1):",
        btnSetDerived: "Usar 25 Palavras",
        labelAmount: "Valor (QUAI):",
        btnMax: "MÁX",
        estimatedFeeLabel: "Taxa estimada (gas):",
        maxSendableLabel: "Máx. enviável:",
        labelSendBip39: "Senha BIP-39 (necessária para carteira com Passphrase - 25 palavras):",
        placeholderBip39: "Senha BIP-39 (Passphrase)",
        labelSendPassword: "Senha da Carteira (para assinar a transação):",
        placeholderYourPassword: "Sua senha de criptografia",
        btnCancel: "Cancelar",
        btnBroadcast: "Transmitir Transação",
        btnBroadcasting: "Transmitindo...",
        modalUnlockTitle: "Desbloquear Carteira",
        modalUnlockDesc: "Digite a senha da sua carteira para carregar a chave em sessão.",
        placeholderWalletPassword: "Senha da carteira",
        placeholderBip39Unlock: "Passphrase 25 palavras (opcional)",
        btnUnlock: "Desbloquear",
        modalQrTitle: "Receber QUAI",
        btnCopyAddress: "Copiar Endereço",
        modalSeedTitle: "⚠️ Guarde sua Frase Semente!",
        seedWarningText: "ATENÇÃO: Esta é a sua frase semente de recuperação. Anote-a em papel e guarde em local seguro e offline. Se você perder esta frase e sua senha, seus fundos serão perdidos para sempre!",
        btnCopySeed: "Copiar Frase Semente",
        btnSeedSavedConfirm: "Já anotei minha frase semente com segurança",
        settingsTitle: "Configurações & Segurança",
        networkDetailsTitle: "Rede Quai Network",
        zoneLabel: "Zona:",
        backupSeedTitle: "Visualizar Frase Semente (Backup)",
        backupSeedDesc: "Requer a senha de criptografia da carteira.",
        btnReveal: "Revelar",
        dangerZoneTitle: "Zona de Perigo",
        dangerZoneDesc: "Remove os dados salvos da carteira neste servidor (.env). Certifique-se de ter sua frase semente guardada!",
        btnResetWallet: "Excluir Dados da Carteira",
        copiedToast: "Copiado para a área de transferência!",
        walletLockedToast: "Carteira bloqueada com sucesso.",
        walletUnlockedToast: "Carteira desbloqueada com sucesso.",
        walletRestoredToast: "Carteira restaurada com sucesso!",
        walletDeletedToast: "Carteira excluída com sucesso.",
        seedDecryptedToast: "Frase semente descriptografada!",
        sendSuccessToast: "Transação confirmada no bloco #",
        sendBroadcastToast: "Transação transmitida! Aguardando mineração...",
        txSentPending: "Transação enviada (pendente):",
        errorFillAllFields: "Por favor, preencha todos os campos obrigatórios.",
        errorPasswordTooShort: "A senha deve ter pelo menos 6 caracteres.",
        errorPasswordsMismatch: "As senhas não coincidem.",
        errorInvalidSeed: "Frase semente inválida (deve conter 12 ou 24 palavras).",
        errorConnectingBackend: "Erro ao conectar ao servidor: ",
        errorFetchingTx: "Falha ao buscar transações: ",
        errorSetup: "Erro no setup: ",
        errorLocking: "Erro ao bloquear: ",
        errorUnlocking: "Falha ao desbloquear: ",
        errorSending: "Erro no envio: ",
        errorDeleting: "Erro ao excluir: ",
        errorPrefix: "Erro: ",
        sessionExpiredToast: "Sessão expirada por inatividade. Carteira bloqueada automaticamente.",
        confirmResetMsg: "Tem CERTEZA que deseja excluir a carteira? Esta ação é irreversível se você não tiver a frase semente salva.",
        // OneKey Hardware Wallet (PT)
        tabOneKey: "🔌 OneKey Física (1S)",
        onekeySetupDesc: "Conecte sua carteira física OneKey Classic 1S para restaurar seus endereços Quai Cyprus-1 sem nunca expor sua frase semente. Primeiro digite o PIN para obter a carteira Principal; depois digite a Passphrase aqui na Web e confirme na tela da OneKey.",
        onekeyFirmwareWarnTitle: "Aviso sobre assinatura na OneKey Classic 1S (Chain ID 9):",
        onekeyFirmwareWarnDesc: "No firmware atual da OneKey, o Chain ID 9 ainda está mapeado como TUBQ (Ubiq) e aguarda atualização oficial da OneKey para assinar transações Quai. Você já pode restaurar, visualizar saldos em tempo real, receber QUAI, consultar histórico no QuaiScan e deixar toda a estrutura pronta para o futuro.",
        onekeyTransportLabel: "Modo de Conexão:",
        onekeyTransportWebUsb: "🔌 USB Direto (WebUSB)",
        onekeyTransportBle: "📶 Bluetooth (BLE)",
        onekeyTransportHint: "Use USB Direto (WebUSB) ou Bluetooth (BLE) no Chrome/Edge/Brave. No USB, feche o OneKey App/Bridge antes; no Bluetooth, ative o Bluetooth na OneKey Classic 1S e no computador.",
        onekeyIncludePassphraseLabel: "Restaurar também carteira com Passphrase (25ª palavra) — digitar na Web e confirmar na OneKey 1S",
        onekeyStep1: "Conectar USB/BLE",
        onekeyStep2: "PIN & Principal",
        onekeyStep3: "Passphrase (Web ➔ 1S)",
        onekeyStep4: "Pronto",
        onekeyDiagTitle: "Log de Conexão (USB / Bluetooth)",
        btnCopyLog: "Copiar Log",
        btnConnectOneKey: "🔌 Conectar OneKey Classic 1S",
        btnConnectingOneKey: "Conectando OneKey...",
        btnReconnectOneKey: "Ler Novamente",
        btnSaveOneKeyWallet: "✅ Salvar e Abrir Carteira OneKey",
        onekeyDashboardNote: "Modo carteira física ativo (chaves privadas nunca saem da OneKey). Saldos, recebimento (QR) e histórico QuaiScan estão ativos. A assinatura de transações Quai (Chain ID 9) está preparada para quando a OneKey atualizar o firmware (atualmente Chain ID 9 = TUBQ).",
        btnLinkOneKeyPassphrase: "🔑 Vincular Passphrase (1S)",
        onekeySignWarnTitle: "Assinatura na OneKey Classic 1S — Chain ID 9 (TUBQ)",
        onekeySignWarnDesc: "O firmware atual da OneKey Classic 1S ainda identifica o Chain ID 9 como TUBQ (Ubiq) e precisa de atualização oficial da OneKey para suportar transações da Quai Network. A estrutura de assinatura e broadcast já está preparada para o futuro.",
        onekeyPathLabel: "Caminho BIP-44:",
        onekeyExperimentalSignLabel: "Testar / tentar assinatura experimental na OneKey Classic 1S (para firmware atualizado)",
        onekeySettingsTitle: "Carteira Física OneKey",
        onekeyDeviceLabel: "Dispositivo:",
        onekeyMainPathLabel: "Caminho Principal:",
        onekeyDerivedPathLabel: "Caminho Passphrase:",
        onekeySettingsKeySafe: "🛡️ Suas chaves privadas nunca são armazenadas neste computador — permanecem protegidas dentro do chip seguro da OneKey.",
        btnSyncOneKeyPassphrase: "🔑 Conectar / Atualizar Passphrase na OneKey",
        modalOneKeyPinTitle: "🔐 PIN da OneKey Classic 1S",
        modalOneKeyPinDesc: "Olhe a matriz de números exibida na tela da sua OneKey Classic 1S e clique nas posições correspondentes abaixo (ou use as teclas numéricas 0–9).",
        titlePinBackspace: "Apagar dígito",
        btnClearPin: "Limpar",
        btnConfirmPin: "Confirmar PIN",
        modalOneKeyPassTitle: "🔑 Passphrase (25ª Palavra)",
        modalOneKeyPassDesc: "Digite a Passphrase (25ª palavra) aqui na Web e clique em Enviar. Em seguida, confirme a Passphrase diretamente na tela da sua carteira física OneKey Classic 1S.",
        labelOneKeyPassInput: "Passphrase BIP-39 (sensível a maiúsculas/minúsculas):",
        placeholderOneKeyPass: "Digite sua Passphrase (25ª palavra)",
        onekeyPassDeviceTip: "Após enviar, olhe a tela da sua OneKey Classic 1S e pressione o botão de confirmação físico.",
        btnSkipPassphrase: "Pular (Só Principal)",
        btnSendPassToOneKey: "Enviar p/ OneKey ➔",
        onekeyStatusBadge: "OneKey 1S",
        onekeyBtnAwaitFirmware: "⚠️ Aguardando Firmware OneKey (Chain ID 9)",
        onekeyBtnSignExperimental: "🔌 Tentar Assinar na OneKey 1S",
        onekeyConnectedToast: "Endereços Quai lidos da OneKey Classic 1S! Confira e salve.",
        onekeySavedToast: "Carteira física OneKey Classic 1S restaurada com sucesso!",
        onekeyDerivedUpdatedToast: "Endereço com Passphrase (25ª palavra) vinculado com sucesso!",
        onekeyConfirmResetMsg: "Tem certeza que deseja desconectar/remover a carteira OneKey desta interface? Seus fundos e chaves continuam 100% seguros dentro da sua OneKey Classic 1S.",
        // OneKey Smart Contract Vault (PT)
        tabVault: "🛡️ Cofre OneKey (Enviar Hoje)",
        vaultSetupDesc: "Crie ou restaure um Cofre Smart Contract na Quai Cyprus-1 controlado exclusivamente pela sua OneKey Classic 1S. Sua OneKey assina mensagens legíveis (endereço destino e valor no visor, sem Forbidden key path e sem TUBQ) e uma carteira Relayer local separada paga apenas o gás.",
        vaultActionLabel: "O que deseja fazer?",
        vaultActionCreate: "🆕 Criar Novo Cofre",
        vaultActionRestore: "♻️ Restaurar Cofre Existente",
        vaultStep1Title: "1. Dono do Cofre (OneKey Classic 1S)",
        vaultUsePassphraseLabel: "Usar carteira com Passphrase (25ª palavra) da OneKey como dono do Cofre",
        btnReadVaultOwner: "🔌 Ler Endereço Dono na OneKey Classic 1S",
        vaultOwnerDetectedLabel: "✅ Endereço Dono OneKey (m/44'/60'/0'/0/0):",
        vaultExistingTitle: "Endereço do Contrato Cofre Existente (Cyprus-1)",
        vaultExistingHint: "Cole o endereço 0x00... do contrato QuaiOneKeyVault já implantado. Vamos verificar na blockchain que sua OneKey é o dono.",
        vaultStep2Title: "2. Carteira Relayer (Somente Gás — Seed Separada)",
        vaultRelayerWarnTitle: "NUNCA use a seed da sua OneKey aqui!",
        vaultRelayerWarnDesc: "Esta carteira local guarda apenas um troco (ex.: 0,5 QUAI) para pagar taxas de gás na Quai Cyprus-1 e retransmitir suas assinaturas da OneKey.",
        vaultRelayerCreate: "Gerar Nova Seed Relayer (12 palavras)",
        vaultRelayerRestore: "Importar Seed Relayer",
        vaultRelayerSeedLabel: "Seed da Carteira Relayer (12 ou 24 palavras):",
        vaultRelayerPwdLabel: "Senha local para criptografar a Carteira Relayer (mín. 6 caracteres):",
        btnFinishVaultSetup: "🛡️ Concluir Configuração do Cofre OneKey",
        vaultDashboardActiveNote: "Sua OneKey Classic 1S controla o Cofre Smart Contract na Cyprus-1 via assinatura legível EIP-191 (m/44'/60'/0'/0/0). A Carteira Principal atua apenas como Relayer de gás.",
        vaultDeployInstruction: "🚀 Passo final: envie um pequeno saldo de gás (ex.: 0,2 a 0,5 QUAI) para sua Carteira Relayer abaixo e clique em Implantar Cofre na Quai Cyprus-1 (ou vincule um Cofre existente).",
        btnDeployVault: "🚀 Implantar Cofre OneKey na Cyprus-1",
        placeholderAttachVault: "Ou cole endereço 0x00... de Cofre existente",
        btnAttachVault: "Vincular",
        vaultSendInfo: "Ao enviar, conecte sua OneKey Classic 1S e confirme o texto com endereço de destino e valor no visor físico. A taxa de gás será paga pela Carteira Relayer (100% do saldo do Cofre pode ser enviado).",
        vaultMainBadge: "⛽ Carteira Relayer (Gás - Main)",
        vaultDerivedBadge: "🛡️ Cofre OneKey Classic 1S (Contrato)",
        vaultBtnSignAndSend: "🔐 Assinar na OneKey 1S e Enviar",
        vaultSetupSuccessToast: "Cofre OneKey configurado com sucesso!",
        vaultDeployedToast: "Cofre OneKey implantado na Quai Cyprus-1 com sucesso!",
        vaultAttachedToast: "Cofre OneKey existente vinculado e verificado na blockchain!",
        // Ledger Native Hardware Wallet (PT)
        tabLedger: "🔐 Ledger (Nativo 994')",
        ledgerSetupDesc: "Conecte sua Ledger via USB (WebHID) para instalar o aplicativo oficial beta da Quai Network (via JS SCP), restaurar seus endereços nativos m/44'/994'/0'/0/X (Principal e Passphrase) e assinar transações Quai diretamente nos botões da Ledger sem expor sua seed.",
        ledgerStep1Title: "1. Conectar Ledger (WebHID)",
        ledgerConnectHint: "Conecte a Ledger no USB, desbloqueie com o PIN, feche o Ledger Live e clique abaixo (Chrome/Edge/Brave).",
        btnConnectLedger: "🔌 Conectar Ledger (USB / WebHID)",
        btnDisconnectLedger: "Desconectar",
        ledgerStep2Title: "2. Aplicativo Quai na Ledger (Instalador JS SCP)",
        ledgerScpHint: "Se o app Quai ainda não estiver instalado na sua Nano S Plus / Flex / Stax, deixe a Ledger no Dashboard (tela inicial), abra o Canal Seguro (SCP) — confirmando \"Allow unsafe manager\" nos botões se aparecer — e clique em Instalar App Quai.",
        btnLedgerInitScp: "🔒 Abrir Canal Seguro (SCP) e Listar Apps",
        btnLedgerInstallQuai: "⬇️ Instalar App Quai na Ledger",
        ledgerStep3Title: "3. Restaurar Endereços Quai (m/44'/994'/0')",
        ledgerAccountLabel: "Índice da Conta BIP-44 (padrão Pelagus = Conta 0):",
        ledgerVerifyOnDeviceLabel: "Verificar endereço na tela da Ledger (Chain ID 9) ao derivar",
        btnLedgerReadMain: "🔑 Ler Principal (PIN 1 — sem Passphrase)",
        btnLedgerReadPassphrase: "🔐 Ler Passphrase (PIN 2 / 25ª palavra)",
        ledgerPassphraseTip: "Na Ledger, o comando é igual para ambas: quem define se é Principal ou Passphrase (25ª palavra) é o PIN (Attach to PIN) ou a Passphrase temporária ativa no aparelho. Você pode ler só a Principal, só a Passphrase, ou as duas (trocando o PIN na Ledger entre uma leitura e outra).",
        ledgerDiagTitle: "Log de Conexão (Ledger WebHID / SCP)",
        btnSaveLedgerWallet: "✅ Salvar e Abrir Carteira Ledger",
        ledgerDashboardNote: "Modo Ledger nativo ativo (chaves privadas nunca saem do chip seguro). Transações Quai (Chain ID 9, m/44'/994'/0'/0/X) são assinadas diretamente no aplicativo Quai da sua Ledger via WebHID.",
        btnLinkLedgerPassphrase: "🔑 Vincular Passphrase (Ledger)",
        ledgerSendInfo: "Conecte sua Ledger via USB, desbloqueie (usando o PIN da Passphrase se estiver enviando da carteira 25 palavras) e abra o aplicativo Quai. Ao clicar abaixo, confira os dados no visor da Ledger e aprove nos botões físicos.",
        ledgerBtnSignAndSend: "🔐 Assinar na Ledger e Enviar",
        ledgerSavedToast: "Carteira física Ledger restaurada com sucesso!",
        ledgerConnectedToast: "Ledger conectada via WebHID!",
        ledgerAppInstalledToast: "Aplicativo Quai instalado na Ledger com sucesso!",
        ledgerConfirmResetMsg: "Tem certeza que deseja desconectar/remover a carteira Ledger desta interface? Suas chaves e fundos continuam 100% seguros dentro da sua Ledger.",
        // Qi Ledger (UTXO / BIP-47 / Conversions / wQI) — PT
        ledgerQuaiSub: "Conta EVM",
        ledgerQiSub: "UTXO • Energia",
        wqiLedgerReadyChip: "🔐 100% LEDGER VIA wQI (ZERO SEED NO PC)",
        qiHwLimitChip: "QI NATIVO UTXO = LIMITAÇÃO DO APP LEDGER",
        qiHwLimitDesc: "Sua Ledger já opera wQI (Wrapped Qi 1:1) 100% no chip seguro — receba, guarde e envie wQI usando PIN 1 / PIN 2 sem nenhuma seed no PC! Já o Qi nativo (UTXO / BIP-47) ainda não existe no app Quai da Ledger (mesma limitação da Pelagus): se precisar de Payment Code nativo, você pode opcionalmente ativar uma Carteira Qi Complementar abaixo.",
        btnSendWqiLedger: "↗ Enviar wQI (Ledger)",
        btnSendWqi: "Enviar wQI",
        titleReceiveWqiMain: "Receber wQI na Carteira Principal (QR Code)",
        titleReceiveWqiDerived: "Receber wQI na Carteira 25 Palavras (QR Code)",
        modalWqiSendTitle: "↗ Enviar Wrapped Qi (wQI • 1:1 Qi)",
        wqiSendInfoNote: "Envie wQI (QRC-20) para qualquer endereço QUAI (0x00...) na Cyprus-1. Em modo Ledger, a transação é assinada 100% nos botões físicos da Ledger (sem nenhuma seed no PC) e o gás é pago em QUAI.",
        labelWqiAmount: "Valor (wQI):",
        btnSendWqiConfirm: "Enviar wQI",
        btnCreateCompanionQi: "🆕 Criar Carteira Qi",
        btnImportCompanionQi: "♻️ Importar Seed Qi (Pelagus)",
        qiSpendableLabel: "Saldo Qi Disponível (Spendable)",
        titleQiSync: "Sincronizar Qi UTXOs",
        qiLockedLabel: "Bloqueado:",
        qiUtxosLabel: "UTXOs:",
        qiNeverSynced: "Não sincronizado",
        btnSendQi: "Enviar Qi",
        btnConvertQuaiQi: "⇄ Converter QUAI ⇄ Qi",
        btnWrapUnwrapWqi: "🎁 Wrap / Unwrap wQI",
        btnQiFullScan: "🔍 Scan Completo",
        btnQiAggregate: "🧩 Agregar UTXOs",
        qiNativeBadge: "Conta Qi Nativa (BIP-44 969' • BIP-47)",
        qiPaymentCodeLabel: "Payment Code BIP-47 (Receber Qi do Pelagus):",
        titleCopyPaymentCode: "Copiar Payment Code",
        qiReceiveAddrLabel: "Endereço Qi (Conversão QUAI→Qi / Unwrap / Mineração):",
        placeholderOpenChannel: "Abrir canal BIP-47 (PM8T...)",
        btnOpenChannel: "Abrir Canal",
        qiChannelsLabel: "Canais abertos (Mailbox):",
        btnRemoveCompanionQi: "Remover Qi Complementar",
        wqiCardBadge: "Wrapped Qi (wQI • QRC-20 EVM)",
        wqiMainLabel: "Carteira Principal (wQI):",
        wqiDerivedLabel: "Carteira 25 Palavras (wQI):",
        wqiMainReceiveLabel: "Receber wQI — Carteira Principal (PIN 1):",
        wqiDerivedReceiveLabel: "Receber wQI — Passphrase 25 Palavras (PIN 2):",
        qiAdvancedOptionalTitle: "Avançado (Opcional): Ativar Qi Nativo UTXO / Payment Code BIP-47 (requer seed local)",
        wqiPendingDepositLabel: "Depósito wQI pendente para resgate:",
        btnClaimWqi: "Resgatar wQI",
        wqiContractLabel: "Contrato Oficial wQI (Pelagus Mainnet):",
        btnQuickWrapQi: "🎁 Wrap Qi ➔ wQI",
        btnQuickUnwrapWqi: "📤 Unwrap wQI ➔ Qi",
        qiActivityTitle: "Atividade Recente Qi (UTXO & Conversões)",
        qiActivityTag: "Privado • Local + QuaiScan",
        qiNoActivity: "Nenhuma operação Qi registrada ainda. Clique em Sincronizar para buscar UTXOs.",
        modalQiSendTitle: "◈ Enviar Qi (BIP-47 Payment Code)",
        qiSendPrivacyNote: "Transferências Qi usam Payment Codes BIP-47 e assinaturas Schnorr/MuSig2 para privacidade estilo dinheiro físico (100% compatível com Pelagus).",
        labelQiRecipient: "Payment Code BIP-47 do Destinatário (PM8T...):",
        labelQiAmount: "Valor (Qi):",
        qiNotifyMailboxLabel: "Notificar destinatário no Contrato Mailbox Pelagus (1ª vez — permite descoberta automática)",
        labelQiUnlockPassword: "Senha de criptografia (para assinar Qi):",
        btnSendQiConfirm: "Enviar Qi",
        modalQiConvertTitle: "⇄ Converter QUAI ⇄ Qi (Protocolo Nativo)",
        btnFlipDir: "⇅ Inverter",
        labelConvertQuaiAccount: "Conta QUAI (Origem/Destino):",
        labelConvertCustomDest: "Endereço de Destino (deixe vazio para usar sua própria carteira):",
        placeholderOptionalOwnAddr: "0x00... (opcional — usa sua carteira)",
        labelConvertAmount: "Valor para Converter:",
        qiRateLabel: "Taxa atual do protocolo:",
        qiExpectedOutLabel: "Recebimento estimado:",
        qiExpectedSlipLabel: "Slippage estimado:",
        qiMaxSlippageLabel: "Slippage Máximo Aceito (Basis Points):",
        qiLockupTitle: "Período de Lockup do Protocolo (~2 semanas)",
        qiLockupDesc: "Conversões nativas QUAI ⇄ Qi passam pelo pool do próximo Prime Block e ficam bloqueadas por ~2 semanas por segurança econômica da rede (igual na Pelagus). Para liquidez imediata, use wQI em DEXs.",
        btnConfirmConvert: "Converter Agora",
        modalQiWrapTitle: "🎁 Wrapped Qi (wQI • 1:1)",
        tabWrapQi: "Wrap (Qi ➔ wQI)",
        tabUnwrapWqi: "Unwrap (wQI ➔ Qi)",
        qiWrapDesc: "Wrap converte Qi nativo em wQI (QRC-20) para uso em DeFi/DEXs. Após confirmar, clique em Resgatar Depósito wQI na tela principal Qi.",
        qiUnwrapDesc: "Unwrap queima wQI (QRC-20) e libera Qi nativo UTXO diretamente no seu endereço Qi (sem período de lockup de 2 semanas!).",
        labelWrapDest: "Endereço de Destino (opcional — usa sua carteira):",
        btnExecuteWrap: "Executar Wrap",
        btnExecuteUnwrap: "Executar Unwrap",
        modalCompanionQiTitle: "◈ Carteira Qi Complementar (Local AES-256-GCM)",
        qiCompanionSeedLabel: "Seed Qi (12 ou 24 palavras — ex.: Pelagus):",
        qiCompanionSafeTitle: "NUNCA digite a seed da sua Ledger/OneKey aqui!",
        qiCompanionSafeDesc: "Esta carteira Qi complementar usa uma seed separada (ou a seed de uma carteira Pelagus software) criptografada localmente em data/qi-companion.enc.json para operar Qi UTXO junto com sua Ledger.",
        btnSaveCompanionQi: "Ativar Carteira Qi",
        btnLedgerInstallQuaiQi: "⬇️ Instalar App Quai Qi (969' + BIP-47)",
        ledgerQiSetupTitle: "🔐 Qi Nativo 100% na Ledger (Nosso App \"Quai Qi\")",
        ledgerQiSetupChip: "ZERO SEED NO PC • m/44'/969' + BIP-47",
        ledgerQiSetupDesc: "Instale nosso aplicativo independente \"Quai Qi\" lado a lado com o app Quai (sem mexer no app Quai EVM!) para gerar seu Payment Code BIP-47 (PM8T...), endereços Qi (m/44'/969') e assinar transações Qi (Schnorr & MuSig2) 100% dentro do chip seguro da Ledger!",
        btnInstallQuaiQiFromDash: "⬇️ Instalar App \"Quai Qi\" na Ledger (SCP)",
        btnLinkLedgerQiMain: "🔐 Ler Qi Nativo na Ledger (PIN 1 — Principal)",
        btnLinkLedgerQiDerived: "🔐 Ler Qi Passphrase (PIN 2 — 25ª palavra)",
        btnScanLedgerBip47: "📡 Escanear Canais BIP-47 na Ledger",
        btnUpgradeQuaiQi: "⬆️ Atualizar App \"Quai Qi\" na Ledger (SCP)",
        btnUnlinkLedgerQi: "Desvincular Qi da Ledger",
        qiConvertMaxLabel: "Máx. convertível:",
        qiEstimatedFeeLabel: "Taxa estimada:",
        qiMinReceivedLabel: "Mínimo garantido (c/ slippage):",
        qiDenominationsLabel: "Notas UTXO por Denominação:",
        btnQiOptimalBatch: "⚡ Lote Ideal",
        qiLockupProgressLabel: "Desbloqueio Estimado (~14 dias / 241.920 blocos):",
        qiIntervalsPanelTitle: "⏱️ Conversões em Lotes por Bloco (Multi-Bloco)",
        qiIntervalsPanelTag: "Protocolo Quai • ~15 min / Prime Block",
        qiIntervalToggleLabel: "⏱️ Conversão em Lotes por Blocos (Intervalos — ideal p/ valores grandes)",
        qiIntervalTxCountLabel: "Nº de Lotes (1–100):",
        qiIntervalMinutesLabel: "Intervalo (minutos):",
        btnQiReconcileActivity: "↻ Atualizar Status"
    },
    en: {
        introEnterWallet: "ENTER WALLET",
        introMegaTitle: "REBUILDING CURRENCY",
        introRailLeft: "A NEW CURRENCY",
        introRailCenter: "A NEW FINANCIAL SYSTEM",
        introRailRight: "A NEW WORLD",
        introTelemetryAction: "/ MOVE MOUSE • CLICK OR SCROLL TO ENTER",
        introEnterCta: "ENTER WALLET",
        introManifesto: "> QUAI NETWORK IS A BLOCKCHAIN BUILT FOR THE FUTURE ECONOMY — WHERE ENERGY, AI, AND COMPUTE BECOME MONEY. NO MIDDLEMEN. NO BANKS. NO TRUST REQUIRED.",
        titleReplayIntro: "Replay Quai 3D Animation",
        setupTitle: "Wallet Setup",
        setupSubtitle: "Create a new secure seed phrase or restore an existing Quai wallet.",
        tabCreate: "Create New Wallet",
        tabRestore: "Restore Wallet",
        seedLengthLabel: "Seed Phrase Word Count:",
        words12: "12 Words",
        words24: "24 Words",
        createNotice: "A new random, cryptographically secure seed phrase will be generated adhering to Quai Network standards.",
        pasteSeedLabel: "Paste your Seed Phrase (12 or 24 words):",
        placeholderSeed: "word1 word2 word3 ... word12/word24",
        bip39Label: "BIP-39 Passphrase (25 words):",
        bip39Desc: "Optional. Generates a second wallet with Passphrase (25 words), keeping your main wallet (No Passphrase) intact.",
        placeholderBip39Optional: "Additional BIP-39 passphrase (optional)",
        walletPasswordLabel: "Create an Encryption Password for the Wallet:",
        walletPasswordHint: "This password encrypts your seed phrase locally using AES-256-GCM and PBKDF2 (200,000 iterations). Do not lose it!",
        placeholderStrongPassword: "Strong wallet password",
        confirmPasswordLabel: "Confirm Password:",
        placeholderRepeatPassword: "Repeat password",
        btnFinishSetup: "Complete Setup",
        btnConfiguring: "Configuring...",
        lockWallet: "🔒 Lock",
        titleToggleTheme: "Toggle Theme (Dark / Light)",
        titleTogglePrivacy: "Hide Balances & Addresses",
        titleShowPrivacy: "Show Balances & Addresses",
        titleQuaiPricePill: "Live QUAI market price (click to refresh)",
        titleHeroQuaiPrice: "Live QUAI market price (USD / BRL)",
        quaiPriceCardTitle: "QUAI PRICE",
        titleSettings: "Settings",
        titleRefreshBalances: "Refresh Balances",
        titleCopyAddress: "Copy Address",
        titleViewExplorer: "View on QuaiScan",
        titleRefreshTx: "Reload Transactions",
        titleSetDerived: "Use address of Wallet with Passphrase (25 words)",
        statusLocked: "Locked",
        statusUnlocked: "Unlocked",
        totalBalanceLabel: "Estimated Total Balance",
        btnSendQuai: "Send QUAI",
        btnTransferDerived: "⇄ Between Wallets",
        mainWalletBadge: "Main Wallet (No Passphrase)",
        derivedWalletBadge: "Wallet with Passphrase (25 words)",
        addressLabel: "Public Address:",
        btnSendFromMain: "Send (No Passphrase)",
        btnSendToDerived: "Send to 25 Words ➔",
        btnSendFromDerived: "Send (with Passphrase)",
        protectionTag: "🔐 Passphrase (25 words)",
        protectionTagTitle: "Protected by BIP-39 Passphrase (25 words)",
        ecoHeader: "QUAI ECOSYSTEM & TECHNOLOGY",
        ecoEnergyDesc: "Proof-of-Work mining linked to global electricity and compute.",
        ecoTokenomicsDesc: "Pyramidal hierarchy with interdependent Prime, Region, and Zone chains.",
        ecoDefiDesc: "Parallel EVM execution without bottlenecks and minimal fees.",
        txHistoryTitle: "Transaction History",
        mainWalletShort: "No Passphrase",
        derivedWalletShort: "With Passphrase (25)",
        filterAll: "All transactions",
        filterReceived: "Received",
        filterSent: "Sent",
        thType: "Type",
        thHash: "Hash / Block",
        thAddress: "Address",
        thValue: "Value",
        thDate: "Date",
        loadingTx: "Fetching transactions from QuaiScan...",
        noTxFound: "No transactions found for this address.",
        footerSecurity: "🛡️ Local AES-256-GCM encryption • PBKDF2 200k rounds",
        modalSendTitle: "Send QUAI",
        labelSourceWallet: "Source Wallet:",
        optMainWallet: "Main Wallet (No Passphrase)",
        optDerivedWallet: "Wallet with Passphrase (25 words)",
        availableBalanceLabel: "Available balance:",
        labelDestAddress: "Destination Address (Cyprus-1):",
        btnSetDerived: "Use 25 Words",
        labelAmount: "Amount (QUAI):",
        btnMax: "MAX",
        estimatedFeeLabel: "Estimated fee (gas):",
        maxSendableLabel: "Max sendable:",
        labelSendBip39: "BIP-39 Passphrase (required for Wallet with Passphrase - 25 words):",
        placeholderBip39: "BIP-39 Passphrase",
        labelSendPassword: "Wallet Password (to sign transaction):",
        placeholderYourPassword: "Your encryption password",
        btnCancel: "Cancel",
        btnBroadcast: "Broadcast Transaction",
        btnBroadcasting: "Broadcasting...",
        modalUnlockTitle: "Unlock Wallet",
        modalUnlockDesc: "Enter your wallet password to load the private key into active session.",
        placeholderWalletPassword: "Wallet password",
        placeholderBip39Unlock: "25-word Passphrase (optional)",
        btnUnlock: "Unlock",
        modalQrTitle: "Receive QUAI",
        btnCopyAddress: "Copy Address",
        modalSeedTitle: "⚠️ Back up your Seed Phrase!",
        seedWarningText: "WARNING: This is your recovery seed phrase. Write it down on paper and store it in a secure, offline location. If you lose this phrase and your password, your funds are permanently lost!",
        btnCopySeed: "Copy Seed Phrase",
        btnSeedSavedConfirm: "I have securely written down my seed phrase",
        settingsTitle: "Settings & Security",
        networkDetailsTitle: "Quai Network",
        zoneLabel: "Zone:",
        backupSeedTitle: "View Seed Phrase (Backup)",
        backupSeedDesc: "Requires your wallet encryption password.",
        btnReveal: "Reveal",
        dangerZoneTitle: "Danger Zone",
        dangerZoneDesc: "Deletes the stored wallet data on this server (.env). Ensure you have your seed phrase backed up!",
        btnResetWallet: "Delete Wallet Data",
        copiedToast: "Copied to clipboard!",
        walletLockedToast: "Wallet locked successfully.",
        walletUnlockedToast: "Wallet unlocked successfully.",
        walletRestoredToast: "Wallet restored successfully!",
        walletDeletedToast: "Wallet deleted successfully.",
        seedDecryptedToast: "Seed phrase decrypted!",
        sendSuccessToast: "Transaction confirmed in block #",
        sendBroadcastToast: "Transaction broadcast! Waiting for block confirmation...",
        txSentPending: "Transaction broadcast (pending):",
        errorFillAllFields: "Please fill in all required fields.",
        errorPasswordTooShort: "Password must be at least 6 characters long.",
        errorPasswordsMismatch: "Passwords do not match.",
        errorInvalidSeed: "Invalid seed phrase (must contain 12 or 24 words).",
        errorConnectingBackend: "Error connecting to backend: ",
        errorFetchingTx: "Failed to fetch transactions: ",
        errorSetup: "Setup error: ",
        errorLocking: "Error locking wallet: ",
        errorUnlocking: "Failed to unlock: ",
        errorSending: "Send error: ",
        errorDeleting: "Error deleting wallet: ",
        errorPrefix: "Error: ",
        sessionExpiredToast: "Session expired due to inactivity. Wallet automatically locked.",
        confirmResetMsg: "Are you SURE you want to delete this wallet? This action is irreversible if you don't have your seed phrase backed up.",
        // OneKey Hardware Wallet (EN)
        tabOneKey: "🔌 OneKey Hardware (1S)",
        onekeySetupDesc: "Connect your physical OneKey Classic 1S to restore your Quai Cyprus-1 addresses without ever exposing your seed phrase. First enter your PIN to fetch the Main wallet; then type your Passphrase here on the Web and confirm on the OneKey screen.",
        onekeyFirmwareWarnTitle: "OneKey Classic 1S signing notice (Chain ID 9):",
        onekeyFirmwareWarnDesc: "In current OneKey firmware, Chain ID 9 is still mapped to TUBQ (Ubiq) and awaits an official OneKey firmware update for Quai signing. You can already restore, view real-time balances, receive QUAI, check QuaiScan history, and keep everything ready for the future.",
        onekeyTransportLabel: "Connection Mode:",
        onekeyTransportWebUsb: "🔌 Direct USB (WebUSB)",
        onekeyTransportBle: "📶 Bluetooth (BLE)",
        onekeyTransportHint: "Use Direct USB (WebUSB) or Bluetooth (BLE) in Chrome/Edge/Brave. For USB, close OneKey App/Bridge first; for Bluetooth, enable Bluetooth on your OneKey Classic 1S and computer.",
        onekeyIncludePassphraseLabel: "Also restore Passphrase wallet (25th word) — type on Web and confirm on OneKey 1S",
        onekeyStep1: "Connect USB/BLE",
        onekeyStep2: "PIN & Main",
        onekeyStep3: "Passphrase (Web ➔ 1S)",
        onekeyStep4: "Ready",
        onekeyDiagTitle: "Connection Log (USB / Bluetooth)",
        btnCopyLog: "Copy Log",
        btnConnectOneKey: "🔌 Connect OneKey Classic 1S",
        btnConnectingOneKey: "Connecting OneKey...",
        btnReconnectOneKey: "Read Again",
        btnSaveOneKeyWallet: "✅ Save & Open OneKey Wallet",
        onekeyDashboardNote: "Hardware wallet mode active (private keys never leave your OneKey). Balances, receiving (QR), and QuaiScan history are live. Quai transaction signing (Chain ID 9) is prepared for when OneKey updates firmware (currently Chain ID 9 = TUBQ).",
        btnLinkOneKeyPassphrase: "🔑 Link Passphrase (1S)",
        onekeySignWarnTitle: "OneKey Classic 1S Signing — Chain ID 9 (TUBQ)",
        onekeySignWarnDesc: "Current OneKey Classic 1S firmware still identifies Chain ID 9 as TUBQ (Ubiq) and needs an official OneKey update to sign Quai Network transactions. The signing and broadcast pipeline is already prepared for the future.",
        onekeyPathLabel: "BIP-44 Path:",
        onekeyExperimentalSignLabel: "Test / attempt experimental signing on OneKey Classic 1S (for updated firmware)",
        onekeySettingsTitle: "OneKey Hardware Wallet",
        onekeyDeviceLabel: "Device:",
        onekeyMainPathLabel: "Main Path:",
        onekeyDerivedPathLabel: "Passphrase Path:",
        onekeySettingsKeySafe: "🛡️ Your private keys are never stored on this computer — they remain protected inside OneKey's secure chip.",
        btnSyncOneKeyPassphrase: "🔑 Connect / Update Passphrase on OneKey",
        modalOneKeyPinTitle: "🔐 OneKey Classic 1S PIN",
        modalOneKeyPinDesc: "Look at the number matrix displayed on your OneKey Classic 1S screen and click the matching positions below (or use numpad keys 0–9).",
        titlePinBackspace: "Delete digit",
        btnClearPin: "Clear",
        btnConfirmPin: "Confirm PIN",
        modalOneKeyPassTitle: "🔑 Passphrase (25th Word)",
        modalOneKeyPassDesc: "Type your Passphrase (25th word) here on the Web and click Send. Then confirm the Passphrase directly on your OneKey Classic 1S physical screen.",
        labelOneKeyPassInput: "BIP-39 Passphrase (case-sensitive):",
        placeholderOneKeyPass: "Enter your Passphrase (25th word)",
        onekeyPassDeviceTip: "After sending, look at your OneKey Classic 1S screen and press the physical confirm button.",
        btnSkipPassphrase: "Skip (Main Only)",
        btnSendPassToOneKey: "Send to OneKey ➔",
        onekeyStatusBadge: "OneKey 1S",
        onekeyBtnAwaitFirmware: "⚠️ Awaiting OneKey Firmware (Chain ID 9)",
        onekeyBtnSignExperimental: "🔌 Attempt Sign on OneKey 1S",
        onekeyConnectedToast: "Quai addresses read from OneKey Classic 1S! Review and save.",
        onekeySavedToast: "OneKey Classic 1S hardware wallet restored successfully!",
        onekeyDerivedUpdatedToast: "Passphrase (25th word) address linked successfully!",
        onekeyConfirmResetMsg: "Are you sure you want to disconnect/remove the OneKey wallet from this interface? Your funds and keys remain 100% safe inside your OneKey Classic 1S.",
        // OneKey Smart Contract Vault (EN)
        tabVault: "🛡️ OneKey Vault (Send Today)",
        vaultSetupDesc: "Create or restore a Quai Cyprus-1 Smart Contract Vault controlled exclusively by your OneKey Classic 1S. Your OneKey signs clear-text EIP-191 messages (destination address and amount shown on screen, no Forbidden key path and no TUBQ) while a separate local Relayer wallet pays gas.",
        vaultActionLabel: "What would you like to do?",
        vaultActionCreate: "🆕 Create New Vault",
        vaultActionRestore: "♻️ Restore Existing Vault",
        vaultStep1Title: "1. Vault Owner (OneKey Classic 1S)",
        vaultUsePassphraseLabel: "Use OneKey Passphrase wallet (25th word) as Vault owner",
        btnReadVaultOwner: "🔌 Read Owner Address from OneKey Classic 1S",
        vaultOwnerDetectedLabel: "✅ OneKey Owner Address (m/44'/60'/0'/0/0):",
        vaultExistingTitle: "Existing Vault Contract Address (Cyprus-1)",
        vaultExistingHint: "Paste the 0x00... address of your deployed QuaiOneKeyVault contract. We will verify on-chain that your OneKey is the owner.",
        vaultStep2Title: "2. Relayer Wallet (Gas Only — Separate Seed)",
        vaultRelayerWarnTitle: "NEVER enter your OneKey seed phrase here!",
        vaultRelayerWarnDesc: "This local wallet holds only small change (e.g. 0.5 QUAI) to pay Quai Cyprus-1 gas fees and relay your OneKey signatures.",
        vaultRelayerCreate: "Generate New Relayer Seed (12 words)",
        vaultRelayerRestore: "Import Relayer Seed",
        vaultRelayerSeedLabel: "Relayer Wallet Seed Phrase (12 or 24 words):",
        vaultRelayerPwdLabel: "Local password to encrypt the Relayer Wallet (min. 6 chars):",
        btnFinishVaultSetup: "🛡️ Complete OneKey Vault Setup",
        vaultDashboardActiveNote: "Your OneKey Classic 1S controls the Cyprus-1 Smart Contract Vault via clear-text EIP-191 signatures (m/44'/60'/0'/0/0). The Main Wallet acts solely as a gas Relayer.",
        vaultDeployInstruction: "🚀 Final step: send a small gas balance (e.g. 0.2 to 0.5 QUAI) to your Relayer Wallet below and click Deploy Vault on Quai Cyprus-1 (or attach an existing Vault).",
        btnDeployVault: "🚀 Deploy OneKey Vault on Cyprus-1",
        placeholderAttachVault: "Or paste existing Vault address 0x00...",
        btnAttachVault: "Attach",
        vaultSendInfo: "When sending, connect your OneKey Classic 1S and confirm the destination address and amount on its physical screen. Gas is paid by the Relayer Wallet (100% of Vault balance is sendable).",
        vaultMainBadge: "⛽ Relayer Wallet (Gas - Main)",
        vaultDerivedBadge: "🛡️ OneKey Classic 1S Vault (Contract)",
        vaultBtnSignAndSend: "🔐 Sign on OneKey 1S & Send",
        vaultSetupSuccessToast: "OneKey Vault configured successfully!",
        vaultDeployedToast: "OneKey Vault deployed on Quai Cyprus-1 successfully!",
        vaultAttachedToast: "Existing OneKey Vault verified on-chain and attached!",
        // Ledger Native Hardware Wallet (EN)
        tabLedger: "🔐 Ledger (Native 994')",
        ledgerSetupDesc: "Connect your Ledger over USB (WebHID) to install the beta Quai Network app (via JS SCP), restore your native m/44'/994'/0'/0/X addresses (Main and Passphrase), and sign Quai transactions directly on Ledger physical buttons without exposing your seed.",
        ledgerStep1Title: "1. Connect Ledger (WebHID)",
        ledgerConnectHint: "Plug in your Ledger via USB, unlock with PIN, close Ledger Live, and click below (Chrome/Edge/Brave).",
        btnConnectLedger: "🔌 Connect Ledger (USB / WebHID)",
        btnDisconnectLedger: "Disconnect",
        ledgerStep2Title: "2. Quai App on Ledger (JS SCP Installer)",
        ledgerScpHint: "If the Quai app is not installed yet on your Nano S Plus / Flex / Stax, keep Ledger on its Dashboard (home screen), open Secure Channel (SCP) — confirming \"Allow unsafe manager\" on screen if prompted — and click Install Quai App.",
        btnLedgerInitScp: "🔒 Open Secure Channel (SCP) & List Apps",
        btnLedgerInstallQuai: "⬇️ Install Quai App on Ledger",
        ledgerStep3Title: "3. Restore Quai Addresses (m/44'/994'/0')",
        ledgerAccountLabel: "BIP-44 Account Index (Pelagus default = Account 0):",
        ledgerVerifyOnDeviceLabel: "Verify address on Ledger screen (Chain ID 9) when deriving",
        btnLedgerReadMain: "🔑 Read Main (PIN 1 — No Passphrase)",
        btnLedgerReadPassphrase: "🔐 Read Passphrase (PIN 2 / 25th word)",
        ledgerPassphraseTip: "On Ledger, the command is identical for both: whichever PIN (Attach to PIN) or temporary Passphrase is active on the device determines whether it is Main or Passphrase. You can read only Main, only Passphrase, or both (switching PIN on Ledger between reads).",
        ledgerDiagTitle: "Connection Log (Ledger WebHID / SCP)",
        btnSaveLedgerWallet: "✅ Save & Open Ledger Wallet",
        ledgerDashboardNote: "Native Ledger mode active (private keys never leave the secure element). Quai transactions (Chain ID 9, m/44'/994'/0'/0/X) are signed directly inside the Quai app on your Ledger over WebHID.",
        btnLinkLedgerPassphrase: "🔑 Link Passphrase (Ledger)",
        ledgerSendInfo: "Plug in your Ledger via USB, unlock (using your Passphrase PIN if sending from the 25th-word wallet), and open the Quai app. Click below, verify details on the Ledger display, and confirm on the physical buttons.",
        ledgerBtnSignAndSend: "🔐 Sign on Ledger & Send",
        ledgerSavedToast: "Ledger hardware wallet restored successfully!",
        ledgerConnectedToast: "Ledger connected via WebHID!",
        ledgerAppInstalledToast: "Quai app installed on Ledger successfully!",
        ledgerConfirmResetMsg: "Are you sure you want to disconnect/remove this Ledger wallet from this interface? Your keys and funds remain 100% safe inside your Ledger.",
        // Qi Ledger (UTXO / BIP-47 / Conversions / wQI) — EN
        ledgerQuaiSub: "EVM Account",
        ledgerQiSub: "UTXO • Energy",
        wqiLedgerReadyChip: "🔐 100% LEDGER VIA wQI (ZERO SEED ON PC)",
        qiHwLimitChip: "NATIVE QI UTXO = LEDGER APP LIMITATION",
        qiHwLimitDesc: "Your Ledger already operates wQI (Wrapped Qi 1:1) 100% inside the secure chip — receive, hold, and send wQI with PIN 1 / PIN 2 with zero seed on your PC! Native Qi (UTXO / BIP-47) is not yet in Ledger's Quai app (same limitation as Pelagus): if you ever need a native Payment Code, you can optionally enable a Companion Qi Wallet below.",
        btnSendWqiLedger: "↗ Send wQI (Ledger)",
        btnSendWqi: "Send wQI",
        titleReceiveWqiMain: "Receive wQI on Main Wallet (QR Code)",
        titleReceiveWqiDerived: "Receive wQI on 25-Word Wallet (QR Code)",
        modalWqiSendTitle: "↗ Send Wrapped Qi (wQI • 1:1 Qi)",
        wqiSendInfoNote: "Send wQI (QRC-20) to any QUAI address (0x00...) on Cyprus-1. In Ledger mode, the transaction is signed 100% on your Ledger physical buttons (zero seed on PC) and gas is paid in QUAI.",
        labelWqiAmount: "Amount (wQI):",
        btnSendWqiConfirm: "Send wQI",
        btnCreateCompanionQi: "🆕 Create Qi Wallet",
        btnImportCompanionQi: "♻️ Import Qi Seed (Pelagus)",
        qiSpendableLabel: "Spendable Qi Balance",
        titleQiSync: "Sync Qi UTXOs",
        qiLockedLabel: "Locked:",
        qiUtxosLabel: "UTXOs:",
        qiNeverSynced: "Not synced yet",
        btnSendQi: "Send Qi",
        btnConvertQuaiQi: "⇄ Convert QUAI ⇄ Qi",
        btnWrapUnwrapWqi: "🎁 Wrap / Unwrap wQI",
        btnQiFullScan: "🔍 Full Scan",
        btnQiAggregate: "🧩 Aggregate UTXOs",
        qiNativeBadge: "Native Qi Account (BIP-44 969' • BIP-47)",
        qiPaymentCodeLabel: "BIP-47 Payment Code (Receive Qi from Pelagus):",
        titleCopyPaymentCode: "Copy Payment Code",
        qiReceiveAddrLabel: "Qi Address (QUAI→Qi Conversion / Unwrap / Mining):",
        placeholderOpenChannel: "Open BIP-47 channel (PM8T...)",
        btnOpenChannel: "Open Channel",
        qiChannelsLabel: "Open channels (Mailbox):",
        btnRemoveCompanionQi: "Remove Companion Qi",
        wqiCardBadge: "Wrapped Qi (wQI • QRC-20 EVM)",
        wqiMainLabel: "Main Wallet (wQI):",
        wqiDerivedLabel: "25-Word Wallet (wQI):",
        wqiMainReceiveLabel: "Receive wQI — Main Wallet (PIN 1):",
        wqiDerivedReceiveLabel: "Receive wQI — 25-Word Passphrase (PIN 2):",
        qiAdvancedOptionalTitle: "Advanced (Optional): Enable Native Qi UTXO / BIP-47 Payment Code (requires local seed)",
        wqiPendingDepositLabel: "Pending wQI deposit to claim:",
        btnClaimWqi: "Claim wQI",
        wqiContractLabel: "Official wQI Contract (Pelagus Mainnet):",
        btnQuickWrapQi: "🎁 Wrap Qi ➔ wQI",
        btnQuickUnwrapWqi: "📤 Unwrap wQI ➔ Qi",
        qiActivityTitle: "Recent Qi Activity (UTXO & Conversions)",
        qiActivityTag: "Private • Local + QuaiScan",
        qiNoActivity: "No Qi operations recorded yet. Click Sync to fetch UTXOs.",
        modalQiSendTitle: "◈ Send Qi (BIP-47 Payment Code)",
        qiSendPrivacyNote: "Qi transfers use BIP-47 Payment Codes and Schnorr/MuSig2 signatures for cash-like privacy (100% Pelagus compatible).",
        labelQiRecipient: "Recipient BIP-47 Payment Code (PM8T...):",
        labelQiAmount: "Amount (Qi):",
        qiNotifyMailboxLabel: "Notify recipient on Pelagus Mailbox Contract (1st time — enables auto-discovery)",
        labelQiUnlockPassword: "Encryption password (to sign Qi):",
        btnSendQiConfirm: "Send Qi",
        modalQiConvertTitle: "⇄ Convert QUAI ⇄ Qi (Native Protocol)",
        btnFlipDir: "⇅ Flip",
        labelConvertQuaiAccount: "QUAI Account (Source/Destination):",
        labelConvertCustomDest: "Destination Address (leave empty to use your own wallet):",
        placeholderOptionalOwnAddr: "0x00... (optional — uses your wallet)",
        labelConvertAmount: "Amount to Convert:",
        qiRateLabel: "Current protocol rate:",
        qiExpectedOutLabel: "Estimated output:",
        qiExpectedSlipLabel: "Estimated slippage:",
        qiMaxSlippageLabel: "Max Accepted Slippage (Basis Points):",
        qiLockupTitle: "Protocol Lockup Period (~2 weeks)",
        qiLockupDesc: "Native QUAI ⇄ Qi conversions execute in the next Prime Block pool and are locked for ~2 weeks for network economic stability (same as Pelagus). For instant liquidity, use wQI on DEXs.",
        btnConfirmConvert: "Convert Now",
        modalQiWrapTitle: "🎁 Wrapped Qi (wQI • 1:1)",
        tabWrapQi: "Wrap (Qi ➔ wQI)",
        tabUnwrapWqi: "Unwrap (wQI ➔ Qi)",
        qiWrapDesc: "Wrap converts native Qi into wQI (QRC-20) for DeFi/DEXs. Once confirmed, click Claim wQI Deposit on the Qi screen.",
        qiUnwrapDesc: "Unwrap burns wQI (QRC-20) and releases native Qi UTXOs directly to your Qi address (no 2-week lockup!).",
        labelWrapDest: "Destination Address (optional — uses your wallet):",
        btnExecuteWrap: "Execute Wrap",
        btnExecuteUnwrap: "Execute Unwrap",
        modalCompanionQiTitle: "◈ Companion Qi Wallet (Local AES-256-GCM)",
        qiCompanionSeedLabel: "Qi Seed Phrase (12 or 24 words — e.g. Pelagus):",
        qiCompanionSafeTitle: "NEVER enter your Ledger/OneKey seed phrase here!",
        qiCompanionSafeDesc: "This companion Qi wallet uses a separate seed (or a software Pelagus seed) encrypted locally in data/qi-companion.enc.json so you can operate native Qi UTXOs alongside your Ledger.",
        btnSaveCompanionQi: "Enable Qi Wallet",
        btnLedgerInstallQuaiQi: "⬇️ Install Quai Qi App (969' + BIP-47)",
        ledgerQiSetupTitle: "🔐 100% Native Ledger Qi (Our \"Quai Qi\" App)",
        ledgerQiSetupChip: "ZERO SEED ON PC • m/44'/969' + BIP-47",
        ledgerQiSetupDesc: "Install our standalone \"Quai Qi\" app side-by-side with the Quai app (preserving the Quai EVM app!) to derive your BIP-47 Payment Code (PM8T...), Qi addresses (m/44'/969'), and sign Qi transactions (Schnorr & MuSig2) 100% inside the Ledger Secure Element!",
        btnInstallQuaiQiFromDash: "⬇️ Install \"Quai Qi\" App on Ledger (SCP)",
        btnLinkLedgerQiMain: "🔐 Link Native Qi on Ledger (PIN 1 — Main)",
        btnLinkLedgerQiDerived: "🔐 Link Passphrase Qi (PIN 2 — 25th word)",
        btnScanLedgerBip47: "📡 Scan BIP-47 Channels on Ledger",
        btnUpgradeQuaiQi: "⬆️ Update \"Quai Qi\" App on Ledger (SCP)",
        btnUnlinkLedgerQi: "Unlink Ledger Qi",
        qiConvertMaxLabel: "Max convertible:",
        qiEstimatedFeeLabel: "Estimated fee:",
        qiMinReceivedLabel: "Minimum guaranteed (w/ slippage):",
        qiDenominationsLabel: "UTXO Notes by Denomination:",
        btnQiOptimalBatch: "⚡ Optimal Batch",
        qiLockupProgressLabel: "Estimated Unlock (~14 days / 241,920 blocks):",
        qiIntervalsPanelTitle: "⏱️ Multi-Block Interval Conversions",
        qiIntervalsPanelTag: "Quai L1 Protocol • ~15 min / Prime Block",
        qiIntervalToggleLabel: "⏱️ Multi-Block Interval Conversion (Split into batches across Prime Blocks)",
        qiIntervalTxCountLabel: "Batches (1–100):",
        qiIntervalMinutesLabel: "Interval (minutes):",
        btnQiReconcileActivity: "↻ Refresh Status"
    }
};

let currentLang = localStorage.getItem('quai_wallet_lang') || 'pt';

// Application State
const state = {
    configured: false,
    walletType: 'software', // 'software' | 'onekey' | 'ledger' | 'onekey-vault'
    isHardware: false,
    isLedger: false,
    isVault: false,
    hardware: null,
    isUnlocked: false,
    mainAddress: null,
    derivedAddress: null,
    hasDerivedWallet: false,
    hasBip39InSession: false,
    mainBalance: '0',
    derivedBalance: '0',
    currentTxTarget: 'main', // 'main' or 'derived'
    generatedSeed: null,
    rpcUrl: 'https://rpc.quai.network',
    explorerUrl: 'https://quaiscan.io',
    sessionTimeoutMinutes: 15,
    cipherAlgo: 'aes-256-gcm',
    feeEstimate: null,
    onekeyPendingSetup: null,
    vaultPendingOwner: null,
    ledgerPendingSetup: null,
    quaiPrice: null
};

let feeEstimateDebounceTimer = null;

// ============================================================
// INITIALIZATION
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initPrivacyMode();
    initI18n();
    initEventListeners();
    checkWalletStatus();
    fetchQuaiPrice();
    initQuaiNetworkAnimation();

    // Periodically sync lock/configuration state (auto-lock or external .env removal)
    setInterval(pollWalletStatus, 30000);
    setInterval(() => {
        if (!document.hidden) fetchQuaiPrice();
    }, 60000);
});

// ============================================================
// THEME (DARK / LIGHT HUD)
// ============================================================
function applyTheme(theme) {
    const isLight = theme === 'light';
    document.body.classList.toggle('light-theme', isLight);
    localStorage.setItem('quai_wallet_theme', isLight ? 'light' : 'dark');
    const iconEl = document.getElementById('themeToggleIcon');
    if (iconEl) {
        iconEl.textContent = isLight ? '🌙' : '☀️';
    }
}

function initTheme() {
    const saved = localStorage.getItem('quai_wallet_theme') || 'dark';
    applyTheme(saved);
}

function toggleTheme() {
    const isLight = document.body.classList.contains('light-theme');
    applyTheme(isLight ? 'dark' : 'light');
}

// ============================================================
// PRIVACY CAMOUFLAGE MODE (MASK BALANCES & ADDRESSES)
// ============================================================
function updatePrivacyToggleUi() {
    const btn = document.getElementById('privacyToggleBtn');
    if (!btn) return;
    const masked = document.body.classList.contains('privacy-masked');
    btn.classList.toggle('privacy-active', masked);
    btn.setAttribute('aria-pressed', masked ? 'true' : 'false');
    document.getElementById('privacyEyeOpenSvg')?.classList.toggle('hidden', masked);
    document.getElementById('privacyEyeClosedSvg')?.classList.toggle('hidden', !masked);
    const label = masked ? t('titleShowPrivacy') : t('titleTogglePrivacy');
    btn.title = label;
    btn.setAttribute('aria-label', label);
}

function applyPrivacyMode(masked) {
    const isMasked = Boolean(masked);
    document.body.classList.toggle('privacy-masked', isMasked);
    try { localStorage.setItem('quai_wallet_privacy_masked', isMasked ? 'true' : 'false'); } catch (_) {}
    updatePrivacyToggleUi();
}

function initPrivacyMode() {
    let saved = false;
    try { saved = localStorage.getItem('quai_wallet_privacy_masked') === 'true'; } catch (_) {}
    applyPrivacyMode(saved);
}

function togglePrivacyMode() {
    applyPrivacyMode(!document.body.classList.contains('privacy-masked'));
}

// Switch language
function setLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('quai_wallet_lang', lang);
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
    document.querySelectorAll('.lang-btn, #introLangPtBtn, #introLangEnBtn').forEach(btn => btn.classList.remove('active'));
    if (lang === 'pt') {
        document.getElementById('langPtBtn')?.classList.add('active');
        document.getElementById('introLangPtBtn')?.classList.add('active');
    } else {
        document.getElementById('langEnBtn')?.classList.add('active');
        document.getElementById('introLangEnBtn')?.classList.add('active');
    }
    applyTranslations();
    if (state.configured) {
        fetchTransactions();
    }
}

function initI18n() {
    setLanguage(currentLang);
}

function applyTranslations() {
    const dict = i18nData[currentLang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) {
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = dict[key];
            } else {
                el.textContent = dict[key];
            }
        }
    });
    document.querySelectorAll('[data-i18n-title]').forEach(el => {
        const key = el.getAttribute('data-i18n-title');
        if (dict[key]) {
            el.title = dict[key];
        }
    });
    updatePrivacyToggleUi();
    updateQuaiPriceUi();
    const txSourceIndicator = document.getElementById('txSourceIndicator');
    if (txSourceIndicator) {
        if (state.isVault) {
            txSourceIndicator.textContent = state.currentTxTarget === 'main'
                ? t('vaultMainBadge')
                : t('vaultDerivedBadge');
        } else {
            txSourceIndicator.textContent = state.currentTxTarget === 'main'
                ? t('mainWalletBadge')
                : t('derivedWalletBadge');
        }
    }
    if (state.configured) {
        updateDashboardData();
        updateSettingsInfo();
    }
    updateStatusBadge();
}

function t(key) {
    return (i18nData[currentLang] && i18nData[currentLang][key]) || key;
}

// Show Toast notification (optional clickable link)
function showToast(message, type = 'info', link = null) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '❌';
    if (type === 'warning') icon = '⚠️';

    const iconSpan = document.createElement('span');
    iconSpan.textContent = icon;
    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    toast.appendChild(iconSpan);
    toast.appendChild(document.createTextNode(' '));
    toast.appendChild(msgSpan);

    if (link && link.href && link.label) {
        const a = document.createElement('a');
        a.href = link.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.className = 'toast-link';
        a.textContent = link.label;
        toast.appendChild(a);
    }

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(30px)';
        setTimeout(() => toast.remove(), 300);
    }, link ? 7500 : 4500);
}

// ============================================================
// API CALLS & STATUS
// ============================================================
function formatQuaiDisplay(value, maxDecimals = 4) {
    const num = typeof value === 'number' ? value : parseFloat(String(value || '0').replace(',', '.'));
    if (!isFinite(num) || num === 0) return '0';
    let decimals = maxDecimals;
    if (Math.abs(num) > 0 && Math.abs(num) < Math.pow(10, -maxDecimals)) {
        decimals = Math.min(8, maxDecimals + 4);
    }
    return num.toFixed(decimals).replace(/\.?0+$/, '') || '0';
}

function handleWalletNotConfigured() {
    state.configured = false;
    state.walletType = 'software';
    state.isHardware = false;
    state.isLedger = false;
    state.isVault = false;
    state.hardware = null;
    state.isUnlocked = false;
    state.mainAddress = null;
    state.derivedAddress = null;
    state.hasDerivedWallet = false;
    state.hasBip39InSession = false;
    state.mainBalance = '0';
    state.derivedBalance = '0';
    document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
    renderView();
}

async function checkWalletStatus() {
    try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        const data = await res.json();

        state.configured = data.configured;
        state.walletType = data.walletType || 'software';
        state.isLedger = Boolean(data.isLedger || data.walletType === 'ledger');
        state.isHardware = Boolean(data.isHardware || data.walletType === 'onekey' || state.isLedger);
        state.isVault = Boolean(data.isVault || data.walletType === 'onekey-vault');
        state.hardware = data.hardware || null;
        state.isUnlocked = data.isUnlocked;
        state.mainAddress = data.mainAddress;
        state.derivedAddress = data.derivedAddress;
        state.hasDerivedWallet = Boolean(data.derivedAddress);
        state.hasBip39InSession = data.hasBip39InSession;
        if (data.rpcUrl) state.rpcUrl = data.rpcUrl;
        if (data.explorerUrl) state.explorerUrl = data.explorerUrl;
        if (data.sessionTimeoutMinutes) state.sessionTimeoutMinutes = data.sessionTimeoutMinutes;
        if (data.cipherAlgo) state.cipherAlgo = data.cipherAlgo;

        renderView();
        updateSettingsInfo();

        if (state.configured) {
            updateDashboardData();
            fetchBalances();
            fetchTransactions();
            if (window.QiWalletUI && typeof window.QiWalletUI.refresh === 'function') {
                window.QiWalletUI.refresh();
            }
        }
    } catch (err) {
        showToast(t('errorConnectingBackend') + err.message, 'error');
    }
}

async function pollWalletStatus() {
    if (!state.configured) return;
    try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        const data = await res.json();

        if (!data.configured) {
            handleWalletNotConfigured();
            return;
        }

        const wasUnlocked = state.isUnlocked;
        state.isUnlocked = data.isUnlocked;
        state.hasBip39InSession = data.hasBip39InSession;

        if (wasUnlocked && !state.isUnlocked) {
            updateStatusBadge();
            updateSendModalFields();
            showToast(t('sessionExpiredToast'), 'warning');
        }
    } catch (_) {
        // Ignore transient network errors during background poll
    }
}

function updateSettingsInfo() {
    const rpcEl = document.getElementById('settingsRpcUrl');
    const lockEl = document.getElementById('settingsAutoLock');
    const cipherEl = document.getElementById('settingsCipherAlgo');
    if (rpcEl) rpcEl.textContent = state.rpcUrl;
    if (lockEl) lockEl.textContent = `${state.sessionTimeoutMinutes}m`;
    if (cipherEl) cipherEl.textContent = state.cipherAlgo || 'aes-256-gcm';

    const onekeyGroup = document.getElementById('onekeySettingsGroup');
    const softBackupGroup = document.getElementById('softwareBackupSeedGroup');
    const syncPassBtn = document.getElementById('btnSettingsSyncOneKeyPassphrase');
    if (state.isHardware || state.isVault) {
        onekeyGroup?.classList.remove('hidden');
        softBackupGroup?.classList.toggle('hidden', state.isHardware);
        if (syncPassBtn) syncPassBtn.classList.toggle('hidden', state.isVault);
        const hw = state.hardware || {};
        const devEl = document.getElementById('settingsHwDevice');
        const fwEl = document.getElementById('settingsHwFw');
        const mainPathEl = document.getElementById('settingsHwMainPath');
        const derivedPathEl = document.getElementById('settingsHwDerivedPath');
        if (devEl) {
            devEl.textContent = state.isLedger
                ? `${hw.label || 'Ledger Nano S Plus'} (${hw.model || 'Nano S Plus'})`
                : `${hw.label || 'OneKey Classic 1S'} (${hw.model || 'Classic 1S'})`;
        }
        if (fwEl) fwEl.textContent = hw.firmwareVersion || (state.isLedger ? 'Quai App (WebHID)' : '-');
        if (state.isVault) {
            if (mainPathEl) mainPathEl.textContent = `Owner: ${hw.vaultOwnerEth || '-'} (${hw.vaultOwnerPath || "m/44'/60'/0'/0/0"})`;
            if (derivedPathEl) derivedPathEl.textContent = hw.vaultAddress || (currentLang === 'pt' ? 'Aguardando deploy na Cyprus-1' : 'Awaiting deploy on Cyprus-1');
        } else {
            if (mainPathEl) mainPathEl.textContent = hw.mainDerivationPath || "m/44'/994'/0'/0/0";
            if (derivedPathEl) derivedPathEl.textContent = hw.derivedDerivationPath || (currentLang === 'pt' ? 'Não vinculada' : 'Not linked');
        }
        if (syncPassBtn && state.isLedger) {
            syncPassBtn.textContent = t('btnLinkLedgerPassphrase');
        } else if (syncPassBtn && !state.isVault) {
            syncPassBtn.textContent = t('btnSyncOneKeyPassphrase');
        }
    } else {
        onekeyGroup?.classList.add('hidden');
        softBackupGroup?.classList.remove('hidden');
    }
}

function renderView() {
    const setupSection = document.getElementById('setupSection');
    const dashboardSection = document.getElementById('dashboardSection');
    const headerActions = document.getElementById('headerActions');
    const walletStatusBadge = document.getElementById('walletStatusBadge');
    const btnLock = document.getElementById('btnLock');
    const onekeyBanner = document.getElementById('onekeyDashboardBanner');
    const ledgerBanner = document.getElementById('ledgerDashboardBanner');
    const vaultBanner = document.getElementById('vaultDashboardBanner');

    if (!state.configured) {
        setupSection.classList.remove('hidden');
        dashboardSection.classList.add('hidden');
        headerActions.classList.add('hidden');
        walletStatusBadge.classList.add('hidden');
        onekeyBanner?.classList.add('hidden');
        ledgerBanner?.classList.add('hidden');
        vaultBanner?.classList.add('hidden');
    } else {
        setupSection.classList.add('hidden');
        dashboardSection.classList.remove('hidden');
        headerActions.classList.remove('hidden');
        walletStatusBadge.classList.remove('hidden');
        if (btnLock) {
            btnLock.classList.toggle('hidden', state.isHardware);
        }
        if (onekeyBanner) {
            onekeyBanner.classList.toggle('hidden', !(state.isHardware && !state.isLedger));
        }
        if (ledgerBanner) {
            ledgerBanner.classList.toggle('hidden', !state.isLedger);
        }
        if (vaultBanner) {
            vaultBanner.classList.toggle('hidden', !state.isVault);
        }
        updateStatusBadge();
    }
}

function updateStatusBadge() {
    const badge = document.getElementById('walletStatusBadge');
    const text = document.getElementById('statusBadgeText');
    if (state.isHardware) {
        badge.className = 'status-badge hardware';
        badge.querySelector('.status-icon').textContent = state.isLedger ? '🔐' : '🔌';
        const hwLabel = (state.hardware && (state.hardware.label || state.hardware.model)) || (state.isLedger ? 'Ledger' : t('onekeyStatusBadge'));
        text.textContent = hwLabel;
        return;
    }
    if (state.isUnlocked) {
        badge.className = 'status-badge unlocked';
        badge.querySelector('.status-icon').textContent = state.isVault ? '🛡️' : '🔓';
        text.textContent = state.isVault ? `Relayer ${t('statusUnlocked')}` : t('statusUnlocked');
    } else {
        badge.className = 'status-badge locked';
        badge.querySelector('.status-icon').textContent = '🔒';
        text.textContent = state.isVault ? `Relayer ${t('statusLocked')}` : t('statusLocked');
    }
}

function updateDashboardData() {
    const hasMain = Boolean(state.mainAddress);
    const hasDerived = Boolean(state.derivedAddress);
    document.getElementById('mainAddressText').textContent = hasMain
        ? state.mainAddress
        : (currentLang === 'pt' ? 'Não vinculada (clique em Vincular Principal)' : 'Not linked (click Link Main)');
    if (state.isVault) {
        document.getElementById('derivedAddressText').textContent = hasDerived
            ? state.derivedAddress
            : (currentLang === 'pt' ? 'Cofre ainda não implantado (envie gás ao Relayer e clique em Implantar)' : 'Vault not deployed yet (fund Relayer with gas and click Deploy)');
    } else {
        document.getElementById('derivedAddressText').textContent = hasDerived
            ? state.derivedAddress
            : (currentLang === 'pt' ? 'Não vinculada (clique em Vincular Passphrase)' : 'Not linked (click Link Passphrase)');
    }

    // Relabel cards & send options cleanly in OneKey Vault mode
    const mainBadgeEl = document.querySelector('.main-wallet-card .wallet-badge');
    const derivedBadgeEl = document.querySelector('.derived-wallet-card .wallet-badge');
    const optMain = document.querySelector('#sendSourceSelect option[value="main"]');
    const optDerived = document.querySelector('#sendSourceSelect option[value="derived"]');
    if (state.isVault) {
        if (mainBadgeEl) mainBadgeEl.textContent = t('vaultMainBadge');
        if (derivedBadgeEl) derivedBadgeEl.textContent = t('vaultDerivedBadge');
        if (optMain) optMain.textContent = t('vaultMainBadge');
        if (optDerived) optDerived.textContent = t('vaultDerivedBadge');
    } else {
        if (mainBadgeEl) mainBadgeEl.textContent = t('mainWalletBadge');
        if (derivedBadgeEl) derivedBadgeEl.textContent = t('derivedWalletBadge');
        if (optMain) optMain.textContent = t('optMainWallet');
        if (optDerived) optDerived.textContent = t('optDerivedWallet');
    }

    const explorerBase = `${state.explorerUrl || 'https://quaiscan.io'}/address/`;
    const mainLink = document.getElementById('mainExplorerLink');
    if (mainLink) {
        mainLink.href = hasMain ? explorerBase + state.mainAddress : '#';
        mainLink.style.pointerEvents = hasMain ? '' : 'none';
        mainLink.style.opacity = hasMain ? '' : '0.4';
    }
    const derivedLink = document.getElementById('derivedExplorerLink');
    if (derivedLink) {
        derivedLink.href = hasDerived ? explorerBase + state.derivedAddress : '#';
        derivedLink.style.pointerEvents = hasDerived ? '' : 'none';
        derivedLink.style.opacity = hasDerived ? '' : '0.4';
    }

    if (state.isHardware && !state.isLedger) {
        const hw = state.hardware || {};
        const bannerInfo = document.getElementById('onekeyBannerDeviceInfo');
        if (bannerInfo) {
            bannerInfo.textContent = `${hw.label || 'OneKey Classic 1S'}${hw.firmwareVersion ? ` • FW v${hw.firmwareVersion}` : ''}`;
        }
        const linkBtn = document.getElementById('btnLinkOneKeyPassphrase');
        if (linkBtn) {
            linkBtn.classList.toggle('hidden', hasDerived);
        }
    }

    if (state.isLedger) {
        const hw = state.hardware || {};
        const bannerInfo = document.getElementById('ledgerBannerDeviceInfo');
        if (bannerInfo) {
            bannerInfo.textContent = hw.model || 'Nano S Plus';
        }
        const linkBtn = document.getElementById('btnLinkLedgerPassphrase');
        if (linkBtn) {
            if (!hasMain && hasDerived) {
                linkBtn.classList.remove('hidden');
                linkBtn.textContent = currentLang === 'pt' ? '🔑 Vincular Principal (PIN 1)' : '🔑 Link Main (PIN 1)';
            } else if (hasMain && !hasDerived) {
                linkBtn.classList.remove('hidden');
                linkBtn.textContent = t('btnLinkLedgerPassphrase');
            } else {
                linkBtn.classList.add('hidden');
            }
        }
    }

    if (state.isVault) {
        const hw = state.hardware || {};
        const ownerInfo = document.getElementById('vaultBannerOwnerInfo');
        if (ownerInfo) {
            const shortOwner = hw.vaultOwnerEth ? `${hw.vaultOwnerEth.slice(0, 8)}...${hw.vaultOwnerEth.slice(-6)}` : '-';
            ownerInfo.textContent = `OneKey Owner: ${shortOwner}${hw.vaultUsePassphrase ? ' (25ª)' : ''}`;
        }
        const pendingBox = document.getElementById('vaultPendingDeployBox');
        if (pendingBox) {
            pendingBox.classList.toggle('hidden', hasDerived);
        }
    }

    const mainTxBtn = document.getElementById('txTargetMainBtn');
    const derivedTxBtn = document.getElementById('txTargetDerivedBtn');
    if (mainTxBtn) {
        mainTxBtn.disabled = !hasMain;
        mainTxBtn.style.opacity = hasMain ? '' : '0.45';
    }
    if (derivedTxBtn) {
        derivedTxBtn.disabled = !hasDerived;
        derivedTxBtn.style.opacity = hasDerived ? '' : '0.45';
    }
    if (!hasMain && hasDerived && state.currentTxTarget === 'main') {
        state.currentTxTarget = 'derived';
        mainTxBtn?.classList.remove('active');
        derivedTxBtn?.classList.add('active');
        const ind = document.getElementById('txSourceIndicator');
        if (ind) ind.textContent = t('derivedWalletBadge');
    }
}

function formatUnitPrice(val, currency) {
    if (!Number.isFinite(val) || val <= 0) return '—';
    const decimals = val < 0.01 ? 5 : (val < 1 ? 4 : 2);
    const locale = currentLang === 'pt' ? 'pt-BR' : 'en-US';
    const formatted = val.toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
    return currency === 'BRL' ? `R$ ${formatted}` : `$${formatted}`;
}

function formatFiatTotal(val, currency) {
    if (!Number.isFinite(val) || val < 0) return '—';
    const decimals = val > 0 && val < 0.01 ? 4 : 2;
    const locale = currentLang === 'pt' ? 'pt-BR' : 'en-US';
    const formatted = val.toLocaleString(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
    return currency === 'BRL' ? `R$ ${formatted}` : `$${formatted}`;
}

function updateQuaiPriceUi() {
    const p = state.quaiPrice;
    const hudVal = document.getElementById('hudQuaiPriceVal');
    const hudDelta = document.getElementById('hudQuaiPriceDelta');
    const heroUsd = document.getElementById('heroQuaiPriceUsd');
    const heroBrl = document.getElementById('heroQuaiPriceBrl');
    const heroChg = document.getElementById('heroQuaiPriceChange');
    const heroRpc = document.getElementById('heroQuaiRpcRate');
    const totalFiatEl = document.getElementById('totalBalanceFiat');
    const mainFiatEl = document.getElementById('mainBalanceFiat');
    const derivedFiatEl = document.getElementById('derivedBalanceFiat');

    if (heroRpc) {
        if (p?.rpcQuaiToQi) {
            heroRpc.textContent = `RPC: 1 QUAI ≈ ${p.rpcQuaiToQi} Qi`;
            heroRpc.classList.remove('hidden');
        } else {
            heroRpc.classList.add('hidden');
        }
    }

    if (!p || !Number.isFinite(p.usd)) {
        totalFiatEl?.classList.add('hidden');
        mainFiatEl?.classList.add('hidden');
        derivedFiatEl?.classList.add('hidden');
        return;
    }

    const usdStr = formatUnitPrice(p.usd, 'USD');
    const brlStr = p.brl ? formatUnitPrice(p.brl, 'BRL') : null;
    if (hudVal) hudVal.textContent = currentLang === 'pt' && brlStr ? `${usdStr} • ${brlStr}` : usdStr;
    if (heroUsd) heroUsd.textContent = usdStr;

    if (heroBrl) {
        heroBrl.textContent = brlStr || 'USD Spot';
    }

    const applyDelta = (el) => {
        if (!el) return;
        if (Number.isFinite(p.change24h)) {
            const up = p.change24h >= 0;
            el.textContent = `${up ? '▲' : '▼'} ${Math.abs(p.change24h).toFixed(2)}%`;
            el.classList.toggle('is-up', up);
            el.classList.toggle('is-down', !up);
            el.classList.remove('hidden');
        } else {
            el.classList.add('hidden');
        }
    };
    applyDelta(hudDelta);
    applyDelta(heroChg);

    const mainBal = parseFloat(state.mainBalance) || 0;
    const derivedBal = parseFloat(state.derivedBalance) || 0;
    const totalBal = mainBal + derivedBal;

    if (totalFiatEl) {
        const usdTotal = formatFiatTotal(totalBal * p.usd, 'USD');
        const brlTotal = p.brl ? formatFiatTotal(totalBal * p.brl, 'BRL') : null;
        totalFiatEl.textContent = brlTotal ? `≈ ${usdTotal} USD • ${brlTotal}` : `≈ ${usdTotal} USD`;
        totalFiatEl.classList.remove('hidden');
    }

    const setCardFiat = (el, qty) => {
        if (!el) return;
        const usdPart = formatFiatTotal(qty * p.usd, 'USD');
        const brlPart = p.brl && currentLang === 'pt' ? ` • ${formatFiatTotal(qty * p.brl, 'BRL')}` : '';
        el.textContent = `≈ ${usdPart}${brlPart}`;
        el.classList.remove('hidden');
    };
    setCardFiat(mainFiatEl, mainBal);
    setCardFiat(derivedFiatEl, derivedBal);
}

async function fetchQuaiPrice(refresh = false) {
    let resolved = null;
    // 1. Primary backend route (includes USD/BRL + Quai RPC QUAI->Qi rate)
    try {
        const url = refresh ? '/api/quai/price?refresh=1' : '/api/quai/price';
        const res = await fetch(url, { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
            const data = await res.json();
            if (data && Number.isFinite(Number(data.usd)) && Number(data.usd) > 0) {
                resolved = {
                    usd: Number(data.usd),
                    brl: Number(data.brl) > 0 ? Number(data.brl) : null,
                    change24h: Number.isFinite(Number(data.change24h)) ? Number(data.change24h) : null,
                    rpcQuaiToQi: data.rpcQuaiToQi || null,
                    source: data.source || 'server'
                };
            }
        }
    } catch (_) {}

    // 2. Direct browser fallback if server wasn't restarted yet (CoinGecko CORS + active /api/qi/quote RPC)
    if (!resolved) {
        try {
            const cgRes = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=quai-network&vs_currencies=usd,brl&include_24hr_change=true', { cache: 'no-store' });
            if (cgRes.ok) {
                const cgData = await cgRes.json();
                const q = cgData?.['quai-network'];
                if (q && Number.isFinite(Number(q.usd)) && Number(q.usd) > 0) {
                    resolved = {
                        usd: Number(q.usd),
                        brl: Number(q.brl) > 0 ? Number(q.brl) : null,
                        change24h: Number.isFinite(Number(q.usd_24h_change)) ? Number(q.usd_24h_change) : null,
                        rpcQuaiToQi: state.quaiPrice?.rpcQuaiToQi || null,
                        source: 'coingecko-direct'
                    };
                }
            }
        } catch (_) {}
    }

    // 3. Ensure live on-chain Quai RPC QUAI->Qi rate via /api/qi/quote if missing
    if (!resolved?.rpcQuaiToQi) {
        try {
            const qRes = await fetch('/api/qi/quote?direction=quai-to-qi&amount=1', { cache: 'no-store' });
            const qCt = qRes.headers.get('content-type') || '';
            if (qRes.ok && qCt.includes('application/json')) {
                const qData = await qRes.json();
                if (qData?.rate) {
                    resolved = resolved || { usd: state.quaiPrice?.usd || null, brl: state.quaiPrice?.brl || null, change24h: state.quaiPrice?.change24h ?? null };
                    resolved.rpcQuaiToQi = qData.rate;
                }
            }
        } catch (_) {}
    }

    if (resolved) {
        state.quaiPrice = resolved;
        updateQuaiPriceUi();
    }
}

async function fetchBalances() {
    const refreshBtn = document.getElementById('btnRefreshBalances');
    refreshBtn.classList.add('rotating');
    try {
        const res = await fetch('/api/balances', { cache: 'no-store' });
        const data = await res.json();
        if (data.configured === false) {
            handleWalletNotConfigured();
            return;
        }
        if (data.error) throw new Error(data.error);

        state.mainBalance = data.main ? formatQuaiDisplay(data.main.balanceQuai, 4) : '0';
        state.derivedBalance = data.derived ? formatQuaiDisplay(data.derived.balanceQuai, 4) : '0';

        const totalNum = parseFloat((data.main && data.main.balanceQuai) || '0') + parseFloat((data.derived && data.derived.balanceQuai) || '0');
        const total = formatQuaiDisplay(totalNum, 4);

        document.getElementById('mainBalanceVal').textContent = state.mainBalance;
        document.getElementById('derivedBalanceVal').textContent = state.derivedBalance;
        document.getElementById('totalBalanceVal').textContent = total;
        updateQuaiPriceUi();
    } catch (err) {
        console.warn('Balance error:', err);
    } finally {
        setTimeout(() => refreshBtn.classList.remove('rotating'), 500);
    }
}

// Fetch transaction history
async function fetchTransactions() {
    const tableBody = document.getElementById('txTableBody');
    const refreshTxBtn = document.getElementById('btnRefreshTx');
    const targetAddress = state.currentTxTarget === 'main' ? state.mainAddress : state.derivedAddress;
    const filterType = document.getElementById('txTypeFilter').value;

    if (!targetAddress) return;

    if (refreshTxBtn) refreshTxBtn.classList.add('rotating');
    tableBody.innerHTML = `<tr><td colspan="5" class="empty-state">${t('loadingTx')}</td></tr>`;

    try {
        const res = await fetch(`/api/transactions?address=${targetAddress}&type=${filterType}`);
        const data = await res.json();

        if (data.error) {
            tableBody.innerHTML = `<tr><td colspan="5" class="empty-state text-danger">${data.error}</td></tr>`;
            return;
        }

        const txs = data.transactions || [];
        if (txs.length === 0) {
            tableBody.innerHTML = `<tr><td colspan="5" class="empty-state">${t('noTxFound')}</td></tr>`;
            return;
        }

        tableBody.innerHTML = txs.map(tx => {
            const isReceived = tx.txType === 'received';
            const badgeClass = isReceived ? 'received' : 'sent';
            const badgeText = isReceived ? (currentLang === 'pt' ? 'Recebido' : 'Received') : (currentLang === 'pt' ? 'Enviado' : 'Sent');
            const valClass = isReceived ? 'tx-val-received' : 'tx-val-sent';
            const valSign = isReceived ? '+' : '-';
            const otherAddress = isReceived ? tx.from : tx.to;
            const shortAddr = otherAddress ? `${otherAddress.substring(0, 8)}...${otherAddress.substring(otherAddress.length - 6)}` : '-';
            const shortHash = tx.hash ? `${tx.hash.substring(0, 10)}...` : '-';
            const dateStr = tx.timeStamp ? new Date(tx.timeStamp * 1000).toLocaleString(currentLang === 'pt' ? 'pt-BR' : 'en-US') : '-';

            return `
                <tr>
                    <td><span class="tx-badge ${badgeClass}">${badgeText}</span></td>
                    <td>
                        <a href="https://quaiscan.io/tx/${tx.hash}" target="_blank" class="tx-hash-link" title="${tx.hash}">${shortHash}</a>
                        <div class="field-hint" style="margin:0;">#${tx.blockNumber || '-'}</div>
                    </td>
                    <td><code class="field-hint" style="font-size:0.8rem; color:#cbd5e1;" title="${otherAddress}">${shortAddr}</code></td>
                    <td class="${valClass}">${valSign} ${formatQuaiDisplay(tx.value, 4)} QUAI</td>
                    <td style="color:var(--text-muted); font-size:0.75rem;">${dateStr}</td>
                </tr>
            `;
        }).join('');

    } catch (err) {
        tableBody.innerHTML = `<tr><td colspan="5" class="empty-state text-danger">${t('errorFetchingTx')}${err.message}</td></tr>`;
    } finally {
        if (refreshTxBtn) setTimeout(() => refreshTxBtn.classList.remove('rotating'), 450);
    }
}

// ============================================================
// EVENT LISTENERS
// ============================================================
let quaiIntroDismissed = false;

function dismissQuaiIntro() {
    if (quaiIntroDismissed) return;
    quaiIntroDismissed = true;
    const overlay = document.getElementById('quaiIntroOverlay');
    if (overlay) {
        overlay.classList.add('dismissed');
    }
    document.body.classList.remove('intro-active');
    document.body.classList.add('wallet-entered');
}

function showQuaiIntro() {
    quaiIntroDismissed = false;
    const overlay = document.getElementById('quaiIntroOverlay');
    if (overlay) {
        overlay.classList.remove('dismissed');
    }
    document.body.classList.add('intro-active');
    document.body.classList.remove('wallet-entered');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initEventListeners() {
    // Intro overlay controls
    document.getElementById('btnEnterWallet')?.addEventListener('click', dismissQuaiIntro);
    document.getElementById('btnIntroEnterTop')?.addEventListener('click', dismissQuaiIntro);
    document.getElementById('introLangPtBtn')?.addEventListener('click', () => setLanguage('pt'));
    document.getElementById('introLangEnBtn')?.addEventListener('click', () => setLanguage('en'));
    document.getElementById('btnReplayIntro')?.addEventListener('click', showQuaiIntro);

    // Dismiss intro on scroll wheel down or Enter/Space/Escape key
    window.addEventListener('wheel', (e) => {
        if (!quaiIntroDismissed && e.deltaY > 12) {
            dismissQuaiIntro();
        }
    }, { passive: true });

    window.addEventListener('keydown', (e) => {
        if (!quaiIntroDismissed && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape' || e.key === 'ArrowDown')) {
            e.preventDefault();
            dismissQuaiIntro();
        }
    });

    // Theme & Privacy camouflage toggle buttons
    document.getElementById('themeToggleBtn')?.addEventListener('click', toggleTheme);
    document.getElementById('privacyToggleBtn')?.addEventListener('click', togglePrivacyMode);

    // Language buttons
    document.getElementById('langPtBtn').addEventListener('click', () => setLanguage('pt'));
    document.getElementById('langEnBtn').addEventListener('click', () => setLanguage('en'));

    // Setup tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            const tabId = btn.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');
            const softFields = document.getElementById('softwareSetupFields');
            if (softFields) {
                softFields.classList.toggle('hidden', tabId === 'onekeyTab' || tabId === 'vaultTab' || tabId === 'ledgerTab');
            }
        });
    });

    // Ledger Native Hardware Wallet (WebHID + JS SCP) listeners
    document.getElementById('btnConnectLedger')?.addEventListener('click', handleConnectLedger);
    document.getElementById('btnDisconnectLedger')?.addEventListener('click', handleDisconnectLedger);
    document.getElementById('btnLedgerInitScp')?.addEventListener('click', handleLedgerInitScp);
    document.getElementById('btnLedgerInstallQuai')?.addEventListener('click', handleLedgerInstallQuaiApp);
    document.getElementById('btnLedgerInstallQuaiQi')?.addEventListener('click', handleLedgerInstallQuaiQiApp);
    document.getElementById('btnLedgerReadMain')?.addEventListener('click', () => handleLedgerDeriveAccount('main'));
    document.getElementById('btnLedgerReadPassphrase')?.addEventListener('click', () => handleLedgerDeriveAccount('derived'));
    document.getElementById('btnSaveLedgerWallet')?.addEventListener('click', handleSaveLedgerWallet);
    document.getElementById('btnLinkLedgerPassphrase')?.addEventListener('click', handleLinkLedgerPassphrase);
    document.getElementById('btnCopyLedgerLog')?.addEventListener('click', () => {
        const logText = document.getElementById('ledgerDiagLog')?.textContent || '';
        if (logText) {
            navigator.clipboard.writeText(logText);
            showToast(t('copiedToast'), 'success');
        }
    });
    document.getElementById('btnCopyLedgerSendLog')?.addEventListener('click', () => {
        const logText = document.getElementById('ledgerSendDiagLog')?.textContent || '';
        if (logText) {
            navigator.clipboard.writeText(logText);
            showToast(t('copiedToast'), 'success');
        }
    });

    // OneKey Smart Contract Vault setup & dashboard listeners
    document.querySelectorAll('input[name="vaultSetupAction"]').forEach(r => {
        r.addEventListener('change', () => {
            const isRestore = document.querySelector('input[name="vaultSetupAction"]:checked')?.value === 'restore_vault';
            document.getElementById('vaultExistingGroup')?.classList.toggle('hidden', !isRestore);
        });
    });
    document.querySelectorAll('input[name="vaultRelayerMode"]').forEach(r => {
        r.addEventListener('change', () => {
            const isImport = document.querySelector('input[name="vaultRelayerMode"]:checked')?.value === 'restore';
            document.getElementById('vaultRelayerSeedGroup')?.classList.toggle('hidden', !isImport);
        });
    });
    document.getElementById('btnReadVaultOwner')?.addEventListener('click', handleReadVaultOwner);
    document.getElementById('btnExecuteVaultSetup')?.addEventListener('click', handleVaultSetup);
    document.getElementById('btnDeployVault')?.addEventListener('click', handleDeployVault);
    document.getElementById('btnAttachVault')?.addEventListener('click', handleAttachVault);
    document.getElementById('btnCopyVaultSendLog')?.addEventListener('click', () => {
        const logText = document.getElementById('vaultSendDiagLog')?.textContent || '';
        if (logText) {
            navigator.clipboard.writeText(logText);
            showToast(t('copiedToast'), 'success');
        }
    });

    // OneKey Hardware Wallet setup & sync controls
    document.getElementById('btnConnectOneKey')?.addEventListener('click', handleConnectOneKey);
    document.getElementById('btnRetryOneKey')?.addEventListener('click', handleConnectOneKey);
    document.getElementById('btnSaveOneKeyWallet')?.addEventListener('click', handleSaveOneKeyWallet);
    document.getElementById('btnLinkOneKeyPassphrase')?.addEventListener('click', handleLinkOneKeyPassphrase);
    document.getElementById('btnSettingsSyncOneKeyPassphrase')?.addEventListener('click', () => {
        if (state.isLedger) {
            handleLinkLedgerPassphrase();
        } else {
            handleLinkOneKeyPassphrase();
        }
    });
    document.getElementById('onekeyExperimentalSignCheck')?.addEventListener('change', updateSendModalFields);
    document.getElementById('btnCopyOneKeyLog')?.addEventListener('click', () => {
        const logText = document.getElementById('onekeyDiagLog')?.textContent || '';
        if (logText) {
            navigator.clipboard.writeText(logText);
            showToast(t('copiedToast'), 'success');
        }
    });
    document.getElementById('btnCopyOneKeySendLog')?.addEventListener('click', () => {
        const logText = document.getElementById('onekeySendDiagLog')?.textContent || '';
        if (logText) {
            navigator.clipboard.writeText(logText);
            showToast(t('copiedToast'), 'success');
        }
    });
    initOneKeyModals();

    // Execute setup
    document.getElementById('btnExecuteSetup').addEventListener('click', handleSetup);

    // Refresh balances, QUAI market price & tx
    document.getElementById('btnRefreshBalances').addEventListener('click', () => {
        fetchBalances();
        fetchQuaiPrice(true);
    });
    document.getElementById('hudQuaiPricePill')?.addEventListener('click', () => fetchQuaiPrice(true));
    document.getElementById('heroQuaiPricePill')?.addEventListener('click', () => fetchQuaiPrice(true));
    document.getElementById('btnRefreshTx').addEventListener('click', fetchTransactions);

    // Copy buttons
    document.querySelectorAll('.copy-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-target');
            const text = document.getElementById(targetId).textContent;
            navigator.clipboard.writeText(text);
            showToast(t('copiedToast'), 'success');
        });
    });

    // QR Code triggers
    document.querySelectorAll('.qr-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const addrType = btn.getAttribute('data-address');
            const addr = addrType === 'main' ? state.mainAddress : state.derivedAddress;
            if (!addr) {
                showToast(currentLang === 'pt' ? 'Endereço com Passphrase ainda não vinculado.' : 'Passphrase address not linked yet.', 'warning');
                return;
            }
            const title = addrType === 'main' ? t('mainWalletBadge') : t('derivedWalletBadge');
            openQrModal(addr, title);
        });
    });

    document.getElementById('btnCopyFromQr').addEventListener('click', () => {
        const text = document.getElementById('qrAddressDisplay').textContent;
        navigator.clipboard.writeText(text);
        showToast(t('copiedToast'), 'success');
    });

    // Lock button
    document.getElementById('btnLock').addEventListener('click', handleLock);

    // Settings button
    document.getElementById('btnSettings').addEventListener('click', () => {
        document.getElementById('settingsModal').classList.remove('hidden');
    });

    // Modal close buttons
    document.querySelectorAll('.modal-close-btn, .modal-cancel-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const overlay = e.target.closest('.modal-overlay');
            if (overlay) overlay.classList.add('hidden');
        });
    });

    // Tx Target Switcher (Main vs Derived)
    document.getElementById('txTargetMainBtn').addEventListener('click', () => {
        state.currentTxTarget = 'main';
        document.getElementById('txTargetMainBtn').classList.add('active');
        document.getElementById('txTargetDerivedBtn').classList.remove('active');
        document.getElementById('txSourceIndicator').textContent = t('mainWalletBadge');
        fetchTransactions();
    });

    document.getElementById('txTargetDerivedBtn').addEventListener('click', () => {
        state.currentTxTarget = 'derived';
        document.getElementById('txTargetDerivedBtn').classList.add('active');
        document.getElementById('txTargetMainBtn').classList.remove('active');
        document.getElementById('txSourceIndicator').textContent = t('derivedWalletBadge');
        fetchTransactions();
    });

    document.getElementById('txTypeFilter').addEventListener('change', fetchTransactions);

    // Send Modal
    document.getElementById('btnOpenSendModal').addEventListener('click', () => openSendModal('main'));
    document.getElementById('btnQuickTransfer').addEventListener('click', () => {
        openSendModal('main');
        document.getElementById('sendDestInput').value = state.derivedAddress || '';
    });

    document.querySelectorAll('.send-from-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const source = btn.getAttribute('data-source');
            openSendModal(source);
        });
    });

    document.querySelector('.send-to-derived-btn').addEventListener('click', () => {
        openSendModal('main');
        document.getElementById('sendDestInput').value = state.derivedAddress || '';
    });

    document.getElementById('btnSetDerivedAsDest').addEventListener('click', () => {
        document.getElementById('sendDestInput').value = state.derivedAddress || '';
        scheduleFeeEstimate();
    });

    document.getElementById('btnMaxAmount').addEventListener('click', handleMaxAmountClick);

    document.getElementById('sendSourceSelect').addEventListener('change', () => {
        updateSendModalFields();
        fetchFeeEstimate();
    });

    document.getElementById('sendDestInput').addEventListener('input', scheduleFeeEstimate);

    document.getElementById('sendForm').addEventListener('submit', handleSendTransaction);

    // Unlock Modal
    document.getElementById('walletStatusBadge').addEventListener('click', () => {
        if (state.isHardware) return;
        if (!state.isUnlocked) {
            document.getElementById('unlockModal').classList.remove('hidden');
        }
    });
    document.getElementById('btnExecuteUnlock').addEventListener('click', handleUnlock);

    // Seed Saved confirmation
    document.getElementById('btnConfirmSeedSaved').addEventListener('click', () => {
        document.getElementById('seedBackupModal').classList.add('hidden');
    });

    document.getElementById('btnCopyGeneratedSeed').addEventListener('click', () => {
        if (state.generatedSeed) {
            navigator.clipboard.writeText(state.generatedSeed);
            showToast(t('copiedToast'), 'success');
        }
    });

    // Reveal Seed in Settings
    document.getElementById('btnRevealSeed').addEventListener('click', handleRevealSeed);

    // Reset wallet
    document.getElementById('btnResetWallet').addEventListener('click', handleResetWallet);
}

// ============================================================
// SETUP HANDLER
// ============================================================
async function handleSetup() {
    const isCreate = document.querySelector('.tab-btn.active').getAttribute('data-tab') === 'createTab';
    const wordCount = document.querySelector('input[name="wordCount"]:checked').value;
    const restoreSeed = document.getElementById('restoreSeedInput').value.trim();
    const bip39Passphrase = document.getElementById('setupBip39Input').value;
    const password = document.getElementById('setupPasswordInput').value;
    const confirmPassword = document.getElementById('setupPasswordConfirmInput').value;

    if (!password) {
        showToast(t('errorFillAllFields'), 'error');
        return;
    }
    if (password.length < 6) {
        showToast(t('errorPasswordTooShort'), 'error');
        return;
    }
    if (password !== confirmPassword) {
        showToast(t('errorPasswordsMismatch'), 'error');
        return;
    }

    if (!isCreate && (!restoreSeed || restoreSeed.split(/\s+/).length < 12)) {
        showToast(t('errorInvalidSeed'), 'error');
        return;
    }

    const payload = {
        action: isCreate ? 'create' : 'restore',
        wordCount: parseInt(wordCount, 10),
        seedPhrase: isCreate ? undefined : restoreSeed,
        bip39Passphrase,
        password
    };

    const btn = document.getElementById('btnExecuteSetup');
    btn.disabled = true;
    btn.textContent = t('btnConfiguring');

    try {
        const res = await fetch('/api/setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.configured = true;
        state.isUnlocked = true;
        state.mainAddress = data.mainAddress;
        state.derivedAddress = data.derivedAddress;

        renderView();
        updateDashboardData();
        fetchBalances();

        if (isCreate && data.seedPhrase) {
            state.generatedSeed = data.seedPhrase;
            showSeedBackupModal(data.seedPhrase);
        } else {
            showToast(t('walletRestoredToast'), 'success');
        }

    } catch (err) {
        showToast(t('errorSetup') + err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<span class="btn-text" data-i18n="btnFinishSetup">${t('btnFinishSetup')}</span>`;
    }
}

function showSeedBackupModal(seedPhrase) {
    const words = seedPhrase.split(' ');
    const container = document.getElementById('seedWordsContainer');
    container.innerHTML = words.map((w, i) => `
        <div class="seed-word-item">
            <span class="seed-word-num">${i + 1}.</span>
            <span class="seed-word-text">${w}</span>
        </div>
    `).join('');
    document.getElementById('seedBackupModal').classList.remove('hidden');
}

// ============================================================
// UNLOCK & LOCK HANDLERS
// ============================================================
async function handleLock() {
    try {
        await fetch('/api/lock', { method: 'POST' });
        state.isUnlocked = false;
        updateStatusBadge();
        showToast(t('walletLockedToast'), 'info');
    } catch (err) {
        showToast(t('errorLocking') + err.message, 'error');
    }
}

async function handleUnlock() {
    const password = document.getElementById('unlockPasswordInput').value;
    const bip39 = document.getElementById('unlockBip39Input').value;

    if (!password) {
        showToast(t('errorFillAllFields'), 'error');
        return;
    }

    try {
        const res = await fetch('/api/unlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password, bip39Passphrase: bip39 || undefined })
        });
        const data = await res.json();
        if (data.configured === false) {
            handleWalletNotConfigured();
            throw new Error(data.error || 'Wallet not configured');
        }
        if (data.error) throw new Error(data.error);

        state.isUnlocked = true;
        updateStatusBadge();
        document.getElementById('unlockModal').classList.add('hidden');
        document.getElementById('unlockPasswordInput').value = '';
        showToast(t('walletUnlockedToast'), 'success');
    } catch (err) {
        showToast(t('errorUnlocking') + err.message, 'error');
    }
}

// ============================================================
// SEND TRANSACTION
// ============================================================
function openSendModal(source = 'main') {
    document.getElementById('sendSourceSelect').value = source;
    if (state.isHardware || state.isVault) {
        const savedTransport = localStorage.getItem('quai_onekey_transport') || 'webusb';
        const radio = document.querySelector(`input[name="onekeySendTransport"][value="${savedTransport}"]`);
        if (radio) radio.checked = true;
        const vaultRadio = document.querySelector(`input[name="vaultSendTransport"][value="${savedTransport}"]`);
        if (vaultRadio) vaultRadio.checked = true;
        document.getElementById('onekeySendLiveBanner')?.classList.add('hidden');
        document.getElementById('onekeySendErrorBox')?.classList.add('hidden');
        document.getElementById('vaultSendLiveBanner')?.classList.add('hidden');
        document.getElementById('vaultSendErrorBox')?.classList.add('hidden');
        document.getElementById('ledgerSendLiveBanner')?.classList.add('hidden');
        document.getElementById('ledgerSendErrorBox')?.classList.add('hidden');
    }
    updateSendModalFields();
    document.getElementById('sendModal').classList.remove('hidden');
    fetchFeeEstimate();
}

function scheduleFeeEstimate() {
    if (feeEstimateDebounceTimer) clearTimeout(feeEstimateDebounceTimer);
    feeEstimateDebounceTimer = setTimeout(fetchFeeEstimate, 350);
}

async function fetchFeeEstimate() {
    const feeValEl = document.getElementById('estimatedFeeVal');
    const maxValEl = document.getElementById('maxSendableVal');
    if (feeValEl) feeValEl.textContent = '...';
    if (maxValEl) maxValEl.textContent = '...';

    try {
        const source = document.getElementById('sendSourceSelect').value;
        const toAddress = document.getElementById('sendDestInput').value.trim();
        const amount = document.getElementById('sendAmountInput').value.trim();

        const res = await fetch('/api/estimate-fee', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source, toAddress: toAddress || undefined, amount: amount || undefined })
        });
        const data = await res.json();
        if (data.configured === false) {
            handleWalletNotConfigured();
            return null;
        }
        if (data.error) throw new Error(data.error);

        state.feeEstimate = data;
        if (feeValEl) feeValEl.textContent = `~${formatQuaiDisplay(data.estimatedFeeQuai, 6)}`;
        if (maxValEl) maxValEl.textContent = formatQuaiDisplay(data.maxSendableQuai, 6);
        document.getElementById('sourceBalanceVal').textContent = formatQuaiDisplay(data.balanceQuai, 4);
        return data;
    } catch (err) {
        state.feeEstimate = null;
        if (feeValEl) feeValEl.textContent = '-';
        if (maxValEl) maxValEl.textContent = '-';
        return null;
    }
}

async function handleMaxAmountClick() {
    const btn = document.getElementById('btnMaxAmount');
    const origText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '...';
    try {
        const estimate = await fetchFeeEstimate();
        if (estimate && estimate.maxSendableQuai !== undefined) {
            document.getElementById('sendAmountInput').value = estimate.maxSendableQuai;
            if (parseFloat(estimate.maxSendableQuai) <= 0) {
                showToast(
                    currentLang === 'pt'
                        ? 'Saldo insuficiente para cobrir a taxa de rede (gas).'
                        : 'Insufficient balance to cover the network gas fee.',
                    'warning'
                );
            }
        }
    } finally {
        btn.disabled = false;
        btn.textContent = origText;
    }
}

function updateSendModalFields() {
    const sourceSelect = document.getElementById('sendSourceSelect');
    const source = sourceSelect.value;
    const balance = source === 'main' ? state.mainBalance : state.derivedBalance;
    document.getElementById('sourceBalanceVal').textContent = balance;

    const bip39Group = document.getElementById('sendBip39Group');
    const passwordGroup = document.getElementById('sendPasswordGroup');
    const onekeyNotice = document.getElementById('onekeySendNotice');
    const vaultPanel = document.getElementById('vaultSendPanel');
    const ledgerPanel = document.getElementById('ledgerSendPanel');
    const submitBtn = document.getElementById('btnConfirmSend');

    // Disable main / derived option if that wallet is not linked
    const mainOpt = sourceSelect.querySelector('option[value="main"]');
    const derivedOpt = sourceSelect.querySelector('option[value="derived"]');
    if (mainOpt) {
        mainOpt.disabled = !state.mainAddress;
        if (source === 'main' && !state.mainAddress && state.derivedAddress) {
            sourceSelect.value = 'derived';
        }
    }
    if (derivedOpt) {
        derivedOpt.disabled = !state.derivedAddress;
        if (source === 'derived' && !state.derivedAddress && state.mainAddress) {
            sourceSelect.value = 'main';
        }
    }

    if (state.isLedger) {
        bip39Group.classList.add('hidden');
        passwordGroup.classList.add('hidden');
        onekeyNotice?.classList.add('hidden');
        vaultPanel?.classList.add('hidden');
        ledgerPanel?.classList.remove('hidden');

        const hw = state.hardware || {};
        const pathEl = document.getElementById('ledgerSendPathText');
        if (pathEl) {
            pathEl.textContent = sourceSelect.value === 'derived'
                ? (hw.derivedDerivationPath || "m/44'/994'/0'/0/0")
                : (hw.mainDerivationPath || "m/44'/994'/0'/0/0");
        }
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<span class="btn-text">${t('ledgerBtnSignAndSend')}</span>`;
        }
        return;
    }

    ledgerPanel?.classList.add('hidden');

    if (state.isHardware) {
        bip39Group.classList.add('hidden');
        passwordGroup.classList.add('hidden');
        vaultPanel?.classList.add('hidden');
        onekeyNotice?.classList.remove('hidden');

        const hw = state.hardware || {};
        const pathEl = document.getElementById('onekeySendPathText');
        if (pathEl) {
            pathEl.textContent = sourceSelect.value === 'derived'
                ? (hw.derivedDerivationPath || "m/44'/994'/0'/0/0")
                : (hw.mainDerivationPath || "m/44'/994'/0'/0/0");
        }

        const expCheck = document.getElementById('onekeyExperimentalSignCheck');
        const allowExp = Boolean(expCheck && expCheck.checked);
        if (submitBtn) {
            submitBtn.disabled = !allowExp;
            submitBtn.innerHTML = `<span class="btn-text">${allowExp ? t('onekeyBtnSignExperimental') : t('onekeyBtnAwaitFirmware')}</span>`;
        }
        return;
    }

    onekeyNotice?.classList.add('hidden');

    // OneKey Smart Contract Vault mode: sending FROM Vault ('derived') uses OneKey EIP-191 + Relayer
    if (state.isVault && sourceSelect.value === 'derived') {
        bip39Group.classList.add('hidden');
        vaultPanel?.classList.remove('hidden');
        if (!state.isUnlocked) {
            passwordGroup.classList.remove('hidden');
        } else {
            passwordGroup.classList.add('hidden');
        }
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = `<span class="btn-text">${t('vaultBtnSignAndSend')}</span>`;
        }
        return;
    }

    vaultPanel?.classList.add('hidden');
    if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `<span class="btn-text" data-i18n="btnBroadcast">${t('btnBroadcast')}</span>`;
    }

    // If source is derived and not cached in session (software wallet only)
    if (!state.isVault && sourceSelect.value === 'derived' && !state.hasBip39InSession) {
        bip39Group.classList.remove('hidden');
    } else {
        bip39Group.classList.add('hidden');
    }

    // If wallet is locked, ask password
    if (!state.isUnlocked) {
        passwordGroup.classList.remove('hidden');
    } else {
        passwordGroup.classList.add('hidden');
    }
}

async function handleSendTransaction(e) {
    e.preventDefault();
    const source = document.getElementById('sendSourceSelect').value;
    const toAddress = document.getElementById('sendDestInput').value.trim();
    const amount = document.getElementById('sendAmountInput').value.trim();
    const password = document.getElementById('sendPasswordInput').value;
    const bip39Passphrase = document.getElementById('sendBip39Input').value;

    if (!toAddress || !amount) {
        showToast(t('errorFillAllFields'), 'error');
        return;
    }

    // Native Ledger Hardware Wallet Protobuf signing pipeline
    if (state.isLedger) {
        await handleLedgerNativeSend({ source, toAddress, amount });
        return;
    }

    // Hardware Wallet (OneKey Classic 1S watch-only) experimental signing pipeline
    if (state.isHardware) {
        await handleOneKeyExperimentalSend({ source, toAddress, amount });
        return;
    }

    // OneKey Smart Contract Vault withdrawal (signed on OneKey Classic 1S EIP-191 + relayed by Main)
    if (state.isVault && source === 'derived') {
        await handleVaultSignedTransfer({ toAddress, amount, password });
        return;
    }

    const confirmMsg = `${currentLang === 'pt' ? 'Confirmar envio de' : 'Confirm send of'} ${amount} QUAI ${currentLang === 'pt' ? 'para' : 'to'} ${toAddress}?`;
    if (!confirm(confirmMsg)) return;

    const btn = document.getElementById('btnConfirmSend');
    btn.disabled = true;
    btn.innerHTML = `<span class="pulse-dot"></span> ${t('btnBroadcasting')}`;
    showToast(t('sendBroadcastToast'), 'info');

    try {
        const res = await fetch('/api/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                source,
                toAddress,
                amount,
                password: password || undefined,
                bip39Passphrase: bip39Passphrase || undefined
            })
        });
        const data = await res.json();
        if (data.configured === false) {
            handleWalletNotConfigured();
            throw new Error(data.error || 'Wallet not configured');
        }
        if (data.error) throw new Error(data.error);

        const txLink = data.explorerUrl
            ? { href: data.explorerUrl, label: 'QuaiScan ↗' }
            : null;

        if (data.pending) {
            showToast(data.message || `${t('txSentPending')} ${data.hash.substring(0, 10)}...`, 'warning', txLink);
        } else {
            showToast(`${t('sendSuccessToast')} ${data.blockNumber}! Hash: ${data.hash.substring(0, 10)}...`, 'success', txLink);
        }
        document.getElementById('sendModal').classList.add('hidden');
        document.getElementById('sendDestInput').value = '';
        document.getElementById('sendAmountInput').value = '';

        // Refresh balance and txs
        setTimeout(() => {
            fetchBalances();
            fetchTransactions();
        }, 1500);

    } catch (err) {
        showToast(t('errorSending') + err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = `<span class="btn-text" data-i18n="btnBroadcast">${t('btnBroadcast')}</span>`;
    }
}

// ============================================================
// SETTINGS & REVEAL SEED
// ============================================================
async function handleRevealSeed() {
    const password = document.getElementById('revealPasswordInput').value;
    if (!password) {
        showToast(t('errorFillAllFields'), 'error');
        return;
    }

    try {
        const res = await fetch('/api/reveal-seed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.configured === false) {
            handleWalletNotConfigured();
            throw new Error(data.error || 'Wallet not configured');
        }
        if (data.error) throw new Error(data.error);

        const area = document.getElementById('revealedSeedArea');
        document.getElementById('revealedSeedText').textContent = data.seedPhrase;
        area.classList.remove('hidden');
        showToast(t('seedDecryptedToast'), 'success');
    } catch (err) {
        showToast(t('errorPrefix') + err.message, 'error');
    }
}

async function handleResetWallet() {
    if (state.isHardware) {
        if (!confirm(state.isLedger ? t('ledgerConfirmResetMsg') : t('onekeyConfirmResetMsg'))) return;
        try {
            const res = await fetch('/api/reset-wallet', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);

            showToast(t('walletDeletedToast'), 'info');
            document.getElementById('settingsModal').classList.add('hidden');
            handleWalletNotConfigured();
        } catch (err) {
            showToast(t('errorDeleting') + err.message, 'error');
        }
        return;
    }

    if (!confirm(t('confirmResetMsg'))) return;

    const password = prompt(currentLang === 'pt' ? 'Digite a senha da carteira para confirmar a exclusão:' : 'Enter wallet password to confirm deletion:');
    if (!password) return;

    try {
        const res = await fetch('/api/reset-wallet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        showToast(t('walletDeletedToast'), 'info');
        document.getElementById('settingsModal').classList.add('hidden');
        handleWalletNotConfigured();
    } catch (err) {
        showToast(t('errorDeleting') + err.message, 'error');
    }
}

// ============================================================
// ONEKEY HARDWARE WALLET (CLASSIC 1S) INTERACTIVE FLOW
// ============================================================
let onekeyPinState = {
    value: '',
    resolve: null,
    reject: null
};

let onekeyPassState = {
    resolve: null,
    reject: null
};

function initOneKeyModals() {
    const pinModal = document.getElementById('onekeyPinModal');
    const pinDots = document.getElementById('onekeyPinDots');

    function renderPinDots() {
        if (pinDots) {
            pinDots.textContent = '•'.repeat(onekeyPinState.value.length);
        }
    }

    function appendPinDigit(digit) {
        if (onekeyPinState.value.length >= 50) return;
        onekeyPinState.value += String(digit);
        renderPinDots();
    }

    function closePinModal(cancelled = false) {
        pinModal?.classList.add('hidden');
        const resolve = onekeyPinState.resolve;
        const reject = onekeyPinState.reject;
        const val = onekeyPinState.value;
        onekeyPinState = { value: '', resolve: null, reject: null };
        renderPinDots();
        if (cancelled && reject) {
            reject(new Error(currentLang === 'pt' ? 'Digitação do PIN cancelada.' : 'PIN entry cancelled.'));
        } else if (!cancelled && resolve) {
            resolve(val);
        }
    }

    document.querySelectorAll('#onekeyPinGrid .pin-key-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            appendPinDigit(btn.getAttribute('data-pin-pos'));
        });
    });

    document.getElementById('btnOneKeyPinBackspace')?.addEventListener('click', () => {
        onekeyPinState.value = onekeyPinState.value.slice(0, -1);
        renderPinDots();
    });

    document.getElementById('btnOneKeyPinClear')?.addEventListener('click', () => {
        onekeyPinState.value = '';
        renderPinDots();
    });

    document.getElementById('btnOneKeyPinCancel')?.addEventListener('click', () => closePinModal(true));
    document.getElementById('btnOneKeyPinClose')?.addEventListener('click', () => closePinModal(true));
    document.getElementById('btnOneKeyPinConfirm')?.addEventListener('click', () => {
        if (!onekeyPinState.value) {
            showToast(currentLang === 'pt' ? 'Digite o PIN olhando a tela da OneKey.' : 'Enter your PIN using the OneKey screen layout.', 'warning');
            return;
        }
        closePinModal(false);
    });

    // Keyboard support for Blind PIN Matrix modal (0-9, Backspace, Enter, Escape)
    window.addEventListener('keydown', (e) => {
        if (!pinModal || pinModal.classList.contains('hidden')) return;
        if (e.key >= '0' && e.key <= '9') {
            e.preventDefault();
            appendPinDigit(e.key);
        } else if (e.key === 'Backspace') {
            e.preventDefault();
            onekeyPinState.value = onekeyPinState.value.slice(0, -1);
            renderPinDots();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (onekeyPinState.value) closePinModal(false);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            closePinModal(true);
        }
    });

    // Passphrase Modal Controls
    const passModal = document.getElementById('onekeyPassphraseModal');
    const passInput = document.getElementById('onekeyWebPassphraseInput');

    function closePassModal(result, cancelled = false) {
        passModal?.classList.add('hidden');
        const resolve = onekeyPassState.resolve;
        const reject = onekeyPassState.reject;
        if (passInput) {
            passInput.value = '';
            passInput.type = 'password';
        }
        onekeyPassState = { resolve: null, reject: null };
        if (cancelled && reject) {
            reject(new Error(currentLang === 'pt' ? 'Passphrase cancelada pelo usuário.' : 'Passphrase entry cancelled.'));
        } else if (!cancelled && resolve) {
            resolve(result);
        }
    }

    document.getElementById('btnToggleOneKeyPassVis')?.addEventListener('click', () => {
        if (!passInput) return;
        passInput.type = passInput.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('btnOneKeyPassClose')?.addEventListener('click', () => closePassModal(null, true));
    document.getElementById('btnOneKeyPassSkip')?.addEventListener('click', () => closePassModal(null, false));
    document.getElementById('btnOneKeyPassConfirm')?.addEventListener('click', () => {
        const val = passInput ? passInput.value : '';
        if (!val) {
            showToast(
                currentLang === 'pt'
                    ? 'Digite a Passphrase (25ª palavra) ou clique em "Pular (Só Principal)".'
                    : 'Enter your Passphrase (25th word) or click "Skip (Main Only)".',
                'warning'
            );
            return;
        }
        closePassModal(val, false);
    });

    passInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            document.getElementById('btnOneKeyPassConfirm')?.click();
        }
    });
}

function promptOneKeyPinMatrix() {
    return new Promise((resolve, reject) => {
        onekeyPinState = { value: '', resolve, reject };
        const dots = document.getElementById('onekeyPinDots');
        if (dots) dots.textContent = '';
        document.getElementById('onekeyPinModal')?.classList.remove('hidden');
    });
}

function promptOneKeyWebPassphrase({ allowSkip = true } = {}) {
    return new Promise((resolve, reject) => {
        onekeyPassState = { resolve, reject };
        const skipBtn = document.getElementById('btnOneKeyPassSkip');
        if (skipBtn) skipBtn.classList.toggle('hidden', !allowSkip);
        const input = document.getElementById('onekeyWebPassphraseInput');
        if (input) {
            input.value = '';
            input.type = 'password';
        }
        document.getElementById('onekeyPassphraseModal')?.classList.remove('hidden');
        setTimeout(() => input?.focus(), 60);
    });
}

function setOneKeyStep(activeStep) {
    document.querySelectorAll('#onekeyStepTracker .onekey-step').forEach(el => {
        const step = parseInt(el.getAttribute('data-step'), 10);
        el.classList.remove('active', 'done');
        if (step < activeStep) el.classList.add('done');
        else if (step === activeStep) el.classList.add('active');
    });
}

function setOneKeyLiveBanner(message, visible = true) {
    const banner = document.getElementById('onekeyLiveBanner');
    const text = document.getElementById('onekeyLiveBannerText');
    if (!banner || !text) return;
    if (!visible) {
        banner.classList.add('hidden');
        return;
    }
    text.textContent = message;
    banner.classList.remove('hidden');
}

function clearOneKeyDiagLog() {
    const logEl = document.getElementById('onekeyDiagLog');
    const wrapEl = document.getElementById('onekeyDiagWrapper');
    if (logEl) logEl.textContent = '';
    wrapEl?.classList.remove('hidden');
}

function appendOneKeyDiagLog(msg) {
    const ts = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    const line = `[${ts}] ${msg}`;
    console.log('[OneKey]', line);
    const logEl = document.getElementById('onekeyDiagLog');
    const wrapEl = document.getElementById('onekeyDiagWrapper');
    if (wrapEl) wrapEl.classList.remove('hidden');
    if (logEl) {
        logEl.textContent += (logEl.textContent ? '\n' : '') + line;
        logEl.scrollTop = logEl.scrollHeight;
    }
}

function setOneKeyError(message) {
    const box = document.getElementById('onekeyErrorBox');
    const text = document.getElementById('onekeyErrorText');
    if (!box || !text) return;
    if (!message) {
        box.classList.add('hidden');
        text.textContent = '';
        return;
    }
    text.textContent = message;
    box.classList.remove('hidden');
}

function getPreferredOneKeyTransport() {
    const radio = document.querySelector('input[name="onekeyTransport"]:checked');
    if (radio && radio.value) {
        localStorage.setItem('quai_onekey_transport', radio.value);
        return radio.value;
    }
    return localStorage.getItem('quai_onekey_transport') || 'webusb';
}

async function createOneKeySessionFromUi(transportMode = null, onLog = appendOneKeyDiagLog) {
    const OneKey = window.OneKeyProtocol;
    if (!OneKey) {
        throw new Error('OneKey protocol module not loaded.');
    }

    const selectedMode = transportMode || getPreferredOneKeyTransport();
    localStorage.setItem('quai_onekey_transport', selectedMode);

    let transport;
    if (selectedMode === 'ble') {
        if (!OneKey.WebBluetoothTransport.isSupported()) {
            throw new Error(
                currentLang === 'pt'
                    ? 'Web Bluetooth não suportado neste navegador. Use Google Chrome ou Microsoft Edge em localhost com o Bluetooth ativado.'
                    : 'Web Bluetooth is not supported in this browser. Use Google Chrome or Microsoft Edge on localhost with Bluetooth enabled.'
            );
        }
        onLog('Abrindo seletor Bluetooth (BLE) do navegador...');
        transport = await OneKey.WebBluetoothTransport.requestDevice({ onLog });
    } else if (selectedMode === 'bridge') {
        transport = new OneKey.BridgeTransport({ baseUrl: '/api/onekey/bridge-proxy', onLog });
    } else {
        if (!OneKey.WebUsbTransport.isSupported()) {
            throw new Error(
                currentLang === 'pt'
                    ? 'WebUSB não suportado neste navegador. Use Chrome, Edge ou Brave em localhost, ou selecione "Bluetooth (BLE)".'
                    : 'WebUSB is not supported in this browser. Use Chrome, Edge, or Brave on localhost, or select "Bluetooth (BLE)".'
            );
        }
        onLog('Abrindo seletor USB (WebUSB) do navegador...');
        transport = await OneKey.WebUsbTransport.requestDevice({ onLog });
    }

    const session = new OneKey.OneKeySession(transport);
    await session.open();
    return session;
}

async function handleConnectOneKey() {
    const btn = document.getElementById('btnConnectOneKey');
    const previewCard = document.getElementById('onekeyPreviewCard');
    const includePassphrase = Boolean(document.getElementById('onekeyIncludePassphrase')?.checked);
    const mode = getPreferredOneKeyTransport();

    state.onekeyPendingSetup = null;
    previewCard?.classList.add('hidden');
    setOneKeyError('');
    clearOneKeyDiagLog();
    setOneKeyStep(1);
    setOneKeyLiveBanner(
        mode === 'ble'
            ? (currentLang === 'pt'
                ? 'Selecione sua OneKey Classic 1S na janela Bluetooth do navegador (se pedir pareamento, confirme na 1S e no Windows)...'
                : 'Select your OneKey Classic 1S in the browser Bluetooth picker (if pairing is prompted, confirm on 1S and OS)...')
            : (currentLang === 'pt'
                ? 'Selecione sua OneKey Classic 1S na janela USB do navegador...'
                : 'Select your OneKey Classic 1S in the browser USB picker...'),
        true
    );

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="pulse-dot"></span> ${t('btnConnectingOneKey')}`;
    }

    let session = null;
    try {
        session = await createOneKeySessionFromUi(mode, appendOneKeyDiagLog);

        const hwResult = await session.fetchMainAndPassphraseAccountKeys({
            includePassphrase,
            callbacks: {
                onStep: (step, features) => {
                    if (step === 'initializing') {
                        setOneKeyStep(1);
                        appendOneKeyDiagLog('Enviando Initialize para OneKey Classic 1S...');
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? 'Comunicando com a OneKey Classic 1S (Initialize)...'
                                : 'Communicating with OneKey Classic 1S (Initialize)...'
                        );
                    } else if (step === 'main_wallet') {
                        setOneKeyStep(2);
                        if (features) {
                            appendOneKeyDiagLog(`Dispositivo pronto: ${features.label} (${features.model}) FW v${features.firmwareVersion} | PIN=${features.pinProtection} | Passphrase=${features.passphraseProtection}`);
                        }
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? 'Obtendo endereço Principal (sem Passphrase)... Digite o PIN se solicitado e confirme na OneKey 1S.'
                                : 'Fetching Main wallet (no Passphrase)... Enter your PIN if prompted and confirm on OneKey 1S.'
                        );
                    } else if (step === 'passphrase_wallet') {
                        setOneKeyStep(3);
                        appendOneKeyDiagLog('Carteira Principal obtida! Solicitando Passphrase (25ª palavra) na Web...');
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? 'Digite sua Passphrase (25ª palavra) na Web e depois confirme diretamente na tela da OneKey Classic 1S.'
                                : 'Type your Passphrase (25th word) on the Web, then confirm directly on your OneKey Classic 1S screen.'
                        );
                    } else if (step === 'passphrase_retry_clear_session') {
                        appendOneKeyDiagLog('Firmware manteve sessão anterior em cache; executando ClearSession para aplicar Passphrase...');
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? 'Reiniciando sessão da OneKey para aplicar a Passphrase (digite o PIN novamente se solicitado e confirme na 1S)...'
                                : 'Resetting OneKey session to apply Passphrase (re-enter PIN if prompted and confirm on 1S)...'
                        );
                    }
                },
                onPinRequest: async () => {
                    appendOneKeyDiagLog('OneKey solicitou PIN (PinMatrixRequest).');
                    setOneKeyLiveBanner(
                        currentLang === 'pt'
                            ? '🔐 Digite o PIN da OneKey Classic 1S na matriz abaixo (olhando a tela da carteira).'
                            : '🔐 Enter your OneKey Classic 1S PIN on the matrix below (matching the device screen).'
                    );
                    return await promptOneKeyPinMatrix();
                },
                onWebPassphrasePrompt: async () => {
                    return await promptOneKeyWebPassphrase({ allowSkip: true });
                },
                onPassphraseSent: ({ isEmpty, phase }) => {
                    appendOneKeyDiagLog(`PassphraseAck enviado (fase=${phase}, vazia=${isEmpty}). Aguardando confirmação na OneKey...`);
                    if (phase === 'passphrase' && !isEmpty) {
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? '📟 Passphrase enviada! Agora CONFIRME a Passphrase nos botões físicos da sua OneKey Classic 1S!'
                                : '📟 Passphrase sent! Now CONFIRM the Passphrase using the physical buttons on your OneKey Classic 1S!'
                        );
                    } else if (isEmpty) {
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? '📟 Se a OneKey Classic 1S pedir confirmação para acessar a Carteira Principal (sem passphrase), confirme nos botões físicos.'
                                : '📟 If OneKey Classic 1S asks to confirm accessing the Standard/Main wallet, confirm on the physical buttons.'
                        );
                    }
                },
                onButtonRequest: ({ code, phase }) => {
                    appendOneKeyDiagLog(`ButtonRequest (code=${code}, fase=${phase}) — aguardando confirmação física na OneKey 1S.`);
                    if (phase === 'passphrase') {
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? '👀 Olhe sua OneKey Classic 1S e CONFIRME a Passphrase nos botões físicos!'
                                : '👀 Look at your OneKey Classic 1S and CONFIRM the Passphrase on the physical buttons!'
                        );
                    } else {
                        setOneKeyLiveBanner(
                            currentLang === 'pt'
                                ? '👀 Ação pendente na carteira física: confirme (ou digite o PIN) na tela da sua OneKey Classic 1S.'
                                : '👀 Action required on hardware wallet: confirm (or enter PIN) on your OneKey Classic 1S screen.'
                        );
                    }
                }
            }
        });

        // Derive exact Quai Cyprus-1 addresses server-side from OneKey public keys
        appendOneKeyDiagLog('Chaves públicas obtidas da OneKey! Derivando endereços Quai Cyprus-1...');
        setOneKeyLiveBanner(
            currentLang === 'pt'
                ? 'Derivando endereços Quai Cyprus-1 (BIP-44 m/44\'/994\'/0\')...'
                : 'Deriving Quai Cyprus-1 addresses (BIP-44 m/44\'/994\'/0\')...'
        );

        const derivePayload = {
            main: {
                publicKey: hwResult.mainKey.publicKeyHex,
                chainCode: hwResult.mainKey.chainCodeHex,
                xpub: hwResult.mainKey.xpub || ''
            },
            derived: hwResult.derivedKey ? {
                publicKey: hwResult.derivedKey.publicKeyHex,
                chainCode: hwResult.derivedKey.chainCodeHex,
                xpub: hwResult.derivedKey.xpub || ''
            } : null
        };

        const res = await fetch('/api/onekey/derive', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(derivePayload)
        });
        const derivedData = await res.json();
        if (derivedData.error) throw new Error(derivedData.error);

        appendOneKeyDiagLog(`Sucesso! Main=${derivedData.main.address} (${derivedData.main.path})${derivedData.derived ? ` | Passphrase=${derivedData.derived.address} (${derivedData.derived.path})` : ''}`);

        state.onekeyPendingSetup = {
            ...derivePayload,
            resolvedMain: derivedData.main,
            resolvedDerived: derivedData.derived,
            device: {
                vendor: hwResult.features.vendor || 'OneKey',
                model: hwResult.features.model || 'Classic 1S',
                label: hwResult.features.label || 'OneKey Classic 1S',
                deviceId: hwResult.features.deviceId || '',
                firmwareVersion: hwResult.features.firmwareVersion || ''
            },
            passphraseSkippedReason: hwResult.passphraseSkippedReason
        };

        // Populate Preview Card
        document.getElementById('onekeyPreviewDevice').textContent =
            `${state.onekeyPendingSetup.device.label} (${state.onekeyPendingSetup.device.model})`;
        document.getElementById('onekeyPreviewFw').textContent =
            `FW v${state.onekeyPendingSetup.device.firmwareVersion || '?'}`;
        document.getElementById('onekeyPreviewMainAddr').textContent = derivedData.main.address;
        document.getElementById('onekeyPreviewMainPath').textContent = derivedData.main.path;

        const derivedRow = document.getElementById('onekeyPreviewDerivedRow');
        const skippedNote = document.getElementById('onekeyPreviewSkippedNote');
        if (derivedData.derived) {
            derivedRow?.classList.remove('hidden');
            skippedNote?.classList.add('hidden');
            document.getElementById('onekeyPreviewDerivedAddr').textContent = derivedData.derived.address;
            document.getElementById('onekeyPreviewDerivedPath').textContent = derivedData.derived.path;
        } else {
            derivedRow?.classList.add('hidden');
            if (skippedNote) {
                skippedNote.classList.remove('hidden');
                if (hwResult.passphraseSkippedReason === 'passphrase_disabled_on_device') {
                    skippedNote.textContent = currentLang === 'pt'
                        ? 'ℹ️ O recurso de Passphrase está desativado nas configurações da sua OneKey Classic 1S. Apenas a carteira Principal foi restaurada.'
                        : 'ℹ️ Passphrase protection is disabled on your OneKey Classic 1S. Only the Main wallet was restored.';
                } else {
                    skippedNote.textContent = currentLang === 'pt'
                        ? 'ℹ️ Carteira com Passphrase (25ª palavra) pulada. Você poderá vinculá-la depois no painel.'
                        : 'ℹ️ Passphrase (25th word) wallet skipped. You can link it later from the dashboard.';
                }
            }
        }

        setOneKeyStep(4);
        setOneKeyLiveBanner('', false);
        previewCard?.classList.remove('hidden');
        showToast(t('onekeyConnectedToast'), 'success');
    } catch (err) {
        const errMsg = err && err.message ? err.message : String(err);
        appendOneKeyDiagLog(`ERRO: ${errMsg}`);
        setOneKeyLiveBanner('', false);
        setOneKeyError(errMsg);
        showToast(t('errorPrefix') + errMsg, 'error');
    } finally {
        if (session) {
            try { await session.close(); } catch (_) {}
        }
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<span class="btn-text" data-i18n="btnConnectOneKey">${t('btnConnectOneKey')}</span>`;
        }
    }
}

async function handleSaveOneKeyWallet() {
    if (!state.onekeyPendingSetup) return;
    const btn = document.getElementById('btnSaveOneKeyWallet');
    if (btn) btn.disabled = true;

    try {
        const res = await fetch('/api/onekey/setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                main: state.onekeyPendingSetup.main,
                derived: state.onekeyPendingSetup.derived,
                device: state.onekeyPendingSetup.device
            })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.configured = true;
        state.walletType = 'onekey';
        state.isHardware = true;
        state.hardware = data.hardware;
        state.isUnlocked = false;
        state.mainAddress = data.mainAddress;
        state.derivedAddress = data.derivedAddress;
        state.hasDerivedWallet = Boolean(data.derivedAddress);
        state.cipherAlgo = 'hardware-onekey';
        state.onekeyPendingSetup = null;

        renderView();
        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();
        fetchTransactions();
        showToast(t('onekeySavedToast'), 'success');
    } catch (err) {
        showToast(t('errorSetup') + err.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleLinkOneKeyPassphrase() {
    let session = null;
    try {
        showToast(
            currentLang === 'pt'
                ? 'Conecte sua OneKey Classic 1S para ler o endereço com Passphrase (25ª palavra)...'
                : 'Connect your OneKey Classic 1S to read the Passphrase (25th word) address...',
            'info'
        );
        session = await createOneKeySessionFromUi(getPreferredOneKeyTransport());
        const features = await session.initialize();

        if (!features.passphraseProtection) {
            throw new Error(
                currentLang === 'pt'
                    ? 'A proteção por Passphrase está desativada na sua OneKey Classic 1S. Ative Passphrase nas configurações da OneKey primeiro.'
                    : 'Passphrase protection is disabled on your OneKey Classic 1S. Enable Passphrase in OneKey settings first.'
            );
        }

        const typedPassphrase = await promptOneKeyWebPassphrase({ allowSkip: false });
        if (!typedPassphrase) return;

        // Clear session to ensure fresh passphrase entry (handles PIN first if cleared)
        await session.clearSession();
        await session.initialize();

        const derivedKey = await session.getQuaiAccountPublicKey({
            callbacks: {
                onPinRequest: async () => await promptOneKeyPinMatrix(),
                onPassphraseRequest: async () => ({ passphrase: typedPassphrase, onDevice: false }),
                onPassphraseSent: () => {
                    showToast(
                        currentLang === 'pt'
                            ? '📟 Confirme a Passphrase diretamente na tela física da sua OneKey Classic 1S!'
                            : '📟 Confirm the Passphrase directly on your OneKey Classic 1S physical screen!',
                        'info'
                    );
                },
                onButtonRequest: () => {
                    showToast(
                        currentLang === 'pt'
                            ? '👀 Pressione Confirmar na sua OneKey Classic 1S.'
                            : '👀 Press Confirm on your OneKey Classic 1S.',
                        'info'
                    );
                }
            }
        });

        const res = await fetch('/api/onekey/update-derived', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                derived: {
                    publicKey: derivedKey.publicKeyHex,
                    chainCode: derivedKey.chainCodeHex,
                    xpub: derivedKey.xpub || ''
                }
            })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.derivedAddress = data.derivedAddress;
        state.hasDerivedWallet = Boolean(data.derivedAddress);
        state.hardware = data.hardware;

        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();
        showToast(t('onekeyDerivedUpdatedToast'), 'success');
    } catch (err) {
        showToast(t('errorPrefix') + (err.message || String(err)), 'error');
    } finally {
        if (session) {
            try { await session.close(); } catch (_) {}
        }
    }
}

async function handleOneKeyExperimentalSend({ source, toAddress, amount }) {
    const expCheck = document.getElementById('onekeyExperimentalSignCheck');
    if (!expCheck || !expCheck.checked) {
        showToast(t('onekeySignWarnDesc'), 'warning');
        return;
    }

    const selectedMode =
        document.querySelector('input[name="onekeySendTransport"]:checked')?.value ||
        getPreferredOneKeyTransport();
    localStorage.setItem('quai_onekey_transport', selectedMode);

    const liveBanner = document.getElementById('onekeySendLiveBanner');
    const liveText = document.getElementById('onekeySendLiveBannerText');
    const errBox = document.getElementById('onekeySendErrorBox');
    const errText = document.getElementById('onekeySendErrorText');
    const diagWrap = document.getElementById('onekeySendDiagWrapper');
    const diagLog = document.getElementById('onekeySendDiagLog');

    const setSendBanner = (msg, visible = true) => {
        if (!liveBanner || !liveText) return;
        if (!visible) {
            liveBanner.classList.add('hidden');
            return;
        }
        liveText.textContent = msg;
        liveBanner.classList.remove('hidden');
    };
    const setSendError = (msg) => {
        if (!errBox || !errText) return;
        if (!msg) {
            errBox.classList.add('hidden');
            errText.textContent = '';
            return;
        }
        errText.textContent = msg;
        errBox.classList.remove('hidden');
    };
    const appendSendLog = (msg) => {
        const ts = new Date().toLocaleTimeString('pt-BR', { hour12: false });
        const line = `[${ts}] ${msg}`;
        console.log('[OneKey Send]', line);
        if (diagWrap) diagWrap.classList.remove('hidden');
        if (diagLog) {
            diagLog.textContent += (diagLog.textContent ? '\n' : '') + line;
            diagLog.scrollTop = diagLog.scrollHeight;
        }
    };

    if (diagLog) diagLog.textContent = '';
    setSendError('');
    setSendBanner(
        selectedMode === 'ble'
            ? (currentLang === 'pt'
                ? 'Selecione sua OneKey Classic 1S na janela Bluetooth do navegador...'
                : 'Select your OneKey Classic 1S in the browser Bluetooth picker...')
            : (currentLang === 'pt'
                ? 'Selecione sua OneKey Classic 1S na janela USB do navegador...'
                : 'Select your OneKey Classic 1S in the browser USB picker...'),
        true
    );

    const btn = document.getElementById('btnConfirmSend');
    btn.disabled = true;
    btn.innerHTML = `<span class="pulse-dot"></span> ${t('btnConnectingOneKey')}`;

    let session = null;
    try {
        // CRITICAL: Open WebUSB / Web Bluetooth picker IMMEDIATELY while user click gesture is active!
        appendSendLog(`Iniciando conexão (${selectedMode}) para assinatura experimental Chain ID 9...`);
        session = await createOneKeySessionFromUi(selectedMode, appendSendLog);

        setSendBanner(
            currentLang === 'pt'
                ? 'Preparando transação Quai Cyprus-1 (nonce, gas, Chain ID 9)...'
                : 'Preparing Quai Cyprus-1 transaction (nonce, gas, Chain ID 9)...',
            true
        );
        const prepRes = await fetch('/api/onekey/prepare-tx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source, toAddress, amount })
        });
        const prepData = await prepRes.json();
        if (prepData.error) throw new Error(prepData.error);

        appendSendLog(
            `Tx preparada: path=${prepData.tx.derivationPath} nonce=${prepData.tx.nonce} ` +
            `gasPrice=${prepData.tx.gasPriceWei} gasLimit=${prepData.tx.gasLimit} ` +
            `to=${prepData.tx.to} value=${prepData.tx.amountQuai} QUAI chainId=${prepData.tx.chainId}`
        );

        setSendBanner(
            currentLang === 'pt'
                ? `Enviando EthereumSignTx (Chain ID 9) para a OneKey Classic 1S... Olhe o visor da carteira (pode aparecer como TUBQ).`
                : `Sending EthereumSignTx (Chain ID 9) to OneKey Classic 1S... Check the device screen (may display as TUBQ).`,
            true
        );

        const sig = await session.signQuaiTransaction({
            derivationPath: prepData.tx.derivationPath,
            nonce: BigInt(prepData.tx.nonce),
            gasPrice: BigInt(prepData.tx.gasPriceWei),
            gasLimit: BigInt(prepData.tx.gasLimit),
            to: prepData.tx.to,
            value: BigInt(prepData.tx.valueWei),
            chainId: prepData.tx.chainId,
            isHiddenWallet: prepData.tx.isHiddenWallet,
            callbacks: {
                onPinRequest: async () => {
                    appendSendLog('OneKey solicitou PIN (PinMatrixRequest).');
                    setSendBanner(
                        currentLang === 'pt'
                            ? '🔐 Digite o PIN da OneKey Classic 1S na matriz.'
                            : '🔐 Enter your OneKey Classic 1S PIN on the matrix.'
                    );
                    return await promptOneKeyPinMatrix();
                },
                onWebPassphrasePrompt: async () => {
                    appendSendLog('Solicitando Passphrase (25ª palavra) na Web...');
                    setSendBanner(
                        currentLang === 'pt'
                            ? '🔑 Digite a Passphrase na Web e confirme na tela da OneKey Classic 1S.'
                            : '🔑 Type your Passphrase on the Web and confirm on your OneKey Classic 1S screen.'
                    );
                    return await promptOneKeyWebPassphrase({ allowSkip: false });
                },
                onPassphraseSent: ({ isEmpty }) => {
                    appendSendLog(`PassphraseAck enviado (vazia=${isEmpty}).`);
                    if (!isEmpty) {
                        setSendBanner(
                            currentLang === 'pt'
                                ? '📟 Confirme a Passphrase nos botões físicos da sua OneKey Classic 1S!'
                                : '📟 Confirm the Passphrase using the physical buttons on your OneKey Classic 1S!'
                        );
                    }
                },
                onButtonRequest: ({ code }) => {
                    appendSendLog(`ButtonRequest recebido (code=${code}) — tela de confirmação aberta na OneKey Classic 1S!`);
                    setSendBanner(
                        currentLang === 'pt'
                            ? `👀 Olhe o visor da sua OneKey Classic 1S! Confira endereço (${prepData.tx.to.slice(0, 10)}...) e valor (${prepData.tx.amountQuai}) e confirme/cancele nos botões.`
                            : `👀 Look at your OneKey Classic 1S screen! Review address (${prepData.tx.to.slice(0, 10)}...) and amount (${prepData.tx.amountQuai}) and confirm/cancel on the device.`
                    );
                }
            }
        });

        appendSendLog(`Assinatura recebida! v=${sig.v} r=${sig.r} s=${sig.s}`);
        setSendBanner('', false);
        showToast(
            currentLang === 'pt'
                ? `Assinatura recebida da OneKey (v=${sig.v}). Aguardando suporte oficial Quai RLP no firmware da OneKey para broadcast seguro.`
                : `Signature received from OneKey (v=${sig.v}). Awaiting official Quai RLP firmware support from OneKey for safe broadcast.`,
            'warning'
        );
    } catch (err) {
        const rawErr = err && err.message ? err.message : String(err);
        let displayErr = rawErr;
        if (/forbidden key path/i.test(rawErr)) {
            displayErr = currentLang === 'pt'
                ? `${rawErr} — O firmware atual da OneKey Classic 1S bloqueia o caminho BIP-44 da Quai (coin type 994') no EthereumSignTx por política de segurança (safety checks), além de mapear o Chain ID 9 como TUBQ. É necessário aguardar a atualização oficial de firmware da OneKey para a Quai Network.`
                : `${rawErr} — Current OneKey Classic 1S firmware blocks Quai's BIP-44 derivation path (coin type 994') in EthereumSignTx via safety checks, in addition to mapping Chain ID 9 as TUBQ. An official OneKey firmware update for Quai Network is required.`;
        }
        appendSendLog(`ERRO: ${rawErr}`);
        setSendBanner('', false);
        setSendError(displayErr);
        showToast(t('errorSending') + displayErr, 'error');
    } finally {
        if (session) {
            try { await session.close(); } catch (_) {}
        }
        updateSendModalFields();
    }
}

// ONEKEY SMART CONTRACT VAULT (EIP-191 + RELAYER) HANDLERS
// ============================================================
async function handleReadVaultOwner() {
    const btn = document.getElementById('btnReadVaultOwner');
    const banner = document.getElementById('vaultOwnerLiveBanner');
    const bannerText = document.getElementById('vaultOwnerLiveBannerText');
    const errBox = document.getElementById('vaultOwnerErrorBox');
    const errText = document.getElementById('vaultOwnerErrorText');
    const detectedBox = document.getElementById('vaultOwnerDetectedBox');

    const mode = document.querySelector('input[name="vaultOneKeyTransport"]:checked')?.value || 'webusb';
    const usePassphrase = Boolean(document.getElementById('vaultUsePassphraseCheck')?.checked);
    localStorage.setItem('quai_onekey_transport', mode);

    const setBanner = (msg, show = true) => {
        if (!banner || !bannerText) return;
        if (!show) { banner.classList.add('hidden'); return; }
        bannerText.textContent = msg;
        banner.classList.remove('hidden');
    };
    const setErr = (msg) => {
        if (!errBox || !errText) return;
        if (!msg) { errBox.classList.add('hidden'); errText.textContent = ''; return; }
        errText.textContent = msg;
        errBox.classList.remove('hidden');
    };

    state.vaultPendingOwner = null;
    detectedBox?.classList.add('hidden');
    setErr('');
    setBanner(
        mode === 'ble'
            ? (currentLang === 'pt' ? 'Selecione sua OneKey Classic 1S no Bluetooth...' : 'Select your OneKey Classic 1S in Bluetooth picker...')
            : (currentLang === 'pt' ? 'Selecione sua OneKey Classic 1S no USB...' : 'Select your OneKey Classic 1S in USB picker...'),
        true
    );

    if (btn) btn.disabled = true;
    let session = null;
    try {
        session = await createOneKeySessionFromUi(mode, (m) => console.log('[Vault Owner]', m));
        const res = await session.getEthereumOwnerAddress({
            isHiddenWallet: usePassphrase,
            showDisplay: true,
            callbacks: {
                onPinRequest: async () => {
                    setBanner(currentLang === 'pt' ? '🔐 Digite o PIN da OneKey Classic 1S na matriz.' : '🔐 Enter your OneKey Classic 1S PIN on the matrix.');
                    return await promptOneKeyPinMatrix();
                },
                onWebPassphrasePrompt: async () => {
                    setBanner(currentLang === 'pt' ? '🔑 Digite a Passphrase na Web e confirme na tela da OneKey Classic 1S.' : '🔑 Type your Passphrase on the Web and confirm on your OneKey Classic 1S.');
                    return await promptOneKeyWebPassphrase({ allowSkip: false });
                },
                onPassphraseSent: ({ isEmpty }) => {
                    if (!isEmpty) {
                        setBanner(currentLang === 'pt' ? '📟 Confirme a Passphrase nos botões físicos da sua OneKey Classic 1S!' : '📟 Confirm the Passphrase on your OneKey Classic 1S physical buttons!');
                    }
                },
                onButtonRequest: () => {
                    setBanner(currentLang === 'pt' ? '👀 Confira e confirme o endereço Ethereum (m/44\'/60\'/0\'/0/0) no visor da sua OneKey Classic 1S!' : '👀 Verify and confirm the Ethereum owner address (m/44\'/60\'/0\'/0/0) on your OneKey Classic 1S!');
                }
            }
        });

        state.vaultPendingOwner = {
            address: res.address,
            path: res.path,
            usePassphrase,
            device: {
                vendor: res.features.vendor || 'OneKey',
                model: res.features.model || 'Classic 1S',
                label: res.features.label || 'OneKey Classic 1S',
                deviceId: res.features.deviceId || '',
                firmwareVersion: res.features.firmwareVersion || ''
            }
        };

        document.getElementById('vaultOwnerAddressDisplay').textContent = res.address;
        document.getElementById('vaultOwnerMetaDisplay').textContent =
            `${state.vaultPendingOwner.device.label} (${state.vaultPendingOwner.device.model}) • FW v${state.vaultPendingOwner.device.firmwareVersion || '?'} • ${usePassphrase ? (currentLang === 'pt' ? 'Com Passphrase (25ª)' : 'With Passphrase (25th)') : (currentLang === 'pt' ? 'Carteira Principal' : 'Standard Wallet')}`;
        detectedBox?.classList.remove('hidden');
        setBanner('', false);
        showToast(currentLang === 'pt' ? 'Endereço Dono OneKey lido com sucesso!' : 'OneKey owner address read successfully!', 'success');
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setBanner('', false);
        setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    } finally {
        if (session) {
            try { await session.close(); } catch (_) {}
        }
        if (btn) btn.disabled = false;
    }
}

async function handleVaultSetup() {
    if (!state.vaultPendingOwner || !state.vaultPendingOwner.address) {
        showToast(
            currentLang === 'pt'
                ? 'Primeiro clique em "Ler Endereço Dono na OneKey Classic 1S".'
                : 'First click "Read Owner Address from OneKey Classic 1S".',
            'warning'
        );
        return;
    }

    const setupAction = document.querySelector('input[name="vaultSetupAction"]:checked')?.value || 'create_vault';
    const existingVaultAddress = setupAction === 'restore_vault'
        ? (document.getElementById('vaultExistingAddressInput')?.value || '').trim()
        : '';

    if (setupAction === 'restore_vault' && !existingVaultAddress) {
        showToast(
            currentLang === 'pt'
                ? 'Cole o endereço 0x00... do contrato Cofre existente.'
                : 'Paste the 0x00... address of your existing Vault contract.',
            'error'
        );
        return;
    }

    const relayerMode = document.querySelector('input[name="vaultRelayerMode"]:checked')?.value || 'create';
    const relayerSeed = (document.getElementById('vaultRelayerSeedInput')?.value || '').trim();
    const password = document.getElementById('vaultPasswordInput')?.value || '';
    const confirmPassword = document.getElementById('vaultPasswordConfirmInput')?.value || '';

    if (!password || password.length < 6) {
        showToast(t('errorPasswordTooShort'), 'error');
        return;
    }
    if (password !== confirmPassword) {
        showToast(t('errorPasswordsMismatch'), 'error');
        return;
    }
    if (relayerMode === 'restore' && (!relayerSeed || relayerSeed.split(/\s+/).length < 12)) {
        showToast(t('errorInvalidSeed'), 'error');
        return;
    }

    const btn = document.getElementById('btnExecuteVaultSetup');
    if (btn) {
        btn.disabled = true;
        btn.textContent = t('btnConfiguring');
    }

    try {
        const res = await fetch('/api/vault/setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                relayerAction: relayerMode,
                wordCount: 12,
                relayerSeedPhrase: relayerMode === 'restore' ? relayerSeed : undefined,
                password,
                vaultOwnerEth: state.vaultPendingOwner.address,
                vaultOwnerPath: state.vaultPendingOwner.path,
                vaultUsePassphrase: state.vaultPendingOwner.usePassphrase,
                existingVaultAddress: existingVaultAddress || undefined,
                device: state.vaultPendingOwner.device
            })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.configured = true;
        state.walletType = 'onekey-vault';
        state.isHardware = false;
        state.isVault = true;
        state.hardware = data.hardware;
        state.isUnlocked = true;
        state.mainAddress = data.mainAddress;
        state.derivedAddress = data.derivedAddress;
        state.hasDerivedWallet = Boolean(data.derivedAddress);
        state.cipherAlgo = 'aes-256-gcm';
        state.vaultPendingOwner = null;

        renderView();
        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();
        fetchTransactions();

        if (relayerMode === 'create' && data.seedPhrase) {
            state.generatedSeed = data.seedPhrase;
            showSeedBackupModal(data.seedPhrase);
        } else {
            showToast(t('vaultSetupSuccessToast'), 'success');
        }
    } catch (err) {
        showToast(t('errorSetup') + err.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = `<span class="btn-text" data-i18n="btnFinishVaultSetup">${t('btnFinishVaultSetup')}</span>`;
        }
    }
}

async function handleDeployVault() {
    let password;
    if (!state.isUnlocked) {
        password = prompt(
            currentLang === 'pt'
                ? 'Digite a senha da Carteira Relayer (gás) para implantar o Cofre OneKey na Quai Cyprus-1:'
                : 'Enter your Relayer (gas) wallet password to deploy the OneKey Vault on Quai Cyprus-1:'
        );
        if (!password) return;
    }

    const btn = document.getElementById('btnDeployVault');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<span class="pulse-dot"></span> ${currentLang === 'pt' ? 'Implantando Cofre na Cyprus-1...' : 'Deploying Vault on Cyprus-1...'}`;
    }

    try {
        showToast(
            currentLang === 'pt'
                ? 'Fazendo deploy do contrato QuaiOneKeyVault na Cyprus-1 (aguarde mineração do bloco)...'
                : 'Deploying QuaiOneKeyVault contract on Cyprus-1 (awaiting block confirmation)...',
            'info'
        );
        const res = await fetch('/api/vault/deploy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: password || undefined })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.derivedAddress = data.vaultAddress;
        state.hasDerivedWallet = true;
        state.hardware = data.hardware;
        state.isUnlocked = true;

        updateStatusBadge();
        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();

        const txLink = data.explorerUrl ? { href: data.explorerUrl, label: 'QuaiScan ↗' } : null;
        showToast(`${t('vaultDeployedToast')} (${data.vaultAddress.slice(0, 10)}...)`, 'success', txLink);
    } catch (err) {
        showToast(t('errorPrefix') + err.message, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
}

async function handleAttachVault() {
    const input = document.getElementById('vaultAttachAddressInput');
    const vaultAddress = (input?.value || '').trim();
    if (!vaultAddress) {
        showToast(currentLang === 'pt' ? 'Informe o endereço 0x00... do contrato Cofre.' : 'Enter the 0x00... Vault contract address.', 'warning');
        return;
    }

    const btn = document.getElementById('btnAttachVault');
    if (btn) btn.disabled = true;
    try {
        const res = await fetch('/api/vault/attach', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vaultAddress })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.derivedAddress = data.vaultAddress;
        state.hasDerivedWallet = true;
        state.hardware = data.hardware;
        if (input) input.value = '';

        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();
        showToast(t('vaultAttachedToast'), 'success');
    } catch (err) {
        showToast(t('errorPrefix') + err.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleVaultSignedTransfer({ toAddress, amount, password }) {
    const selectedMode =
        document.querySelector('input[name="vaultSendTransport"]:checked')?.value ||
        getPreferredOneKeyTransport();
    localStorage.setItem('quai_onekey_transport', selectedMode);

    if (!state.isUnlocked && !password) {
        showToast(
            currentLang === 'pt'
                ? 'Digite a senha da Carteira Relayer (para pagar o gás da transação).'
                : 'Enter your Relayer wallet password (to pay transaction gas).',
            'error'
        );
        return;
    }

    const liveBanner = document.getElementById('vaultSendLiveBanner');
    const liveText = document.getElementById('vaultSendLiveBannerText');
    const errBox = document.getElementById('vaultSendErrorBox');
    const errText = document.getElementById('vaultSendErrorText');
    const diagWrap = document.getElementById('vaultSendDiagWrapper');
    const diagLog = document.getElementById('vaultSendDiagLog');

    const setBanner = (msg, show = true) => {
        if (!liveBanner || !liveText) return;
        if (!show) { liveBanner.classList.add('hidden'); return; }
        liveText.textContent = msg;
        liveBanner.classList.remove('hidden');
    };
    const setErr = (msg) => {
        if (!errBox || !errText) return;
        if (!msg) { errBox.classList.add('hidden'); errText.textContent = ''; return; }
        errText.textContent = msg;
        errBox.classList.remove('hidden');
    };
    const appendLog = (msg) => {
        const ts = new Date().toLocaleTimeString('pt-BR', { hour12: false });
        const line = `[${ts}] ${msg}`;
        console.log('[Vault Send]', line);
        if (diagWrap) diagWrap.classList.remove('hidden');
        if (diagLog) {
            diagLog.textContent += (diagLog.textContent ? '\n' : '') + line;
            diagLog.scrollTop = diagLog.scrollHeight;
        }
    };

    if (diagLog) diagLog.textContent = '';
    setErr('');
    setBanner(
        selectedMode === 'ble'
            ? (currentLang === 'pt' ? 'Selecione sua OneKey Classic 1S no Bluetooth...' : 'Select your OneKey Classic 1S in Bluetooth picker...')
            : (currentLang === 'pt' ? 'Selecione sua OneKey Classic 1S no USB...' : 'Select your OneKey Classic 1S in USB picker...'),
        true
    );

    const btn = document.getElementById('btnConfirmSend');
    btn.disabled = true;
    btn.innerHTML = `<span class="pulse-dot"></span> ${t('btnConnectingOneKey')}`;

    let session = null;
    try {
        // CRITICAL: Open WebUSB/BLE picker IMMEDIATELY while user click gesture is active!
        appendLog(`Conectando OneKey Classic 1S (${selectedMode}) para assinar saque do Cofre...`);
        session = await createOneKeySessionFromUi(selectedMode, appendLog);

        setBanner(currentLang === 'pt' ? 'Consultando nonce do Cofre na Quai Cyprus-1...' : 'Fetching Vault nonce from Quai Cyprus-1...');
        const prepRes = await fetch('/api/vault/prepare-transfer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ toAddress, amount })
        });
        const prepData = await prepRes.json();
        if (prepData.error) throw new Error(prepData.error);

        const tr = prepData.transfer;
        appendLog(`Autorização preparada: Vault=${tr.vaultAddress} Nonce=${tr.nonce} To=${tr.toAddress} Amount=${tr.amountQuai} QUAI (${tr.amountWei} wei)`);

        setBanner(
            currentLang === 'pt'
                ? 'Enviando mensagem legível EIP-191 para sua OneKey Classic 1S... Confira endereço e valor no visor!'
                : 'Sending clear-text EIP-191 message to your OneKey Classic 1S... Verify destination and amount on screen!'
        );

        const sig = await session.signEthereumPersonalMessage({
            path: tr.ownerPath,
            message: tr.message,
            isHiddenWallet: tr.usePassphrase,
            callbacks: {
                onPinRequest: async () => {
                    appendLog('OneKey solicitou PIN (PinMatrixRequest).');
                    setBanner(currentLang === 'pt' ? '🔐 Digite o PIN da OneKey Classic 1S na matriz.' : '🔐 Enter your OneKey Classic 1S PIN on the matrix.');
                    return await promptOneKeyPinMatrix();
                },
                onWebPassphrasePrompt: async () => {
                    appendLog('Solicitando Passphrase (25ª palavra) na Web...');
                    setBanner(currentLang === 'pt' ? '🔑 Digite a Passphrase na Web e confirme na tela da OneKey Classic 1S.' : '🔑 Type your Passphrase on the Web and confirm on your OneKey Classic 1S.');
                    return await promptOneKeyWebPassphrase({ allowSkip: false });
                },
                onPassphraseSent: ({ isEmpty }) => {
                    if (!isEmpty) {
                        appendLog('Passphrase enviada — aguardando confirmação física na OneKey 1S.');
                        setBanner(currentLang === 'pt' ? '📟 Confirme a Passphrase nos botões físicos da OneKey Classic 1S!' : '📟 Confirm the Passphrase on your OneKey Classic 1S physical buttons!');
                    }
                },
                onButtonRequest: ({ code }) => {
                    appendLog(`ButtonRequest (code=${code}) — mensagem exibida no visor da OneKey Classic 1S!`);
                    setBanner(
                        currentLang === 'pt'
                            ? `👀 Olhe o visor da OneKey Classic 1S! Confira To: ${tr.toAddress.slice(0, 10)}... e Wei: ${tr.amountWei} e aperte Confirmar!`
                            : `👀 Look at your OneKey Classic 1S! Verify To: ${tr.toAddress.slice(0, 10)}... and Wei: ${tr.amountWei} and press Confirm!`
                    );
                }
            }
        });

        appendLog(`Assinatura EIP-191 recebida da OneKey! Signer=${sig.address} v=${sig.v}`);
        setBanner(
            currentLang === 'pt'
                ? '✅ Assinado na OneKey! Transmitindo transação via Carteira Relayer na Quai Cyprus-1...'
                : '✅ Signed on OneKey! Relaying transaction via Relayer Wallet on Quai Cyprus-1...'
        );

        const execRes = await fetch('/api/vault/execute-transfer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                toAddress: tr.toAddress,
                amountWei: tr.amountWei,
                nonce: tr.nonce,
                deadline: tr.deadline,
                v: sig.v,
                r: sig.r,
                s: sig.s,
                signatureHex: sig.signatureHex,
                password: password || undefined
            })
        });
        const execData = await execRes.json();
        if (execData.error) throw new Error(execData.error);

        appendLog(`Transação transmitida! Hash=${execData.hash}`);
        setBanner('', false);

        const txLink = execData.explorerUrl ? { href: execData.explorerUrl, label: 'QuaiScan ↗' } : null;
        if (execData.pending) {
            showToast(execData.message || `${t('txSentPending')} ${execData.hash.slice(0, 10)}...`, 'warning', txLink);
        } else {
            showToast(`${t('sendSuccessToast')} ${execData.blockNumber}! Hash: ${execData.hash.slice(0, 10)}...`, 'success', txLink);
        }

        document.getElementById('sendModal').classList.add('hidden');
        document.getElementById('sendDestInput').value = '';
        document.getElementById('sendAmountInput').value = '';
        setTimeout(() => {
            fetchBalances();
            fetchTransactions();
        }, 1500);
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        appendLog(`ERRO: ${msg}`);
        setBanner('', false);
        setErr(msg);
        showToast(t('errorSending') + msg, 'error');
    } finally {
        if (session) {
            try { await session.close(); } catch (_) {}
        }
        updateSendModalFields();
    }
}

// ============================================================
// LEDGER HARDWARE WALLET (WebHID + JS SCP + NATIVE QUAI PROTOBUF)
// ============================================================
let activeLedgerSession = null;
let activeLedgerDeviceInfo = null;
let activeLedgerScpReady = false;

function getLedgerUiHelpers(prefix = 'ledger') {
    const liveBanner = document.getElementById(`${prefix}LiveBanner`);
    const liveText = document.getElementById(`${prefix}LiveBannerText`);
    const errBox = document.getElementById(`${prefix}ErrorBox`);
    const errText = document.getElementById(`${prefix}ErrorText`);
    const diagWrap = document.getElementById(`${prefix}DiagWrapper`);
    const diagLog = document.getElementById(`${prefix}DiagLog`);

    return {
        setBanner(msg, show = true) {
            if (!liveBanner || !liveText) return;
            if (!show) { liveBanner.classList.add('hidden'); return; }
            liveText.textContent = msg;
            liveBanner.classList.remove('hidden');
        },
        setErr(msg) {
            if (!errBox || !errText) return;
            if (!msg) { errBox.classList.add('hidden'); errText.textContent = ''; return; }
            errText.textContent = msg;
            errBox.classList.remove('hidden');
        },
        clearLog() {
            if (diagLog) diagLog.textContent = '';
        },
        appendLog(msg) {
            const ts = new Date().toLocaleTimeString('pt-BR', { hour12: false });
            const line = `[${ts}] ${msg}`;
            console.log(`[Ledger:${prefix}]`, line);
            if (diagWrap) diagWrap.classList.remove('hidden');
            if (diagLog) {
                diagLog.textContent += (diagLog.textContent ? '\n' : '') + line;
                diagLog.scrollTop = diagLog.scrollHeight;
            }
        }
    };
}

function renderLedgerAppsList(apps) {
    const wrap = document.getElementById('ledgerAppsListWrap');
    const installBtn = document.getElementById('btnLedgerInstallQuai');
    const installQiBtn = document.getElementById('btnLedgerInstallQuaiQi');
    if (!wrap) return;

    const hasQuai = apps.some(a => a.toLowerCase() === 'quai');
    const hasQuaiQi = apps.some(a => a.toLowerCase() === 'quai qi');
    wrap.classList.remove('hidden');
    wrap.innerHTML = '';

    if (apps.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'field-hint';
        empty.textContent = currentLang === 'pt' ? 'Nenhum app instalado encontrado.' : 'No installed apps found.';
        wrap.appendChild(empty);
    } else {
        for (const appName of apps) {
            const isQuai = appName.toLowerCase() === 'quai' || appName.toLowerCase() === 'quai qi';
            const pill = document.createElement('span');
            pill.className = `ledger-app-pill${isQuai ? ' is-quai' : ''}`;
            const label = document.createElement('span');
            label.textContent = isQuai ? `✅ ${appName}` : appName;
            pill.appendChild(label);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'ledger-app-del-btn';
            delBtn.title = currentLang === 'pt' ? `Remover ${appName}` : `Delete ${appName}`;
            delBtn.textContent = '✕';
            delBtn.addEventListener('click', () => handleLedgerDeleteApp(appName));
            pill.appendChild(delBtn);

            wrap.appendChild(pill);
        }
    }

    if (installBtn) {
        installBtn.classList.remove('hidden');
        installBtn.textContent = hasQuai
            ? (currentLang === 'pt' ? '🔄 Reinstalar / Atualizar App Quai' : '🔄 Reinstall / Update Quai App')
            : t('btnLedgerInstallQuai');
    }
    if (installQiBtn) {
        installQiBtn.classList.remove('hidden');
        installQiBtn.textContent = hasQuaiQi
            ? (currentLang === 'pt' ? '🔄 Reinstalar / Atualizar App Quai Qi' : '🔄 Reinstall / Update Quai Qi App')
            : t('btnLedgerInstallQuaiQi');
    }
}

async function handleDisconnectLedger() {
    if (activeLedgerSession) {
        try { await activeLedgerSession.disconnect(); } catch (_) {}
        activeLedgerSession = null;
    }
    activeLedgerDeviceInfo = null;
    activeLedgerScpReady = false;
    document.getElementById('btnDisconnectLedger')?.classList.add('hidden');
    document.getElementById('ledgerDeviceDetectedBox')?.classList.add('hidden');
    document.getElementById('ledgerScpBox')?.classList.add('hidden');
    document.getElementById('ledgerDeriveBox')?.classList.add('hidden');
    document.getElementById('ledgerAppsListWrap')?.classList.add('hidden');
    document.getElementById('btnLedgerInstallQuai')?.classList.add('hidden');
    document.getElementById('btnLedgerInstallQuaiQi')?.classList.add('hidden');
}

async function handleConnectLedger() {
    if (!window.LedgerProtocol) {
        showToast('LedgerProtocol não carregado.', 'error');
        return;
    }
    const ui = getLedgerUiHelpers('ledger');
    ui.clearLog();
    ui.setErr('');

    const btn = document.getElementById('btnConnectLedger');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) btn.disabled = true;

    try {
        if (activeLedgerSession) {
            try { await activeLedgerSession.disconnect(); } catch (_) {}
            activeLedgerSession = null;
            activeLedgerScpReady = false;
        }

        ui.setBanner(currentLang === 'pt' ? 'Selecione sua Ledger na janela WebHID do navegador...' : 'Select your Ledger in the browser WebHID picker...');
        ui.appendLog('Solicitando acesso WebHID (Vendor 0x2c97)...');
        const device = await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
        const transport = new window.LedgerProtocol.LedgerWebHIDTransport(device, ui.appendLog);
        const session = new window.LedgerProtocol.LedgerQuaiSession(transport, ui.appendLog);
        const info = await session.connect();

        activeLedgerSession = session;
        activeLedgerDeviceInfo = info;

        let currentApp = null;
        try {
            currentApp = await session.getCurrentApp();
            if (currentApp) {
                ui.appendLog(`App aberto atualmente: ${currentApp.name} v${currentApp.version}`);
            }
        } catch (appErr) {
            ui.appendLog(`getCurrentApp info: ${appErr.message}`);
        }

        const devBox = document.getElementById('ledgerDeviceDetectedBox');
        const devTitle = document.getElementById('ledgerDeviceTitle');
        const devMeta = document.getElementById('ledgerDeviceMeta');
        if (devBox) devBox.classList.remove('hidden');
        if (devTitle) devTitle.textContent = `✅ Ledger ${info.model} (${info.productName})`;
        if (devMeta) {
            const appStr = currentApp ? ` • App: ${currentApp.name} v${currentApp.version}` : ' • Dashboard';
            const sideStr = info.supportsSideload
                ? (currentLang === 'pt' ? ' • Instalador SCP compatível' : ' • SCP sideload supported')
                : (currentLang === 'pt' ? ' • Sideload SCP não suportado neste modelo' : ' • SCP sideload unsupported on this model');
            devMeta.textContent = `PID 0x${(info.productId || 0).toString(16)}${appStr}${sideStr}`;
        }

        document.getElementById('btnDisconnectLedger')?.classList.remove('hidden');
        document.getElementById('ledgerScpBox')?.classList.remove('hidden');
        document.getElementById('ledgerDeriveBox')?.classList.remove('hidden');

        if (!info.supportsSideload) {
            ui.setErr(
                currentLang === 'pt'
                    ? `Atenção: o modelo ${info.model} não aceita sideload do app Quai via SCP. Você só conseguirá derivar/assinar se o app Quai já estiver instalado.`
                    : `Warning: ${info.model} does not support Quai app sideloading via SCP. You can only derive/sign if the Quai app is already installed.`
            );
        }

        ui.setBanner('', false);
        showToast(t('ledgerConnectedToast'), 'success');
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    }
}

async function handleLedgerInitScp() {
    if (!activeLedgerSession || !activeLedgerDeviceInfo) {
        showToast(currentLang === 'pt' ? 'Conecte sua Ledger primeiro (Passo 1).' : 'Connect your Ledger first (Step 1).', 'warning');
        return;
    }
    const ui = getLedgerUiHelpers('ledger');
    ui.setErr('');

    const btn = document.getElementById('btnLedgerInitScp');
    if (btn) btn.disabled = true;

    try {
        ui.setBanner(
            currentLang === 'pt'
                ? '🔒 Abrindo Canal Seguro (SCP)... Olhe a tela da Ledger e confirme "Allow unsafe manager" nos dois botões!'
                : '🔒 Opening Secure Channel (SCP)... Look at your Ledger screen and confirm "Allow unsafe manager" on both buttons!'
        );
        const scpRes = await activeLedgerSession.initializeSCP();
        activeLedgerScpReady = true;
        ui.appendLog(`SCP v${scpRes.scpVersion} pronto (Target ID: 0x${scpRes.targetId.toString(16)}). Listando apps...`);

        ui.setBanner(currentLang === 'pt' ? 'Listando aplicativos instalados na Ledger...' : 'Listing installed apps on Ledger...');
        const apps = await activeLedgerSession.listInstalledApps();
        ui.appendLog(`Apps instalados (${apps.length}): ${apps.join(', ') || '(nenhum)'}`);
        renderLedgerAppsList(apps);

        ui.setBanner('', false);
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO SCP: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleLedgerDeleteApp(appName) {
    if (!activeLedgerSession || !activeLedgerScpReady) return;
    if (!confirm(currentLang === 'pt' ? `Remover o app "${appName}" da sua Ledger?` : `Remove "${appName}" app from your Ledger?`)) return;

    const ui = getLedgerUiHelpers('ledger');
    ui.setErr('');
    try {
        ui.setBanner(currentLang === 'pt' ? `Removendo "${appName}" — confirme na tela da Ledger...` : `Removing "${appName}" — confirm on Ledger screen...`);
        await activeLedgerSession.deleteApp(appName);
        ui.appendLog(`App "${appName}" removido com sucesso.`);
        const apps = await activeLedgerSession.listInstalledApps();
        renderLedgerAppsList(apps);
        ui.setBanner('', false);
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO ao remover ${appName}: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    }
}

async function handleLedgerInstallQuaiApp() {
    if (!activeLedgerSession || !activeLedgerScpReady || !activeLedgerDeviceInfo) {
        showToast(currentLang === 'pt' ? 'Abra o Canal Seguro (SCP) primeiro.' : 'Open Secure Channel (SCP) first.', 'warning');
        return;
    }
    if (!activeLedgerDeviceInfo.apduFile) {
        showToast(currentLang === 'pt' ? `Modelo ${activeLedgerDeviceInfo.model} não possui binário APDU de sideload.` : `No APDU sideload binary for ${activeLedgerDeviceInfo.model}.`, 'error');
        return;
    }

    const ui = getLedgerUiHelpers('ledger');
    ui.setErr('');
    const btn = document.getElementById('btnLedgerInstallQuai');
    const progWrap = document.getElementById('ledgerInstallProgressWrap');
    const progFill = document.getElementById('ledgerInstallProgressFill');
    const progText = document.getElementById('ledgerInstallProgressText');
    if (btn) btn.disabled = true;

    try {
        ui.setBanner(
            currentLang === 'pt'
                ? `Baixando binário ${activeLedgerDeviceInfo.apduFile} e instalando app Quai... Confirme "Install app Quai" na tela da Ledger!`
                : `Loading ${activeLedgerDeviceInfo.apduFile} and installing Quai app... Confirm "Install app Quai" on Ledger screen!`
        );
        const resp = await fetch(activeLedgerDeviceInfo.apduFile, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status} ao carregar ${activeLedgerDeviceInfo.apduFile}`);
        const apduText = await resp.text();

        progWrap?.classList.remove('hidden');
        await activeLedgerSession.installQuaiAppFromApduText(apduText, (current, total) => {
            const pct = Math.min(100, Math.round((current / total) * 100));
            if (progFill) progFill.style.width = `${pct}%`;
            if (progText) progText.textContent = `${pct}% (${current}/${total} APDUs)`;
        });

        const apps = await activeLedgerSession.listInstalledApps();
        renderLedgerAppsList(apps);
        ui.setBanner('', false);
        showToast(t('ledgerAppInstalledToast'), 'success');
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO Instalação: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleLedgerInstallQuaiQiApp() {
    if (!activeLedgerSession || !activeLedgerScpReady || !activeLedgerDeviceInfo) {
        showToast(currentLang === 'pt' ? 'Abra o Canal Seguro (SCP) primeiro.' : 'Open Secure Channel (SCP) first.', 'warning');
        return;
    }
    if (!activeLedgerDeviceInfo.qiApduFile) {
        showToast(currentLang === 'pt' ? `Modelo ${activeLedgerDeviceInfo.model} não possui binário APDU para Quai Qi.` : `No Quai Qi APDU sideload binary for ${activeLedgerDeviceInfo.model}.`, 'error');
        return;
    }

    const ui = getLedgerUiHelpers('ledger');
    ui.setErr('');
    const btn = document.getElementById('btnLedgerInstallQuaiQi');
    const progWrap = document.getElementById('ledgerInstallProgressWrap');
    const progFill = document.getElementById('ledgerInstallProgressFill');
    const progText = document.getElementById('ledgerInstallProgressText');
    if (btn) btn.disabled = true;

    try {
        ui.setBanner(
            currentLang === 'pt'
                ? `Baixando binário ${activeLedgerDeviceInfo.qiApduFile} e instalando app "Quai Qi"... Confirme "Install app Quai Qi" na tela da Ledger!`
                : `Loading ${activeLedgerDeviceInfo.qiApduFile} and installing "Quai Qi" app... Confirm "Install app Quai Qi" on Ledger screen!`
        );
        const resp = await fetch(activeLedgerDeviceInfo.qiApduFile, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status} ao carregar ${activeLedgerDeviceInfo.qiApduFile}`);
        const apduText = await resp.text();

        progWrap?.classList.remove('hidden');
        await activeLedgerSession.installQiAppFromApduText(apduText, (current, total) => {
            const pct = Math.min(100, Math.round((current / total) * 100));
            if (progFill) progFill.style.width = `${pct}%`;
            if (progText) progText.textContent = `${pct}% (${current}/${total} APDUs)`;
        });

        const apps = await activeLedgerSession.listInstalledApps();
        renderLedgerAppsList(apps);
        ui.setBanner('', false);
        showToast(currentLang === 'pt' ? '✅ App "Quai Qi" instalado na Ledger (app Quai EVM preservado)!' : '✅ "Quai Qi" app installed on Ledger (Quai EVM app preserved)!', 'success');
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO Instalação Quai Qi: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleLedgerDeriveAccount(target = 'main') {
    const ui = getLedgerUiHelpers('ledger');
    ui.setErr('');

    const verifyOnDevice = Boolean(document.getElementById('ledgerVerifyOnDeviceCheck')?.checked);
    const accountIndex = Math.max(0, parseInt(document.getElementById('ledgerAccountIndexSelect')?.value || '0', 10) || 0);
    const btn = document.getElementById(target === 'derived' ? 'btnLedgerReadPassphrase' : 'btnLedgerReadMain');
    if (btn) btn.disabled = true;

    try {
        // Always close any previous WebHID handle and reconnect fresh so switching PIN / Passphrase
        // (or replugging Ledger USB between Main and Passphrase) works cleanly without stale HID handles!
        if (activeLedgerSession) {
            try { await activeLedgerSession.disconnect(); } catch (_) {}
            activeLedgerSession = null;
            activeLedgerScpReady = false;
        }

        let device = await window.LedgerProtocol.LedgerWebHIDTransport.getPermittedLedgerDevice();
        if (!device) {
            ui.setBanner(currentLang === 'pt' ? 'Selecione sua Ledger no USB (WebHID)...' : 'Select your Ledger over USB (WebHID)...');
            device = await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
        }
        let transport = new window.LedgerProtocol.LedgerWebHIDTransport(device, ui.appendLog);
        let session = new window.LedgerProtocol.LedgerQuaiSession(transport, ui.appendLog);
        try {
            activeLedgerDeviceInfo = await session.connect();
        } catch (openErr) {
            // If cached HID handle went stale after replugging Ledger for PIN switch, prompt WebHID picker fresh
            ui.appendLog(`Reconectando WebHID após troca de PIN (${openErr.message})...`);
            device = await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
            transport = new window.LedgerProtocol.LedgerWebHIDTransport(device, ui.appendLog);
            session = new window.LedgerProtocol.LedgerQuaiSession(transport, ui.appendLog);
            activeLedgerDeviceInfo = await session.connect();
        }
        activeLedgerSession = session;

        ui.setBanner(
            target === 'derived'
                ? (currentLang === 'pt' ? `🔑 Lendo m/44'/994'/${accountIndex}' da carteira com Passphrase (PIN 2) na Ledger...` : `🔑 Reading m/44'/994'/${accountIndex}' Passphrase (PIN 2) account from Ledger...`)
                : (currentLang === 'pt' ? `🔑 Abrindo app Quai e lendo m/44'/994'/${accountIndex}' da carteira Principal (PIN 1) na Ledger...` : `🔑 Opening Quai app and reading m/44'/994'/${accountIndex}' Main (PIN 1) account from Ledger...`)
        );

        const acct = await activeLedgerSession.getQuaiAccountPublicKey(accountIndex);
        ui.appendLog(`Chave pública (${target}, conta ${accountIndex}) recebida: ${acct.publicKeyHex.slice(0, 18)}...`);

        const deriveRes = await fetch('/api/ledger/derive', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                account: accountIndex,
                main: { publicKey: acct.publicKeyHex, chainCode: acct.chainCodeHex }
            })
        });
        const deriveData = await deriveRes.json();
        if (deriveData.error) throw new Error(deriveData.error);

        const resolved = deriveData.main;
        ui.appendLog(`Endereço Quai Cyprus-1 (${target}): ${resolved.address} (${resolved.path})`);

        if (verifyOnDevice) {
            ui.setBanner(
                currentLang === 'pt'
                    ? `👀 Confira o endereço ${resolved.address.slice(0, 12)}...${resolved.address.slice(-6)} na tela da Ledger e confirme nos dois botões!`
                    : `👀 Verify address ${resolved.address.slice(0, 12)}...${resolved.address.slice(-6)} on Ledger screen and confirm with both buttons!`
            );
            await activeLedgerSession.verifyAddressOnDevice(resolved.path, 9);
            ui.appendLog('Endereço verificado fisicamente na tela da Ledger!');
        }

        if (!state.ledgerPendingSetup) {
            state.ledgerPendingSetup = {
                main: null,
                mainResolved: null,
                derived: null,
                derivedResolved: null,
                device: activeLedgerDeviceInfo || { model: 'Nano S Plus' }
            };
        }

        if (target === 'main') {
            if (state.ledgerPendingSetup.derivedResolved && resolved.address.toLowerCase() === state.ledgerPendingSetup.derivedResolved.address.toLowerCase()) {
                throw new Error(
                    currentLang === 'pt'
                        ? 'O endereço lido é idêntico ao da Passphrase! Desbloqueie a Ledger com o PIN Principal (sem Passphrase) antes de ler a Principal.'
                        : 'Read address matches Passphrase wallet! Unlock your Ledger with your Main PIN (no passphrase) first.'
                );
            }
            state.ledgerPendingSetup.main = { publicKey: acct.publicKeyHex, chainCode: acct.chainCodeHex, account: accountIndex };
            state.ledgerPendingSetup.mainResolved = resolved;
            document.getElementById('ledgerPreviewMainAddr').textContent = resolved.address;
            document.getElementById('ledgerPreviewMainPath').textContent = resolved.path;
            document.getElementById('ledgerPreviewMainRow')?.classList.remove('hidden');
        } else {
            if (state.ledgerPendingSetup.mainResolved && resolved.address.toLowerCase() === state.ledgerPendingSetup.mainResolved.address.toLowerCase()) {
                throw new Error(
                    currentLang === 'pt'
                        ? 'O endereço lido é idêntico ao Principal! Na Ledger, bloqueie/repluge e digite o PIN da Passphrase (ou Passphrase temporária) antes de ler a 25ª palavra.'
                        : 'Read address matches Main! Lock/replug your Ledger and unlock with your Passphrase PIN (or temporary passphrase) first.'
                );
            }
            state.ledgerPendingSetup.derived = { publicKey: acct.publicKeyHex, chainCode: acct.chainCodeHex, account: accountIndex };
            state.ledgerPendingSetup.derivedResolved = resolved;
            document.getElementById('ledgerPreviewDerivedAddr').textContent = resolved.address;
            document.getElementById('ledgerPreviewDerivedPath').textContent = resolved.path;
            document.getElementById('ledgerPreviewDerivedRow')?.classList.remove('hidden');
        }

        document.getElementById('ledgerPreviewDevice').textContent = `Ledger ${activeLedgerDeviceInfo?.model || 'Nano S Plus'}`;
        document.getElementById('ledgerPreviewCard')?.classList.remove('hidden');
        ui.setBanner('', false);
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO Derivação: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorPrefix') + msg, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleSaveLedgerWallet() {
    if (!state.ledgerPendingSetup || (!state.ledgerPendingSetup.main && !state.ledgerPendingSetup.derived)) {
        showToast(currentLang === 'pt' ? 'Leia ao menos uma carteira (Principal ou Passphrase) na Ledger primeiro.' : 'Read at least one wallet (Main or Passphrase) on Ledger first.', 'warning');
        return;
    }

    const btn = document.getElementById('btnSaveLedgerWallet');
    if (btn) btn.disabled = true;

    try {
        const payload = {
            main: state.ledgerPendingSetup.main || undefined,
            derived: state.ledgerPendingSetup.derived || undefined,
            device: {
                vendor: 'Ledger',
                model: state.ledgerPendingSetup.device?.model || 'Nano S Plus',
                label: `Ledger ${state.ledgerPendingSetup.device?.model || 'Nano S Plus'}`,
                deviceId: state.ledgerPendingSetup.device?.productId ? `0x${state.ledgerPendingSetup.device.productId.toString(16)}` : ''
            }
        };

        const res = await fetch('/api/ledger/setup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        // Release WebHID so Send Modal can connect cleanly on demand
        await handleDisconnectLedger();
        state.ledgerPendingSetup = null;

        state.configured = true;
        state.walletType = 'ledger';
        state.isHardware = true;
        state.isLedger = true;
        state.isVault = false;
        state.hardware = data.hardware;
        state.isUnlocked = false;
        state.mainAddress = data.mainAddress;
        state.derivedAddress = data.derivedAddress;
        state.hasDerivedWallet = Boolean(data.derivedAddress);
        state.currentTxTarget = data.mainAddress ? 'main' : 'derived';

        renderView();
        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();
        fetchTransactions();
        if (window.QiWalletUI && typeof window.QiWalletUI.refresh === 'function') {
            window.QiWalletUI.refresh();
        }
        showToast(t('ledgerSavedToast'), 'success');
    } catch (err) {
        showToast(t('errorSetup') + err.message, 'error');
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleLinkLedgerPassphrase() {
    if (!window.LedgerProtocol) return;
    const linkingMain = !state.mainAddress && Boolean(state.derivedAddress);
    let session = null;
    try {
        showToast(
            linkingMain
                ? (currentLang === 'pt'
                    ? 'Desbloqueie sua Ledger com o PIN Principal (sem Passphrase), abra o app Quai e selecione a Ledger...'
                    : 'Unlock your Ledger with your Main PIN (no passphrase), open the Quai app, and select your Ledger...')
                : (currentLang === 'pt'
                    ? 'Desbloqueie sua Ledger com o PIN da Passphrase (25ª palavra), abra o app Quai e selecione a Ledger...'
                    : 'Unlock your Ledger with your Passphrase PIN (25th word), open the Quai app, and select your Ledger...'),
            'info'
        );
        const existing = await window.LedgerProtocol.LedgerWebHIDTransport.getPermittedLedgerDevice();
        const device = existing || await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
        const transport = new window.LedgerProtocol.LedgerWebHIDTransport(device);
        session = new window.LedgerProtocol.LedgerQuaiSession(transport);
        await session.connect();

        const acct = await session.getQuaiAccountPublicKey(0);
        const body = linkingMain
            ? { main: { publicKey: acct.publicKeyHex, chainCode: acct.chainCodeHex } }
            : { derived: { publicKey: acct.publicKeyHex, chainCode: acct.chainCodeHex } };

        const res = await fetch('/api/ledger/update-derived', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        state.mainAddress = data.mainAddress;
        state.derivedAddress = data.derivedAddress;
        state.hasDerivedWallet = Boolean(data.derivedAddress);
        state.hardware = data.hardware;
        updateSettingsInfo();
        updateDashboardData();
        fetchBalances();
        showToast(t('onekeyDerivedUpdatedToast'), 'success');
    } catch (err) {
        showToast(t('errorPrefix') + (err.message || String(err)), 'error');
    } finally {
        if (session) {
            try { await session.disconnect(); } catch (_) {}
        }
    }
}

async function handleLedgerNativeSend({ source, toAddress, amount }) {
    if (!window.LedgerProtocol) {
        showToast('LedgerProtocol não carregado.', 'error');
        return;
    }

    const ui = getLedgerUiHelpers('ledgerSend');
    ui.clearLog();
    ui.setErr('');

    const btn = document.getElementById('btnConfirmSend');
    btn.disabled = true;
    btn.innerHTML = `<span class="pulse-dot"></span> ${currentLang === 'pt' ? 'Conectando Ledger...' : 'Connecting Ledger...'}`;

    let session = null;
    try {
        // CRITICAL: Request WebHID permission IMMEDIATELY while user click gesture is active!
        ui.setBanner(currentLang === 'pt' ? 'Selecione sua Ledger no USB (WebHID)...' : 'Select your Ledger over USB (WebHID)...');
        ui.appendLog('Conectando Ledger via WebHID para assinar transação Quai Protobuf...');
        const existing = await window.LedgerProtocol.LedgerWebHIDTransport.getPermittedLedgerDevice();
        const device = existing || await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
        const transport = new window.LedgerProtocol.LedgerWebHIDTransport(device, ui.appendLog);
        session = new window.LedgerProtocol.LedgerQuaiSession(transport, ui.appendLog);
        await session.connect();

        ui.setBanner(currentLang === 'pt' ? 'Preparando transação Quai Protobuf (nonce e gas na Cyprus-1)...' : 'Preparing Quai Protobuf transaction (nonce & gas on Cyprus-1)...');
        const prepRes = await fetch('/api/ledger/prepare-tx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source, toAddress, amount })
        });
        const prepData = await prepRes.json();
        if (prepData.error) throw new Error(prepData.error);

        const tx = prepData.tx;
        ui.appendLog(`Tx Protobuf preparada: From=${tx.from} To=${tx.to} Amount=${tx.amountQuai} QUAI Nonce=${tx.nonce} Path=${tx.derivationPath}`);
        ui.setBanner(
            currentLang === 'pt'
                ? `👀 Confira na tela da Ledger (App Quai): ${tx.amountQuai} QUAI ➔ ${tx.to.slice(0, 12)}... e aperte os dois botões para assinar!`
                : `👀 Check your Ledger screen (Quai App): ${tx.amountQuai} QUAI ➔ ${tx.to.slice(0, 12)}... and press both buttons to sign!`
        );

        const sig = await session.signProtoTransaction(tx.derivationPath, tx.rawTxHex, tx.chainId);
        ui.appendLog(`Assinatura Protobuf recebida da Ledger! v=${sig.v}, yParity=${sig.yParity}`);

        ui.setBanner(currentLang === 'pt' ? '✅ Assinado na Ledger! Transmitindo na Quai Cyprus-1...' : '✅ Signed on Ledger! Broadcasting on Quai Cyprus-1...');
        const bcastRes = await fetch('/api/ledger/broadcast-tx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                txParams: {
                    from: tx.from,
                    to: tx.to,
                    valueWei: tx.valueWei,
                    gasPriceWei: tx.gasPriceWei,
                    gasLimit: tx.gasLimit,
                    nonce: tx.nonce,
                    chainId: tx.chainId,
                    data: '0x'
                },
                signature: {
                    r: sig.r,
                    s: sig.s,
                    yParity: sig.yParity
                }
            })
        });
        const bcastData = await bcastRes.json();
        if (bcastData.error) throw new Error(bcastData.error);

        ui.appendLog(`Transação transmitida! Hash=${bcastData.hash}`);
        ui.setBanner('', false);

        const txLink = bcastData.explorerUrl ? { href: bcastData.explorerUrl, label: 'QuaiScan ↗' } : null;
        if (bcastData.pending) {
            showToast(bcastData.message || `${t('txSentPending')} ${bcastData.hash.slice(0, 10)}...`, 'warning', txLink);
        } else {
            showToast(`${t('sendSuccessToast')} ${bcastData.blockNumber}! Hash: ${bcastData.hash.slice(0, 10)}...`, 'success', txLink);
        }

        document.getElementById('sendModal').classList.add('hidden');
        document.getElementById('sendDestInput').value = '';
        document.getElementById('sendAmountInput').value = '';
        setTimeout(() => {
            fetchBalances();
            fetchTransactions();
        }, 1500);
    } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        ui.appendLog(`ERRO: ${msg}`);
        ui.setBanner('', false);
        ui.setErr(msg);
        showToast(t('errorSending') + msg, 'error');
    } finally {
        if (session) {
            try { await session.disconnect(); } catch (_) {}
        }
        updateSendModalFields();
    }
}

// ============================================================
// STANDARDS-COMPLIANT QR CODE RENDERER (ISO/IEC 18004 via /qrcode.js)
// ============================================================
// Expose clean bridge for modular UI extensions (e.g., qi-ui.js)
window.QuaiWalletBridge = {
    getState: () => state,
    getLang: () => currentLang,
    t,
    showToast,
    openQrModal,
    showSeedBackupModal,
    fetchBalances,
    fetchTransactions,
    checkWalletStatus
};

function openQrModal(address, title) {
    document.getElementById('qrModalTitle').textContent = title;
    document.getElementById('qrAddressDisplay').textContent = address;
    const canvas = document.getElementById('qrCanvas');
    drawQrCode(canvas, address);
    document.getElementById('qrModal').classList.remove('hidden');
}

function drawQrCode(canvas, text) {
    if (window.QuaiQRCode && typeof window.QuaiQRCode.renderCanvas === 'function') {
        window.QuaiQRCode.renderCanvas(canvas, text, {
            quietZone: 4,
            darkColor: '#000000',
            lightColor: '#FFFFFF'
        });
    } else {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000000';
        ctx.font = '12px monospace';
        ctx.fillText('QR encoder unavailable', 20, canvas.height / 2);
    }
}

// ============================================================
// OFFICIAL QUAI.AI 3D INTERACTIVE Q-SHARD SCULPTURE ENGINE
// ============================================================
function initQuaiNetworkAnimation() {
    const canvas = document.getElementById('quaiNetworkCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    // Interactive pointer state
    const pointer = {
        x: width / 2,
        y: height / 2,
        nx: 0, // normalized -1..1
        ny: 0,
        active: false,
        vx: 0,
        vy: 0
    };

    const shockwaves = [];

    window.addEventListener('mousemove', (e) => {
        pointer.vx = e.clientX - pointer.x;
        pointer.vy = e.clientY - pointer.y;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.nx = (e.clientX / width) * 2 - 1;
        pointer.ny = (e.clientY / height) * 2 - 1;
        pointer.active = true;
    });

    window.addEventListener('mouseleave', () => {
        pointer.active = false;
    });

    window.addEventListener('click', (e) => {
        // Trigger golden plasma pulse ripple on click
        shockwaves.push({
            x: e.clientX,
            y: e.clientY,
            radius: 10,
            maxRadius: Math.max(width, height) * 0.65,
            strength: 1
        });
    });

    // Build 3D shards forming the iconic Quai "Q" ring + tail
    const shards = [];
    const ringCount = 152;
    const tailCount = 26;

    // 1) Main circular ring of floating 3D circuit tiles (with slight Q-logo opening near bottom-right)
    for (let i = 0; i < ringCount; i++) {
        const t = i / ringCount;
        // Angle around ring
        const angle = t * Math.PI * 2;
        const layerOffset = (Math.random() - 0.5) * 0.34;
        const baseRadius = 1 + layerOffset;
        const zDepth = (Math.random() - 0.5) * 0.72;

        // Occasional detached orbiting shards (like the qu.ai hero)
        const detached = Math.random() < 0.14 ? (1.18 + Math.random() * 0.35) : 1.0;

        shards.push({
            kind: 'ring',
            angle,
            baseRadius: baseRadius * detached,
            zDepth,
            sizeW: 14 + Math.random() * 24,
            sizeH: 14 + Math.random() * 26,
            tiltX: (Math.random() - 0.5) * 1.4,
            tiltY: (Math.random() - 0.5) * 1.4,
            tiltZ: angle + (Math.random() - 0.5) * 0.8,
            spinSpeed: (Math.random() - 0.5) * 0.008,
            bobPhase: Math.random() * Math.PI * 2,
            bobAmp: 0.02 + Math.random() * 0.05,
            pattern: Math.floor(Math.random() * 3), // 0: dots, 1: grid, 2: solid glow
            baseAlpha: 0.45 + Math.random() * 0.48,
            energy: Math.random() * 0.3,
            offsetX: 0,
            offsetY: 0,
            offsetZ: 0
        });
    }

    // 2) Iconic Quai "Q" diagonal tail at bottom-right
    for (let i = 0; i < tailCount; i++) {
        const u = i / (tailCount - 1);
        const tailAngle = 0.72 + (Math.random() - 0.5) * 0.16; // ~41 deg (bottom-right)
        const dist = 0.78 + u * 0.82;
        shards.push({
            kind: 'tail',
            angle: tailAngle,
            baseRadius: dist,
            zDepth: (Math.random() - 0.5) * 0.45,
            sizeW: 13 + Math.random() * 20,
            sizeH: 13 + Math.random() * 22,
            tiltX: (Math.random() - 0.5) * 1.2,
            tiltY: (Math.random() - 0.5) * 1.2,
            tiltZ: tailAngle + (Math.random() - 0.5) * 0.5,
            spinSpeed: (Math.random() - 0.5) * 0.007,
            bobPhase: Math.random() * Math.PI * 2,
            bobAmp: 0.02 + Math.random() * 0.04,
            pattern: Math.floor(Math.random() * 3),
            baseAlpha: 0.52 + Math.random() * 0.44,
            energy: 0.2 + Math.random() * 0.3,
            offsetX: 0,
            offsetY: 0,
            offsetZ: 0
        });
    }

    // Floating atmospheric crimson embers
    const embers = Array.from({ length: 48 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.8 + Math.random() * 2.1,
        vy: -0.18 - Math.random() * 0.45,
        vx: (Math.random() - 0.5) * 0.25,
        alpha: 0.15 + Math.random() * 0.55,
        pulse: Math.random() * Math.PI * 2
    }));

    // Smooth camera rotation driven by mouse + gentle idle orbit
    let rotX = 0.12;
    let rotY = -0.18;
    let time = 0;
    let introBlend = 1; // 1 in intro mode, smoothly transitions to 0.42 in wallet mode

    function drawShardTile(ctx2, w, h, pattern, energy, alpha) {
        // Interpolate color from molten crimson -> fiery orange -> golden white plasma
        let r, g, b;
        if (energy < 0.5) {
            const k = energy * 2;
            r = Math.round(165 + k * 85);  // 165 -> 250
            g = Math.round(16 + k * 62);   // 16  -> 78
            b = Math.round(8 + k * 14);    // 8   -> 22
        } else {
            const k = (energy - 0.5) * 2;
            r = 255;
            g = Math.round(78 + k * 172);  // 78  -> 250
            b = Math.round(22 + k * 195);  // 22  -> 217
        }

        ctx2.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx2.fillRect(-w / 2, -h / 2, w, h);

        // Crisp glowing rim
        ctx2.strokeStyle = `rgba(255, ${Math.min(255, g + 55)}, ${Math.min(255, b + 40)}, ${Math.min(1, alpha * 0.75)})`;
        ctx2.lineWidth = energy > 0.65 ? 1.2 : 0.7;
        ctx2.strokeRect(-w / 2, -h / 2, w, h);

        // Micro-circuit / perforated hex dot texture inside tile (like qu.ai tiles)
        if (pattern === 0 && w > 12) {
            ctx2.fillStyle = `rgba(255, 220, 175, ${alpha * 0.38})`;
            const step = Math.max(4, Math.floor(w / 4));
            for (let gx = -w / 2 + 3; gx < w / 2 - 2; gx += step) {
                for (let gy = -h / 2 + 3; gy < h / 2 - 2; gy += step) {
                    ctx2.fillRect(gx, gy, 1.4, 1.4);
                }
            }
        } else if (pattern === 1 && w > 14) {
            ctx2.strokeStyle = `rgba(255, 190, 140, ${alpha * 0.25})`;
            ctx2.lineWidth = 0.6;
            ctx2.beginPath();
            ctx2.moveTo(-w / 2 + 2, 0);
            ctx2.lineTo(w / 2 - 2, 0);
            ctx2.moveTo(0, -h / 2 + 2);
            ctx2.lineTo(0, h / 2 - 2);
            ctx2.stroke();
        }
    }

    function animate() {
        time += 0.014;
        const targetBlend = quaiIntroDismissed ? 0.36 : 1.0;
        introBlend += (targetBlend - introBlend) * 0.05;

        // 1) Deep Crimson Atmospheric Room Backdrop
        ctx.clearRect(0, 0, width, height);

        const cx = width * 0.5;
        const cy = quaiIntroDismissed ? height * 0.45 : height * 0.41;
        const scaleRadius = Math.min(width, height) * (quaiIntroDismissed ? 0.26 : 0.24);

        const bgGrad = ctx.createRadialGradient(
            cx + pointer.nx * 55,
            cy + pointer.ny * 35,
            scaleRadius * 0.1,
            cx,
            cy,
            Math.max(width, height) * 0.78
        );
        const isLightTheme = document.body.classList.contains('light-theme');
        if (isLightTheme) {
            bgGrad.addColorStop(0, `rgba(226, 1, 1, ${0.09 * introBlend + 0.03})`);
            bgGrad.addColorStop(0.38, 'rgba(248, 250, 252, 0.92)');
            bgGrad.addColorStop(0.8, '#F1F5F9');
            bgGrad.addColorStop(1, '#E8EEF5');
        } else {
            bgGrad.addColorStop(0, `rgba(148, 16, 6, ${0.42 * introBlend + 0.08})`);
            bgGrad.addColorStop(0.35, `rgba(72, 6, 3, ${0.45 * introBlend + 0.1})`);
            bgGrad.addColorStop(0.75, 'rgba(18, 2, 3, 0.96)');
            bgGrad.addColorStop(1, '#050102');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Reflective crimson floor sheen (visible prominently during intro)
        if (introBlend > 0.25 && !isLightTheme) {
            const floorY = height * 0.78;
            const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
            floorGrad.addColorStop(0, 'rgba(160, 12, 6, 0)');
            floorGrad.addColorStop(0.55, `rgba(145, 14, 6, ${0.22 * introBlend})`);
            floorGrad.addColorStop(1, `rgba(190, 22, 8, ${0.34 * introBlend})`);
            ctx.fillStyle = floorGrad;
            ctx.fillRect(0, floorY, width, height - floorY);
        }

        // 2) Smooth 3D rotation reacting to mouse position
        const targetRotY = (pointer.active ? pointer.nx * 0.58 : Math.sin(time * 0.45) * 0.24) + Math.sin(time * 0.22) * 0.12;
        const targetRotX = (pointer.active ? -pointer.ny * 0.46 : Math.cos(time * 0.38) * 0.16) + 0.08;
        rotY += (targetRotY - rotY) * 0.055;
        rotX += (targetRotX - rotX) * 0.055;

        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);
        const cosX = Math.cos(rotX);
        const sinX = Math.sin(rotX);

        // Two orbiting plasma energy flare angles around the Q ring
        const flareAngle1 = (time * 0.72) % (Math.PI * 2);
        const flareAngle2 = (time * 0.48 + Math.PI * 1.15) % (Math.PI * 2);

        // Update shockwaves
        for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.radius += 18;
            sw.strength *= 0.94;
            if (sw.radius > sw.maxRadius || sw.strength < 0.03) {
                shockwaves.splice(i, 1);
            }
        }

        const focalLength = 720;
        const projected = [];

        for (let i = 0; i < shards.length; i++) {
            const s = shards[i];
            const liveAngle = s.angle + (s.kind === 'ring' ? time * 0.12 : 0);
            const bob = Math.sin(time * 1.6 + s.bobPhase) * s.bobAmp;
            const rNorm = s.baseRadius + bob;

            let x3 = Math.cos(liveAngle) * rNorm * scaleRadius;
            let y3 = Math.sin(liveAngle) * rNorm * scaleRadius;
            let z3 = s.zDepth * scaleRadius;

            // Apply magnetic repulsion offsets
            x3 += s.offsetX;
            y3 += s.offsetY;
            z3 += s.offsetZ;

            // 3D rotation around Y then X
            const rx1 = x3 * cosY - z3 * sinY;
            const rz1 = x3 * sinY + z3 * cosY;
            const ry2 = y3 * cosX - rz1 * sinX;
            const rz2 = y3 * sinX + rz1 * cosX;

            const depth = focalLength + rz2;
            if (depth <= 60) continue;

            const persp = focalLength / depth;
            const sx = cx + rx1 * persp;
            const sy = cy + ry2 * persp;

            // Compute orbital plasma flare proximity
            const dAngle1 = Math.abs(Math.atan2(Math.sin(liveAngle - flareAngle1), Math.cos(liveAngle - flareAngle1)));
            const dAngle2 = Math.abs(Math.atan2(Math.sin(liveAngle - flareAngle2), Math.cos(liveAngle - flareAngle2)));
            let targetEnergy = Math.max(
                Math.exp(-(dAngle1 * dAngle1) / 0.24),
                Math.exp(-(dAngle2 * dAngle2) / 0.34) * 0.72
            );

            // Mouse hover reaction: magnetic scatter + intense golden plasma surge
            let targetOffX = 0;
            let targetOffY = 0;
            let targetOffZ = 0;
            if (pointer.active) {
                const dx = sx - pointer.x;
                const dy = sy - pointer.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const hoverRadius = 155;
                if (dist < hoverRadius && dist > 0.1) {
                    const f = 1 - dist / hoverRadius;
                    const push = f * f * 48;
                    targetOffX = (dx / dist) * push;
                    targetOffY = (dy / dist) * push;
                    targetOffZ = f * 55;
                    targetEnergy = Math.min(1, targetEnergy + f * 0.95);
                }
            }

            // Click shockwave reaction
            for (let k = 0; k < shockwaves.length; k++) {
                const sw = shockwaves[k];
                const dx = sx - sw.x;
                const dy = sy - sw.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const band = Math.abs(dist - sw.radius);
                if (band < 55) {
                    const wf = (1 - band / 55) * sw.strength;
                    targetEnergy = Math.min(1, targetEnergy + wf * 1.1);
                    targetOffZ += wf * 38;
                }
            }

            // Smooth spring physics back to base Q-formation
            s.offsetX += (targetOffX - s.offsetX) * 0.14;
            s.offsetY += (targetOffY - s.offsetY) * 0.14;
            s.offsetZ += (targetOffZ - s.offsetZ) * 0.14;
            s.energy += (targetEnergy - s.energy) * 0.16;
            s.tiltZ += s.spinSpeed * (1 + s.energy * 3.5);

            projected.push({
                s,
                sx,
                sy,
                rz2,
                persp,
                energy: s.energy
            });
        }

        // Painter's sort: far to near
        projected.sort((a, b) => a.rz2 - b.rz2);

        // 3) Draw ambient golden plasma core glow behind hottest shards
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < projected.length; i++) {
            const p = projected[i];
            if (p.energy > 0.62) {
                const glowR = p.s.sizeW * p.persp * (1.8 + p.energy * 1.6);
                const gGrad = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, glowR);
                gGrad.addColorStop(0, `rgba(255, 240, 175, ${(p.energy - 0.5) * 0.42 * introBlend})`);
                gGrad.addColorStop(0.45, `rgba(255, 110, 20, ${(p.energy - 0.5) * 0.25 * introBlend})`);
                gGrad.addColorStop(1, 'rgba(226, 1, 1, 0)');
                ctx.fillStyle = gGrad;
                ctx.beginPath();
                ctx.arc(p.sx, p.sy, glowR, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();

        // 4) Render every 3D shard tile
        for (let i = 0; i < projected.length; i++) {
            const p = projected[i];
            const s = p.s;
            const w = s.sizeW * p.persp * (1 + p.energy * 0.22);
            const h = s.sizeH * p.persp * (1 + p.energy * 0.22);
            const depthFade = Math.max(0.25, Math.min(1, (p.rz2 + scaleRadius * 1.4) / (scaleRadius * 2.4)));
            const alpha = Math.min(0.96, (s.baseAlpha * depthFade + p.energy * 0.42) * introBlend);

            ctx.save();
            ctx.translate(p.sx, p.sy);
            ctx.rotate(s.tiltZ + rotY * 0.4);
            // Subtle 3D foreshortening
            const squashX = Math.max(0.32, Math.abs(Math.cos(s.tiltY + rotY * 0.9)));
            const squashY = Math.max(0.38, Math.abs(Math.cos(s.tiltX + rotX * 0.9)));
            ctx.scale(squashX, squashY);

            if (p.energy > 0.55) {
                ctx.shadowColor = p.energy > 0.8 ? 'rgba(255, 235, 160, 0.95)' : 'rgba(255, 95, 20, 0.85)';
                ctx.shadowBlur = 12 + p.energy * 20;
            }
            drawShardTile(ctx, w, h, s.pattern, p.energy, alpha);
            ctx.restore();
        }

        // 5) Floating crimson/gold atmospheric embers
        for (let i = 0; i < embers.length; i++) {
            const e = embers[i];
            e.x += e.vx + (pointer.active ? pointer.nx * 0.35 : 0);
            e.y += e.vy;
            e.pulse += 0.04;
            if (e.y < -10) {
                e.y = height + 10;
                e.x = Math.random() * width;
            }
            if (e.x < -10) e.x = width + 10;
            if (e.x > width + 10) e.x = -10;

            const flicker = 0.65 + Math.sin(e.pulse) * 0.35;
            ctx.fillStyle = `rgba(255, ${100 + Math.floor(flicker * 110)}, 40, ${e.alpha * flicker * introBlend})`;
            ctx.beginPath();
            ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
            ctx.fill();
        }

        requestAnimationFrame(animate);
    }

    animate();
}

