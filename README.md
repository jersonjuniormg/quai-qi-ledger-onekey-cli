# Quai Network Wallet — CLI & Web (Software, Ledger & OneKey)

<p align="center">
  <strong>Carteira completa e auto-custodial para a Quai Network (Cyprus-1 • Chain ID 9)</strong><br>
  Interface <strong>Web (Cyber-HUD Dark & Light)</strong> + <strong>CLI interativo</strong> • Bilíngue (<strong>PT-BR / EN</strong>) • Suporte nativo a <strong>Ledger</strong>, <strong>OneKey Classic 1S</strong> e <strong>Software Wallet BIP-39</strong>
</p>

---

## Visão Geral

Este projeto reúne **duas interfaces integradas** que compartilham o mesmo núcleo criptográfico (`core/`) e o mesmo armazenamento local (`.env` criptografado ou modo hardware sem seed em disco):

| Recurso | 💻 Carteira CLI (`npm start`) | 🌐 Carteira Web (`npm run web`) |
| --- | :---: | :---: |
| **Software Wallet (12 / 24 palavras + 25ª Passphrase)** | ✅ Criar, restaurar, enviar e backup | ✅ Criar, restaurar, enviar e backup |
| **Qi Nativo (UTXO `969'` • BIP-47 • Conversões • wQI)** | ✅ Submenu Qi (Sync, Payment Code, Enviar, QUAI⇄Qi, wQI, Agregar) | ✅ Alternador **QUAI \| Qi** (estilo Pelagus), Payment Code + QR, QUAI⇄Qi, wQI, Agregar |
| **Ledger Nativo (`m/44'/994'` QUAI + App Próprio `Quai Qi` `969'` + BIP-47)** | ✅ Instalar apps `Quai` e `Quai Qi` (SCP), restaurar, vincular e assinar via USB HID (`node-hid`) | ✅ Instalar apps `Quai` e `Quai Qi` (JS SCP), restaurar, vincular e assinar via WebHID |
| **OneKey Classic 1S (Watch-Only `994'`)** | 👁️ Restaurar (Bridge), saldos, QR ASCII e histórico | ✅ Restaurar (USB/BLE), PIN cego, Passphrase e saldos |
| **Cofre OneKey (`QuaiOneKeyVault` • EIP-191)** | 👁️ Saldos e envio via Relayer | ✅ Implantar/restaurar Cofre, assinar na 1S e enviar hoje |
| **Saldos em tempo real & Histórico QuaiScan** | ✅ | ✅ Com filtros (Todas / Recebidas / Enviadas) |
| **QR Code padrão ISO/IEC 18004** | ✅ ASCII no terminal | ✅ Canvas escaneável |
| **Estimativa de Gas & Máximo Enviável (`saldo - taxa`)** | ✅ | ✅ Em tempo real + botão `MÁX` |
| **Tema Dark & Light (Branco HUD)** | — | ✅ Alternância instantânea (`☀️ / 🌙`) |
| **Idiomas** | ✅ Português & Inglês | ✅ Português & Inglês |

---

## Modos de Carteira Suportados

### 1. 🔐 Ledger Hardware Wallet — Nativo `m/44'/994'/0'/0/X` (CLI & Web • Recomendado)
Suporte nativo à assinatura de transações **Quai Protobuf** diretamente no chip seguro da Ledger tanto no **Terminal CLI (`node-hid`)** quanto no **Navegador Web (`WebHID`)**, sem extensões de terceiros e sem nunca expor sua frase semente:

- **Modelos compatíveis:** **Ledger Nano S Plus**, **Ledger Flex** e **Ledger Stax** (incluindo sideload integrado do app beta Quai via **JS SCP** com os binários em `public/ledger-apps/`). *(Nota: a Ledger Nano X bloqueia sideload via SCP por limitação de hardware da própria Ledger.)*
- **Instalador do App Quai integrado:** lista apps instalados, permite remover apps se faltar memória e instala o app **Quai** com barra de progresso em tempo real.
- **Restauração flexível (Principal e/ou Passphrase 25ª palavra):**
  - Compatível 100% com o padrão BIP-44 da **Pelagus** (`m/44'/994'/0'/0/X` + seletor de conta `Account 0..3`).
  - Permite restaurar só a Principal (**PIN 1**), só a Passphrase (**PIN 2**), ou **ambas juntas** no mesmo Dashboard.
  - Verificação física do endereço na tela da Ledger (Chain ID 9) e verificação criptográfica `recoverAddress` no servidor antes do broadcast.
