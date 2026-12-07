// public/qi-ui.js
// Pelagus-compatible Qi UTXO + BIP-47 Payment Code + QUAI <-> Qi Conversion + Wrapped Qi (wQI) UI controller

(function () {
    const QUAI_QI_LATEST_VER = '1.2.0';
    const LEDGER_QI_VER_STORAGE_KEY = 'quai_qi_ledger_app_ver';
    const TOTAL_LOCKUP_BLOCKS = 241920; // ~14 days at ~5s/block

    function readStoredQiAppVer() {
        try { return localStorage.getItem(LEDGER_QI_VER_STORAGE_KEY) || ''; } catch (_) { return ''; }
    }

    function compareSemver(a, b) {
        const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
        const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
        for (let i = 0; i < 3; i++) {
            if ((pa[i] || 0) > (pb[i] || 0)) return 1;
            if ((pa[i] || 0) < (pb[i] || 0)) return -1;
        }
        return 0;
    }

    const qiState = {
        activeLedger: 'quai', // 'quai' | 'qi'
        mode: 'software',     // 'software' | 'ledger-qi' | 'companion' | 'hardware-no-qi'
        qiUnlocked: false,
        hasLedgerQi: false,
        ledgerQiSlots: { main: null, derived: null },
        ledgerQiAppVersion: readStoredQiAppVer(),
        hasCompanionQi: false,
        activeSlot: 'main',   // 'main' | 'derived' | 'companion'
        slots: { main: null, derived: null, companion: null },
        wqi: { main: null, derived: null },
        convertDirection: 'quai-to-qi', // 'quai-to-qi' | 'qi-to-quai'
        convertFeeEstimate: null,
        optimalBatchCache: {},
        intervalPlans: [],
        intervalPollTimer: null,
        notifiedIntervalBatches: new Set(),
        wrapMode: 'wrap',               // 'wrap' | 'unwrap'
        companionAction: 'create',      // 'create' | 'restore'
        quoteTimer: null
    };

    function saveKnownLedgerQiVersion(ver) {
        if (!ver) return;
        const clean = String(ver).replace(/^v/i, '').trim();
        if (!/^\d+\.\d+\.\d+/.test(clean)) return;
        qiState.ledgerQiAppVersion = clean;
        try { localStorage.setItem(LEDGER_QI_VER_STORAGE_KEY, clean); } catch (_) {}
        renderQiDashboard();
    }

    const QI_DENOM_LABELS = [
        '0.001', '0.005', '0.01', '0.05', '0.1', '0.5',
        '1', '5', '10', '20', '100', '1,000', '10,000', '100,000', '1,000,000'
    ];

    function bridge() {
        return window.QuaiWalletBridge || {};
    }

    function lang() {
        return bridge().getLang ? bridge().getLang() : 'pt';
    }

    function tr(key) {
        return bridge().t ? bridge().t(key) : key;
    }

    function toast(msg, type = 'info', link = null) {
        if (bridge().showToast) bridge().showToast(msg, type, link);
    }

    function walletState() {
        return bridge().getState ? bridge().getState() : {};
    }

    function getCurrentSlotKey() {
        if (qiState.mode === 'companion') return 'companion';
        return qiState.activeSlot === 'derived' ? 'derived' : 'main';
    }

    function getCurrentSlotData() {
        const key = getCurrentSlotKey();
        return qiState.slots[key] || {
            paymentCode: null,
            receiveAddress: null,
            spendableQi: '0',
            lockedQi: '0',
            totalQi: '0',
            utxoCount: 0,
            openChannels: [],
            syncedAt: null,
            recentTxs: []
        };
    }

    function isOneKeyOnlyMode() {
        const ws = walletState();
        return Boolean(ws.isHardware && !ws.isLedger);
    }

    function switchLedger(ledger) {
        if (isOneKeyOnlyMode()) {
            qiState.activeLedger = 'quai';
        } else {
            qiState.activeLedger = ledger === 'qi' ? 'qi' : 'quai';
        }
        const quaiView = document.getElementById('quaiLedgerView');
        const qiView = document.getElementById('qiLedgerView');
        const btnQuai = document.getElementById('btnSwitchLedgerQuai');
        const btnQi = document.getElementById('btnSwitchLedgerQi');

        if (quaiView) quaiView.classList.toggle('hidden', qiState.activeLedger !== 'quai');
        if (qiView) qiView.classList.toggle('hidden', qiState.activeLedger !== 'qi');
        if (btnQuai) btnQuai.classList.toggle('active', qiState.activeLedger === 'quai');
        if (btnQi) btnQi.classList.toggle('active', qiState.activeLedger === 'qi');

        if (qiState.activeLedger === 'qi') {
            refreshQiStatus();
        }
    }

    async function refreshQiStatus() {
        const ws = walletState();
        if (!ws.configured) return;
        const switcherBar = document.querySelector('.ledger-switcher-bar');
        if (isOneKeyOnlyMode()) {
            switcherBar?.classList.add('hidden');
            switchLedger('quai');
            return;
        }
        switcherBar?.classList.remove('hidden');
        try {
            const [res, intRes] = await Promise.all([
                fetch('/api/qi/status', { cache: 'no-store' }),
                fetch('/api/qi/intervals', { cache: 'no-store' }).catch(() => null)
            ]);
            const data = await res.json();
            if (data.error) return;
            if (intRes && intRes.ok) {
                const intData = await intRes.json().catch(() => null);
                if (intData && Array.isArray(intData.plans)) {
                    qiState.intervalPlans = intData.plans;
                }
            }

            qiState.mode = data.mode || 'software';
            qiState.qiUnlocked = Boolean(data.qiUnlocked);
            qiState.hasLedgerQi = Boolean(data.hasLedgerQi);
            qiState.ledgerQiSlots = data.ledgerQiSlots || { main: null, derived: null };
            qiState.hasCompanionQi = Boolean(data.hasCompanionQi);
            qiState.slots = data.slots || { main: null, derived: null, companion: null };
            qiState.wqi = data.wqi || { main: null, derived: null };

            if (qiState.mode === 'companion') {
                qiState.activeSlot = 'companion';
            } else if (qiState.mode === 'ledger-qi') {
                if (qiState.activeSlot === 'companion') qiState.activeSlot = 'main';
                if (qiState.activeSlot === 'main' && !qiState.ledgerQiSlots.main && qiState.ledgerQiSlots.derived) {
                    qiState.activeSlot = 'derived';
                }
            } else if (qiState.activeSlot === 'companion') {
                qiState.activeSlot = 'main';
            }

            renderQiDashboard();
            renderIntervalPlans();
            syncIntervalPollTimer();
        } catch (err) {
            console.warn('Qi status error:', err);
        }
    }

    function renderQiDashboard() {
        if (isOneKeyOnlyMode()) {
            document.querySelector('.ledger-switcher-bar')?.classList.add('hidden');
            document.getElementById('qiLedgerView')?.classList.add('hidden');
            document.getElementById('quaiLedgerView')?.classList.remove('hidden');
            return;
        }
        const slot = getCurrentSlotData();
        const ws = walletState();
        const noNativeQi = qiState.mode === 'hardware-no-qi';

        // Wrapped Qi (wQI) totals
        const mainWqi = qiState.wqi.main;
        const derivedWqi = qiState.wqi.derived;
        const mainWqiNum = parseFloat(mainWqi?.balanceWqi || '0');
        const derivedWqiNum = parseFloat(derivedWqi?.balanceWqi || '0');
        const totalWqi = (mainWqiNum + derivedWqiNum).toFixed(4).replace(/\.?0+$/, '') || '0';

        // Top ledger pill
        const tabPill = document.getElementById('qiLedgerTabPill');
        if (tabPill) {
            if (noNativeQi || (parseFloat(slot.spendableQi || '0') === 0 && (mainWqiNum + derivedWqiNum) > 0)) {
                tabPill.textContent = `${totalWqi} wQI`;
            } else {
                tabPill.textContent = `${slot.spendableQi || '0'} Qi`;
            }
        }

        // Ledger Native Qi ("Quai Qi" App) setup card — visible in Ledger mode whenever native Ledger Qi isn't linked yet
        const ledgerQiCard = document.getElementById('ledgerQiSetupCard');
        if (ledgerQiCard) {
            ledgerQiCard.classList.toggle('hidden', !(ws.isLedger && !qiState.hasLedgerQi));
        }

        // Collapsible advanced companion notice (only in pure Ledger/Hardware mode)
        const hwNotice = document.getElementById('qiHardwareNoticeBox');
        if (hwNotice) {
            hwNotice.classList.toggle('hidden', !noNativeQi);
        }

        // Hide empty Native Qi card in pure Ledger mode and make wQI card clean full-width!
        const nativeCard = document.getElementById('qiNativeAccountCard');
        const cardsGrid = document.getElementById('qiCardsGrid');
        if (nativeCard) nativeCard.classList.toggle('hidden', noNativeQi);
        if (cardsGrid) cardsGrid.classList.toggle('single-col', noNativeQi);

        // Hero Balance Header: in pure Ledger mode, highlight wQI balance cleanly instead of "0 Qi / Not synced"
        const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        const heroLabel = document.getElementById('qiHeroBalanceLabel');
        const heroCurrency = document.getElementById('qiHeroCurrency');
        const nativeStatsRow = document.getElementById('qiNativeStatsRow');
        const ledgerOnlyStatsRow = document.getElementById('qiLedgerOnlyStatsRow');
        if (noNativeQi) {
            if (heroLabel) heroLabel.textContent = lang() === 'pt' ? 'Saldo Wrapped Qi (100% Ledger • 1:1 Qi)' : 'Wrapped Qi Balance (100% Ledger • 1:1 Qi)';
            if (heroCurrency) heroCurrency.textContent = 'wQI';
            setEl('qiSpendableVal', totalWqi);
            nativeStatsRow?.classList.add('hidden');
            ledgerOnlyStatsRow?.classList.remove('hidden');
        } else {
            if (heroLabel) heroLabel.textContent = tr('qiSpendableLabel');
            if (heroCurrency) heroCurrency.textContent = 'Qi';
            setEl('qiSpendableVal', slot.spendableQi || '0');
            nativeStatsRow?.classList.remove('hidden');
            ledgerOnlyStatsRow?.classList.add('hidden');
        }

        setEl('qiLockedVal', slot.lockedQi || '0');
        setEl('qiUtxoCountVal', String(slot.utxoCount || 0));

        const syncText = document.getElementById('qiLastSyncText');
        if (syncText) {
            if (slot.syncedAt) {
                syncText.textContent = new Date(slot.syncedAt).toLocaleTimeString(lang() === 'pt' ? 'pt-BR' : 'en-US');
            } else {
                syncText.textContent = tr('qiNeverSynced');
            }
        }

        // Hide native-only action buttons in pure Ledger mode (zero clutter / zero disabled buttons!)
        ['btnOpenQiSend', 'btnQiFullScan', 'btnQiAggregate', 'btnQuickWrapQi'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn) btn.classList.toggle('hidden', noNativeQi);
        });

        // Slot switcher visibility (Software or Ledger Native Qi when both slots are linked)
        const slotGroup = document.getElementById('qiSlotSwitchGroup');
        if (slotGroup) {
            const showSlots = qiState.mode === 'software'
                || (qiState.mode === 'ledger-qi' && Boolean(qiState.ledgerQiSlots?.main && qiState.ledgerQiSlots?.derived));
            slotGroup.classList.toggle('hidden', !showSlots);
            document.getElementById('btnQiSlotMain')?.classList.toggle('active', qiState.activeSlot === 'main');
            document.getElementById('btnQiSlotDerived')?.classList.toggle('active', qiState.activeSlot === 'derived');
        }

        const badge = document.getElementById('qiAccountBadge');
        if (badge) {
            if (qiState.mode === 'ledger-qi') {
                const slotTag = qiState.activeSlot === 'derived' ? 'PIN 2' : 'PIN 1';
                badge.textContent = lang() === 'pt'
                    ? `🔐 Qi Nativo 100% Ledger (${slotTag} • App "Quai Qi" 969' + BIP-47)`
                    : `🔐 100% Native Ledger Qi (${slotTag} • "Quai Qi" App 969' + BIP-47)`;
            } else if (qiState.mode === 'companion') {
                badge.textContent = lang() === 'pt'
                    ? '◈ Carteira Qi Complementar (BIP-44 969\' • BIP-47)'
                    : '◈ Companion Qi Wallet (BIP-44 969\' • BIP-47)';
            } else {
                badge.textContent = tr('qiNativeBadge');
            }
        }

        const scanBip47Btn = document.getElementById('btnScanLedgerBip47');
        if (scanBip47Btn) {
            const unscanned = slot.unscannedMailboxSenders || qiState.ledgerQiSlots?.[getCurrentSlotKey()]?.unscannedMailboxSenders || [];
            scanBip47Btn.classList.toggle('hidden', !(qiState.mode === 'ledger-qi' && unscanned.length > 0));
            if (unscanned.length > 0) {
                scanBip47Btn.textContent = lang() === 'pt'
                    ? `📡 Escanear ${unscanned.length} Canal(is) BIP-47 na Ledger`
                    : `📡 Scan ${unscanned.length} BIP-47 Channel(s) on Ledger`;
            }
        }

        const linkDerivedInlineBtn = document.getElementById('btnLinkLedgerQiDerivedInline');
        if (linkDerivedInlineBtn) {
            linkDerivedInlineBtn.classList.toggle(
                'hidden',
                !(qiState.mode === 'ledger-qi' && !qiState.ledgerQiSlots?.derived)
            );
        }

        const verTagEl = document.getElementById('qiLedgerAppVersionTag');
        if (verTagEl) {
            if (qiState.mode === 'ledger-qi') {
                const knownVer = qiState.ledgerQiAppVersion;
                const isOutdated = knownVer ? compareSemver(knownVer, QUAI_QI_LATEST_VER) < 0 : true;
                verTagEl.classList.remove('hidden');
                verTagEl.classList.toggle('outdated', isOutdated);
                if (knownVer) {
                    verTagEl.textContent = isOutdated
                        ? (lang() === 'pt' ? `Quai Qi v${knownVer} (Atualizar → v${QUAI_QI_LATEST_VER})` : `Quai Qi v${knownVer} (Update → v${QUAI_QI_LATEST_VER})`)
                        : `Quai Qi v${knownVer}`;
                } else {
                    verTagEl.textContent = lang() === 'pt'
                        ? `Quai Qi (v${QUAI_QI_LATEST_VER} disponível)`
                        : `Quai Qi (v${QUAI_QI_LATEST_VER} available)`;
                }
            } else {
                verTagEl.classList.add('hidden');
            }
        }

        const upgradeCardBtn = document.getElementById('btnUpgradeQuaiQiCard');
        if (upgradeCardBtn) {
            const knownVer = qiState.ledgerQiAppVersion;
            const upToDate = knownVer && compareSemver(knownVer, QUAI_QI_LATEST_VER) >= 0;
            upgradeCardBtn.classList.toggle('hidden', qiState.mode !== 'ledger-qi');
            if (qiState.mode === 'ledger-qi') {
                upgradeCardBtn.textContent = upToDate
                    ? (lang() === 'pt' ? `🔄 Reinstalar "Quai Qi" v${QUAI_QI_LATEST_VER} (SCP)` : `🔄 Reinstall "Quai Qi" v${QUAI_QI_LATEST_VER} (SCP)`)
                    : (lang() === 'pt' ? `⬆️ Atualizar App "Quai Qi" → v${QUAI_QI_LATEST_VER} (SCP)` : `⬆️ Update "Quai Qi" App → v${QUAI_QI_LATEST_VER} (SCP)`);
            }
        }

        const unlinkLedgerQiBtn = document.getElementById('btnUnlinkLedgerQi');
        if (unlinkLedgerQiBtn) {
            unlinkLedgerQiBtn.classList.toggle('hidden', qiState.mode !== 'ledger-qi');
        }

        const removeCompBtn = document.getElementById('btnRemoveCompanionQi');
        if (removeCompBtn) {
            removeCompBtn.classList.toggle('hidden', qiState.mode !== 'companion');
        }

        // Payment Code & Receive Address (Native Qi card)
        const pcText = slot.paymentCode || (lang() === 'pt' ? 'Clique em Sincronizar para derivar' : 'Click Sync to derive');
        const addrText = slot.receiveAddress || '—';
        setEl('qiPaymentCodeText', pcText);
        setEl('qiReceiveAddressText', addrText);
        setEl('qiChannelsCount', String((slot.openChannels || []).length));

        // UTXO Denomination Chips + Lockup block status & progress bar
        const denomBox = document.getElementById('qiDenominationsBox');
        const denomChips = document.getElementById('qiDenomChips');
        const lockupStatus = document.getElementById('qiLockupStatusText');
        const lockupProgWrap = document.getElementById('qiLockupProgressWrap');
        const lockupProgPct = document.getElementById('qiLockupProgressPct');
        const lockupProgFill = document.getElementById('qiLockupProgressFill');
        const dist = slot.denominationDistribution || {};
        const distEntries = Object.entries(dist)
            .map(([idx, cnt]) => ({ idx: Number(idx), count: Number(cnt) }))
            .filter(e => e.count > 0)
            .sort((a, b) => b.idx - a.idx);
        if (denomBox && denomChips) {
            if (distEntries.length > 0 && !noNativeQi) {
                denomChips.innerHTML = distEntries.map(e => {
                    const label = QI_DENOM_LABELS[e.idx] || `#${e.idx}`;
                    return `<span class="qi-denom-chip">${label} Qi <strong>×${e.count}</strong></span>`;
                }).join('');
                if (lockupStatus) {
                    if (slot.nearestUnlockBlock && slot.blockNumber && Number(slot.nearestUnlockBlock) > Number(slot.blockNumber)) {
                        const remBlocks = Number(slot.nearestUnlockBlock) - Number(slot.blockNumber);
                        const approxHours = Math.max(1, Math.round((remBlocks * 5) / 3600));
                        const approxStr = approxHours >= 48
                            ? `~${(approxHours / 24).toFixed(1)}d`
                            : `~${approxHours}h`;
                        lockupStatus.textContent = lang() === 'pt'
                            ? `🔒 ${slot.lockedUtxoCount || 1} UTXO(s) até bloco #${slot.nearestUnlockBlock} (${remBlocks} blocos / ${approxStr})`
                            : `🔒 ${slot.lockedUtxoCount || 1} UTXO(s) until block #${slot.nearestUnlockBlock} (${remBlocks} blocks / ${approxStr})`;
                        lockupStatus.classList.remove('hidden');
                        if (lockupProgWrap && lockupProgPct && lockupProgFill) {
                            const elapsed = Math.max(0, TOTAL_LOCKUP_BLOCKS - remBlocks);
                            const pct = Math.min(99, Math.max(1, Math.round((elapsed / TOTAL_LOCKUP_BLOCKS) * 100)));
                            lockupProgPct.textContent = `${pct}% (${approxStr})`;
                            lockupProgFill.style.width = `${pct}%`;
                            lockupProgWrap.classList.remove('hidden');
                        }
                    } else {
                        lockupStatus.classList.add('hidden');
                        lockupProgWrap?.classList.add('hidden');
                    }
                }
                denomBox.classList.remove('hidden');
            } else {
                denomBox.classList.add('hidden');
                lockupProgWrap?.classList.add('hidden');
            }
        }

        // Wrapped Qi (wQI) Card — populate live balances + visible 0x00... Ledger/QUAI receive addresses!
        setEl('wqiTotalVal', totalWqi);
        setEl('wqiMainBalanceVal', `${mainWqi?.balanceWqi || '0'} wQI`);
        setEl('wqiDerivedBalanceVal', `${derivedWqi?.balanceWqi || '0'} wQI`);

        const explorerBase = `${ws.explorerUrl || 'https://quaiscan.io'}/address/`;
        const mainBox = document.getElementById('wqiMainAddrBox');
        if (mainBox) mainBox.classList.toggle('hidden', !ws.mainAddress);
        setEl('wqiMainAddressText', ws.mainAddress || '—');
        const mainExpLink = document.getElementById('wqiMainExplorerLink');
        if (mainExpLink) mainExpLink.href = ws.mainAddress ? (explorerBase + ws.mainAddress) : '#';

        const derivedWqiRow = document.getElementById('wqiDerivedRow');
        if (derivedWqiRow) derivedWqiRow.classList.toggle('hidden', !ws.derivedAddress);
        setEl('wqiDerivedAddressText', ws.derivedAddress || '—');
        const derivedExpLink = document.getElementById('wqiDerivedExplorerLink');
        if (derivedExpLink) derivedExpLink.href = ws.derivedAddress ? (explorerBase + ws.derivedAddress) : '#';

        const mainPending = BigInt(mainWqi?.pendingDepositWei || '0');
        const derivedPending = BigInt(derivedWqi?.pendingDepositWei || '0');
        const hasPending = mainPending > 0n || derivedPending > 0n;
        const pendingRow = document.getElementById('wqiPendingDepositRow');
        if (pendingRow) {
            pendingRow.classList.toggle('hidden', !hasPending);
            if (hasPending) {
                const pendingLabel = mainPending > 0n
                    ? `${mainWqi.pendingDepositWqi} wQI`
                    : `${derivedWqi.pendingDepositWqi} wQI`;
                setEl('wqiPendingDepositVal', pendingLabel);
            }
        }

        // Recent Qi Activity
        renderQiActivity(slot.recentTxs || []);
    }

    function renderQiActivity(txs) {
        const tbody = document.getElementById('qiActivityTableBody');
        if (!tbody) return;
        if (!txs || txs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-state">${tr('qiNoActivity')}</td></tr>`;
            return;
        }
        const typeLabels = {
            'send-qi': lang() === 'pt' ? 'Envio Qi' : 'Send Qi',
            'send-wqi': lang() === 'pt' ? 'Envio wQI' : 'Send wQI',
            'claim-wqi': lang() === 'pt' ? 'Resgate wQI' : 'Claim wQI',
            'convert-quai-to-qi': 'QUAI ➔ Qi',
            'convert-qi-to-quai': 'Qi ➔ QUAI',
            'wrap-qi': 'Wrap Qi ➔ wQI',
            'unwrap-wqi': 'Unwrap wQI ➔ Qi',
            'aggregate-qi': lang() === 'pt' ? 'Agregação UTXO' : 'UTXO Aggregate'
        };
        const statusLabels = {
            pending: lang() === 'pt' ? '⏳ Aguardando pool/bloco' : '⏳ Awaiting pool/block',
            lockup: lang() === 'pt' ? '🔒 Lockup (~2 sem.)' : '🔒 Lockup (~2 wks)',
            reverted: lang() === 'pt' ? '↩️ Revertida (Reembolso Slippage)' : '↩️ Reverted (Slippage Refund)',
            refunded: lang() === 'pt' ? '↩️ Revertida (Reembolsada)' : '↩️ Reverted (Refunded)',
            confirmed: lang() === 'pt' ? '✅ Confirmada' : '✅ Confirmed'
        };
        tbody.innerHTML = txs.map(tx => {
            const label = typeLabels[tx.type] || tx.type || 'Qi';
            const shortHash = tx.hash ? `${tx.hash.slice(0, 10)}...${tx.hash.slice(-6)}` : '-';
            const blkTag = tx.blockNumber ? ` <small class="field-hint">#${tx.blockNumber}</small>` : '';
            const shortTo = tx.to ? (tx.to.length > 22 ? `${tx.to.slice(0, 10)}...${tx.to.slice(-6)}` : tx.to) : '-';
            const dateStr = tx.timestamp ? new Date(tx.timestamp).toLocaleString(lang() === 'pt' ? 'pt-BR' : 'en-US') : '-';
            const statusText = tx.status ? (statusLabels[tx.status] || tx.status) : statusLabels.confirmed;
            const isReverted = tx.status === 'reverted' || tx.status === 'refunded';
            const badgeClass = isReverted ? 'reverted' : (tx.status === 'pending' ? 'pending' : 'received');
            const valClass = isReverted ? 'field-hint' : 'tx-val-received';
            const amountText = isReverted
                ? `${tx.amount || '-'} <small>(${lang() === 'pt' ? 'revertido' : 'reverted'})</small>`
                : (tx.convertedQi ? `${tx.amount || '-'} <small>(+${tx.convertedQi} Qi)</small>` : (tx.amount || '-'));
            const link = tx.explorerUrl || `https://quaiscan.io/tx/${tx.hash}`;
            return `
                <tr>
                    <td><span class="tx-badge ${badgeClass}">${label}</span></td>
                    <td><a href="${link}" target="_blank" rel="noopener" class="tx-hash-link" title="${tx.hash || ''}">${shortHash}</a>${blkTag}</td>
                    <td><code class="field-hint" style="font-size:0.78rem;" title="${tx.to || ''}">${shortTo}</code></td>
                    <td class="${valClass}">${amountText}</td>
                    <td style="color:var(--text-muted); font-size:0.75rem;"><div>${dateStr}</div><div>${statusText}</div></td>
                </tr>
            `;
        }).join('');
    }

    function playPrimeBlockChime() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            [587.33, 880].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.14);
                gain.gain.setValueAtTime(0.08, now + idx * 0.14);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.14);
                osc.stop(now + idx * 0.14 + 0.38);
            });
            setTimeout(() => { try { ctx.close(); } catch (_) {} }, 1000);
        } catch (_) {}
    }

    function checkPrimeBlockBatchAlerts() {
        const now = Date.now();
        for (const plan of (qiState.intervalPlans || [])) {
            if (plan.mode !== 'ledger' || plan.status !== 'waiting_ledger') continue;
            if ((plan.executedCount || 0) <= 0) continue; // Batch #1 is signed immediately on creation
            if (!plan.nextRunAt || Number(plan.nextRunAt) > now) continue;
            const key = `${plan.id}:${plan.executedCount}`;
            if (qiState.notifiedIntervalBatches.has(key)) continue;
            qiState.notifiedIntervalBatches.add(key);

            const batchNum = (plan.executedCount || 0) + 1;
            const msg = lang() === 'pt'
                ? `🔔 Prime Block liberado! Lote #${batchNum}/${plan.transactionCount} (${plan.amountPerTx}) pronto para assinar na Ledger.`
                : `🔔 Prime Block ready! Batch #${batchNum}/${plan.transactionCount} (${plan.amountPerTx}) ready to sign on Ledger.`;
            toast(msg, 'info');
            playPrimeBlockChime();
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                try { new Notification('Quai Wallet • Prime Block', { body: msg }); } catch (_) {}
            }
        }
    }

    async function handleQuickReconcileActivity() {
        const btn = document.getElementById('btnQiReconcileActivity');
        if (btn) btn.disabled = true;
        try {
            const res = await fetch('/api/qi/reconcile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slot: getCurrentSlotKey(), includeHistoryImport: true })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            await refreshQiStatus();
            toast(
                lang() === 'pt'
                    ? `Status Qi atualizado (${(data.recentTxs || []).length} registros).`
                    : `Qi activity status refreshed (${(data.recentTxs || []).length} entries).`,
                'success'
            );
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        } finally {
            if (btn) btn.disabled = false;
        }
    }

    function syncIntervalPollTimer() {
        checkPrimeBlockBatchAlerts();
        const hasActive = (qiState.intervalPlans || []).some(p => p.status === 'running' || p.status === 'waiting_ledger');
        if (hasActive && !qiState.intervalPollTimer) {
            qiState.intervalPollTimer = setInterval(() => {
                if (qiState.activeLedger === 'qi') {
                    refreshQiStatus();
                } else {
                    checkPrimeBlockBatchAlerts();
                }
            }, 10000);
        } else if (!hasActive && qiState.intervalPollTimer) {
            clearInterval(qiState.intervalPollTimer);
            qiState.intervalPollTimer = null;
        }
    }

    async function signLedgerIntervalBatch(plan) {
        if (!plan) return null;
        if (plan.direction === 'qi-to-quai') {
            const finalData = await signAndBroadcastLedgerQiTx({
                slot: plan.slot || getCurrentSlotKey(),
                mode: 'convert-to-quai',
                amount: plan.amountPerTx,
                toQuaiAddress: plan.toAddress,
                maxSlippageBps: plan.maxSlippageBps,
                bannerId: 'qiCardLedgerBanner',
                bannerTextId: 'qiCardLedgerBannerText'
            });
            await fetch(`/api/qi/intervals/${encodeURIComponent(plan.id)}/record-tx`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hash: finalData.hash, amount: plan.amountPerTx, explorerUrl: finalData.explorerUrl })
            });
            return finalData;
        }

        const cRes = await fetch('/api/qi/convert', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                direction: 'quai-to-qi',
                slot: plan.slot || getCurrentSlotKey(),
                quaiSource: plan.quaiSource || 'main',
                toAddress: plan.toAddress,
                amount: plan.amountPerTx,
                maxSlippageBps: plan.maxSlippageBps
            })
        });
        const cData = await cRes.json();
        if (cData.error) throw new Error(cData.error);
        if (!cData.requiresLedgerSign || !cData.ledgerTxParams) {
            throw new Error('Ledger signing params missing.');
        }
        const bData = await signAndBroadcastViaLedger(
            cData.ledgerTxParams,
            'qiCardLedgerBanner',
            'qiCardLedgerBannerText'
        );
        await fetch(`/api/qi/intervals/${encodeURIComponent(plan.id)}/record-tx`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hash: bData.hash, amount: plan.amountPerTx, explorerUrl: bData.explorerUrl })
        });
        return bData;
    }

    function renderIntervalPlans() {
        const panel = document.getElementById('qiRunningIntervalsPanel');
        const listEl = document.getElementById('qiRunningIntervalsList');
        if (!panel || !listEl) return;

        const visible = (qiState.intervalPlans || []).slice(0, 6);
        if (visible.length === 0) {
            panel.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }

        panel.classList.remove('hidden');
        listEl.innerHTML = visible.map(plan => {
            const pct = Math.min(100, Math.round(((plan.executedCount || 0) / Math.max(1, plan.transactionCount || 1)) * 100));
            const asset = plan.direction === 'qi-to-quai' ? 'Qi' : 'QUAI';
            const dirLabel = plan.direction === 'qi-to-quai' ? 'Qi ➔ QUAI' : 'QUAI ➔ Qi';
            const isActive = plan.status === 'running' || plan.status === 'waiting_ledger';
            const statusMap = {
                running: lang() === 'pt' ? '⏱️ Em andamento (auto)' : '⏱️ Running (auto)',
                waiting_ledger: lang() === 'pt' ? '🔐 Aguardando assinatura Ledger' : '🔐 Awaiting Ledger sign',
                completed: lang() === 'pt' ? '✅ Concluído' : '✅ Completed',
                cancelled: lang() === 'pt' ? '✖ Cancelado' : '✖ Cancelled',
                failed: lang() === 'pt' ? '❌ Falhou' : '❌ Failed'
            };
            const remMs = plan.nextRunAt ? Math.max(0, Number(plan.nextRunAt) - Date.now()) : 0;
            const remMin = Math.floor(remMs / 60000);
            const remSec = Math.floor((remMs % 60000) / 1000);
            const countdownStr = isActive && plan.nextRunAt
                ? (remMs > 0
                    ? (lang() === 'pt'
                        ? `Próxima janela Prime Block: ${String(remMin).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`
                        : `Next Prime Block window: ${String(remMin).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`)
                    : (lang() === 'pt' ? 'Pronto para o próximo lote!' : 'Ready for next batch!'))
                : '';
            const lastTx = Array.isArray(plan.transactions) && plan.transactions.length > 0
                ? plan.transactions[plan.transactions.length - 1]
                : null;
            const errNote = plan.lastError ? `<small class="field-hint" style="color:#ffd57a;">${plan.lastError}</small>` : '';
            const signBtnHtml = (plan.mode === 'ledger' && plan.status === 'waiting_ledger')
                ? `<button type="button" class="btn btn-qi btn-xs btn-interval-sign" data-plan-id="${plan.id}">🔐 ${lang() === 'pt' ? `Assinar Lote #${(plan.executedCount || 0) + 1}/${plan.transactionCount}` : `Sign Batch #${(plan.executedCount || 0) + 1}/${plan.transactionCount}`}</button>`
                : '';
            const cancelBtnHtml = isActive
                ? `<button type="button" class="btn btn-ghost btn-xs text-danger btn-interval-cancel" data-plan-id="${plan.id}">✖ ${lang() === 'pt' ? 'Cancelar' : 'Cancel'}</button>`
                : '';
            const lastHashHtml = lastTx?.hash
                ? `<a href="${lastTx.explorerUrl || `https://quaiscan.io/tx/${lastTx.hash}`}" target="_blank" rel="noopener" class="tx-hash-link">${lastTx.hash.slice(0, 10)}...${lastTx.hash.slice(-6)} ↗</a>`
                : '';

            return `
                <div class="qi-interval-card">
                    <div class="qi-interval-card-head">
                        <div>
                            <strong>${dirLabel}</strong> • ${plan.executedCount}/${plan.transactionCount} ${lang() === 'pt' ? 'lotes' : 'batches'} (${plan.amountPerTx} ${asset}/lote • ${plan.intervalMinutes} min)
                            <div class="field-hint">${statusMap[plan.status] || plan.status}${countdownStr ? ` • ${countdownStr}` : ''}</div>
                        </div>
                        <div class="qi-interval-card-actions">
                            ${lastHashHtml}
                            ${signBtnHtml}
                            ${cancelBtnHtml}
                        </div>
                    </div>
                    <div class="qi-lockup-progress-bar">
                        <div class="qi-lockup-progress-fill" style="width: ${pct}%;"></div>
                    </div>
                    ${errNote}
                </div>
            `;
        }).join('');

        listEl.querySelectorAll('.btn-interval-cancel').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.planId;
                btn.disabled = true;
                try {
                    await fetch(`/api/qi/intervals/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
                    await refreshQiStatus();
                } catch (err) {
                    toast(`${tr('errorPrefix')}${err.message}`, 'error');
                }
            });
        });

        listEl.querySelectorAll('.btn-interval-sign').forEach(btn => {
            btn.addEventListener('click', async () => {
                const id = btn.dataset.planId;
                const plan = (qiState.intervalPlans || []).find(p => p.id === id);
                if (!plan) return;
                btn.disabled = true;
                try {
                    const bData = await signLedgerIntervalBatch(plan);
                    toast(
                        lang() === 'pt'
                            ? `Lote #${(plan.executedCount || 0) + 1} assinado na Ledger! Hash: ${bData.hash.slice(0, 10)}...`
                            : `Batch #${(plan.executedCount || 0) + 1} signed on Ledger! Hash: ${bData.hash.slice(0, 10)}...`,
                        'success',
                        bData.explorerUrl ? { href: bData.explorerUrl, label: 'QuaiScan ↗' } : null
                    );
                    await refreshQiStatus();
                } catch (err) {
                    toast(`${tr('errorPrefix')}${err.message}`, 'error');
                } finally {
                    btn.disabled = false;
                }
            });
        });
    }

    async function promptPasswordIfNeeded(slot) {
        if (qiState.qiUnlocked) {
            // Still check if derived BIP-39 passphrase is needed for software derived slot
            if (qiState.mode === 'software' && slot === 'derived' && !walletState().hasBip39InSession) {
                const bip39 = window.prompt(lang() === 'pt'
                    ? 'Digite a Passphrase BIP-39 (25ª palavra) para sincronizar a carteira Qi derivada:'
                    : 'Enter your BIP-39 Passphrase (25th word) to sync the derived Qi wallet:');
                if (bip39 === null) return null;
                return { password: undefined, bip39Passphrase: bip39 };
            }
            return { password: undefined, bip39Passphrase: undefined };
        }
        const pwd = window.prompt(lang() === 'pt'
            ? (qiState.mode === 'companion' ? 'Digite a senha da Carteira Qi Complementar:' : 'Digite a senha da sua Carteira para desbloquear o Qi:')
            : (qiState.mode === 'companion' ? 'Enter your Companion Qi Wallet password:' : 'Enter your Wallet password to unlock Qi:'));
        if (!pwd) return null;
        let bip39Passphrase;
        if (qiState.mode === 'software' && slot === 'derived') {
            bip39Passphrase = window.prompt(lang() === 'pt'
                ? 'Digite a Passphrase BIP-39 (25ª palavra):'
                : 'Enter your BIP-39 Passphrase (25th word):') || '';
        }
        return { password: pwd, bip39Passphrase };
    }

    async function handleQiSync(fullScan = false) {
        if (qiState.mode === 'hardware-no-qi') {
            // In pure Ledger mode, refresh wQI balances cleanly!
            const syncBtn = document.getElementById('btnQiSync');
            if (syncBtn) syncBtn.classList.add('rotating');
            await refreshQiStatus();
            if (syncBtn) setTimeout(() => syncBtn.classList.remove('rotating'), 450);
            toast(lang() === 'pt' ? 'Saldos wQI atualizados!' : 'wQI balances refreshed!', 'success');
            return;
        }
        if (qiState.mode === 'ledger-qi') {
            const slot = getCurrentSlotKey();
            const syncBtn = document.getElementById('btnQiSync');
            const scanBtn = document.getElementById('btnQiFullScan');
            if (syncBtn) syncBtn.classList.add('rotating');
            if (scanBtn) scanBtn.disabled = true;
            try {
                toast(lang() === 'pt' ? 'Sincronizando UTXOs Qi da Ledger (watch-only)...' : 'Syncing Ledger Qi UTXOs (watch-only)...', 'info');
                const res = await fetch('/api/ledger/qi/sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ slot })
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error);
                await refreshQiStatus();
                const extraMsg = (data.unscannedMailboxSenders && data.unscannedMailboxSenders.length > 0)
                    ? (lang() === 'pt'
                        ? ` • ${data.unscannedMailboxSenders.length} remetente(s) BIP-47 no Mailbox — clique em Escanear Canais BIP-47 na Ledger!`
                        : ` • ${data.unscannedMailboxSenders.length} BIP-47 sender(s) on Mailbox — click Scan BIP-47 Channels on Ledger!`)
                    : '';
                toast(
                    (lang() === 'pt'
                        ? `Ledger Qi sincronizado! Disponível: ${data.spendableQi} Qi | Bloqueado: ${data.lockedQi} Qi (${data.utxoCount} UTXOs)`
                        : `Ledger Qi synced! Spendable: ${data.spendableQi} Qi | Locked: ${data.lockedQi} Qi (${data.utxoCount} UTXOs)`) + extraMsg,
                    'success'
                );
            } catch (err) {
                toast(`${tr('errorPrefix')}${err.message}`, 'error');
            } finally {
                if (syncBtn) syncBtn.classList.remove('rotating');
                if (scanBtn) scanBtn.disabled = false;
            }
            return;
        }
        const slot = getCurrentSlotKey();
        const creds = await promptPasswordIfNeeded(slot);
        if (!creds) return;

        const syncBtn = document.getElementById('btnQiSync');
        const scanBtn = document.getElementById('btnQiFullScan');
        if (syncBtn) syncBtn.classList.add('rotating');
        if (scanBtn) scanBtn.disabled = true;

        try {
            toast(
                fullScan
                    ? (lang() === 'pt' ? 'Executando Scan completo de UTXOs Qi e Mailbox Pelagus...' : 'Running full Qi UTXO & Pelagus Mailbox scan...')
                    : (lang() === 'pt' ? 'Sincronizando UTXOs Qi...' : 'Syncing Qi UTXOs...'),
                'info'
            );
            const res = await fetch('/api/qi/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slot,
                    fullScan,
                    password: creds.password,
                    bip39Passphrase: creds.bip39Passphrase
                })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);

            qiState.qiUnlocked = true;
            await refreshQiStatus();
            if (bridge().checkWalletStatus) bridge().checkWalletStatus();
            toast(
                lang() === 'pt'
                    ? `Qi sincronizado! Disponível: ${data.spendableQi} Qi | Bloqueado: ${data.lockedQi} Qi (${data.utxoCount} UTXOs)`
                    : `Qi synced! Spendable: ${data.spendableQi} Qi | Locked: ${data.lockedQi} Qi (${data.utxoCount} UTXOs)`,
                'success'
            );
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            toast(`${tr('errorPrefix')}${msg}`, 'error');
        } finally {
            if (syncBtn) syncBtn.classList.remove('rotating');
            if (scanBtn) scanBtn.disabled = false;
        }
    }

    async function handleOpenChannel() {
        const input = document.getElementById('qiOpenChannelInput');
        const paymentCode = (input?.value || '').trim();
        if (!paymentCode.startsWith('PM8T')) {
            toast(lang() === 'pt' ? 'Payment Code BIP-47 inválido (deve começar com PM8T...).' : 'Invalid BIP-47 Payment Code (must start with PM8T...).', 'error');
            return;
        }
        const slot = getCurrentSlotKey();
        if (qiState.mode === 'ledger-qi') {
            await handleLedgerBip47Scan([paymentCode], slot);
            if (input) input.value = '';
            return;
        }
        const creds = await promptPasswordIfNeeded(slot);
        if (!creds) return;

        try {
            const res = await fetch('/api/qi/open-channel', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slot, paymentCode, password: creds.password, bip39Passphrase: creds.bip39Passphrase })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            if (input) input.value = '';
            await refreshQiStatus();
            toast(lang() === 'pt' ? 'Canal BIP-47 aberto e sincronizado!' : 'BIP-47 channel opened and synced!', 'success');
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        }
    }

    async function handleQiAggregate() {
        if (qiState.mode === 'hardware-no-qi') return;
        const ok = window.confirm(
            lang() === 'pt'
                ? 'Agregar UTXOs consolida notas pequenas de Qi em notas maiores (envia uma transação Qi para sua própria carteira). Deseja continuar?'
                : 'Aggregating UTXOs consolidates small Qi denominations into larger ones (broadcasts a self Qi transaction). Continue?'
        );
        if (!ok) return;

        const slot = getCurrentSlotKey();
        if (qiState.mode === 'ledger-qi') {
            try {
                const data = await signAndBroadcastLedgerQiTx({ slot, mode: 'aggregate', maxDenominationAggregate: 6 });
                await refreshQiStatus();
                toast(
                    lang() === 'pt' ? `UTXOs agregados via Ledger! Hash: ${data.hash.slice(0, 10)}...` : `UTXOs aggregated via Ledger! Hash: ${data.hash.slice(0, 10)}...`,
                    'success',
                    data.explorerUrl ? { href: data.explorerUrl, label: 'QuaiScan ↗' } : null
                );
            } catch (err) {
                toast(`${tr('errorPrefix')}${err.message}`, 'error');
            }
            return;
        }
        const creds = await promptPasswordIfNeeded(slot);
        if (!creds) return;

        try {
            const res = await fetch('/api/qi/aggregate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slot, password: creds.password, bip39Passphrase: creds.bip39Passphrase })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            await refreshQiStatus();
            toast(
                lang() === 'pt' ? `UTXOs agregados! Hash: ${data.hash.slice(0, 10)}...` : `UTXOs aggregated! Hash: ${data.hash.slice(0, 10)}...`,
                'success',
                data.explorerUrl ? { href: data.explorerUrl, label: 'QuaiScan ↗' } : null
            );
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        }
    }

    // ============================================================
    // LEDGER WEBHID SIGNING HELPER FOR QI CONVERSION / wQI TXS
    // ============================================================
    function setModalError(boxId, msg) {
        const box = boxId ? document.getElementById(boxId) : null;
        if (!box) return;
        if (!msg) {
            box.textContent = '';
            box.classList.add('hidden');
            return;
        }
        box.textContent = msg;
        box.classList.remove('hidden');
    }

    async function signAndBroadcastViaLedger(ledgerTxParams, bannerId, bannerTextId) {
        if (!window.LedgerProtocol) {
            throw new Error('LedgerProtocol not loaded.');
        }
        const banner = bannerId ? document.getElementById(bannerId) : null;
        const bannerText = bannerTextId ? document.getElementById(bannerTextId) : null;
        const setBanner = (msg) => {
            if (!banner || !bannerText) return;
            if (!msg) { banner.classList.add('hidden'); return; }
            bannerText.textContent = msg;
            banner.classList.remove('hidden');
        };

        let session = null;
        try {
            setBanner(lang() === 'pt' ? 'Conectando à Ledger via WebHID...' : 'Connecting to Ledger via WebHID...');
            const existing = await window.LedgerProtocol.LedgerWebHIDTransport.getPermittedLedgerDevice();
            const device = existing || await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
            const transport = new window.LedgerProtocol.LedgerWebHIDTransport(device);
            session = new window.LedgerProtocol.LedgerQuaiSession(transport, {
                onLog: (m) => { if (m) setBanner(m); }
            });
            await session.connect();

            setBanner(lang() === 'pt' ? 'Preparando transação Protobuf na Quai Cyprus-1...' : 'Preparing Protobuf transaction on Quai Cyprus-1...');
            const prepRes = await fetch('/api/ledger/prepare-tx', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(ledgerTxParams)
            });
            const prepData = await prepRes.json();
            if (prepData.error) throw new Error(prepData.error);

            const tx = prepData.tx;
            const isQiDest = window.LedgerProtocol.isQiScopedAddressHex
                ? window.LedgerProtocol.isQiScopedAddressHex(tx.to)
                : false;
            setBanner(
                isQiDest
                    ? (lang() === 'pt'
                        ? '👀 Confira no visor da Ledger (App Quai Qi v1.1.0+) e aprove nos dois botões!'
                        : '👀 Review on your Ledger screen (Quai Qi v1.1.0+ App) and approve with both buttons!')
                    : (lang() === 'pt'
                        ? '👀 Confira no visor da Ledger (App Quai) e aprove nos dois botões!'
                        : '👀 Review on your Ledger screen (Quai App) and approve with both buttons!')
            );
            const sig = await session.signProtoTransaction(tx.derivationPath, tx.rawTxHex, tx.chainId, { toAddress: tx.to });

            setBanner(lang() === 'pt' ? '✅ Assinado na Ledger! Transmitindo na Cyprus-1...' : '✅ Signed on Ledger! Broadcasting on Cyprus-1...');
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
                        data: tx.data || '0x'
                    },
                    signature: { r: sig.r, s: sig.s, yParity: sig.yParity }
                })
            });
            const bcastData = await bcastRes.json();
            if (bcastData.error) throw new Error(bcastData.error);
            setBanner('');
            return bcastData;
        } finally {
            setBanner('');
            if (session) {
                try { await session.disconnect(); } catch (_) {}
            }
        }
    }

    // ============================================================
    // 100% LEDGER NATIVE QI ("Quai Qi" BOLOS APP: 969' + BIP-47 + SCHNORR + MUSIG2)
    // ============================================================
    async function connectLedgerQiSession(setBanner, onLog = null) {
        if (!window.LedgerProtocol) throw new Error('LedgerProtocol not loaded.');
        setBanner(lang() === 'pt' ? 'Conectando à Ledger via WebHID...' : 'Connecting to Ledger via WebHID...');
        const existing = await window.LedgerProtocol.LedgerWebHIDTransport.getPermittedLedgerDevice();
        const device = existing || await window.LedgerProtocol.LedgerWebHIDTransport.requestDevice();
        const logger = onLog || ((m) => console.log('[LedgerQi]', m));
        const transport = new window.LedgerProtocol.LedgerWebHIDTransport(device, logger);
        const session = new window.LedgerProtocol.LedgerQuaiSession(transport, logger);
        const info = await session.connect();
        return { session, info };
    }

    async function ensureQuaiQiAppOpen(session, setBanner) {
        try {
            const info = await session.getQiAppInfo();
            if (info && info.name && info.name.toLowerCase() === 'quai qi') {
                saveKnownLedgerQiVersion(info.version);
                return info;
            }
        } catch (_) {}
        setBanner(
            lang() === 'pt'
                ? '📱 Abrindo app "Quai Qi" na Ledger... Confirme nos dois botões se aparecer "Open app Quai Qi"!'
                : '📱 Opening "Quai Qi" app on Ledger... Confirm with both buttons if prompted!'
        );
        try {
            await session.openQiApp();
            await new Promise(r => setTimeout(r, 1100));
        } catch (_) {}
        // Retry reading app info
        const info = await session.getQiAppInfo();
        if (info?.version) saveKnownLedgerQiVersion(info.version);
        return info;
    }

    async function installOrUpgradeQuaiQi({ bannerEl, bannerTextEl, progWrapEl, progFillEl, progTextEl, triggerBtnEl, onSuccess } = {}) {
        const setBanner = (msg) => {
            if (!bannerEl || !bannerTextEl) return;
            if (!msg) { bannerEl.classList.add('hidden'); return; }
            bannerTextEl.textContent = msg;
            bannerEl.classList.remove('hidden');
        };
        if (triggerBtnEl) triggerBtnEl.disabled = true;
        let session = null;
        const diagLines = [];
        const logFn = (m) => { diagLines.push(m); console.log('[LedgerQi:Install]', m); };
        try {
            const conn = await connectLedgerQiSession(setBanner, logFn);
            session = conn.session;
            const info = conn.info;
            if (!info.qiApduFile) {
                throw new Error(lang() === 'pt'
                    ? `Modelo ${info.model} não possui binário APDU para o app Quai Qi.`
                    : `No Quai Qi APDU binary available for ${info.model}.`);
            }
            setBanner(lang() === 'pt'
                ? '🔒 Deixe a Ledger no Dashboard (tela inicial) e confirme "Allow unsafe manager" nos dois botões!'
                : '🔒 Keep Ledger on Dashboard (home screen) and confirm "Allow unsafe manager" with both buttons!');
            await session.initializeSCP();

            setBanner(lang() === 'pt'
                ? `⬇️ Instalando/atualizando app "Quai Qi" (${info.qiApduFile})... Confirme na Ledger! (App Quai EVM permanece intacto!)`
                : `⬇️ Installing/updating "Quai Qi" app (${info.qiApduFile})... Confirm on Ledger! (Quai EVM app stays untouched!)`);
            const resp = await fetch(info.qiApduFile, { cache: 'no-store' });
            if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${info.qiApduFile}`);
            const apduText = await resp.text();
            if (progWrapEl) progWrapEl.classList.remove('hidden');
            await session.installQiAppFromApduText(apduText, (cur, total) => {
                const pct = Math.min(100, Math.round((cur / total) * 100));
                if (progFillEl) progFillEl.style.width = `${pct}%`;
                if (progTextEl) progTextEl.textContent = `${pct}% (${cur}/${total} APDUs)`;
                if (!progWrapEl && bannerTextEl) {
                    setBanner(lang() === 'pt'
                        ? `⬇️ Instalando "Quai Qi": ${pct}% (${cur}/${total} APDUs)...`
                        : `⬇️ Installing "Quai Qi": ${pct}% (${cur}/${total} APDUs)...`);
                }
            });

            setBanner('');
            saveKnownLedgerQiVersion(QUAI_QI_LATEST_VER);
            if (typeof onSuccess === 'function') await onSuccess();
            toast(
                lang() === 'pt'
                    ? '✅ App "Quai Qi" atualizado/instalado na Ledger com sucesso!'
                    : '✅ "Quai Qi" app updated/installed on Ledger!',
                'success'
            );
        } catch (err) {
            const tail = diagLines.slice(-3).join(' | ');
            setBanner(tail ? `❌ ${err.message} — [${tail}]` : '');
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        } finally {
            if (triggerBtnEl) triggerBtnEl.disabled = false;
            if (session) { try { await session.disconnect(); } catch (_) {} }
        }
    }

    async function handleInstallQuaiQiFromDashboard() {
        return await installOrUpgradeQuaiQi({
            bannerEl: document.getElementById('dashLedgerQiBanner'),
            bannerTextEl: document.getElementById('dashLedgerQiBannerText'),
            progWrapEl: document.getElementById('dashLedgerQiProgWrap'),
            progFillEl: document.getElementById('dashLedgerQiProgFill'),
            progTextEl: document.getElementById('dashLedgerQiProgText'),
            triggerBtnEl: document.getElementById('btnInstallQuaiQiFromDash')
        });
    }

    async function handleLinkLedgerQi(slot = 'main') {
        const banner = document.getElementById('dashLedgerQiBanner');
        const bannerText = document.getElementById('dashLedgerQiBannerText');
        const setBanner = (msg) => {
            if (!banner || !bannerText) return;
            if (!msg) { banner.classList.add('hidden'); return; }
            bannerText.textContent = msg;
            banner.classList.remove('hidden');
        };
        let session = null;
        const diagLines = [];
        const logFn = (m) => { diagLines.push(m); console.log('[LedgerQi:Link]', m); };
        try {
            const conn = await connectLedgerQiSession(setBanner, logFn);
            session = conn.session;
            await ensureQuaiQiAppOpen(session, setBanner);

            setBanner(
                lang() === 'pt'
                    ? `👀 App "Quai Qi" aberto! Confirme na tela da Ledger a leitura das chaves públicas Qi (m/44'/969'/0' e BIP-47 m/47'/969'/0')...`
                    : `👀 "Quai Qi" app ready! Confirm reading your public Qi keys (m/44'/969'/0' & BIP-47 m/47'/969'/0') on your Ledger screen...`
            );
            const keys = await session.getQiAccountKeys(0, { verifyOnDevice: true });

            setBanner(lang() === 'pt' ? 'Salvando chaves públicas Qi (zero seed) e sincronizando UTXOs...' : 'Saving public Qi keys (zero seed) and syncing UTXOs...');
            const linkRes = await fetch('/api/ledger/qi/link', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slot,
                    account: 0,
                    bip44PublicKey: keys.bip44.publicKeyHex || keys.bip44.publicKey,
                    bip44ChainCode: keys.bip44.chainCodeHex || keys.bip44.chainCode,
                    bip47PublicKey: keys.bip47.publicKeyHex || keys.bip47.publicKey,
                    bip47ChainCode: keys.bip47.chainCodeHex || keys.bip47.chainCode
                })
            });
            const linkData = await linkRes.json();
            if (linkData.error) throw new Error(linkData.error);

            // Immediately run watch-only sync!
            await fetch('/api/ledger/qi/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slot })
            });

            setBanner('');
            qiState.activeSlot = slot;
            await refreshQiStatus();
            toast(
                lang() === 'pt'
                    ? `✅ Qi Nativo da Ledger (${slot === 'derived' ? 'PIN 2' : 'PIN 1'}) vinculado! Payment Code: ${linkData.paymentCode.slice(0, 14)}...`
                    : `✅ Native Ledger Qi (${slot === 'derived' ? 'PIN 2' : 'PIN 1'}) linked! Payment Code: ${linkData.paymentCode.slice(0, 14)}...`,
                'success'
            );
        } catch (err) {
            const tail = diagLines.slice(-3).join(' | ');
            setBanner(tail ? `❌ ${err.message} — [${tail}]` : '');
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        } finally {
            if (session) { try { await session.disconnect(); } catch (_) {} }
        }
    }

    async function handleLedgerBip47Scan(paymentCodes = null, slot = getCurrentSlotKey()) {
        const curSlot = getCurrentSlotData();
        const codes = paymentCodes || curSlot.unscannedMailboxSenders || qiState.ledgerQiSlots?.[slot]?.unscannedMailboxSenders || [];
        if (!codes || codes.length === 0) {
            toast(lang() === 'pt' ? 'Nenhum canal BIP-47 pendente para escanear.' : 'No pending BIP-47 channels to scan.', 'info');
            return;
        }
        let session = null;
        try {
            toast(lang() === 'pt' ? `Conectando à Ledger (app Quai Qi) para escanear ${codes.length} canal(is) BIP-47...` : `Connecting to Ledger (Quai Qi app) to scan ${codes.length} BIP-47 channel(s)...`, 'info');
            const conn = await connectLedgerQiSession(() => {});
            session = conn.session;
            await ensureQuaiQiAppOpen(session, () => {});

            for (const pc of codes) {
                const prepRes = await fetch('/api/ledger/qi/bip47-prepare-scan', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ slot, counterpartyPaymentCode: pc, startIndex: 0, count: 20 })
                });
                const prep = await prepRes.json();
                if (prep.error) throw new Error(prep.error);

                const entries = [];
                for (const item of prep.indices) {
                    const sec = await session.getQiBip47SharedSecret({
                        account: prep.account || 0,
                        index: item.index,
                        counterpartyPubKey65Hex: prep.senderNotifPub65Hex,
                        isSend: false
                    });
                    entries.push({ index: item.index, sharedSecretHex: sec.sharedSecretHex });
                }

                const commitRes = await fetch('/api/ledger/qi/bip47-commit-scan', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ slot, counterpartyPaymentCode: pc, entries })
                });
                const commit = await commitRes.json();
                if (commit.error) throw new Error(commit.error);
            }

            await refreshQiStatus();
            toast(lang() === 'pt' ? '✅ Canais BIP-47 escaneados na Ledger e saldo atualizado!' : '✅ BIP-47 channels scanned on Ledger & balance updated!', 'success');
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            toast(`${tr('errorPrefix')}${msg}`, 'error');
        } finally {
            if (session) { try { await session.disconnect(); } catch (_) {} }
        }
    }

    async function signAndBroadcastLedgerQiTx({
        slot = 'main',
        mode = 'send',
        amount = null,
        receiverPaymentCode = null,
        toQuaiAddress = null,
        maxSlippageBps = 100,
        maxDenominationAggregate = 6,
        bannerId = null,
        bannerTextId = null
    }) {
        const banner = bannerId ? document.getElementById(bannerId) : null;
        const bannerText = bannerTextId ? document.getElementById(bannerTextId) : null;
        const setBanner = (msg) => {
            if (!banner || !bannerText) return;
            if (!msg) { banner.classList.add('hidden'); return; }
            bannerText.textContent = msg;
            banner.classList.remove('hidden');
        };

        let session = null;
        const diagLines = [];
        const logFn = (m) => { diagLines.push(m); console.log('[LedgerQi:Link]', m); };
        try {
            const conn = await connectLedgerQiSession(setBanner, logFn);
            session = conn.session;
            await ensureQuaiQiAppOpen(session, setBanner);

            // For Send Qi via BIP-47, derive recipient stealth Cyprus-1 addresses via Ledger ECDH (INS 0x03 isSend=true)
            let sendAddresses = [];
            if (mode === 'send') {
                setBanner(lang() === 'pt' ? '🔐 Calculando endereços furtivos BIP-47 (ECDH) no chip da Ledger...' : '🔐 Computing BIP-47 stealth addresses (ECDH) inside Ledger chip...');
                const prepSendRes = await fetch('/api/ledger/qi/bip47-prepare-send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ receiverPaymentCode, startIndex: 0, count: 35 })
                });
                const prepSend = await prepSendRes.json();
                if (prepSend.error) throw new Error(prepSend.error);

                const ecdhEntries = [];
                for (const tgt of prepSend.targets) {
                    const sec = await session.getQiBip47SharedSecret({
                        account: qiState.ledgerQiSlots?.[slot]?.account || 0,
                        index: 0,
                        counterpartyPubKey65Hex: tgt.recipientPub65Hex,
                        isSend: true
                    });
                    ecdhEntries.push({
                        index: tgt.index,
                        recipientPub33Hex: tgt.recipientPub33Hex,
                        sharedSecretHex: sec.sharedSecretHex
                    });
                }
                const derRes = await fetch('/api/ledger/qi/bip47-derive-send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ entries: ecdhEntries })
                });
                const derData = await derRes.json();
                if (derData.error) throw new Error(derData.error);
                sendAddresses = derData.addresses || [];
            }

            setBanner(lang() === 'pt' ? 'Montando transação UTXO Qi na Cyprus-1...' : 'Building Qi UTXO transaction on Cyprus-1...');
            const prepRes = await fetch('/api/ledger/qi/prepare-tx', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slot,
                    mode,
                    amount,
                    sendAddresses,
                    toQuaiAddress,
                    maxSlippageBps,
                    maxDenominationAggregate
                })
            });
            const prep = await prepRes.json();
            if (prep.error) throw new Error(prep.error);

            const inputPubKeysHex = prep.inputs.map(i => i.pubKey);
            let signatureHex = null;
            let pubNoncesHex = null;
            let partialSigsHex = null;

            if (prep.signingMode === 'schnorr') {
                setBanner(
                    lang() === 'pt'
                        ? `👀 Confira no visor da Ledger (App "Quai Qi") — ${prep.summary}: ${prep.amountQi} Qi — e aprove nos dois botões!`
                        : `👀 Review on your Ledger screen ("Quai Qi" App) — ${prep.summary}: ${prep.amountQi} Qi — and approve with both buttons!`
                );
                const sigRes = await session.signQiSchnorr({
                    txHashHex: prep.txHashHex,
                    keyDescriptor: prep.inputs[0].keyDescriptor,
                    amountQits: BigInt(prep.amountQits),
                    summary: prep.summary
                });
                signatureHex = sigRes.signatureHex;
            } else {
                // Multi-input BIP-327 MuSig2 on Ledger Secure Element (user approves ONCE!)
                setBanner(
                    lang() === 'pt'
                        ? `👀 Confira no visor da Ledger (App "Quai Qi" • MuSig2 ${prep.inputs.length} inputs) — ${prep.summary}: ${prep.amountQi} Qi — e aprove nos dois botões!`
                        : `👀 Review on your Ledger screen ("Quai Qi" App • MuSig2 ${prep.inputs.length} inputs) — ${prep.summary}: ${prep.amountQi} Qi — and approve with both buttons!`
                );
                await session.musigInitSession({
                    txHashHex: prep.txHashHex,
                    numInputs: prep.inputs.length,
                    amountQits: BigInt(prep.amountQits),
                    summary: prep.summary
                });

                setBanner(lang() === 'pt' ? `🔐 Rodada 1 MuSig2 (gerando nonces seguros na Ledger 0/${prep.inputs.length})...` : `🔐 MuSig2 Round 1 (generating secure nonces on Ledger 0/${prep.inputs.length})...`);
                pubNoncesHex = [];
                for (let i = 0; i < prep.inputs.length; i++) {
                    const n = await session.musigGenNonce(i);
                    pubNoncesHex.push(n.pubNonceHex);
                }

                const r2Res = await fetch('/api/ledger/qi/musig-round2', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ txHashHex: prep.txHashHex, inputPubKeysHex, pubNoncesHex })
                });
                const r2 = await r2Res.json();
                if (r2.error) throw new Error(r2.error);

                setBanner(lang() === 'pt' ? `🔐 Rodada 2 MuSig2 (assinando ${prep.inputs.length} inputs no chip seguro)...` : `🔐 MuSig2 Round 2 (signing ${prep.inputs.length} inputs inside secure chip)...`);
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

            setBanner(lang() === 'pt' ? '✅ Assinado na Ledger! Verificando e transmitindo na Cyprus-1...' : '✅ Signed on Ledger! Verifying & broadcasting on Cyprus-1...');
            const bcastRes = await fetch('/api/ledger/qi/broadcast-tx', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    slot,
                    mode,
                    toLabel: receiverPaymentCode || toQuaiAddress || prep.summary,
                    amountLabel: mode === 'aggregate' ? 'UTXO Aggregate' : `${prep.amountQi} Qi`,
                    unsignedTxPayload: prep.unsignedTxPayload,
                    txHashHex: prep.txHashHex,
                    inputPubKeysHex,
                    signatureHex,
                    pubNoncesHex,
                    partialSigsHex
                })
            });
            const bcast = await bcastRes.json();
            if (bcast.error) throw new Error(bcast.error);
            setBanner('');
            return bcast;
        } finally {
            setBanner('');
            if (session) { try { await session.disconnect(); } catch (_) {} }
        }
    }

    async function handleUnlinkLedgerQi() {
        const ok = window.confirm(
            lang() === 'pt'
                ? 'Desvincular as chaves públicas Qi da Ledger deste painel? Sua carteira EVM QUAI e o app "Quai Qi" na Ledger NÃO serão apagados.'
                : 'Unlink Ledger public Qi keys from this dashboard? Your QUAI EVM wallet and the "Quai Qi" app on Ledger will NOT be removed.'
        );
        if (!ok) return;
        try {
            const res = await fetch('/api/ledger/qi/unlink', { method: 'POST' });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            toast(lang() === 'pt' ? 'Qi da Ledger desvinculado.' : 'Ledger Qi unlinked.', 'info');
            await refreshQiStatus();
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        }
    }

    // ============================================================
    // MODAL 8: SEND QI
    // ============================================================
    function openQiSendModal() {
        const slot = getCurrentSlotData();
        document.getElementById('qiSendAvailableHint').textContent = slot.spendableQi || '0';
        document.getElementById('qiSendPasswordGroup').classList.toggle('hidden', qiState.qiUnlocked);
        document.getElementById('qiSendBip39Group').classList.toggle(
            'hidden',
            !(qiState.mode === 'software' && qiState.activeSlot === 'derived' && !walletState().hasBip39InSession)
        );
        document.getElementById('qiSendModal').classList.remove('hidden');
    }

    async function handleQiSendSubmit(e) {
        e.preventDefault();
        const receiverPaymentCode = document.getElementById('qiSendReceiverInput').value.trim();
        const amount = document.getElementById('qiSendAmountInput').value.trim();
        const notifyMailbox = document.getElementById('qiSendNotifyMailboxCheck').checked;
        const password = document.getElementById('qiSendPasswordInput').value || undefined;
        const bip39Passphrase = document.getElementById('qiSendBip39Input').value || undefined;

        const btn = document.getElementById('btnConfirmQiSend');
        btn.disabled = true;
        btn.textContent = tr('btnBroadcasting');

        try {
            let data;
            if (qiState.mode === 'ledger-qi') {
                data = await signAndBroadcastLedgerQiTx({
                    slot: getCurrentSlotKey(),
                    mode: 'send',
                    amount,
                    receiverPaymentCode,
                    bannerId: 'qiSendLedgerBanner',
                    bannerTextId: 'qiSendLedgerBannerText'
                });
            } else {
                const res = await fetch('/api/qi/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        slot: getCurrentSlotKey(),
                        receiverPaymentCode,
                        amount,
                        notifyMailbox,
                        password,
                        bip39Passphrase
                    })
                });
                data = await res.json();
                if (data.error) throw new Error(data.error);
            }

            toast(
                lang() === 'pt'
                    ? `Qi enviado! Hash: ${data.hash.slice(0, 10)}...`
                    : `Qi sent! Hash: ${data.hash.slice(0, 10)}...`,
                'success',
                data.explorerUrl ? { href: data.explorerUrl, label: 'QuaiScan ↗' } : null
            );
            if (data.mailboxWarning) {
                toast(data.mailboxWarning, 'warning');
            }
            document.getElementById('qiSendModal').classList.add('hidden');
            document.getElementById('qiSendReceiverInput').value = '';
            document.getElementById('qiSendAmountInput').value = '';
            document.getElementById('qiSendPasswordInput').value = '';
            await refreshQiStatus();
        } catch (err) {
            toast(`${tr('errorSending')}${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = tr('btnSendQiConfirm');
        }
    }

    // ============================================================
    // MODAL 9: CONVERT QUAI <-> QI
    // ============================================================
    function formatNumTrim(num, maxDec = 6) {
        if (!Number.isFinite(num) || num <= 0) return '0';
        return num.toFixed(maxDec).replace(/\.?0+$/, '') || '0';
    }

    function sanitizeDecimalInput(el, defaultVal = '') {
        if (!el) return;
        const v = String(el.value || '').trim().replace(',', '.');
        // Clear browser username/password autofill like "usuario1" if not a valid numeric value
        if (v !== '' && !/^\d*\.?\d*$/.test(v)) {
            el.value = defaultVal;
        }
    }

    function updateConvertModalUi() {
        const isQuaiToQi = qiState.convertDirection === 'quai-to-qi';
        const fromPill = document.getElementById('qiConvertFromPill');
        const toPill = document.getElementById('qiConvertToPill');
        if (fromPill) {
            fromPill.textContent = isQuaiToQi ? 'QUAI' : 'Qi';
            fromPill.className = isQuaiToQi ? 'qi-convert-pill' : 'qi-convert-pill qi-convert-pill-to';
        }
        if (toPill) {
            toPill.textContent = isQuaiToQi ? 'Qi' : 'QUAI';
            toPill.className = isQuaiToQi ? 'qi-convert-pill qi-convert-pill-to' : 'qi-convert-pill';
        }
        const amtLabel = document.getElementById('qiConvertAmountLabel');
        if (amtLabel) {
            amtLabel.textContent = isQuaiToQi
                ? (lang() === 'pt' ? 'Valor para Converter (QUAI):' : 'Amount to Convert (QUAI):')
                : (lang() === 'pt' ? 'Valor para Converter (Qi):' : 'Amount to Convert (Qi):');
        }

        const ws = walletState();
        const quaiSource = document.getElementById('qiConvertQuaiSourceSelect')?.value || 'main';
        const balValEl = document.getElementById('qiConvertBalanceVal');
        const balAssetEl = document.getElementById('qiConvertBalanceAsset');
        const slotData = getCurrentSlotData();

        if (isQuaiToQi) {
            const rawQuaiBal = quaiSource === 'derived' ? (ws.derivedBalance || '0') : (ws.mainBalance || '0');
            const parsedBal = parseFloat(String(rawQuaiBal).replace(',', '.'));
            if (balValEl) balValEl.textContent = Number.isFinite(parsedBal) ? formatNumTrim(parsedBal, 4) : '0';
            if (balAssetEl) balAssetEl.textContent = 'QUAI';
        } else {
            if (balValEl) balValEl.textContent = slotData.spendableQi || '0';
            if (balAssetEl) balAssetEl.textContent = 'Qi';
        }

        const optimalBtn = document.getElementById('btnQiOptimalBatch');
        if (optimalBtn) optimalBtn.classList.toggle('hidden', !isQuaiToQi);

        const destHintEl = document.getElementById('qiConvertDestResolvedHint');
        const customDest = (document.getElementById('qiConvertDestInput')?.value || '').trim();
        const ownSlotQi = qiState.mode === 'ledger-qi'
            ? (qiState.ledgerQiSlots?.[quaiSource]?.receiveAddress || '')
            : (qiState.slots?.[quaiSource]?.receiveAddress || '');
        const fallbackMainQi = qiState.ledgerQiSlots?.main?.receiveAddress || qiState.slots?.main?.receiveAddress || '';
        const ownQi = ownSlotQi || slotData.receiveAddress || fallbackMainQi || '';
        const ownQuai = quaiSource === 'derived' ? (ws.derivedAddress || ws.mainAddress || '') : (ws.mainAddress || ws.derivedAddress || '');
        if (destHintEl) {
            if (isQuaiToQi) {
                destHintEl.textContent = ownQi
                    ? (lang() === 'pt' ? `Destino padrão (seu Qi): ${ownQi}` : `Default destination (your Qi): ${ownQi}`)
                    : (lang() === 'pt' ? 'Vincule/sincronize Qi ou cole um endereço Qi 0x008... acima.' : 'Link/sync Qi or paste a 0x008... Qi address above.');
            } else {
                destHintEl.textContent = ownQuai
                    ? (lang() === 'pt' ? `Destino padrão (seu QUAI): ${ownQuai}` : `Default destination (your QUAI): ${ownQuai}`)
                    : '';
            }
        }

        const slotWarnBox = document.getElementById('qiConvertSlotWarnBox');
        const slotWarnTitle = document.getElementById('qiConvertSlotWarnTitle');
        const slotWarnText = document.getElementById('qiConvertSlotWarnText');
        if (slotWarnBox && slotWarnTitle && slotWarnText) {
            if (isQuaiToQi && !customDest && quaiSource === 'derived' && !ownSlotQi && fallbackMainQi) {
                slotWarnTitle.textContent = lang() === 'pt'
                    ? 'Atenção PIN 2 (25 palavras) → Qi PIN 1 (Principal)!'
                    : 'PIN 2 (25-word) → Qi PIN 1 (Main) Mismatch!';
                slotWarnText.textContent = lang() === 'pt'
                    ? `Você selecionou QUAI da conta Passphrase (PIN 2), mas seu Qi Nativo da Passphrase (PIN 2) ainda não está vinculado. Se continuar sem preencher destino, o Qi será enviado para sua carteira Qi Principal (PIN 1: ${fallbackMainQi.slice(0, 12)}...${fallbackMainQi.slice(-6)}).`
                    : `You selected QUAI from your Passphrase account (PIN 2), but your Passphrase Native Qi (PIN 2) is not linked yet. Continuing without a custom destination will send Qi to your Main Qi slot (PIN 1: ${fallbackMainQi.slice(0, 12)}...${fallbackMainQi.slice(-6)}).`;
                slotWarnBox.classList.remove('hidden');
            } else if (isQuaiToQi && !customDest && ownSlotQi && qiState.mode !== 'companion' && quaiSource !== getCurrentSlotKey()) {
                slotWarnTitle.textContent = lang() === 'pt'
                    ? `Destino Qi alinhado ao slot ${quaiSource === 'derived' ? 'PIN 2 (Passphrase)' : 'PIN 1 (Principal)'}`
                    : `Qi Destination matched to ${quaiSource === 'derived' ? 'PIN 2 (Passphrase)' : 'PIN 1 (Main)'}`;
                slotWarnText.textContent = lang() === 'pt'
                    ? `O Qi convertido será creditado na conta ${quaiSource === 'derived' ? 'Passphrase (PIN 2)' : 'Principal (PIN 1)'}: ${ownSlotQi.slice(0, 12)}...${ownSlotQi.slice(-6)}.`
                    : `Converted Qi will be credited to your ${quaiSource === 'derived' ? 'Passphrase (PIN 2)' : 'Main (PIN 1)'} slot: ${ownSlotQi.slice(0, 12)}...${ownSlotQi.slice(-6)}.`;
                slotWarnBox.classList.remove('hidden');
            } else {
                slotWarnBox.classList.add('hidden');
            }
        }

        const appHintEl = document.getElementById('qiConvertLedgerAppHint');
        if (appHintEl) {
            if (ws.isLedger) {
                if (isQuaiToQi) {
                    appHintEl.textContent = lang() === 'pt'
                        ? '🔐 Ledger: conversões QUAI → Qi (destino 0x0080..0x00ff) são assinadas pelo app "Quai Qi" v1.1.0+ (no v1.2.0+ mostra Taxa Máx. e Slippage na tela; o app "Quai" v1.19.0-dev bloqueia destinos Qi com 0x6a80).'
                        : '🔐 Ledger: QUAI → Qi conversions (0x0080..0x00ff destination) are signed via the "Quai Qi" v1.1.0+ app (v1.2.0+ also displays Max Fee & Slippage on screen; the "Quai" v1.19.0-dev app rejects Qi destinations with 0x6a80).';
                } else {
                    appHintEl.textContent = lang() === 'pt'
                        ? '🔐 Ledger: abra o aplicativo "Quai Qi" na Nano S Plus / Flex / Stax antes de assinar.'
                        : '🔐 Ledger: open the "Quai Qi" app on your device before signing.';
                }
                appHintEl.classList.remove('hidden');
            } else {
                appHintEl.classList.add('hidden');
            }
        }

        const needsPassword = isQuaiToQi
            ? (!ws.isLedger && !ws.isUnlocked)
            : (qiState.mode !== 'ledger-qi' && !qiState.qiUnlocked);
        document.getElementById('qiConvertPasswordGroup').classList.toggle('hidden', !needsPassword);

        const needsBip39 = ws.walletType === 'software' && !ws.hasBip39InSession && (
            (isQuaiToQi && quaiSource === 'derived') || (!isQuaiToQi && qiState.activeSlot === 'derived')
        );
        document.getElementById('qiConvertBip39Group').classList.toggle('hidden', !needsBip39);
        updateIntervalModalUi();
        scheduleConvertQuote();
    }

    function updateIntervalModalUi() {
        const chk = document.getElementById('chkQiIntervalEnabled');
        const fields = document.getElementById('qiIntervalFields');
        const summaryEl = document.getElementById('qiIntervalSummaryBox');
        const hintEl = document.getElementById('qiIntervalModeHint');
        const btn = document.getElementById('btnConfirmQiConvert');
        if (!chk || !fields) return;

        const enabled = chk.checked;
        fields.classList.toggle('hidden', !enabled);
        if (!enabled) {
            if (btn) btn.textContent = tr('btnConfirmConvert');
            return;
        }

        const amtNum = parseFloat(String(document.getElementById('qiConvertAmountInput')?.value || '0').replace(',', '.')) || 0;
        const txCount = Math.max(1, Math.min(100, parseInt(document.getElementById('qiIntervalTxCountInput')?.value || '4', 10) || 4));
        const intMin = Math.max(1, Math.min(120, parseInt(document.getElementById('qiIntervalMinutesInput')?.value || '15', 10) || 15));
        const totalAmt = formatNumTrim(amtNum * txCount, 4);
        const totalMins = (txCount - 1) * intMin;
        const asset = qiState.convertDirection === 'quai-to-qi' ? 'QUAI' : 'Qi';
        const feeNum = parseFloat(qiState.convertFeeEstimate?.estimatedFee || '0') || 0;
        const totalFeeStr = (qiState.convertDirection === 'quai-to-qi' && feeNum > 0)
            ? ` • ${lang() === 'pt' ? 'Gás est. total' : 'Total est. gas'}: ~${formatNumTrim(feeNum * txCount, 2)} QUAI`
            : '';

        if (summaryEl) {
            summaryEl.textContent = lang() === 'pt'
                ? `${txCount} lotes × ${amtNum || 0} ${asset} = ${totalAmt} ${asset} • Duração est.: ~${totalMins} min (~${Math.max(1, Math.round(totalMins / 15))} Prime Blocks)${totalFeeStr}`
                : `${txCount} batches × ${amtNum || 0} ${asset} = ${totalAmt} ${asset} • Est. duration: ~${totalMins} min (~${Math.max(1, Math.round(totalMins / 15))} Prime Blocks)${totalFeeStr}`;
        }
        if (hintEl) {
            const ws = walletState();
            hintEl.textContent = ws.isLedger
                ? (lang() === 'pt'
                    ? '🔐 Ledger: os lotes entram em fila com cronômetro de Prime Block (~15 min) e você confirma cada lote fisicamente no aparelho.'
                    : '🔐 Ledger: batches enter a Prime Block (~15 min) countdown queue and you confirm each batch on-device.')
                : (lang() === 'pt'
                    ? '🤖 Software: após confirmar, os lotes rodam automaticamente no servidor local a cada intervalo (mantendo o navegador/servidor aberto e desbloqueado).'
                    : '🤖 Software: once started, batches run automatically in the local backend every interval while unlocked.');
        }
        if (btn) {
            btn.textContent = lang() === 'pt' ? `Iniciar ${txCount} Lotes` : `Start ${txCount} Batches`;
        }
    }

    function openQiConvertModal(direction = 'quai-to-qi') {
        qiState.convertDirection = direction;
        const ws = walletState();
        const sel = document.getElementById('qiConvertQuaiSourceSelect');
        if (sel) {
            const optMain = sel.querySelector('option[value="main"]');
            const optDerived = sel.querySelector('option[value="derived"]');
            if (optMain) optMain.disabled = !ws.mainAddress;
            if (optDerived) optDerived.disabled = !ws.derivedAddress;
            const mainBalNum = parseFloat(ws.mainBalance || '0');
            const derivedBalNum = parseFloat(ws.derivedBalance || '0');
            if (ws.derivedAddress && derivedBalNum > 0 && mainBalNum === 0) {
                sel.value = 'derived';
            } else {
                sel.value = ws.mainAddress ? 'main' : 'derived';
            }
        }
        sanitizeDecimalInput(document.getElementById('qiConvertAmountInput'), '');
        setModalError('qiConvertErrorBox', '');
        document.getElementById('qiConvertUpgradeAction')?.classList.add('hidden');
        updateConvertModalUi();
        document.getElementById('qiConvertModal').classList.remove('hidden');
    }

    function scheduleConvertQuote() {
        if (qiState.quoteTimer) clearTimeout(qiState.quoteTimer);
        qiState.quoteTimer = setTimeout(fetchConvertQuote, 300);
    }

    async function fetchConvertFeeEstimate() {
        const feeEl = document.getElementById('qiConvertEstFeeVal');
        const maxEl = document.getElementById('qiConvertMaxVal');
        const balValEl = document.getElementById('qiConvertBalanceVal');
        const balAssetEl = document.getElementById('qiConvertBalanceAsset');
        if (feeEl) feeEl.textContent = '...';
        if (maxEl) maxEl.textContent = '...';

        try {
            const quaiSource = document.getElementById('qiConvertQuaiSourceSelect')?.value || 'main';
            const toAddress = document.getElementById('qiConvertDestInput')?.value.trim() || undefined;
            const amount = (document.getElementById('qiConvertAmountInput')?.value || '').trim();
            const maxSlippageBps = parseInt(document.querySelector('input[name="qiMaxSlippage"]:checked')?.value || '100', 10);

            const res = await fetch('/api/qi/estimate-convert-fee', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    direction: qiState.convertDirection,
                    slot: getCurrentSlotKey(),
                    quaiSource,
                    toAddress,
                    amount: amount || undefined,
                    maxSlippageBps
                })
            });
            let est = null;
            const ct = res.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
                est = await res.json();
            } else if (qiState.convertDirection === 'quai-to-qi') {
                // Fallback when running against an older backend before server restart
                const fbRes = await fetch('/api/estimate-fee', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ source: quaiSource, amount: amount || undefined })
                });
                const fb = await fbRes.json();
                if (fb && !fb.error) {
                    const gl = parseFloat(fb.gasLimit || '21000') || 21000;
                    const fee21k = parseFloat(fb.estimatedFeeQuai || '0');
                    const feeScaled = (fee21k * (1000000 / gl));
                    const balNum = parseFloat(fb.balanceQuai || '0');
                    const maxConv = Math.max(0, balNum - feeScaled);
                    est = {
                        direction: 'quai-to-qi',
                        availableBalance: fb.balanceQuai,
                        estimatedFee: formatNumTrim(feeScaled, 6),
                        maxConvertible: formatNumTrim(maxConv, 6),
                        balanceAsset: 'QUAI',
                        feeAsset: 'QUAI'
                    };
                }
            } else {
                const spendQi = getCurrentSlotData().spendableQi || '0';
                est = {
                    direction: 'qi-to-quai',
                    availableBalance: spendQi,
                    estimatedFee: null,
                    maxConvertible: spendQi,
                    balanceAsset: 'Qi',
                    feeAsset: 'Qi'
                };
            }
            if (!est || est.error) throw new Error(est?.error || 'Fee estimate unavailable');
            qiState.convertFeeEstimate = est;

            if (balValEl && est.availableBalance !== undefined) {
                balValEl.textContent = formatNumTrim(parseFloat(est.availableBalance), est.balanceAsset === 'QUAI' ? 4 : 3);
            }
            if (balAssetEl && est.balanceAsset) balAssetEl.textContent = est.balanceAsset;

            if (feeEl) {
                feeEl.textContent = est.estimatedFee
                    ? `~${formatNumTrim(parseFloat(est.estimatedFee), 6)} ${est.feeAsset}`
                    : (est.direction === 'qi-to-quai'
                        ? (lang() === 'pt' ? 'UTXO (ao montar)' : 'UTXO (on build)')
                        : '—');
            }
            if (maxEl) {
                maxEl.textContent = `${formatNumTrim(parseFloat(est.maxConvertible || '0'), 6)} ${est.balanceAsset}`;
            }
            updateGasRatioWarning();
            return est;
        } catch (_) {
            qiState.convertFeeEstimate = null;
            if (feeEl) feeEl.textContent = '—';
            if (maxEl) maxEl.textContent = '—';
            updateGasRatioWarning();
            return null;
        }
    }

    function updateGasRatioWarning() {
        const ratioWrap = document.getElementById('qiConvertGasRatioWrap');
        const ratioVal = document.getElementById('qiConvertGasRatioVal');
        const warnBox = document.getElementById('qiConvertGasWarnBox');
        const warnTitle = document.getElementById('qiConvertGasWarnTitle');
        const warnText = document.getElementById('qiConvertGasWarnText');
        if (!ratioWrap || !ratioVal) return;

        const estFee = parseFloat(qiState.convertFeeEstimate?.estimatedFee || '0');
        const rawAmt = parseFloat(String(document.getElementById('qiConvertAmountInput')?.value || '').replace(',', '.'));
        if (qiState.convertDirection !== 'quai-to-qi' || !Number.isFinite(estFee) || estFee <= 0 || !Number.isFinite(rawAmt) || rawAmt <= 0) {
            ratioWrap.classList.add('hidden');
            warnBox?.classList.add('hidden');
            return;
        }
        const pct = (estFee / rawAmt) * 100;
        ratioVal.textContent = lang() === 'pt' ? `${formatNumTrim(pct, 1)}% do valor` : `${formatNumTrim(pct, 1)}% of amount`;
        ratioVal.classList.toggle('qi-gas-ratio-warn', pct > 10);
        ratioWrap.classList.remove('hidden');

        if (warnBox && warnTitle && warnText) {
            if (pct > 10) {
                warnTitle.textContent = lang() === 'pt'
                    ? `Taxa de gás alta (${formatNumTrim(pct, 1)}% do valor enviado)`
                    : `High gas ratio (${formatNumTrim(pct, 1)}% of converted amount)`;
                warnText.textContent = lang() === 'pt'
                    ? `O gás (~${formatNumTrim(estFee, 2)} QUAI) representa ${formatNumTrim(pct, 1)}% de ${rawAmt} QUAI. Use "⚡ Lote Ideal" para agrupar mais QUAI dentro do slippage ou use wQI em DEXs para valores pequenos.`
                    : `Network gas (~${formatNumTrim(estFee, 2)} QUAI) is ${formatNumTrim(pct, 1)}% of ${rawAmt} QUAI. Click "⚡ Optimal Batch" to bundle more QUAI within slippage, or use wQI on DEXs for small amounts.`;
                warnBox.classList.remove('hidden');
            } else {
                warnBox.classList.add('hidden');
            }
        }
    }

    async function fetchOptimalBatchForSlippage(maxSlipBps) {
        const key = String(maxSlipBps || 100);
        if (qiState.optimalBatchCache[key]) return qiState.optimalBatchCache[key];
        const res = await fetch(`/api/qi/optimal-convert?maxSlippageBps=${encodeURIComponent(key)}`, { cache: 'no-store' });
        const data = await res.json();
        if (data && data.recommendedQuai) {
            qiState.optimalBatchCache[key] = data;
            return data;
        }
        return null;
    }

    async function applyOptimalConvertAmount() {
        const btn = document.getElementById('btnQiOptimalBatch');
        const input = document.getElementById('qiConvertAmountInput');
        if (!input) return;
        const maxSlipBps = parseInt(document.querySelector('input[name="qiMaxSlippage"]:checked')?.value || '100', 10);
        const prevText = btn ? btn.textContent : '';
        if (btn) { btn.disabled = true; btn.textContent = '...'; }
        try {
            const [opt, est] = await Promise.all([
                fetchOptimalBatchForSlippage(maxSlipBps),
                fetchConvertFeeEstimate()
            ]);
            if (opt?.recommendedQuai) {
                const rec = parseFloat(opt.recommendedQuai);
                const maxAvail = parseFloat(est?.maxConvertible || '0');
                const finalAmt = (Number.isFinite(maxAvail) && maxAvail > 0 && rec > maxAvail)
                    ? maxAvail
                    : rec;
                input.value = formatNumTrim(finalAmt, 4);
                await fetchConvertQuote();
                toast(
                    lang() === 'pt'
                        ? `⚡ Lote ideal para ≤ ${(maxSlipBps / 100)}%: ${input.value} QUAI (~${opt.expectedQi} Qi, slippage ${opt.expectedSlippagePct}%)`
                        : `⚡ Optimal batch for ≤ ${(maxSlipBps / 100)}%: ${input.value} QUAI (~${opt.expectedQi} Qi, ${opt.expectedSlippagePct}% slippage)`,
                    'success'
                );
            }
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = prevText || tr('btnQiOptimalBatch'); }
        }
    }

    async function handleConvertMaxClick() {
        const btn = document.getElementById('btnQiConvertMax');
        const input = document.getElementById('qiConvertAmountInput');
        if (btn) { btn.disabled = true; btn.textContent = '...'; }
        try {
            const est = await fetchConvertFeeEstimate();
            if (est && est.maxConvertible !== undefined && input) {
                input.value = est.maxConvertible;
                if (parseFloat(est.maxConvertible) <= 0) {
                    toast(
                        lang() === 'pt'
                            ? 'Saldo insuficiente para cobrir a taxa de rede estimada.'
                            : 'Insufficient balance to cover the estimated network fee.',
                        'warning'
                    );
                }
                scheduleConvertQuote();
            }
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = tr('btnMax'); }
        }
    }

    function updateConvertSlippageWarning() {
        const box = document.getElementById('qiConvertSlippageWarnBox');
        const titleEl = document.getElementById('qiConvertSlippageWarnTitle');
        const textEl = document.getElementById('qiConvertSlippageWarnText');
        const fixBtn = document.getElementById('btnQiFixSafeAmount');
        const confirmBtn = document.getElementById('btnConfirmQiConvert');
        if (!box || !titleEl || !textEl) return;

        const q = qiState.lastConvertQuote;
        if (!q || qiState.convertDirection !== 'quai-to-qi') {
            box.classList.add('hidden');
            fixBtn?.classList.add('hidden');
            if (confirmBtn) confirmBtn.disabled = false;
            return;
        }
        const maxSlipBps = parseInt(document.querySelector('input[name="qiMaxSlippage"]:checked')?.value || '100', 10);
        const maxPct = maxSlipBps / 100;
        const estPct = Number(q.expectedSlippagePct || 0);
        if (estPct > maxPct) {
            const feeStr = qiState.convertFeeEstimate?.estimatedFee || '~28';
            titleEl.textContent = lang() === 'pt'
                ? `Bloqueado: Slippage (${estPct}%) excede seu limite (${maxPct}%)!`
                : `Blocked: Slippage (${estPct}%) exceeds your limit (${maxPct}%)!`;
            textEl.textContent = lang() === 'pt'
                ? `O protocolo da rede penaliza conversões únicas acima do limite do Prime Block (~${estPct}% slippage): enviar ${q.inputAmount} QUAI vai REVERTER, devolver os ${q.inputAmount} QUAI e gastar ~${feeStr} QUAI de gás à toa.`
                : `Quai's conversion controller penalizes single conversions above the Prime Block curve (~${estPct}% slippage): sending ${q.inputAmount} QUAI will REVERT, refund ${q.inputAmount} QUAI, and burn ~${feeStr} QUAI in gas.`;
            if (fixBtn) {
                const cachedOpt = qiState.optimalBatchCache[String(maxSlipBps)];
                const safeLabel = cachedOpt?.recommendedQuai || '150';
                fixBtn.dataset.safeQuai = safeLabel;
                fixBtn.textContent = lang() === 'pt'
                    ? `⚡ Ajustar para ${safeLabel} QUAI (Slippage ≤ ${maxPct}%)`
                    : `⚡ Adjust to ${safeLabel} QUAI (≤ ${maxPct}% Slippage)`;
                fixBtn.classList.remove('hidden');
                if (!cachedOpt) {
                    fetchOptimalBatchForSlippage(maxSlipBps).then((opt) => {
                        if (opt?.recommendedQuai && fixBtn) {
                            fixBtn.dataset.safeQuai = opt.recommendedQuai;
                            fixBtn.textContent = lang() === 'pt'
                                ? `⚡ Ajustar para ${opt.recommendedQuai} QUAI (Slippage ${opt.expectedSlippagePct}%)`
                                : `⚡ Adjust to ${opt.recommendedQuai} QUAI (${opt.expectedSlippagePct}% Slippage)`;
                        }
                    }).catch(() => {});
                }
            }
            if (confirmBtn) confirmBtn.disabled = true;
            box.classList.remove('hidden');
        } else {
            box.classList.add('hidden');
            fixBtn?.classList.add('hidden');
            if (confirmBtn) confirmBtn.disabled = false;
        }
        updateGasRatioWarning();
    }

    async function fetchConvertQuote() {
        const amtInput = document.getElementById('qiConvertAmountInput');
        sanitizeDecimalInput(amtInput, '');
        const rawAmt = (amtInput?.value || '').trim().replace(',', '.');
        const amount = (!rawAmt || isNaN(parseFloat(rawAmt)) || parseFloat(rawAmt) <= 0) ? '1' : rawAmt;

        const rateEl = document.getElementById('qiConvertRateVal');
        const outEl = document.getElementById('qiConvertExpectedVal');
        const minEl = document.getElementById('qiConvertMinReceivedVal');
        const slipEl = document.getElementById('qiConvertSlippageVal');
        if (rateEl) rateEl.textContent = '...';

        const [, quoteRes] = await Promise.allSettled([
            fetchConvertFeeEstimate(),
            fetch(`/api/qi/quote?direction=${encodeURIComponent(qiState.convertDirection)}&amount=${encodeURIComponent(amount)}`).then(r => r.json())
        ]);

        try {
            if (quoteRes.status !== 'fulfilled') throw new Error('Quote request failed');
            const data = quoteRes.value;
            if (data.error) throw new Error(data.error);
            qiState.lastConvertQuote = data;
            if (rateEl) rateEl.textContent = data.rateLabel;
            if (outEl) outEl.textContent = `~${data.expectedOutput} ${data.toAsset}`;
            if (minEl) {
                const maxSlipBps = parseInt(document.querySelector('input[name="qiMaxSlippage"]:checked')?.value || '100', 10);
                const expNum = parseFloat(String(data.expectedOutput || '0').replace(',', '.'));
                const minNum = Number.isFinite(expNum) && expNum > 0 ? expNum * (1 - maxSlipBps / 10000) : 0;
                minEl.textContent = `≥ ${formatNumTrim(minNum, data.toAsset === 'Qi' ? 3 : 6)} ${data.toAsset}`;
            }
            if (slipEl) slipEl.textContent = `${data.expectedSlippagePct}%`;
            updateConvertSlippageWarning();
        } catch (_) {
            qiState.lastConvertQuote = null;
            if (rateEl) rateEl.textContent = '—';
            if (outEl) outEl.textContent = '—';
            if (minEl) minEl.textContent = '—';
            if (slipEl) slipEl.textContent = '—';
            updateConvertSlippageWarning();
        }
    }

    async function handleQiConvertSubmit(e) {
        e.preventDefault();
        const amount = document.getElementById('qiConvertAmountInput').value.trim();
        const toAddress = document.getElementById('qiConvertDestInput').value.trim() || undefined;
        const quaiSource = document.getElementById('qiConvertQuaiSourceSelect').value;
        const maxSlippageBps = parseInt(document.querySelector('input[name="qiMaxSlippage"]:checked')?.value || '100', 10);
        const password = document.getElementById('qiConvertPasswordInput').value || undefined;
        const bip39Passphrase = document.getElementById('qiConvertBip39Input').value || undefined;

        const q = qiState.lastConvertQuote;
        if (qiState.convertDirection === 'quai-to-qi' && q && Number(q.expectedSlippagePct || 0) > (maxSlippageBps / 100)) {
            const ok = window.confirm(
                lang() === 'pt'
                    ? `ATENÇÃO: O slippage estimado (${q.expectedSlippagePct}%) é maior que seu limite (${maxSlippageBps / 100}%). O protocolo provavelmente vai REEMBOLSAR os ${amount} QUAI e cobrar a taxa de gás! Deseja enviar mesmo assim?`
                    : `WARNING: Estimated slippage (${q.expectedSlippagePct}%) exceeds your limit (${maxSlippageBps / 100}%). The protocol will likely REFUND ${amount} QUAI and burn gas! Continue anyway?`
            );
            if (!ok) return;
        }

        const btn = document.getElementById('btnConfirmQiConvert');
        btn.disabled = true;
        btn.textContent = tr('btnBroadcasting');
        setModalError('qiConvertErrorBox', '');
        document.getElementById('qiConvertUpgradeAction')?.classList.add('hidden');

        try {
            let finalData;
            const intervalEnabled = Boolean(document.getElementById('chkQiIntervalEnabled')?.checked);
            if (intervalEnabled) {
                const transactionCount = Math.max(1, Math.min(100, parseInt(document.getElementById('qiIntervalTxCountInput')?.value || '4', 10) || 4));
                const intervalMinutes = Math.max(1, Math.min(120, parseInt(document.getElementById('qiIntervalMinutesInput')?.value || '15', 10) || 15));
                const intRes = await fetch('/api/qi/intervals/start', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        direction: qiState.convertDirection,
                        slot: getCurrentSlotKey(),
                        quaiSource,
                        toAddress,
                        amountPerTx: amount,
                        maxSlippageBps,
                        transactionCount,
                        intervalMinutes,
                        password,
                        bip39Passphrase
                    })
                });
                const intData = await intRes.json();
                if (intData.error) throw new Error(intData.error);

                if (intData.requiresLedgerSign && intData.plan) {
                    const batch1 = await signLedgerIntervalBatch(intData.plan);
                    toast(
                        lang() === 'pt'
                            ? `Lote #1/${intData.plan.transactionCount} enviado! Acompanhe os próximos blocos no painel de Lotes por Bloco.`
                            : `Batch #1/${intData.plan.transactionCount} sent! Track upcoming Prime Block batches in the Interval panel.`,
                        'success',
                        batch1?.explorerUrl ? { href: batch1.explorerUrl, label: 'QuaiScan ↗' } : null
                    );
                } else {
                    const firstTx = intData.plan?.transactions?.[0];
                    toast(
                        lang() === 'pt'
                            ? `Conversão em ${intData.plan.transactionCount} lotes iniciada! Lote #1/${intData.plan.transactionCount} enviado (${intervalMinutes}m entre lotes).`
                            : `Interval conversion (${intData.plan.transactionCount} batches) started! Batch #1 sent (${intervalMinutes}m apart).`,
                        'success',
                        firstTx?.explorerUrl ? { href: firstTx.explorerUrl, label: 'QuaiScan ↗' } : null
                    );
                }
                document.getElementById('chkQiIntervalEnabled').checked = false;
                updateIntervalModalUi();
                document.getElementById('qiConvertModal').classList.add('hidden');
                document.getElementById('qiConvertAmountInput').value = '';
                document.getElementById('qiConvertPasswordInput').value = '';
                setTimeout(() => {
                    if (bridge().fetchBalances) bridge().fetchBalances();
                    refreshQiStatus();
                }, 1500);
                return;
            }

            if (qiState.convertDirection === 'qi-to-quai' && qiState.mode === 'ledger-qi') {
                const ws = walletState();
                const destQuai = toAddress || (quaiSource === 'derived' ? (ws.derivedAddress || ws.mainAddress) : (ws.mainAddress || ws.derivedAddress));
                finalData = await signAndBroadcastLedgerQiTx({
                    slot: getCurrentSlotKey(),
                    mode: 'convert-to-quai',
                    amount,
                    toQuaiAddress: destQuai,
                    maxSlippageBps,
                    bannerId: 'qiConvertLedgerBanner',
                    bannerTextId: 'qiConvertLedgerBannerText'
                });
            } else {
                const res = await fetch('/api/qi/convert', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        direction: qiState.convertDirection,
                        slot: getCurrentSlotKey(),
                        quaiSource,
                        toAddress,
                        amount,
                        maxSlippageBps,
                        password,
                        bip39Passphrase
                    })
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error);

                finalData = data;
                if (data.requiresLedgerSign && data.ledgerTxParams) {
                    finalData = await signAndBroadcastViaLedger(
                        data.ledgerTxParams,
                        'qiConvertLedgerBanner',
                        'qiConvertLedgerBannerText'
                    );
                }
            }

            toast(
                lang() === 'pt'
                    ? `Conversão transmitida! Bloco #${finalData.blockNumber || '...'} • Hash: ${finalData.hash.slice(0, 10)}... (Lockup ~2 sem. / Prime Pool)`
                    : `Conversion broadcast! Block #${finalData.blockNumber || '...'} • Hash: ${finalData.hash.slice(0, 10)}... (~2-week lockup)`,
                'success',
                finalData.explorerUrl ? { href: finalData.explorerUrl, label: 'QuaiScan ↗' } : null
            );
            document.getElementById('qiConvertModal').classList.add('hidden');
            document.getElementById('qiConvertAmountInput').value = '';
            document.getElementById('qiConvertPasswordInput').value = '';
            setTimeout(async () => {
                if (bridge().fetchBalances) bridge().fetchBalances();
                await refreshQiStatus();
                if (qiState.mode === 'ledger-qi') {
                    fetch('/api/ledger/qi/sync', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ slot: getCurrentSlotKey() })
                    }).then(() => refreshQiStatus()).catch(() => {});
                }
            }, 2000);
            if (qiState.convertDirection === 'quai-to-qi') {
                setTimeout(async () => {
                    if (bridge().fetchBalances) bridge().fetchBalances();
                    if (qiState.mode === 'ledger-qi') {
                        await fetch('/api/ledger/qi/sync', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ slot: getCurrentSlotKey() })
                        }).catch(() => {});
                    }
                    await refreshQiStatus();
                }, 25000);
            }
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            setModalError('qiConvertErrorBox', `❌ ${msg}`);
            if (err && (err.code === 'QUAI_APP_QI_DEST_UNSUPPORTED' || err.code === 'QI_APP_UPGRADE_REQUIRED')) {
                document.getElementById('qiConvertUpgradeAction')?.classList.remove('hidden');
            }
            toast(`${tr('errorPrefix')}${msg}`, 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = tr('btnConfirmConvert');
        }
    }

    // ============================================================
    // MODAL 10: WRAP / UNWRAP wQI + CLAIM DEPOSIT
    // ============================================================
    function setWrapMode(mode) {
        qiState.wrapMode = mode === 'unwrap' ? 'unwrap' : 'wrap';
        document.getElementById('tabBtnWrapQi')?.classList.toggle('active', qiState.wrapMode === 'wrap');
        document.getElementById('tabBtnUnwrapWqi')?.classList.toggle('active', qiState.wrapMode === 'unwrap');

        const hint = document.getElementById('qiWrapModeHint');
        const amtLabel = document.getElementById('qiWrapAmountLabel');
        const btn = document.getElementById('btnConfirmQiWrap');

        if (qiState.wrapMode === 'wrap') {
            if (hint) hint.textContent = tr('qiWrapDesc');
            if (amtLabel) amtLabel.textContent = lang() === 'pt' ? 'Valor (Qi):' : 'Amount (Qi):';
            if (btn) btn.textContent = tr('btnExecuteWrap');
        } else {
            if (hint) hint.textContent = tr('qiUnwrapDesc');
            if (amtLabel) amtLabel.textContent = lang() === 'pt' ? 'Valor (wQI):' : 'Amount (wQI):';
            if (btn) btn.textContent = tr('btnExecuteUnwrap');
        }

        const ws = walletState();
        const needsPassword = qiState.wrapMode === 'wrap'
            ? (qiState.mode !== 'ledger-qi' && !qiState.qiUnlocked)
            : (!ws.isLedger && !ws.isUnlocked);
        document.getElementById('qiWrapPasswordGroup').classList.toggle('hidden', !needsPassword);
        const quaiSource = document.getElementById('qiWrapQuaiSourceSelect')?.value || 'main';
        const needsBip39 = ws.walletType === 'software' && !ws.hasBip39InSession && (
            (qiState.wrapMode === 'unwrap' && quaiSource === 'derived') || (qiState.wrapMode === 'wrap' && qiState.activeSlot === 'derived')
        );
        document.getElementById('qiWrapBip39Group').classList.toggle('hidden', !needsBip39);

        const wrapBalEl = document.getElementById('qiWrapBalanceVal');
        const wrapBalAssetEl = document.getElementById('qiWrapBalanceAsset');
        if (wrapBalEl && wrapBalAssetEl) {
            if (qiState.wrapMode === 'wrap') {
                wrapBalEl.textContent = getCurrentSlotData().spendableQi || '0';
                wrapBalAssetEl.textContent = 'Qi';
            } else {
                const wBal = quaiSource === 'derived' ? (qiState.wqi.derived?.balanceWqi || '0') : (qiState.wqi.main?.balanceWqi || '0');
                wrapBalEl.textContent = wBal;
                wrapBalAssetEl.textContent = 'wQI';
            }
        }

        const wrapAppHint = document.getElementById('qiWrapLedgerAppHint');
        if (wrapAppHint) {
            if (ws.isLedger) {
                const appName = qiState.wrapMode === 'wrap' ? 'Quai Qi' : 'Quai';
                wrapAppHint.textContent = lang() === 'pt'
                    ? `🔐 Ledger: esta operação usa o aplicativo "${appName}" na sua Ledger.`
                    : `🔐 Ledger: this operation uses the "${appName}" app on your Ledger.`;
                wrapAppHint.classList.remove('hidden');
            } else {
                wrapAppHint.classList.add('hidden');
            }
        }
    }

    function openQiWrapModal(mode = 'wrap') {
        const ws = walletState();
        const sel = document.getElementById('qiWrapQuaiSourceSelect');
        if (sel) {
            const optMain = sel.querySelector('option[value="main"]');
            const optDerived = sel.querySelector('option[value="derived"]');
            if (optMain) optMain.disabled = !ws.mainAddress;
            if (optDerived) optDerived.disabled = !ws.derivedAddress;
            sel.value = ws.mainAddress ? 'main' : 'derived';
        }
        sanitizeDecimalInput(document.getElementById('qiWrapAmountInput'), '');
        setModalError('qiWrapErrorBox', '');
        setWrapMode(mode);
        document.getElementById('qiWrapModal').classList.remove('hidden');
    }

    async function handleQiWrapSubmit(e) {
        e.preventDefault();
        const amount = document.getElementById('qiWrapAmountInput').value.trim();
        const dest = document.getElementById('qiWrapDestInput').value.trim() || undefined;
        const quaiSource = document.getElementById('qiWrapQuaiSourceSelect').value;
        const password = document.getElementById('qiWrapPasswordInput').value || undefined;
        const bip39Passphrase = document.getElementById('qiWrapBip39Input').value || undefined;

        const btn = document.getElementById('btnConfirmQiWrap');
        btn.disabled = true;
        btn.textContent = tr('btnBroadcasting');
        setModalError('qiWrapErrorBox', '');

        try {
            let finalData;
            if (qiState.wrapMode === 'wrap' && qiState.mode === 'ledger-qi') {
                const ws = walletState();
                const destQuai = dest || (quaiSource === 'derived' ? (ws.derivedAddress || ws.mainAddress) : (ws.mainAddress || ws.derivedAddress));
                finalData = await signAndBroadcastLedgerQiTx({
                    slot: getCurrentSlotKey(),
                    mode: 'wrap',
                    amount,
                    toQuaiAddress: destQuai,
                    bannerId: 'qiWrapLedgerBanner',
                    bannerTextId: 'qiWrapLedgerBannerText'
                });
            } else {
                const endpoint = qiState.wrapMode === 'wrap' ? '/api/qi/wrap' : '/api/qi/unwrap';
                const body = qiState.wrapMode === 'wrap'
                    ? { slot: getCurrentSlotKey(), toQuaiAddress: dest || (quaiSource === 'derived' ? walletState().derivedAddress : walletState().mainAddress), amount, password, bip39Passphrase }
                    : { quaiSource, toQiAddress: dest, amount, password, bip39Passphrase };

                const res = await fetch(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const data = await res.json();
                if (data.error) throw new Error(data.error);

                finalData = data;
                if (data.requiresLedgerSign && data.ledgerTxParams) {
                    finalData = await signAndBroadcastViaLedger(
                        data.ledgerTxParams,
                        'qiWrapLedgerBanner',
                        'qiWrapLedgerBannerText'
                    );
                }
            }

            toast(
                lang() === 'pt'
                    ? `${qiState.wrapMode === 'wrap' ? 'Wrap Qi ➔ wQI' : 'Unwrap wQI ➔ Qi'} enviado! Hash: ${finalData.hash.slice(0, 10)}...`
                    : `${qiState.wrapMode === 'wrap' ? 'Wrap Qi ➔ wQI' : 'Unwrap wQI ➔ Qi'} broadcast! Hash: ${finalData.hash.slice(0, 10)}...`,
                'success',
                finalData.explorerUrl ? { href: finalData.explorerUrl, label: 'QuaiScan ↗' } : null
            );
            document.getElementById('qiWrapModal').classList.add('hidden');
            document.getElementById('qiWrapAmountInput').value = '';
            document.getElementById('qiWrapPasswordInput').value = '';
            setTimeout(() => refreshQiStatus(), 1500);
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            setModalError('qiWrapErrorBox', `❌ ${msg}`);
            toast(`${tr('errorPrefix')}${msg}`, 'error');
        } finally {
            setWrapMode(qiState.wrapMode);
            btn.disabled = false;
        }
    }

    async function handleClaimWqiDeposit() {
        const mainPending = BigInt(qiState.wqi.main?.pendingDepositWei || '0');
        const quaiSource = mainPending > 0n ? 'main' : 'derived';
        const ws = walletState();

        let password;
        if (!ws.isLedger && !ws.isUnlocked) {
            password = window.prompt(lang() === 'pt' ? 'Digite a senha da carteira para resgatar o depósito wQI:' : 'Enter your wallet password to claim wQI deposit:');
            if (!password) return;
        }

        try {
            const res = await fetch('/api/qi/claim-wqi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quaiSource, password })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);

            let finalData = data;
            if (data.requiresLedgerSign && data.ledgerTxParams) {
                finalData = await signAndBroadcastViaLedger(data.ledgerTxParams);
            }
            toast(
                lang() === 'pt' ? `Depósito wQI resgatado! Hash: ${finalData.hash.slice(0, 10)}...` : `wQI deposit claimed! Hash: ${finalData.hash.slice(0, 10)}...`,
                'success',
                finalData.explorerUrl ? { href: finalData.explorerUrl, label: 'QuaiScan ↗' } : null
            );
            setTimeout(() => refreshQiStatus(), 1500);
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        }
    }

    // ============================================================
    // MODAL 11: COMPANION QI WALLET SETUP (LEDGER / ONEKEY)
    // ============================================================
    function setCompanionMode(mode) {
        qiState.companionAction = mode === 'restore' ? 'restore' : 'create';
        document.getElementById('tabCompanionCreate')?.classList.toggle('active', qiState.companionAction === 'create');
        document.getElementById('tabCompanionRestore')?.classList.toggle('active', qiState.companionAction === 'restore');
        document.getElementById('qiCompanionCreateFields')?.classList.toggle('hidden', qiState.companionAction !== 'create');
        document.getElementById('qiCompanionRestoreFields')?.classList.toggle('hidden', qiState.companionAction !== 'restore');
    }

    function openCompanionModal(mode = 'create') {
        setCompanionMode(mode);
        document.getElementById('qiCompanionModal').classList.remove('hidden');
    }

    async function handleCompanionSubmit(e) {
        e.preventDefault();
        const password = document.getElementById('qiCompanionPwdInput').value;
        const confirmPwd = document.getElementById('qiCompanionPwdConfirmInput').value;
        if (!password || password.length < 6) {
            toast(tr('errorPasswordTooShort'), 'error');
            return;
        }
        if (password !== confirmPwd) {
            toast(tr('errorPasswordsMismatch'), 'error');
            return;
        }

        const payload = {
            action: qiState.companionAction,
            password
        };
        if (qiState.companionAction === 'create') {
            payload.wordCount = parseInt(document.querySelector('input[name="qiCompWordCount"]:checked')?.value || '12', 10);
        } else {
            payload.seedPhrase = document.getElementById('qiCompanionSeedInput').value.trim();
            payload.bip39Passphrase = document.getElementById('qiCompanionBip39Input').value || '';
        }

        const btn = document.getElementById('btnConfirmCompanionQi');
        btn.disabled = true;

        try {
            const res = await fetch('/api/qi/companion/setup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);

            document.getElementById('qiCompanionModal').classList.add('hidden');
            document.getElementById('qiCompanionPwdInput').value = '';
            document.getElementById('qiCompanionPwdConfirmInput').value = '';
            document.getElementById('qiCompanionSeedInput').value = '';

            if (data.seedPhrase && bridge().showSeedBackupModal) {
                bridge().showSeedBackupModal(data.seedPhrase);
            }
            toast(lang() === 'pt' ? 'Carteira Qi Complementar ativada com sucesso!' : 'Companion Qi Wallet enabled successfully!', 'success');
            await refreshQiStatus();
        } catch (err) {
            const msg = err && err.message ? err.message : String(err);
            toast(`${tr('errorPrefix')}${msg}`, 'error');
        } finally {
            btn.disabled = false;
        }
    }

    async function handleRemoveCompanionQi() {
        const ok = window.confirm(
            lang() === 'pt'
                ? 'Remover a Carteira Qi Complementar deste servidor? Sua carteira física Ledger/OneKey NÃO será afetada. Certifique-se de ter a seed Qi salva!'
                : 'Remove the Companion Qi Wallet from this server? Your Ledger/OneKey hardware wallet will NOT be affected. Make sure your Qi seed is backed up!'
        );
        if (!ok) return;
        try {
            const res = await fetch('/api/qi/companion/remove', { method: 'POST' });
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            toast(lang() === 'pt' ? 'Carteira Qi Complementar removida.' : 'Companion Qi Wallet removed.', 'info');
            await refreshQiStatus();
        } catch (err) {
            toast(`${tr('errorPrefix')}${err.message}`, 'error');
        }
    }

    // ============================================================
    // MODAL 12: SEND WRAPPED QI (wQI QRC-20 — 100% LEDGER & SOFTWARE)
    // ============================================================
    function updateWqiSendModalUi() {
        const ws = walletState();
        const sel = document.getElementById('wqiSendSourceSelect');
        const source = sel ? sel.value : 'main';
        const bal = source === 'derived'
            ? (qiState.wqi.derived?.balanceWqi || '0')
            : (qiState.wqi.main?.balanceWqi || '0');
        const hint = document.getElementById('wqiSendAvailableHint');
        if (hint) hint.textContent = bal;

        const otherBtn = document.getElementById('btnWqiSetOtherOwn');
        if (otherBtn) {
            const hasOther = source === 'main' ? Boolean(ws.derivedAddress) : Boolean(ws.mainAddress);
            otherBtn.classList.toggle('hidden', !hasOther);
            otherBtn.textContent = source === 'main'
                ? (lang() === 'pt' ? 'Usar 25 Palavras' : 'Use 25 Words')
                : (lang() === 'pt' ? 'Usar Principal' : 'Use Main');
        }

        document.getElementById('wqiSendPasswordGroup')?.classList.toggle('hidden', ws.isLedger || ws.isUnlocked);
        const needsBip39 = ws.walletType === 'software' && source === 'derived' && !ws.hasBip39InSession;
        document.getElementById('wqiSendBip39Group')?.classList.toggle('hidden', !needsBip39);

        const btn = document.getElementById('btnConfirmWqiSend');
        if (btn && !btn.disabled) {
            btn.textContent = ws.isLedger
                ? (lang() === 'pt' ? '🔐 Assinar wQI na Ledger e Enviar' : '🔐 Sign wQI on Ledger & Send')
                : tr('btnSendWqiConfirm');
        }
    }

    function openWqiSendModal() {
        const ws = walletState();
        const sel = document.getElementById('wqiSendSourceSelect');
        if (sel) {
            const optMain = sel.querySelector('option[value="main"]');
            const optDerived = sel.querySelector('option[value="derived"]');
            if (optMain) optMain.disabled = !ws.mainAddress;
            if (optDerived) optDerived.disabled = !ws.derivedAddress;
            // Default to whichever linked account has wQI balance
            const mainBal = parseFloat(qiState.wqi.main?.balanceWqi || '0');
            const derivedBal = parseFloat(qiState.wqi.derived?.balanceWqi || '0');
            if (ws.derivedAddress && derivedBal > 0 && mainBal === 0) {
                sel.value = 'derived';
            } else {
                sel.value = ws.mainAddress ? 'main' : 'derived';
            }
        }
        updateWqiSendModalUi();
        document.getElementById('wqiSendModal').classList.remove('hidden');
    }

    async function handleWqiSendSubmit(e) {
        e.preventDefault();
        const quaiSource = document.getElementById('wqiSendSourceSelect').value;
        const toAddress = document.getElementById('wqiSendDestInput').value.trim();
        const amount = document.getElementById('wqiSendAmountInput').value.trim();
        const password = document.getElementById('wqiSendPasswordInput').value || undefined;
        const bip39Passphrase = document.getElementById('wqiSendBip39Input').value || undefined;

        const btn = document.getElementById('btnConfirmWqiSend');
        btn.disabled = true;
        btn.textContent = tr('btnBroadcasting');

        try {
            const res = await fetch('/api/qi/transfer-wqi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ quaiSource, toAddress, amount, password, bip39Passphrase })
            });
            const data = await res.json();
            if (data.error) throw new Error(data.error);

            let finalData = data;
            if (data.requiresLedgerSign && data.ledgerTxParams) {
                finalData = await signAndBroadcastViaLedger(
                    data.ledgerTxParams,
                    'wqiSendLedgerBanner',
                    'wqiSendLedgerBannerText'
                );
            }

            toast(
                lang() === 'pt'
                    ? `Envio de ${amount} wQI transmitido! Hash: ${finalData.hash.slice(0, 10)}...`
                    : `Sent ${amount} wQI! Hash: ${finalData.hash.slice(0, 10)}...`,
                'success',
                finalData.explorerUrl ? { href: finalData.explorerUrl, label: 'QuaiScan ↗' } : null
            );
            document.getElementById('wqiSendModal').classList.add('hidden');
            document.getElementById('wqiSendDestInput').value = '';
            document.getElementById('wqiSendAmountInput').value = '';
            document.getElementById('wqiSendPasswordInput').value = '';
            setTimeout(() => {
                if (bridge().fetchBalances) bridge().fetchBalances();
                refreshQiStatus();
            }, 1500);
        } catch (err) {
            toast(`${tr('errorSending')}${err.message}`, 'error');
        } finally {
            btn.disabled = false;
            updateWqiSendModalUi();
        }
    }

    function initQiEvents() {
        document.getElementById('btnSwitchLedgerQuai')?.addEventListener('click', () => switchLedger('quai'));
        document.getElementById('btnSwitchLedgerQi')?.addEventListener('click', () => switchLedger('qi'));

        document.getElementById('btnQiSync')?.addEventListener('click', () => handleQiSync(false));
        document.getElementById('btnQiFullScan')?.addEventListener('click', () => handleQiSync(true));
        document.getElementById('btnQiReconcileActivity')?.addEventListener('click', handleQuickReconcileActivity);
        document.getElementById('btnQiAggregate')?.addEventListener('click', handleQiAggregate);
        document.getElementById('btnQiOpenChannel')?.addEventListener('click', handleOpenChannel);

        document.getElementById('btnQiSlotMain')?.addEventListener('click', () => {
            qiState.activeSlot = 'main';
            renderQiDashboard();
        });
        document.getElementById('btnQiSlotDerived')?.addEventListener('click', () => {
            qiState.activeSlot = 'derived';
            renderQiDashboard();
        });

        document.getElementById('btnQrQiPaymentCode')?.addEventListener('click', () => {
            const pc = getCurrentSlotData().paymentCode;
            if (pc && bridge().openQrModal) {
                bridge().openQrModal(pc, lang() === 'pt' ? 'Receber Qi (BIP-47 Payment Code)' : 'Receive Qi (BIP-47 Payment Code)');
            }
        });
        document.getElementById('btnQrQiAddress')?.addEventListener('click', () => {
            const addr = getCurrentSlotData().receiveAddress;
            if (addr && bridge().openQrModal) {
                bridge().openQrModal(addr, lang() === 'pt' ? 'Endereço Qi (Cyprus-1)' : 'Qi Address (Cyprus-1)');
            }
        });

        // Modals triggers
        document.getElementById('btnOpenQiSend')?.addEventListener('click', openQiSendModal);
        document.getElementById('btnQiSendMax')?.addEventListener('click', () => {
            const spendable = getCurrentSlotData().spendableQi || '0';
            document.getElementById('qiSendAmountInput').value = spendable;
        });
        document.getElementById('qiSendForm')?.addEventListener('submit', handleQiSendSubmit);

        document.getElementById('btnOpenQiConvert')?.addEventListener('click', () => openQiConvertModal('quai-to-qi'));
        document.getElementById('btnFlipConvertDir')?.addEventListener('click', () => {
            qiState.convertDirection = qiState.convertDirection === 'quai-to-qi' ? 'qi-to-quai' : 'quai-to-qi';
            updateConvertModalUi();
        });
        document.getElementById('qiConvertAmountInput')?.addEventListener('input', () => {
            updateGasRatioWarning();
            updateIntervalModalUi();
            scheduleConvertQuote();
        });
        document.getElementById('chkQiIntervalEnabled')?.addEventListener('change', updateIntervalModalUi);
        document.getElementById('qiIntervalTxCountInput')?.addEventListener('input', updateIntervalModalUi);
        document.getElementById('qiIntervalMinutesInput')?.addEventListener('input', updateIntervalModalUi);
        document.getElementById('btnQiCalcIntervalsMax')?.addEventListener('click', async () => {
            const est = qiState.convertFeeEstimate || await fetchConvertFeeEstimate();
            const amtNum = parseFloat(String(document.getElementById('qiConvertAmountInput')?.value || '0').replace(',', '.'));
            const maxAvail = parseFloat(est?.maxConvertible || est?.availableBalance || '0');
            const feeNum = parseFloat(est?.estimatedFee || '0') || 0;
            if (!Number.isFinite(amtNum) || amtNum <= 0 || !Number.isFinite(maxAvail) || maxAvail <= 0) return;
            const perBatchTotal = qiState.convertDirection === 'quai-to-qi' ? (amtNum + feeNum) : amtNum;
            const count = Math.max(1, Math.min(100, Math.floor(maxAvail / Math.max(0.001, perBatchTotal))));
            const txCountEl = document.getElementById('qiIntervalTxCountInput');
            if (txCountEl) txCountEl.value = String(count);
            updateIntervalModalUi();
        });
        document.getElementById('qiConvertQuaiSourceSelect')?.addEventListener('change', updateConvertModalUi);
        document.getElementById('qiConvertDestInput')?.addEventListener('input', updateConvertModalUi);
        document.getElementById('qiConvertDestInput')?.addEventListener('change', scheduleConvertQuote);
        document.querySelectorAll('input[name="qiMaxSlippage"]').forEach(r => r.addEventListener('change', () => {
            updateConvertSlippageWarning();
            scheduleConvertQuote();
        }));
        document.getElementById('btnQiOptimalBatch')?.addEventListener('click', applyOptimalConvertAmount);
        document.getElementById('btnQiConvertMax')?.addEventListener('click', handleConvertMaxClick);
        document.getElementById('btnQiFixSafeAmount')?.addEventListener('click', (e) => {
            const safeVal = e.currentTarget?.dataset?.safeQuai;
            if (safeVal) {
                const input = document.getElementById('qiConvertAmountInput');
                if (input) {
                    input.value = safeVal;
                    fetchConvertQuote();
                }
            } else {
                applyOptimalConvertAmount();
            }
        });
        document.getElementById('qiConvertForm')?.addEventListener('submit', handleQiConvertSubmit);

        document.getElementById('btnOpenQiWrap')?.addEventListener('click', () => openQiWrapModal('wrap'));
        document.getElementById('btnQuickWrapQi')?.addEventListener('click', () => openQiWrapModal('wrap'));
        document.getElementById('btnQuickUnwrapWqi')?.addEventListener('click', () => openQiWrapModal('unwrap'));
        document.getElementById('tabBtnWrapQi')?.addEventListener('click', () => setWrapMode('wrap'));
        document.getElementById('tabBtnUnwrapWqi')?.addEventListener('click', () => setWrapMode('unwrap'));
        document.getElementById('qiWrapQuaiSourceSelect')?.addEventListener('change', () => setWrapMode(qiState.wrapMode));
        document.getElementById('btnQiWrapMax')?.addEventListener('click', () => {
            const input = document.getElementById('qiWrapAmountInput');
            if (!input) return;
            if (qiState.wrapMode === 'wrap') {
                input.value = getCurrentSlotData().spendableQi || '0';
            } else {
                const qSrc = document.getElementById('qiWrapQuaiSourceSelect')?.value || 'main';
                input.value = qSrc === 'derived'
                    ? (qiState.wqi.derived?.balanceWqi || '0')
                    : (qiState.wqi.main?.balanceWqi || '0');
            }
        });
        document.getElementById('qiWrapForm')?.addEventListener('submit', handleQiWrapSubmit);
        document.getElementById('btnClaimWqiDeposit')?.addEventListener('click', handleClaimWqiDeposit);

        document.getElementById('btnOpenCompanionCreate')?.addEventListener('click', () => openCompanionModal('create'));
        document.getElementById('btnOpenCompanionImport')?.addEventListener('click', () => openCompanionModal('restore'));
        document.getElementById('tabCompanionCreate')?.addEventListener('click', () => setCompanionMode('create'));
        document.getElementById('tabCompanionRestore')?.addEventListener('click', () => setCompanionMode('restore'));
        document.getElementById('qiCompanionForm')?.addEventListener('submit', handleCompanionSubmit);
        document.getElementById('btnRemoveCompanionQi')?.addEventListener('click', handleRemoveCompanionQi);

        // Ledger Native Qi ("Quai Qi" App) Dashboard Buttons
        document.getElementById('btnInstallQuaiQiFromDash')?.addEventListener('click', handleInstallQuaiQiFromDashboard);
        document.getElementById('btnUpgradeQuaiQiCard')?.addEventListener('click', async () => {
            await installOrUpgradeQuaiQi({
                bannerEl: document.getElementById('qiCardLedgerBanner'),
                bannerTextEl: document.getElementById('qiCardLedgerBannerText'),
                triggerBtnEl: document.getElementById('btnUpgradeQuaiQiCard')
            });
        });
        document.getElementById('btnUpgradeQuaiQiConvert')?.addEventListener('click', async () => {
            await installOrUpgradeQuaiQi({
                bannerEl: document.getElementById('qiConvertLedgerBanner'),
                bannerTextEl: document.getElementById('qiConvertLedgerBannerText'),
                triggerBtnEl: document.getElementById('btnUpgradeQuaiQiConvert'),
                onSuccess: () => {
                    setModalError('qiConvertErrorBox', '');
                    document.getElementById('qiConvertUpgradeAction')?.classList.add('hidden');
                }
            });
        });
        document.getElementById('btnLinkLedgerQiMain')?.addEventListener('click', () => handleLinkLedgerQi('main'));
        document.getElementById('btnLinkLedgerQiDerived')?.addEventListener('click', () => handleLinkLedgerQi('derived'));
        document.getElementById('btnLinkLedgerQiDerivedInline')?.addEventListener('click', () => handleLinkLedgerQi('derived'));
        document.getElementById('btnScanLedgerBip47')?.addEventListener('click', () => handleLedgerBip47Scan());
        document.getElementById('btnUnlinkLedgerQi')?.addEventListener('click', handleUnlinkLedgerQi);

        // Send & Receive wQI (100% Ledger & Software)
        document.getElementById('btnOpenWqiSendTop')?.addEventListener('click', openWqiSendModal);
        document.getElementById('btnOpenWqiSendCard')?.addEventListener('click', openWqiSendModal);
        document.getElementById('btnBannerSendWqi')?.addEventListener('click', openWqiSendModal);
        document.getElementById('wqiSendSourceSelect')?.addEventListener('change', updateWqiSendModalUi);
        document.getElementById('btnWqiSendMax')?.addEventListener('click', () => {
            const source = document.getElementById('wqiSendSourceSelect')?.value || 'main';
            const bal = source === 'derived'
                ? (qiState.wqi.derived?.balanceWqi || '0')
                : (qiState.wqi.main?.balanceWqi || '0');
            document.getElementById('wqiSendAmountInput').value = bal;
        });
        document.getElementById('btnWqiSetOtherOwn')?.addEventListener('click', () => {
            const ws = walletState();
            const source = document.getElementById('wqiSendSourceSelect')?.value || 'main';
            const target = source === 'main' ? ws.derivedAddress : ws.mainAddress;
            if (target) document.getElementById('wqiSendDestInput').value = target;
        });
        document.getElementById('wqiSendForm')?.addEventListener('submit', handleWqiSendSubmit);

        document.getElementById('btnQrWqiMain')?.addEventListener('click', () => {
            const addr = walletState().mainAddress;
            if (addr && bridge().openQrModal) {
                bridge().openQrModal(addr, lang() === 'pt' ? 'Receber wQI (Carteira Principal)' : 'Receive wQI (Main Wallet)');
            }
        });
        document.getElementById('btnQrWqiDerived')?.addEventListener('click', () => {
            const addr = walletState().derivedAddress;
            if (addr && bridge().openQrModal) {
                bridge().openQrModal(addr, lang() === 'pt' ? 'Receber wQI (Passphrase 25 Palavras)' : 'Receive wQI (25-Word Passphrase)');
            }
        });
    }

    document.addEventListener('DOMContentLoaded', initQiEvents);

    window.QiWalletUI = {
        refresh: refreshQiStatus,
        switchLedger
    };
})();
