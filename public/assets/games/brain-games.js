/* ==========================================================================
   RE:SEARCH · TRÒ CHƠI LUYỆN NÃO
   4 Trò chơi thuần Việt: Mini Sudoku - Con số độc nhất, Cân bằng xu, Sắp xếp linh thú, Con đường dẫn lối
   - Mỗi ngày tự động làm mới, độ khó ngẫu nhiên Dễ -> Vừa -> Khó -> Thử thách
   - 1 lượt chơi / trò / ngày, thưởng 5 RP vàng mỗi trò
   - Lưu tiến độ & đồng hồ xuyên suốt khi chuyển trò
   ========================================================================== */
(function initResearchBrainGames() {
  "use strict";

  const { COMPANION_SPRITES, getDailyGameSeedAndDifficulty, sudokuBoxIdx, edgeKey, generateMiniSudoku, generateTango, generateQueens, generateLines } = window.rsBrainCore;
  const regionPets = [0,15,30,45,4,19,36,52,11,28].map(id=>`/public/assets/bookshelf/companions/may-${id}.webp?v=11`);
  const rewardBadge = '<span class="bg-award">+5 <img src="/public/assets/points/rp.svg?v=3d1" alt="RP"></span>';
  const GOLD_COIN_SRC = "/public/assets/points/rp.svg?v=3d1";
  const RED_COIN_SRC = "/public/assets/points/rp-red.svg";

  // ==================== BỘ TỔNG HỢP ÂM THANH WEB AUDIO (SFX) ====================
  const SFX_STORAGE_KEY = "rs_brain_sfx_muted";
  const sfxEngine = (() => {
    let ctx = null;
    let master = null;
    let muted = false;
    try { muted = localStorage.getItem(SFX_STORAGE_KEY) === "1"; } catch (_) {}

    function ensureCtx() {
      if (muted) return null;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        if (!ctx) {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.24;
          master.connect(ctx.destination);
        }
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        return ctx;
      } catch (_) {
        return null;
      }
    }

    function tone(freq, opts = {}) {
      const c = ensureCtx();
      if (!c || !master) return;
      try {
        const now = c.currentTime + (opts.delay || 0);
        const dur = opts.dur || 0.09;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = opts.type || "sine";
        osc.frequency.setValueAtTime(Math.max(40, freq), now);
        if (opts.endFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), now + dur);
        }
        const peak = Math.max(0.001, opts.gain ?? 0.32);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak, now + Math.min(0.012, dur * 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + dur + 0.015);
      } catch (_) {}
    }

    const MERGE_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];

    function iconHtml() {
      return muted
        ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`
        : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
    }

    function syncButtons() {
      document.querySelectorAll(".bg-sfx-toggle").forEach(btn => {
        btn.innerHTML = iconHtml();
        btn.setAttribute("aria-pressed", muted ? "false" : "true");
        btn.title = muted ? "Bật âm thanh" : "Tắt âm thanh";
        btn.setAttribute("aria-label", muted ? "Bật âm thanh" : "Tắt âm thanh");
        btn.classList.toggle("is-muted", muted);
      });
    }

    return {
      isMuted: () => muted,
      buttonHtml: () => `<button type="button" class="bg-icon-btn bg-sfx-toggle ${muted ? "is-muted" : ""}" onclick="rsBrainToggleSfx()" aria-pressed="${muted ? "false" : "true"}" title="${muted ? "Bật âm thanh" : "Tắt âm thanh"}" aria-label="${muted ? "Bật âm thanh" : "Tắt âm thanh"}">${iconHtml()}</button>`,
      toggle() {
        muted = !muted;
        try { localStorage.setItem(SFX_STORAGE_KEY, muted ? "1" : "0"); } catch (_) {}
        syncButtons();
        if (!muted) {
          tone(587.33, { type: "triangle", dur: 0.07, gain: 0.28 });
          tone(880.0, { type: "sine", dur: 0.11, delay: 0.055, gain: 0.3 });
        }
        return !muted;
      },
      tap() {
        tone(520, { endFreq: 660, type: "triangle", dur: 0.042, gain: 0.18 });
      },
      pickup() {
        tone(340, { endFreq: 520, type: "triangle", dur: 0.068, gain: 0.28 });
        tone(680, { endFreq: 920, type: "sine", dur: 0.055, delay: 0.015, gain: 0.14 });
      },
      hoverSnap(willClearLines = 0) {
        tone(720, { type: "sine", dur: 0.022, gain: 0.065 });
        if (willClearLines > 0) {
          tone(1046.5, { type: "sine", dur: 0.06, delay: 0.012, gain: 0.12 });
          if (willClearLines > 1) tone(1318.5, { type: "sine", dur: 0.07, delay: 0.032, gain: 0.12 });
        }
      },
      place(blocksCount = 1) {
        const base = Math.max(160, 225 - blocksCount * 5);
        tone(base, { endFreq: base * 0.68, type: "triangle", dur: 0.085, gain: 0.38 });
        tone(base * 2.15, { endFreq: base * 1.6, type: "sine", dur: 0.05, gain: 0.22 });
      },
      slide() {
        tone(215, { endFreq: 315, type: "triangle", dur: 0.055, gain: 0.18 });
      },
      merge(maxVal = 4, mergeCount = 1) {
        const step = Math.max(0, Math.min(MERGE_SCALE.length - 1, Math.round(Math.log2(Math.max(4, maxVal))) - 2));
        const f1 = MERGE_SCALE[step];
        tone(f1, { type: "triangle", dur: 0.13, gain: 0.34 });
        tone(f1 * 1.5, { type: "sine", dur: 0.15, delay: 0.02, gain: 0.18 });
        if (mergeCount >= 2) {
          const f2 = MERGE_SCALE[Math.min(MERGE_SCALE.length - 1, step + 2)];
          tone(f2, { type: "triangle", dur: 0.16, delay: 0.065, gain: 0.34 });
          tone(f2 * 1.5, { type: "sine", dur: 0.18, delay: 0.085, gain: 0.18 });
        }
      },
      clearLines(lines = 1, streak = 1, allClear = false) {
        const boost = 1 + Math.min(5, Math.max(0, streak - 1)) * 0.055;
        const notes = allClear
          ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]
          : lines >= 3
            ? [523.25, 659.25, 783.99, 987.77, 1318.51]
            : lines === 2
              ? [523.25, 659.25, 783.99, 1046.5]
              : [523.25, 659.25, 783.99];
        notes.forEach((f, idx) => {
          tone(f * boost, { type: "triangle", dur: 0.18 + idx * 0.02, delay: idx * 0.048, gain: 0.32 });
          tone(f * boost * 2, { type: "sine", dur: 0.15, delay: idx * 0.048 + 0.012, gain: 0.13 });
        });
      },
      fanfare() {
        [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => {
          tone(f, { type: "triangle", dur: 0.2 + idx * 0.03, delay: idx * 0.07, gain: 0.32 });
        });
      },
      invalid() {
        tone(220, { endFreq: 165, type: "triangle", dur: 0.07, gain: 0.24 });
        tone(170, { endFreq: 132, type: "triangle", dur: 0.08, delay: 0.06, gain: 0.22 });
      },
      gameOver() {
        [440, 392, 349.23, 293.66].forEach((f, idx) => {
          tone(f, { type: "triangle", dur: 0.22, delay: idx * 0.095, gain: 0.24 });
        });
      }
    };
  })();
  window.rsBrainSfx = sfxEngine;
  window.rsBrainToggleSfx = () => sfxEngine.toggle();

  const GAME_META = {
    sudoku: {
      key: "sudoku",
      name: "Mini Sudoku - Con số độc nhất",
      themeClass: "bg-theme-sudoku",
      cardClass: "is-sudoku",
      tag: "Ma trận số 6×6"
    },
    tango: {
      key: "tango",
      name: "Cân bằng xu",
      themeClass: "bg-theme-tango",
      cardClass: "is-tango",
      tag: "Xu vàng và xu đỏ"
    },
    queens: {
      key: "queens",
      name: "Sắp xếp linh thú",
      themeClass: "bg-theme-queens",
      cardClass: "is-queens",
      tag: "Định vị linh thú"
    },
    lines: {
      key: "lines",
      name: "Con đường dẫn lối",
      themeClass: "bg-theme-lines",
      cardClass: "is-lines",
      tag: "Nối mạch kín lưới"
    },
    merge: {
      key: "merge",
      name: "2048",
      isArcade: true,
      themeClass: "bg-theme-merge",
      cardClass: "is-merge",
      tag: "Ghép ô luỹ thừa",
      subTag: "3×3 đến 8×8"
    },
    blocks: {
      key: "blocks",
      name: "Xếp gạch",
      isArcade: true,
      themeClass: "bg-theme-blocks",
      cardClass: "is-blocks",
      tag: "Lấp đầy hàng cột",
      subTag: "5×5 đến 10×10"
    }
  };

  const GAME_ORDER = ["sudoku", "tango", "queens", "lines"];
  const ALL_GAME_ORDER = ["sudoku", "tango", "queens", "lines", "merge", "blocks"];

  function formatArcadeScore(num) {
    return Math.max(0, Math.floor(Number(num) || 0)).toLocaleString("vi-VN");
  }

  function getArcadeSummary(key) {
    const owner = window.session?.id || "guest";
    const prefix = `rs-arcade:${owner}:${key}`;
    const sizes = window.rsArcadeCore?.sizes?.[key] || (key === "blocks" ? [5, 6, 7, 8, 9, 10] : [3, 4, 5, 6, 7, 8]);
    let best = Number(state.server?.arcade?.[key]?.bestScore || 0);
    let activeScore = 0;
    let activeSize = Number(localStorage.getItem(prefix)) || (key === "blocks" ? 8 : 4);
    try {
      for (const sz of sizes) {
        const raw = localStorage.getItem(`${prefix}:${sz}`);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Number(parsed?.best) > best) best = Number(parsed.best);
        if (sz === activeSize && Array.isArray(parsed?.moves) && parsed.moves.length > 0 && !parsed?.over) {
          activeScore = Number(parsed?.lastScore || 0);
        }
      }
    } catch (_) {}
    return { best, activeScore, activeSize };
  }

  // 10 màu vùng Pastel có độ tương phản rõ cho bàn tối đa 10×10
  const QUEENS_PALETTE = [
    "#d8b4fe", // Tím Lavender
    "#93c5fd", // Xanh da trời
    "#fdba74", // Cam đào
    "#86efac", // Xanh bạc hà
    "#fda4af", // Hồng san hô
    "#fde047", // Vàng bơ
    "#cbd5e1", // Xám sương
    "#67e8f9", // Xanh ngọc lam
    "#f0abfc", // Tím hồng lan
    "#bef264"  // Xanh cốm
  ];

  const SPARKLES_SVG = `
    <svg class="bg-25d-sparkles" viewBox="0 0 200 110" fill="none" aria-hidden="true">
      <path d="M84 54h6M87 51v6" stroke="rgba(255,255,255,0.68)" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M118 22h6M121 19v6" stroke="rgba(255,255,255,0.8)" stroke-width="1.7" stroke-linecap="round"/>
      <circle cx="104" cy="30" r="2" fill="rgba(255,255,255,0.75)"/>
      <circle cx="142" cy="18" r="2.4" fill="rgba(255,255,255,0.85)"/>
      <circle cx="96" cy="78" r="1.8" fill="rgba(255,255,255,0.6)"/>
    </svg>
  `;

  // Bộ icon 2.5D tận dụng trực tiếp asset Xu RP vàng/đỏ & Linh thú 3D Mây của RE:SEARCH
  const ART_25D = {
    sudoku: (uid) => `
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="sdBase_${uid}" x1="12" y1="14" x2="106" y2="110" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#ffffff" stop-opacity="0.96"/>
            <stop offset="1" stop-color="#ccfbf1" stop-opacity="0.84"/>
          </linearGradient>
          <linearGradient id="sdSide_${uid}" x1="20" y1="40" x2="110" y2="115" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#6ee7b7"/>
            <stop offset="1" stop-color="#047857"/>
          </linearGradient>
          <linearGradient id="sdTile_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#10b981"/>
            <stop offset="1" stop-color="#0d9488"/>
          </linearGradient>
        </defs>
        <g transform="translate(62 64) rotate(-20) translate(-46 -46)">
          <rect x="6" y="13" width="84" height="84" rx="20" fill="url(#sdSide_${uid})" opacity="0.72"/>
          <rect x="4" y="4" width="84" height="84" rx="20" fill="url(#sdBase_${uid})" stroke="#ffffff" stroke-width="2"/>
          <rect x="13" y="13" width="30" height="30" rx="8" fill="url(#sdTile_${uid})"/>
          <text x="28" y="34" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="18">1</text>
          <rect x="49" y="13" width="30" height="30" rx="8" fill="#e6fffa"/>
          <text x="64" y="34" text-anchor="middle" fill="#0f766e" font-family="system-ui,sans-serif" font-weight="800" font-size="18">6</text>
          <rect x="13" y="49" width="30" height="30" rx="8" fill="#e6fffa"/>
          <text x="28" y="70" text-anchor="middle" fill="#0f766e" font-family="system-ui,sans-serif" font-weight="800" font-size="18">3</text>
          <rect x="49" y="49" width="30" height="30" rx="8" fill="url(#sdTile_${uid})" opacity="0.88"/>
          <text x="64" y="70" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="18">4</text>
        </g>
      </svg>
    `,
    tango: (uid) => `
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="tgCard_${uid}" x1="14" y1="14" x2="104" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#fffbeb" stop-opacity="0.97"/>
            <stop offset="1" stop-color="#fde68a" stop-opacity="0.86"/>
          </linearGradient>
        </defs>
        <g transform="translate(63 64) rotate(-19) translate(-46 -46)">
          <rect x="7" y="14" width="82" height="82" rx="22" fill="#9a3412" opacity="0.4"/>
          <rect x="4" y="4" width="82" height="82" rx="22" fill="url(#tgCard_${uid})" stroke="#ffffff" stroke-width="2"/>
          <image href="${GOLD_COIN_SRC}" x="13" y="14" width="35" height="35"/>
          <image href="${RED_COIN_SRC}" x="43" y="42" width="35" height="35"/>
          <circle cx="45" cy="45" r="10" fill="#ffffff" stroke="#f59e0b" stroke-width="1.6"/>
          <text x="45" y="49.5" text-anchor="middle" fill="#b45309" font-family="system-ui,sans-serif" font-weight="900" font-size="13">×</text>
        </g>
      </svg>
    `,
    queens: (uid, petSrc) => `
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="qnPlate_${uid}" x1="12" y1="12" x2="104" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#ffffff" stop-opacity="0.96"/>
            <stop offset="1" stop-color="#f3e8ff" stop-opacity="0.86"/>
          </linearGradient>
        </defs>
        <g transform="translate(63 65) rotate(-18) translate(-46 -46)">
          <rect x="7" y="14" width="82" height="82" rx="22" fill="#581c87" opacity="0.42"/>
          <rect x="4" y="4" width="82" height="82" rx="22" fill="url(#qnPlate_${uid})" stroke="#ffffff" stroke-width="2"/>
          <rect x="13" y="13" width="31" height="31" rx="8" fill="#d8b4fe"/>
          <rect x="47" y="13" width="30" height="31" rx="8" fill="#fda4af"/>
          <rect x="13" y="47" width="31" height="30" rx="8" fill="#93c5fd"/>
          <rect x="47" y="47" width="30" height="30" rx="8" fill="#fde047"/>
          <image href="${petSrc || COMPANION_SPRITES[0]}" x="18" y="12" width="56" height="64"/>
        </g>
      </svg>
    `,
    lines: (uid) => `
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="lnBase_${uid}" x1="12" y1="12" x2="104" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#ffffff" stop-opacity="0.96"/>
            <stop offset="1" stop-color="#dbeafe" stop-opacity="0.85"/>
          </linearGradient>
          <linearGradient id="lnPath_${uid}" x1="16" y1="20" x2="78" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#10b981"/>
            <stop offset="0.52" stop-color="#0ea5e9"/>
            <stop offset="1" stop-color="#6366f1"/>
          </linearGradient>
        </defs>
        <g transform="translate(63 64) rotate(-20) translate(-46 -46)">
          <rect x="7" y="14" width="82" height="82" rx="22" fill="#1e40af" opacity="0.4"/>
          <rect x="4" y="4" width="82" height="82" rx="22" fill="url(#lnBase_${uid})" stroke="#ffffff" stroke-width="2"/>
          <path d="M24 25v40h21V25h21v40" stroke="url(#lnPath_${uid})" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M24 25v40h21V25h21v40" stroke="#ffffff" stroke-opacity="0.35" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="24" cy="25" r="9.5" fill="#0f172a"/>
          <text x="24" y="29" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="11">1</text>
          <circle cx="45" cy="45" r="9.5" fill="#0284c7"/>
          <text x="45" y="49" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="11">2</text>
          <circle cx="66" cy="65" r="9.5" fill="#10b981"/>
          <text x="66" y="69" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="11">3</text>
        </g>
      </svg>
    `,
    merge: (uid) => `
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="mgTray_${uid}" x1="10" y1="10" x2="104" y2="108" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#fffbeb" stop-opacity="0.97"/>
            <stop offset="1" stop-color="#fde68a" stop-opacity="0.88"/>
          </linearGradient>
          <linearGradient id="mgGold_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fef08a"/>
            <stop offset="0.45" stop-color="#f59e0b"/>
            <stop offset="1" stop-color="#b45309"/>
          </linearGradient>
          <linearGradient id="mgCoral_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fdba74"/>
            <stop offset="1" stop-color="#ea580c"/>
          </linearGradient>
          <linearGradient id="mgRuby_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fca5a5"/>
            <stop offset="1" stop-color="#dc2626"/>
          </linearGradient>
        </defs>
        <g transform="translate(62 64) rotate(-19) translate(-46 -46)">
          <rect x="7" y="14" width="84" height="84" rx="21" fill="#451a03" opacity="0.46"/>
          <rect x="4" y="4" width="84" height="84" rx="21" fill="url(#mgTray_${uid})" stroke="#ffffff" stroke-width="2"/>
          <rect x="13" y="16" width="30" height="29" rx="8" fill="#d97706" opacity="0.35"/>
          <rect x="13" y="13" width="30" height="29" rx="8" fill="#fef3c7" stroke="#fcd34d" stroke-width="1.2"/>
          <text x="28" y="32" text-anchor="middle" fill="#92400e" font-family="system-ui,sans-serif" font-weight="900" font-size="12.5">512</text>
          <rect x="49" y="16" width="30" height="29" rx="8" fill="#9a3412" opacity="0.45"/>
          <rect x="49" y="13" width="30" height="29" rx="8" fill="url(#mgCoral_${uid})"/>
          <text x="64" y="31.5" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="10.5">1024</text>
          <rect x="13" y="52" width="30" height="29" rx="8" fill="#991b1b" opacity="0.45"/>
          <rect x="13" y="49" width="30" height="29" rx="8" fill="url(#mgRuby_${uid})"/>
          <text x="28" y="67.5" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="10.5">1024</text>
          <rect x="47" y="51" width="35" height="34" rx="10" fill="#78350f" opacity="0.55"/>
          <rect x="46" y="45" width="35" height="34" rx="10" fill="url(#mgGold_${uid})" stroke="#ffffff" stroke-width="2"/>
          <path d="M50 48h20L52 66V50a2 2 0 0 1 2-2z" fill="#ffffff" opacity="0.28"/>
          <text x="63.5" y="66" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="900" font-size="11.5">2048</text>
        </g>
      </svg>
    `,
    blocks: (uid) => `
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="bkBoard_${uid}" x1="8" y1="8" x2="96" y2="96" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#312e81"/>
            <stop offset="1" stop-color="#1e1b4b"/>
          </linearGradient>
          <linearGradient id="bkCyan_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#67e8f9"/>
            <stop offset="1" stop-color="#0284c7"/>
          </linearGradient>
          <linearGradient id="bkPink_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fda4af"/>
            <stop offset="1" stop-color="#e11d48"/>
          </linearGradient>
          <linearGradient id="bkAmber_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fde047"/>
            <stop offset="1" stop-color="#d97706"/>
          </linearGradient>
          <linearGradient id="bkEmerald_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#6ee7b7"/>
            <stop offset="1" stop-color="#059669"/>
          </linearGradient>
        </defs>
        <g transform="translate(62 64) rotate(-19) translate(-46 -46)">
          <rect x="7" y="14" width="84" height="84" rx="21" fill="#090d24" opacity="0.52"/>
          <rect x="4" y="4" width="84" height="84" rx="21" fill="url(#bkBoard_${uid})" stroke="rgba(255,255,255,0.82)" stroke-width="2"/>
          <rect x="13" y="13" width="21" height="21" rx="5.5" fill="rgba(255,255,255,0.08)"/>
          <rect x="36" y="13" width="21" height="21" rx="5.5" fill="rgba(255,255,255,0.08)"/>
          <rect x="59" y="13" width="21" height="21" rx="5.5" fill="url(#bkAmber_${uid})"/>
          <rect x="61" y="15" width="17" height="5" rx="2.5" fill="#ffffff" opacity="0.38"/>
          <rect x="13" y="36" width="21" height="21" rx="5.5" fill="url(#bkPink_${uid})"/>
          <rect x="15" y="38" width="17" height="5" rx="2.5" fill="#ffffff" opacity="0.38"/>
          <rect x="36" y="36" width="21" height="21" rx="5.5" fill="url(#bkEmerald_${uid})"/>
          <rect x="59" y="36" width="21" height="21" rx="5.5" fill="url(#bkAmber_${uid})"/>
          <rect x="10" y="44" width="73" height="5" rx="2.5" fill="#a5f3fc" opacity="0.72"/>
          <rect x="13" y="59" width="21" height="21" rx="5.5" fill="url(#bkPink_${uid})"/>
          <rect x="36" y="59" width="21" height="21" rx="5.5" fill="url(#bkPink_${uid})"/>
          <rect x="59" y="59" width="21" height="21" rx="5.5" fill="rgba(255,255,255,0.08)"/>
          <g transform="translate(-4 -7)">
            <rect x="17" y="18" width="22" height="22" rx="6" fill="#082f49" opacity="0.45"/>
            <rect x="40" y="18" width="22" height="22" rx="6" fill="#082f49" opacity="0.45"/>
            <rect x="40" y="41" width="22" height="22" rx="6" fill="#082f49" opacity="0.45"/>
            <rect x="16" y="14" width="22" height="22" rx="6" fill="url(#bkCyan_${uid})" stroke="#ffffff" stroke-width="1.5"/>
            <rect x="39" y="14" width="22" height="22" rx="6" fill="url(#bkCyan_${uid})" stroke="#ffffff" stroke-width="1.5"/>
            <rect x="39" y="37" width="22" height="22" rx="6" fill="url(#bkCyan_${uid})" stroke="#ffffff" stroke-width="1.5"/>
            <rect x="19" y="16.5" width="16" height="4.5" rx="2" fill="#ffffff" opacity="0.45"/>
            <rect x="42" y="16.5" width="16" height="4.5" rx="2" fill="#ffffff" opacity="0.45"/>
          </g>
        </g>
      </svg>
    `
  };

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  const state = {
    server: null,
    selectedGame: "sudoku",
    modalView: "hub", // "hub" | "play" | "victory" | "guide"
    guideReturnView: "hub",
    timerId: null,
    hintMessage: "",
    activeHint: null, // { gameKey, tag, message, focusCells, evidenceCells, focusClue }
    hintCycle: 0,
    lastAnimatedCell: null, // { gameKey, idx }
    lastRewardByGame: {},
    sessionsDayKey: "",
    sessions: {} // gameKey -> { elapsedSeconds, hintsUsed, puzzle, undoStack }
  };

  function clearActiveHint() {
    state.hintMessage = "";
    state.activeHint = null;
  }

  const localDay = () => new Date(Date.now()+25200000).toISOString().slice(0,10);
  function getTodayKeyFallback() {
    return state.server?.todayKey || localDay();
  }

  function getStorageKey(day) {
    return `rs_brain_daily_v4:${day}:${window.session?.id || "guest"}`;
  }

  function syncOwner() {
    const owner = window.session?.id;
    if (state.owner === owner && state.localDay === localDay()) return;
    stopTimer();
    state.owner = owner;
    state.localDay = localDay();
    state.server = null;
    state.sessions = {};
    state.sessionsDayKey = "";
    state.lastRewardByGame = {};
    state.modalView = "hub";
    state.fetchId = (state.fetchId || 0)+1;
  }

  function saveSessionsToStorage() {
    const todayKey = state.sessionsDayKey;
    if (!todayKey || !state.owner || state.owner !== window.session?.id) return;
    try {
      const serializable = JSON.parse(localStorage.getItem(getStorageKey(todayKey)) || "{}");
      for (const key of GAME_ORDER) {
        const s = state.sessions[key];
        if (state.server?.games?.[key]?.solvedToday) { delete serializable[key]; continue; }
        if (!s || !s.puzzle) continue;
        serializable[key] = {
          elapsedMs: s.elapsedMs,
          elapsedSeconds: s.elapsedSeconds || 0,
          hintsUsed: s.hintsUsed || 0,
          grid: s.puzzle.grid || null,
          notes: s.puzzle.notes || null,
          notesMode: Boolean(s.puzzle.notesMode),
          selectedIdx: s.puzzle.selectedIdx ?? 0,
          marks: s.puzzle.marks || null,
          autoMarkX: s.puzzle.autoMarkX !== false,
          path: s.puzzle.path || null
        };
      }
      localStorage.setItem(getStorageKey(todayKey), JSON.stringify(serializable));
    } catch (_) { }
  }

  function readSavedSessionDraft(todayKey, gameKey) {
    try {
      const raw = localStorage.getItem(getStorageKey(todayKey));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed[gameKey] ? parsed[gameKey] : null;
    } catch (_) {
      return null;
    }
  }

  function clearSavedSessionDraft(todayKey, gameKey) {
    delete state.sessions[gameKey];
    saveSessionsToStorage();
  }

  function ensureDailySessionForGame(gameKey) {
    const todayKey = getTodayKeyFallback();
    if (state.sessionsDayKey !== todayKey) {
      state.sessionsDayKey = todayKey;
      state.sessions = {};
    }
    if (state.sessions[gameKey]) {
      return state.sessions[gameKey];
    }

    const dailySpec = getDailyGameSeedAndDifficulty(todayKey, gameKey);
    const saved = readSavedSessionDraft(todayKey, gameKey);
    let puzzle = null;

    if (gameKey === "sudoku") {
      const gen = generateMiniSudoku(dailySpec.seed, dailySpec.diffLevel);
      puzzle = {
        ...gen,
        diffLabel: dailySpec.diffLabel,
        grid: Array.isArray(saved?.grid) && saved.grid.length === 36 ? saved.grid : gen.givens.slice(),
        notes: Array.isArray(saved?.notes) && saved.notes.length === 36 ? saved.notes : Array.from({ length: 36 }, () => 0),
        notesMode: Boolean(saved?.notesMode),
        selectedIdx: typeof saved?.selectedIdx === "number" ? saved.selectedIdx : gen.givens.findIndex(v => v === 0),
        hintedIdx: -1
      };
    } else if (gameKey === "tango") {
      const gen = generateTango(dailySpec.seed, dailySpec.diffLevel);
      puzzle = {
        ...gen,
        diffLabel: dailySpec.diffLabel,
        grid: Array.isArray(saved?.grid) && saved.grid.length === 36 ? saved.grid : gen.givens.slice(),
        hintedIdx: -1
      };
    } else if (gameKey === "queens") {
      const gen = generateQueens(dailySpec.seed, dailySpec.diffLevel, dailySpec.petSprite);
      const totalCells = gen.size * gen.size;
      puzzle = {
        ...gen,
        diffLabel: dailySpec.diffLabel,
        marks: Array.isArray(saved?.marks) && saved.marks.length === totalCells ? saved.marks : new Array(totalCells).fill(0),
        autoMarkX: saved?.autoMarkX !== false,
        hintedIdx: -1
      };
    } else if (gameKey === "lines") {
      const gen = generateLines(dailySpec.seed, dailySpec.diffLevel);
      const startIdx = gen.nodeNumbers.findIndex(n => n === 1);
      puzzle = {
        ...gen,
        diffLabel: dailySpec.diffLabel,
        path: Array.isArray(saved?.path) && saved.path.length >= 1 && saved.path[0] === startIdx ? saved.path : [startIdx]
      };
    }

    const sessionObj = {
      elapsedMs: Math.max(0, Number(saved?.elapsedMs) || 0),
      elapsedSeconds: Math.max(0, Number(saved?.elapsedSeconds) || 0),
      hintsUsed: Math.max(0, Number(saved?.hintsUsed) || 0),
      puzzle,
      undoStack: []
    };
    state.sessions[gameKey] = sessionObj;
    return sessionObj;
  }

  function getActiveSession() {
    return ensureDailySessionForGame(state.selectedGame);
  }

  function getPuzzleIssueNumber() {
    return state.server?.puzzleNumber || 119;
  }

  function tick() {
    const timer = state.running;
    if (!timer) return;
    const now = performance.now();
    timer.session.elapsedMs += now - timer.last;
    timer.last = now;
    const seconds = Math.floor(timer.session.elapsedMs / 1000);
    if (timer.session.elapsedSeconds === seconds) return;
    timer.session.elapsedSeconds = seconds;
    const el = document.getElementById("bgLiveTimerText");
    if (el) el.textContent = formatDuration(seconds);
    if (seconds % 3 === 0) saveSessionsToStorage();
  }

  function scheduleFeedback() {
    clearTimeout(state.checkTimeout);
    clearTimeout(state.hintTimeout);
    const body = document.getElementById("bgModalBody");
    if (!body) return;
    body.classList.remove("checked");
    const hintBtn = body.querySelector("[data-hint]");
    const hasActiveHint = Boolean(state.activeHint && state.activeHint.gameKey === state.selectedGame);
    if (hasActiveHint) {
      state.hintReady = true;
      if (hintBtn) hintBtn.disabled = false;
    } else {
      state.hintReady = false;
      if (hintBtn) hintBtn.disabled = true;
    }
    const finishedAt = state.running?.session.elapsedSeconds || 0;
    state.checkTimeout = setTimeout(() => {
      if (state.modalView !== "play" || !state.running) return;
      body.classList.add("checked");
      const p = getActiveSession().puzzle;
      const q = p.marks && getQueensValidation(p);
      if ((q && q.petsCount === p.size && !q.badPets.size) ||
          (p.path && p.path.length === p.size * p.size && p.nodeNumbers[p.path.at(-1)] === p.maxNum) ||
          (p.grid && (state.selectedGame === "sudoku" ? checkSudokuSolved(p) : checkTangoSolved(p)))) {
        const boardEl = body.querySelector(".bg-sudoku-grid, .bg-tango-grid, .bg-queens-grid, .bg-lines-grid, [role='grid']") || body;
        const cells = boardEl.querySelectorAll("button, .bg-cell, .bg-sudoku-cell, .bg-tango-cell, .bg-queens-cell, .bg-lines-cell");
        cells.forEach((cell, idx) => cell.style.setProperty("--cell-i", String(idx % 36)));
        boardEl.classList.add("is-board-win-wave");
        sfxEngine.fanfare();
        state.checkTimeout = setTimeout(() => {
          if (state.modalView !== "play" || !state.running) return;
          submitSolution(finishedAt);
        }, 850);
      }
    }, 1000);
    if (!hasActiveHint) {
      state.hintTimeout = setTimeout(() => {
        if (state.modalView !== "play" || !state.running) return;
        state.hintReady = true;
        const button = body.querySelector("[data-hint]");
        if (button) button.disabled = false;
      }, 1800);
    }
  }

  function stopTimer() {
    clearTimeout(state.checkTimeout);
    clearTimeout(state.hintTimeout);
    if (!state.running) return;
    clearInterval(state.timerId);
    tick();
    state.running = null;
    saveSessionsToStorage();
  }

  function startTimer() {
    stopTimer();
    state.running = { session:getActiveSession(), last:performance.now() };
    scheduleFeedback();
    state.timerId = setInterval(() => {
      if (state.localDay !== localDay()) return window.rsBrainOpenModal();
      tick();
    }, 250);
  }

  async function fetchBrainGamesState() {
    syncOwner();
    const id = ++state.fetchId;
    try {
      const fetcher = typeof window.requestAPI === "function"
        ? window.requestAPI("/api/brain-games/state")
        : fetch("/api/brain-games/state", { credentials: "same-origin" }).then(r => r.json());
      const res = await fetcher;
      if (id !== state.fetchId || window.session?.id !== state.owner) return;
      if (res && res.ok) {
        state.server = res;
        renderHandbookBentoCard();
      }
    } catch (_) {
      renderHandbookBentoCard();
    }
  }

  // ---------- RENDER KHUNG BENTO TRONG SỔ TAY (#hbBrainGamesCard) ----------
  function renderGameArt25D(key, uid, todayKey) {
    if (key === "queens") {
      const spec = getDailyGameSeedAndDifficulty(todayKey, "queens");
      return ART_25D.queens(uid, spec.petSprite);
    }
    return ART_25D[key](uid);
  }

  function renderSix25DCardsHtml(contextPrefix, activeGameKey, clickMode) {
    const todayKey = getTodayKeyFallback();
    return ALL_GAME_ORDER.map(key => {
      const meta = GAME_META[key];
      const isSelected = activeGameKey === key;
      const onClickAttr = clickMode === "bento"
        ? `rsBrainOpenFromBento('${key}')`
        : `rsBrainSelectHubGame('${key}')`;

      if (meta.isArcade) {
        const arc = getArcadeSummary(key);
        const statusHtml = arc.best > 0
          ? `<span class="bg-25d-card-status is-arcade-best">★ ${formatArcadeScore(arc.best)}</span>`
          : `<span class="bg-25d-card-status is-arcade-free">Không giới hạn</span>`;
        return `
          <button type="button"
            class="bg-25d-card ${meta.cardClass} ${isSelected && clickMode === "modal" ? "is-selected" : ""}"
            onclick="${onClickAttr}"
            aria-label="${escapeHtml(meta.name)}">
            ${SPARKLES_SVG}
            <span class="bg-25d-card-head">
              <span class="bg-25d-card-name">${escapeHtml(meta.name)}</span>
              <span class="bg-25d-card-diff">Cỡ bàn: ${escapeHtml(meta.subTag)}</span>
            </span>
            ${statusHtml}
            <span class="bg-25d-art">${renderGameArt25D(key, `${contextPrefix}_${key}`, todayKey)}</span>
          </button>
        `;
      }

      const spec = getDailyGameSeedAndDifficulty(todayKey, key);
      const gStat = state.server?.games?.[key];
      const solved = Boolean(gStat?.solvedToday);
      const inProg = !solved && (state.sessions[key]?.elapsedSeconds > 0 || readSavedSessionDraft(todayKey, key)?.elapsedSeconds > 0);
      const progSec = state.sessions[key]?.elapsedSeconds || readSavedSessionDraft(todayKey, key)?.elapsedSeconds || 0;

      const statusHtml = solved
        ? `<span class="bg-25d-card-status is-done">✓ ${formatDuration(gStat.todaySeconds || 0)}</span>`
        : inProg
          ? `<span class="bg-25d-card-status is-active-timer">⏱ ${formatDuration(progSec)}</span>`
          : `<span class="bg-25d-card-status">${rewardBadge}</span>`;

      return `
        <button type="button"
          class="bg-25d-card ${meta.cardClass} ${isSelected && clickMode === "modal" ? "is-selected" : ""}"
          onclick="${onClickAttr}"
          aria-label="${escapeHtml(meta.name)}">
          ${SPARKLES_SVG}
          <span class="bg-25d-card-head">
            <span class="bg-25d-card-name">${escapeHtml(meta.name)}</span>
            <span class="bg-25d-card-diff">Độ khó: ${escapeHtml(spec.diffLabel)}</span>
          </span>
          ${statusHtml}
          <span class="bg-25d-art">${renderGameArt25D(key, `${contextPrefix}_${key}`, todayKey)}</span>
        </button>
      `;
    }).join("");
  }

  function renderHandbookBentoCard() {
    const host = document.getElementById("hbBrainGamesCard");
    if (!host) return;
    const todayKey = getTodayKeyFallback();
    const solvedCount = state.server?.dailySolvedCount || 0;
    const totalCount = state.server?.dailyTotalCount || 4;
    const sel = GAME_META[state.selectedGame] || GAME_META.sudoku;
    const issue = getPuzzleIssueNumber();

    let heroKickersHtml = "";
    let heroSubHtml = "";
    let heroCtaLabel = "Chơi ngay";

    if (sel.isArcade) {
      const arc = getArcadeSummary(sel.key);
      heroKickersHtml = `<span class="bg-hub-kicker-pill">Không giới hạn</span>`;
      heroSubHtml = arc.best > 0
        ? `Kỷ lục cao nhất: ${formatArcadeScore(arc.best)} điểm`
        : "Tuỳ chỉnh độ khó theo cỡ bàn";
      heroCtaLabel = arc.activeScore > 0 ? "Tiếp tục ván" : "Chơi ngay";
    } else {
      const selSpec = getDailyGameSeedAndDifficulty(todayKey, sel.key);
      const selSolved = Boolean(state.server?.games?.[sel.key]?.solvedToday);
      heroKickersHtml = `<span class="bg-hub-kicker-pill">${escapeHtml(selSpec.diffLabel)}</span>`;
      heroSubHtml = selSolved ? "Đã hoàn thành lượt hôm nay" : rewardBadge + " mỗi ngày";
      heroCtaLabel = selSolved ? "Xem thành tích" : "Chơi ngay";
    }

    host.innerHTML = `
      <div class="bg-bento-top">
        <div class="bg-bento-title-row">
          <h3 class="bg-bento-title">Trò chơi luyện não</h3>
          <span class="bg-bento-progress-pill">Hôm nay ${solvedCount}/${totalCount}</span>
        </div>
        <button type="button" class="bg-bento-open-btn" onclick="rsBrainOpenModal()">
          <span>Mở phòng luyện não</span>
        </button>
      </div>

      <div class="bg-bento-showcase">
        <div class="bg-bento-mini-hero ${sel.themeClass}" role="button" tabindex="0"
          onclick="rsBrainOpenModal('${sel.key}')"
          onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();rsBrainOpenModal('${sel.key}');}">
          <div class="bg-hub-hero-backdrop"></div>
          <div style="position:relative;z-index:2;display:flex;flex-direction:column;gap:8px;max-width:68%;">
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${heroKickersHtml}
            </div>
            <strong style="font:800 22px/1.18 var(--unbounded,sans-serif);letter-spacing:-0.02em;">${escapeHtml(sel.name)}</strong>
            <span style="font:600 12.5px/1.35 var(--sans);opacity:0.94;">${heroSubHtml}</span>
          </div>
          <div style="position:relative;z-index:2;margin-top:12px;">
            <span style="display:inline-flex;align-items:center;height:34px;padding:0 16px;border-radius:10px;background:#ffffff;color:#0f172a;font:800 12px/1 var(--unbounded,sans-serif);">${heroCtaLabel}</span>
          </div>
          <span class="bg-25d-art" style="width:118px;height:118px;right:4px;bottom:-2px;">${renderGameArt25D(sel.key, `bento_hero_${sel.key}`, todayKey)}</span>
        </div>

        <div class="bg-cards-grid-6">
          ${renderSix25DCardsHtml("bento", state.selectedGame, "bento")}
        </div>
      </div>
    `;
  }

  // ---------- HƯỚNG DẪN ĐỒ HOẠ DEMO TRỰC QUAN CHO TỪNG TRÒ ----------
  function buildVisualGuideDemosHtml(gameKey, todayKey) {
    if (gameKey === "sudoku") {
      return `
        <div class="bg-demo-cards-grid">
          <div class="bg-demo-card is-valid">
            <span class="bg-demo-badge is-ok">✓ Hợp lệ</span>
            <div class="bg-demo-stage">
              <div class="bg-mini-row" style="grid-template-columns:repeat(6,24px);">
                ${[1, 5, 3, 6, 2, 4].map((n, i) => `<div class="bg-mini-cell" style="width:24px;height:26px;${i === 2 ? "border-right:2px solid #334155;" : ""}">${n}</div>`).join("")}
              </div>
            </div>
            <p class="bg-demo-caption">Mỗi hàng, cột và khối đậm 2×3 chứa đủ các số từ 1 đến 6</p>
          </div>

          <div class="bg-demo-card is-invalid">
            <span class="bg-demo-badge is-err">✕ Sai quy tắc</span>
            <div class="bg-demo-stage">
              <div class="bg-mini-row" style="grid-template-columns:repeat(3,28px);grid-template-rows:repeat(2,28px);">
                <div class="bg-mini-cell is-err">4</div>
                <div class="bg-mini-cell">2</div>
                <div class="bg-mini-cell">6</div>
                <div class="bg-mini-cell">1</div>
                <div class="bg-mini-cell">5</div>
                <div class="bg-mini-cell is-err">4</div>
              </div>
            </div>
            <p class="bg-demo-caption">Không được lặp lại hai số giống nhau trong cùng một khối 2×3</p>
          </div>

          <div class="bg-demo-card">
            <span class="bg-demo-badge is-tip">Mẹo giải nhanh</span>
            <div class="bg-demo-stage">
              <div class="bg-mini-row" style="grid-template-columns:46px;">
                <div class="bg-mini-cell" style="width:46px;height:46px;padding:3px;">
                  <div class="bg-sudoku-notes" style="font-size:10px;color:#0f766e;">
                    <span>1</span><span></span><span>3</span><span></span><span>5</span><span></span>
                  </div>
                </div>
              </div>
            </div>
            <p class="bg-demo-caption">Bật nút Ghi chú để đánh dấu nháp các số có thể điền vào ô</p>
          </div>
        </div>
      `;
    }

    if (gameKey === "tango") {
      const gImg = `<img src="${GOLD_COIN_SRC}" alt="Xu vàng"/>`;
      const rImg = `<img src="${RED_COIN_SRC}" alt="Xu đỏ"/>`;
      return `
        <div class="bg-demo-cards-grid">
          <div class="bg-demo-card is-valid">
            <span class="bg-demo-badge is-ok">✓ Cân bằng 3 và 3</span>
            <div class="bg-demo-stage">
              <div class="bg-mini-row" style="grid-template-columns:repeat(6,24px);">
                ${[gImg, gImg, rImg, gImg, rImg, rImg].map(ic => `<div class="bg-mini-cell" style="width:24px;height:26px;">${ic}</div>`).join("")}
              </div>
            </div>
            <p class="bg-demo-caption">Mỗi hàng và mỗi cột luôn có đúng 3 Xu vàng và 3 Xu đỏ</p>
          </div>

          <div class="bg-demo-card is-invalid">
            <span class="bg-demo-badge is-err">✕ Quá 2 xu liền nhau</span>
            <div class="bg-demo-stage">
              <div class="bg-mini-row" style="grid-template-columns:repeat(4,28px);">
                <div class="bg-mini-cell is-err">${gImg}</div>
                <div class="bg-mini-cell is-err">${gImg}</div>
                <div class="bg-mini-cell is-err">${gImg}</div>
                <div class="bg-mini-cell">${rImg}</div>
              </div>
            </div>
            <p class="bg-demo-caption">Không bao giờ được đặt 3 xu cùng màu nằm liên tiếp nhau</p>
          </div>

          <div class="bg-demo-card is-valid">
            <span class="bg-demo-badge is-tip">Ký hiệu = và ×</span>
            <div class="bg-demo-stage" style="flex-direction:column;gap:8px;">
              <div style="position:relative;display:inline-flex;">
                <div class="bg-mini-row" style="grid-template-columns:repeat(2,32px);">
                  <div class="bg-mini-cell" style="width:32px;height:30px;">${gImg}</div>
                  <div class="bg-mini-cell" style="width:32px;height:30px;">${gImg}</div>
                </div>
                <span class="bg-tango-clue" style="left:50%;top:50%;">=</span>
              </div>
              <div style="position:relative;display:inline-flex;">
                <div class="bg-mini-row" style="grid-template-columns:repeat(2,32px);">
                  <div class="bg-mini-cell" style="width:32px;height:30px;">${gImg}</div>
                  <div class="bg-mini-cell" style="width:32px;height:30px;">${rImg}</div>
                </div>
                <span class="bg-tango-clue" style="left:50%;top:50%;">×</span>
              </div>
            </div>
            <p class="bg-demo-caption">Dấu = là hai ô cùng màu xu, dấu × là hai ô khác màu xu</p>
          </div>
        </div>
      `;
    }

    if (gameKey === "queens") {
      const petSrc = getDailyGameSeedAndDifficulty(todayKey, "queens").petSprite;
      const petImg = `<img src="${petSrc}" alt="Linh thú" style="width:22px;height:22px;"/>`;
      return `
        <div class="bg-demo-cards-grid">
          <div class="bg-demo-card is-valid">
            <span class="bg-demo-badge is-ok">✓ Mỗi vùng 1 linh thú</span>
            <div class="bg-demo-stage">
              ${guideBoard("queens", 2, todayKey)}
            </div>
            <p class="bg-demo-caption">Mỗi hàng, mỗi cột và mỗi vùng màu có đúng 1 Linh thú</p>
          </div>

          <div class="bg-demo-card is-invalid">
            <span class="bg-demo-badge is-err">✕ Chạm đường chéo</span>
            <div class="bg-demo-stage">
              <div class="bg-mini-row" style="grid-template-columns:repeat(2,34px);grid-template-rows:repeat(2,34px);">
                <div class="bg-mini-cell is-err" style="width:34px;height:34px;">${petImg}</div>
                <div class="bg-mini-cell" style="width:34px;height:34px;background:#fef08a;"></div>
                <div class="bg-mini-cell" style="width:34px;height:34px;background:#bae6fd;"></div>
                <div class="bg-mini-cell is-err" style="width:34px;height:34px;">${petImg}</div>
              </div>
            </div>
            <p class="bg-demo-caption">Hai Linh thú không được đứng cạnh nhau kể cả ở góc chéo</p>
          </div>

          <div class="bg-demo-card">
            <span class="bg-demo-badge is-tip">Thao tác chạm và kéo</span>
            <div class="bg-demo-stage" style="gap:6px;">
              <div class="bg-mini-row" style="grid-template-columns:30px;"><div class="bg-mini-cell" style="width:30px;height:30px;background:#e9d5ff;"></div></div>
              <span style="font-weight:800;color:#64748b;">→</span>
              <div class="bg-mini-row" style="grid-template-columns:30px;"><div class="bg-mini-cell" style="width:30px;height:30px;background:#e9d5ff;">×</div></div>
              <span style="font-weight:800;color:#64748b;">→</span>
              <div class="bg-mini-row" style="grid-template-columns:30px;"><div class="bg-mini-cell" style="width:30px;height:30px;background:#e9d5ff;">${petImg}</div></div>
            </div>
            <p class="bg-demo-caption">Chạm 1 lần đặt dấu × (hoặc kéo qua nhiều ô), chạm lần 2 đặt Linh thú</p>
          </div>
        </div>
      `;
    }

    // lines
    return `
      <div class="bg-demo-cards-grid">
        <div class="bg-demo-card is-valid">
          <span class="bg-demo-badge is-ok">✓ Đúng thứ tự mốc số</span>
          <div class="bg-demo-stage">
            <svg width="96" height="96" viewBox="0 0 90 90">
              <rect x="2" y="2" width="86" height="86" rx="12" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
              <line x1="30" y1="2" x2="30" y2="88" stroke="#e2e8f0"/><line x1="60" y1="2" x2="60" y2="88" stroke="#e2e8f0"/>
              <line x1="2" y1="30" x2="88" y2="30" stroke="#e2e8f0"/><line x1="2" y1="60" x2="88" y2="60" stroke="#e2e8f0"/>
              <path d="M15 15 H75 V45 H15 V75 H75" fill="none" stroke="#0ea5e9" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
              <circle cx="15" cy="15" r="9" fill="#0f172a"/><text x="15" y="18.5" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">1</text>
              <circle cx="45" cy="45" r="9" fill="#0284c7"/><text x="45" y="48.5" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">2</text>
              <circle cx="75" cy="75" r="9" fill="#10b981"/><text x="75" y="78.5" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">3</text>
            </svg>
          </div>
          <p class="bg-demo-caption">Nối từ số 1 lần lượt qua các số theo thứ tự và đi kín mọi ô</p>
        </div>

        <div class="bg-demo-card is-invalid">
          <span class="bg-demo-badge is-err">✕ Xuyên qua vách chắn</span>
          <div class="bg-demo-stage">
            <svg width="96" height="96" viewBox="0 0 90 90">
              <rect x="2" y="2" width="86" height="86" rx="12" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
              <line x1="45" y1="2" x2="45" y2="88" stroke="#e2e8f0"/><line x1="2" y1="45" x2="88" y2="45" stroke="#e2e8f0"/>
              <line x1="45" y1="6" x2="45" y2="45" stroke="#0f172a" stroke-width="5"/>
              <path d="M22 22 H68" fill="none" stroke="#ef4444" stroke-width="9" stroke-linecap="round" stroke-dasharray="6 6"/>
              <circle cx="22" cy="22" r="9" fill="#0f172a"/><text x="22" y="25.5" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">1</text>
              <circle cx="68" cy="22" r="9" fill="#dc2626"/><text x="68" y="25.5" text-anchor="middle" fill="#fff" font-size="10" font-weight="800">2</text>
            </svg>
          </div>
          <p class="bg-demo-caption">Không thể vẽ xuyên qua vách đen đậm, hãy đi vòng xuống ô bên dưới</p>
        </div>

        <div class="bg-demo-card">
          <span class="bg-demo-badge is-tip">Kéo lùi để sửa nhanh</span>
          <div class="bg-demo-stage">
            <svg width="96" height="96" viewBox="0 0 90 90">
              <rect x="2" y="2" width="86" height="86" rx="12" fill="#ffffff" stroke="#64748b" stroke-width="2"/>
              <path d="M18 68 V22 H68" fill="none" stroke="#10b981" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M64 38 L40 38" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round"/>
              <polyline points="46,33 39,38 46,43" fill="none" stroke="#f59e0b" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <p class="bg-demo-caption">Kéo hoặc chạm ngược về bất kỳ ô nào trên đường đã vẽ để thu lại</p>
        </div>
      </div>
    `;
  }

  function buildArcadeGuideDemosHtml(gameKey) {
    if (gameKey === "merge") {
      return `
        <div class="bg-demo-cards-grid">
          <div class="bg-demo-card is-valid">
            <span class="bg-demo-badge is-ok">✓ Ghép ô cùng số</span>
            <div class="bg-demo-stage" style="gap:6px;">
              <span class="arc-demo-tile" data-v="16">16</span>
              <span style="font-weight:900;color:#d97706;">+</span>
              <span class="arc-demo-tile" data-v="16">16</span>
              <span style="font-weight:900;color:#059669;">→</span>
              <span class="arc-demo-tile" data-v="32">32</span>
            </div>
            <p class="bg-demo-caption">Hai ô cùng giá trị trượt chạm nhau sẽ nhập thành ô nhân đôi số điểm</p>
          </div>

          <div class="bg-demo-card is-invalid">
            <span class="bg-demo-badge is-err">✕ Khác số bị chặn</span>
            <div class="bg-demo-stage" style="gap:6px;">
              <span class="arc-demo-tile" data-v="8">8</span>
              <span class="arc-demo-tile" data-v="32">32</span>
              <span class="arc-demo-tile" data-v="64">64</span>
            </div>
            <p class="bg-demo-caption">Các ô khác giá trị chỉ dồn sát nhau, hãy xếp thứ tự tăng dần theo góc</p>
          </div>

          <div class="bg-demo-card">
            <span class="bg-demo-badge is-tip">Tuỳ chỉnh độ khó</span>
            <div class="bg-demo-stage" style="flex-direction:column;gap:6px;">
              <div style="display:flex;gap:5px;">
                <span class="arc-demo-pill is-hard">3×3 Siêu khó</span>
                <span class="arc-demo-pill is-std">4×4 Cổ điển</span>
              </div>
              <span class="arc-demo-pill is-easy">5×5 đến 8×8 Mở rộng</span>
            </div>
            <p class="bg-demo-caption">Mỗi cỡ bàn lưu kỷ lục riêng biệt để bạn tự do chinh phục không giới hạn</p>
          </div>
        </div>
      `;
    }

    return `
      <div class="bg-demo-cards-grid">
        <div class="bg-demo-card is-valid">
          <span class="bg-demo-badge is-ok">✓ Lấp kín hàng hoặc cột</span>
          <div class="bg-demo-stage">
            <div class="arc-demo-grid4">
              <i class="c1"></i><i class="c1"></i><i class="c3"></i><i class="c3"></i>
              <i class="c2 is-glow"></i><i class="c4 is-glow"></i><i class="c4 is-glow"></i><i class="c5 is-glow"></i>
              <i></i><i class="c2"></i><i></i><i class="c5"></i>
            </div>
          </div>
          <p class="bg-demo-caption">Lấp đầy trọn một hàng ngang hoặc cột dọc để phá gạch và ghi điểm</p>
        </div>

        <div class="bg-demo-card is-invalid">
          <span class="bg-demo-badge is-err">✕ Khối cố định hướng</span>
          <div class="bg-demo-stage" style="gap:10px;">
            <div class="arc-demo-lpiece">
              <i class="c1"></i><i></i>
              <i class="c1"></i><i></i>
              <i class="c1"></i><i class="c1"></i>
            </div>
          </div>
          <p class="bg-demo-caption">Các khối gạch giữ nguyên hình dáng ban đầu nên hãy luôn chừa khoảng trống</p>
        </div>

        <div class="bg-demo-card">
          <span class="bg-demo-badge is-tip">Phá đúp và chuỗi combo</span>
          <div class="bg-demo-stage" style="flex-direction:column;gap:6px;">
            <span class="arc-demo-combo-tag">Combo ×3</span>
            <span style="font:800 13px/1 var(--unbounded,sans-serif);color:#4f46e5;">+90 điểm thưởng</span>
          </div>
          <p class="bg-demo-caption">Xoá nhiều hàng cùng lúc hoặc xoá liên tiếp qua các lượt để bùng nổ điểm số</p>
        </div>
      </div>
    `;
  }

  // ---------- MODAL VIEWS ----------
  function renderModal() {
    const titleEl = document.getElementById("bgModalHeaderTitle");
    const leftEl = document.getElementById("bgModalHeaderLeft");
    const rightEl = document.getElementById("bgModalHeaderRight");
    const bodyEl = document.getElementById("bgModalBody");
    if (!bodyEl) return;
    if (bodyEl.dataset.view !== state.modalView) bodyEl.scrollTop = 0;
    bodyEl.dataset.view = state.modalView;

    const meta = GAME_META[state.selectedGame] || GAME_META.sudoku;

    if (state.modalView === "hub") {
      if (titleEl) titleEl.textContent = "Trò chơi luyện não";
      if (leftEl) leftEl.innerHTML = `<span class="bg-modal-brand-badge"><img src="/public/assets/logo.webp?v=4" alt="RE:SEARCH"><img src="/public/assets/logodark.webp?v=4" alt="RE:SEARCH"></span>`;
      if (rightEl) {
        rightEl.innerHTML = `${sfxEngine.buttonHtml()}<button type="button" class="bg-icon-btn" onclick="document.getElementById('brainGamesModal').close()" aria-label="Đóng">✕</button>`;
      }
      renderModalHubView(bodyEl, meta);
      return;
    }

    if (state.modalView === "guide") {
      if (titleEl) titleEl.textContent = `Hướng dẫn ${meta.name}`;
      if (leftEl) leftEl.innerHTML = `<button type="button" class="bg-pill-btn" onclick="rsBrainCloseGuide()">← Quay lại</button>`;
      if (rightEl) rightEl.innerHTML = `${sfxEngine.buttonHtml()}<button type="button" class="bg-icon-btn" onclick="document.getElementById('brainGamesModal').close()" aria-label="Đóng">✕</button>`;
      renderModalGuideView(bodyEl, meta);
      return;
    }

    if (state.modalView === "victory") {
      if (titleEl) titleEl.textContent = meta.name;
      if (leftEl) leftEl.innerHTML = `<button type="button" class="bg-pill-btn" onclick="rsBrainBackToHub()">← Chọn trò</button>`;
      if (rightEl) rightEl.innerHTML = `${sfxEngine.buttonHtml()}<button type="button" class="bg-icon-btn" onclick="document.getElementById('brainGamesModal').close()" aria-label="Đóng">✕</button>`;
      renderModalVictoryView(bodyEl, meta);
      return;
    }

    if (titleEl) titleEl.textContent = meta.name;
    if (leftEl) leftEl.innerHTML = `<button type="button" class="bg-pill-btn" onclick="rsBrainBackToHub()">← Chọn trò</button>`;
    if (rightEl) {
      rightEl.innerHTML = `
        ${sfxEngine.buttonHtml()}
        <button type="button" class="bg-icon-btn" onclick="rsBrainOpenGuide('play')" title="Hướng dẫn" aria-label="Hướng dẫn">?</button>
        <button type="button" class="bg-pill-btn" onclick="rsBrainResetCurrent()">Đặt lại</button>
        <button type="button" class="bg-icon-btn" onclick="document.getElementById('brainGamesModal').close()" aria-label="Đóng">✕</button>
      `;
    }
    renderModalPlayView(bodyEl, meta);
  }

  function renderModalHubView(bodyEl, meta) {
    const todayKey = getTodayKeyFallback();
    let kickersHtml = "";
    let statsChipsHtml = "";
    let ctaLabel = "Chơi ngay";

    if (meta.isArcade) {
      const arc = getArcadeSummary(meta.key);
      const bestTxt = arc.best > 0 ? `Kỷ lục ${formatArcadeScore(arc.best)} điểm` : `Cỡ bàn ${meta.subTag}`;
      kickersHtml = `<span class="bg-hub-kicker-pill">Không giới hạn</span>`;
      statsChipsHtml = `<span class="bg-hub-stat-chip">${escapeHtml(bestTxt)}</span>`;
      ctaLabel = arc.activeScore > 0 ? "Tiếp tục ván" : "Chơi ngay";
    } else {
      const spec = getDailyGameSeedAndDifficulty(todayKey, meta.key);
      const gStat = state.server?.games?.[meta.key] || {};
      const solved = Boolean(gStat.solvedToday);
      const savedSec = state.sessions[meta.key]?.elapsedSeconds || readSavedSessionDraft(todayKey, meta.key)?.elapsedSeconds || 0;

      const todayTxt = solved
        ? `Đã hoàn thành (${formatDuration(gStat.todaySeconds || 0)})`
        : savedSec > 0
          ? `Đang giải dở (${formatDuration(savedSec)})`
          : "";

      ctaLabel = solved
        ? "Xem thành tích"
        : savedSec > 0
          ? "Tiếp tục giải"
          : "Chơi ngay";

      kickersHtml = `<span class="bg-hub-kicker-pill">Độ khó: ${escapeHtml(spec.diffLabel)}</span>`;
      statsChipsHtml = `<span class="bg-hub-stat-chip">${todayTxt ? escapeHtml(todayTxt) : rewardBadge + " mỗi ngày"}</span>`;
    }

    bodyEl.innerHTML = `
      <div class="bg-hub-hero-frame ${meta.themeClass}">
        <div class="bg-hub-hero-backdrop"></div>
        <div class="bg-hub-hero-wave"></div>
        ${SPARKLES_SVG}
        <div class="bg-hub-hero-content">
          <div class="bg-hub-kicker-row">
            ${kickersHtml}
          </div>
          <h3 class="bg-hub-game-title">${escapeHtml(meta.name)}</h3>
          <div class="bg-hub-stats-chips">
            ${statsChipsHtml}
          </div>
        </div>
        <div class="bg-hub-hero-actions">
          <button type="button" class="bg-hero-play-btn" onclick="rsBrainStartGame('${meta.key}')">
            <span>${escapeHtml(ctaLabel)}</span>
          </button>
          ${meta.isArcade ? `<button type="button" class="bg-hero-guide-btn" onclick="rsOpenGamesStudio('${meta.key}')"><span>Đấu trường</span></button>` : ""}
          <button type="button" class="bg-hero-guide-btn" onclick="rsBrainOpenGuide('hub')">
            <span>Hướng dẫn</span>
          </button>
        </div>
        <div class="bg-hub-hero-art">${renderGameArt25D(meta.key, `modal_hero_${meta.key}`, todayKey)}</div>
      </div>

      <div class="bg-hub-6buttons-grid" role="group" aria-label="Chọn trò chơi luyện não">
        ${renderSix25DCardsHtml("modal", meta.key, "modal")}
      </div>
    `;
  }

  // Short illustrated examples, independent of the daily puzzle and timer.
  const guideSteps = {
    sudoku: ["Tìm ô trống trong khối 2 × 3.", "Đã có 1, 2, 3, 4 và 6. Khối này còn thiếu số nào?", "Điền 5 vào ô trống, rồi kiểm tra hàng và cột."],
    tango: ["Hai ô cạnh dấu = phải có cùng màu xu.", "Đặt xu đỏ cạnh xu đỏ. Dấu × kế tiếp yêu cầu đổi màu.", "Đặt xu vàng để hàng này có đúng ba xu mỗi màu."],
    queens: ["Mỗi vùng màu cần một linh thú. Bắt đầu từ vùng tím.", "Loại các ô cùng hàng, cùng cột và chạm góc với bé đầu tiên.", "Bốn bé ở bốn vùng, khác hàng, khác cột và không chạm nhau."],
    lines: ["Bắt đầu ở mốc 1. Chỉ đi ngang hoặc dọc.", "Đi qua mốc 2, tránh vách đen và các ô đã đi.", "Đi kín các ô rồi dừng ở mốc cuối cùng."],
    merge: ["Vuốt hoặc dùng phím hướng để trượt mọi ô số về cùng một phía.", "Hai ô có cùng con số chạm nhau sẽ hợp nhất và nhân đôi giá trị.", "Tiếp tục ghép luỹ thừa lên 2048 hoặc chinh phục kỷ lục điểm không giới hạn."],
    blocks: ["Kéo khối gạch từ khay dưới thả vào vùng ô trống vừa khít trên bàn.", "Khi một hàng ngang hoặc cột dọc được lấp đầy, toàn bộ hàng đó sẽ nổ tung.", "Xoá nhiều hàng cùng lúc hoặc xoá liên tiếp để kích hoạt chuỗi điểm combo."]
  };

  function guideBoard(key, step, day) {
    let columns, cells;
    if (key === "merge") {
      columns = 3;
      const states = [
        [2, 0, 2, 0, 4, 0, 0, 0, 0],
        [0, 0, 4, 0, 0, 4, 0, 2, 0],
        [0, 0, 0, 0, 2, 8, 0, 0, 2]
      ];
      const hi = step === 1 ? 2 : step === 2 ? 5 : -1;
      cells = states[step].map((v, i) =>
        `<span class="${i === hi ? "lit" : ""}" style="${v && i !== hi ? "background:#fef3c7;color:#92400e" : ""}">${v || ""}</span>`
      );
    } else if (key === "blocks") {
      columns = 4;
      const states = [
        [1, 1, 0, 2, 0, 0, 0, 2, 3, 0, 0, 0, 3, 3, 0, 0],
        [1, 1, 4, 2, 4, 4, 4, 2, 3, 0, 0, 0, 3, 3, 0, 0],
        [1, 1, 4, 2, 0, 0, 0, 0, 3, 0, 5, 0, 3, 3, 5, 0]
      ];
      const pal = ["", "#fb7185", "#fbbf24", "#a78bfa", "#38bdf8", "#34d399"];
      cells = states[step].map((v, i) => {
        const isRowClear = step === 1 && i >= 4 && i < 8;
        return `<span style="background:${v ? pal[v] : "#1e1b4b"};color:#fff;${isRowClear ? "box-shadow:inset 0 0 0 2.5px #fff;filter:brightness(1.15)" : ""}">${isRowClear ? "✦" : ""}</span>`;
      });
    } else if (key === "queens") {
      columns = 4;
      const colors = ["#d8b4fe","#fdba74","#93c5fd","#86efac"];
      const pet = getDailyGameSeedAndDifficulty(day,key).petSprite;
      cells = [..."0001111122332233"].map((color,i)=>{
        const placed = i===1 || (step===2 && [7,8,14].includes(i));
        const crossed = step===2 || (step===1 && [0,2,3,4,5,6,9,13].includes(i));
        return `<span style="background:${colors[color]}">${placed ? `<img alt="Linh thú" src="${pet}">` : crossed ? "×" : ""}</span>`;
      });
    } else if (key==="lines") {
      columns = 3;
      const path=[0,1,2,5,4,3,6,7,8];
      cells = Array.from({length:9},(_,i)=>{
        const n=path.indexOf(i);
        const active=n<=[0,4,8][step];
        const label=({0:"1",4:"2",8:"3"})[i] || (active ? "→→↓←←↓→→"[n] : "");
        return `<span class="${active?"lit":""}" style="${i<2?"border-bottom:4px solid #182b3e":""}">${label}</span>`;
      });
    } else if (key==="tango") {
      columns=6;
      cells=[1,2,step>0?2:0,step>1?1:0,2,1].map((v,i)=>
        `<span>${v?`<img alt="${v===1?"Xu vàng":"Xu đỏ"}" src="${v===1?GOLD_COIN_SRC:RED_COIN_SRC}">`:"?"}${i===1||i===2?`<b>${i===1?"=":"×"}</b>`:""}</span>`);
    } else {
      columns=3;
      cells=[1,2,3,4,step===2?5:"?",6].map((v,i)=>`<span class="${i===4 && step?"lit":""}">${v}</span>`);
    }
    return `<div class="bg-example" style="--cols:${columns}">${cells.join("")}</div>`;
  }

  function renderModalGuideView(bodyEl, meta) {
    const todayKey = getTodayKeyFallback();
    const solved = !meta.isArcade && Boolean(state.server?.games?.[meta.key]?.solvedToday);
    const demosHtml = meta.isArcade
      ? buildArcadeGuideDemosHtml(meta.key)
      : buildVisualGuideDemosHtml(meta.key, todayKey);
    bodyEl.innerHTML = `
      <div class="bg-visual-guide-wrap">
        <section class="bg-walk">
          <div class="bg-walk-board"></div>
          <div><strong></strong><p aria-live="polite"></p>
            <button type="button" class="bg-pill-btn">Bước trước</button>
            <button type="button" class="bg-pill-btn">Bước tiếp</button>
          </div>
        </section>
        ${demosHtml}
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="bg-bento-open-btn" onclick="rsBrainCloseGuideAndPlay()">
            <span>${solved ? "Xem thành tích hôm nay" : "Vào bàn chơi"}</span>
          </button>
        </div>
      </div>
    `;
    const walk=bodyEl.querySelector(".bg-walk");
    const [prev,next]=walk.querySelectorAll("button");
    function draw(step) {
      walk.querySelector(".bg-walk-board").innerHTML=guideBoard(meta.key,step,todayKey);
      walk.querySelector("strong").textContent="Bước "+(step+1)+" / 3";
      walk.querySelector("p").textContent=guideSteps[meta.key][step];
      prev.disabled=step===0;
      prev.onclick=()=>draw(step-1);
      next.textContent=step===2?"Xem lại":"Bước tiếp";
      next.onclick=()=>draw((step+1)%3);
    }
    draw(0);
  }

  function renderModalVictoryView(bodyEl, meta) {
    const gStat = state.server?.games?.[meta.key] || {};
    const issue = getPuzzleIssueNumber();
    const solveSec = gStat.todaySeconds ?? state.sessions[meta.key]?.elapsedSeconds ?? 1;
    const rw = state.lastRewardByGame[meta.key];
    const rpText = (rw && rw.rpAwarded > 0)
      ? `Đã cộng +${rw.rpAwarded} RP vàng vào tài khoản`
      : "Đã hoàn thành lượt chơi hôm nay";

    bodyEl.innerHTML = `
      <div class="bg-victory-card ${meta.themeClass}">
        <span class="bg-hub-kicker-pill">${escapeHtml(meta.name)} #${issue}</span>
        <div class="bg-victory-time">${formatDuration(solveSec)}</div>
        <div class="bg-victory-rp-pill">
          <img src="${GOLD_COIN_SRC}" alt="" />
          <span>${escapeHtml(rpText)}</span>
        </div>

        <div class="bg-victory-stats-box">
          <div class="bg-vstat">
            <strong>${Number(gStat.plays || 1)}</strong>
            <span>Lượt giải</span>
          </div>
          <div class="bg-vstat">
            <strong>100%</strong>
            <span>Hoàn thành</span>
          </div>
          <div class="bg-vstat">
            <strong>${formatDuration(gStat.bestSeconds ?? solveSec)}</strong>
            <span>Kỷ lục</span>
          </div>
          <div class="bg-vstat">
            <strong>${Number(gStat.currentStreak || 1)}</strong>
            <span>Chuỗi ngày</span>
          </div>
        </div>

        <div class="bg-victory-actions">
          <button type="button" class="bg-vbtn" onclick="rsBrainCopyVictoryScore()">Sao chép kết quả</button>
          <button type="button" class="bg-vbtn is-solid" onclick="rsBrainBackToHub()">Đổi trò chơi</button>
        </div>
      </div>
    `;
  }

  // ---------- MỞ HOẶC TIẾP TỤC PHIÊN CHƠI HẰNG NGÀY (GIỮ NGUYÊN ĐỒNG HỒ) ----------
  function openOrResumeDailyGame(gameKey) {
    syncOwner();
    if (!state.server?.authenticated) {
      window.toast?.("Vui lòng tải lại trò chơi khi đã đăng nhập.");
      return;
    }
    if (state.submitting) return;
    state.selectedGame = GAME_META[gameKey] ? gameKey : "sudoku";
    const gStat = state.server?.games?.[state.selectedGame];

    // Giới hạn đúng 1 lượt/ngày/trò, không chơi luyện tập
    if (gStat?.solvedToday) {
      stopTimer();
      state.modalView = "victory";
      renderModal();
      return;
    }

    ensureDailySessionForGame(state.selectedGame);
    clearActiveHint();
    state.hintCycle = 0;
    state.modalView = "play";
    startTimer();
    renderModal();
  }

  async function submitSolution(finishedAt) {
    if (state.submitting || state.modalView !== "play") return;
    const gameKey = state.selectedGame;
    const sess = getActiveSession();
    const p = sess.puzzle;
    stopTimer();
    const answer = p.grid || p.path || p.marks.flatMap((v,i)=>v===2 ? [i%p.size] : []);
    state.submitting = true;
    const body = document.getElementById("bgModalBody");
    state.modalView = "saving";
    document.getElementById("bgModalHeaderRight").replaceChildren();
    body.textContent = "Đang lưu kết quả…";
    try {
      const res = await window.requestAPI("/api/brain-games/complete", {
        method:"POST", body:JSON.stringify({gameKey, answer, dayKey:state.sessionsDayKey,
          solveSeconds:Math.max(1,finishedAt), hintsUsed:sess.hintsUsed})
      });
      if (!res?.ok) throw Error();
      if (state.sessions[gameKey] !== sess) return;
      state.fetchId++;
      state.server = res;
      state.lastRewardByGame[gameKey] = {rpAwarded:res.rpAwarded};
      clearSavedSessionDraft(state.sessionsDayKey, gameKey);
      renderHandbookBentoCard();
      if (state.modalView === "saving") {
        state.modalView = "victory";
        renderModal();
      }
      if (res.rpAwarded) window.loadHandbookState?.(true);
    } catch {
      if (state.modalView === "saving") {
        state.modalView = "play";
        body.innerHTML = '<p>Chưa lưu được kết quả.</p><button class="bg-bento-open-btn">Thử lại</button>';
        body.querySelector("button").onclick = () => submitSolution(finishedAt);
      }
    } finally {
      state.submitting = false;
    }
  }

  function renderModalPlayView(bodyEl, meta) {
    const sess = getActiveSession();
    const p = sess.puzzle;
    const issue = getPuzzleIssueNumber();
    const sizeInfo = meta.key === "queens" || meta.key === "lines" ? ` (${p.size}×${p.size})` : "";
    const curHint = state.activeHint?.gameKey === meta.key ? state.activeHint : null;
    const hintBanner = curHint
      ? `<div class="bg-hint-banner" role="status" aria-live="polite">
          ${curHint.tag ? `<span class="bg-hint-tag">${escapeHtml(curHint.tag)}</span>` : ""}
          <p class="bg-hint-text">${escapeHtml(curHint.message)}</p>
        </div>`
      : state.hintMessage
        ? `<div class="bg-hint-banner" role="status">${escapeHtml(state.hintMessage)}</div>`
        : "";

    let boardHtml = "";
    let extraControlsHtml = "";

    if (meta.key === "sudoku") {
      boardHtml = buildSudokuBoardHtml(p);
      extraControlsHtml = buildSudokuKeypadHtml(p);
    } else if (meta.key === "tango") {
      boardHtml = buildTangoBoardHtml(p);
    } else if (meta.key === "queens") {
      const regions=new Set(p.marks.flatMap((m,i)=>m===2?[p.regions[i]]:[]));
      boardHtml = `<div class="bg-region-list" aria-label="Đã đặt ${regions.size} trên ${p.size} linh thú">
        ${Array.from({length:p.size},(_,i)=>`<span style="background:${QUEENS_PALETTE[i]}"><img class="${regions.has(i)?"":"missing"}" src="${regionPets[i]}" alt=""></span>`).join("")}
        <b>${regions.size}/${p.size}</b></div>` + buildQueensBoardHtml(p);
      extraControlsHtml = `
        <label class="bg-queens-opt-row">
          <input type="checkbox" ${p.autoMarkX ? "checked" : ""} onchange="rsBrainToggleQueensAutoX(this.checked)" />
          <span>Tự đánh dấu × quanh linh thú</span><i></i>
        </label>
      `;
    } else if (meta.key === "lines") {
      boardHtml = buildLinesBoardHtml(p);
    }

    bodyEl.innerHTML = `
      <div class="bg-play-topbar">
        <div class="bg-timer-pill">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          <span id="bgLiveTimerText">${formatDuration(sess.elapsedSeconds)}</span>
        </div>
        <div class="bg-play-badges">
          <span class="bg-diff-tag">Độ khó: ${escapeHtml(p.diffLabel)}${escapeHtml(sizeInfo)}</span>
          <span class="bg-mode-tag">Kỳ #${issue}</span>
        </div>
      </div>

      <div class="bg-board-stage">
        ${boardHtml}
        ${hintBanner}
        <div class="bg-controls-row">
          <button type="button" class="bg-ctrl-btn" onclick="rsBrainUndo()" ${sess.undoStack.length === 0 ? "disabled" : ""}>Hoàn tác</button>
          <button type="button" class="bg-ctrl-btn" data-hint disabled onclick="rsBrainHint()">Gợi ý</button>
        </div>
        ${extraControlsHtml}
      </div>
    `;

    state.lastAnimatedCell = null;
    scheduleFeedback();
    if (meta.key === "queens") bindQueensPointerDrag();
    if (meta.key === "lines") bindLinesPointerDrag();
  }

  // ---------- RENDER & LOGIC CHI TIẾT TỪNG TRÒ ----------

  // [1] Ô SỐ LOGIC
  function getSudokuConflicts(grid) {
    const bad = new Set();
    for (let i = 0; i < 36; i++) {
      const v = grid[i];
      if (!v) continue;
      const r = Math.floor(i / 6), c = i % 6, b = sudokuBoxIdx(r, c);
      for (let j = i + 1; j < 36; j++) {
        if (grid[j] !== v) continue;
        const r2 = Math.floor(j / 6), c2 = j % 6, b2 = sudokuBoxIdx(r2, c2);
        if (r === r2 || c === c2 || b === b2) {
          bad.add(i);
          bad.add(j);
        }
      }
    }
    return bad;
  }

  function getHintHighlightSets(gameKey) {
    const h = state.activeHint;
    if (!h || h.gameKey !== gameKey) {
      return { focus: new Set(), evidence: new Set(), focusClue: null };
    }
    return {
      focus: new Set(h.focusCells || []),
      evidence: new Set(h.evidenceCells || []),
      focusClue: h.focusClue || null
    };
  }

  function buildSudokuBoardHtml(p) {
    const conflicts = getSudokuConflicts(p.grid);
    const { focus, evidence } = getHintHighlightSets("sudoku");
    const sel = p.selectedIdx;
    const selR = sel >= 0 ? Math.floor(sel / 6) : -1;
    const selC = sel >= 0 ? sel % 6 : -1;
    const selB = sel >= 0 ? sudokuBoxIdx(selR, selC) : -1;
    const selVal = sel >= 0 ? p.grid[sel] : 0;

    let cellsHtml = "";
    for (let idx = 0; idx < 36; idx++) {
      const r = Math.floor(idx / 6), c = idx % 6, b = sudokuBoxIdx(r, c);
      const isGiven = p.givens[idx] !== 0;
      const val = p.grid[idx];
      const cls = ["bg-sudoku-cell"];
      if (isGiven) cls.push("is-given");
      if (idx === sel) cls.push("is-selected");
      else if (r === selR || c === selC || b === selB) cls.push("is-peer");
      if (val && selVal && val === selVal && idx !== sel) cls.push("is-same-val");
      if (conflicts.has(idx)) cls.push("is-conflict");
      if (evidence.has(idx) && !focus.has(idx)) cls.push("is-hint-evidence");
      if (focus.has(idx)) cls.push("is-hint-focus");

      let inner = "";
      if (val) {
        inner = String(val);
      } else if (p.notes[idx]) {
        let nHtml = "";
        for (let d = 1; d <= 6; d++) {
          nHtml += `<span>${(p.notes[idx] & (1 << d)) ? d : ""}</span>`;
        }
        inner = `<div class="bg-sudoku-notes">${nHtml}</div>`;
      }

      cellsHtml += `<button type="button" class="${cls.join(" ")}" data-row="${r}" data-col="${c}" onclick="rsBrainSudokuSelect(${idx})">${inner}</button>`;
    }
    return `<div class="bg-sudoku-board" role="grid" aria-label="Bảng Mini Sudoku - Con số độc nhất 6x6">${cellsHtml}</div>`;
  }

  function buildSudokuKeypadHtml(p) {
    return `
      <div class="bg-sudoku-keypad">
        ${[1, 2, 3].map(n => `<button type="button" class="bg-keypad-btn" onclick="rsBrainSudokuDigit(${n})">${n}</button>`).join("")}
        <button type="button" class="bg-keypad-btn is-action ${p.notesMode ? "is-active" : ""}"
          style="${p.notesMode ? "background:#d1fae5;color:#065f46;border-color:#10b981;" : ""}"
          onclick="rsBrainSudokuToggleNotes()">Ghi chú</button>
        ${[4, 5, 6].map(n => `<button type="button" class="bg-keypad-btn" onclick="rsBrainSudokuDigit(${n})">${n}</button>`).join("")}
        <button type="button" class="bg-keypad-btn is-action" onclick="rsBrainSudokuErase()">Xoá</button>
      </div>
    `;
  }

  function checkSudokuSolved(p) {
    if (p.grid.some(v => v === 0)) return false;
    return getSudokuConflicts(p.grid).size === 0;
  }

  // [2] CÂN BẰNG XU (Xu vàng=1, Xu đỏ=2)
  function getTangoValidation(p) {
    const badCells = new Set();
    const badH = new Set();
    const badV = new Set();
    const g = p.grid;

    for (let r = 0; r < 6; r++) {
      let c1 = 0, c2 = 0;
      for (let c = 0; c < 6; c++) {
        const v = g[r * 6 + c];
        if (v === 1) c1++; else if (v === 2) c2++;
        if (c <= 3 && v && v === g[r * 6 + c + 1] && v === g[r * 6 + c + 2]) {
          badCells.add(r * 6 + c); badCells.add(r * 6 + c + 1); badCells.add(r * 6 + c + 2);
        }
      }
      if (c1 > 3 || c2 > 3) {
        const overVal = c1 > 3 ? 1 : 2;
        for (let c = 0; c < 6; c++) if (g[r * 6 + c] === overVal) badCells.add(r * 6 + c);
      }
    }
    for (let c = 0; c < 6; c++) {
      let c1 = 0, c2 = 0;
      for (let r = 0; r < 6; r++) {
        const v = g[r * 6 + c];
        if (v === 1) c1++; else if (v === 2) c2++;
        if (r <= 3 && v && v === g[(r + 1) * 6 + c] && v === g[(r + 2) * 6 + c]) {
          badCells.add(r * 6 + c); badCells.add((r + 1) * 6 + c); badCells.add((r + 2) * 6 + c);
        }
      }
      if (c1 > 3 || c2 > 3) {
        const overVal = c1 > 3 ? 1 : 2;
        for (let r = 0; r < 6; r++) if (g[r * 6 + c] === overVal) badCells.add(r * 6 + c);
      }
    }

    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 5; c++) {
        const sign = p.hClues[r * 5 + c];
        if (!sign) continue;
        const a = r * 6 + c, b = r * 6 + c + 1;
        if (g[a] && g[b] && ((sign === "=" && g[a] !== g[b]) || (sign === "x" && g[a] === g[b]))) {
          badH.add(r * 5 + c); badCells.add(a); badCells.add(b);
        }
      }
    }
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const sign = p.vClues[r * 6 + c];
        if (!sign) continue;
        const a = r * 6 + c, b = (r + 1) * 6 + c;
        if (g[a] && g[b] && ((sign === "=" && g[a] !== g[b]) || (sign === "x" && g[a] === g[b]))) {
          badV.add(r * 6 + c); badCells.add(a); badCells.add(b);
        }
      }
    }

    return { badCells, badH, badV };
  }

  function buildTangoBoardHtml(p) {
    const { badCells, badH, badV } = getTangoValidation(p);
    const { focus, evidence, focusClue } = getHintHighlightSets("tango");
    let cells = "";
    for (let idx = 0; idx < 36; idx++) {
      const r = Math.floor(idx / 6), c = idx % 6;
      const isGiven = p.givens[idx] !== 0;
      const v = p.grid[idx];
      const cls = ["bg-tango-cell"];
      if (isGiven) cls.push("is-given");
      if (badCells.has(idx)) cls.push("is-conflict");
      if (evidence.has(idx) && !focus.has(idx)) cls.push("is-hint-evidence");
      if (focus.has(idx)) cls.push("is-hint-focus");
      const isPop = state.lastAnimatedCell?.gameKey === "tango" && state.lastAnimatedCell.idx === idx;
      const token = v === 1
        ? `<span class="bg-tango-token${isPop ? " is-pop" : ""}"><img src="${GOLD_COIN_SRC}" alt="Xu vàng"/></span>`
        : v === 2
          ? `<span class="bg-tango-token${isPop ? " is-pop" : ""}"><img src="${RED_COIN_SRC}" alt="Xu đỏ"/></span>`
          : "";
      cells += `<button type="button" class="${cls.join(" ")}" data-row="${r}" data-col="${c}" onclick="rsBrainTangoTap(${idx})">${token}</button>`;
    }

    let cluesHtml = "";
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 5; c++) {
        const sign = p.hClues[r * 5 + c];
        if (!sign) continue;
        const clueId = `h:${r * 5 + c}`;
        cluesHtml += `<span class="bg-tango-clue ${badH.has(r * 5 + c) ? "is-bad" : ""} ${focusClue === clueId ? "is-hint-clue" : ""}" style="left:${((c + 1) / 6) * 100}%;top:${((r + 0.5) / 6) * 100}%;">${sign === "x" ? "×" : "="}</span>`;
      }
    }
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const sign = p.vClues[r * 6 + c];
        if (!sign) continue;
        const clueId = `v:${r * 6 + c}`;
        cluesHtml += `<span class="bg-tango-clue ${badV.has(r * 6 + c) ? "is-bad" : ""} ${focusClue === clueId ? "is-hint-clue" : ""}" style="left:${((c + 0.5) / 6) * 100}%;top:${((r + 1) / 6) * 100}%;">${sign === "x" ? "×" : "="}</span>`;
      }
    }

    return `
      <div class="bg-tango-wrap">
        <div class="bg-tango-board" role="grid" aria-label="Bảng Cân bằng xu 6x6">${cells}</div>
        ${cluesHtml}
      </div>
    `;
  }

  function checkTangoSolved(p) {
    if (p.grid.some(v => v === 0)) return false;
    const { badCells, badH, badV } = getTangoValidation(p);
    return badCells.size === 0 && badH.size === 0 && badV.size === 0;
  }

  // [3] VÙNG LINH THÚ (6×6 -> 10×10)
  function getQueensValidation(p) {
    const N = p.size;
    const pets = [];
    for (let i = 0; i < N * N; i++) {
      if (p.marks[i] === 2) pets.push([Math.floor(i / N), i % N, p.regions[i], i]);
    }
    const badPets = new Set();
    const badLinesCells = new Set();

    for (let a = 0; a < pets.length; a++) {
      for (let b = a + 1; b < pets.length; b++) {
        const [r1, c1, reg1, idx1] = pets[a];
        const [r2, c2, reg2, idx2] = pets[b];
        if (r1 === r2) {
          badPets.add(idx1); badPets.add(idx2);
          for (let c = 0; c < N; c++) badLinesCells.add(r1 * N + c);
        }
        if (c1 === c2) {
          badPets.add(idx1); badPets.add(idx2);
          for (let r = 0; r < N; r++) badLinesCells.add(r * N + c1);
        }
        if (reg1 === reg2) {
          badPets.add(idx1); badPets.add(idx2);
          for (let i = 0; i < N * N; i++) if (p.regions[i] === reg1) badLinesCells.add(i);
        }
        if (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1) {
          badPets.add(idx1); badPets.add(idx2);
          badLinesCells.add(idx1); badLinesCells.add(idx2);
        }
      }
    }
    return { petsCount: pets.length, badPets, badLinesCells };
  }

  function buildQueensBoardHtml(p) {
    const N = p.size;
    const { badPets, badLinesCells } = getQueensValidation(p);
    const { focus, evidence } = getHintHighlightSets("queens");

    let cells = "";
    for (let idx = 0; idx < N * N; idx++) {
      const r = Math.floor(idx / N), c = idx % N;
      const reg = p.regions[idx];
      const bg = QUEENS_PALETTE[reg % QUEENS_PALETTE.length];
      const bRight = c === N - 1 ? "0" : (p.regions[idx + 1] !== reg ? "2.5px solid #0f172a" : "1px solid rgba(15,23,42,0.18)");
      const bBottom = r === N - 1 ? "0" : (p.regions[idx + N] !== reg ? "2.5px solid #0f172a" : "1px solid rgba(15,23,42,0.18)");
      const mark = p.marks[idx];
      const isPop = state.lastAnimatedCell?.gameKey === "queens" && state.lastAnimatedCell.idx === idx;
      const inner = mark === 1
        ? `<span class="bg-queens-x">×</span>`
        : mark === 2
          ? `<img class="bg-queens-pet ${badPets.has(idx) ? "is-bad" : ""}${isPop ? " is-pop" : ""}" src="${escapeHtml(regionPets[reg])}" alt="Linh thú"/>`
          : "";
      const cls = ["bg-queens-cell"];
      if (badLinesCells.has(idx)) cls.push("is-conflict");
      if (evidence.has(idx) && !focus.has(idx)) cls.push("is-hint-evidence");
      if (focus.has(idx)) cls.push("is-hint-focus");
      cells += `<button type="button" class="${cls.join(" ")}" data-qidx="${idx}" style="background:${bg};border-right:${bRight};border-bottom:${bBottom};">${inner}</button>`;
    }

    return `<div class="bg-queens-board" id="bgQueensBoard" style="grid-template-columns:repeat(${N},1fr);grid-template-rows:repeat(${N},1fr);" role="grid" aria-label="Bảng Sắp xếp linh thú">${cells}</div>`;
  }

  function applyQueensTap(idx) {
    const sess = getActiveSession();
    const p = sess.puzzle;
    const N = p.size;
    const prevMarks = p.marks.slice();
    const next = (p.marks[idx] + 1) % 3;
    p.marks[idx] = next;

    if (next === 2 && p.autoMarkX) {
      const r = Math.floor(idx / N), c = idx % N, reg = p.regions[idx];
      for (let i = 0; i < N * N; i++) {
        if (i === idx || p.marks[i] !== 0) continue;
        const rr = Math.floor(i / N), cc = i % N;
        if (rr === r || cc === c || p.regions[i] === reg || (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1)) {
          p.marks[i] = 1;
        }
      }
    }

    sess.undoStack.push(prevMarks);
    state.lastAnimatedCell = next === 2 ? { gameKey: "queens", idx } : null;
    clearActiveHint();
    saveSessionsToStorage();
    renderModal();
  }

  function bindQueensPointerDrag() {
    const board = document.getElementById("bgQueensBoard");
    if (!board) return;
    const sess = getActiveSession();
    const p = sess.puzzle;
    let dragging = false;
    let startIdx = -1;
    let movedToOther = false;
    let paintVal = 1;
    let snapshotBeforeDrag = null;

    board.onpointerdown = (ev) => {
      const cell = ev.target.closest("[data-qidx]");
      if (!cell) return;
      ev.preventDefault();
      startIdx = Number(cell.dataset.qidx);
      scheduleFeedback();
      dragging = true;
      movedToOther = false;
      snapshotBeforeDrag = p.marks.slice();
      paintVal = p.marks[startIdx] === 0 ? 1 : (p.marks[startIdx] === 1 ? 0 : -1);
    };

    board.onpointermove = (ev) => {
      if (!dragging || paintVal === -1) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.("[data-qidx]");
      if (!el) return;
      const idx = Number(el.dataset.qidx);
      if (idx !== startIdx && !movedToOther) {
        movedToOther = true;
        if (p.marks[startIdx] !== 2) p.marks[startIdx] = paintVal;
      }
      if (movedToOther && p.marks[idx] !== 2 && p.marks[idx] !== paintVal) {
        scheduleFeedback();
        p.marks[idx] = paintVal;
        el.innerHTML = paintVal === 1 ? `<span class="bg-queens-x">×</span>` : "";
      }
    };

    const finishPointer = () => {
      if (!dragging) return;
      dragging = false;
      if (movedToOther) {
        clearActiveHint();
        sess.undoStack.push(snapshotBeforeDrag);
        saveSessionsToStorage();
        renderModal();
      } else if (startIdx >= 0) {
        applyQueensTap(startIdx);
      }
      startIdx = -1;
    };

    board.onpointerup = finishPointer;
    board.onpointercancel = () => { dragging = false; };
  }

  // [4] ĐƯỜNG DẪN SỐ (5×5 -> 7×7 động)
  function getNextExpectedLineNumber(p) {
    let maxVisited = 1;
    for (const idx of p.path) {
      const num = p.nodeNumbers[idx];
      if (num > maxVisited) maxVisited = num;
    }
    return maxVisited + 1;
  }

  function canStepLines(p, fromIdx, toIdx) {
    const N = p.size;
    const r1 = Math.floor(fromIdx / N), c1 = fromIdx % N;
    const r2 = Math.floor(toIdx / N), c2 = toIdx % N;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;
    if (p.walls.has(edgeKey(fromIdx, toIdx))) return false;
    if (p.path.includes(toIdx)) return false;
    const targetNum = p.nodeNumbers[toIdx];
    if (targetNum === p.maxNum && p.path.length !== N*N-1) return false;
    if (targetNum > 0 && targetNum !== getNextExpectedLineNumber(p)) return false;
    return true;
  }

  function buildLinesBoardHtml(p) {
    const N = p.size;
    const headIdx = p.path[p.path.length - 1];
    const nextExpected = getNextExpectedLineNumber(p);
    const { focus, evidence } = getHintHighlightSets("lines");

    let gridCells = "";
    let nodeSlots = "";
    for (let idx = 0; idx < N * N; idx++) {
      const r = Math.floor(idx / N), c = idx % N;
      const cls = ["bg-lines-cell"];
      if (c === N - 1) cls.push("is-last-col");
      if (r === N - 1) cls.push("is-last-row");
      if (evidence.has(idx) && !focus.has(idx)) cls.push("is-hint-evidence");
      if (focus.has(idx)) cls.push("is-hint-focus");
      gridCells += `<div class="${cls.join(" ")}" data-lidx="${idx}"></div>`;

      const num = p.nodeNumbers[idx];
      if (num > 0) {
        const isHead = idx === headIdx;
        const isVis = p.path.includes(idx);
        const isNext = num === nextExpected;
        nodeSlots += `<div class="bg-lines-node-slot"><div class="bg-lines-node ${isHead ? "is-head" : isVis ? "is-visited" : ""} ${isNext ? "is-next" : ""}">${num}</div></div>`;
      } else {
        nodeSlots += `<div class="bg-lines-node-slot"></div>`;
      }
    }

    const unit = 100;
    const vbSize = N * unit;
    let pathD = "";
    p.path.forEach((idx, i) => {
      const r = Math.floor(idx / N), c = idx % N;
      const cx = c * unit + unit / 2;
      const cy = r * unit + unit / 2;
      pathD += (i === 0 ? `M ${cx} ${cy}` : ` L ${cx} ${cy}`);
    });

    let wallsSvg = "";
    p.walls.forEach(wk => {
      const [a, b] = wk.split("-").map(Number);
      const r1 = Math.floor(a / N), c1 = a % N;
      const r2 = Math.floor(b / N), c2 = b % N;
      if (r1 === r2) {
        const x = Math.max(c1, c2) * unit;
        wallsSvg += `<line x1="${x}" y1="${r1 * unit}" x2="${x}" y2="${(r1 + 1) * unit}" stroke="#0f172a" stroke-width="11" stroke-linecap="square"/>`;
      } else {
        const y = Math.max(r1, r2) * unit;
        wallsSvg += `<line x1="${c1 * unit}" y1="${y}" x2="${(c1 + 1) * unit}" y2="${y}" stroke="#0f172a" stroke-width="11" stroke-linecap="square"/>`;
      }
    });

    const headR = Math.floor(headIdx / N), headC = headIdx % N;
    const headCx = headC * unit + unit / 2;
    const headCy = headR * unit + unit / 2;
    const gridStyle = `grid-template-columns:repeat(${N},minmax(0,1fr));grid-template-rows:repeat(${N},minmax(0,1fr));`;

    return `
      <div class="bg-lines-stage" id="bgLinesStage">
        <div class="bg-lines-grid" style="${gridStyle}">${gridCells}</div>
        <svg class="bg-lines-svg" viewBox="0 0 ${vbSize} ${vbSize}" aria-hidden="true">
          <defs>
            <linearGradient id="bgLinesRibbonGrad" x1="0" y1="0" x2="${vbSize}" y2="${vbSize}" gradientUnits="userSpaceOnUse">
              <stop offset="0" stop-color="#0ea5e9"/>
              <stop offset="0.55" stop-color="#10b981"/>
              <stop offset="1" stop-color="#f59e0b"/>
            </linearGradient>
          </defs>
          ${p.path.length > 0 ? `
            <path d="${pathD}" fill="none" stroke="rgba(14, 165, 233, 0.18)" stroke-width="82" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="${pathD}" fill="none" stroke="url(#bgLinesRibbonGrad)" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="${headCx}" cy="${headCy}" r="22" fill="#10b981"/>
          ` : ""}
          ${wallsSvg}
        </svg>
        <div class="bg-lines-nodes" style="${gridStyle}">${nodeSlots}</div>
      </div>
    `;
  }

  function tryAdvanceOrBacktrackLines(targetIdx, recordUndoSnapshot) {
    const sess = getActiveSession();
    const p = sess.puzzle;
    const N = p.size;
    const headIdx = p.path[p.path.length - 1];
    if (targetIdx === headIdx) return false;

    const existingPos = p.path.indexOf(targetIdx);
    if (existingPos !== -1) {
      if (recordUndoSnapshot) sess.undoStack.push(p.path.slice());
      p.path = p.path.slice(0, existingPos + 1);
      clearActiveHint();
      saveSessionsToStorage();
      return true;
    }

    if (canStepLines(p, headIdx, targetIdx)) {
      if (recordUndoSnapshot) sess.undoStack.push(p.path.slice());
      p.path.push(targetIdx);
      clearActiveHint();
      saveSessionsToStorage();

      return true;
    }

    const r1 = Math.floor(headIdx / N), c1 = headIdx % N;
    const r2 = Math.floor(targetIdx / N), c2 = targetIdx % N;
    if (r1 === r2 || c1 === c2) {
      const dr = Math.sign(r2 - r1), dc = Math.sign(c2 - c1);
      const tempPath = p.path.slice();
      let cur = headIdx;
      let ok = true;
      while (cur !== targetIdx) {
        const nxt = (Math.floor(cur / N) + dr) * N + ((cur % N) + dc);
        if (!canStepLines({ ...p, path: tempPath }, cur, nxt)) { ok = false; break; }
        tempPath.push(nxt);
        cur = nxt;
      }
      if (ok && tempPath.length > p.path.length) {
        if (recordUndoSnapshot) sess.undoStack.push(p.path.slice());
        p.path = tempPath;
        clearActiveHint();
        saveSessionsToStorage();

        return true;
      }
    }
    return false;
  }

  function bindLinesPointerDrag() {
    const stage = document.getElementById("bgLinesStage");
    if (!stage) return;
    const sess = getActiveSession();
    const N = sess.puzzle.size;
    let dragging = false;
    let dragSnapshot = null;
    let changedDuringDrag = false;

    const indexFromEvent = (ev) => {
      const rect = stage.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return -1;
      const c = Math.min(N - 1, Math.max(0, Math.floor((x / rect.width) * N)));
      const r = Math.min(N - 1, Math.max(0, Math.floor((y / rect.height) * N)));
      return r * N + c;
    };

    // Keep pointer capture on the same stage while updating the path.
    function paintPath() {
      const template = document.createElement("template");
      template.innerHTML = buildLinesBoardHtml(sess.puzzle);
      stage.replaceChildren(...template.content.querySelector("#bgLinesStage").childNodes);
      scheduleFeedback();
    }

    stage.onpointerdown = (ev) => {
      ev.preventDefault();
      const idx = indexFromEvent(ev);
      if (idx < 0) return;
      scheduleFeedback();
      dragging = true;
      dragSnapshot = sess.puzzle.path.slice();
      changedDuringDrag = false;
      try { stage.setPointerCapture(ev.pointerId); } catch (_) { }
      if (tryAdvanceOrBacktrackLines(idx, false)) {
        changedDuringDrag = true;
        paintPath();
      }
    };

    stage.onpointermove = (ev) => {
      if (!dragging) return;
      const idx = indexFromEvent(ev);
      if (idx < 0) return;
      if (tryAdvanceOrBacktrackLines(idx, false)) {
        changedDuringDrag = true;
        paintPath();
      }
    };

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      if (changedDuringDrag && dragSnapshot) {
        sess.undoStack.push(dragSnapshot);
        saveSessionsToStorage();
        renderModal();
      }
      dragSnapshot = null;
    };
    stage.onpointerup = endDrag;
    stage.onpointercancel = endDrag;
  }

  // ---------- WINDOW HANDLERS ----------
  window.rsBrainOpenModal = async function (gameKey) {
    syncOwner();
    if (gameKey && GAME_META[gameKey]) state.selectedGame = gameKey;
    stopTimer();
    state.modalView = "hub";
    const dlg = document.getElementById("brainGamesModal");
    if (!dlg) return;
    if (!dlg.open) dlg.showModal();
    document.getElementById("bgModalBody").textContent = "Đang tải đề hôm nay…";
    await fetchBrainGamesState();
    if (state.modalView === "hub") renderModal();
  };

  window.rsBrainOpenFromBento = async function (gameKey) {
    state.selectedGame = GAME_META[gameKey] ? gameKey : "sudoku";
    renderHandbookBentoCard();
    await window.rsBrainOpenModal(state.selectedGame);
  };

  window.rsBrainSelectHubGame = function (gameKey) {
    if (!GAME_META[gameKey]) return;
    sfxEngine.tap();
    if (state.selectedGame === gameKey) {
      window.rsBrainStartGame(gameKey);
      return;
    }
    state.selectedGame = gameKey;
    renderHandbookBentoCard();
    renderModal();
  };

  window.rsBrainStartGame = function (gameKey) {
    const key = gameKey || state.selectedGame;
    if (GAME_META[key]?.isArcade) {
      window.rsBrainFree(key);
      return;
    }
    openOrResumeDailyGame(key);
  };

  window.rsBrainFree = function (key) {
    if (!GAME_META[key]?.isArcade) return;
    stopTimer();
    syncOwner();
    state.selectedGame = key;
    renderHandbookBentoCard();
    const dlg = document.getElementById("brainGamesModal");
    if (!dlg.open) dlg.showModal();
    state.modalView = "arcade";
    document.getElementById("bgModalHeaderRight").innerHTML = `
      ${sfxEngine.buttonHtml()}
      <button type="button" class="bg-icon-btn" onclick="rsBrainOpenGuide('arcade')" title="Hướng dẫn" aria-label="Hướng dẫn">?</button>
      <button type="button" class="bg-pill-btn" id="bgArcadeHeaderRestartBtn">Ván mới</button>
      <button type="button" class="bg-icon-btn" aria-label="Đóng" onclick="document.getElementById('brainGamesModal').close()">✕</button>
    `;
    window.rsArcadeOpen(key);
  };

  window.rsBrainBackToHub = function () {
    window.rsArcadeClose();
    stopTimer();
    state.modalView = "hub";
    renderHandbookBentoCard();
    renderModal();
  };

  window.rsBrainOpenGuide = function (fromView) {
    state.guideReturnView = fromView || state.modalView || "hub";
    if (state.guideReturnView === "arcade") window.rsArcadeClose();
    stopTimer();
    state.modalView = "guide";
    renderModal();
  };

  window.rsBrainCloseGuide = function () {
    if (state.guideReturnView === "arcade" && GAME_META[state.selectedGame]?.isArcade) {
      window.rsBrainFree(state.selectedGame);
    } else if (state.guideReturnView === "play") {
      state.modalView = "play";
      startTimer();
      renderModal();
    } else {
      state.modalView = "hub";
      renderModal();
    }
  };

  window.rsBrainCloseGuideAndPlay = function () {
    window.rsBrainStartGame(state.selectedGame);
  };

  window.rsBrainResetCurrent = function () {
    const sess = getActiveSession();
    const p = sess.puzzle;
    if (!p) return;
    clearActiveHint();
    // Đặt lại chỉ xoá các nước đi trên bàn, giữ nguyên đồng hồ thời gian!
    if (state.selectedGame === "sudoku") {
      sess.undoStack.push({ grid: p.grid.slice(), notes: p.notes.slice() });
      p.grid = p.givens.slice();
      p.notes = Array.from({ length: 36 }, () => 0);
    } else if (state.selectedGame === "tango") {
      sess.undoStack.push(p.grid.slice());
      p.grid = p.givens.slice();
    } else if (state.selectedGame === "queens") {
      sess.undoStack.push(p.marks.slice());
      p.marks.fill(0);
    } else if (state.selectedGame === "lines") {
      sess.undoStack.push(p.path.slice());
      p.path = [p.nodeNumbers.findIndex(n => n === 1)];
    }
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainUndo = function () {
    const sess = getActiveSession();
    const p = sess.puzzle;
    if (!p || sess.undoStack.length === 0) return;
    const prev = sess.undoStack.pop();
    clearActiveHint();
    if (state.selectedGame === "sudoku") {
      p.grid = prev.grid;
      p.notes = prev.notes;
    } else if (state.selectedGame === "tango") {
      p.grid = prev;
    } else if (state.selectedGame === "queens") {
      p.marks = prev;
    } else if (state.selectedGame === "lines") {
      p.path = prev;
    }
    saveSessionsToStorage();
    renderModal();
  };

  // ==================== BỘ SUY LUẬN GỢI Ý TƯ DUY THEO LUẬT CHƠI ====================
  const SUDOKU_BOX_NAMES = [
    "trên bên trái",
    "trên bên phải",
    "giữa bên trái",
    "giữa bên phải",
    "dưới bên trái",
    "dưới bên phải"
  ];

  const QUEENS_COLOR_NAMES = [
    "vùng tím nhạt",
    "vùng xanh da trời",
    "vùng cam đào",
    "vùng xanh bạc hà",
    "vùng hồng san hô",
    "vùng vàng bơ",
    "vùng xám sương",
    "vùng xanh ngọc",
    "vùng tím hồng",
    "vùng xanh cốm"
  ];

  const TANGO_LINE_PATTERNS = (() => {
    const list = [];
    for (let m = 0; m < 64; m++) {
      const row = [];
      let ones = 0;
      for (let i = 0; i < 6; i++) {
        const bit = (m >> i) & 1;
        if (bit) ones++;
        row.push(bit ? 1 : 2);
      }
      if (ones !== 3) continue;
      let triple = false;
      for (let i = 0; i < 4; i++) {
        if (row[i] === row[i + 1] && row[i] === row[i + 2]) triple = true;
      }
      if (!triple) list.push(row);
    }
    return list;
  })();

  function sudokuMaskAt(grid, r, c) {
    let used = 0;
    const bRow = Math.floor(r / 2) * 2;
    const bCol = Math.floor(c / 3) * 3;
    for (let i = 0; i < 6; i++) {
      if (grid[r * 6 + i]) used |= 1 << grid[r * 6 + i];
      if (grid[i * 6 + c]) used |= 1 << grid[i * 6 + c];
    }
    for (let dr = 0; dr < 2; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        const v = grid[(bRow + dr) * 6 + (bCol + dc)];
        if (v) used |= 1 << v;
      }
    }
    return (~used) & 0b1111110;
  }

  function countMaskBits(mask) {
    let cnt = 0;
    for (let d = 1; d <= 6; d++) if (mask & (1 << d)) cnt++;
    return cnt;
  }

  function getSudokuUnits() {
    const units = [];
    for (let r = 0; r < 6; r++) {
      units.push({
        kind: "row",
        label: `hàng ${r + 1}`,
        cells: Array.from({ length: 6 }, (_, c) => r * 6 + c)
      });
    }
    for (let c = 0; c < 6; c++) {
      units.push({
        kind: "col",
        label: `cột ${c + 1}`,
        cells: Array.from({ length: 6 }, (_, r) => r * 6 + c)
      });
    }
    for (let b = 0; b < 6; b++) {
      const br = Math.floor(b / 2) * 2;
      const bc = (b % 2) * 3;
      const cells = [];
      for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 3; dc++) cells.push((br + dr) * 6 + (bc + dc));
      units.push({
        kind: "box",
        label: `khối 2×3 ${SUDOKU_BOX_NAMES[b]}`,
        cells
      });
    }
    return units;
  }

  function buildSudokuRuleHints(p) {
    const g = p.grid;
    const units = getSudokuUnits();
    const hints = [];

    // 1. Trùng số trực tiếp trên bàn
    for (const u of units) {
      const seen = new Map();
      for (const idx of u.cells) {
        const v = g[idx];
        if (!v) continue;
        if (seen.has(v)) {
          return [{
            tag: "Kiểm tra trùng số",
            focusCells: [seen.get(v), idx],
            evidenceCells: u.cells,
            selectIdx: p.givens[idx] === 0 ? idx : seen.get(v),
            message: `Trên ${u.label} đang xuất hiện hai số ${v} trùng nhau. Mỗi hàng, mỗi cột và mỗi khối 2×3 chỉ được chứa các số từ 1 đến 6 đúng một lần.`
          }];
        }
        seen.set(v, idx);
      }
    }

    // 2. Ô trống hết sạch ứng viên do một số tự điền trước đó chưa chuẩn
    for (let idx = 0; idx < 36; idx++) {
      if (g[idx] !== 0) continue;
      const r = Math.floor(idx / 6), c = idx % 6, b = sudokuBoxIdx(r, c);
      if (sudokuMaskAt(g, r, c) === 0) {
        const userPeers = [];
        for (let j = 0; j < 36; j++) {
          const r2 = Math.floor(j / 6), c2 = j % 6;
          if ((r === r2 || c === c2 || sudokuBoxIdx(r2, c2) === b) && p.givens[j] === 0 && g[j] !== 0) {
            userPeers.push(j);
          }
        }
        return [{
          tag: "Phát hiện bế tắc logic",
          focusCells: [idx],
          evidenceCells: userPeers,
          selectIdx: userPeers[0] ?? idx,
          message: `Ô trống ở hàng ${r + 1}, cột ${c + 1} hiện không còn số nào từ 1 đến 6 điền vừa mà không bị trùng. Hãy xem lại các số bạn đã tự điền ở vùng sáng xung quanh.`
        }];
      }
    }

    // 3. Ô trống cuối cùng trong một hàng, cột hoặc khối 2×3 (5/6 ô đã điền)
    for (const u of units) {
      const empties = u.cells.filter(idx => g[idx] === 0);
      if (empties.length === 1) {
        const target = empties[0];
        hints.push({
          tag: "Ô cuối cùng trong nhóm",
          focusCells: [target],
          evidenceCells: u.cells.filter(idx => idx !== target),
          selectIdx: target,
          message: `Quan sát ${u.label}: đã có đủ 5 con số khác nhau, bạn chỉ cần đối chiếu từ 1 đến 6 để tìm con số duy nhất còn thiếu cho ô trống đang sáng.`
        });
      }
    }
    if (hints.length) return hints;

    // 4. Vị trí duy nhất của một số trong khối 2×3 / hàng / cột (Hidden Single - không lộ đích danh ô đơn lẻ kèm con số)
    for (const u of units) {
      const empties = u.cells.filter(idx => g[idx] === 0);
      if (empties.length < 2) continue;
      for (let d = 1; d <= 6; d++) {
        if (u.cells.some(idx => g[idx] === d)) continue;
        const allowed = empties.filter(idx => (sudokuMaskAt(g, Math.floor(idx / 6), idx % 6) & (1 << d)) !== 0);
        if (allowed.length === 1) {
          const blockers = [];
          for (const eIdx of empties) {
            if (eIdx === allowed[0]) continue;
            const er = Math.floor(eIdx / 6), ec = eIdx % 6, eb = sudokuBoxIdx(er, ec);
            for (let k = 0; k < 36; k++) {
              if (g[k] !== d) continue;
              const kr = Math.floor(k / 6), kc = k % 6;
              if (kr === er || kc === ec || sudokuBoxIdx(kr, kc) === eb) blockers.push(k);
            }
          }
          hints.push({
            tag: "Loại trừ giao cắt",
            focusCells: empties,
            evidenceCells: [...new Set(blockers)],
            selectIdx: empties[0],
            message: `Hãy tìm chỗ đặt cho số ${d} trong ${u.label}: các số ${d} đang sáng ở hàng và cột cắt ngang đã khoá hết các ô trống khác, chỉ chừa lại đúng 1 ô hợp lệ trong nhóm này.`
          });
        }
      }
    }
    if (hints.length) return hints;

    // 5. Ô giao thoa chỉ còn đúng 1 ứng viên duy nhất (Naked Single - không nói lộ con số)
    for (let idx = 0; idx < 36; idx++) {
      if (g[idx] !== 0) continue;
      const r = Math.floor(idx / 6), c = idx % 6, b = sudokuBoxIdx(r, c);
      const mask = sudokuMaskAt(g, r, c);
      if (countMaskBits(mask) === 1) {
        const filledPeers = [];
        for (let k = 0; k < 36; k++) {
          if (!g[k]) continue;
          const kr = Math.floor(k / 6), kc = k % 6;
          if (kr === r || kc === c || sudokuBoxIdx(kr, kc) === b) filledPeers.push(k);
        }
        hints.push({
          tag: "Giao thoa hàng cột và khối",
          focusCells: [idx],
          evidenceCells: filledPeers,
          selectIdx: idx,
          message: `Tập trung vào ô hàng ${r + 1}, cột ${c + 1}: tổng hợp tất cả con số đã xuất hiện trên hàng ${r + 1}, cột ${c + 1} và khối 2×3 ${SUDOKU_BOX_NAMES[b]} sẽ loại trừ được 5 số, chỉ còn 1 lựa chọn duy nhất.`
        });
      }
    }
    if (hints.length) return hints;

    // 6. Rà soát nước đi đoán sai trước đó (nếu không còn suy luận đơn bước)
    for (let idx = 0; idx < 36; idx++) {
      if (p.givens[idx] === 0 && g[idx] !== 0 && g[idx] !== p.solution[idx]) {
        const b = sudokuBoxIdx(Math.floor(idx / 6), idx % 6);
        const boxUnit = units.find(u => u.kind === "box" && u.cells.includes(idx));
        const userInBox = (boxUnit?.cells || [idx]).filter(k => p.givens[k] === 0 && g[k] !== 0);
        return [{
          tag: "Rà soát nhánh suy đoán",
          focusCells: userInBox,
          evidenceCells: boxUnit?.cells || [],
          selectIdx: idx,
          message: `Một con số tự điền trong khối 2×3 ${SUDOKU_BOX_NAMES[b]} đang làm nghẽn mạch suy luận của các ô còn lại. Hãy kiểm tra xem ô đang đánh dấu còn ứng viên nào khác không.`
        }];
      }
    }

    // 7. Cặp đôi 2 ứng viên (Naked Pair) hoặc ô có ít ứng viên nhất để bật Ghi chú
    for (const u of units) {
      const twoCandCells = u.cells
        .filter(idx => g[idx] === 0)
        .map(idx => ({ idx, mask: sudokuMaskAt(g, Math.floor(idx / 6), idx % 6) }))
        .filter(item => countMaskBits(item.mask) === 2);
      for (let a = 0; a < twoCandCells.length; a++) {
        for (let b = a + 1; b < twoCandCells.length; b++) {
          if (twoCandCells[a].mask === twoCandCells[b].mask && u.cells.filter(i => g[i] === 0).length > 2) {
            hints.push({
              tag: "Cặp ô khoá đôi ứng viên",
              focusCells: [twoCandCells[a].idx, twoCandCells[b].idx],
              evidenceCells: u.cells,
              selectIdx: twoCandCells[a].idx,
              message: `Trên ${u.label}, hai ô đang đánh dấu cùng chia nhau đúng một cặp 2 số khả dĩ. Hãy bật Ghi chú cho hai ô này để loại trừ cặp số đó khỏi các ô trống còn lại trong nhóm.`
            });
          }
        }
      }
    }
    if (hints.length) return hints;

    let bestIdx = -1;
    let bestCnt = 99;
    for (let idx = 0; idx < 36; idx++) {
      if (g[idx] !== 0) continue;
      const cnt = countMaskBits(sudokuMaskAt(g, Math.floor(idx / 6), idx % 6));
      if (cnt < bestCnt) { bestCnt = cnt; bestIdx = idx; }
    }
    if (bestIdx >= 0) {
      const r = Math.floor(bestIdx / 6), c = bestIdx % 6;
      hints.push({
        tag: "Khoanh vùng bằng Ghi chú",
        focusCells: [bestIdx],
        evidenceCells: [],
        selectIdx: bestIdx,
        message: `Ô hàng ${r + 1}, cột ${c + 1} hiện chỉ còn ${bestCnt} khả năng hợp lệ khi đối chiếu hàng, cột và khối 2×3. Hãy bật Ghi chú tại ô này để kết nối suy luận với các ô xung quanh.`
      });
    }
    return hints;
  }

  function buildTangoRuleHints(p) {
    const g = p.grid;
    const hints = [];

    // 1. Kiểm tra lỗi vi phạm hiện hữu trên bàn
    for (let r = 0; r < 6; r++) {
      let c1 = 0, c2 = 0;
      for (let c = 0; c < 6; c++) {
        const v = g[r * 6 + c];
        if (v === 1) c1++; else if (v === 2) c2++;
        if (c <= 3 && v && v === g[r * 6 + c + 1] && v === g[r * 6 + c + 2]) {
          return [{
            tag: "Vi phạm luật 3 xu liên tiếp",
            focusCells: [r * 6 + c, r * 6 + c + 1, r * 6 + c + 2],
            evidenceCells: [],
            message: `Trên hàng ${r + 1} đang có 3 xu cùng màu nằm liền nhau. Luật chơi quy định tối đa chỉ được 2 xu cùng màu đứng sát nhau.`
          }];
        }
      }
      if (c1 > 3 || c2 > 3) {
        const overVal = c1 > 3 ? 1 : 2;
        return [{
          tag: "Vượt quá 3 xu cùng màu",
          focusCells: Array.from({ length: 6 }, (_, c) => r * 6 + c).filter(i => g[i] === overVal),
          evidenceCells: [],
          message: `Hàng ${r + 1} đang có nhiều hơn 3 ${overVal === 1 ? "Xu vàng" : "Xu đỏ"}. Mỗi hàng bắt buộc cân bằng đúng 3 Xu vàng và 3 Xu đỏ.`
        }];
      }
    }
    for (let c = 0; c < 6; c++) {
      let c1 = 0, c2 = 0;
      for (let r = 0; r < 6; r++) {
        const v = g[r * 6 + c];
        if (v === 1) c1++; else if (v === 2) c2++;
        if (r <= 3 && v && v === g[(r + 1) * 6 + c] && v === g[(r + 2) * 6 + c]) {
          return [{
            tag: "Vi phạm luật 3 xu liên tiếp",
            focusCells: [r * 6 + c, (r + 1) * 6 + c, (r + 2) * 6 + c],
            evidenceCells: [],
            message: `Trên cột ${c + 1} đang có 3 xu cùng màu nằm liền nhau. Luật chơi quy định tối đa chỉ được 2 xu cùng màu đứng sát nhau.`
          }];
        }
      }
      if (c1 > 3 || c2 > 3) {
        const overVal = c1 > 3 ? 1 : 2;
        return [{
          tag: "Vượt quá 3 xu cùng màu",
          focusCells: Array.from({ length: 6 }, (_, r) => r * 6 + c).filter(i => g[i] === overVal),
          evidenceCells: [],
          message: `Cột ${c + 1} đang có nhiều hơn 3 ${overVal === 1 ? "Xu vàng" : "Xu đỏ"}. Mỗi cột bắt buộc cân bằng đúng 3 Xu vàng và 3 Xu đỏ.`
        }];
      }
    }
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 5; c++) {
        const sign = p.hClues[r * 5 + c];
        if (!sign) continue;
        const a = r * 6 + c, b = r * 6 + c + 1;
        if (g[a] && g[b] && ((sign === "=" && g[a] !== g[b]) || (sign === "x" && g[a] === g[b]))) {
          return [{
            tag: "Sai ký hiệu ràng buộc",
            focusCells: [a, b],
            evidenceCells: [],
            focusClue: `h:${r * 5 + c}`,
            message: `Hai ô ở hàng ${r + 1} chưa khớp với ký hiệu ${sign === "x" ? "× (hai xu phải khác màu)" : "= (hai xu phải cùng màu)"} nằm giữa chúng.`
          }];
        }
      }
    }
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const sign = p.vClues[r * 6 + c];
        if (!sign) continue;
        const a = r * 6 + c, b = (r + 1) * 6 + c;
        if (g[a] && g[b] && ((sign === "=" && g[a] !== g[b]) || (sign === "x" && g[a] === g[b]))) {
          return [{
            tag: "Sai ký hiệu ràng buộc",
            focusCells: [a, b],
            evidenceCells: [],
            focusClue: `v:${r * 6 + c}`,
            message: `Hai ô ở cột ${c + 1} chưa khớp với ký hiệu ${sign === "x" ? "× (hai xu phải khác màu)" : "= (hai xu phải cùng màu)"} nằm giữa chúng.`
          }];
        }
      }
    }

    // 2. Suy luận trực tiếp từ ký hiệu = hoặc × nối với một ô đã có xu
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 5; c++) {
        const sign = p.hClues[r * 5 + c];
        if (!sign) continue;
        const a = r * 6 + c, b = r * 6 + c + 1;
        if ((g[a] && !g[b]) || (!g[a] && g[b])) {
          const known = g[a] ? a : b;
          const empty = g[a] ? b : a;
          hints.push({
            tag: sign === "=" ? "Quy tắc dấu bằng (=)" : "Quy tắc dấu chéo (×)",
            focusCells: [empty],
            evidenceCells: [known],
            focusClue: `h:${r * 5 + c}`,
            message: `Quan sát ký hiệu ${sign === "x" ? "×" : "="} đang sáng trên hàng ${r + 1}: một ô bên cạnh đã biết màu xu, hãy dùng quy tắc ${sign === "x" ? "hai ô khác màu" : "hai ô cùng màu"} để suy ra ô trống sát bên.`
          });
        }
      }
    }
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const sign = p.vClues[r * 6 + c];
        if (!sign) continue;
        const a = r * 6 + c, b = (r + 1) * 6 + c;
        if ((g[a] && !g[b]) || (!g[a] && g[b])) {
          const known = g[a] ? a : b;
          const empty = g[a] ? b : a;
          hints.push({
            tag: sign === "=" ? "Quy tắc dấu bằng (=)" : "Quy tắc dấu chéo (×)",
            focusCells: [empty],
            evidenceCells: [known],
            focusClue: `v:${r * 6 + c}`,
            message: `Quan sát ký hiệu ${sign === "x" ? "×" : "="} đang sáng trên cột ${c + 1}: một ô bên cạnh đã biết màu xu, hãy dùng quy tắc ${sign === "x" ? "hai ô khác màu" : "hai ô cùng màu"} để suy ra ô trống sát bên.`
          });
        }
      }
    }
    if (hints.length) return hints;

    // 3. Chặn bộ 3 xu liên tiếp: Cặp đôi sát nhau (XX_) và Thế kẹp giữa (X_X)
    const lines = [];
    for (let r = 0; r < 6; r++) lines.push({ isCol: false, idx: r, label: `hàng ${r + 1}`, short: "hàng", cells: Array.from({ length: 6 }, (_, c) => r * 6 + c) });
    for (let c = 0; c < 6; c++) lines.push({ isCol: true, idx: c, label: `cột ${c + 1}`, short: "cột", cells: Array.from({ length: 6 }, (_, r) => r * 6 + c) });

    for (const ln of lines) {
      const cs = ln.cells;
      for (let i = 0; i < 5; i++) {
        if (g[cs[i]] && g[cs[i]] === g[cs[i + 1]]) {
          const targets = [];
          if (i - 1 >= 0 && !g[cs[i - 1]]) targets.push(cs[i - 1]);
          if (i + 2 < 6 && !g[cs[i + 2]]) targets.push(cs[i + 2]);
          if (targets.length) {
            hints.push({
              tag: "Chặn 3 xu liên tiếp",
              focusCells: targets,
              evidenceCells: [cs[i], cs[i + 1]],
              message: `Trên ${ln.label} đã có 2 xu cùng màu đứng liền nhau. Vì không được phép xuất hiện 3 xu cùng màu liên tiếp, ô trống sát cạnh bắt buộc phải mang màu ngược lại.`
            });
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        if (g[cs[i]] && !g[cs[i + 1]] && g[cs[i]] === g[cs[i + 2]]) {
          hints.push({
            tag: "Ô kẹp giữa hai xu cùng màu",
            focusCells: [cs[i + 1]],
            evidenceCells: [cs[i], cs[i + 2]],
            message: `Trên ${ln.label}, ô trống đang sáng nằm kẹp giữa hai xu cùng màu. Nếu đặt thêm xu cùng màu vào giữa sẽ tạo thành 3 xu liên tiếp nên bạn có thể loại trừ ngay màu đó.`
          });
        }
      }
    }
    if (hints.length) return hints;

    // 4. Một màu đã đạt đủ tối đa 3 xu trên hàng hoặc cột
    for (const ln of lines) {
      const golds = ln.cells.filter(i => g[i] === 1);
      const reds = ln.cells.filter(i => g[i] === 2);
      const empties = ln.cells.filter(i => g[i] === 0);
      if (!empties.length) continue;
      if (golds.length === 3 || reds.length === 3) {
        const fullArr = golds.length === 3 ? golds : reds;
        const fullName = golds.length === 3 ? "Xu vàng" : "Xu đỏ";
        hints.push({
          tag: "Cân bằng 3 xu mỗi màu",
          focusCells: empties,
          evidenceCells: fullArr,
          message: `Đếm số lượng trên ${ln.label}: đã có đủ 3 ${fullName}. Theo luật cân bằng mỗi ${ln.short} 3 Xu vàng và 3 Xu đỏ, toàn bộ các ô trống còn lại trên ${ln.short} này đều xác định được màu.`
        });
      }
    }
    if (hints.length) return hints;

    // 5. Tư duy nâng cao: Cặp dấu = cạnh ô đã biết (C | _ = _) & Cặp dấu × giữ suất màu thứ 3 & Tổ hợp dòng
    for (const ln of lines) {
      const cs = ln.cells;
      const getSign = (pos) => ln.isCol ? p.vClues[pos * 6 + ln.idx] : p.hClues[ln.idx * 5 + pos];
      const getClueId = (pos) => ln.isCol ? `v:${pos * 6 + ln.idx}` : `h:${ln.idx * 5 + pos}`;

      // 5A: Ô đã biết nằm sát cặp trống nối bằng dấu =
      for (let pos = 0; pos < 5; pos++) {
        if (getSign(pos) !== "=" || g[cs[pos]] || g[cs[pos + 1]]) continue;
        if (pos - 1 >= 0 && g[cs[pos - 1]]) {
          hints.push({
            tag: "Kết hợp dấu = và luật bộ ba",
            focusCells: [cs[pos], cs[pos + 1]],
            evidenceCells: [cs[pos - 1]],
            focusClue: getClueId(pos),
            message: `Trên ${ln.label}, hai ô trống nối bằng dấu = phải mang cùng một màu. Nếu chúng mang cùng màu với ô đã có ngay sát vách sẽ tạo thành 3 xu liên tiếp, từ đó bạn suy ra màu của cặp dấu =.`
          });
        } else if (pos + 2 < 6 && g[cs[pos + 2]]) {
          hints.push({
            tag: "Kết hợp dấu = và luật bộ ba",
            focusCells: [cs[pos], cs[pos + 1]],
            evidenceCells: [cs[pos + 2]],
            focusClue: getClueId(pos),
            message: `Trên ${ln.label}, hai ô trống nối bằng dấu = phải mang cùng một màu. Nếu chúng mang cùng màu với ô đã có ngay sát vách sẽ tạo thành 3 xu liên tiếp, từ đó bạn suy ra màu của cặp dấu =.`
          });
        }
      }

      // 5B: Hàng/cột đã có 2 xu màu C và có 1 cặp ô trống nối bằng dấu × (chiếm chắc chắn 1 vàng + 1 đỏ)
      const golds = cs.filter(i => g[i] === 1);
      const reds = cs.filter(i => g[i] === 2);
      if (golds.length === 2 || reds.length === 2) {
        const twoArr = golds.length === 2 ? golds : reds;
        const twoName = golds.length === 2 ? "Xu vàng" : "Xu đỏ";
        for (let pos = 0; pos < 5; pos++) {
          if (getSign(pos) !== "x" || g[cs[pos]] || g[cs[pos + 1]]) continue;
          const otherEmpties = cs.filter((cellIdx, k) => !g[cellIdx] && k !== pos && k !== pos + 1);
          if (otherEmpties.length > 0) {
            hints.push({
              tag: "Định mức xu từ cặp dấu ×",
              focusCells: otherEmpties,
              evidenceCells: [...twoArr, cs[pos], cs[pos + 1]],
              focusClue: getClueId(pos),
              message: `Trên ${ln.label}, cặp ô trống nối bằng dấu × chắc chắn sẽ chứa 1 Xu vàng và 1 Xu đỏ. Cộng với 2 ${twoName} đã có sẵn trên ${ln.short}, suất thứ 3 của ${twoName} đã nằm gọn trong cặp dấu × đó.`
            });
          }
        }
      }
    }
    if (hints.length) return hints;

    // 5C: Phân tích tất cả mẫu hợp lệ của từng hàng/cột (ví dụ X _ _ _ _ X hoặc chuỗi nhiều dấu = và ×)
    for (const ln of lines) {
      const cs = ln.cells;
      const empties = cs.filter(i => !g[i]);
      if (!empties.length) continue;
      const getSign = (pos) => ln.isCol ? p.vClues[pos * 6 + ln.idx] : p.hClues[ln.idx * 5 + pos];

      const validPatterns = TANGO_LINE_PATTERNS.filter(pat => {
        for (let k = 0; k < 6; k++) {
          if (g[cs[k]] && g[cs[k]] !== pat[k]) return false;
        }
        for (let k = 0; k < 5; k++) {
          const s = getSign(k);
          if (s === "=" && pat[k] !== pat[k + 1]) return false;
          if (s === "x" && pat[k] === pat[k + 1]) return false;
        }
        return true;
      });

      if (validPatterns.length === 0) {
        const userCells = cs.filter(i => p.givens[i] === 0 && g[i] !== 0);
        return [{
          tag: "Phát hiện mâu thuẫn trên dòng",
          focusCells: userCells.length ? userCells : cs,
          evidenceCells: cs,
          message: `Trên ${ln.label} hiện không còn cách chia nào vừa đủ 3 Xu vàng, 3 Xu đỏ vừa thoả mãn các dấu ký hiệu và luật không quá 2 xu liền nhau. Hãy xem lại các xu bạn đã tự đặt trên ${ln.short} này.`
        }];
      }

      const forcedCells = [];
      for (let k = 0; k < 6; k++) {
        if (g[cs[k]]) continue;
        const v0 = validPatterns[0][k];
        if (validPatterns.every(pat => pat[k] === v0)) forcedCells.push(cs[k]);
      }
      if (forcedCells.length > 0) {
        hints.push({
          tag: "Loại trừ tổ hợp trên dòng",
          focusCells: [forcedCells[0]],
          evidenceCells: cs.filter(i => g[i] !== 0),
          message: `Xét tổng thể ${ln.label}: hãy thử đặt giả định một màu vào ô đang đánh dấu rồi phân bổ nốt cho đủ 3 Xu vàng và 3 Xu đỏ theo các ký hiệu trên ${ln.short}, bạn sẽ thấy một màu chắc chắn gây lỗi 3 xu liên tiếp.`
        });
      }
    }
    if (hints.length) return hints;

    // 6. Rà soát nước đi đoán sai ngầm từ bước trước
    for (let idx = 0; idx < 36; idx++) {
      if (p.givens[idx] === 0 && g[idx] !== 0 && g[idx] !== p.solution[idx]) {
        const r = Math.floor(idx / 6), c = idx % 6;
        return [{
          tag: "Rà soát nhánh suy đoán",
          focusCells: [idx],
          evidenceCells: [],
          message: `Một xu tự đặt quanh hàng ${r + 1}, cột ${c + 1} đang làm kẹt các ràng buộc giao nhau giữa hàng và cột. Hãy kiểm tra xem ô đang đánh dấu có chắc chắn bị ép theo luật chưa.`
        }];
      }
    }

    return hints;
  }

  function queensCellsConflict(N, regions, a, b) {
    if (a === b) return true;
    const r1 = Math.floor(a / N), c1 = a % N;
    const r2 = Math.floor(b / N), c2 = b % N;
    return r1 === r2 || c1 === c2 || regions[a] === regions[b] || (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1);
  }

  function buildQueensRuleHints(p) {
    const N = p.size;
    const marks = p.marks;
    const regs = p.regions;
    const hints = [];

    // 1. Hai linh thú đã đặt vi phạm luật trực tiếp
    const placed = [];
    for (let i = 0; i < N * N; i++) if (marks[i] === 2) placed.push(i);
    for (let a = 0; a < placed.length; a++) {
      for (let b = a + 1; b < placed.length; b++) {
        const i1 = placed[a], i2 = placed[b];
        const r1 = Math.floor(i1 / N), c1 = i1 % N;
        const r2 = Math.floor(i2 / N), c2 = i2 % N;
        if (r1 === r2) {
          return [{
            tag: "Trùng hàng ngang",
            focusCells: [i1, i2],
            evidenceCells: Array.from({ length: N }, (_, c) => r1 * N + c),
            message: `Trên hàng ${r1 + 1} đang có 2 linh thú. Mỗi hàng ngang chỉ được phép đặt đúng 1 linh thú.`
          }];
        }
        if (c1 === c2) {
          return [{
            tag: "Trùng cột dọc",
            focusCells: [i1, i2],
            evidenceCells: Array.from({ length: N }, (_, r) => r * N + c1),
            message: `Trên cột ${c1 + 1} đang có 2 linh thú. Mỗi cột dọc chỉ được phép đặt đúng 1 linh thú.`
          }];
        }
        if (regs[i1] === regs[i2]) {
          const regName = QUEENS_COLOR_NAMES[regs[i1]] || "vùng màu này";
          return [{
            tag: "Trùng vùng màu",
            focusCells: [i1, i2],
            evidenceCells: Array.from({ length: N * N }, (_, i) => i).filter(i => regs[i] === regs[i1]),
            message: `Trong ${regName} đang có 2 linh thú. Mỗi vùng màu chỉ được phép có duy nhất 1 linh thú.`
          }];
        }
        if (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1) {
          return [{
            tag: "Chạm góc chéo",
            focusCells: [i1, i2],
            evidenceCells: [],
            message: `Hai linh thú ở hàng ${r1 + 1} và hàng ${r2 + 1} đang đứng sát góc nhau. Hai linh thú không được chạm nhau kể cả theo đường chéo.`
          }];
        }
      }
    }

    // 2. Quét các ô trống bị khoá trực tiếp bởi linh thú đã đặt nhưng chưa gạch dấu ×
    for (const petIdx of placed) {
      const blockedOpen = [];
      for (let i = 0; i < N * N; i++) {
        if (i !== petIdx && marks[i] === 0 && queensCellsConflict(N, regs, petIdx, i)) {
          blockedOpen.push(i);
        }
      }
      if (blockedOpen.length > 0) {
        const pr = Math.floor(petIdx / N) + 1, pc = (petIdx % N) + 1;
        hints.push({
          tag: "Loại trừ quanh linh thú đã đặt",
          focusCells: blockedOpen,
          evidenceCells: [petIdx],
          message: `Linh thú tại hàng ${pr}, cột ${pc} đã khoá toàn bộ cùng hàng, cùng cột, cùng vùng màu và 8 ô bao quanh nó. Hãy đánh dấu × vào các ô đang sáng để thu hẹp bàn chơi.`
        });
      }
    }
    if (hints.length) return hints;

    // Xây dựng danh sách các vùng màu, hàng, cột chưa có linh thú
    const solvedRegs = new Set(placed.map(i => regs[i]));
    const solvedRows = new Set(placed.map(i => Math.floor(i / N)));
    const solvedCols = new Set(placed.map(i => i % N));

    const regOpen = Array.from({ length: N }, (_, reg) =>
      solvedRegs.has(reg) ? null : Array.from({ length: N * N }, (_, i) => i).filter(i => regs[i] === reg && marks[i] === 0)
    );
    const rowOpen = Array.from({ length: N }, (_, r) =>
      solvedRows.has(r) ? null : Array.from({ length: N }, (_, c) => r * N + c).filter(i => marks[i] === 0)
    );
    const colOpen = Array.from({ length: N }, (_, c) =>
      solvedCols.has(c) ? null : Array.from({ length: N }, (_, r) => r * N + c).filter(i => marks[i] === 0)
    );

    // 3. Phát hiện vùng màu / hàng / cột chưa có linh thú nhưng đã bị gạch × kín hết ô
    for (let reg = 0; reg < N; reg++) {
      if (regOpen[reg] && regOpen[reg].length === 0) {
        const allRegCells = Array.from({ length: N * N }, (_, i) => i).filter(i => regs[i] === reg);
        return [{
          tag: "Vùng màu hết chỗ trống",
          focusCells: allRegCells,
          evidenceCells: placed,
          message: `Hiện tại ${QUEENS_COLOR_NAMES[reg]} chưa có linh thú nhưng toàn bộ ô đều đã bị đánh dấu ×. Hãy kiểm tra lại các dấu × hoặc vị trí linh thú đã đặt trước đó.`
        }];
      }
    }
    for (let r = 0; r < N; r++) {
      if (rowOpen[r] && rowOpen[r].length === 0) {
        return [{
          tag: "Hàng hết chỗ trống",
          focusCells: Array.from({ length: N }, (_, c) => r * N + c),
          evidenceCells: placed,
          message: `Hàng ${r + 1} chưa có linh thú nhưng tất cả các ô trên hàng này đều đã bị đánh dấu ×. Hãy rà soát lại các bước loại trừ trước đó.`
        }];
      }
    }
    for (let c = 0; c < N; c++) {
      if (colOpen[c] && colOpen[c].length === 0) {
        return [{
          tag: "Cột hết chỗ trống",
          focusCells: Array.from({ length: N }, (_, r) => r * N + c),
          evidenceCells: placed,
          message: `Cột ${c + 1} chưa có linh thú nhưng tất cả các ô trên cột này đều đã bị đánh dấu ×. Hãy rà soát lại các bước loại trừ trước đó.`
        }];
      }
    }

    // 4. Vùng màu, hàng hoặc cột chỉ còn duy nhất 1 ô trống chưa bị gạch ×
    for (let reg = 0; reg < N; reg++) {
      if (regOpen[reg] && regOpen[reg].length === 1) {
        const allRegCells = Array.from({ length: N * N }, (_, i) => i).filter(i => regs[i] === reg);
        hints.push({
          tag: "Ô trống duy nhất trong vùng màu",
          focusCells: regOpen[reg],
          evidenceCells: allRegCells.filter(i => i !== regOpen[reg][0]),
          message: `Quan sát ${QUEENS_COLOR_NAMES[reg]}: tất cả các ô khác trong vùng đều đã bị loại trừ, chỉ còn đúng 1 vị trí trống duy nhất cho linh thú của vùng màu này.`
        });
      }
    }
    for (let r = 0; r < N; r++) {
      if (rowOpen[r] && rowOpen[r].length === 1) {
        hints.push({
          tag: "Ô trống duy nhất trên hàng",
          focusCells: rowOpen[r],
          evidenceCells: Array.from({ length: N }, (_, c) => r * N + c).filter(i => i !== rowOpen[r][0]),
          message: `Quan sát hàng ${r + 1}: mọi ô khác trên hàng đều đã có dấu × nên chỉ còn duy nhất 1 ô trống có thể đặt linh thú.`
        });
      }
    }
    for (let c = 0; c < N; c++) {
      if (colOpen[c] && colOpen[c].length === 1) {
        hints.push({
          tag: "Ô trống duy nhất trên cột",
          focusCells: colOpen[c],
          evidenceCells: Array.from({ length: N }, (_, r) => r * N + c).filter(i => i !== colOpen[c][0]),
          message: `Quan sát cột ${c + 1}: mọi ô khác trên cột đều đã có dấu × nên chỉ còn duy nhất 1 ô trống có thể đặt linh thú.`
        });
      }
    }
    if (hints.length) return hints;

    // 5. Vùng màu chỉ còn các ô trống nằm gọn trên duy nhất 1 hàng hoặc 1 cột
    for (let reg = 0; reg < N; reg++) {
      const cells = regOpen[reg];
      if (!cells || cells.length < 2) continue;
      const rowsSet = new Set(cells.map(i => Math.floor(i / N)));
      if (rowsSet.size === 1) {
        const r = [...rowsSet][0];
        const outside = (rowOpen[r] || []).filter(i => regs[i] !== reg);
        if (outside.length > 0) {
          hints.push({
            tag: "Vùng màu chiếm trọn hàng",
            focusCells: outside,
            evidenceCells: cells,
            message: `Tất cả ô còn trống của ${QUEENS_COLOR_NAMES[reg]} đều nằm gọn trên hàng ${r + 1}. Vì linh thú của vùng đó bắt buộc thuộc hàng ${r + 1}, bạn có thể đánh dấu × vào các ô thuộc vùng màu khác trên cùng hàng này.`
          });
        }
      }
      const colsSet = new Set(cells.map(i => i % N));
      if (colsSet.size === 1) {
        const c = [...colsSet][0];
        const outside = (colOpen[c] || []).filter(i => regs[i] !== reg);
        if (outside.length > 0) {
          hints.push({
            tag: "Vùng màu chiếm trọn cột",
            focusCells: outside,
            evidenceCells: cells,
            message: `Tất cả ô còn trống của ${QUEENS_COLOR_NAMES[reg]} đều nằm gọn trên cột ${c + 1}. Vì linh thú của vùng đó bắt buộc thuộc cột ${c + 1}, bạn có thể đánh dấu × vào các ô thuộc vùng màu khác trên cùng cột này.`
          });
        }
      }
    }
    if (hints.length) return hints;

    // 6. Hàng hoặc cột chỉ còn ô trống nằm trong duy nhất 1 vùng màu
    for (let r = 0; r < N; r++) {
      const cells = rowOpen[r];
      if (!cells || cells.length < 2) continue;
      const rSet = new Set(cells.map(i => regs[i]));
      if (rSet.size === 1) {
        const reg = [...rSet][0];
        const outside = (regOpen[reg] || []).filter(i => Math.floor(i / N) !== r);
        if (outside.length > 0) {
          hints.push({
            tag: "Hàng khoá trọn vùng màu",
            focusCells: outside,
            evidenceCells: cells,
            message: `Mọi ô còn trống trên hàng ${r + 1} đều thuộc ${QUEENS_COLOR_NAMES[reg]}. Do đó linh thú của ${QUEENS_COLOR_NAMES[reg]} bắt buộc nằm trên hàng ${r + 1}, bạn có thể đánh dấu × vào phần còn lại của vùng màu này ở các hàng khác.`
          });
        }
      }
    }
    for (let c = 0; c < N; c++) {
      const cells = colOpen[c];
      if (!cells || cells.length < 2) continue;
      const rSet = new Set(cells.map(i => regs[i]));
      if (rSet.size === 1) {
        const reg = [...rSet][0];
        const outside = (regOpen[reg] || []).filter(i => (i % N) !== c);
        if (outside.length > 0) {
          hints.push({
            tag: "Cột khoá trọn vùng màu",
            focusCells: outside,
            evidenceCells: cells,
            message: `Mọi ô còn trống trên cột ${c + 1} đều thuộc ${QUEENS_COLOR_NAMES[reg]}. Do đó linh thú của ${QUEENS_COLOR_NAMES[reg]} bắt buộc nằm trên cột ${c + 1}, bạn có thể đánh dấu × vào phần còn lại của vùng màu này ở các cột khác.`
          });
        }
      }
    }
    if (hints.length) return hints;

    // 7. Loại trừ điểm chạm chung: ô bên ngoài xung đột với MỌI phương án trống của một vùng/hàng/cột nhỏ
    const candidateGroups = [];
    for (let reg = 0; reg < N; reg++) {
      if (regOpen[reg] && regOpen[reg].length >= 2 && regOpen[reg].length <= 5) {
        candidateGroups.push({ name: QUEENS_COLOR_NAMES[reg], cells: regOpen[reg] });
      }
    }
    for (let r = 0; r < N; r++) {
      if (rowOpen[r] && rowOpen[r].length >= 2 && rowOpen[r].length <= 4) {
        candidateGroups.push({ name: `hàng ${r + 1}`, cells: rowOpen[r] });
      }
    }
    for (let c = 0; c < N; c++) {
      if (colOpen[c] && colOpen[c].length >= 2 && colOpen[c].length <= 4) {
        candidateGroups.push({ name: `cột ${c + 1}`, cells: colOpen[c] });
      }
    }
    candidateGroups.sort((a, b) => a.cells.length - b.cells.length);

    for (const grp of candidateGroups) {
      const grpSet = new Set(grp.cells);
      const doomed = [];
      for (let x = 0; x < N * N; x++) {
        if (marks[x] !== 0 || grpSet.has(x)) continue;
        if (grp.cells.every(y => queensCellsConflict(N, regs, x, y))) {
          doomed.push(x);
        }
      }
      if (doomed.length > 0) {
        hints.push({
          tag: "Loại trừ vùng chạm góc chung",
          focusCells: doomed,
          evidenceCells: grp.cells,
          message: `Xét các ô trống của ${grp.name}: dù linh thú đứng ở bất kỳ ô nào trong nhóm đó thì các ô sát vách đang đánh dấu cũng đều bị chạm góc hoặc trùng hàng cột, nên chắc chắn có thể đánh dấu ×.`
        });
      }
    }
    if (hints.length) return hints;

    // 8. Tập con 2 vùng màu (hoặc 3 vùng màu) gói gọn trong đúng 2 (hoặc 3) hàng/cột
    const activeRegs = [];
    for (let reg = 0; reg < N; reg++) if (regOpen[reg] && regOpen[reg].length >= 2) activeRegs.push(reg);
    for (let a = 0; a < activeRegs.length; a++) {
      for (let b = a + 1; b < activeRegs.length; b++) {
        const rA = activeRegs[a], rB = activeRegs[b];
        const unionCells = [...regOpen[rA], ...regOpen[rB]];
        const rowsU = [...new Set(unionCells.map(i => Math.floor(i / N)))];
        if (rowsU.length === 2) {
          const outside = rowsU.flatMap(r => rowOpen[r] || []).filter(i => regs[i] !== rA && regs[i] !== rB);
          if (outside.length > 0) {
            hints.push({
              tag: "Cặp 2 vùng màu khoá 2 hàng",
              focusCells: outside,
              evidenceCells: unionCells,
              message: `Kết hợp ${QUEENS_COLOR_NAMES[rA]} và ${QUEENS_COLOR_NAMES[rB]}: toàn bộ ô trống của cả hai vùng chỉ nằm trong hàng ${rowsU[0] + 1} và hàng ${rowsU[1] + 1}. Hai linh thú của chúng sẽ chiếm đủ 2 hàng này nên các vùng khác trên 2 hàng đó đều có thể gạch ×.`
            });
          }
        }
        const colsU = [...new Set(unionCells.map(i => i % N))];
        if (colsU.length === 2) {
          const outside = colsU.flatMap(c => colOpen[c] || []).filter(i => regs[i] !== rA && regs[i] !== rB);
          if (outside.length > 0) {
            hints.push({
              tag: "Cặp 2 vùng màu khoá 2 cột",
              focusCells: outside,
              evidenceCells: unionCells,
              message: `Kết hợp ${QUEENS_COLOR_NAMES[rA]} và ${QUEENS_COLOR_NAMES[rB]}: toàn bộ ô trống của cả hai vùng chỉ nằm trong cột ${colsU[0] + 1} và cột ${colsU[1] + 1}. Hai linh thú của chúng sẽ chiếm đủ 2 cột này nên các vùng khác trên 2 cột đó đều có thể gạch ×.`
            });
          }
        }
      }
    }
    if (hints.length) return hints;

    // 9. Kiểm tra nếu người chơi lỡ đặt sai Linh thú hoặc gạch nhầm dấu × đè lên ô hợp lệ
    for (const petIdx of placed) {
      const r = Math.floor(petIdx / N), c = petIdx % N;
      if (p.solutionCols[r] !== c) {
        return [{
          tag: "Rà soát vị trí linh thú",
          focusCells: [petIdx],
          evidenceCells: [],
          message: `Một linh thú đặt theo phỏng đoán tại ${QUEENS_COLOR_NAMES[regs[petIdx]]} đang làm thu hẹp quá mức chỗ đứng của các vùng còn lại. Hãy kiểm tra xem linh thú này đã thực sự chắc chắn chưa.`
        }];
      }
    }
    for (let r = 0; r < N; r++) {
      const trueIdx = r * N + p.solutionCols[r];
      if (marks[trueIdx] === 1) {
        const reg = regs[trueIdx];
        const allRegCells = Array.from({ length: N * N }, (_, i) => i).filter(i => regs[i] === reg);
        return [{
          tag: "Kiểm tra lại dấu × đã gạch",
          focusCells: allRegCells,
          evidenceCells: [],
          message: `Trong ${QUEENS_COLOR_NAMES[reg]} có một dấu × đã vô tình gạch mất vị trí cần thiết. Hãy rà soát lại căn cứ loại trừ của các dấu × trong vùng màu này.`
        }];
      }
    }

    // 10. Điểm xuất phát suy luận giả định trên vùng nhỏ nhất còn lại
    if (activeRegs.length > 0) {
      activeRegs.sort((a, b) => regOpen[a].length - regOpen[b].length);
      const smallestReg = activeRegs[0];
      hints.push({
        tag: "Xuất phát từ vùng hẹp nhất",
        focusCells: regOpen[smallestReg],
        evidenceCells: [],
        message: `Hãy bắt đầu phân tích từ ${QUEENS_COLOR_NAMES[smallestReg]} (chỉ có ${regOpen[smallestReg].length} ô trống): thử đặt giả định linh thú vào từng ô để xem phương án nào sẽ làm một vùng màu nhỏ kế bên hết sạch chỗ đứng.`
      });
    }
    return hints;
  }

  function buildLinesRuleHints(p) {
    const N = p.size;
    const total = N * N;
    const visited = new Set(p.path);
    const head = p.path[p.path.length - 1];
    const nextNum = getNextExpectedLineNumber(p);
    const endIdx = p.nodeNumbers.findIndex(v => v === p.maxNum);
    const hints = [];

    const openAdj = (idx) => {
      const r = Math.floor(idx / N), c = idx % N;
      const list = [];
      if (r > 0 && !p.walls.has(edgeKey(idx, (r - 1) * N + c))) list.push((r - 1) * N + c);
      if (r < N - 1 && !p.walls.has(edgeKey(idx, (r + 1) * N + c))) list.push((r + 1) * N + c);
      if (c > 0 && !p.walls.has(edgeKey(idx, r * N + (c - 1)))) list.push(r * N + (c - 1));
      if (c < N - 1 && !p.walls.has(edgeKey(idx, r * N + (c + 1)))) list.push(r * N + (c + 1));
      return list;
    };

    const validNext = openAdj(head).filter(j => canStepLines(p, head, j));

    // 1. Đầu đường dẫn đã hết nước đi hợp lệ khi chưa đi kín bàn
    if (p.path.length < total && validNext.length === 0) {
      return [{
        tag: "Đầu đường dẫn bị kẹt",
        focusCells: [head],
        evidenceCells: p.path.slice(-Math.min(4, p.path.length)),
        message: `Từ đầu đường dẫn hiện tại không còn ô trống hợp lệ nào để đi tiếp (hoặc bị chặn bởi mốc số chưa tới lượt). Hãy kéo lùi đường dẫn lại vài ô để đổi hướng.`
      }];
    }

    // 2. Phần ô trống còn lại bị chia cắt thành 2 vùng cô lập không thông nhau
    const unvisited = [];
    for (let i = 0; i < total; i++) if (!visited.has(i)) unvisited.push(i);
    if (unvisited.length > 1) {
      const seen = new Set([unvisited[0]]);
      const queue = [unvisited[0]];
      for (let q = 0; q < queue.length; q++) {
        for (const nb of openAdj(queue[q])) {
          if (!visited.has(nb) && !seen.has(nb)) {
            seen.add(nb);
            queue.push(nb);
          }
        }
      }
      if (seen.size < unvisited.length) {
        const compA = [...seen];
        const compB = unvisited.filter(i => !seen.has(i));
        const isolated = compA.length <= compB.length ? compA : compB;
        return [{
          tag: "Ô trống bị chia cắt làm đôi",
          focusCells: isolated,
          evidenceCells: p.path.slice(-Math.min(5, p.path.length)),
          message: `Đường vẽ hiện tại đã ngăn cách các ô trống còn lại thành hai vùng rời nhau. Vì đường dẫn là một mạch liền đi kín mọi ô, hãy kéo lùi lại để nối thông qua vùng ô đang đánh dấu.`
        }];
      }
    }

    // 3. Kiểm tra ô trống bị dồn vào ngõ cụt (bậc kết nối không đủ để vừa đi vào vừa đi ra)
    const trapped = [];
    const headUrgent = [];
    for (const u of unvisited) {
      const avail = openAdj(u).filter(nb => !visited.has(nb) || nb === head);
      const isEnd = u === endIdx;
      const isAdjHead = avail.includes(head);
      if (isEnd) {
        if (avail.length === 0) trapped.push(u);
      } else {
        if (avail.length <= 1) {
          trapped.push(u);
        } else if (avail.length === 2 && isAdjHead && canStepLines(p, head, u)) {
          headUrgent.push(u);
        }
      }
    }
    if (trapped.length > 0) {
      const tr = Math.floor(trapped[0] / N) + 1, tc = (trapped[0] % N) + 1;
      return [{
        tag: "Phát hiện góc cụt bị bỏ sót",
        focusCells: trapped.slice(0, 3),
        evidenceCells: [head],
        message: `Ô trống ở hàng ${tr}, cột ${tc} hiện chỉ còn tối đa 1 mặt thông thoáng nên không thể vừa đi vào vừa đi ra được nữa. Hãy kéo lùi đường dẫn để vòng qua góc này trước.`
      }];
    }
    if (headUrgent.length >= 2) {
      return [{
        tag: "Hai góc hẹp cùng lúc quanh đầu dây",
        focusCells: headUrgent,
        evidenceCells: [head],
        message: `Quanh đầu đường dẫn đang có tới hai ô trống chỉ còn 1 lối thoát phụ. Đầu dây chỉ có thể rẽ vào một bên khiến bên kia thành ngõ cụt, hãy kéo lùi lại vài nhịp để đi gom chúng theo một chiều.`
      }];
    }

    // 4. Sát đầu dây có một ô hẹp bậc 2 mà nếu bỏ qua ngay lúc này sẽ biến thành ngõ cụt bậc 1
    if (headUrgent.length === 1 && validNext.length > 1) {
      hints.push({
        tag: "Ưu tiên ô dễ bị cô lập",
        focusCells: headUrgent,
        evidenceCells: [head],
        message: `Quan sát các ô trống sát đầu đường dẫn: ô đang đánh dấu bị vách và biên vây quanh nên hiện chỉ thông với đầu dây và 1 lối ra duy nhất. Nếu bạn rẽ hướng khác bỏ qua nó lúc này, ô đó sẽ bị cô lập thành ngõ cụt.`
      });
    }

    // 5. Đầu đường dẫn chỉ có duy nhất 1 hướng rẽ hợp lệ theo luật
    if (validNext.length === 1) {
      hints.push({
        tag: "Lối rẽ duy nhất từ đầu dây",
        focusCells: [head],
        evidenceCells: [],
        message: `Nhìn từ đầu đường dẫn hiện tại: sau khi trừ đi các hướng vướng vách đen, các ô đã đi qua và những mốc số chưa tới lượt, bạn chỉ còn đúng 1 hướng di chuyển hợp lệ.`
      });
    }
    if (hints.length) return hints;

    // 6. Nhận diện các ô góc / khe tường bậc 2 bắt buộc phải lượn qua trên đường tới mốc số kế tiếp
    const nextNodeIdx = p.nodeNumbers.findIndex(v => v === nextNum);
    const forcedCorridors = unvisited.filter(u => {
      if (u === endIdx) return false;
      const deg = openAdj(u).filter(nb => !visited.has(nb) || nb === head).length;
      return deg === 2;
    });

    if (forcedCorridors.length > 0) {
      forcedCorridors.sort((a, b) => {
        const da = Math.abs(Math.floor(a / N) - Math.floor(head / N)) + Math.abs((a % N) - (head % N));
        const db = Math.abs(Math.floor(b / N) - Math.floor(head / N)) + Math.abs((b % N) - (head % N));
        return da - db;
      });
      hints.push({
        tag: "Đi gom qua góc và khe tường",
        focusCells: forcedCorridors.slice(0, 2),
        evidenceCells: nextNodeIdx >= 0 ? [head, nextNodeIdx] : [head],
        message: `Mốc cần chạm tiếp theo là số ${nextNum}. Trước khi nối thẳng tới mốc ${nextNum}, hãy chú ý các ô góc hoặc sát vách chắn đang đánh dấu: chúng chỉ có đúng 2 mặt thông nhau nên đường dẫn bắt buộc phải quét qua đó để không bỏ sót ô.`
      });
    } else if (nextNodeIdx >= 0) {
      hints.push({
        tag: "Định hướng lộ trình kín lưới",
        focusCells: [head, nextNodeIdx],
        evidenceCells: [],
        message: `Mục tiêu tiếp theo là mốc số ${nextNum}. Vì đường dẫn phải phủ kín toàn bộ bàn chơi, hãy ưu tiên mở đường ôm sát rìa ngoài và vách chắn trên lộ trình tiến tới số ${nextNum} để giữ phần lòng bàn luôn thông thoáng.`
      });
    }

    return hints;
  }

  window.rsBrainHint = function () {
    if (!state.hintReady || state.modalView !== "play") return;
    const sess = getActiveSession();
    const p = sess.puzzle;
    if (!p) return;

    let candidates = [];
    if (state.selectedGame === "sudoku") candidates = buildSudokuRuleHints(p);
    else if (state.selectedGame === "tango") candidates = buildTangoRuleHints(p);
    else if (state.selectedGame === "queens") candidates = buildQueensRuleHints(p);
    else if (state.selectedGame === "lines") candidates = buildLinesRuleHints(p);

    if (!candidates.length) return;

    const sameCycle = Boolean(state.activeHint && state.activeHint.gameKey === state.selectedGame);
    state.hintCycle = sameCycle ? (state.hintCycle + 1) % candidates.length : 0;
    const chosen = candidates[state.hintCycle];

    if (!sameCycle) sess.hintsUsed += 1;
    sfxEngine.tap();

    if (state.selectedGame === "sudoku" && typeof chosen.selectIdx === "number" && chosen.selectIdx >= 0) {
      p.selectedIdx = chosen.selectIdx;
    }

    state.activeHint = {
      gameKey: state.selectedGame,
      tag: chosen.tag || "Gợi ý tư duy",
      message: chosen.message,
      focusCells: chosen.focusCells || [],
      evidenceCells: chosen.evidenceCells || [],
      focusClue: chosen.focusClue || null
    };
    state.hintMessage = chosen.message;
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainSudokuSelect = function (idx) {
    const sess = getActiveSession();
    if (!sess.puzzle) return;
    sess.puzzle.selectedIdx = idx;
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainSudokuToggleNotes = function () {
    const sess = getActiveSession();
    if (!sess.puzzle) return;
    sess.puzzle.notesMode = !sess.puzzle.notesMode;
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainSudokuDigit = function (d) {
    const sess = getActiveSession();
    const p = sess.puzzle;
    if (!p || p.selectedIdx < 0) return;
    const idx = p.selectedIdx;
    if (p.givens[idx] !== 0) return;

    sess.undoStack.push({ grid: p.grid.slice(), notes: p.notes.slice() });
    clearActiveHint();

    if (p.notesMode) {
      p.grid[idx] = 0;
      p.notes[idx] ^= (1 << d);
    } else {
      p.grid[idx] = p.grid[idx] === d ? 0 : d;
      p.notes[idx] = 0;
      if (p.grid[idx] === d) {
        const r = Math.floor(idx / 6), c = idx % 6, b = sudokuBoxIdx(r, c);
        for (let j = 0; j < 36; j++) {
          const r2 = Math.floor(j / 6), c2 = j % 6;
          if (r === r2 || c === c2 || sudokuBoxIdx(r2, c2) === b) {
            p.notes[j] &= ~(1 << d);
          }
        }
      }
    }
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainSudokuErase = function () {
    const sess = getActiveSession();
    const p = sess.puzzle;
    if (!p || p.selectedIdx < 0 || p.givens[p.selectedIdx] !== 0) return;
    sess.undoStack.push({ grid: p.grid.slice(), notes: p.notes.slice() });
    clearActiveHint();
    p.grid[p.selectedIdx] = 0;
    p.notes[p.selectedIdx] = 0;
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainTangoTap = function (idx) {
    const sess = getActiveSession();
    const p = sess.puzzle;
    if (!p || p.givens[idx] !== 0) return;
    sess.undoStack.push(p.grid.slice());
    p.grid[idx] = (p.grid[idx] + 1) % 3;
    state.lastAnimatedCell = p.grid[idx] !== 0 ? { gameKey: "tango", idx } : null;
    clearActiveHint();
    saveSessionsToStorage();
    renderModal();
  };

  window.rsBrainToggleQueensAutoX = function (checked) {
    const sess = getActiveSession();
    if (!sess.puzzle) return;
    sess.puzzle.autoMarkX = Boolean(checked);
    scheduleFeedback();
    saveSessionsToStorage();
  };

  function ensureGamesStudioModal() {
    let dlg = document.getElementById("rsGamesStudioModal");
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.id = "rsGamesStudioModal";
    dlg.className = "bg-studio-embed-modal";
    dlg.setAttribute("aria-label", "RE:SEARCH Games");
    dlg.innerHTML = `<iframe id="rsGamesStudioIframe" title="RE:SEARCH Games" allow="clipboard-write; fullscreen"></iframe>`;
    dlg.addEventListener("close", () => {
      const frame = dlg.querySelector("#rsGamesStudioIframe");
      if (frame) frame.src = "about:blank";
      document.body.classList.remove("is-game-fullscreen");
      try { fetchBrainGamesState(); } catch (_) {}
    });
    document.body.appendChild(dlg);
    window.addEventListener("message", (ev) => {
      if (ev?.data?.type === "rs-games-close" && dlg.open) {
        dlg.close();
      }
    });
    return dlg;
  }

  window.rsOpenGamesStudio = async function (gameKey = "blocks") {
    const key = gameKey === "merge" ? "merge" : "blocks";
    let targetUrl = `/games/?game=${encodeURIComponent(key)}`;
    const sess = window.session || (typeof getCachedUser === "function" ? getCachedUser() : null);
    try {
      if (typeof window.requestAPI === "function") {
        const res = await window.requestAPI("/api/games/handoff", {
          method: "POST",
          body: JSON.stringify({ game: key })
        });
        if (res?.gamesUrl) targetUrl = res.gamesUrl;
      }
    } catch (_) {}
    const sep = targetUrl.includes("?") ? "&" : "?";
    targetUrl = `${targetUrl}${sep}embed=1`;

    const bgDlg = document.getElementById("brainGamesModal");
    if (bgDlg?.open) bgDlg.close();
    const dlg = ensureGamesStudioModal();
    const frame = dlg.querySelector("#rsGamesStudioIframe");
    if (frame) {
      frame.onload = () => {
        const cur = window.session || sess;
        if (!cur?.id || !frame.contentWindow) return;
        try {
          frame.contentWindow.postMessage({
            type: "rs-games-host-profile",
            user: {
              id: cur.id,
              displayName: cur.displayName || "Người chơi",
              avatar: cur.initials || cur.avatar || "",
              role: cur.role || "student",
              avatarFrame: cur.avatarFrame || "default",
              streakTier: Number(cur.streakTier || 0),
            }
          }, "*");
        } catch (_) {}
      };
      frame.src = targetUrl;
    }
    document.body.classList.add("is-game-fullscreen");
    if (!dlg.open) dlg.showModal();
  };

  window.rsBrainCopyVictoryScore = function () {
    const meta = GAME_META[state.selectedGame] || GAME_META.sudoku;
    const gStat = state.server?.games?.[meta.key] || {};
    const solveSec = gStat.todaySeconds ?? state.sessions[meta.key]?.elapsedSeconds ?? 1;
    const bestSec = gStat.bestSeconds;
    const isRecord = bestSec != null && solveSec <= bestSec;
    const recNote = isRecord ? `, lập kỷ lục cá nhân mới (${formatDuration(bestSec)})` : bestSec != null ? `, kỷ lục cá nhân là ${formatDuration(bestSec)}` : "";
    const text = `Mình đã hoàn thành chỉ trong ${formatDuration(solveSec)} từ trò chơi ${meta.name}${recNote}, mau chơi cùng mình tại https://research.id.vn/#games/${meta.key}`;
    if (typeof window.copyRawText === "function") {
      window.copyRawText(text, "Đã sao chép kết quả!");
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => window.toast?.("Đã sao chép kết quả!"));
    }
  };

  document.addEventListener("keydown", (ev) => {
    const dlg = document.getElementById("brainGamesModal");
    if (!dlg || !dlg.open || state.modalView !== "play" || state.selectedGame !== "sudoku") return;
    const sess = state.sessions.sudoku;
    if (!sess?.puzzle) return;
    if (ev.key >= "1" && ev.key <= "6") {
      ev.preventDefault();
      window.rsBrainSudokuDigit(Number(ev.key));
    } else if (ev.key === "Backspace" || ev.key === "Delete") {
      ev.preventDefault();
      window.rsBrainSudokuErase();
    } else if (ev.key.toLowerCase() === "n") {
      ev.preventDefault();
      window.rsBrainSudokuToggleNotes();
    } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(ev.key)) {
      ev.preventDefault();
      const cur = Math.max(0, sess.puzzle.selectedIdx);
      let r = Math.floor(cur / 6), c = cur % 6;
      if (ev.key === "ArrowUp") r = (r + 5) % 6;
      if (ev.key === "ArrowDown") r = (r + 1) % 6;
      if (ev.key === "ArrowLeft") c = (c + 5) % 6;
      if (ev.key === "ArrowRight") c = (c + 1) % 6;
      window.rsBrainSudokuSelect(r * 6 + c);
    }
  });

  window.refreshResearchBrainGames = fetchBrainGamesState;
  window.rsBrainRefresh = fetchBrainGamesState;
  window.rsBrainGetServerArcadeBest = (key, size) => {
    const bucket = state.server?.arcade?.[key];
    if (!bucket) return 0;
    return size ? Number(bucket.bySize?.[size] || 0) : Number(bucket.bestScore || 0);
  };
  window.rsBrainNotifyArcadeRecord = (key, size, score) => {
    if (!state.server) state.server = {};
    if (!state.server.arcade) {
      state.server.arcade = {
        merge: { bestScore: 0, bestSize: 4, bySize: {} },
        blocks: { bestScore: 0, bestSize: 8, bySize: {} }
      };
    }
    const bucket = state.server.arcade[key];
    if (!bucket) return;
    const sc = Math.max(0, Number(score) || 0);
    bucket.bySize[size] = Math.max(Number(bucket.bySize[size] || 0), sc);
    if (sc > Number(bucket.bestScore || 0)) {
      bucket.bestScore = sc;
      bucket.bestSize = size;
    }
    renderHandbookBentoCard();
  };
  window.rsBrainAccountChanged = () => {
    if (state.owner === window.session?.id) return;
    document.getElementById("brainGamesModal")?.close();
    syncOwner();
    if (document.getElementById("handbook")?.classList.contains("active-page")) fetchBrainGamesState();
  };
  window.addEventListener("pagehide", stopTimer);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopTimer();
    else if (state.localDay !== localDay()) {
      if (document.getElementById("brainGamesModal")?.open) window.rsBrainOpenModal();
      else syncOwner();
    } else if (state.modalView === "play" && document.getElementById("brainGamesModal")?.open) startTimer();
  });
  function boot() {
    const dlg = document.getElementById("brainGamesModal");
    if (dlg) {
      dlg.addEventListener("close", () => {stopTimer(); window.rsArcadeClose();});
      if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
        let downOut = false;
        const isOut = (e) => {
          const r = dlg.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        dlg.addEventListener("pointerdown", (e) => { downOut = isOut(e); });
        dlg.addEventListener("pointerup", (e) => { if (downOut && isOut(e)) dlg.close(); });
      }
    }
    renderHandbookBentoCard();
    if (document.getElementById("handbook")?.classList.contains("active-page")) {
      fetchBrainGamesState();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