- **Dica para Passphrase rápida na Ledger:** em vez de digitar a 25ª palavra letra por letra toda vez (*Set temporary*), configure **Settings → Security → Passphrase → Attach to PIN** na sua Nano S Plus. Assim, o **PIN 1** abre a Principal e o **PIN 2** abre instantaneamente a Passphrase.

### 2. 🔌 OneKey Classic 1S (Watch-Only `m/44'/994'/0'/0/X`)
- Conexão direta pelo navegador via **WebUSB** ou **Bluetooth (BLE)** — sem precisar de extensões.
- Matriz cega de PIN (`0–9`), leitura da carteira Principal e envio da Passphrase (25ª palavra) digitada na Web com confirmação física nos botões da Classic 1S.
- Ideal para monitorar saldos, gerar QR Codes de recebimento e acompanhar o QuaiScan sem expor a seed enquanto aguarda atualização oficial de firmware da OneKey para transações Quai (Chain ID 9).

### 3. 🛡️ Cofre OneKey (`QuaiOneKeyVault` — Assinar e Enviar Hoje na Classic 1S)
- Contrato inteligente imutável em Solidity `0.8.19` (`evmVersion: london`, [contracts/QuaiOneKeyVault.sol](contracts/QuaiOneKeyVault.sol)) implantado na **Quai Cyprus-1**.
- A OneKey Classic 1S assina mensagens legíveis **EIP-191** (`m/44'/60'/0'/0/0` — destino, valor, nonce e expiração visíveis no visor físico, sem `Forbidden key path` e sem `TUBQ`), enquanto uma carteira **Relayer separada** paga apenas o gás (permitindo sacar até 100% do saldo do Cofre).
- Suporta tanto **criar/implantar um novo Cofre** quanto **restaurar um Cofre existente** informando o endereço `0x00...` do contrato (validado on-chain contra `owner()`).

### 4. 💻 Carteira Software (BIP-39 Local)
- Geração ou restauração de frases semente de **12 ou 24 palavras**, com suporte completo a **Passphrase BIP-39 (25ª palavra)**.
- Disponível tanto na **Carteira Web** quanto na **Carteira CLI**.

### 5. ◈ Suporte Nativo a Qi (`m/44'/969'` • BIP-47 • Estilo Pelagus 1.0)
Implementação completa da moeda de energia **Qi (UTXO)** seguindo as especificações oficiais da **Pelagus Wallet 1.0**:
- **Derivação 100% compatível com Pelagus:** `m/44'/969'/0'` (UTXOs externos/troco) e **BIP-47 `m/47'/969'`** (**Payment Code `PM8T...`**) com assinaturas **Schnorr** e **MuSig2**.
- **Descoberta automática via Contrato Mailbox Pelagus** (`0x004C82298b3ED69a949008d7037918B13A4260c5`): ao sincronizar, descobre automaticamente canais de pagamento recebidos e notifica destinatários no primeiro envio.
- **Saldos Spendable & Locked + Scan/Sync + Agregação de UTXOs:** exibe saldo disponível, saldo bloqueado (ex.: lockup de ~2 semanas após conversão), contagem de UTXOs e permite consolidar notas pequenas (`Aggregate`).
- **Conversão Nativa de Protocolo (`QUAI ⇄ Qi`):** taxa ao vivo do RPC (`quai_quaiToQi` / `quai_qiToQuai`), cálculo de saída estimada e slippage (`quai_calculateConversionAmount`), seletor de **Max Slippage** (`0.5%`, `1%`, `2%`, `5%`) codificado em 2 bytes Big-Endian (+ endereço Qi de reembolso em `Qi → QUAI`), otimizador **`⚡ Lote Ideal`**, reconciliação de status (`lockup`, `reverted` via `etxType 0x5`, `confirmed`) e **Conversão em Lotes por Blocos (`core/qi-intervals.js`)** (~15 min / Prime Block, execução automática em Software ou fila guiada com alerta sonoro/notificação na Ledger).
- **Wrapped Qi (`wQI` QRC-20 — `0x002b2596EcF05C93a31ff916E8b456DF6C77c750`):** visualização de saldo `wQI` e depósito pendente (`quai_getWrappedQiDeposit`), **Enviar `wQI`** (transferência QRC-20 100% assinada na Ledger ou Software), **Receber `wQI`** (QR Code do endereço Ledger/Quai), **Wrap (`Qi → wQI`)**, **Claim Deposit (`claimDeposit`)** e **Unwrap (`wQI → Qi`)** sem lockup de 2 semanas!
- **100% Ledger Nativo com nosso App Próprio `Quai Qi` v1.2.0 (`m/44'/969'` + BIP-47 `m/47'/969'` + `INS 0x08`) — ZERO seed no PC:** além de preservar 100% o app **`Quai`** (EVM `m/44'/994'`), este repositório inclui o código-fonte C (`ledger-app-qi/`) e os binários compilados (`public/ledger-apps/quai-qi-{nanos2,flex,stax}.apdu`) do nosso aplicativo BOLOS independente **`Quai Qi` v1.2.0**, instalável lado a lado via **JS SCP** (Web e CLI)! Ele deriva `m/44'/969'/0'` e BIP-47 `m/47'/969'/0'` (**Payment Code `PM8T...`**), calcula ECDH BIP-47 (`INS 0x03`), assina **BIP-340 Schnorr** (1 input), **BIP-327 MuSig2** (multi-input) e conversões **Quai Protobuf `INS 0x08`** exibindo **Max Fee** e **Max Slippage** na tela da Ledger (armazenando apenas xpubs públicos em `data/qi-ledger.json`). Quem preferir também continua podendo usar **`wQI`** (100% Ledger no app `Quai`) ou a **Carteira Qi Complementar** opcional (`data/qi-companion.enc.json`).

