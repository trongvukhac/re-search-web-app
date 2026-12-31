(function () {
  "use strict";

  const E = window.RSGamesEngine;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  const params = new URLSearchParams(location.search);
  const isCustomProd = location.hostname === "research.id.vn" || location.hostname === "www.research.id.vn";
  const API_BASE = (params.get("api") || (location.hostname.endsWith(".pages.dev") ? "https://re-search.fly.dev" : location.origin)).replace(/\/+$/, "");
  const WS_ORIGIN = params.get("api")
    ? API_BASE
    : (location.hostname.endsWith(".pages.dev") || isCustomProd)
      ? "https://re-search.fly.dev"
      : location.origin;
  const WS_BASE = WS_ORIGIN.replace(/^http/i, "ws") + "/ws/games";

  const PIECE_COLORS = ["", "#f43f5e", "#0ea5e9", "#f59e0b", "#22c55e", "#a855f7", "#f97316"];

  const appState = {
    token: sessionStorage.getItem("rs_games_token") || "",
    user: null,
    records: { merge: {}, blocks: {} },
    stats: { wins: 0, losses: 0, draws: 0, total: 0 },
    gameKey: params.get("game") === "merge" ? "merge" : "blocks",
    opponentType: "bot",
    mode: "survival",
    durationSec: 120,
    boardSize: 8,
    difficulty: "medium",
    soundOn: localStorage.getItem("rs_games_sound") !== "0",
    vfxOn: localStorage.getItem("rs_games_vfx") !== "0",
    bgmMode: "none",
    readyLocked: false,
    readyTimers: [],
    finishShowing: false,
    finishTimers: [],
    finishCleanup: null,
    rescueDeadline: 0,
    lastFxTickAt: 0,
    ws: null,
    matchId: null,
    matchTimerInterval: 0,
    queueCountdownInterval: 0,
    virtualQueueTimer: 0,
    matchTipInterval: 0,
    matchTipDeck: [],
    matchTipIdx: 0,
    matchFoundTimer: 0,
    matchFoundInterval: 0,
    pvpFailCount: Number(sessionStorage.getItem("rs_games_pvp_fails") || 0),
    isVirtualPvp: false,
    botInterval: 0,
    fxInterval: 0,
    timeLeftSec: 0,
    game: null,
    botGame: null,
    opponentProfile: { displayName: "Máy", avatar: "🤖" },
    opponentScore: 0,
    opponentCells: [],
    opponentFrozen: [],
    opponentShield: false,
    opponentFog: false,
    opponentStealth: false,
    opponentFever: false,
    lastOppBoardSig: "",
    lastOppMiniSig: "",
    lastOppModalSig: "",
    lastBotStatusSig: "",
    selectedSlot: -1,
    armedHammer: false,
    armedAttack: null,
    cooldowns: {},
    matchOverSent: false,
    lastResult: null,
    drag: null,
  };

  let toastTimer = 0;
  function showToast(msg) {
    const el = $("#gsToast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  function syncVfxUi() {
    document.body.classList.toggle("gs-vfx-off", !appState.vfxOn);
    $("#gsVfxBtn")?.classList.toggle("is-muted", !appState.vfxOn);
  }

  // ==================== VFX ENGINE ====================
  function getCellCenterPct(idx, n) {
    const r = Math.floor(idx / n);
    const c = idx % n;
    return {
      x: ((c + 0.5) / n) * 100,
      y: ((r + 0.5) / n) * 100,
    };
  }

  function addFxNode(layer, el, ttlMs = 900) {
    if (!layer || !appState.vfxOn) return;
    layer.appendChild(el);
    setTimeout(() => el.remove(), ttlMs);
  }

  function spawnFxFloat(layerId, text, color = "#fef08a", opts = {}) {
    if (!appState.vfxOn) return;
    const layer = $(layerId);
    if (!layer) return;
    const el = document.createElement("div");
    el.className = `gs-fx-float${opts.big ? " is-big" : ""}`;
    el.textContent = text;
    el.style.setProperty("--fx-c", color);
    if (typeof opts.x === "number") el.style.left = `${opts.x}%`;
    if (typeof opts.y === "number") el.style.top = `${opts.y}%`;
    addFxNode(layer, el, 900);
  }

  function spawnFxRing(layerId, color = "#fde047", x = 50, y = 50) {
    if (!appState.vfxOn) return;
    const layer = $(layerId);
    if (!layer) return;
    const el = document.createElement("div");
    el.className = "gs-fx-ring";
    el.style.setProperty("--fx-c", color);
    el.style.left = `${x}%`;
    el.style.top = `${y}%`;
    addFxNode(layer, el, 520);
  }

  function spawnFxSparks(layerId, color = "#fde047", count = 10, ox = 50, oy = 50) {
    if (!appState.vfxOn) return;
    const layer = $(layerId);
    if (!layer) return;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 34 + Math.random() * 58;
      const el = document.createElement("i");
      el.className = "gs-fx-spark";
      el.style.setProperty("--fx-c", color);
      el.style.setProperty("--ox", `${ox}%`);
      el.style.setProperty("--oy", `${oy}%`);
      el.style.setProperty("--dx", `${Math.round(Math.cos(ang) * dist)}px`);
      el.style.setProperty("--dy", `${Math.round(Math.sin(ang) * dist)}px`);
      addFxNode(layer, el, 560);
    }
  }

  function spawnLineSweeps(layerId, rows, cols, n) {
    if (!appState.vfxOn) return;
    const layer = $(layerId);
    if (!layer) return;
    for (const r of rows || []) {
      const el = document.createElement("div");
      el.className = "gs-fx-sweep";
      el.style.left = "0";
      el.style.right = "0";
      el.style.top = `${(r / n) * 100}%`;
      el.style.height = `${100 / n}%`;
      addFxNode(layer, el, 380);
    }
    for (const c of cols || []) {
      const el = document.createElement("div");
      el.className = "gs-fx-sweep is-col";
      el.style.top = "0";
      el.style.bottom = "0";
      el.style.left = `${(c / n) * 100}%`;
      el.style.width = `${100 / n}%`;
      addFxNode(layer, el, 380);
    }
  }

  function shakeCabinet(sel, heavy = false) {
    if (!appState.vfxOn) return;
    const el = $(sel);
    if (!el) return;
    const cls = heavy ? "is-shake-heavy" : "is-shake-light";
    el.classList.remove("is-shake-light", "is-shake-heavy");
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function spawnShieldBlockVfx(layerId, cabinetSel, perfectParry = false) {
    if (!appState.vfxOn) return;
    const layer = $(layerId);
    if (!layer) return;
    const dome = document.createElement("div");
    dome.className = `gs-fx-shield-block${perfectParry ? " is-parry" : ""}`;
    dome.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6 10 14v16c0 14 9 23 22 28 13-5 22-14 22-28V14L32 6z" fill="${perfectParry ? "rgba(253,224,71,0.34)" : "rgba(52,211,153,0.34)"}" stroke="${perfectParry ? "#fef08a" : "#6ee7b7"}" stroke-width="3.5" stroke-linejoin="round"/><path d="M22 31l7 7 14-16" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    addFxNode(layer, dome, 620);
    spawnFxRing(layerId, perfectParry ? "#fde047" : "#34d399");
    setTimeout(() => spawnFxRing(layerId, "#6ee7b7"), 90);
    spawnFxSparks(layerId, perfectParry ? "#fef08a" : "#6ee7b7", perfectParry ? 22 : 16);
    if (cabinetSel) shakeCabinet(cabinetSel, false);
    spawnFxFloat(
      layerId,
      perfectParry ? "PHẢN CHẶN +20⚡" : "KHIÊN CHẮN!",
      perfectParry ? "#fef08a" : "#6ee7b7",
      { big: true }
    );
  }

  function getAudioCtx() {
    if (!appState.soundOn) return null;
    try {
      const ctx = getAudioCtx._ctx || (getAudioCtx._ctx = new (window.AudioContext || window.webkitAudioContext)());
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  }

  function playTone(freq, dur = 0.08, type = "sine", vol = 0.05, delay = 0) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    } catch {}
  }

  // ==================== ADAPTIVE BGM & SFX ENGINE ====================
  const BGM_TRACKS = {
    lobby: { src: "./assets/audio/bgm-lobby.m4a", vol: 0.16, loop: true },
    battleMain: { src: "./assets/audio/bgm-battle-main.m4a", vol: 0.18, loop: true },
    battleClimax: { src: "./assets/audio/bgm-battle-climax.m4a", vol: 0.22, loop: false },
  };
  const bgmPool = {};
  const bgmFades = {};
  const bgmOpIds = {};
  let bgmNeedsUnlock = false;
  let bgmDuckRatio = 1;
  let bgmDuckTimer = 0;
  let clockAudio = null;

  const SFX_FILE_MAP = {
    victory: { src: "./assets/audio/victory.mp3", vol: 0.72 },
    readyFight: { src: "./assets/audio/sfx-ready-fight.m4a", vol: 0.85 },
    fog: { src: "./assets/audio/sfx-freeze.m4a", vol: 0.88, duckMs: 1400 },
    freeze: { src: "./assets/audio/sfx-charge.m4a", vol: 0.82, duckMs: 1200 },
    shieldBlock: { src: "./assets/audio/sfx-shield-block.m4a", vol: 0.85, duckMs: 1200 },
    hazard: { src: "./assets/audio/sfx-hazard.m4a", vol: 0.86, duckMs: 900 },
  };
  const sfxPool = {};

  function getEffectiveBgmVol(key) {
    return (BGM_TRACKS[key]?.vol || 0) * bgmDuckRatio;
  }

  function resetBgmDuck() {
    clearTimeout(bgmDuckTimer);
    bgmDuckTimer = 0;
    bgmDuckRatio = 1;
  }

  function duckBgm(holdMs = 950, ratio = 0.32) {
    if (!appState.soundOn || appState.bgmMode === "none" || appState.finishShowing) return;
    const key = appState.bgmMode;
    const el = bgmPool[key];
    if (!el || el.paused) return;
    bgmDuckRatio = Math.min(bgmDuckRatio, ratio);
    fadeBgmTo(key, getEffectiveBgmVol(key), 90, false);
    clearTimeout(bgmDuckTimer);
    bgmDuckTimer = setTimeout(() => {
      bgmDuckTimer = 0;
      bgmDuckRatio = 1;
      if (appState.soundOn && appState.bgmMode !== "none" && !appState.finishShowing && bgmPool[appState.bgmMode] && !bgmPool[appState.bgmMode].paused) {
        fadeBgmTo(appState.bgmMode, getEffectiveBgmVol(appState.bgmMode), 360, false);
      }
    }, holdMs);
  }

  function getBgmEl(key) {
    if (!BGM_TRACKS[key]) return null;
    if (!bgmPool[key]) {
      const a = new Audio(BGM_TRACKS[key].src);
      a.loop = BGM_TRACKS[key].loop !== false;
      a.preload = "auto";
      a.volume = 0;
      bgmPool[key] = a;
    }
    return bgmPool[key];
  }

  function stopClockTicking() {
    if (!clockAudio) return;
    try {
      clockAudio.pause();
      clockAudio.currentTime = 0;
      clockAudio.playbackRate = 1;
    } catch {}
  }

  function syncClockTicking() {
    const active =
      appState.soundOn &&
      appState.mode === "timed" &&
      !appState.readyLocked &&
      !appState.matchOverSent &&
      !appState.finishShowing &&
      appState.timeLeftSec > 0 &&
      appState.timeLeftSec <= 15 &&
      $("#viewArena")?.classList.contains("is-active");
    if (!active) {
      stopClockTicking();
      return;
    }
    if (!clockAudio) {
      clockAudio = new Audio("./assets/audio/sfx-clock-tick.m4a");
      clockAudio.loop = true;
      clockAudio.preload = "auto";
    }
    const p = Math.max(0, Math.min(1, (15 - appState.timeLeftSec) / 14));
    clockAudio.playbackRate = Number((0.95 + p * 1.05).toFixed(2));
    clockAudio.volume = Math.min(0.68, 0.34 + p * 0.34);
    if (clockAudio.paused) {
      clockAudio.play().catch(() => {});
    }
  }

  function fadeBgmTo(key, targetVol, fadeMs = 600, pauseOnZero = false) {
    const el = bgmPool[key];
    if (!el) return;
    if (bgmFades[key]) {
      clearInterval(bgmFades[key]);
      bgmFades[key] = 0;
    }
    const startVol = el.volume;
    const steps = Math.max(1, Math.round(fadeMs / 30));
    let step = 0;
    if (fadeMs <= 30) {
      el.volume = Math.max(0, Math.min(1, targetVol));
      if (pauseOnZero && targetVol <= 0.001) el.pause();
      return;
    }
    bgmFades[key] = setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (t >= 1) {
        clearInterval(bgmFades[key]);
        bgmFades[key] = 0;
        if (pauseOnZero && targetVol <= 0.001) el.pause();
      }
    }, 30);
  }

  function setBgm(targetKey, fadeMs = 650) {
    const key = BGM_TRACKS[targetKey] ? targetKey : "none";
    appState.bgmMode = key;
    if (key === "none" || !appState.soundOn) {
      resetBgmDuck();
    }
    for (const k of Object.keys(BGM_TRACKS)) {
      bgmOpIds[k] = (bgmOpIds[k] || 0) + 1;
      if (k !== key || !appState.soundOn) {
        if (bgmPool[k]) fadeBgmTo(k, 0, fadeMs, true);
      }
    }
    if (!appState.soundOn || key === "none") return;
    const el = getBgmEl(key);
    if (!el) return;
    if (bgmFades[key]) {
      clearInterval(bgmFades[key]);
      bgmFades[key] = 0;
    }
    const opId = bgmOpIds[key];
    const p = el.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        bgmNeedsUnlock = false;
        if (bgmOpIds[key] !== opId) return;
        if (appState.bgmMode === key && appState.soundOn && !document.hidden) {
          fadeBgmTo(key, getEffectiveBgmVol(key), fadeMs, false);
        } else {
          fadeBgmTo(key, 0, 200, true);
        }
      }).catch(() => {
        if (bgmOpIds[key] === opId) bgmNeedsUnlock = true;
      });
    } else {
      fadeBgmTo(key, getEffectiveBgmVol(key), fadeMs, false);
    }
  }

  function syncBgmWithSoundToggle() {
    if (!appState.soundOn) {
      resetBgmDuck();
      stopClockTicking();
      for (const k of Object.keys(BGM_TRACKS)) {
        if (bgmPool[k]) fadeBgmTo(k, 0, 180, true);
      }
      return;
    }
    if (appState.bgmMode && appState.bgmMode !== "none") {
      setBgm(appState.bgmMode, 350);
    } else if ($("#viewLobby")?.classList.contains("is-active") || $("#viewSetup")?.classList.contains("is-active") || $("#viewMatch")?.classList.contains("is-active")) {
      setBgm("lobby", 350);
    } else if ($("#viewArena")?.classList.contains("is-active") && appState.game && !appState.game.over) {
      setBgm("battleMain", 350);
    }
    syncClockTicking();
  }

  function syncArenaBgmIntensity() {
    const g = appState.game;
    if (!g || g.over || appState.readyLocked || appState.finishShowing || !$("#viewArena")?.classList.contains("is-active")) return;
    const now = Date.now();
    const timedSprint = appState.mode === "timed" && appState.timeLeftSec > 0 && appState.timeLeftSec <= 34;
    let survivalDanger = false;
    if (appState.mode === "survival") {
      if (g.gameKey === "blocks") {
        let filled = 0;
        for (let i = 0; i < g.cells.length; i++) if (g.cells[i]) filled += 1;
        survivalDanger = filled / Math.max(1, g.cells.length) >= 0.62;
      } else {
        let maxTile = 0, empties = 0;
        for (let i = 0; i < g.cells.length; i++) {
          const v = g.cells[i] || 0;
          if (v === 0) empties += 1;
          else if (v > maxTile) maxTile = v;
        }
        survivalDanger = maxTile >= 256 || empties <= 3;
      }
      if (!survivalDanger && now - (appState.matchStartedAt || now) >= 75000 && g.score >= 1200) {
        survivalDanger = true;
      }
    }
    const desired = timedSprint || survivalDanger ? "battleClimax" : "battleMain";
    if (appState.bgmMode !== desired) {
      setBgm(desired, 650);
    }
  }

  function playSfxFile(key, fallbackFn) {
    const def = SFX_FILE_MAP[key];
    if (!def) {
      fallbackFn();
      return;
    }
    if (def.duckMs) duckBgm(def.duckMs, 0.32);
    try {
      let slots = sfxPool[key];
      if (!slots) {
        const a0 = new Audio(def.src);
        a0.preload = "auto";
        const a1 = new Audio(def.src);
        a1.preload = "auto";
        slots = [a0, a1];
        sfxPool[key] = slots;
      }
      const clip = slots.find((a) => a.paused || a.ended) || slots[0];
      clip.currentTime = 0;
      clip.volume = def.vol;
      const pr = clip.play();
      if (pr && typeof pr.catch === "function") pr.catch(fallbackFn);
    } catch {
      fallbackFn();
    }
  }

  function playSfx(kind, combo = 0) {
    if (!appState.soundOn) return;
    if (kind === "snap") {
      playTone(300, 0.055, "triangle", 0.11);
      playTone(430, 0.04, "sine", 0.07, 0.02);
    } else if (kind === "merge") {
      const base = Math.min(820, 420 + combo * 45);
      playTone(base, 0.09, "triangle", 0.13);
      playTone(base * 1.25, 0.08, "sine", 0.09, 0.04);
    } else if (kind === "clear") {
      duckBgm(450, 0.55);
      playTone(523, 0.1, "triangle", 0.14, 0);
      playTone(659, 0.1, "triangle", 0.14, 0.05);
      playTone(784, 0.14, "sine", 0.16, 0.1);
    } else if (kind === "freeze") {
      playSfxFile("freeze", () => {
        playTone(1180, 0.09, "sine", 0.11, 0);
        playTone(860, 0.14, "triangle", 0.12, 0.04);
      });
    } else if (kind === "fog") {
      playSfxFile("fog", () => {
        const ctx = getAudioCtx();
        if (!ctx) return;
        try {
          const len = Math.floor(ctx.sampleRate * 0.25);
          const buf = ctx.createBuffer(1, len, ctx.sampleRate);
          const ch = buf.getChannelData(0);
          for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const flt = ctx.createBiquadFilter();
          flt.type = "lowpass";
          flt.frequency.value = 620;
          const gain = ctx.createGain();
          gain.gain.value = 0.12;
          src.connect(flt);
          flt.connect(gain);
          gain.connect(ctx.destination);
          src.start();
        } catch {}
      });
    } else if (kind === "hazard") {
      playSfxFile("hazard", () => {
        playTone(165, 0.18, "sawtooth", 0.14, 0);
        playTone(110, 0.22, "square", 0.11, 0.06);
      });
    } else if (kind === "shield") {
      duckBgm(650, 0.42);
      playTone(540, 0.11, "sine", 0.15, 0);
      playTone(720, 0.16, "triangle", 0.14, 0.05);
    } else if (kind === "shieldBlock") {
      playSfxFile("shieldBlock", () => {
        playTone(587, 0.09, "triangle", 0.14, 0);
        playTone(880, 0.14, "sine", 0.15, 0.05);
      });
    } else if (kind === "parry") {
      playSfxFile("shieldBlock", () => {
        playTone(784, 0.1, "sine", 0.14, 0);
        playTone(1046, 0.12, "triangle", 0.15, 0.04);
        playTone(1318, 0.2, "sine", 0.16, 0.09);
      });
    } else if (kind === "hammer") {
      duckBgm(600, 0.42);
      playTone(260, 0.08, "square", 0.15, 0);
      playTone(140, 0.12, "sawtooth", 0.13, 0.03);
    } else if (kind === "readyFight") {
      playSfxFile("readyFight", () => {
        playTone(440, 0.12, "triangle", 0.13, 0);
        playTone(554, 0.12, "triangle", 0.13, 0.08);
        playTone(659, 0.16, "sine", 0.14, 0.16);
        playTone(523, 0.12, "sawtooth", 0.11, 0.72);
        playTone(784, 0.2, "triangle", 0.16, 0.76);
      });
    } else if (kind === "victory") {
      playSfxFile("victory", () => {
        playTone(523, 0.14, "triangle", 0.15, 0);
        playTone(659, 0.14, "triangle", 0.15, 0.1);
        playTone(784, 0.22, "sine", 0.17, 0.2);
      });
    } else if (kind === "defeat") {
      playTone(320, 0.18, "sawtooth", 0.13, 0);
      playTone(240, 0.22, "sawtooth", 0.13, 0.12);
      playTone(170, 0.34, "triangle", 0.15, 0.24);
    } else if (kind === "matchFound") {
      playTone(523, 0.1, "triangle", 0.14, 0);
      playTone(659, 0.1, "triangle", 0.14, 0.07);
      playTone(784, 0.12, "triangle", 0.16, 0.14);
      playTone(1046, 0.2, "sine", 0.18, 0.22);
    } else if (kind === "tick") {
      playTone(680, 0.05, "triangle", 0.10, 0);
    }
  }

  function setView(id) {
    $$(".gs-view").forEach((v) => v.classList.toggle("is-active", v.id === id));
    if (id !== "viewArena") stopClockTicking();
    if (id === "viewLobby" || id === "viewSetup") {
      setBgm("lobby", 500);
    } else if (id === "viewMatch" && !$("#viewMatch")?.classList.contains("is-matched")) {
      setBgm("lobby", 400);
    }
  }

  const LEGACY_AVATAR_FRAME_MAP = {
    sakura: "streak_2",
    ice: "streak_3",
    stars: "streak_4",
    gold: "streak_5",
    thung_lung_suong_thu: "streak_6",
    thien_ha_huyen_ao: "streak_7",
    pha_le_hoang_gia: "streak_8",
    leaves: "basic_emerald",
  };

  function normalizeAvatarFrameId(raw) {
    if (!raw || raw === "auto") return "default";
    const trimmed = String(raw).trim();
    if (!trimmed) return "default";
    return LEGACY_AVATAR_FRAME_MAP[trimmed] || trimmed;
  }

  function resolveAvatarVisual(streakTier, role = "", avatarFrame = "default") {
    const t = Number(streakTier) || 0;
    const isAdmin = role === "admin";
    const af = normalizeAvatarFrameId(avatarFrame);
    if (af === "default") {
      return { tierClass: t >= 2 ? `avatar-tier-${t}` : "", ringId: "", isTeal: !isAdmin && role !== "guest" };
    }
    if (af === "none") {
      return { tierClass: "", ringId: "", isTeal: !isAdmin && role !== "guest" };
    }
    const m = af.match(/^streak_([2-8])$/);
    if (m) {
      return { tierClass: `avatar-tier-${m[1]}`, ringId: "", isTeal: !isAdmin && role !== "guest" };
    }
    return { tierClass: "", ringId: af, isTeal: !isAdmin && role !== "guest" };
  }

  function applyResearchAvatar(el, profile, fallbackEmoji = "👤") {
    if (!el) return;
    el.classList.remove(
      "is-teal",
      "is-guest",
      "is-opp-placeholder",
      "avatar-tier-2",
      "avatar-tier-3",
      "avatar-tier-4",
      "avatar-tier-5",
      "avatar-tier-6",
      "avatar-tier-7",
      "avatar-tier-8"
    );
    el.removeAttribute("data-frame-ring");

    const rawAvatar = String(profile?.avatar || profile?.initials || "").trim();
    if (!profile || profile.role === "guest") {
      el.classList.add("is-guest");
      el.textContent = rawAvatar || fallbackEmoji;
      return;
    }

    const vis = resolveAvatarVisual(profile.streakTier, profile.role, profile.avatarFrame);
    if (vis.isTeal) el.classList.add("is-teal");
    if (vis.tierClass) el.classList.add(vis.tierClass);
    if (vis.ringId) el.setAttribute("data-frame-ring", vis.ringId);

    const isImg = /^(\/|https?:\/\/|data:image\/)/i.test(rawAvatar);
    if (isImg) {
      const img = document.createElement("img");
      img.className = "gs-avatar-img";
      img.alt = "";
      img.src = rawAvatar.startsWith("/") && !rawAvatar.startsWith("//") && API_BASE !== location.origin
        ? `${API_BASE}${rawAvatar}`
        : rawAvatar;
      el.textContent = "";
      el.appendChild(img);
    } else {
      el.textContent = rawAvatar || fallbackEmoji;
    }
  }

  function isAllowedParentOrigin(origin) {
    if (!origin) return false;
    if (origin === location.origin) return true;
    try {
      const u = new URL(origin);
      const h = u.hostname.toLowerCase();
      return h === "research.id.vn" || h === "www.research.id.vn" || h === "localhost" || h === "127.0.0.1";
    } catch {
      return false;
    }
  }

  window.addEventListener("message", (ev) => {
    if (!isAllowedParentOrigin(ev.origin)) return;
    if (ev?.data?.type === "rs-games-host-profile" && ev.data.user && !appState.user) {
      appState.user = ev.data.user;
      syncProfileHud();
    }
  });

  async function apiFetch(path, opts = {}) {
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (appState.token) headers.Authorization = `Bearer ${appState.token}`;
    const res = await fetch(`${API_BASE}${path}`, { ...opts, headers, credentials: "include" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Lỗi kết nối máy chủ.");
    return data;
  }

  async function bootstrapAuth() {
    const ticket = params.get("ticket");
    if (ticket) {
      try {
        const res = await apiFetch("/api/games/auth/exchange", {
          method: "POST",
          body: JSON.stringify({ ticket }),
        });
        appState.token = res.token || "";
        if (appState.token) sessionStorage.setItem("rs_games_token", appState.token);
        appState.user = res.user;
        appState.records = res.records || appState.records;
        appState.stats = res.stats || appState.stats;
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete("ticket");
        history.replaceState({}, "", cleanUrl.toString());
        showToast(`Xin chào ${res.user?.displayName || "bạn"}`);
      } catch (err) {
        showToast(err.message);
      }
    } else if (appState.token) {
      try {
        const res = await apiFetch("/api/games/profile");
        appState.user = res.user;
        appState.records = res.records || appState.records;
        appState.stats = res.stats || appState.stats;
      } catch {
        appState.token = "";
        sessionStorage.removeItem("rs_games_token");
      }
    }
    if (!appState.user) {
      try {
        const res = await apiFetch("/api/games/profile");
        if (res?.user) {
          appState.user = res.user;
          appState.records = res.records || appState.records;
          appState.stats = res.stats || appState.stats;
          if (res.token) {
            appState.token = res.token;
            sessionStorage.setItem("rs_games_token", res.token);
          }
        }
      } catch {
        // Guest mode: ignore 401 silently
      }
    }
    syncProfileHud();
  }

  function syncProfileHud() {
    const u = appState.user;
    const isAuthed = Boolean(u?.id);
    const hudName = isAuthed ? u.displayName : "Khách";
    const nameEl = $("#gsPlayerName");
    if (nameEl) {
      nameEl.textContent = hudName;
      nameEl.title = hudName;
    }
    const vsMeName = $("#gsVsMeName");
    if (vsMeName) vsMeName.textContent = isAuthed ? u.displayName : "Bạn";
    const arenaMeName = $("#gsArenaMeName");
    if (arenaMeName) {
      arenaMeName.textContent = isAuthed ? u.displayName : "ĐIỂM CỦA BẠN";
      arenaMeName.title = isAuthed ? u.displayName : "";
    }
    applyResearchAvatar($("#gsPlayerAvatar"), isAuthed ? u : null, "👤");
    applyResearchAvatar($("#gsVsMeAvatar"), isAuthed ? u : null, "👤");
    applyResearchAvatar($("#gsArenaMeAvatar"), isAuthed ? u : null, "👤");
    const total = Number(appState.stats?.total || 0);
    const wins = Number(appState.stats?.wins || 0);
    const rate = total > 0 ? Math.round((wins / total) * 100) : 0;
    $("#gsHudWins").textContent = String(wins);
    $("#gsWinMeterFill").style.width = `${Math.max(12, rate)}%`;
    $("#gsTotalMatches").textContent = String(total);
    $("#gsWinRate").textContent = `${rate}%`;
    const recs = appState.records?.[appState.gameKey] || {};
    const best = Number(recs[String(appState.boardSize)] || 0);
    $("#gsBestSummary").textContent = best.toLocaleString("vi-VN");
    $("#gsHudBest").textContent = best.toLocaleString("vi-VN");
  }

  function renderGuideSkills() {
    const sup = $("#gsGuideSupport");
    const atk = $("#gsGuideAttack");
    if (!sup || !atk) return;
    const mk = (sk) => `
      <div class="gs-guide-skill-row ${sk.kind === "attack" ? "is-attack" : ""}">
        <i>${sk.icon}</i>
        <div><b>${sk.name} (${sk.cost} năng lượng)</b><small>${sk.desc}</small></div>
      </div>`;
    sup.innerHTML = Object.values(E.SKILL_DEFS).filter((s) => s.kind === "support").map(mk).join("");
    atk.innerHTML = Object.values(E.SKILL_DEFS).filter((s) => s.kind === "attack").map(mk).join("");
  }

  function populateSizeChoices() {
    const sizes = E.VALID_SIZES[appState.gameKey];
    if (!sizes.includes(appState.boardSize)) appState.boardSize = sizes[0];
    const row = $("#gsSizeChoices");
    row.innerHTML = sizes
      .map((n) => {
        const previewN = Math.min(4, Math.max(3, Math.round(n / 2)));
        const dots = Array(previewN * previewN).fill("<i></i>").join("");
        return `<button type="button" class="gs-tactile-opt ${appState.boardSize === n ? "is-active" : ""}" data-size="${n}">
          <span class="gs-mini-grid-ico" style="grid-template-columns:repeat(${previewN},1fr)">${dots}</span>
          <b>${n}×${n}</b>
        </button>`;
      })
      .join("");
    row.querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        appState.boardSize = Number(b.dataset.size);
        row.querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === b));
        syncProfileHud();
      };
    });
  }

  function openSetup(oppType) {
    appState.opponentType = oppType;
    appState.isVirtualPvp = false;
    const titleMap = {
      pvp: "GHÉP ĐẤU NGẪU NHIÊN",
      bot: "CHƠI VỚI MÁY",
      room: "CHƠI VỚI BẠN",
      solo: "CHƠI ĐƠN",
    };
    $("#gsSetupTitle").textContent = titleMap[oppType] || "THIẾT LẬP TRẬN";
    $("#gsBotDiffGroup").hidden = oppType !== "bot";
    $("#gsRoomJoinGroup").hidden = oppType !== "room";
    $("#gsStartActionBtn").textContent =
      oppType === "pvp" ? "TÌM ĐỐI THỦ" : oppType === "room" ? "TẠO PHÒNG" : "BẮT ĐẦU";
    populateSizeChoices();
    setView("viewSetup");
  }

  // ==================== WEBSOCKET CLIENT ====================
  function ensureWs() {
    if (appState.ws && (appState.ws.readyState === WebSocket.OPEN || appState.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve(appState.ws);
    }
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(WS_BASE);
      appState.ws = ws;
      const failTimer = setTimeout(() => reject(new Error("Không thể kết nối máy chủ PvP.")), 8000);
      ws.onopen = () => {
        clearTimeout(failTimer);
        ws.send(JSON.stringify({
          type: "auth",
          token: appState.token,
          guestName: appState.user?.displayName || "Khách",
        }));
        resolve(ws);
      };
      ws.onerror = () => {
        clearTimeout(failTimer);
        reject(new Error("Kết nối PvP bị gián đoạn."));
      };
      ws.onmessage = (ev) => {
        try { handleWsMessage(JSON.parse(ev.data)); } catch {}
      };
      ws.onclose = () => { appState.ws = null; };
    });
  }

  function wsSend(obj) {
    if (appState.ws && appState.ws.readyState === WebSocket.OPEN) {
      appState.ws.send(JSON.stringify(obj));
    }
  }

  const VIRTUAL_NAMES = [
    "Minh Khôi", "Thảo Vy", "Gia Huy", "Ngọc Hân", "Quốc Bảo", "Khánh Linh",
    "Đức Anh", "Phương Anh", "Hoàng Nam", "Tường Vy", "Nhật Minh", "Thanh Trúc",
    "Tuấn Kiệt", "Bảo Ngọc", "Trung Kiên", "Hải Yến", "Văn Hùng", "Yến Nhi",
  ];
  const VIRTUAL_AVATARS = [
    "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨",
    "🐯", "🦁", "🐸", "🐧", "🦉", "🦄", "🌱", "🎓", "⭐", "🚀",
  ];
  const VIRTUAL_TIERS = [0, 0, 2, 2, 3, 4];
  const VIRTUAL_FRAMES = [
    "default", "default", "default",
    "basic_ocean", "basic_emerald", "basic_sunset", "basic_aurora",
  ];

  function setPvpFailCount(n) {
    appState.pvpFailCount = Math.max(0, Math.floor(Number(n) || 0));
    try { sessionStorage.setItem("rs_games_pvp_fails", String(appState.pvpFailCount)); } catch {}
  }

  function pickVirtualPlayerProfile() {
    const myName = String(appState.user?.displayName || "").trim();
    const names = VIRTUAL_NAMES.filter((x) => x !== myName);
    const displayName = names[Math.floor(Math.random() * names.length)] || "Minh Khôi";
    const avatar = VIRTUAL_AVATARS[Math.floor(Math.random() * VIRTUAL_AVATARS.length)];
    const streakTier = VIRTUAL_TIERS[Math.floor(Math.random() * VIRTUAL_TIERS.length)];
    const avatarFrame = VIRTUAL_FRAMES[Math.floor(Math.random() * VIRTUAL_FRAMES.length)];
    return { id: 0, displayName, avatar, initials: avatar, role: "student", avatarFrame, streakTier };
  }

  const MATCH_TIPS = {
    shared: [
      "Kích hoạt Khiên chắn đúng trong 2,5 giây đầu khi trúng đòn sẽ phản chặn hoàn hảo và hoàn lại 20 năng lượng.",
      "Đóng băng tốn 75 năng lượng nhưng khóa toàn bộ thao tác bàn đối thủ trong 3 giây, cực mạnh vào cuối trận.",
      "Giữ thanh năng lượng trên 40 điểm trước khi tấn công để luôn có thể bật Khiên chắn kịp thời.",
      "Chạm vào bàn nhỏ của đối thủ để phóng to toàn bộ bàn chơi và ngắm chính xác ô cần Khóa ô hoặc Phá bàn.",
      "Tạo combo liên tiếp giúp nạp thanh Fever nhanh hơn, nhân đôi toàn bộ điểm nhận được trong 8 giây.",
      "Đừng dồn mọi đòn phá cùng lúc, hãy đợi đối thủ vừa tắt Khiên chắn để tối đa hóa hiệu quả.",
    ],
    blocks: [
      "Ưu tiên giữ trống khu vực trung tâm để dễ đặt các khối dài 4 ô hoặc khối chữ L lớn.",
      "Dùng Búa phá nhắm vào cụm đá 3x3 sẽ hoàn lại 10 năng lượng cho mỗi ô đá bị phá vỡ.",
      "Đổi gạch thông minh sẽ ưu tiên trả về ít nhất một khối có thể đặt được lên bàn hiện tại.",
      "Trong chế độ tính điểm, xóa nhiều hàng cùng lúc giúp điểm nhảy vọt và kích hoạt Fever nhanh hơn.",
    ],
    merge: [
      "Giữ ô số lớn nhất ở một góc cố định và chỉ trượt theo hai hướng chính để tránh kẹt bàn.",
      "Nếu lỡ trượt sai hướng khiến ô lớn bị tách rời, dùng Quay lại ngay trước khi thực hiện nước tiếp theo.",
      "Khóa ô nhắm vào hai ô gần kề giá trị cao của đối thủ để làm gián đoạn chuỗi ghép của họ.",
      "Phá bàn trong 2048 sẽ đảo góc các ô số, rất hiệu quả khi đối thủ đang giữ thế bàn gọn.",
    ],
  };

  function buildShuffledTips(gameKey) {
    const pool = [...(MATCH_TIPS[gameKey] || []), ...MATCH_TIPS.shared];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  }

  function renderCurrentMatchTip() {
    const textEl = $("#gsVsTipText");
    const progEl = $("#gsVsTipProgress");
    if (!textEl || !appState.matchTipDeck.length) return;
    textEl.textContent = appState.matchTipDeck[appState.matchTipIdx % appState.matchTipDeck.length];
    textEl.classList.remove("is-entering");
    void textEl.offsetWidth;
    textEl.classList.add("is-entering");
    if (progEl) {
      progEl.classList.remove("is-running");
      void progEl.offsetWidth;
      progEl.classList.add("is-running");
    }
  }

  function startMatchTips(gameKey) {
    stopMatchTips();
    const box = $("#gsVsTipBox");
    if (!box) return;
    appState.matchTipDeck = buildShuffledTips(gameKey);
    appState.matchTipIdx = 0;
    box.hidden = false;
    renderCurrentMatchTip();
    appState.matchTipInterval = setInterval(() => {
      appState.matchTipIdx = (appState.matchTipIdx + 1) % appState.matchTipDeck.length;
      renderCurrentMatchTip();
    }, 10000);
  }

  function stopMatchTips() {
    clearInterval(appState.matchTipInterval);
    appState.matchTipInterval = 0;
    const box = $("#gsVsTipBox");
    if (box) box.hidden = true;
    const progEl = $("#gsVsTipProgress");
    if (progEl) progEl.classList.remove("is-running");
  }

  function renderVsMeta(gameKey, boardSize, mode, durationSec) {
    const el = $("#gsVsMeta");
    if (!el) return;
    const gameLabel = gameKey === "merge" ? "2048" : "Xếp gạch";
    const sizeLabel = `${boardSize}×${boardSize}`;
    const modeLabel = mode === "timed" ? `${Math.max(1, Math.round((durationSec || 120) / 60))} phút` : "Sinh tồn";
    el.innerHTML = `<span>${gameLabel}</span><span>${sizeLabel}</span><span>${modeLabel}</span>`;
  }

  function stopMatchFoundTimers() {
    clearTimeout(appState.matchFoundTimer);
    clearInterval(appState.matchFoundInterval);
    appState.matchFoundTimer = 0;
    appState.matchFoundInterval = 0;
  }

  function resetMatchmakingView(heading, oppLabel, oppEmoji) {
    stopQueueTimers();
    const view = $("#viewMatch");
    view?.classList.remove("is-matched");
    renderVsMeta(appState.gameKey, appState.boardSize, appState.mode, appState.durationSec);
    $("#gsVsHeading").textContent = heading;
    $("#gsVsTimer").textContent = "00:00";
    const cdEl = $("#gsVsCountdown");
    if (cdEl) cdEl.hidden = true;
    const readyEl = $("#gsVsReadyPill");
    if (readyEl) readyEl.hidden = true;
    $("#gsVsWaitActions").hidden = false;
    $("#gsVsTimeoutActions").hidden = true;
    $("#gsRoomCodeDisplay").hidden = true;
    $("#gsVsOppName").textContent = oppLabel;
    const oppAvatarEl = $("#gsVsOppAvatar");
    applyResearchAvatar(oppAvatarEl, null, oppEmoji);
    oppAvatarEl.classList.add("is-opp-placeholder");
    oppAvatarEl.closest(".gs-fighter-ring")?.classList.add("is-radar");
    startMatchTips(appState.gameKey);
  }

  function showMatchFoundSequence(opponentProfile, meta, onReady) {
    stopQueueTimers();
    setView("viewMatch");
    const view = $("#viewMatch");
    if (view) {
      view.classList.remove("is-matched");
      void view.offsetWidth;
      view.classList.add("is-matched");
    }
    renderVsMeta(
      meta?.gameKey || appState.gameKey,
      meta?.boardSize || appState.boardSize,
      meta?.mode || appState.mode,
      meta?.durationSec ?? appState.durationSec
    );
    $("#gsVsHeading").textContent = "GHÉP ĐẤU THÀNH CÔNG";
    $("#gsVsTimer").textContent = "VS";
    $("#gsVsWaitActions").hidden = true;
    $("#gsVsTimeoutActions").hidden = true;
    $("#gsRoomCodeDisplay").hidden = true;
    const tipBox = $("#gsVsTipBox");
    if (tipBox) tipBox.hidden = true;
    $("#gsVsOppName").textContent = opponentProfile?.displayName || "Đối thủ";
    const oppAvatarEl = $("#gsVsOppAvatar");
    applyResearchAvatar(oppAvatarEl, opponentProfile, "👤");
    oppAvatarEl.closest(".gs-fighter-ring")?.classList.remove("is-radar");

    const cdEl = $("#gsVsCountdown");
    const readyEl = $("#gsVsReadyPill");
    let count = 3;
    const showCount = (val) => {
      if (cdEl) {
        cdEl.textContent = String(val);
        cdEl.hidden = false;
        cdEl.classList.remove("is-pop");
        void cdEl.offsetWidth;
        cdEl.classList.add("is-pop");
      }
      if (readyEl) {
        readyEl.textContent = `Vào trận sau ${val} giây`;
        readyEl.hidden = false;
      }
    };
    showCount(count);
    setBgm("none", 300);
    playSfx("matchFound");

    appState.matchFoundInterval = setInterval(() => {
      count -= 1;
      if (count >= 1) {
        showCount(count);
        playSfx("tick");
      }
    }, 800);

    appState.matchFoundTimer = setTimeout(() => {
      stopMatchFoundTimers();
      view?.classList.remove("is-matched");
      if (cdEl) cdEl.hidden = true;
      if (readyEl) readyEl.hidden = true;
      onReady();
    }, 2400);
  }

  function launchVirtualPvpMatch() {
    stopQueueTimers();
    wsSend({ type: "queue_cancel" });
    setPvpFailCount(0);
    const profile = pickVirtualPlayerProfile();
    showMatchFoundSequence(
      profile,
      {
        gameKey: appState.gameKey,
        boardSize: appState.boardSize,
        mode: appState.mode,
        durationSec: appState.durationSec,
      },
      () => {
        appState.isVirtualPvp = true;
        appState.opponentType = "bot";
        appState.difficulty = "medium";
        appState.opponentProfile = profile;
        beginArenaMatch(Math.floor(Math.random() * 1e9));
      }
    );
  }

  function stopQueueDisplayTimer() {
    clearInterval(appState.queueCountdownInterval);
    appState.queueCountdownInterval = 0;
  }

  function stopQueueTimers() {
    stopQueueDisplayTimer();
    clearTimeout(appState.virtualQueueTimer);
    appState.virtualQueueTimer = 0;
    stopMatchTips();
    stopMatchFoundTimers();
  }

  function formatWaitTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec || 0)));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${mm}:${ss}`;
  }

  function handleWsMessage(msg) {
    if (msg.type === "error") { showToast(msg.error || "Có lỗi xảy ra."); return; }
    if (msg.type === "queue_waiting") {
      let elapsed = 0;
      $("#gsVsTimer").textContent = formatWaitTime(elapsed);
      $("#gsVsHeading").textContent = "ĐANG TÌM ĐỐI THỦ";
      $("#gsVsWaitActions").hidden = false;
      $("#gsVsTimeoutActions").hidden = true;
      $("#gsRoomCodeDisplay").hidden = true;
      stopQueueDisplayTimer();
      appState.queueCountdownInterval = setInterval(() => {
        elapsed += 1;
        $("#gsVsTimer").textContent = formatWaitTime(elapsed);
      }, 1000);
      return;
    }
    if (msg.type === "match_timeout") {
      stopQueueTimers();
      setPvpFailCount(appState.pvpFailCount + 1);
      $("#gsVsTimer").textContent = "VS";
      $("#gsVsHeading").textContent = "CHƯA TÌM THẤY ĐỐI THỦ";
      $("#gsVsWaitActions").hidden = true;
      $("#gsVsTimeoutActions").hidden = false;
      showToast("Chưa tìm thấy đối thủ phù hợp");
      return;
    }
    if (msg.type === "room_created") {
      stopQueueDisplayTimer();
      clearTimeout(appState.virtualQueueTimer);
      appState.virtualQueueTimer = 0;
      $("#gsVsTimer").textContent = "VS";
      $("#gsVsHeading").textContent = "MÃ PHÒNG BẠN BÈ";
      $("#gsRoomCodeText").textContent = msg.code;
      $("#gsRoomCodeDisplay").hidden = false;
      $("#gsVsWaitActions").hidden = false;
      $("#gsVsTimeoutActions").hidden = true;
      return;
    }
    if (msg.type === "match_start") {
      setPvpFailCount(0);
      appState.isVirtualPvp = false;
      appState.matchId = msg.matchId;
      appState.gameKey = msg.gameKey;
      appState.mode = msg.mode;
      appState.durationSec = msg.durationSec || 0;
      appState.boardSize = msg.boardSize;
      appState.opponentType = msg.opponentType || "pvp";
      appState.opponentProfile = msg.opponent || { displayName: "Đối thủ", avatar: "👤", role: "guest" };
      showMatchFoundSequence(
        appState.opponentProfile,
        {
          gameKey: msg.gameKey,
          boardSize: msg.boardSize,
          mode: msg.mode,
          durationSec: msg.durationSec || 0,
        },
        () => beginArenaMatch(msg.seed)
      );
      return;
    }
    if (msg.type === "opponent_state") {
      appState.opponentScore = Number(msg.score || 0);
      appState.opponentStealth = Boolean(msg.stealthActive);
      appState.opponentCells = appState.opponentStealth ? [] : (Array.isArray(msg.cells) ? msg.cells : []);
      appState.opponentFrozen = appState.opponentStealth ? [] : (Array.isArray(msg.frozen) ? msg.frozen : []);
      appState.opponentShield = Boolean(msg.shieldActive);
      appState.opponentFog = Boolean(msg.fogActive);
      appState.opponentFever = Boolean(msg.feverActive);
      renderOpponentViews();
      return;
    }
    if (msg.type === "incoming_attack") {
      handleIncomingAttack(msg.skill, msg.fromName || "Đối thủ", Number.isInteger(msg.targetIdx) ? msg.targetIdx : -1);
      return;
    }
    if (msg.type === "attack_blocked") {
      showStatusBanner(msg.perfectParry ? "Đối thủ phản chặn hoàn hảo" : "Khiên đối thủ đã chặn đòn phá", true);
      flashOpponentBoard();
      spawnShieldBlockVfx("#gsOppFxLayer", "#gsOppBoardFrame", Boolean(msg.perfectParry));
      playSfx(msg.perfectParry ? "parry" : "shieldBlock");
      return;
    }
    if (msg.type === "match_end") {
      endMatch(msg.outcome, Number(msg.opponentScore || appState.opponentScore || 0));
    }
  }

  async function startQueueMatchmaking() {
    appState.isVirtualPvp = false;
    appState.opponentType = "pvp";
    setView("viewMatch");
    resetMatchmakingView("ĐANG TÌM ĐỐI THỦ", "Đang tìm", "?");

    const scheduleVirtual = appState.pvpFailCount >= 3;
    if (scheduleVirtual) {
      const waitMs = 3200 + Math.floor(Math.random() * 3200);
      appState.virtualQueueTimer = setTimeout(() => {
        appState.virtualQueueTimer = 0;
        launchVirtualPvpMatch();
      }, waitMs);
    }

    try {
      await ensureWs();
      wsSend({ type: "queue_join", gameKey: appState.gameKey, mode: appState.mode, durationSec: appState.durationSec, boardSize: appState.boardSize });
    } catch (err) {
      if (scheduleVirtual) {
        let elapsed = 0;
        appState.queueCountdownInterval = setInterval(() => {
          elapsed += 1;
          $("#gsVsTimer").textContent = formatWaitTime(elapsed);
        }, 1000);
        return;
      }
      stopQueueTimers();
      showToast(err.message);
      setView("viewSetup");
    }
  }

  async function createFriendRoom() {
    setView("viewMatch");
    resetMatchmakingView("ĐANG CHỜ BẠN BÈ", "Chờ bạn bè", "👥");
    try {
      await ensureWs();
      wsSend({ type: "room_create", gameKey: appState.gameKey, mode: appState.mode, durationSec: appState.durationSec, boardSize: appState.boardSize });
    } catch (err) {
      stopQueueTimers();
      showToast(err.message);
      setView("viewSetup");
    }
  }

  async function joinFriendRoom(code) {
    const clean = String(code || "").trim().toUpperCase();
    if (clean.length < 4) { showToast("Vui lòng nhập mã phòng hợp lệ."); return; }
    setView("viewMatch");
    resetMatchmakingView("ĐANG VÀO PHÒNG", "Chờ chủ phòng", "👥");
    try {
      await ensureWs();
      wsSend({ type: "room_join", code: clean });
    } catch (err) {
      stopQueueTimers();
      showToast(err.message);
      setView("viewSetup");
    }
  }

  // ==================== ARENA ====================
  function clearReadyIntro() {
    for (const tid of appState.readyTimers || []) clearTimeout(tid);
    appState.readyTimers = [];
    appState.readyLocked = false;
    const ov = $("#gsReadyOverlay");
    if (ov) {
      ov.hidden = true;
      ov.classList.remove("is-fight", "is-fading");
    }
  }

  const isBoardFrozen = () => Boolean(appState.game && Date.now() < (appState.game.fogUntil || 0));

  function clearFinishOverlay() {
    for (const tid of appState.finishTimers || []) clearTimeout(tid);
    appState.finishTimers = [];
    if (typeof appState.finishCleanup === "function") {
      appState.finishCleanup();
      appState.finishCleanup = null;
    }
    appState.finishShowing = false;
    const fov = $("#gsFinishOverlay");
    if (fov) {
      fov.hidden = true;
      fov.classList.remove("is-fading");
    }
  }

  function runReadyFightIntro(onGo) {
    clearReadyIntro();
    const ov = $("#gsReadyOverlay");
    const word = $("#gsReadyWord");
    if (!ov || !word) {
      setBgm("battleMain", 350);
      onGo();
      return;
    }
    appState.readyLocked = true;
    ov.hidden = false;
    ov.classList.remove("is-fight", "is-fading");
    word.textContent = "SẴN SÀNG";
    word.style.animation = "none";
    void word.offsetWidth;
    word.style.animation = "";
    playSfx("readyFight");

    const t1 = setTimeout(() => {
      ov.classList.add("is-fight");
      word.textContent = "BẮT ĐẦU!";
      word.style.animation = "none";
      void word.offsetWidth;
      word.style.animation = "";
      setBgm("battleMain", 350);
    }, 1620);

    const t2 = setTimeout(() => {
      ov.classList.add("is-fading");
    }, 2220);

    const t3 = setTimeout(() => {
      clearReadyIntro();
      onGo();
    }, 2400);

    appState.readyTimers = [t1, t2, t3];
  }

  function clearMatchIntervals(keepFinish = false) {
    clearInterval(appState.matchTimerInterval);
    clearInterval(appState.botInterval);
    clearInterval(appState.fxInterval);
    appState.matchTimerInterval = 0;
    appState.botInterval = 0;
    appState.fxInterval = 0;
    stopMatchFoundTimers();
    stopClockTicking();
    clearReadyIntro();
    if (!keepFinish) clearFinishOverlay();
  }

  let statusTimer = 0;
  function showStatusBanner(text, isShield = false) {
    const el = $("#gsStatusBanner");
    el.textContent = text;
    el.classList.toggle("is-shield", isShield);
    el.hidden = false;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  function clearRescueOverlay() {
    appState.rescueDeadline = 0;
    const rov = $("#gsRescueOverlay");
    if (rov) rov.hidden = true;
  }

  function hasAffordableRescueSkill(g, now) {
    if (!g) return false;
    const canHammer = g.energy >= E.SKILL_DEFS.hammer.cost && now >= (appState.cooldowns.hammer || 0);
    if (canHammer) return true;
    if (g.gameKey === "blocks") {
      return g.energy >= E.SKILL_DEFS.reroll.cost && now >= (appState.cooldowns.reroll || 0);
    }
    return g.history.length > 0 && g.energy >= E.SKILL_DEFS.undo.cost && now >= (appState.cooldowns.undo || 0);
  }

  function canAffordRescueSoon(g, now) {
    if (!g) return false;
    if (hasAffordableRescueSkill(g, now)) return true;
    const maxSoon = g.energy + 4.5; // reachable within 3s at 1.5 energy/sec
    if (maxSoon >= E.SKILL_DEFS.hammer.cost && now + 3000 >= (appState.cooldowns.hammer || 0)) return true;
    if (g.gameKey === "blocks" && maxSoon >= E.SKILL_DEFS.reroll.cost && now + 3000 >= (appState.cooldowns.reroll || 0)) return true;
    if (g.gameKey === "merge" && g.history.length > 0 && maxSoon >= E.SKILL_DEFS.undo.cost && now + 3000 >= (appState.cooldowns.undo || 0)) return true;
    return false;
  }

  function syncDeadEndState(now) {
    const g = appState.game;
    const rov = $("#gsRescueOverlay");
    if (!g || g.over || appState.matchOverSent || appState.finishShowing) {
      clearRescueOverlay();
      return;
    }
    if (!g.noMoves) {
      clearRescueOverlay();
      return;
    }
    const titleEl = $("#gsRescueTitle");
    const subEl = $("#gsRescueSub");
    const rescueHint = g.gameKey === "blocks"
      ? (g.energy >= 30 ? "Dùng Đổi gạch hoặc Búa phá" : `Hồi năng lượng để đổi gạch (${g.energy}/30)`)
      : (g.history.length > 0 && g.energy >= 30
        ? "Dùng Quay lại hoặc Búa phá"
        : g.energy >= 50
          ? "Dùng Búa phá để mở đường"
          : `Đang hồi năng lượng (${g.energy}/${g.history.length > 0 ? 30 : 50})`);

    if (appState.mode === "timed") {
      // Never lock the player out in timed mode — let them rescue with items / passive energy regen
      if (rov) {
        rov.hidden = false;
        if (titleEl) titleEl.textContent = "Hết nước đi";
        if (subEl) subEl.textContent = rescueHint;
      }
      return;
    }

    // Survival mode: short rescue window if a rescue skill is ready or nearly ready
    if (!appState.rescueDeadline) {
      if (canAffordRescueSoon(g, now)) {
        appState.rescueDeadline = now + 5000;
      } else {
        g.over = true;
        handleLocalOver();
        return;
      }
    }
    const remMs = appState.rescueDeadline - now;
    if (remMs <= 0) {
      clearRescueOverlay();
      g.over = true;
      handleLocalOver();
      return;
    }
    if (rov) {
      rov.hidden = false;
      if (titleEl) titleEl.textContent = `Cứu bàn (${(remMs / 1000).toFixed(1)}s)`;
      if (subEl) subEl.textContent = rescueHint;
    }
  }

  function beginArenaMatch(seed) {
    clearMatchIntervals();
    clearRescueOverlay();
    appState.game = E.createGame(appState.gameKey, appState.boardSize, seed || Math.floor(Math.random() * 1e9));
    appState.botGame = appState.opponentType === "bot" ? E.createGame(appState.gameKey, appState.boardSize, (seed || 12345) + 77) : null;
    appState.selectedSlot = appState.gameKey === "blocks" ? 0 : -1;
    appState.armedHammer = false;
    appState.armedAttack = null;
    appState.cooldowns = {};
    appState.matchOverSent = false;
    appState.opponentScore = 0;
    appState.opponentCells = [];
    appState.opponentFrozen = [];
    appState.opponentShield = false;
    appState.opponentFog = false;
    appState.opponentStealth = false;
    appState.opponentFever = false;
    appState.lastOppBoardSig = "";
    appState.lastOppMiniSig = "";
    appState.lastOppModalSig = "";
    appState.lastBotStatusSig = "";
    appState.matchStartedAt = Date.now();
    appState.lastFxTickAt = Date.now();

    // Always start battle music cleanly from the beginning of each match
    for (const k of ["battleMain", "battleClimax"]) {
      if (bgmPool[k]) {
        try { bgmPool[k].pause(); bgmPool[k].currentTime = 0; } catch {}
      }
    }
    if (appState.opponentType === "bot" && !appState.isVirtualPvp) {
      appState.opponentProfile = {
        displayName: { easy: "Máy dễ", medium: "Máy vừa", hard: "Máy khó", insane: "Máy siêu khó" }[appState.difficulty] || "Máy",
        avatar: "🤖",
        role: "guest",
      };
    } else if (appState.opponentType === "solo") {
      appState.opponentProfile = { displayName: "Chơi đơn", avatar: "⭐", role: "guest" };
    }

    const isSolo = appState.opponentType === "solo";
    $("#gsOppCard").style.visibility = isSolo ? "hidden" : "visible";
    $("#gsOppName").textContent = appState.opponentProfile.displayName;
    $("#gsArenaStage").classList.toggle("is-solo", isSolo);
    $("#gsOppFullWrap").hidden = isSolo;
    $("#gsOppFullName").textContent = appState.opponentProfile.displayName;
    $("#gsOppModalName").textContent = appState.opponentProfile.displayName;
    applyResearchAvatar($("#gsOppFullAvatar"), appState.opponentProfile, "🤖");
    applyResearchAvatar($("#gsOppModalAvatar"), appState.opponentProfile, "🤖");
    applyResearchAvatar($("#gsArenaMeAvatar"), appState.user?.id ? appState.user : null, "👤");
    const arenaMeName = $("#gsArenaMeName");
    if (arenaMeName) arenaMeName.textContent = appState.user?.id ? appState.user.displayName : "ĐIỂM CỦA BẠN";
    $("#gsHandTray").hidden = appState.gameKey !== "blocks";
    $("#gsDpad").hidden = appState.gameKey !== "merge";

    appState.timeLeftSec = appState.mode === "timed" ? appState.durationSec : 0;
    renderTimerHud();
    initOpponentBoards();
    buildSkillDock();
    buildOpponentModalAttacks();
    renderBoard();
    renderHand();
    renderSkillDock();
    renderOpponentViews();
    setView("viewArena");
    setBgm("none", 260);

    const startArenaLoops = () => {
      const startNow = Date.now();
      appState.matchStartedAt = startNow;
      appState.lastFxTickAt = startNow;
      appState.fxInterval = setInterval(() => {
        const g = appState.game;
        if (!g) return;
        const now = Date.now();
        const dtSec = Math.max(0, Math.min(0.5, (now - (appState.lastFxTickAt || now)) / 1000));
        appState.lastFxTickAt = now;

        // Passive energy regen (1.5/s) so players can escape dead ends
        if (!appState.matchOverSent && !appState.finishShowing) {
          if (E.tickPassiveEnergy(g, dtSec)) {
            $("#gsEnergyFill").style.width = `${g.energy}%`;
            $("#gsEnergyVal").textContent = String(g.energy);
          }
          if (appState.botGame && !appState.botGame.over) {
            E.tickPassiveEnergy(appState.botGame, dtSec);
          }
        }

        const freezeRemMs = Math.max(0, (g.fogUntil || 0) - now);
        $("#gsFogOverlay").hidden = freezeRemMs <= 0;
        if (freezeRemMs > 0) {
          const ft = $("#gsFreezeTimer");
          if (ft) ft.textContent = `${(freezeRemMs / 1000).toFixed(1)}s`;
        }
        const feverOn = now < g.feverUntil;
        const feverPct = feverOn ? Math.max(0, Math.round(((g.feverUntil - now) / 8000) * 100)) : g.fever;
        $("#gsFeverFill").style.width = `${feverPct}%`;
        $("#gsFeverTrack").classList.toggle("is-on", feverOn);
        $("#gsFeverLabel").textContent = feverOn ? "FEVER ×2!" : "Fever x2";

        const shieldOn = now < g.shieldUntil;
        const cab = $("#gsBoardFrame");
        if (cab) {
          cab.classList.toggle("is-shield-active", shieldOn);
          cab.classList.toggle("is-fever-active", feverOn);
        }

        syncDeadEndState(now);
        syncArenaBgmIntensity();
        // Guard Survival mode so climax outro chord never plays mid-match
        if (
          appState.mode === "survival" &&
          appState.bgmMode === "battleClimax" &&
          !appState.matchOverSent &&
          !appState.finishShowing &&
          bgmPool.battleClimax &&
          bgmPool.battleClimax.currentTime >= 30.48
        ) {
          bgmPool.battleClimax.currentTime = 0;
        }
        if (appState.opponentType === "bot" && appState.botGame) {
          const bg = appState.botGame;
          const bSig = `${now < (bg.shieldUntil || 0) ? 1 : 0}${now < (bg.fogUntil || 0) ? 1 : 0}${now < (bg.stealthUntil || 0) ? 1 : 0}${now < (bg.feverUntil || 0) ? 1 : 0}`;
          if (bSig !== appState.lastBotStatusSig) {
            appState.lastBotStatusSig = bSig;
            syncBotTelemetry();
          }
        }
        renderSkillDock();
        renderOpponentModalAttacks();
      }, 120);

      if (appState.mode === "timed") {
        syncClockTicking();
        appState.matchTimerInterval = setInterval(() => {
          appState.timeLeftSec = Math.max(0, appState.timeLeftSec - 1);
          renderTimerHud();
          syncClockTicking();
          if (appState.timeLeftSec <= 0) {
            clearMatchIntervals(true);
            if (appState.opponentType === "solo") endMatch("finish", 0, "time_up");
            else if (appState.opponentType === "bot") {
              const my = appState.game.score;
              const opp = appState.botGame?.score || 0;
              endMatch(my > opp ? "win" : my < opp ? "loss" : "draw", opp, "time_up");
            }
          }
        }, 1000);
      }

      if (appState.opponentType === "bot" && appState.botGame) {
        const diff = appState.difficulty;
        const isInsane = diff === "insane";
        const stepMs = diff === "easy" ? 2400 : isInsane ? 580 : diff === "hard" ? 1050 : 1600;
        const attackChance = diff === "easy" ? 0.035 : isInsane ? 0.22 : diff === "hard" ? 0.12 : 0.07;
        const minAttackGapMs = diff === "easy" ? 14000 : isInsane ? 7500 : diff === "hard" ? 9000 : 11000;
        let lastBotAttackAt = Date.now();
        syncBotTelemetry();
        appState.botInterval = setInterval(() => {
          if (!appState.botGame || appState.matchOverSent || appState.finishShowing) return;
          const now = Date.now();
          if (now < (appState.botGame.fogUntil || 0)) return;
          const r = E.stepBot(appState.botGame, diff);
          syncBotTelemetry();
          if (r.action === "over") {
            if (appState.mode === "survival") endMatch("win", appState.botGame.score, "opp_over");
            return;
          }
          // Smart bot defensive shield when player has high energy
          const shieldTriggerEnergy = isInsane ? 45 : 50;
          const shieldChance = isInsane ? 0.24 : diff === "hard" ? 0.14 : 0.08;
          if (
            (diff === "medium" || diff === "hard" || isInsane) &&
            appState.game?.energy >= shieldTriggerEnergy &&
            now >= appState.botGame.shieldUntil &&
            Math.random() < shieldChance
          ) {
            appState.botGame.shieldUntil = now + 5000;
            appState.botGame.shieldActivatedAt = now;
            syncBotTelemetry();
          }
          if (now - lastBotAttackAt >= minAttackGapMs && Math.random() < attackChance) {
            let skill;
            if (isInsane) {
              const playerUrgent =
                now < (appState.game?.feverUntil || 0) ||
                (appState.mode === "timed" && appState.timeLeftSec > 0 && appState.timeLeftSec <= 35);
              const roll = Math.random();
              if (playerUrgent) {
                skill = roll < 0.55 ? "fog" : roll < 0.85 ? "hazard" : "freeze";
              } else {
                skill = roll < 0.35 ? "fog" : roll < 0.75 ? "hazard" : "freeze";
              }
            } else {
              const pool = ["freeze", "fog", "hazard"];
              skill = pool[Math.floor(Math.random() * pool.length)];
            }
            const targetIdx = E.pickBotTargetIdx(appState.game, skill, diff);
            lastBotAttackAt = now;
            handleIncomingAttack(skill, appState.opponentProfile.displayName, targetIdx);
          }
        }, stepMs);
      }
    };

    runReadyFightIntro(startArenaLoops);
  }

  function syncBotTelemetry() {
    const bg = appState.botGame;
    if (!bg) return;
    const now = Date.now();
    appState.opponentScore = bg.score;
    appState.opponentCells = bg.cells.slice();
    appState.opponentFrozen = Object.keys(bg.frozen || {}).map(Number);
    appState.opponentShield = now < (bg.shieldUntil || 0);
    appState.opponentFog = now < (bg.fogUntil || 0);
    appState.opponentStealth = now < (bg.stealthUntil || 0);
    appState.opponentFever = now < (bg.feverUntil || 0);
    appState.lastBotStatusSig = `${appState.opponentShield ? 1 : 0}${appState.opponentFog ? 1 : 0}${appState.opponentStealth ? 1 : 0}${appState.opponentFever ? 1 : 0}`;
    renderOpponentViews();
  }

  function renderTimerHud() {
    if (appState.mode !== "timed") { $("#gsMatchTimer").textContent = "Sinh tồn"; return; }
    const m = Math.floor(appState.timeLeftSec / 60);
    const s = String(appState.timeLeftSec % 60).padStart(2, "0");
    $("#gsMatchTimer").textContent = `${m}:${s}`;
  }

  function renderBoard(popCells = null) {
    const g = appState.game;
    const board = $("#gsBoard");
    if (!g || !board) return;
    const total = g.n * g.n;
    if (board.children.length !== total || board.dataset.gameKey !== g.gameKey) {
      board.dataset.gameKey = g.gameKey;
      board.style.gridTemplateColumns = `repeat(${g.n}, minmax(0, 1fr))`;
      board.style.gridTemplateRows = `repeat(${g.n}, minmax(0, 1fr))`;
      board.innerHTML = Array.from({ length: total }, (_, idx) => `<div class="gs-cell" data-idx="${idx}" style="--ci:${idx % 36}"></div>`).join("");
    }
    if (!board.dataset.clickBound) {
      board.dataset.clickBound = "1";
      board.addEventListener("click", (ev) => {
        const cell = ev.target.closest?.(".gs-cell[data-idx]");
        if (cell) onBoardCellClick(Number(cell.dataset.idx));
      });
    }
    const popSet = Array.isArray(popCells) && popCells.length ? new Set(popCells) : null;
    const cells = board.children;
    for (let idx = 0; idx < total; idx++) {
      const el = cells[idx];
      const val = g.cells[idx] || 0;
      const isFrozen = Boolean(g.frozen[idx]);
      const isStone = g.gameKey === "blocks" && val === 9;
      el.classList.toggle("is-frozen", isFrozen);
      el.classList.toggle("is-hammer-target", appState.armedHammer);
      el.classList.toggle("is-stone", isStone);
      if (g.gameKey === "merge") {
        const nextV = val > 0 ? String(val) : "";
        if (el.dataset.v !== nextV) {
          el.dataset.v = nextV;
          el.textContent = nextV;
        }
        el.removeAttribute("data-c");
      } else {
        const nextC = val > 0 && val < 9 ? String(val) : "";
        if (el.dataset.c !== nextC) el.dataset.c = nextC;
        if (el.textContent) el.textContent = "";
        el.removeAttribute("data-v");
      }
      if (popSet?.has(idx) && appState.vfxOn) {
        el.classList.remove("is-cell-pop");
        void el.offsetWidth;
        el.classList.add("is-cell-pop");
      }
    }
    $("#gsMyScore").textContent = g.score.toLocaleString("vi-VN");
    $("#gsEnergyFill").style.width = `${g.energy}%`;
    $("#gsEnergyVal").textContent = String(g.energy);
  }

  function clearBlockPreview() {
    $("#gsBoard").querySelectorAll(".is-preview, .is-will-clear").forEach((el) => {
      el.classList.remove("is-preview", "is-will-clear");
      el.style.removeProperty("--preview-bg");
    });
  }

  function showBlockPreview(piece, anchorIdx) {
    clearBlockPreview();
    const g = appState.game;
    if (!g || g.gameKey !== "blocks" || !E.fitsBlock(g, piece, anchorIdx)) return;
    const ar = Math.floor(anchorIdx / g.n);
    const ac = anchorIdx % g.n;
    const previewColor = PIECE_COLORS[piece.color] || "#fde047";
    const placed = new Set();
    for (const [dx, dy] of piece.points) {
      const id = (ar + dy) * g.n + (ac + dx);
      placed.add(id);
      const cell = $(`#gsBoard .gs-cell[data-idx="${id}"]`);
      if (cell) {
        cell.classList.add("is-preview");
        cell.style.setProperty("--preview-bg", previewColor);
      }
    }
    for (let r = 0; r < g.n; r++) {
      let fullR = true, fullC = true;
      for (let j = 0; j < g.n; j++) {
        if (!g.cells[r * g.n + j] && !placed.has(r * g.n + j)) fullR = false;
        if (!g.cells[j * g.n + r] && !placed.has(j * g.n + r)) fullC = false;
      }
      if (fullR) for (let j = 0; j < g.n; j++) $(`#gsBoard .gs-cell[data-idx="${r * g.n + j}"]`)?.classList.add("is-will-clear");
      if (fullC) for (let j = 0; j < g.n; j++) $(`#gsBoard .gs-cell[data-idx="${j * g.n + r}"]`)?.classList.add("is-will-clear");
    }
  }

  function startPieceDrag(slot, piece, startEv) {
    if (appState.readyLocked || isBoardFrozen()) return;
    if (startEv.cancelable) startEv.preventDefault();
    const g = appState.game;
    const board = $("#gsBoard");
    const ghost = $("#gsDragGhost");
    const srcSlot = $(`#gsHandTray .gs-piece-slot[data-slot="${slot}"]`);
    if (!g || !board || !ghost) return;

    const br = board.getBoundingClientRect();
    const bStyle = getComputedStyle(board);
    const pad = parseFloat(bStyle.paddingLeft) || 4;
    const gap = parseFloat(bStyle.gap) || 3;
    const n = g.n;
    const cellW = (br.width - pad * 2 - gap * (n - 1)) / n;
    const cellH = (br.height - pad * 2 - gap * (n - 1)) / n;
    const stepX = cellW + gap;
    const stepY = cellH + gap;

    const maxX = Math.max(...piece.points.map((p) => p[0])) + 1;
    const maxY = Math.max(...piece.points.map((p) => p[1])) + 1;
    const set = new Set(piece.points.map(([x, y]) => `${x},${y}`));
    let html = "";
    for (let y = 0; y < maxY; y++) {
      for (let x = 0; x < maxX; x++) {
        html += set.has(`${x},${y}`) ? `<i style="background:${PIECE_COLORS[piece.color]}"></i>` : `<i></i>`;
      }
    }
    ghost.style.setProperty("--g-cell", `${Math.max(18, Math.round(cellW))}px`);
    ghost.style.setProperty("--g-gap", `${gap}px`);
    ghost.style.gridTemplateColumns = `repeat(${maxX}, var(--g-cell))`;
    ghost.innerHTML = html;
    ghost.classList.remove("is-snapped", "is-invalid");

    const liftY = startEv.pointerType === "touch"
      ? Math.max(64, Math.min(115, Math.round(cellH * (maxY * 0.5 + 1.35))))
      : 0;

    ghost.style.left = `${startEv.clientX}px`;
    ghost.style.top = `${startEv.clientY - liftY}px`;
    ghost.hidden = false;
    srcSlot?.classList.add("is-dragging");

    const getAnchorCenter = (anchorIdx) => {
      const ar = Math.floor(anchorIdx / n);
      const ac = anchorIdx % n;
      const x = br.left + pad + ac * stepX + (maxX * cellW + (maxX - 1) * gap) / 2;
      const y = br.top + pad + ar * stepY + (maxY * cellH + (maxY - 1) * gap) / 2;
      return { x, y };
    };

    const findSmartAnchor = (gx, gy) => {
      const cur = appState.game;
      if (!cur) return -1;
      const margin = cellW * 0.9;
      if (gx < br.left - margin || gx > br.right + margin || gy < br.top - margin || gy > br.bottom + margin) {
        return -1;
      }
      const fCol = (gx - (br.left + pad)) / stepX - maxX / 2;
      const fRow = (gy - (br.top + pad)) / stepY - maxY / 2;
      const maxR = Math.max(0, n - maxY);
      const maxC = Math.max(0, n - maxX);
      const r0 = Math.max(0, Math.min(maxR, Math.round(fRow)));
      const c0 = Math.max(0, Math.min(maxC, Math.round(fCol)));
      if (E.fitsBlock(cur, piece, r0 * n + c0)) return r0 * n + c0;

      // Magnetic snap to nearest valid adjacent anchor (handles slight overlap & board edges)
      let bestAnchor = -1;
      let bestDist = 1.35;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r > maxR || c > maxC) continue;
          const dist = Math.hypot(r - fRow, c - fCol);
          if (dist <= bestDist && E.fitsBlock(cur, piece, r * n + c)) {
            bestDist = dist;
            bestAnchor = r * n + c;
          }
        }
      }
      return bestAnchor;
    };

    let lastAnchor = -1;
    let lastValidAnchor = -1;
    let lastValidAt = 0;

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      srcSlot?.classList.remove("is-dragging");
      ghost.hidden = true;
      ghost.classList.remove("is-snapped", "is-invalid");
      clearBlockPreview();
    };

    const onMove = (ev) => {
      if (isBoardFrozen() || appState.matchOverSent || appState.finishShowing) {
        cleanup();
        return;
      }
      const gx = ev.clientX;
      const gy = ev.clientY - liftY;
      const anchor = findSmartAnchor(gx, gy);
      if (anchor >= 0) {
        const snap = getAnchorCenter(anchor);
        ghost.style.left = `${gx * 0.35 + snap.x * 0.65}px`;
        ghost.style.top = `${gy * 0.35 + snap.y * 0.65}px`;
        ghost.classList.add("is-snapped");
        ghost.classList.remove("is-invalid");
        lastValidAnchor = anchor;
        lastValidAt = Date.now();
      } else {
        ghost.style.left = `${gx}px`;
        ghost.style.top = `${gy}px`;
        ghost.classList.remove("is-snapped");
        const insideBoard = gx >= br.left && gx <= br.right && gy >= br.top && gy <= br.bottom;
        ghost.classList.toggle("is-invalid", insideBoard);
      }
      if (anchor !== lastAnchor) {
        lastAnchor = anchor;
        if (anchor >= 0) showBlockPreview(piece, anchor);
        else clearBlockPreview();
      }
    };

    const onCancel = () => cleanup();

    const onUp = (ev) => {
      let anchor = findSmartAnchor(ev.clientX, ev.clientY - liftY);
      if (anchor < 0 && lastValidAnchor >= 0 && Date.now() - lastValidAt <= 90) {
        anchor = lastValidAnchor;
      }
      cleanup();
      if (anchor >= 0 && appState.game && E.fitsBlock(appState.game, piece, anchor)) {
        appState.selectedSlot = slot;
        onBoardCellClick(anchor);
      }
    };

    onMove(startEv);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  }

  function renderHand() {
    if (appState.gameKey !== "blocks") return;
    const tray = $("#gsHandTray");
    tray.innerHTML = appState.game.hand
      .map((p, slot) => {
        if (!p) return `<div class="gs-piece-slot is-empty"></div>`;
        const maxX = Math.max(...p.points.map((pt) => pt[0])) + 1;
        const maxY = Math.max(...p.points.map((pt) => pt[1])) + 1;
        const set = new Set(p.points.map(([x, y]) => `${x},${y}`));
        let dots = "";
        for (let y = 0; y < maxY; y++) {
          for (let x = 0; x < maxX; x++) {
            dots += set.has(`${x},${y}`) ? `<i style="background:${PIECE_COLORS[p.color]}"></i>` : `<i></i>`;
          }
        }
        return `<button type="button" class="gs-piece-slot ${appState.selectedSlot === slot ? "is-selected" : ""}" data-slot="${slot}">
          <div class="gs-piece-mini" style="grid-template-columns:repeat(${maxX},13px)">${dots}</div>
        </button>`;
      })
      .join("");

    tray.querySelectorAll("button[data-slot]").forEach((btn) => {
      const slot = Number(btn.dataset.slot);
      const piece = appState.game.hand[slot];
      btn.addEventListener("pointerdown", (ev) => {
        if (!piece || appState.game?.over) return;
        appState.selectedSlot = slot;
        appState.armedHammer = false;
        tray.querySelectorAll(".gs-piece-slot").forEach((x) => x.classList.toggle("is-selected", x === btn));
        startPieceDrag(slot, piece, ev);
      });
    });
  }

  function buildOppBadgesHtml() {
    const out = [];
    if (appState.opponentShield) out.push(`<span class="gs-opp-badge is-shield">Khiên</span>`);
    if (appState.opponentFever) out.push(`<span class="gs-opp-badge is-fever">Fever ×2</span>`);
    if (appState.opponentFog) out.push(`<span class="gs-opp-badge is-fog">Bị đóng băng</span>`);
    if (appState.opponentStealth) out.push(`<span class="gs-opp-badge is-stealth">Đang ẩn bàn</span>`);
    return out.join("");
  }

  function initOpponentBoards() {
    const n = appState.boardSize;
    const total = n * n;
    const mini = $("#gsOppMiniBoard");
    if (mini) {
      mini.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      mini.innerHTML = Array.from({ length: total }, () => `<i></i>`).join("");
    }
    for (const id of ["#gsOppFullBoard", "#gsOppModalBoard"]) {
      const boardEl = $(id);
      if (!boardEl) continue;
      boardEl.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
      boardEl.style.gridTemplateRows = `repeat(${n}, minmax(0, 1fr))`;
      boardEl.innerHTML = Array.from({ length: total }, (_, idx) => `<div class="gs-cell" data-opp-idx="${idx}"></div>`).join("");
      if (!boardEl.dataset.clickBound) {
        boardEl.dataset.clickBound = "1";
        boardEl.addEventListener("click", (ev) => {
          const cell = ev.target.closest?.(".gs-cell[data-opp-idx]");
          if (!cell || !appState.armedAttack || appState.opponentStealth) return;
          fireAttackSkill(appState.armedAttack, Number(cell.dataset.oppIdx));
        });
      }
    }
    appState.lastOppBoardSig = "";
    appState.lastOppMiniSig = "";
    appState.lastOppModalSig = "";
  }

  function buildOpponentModalAttacks() {
    const box = $("#gsOppModalAttacks");
    if (!box) return;
    const list = Object.values(E.SKILL_DEFS).filter((sk) => sk.kind === "attack" && sk.games.includes(appState.gameKey));
    box.innerHTML = list
      .map((sk) => `<button type="button" class="gs-skill-btn is-attack" data-modal-skill="${sk.id}" title="${sk.desc}">
          <span class="gs-skill-cost">${sk.cost}</span>
          ${sk.icon}
          <span>${sk.name}</span>
        </button>`)
      .join("");
    if (!box.dataset.clickBound) {
      box.dataset.clickBound = "1";
      box.addEventListener("click", (ev) => {
        const btn = ev.target.closest?.("button[data-modal-skill]");
        if (!btn || btn.disabled) return;
        triggerSkill(btn.dataset.modalSkill, true);
      });
    }
  }

  function patchOpponentBoardInto(boardEl, stealthEl, sigKey) {
    if (!boardEl) return;
    if (stealthEl) stealthEl.hidden = !appState.opponentStealth;
    const n = appState.boardSize;
    const total = n * n;
    if (boardEl.children.length !== total) initOpponentBoards();
    const isTargeting = Boolean(appState.armedAttack) && !appState.opponentStealth;
    boardEl.classList.toggle("is-targeting", isTargeting);

    const cells = appState.opponentCells || [];
    const frozen = appState.opponentFrozen || [];
    const sig = `${appState.gameKey}|${appState.opponentStealth ? 1 : 0}|${cells.join(",")}|${frozen.join(",")}`;
    if (appState[sigKey] === sig) return;
    const hadPrior = Boolean(appState[sigKey]);
    appState[sigKey] = sig;

    const frozenSet = new Set(frozen);
    const nodes = boardEl.children;
    for (let idx = 0; idx < total; idx++) {
      const el = nodes[idx];
      const val = Number(cells[idx] || 0);
      const isFrozen = frozenSet.has(idx);
      const isStone = appState.gameKey === "blocks" && val === 9;
      let changed = false;
      if (el.classList.contains("is-frozen") !== isFrozen) {
        el.classList.toggle("is-frozen", isFrozen);
        changed = true;
      }
      if (el.classList.contains("is-stone") !== isStone) {
        el.classList.toggle("is-stone", isStone);
        changed = true;
      }
      if (appState.gameKey === "merge") {
        const nextV = val > 0 ? String(val) : "";
        if (el.dataset.v !== nextV) {
          el.dataset.v = nextV;
          el.textContent = nextV;
          changed = true;
        }
        el.removeAttribute("data-c");
      } else {
        const nextC = val > 0 && val < 9 ? String(val) : "";
        if (el.dataset.c !== nextC) {
          el.dataset.c = nextC;
          changed = true;
        }
        if (el.textContent) el.textContent = "";
        el.removeAttribute("data-v");
      }
      if (hadPrior && changed && appState.vfxOn) {
        el.classList.remove("is-cell-pop");
        void el.offsetWidth;
        el.classList.add("is-cell-pop");
      }
    }
  }

  function renderOpponentModalAttacks() {
    const box = $("#gsOppModalAttacks");
    const g = appState.game;
    if (!box || !g) return;
    if (!box.children.length) buildOpponentModalAttacks();
    const now = Date.now();
    box.querySelectorAll("button[data-modal-skill]").forEach((btn) => {
      const sk = E.SKILL_DEFS[btn.dataset.modalSkill];
      if (!sk) return;
      const cdLeft = Math.max(0, Math.ceil(((appState.cooldowns[sk.id] || 0) - now) / 1000));
      const disabled = g.energy < sk.cost || cdLeft > 0 || g.over;
      if (btn.disabled !== disabled) btn.disabled = disabled;
      btn.classList.toggle("is-armed", appState.armedAttack === sk.id);
      const costEl = btn.querySelector(".gs-skill-cost");
      const costTxt = cdLeft > 0 ? `${cdLeft}s` : String(sk.cost);
      if (costEl && costEl.textContent !== costTxt) costEl.textContent = costTxt;
    });
  }

  function renderOpponentViews() {
    $("#gsOppScore").textContent = appState.opponentScore.toLocaleString("vi-VN");
    $("#gsOppModalScore").textContent = `${appState.opponentScore.toLocaleString("vi-VN")} điểm`;
    $("#gsOppShieldPip").hidden = !appState.opponentShield;
    $("#gsOppMiniBtn").classList.toggle("has-shield", appState.opponentShield);

    const mini = $("#gsOppMiniBoard");
    const n = appState.boardSize;
    const total = n * n;
    if (mini && mini.children.length !== total) initOpponentBoards();
    const cells = appState.opponentCells || [];
    const frozen = appState.opponentFrozen || [];
    const miniSig = `${appState.opponentStealth ? 1 : 0}|${cells.join(",")}|${frozen.join(",")}`;
    if (mini && appState.lastOppMiniSig !== miniSig) {
      appState.lastOppMiniSig = miniSig;
      const frozenSet = new Set(frozen);
      const nodes = mini.children;
      for (let i = 0; i < total; i++) {
        const v = cells[i] || 0;
        const cls = appState.opponentStealth
          ? "stone"
          : frozenSet.has(i) ? "ice" : v === 9 ? "stone" : v >= 64 ? "hot" : v > 0 ? "on" : "";
        if (nodes[i].className !== cls) nodes[i].className = cls;
      }
    }

    const badgesHtml = buildOppBadgesHtml();
    if ($("#gsOppFullBadges").innerHTML !== badgesHtml) $("#gsOppFullBadges").innerHTML = badgesHtml;
    if ($("#gsOppModalBadges").innerHTML !== badgesHtml) $("#gsOppModalBadges").innerHTML = badgesHtml;
    $("#gsOppBoardFrame").classList.toggle("is-shield-aura", appState.opponentShield);
    $("#gsOppModalFrame").classList.toggle("is-shield-aura", appState.opponentShield);
    $("#gsOppBoardFrame").classList.toggle("is-fever-active", appState.opponentFever);
    $("#gsOppModalFrame").classList.toggle("is-fever-active", appState.opponentFever);
    $("#gsOppBoardFrame").classList.toggle("is-frozen-aura", appState.opponentFog);
    $("#gsOppModalFrame").classList.toggle("is-frozen-aura", appState.opponentFog);

    const targetLabel = appState.armedAttack === "freeze"
      ? "Chọn 1 ô để Khóa ô"
      : appState.armedAttack === "hazard"
        ? "Chọn 1 ô để Phá bàn"
        : "";
    $("#gsOppTacticalBar").hidden = !appState.armedAttack;
    $("#gsOppTacticalText").textContent = targetLabel || "Chọn ô trên bàn đối thủ";
    $("#gsOppTargetHint").hidden = !appState.armedAttack;
    $("#gsOppTargetHint").textContent = targetLabel;
    $("#gsOppModalTargetBar").hidden = !appState.armedAttack;
    $("#gsOppModalTargetText").textContent = targetLabel || "Chạm vào 1 ô trên bàn đối thủ";

    patchOpponentBoardInto($("#gsOppFullBoard"), $("#gsOppStealthCover"), "lastOppBoardSig");
    if ($("#gsOppInspectModal").open) {
      patchOpponentBoardInto($("#gsOppModalBoard"), $("#gsOppModalStealthCover"), "lastOppModalSig");
      renderOpponentModalAttacks();
    }
  }

  function flashOpponentBoard() {
    for (const id of ["#gsOppBoardFrame", "#gsOppModalFrame"]) {
      const el = $(id);
      if (!el) continue;
      el.classList.remove("is-hit-flash");
      void el.offsetWidth;
      el.classList.add("is-hit-flash");
    }
  }

  function clearAttackTargeting() {
    appState.armedAttack = null;
    renderOpponentViews();
    renderSkillDock();
  }

  function openOpponentInspector() {
    if (appState.opponentType === "solo") return;
    const dlg = $("#gsOppInspectModal");
    appState.lastOppModalSig = "";
    patchOpponentBoardInto($("#gsOppModalBoard"), $("#gsOppModalStealthCover"), "lastOppModalSig");
    buildOpponentModalAttacks();
    renderOpponentModalAttacks();
    if (!dlg.open) dlg.showModal();
  }

  function fireAttackSkill(skillId, targetIdx = -1) {
    const g = appState.game;
    const sk = E.SKILL_DEFS[skillId];
    if (!g || !sk || g.over) return;
    if (g.energy < sk.cost || Date.now() < (appState.cooldowns[skillId] || 0)) return;
    E.addEnergy(g, -sk.cost);
    appState.cooldowns[skillId] = Date.now() + sk.cooldownSec * 1000;
    appState.armedAttack = null;

    if (appState.opponentType === "bot" && appState.botGame) {
      const res = E.applyIncomingAttack(appState.botGame, skillId, targetIdx);
      syncBotTelemetry();
      flashOpponentBoard();
      if (res.blocked) {
        const oppName = appState.opponentProfile?.displayName || "Đối thủ";
        showStatusBanner(res.perfectParry ? `${oppName} phản chặn hoàn hảo` : `${oppName} đã chặn đòn phá`, true);
        spawnShieldBlockVfx("#gsOppFxLayer", "#gsOppBoardFrame", Boolean(res.perfectParry));
        playSfx(res.perfectParry ? "parry" : "shieldBlock");
      } else {
        showStatusBanner(
          skillId === "fog" ? "Đã đóng băng bàn đối thủ 3 giây" : `Đã tung ${sk.name} vào đối thủ`,
          false
        );
        const fxColor = skillId === "fog" || skillId === "freeze" ? "#7dd3fc" : "#fb7185";
        spawnFxRing("#gsOppFxLayer", fxColor);
        spawnFxSparks("#gsOppFxLayer", fxColor, 12);
        spawnFxFloat("#gsOppFxLayer", sk.name.toUpperCase(), fxColor, { big: true });
        playSfx(skillId);
      }
    } else {
      wsSend({ type: "attack", skill: skillId, targetIdx });
      flashOpponentBoard();
      showStatusBanner(
        skillId === "fog" ? "Đã đóng băng bàn đối thủ 3 giây" : `Đã tung ${sk.name} vào đối thủ`,
        false
      );
      const fxColor = skillId === "fog" || skillId === "freeze" ? "#7dd3fc" : "#fb7185";
      spawnFxRing("#gsOppFxLayer", fxColor);
      spawnFxSparks("#gsOppFxLayer", fxColor, 12);
      playSfx(skillId);
    }

    if ($("#gsOppInspectModal").open) $("#gsOppInspectModal").close();
    renderBoard();
    renderSkillDock();
    renderOpponentViews();
    syncStateOut();
  }

  function buildSkillDock() {
    const grid = $("#gsSkillGrid");
    if (!grid) return;
    const supports = [];
    const attacks = [];
    for (const sk of Object.values(E.SKILL_DEFS)) {
      if (!sk.games.includes(appState.gameKey)) continue;
      if (appState.opponentType === "solo" && sk.kind === "attack") continue;
      if (sk.kind === "attack") attacks.push(sk);
      else supports.push(sk);
    }
    const list = [...supports, ...attacks];
    const isVersus = attacks.length > 0;
    grid.classList.toggle("is-versus-grid", isVersus);
    grid.classList.toggle("is-solo-grid", !isVersus);
    const colHeads = $("#gsSkillColHeads");
    if (colHeads) colHeads.hidden = !isVersus;
    grid.innerHTML = list
      .map((sk) => `<button type="button" class="gs-skill-btn ${sk.kind === "attack" ? "is-attack" : ""}" data-skill="${sk.id}" data-kind="${sk.kind}" title="${sk.desc}" aria-label="${sk.name} (${sk.cost} năng lượng)">
          <span class="gs-skill-cost">${sk.cost}</span>
          ${sk.icon}
          <span>${sk.name}</span>
        </button>`)
      .join("");
    if (!grid.dataset.clickBound) {
      grid.dataset.clickBound = "1";
      grid.addEventListener("click", (ev) => {
        const btn = ev.target.closest?.("button[data-skill]");
        if (!btn || btn.disabled) return;
        triggerSkill(btn.dataset.skill, false);
      });
    }
  }

  function renderSkillDock() {
    const g = appState.game;
    const grid = $("#gsSkillGrid");
    if (!g || !grid) return;
    if (!grid.children.length) buildSkillDock();
    const now = Date.now();
    const needsRescue = Boolean(g.noMoves && !g.over);
    grid.querySelectorAll("button[data-skill]").forEach((btn) => {
      const sk = E.SKILL_DEFS[btn.dataset.skill];
      if (!sk) return;
      const cdLeft = Math.max(0, Math.ceil(((appState.cooldowns[sk.id] || 0) - now) / 1000));
      const disabled = g.energy < sk.cost || cdLeft > 0 || g.over || (sk.id === "undo" && g.history.length === 0);
      if (btn.disabled !== disabled) btn.disabled = disabled;
      const armed = (sk.id === "hammer" && appState.armedHammer) || appState.armedAttack === sk.id;
      btn.classList.toggle("is-armed", armed);
      const isRescue =
        needsRescue &&
        !disabled &&
        ((g.gameKey === "blocks" && (sk.id === "reroll" || sk.id === "hammer")) ||
          (g.gameKey === "merge" && (sk.id === "undo" || sk.id === "hammer")));
      btn.classList.toggle("is-rescue-glow", isRescue);
      const costEl = btn.querySelector(".gs-skill-cost");
      const costTxt = cdLeft > 0 ? `${cdLeft}s` : String(sk.cost);
      if (costEl && costEl.textContent !== costTxt) costEl.textContent = costTxt;
    });
  }

  function triggerSkill(skillId, fromModal = false) {
    const g = appState.game;
    const sk = E.SKILL_DEFS[skillId];
    if (!g || !sk || g.over || appState.readyLocked || isBoardFrozen()) return;
    if (g.energy < sk.cost || Date.now() < (appState.cooldowns[skillId] || 0)) return;
    if (skillId === "hammer") {
      appState.armedAttack = null;
      appState.armedHammer = !appState.armedHammer;
      showToast(appState.armedHammer ? "Chạm vào ô trên bàn để dùng Búa phá" : "Đã hủy Búa phá");
      renderBoard();
      renderSkillDock();
      renderOpponentViews();
      return;
    }
    if (skillId === "freeze" || skillId === "hazard") {
      appState.armedHammer = false;
      // 1-tap instant smart strike from the booster bar!
      if (!fromModal) {
        const smartIdx = appState.opponentStealth
          ? -1
          : E.pickSmartTargetIdx(appState.opponentCells, appState.opponentFrozen, appState.boardSize, appState.gameKey, skillId);
        fireAttackSkill(skillId, smartIdx);
        return;
      }
      // Inside Opponent Inspector Modal: first tap arms precision targeting, second tap auto-fires
      if (appState.armedAttack === skillId) {
        const smartIdx = appState.opponentStealth
          ? -1
          : E.pickSmartTargetIdx(appState.opponentCells, appState.opponentFrozen, appState.boardSize, appState.gameKey, skillId);
        fireAttackSkill(skillId, smartIdx);
        return;
      }
      if (appState.opponentStealth) {
        fireAttackSkill(skillId, -1);
        return;
      }
      appState.armedAttack = skillId;
      renderBoard();
      renderSkillDock();
      renderOpponentViews();
      return;
    }
    if (skillId === "fog") {
      fireAttackSkill("fog", -1);
      return;
    }
    if (skillId === "undo" && g.history.length === 0) {
      showToast("Không còn nước đi để quay lại");
      return;
    }
    E.addEnergy(g, -sk.cost);
    appState.cooldowns[skillId] = Date.now() + sk.cooldownSec * 1000;
    appState.armedAttack = null;
    if (skillId === "undo" && g.history.length > 0) {
      const prev = g.history.pop();
      g.cells = prev.cells;
      g.score = prev.score;
      g.frozen = prev.frozen;
      g.noMoves = E.checkNoMoves(g);
      if (!g.noMoves) clearRescueOverlay();
      spawnFxRing("#gsFxLayer", "#38bdf8");
      spawnFxFloat("#gsFxLayer", "QUAY LẠI", "#7dd3fc");
      playSfx("snap");
      showToast("Đã quay lại 1 nước đi");
    } else if (skillId === "reroll") {
      g.hand = E.createSmartHand(g);
      g.noMoves = E.checkNoMoves(g);
      if (!g.noMoves) clearRescueOverlay();
      appState.selectedSlot = 0;
      spawnFxRing("#gsFxLayer", "#c084fc");
      spawnFxSparks("#gsFxLayer", "#fde047", 10);
      spawnFxFloat("#gsFxLayer", "ĐỔI GẠCH", "#fef08a");
      playSfx("snap");
      renderHand();
      showToast("Đã đổi khay gạch mới");
    } else if (skillId === "shield") {
      g.shieldUntil = Date.now() + 5_000;
      g.shieldActivatedAt = Date.now();
      spawnFxRing("#gsFxLayer", "#34d399");
      spawnFxSparks("#gsFxLayer", "#6ee7b7", 10);
      spawnFxFloat("#gsFxLayer", "KHIÊN CHẮN", "#6ee7b7", { big: true });
      playSfx("shield");
      showStatusBanner("Khiên chắn kích hoạt 5 giây", true);
    }
    renderBoard();
    renderSkillDock();
    renderOpponentViews();
    syncStateOut();
  }

  function handleIncomingAttack(skillId, fromName, targetIdx = -1) {
    const g = appState.game;
    const sk = E.SKILL_DEFS[skillId];
    if (!g || !sk || g.over) return;
    const res = E.applyIncomingAttack(g, skillId, targetIdx);
    if (res.blocked) {
      showStatusBanner(
        res.perfectParry ? "Phản chặn hoàn hảo, hoàn 20 năng lượng" : "Khiên chắn đã chặn đòn phá",
        true
      );
      spawnShieldBlockVfx("#gsFxLayer", "#gsBoardFrame", Boolean(res.perfectParry));
      wsSend({ type: "shield_blocked", skill: skillId, perfectParry: Boolean(res.perfectParry) });
      playSfx(res.perfectParry ? "parry" : "shieldBlock");
      renderBoard();
      renderSkillDock();
    } else {
      showStatusBanner(`${fromName} vừa dùng ${sk.name}`, false);
      const fxColor = skillId === "fog" || skillId === "freeze" ? "#7dd3fc" : "#fb7185";
      shakeCabinet("#gsBoardFrame", skillId === "hazard" || skillId === "fog");
      spawnFxRing("#gsFxLayer", fxColor);
      spawnFxSparks("#gsFxLayer", fxColor, 12);
      spawnFxFloat("#gsFxLayer", sk.name.toUpperCase(), fxColor, { big: true });
      playSfx(skillId);
      renderBoard(res.affected || null);
      if (g.noMoves) syncDeadEndState(Date.now());
    }
  }

  function syncStateOut() {
    if (!appState.game) return;
    if (appState.opponentType === "pvp" || appState.opponentType === "room") {
      const now = Date.now();
      wsSend({
        type: "state_update",
        score: appState.game.score,
        cells: appState.game.cells,
        frozen: Object.keys(appState.game.frozen || {}).map(Number),
        combo: appState.game.combo,
        shieldActive: now < appState.game.shieldUntil,
        fogActive: now < appState.game.fogUntil,
        stealthActive: now < appState.game.stealthUntil,
        feverActive: now < appState.game.feverUntil,
      });
    }
  }

  function onBoardCellClick(idx) {
    const g = appState.game;
    if (!g || g.over || appState.readyLocked || isBoardFrozen()) return;
    if (appState.armedHammer) {
      const sk = E.SKILL_DEFS.hammer;
      const hRes = E.applyHammer(g, idx);
      if (hRes?.ok) {
        E.addEnergy(g, -sk.cost);
        appState.cooldowns.hammer = Date.now() + sk.cooldownSec * 1000;
        appState.armedHammer = false;
        if (!g.noMoves) clearRescueOverlay();
        const pos = getCellCenterPct(idx, g.n);
        shakeCabinet("#gsBoardFrame", true);
        spawnFxRing("#gsFxLayer", "#f59e0b", pos.x, pos.y);
        spawnFxSparks("#gsFxLayer", "#fef08a", 12, pos.x, pos.y);
        spawnFxFloat("#gsFxLayer", hRes.stonesBroken > 0 ? `+${hRes.stonesBroken * 10}⚡` : "BÚA PHÁ", "#fef08a", { x: pos.x, y: pos.y });
        playSfx("hammer");
        if (hRes.stonesBroken > 0) showToast(`Hoàn ${hRes.stonesBroken * 10} năng lượng từ phá đá`);
        renderBoard(hRes.affected || null);
        renderSkillDock();
        syncStateOut();
      } else showToast("Hãy chọn ô có gạch để phá");
      return;
    }
    if (g.gameKey !== "blocks") return;
    if (appState.selectedSlot < 0 || !g.hand[appState.selectedSlot]) return;
    const r = E.placeBlock(g, appState.selectedSlot, idx);
    if (!r.placed) return;
    if (r.lines > 0) {
      spawnLineSweeps("#gsFxLayer", r.clearRows, r.clearCols, g.n);
      const pos = getCellCenterPct(idx, g.n);
      spawnFxSparks("#gsFxLayer", PIECE_COLORS[r.color] || "#fde047", Math.min(18, 6 + r.lines * 5), pos.x, pos.y);
      spawnFxFloat("#gsFxLayer", r.combo >= 2 ? `+${r.gained} COMBO ×${r.combo}` : `+${r.gained}`, r.feverActive ? "#fef08a" : "#ffffff", { x: pos.x, y: pos.y, big: r.lines >= 2 || r.combo >= 2 });
      shakeCabinet("#gsBoardFrame", r.lines >= 2);
    }
    playSfx(r.lines > 0 ? "clear" : "snap", g.combo);
    appState.selectedSlot = g.hand.findIndex((p) => p !== null);
    renderBoard(r.placedCells);
    renderHand();
    renderSkillDock();
    syncStateOut();
    if (g.noMoves) syncDeadEndState(Date.now());
  }

  function perform2048Dir(dir) {
    const g = appState.game;
    if (!g || g.gameKey !== "merge" || g.over || appState.readyLocked || isBoardFrozen()) return;
    const r = E.slide2048(g, dir);
    if (!r.moved) return;
    if (r.mergedCount > 0) {
      const mIdx = r.mergedCells?.[0] ?? 0;
      const pos = getCellCenterPct(mIdx, g.n);
      spawnFxRing("#gsFxLayer", r.feverActive ? "#fde047" : "#38bdf8", pos.x, pos.y);
      spawnFxFloat("#gsFxLayer", `+${r.gained}`, r.feverActive ? "#fef08a" : "#e0f2fe", { x: pos.x, y: pos.y, big: r.mergedCount >= 2 });
      if (r.mergedCount >= 2) shakeCabinet("#gsBoardFrame", false);
    }
    playSfx(r.mergedCount > 0 ? "merge" : "snap", g.combo);
    const pops = [...(r.mergedCells || [])];
    if (r.spawnedIdx >= 0) pops.push(r.spawnedIdx);
    renderBoard(pops);
    renderSkillDock();
    syncStateOut();
    if (g.noMoves) syncDeadEndState(Date.now());
  }

  function handleLocalOver() {
    if (appState.matchOverSent) return;
    clearRescueOverlay();
    appState.matchOverSent = true;
    const board = $("#gsBoard");
    board.classList.add("is-lose-wave");
    playTone(180, 0.28, "sawtooth");
    setTimeout(() => {
      board.classList.remove("is-lose-wave");
      if (appState.opponentType === "pvp" || appState.opponentType === "room") {
        wsSend({ type: "player_over", score: appState.game?.score || 0 });
        if (appState.mode === "timed") showToast("Bạn đã hết nước đi, chờ hết giờ để tính điểm.");
      } else if (appState.opponentType === "bot") {
        if (appState.mode === "survival") endMatch("loss", appState.botGame?.score || 0);
        else showToast("Bạn đã hết nước đi, chờ hết giờ để tính điểm.");
      } else endMatch("finish", 0);
    }, 780);
  }

  async function endMatch(outcome, oppScore, reason = "") {
    if (appState.finishShowing) return;
    clearMatchIntervals(true);
    clearRescueOverlay();
    stopClockTicking();
    appState.matchOverSent = true;
    appState.finishShowing = true;
    const fogEl = $("#gsFogOverlay");
    if (fogEl) fogEl.hidden = true;

    const score = appState.game?.score || 0;
    const durationSec = Math.max(1, Math.round((Date.now() - (appState.matchStartedAt || Date.now())) / 1000));
    const isWin = outcome === "win";
    const isLoss = outcome === "loss";
    const card = $("#gsResultCard");
    card.classList.toggle("is-loss", isLoss);
    $("#gsResultTitle").textContent = isWin ? "CHIẾN THẮNG" : isLoss ? "THẤT BẠI" : outcome === "draw" ? "HÒA NHAU" : "KẾT THÚC";
    $("#gsResMyScore").textContent = score.toLocaleString("vi-VN");
    $("#gsResOppBox").hidden = appState.opponentType === "solo";
    $("#gsResOppLabel").textContent = appState.opponentProfile.displayName;
    $("#gsResOppScore").textContent = Number(oppScore || 0).toLocaleString("vi-VN");
    $("#gsResRecordBadge").hidden = true;
    appState.lastResult = { outcome, score, oppScore, isNewRecord: false };

    const fov = $("#gsFinishOverlay");
    const fsub = $("#gsFinishSub");
    if (fsub) {
      fsub.textContent = reason === "time_up"
        ? "Hết giờ thi đấu"
        : isWin
          ? "Bạn đã giành chiến thắng"
          : outcome === "finish"
            ? "Hoàn thành ván chơi"
            : "Đang tổng kết điểm số";
    }
    if (fov) {
      fov.classList.remove("is-fading");
      fov.hidden = false;
    }
    if (!isLoss) $("#gsBoard")?.classList.add("is-win-wave");

    // Submit match result in background while finish screen + outro plays
    if (appState.token) {
      apiFetch("/api/games/result", {
        method: "POST",
        body: JSON.stringify({
          gameKey: appState.gameKey,
          mode: appState.mode,
          opponentType: appState.isVirtualPvp ? "pvp" : appState.opponentType,
          difficulty: appState.opponentType === "bot" && !appState.isVirtualPvp ? appState.difficulty : "",
          boardSize: appState.boardSize,
          score,
          opponentScore: Number(oppScore || 0),
          outcome,
          durationSec,
        }),
      })
        .then((res) => {
          appState.records = res.records || appState.records;
          appState.stats = res.stats || appState.stats;
          if (res.isNewRecord) {
            if (appState.lastResult) appState.lastResult.isNewRecord = true;
            $("#gsResRecordBadge").hidden = false;
          }
          syncProfileHud();
        })
        .catch(() => {});
    }

    let revealed = false;
    const revealResultCinema = () => {
      if (revealed) return;
      revealed = true;
      if (typeof appState.finishCleanup === "function") {
        appState.finishCleanup();
        appState.finishCleanup = null;
      }
      if (fov) fov.classList.add("is-fading");
      const t = setTimeout(() => {
        clearFinishOverlay();
        $("#gsBoard")?.classList.remove("is-win-wave");
        setBgm("none", 120);
        playSfx(!isLoss ? "victory" : "defeat");
        $("#gsResultModal").showModal();
      }, 240);
      appState.finishTimers.push(t);
    };

    if (!appState.soundOn) {
      setBgm("none", 150);
      appState.finishTimers.push(setTimeout(revealResultCinema, 1600));
      return;
    }

    const climax = getBgmEl("battleClimax");
    const dur = climax && Number.isFinite(climax.duration) && climax.duration > 30 ? climax.duration : 38.03;
    const climaxAlreadyEnded = Boolean(climax && climax.ended && appState.bgmMode === "battleClimax");
    const climaxRunningNearEnd =
      climax && !climax.paused && !climax.ended && dur - climax.currentTime >= 0.4 && dur - climax.currentTime <= 7.5;

    if (climaxAlreadyEnded) {
      setBgm("none", 150);
      appState.finishTimers.push(setTimeout(revealResultCinema, 900));
    } else if (climaxRunningNearEnd) {
      climax.loop = false;
      const remMs = Math.max(800, Math.round((dur - climax.currentTime) * 1000));
      const onEnd = () => revealResultCinema();
      climax.addEventListener("ended", onEnd, { once: true });
      appState.finishCleanup = () => climax.removeEventListener("ended", onEnd);
      appState.finishTimers.push(setTimeout(revealResultCinema, remMs + 700));
    } else {
      if (bgmPool.battleMain) fadeBgmTo("battleMain", 0, 180, true);
      if (climax) {
        appState.bgmMode = "battleClimax";
        climax.loop = false;
        climax.volume = BGM_TRACKS.battleClimax.vol;
        const onEnd = () => revealResultCinema();
        climax.addEventListener("ended", onEnd, { once: true });
        const startAtFinale = () => {
          try { climax.currentTime = 33.65; } catch {}
          const pr = climax.play();
          if (pr && typeof pr.catch === "function") {
            pr.catch(() => {
              appState.finishTimers.push(setTimeout(revealResultCinema, 1800));
            });
          }
        };
        if (climax.readyState >= 1) {
          startAtFinale();
        } else {
          const onMeta = () => startAtFinale();
          climax.addEventListener("loadedmetadata", onMeta, { once: true });
          climax.load();
          appState.finishCleanup = () => {
            climax.removeEventListener("ended", onEnd);
            climax.removeEventListener("loadedmetadata", onMeta);
          };
        }
        if (!appState.finishCleanup) {
          appState.finishCleanup = () => climax.removeEventListener("ended", onEnd);
        }
        appState.finishTimers.push(setTimeout(revealResultCinema, 5200));
      } else {
        appState.finishTimers.push(setTimeout(revealResultCinema, 1800));
      }
    }
  }

  function bindEvents() {
    $$(".gs-ribbon-tab").forEach((tab) => {
      tab.onclick = () => {
        appState.gameKey = tab.dataset.game;
        $$(".gs-ribbon-tab").forEach((x) => {
          const on = x === tab;
          x.classList.toggle("is-active", on);
          x.setAttribute("aria-selected", String(on));
        });
        appState.boardSize = E.VALID_SIZES[appState.gameKey][0];
        syncProfileHud();
      };
    });

    $$("[data-opp]").forEach((btn) => { btn.onclick = () => openSetup(btn.dataset.opp); });
    $$("[data-back='lobby']").forEach((btn) => { btn.onclick = () => setView("viewLobby"); });

    $("#gsModeChoices").querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => {
        appState.mode = btn.dataset.mode;
        appState.durationSec = Number(btn.dataset.duration || 120);
        $("#gsModeChoices").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === btn));
      };
    });

    $("#gsDiffChoices").querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => {
        appState.difficulty = btn.dataset.diff;
        $("#gsDiffChoices").querySelectorAll("button").forEach((x) => x.classList.toggle("is-active", x === btn));
      };
    });

    $("#gsStartActionBtn").onclick = () => {
      if (appState.opponentType === "pvp") startQueueMatchmaking();
      else if (appState.opponentType === "room") createFriendRoom();
      else beginArenaMatch(Math.floor(Math.random() * 1e9));
    };

    $("#gsRoomJoinBtn").onclick = () => joinFriendRoom($("#gsRoomCodeInput").value);
    $("#gsCopyRoomCodeBtn").onclick = () => {
      const code = $("#gsRoomCodeText").textContent;
      navigator.clipboard?.writeText(code).then(() => showToast(`Đã sao chép mã ${code}`)).catch(() => showToast(code));
    };
    const cancelQueue = () => { stopQueueTimers(); wsSend({ type: "queue_cancel" }); wsSend({ type: "room_leave" }); setView("viewSetup"); };
    $("#gsCancelMatchBtn").onclick = cancelQueue;
    $("#gsCancelMatchTop").onclick = cancelQueue;
    $("#gsRetryQueueBtn").onclick = () => startQueueMatchmaking();
    $("#gsSwitchBotBtn").onclick = () => { appState.isVirtualPvp = false; appState.opponentType = "bot"; beginArenaMatch(Math.floor(Math.random() * 1e9)); };

    $("#gsDpad").querySelectorAll("button[data-dir]").forEach((btn) => { btn.onclick = () => perform2048Dir(Number(btn.dataset.dir)); });
    document.addEventListener("keydown", (ev) => {
      if (!$("#viewArena").classList.contains("is-active") || appState.gameKey !== "merge") return;
      const map = { ArrowLeft: 0, ArrowUp: 1, ArrowRight: 2, ArrowDown: 3, a: 0, w: 1, d: 2, s: 3 };
      if (map[ev.key] !== undefined) { ev.preventDefault(); perform2048Dir(map[ev.key]); }
    });

    let tx = 0, ty = 0;
    const frame = $("#gsBoardFrame");
    frame.addEventListener("touchstart", (e) => { if (appState.gameKey !== "merge") return; tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
    frame.addEventListener("touchend", (e) => {
      if (appState.gameKey !== "merge" || appState.readyLocked || isBoardFrozen()) return;
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      perform2048Dir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : (dy > 0 ? 3 : 1));
    }, { passive: true });

    let pendingLeaveAction = null;
    const performExitStudio = () => {
      if (window.parent && window.parent !== window) window.parent.postMessage({ type: "rs-games-close" }, "*");
      else if (window.opener && !window.opener.closed) window.close();
      else location.href = "https://research.id.vn";
    };
    const openLeaveConfirm = (action) => {
      pendingLeaveAction = action;
      const msgEl = $("#gsLeaveConfirmMsg");
      if (msgEl) {
        msgEl.textContent = appState.opponentType === "solo"
          ? "Ván chơi hiện tại sẽ kết thúc và lưu điểm bạn đang có."
          : "Nếu rời trận ngay lúc này, bạn sẽ bị xử thua. Bạn có chắc muốn rời không?";
      }
      $("#gsLeaveConfirmModal")?.showModal();
    };
    const closeLeaveConfirm = () => {
      pendingLeaveAction = null;
      $("#gsLeaveConfirmModal")?.close();
    };

    $("#gsForfeitBtn").onclick = () => {
      if (appState.matchOverSent || appState.finishShowing) return;
      openLeaveConfirm("forfeit");
    };

    $("#gsLeaveCloseX").onclick = closeLeaveConfirm;
    $("#gsLeaveCancelBtn").onclick = closeLeaveConfirm;
    $("#gsLeaveConfirmModal").addEventListener("click", (ev) => {
      if (ev.target === $("#gsLeaveConfirmModal")) closeLeaveConfirm();
    });
    $("#gsLeaveConfirmModal").addEventListener("cancel", () => { pendingLeaveAction = null; });
    $("#gsLeaveConfirmBtn").onclick = () => {
      const action = pendingLeaveAction;
      closeLeaveConfirm();
      if (appState.opponentType === "pvp" || appState.opponentType === "room") wsSend({ type: "forfeit" });
      if (action === "exit") {
        clearMatchIntervals();
        setBgm("none", 100);
        performExitStudio();
      } else {
        clearMatchIntervals();
        endMatch(appState.opponentType === "solo" ? "finish" : "loss", appState.opponentScore);
      }
    };

    $("#gsVfxBtn")?.addEventListener("click", () => {
      appState.vfxOn = !appState.vfxOn;
      try { localStorage.setItem("rs_games_vfx", appState.vfxOn ? "1" : "0"); } catch {}
      syncVfxUi();
      showToast(appState.vfxOn ? "Đã bật hiệu ứng" : "Đã tắt hiệu ứng");
    });
    $("#gsSoundBtn").onclick = () => {
      appState.soundOn = !appState.soundOn;
      try { localStorage.setItem("rs_games_sound", appState.soundOn ? "1" : "0"); } catch {}
      $("#gsSoundBtn").classList.toggle("is-muted", !appState.soundOn);
      syncBgmWithSoundToggle();
    };
    $("#gsOppMiniBtn").onclick = () => openOpponentInspector();
    $("#gsOppModalCloseBtn").onclick = () => { clearAttackTargeting(); $("#gsOppInspectModal").close(); };
    $("#gsOppInspectModal").addEventListener("cancel", () => clearAttackTargeting());
    $("#gsOppInspectModal").addEventListener("click", (ev) => {
      if (ev.target === $("#gsOppInspectModal")) { clearAttackTargeting(); $("#gsOppInspectModal").close(); }
    });
    $("#gsOppRandomFireBtn").onclick = () => { if (appState.armedAttack) fireAttackSkill(appState.armedAttack, -1); };
    $("#gsOppCancelTargetBtn").onclick = () => clearAttackTargeting();
    $("#gsOppModalRandomBtn").onclick = () => { if (appState.armedAttack) fireAttackSkill(appState.armedAttack, -1); };
    $("#gsOppModalCancelBtn").onclick = () => { clearAttackTargeting(); };
    $("#gsGuideBtn").onclick = () => $("#gsGuideModal").showModal();
    $("#gsLobbyGuideBtn").onclick = () => $("#gsGuideModal").showModal();
    $("#gsGuideCloseX").onclick = () => $("#gsGuideModal").close();
    $("#gsGuideCloseBtn").onclick = () => $("#gsGuideModal").close();
    $("#gsGuideModal").addEventListener("click", (ev) => {
      if (ev.target === $("#gsGuideModal")) $("#gsGuideModal").close();
    });
    $("#gsExitBtn").onclick = () => {
      if ($("#viewArena")?.classList.contains("is-active") && !appState.matchOverSent && !appState.finishShowing) {
        openLeaveConfirm("exit");
        return;
      }
      performExitStudio();
    };

    $("#gsShareResultBtn").onclick = () => {
      const r = appState.lastResult || { score: 0, isNewRecord: false, outcome: "finish" };
      const gameLabel = appState.gameKey === "merge" ? "2048" : "Xếp gạch";
      const verb = r.outcome === "win" ? "chiến thắng với" : "đạt";
      const rec = r.isNewRecord ? ", phá kỷ lục cá nhân mới" : "";
      const txt = `Mình đã ${verb} ${Number(r.score || 0).toLocaleString("vi-VN")} điểm từ trò chơi ${gameLabel}${rec}, mau chơi cùng mình tại https://research.id.vn/#games/${appState.gameKey}`;
      navigator.clipboard?.writeText(txt).then(() => showToast("Đã sao chép kết quả")).catch(() => showToast(txt));
    };
    $("#gsRematchBtn").onclick = () => {
      $("#gsResultModal").close();
      if (appState.opponentType === "pvp" || appState.isVirtualPvp) startQueueMatchmaking();
      else if (appState.opponentType === "room") createFriendRoom();
      else beginArenaMatch(Math.floor(Math.random() * 1e9));
    };
    $("#gsBackLobbyBtn").onclick = () => { $("#gsResultModal").close(); setView("viewLobby"); };
  }

  async function init() {
    syncVfxUi();
    $("#gsSoundBtn")?.classList.toggle("is-muted", !appState.soundOn);
    const unlockAudio = () => {
      if (getAudioCtx._ctx?.state === "suspended") {
        getAudioCtx._ctx.resume().catch(() => {});
      }
      if (bgmNeedsUnlock || (appState.soundOn && appState.bgmMode === "none" && $("#viewLobby")?.classList.contains("is-active"))) {
        if ($("#viewArena")?.classList.contains("is-active") && appState.game && !appState.game.over) {
          syncArenaBgmIntensity();
        } else {
          setBgm("lobby", 500);
        }
      }
      if (!bgmNeedsUnlock && (!getAudioCtx._ctx || getAudioCtx._ctx.state === "running")) {
        window.removeEventListener("pointerdown", unlockAudio);
        window.removeEventListener("keydown", unlockAudio);
      }
    };
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopClockTicking();
        for (const k of Object.keys(BGM_TRACKS)) {
          if (bgmPool[k] && !bgmPool[k].paused) fadeBgmTo(k, 0, 150, true);
        }
      } else if (appState.soundOn) {
        if (appState.bgmMode && appState.bgmMode !== "none") setBgm(appState.bgmMode, 300);
        syncClockTicking();
      }
    });
    renderGuideSkills();
    bindEvents();
    $$(".gs-ribbon-tab").forEach((t) => {
      const on = t.dataset.game === appState.gameKey;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", String(on));
    });
    appState.boardSize = E.VALID_SIZES[appState.gameKey][0];
    setBgm("lobby", 400);
    await bootstrapAuth();
  }

  init();
})();
