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
    soundOn: true,
    ws: null,
    matchId: null,
    matchTimerInterval: 0,
    queueCountdownInterval: 0,
    virtualQueueTimer: 0,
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

  function getAudioCtx() {
    if (!appState.soundOn) return null;
    try {
      return getAudioCtx._ctx || (getAudioCtx._ctx = new (window.AudioContext || window.webkitAudioContext)());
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

  function playSfx(kind, combo = 0) {
    if (!appState.soundOn) return;
    if (kind === "snap") {
      playTone(300, 0.055, "triangle", 0.055);
      playTone(430, 0.04, "sine", 0.03, 0.02);
    } else if (kind === "merge") {
      const base = Math.min(820, 420 + combo * 45);
      playTone(base, 0.09, "triangle", 0.055);
      playTone(base * 1.25, 0.08, "sine", 0.04, 0.04);
    } else if (kind === "clear") {
      playTone(523, 0.1, "triangle", 0.06, 0);
      playTone(659, 0.1, "triangle", 0.06, 0.05);
      playTone(784, 0.14, "sine", 0.065, 0.1);
    } else if (kind === "freeze") {
      playTone(1180, 0.09, "sine", 0.045, 0);
      playTone(860, 0.14, "triangle", 0.05, 0.04);
    } else if (kind === "fog") {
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
        gain.gain.value = 0.06;
        src.connect(flt);
        flt.connect(gain);
        gain.connect(ctx.destination);
        src.start();
      } catch {}
    } else if (kind === "hazard") {
      playTone(165, 0.18, "sawtooth", 0.06, 0);
      playTone(110, 0.22, "square", 0.045, 0.06);
    } else if (kind === "shield") {
      playTone(540, 0.11, "sine", 0.055, 0);
      playTone(720, 0.16, "triangle", 0.05, 0.05);
    } else if (kind === "parry") {
      playTone(784, 0.1, "sine", 0.06, 0);
      playTone(1046, 0.12, "triangle", 0.065, 0.04);
      playTone(1318, 0.2, "sine", 0.06, 0.09);
    } else if (kind === "hammer") {
      playTone(260, 0.08, "square", 0.055, 0);
      playTone(140, 0.12, "sawtooth", 0.05, 0.03);
    } else if (kind === "victory") {
      try {
        const audio = playSfx._winAudio || (playSfx._winAudio = new Audio("./assets/audio/victory.mp3"));
        audio.currentTime = 0;
        audio.volume = 0.55;
        audio.play().catch(() => {
          playTone(523, 0.14, "triangle", 0.07, 0);
          playTone(659, 0.14, "triangle", 0.07, 0.1);
          playTone(784, 0.22, "sine", 0.08, 0.2);
        });
      } catch {
        playTone(523, 0.14, "triangle", 0.07, 0);
        playTone(659, 0.14, "triangle", 0.07, 0.1);
        playTone(784, 0.22, "sine", 0.08, 0.2);
      }
    } else if (kind === "defeat") {
      playTone(320, 0.18, "sawtooth", 0.05, 0);
      playTone(240, 0.22, "sawtooth", 0.05, 0.12);
      playTone(170, 0.34, "triangle", 0.06, 0.24);
    }
  }

  function setView(id) {
    $$(".gs-view").forEach((v) => v.classList.toggle("is-active", v.id === id));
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

  function launchVirtualPvpMatch() {
    stopQueueTimers();
    wsSend({ type: "queue_cancel" });
    setPvpFailCount(0);
    const profile = pickVirtualPlayerProfile();
    $("#gsVsHeading").textContent = "ĐÃ TÌM THẤY ĐỐI THỦ";
    $("#gsVsTimer").textContent = "VS";
    $("#gsVsWaitActions").hidden = true;
    $("#gsVsTimeoutActions").hidden = true;
    $("#gsVsOppName").textContent = profile.displayName;
    const oppAvatarEl = $("#gsVsOppAvatar");
    applyResearchAvatar(oppAvatarEl, profile, "👤");
    oppAvatarEl.closest(".gs-fighter-ring")?.classList.remove("is-radar");
    playSfx("clear");
    appState.virtualQueueTimer = setTimeout(() => {
      appState.virtualQueueTimer = 0;
      appState.isVirtualPvp = true;
      appState.opponentType = "bot";
      appState.difficulty = "medium";
      appState.opponentProfile = profile;
      beginArenaMatch(Math.floor(Math.random() * 1e9));
    }, 950);
  }

  function stopQueueDisplayTimer() {
    clearInterval(appState.queueCountdownInterval);
    appState.queueCountdownInterval = 0;
  }

  function stopQueueTimers() {
    stopQueueDisplayTimer();
    clearTimeout(appState.virtualQueueTimer);
    appState.virtualQueueTimer = 0;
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
      stopQueueTimers();
      $("#gsVsTimer").textContent = "VS";
      $("#gsVsHeading").textContent = "MÃ PHÒNG BẠN BÈ";
      $("#gsRoomCodeText").textContent = msg.code;
      $("#gsRoomCodeDisplay").hidden = false;
      $("#gsVsWaitActions").hidden = false;
      $("#gsVsTimeoutActions").hidden = true;
      return;
    }
    if (msg.type === "match_start") {
      stopQueueTimers();
      setPvpFailCount(0);
      appState.isVirtualPvp = false;
      appState.matchId = msg.matchId;
      appState.gameKey = msg.gameKey;
      appState.mode = msg.mode;
      appState.durationSec = msg.durationSec || 0;
      appState.boardSize = msg.boardSize;
      appState.opponentType = msg.opponentType || "pvp";
      appState.opponentProfile = msg.opponent || { displayName: "Đối thủ", avatar: "👤", role: "guest" };
      $("#gsVsOppName").textContent = appState.opponentProfile.displayName || "Đối thủ";
      applyResearchAvatar($("#gsVsOppAvatar"), appState.opponentProfile, "👤");
      beginArenaMatch(msg.seed);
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
      playSfx("shield");
      return;
    }
    if (msg.type === "match_end") {
      endMatch(msg.outcome, Number(msg.opponentScore || appState.opponentScore || 0));
    }
  }

  async function startQueueMatchmaking() {
    stopQueueTimers();
    appState.isVirtualPvp = false;
    appState.opponentType = "pvp";
    setView("viewMatch");
    $("#gsVsHeading").textContent = "ĐANG TÌM ĐỐI THỦ";
    $("#gsVsTimer").textContent = "00:00";
    $("#gsVsWaitActions").hidden = false;
    $("#gsVsTimeoutActions").hidden = true;
    $("#gsRoomCodeDisplay").hidden = true;
    $("#gsVsOppName").textContent = "Đang tìm";
    const oppAvatarEl = $("#gsVsOppAvatar");
    applyResearchAvatar(oppAvatarEl, null, "?");
    oppAvatarEl.classList.add("is-opp-placeholder");
    oppAvatarEl.closest(".gs-fighter-ring")?.classList.add("is-radar");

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
      showToast(err.message);
      setView("viewSetup");
    }
  }

  async function createFriendRoom() {
    setView("viewMatch");
    $("#gsVsOppName").textContent = "Chờ bạn bè";
    $("#gsVsOppAvatar").textContent = "👥";
    try {
      await ensureWs();
      wsSend({ type: "room_create", gameKey: appState.gameKey, mode: appState.mode, durationSec: appState.durationSec, boardSize: appState.boardSize });
    } catch (err) {
      showToast(err.message);
      setView("viewSetup");
    }
  }

  async function joinFriendRoom(code) {
    const clean = String(code || "").trim().toUpperCase();
    if (clean.length < 4) { showToast("Vui lòng nhập mã phòng hợp lệ."); return; }
    setView("viewMatch");
    try {
      await ensureWs();
      wsSend({ type: "room_join", code: clean });
    } catch (err) {
      showToast(err.message);
      setView("viewSetup");
    }
  }

  // ==================== ARENA ====================
  function clearMatchIntervals() {
    clearInterval(appState.matchTimerInterval);
    clearInterval(appState.botInterval);
    clearInterval(appState.fxInterval);
    appState.matchTimerInterval = 0;
    appState.botInterval = 0;
    appState.fxInterval = 0;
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

  function beginArenaMatch(seed) {
    clearMatchIntervals();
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
    appState.matchStartedAt = Date.now();
    if (appState.opponentType === "bot" && !appState.isVirtualPvp) {
      appState.opponentProfile = { displayName: { easy: "Máy dễ", medium: "Máy vừa", hard: "Máy khó" }[appState.difficulty] || "Máy", avatar: "🤖", role: "guest" };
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
    renderBoard();
    renderHand();
    renderSkillDock();
    renderOpponentViews();
    setView("viewArena");

    appState.fxInterval = setInterval(() => {
      if (!appState.game) return;
      $("#gsFogOverlay").hidden = Date.now() >= appState.game.fogUntil;
      const feverOn = Date.now() < appState.game.feverUntil;
      const feverPct = feverOn ? Math.max(0, Math.round(((appState.game.feverUntil - Date.now()) / 8000) * 100)) : appState.game.fever;
      $("#gsFeverFill").style.width = `${feverPct}%`;
      $("#gsFeverTrack").classList.toggle("is-on", feverOn);
      $("#gsFeverLabel").textContent = feverOn ? "FEVER ×2!" : "Fever x2";
      if (appState.opponentType === "bot" && appState.botGame) {
        syncBotTelemetry();
      }
      renderSkillDock();
      renderOpponentModalAttacks();
    }, 250);

    if (appState.mode === "timed") {
      appState.matchTimerInterval = setInterval(() => {
        appState.timeLeftSec = Math.max(0, appState.timeLeftSec - 1);
        renderTimerHud();
        if (appState.timeLeftSec <= 0) {
          clearMatchIntervals();
          if (appState.opponentType === "solo") endMatch("finish", 0);
          else if (appState.opponentType === "bot") {
            const my = appState.game.score;
            const opp = appState.botGame?.score || 0;
            endMatch(my > opp ? "win" : my < opp ? "loss" : "draw", opp);
          }
        }
      }, 1000);
    }

    if (appState.opponentType === "bot" && appState.botGame) {
      const stepMs = appState.difficulty === "easy" ? 2400 : appState.difficulty === "hard" ? 1050 : 1600;
      const attackChance = appState.difficulty === "easy" ? 0.04 : appState.difficulty === "hard" ? 0.14 : 0.08;
      syncBotTelemetry();
      appState.botInterval = setInterval(() => {
        if (!appState.botGame || appState.matchOverSent) return;
        const r = E.stepBot(appState.botGame, appState.difficulty);
        syncBotTelemetry();
        if (r.action === "over") {
          if (appState.mode === "survival") endMatch("win", appState.botGame.score);
          return;
        }
        // Smart bot defensive shield when player has high energy
        if (
          (appState.difficulty === "medium" || appState.difficulty === "hard") &&
          appState.game?.energy >= 50 &&
          Date.now() >= appState.botGame.shieldUntil &&
          Math.random() < (appState.difficulty === "hard" ? 0.16 : 0.09)
        ) {
          appState.botGame.shieldUntil = Date.now() + 8000;
          appState.botGame.shieldActivatedAt = Date.now();
          syncBotTelemetry();
        }
        if (Math.random() < attackChance) {
          const pool = ["freeze", "fog", "hazard"];
          const skill = pool[Math.floor(Math.random() * pool.length)];
          const targetIdx = E.pickBotTargetIdx(appState.game, skill, appState.difficulty);
          handleIncomingAttack(skill, appState.opponentProfile.displayName, targetIdx);
        }
      }, stepMs);
    }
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
    renderOpponentViews();
  }

  function renderTimerHud() {
    if (appState.mode !== "timed") { $("#gsMatchTimer").textContent = "Sinh tồn"; return; }
    const m = Math.floor(appState.timeLeftSec / 60);
    const s = String(appState.timeLeftSec % 60).padStart(2, "0");
    $("#gsMatchTimer").textContent = `${m}:${s}`;
  }

  function renderBoard() {
    const g = appState.game;
    const board = $("#gsBoard");
    board.style.gridTemplateColumns = `repeat(${g.n}, minmax(0, 1fr))`;
    board.style.gridTemplateRows = `repeat(${g.n}, minmax(0, 1fr))`;
    board.innerHTML = g.cells
      .map((val, idx) => {
        const frozenCls = g.frozen[idx] ? "is-frozen" : "";
        const hammerCls = appState.armedHammer ? "is-hammer-target" : "";
        if (g.gameKey === "merge") {
          return `<div class="gs-cell ${frozenCls} ${hammerCls}" data-idx="${idx}" data-v="${val || ""}" style="--ci:${idx % 36}">${val > 0 ? val : ""}</div>`;
        }
        const stoneCls = val === 9 ? "is-stone" : "";
        return `<div class="gs-cell ${frozenCls} ${hammerCls} ${stoneCls}" data-idx="${idx}" data-c="${val > 0 && val < 9 ? val : ""}" style="--ci:${idx % 36}"></div>`;
      })
      .join("");
    $("#gsMyScore").textContent = g.score.toLocaleString("vi-VN");
    $("#gsEnergyFill").style.width = `${g.energy}%`;
    $("#gsEnergyVal").textContent = String(g.energy);
    board.querySelectorAll(".gs-cell").forEach((cell) => {
      cell.onclick = () => onBoardCellClick(Number(cell.dataset.idx));
    });
  }

  function clearBlockPreview() {
    $("#gsBoard").querySelectorAll(".is-preview, .is-will-clear").forEach((el) => {
      el.classList.remove("is-preview", "is-will-clear");
    });
  }

  function showBlockPreview(piece, anchorIdx) {
    clearBlockPreview();
    const g = appState.game;
    if (!g || g.gameKey !== "blocks" || !E.fitsBlock(g, piece, anchorIdx)) return;
    const ar = Math.floor(anchorIdx / g.n);
    const ac = anchorIdx % g.n;
    const placed = new Set();
    for (const [dx, dy] of piece.points) {
      const id = (ar + dy) * g.n + (ac + dx);
      placed.add(id);
      const cell = $(`#gsBoard .gs-cell[data-idx="${id}"]`);
      if (cell) cell.classList.add("is-preview");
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
    const ghost = $("#gsDragGhost");
    const maxX = Math.max(...piece.points.map((p) => p[0])) + 1;
    const maxY = Math.max(...piece.points.map((p) => p[1])) + 1;
    const set = new Set(piece.points.map(([x, y]) => `${x},${y}`));
    let html = "";
    for (let y = 0; y < maxY; y++) {
      for (let x = 0; x < maxX; x++) {
        html += set.has(`${x},${y}`) ? `<i style="background:${PIECE_COLORS[piece.color]}"></i>` : `<i></i>`;
      }
    }
    ghost.style.gridTemplateColumns = `repeat(${maxX}, 28px)`;
    ghost.innerHTML = html;
    ghost.style.left = `${startEv.clientX}px`;
    ghost.style.top = `${startEv.clientY}px`;
    ghost.hidden = false;

    const getAnchorFromPoint = (cx, cy) => {
      const board = $("#gsBoard");
      const br = board.getBoundingClientRect();
      const cellW = br.width / appState.game.n;
      const cellH = br.height / appState.game.n;
      // Offset upward slightly so finger doesn't cover placement
      const adjY = cy - (startEv.pointerType === "touch" ? 72 : 42);
      const col = Math.floor((cx - br.left) / cellW - (maxX - 1) / 2);
      const row = Math.floor((adjY - br.top) / cellH - (maxY - 1) / 2);
      if (row < 0 || col < 0 || row >= appState.game.n || col >= appState.game.n) return -1;
      return row * appState.game.n + col;
    };

    let lastAnchor = -1;
    const onMove = (ev) => {
      ghost.style.left = `${ev.clientX}px`;
      ghost.style.top = `${ev.clientY}px`;
      const anchor = getAnchorFromPoint(ev.clientX, ev.clientY);
      if (anchor !== lastAnchor) {
        lastAnchor = anchor;
        if (anchor >= 0) showBlockPreview(piece, anchor);
        else clearBlockPreview();
      }
    };
    const onUp = (ev) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      ghost.hidden = true;
      clearBlockPreview();
      const anchor = getAnchorFromPoint(ev.clientX, ev.clientY);
      if (anchor >= 0 && E.fitsBlock(appState.game, piece, anchor)) {
        appState.selectedSlot = slot;
        onBoardCellClick(anchor);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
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
    if (appState.opponentFog) out.push(`<span class="gs-opp-badge is-fog">Bị sương mù</span>`);
    if (appState.opponentStealth) out.push(`<span class="gs-opp-badge is-stealth">Đang ẩn bàn</span>`);
    return out.join("");
  }

  function renderOpponentBoardInto(boardEl, stealthEl) {
    if (!boardEl) return;
    if (stealthEl) stealthEl.hidden = !appState.opponentStealth;
    const n = appState.boardSize;
    boardEl.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
    boardEl.style.gridTemplateRows = `repeat(${n}, minmax(0, 1fr))`;
    const isTargeting = Boolean(appState.armedAttack) && !appState.opponentStealth;
    boardEl.classList.toggle("is-targeting", isTargeting);
    const frozenSet = new Set(appState.opponentFrozen || []);
    const cells = appState.opponentCells || [];
    boardEl.innerHTML = Array.from({ length: n * n }, (_, idx) => {
      const val = Number(cells[idx] || 0);
      const frozenCls = frozenSet.has(idx) ? "is-frozen" : "";
      if (appState.gameKey === "merge") {
        return `<div class="gs-cell ${frozenCls}" data-opp-idx="${idx}" data-v="${val || ""}">${val > 0 ? val : ""}</div>`;
      }
      const stoneCls = val === 9 ? "is-stone" : "";
      return `<div class="gs-cell ${frozenCls} ${stoneCls}" data-opp-idx="${idx}" data-c="${val > 0 && val < 9 ? val : ""}"></div>`;
    }).join("");
    boardEl.querySelectorAll(".gs-cell").forEach((cell) => {
      cell.onclick = () => {
        if (!appState.armedAttack || appState.opponentStealth) return;
        fireAttackSkill(appState.armedAttack, Number(cell.dataset.oppIdx));
      };
    });
  }

  function renderOpponentModalAttacks() {
    const box = $("#gsOppModalAttacks");
    const g = appState.game;
    if (!box || !g) return;
    const now = Date.now();
    const list = Object.values(E.SKILL_DEFS).filter((sk) => sk.kind === "attack" && sk.games.includes(appState.gameKey));
    box.innerHTML = list
      .map((sk) => {
        const cdLeft = Math.max(0, Math.ceil(((appState.cooldowns[sk.id] || 0) - now) / 1000));
        const disabled = g.energy < sk.cost || cdLeft > 0 || g.over;
        const armedCls = appState.armedAttack === sk.id ? "is-armed" : "";
        return `<button type="button" class="gs-skill-btn is-attack ${armedCls}" data-modal-skill="${sk.id}" ${disabled ? "disabled" : ""} title="${sk.desc}">
          <span class="gs-skill-cost">${cdLeft > 0 ? `${cdLeft}s` : sk.cost}</span>
          ${sk.icon}
          <span>${sk.name}</span>
        </button>`;
      })
      .join("");
    box.querySelectorAll("button[data-modal-skill]").forEach((btn) => {
      btn.onclick = () => triggerSkill(btn.dataset.modalSkill, true);
    });
  }

  function renderOpponentViews() {
    $("#gsOppScore").textContent = appState.opponentScore.toLocaleString("vi-VN");
    $("#gsOppModalScore").textContent = `${appState.opponentScore.toLocaleString("vi-VN")} điểm`;
    $("#gsOppShieldPip").hidden = !appState.opponentShield;
    $("#gsOppMiniBtn").classList.toggle("has-shield", appState.opponentShield);

    const mini = $("#gsOppMiniBoard");
    const n = appState.boardSize;
    mini.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    const frozenSet = new Set(appState.opponentFrozen || []);
    const cells = appState.opponentCells || [];
    mini.innerHTML = Array.from({ length: n * n }, (_, i) => {
      if (appState.opponentStealth) return `<i class="stone"></i>`;
      const v = cells[i] || 0;
      const cls = frozenSet.has(i) ? "ice" : v === 9 ? "stone" : v >= 64 ? "hot" : v > 0 ? "on" : "";
      return `<i class="${cls}"></i>`;
    }).join("");

    const badgesHtml = buildOppBadgesHtml();
    $("#gsOppFullBadges").innerHTML = badgesHtml;
    $("#gsOppModalBadges").innerHTML = badgesHtml;
    $("#gsOppBoardFrame").classList.toggle("is-shield-aura", appState.opponentShield);
    $("#gsOppModalFrame").classList.toggle("is-shield-aura", appState.opponentShield);

    const targetLabel = appState.armedAttack === "freeze"
      ? "Chọn 1 ô để Đóng băng"
      : appState.armedAttack === "hazard"
        ? "Chọn 1 ô để Phá bàn"
        : "";
    $("#gsOppTacticalBar").hidden = !appState.armedAttack;
    $("#gsOppTacticalText").textContent = targetLabel || "Chọn ô trên bàn đối thủ";
    $("#gsOppTargetHint").hidden = !appState.armedAttack;
    $("#gsOppTargetHint").textContent = targetLabel;
    $("#gsOppModalTargetBar").hidden = !appState.armedAttack;
    $("#gsOppModalTargetText").textContent = targetLabel || "Chạm vào 1 ô trên bàn đối thủ";

    renderOpponentBoardInto($("#gsOppFullBoard"), $("#gsOppStealthCover"));
    if ($("#gsOppInspectModal").open) {
      renderOpponentBoardInto($("#gsOppModalBoard"), $("#gsOppModalStealthCover"));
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
    renderOpponentBoardInto($("#gsOppModalBoard"), $("#gsOppModalStealthCover"));
    renderOpponentModalAttacks();
    if (!dlg.open) dlg.showModal();
  }

  function fireAttackSkill(skillId, targetIdx = -1) {
    const g = appState.game;
    const sk = E.SKILL_DEFS[skillId];
    if (!g || !sk || g.over) return;
    if (g.energy < sk.cost || Date.now() < (appState.cooldowns[skillId] || 0)) return;
    g.energy -= sk.cost;
    appState.cooldowns[skillId] = Date.now() + sk.cooldownSec * 1000;
    appState.armedAttack = null;

    if (skillId === "fog") {
      g.stealthUntil = Date.now() + 5000;
    }

    if (appState.opponentType === "bot" && appState.botGame) {
      const res = E.applyIncomingAttack(appState.botGame, skillId, targetIdx);
      syncBotTelemetry();
      flashOpponentBoard();
      if (res.blocked) {
        const oppName = appState.opponentProfile?.displayName || "Đối thủ";
        showStatusBanner(res.perfectParry ? `${oppName} phản chặn hoàn hảo` : `${oppName} đã chặn đòn phá`, true);
        playSfx("shield");
      } else {
        showStatusBanner(
          skillId === "fog" ? "Đã tung Sương mù và ẩn bàn 5 giây" : `Đã tung ${sk.name} vào đối thủ`,
          false
        );
        playSfx(skillId);
      }
    } else {
      wsSend({ type: "attack", skill: skillId, targetIdx });
      flashOpponentBoard();
      showStatusBanner(
        skillId === "fog" ? "Đã tung Sương mù và ẩn bàn 5 giây" : `Đã tung ${sk.name} vào đối thủ`,
        false
      );
      playSfx(skillId);
    }

    if ($("#gsOppInspectModal").open) $("#gsOppInspectModal").close();
    renderBoard();
    renderSkillDock();
    renderOpponentViews();
    syncStateOut();
  }

  function renderSkillDock() {
    const g = appState.game;
    if (!g) return;
    const grid = $("#gsSkillGrid");
    const now = Date.now();
    const list = Object.values(E.SKILL_DEFS).filter((sk) => {
      if (!sk.games.includes(appState.gameKey)) return false;
      if (appState.opponentType === "solo" && sk.kind === "attack") return false;
      return true;
    });
    grid.innerHTML = list
      .map((sk) => {
        const cdLeft = Math.max(0, Math.ceil(((appState.cooldowns[sk.id] || 0) - now) / 1000));
        const disabled = g.energy < sk.cost || cdLeft > 0 || g.over;
        const armedCls =
          (sk.id === "hammer" && appState.armedHammer) || appState.armedAttack === sk.id
            ? "is-armed"
            : "";
        return `<button type="button" class="gs-skill-btn ${sk.kind === "attack" ? "is-attack" : ""} ${armedCls}" data-skill="${sk.id}" ${disabled ? "disabled" : ""} title="${sk.desc}">
          <span class="gs-skill-cost">${cdLeft > 0 ? `${cdLeft}s` : sk.cost}</span>
          ${sk.icon}
          <span>${sk.name}</span>
        </button>`;
      })
      .join("");
    grid.querySelectorAll("button[data-skill]").forEach((btn) => {
      btn.onclick = () => triggerSkill(btn.dataset.skill, false);
    });
  }

  function triggerSkill(skillId, fromModal = false) {
    const g = appState.game;
    const sk = E.SKILL_DEFS[skillId];
    if (!g || !sk || g.over) return;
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
      if (appState.armedAttack === skillId) {
        clearAttackTargeting();
        return;
      }
      if (appState.opponentStealth) {
        showToast("Đối thủ đang ẩn bàn, tự động tung ngẫu nhiên");
        fireAttackSkill(skillId, -1);
        return;
      }
      appState.armedAttack = skillId;
      renderBoard();
      renderSkillDock();
      renderOpponentViews();
      if (fromModal || window.innerWidth < 1025) {
        openOpponentInspector();
      } else {
        showToast(`Chọn ô trên bàn đối thủ để ${sk.name}`);
      }
      return;
    }
    if (skillId === "fog") {
      fireAttackSkill("fog", -1);
      return;
    }
    g.energy -= sk.cost;
    appState.cooldowns[skillId] = Date.now() + sk.cooldownSec * 1000;
    appState.armedAttack = null;
    if (skillId === "undo" && g.history.length > 0) {
      const prev = g.history.pop();
      g.cells = prev.cells; g.score = prev.score; g.frozen = prev.frozen;
      playSfx("snap");
      showToast("Đã quay lại 1 nước đi");
    } else if (skillId === "reroll") {
      g.hand = E.createSmartHand(g);
      appState.selectedSlot = 0;
      playSfx("snap");
      renderHand();
      showToast("Đã đổi khay gạch mới");
    } else if (skillId === "shield") {
      g.shieldUntil = Date.now() + 10_000;
      g.shieldActivatedAt = Date.now();
      playSfx("shield");
      showStatusBanner("Khiên chắn kích hoạt 10 giây", true);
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
      wsSend({ type: "shield_blocked", skill: skillId, perfectParry: Boolean(res.perfectParry) });
      playSfx(res.perfectParry ? "parry" : "shield");
      renderBoard();
      renderSkillDock();
    } else {
      showStatusBanner(`${fromName} vừa dùng ${sk.name}`, false);
      playSfx(skillId);
      renderBoard();
      if (g.over) handleLocalOver();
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
    if (!g || g.over) return;
    if (appState.armedHammer) {
      const sk = E.SKILL_DEFS.hammer;
      const prevEnergy = g.energy;
      const hRes = E.applyHammer(g, idx);
      if (hRes?.ok) {
        g.energy = Math.min(100, Math.max(0, prevEnergy - sk.cost + (hRes.stonesBroken || 0) * 10));
        appState.cooldowns.hammer = Date.now() + sk.cooldownSec * 1000;
        appState.armedHammer = false;
        playSfx("hammer");
        if (hRes.stonesBroken > 0) showToast(`Hoàn ${hRes.stonesBroken * 10} năng lượng từ phá đá`);
        renderBoard();
        renderSkillDock();
        syncStateOut();
      } else showToast("Hãy chọn ô có gạch để phá");
      return;
    }
    if (g.gameKey !== "blocks") return;
    if (appState.selectedSlot < 0 || !g.hand[appState.selectedSlot]) return;
    const r = E.placeBlock(g, appState.selectedSlot, idx);
    if (!r.placed) return;
    playSfx(r.lines > 0 ? "clear" : "snap", g.combo);
    appState.selectedSlot = g.hand.findIndex((p) => p !== null);
    renderBoard();
    renderHand();
    renderSkillDock();
    syncStateOut();
    if (g.over) handleLocalOver();
  }

  function perform2048Dir(dir) {
    const g = appState.game;
    if (!g || g.gameKey !== "merge" || g.over) return;
    const r = E.slide2048(g, dir);
    if (!r.moved) return;
    playSfx(r.mergedCount > 0 ? "merge" : "snap", g.combo);
    renderBoard();
    renderSkillDock();
    syncStateOut();
    if (g.over) handleLocalOver();
  }

  function handleLocalOver() {
    if (appState.matchOverSent) return;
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

  async function endMatch(outcome, oppScore) {
    clearMatchIntervals();
    appState.matchOverSent = true;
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

    if (!isLoss) { $("#gsBoard")?.classList.add("is-win-wave"); playSfx("victory"); }
    else { playSfx("defeat"); }
    setTimeout(() => { $("#gsBoard")?.classList.remove("is-win-wave"); $("#gsResultModal").showModal(); }, 650);

    if (appState.token) {
      try {
        const res = await apiFetch("/api/games/result", {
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
        });
        appState.records = res.records || appState.records;
        appState.stats = res.stats || appState.stats;
        if (res.isNewRecord) { appState.lastResult.isNewRecord = true; $("#gsResRecordBadge").hidden = false; }
        syncProfileHud();
      } catch {}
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
      if (appState.gameKey !== "merge") return;
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      perform2048Dir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : (dy > 0 ? 3 : 1));
    }, { passive: true });

    $("#gsForfeitBtn").onclick = () => {
      if (appState.opponentType === "pvp" || appState.opponentType === "room") wsSend({ type: "forfeit" });
      clearMatchIntervals();
      endMatch(appState.opponentType === "solo" ? "finish" : "loss", appState.opponentScore);
    };

    $("#gsSoundBtn").onclick = () => { appState.soundOn = !appState.soundOn; $("#gsSoundBtn").classList.toggle("is-muted", !appState.soundOn); };
    $("#gsOppMiniBtn").onclick = () => openOpponentInspector();
    $("#gsOppModalCloseBtn").onclick = () => { clearAttackTargeting(); $("#gsOppInspectModal").close(); };
    $("#gsOppInspectModal").addEventListener("cancel", () => clearAttackTargeting());
    $("#gsOppRandomFireBtn").onclick = () => { if (appState.armedAttack) fireAttackSkill(appState.armedAttack, -1); };
    $("#gsOppCancelTargetBtn").onclick = () => clearAttackTargeting();
    $("#gsOppModalRandomBtn").onclick = () => { if (appState.armedAttack) fireAttackSkill(appState.armedAttack, -1); };
    $("#gsOppModalCancelBtn").onclick = () => { clearAttackTargeting(); };
    $("#gsGuideBtn").onclick = () => $("#gsGuideModal").showModal();
    $("#gsLobbyGuideBtn").onclick = () => $("#gsGuideModal").showModal();
    $("#gsExitBtn").onclick = () => {
      if (window.parent && window.parent !== window) window.parent.postMessage({ type: "rs-games-close" }, "*");
      else if (window.opener && !window.opener.closed) window.close();
      else location.href = "https://research.id.vn";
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
    renderGuideSkills();
    bindEvents();
    $$(".gs-ribbon-tab").forEach((t) => {
      const on = t.dataset.game === appState.gameKey;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", String(on));
    });
    appState.boardSize = E.VALID_SIZES[appState.gameKey][0];
    await bootstrapAuth();
  }

  init();
})();