---

## Pré-requisitos

- **Node.js 18+** (Windows, Linux ou macOS — execução 100% local com acesso direto às portas USB HID).
- Para usar **Ledger (WebHID)** ou **OneKey (WebUSB / BLE)** na Carteira Web: navegador baseado em Chromium (**Chrome**, **Edge** ou **Brave**). *(Feche o Ledger Live / OneKey App ao conectar via USB.)*

---

## Como Iniciar

```bash
# 1. Instalar dependências (incluindo node-hid para Ledger USB no CLI)
npm install

# 2. Iniciar a Carteira Web (http://localhost:3000)
npm run web

# 3. Ou iniciar a Carteira CLI no terminal (com Ledger USB HID nativo!)
npm start
```

> Os dados da carteira ficam salvos localmente em `./data/.env` (ou no diretório definido em `WALLET_DATA_DIR`), compartilhados automaticamente entre o **CLI** e a **Web**.

---

## Guia Rápido — Carteira Web (`npm run web`)

1. Acesse **`http://localhost:3000`** no navegador.
2. No canto superior direito, você pode alternar:
   - **Tema Escuro / Claro (Branco HUD):** botão **`☀️ / 🌙`**
   - **Idioma:** **`PT / EN`**
3. Na tela inicial, escolha uma das 5 abas de configuração:
   - **Criar Nova Carteira** (Software 12/24 palavras + Passphrase opcional)
   - **Restaurar Carteira** (Software via frase semente)
   - **🔐 Ledger (Nativo 994')** (WebHID + Instalador SCP do app Quai + Principal/Passphrase)
   - **🔌 OneKey Física (1S)** (WebUSB / BLE Watch-Only)
   - **🛡️ Cofre OneKey (Enviar Hoje)** (Smart Contract Vault + Relayer de gás)
4. No Dashboard você pode:
   - Consultar saldos em tempo real da **Carteira Principal** e da **Carteira com Passphrase (25 palavras)**.
   - Copiar endereços, exibir **QR Codes** escaneáveis e abrir diretamente no **QuaiScan**.
   - **Enviar QUAI** (com estimativa de gás em tempo real, botão `MÁX` e transferência rápida entre carteiras).
   - Filtrar o histórico de transações (**Todas**, **Recebidas**, **Enviadas**).
   - Abrir **Configurações (`⚙️`)** para ver detalhes da rede/hardware, revelar backup da seed (em modo software) ou remover a carteira.

---

## Guia Rápido — Carteira CLI (`npm start`)

Ao executar `npm start`:

- **Primeira execução:** inicia o assistente interativo (`setup.js`) para escolher entre:
  - Criar ou restaurar uma carteira **Software** criptografada (12/24 palavras + Passphrase);
  - **🔐 Conectar Ledger (USB HID nativo):** instala/atualiza o app Quai (via SCP se necessário) e restaura **Principal (PIN 1)**, **Passphrase (PIN 2)** ou **ambas** com verificação física na tela da Ledger;
  - Conectar **OneKey Classic 1S** (via OneKey Bridge).
- **Execuções seguintes:** abre o menu interativo completo com:
  1. **Verificar Saldo** (Principal e Passphrase — sem precisar de senha)
  2. **Receber QUAI** (Endereços + QR Code ASCII no terminal + link QuaiScan)
  3. **Enviar da Carteira Principal (sem Passphrase)** *(software ou assinatura nativa Protobuf na Ledger com PIN 1!)*
  4. **Enviar da Carteira com Passphrase (25 palavras)** *(software ou assinatura nativa Protobuf na Ledger com PIN 2!)*
  5. **Enviar da Principal para a Carteira com Passphrase**
  6. **Listar Transações Recebidas** (via API do QuaiScan)
  7. **Listar Transações Enviadas** (via API do QuaiScan)
  8. **Backup / Revelar Frase Semente** (protegido por senha; bloqueado em modo Hardware)
  9. **Bloquear Carteira** (limpa a chave da memória imediatamente)
  10. **Excluir / Resetar Carteira**
  11. **Sair**
  12. **🔑 Vincular Principal / Passphrase na Ledger** *(aparece automaticamente quando apenas uma das duas foi restaurada)*

> Em modo **Cofre OneKey**, você pode consultar saldos, gerar QR Codes e enviar da Relayer pelo CLI; para sacar do Cofre assinando EIP-191 na Classic 1S, use `npm run web`.

---

## Arquitetura de Segurança

- **Criptografia Autenticada (Software & Relayer):** a frase semente nunca é salva em texto claro. É criptografada em disco com **AES-256-GCM** (`AUTH_TAG` autenticado) usando chave derivada via **PBKDF2-HMAC-SHA512 (200.000 iterações)** e salt aleatório, mantendo compatibilidade retroativa com arquivos `.env` legados em AES-256-CBC.
- **Hardware Wallets sem Seed em Disco:** nos modos `WALLET_TYPE=ledger` e `WALLET_TYPE=onekey`, apenas os endereços públicos e caminhos de derivação (`m/44'/994'/0'/0/X`) ficam salvos em `.env`. As chaves privadas jamais saem do dispositivo físico.
- **Descriptografia Somente em Memória + Auto-Lock:** a seed descriptografada existe apenas na memória RAM durante a sessão ativa e é limpa automaticamente após inatividade (`WALLET_SESSION_TIMEOUT_MINUTES`, padrão `15` minutos) ou ao clicar em **Bloquear**.
- **Proteções de API Local:** servidor escuta por padrão apenas em `127.0.0.1`, aplica rate-limit em rotas sensíveis (`/api/unlock`, `/api/reveal-seed`, `/api/reset-wallet`), desativa cache HTTP em `/api/*` e impede sobrescrita acidental de carteira existente.
- **Validação Criptográfica Pré-Broadcast:** antes de transmitir transações assinadas pela Ledger ou Cofre OneKey, o servidor valida localmente a assinatura (`recoverAddress` / `verifyMessage`) para evitar envios com PIN/Passphrase incorretos.

---

## Variáveis de Ambiente Opcionais

| Variável | Descrição | Padrão |
| --- | --- | --- |
| `QUAI_RPC_URL` | Endpoint RPC da Quai Network | `https://rpc.quai.network` |
| `QUAI_EXPLORER_URL` | URL base do explorador de blocos | `https://quaiscan.io` |
| `WALLET_DATA_DIR` | Diretório onde o `.env` da carteira é salvo | `./data` |
| `WALLET_SESSION_TIMEOUT_MINUTES` | Minutos de inatividade para auto-bloqueio | `15` |
| `WALLET_TX_WAIT_TIMEOUT_SECONDS` | Tempo máximo aguardando confirmação de bloco | `120` |
| `HOST` | Interface de rede do servidor Web | `127.0.0.1` |
| `PORT` | Porta HTTP da Carteira Web | `3000` |
| `ONEKEY_BRIDGE_URL` | URL local do OneKey Bridge (se utilizado) | `http://127.0.0.1:21320` |

---

## Estrutura do Projeto

```text
├── main.js                   # Ponto de entrada da Carteira CLI
├── setup.js                  # Assistente de configuração inicial (CLI)
├── wallet.js                 # Operações interativas da Carteira CLI
├── server.js                 # Backend Express 5 + APIs REST da Carteira Web
├── core/
│   ├── config.js             # Configurações, caminhos e constantes
│   ├── crypto.js             # AES-256-GCM / PBKDF2-HMAC-SHA512 (200k rounds)
│   ├── storage.js            # Persistência segura (.env) para Software, Ledger, OneKey e Vault
│   ├── quai.js               # Derivação BIP-44 (994'), saldos, gas, Protobuf TX e QuaiScan (v1 + fallback v2)
│   ├── qi.js                 # Motor Qi Pelagus 1.0 (BIP-44 969', BIP-47, Mailbox, QUAI⇄Qi, Lote Ideal, wQI)
│   ├── qi-intervals.js       # Conversões em lotes multi-bloco (~15m / Prime Block) p/ Software e Ledger
│   ├── ledger-qi.js          # Motor Qi 100% Ledger watch-only xpub + ECDH + Schnorr/MuSig2
│   ├── ledger-protocol.js    # Protocolo WebHID + JS SCP + App Quai (EVM) + App Quai Qi (UMD)
│   ├── ledger-node-hid.js    # Transporte USB HID nativo em Node.js (node-hid) para o CLI
│   ├── onekey-protocol.js    # Protocolo OneKey V1 (WebUSB, BLE, Bridge, EIP-191) (UMD)
│   ├── vault.js              # Deploy, inspeção on-chain e relay do QuaiOneKeyVault
│   ├── vault-artifact.json   # Artefato compilado (Solidity 0.8.19 / London + IPFS CIDv0)
│   └── qrcode.js             # Gerador QR Code ISO/IEC 18004 puro (Canvas + ASCII)
├── routes/
│   ├── wallet.js             # Rotas Express da carteira Software, saldos, envio e histórico
│   ├── hardware.js           # Rotas Express de OneKey, Bridge Proxy, Vault e Ledger QUAI
│   └── qi.js                 # Rotas Express de Qi, Lote Ideal, Intervalos Multi-Bloco, wQI e Ledger Quai Qi
├── ledger-app-qi/            # Código-fonte BOLOS C v1.2.0 do app Ledger "Quai Qi" (969' + BIP-47 + MuSig2 + INS 0x08)
├── contracts/
│   └── QuaiOneKeyVault.sol   # Smart contract imutável do Cofre OneKey (EIP-191)
├── scripts/
│   └── compile-vault.js      # Compilador solc 0.8.19 (evmVersion: london)
├── public/
│   ├── index.html            # Interface Web (Setup, Dashboard, Modais)
│   ├── app.js                # Lógica frontend, i18n (PT/EN), Tema Dark/Light e 3D Canvas
│   ├── qi-ui.js              # Controlador UI da aba Qi (Software, Ledger Quai Qi, Lotes, wQI e Companion)
│   ├── santa-climber.js      # Animação festiva opcional de Papai Noel nas caixas após Enter Wallet
│   ├── style.css             # Tema Cyber-HUD (Dark & Light) + scrollbars customizadas
│   └── ledger-apps/          # Binários APDU dos apps "Quai" (preservado) e "Quai Qi" v1.2.0 (Nano S+, Flex, Stax)
├── locales/                  # Traduções da CLI (pt.js / en.js)
└── test/
    ├── core.test.js          # Suíte unitária criptográfica, hardware, Qi e traduções (37 testes)
    └── server.test.js        # Suíte HTTP de integração, CSRF, Ledger prepare/broadcast e intervalos (9 testes)
```

---

## Testes Automatizados

O projeto possui uma suíte nativa (`node --test`, sem frameworks externos) com **46 testes** cobrindo criptografia AES-GCM/CBC, derivação Quai BIP-44 (`994'`) e Qi (`969'` / BIP-47), QR Code, protocolo OneKey (USB/BLE), protocolo Ledger (SHA-256, AES-128-CBC, secp256k1 ECDH/ECDSA, SCP v3, framing HID, assinatura Protobuf e `Quai Qi` APDU), contrato Vault, CSRF, rotas HTTP, fallback QuaiScan v2, intervalos multi-bloco e paridade 100% de traduções PT/EN:

```bash
npm test
```

Para recompilar o contrato do Cofre OneKey (se editar `contracts/QuaiOneKeyVault.sol`):

```bash
node scripts/compile-vault.js
```

---

## Remover / Resetar Carteira

- **Pela Web:** Configurações (`⚙️`) → **Excluir Dados da Carteira**.
- **Pelo CLI:** Menu Principal → **Excluir / Resetar Carteira**.
- **Manualmente:** remova o arquivo `data/.env`.

---

## Doações

**QUAI (Cyprus-1):** `0x003004CfEe0486557A646b7C2e117a42ee1A104f`

---

## Aviso Legal (Disclaimer)

⚠️ **Este projeto foi criado para fins educacionais e experimentais e não passou por auditoria profissional de segurança.**

Use por sua conta e risco. Sempre faça backup offline da sua frase semente e teste primeiro com valores pequenos antes de movimentar saldos relevantes. Os autores não se responsabilizam por eventuais perdas de fundos.
