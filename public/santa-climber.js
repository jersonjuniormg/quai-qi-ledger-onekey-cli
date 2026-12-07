// public/santa-climber.js
// Purely visual festive left-rail animation (active only after Enter Wallet):
// Santa arrives from the RIGHT in a magical Reindeer Sleigh, flies to the upper-left Chimney,
// collects the Quai Coin, descends inside the Chimney and translucent Mario-style green tube
// to deliver Quai & gifts under the Christmas Tree on the left of Transaction History,
// warps back up into the Sleigh, flies back across the sky exiting to the RIGHT, waits 10s, and repeats.

(function () {
    const STORAGE_KEY = 'quai_santa_enabled';
    const MUSIC_STORAGE_KEY = 'quai_santa_music_enabled';
    const SANTA_W = 54;
    const SANTA_H = 62;
    const PIPE_W = 60;
    const SLEIGH_W = 148;
    const SLEIGH_H = 68;
    const REPEAT_DELAY_MS = 10000;

    let enabled = true;
    let musicEnabled = true;
    try {
        enabled = localStorage.getItem(STORAGE_KEY) !== 'false';
        musicEnabled = localStorage.getItem(MUSIC_STORAGE_KEY) !== 'false';
    } catch (_) {}

    let santaEl = null;
    let svgEl = null;
    let carriedCoinEl = null;
    let chimneyEl = null;
    let chimneyCoinEl = null;
    let sleighEl = null;
    let sleighSvgEl = null;
    let pipeBackEl = null;
    let pipeFrontEl = null;
    let treeEl = null;
    let snowCanvasEl = null;
    let snowCtx = null;
    let snowFlakes = [];
    let snowRafId = null;
    let snowLastTime = 0;

    // Web Audio Christmas Music-Box Synthesizer state
    let audioCtx = null;
    let masterGain = null;
    let sleighNoiseBuf = null;
    let musicSchedulerId = null;
    let musicStepIdx = 0;
    let nextNoteTime = 0;
    let musicUnlocked = false;

    let rafId = null;
    let waitTimer = null;
    let phase = 'idle'; // 'idle' | 'run'
    let currentMode = '';
    let currentFlip = null;
    let currentSleighFlip = null;
    let deliveries = 0;

    function createSantaSvg() {
        const el = document.createElement('div');
        el.id = 'santaClimberActor';
        el.className = 'santa-climber hidden';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = `
            <svg viewBox="0 0 68 74" width="${SANTA_W}" height="${SANTA_H}" class="santa-svg">
                <defs>
                    <linearGradient id="santaCoatGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#f43f5e"/>
                        <stop offset="100%" stop-color="#be123c"/>
                    </linearGradient>
                    <linearGradient id="santaSackGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#b91c1c"/>
                        <stop offset="100%" stop-color="#7f1d1d"/>
                    </linearGradient>
                    <radialGradient id="quaiCoinGold" cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stop-color="#fef08a"/>
                        <stop offset="55%" stop-color="#f59e0b"/>
                        <stop offset="100%" stop-color="#b45309"/>
                    </radialGradient>
                </defs>
                <!-- Gift Sack on Back -->
                <g class="santa-sack">
                    <ellipse cx="16" cy="40" rx="11.5" ry="13.5" fill="url(#santaSackGrad)" stroke="#7f1d1d" stroke-width="1.3"/>
                    <rect x="8" y="21" width="9" height="8" rx="1.2" fill="#10b981" stroke="#065f46" stroke-width="0.9" transform="rotate(-14 12 25)"/>
                    <path d="M11.5 20.5 L13.5 29 M7.5 25 L16.5 23.5" stroke="#fde047" stroke-width="1.5"/>
                    <path d="M11 28 Q16 25 22 29" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>
                    <circle cx="15" cy="41.5" r="4.8" fill="#e20101" stroke="#fde047" stroke-width="1.2"/>
                    <text x="15" y="44" text-anchor="middle" font-size="6.5" font-weight="800" fill="#fff" font-family="sans-serif">Q</text>
                </g>
                <!-- Legs & Boots -->
                <g class="santa-leg santa-leg-l">
                    <rect x="24" y="49" width="7.2" height="12" rx="3" fill="#dc2626"/>
                    <rect x="22.5" y="57.5" width="10.5" height="6" rx="2.5" fill="#0f172a"/>
                    <rect x="23" y="56.5" width="9.5" height="2" rx="1" fill="#f8fafc"/>
                </g>
                <g class="santa-leg santa-leg-r">
                    <rect x="34.5" y="49" width="7.2" height="12" rx="3" fill="#b91c1c"/>
                    <rect x="33.5" y="57.5" width="10.5" height="6" rx="2.5" fill="#0f172a"/>
                    <rect x="34" y="56.5" width="9.5" height="2" rx="1" fill="#f8fafc"/>
                </g>
                <!-- Coat & Belt -->
                <rect x="21" y="30" width="23.5" height="22" rx="9" fill="url(#santaCoatGrad)" stroke="#9f1239" stroke-width="1.1"/>
                <rect x="31" y="31" width="3.5" height="19" rx="1.6" fill="#f8fafc" opacity="0.9"/>
                <rect x="20" y="48" width="25.5" height="4.8" rx="2.4" fill="#ffffff"/>
                <rect x="21" y="41.5" width="23.5" height="4" fill="#0f172a"/>
                <rect x="29.2" y="40.5" width="7" height="6" rx="1.2" fill="none" stroke="#facc15" stroke-width="1.8"/>
                <!-- Back Arm -->
                <g class="santa-arm santa-arm-l">
                    <path d="M23 34 C16 33 13 27 15 22" fill="none" stroke="#be123c" stroke-width="6" stroke-linecap="round"/>
                    <circle cx="15" cy="21" r="3.4" fill="#f8fafc"/>
                    <circle cx="15" cy="19.5" r="3.2" fill="#16a34a"/>
                </g>
                <!-- Head, Beard & Hat -->
                <circle cx="33" cy="22" r="9.6" fill="#fed7aa"/>
                <circle cx="29" cy="23" r="1.8" fill="#fb7185" opacity="0.65"/>
                <circle cx="37" cy="23" r="1.8" fill="#fb7185" opacity="0.65"/>
                <circle cx="30" cy="20" r="1.3" fill="#0f172a"/>
                <circle cx="36" cy="20" r="1.3" fill="#0f172a"/>
                <circle cx="33" cy="21.8" r="1.9" fill="#f43f5e"/>
                <path d="M23.5 23 C23.5 32.5 30 36.5 33 36.5 C36 36.5 42.5 32.5 42.5 23 C40 26 36 25.5 33 24.5 C30 25.5 26 26 23.5 23 Z" fill="#ffffff"/>
                <path d="M27.5 23.5 Q30.5 26 33 24 Q35.5 26 38.5 23.5" fill="#f1f5f9" stroke="#e2e8f0" stroke-width="0.6"/>
                <g class="santa-hat">
                    <path d="M23 17 C24 7.5 35 3.5 45 9.5 C48 11.5 49 15 47.5 18 L43 17 C37 15 28 15 23 17 Z" fill="#e11d48"/>
                    <rect x="22" y="14.5" width="22" height="4.5" rx="2.2" fill="#ffffff"/>
                    <circle cx="48" cy="16.5" r="3.4" fill="#ffffff"/>
                </g>
                <!-- Front Arm + Carried Glowing Quai Coin -->
                <g class="santa-arm santa-arm-r">
                    <path d="M41.5 34 C48.5 33 52.5 27 50.5 20" fill="none" stroke="#e11d48" stroke-width="6" stroke-linecap="round"/>
                    <circle cx="50.5" cy="19.5" r="3.4" fill="#f8fafc"/>
                    <circle cx="50.5" cy="18" r="3.2" fill="#16a34a"/>
                    <g id="santaCarriedCoin" class="santa-carried-coin hidden">
                        <circle cx="54" cy="11" r="7.5" fill="url(#quaiCoinGold)" stroke="#fef08a" stroke-width="1.2"/>
                        <circle cx="54" cy="11" r="5" fill="#e20101"/>
                        <text x="54" y="13.5" text-anchor="middle" font-size="7.2" font-weight="900" fill="#ffffff" font-family="sans-serif">Q</text>
                    </g>
                </g>
            </svg>
        `;
        return el;
    }

    function createChimneyElement() {
        const el = document.createElement('div');
        el.id = 'santaSideChimney';
        el.className = 'santa-side-chimney hidden';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = `
            <div class="chimney-smoke-wrap">
                <span class="chimney-smoke smoke-1"></span>
                <span class="chimney-smoke smoke-2"></span>
                <span class="chimney-smoke smoke-3"></span>
            </div>
            <div id="santaChimneyCoin" class="santa-chimney-coin">
                <svg viewBox="0 0 34 34" width="28" height="28" class="santa-coin-svg">
                    <defs>
                        <radialGradient id="chimneyQuaiGold" cx="32%" cy="28%" r="72%">
                            <stop offset="0%" stop-color="#fef9c3"/>
                            <stop offset="55%" stop-color="#f59e0b"/>
                            <stop offset="100%" stop-color="#b45309"/>
                        </radialGradient>
                    </defs>
                    <circle cx="17" cy="17" r="14.5" fill="url(#chimneyQuaiGold)" stroke="#fde047" stroke-width="1.4"/>
                    <circle cx="17" cy="17" r="10.5" fill="#dc2626" stroke="#fbbf24" stroke-width="1"/>
                    <polygon points="17,9 23.5,17 17,25 10.5,17" fill="none" stroke="#fef08a" stroke-width="1.2" opacity="0.85"/>
                    <text x="17" y="20" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff" font-family="Orbitron, sans-serif">Q</text>
                </svg>
            </div>
            <svg viewBox="0 0 92 104" width="92" height="104" class="chimney-svg">
                <defs>
                    <linearGradient id="brickWallGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stop-color="#991b1b"/>
                        <stop offset="55%" stop-color="#b91c1c"/>
                        <stop offset="100%" stop-color="#7f1d1d"/>
                    </linearGradient>
                    <linearGradient id="snowCapGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#ffffff"/>
                        <stop offset="100%" stop-color="#cbd5e1"/>
                    </linearGradient>
                </defs>
                <!-- Chimney Interior Opening (dark flue) -->
                <rect x="20" y="16" width="52" height="10" rx="3" fill="#0f172a"/>
                <!-- Brick Shaft -->
                <rect x="20" y="24" width="52" height="72" rx="3" fill="url(#brickWallGrad)" stroke="#450a0a" stroke-width="1.4"/>
                <!-- Mortar lines -->
                <g stroke="#fca5a5" stroke-width="1" opacity="0.45">
                    <line x1="20" y1="36" x2="72" y2="36"/>
                    <line x1="20" y1="48" x2="72" y2="48"/>
                    <line x1="20" y1="60" x2="72" y2="60"/>
                    <line x1="20" y1="72" x2="72" y2="72"/>
                    <line x1="20" y1="84" x2="72" y2="84"/>
                    <line x1="37" y1="24" x2="37" y2="36"/>
                    <line x1="55" y1="24" x2="55" y2="36"/>
                    <line x1="29" y1="36" x2="29" y2="48"/>
                    <line x1="46" y1="36" x2="46" y2="48"/>
                    <line x1="63" y1="36" x2="63" y2="48"/>
                    <line x1="37" y1="48" x2="37" y2="60"/>
                    <line x1="55" y1="48" x2="55" y2="60"/>
                    <line x1="29" y1="60" x2="29" y2="72"/>
                    <line x1="46" y1="60" x2="46" y2="72"/>
                    <line x1="63" y1="60" x2="63" y2="72"/>
                    <line x1="37" y1="72" x2="37" y2="84"/>
                    <line x1="55" y1="72" x2="55" y2="84"/>
                    <line x1="29" y1="84" x2="29" y2="96"/>
                    <line x1="46" y1="84" x2="46" y2="96"/>
                    <line x1="63" y1="84" x2="63" y2="96"/>
                </g>
                <!-- Chimney Rim + Snow Cap -->
                <rect x="13" y="15" width="66" height="11" rx="3" fill="#991b1b" stroke="#450a0a" stroke-width="1.3"/>
                <path d="M13 18 C13 13, 24 13, 30 16 C37 12, 54 12, 62 16 C70 13, 79 14, 79 18 L79 22 C74 25, 69 21, 63 23 C56 26, 48 21, 41 24 C34 21, 24 26, 13 21 Z" fill="url(#snowCapGrad)"/>
                <!-- Bottom Fire Hearth / Arch where Santa exits -->
                <path d="M31 96 L31 74 C31 64, 61 64, 61 74 L61 96 Z" fill="#0f172a" stroke="#7f1d1d" stroke-width="1.4"/>
                <path d="M35 96 L35 80 C35 72, 57 72, 57 80 L57 96 Z" fill="rgba(251, 146, 60, 0.25)"/>
            </svg>
        `;
        return el;
    }

    function createSleighElement() {
        const el = document.createElement('div');
        el.id = 'santaSideSleigh';
        el.className = 'santa-side-sleigh hidden';
        el.setAttribute('aria-hidden', 'true');
        // Default SVG faces LEFT (Reindeer on left pulling sleigh on right)
        el.innerHTML = `
            <svg viewBox="0 0 156 74" width="${SLEIGH_W}" height="${SLEIGH_H}" class="santa-sleigh-svg">
                <defs>
                    <linearGradient id="sleighBodyGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stop-color="#e11d48"/>
                        <stop offset="65%" stop-color="#be123c"/>
                        <stop offset="100%" stop-color="#881337"/>
                    </linearGradient>
                    <linearGradient id="sleighGoldGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stop-color="#fde047"/>
                        <stop offset="50%" stop-color="#f59e0b"/>
                        <stop offset="100%" stop-color="#fde047"/>
                    </linearGradient>
                </defs>
                <!-- Golden Magic Reins -->
                <path d="M29 29 Q54 38 78 39" fill="none" stroke="#fde047" stroke-width="1.6" stroke-dasharray="3 2" opacity="0.9"/>
                <path d="M27 31 Q52 44 76 43" fill="none" stroke="#f59e0b" stroke-width="1.3" opacity="0.85"/>
                <!-- Prancing Reindeer (Rudolph) -->
                <g class="sleigh-reindeer">
                    <!-- Back Legs -->
                    <g class="reindeer-leg-b">
                        <path d="M44 43 L50 56 L53 57" fill="none" stroke="#78350f" stroke-width="3.4" stroke-linecap="round"/>
                        <path d="M48 42 L55 52" fill="none" stroke="#92400e" stroke-width="3" stroke-linecap="round"/>
                    </g>
                    <!-- Front Legs -->
                    <g class="reindeer-leg-f">
                        <path d="M29 42 L20 53 L17 53" fill="none" stroke="#92400e" stroke-width="3.4" stroke-linecap="round"/>
                        <path d="M32 43 L25 56 L22 57" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
                    </g>
                    <!-- Reindeer Torso & Neck -->
                    <ellipse cx="38" cy="39" rx="12" ry="6.5" fill="#92400e" stroke="#78350f" stroke-width="1"/>
                    <path d="M49 36 Q53 33 52 38" fill="#fef3c7"/>
                    <path d="M27 37 Q24 27 26 23 L32 25 Q31 33 34 37 Z" fill="#92400e"/>
                    <!-- Red Collar & Bell -->
                    <path d="M25 32 L32 35" stroke="#dc2626" stroke-width="3.2" stroke-linecap="round"/>
                    <circle cx="26" cy="36" r="2.2" fill="#facc15"/>
                    <!-- Head, Antlers & Glowing Red Nose -->
                    <ellipse cx="24" cy="24" rx="7" ry="4.8" transform="rotate(-12 24 24)" fill="#a16207"/>
                    <circle cx="24" cy="22.5" r="1.1" fill="#0f172a"/>
                    <path d="M26 19 L29 10 M28 14 L32 12 M27 12 L24 10" fill="none" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>
                    <path d="M24 19 L22 11 M23 15 L19 13" fill="none" stroke="#fde68a" stroke-width="1.4" stroke-linecap="round"/>
                    <circle cx="17" cy="25" r="2.7" fill="#ef4444" class="rudolph-nose-glow"/>
                </g>
                <!-- Sleigh Gold Runners -->
                <path d="M64 56 Q56 54 58 47 Q61 45 64 50 Q70 59 84 59 L136 59 Q146 59 149 52" fill="none" stroke="url(#sleighGoldGrad)" stroke-width="3.6" stroke-linecap="round"/>
                <line x1="84" y1="50" x2="84" y2="59" stroke="#f59e0b" stroke-width="2.6"/>
                <line x1="126" y1="50" x2="126" y2="59" stroke="#f59e0b" stroke-width="2.6"/>
                <!-- Presents Tucked in Back -->
                <rect x="118" y="25" width="13" height="12" rx="1.8" fill="#10b981" stroke="#065f46" stroke-width="1" transform="rotate(8 124 31)"/>
                <path d="M124 25 L125 37 M118 31 L131 32" stroke="#fde047" stroke-width="1.8"/>
                <rect x="128" y="28" width="11" height="11" rx="1.6" fill="#0284c7" stroke="#075985" stroke-width="1" transform="rotate(-10 133 33)"/>
                <!-- Main Crimson Sleigh Body -->
                <path d="M68 38 C72 32, 78 36, 82 40 L114 40 C120 34, 128 24, 141 26 C146 27, 147 36, 141 44 C135 51, 126 53, 84 53 C73 53, 66 47, 68 38 Z" fill="url(#sleighBodyGrad)" stroke="#fde047" stroke-width="1.6"/>
                <path d="M72 45 Q104 49 136 42" fill="none" stroke="#fde047" stroke-width="1.4" opacity="0.85"/>
                <!-- Star Emblem on Sleigh Side -->
                <circle cx="105" cy="46" r="4.5" fill="#dc2626" stroke="#fde047" stroke-width="1"/>
                <text x="105" y="48.2" text-anchor="middle" font-size="5.6" font-weight="900" fill="#ffffff" font-family="sans-serif">Q</text>
            </svg>
        `;
        return el;
    }

    function createPipeElements() {
        const back = document.createElement('div');
        back.id = 'santaSidePipeBack';
        back.className = 'santa-side-pipe-back hidden';
        back.setAttribute('aria-hidden', 'true');
        back.innerHTML = `
            <div class="pipe-back-mouth-top">
                <div class="pipe-back-mouth-hole"></div>
            </div>
            <div class="pipe-back-shaft"></div>
        `;

        const front = document.createElement('div');
        front.id = 'santaSidePipeFront';
        front.className = 'santa-side-pipe-front hidden';
        front.setAttribute('aria-hidden', 'true');
        front.innerHTML = `
            <div class="pipe-front-collar pipe-collar-top"></div>
            <div class="pipe-front-glass">
                <div class="pipe-glass-highlight"></div>
                <div class="pipe-warp-flow"></div>
            </div>
            <div class="pipe-front-collar pipe-collar-bottom"></div>
        `;

        return { back, front };
    }

    function createSnowCanvas() {
        const canvas = document.createElement('canvas');
        canvas.id = 'santaSnowCanvas';
        canvas.className = 'santa-snow-canvas hidden';
        canvas.setAttribute('aria-hidden', 'true');
        return canvas;
    }

    function initSnowFlakes() {
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 800;
        const count = Math.min(75, Math.max(42, Math.round((w * h) / 22000)));
        snowFlakes = Array.from({ length: count }, (_, i) => ({
            x: Math.random() * w,
            y: Math.random() * h,
            r: 1.3 + Math.random() * 2.8,
            vy: 22 + Math.random() * 34,
            vx: -8 + Math.random() * 16,
            phase: Math.random() * Math.PI * 2,
            sway: 10 + Math.random() * 18,
            alpha: 0.28 + Math.random() * 0.56,
            isCrystal: i % 6 === 0
        }));
    }

    function resizeSnowCanvas() {
        if (!snowCanvasEl) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 800;
        snowCanvasEl.width = Math.round(w * dpr);
        snowCanvasEl.height = Math.round(h * dpr);
        if (snowCtx) {
            snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        if (snowFlakes.length === 0) initSnowFlakes();
    }

    function renderSnowFrame(now) {
        if (!snowCanvasEl || !snowCtx || !enabled || !isDashboardAvailable() || document.hidden) {
            snowRafId = null;
            return;
        }
        const dt = snowLastTime ? Math.min(0.05, (now - snowLastTime) / 1000) : 0.016;
        snowLastTime = now;

        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 800;
        const isLight = document.body.classList.contains('light-theme');
        snowCtx.clearRect(0, 0, w, h);

        for (let i = 0; i < snowFlakes.length; i++) {
            const f = snowFlakes[i];
            f.phase += dt * 1.1;
            f.y += f.vy * dt;
            f.x += (f.vx + Math.sin(f.phase) * f.sway) * dt;

            if (f.y > h + 10) {
                f.y = -10;
                f.x = Math.random() * w;
            }
            if (f.x < -12) f.x = w + 10;
            if (f.x > w + 12) f.x = -10;

            snowCtx.save();
            snowCtx.globalAlpha = f.alpha;
            if (f.isCrystal) {
                snowCtx.strokeStyle = isLight ? '#94a3b8' : '#e2e8f0';
                snowCtx.lineWidth = 1.1;
                const arm = f.r + 1.8;
                snowCtx.translate(f.x, f.y);
                snowCtx.rotate(f.phase * 0.45);
                for (let k = 0; k < 3; k++) {
                    snowCtx.rotate(Math.PI / 3);
                    snowCtx.beginPath();
                    snowCtx.moveTo(-arm, 0);
                    snowCtx.lineTo(arm, 0);
                    snowCtx.stroke();
                }
            } else {
                snowCtx.fillStyle = isLight ? 'rgba(148, 163, 184, 0.72)' : '#ffffff';
                snowCtx.beginPath();
                snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
                snowCtx.fill();
            }
            snowCtx.restore();
        }

        snowRafId = requestAnimationFrame(renderSnowFrame);
    }

    function startSnow() {
        if (!snowCanvasEl) return;
        snowCanvasEl.classList.remove('hidden');
        resizeSnowCanvas();
        if (!snowRafId && !document.hidden) {
            snowLastTime = 0;
            snowRafId = requestAnimationFrame(renderSnowFrame);
        }
    }

    function stopSnow() {
        if (snowRafId) {
            cancelAnimationFrame(snowRafId);
            snowRafId = null;
        }
        snowLastTime = 0;
        if (snowCanvasEl) {
            snowCanvasEl.classList.add('hidden');
            if (snowCtx) {
                snowCtx.clearRect(0, 0, window.innerWidth || 1280, window.innerHeight || 800);
            }
        }
    }

    // ============================================================
    // CHRISTMAS MUSIC-BOX & SLEIGH BELL SYNTHESIZER (Web Audio API)
    // ============================================================
    const NOTE = {
        R: 0,
        C3: 130.81, F3: 174.61, G3: 196.00, A3: 220.00,
        C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
        C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00
    };

    const CHRISTMAS_MEDLEY = [
        // Jingle Bells (Chorus) — [note, beats, bassNote, jingleBell]
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.E5, 1, 0, false], [NOTE.E5, 2, NOTE.G3, true],
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.E5, 1, 0, false], [NOTE.E5, 2, NOTE.G3, true],
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.G5, 1, 0, false], [NOTE.C5, 1.5, NOTE.E4, true], [NOTE.D5, 0.5, 0, false],
        [NOTE.E5, 4, NOTE.C3, true],
        [NOTE.F5, 1, NOTE.F3, true], [NOTE.F5, 1, 0, false], [NOTE.F5, 1.5, NOTE.C4, false], [NOTE.F5, 0.5, 0, false],
        [NOTE.F5, 1, NOTE.C3, true], [NOTE.E5, 1, 0, false], [NOTE.E5, 1, NOTE.E4, false], [NOTE.E5, 0.5, 0, false], [NOTE.E5, 0.5, 0, false],
        [NOTE.E5, 1, NOTE.G3, true], [NOTE.D5, 1, 0, false], [NOTE.D5, 1, NOTE.D4, false], [NOTE.E5, 1, 0, false],
        [NOTE.D5, 2, NOTE.G3, true], [NOTE.G5, 2, NOTE.G4, true],
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.E5, 1, 0, false], [NOTE.E5, 2, NOTE.G3, true],
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.E5, 1, 0, false], [NOTE.E5, 2, NOTE.G3, true],
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.G5, 1, 0, false], [NOTE.C5, 1.5, NOTE.E4, true], [NOTE.D5, 0.5, 0, false],
        [NOTE.E5, 4, NOTE.C3, true],
        [NOTE.F5, 1, NOTE.F3, true], [NOTE.F5, 1, 0, false], [NOTE.F5, 1.5, NOTE.C4, false], [NOTE.F5, 0.5, 0, false],
        [NOTE.F5, 1, NOTE.C3, true], [NOTE.E5, 1, 0, false], [NOTE.E5, 1, NOTE.E4, false], [NOTE.E5, 0.5, 0, false], [NOTE.E5, 0.5, 0, false],
        [NOTE.G5, 1, NOTE.G3, true], [NOTE.G5, 1, 0, false], [NOTE.F5, 1, NOTE.F3, false], [NOTE.D5, 1, NOTE.G3, false],
        [NOTE.C5, 4, NOTE.C3, true],
        [NOTE.R, 1, 0, false],
        // We Wish You a Merry Christmas
        [NOTE.G4, 1, NOTE.G3, false],
        [NOTE.C5, 1, NOTE.C3, true], [NOTE.C5, 0.5, 0, false], [NOTE.D5, 0.5, 0, false], [NOTE.C5, 0.5, 0, false], [NOTE.B4, 0.5, 0, false],
        [NOTE.A4, 1, NOTE.F3, true], [NOTE.A4, 1, 0, false], [NOTE.A4, 1, NOTE.A3, false],
        [NOTE.D5, 1, NOTE.G3, true], [NOTE.D5, 0.5, 0, false], [NOTE.E5, 0.5, 0, false], [NOTE.D5, 0.5, 0, false], [NOTE.C5, 0.5, 0, false],
        [NOTE.B4, 1, NOTE.G3, true], [NOTE.G4, 1, 0, false], [NOTE.G4, 1, NOTE.G3, false],
        [NOTE.E5, 1, NOTE.C3, true], [NOTE.E5, 0.5, 0, false], [NOTE.F5, 0.5, 0, false], [NOTE.E5, 0.5, 0, false], [NOTE.D5, 0.5, 0, false],
        [NOTE.C5, 1, NOTE.A3, true], [NOTE.A4, 1, 0, false], [NOTE.G4, 0.5, 0, false], [NOTE.G4, 0.5, 0, false],
        [NOTE.A4, 1, NOTE.F3, true], [NOTE.D5, 1, NOTE.G3, false], [NOTE.B4, 1, NOTE.G3, true],
        [NOTE.C5, 3, NOTE.C3, true],
        [NOTE.R, 2, 0, false]
    ];

    function ensureAudioContext() {
        if (audioCtx) return audioCtx;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.22;

        const warmthFilter = audioCtx.createBiquadFilter();
        warmthFilter.type = 'lowpass';
        warmthFilter.frequency.value = 3200;
        warmthFilter.connect(masterGain);
        masterGain.connect(audioCtx.destination);
        masterGain._inputNode = warmthFilter;

        // Pre-build short noise buffer for soft sleigh-bell jingle accents
        const bufLen = Math.floor(audioCtx.sampleRate * 0.08);
        sleighNoiseBuf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
        const data = sleighNoiseBuf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.35));
        }
        return audioCtx;
    }

    function scheduleFestiveNote(time, freq, durSec, bassFreq, jingle) {
        if (!audioCtx || !masterGain?._inputNode) return;
        const dest = masterGain._inputNode;

        if (freq > 0) {
            // Music-box / celesta fundamental
            const osc = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, time);
            g.gain.setValueAtTime(0.0001, time);
            g.gain.linearRampToValueAtTime(0.18, time + 0.014);
            g.gain.exponentialRampToValueAtTime(0.0008, time + Math.max(0.18, durSec * 1.15));
            osc.connect(g);
            g.connect(dest);
            osc.start(time);
            osc.stop(time + Math.max(0.2, durSec * 1.2));

            // Soft crystalline octave shimmer
            const over = audioCtx.createOscillator();
            const og = audioCtx.createGain();
            over.type = 'sine';
            over.frequency.setValueAtTime(freq * 2, time);
            og.gain.setValueAtTime(0.0001, time);
            og.gain.linearRampToValueAtTime(0.048, time + 0.01);
            og.gain.exponentialRampToValueAtTime(0.0005, time + Math.max(0.12, durSec * 0.65));
            over.connect(og);
            og.connect(dest);
            over.start(time);
            over.stop(time + Math.max(0.15, durSec * 0.7));
        }

        if (bassFreq > 0) {
            const bass = audioCtx.createOscillator();
            const bg = audioCtx.createGain();
            bass.type = 'sine';
            bass.frequency.setValueAtTime(bassFreq, time);
            bg.gain.setValueAtTime(0.0001, time);
            bg.gain.linearRampToValueAtTime(0.09, time + 0.02);
            bg.gain.exponentialRampToValueAtTime(0.0008, time + Math.max(0.35, durSec * 1.5));
            bass.connect(bg);
            bg.connect(dest);
            bass.start(time);
            bass.stop(time + Math.max(0.38, durSec * 1.55));
        }

        if (jingle && sleighNoiseBuf) {
            const src = audioCtx.createBufferSource();
            src.buffer = sleighNoiseBuf;
            const hp = audioCtx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = 5400;
            const sg = audioCtx.createGain();
            sg.gain.setValueAtTime(0.032, time);
            sg.gain.exponentialRampToValueAtTime(0.0005, time + 0.075);
            src.connect(hp);
            hp.connect(sg);
            sg.connect(masterGain);
            src.start(time);
        }
    }

    function schedulerTick() {
        if (!audioCtx || audioCtx.state !== 'running') return;
        const beatSec = 0.34;
        while (nextNoteTime < audioCtx.currentTime + 0.35) {
            const [freq, beats, bass, jingle] = CHRISTMAS_MEDLEY[musicStepIdx];
            const durSec = beats * beatSec;
            scheduleFestiveNote(nextNoteTime, freq, durSec, bass, jingle);
            nextNoteTime += durSec;
            musicStepIdx = (musicStepIdx + 1) % CHRISTMAS_MEDLEY.length;
        }
    }

    function stopMusic() {
        if (musicSchedulerId) {
            clearInterval(musicSchedulerId);
            musicSchedulerId = null;
        }
        if (audioCtx && audioCtx.state === 'running') {
            audioCtx.suspend().catch(() => {});
        }
        updateMusicButtonUi();
    }

    function syncMusicState() {
        const shouldPlay = enabled && musicEnabled && isDashboardAvailable() && !document.hidden;
        if (!shouldPlay) {
            stopMusic();
            return;
        }
        if (!musicUnlocked) {
            updateMusicButtonUi();
            return;
        }
        const ctx = ensureAudioContext();
        if (!ctx) return;

        const startScheduler = () => {
            if (!enabled || !musicEnabled || !isDashboardAvailable() || document.hidden) return;
            if (!musicSchedulerId) {
                nextNoteTime = ctx.currentTime + 0.06;
                schedulerTick();
                musicSchedulerId = setInterval(schedulerTick, 140);
            }
            updateMusicButtonUi();
        };

        if (ctx.state === 'suspended') {
            ctx.resume().then(startScheduler).catch(() => {});
        } else {
            startScheduler();
        }
    }

    function unlockAudioFromGesture() {
        musicUnlocked = true;
        if (enabled && musicEnabled && isDashboardAvailable()) {
            ensureAudioContext();
            syncMusicState();
        }
    }

    function createTreeElement() {
        const el = document.createElement('div');
        el.id = 'santaSideTree';
        el.className = 'santa-side-tree hidden';
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = `
            <svg viewBox="0 0 136 142" width="136" height="142" class="santa-tree-svg">
                <defs>
                    <radialGradient id="sideTreeGlow" cx="50%" cy="55%" r="52%">
                        <stop offset="0%" stop-color="rgba(250, 204, 21, 0.34)"/>
                        <stop offset="65%" stop-color="rgba(16, 185, 129, 0.16)"/>
                        <stop offset="100%" stop-color="rgba(16, 185, 129, 0)"/>
                    </radialGradient>
                    <linearGradient id="sidePineDark" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#10b981"/>
                        <stop offset="100%" stop-color="#065f46"/>
                    </linearGradient>
                    <linearGradient id="sidePineMid" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#34d399"/>
                        <stop offset="100%" stop-color="#047857"/>
                    </linearGradient>
                </defs>
                <ellipse cx="68" cy="76" rx="58" ry="54" fill="url(#sideTreeGlow)"/>
                <ellipse cx="68" cy="130" rx="56" ry="7.5" fill="rgba(226, 232, 240, 0.42)"/>
                <!-- Trunk -->
                <rect x="61" y="106" width="14" height="22" rx="2.5" fill="#78350f" stroke="#451a03" stroke-width="1"/>
                <!-- Pine Foliage -->
                <path d="M68 62 L18 112 Q68 118 118 112 Z" fill="url(#sidePineDark)" stroke="#064e3b" stroke-width="1"/>
                <path d="M68 42 L26 86 Q68 92 110 86 Z" fill="url(#sidePineMid)" stroke="#065f46" stroke-width="1"/>
                <path d="M68 22 L37 60 Q68 65 99 60 Z" fill="#34d399" stroke="#059669" stroke-width="1"/>
                <!-- Snow tips -->
                <path d="M37 60 Q52 63 68 60 Q84 63 99 60" fill="none" stroke="#f8fafc" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
                <path d="M26 86 Q47 90 68 87 Q89 90 110 86" fill="none" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round" opacity="0.88"/>
                <path d="M18 112 Q43 117 68 113 Q93 117 118 112" fill="none" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round" opacity="0.88"/>
                <!-- Gold Garland -->
                <path d="M48 48 Q68 56 88 50" fill="none" stroke="#fde047" stroke-width="1.6" stroke-dasharray="3 2"/>
                <path d="M36 74 Q68 84 100 76" fill="none" stroke="#fde047" stroke-width="1.8" stroke-dasharray="3 2"/>
                <path d="M27 100 Q68 112 109 101" fill="none" stroke="#fde047" stroke-width="2" stroke-dasharray="3 2"/>
                <!-- Lights -->
                <circle class="tree-light tree-light-a" cx="58" cy="48" r="3" fill="#ef4444"/>
                <circle class="tree-light tree-light-b" cx="78" cy="52" r="2.8" fill="#38bdf8"/>
                <circle class="tree-light tree-light-b" cx="48" cy="74" r="3.2" fill="#facc15"/>
                <circle class="tree-light tree-light-a" cx="69" cy="70" r="3.3" fill="#ef4444"/>
                <circle class="tree-light tree-light-a" cx="89" cy="75" r="3" fill="#a855f7"/>
                <circle class="tree-light tree-light-b" cx="38" cy="100" r="3.3" fill="#38bdf8"/>
                <circle class="tree-light tree-light-a" cx="60" cy="99" r="3.4" fill="#facc15"/>
                <circle class="tree-light tree-light-b" cx="82" cy="103" r="3.3" fill="#ef4444"/>
                <circle class="tree-light tree-light-a" cx="101" cy="99" r="3" fill="#facc15"/>
                <!-- Quai Ornament -->
                <circle cx="68" cy="84" r="5.8" fill="#dc2626" stroke="#fde047" stroke-width="1.2"/>
                <text x="68" y="86.8" text-anchor="middle" font-size="7.2" font-weight="900" fill="#ffffff" font-family="sans-serif">Q</text>
                <!-- Top Golden Star -->
                <g class="tree-star">
                    <polygon points="68,6 71.5,14 80,14.5 73.5,20 75.5,28 68,23.5 60.5,28 62.5,20 56,14.5 64.5,14" fill="#facc15" stroke="#fef08a" stroke-width="1"/>
                </g>
                <!-- Gifts & Delivered Quai Coins Under Tree -->
                <g id="sideTreeGift1" class="tree-gift">
                    <rect x="20" y="114" width="20" height="15" rx="2" fill="#e11d48" stroke="#9f1239" stroke-width="1"/>
                    <rect x="28" y="114" width="4" height="15" fill="#fde047"/>
                    <rect x="20" y="120" width="20" height="3.2" fill="#fde047"/>
                    <path d="M26 114 Q30 108 34 114" fill="none" stroke="#fde047" stroke-width="1.6"/>
                </g>
                <g id="sideTreeGift2" class="tree-gift hidden">
                    <rect x="94" y="115" width="22" height="14" rx="2" fill="#0284c7" stroke="#075985" stroke-width="1"/>
                    <rect x="103" y="115" width="4" height="14" fill="#f8fafc"/>
                    <rect x="94" y="120.5" width="22" height="3" fill="#f8fafc"/>
                    <path d="M101 115 Q105 109 109 115" fill="none" stroke="#f8fafc" stroke-width="1.6"/>
                </g>
                <g id="sideTreeGift3" class="tree-gift hidden">
                    <rect x="42" y="117" width="17" height="13" rx="2" fill="#10b981" stroke="#065f46" stroke-width="1"/>
                    <rect x="49" y="117" width="3.5" height="13" fill="#ef4444"/>
                    <rect x="42" y="122" width="17" height="2.8" fill="#ef4444"/>
                </g>
                <g id="sideTreeGift4" class="tree-gift hidden">
                    <rect x="78" y="118" width="16" height="12" rx="2" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>
                    <rect x="84.5" y="118" width="3" height="12" fill="#e11d48"/>
                    <rect x="78" y="122.5" width="16" height="2.5" fill="#e11d48"/>
                </g>
                <g id="sideTreeDeliveredCoin" class="tree-gift hidden">
                    <circle cx="62" cy="126" r="6" fill="#f59e0b" stroke="#fef08a" stroke-width="1.1"/>
                    <circle cx="62" cy="126" r="4" fill="#dc2626"/>
                    <text x="62" y="128" text-anchor="middle" font-size="5.8" font-weight="900" fill="#ffffff" font-family="sans-serif">Q</text>
                </g>
            </svg>
        `;
        return el;
    }

    function isDashboardAvailable() {
        if (!document.body.classList.contains('wallet-entered')) return false;
        if (document.body.classList.contains('intro-active')) return false;
        const intro = document.getElementById('quaiIntroOverlay');
        if (intro && !intro.classList.contains('dismissed')) return false;
        const dash = document.getElementById('dashboardSection');
        if (!dash || dash.classList.contains('hidden')) return false;
        if (document.querySelector('.modal-overlay:not(.hidden)')) return false;
        return true;
    }

    function getVisibleInfoBoxes() {
        const dash = document.getElementById('dashboardSection');
        if (!dash) return [];
        return Array.from(dash.querySelectorAll('.hud-box'))
            .filter((box) => {
                if (box.closest('.hidden')) return false;
                const rect = box.getBoundingClientRect();
                return rect.width >= 160 && rect.height >= 64;
            })
            .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    }

    function computeSideStageLayout() {
        const boxes = getVisibleInfoBoxes();
        if (boxes.length === 0) return null;

        const topBox = boxes[0];
        const txBox = boxes.find(b => b.classList.contains('transactions-container')) || boxes[boxes.length - 1];

        const topRect = topBox.getBoundingClientRect();
        const txRect = txBox.getBoundingClientRect();
        const docW = document.documentElement.clientWidth;

        const topLeftDoc = topRect.left + window.scrollX;
        const topYDoc = topRect.top + window.scrollY;

        const txLeftDoc = txRect.left + window.scrollX;
        const txTopDoc = txRect.top + window.scrollY;

        // Chimney, Mario Warp Pipe, and Christmas Tree ALL align on the LEFT side:
        // Chimney on top-left -> Mario Pipe right beneath Chimney -> Tree beside Transaction History!
        const leftEdge = Math.min(topLeftDoc, txLeftDoc);
        const chimneyY = topYDoc + 2;
        const pipeTopY = chimneyY + 86;
        const treeY = txTopDoc + Math.max(0, Math.min(48, (txRect.height - 142) / 2));

        let chimneyX;
        let pipeX;
        let treeX;
        let pipeBottomY;
        if (leftEdge >= 195) {
            chimneyX = leftEdge - 94;
            pipeX = chimneyX + 16; // centered directly beneath chimney (chimneyX + 46 === pipeX + 30)
            treeX = Math.max(4, pipeX - 126);
            pipeBottomY = Math.max(pipeTopY + 120, treeY + 84);
        } else {
            pipeX = Math.max(8, leftEdge - 54);
            chimneyX = Math.max(0, pipeX - 16);
            treeX = Math.max(2, pipeX - 36);
            pipeBottomY = Math.max(pipeTopY + 110, treeY - 6);
        }
        const pipeHeight = Math.max(110, Math.round(pipeBottomY - pipeTopY));

        return {
            docW,
            topBox,
            txBox,
            topYDoc,
            chimneyX,
            chimneyY,
            pipeX,
            pipeTopY,
            pipeHeight,
            pipeBottomY: pipeTopY + pipeHeight,
            treeX,
            treeY
        };
    }

    function positionSideProps(layout) {
        if (!layout) return;
        if (chimneyEl) {
            chimneyEl.style.transform = `translate3d(${Math.round(layout.chimneyX)}px, ${Math.round(layout.chimneyY)}px, 0)`;
            chimneyEl.classList.remove('hidden');
        }
        if (pipeBackEl && pipeFrontEl) {
            const tx = `translate3d(${Math.round(layout.pipeX)}px, ${Math.round(layout.pipeTopY)}px, 0)`;
            pipeBackEl.style.height = `${layout.pipeHeight}px`;
            pipeBackEl.style.transform = tx;
            pipeBackEl.classList.remove('hidden');

            pipeFrontEl.style.height = `${layout.pipeHeight}px`;
            pipeFrontEl.style.transform = tx;
            pipeFrontEl.classList.remove('hidden');
        }
        if (treeEl) {
            treeEl.style.transform = `translate3d(${Math.round(layout.treeX)}px, ${Math.round(layout.treeY)}px, 0)`;
            treeEl.classList.remove('hidden');
        }
    }

    function setSleighPos(docX, docY, { facingLeft = true, flying = true, opacity = 1, tiltDeg = 0 } = {}) {
        if (!sleighEl) return;
        sleighEl.style.transform = `translate3d(${Math.round(docX)}px, ${Math.round(docY)}px, 0) rotate(${tiltDeg.toFixed(1)}deg)`;
        sleighEl.style.opacity = String(opacity);
        if (sleighSvgEl && currentSleighFlip !== !facingLeft) {
            currentSleighFlip = !facingLeft;
            sleighSvgEl.style.transform = facingLeft ? 'scaleX(1)' : 'scaleX(-1)';
        }
        sleighEl.classList.toggle('is-flying', flying);
        sleighEl.classList.toggle('is-hovering', !flying);
    }

    function getSleighSeatPos(sleighX, sleighY, facingLeft) {
        const seatCenterX = facingLeft ? (sleighX + 95) : (sleighX + 53);
        return {
            x: seatCenterX - SANTA_W / 2,
            y: sleighY - 8
        };
    }

    function setCarryingCoin(flag) {
        if (carriedCoinEl) carriedCoinEl.classList.toggle('hidden', !flag);
    }

    function setPos(docX, docY, { flip = false, mode = 'idle', scale = 1, opacity = 1 } = {}) {
        if (!santaEl) return;
        santaEl.style.transform = `translate3d(${Math.round(docX)}px, ${Math.round(docY)}px, 0) scale(${scale})`;
        santaEl.style.opacity = String(opacity);
        if (svgEl && currentFlip !== flip) {
            currentFlip = flip;
            svgEl.style.transform = flip ? 'scaleX(-1)' : 'scaleX(1)';
        }
        if (currentMode !== mode) {
            currentMode = mode;
            santaEl.classList.remove('is-climbing', 'is-walking', 'is-waving', 'is-hopping', 'is-piping');
            if (mode !== 'idle') santaEl.classList.add(`is-${mode}`);
        }
    }

    function spawnSparkle(docX, docY, emoji = null) {
        const flake = document.createElement('span');
        flake.className = 'santa-sparkle';
        flake.textContent = emoji || (Math.random() > 0.35 ? '❄️' : '✨');
        flake.style.left = `${Math.round(docX + 12 + Math.random() * 20)}px`;
        flake.style.top = `${Math.round(docY + 6)}px`;
        document.body.appendChild(flake);
        setTimeout(() => flake.remove(), 1100);
    }

    function cancelPendingMotion() {
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
    }

    function stopJourney() {
        cancelPendingMotion();
        phase = 'idle';
        currentMode = '';
        setCarryingCoin(false);
    }

    function easeInOutQuad(t) {
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    }

    function tween(durationMs, onFrame) {
        return new Promise((resolve) => {
            cancelPendingMotion();
            const start = performance.now();
            function step(now) {
                if (!enabled || !isDashboardAvailable()) {
                    resolve(false);
                    return;
                }
                const t = Math.min(1, (now - start) / durationMs);
                onFrame(t);
                if (t < 1) {
                    rafId = requestAnimationFrame(step);
                } else {
                    rafId = null;
                    resolve(true);
                }
            }
            rafId = requestAnimationFrame(step);
        });
    }

    function pauseMs(ms) {
        return new Promise((resolve) => {
            cancelPendingMotion();
            waitTimer = setTimeout(() => {
                waitTimer = null;
                resolve(enabled && isDashboardAvailable());
            }, ms);
        });
    }

    function updateTreeGiftsUi() {
        if (deliveries >= 1) document.getElementById('sideTreeGift2')?.classList.remove('hidden');
        if (deliveries >= 2) document.getElementById('sideTreeGift3')?.classList.remove('hidden');
        if (deliveries >= 3) document.getElementById('sideTreeGift4')?.classList.remove('hidden');
        if (deliveries >= 1) document.getElementById('sideTreeDeliveredCoin')?.classList.remove('hidden');
    }

    function hideAllActors() {
        santaEl?.classList.add('hidden');
        sleighEl?.classList.add('hidden');
        chimneyEl?.classList.add('hidden');
        pipeBackEl?.classList.add('hidden');
        pipeFrontEl?.classList.add('hidden');
        pipeFrontEl?.classList.remove('is-warping');
        treeEl?.classList.add('hidden');
    }

    async function runSideChimneyCycle() {
        if (phase === 'run') return;
        phase = 'run';

        while (enabled && isDashboardAvailable()) {
            const layout = computeSideStageLayout();
            if (!layout) {
                hideAllActors();
                if (!(await pauseMs(900))) break;
                continue;
            }

            positionSideProps(layout);
            chimneyCoinEl?.classList.remove('hidden');
            pipeFrontEl?.classList.remove('is-warping');
            setCarryingCoin(false);

            const {
                docW,
                topYDoc,
                chimneyX,
                chimneyY,
                pipeX,
                pipeTopY,
                pipeHeight,
                pipeBottomY,
                treeX,
                treeY
            } = layout;

            const chimCenterX = chimneyX + 46 - SANTA_W / 2;
            const chimTopY = chimneyY - SANTA_H + 18;
            const sleighEntryX = docW + 40;
            const sleighEntryY = Math.max(4, topYDoc - 74);
            const sleighChimneyX = Math.max(6, Math.min(docW - SLEIGH_W - 8, chimneyX - 18));
            const sleighChimneyY = Math.max(4, chimneyY - 68);

            const pipeSantaX = pipeX + PIPE_W / 2 - SANTA_W / 2;
            const treeStandX = treeX + 74;
            const treeStandY = treeY + 76;

            // 1. Sleigh arrives from the RIGHT sky flying RIGHT -> LEFT toward the upper-left Chimney!
            sleighEl?.classList.remove('hidden');
            santaEl?.classList.remove('hidden');

            const arriveMs = Math.min(3400, Math.max(1900, Math.round((sleighEntryX - sleighChimneyX) * 2.0)));
            let lastFlightSpark = 0;
            const okArrive = await tween(arriveMs, (t) => {
                const e = easeInOutQuad(t);
                const xNow = sleighEntryX + (sleighChimneyX - sleighEntryX) * e;
                const swoop = Math.sin(t * Math.PI * 1.5) * 12;
                const yNow = sleighEntryY + (sleighChimneyY - sleighEntryY) * e + swoop;
                const fadeIn = Math.min(1, t * 4.5);
                const tilt = Math.cos(t * Math.PI * 1.5) * 4;
                setSleighPos(xNow, yNow, { facingLeft: true, flying: true, opacity: fadeIn, tiltDeg: tilt });

                const seat = getSleighSeatPos(xNow, yNow, true);
                setPos(seat.x, seat.y, { flip: true, mode: 'waving', scale: 0.78, opacity: fadeIn });

                if (performance.now() - lastFlightSpark > 150) {
                    lastFlightSpark = performance.now();
                    spawnSparkle(xNow + SLEIGH_W - 14, yNow + 36, Math.random() > 0.4 ? '✨' : '❄️');
                }
            });
            if (!okArrive) break;

            // Park Sleigh hovering gently right above the upper-left Chimney
            setSleighPos(sleighChimneyX, sleighChimneyY, { facingLeft: true, flying: false, opacity: 1, tiltDeg: 0 });
            if (!(await pauseMs(280))) break;

            // 2. Santa hops out of Sleigh onto the Left Chimney rim & collects the Quai Coin!
            const seatAtChim = getSleighSeatPos(sleighChimneyX, sleighChimneyY, true);
            const okHopToChim = await tween(420, (t) => {
                const e = easeInOutQuad(t);
                const arc = Math.sin(t * Math.PI) * 16;
                setPos(
                    seatAtChim.x + (chimCenterX - seatAtChim.x) * e,
                    seatAtChim.y + (chimTopY - seatAtChim.y) * e - arc,
                    { flip: false, mode: 'hopping', scale: 0.78 + 0.22 * e }
                );
            });
            if (!okHopToChim) break;

            chimneyCoinEl?.classList.add('hidden');
            setCarryingCoin(true);
            setPos(chimCenterX, chimTopY, { flip: false, mode: 'waving' });
            spawnSparkle(chimCenterX + 18, chimTopY + 4, '🪙');
            if (!(await pauseMs(450))) break;

            // 3. Drop down INSIDE the Brick Chimney directly into the green Mario Warp Pipe!
            pipeFrontEl?.classList.add('is-warping');
            const pipeEnterEndY = pipeTopY + 18;
            spawnSparkle(chimCenterX + 18, chimneyY + 14, '✨');
            const okDropChimney = await tween(720, (t) => {
                const e = easeInOutQuad(t);
                setPos(chimCenterX, chimTopY + (pipeEnterEndY - chimTopY) * e, {
                    flip: false,
                    mode: 'piping',
                    scale: 1 - 0.24 * e
                });
            });
            if (!okDropChimney) break;

            // 4. Slide straight down INSIDE the translucent green Mario tube to the Tree!
            const pipeExitY = pipeBottomY - 22;
            const pipeSlideMs = Math.min(2400, Math.max(1050, Math.round(pipeHeight * 3.4)));
            let lastTubeSpark = 0;
            const okPipeSlide = await tween(pipeSlideMs, (t) => {
                const e = easeInOutQuad(t);
                const yNow = pipeEnterEndY + (pipeExitY - pipeEnterEndY) * e;
                setPos(pipeSantaX, yNow, { flip: false, mode: 'piping', scale: 0.76 });
                if (performance.now() - lastTubeSpark > 240) {
                    lastTubeSpark = performance.now();
                    spawnSparkle(pipeSantaX + 14, yNow + 20, Math.random() > 0.45 ? '✨' : '❄️');
                }
            });
            if (!okPipeSlide) break;

            // 5. Pop out of the bottom Mario collar & deliver Coin + Gift at the Christmas Tree!
            const pipeOutY = pipeBottomY - 4;
            const okPipeExit = await tween(440, (t) => {
                const e = easeInOutQuad(t);
                const arc = Math.sin(t * Math.PI) * 14;
                setPos(
                    pipeSantaX + (treeStandX - pipeSantaX) * e,
                    pipeOutY + (treeStandY - pipeOutY) * e - arc,
                    { flip: treeStandX < pipeSantaX, mode: 'hopping', scale: 0.76 + 0.24 * e }
                );
            });
            pipeFrontEl?.classList.remove('is-warping');
            if (!okPipeExit) break;

            setCarryingCoin(false);
            deliveries += 1;
            updateTreeGiftsUi();

            treeEl.classList.add('is-celebrating');
            setPos(treeStandX, treeStandY, { flip: false, mode: 'waving' });
            for (let s = 0; s < 5; s++) {
                setTimeout(() => spawnSparkle(treeX + 28 + s * 18, treeY + 75 + (s % 2) * 16, s % 2 === 0 ? '🎁' : '✨'), s * 140);
            }
            if (!(await pauseMs(2200))) break;
            treeEl.classList.remove('is-celebrating');

            // 6. Hop back into the bottom of the Mario Pipe & warp UP through the tube & Chimney!
            const okEnterUp = await tween(420, (t) => {
                const e = easeInOutQuad(t);
                const arc = Math.sin(t * Math.PI) * 14;
                setPos(
                    treeStandX + (pipeSantaX - treeStandX) * e,
                    treeStandY + (pipeExitY - treeStandY) * e - arc,
                    { flip: pipeSantaX < treeStandX, mode: 'hopping', scale: 1 - 0.24 * e }
                );
            });
            if (!okEnterUp) break;

            pipeFrontEl?.classList.add('is-warping');
            let lastUpSpark = 0;
            const pipeUpMs = Math.min(2000, Math.max(1000, Math.round(pipeHeight * 2.9)));
            const okWarpUp = await tween(pipeUpMs, (t) => {
                const e = easeInOutQuad(t);
                const yNow = pipeExitY + (chimTopY - pipeExitY) * e;
                setPos(chimCenterX, yNow, { flip: false, mode: 'piping', scale: 0.76 });

                if (performance.now() - lastUpSpark > 240) {
                    lastUpSpark = performance.now();
                    spawnSparkle(chimCenterX + 14, yNow + 16, '✨');
                }
            });
            pipeFrontEl?.classList.remove('is-warping');
            if (!okWarpUp) break;

            // 7. Turn Sleigh toward RIGHT for return takeoff & hop Santa straight into the seat!
            setSleighPos(sleighChimneyX, sleighChimneyY, { facingLeft: false, flying: false, opacity: 1, tiltDeg: 0 });
            const seatAtDepart = getSleighSeatPos(sleighChimneyX, sleighChimneyY, false);
            const okPopAndBoard = await tween(520, (t) => {
                const e = easeInOutQuad(t);
                const arc = Math.sin(t * Math.PI) * 18;
                setPos(
                    chimCenterX + (seatAtDepart.x - chimCenterX) * e,
                    chimTopY + (seatAtDepart.y - chimTopY) * e - arc,
                    { flip: false, mode: 'hopping', scale: 0.78 }
                );
            });
            if (!okPopAndBoard) break;
            spawnSparkle(seatAtDepart.x + 18, seatAtDepart.y, '🎅');
            if (!(await pauseMs(260))) break;

            // 8. Sleigh + Santa soar across the whole top sky exiting to the RIGHT!
            const flyExitX = docW + 140;
            const flyExitY = Math.max(-36, sleighChimneyY - 44);
            const departMs = Math.min(3400, Math.max(1900, Math.round((flyExitX - sleighChimneyX) * 2.1)));
            let lastDepartSpark = 0;
            const okFlyAway = await tween(departMs, (t) => {
                const e = easeInOutQuad(t);
                const xNow = sleighChimneyX + (flyExitX - sleighChimneyX) * e;
                const wave = Math.sin(t * Math.PI * 1.5) * 10;
                const yNow = sleighChimneyY + (flyExitY - sleighChimneyY) * e - wave;
                const fadeOut = t < 0.85 ? 1 : Math.max(0, 1 - (t - 0.85) / 0.15);
                setSleighPos(xNow, yNow, { facingLeft: false, flying: true, opacity: fadeOut, tiltDeg: -6 * e });

                const seat = getSleighSeatPos(xNow, yNow, false);
                setPos(seat.x, seat.y, { flip: false, mode: 'waving', scale: 0.78, opacity: fadeOut });

                if (performance.now() - lastDepartSpark > 140) {
                    lastDepartSpark = performance.now();
                    spawnSparkle(xNow + 6, yNow + 38, Math.random() > 0.4 ? '✨' : '⭐');
                }
            });
            if (!okFlyAway) break;

            sleighEl?.classList.add('hidden');
            santaEl?.classList.add('hidden');

            // 9. Wait 10 seconds before repeating the next Sleigh flight!
            if (!(await pauseMs(REPEAT_DELAY_MS))) break;
        }

        stopJourney();
    }

    function refreshVisibility() {
        const ready = enabled && isDashboardAvailable();
        if (!ready) {
            stopJourney();
            stopSnow();
            stopMusic();
            hideAllActors();
            return;
        }
        startSnow();
        syncMusicState();
        const layout = computeSideStageLayout();
        positionSideProps(layout);
        if (phase === 'idle') {
            cancelPendingMotion();
            waitTimer = setTimeout(() => runSideChimneyCycle(), 180);
        }
    }

    function updateToggleButtonUi() {
        const btn = document.getElementById('santaToggleBtn');
        if (!btn) return;
        btn.classList.toggle('santa-btn-off', !enabled);
        btn.title = enabled ? 'Ocultar Papai Noel 🎅' : 'Mostrar Papai Noel 🎅';
    }

    function updateMusicButtonUi() {
        const btn = document.getElementById('santaMusicToggleBtn');
        const icon = document.getElementById('santaMusicIcon');
        if (!btn) return;
        const active = enabled && musicEnabled;
        btn.classList.toggle('santa-btn-off', !active);
        btn.classList.toggle('music-playing', Boolean(active && musicSchedulerId));
        btn.title = musicEnabled ? 'Silenciar Música Natalina 🎵' : 'Tocar Música Natalina 🎵';
        if (icon) icon.textContent = musicEnabled ? '🎵' : '🔇';
    }

    function setEnabled(next) {
        enabled = Boolean(next);
        try { localStorage.setItem(STORAGE_KEY, enabled ? 'true' : 'false'); } catch (_) {}
        updateToggleButtonUi();
        updateMusicButtonUi();
        refreshVisibility();
    }

    function setMusicEnabled(next) {
        musicEnabled = Boolean(next);
        musicUnlocked = true;
        try { localStorage.setItem(MUSIC_STORAGE_KEY, musicEnabled ? 'true' : 'false'); } catch (_) {}
        updateMusicButtonUi();
        syncMusicState();
    }

    function init() {
        snowCanvasEl = createSnowCanvas();
        snowCtx = snowCanvasEl.getContext('2d');
        chimneyEl = createChimneyElement();
        sleighEl = createSleighElement();
        const pipe = createPipeElements();
        pipeBackEl = pipe.back;
        pipeFrontEl = pipe.front;
        treeEl = createTreeElement();
        santaEl = createSantaSvg();

        document.body.appendChild(snowCanvasEl);
        document.body.appendChild(chimneyEl);
        document.body.appendChild(pipeBackEl);
        document.body.appendChild(sleighEl);
        document.body.appendChild(santaEl);
        document.body.appendChild(pipeFrontEl);
        document.body.appendChild(treeEl);

        svgEl = santaEl.querySelector('.santa-svg');
        sleighSvgEl = sleighEl.querySelector('.santa-sleigh-svg');
        carriedCoinEl = document.getElementById('santaCarriedCoin');
        chimneyCoinEl = document.getElementById('santaChimneyCoin');

        document.getElementById('santaToggleBtn')?.addEventListener('click', () => {
            unlockAudioFromGesture();
            setEnabled(!enabled);
        });
        document.getElementById('santaMusicToggleBtn')?.addEventListener('click', () => {
            setMusicEnabled(!musicEnabled);
        });

        // Start Christmas music seamlessly on user gesture (Enter Wallet click or first interaction)
        ['btnEnterWallet', 'btnIntroEnterTop'].forEach((id) => {
            document.getElementById(id)?.addEventListener('click', () => {
                musicUnlocked = true;
                if (enabled && musicEnabled) {
                    const ctx = ensureAudioContext();
                    if (ctx && ctx.state === 'suspended') {
                        ctx.resume().catch(() => {});
                    }
                }
                setTimeout(() => unlockAudioFromGesture(), 40);
            });
        });
        ['pointerdown', 'keydown'].forEach((evt) => {
            window.addEventListener(evt, () => {
                if (!musicUnlocked && enabled && musicEnabled && isDashboardAvailable()) {
                    unlockAudioFromGesture();
                }
            }, { passive: true });
        });

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                stopSnow();
                stopMusic();
            } else if (enabled && isDashboardAvailable()) {
                startSnow();
                syncMusicState();
            }
        });

        const viewObserver = new MutationObserver(() => {
            refreshVisibility();
        });
        ['quaiIntroOverlay', 'dashboardSection', 'quaiLedgerView', 'qiLedgerView'].forEach((id) => {
            const node = document.getElementById(id);
            if (node) viewObserver.observe(node, { attributes: true, attributeFilter: ['class'] });
        });
        viewObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        window.addEventListener('resize', () => {
            if (enabled && isDashboardAvailable()) {
                resizeSnowCanvas();
                positionSideProps(computeSideStageLayout());
            }
        });

        updateToggleButtonUi();
        updateMusicButtonUi();
        refreshVisibility();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
