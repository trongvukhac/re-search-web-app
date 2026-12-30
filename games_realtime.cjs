"use strict";

const crypto = require("node:crypto");

const WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const MATCH_QUEUE_TIMEOUT_MS = 30_000;
const TICKET_TTL_MS = 60_000;
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const VALID_GAMES = {
  merge: [4, 5, 6],
  blocks: [8, 9, 10],
};
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createSecret() {
  const envSecret =
    process.env.GAMES_TOKEN_SECRET ||
    process.env.SUPPORT_WEBHOOK_SECRET ||
    "";
  if (envSecret) {
    return crypto.createHash("sha256").update(`rs-games:${envSecret}`).digest();
  }
  return crypto.randomBytes(32);
}

const TOKEN_SECRET = createSecret();
const usedTickets = new Map();

function pruneUsedTickets() {
  const now = Date.now();
  for (const [jti, exp] of usedTickets) {
    if (exp <= now) usedTickets.delete(jti);
  }
}

function b64urlEncode(buf) {
  return Buffer.from(buf).toString("base64url");
}

function b64urlDecode(str) {
  return Buffer.from(String(str || ""), "base64url");
}

function signPayload(payloadObj) {
  const data = b64urlEncode(JSON.stringify(payloadObj));
  const sig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

function verifySignedPayload(token) {
  if (!token || typeof token !== "string") return null;
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const data = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(data).toString("utf8"));
    if (!payload || typeof payload !== "object") return null;
    if (Number(payload.exp || 0) <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function createHandoffTicket(userId) {
  pruneUsedTickets();
  const jti = crypto.randomBytes(12).toString("base64url");
  const exp = Date.now() + TICKET_TTL_MS;
  return signPayload({ kind: "ticket", uid: Number(userId), jti, exp });
}

function consumeHandoffTicket(ticket) {
  pruneUsedTickets();
  const p = verifySignedPayload(ticket);
  if (!p || p.kind !== "ticket" || !p.uid || !p.jti) return null;
  if (usedTickets.has(p.jti)) return null;
  usedTickets.set(p.jti, Number(p.exp));
  return Number(p.uid);
}

function issueGamesToken(user) {
  return signPayload({
    kind: "session",
    uid: Number(user.id),
    name: String(user.display_name || user.displayName || "Người chơi").slice(0, 60),
    exp: Date.now() + TOKEN_TTL_MS,
  });
}

function verifyGamesToken(token) {
  const p = verifySignedPayload(token);
  if (!p || p.kind !== "session" || !p.uid) return null;
  return p;
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  try {
    const u = new URL(origin);
    const h = u.hostname.toLowerCase();
    if (h === "research.id.vn" || h === "www.research.id.vn" || h === "re-search.fly.dev") return true;
    if (h.endsWith(".pages.dev") && u.protocol === "https:") return true;
    if ((h === "localhost" || h === "127.0.0.1") && (u.protocol === "http:" || u.protocol === "https:")) return true;
    return false;
  } catch {
    return false;
  }
}

const ANIMAL_EMOJIS = ["🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐧", "🦉", "🐢", "🦖", "🐳", "🐙", "🦄", "🐝", "🦋", "🐞"];

function fallbackAvatarEmoji(str) {
  if (!str) return "K";
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return ANIMAL_EMOJIS[Math.abs(hash) % ANIMAL_EMOJIS.length];
}

function applyCors(request, response) {
  const origin = String(request.headers.origin || "");
  if (isAllowedOrigin(origin)) {
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Access-Control-Allow-Credentials", "true");
    response.setHeader("Vary", "Origin");
  }
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  response.setHeader("Access-Control-Max-Age", "86400");
}

function initGamesTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS game_matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      game_key TEXT NOT NULL,
      mode TEXT NOT NULL,
      opponent_type TEXT NOT NULL,
      difficulty TEXT DEFAULT '',
      board_size INTEGER NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      opponent_score INTEGER NOT NULL DEFAULT 0,
      outcome TEXT NOT NULL,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_game_matches_user ON game_matches(user_id, created_at DESC);
  `);
}

function getUserRecordsAndStats(db, userId) {
  const records = { merge: {}, blocks: {} };
  const recRows = db
    .prepare("SELECT game_key, size, score FROM user_arcade_records WHERE user_id = ?")
    .all(userId);
  for (const r of recRows) {
    if (records[r.game_key]) records[r.game_key][String(r.size)] = Number(r.score || 0);
  }
  const statsRows = db
    .prepare(`
      SELECT outcome, COUNT(*) AS c
      FROM game_matches
      WHERE user_id = ?
      GROUP BY outcome
    `)
    .all(userId);
  const stats = { wins: 0, losses: 0, draws: 0, total: 0 };
  for (const s of statsRows) {
    const n = Number(s.c || 0);
    stats.total += n;
    if (s.outcome === "win") stats.wins += n;
    else if (s.outcome === "loss") stats.losses += n;
    else if (s.outcome === "draw") stats.draws += n;
  }
  return { records, stats };
}

function getGamesUserRow(db, userId) {
  return db
    .prepare("SELECT id, display_name, avatar, role, avatar_frame FROM users WHERE id = ?")
    .get(userId);
}

function formatGamesUser(row, deps = {}) {
  if (!row) return null;
  const displayName = String(row.display_name || "Người chơi");
  const rawAvatar = String(row.avatar || "").trim();
  const emojiFn = typeof deps.getAvatarEmoji === "function" ? deps.getAvatarEmoji : fallbackAvatarEmoji;
  const avatar = rawAvatar || emojiFn(displayName);
  let streakTier = 0;
  if (typeof deps.calculateUserStreak === "function" && row.id) {
    try { streakTier = Number(deps.calculateUserStreak(row.id)?.streakTier || 0); } catch {}
  }
  return {
    id: Number(row.id),
    displayName,
    avatar,
    initials: avatar,
    role: String(row.role || "student"),
    avatarFrame: String(row.avatar_frame || "default"),
    streakTier,
  };
}

function extractBearer(request) {
  const h = String(request.headers.authorization || "");
  if (/^Bearer\s+/i.test(h)) return h.replace(/^Bearer\s+/i, "").trim();
  return "";
}

function sendJson(response, status, obj) {
  const body = JSON.stringify(obj);
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(body);
}

async function handleGamesHttp(request, response, pathName, method, deps) {
  if (!pathName.startsWith("/api/games/")) return false;
  const { db, sessionFrom, requireUser, requireCsrf, readJSON } = deps;
  applyCors(request, response);

  if (method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return true;
  }

  if (method === "POST" && pathName === "/api/games/handoff") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    const body = await readJSON(request).catch(() => ({}));
    const game = Object.hasOwn(VALID_GAMES, body?.game) ? body.game : "blocks";
    const ticket = createHandoffTicket(user.id);
    const configuredBase = String(process.env.GAMES_PUBLIC_URL || "").trim().replace(/\/+$/, "");
    let gamesUrl = `/games/?game=${encodeURIComponent(game)}&ticket=${encodeURIComponent(ticket)}`;
    if (configuredBase) {
      const u = new URL(configuredBase);
      u.searchParams.set("game", game);
      u.searchParams.set("ticket", ticket);
      u.searchParams.set("api", "https://re-search.fly.dev");
      gamesUrl = u.toString();
    }
    sendJson(response, 200, { ok: true, ticket, gamesUrl });
    return true;
  }

  if (method === "POST" && pathName === "/api/games/auth/exchange") {
    const body = await readJSON(request).catch(() => ({}));
    const uid = consumeHandoffTicket(body?.ticket);
    if (!uid) {
      sendJson(response, 401, { ok: false, error: "Vé đăng nhập game không hợp lệ hoặc đã hết hạn." });
      return true;
    }
    const row = getGamesUserRow(db, uid);
    if (!row) {
      sendJson(response, 404, { ok: false, error: "Không tìm thấy tài khoản." });
      return true;
    }
    const token = issueGamesToken(row);
    const { records, stats } = getUserRecordsAndStats(db, uid);
    sendJson(response, 200, { ok: true, token, user: formatGamesUser(row, deps), records, stats });
    return true;
  }

  const getBearerUser = () => {
    const b = extractBearer(request);
    if (b) {
      const p = verifyGamesToken(b);
      if (p) return { row: getGamesUserRow(db, p.uid), fromCookie: false };
    }
    const sess = sessionFrom(request);
    if (sess?.id) return { row: getGamesUserRow(db, sess.id), fromCookie: true };
    return { row: null, fromCookie: false };
  };

  if (method === "GET" && pathName === "/api/games/profile") {
    const { row, fromCookie } = getBearerUser();
    if (!row) {
      sendJson(response, 401, { ok: false, error: "Chưa đăng nhập." });
      return true;
    }
    const { records, stats } = getUserRecordsAndStats(db, row.id);
    const payload = { ok: true, user: formatGamesUser(row, deps), records, stats };
    if (fromCookie) payload.token = issueGamesToken(row);
    sendJson(response, 200, payload);
    return true;
  }

  if (method === "POST" && pathName === "/api/games/result") {
    const { row } = getBearerUser();
    if (!row) {
      sendJson(response, 401, { ok: false, error: "Chưa đăng nhập." });
      return true;
    }
    const body = await readJSON(request).catch(() => ({}));
    const gameKey = Object.hasOwn(VALID_GAMES, body?.gameKey) ? body.gameKey : "";
    const boardSize = Math.floor(Number(body?.boardSize || 0));
    if (!gameKey || !VALID_GAMES[gameKey].includes(boardSize)) {
      sendJson(response, 400, { ok: false, error: "Thông tin ván đấu không hợp lệ." });
      return true;
    }
    const mode = ["survival", "timed"].includes(body?.mode) ? body.mode : "survival";
    const opponentType = ["solo", "bot", "pvp", "room"].includes(body?.opponentType) ? body.opponentType : "solo";
    const difficulty = ["easy", "medium", "hard", "insane"].includes(body?.difficulty) ? body.difficulty : "";
    const score = Math.max(0, Math.min(50_000_000, Math.floor(Number(body?.score || 0))));
    const opponentScore = Math.max(0, Math.min(50_000_000, Math.floor(Number(body?.opponentScore || 0))));
    const outcome = ["win", "loss", "draw", "finish"].includes(body?.outcome) ? body.outcome : "finish";
    const durationSec = Math.max(0, Math.min(36000, Math.floor(Number(body?.durationSec || 0))));

    db.prepare(`
      INSERT INTO game_matches (user_id, game_key, mode, opponent_type, difficulty, board_size, score, opponent_score, outcome, duration_sec)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(row.id, gameKey, mode, opponentType, difficulty, boardSize, score, opponentScore, outcome, durationSec);

    const prevBestRow = db
      .prepare("SELECT score FROM user_arcade_records WHERE user_id = ? AND game_key = ? AND size = ?")
      .get(row.id, gameKey, boardSize);
    const prevBest = Number(prevBestRow?.score || 0);
    const isNewRecord = score > prevBest;
    if (score > 0) {
      db.prepare(`
        INSERT INTO user_arcade_records(user_id, game_key, size, score) VALUES(?, ?, ?, ?)
        ON CONFLICT(user_id, game_key, size) DO UPDATE SET score = MAX(score, excluded.score)
      `).run(row.id, gameKey, boardSize, score);
    }
    const { records, stats } = getUserRecordsAndStats(db, row.id);
    sendJson(response, 200, { ok: true, isNewRecord, records, stats });
    return true;
  }

  sendJson(response, 404, { ok: false, error: "Không tìm thấy API trò chơi." });
  return true;
}

// ==================== ZERO-DEPENDENCY RFC 6455 WEBSOCKET SERVER ====================

function wsEncodeFrame(opcode, payloadBuf) {
  const payload = Buffer.isBuffer(payloadBuf) ? payloadBuf : Buffer.from(payloadBuf || "");
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function wsDecodeFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let pos = offset + 2;
    if (payloadLen === 126) {
      if (pos + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(pos);
      pos += 2;
    } else if (payloadLen === 127) {
      if (pos + 8 > buffer.length) break;
      const bigLen = buffer.readBigUInt64BE(pos);
      if (bigLen > 1_048_576n) {
        return { frames, remaining: Buffer.alloc(0), error: "FRAME_TOO_LARGE" };
      }
      payloadLen = Number(bigLen);
      pos += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + payloadLen > buffer.length) break;
    const mask = masked ? buffer.subarray(pos, pos + 4) : null;
    pos += maskLen;
    const data = Buffer.from(buffer.subarray(pos, pos + payloadLen));
    if (masked) {
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
    }
    frames.push({ opcode, data });
    offset = pos + payloadLen;
  }
  return { frames, remaining: buffer.subarray(offset), error: null };
}

function generateRoomCode(rooms) {
  for (let i = 0; i < 40; i++) {
    let code = "";
    for (let j = 0; j < 6; j++) code += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function attachGamesWebSocket(httpServer, deps) {
  const { db } = deps;
  const queues = new Map(); // queueKey -> Array<{ client, timer }>
  const rooms = new Map(); // roomCode -> { code, gameKey, mode, durationSec, boardSize, host, createdAt }
  const matches = new Map(); // matchId -> { id, gameKey, mode, durationSec, boardSize, players: [p0, p1], over: boolean, timer }
  const clients = new Set();

  function send(client, obj) {
    if (!client || client.closed || client.socket.destroyed) return;
    try {
      client.socket.write(wsEncodeFrame(0x1, Buffer.from(JSON.stringify(obj), "utf8")));
    } catch {
      client.closed = true;
    }
  }

  function removeFromQueue(client) {
    for (const [key, list] of queues) {
      const idx = list.findIndex((e) => e.client === client);
      if (idx >= 0) {
        const [entry] = list.splice(idx, 1);
        clearTimeout(entry.timer);
        if (list.length === 0) queues.delete(key);
      }
    }
    client.queueKey = null;
  }

  function removeFromRoom(client) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    if (room && room.host === client) {
      rooms.delete(client.roomCode);
    }
    client.roomCode = null;
  }

  function finishMatch(match, winnerClient, reason) {
    if (!match || match.over) return;
    match.over = true;
    clearTimeout(match.timer);
    matches.delete(match.id);
    for (const p of match.players) {
      const opp = match.players.find((x) => x !== p);
      let outcome = "draw";
      if (winnerClient === p) outcome = "win";
      else if (winnerClient === opp) outcome = "loss";
      else if (p.score > (opp?.score || 0)) outcome = "win";
      else if (p.score < (opp?.score || 0)) outcome = "loss";
      p.matchId = null;
      send(p, {
        type: "match_end",
        matchId: match.id,
        outcome,
        reason,
        myScore: p.score || 0,
        opponentScore: opp?.score || 0,
      });
    }
  }

  function startMatch(p0, p1, opts) {
    removeFromQueue(p0);
    removeFromQueue(p1);
    removeFromRoom(p0);
    removeFromRoom(p1);
    const matchId = `m_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const seed = crypto.randomInt(1, 2_000_000_000);
    const durationSec = opts.mode === "timed" ? Math.max(60, Math.min(300, Number(opts.durationSec || 120))) : 0;
    const match = {
      id: matchId,
      gameKey: opts.gameKey,
      mode: opts.mode,
      durationSec,
      boardSize: opts.boardSize,
      players: [p0, p1],
      over: false,
      timer: null,
    };
    p0.matchId = matchId;
    p1.matchId = matchId;
    p0.score = 0;
    p1.score = 0;
    p0.isOver = false;
    p1.isOver = false;
    matches.set(matchId, match);

    if (durationSec > 0) {
      match.timer = setTimeout(() => {
        if (p0.score > p1.score) finishMatch(match, p0, "time_up");
        else if (p1.score > p0.score) finishMatch(match, p1, "time_up");
        else finishMatch(match, null, "time_up");
      }, (durationSec + 7) * 1000);
    }

    const base = {
      type: "match_start",
      matchId,
      gameKey: opts.gameKey,
      mode: opts.mode,
      durationSec,
      boardSize: opts.boardSize,
      seed,
      opponentType: opts.opponentType || "pvp",
    };
    send(p0, { ...base, opponent: p1.profile });
    send(p1, { ...base, opponent: p0.profile });
  }

  function handleMessage(client, msg) {
    if (!msg || typeof msg !== "object") return;
    const t = msg.type;

    if (t === "ping") {
      send(client, { type: "pong", ts: Date.now() });
      return;
    }

    if (t === "auth") {
      const p = msg.token ? verifyGamesToken(msg.token) : null;
      if (p) {
        const row = getGamesUserRow(db, p.uid);
        if (row) {
          client.profile = formatGamesUser(row, deps);
          client.authed = true;
        }
      } else if (!client.authed && msg.guestName) {
        client.profile = {
          id: 0,
          displayName: String(msg.guestName).trim().slice(0, 32) || "Khách",
          avatar: "👤",
          initials: "👤",
          role: "guest",
          avatarFrame: "default",
          streakTier: 0,
        };
      }
      send(client, { type: "auth_ok", profile: client.profile });
      return;
    }

    if (t === "queue_join") {
      const gameKey = Object.hasOwn(VALID_GAMES, msg.gameKey) ? msg.gameKey : null;
      const boardSize = Math.floor(Number(msg.boardSize || 0));
      const mode = ["survival", "timed"].includes(msg.mode) ? msg.mode : "survival";
      const durationSec = mode === "timed" ? ([120, 180].includes(Number(msg.durationSec)) ? Number(msg.durationSec) : 120) : 0;
      if (!gameKey || !VALID_GAMES[gameKey].includes(boardSize)) {
        send(client, { type: "error", error: "Cấu hình trận đấu không hợp lệ." });
        return;
      }
      removeFromQueue(client);
      removeFromRoom(client);
      if (client.matchId) return;

      const queueKey = `${gameKey}:${mode}:${durationSec}:${boardSize}`;
      const list = queues.get(queueKey) || [];
      const opponentIdx = list.findIndex((e) => !e.client.closed && e.client !== client);
      if (opponentIdx >= 0) {
        const [oppEntry] = list.splice(opponentIdx, 1);
        clearTimeout(oppEntry.timer);
        if (list.length === 0) queues.delete(queueKey);
        startMatch(oppEntry.client, client, { gameKey, mode, durationSec, boardSize, opponentType: "pvp" });
        return;
      }
      const timeoutMs = Math.max(200, Math.min(MATCH_QUEUE_TIMEOUT_MS, Number(process.env.GAMES_QUEUE_TIMEOUT_MS || MATCH_QUEUE_TIMEOUT_MS)));
      const timer = setTimeout(() => {
        removeFromQueue(client);
        send(client, { type: "match_timeout", timeoutSec: Math.round(timeoutMs / 1000) });
      }, timeoutMs);
      list.push({ client, timer });
      queues.set(queueKey, list);
      client.queueKey = queueKey;
      send(client, { type: "queue_waiting", queueKey, timeoutSec: Math.round(timeoutMs / 1000) });
      return;
    }

    if (t === "queue_cancel") {
      removeFromQueue(client);
      send(client, { type: "queue_cancelled" });
      return;
    }

    if (t === "room_create") {
      const gameKey = Object.hasOwn(VALID_GAMES, msg.gameKey) ? msg.gameKey : null;
      const boardSize = Math.floor(Number(msg.boardSize || 0));
      const mode = ["survival", "timed"].includes(msg.mode) ? msg.mode : "survival";
      const durationSec = mode === "timed" ? ([120, 180].includes(Number(msg.durationSec)) ? Number(msg.durationSec) : 120) : 0;
      if (!gameKey || !VALID_GAMES[gameKey].includes(boardSize)) {
        send(client, { type: "error", error: "Cấu hình phòng không hợp lệ." });
        return;
      }
      removeFromQueue(client);
      removeFromRoom(client);
      const code = generateRoomCode(rooms);
      rooms.set(code, { code, gameKey, mode, durationSec, boardSize, host: client, createdAt: Date.now() });
      client.roomCode = code;
      send(client, { type: "room_created", code, gameKey, mode, durationSec, boardSize });
      return;
    }

    if (t === "room_leave") {
      removeFromRoom(client);
      send(client, { type: "room_left" });
      return;
    }

    if (t === "room_join") {
      const code = String(msg.code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
      const room = rooms.get(code);
      if (!room || room.host.closed) {
        send(client, { type: "error", error: "Mã phòng không tồn tại hoặc đã đóng." });
        return;
      }
      if (room.host === client) {
        send(client, { type: "error", error: "Bạn đang là chủ phòng này." });
        return;
      }
      rooms.delete(code);
      startMatch(room.host, client, {
        gameKey: room.gameKey,
        mode: room.mode,
        durationSec: room.durationSec,
        boardSize: room.boardSize,
        opponentType: "room",
      });
      return;
    }

    const match = client.matchId ? matches.get(client.matchId) : null;
    if (!match || match.over) return;
    const opp = match.players.find((p) => p !== client);

    if (t === "state_update") {
      client.score = Math.max(0, Math.floor(Number(msg.score || 0)));
      const stealthActive = Boolean(msg.stealthActive);
      const cells = stealthActive
        ? []
        : Array.isArray(msg.cells)
          ? msg.cells.slice(0, 100).map((v) => Math.max(0, Math.floor(Number(v || 0))))
          : [];
      const frozen = stealthActive
        ? []
        : Array.isArray(msg.frozen)
          ? msg.frozen
              .slice(0, 24)
              .map(Number)
              .filter((n) => Number.isInteger(n) && n >= 0 && n < 100)
          : [];
      send(opp, {
        type: "opponent_state",
        score: client.score,
        cells,
        frozen,
        combo: Number(msg.combo || 0),
        shieldActive: Boolean(msg.shieldActive),
        fogActive: Boolean(msg.fogActive),
        stealthActive,
        feverActive: Boolean(msg.feverActive),
      });
      return;
    }

    if (t === "attack") {
      const skill = ["freeze", "fog", "hazard"].includes(msg.skill) ? msg.skill : null;
      if (!skill) return;
      const targetIdx =
        Number.isInteger(msg.targetIdx) && msg.targetIdx >= 0 && msg.targetIdx < 100
          ? msg.targetIdx
          : -1;
      send(opp, { type: "incoming_attack", skill, targetIdx, fromName: client.profile.displayName });
      return;
    }

    if (t === "shield_blocked") {
      send(opp, {
        type: "attack_blocked",
        skill: String(msg.skill || ""),
        perfectParry: Boolean(msg.perfectParry),
      });
      return;
    }

    if (t === "player_over") {
      client.score = Math.max(0, Math.floor(Number(msg.score || client.score || 0)));
      client.isOver = true;
      if (match.mode === "survival") {
        finishMatch(match, opp, "ko");
      } else {
        send(opp, { type: "opponent_over", score: client.score });
        if (opp.isOver) {
          if (client.score > opp.score) finishMatch(match, client, "both_over");
          else if (opp.score > client.score) finishMatch(match, opp, "both_over");
          else finishMatch(match, null, "both_over");
        }
      }
      return;
    }

    if (t === "forfeit") {
      finishMatch(match, opp, "forfeit");
    }
  }

  function cleanupClient(client) {
    if (client.cleaned) return;
    client.cleaned = true;
    client.closed = true;
    clients.delete(client);
    removeFromQueue(client);
    removeFromRoom(client);
    if (client.matchId) {
      const match = matches.get(client.matchId);
      if (match && !match.over) {
        const opp = match.players.find((p) => p !== client);
        finishMatch(match, opp, "disconnect");
      }
    }
    try { client.socket.destroy(); } catch {}
  }

  httpServer.on("upgrade", (req, socket) => {
    let pathname = "";
    try {
      pathname = new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname !== "/ws/games") {
      socket.destroy();
      return;
    }
    const key = req.headers["sec-websocket-key"];
    if (!key) {
      socket.destroy();
      return;
    }
    const accept = crypto
      .createHash("sha1")
      .update(key + WS_MAGIC_GUID)
      .digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "",
        "",
      ].join("\r\n")
    );

    let cookieProfile = null;
    if (typeof deps.sessionFrom === "function") {
      try {
        const cookieSess = deps.sessionFrom(req);
        if (cookieSess?.id) {
          const row = getGamesUserRow(db, cookieSess.id);
          if (row) cookieProfile = formatGamesUser(row, deps);
        }
      } catch {}
    }

    const client = {
      socket,
      buffer: Buffer.alloc(0),
      closed: false,
      cleaned: false,
      authed: Boolean(cookieProfile),
      queueKey: null,
      roomCode: null,
      matchId: null,
      score: 0,
      isOver: false,
      profile: cookieProfile || {
        id: 0,
        displayName: `Khách ${crypto.randomInt(100, 999)}`,
        avatar: "👤",
        initials: "👤",
        role: "guest",
        avatarFrame: "default",
        streakTier: 0,
      },
    };
    clients.add(client);

    socket.on("data", (chunk) => {
      client.buffer = Buffer.concat([client.buffer, chunk]);
      const { frames, remaining, error } = wsDecodeFrames(client.buffer);
      client.buffer = remaining;
      if (error) {
        cleanupClient(client);
        return;
      }
      for (const f of frames) {
        if (f.opcode === 0x8) {
          try { socket.write(wsEncodeFrame(0x8, Buffer.alloc(0))); } catch {}
          cleanupClient(client);
          return;
        }
        if (f.opcode === 0x9) {
          try { socket.write(wsEncodeFrame(0xA, f.data)); } catch {}
          continue;
        }
        if (f.opcode === 0x1) {
          try {
            handleMessage(client, JSON.parse(f.data.toString("utf8")));
          } catch {}
        }
      }
    });

    socket.on("close", () => cleanupClient(client));
    socket.on("error", () => cleanupClient(client));
  });

  const keepalive = setInterval(() => {
    for (const c of clients) {
      if (c.closed || c.socket.destroyed) continue;
      try { c.socket.write(wsEncodeFrame(0x9, Buffer.alloc(0))); } catch { cleanupClient(c); }
    }
    const stale = Date.now() - 10 * 60 * 1000;
    for (const [code, room] of rooms) {
      if (room.createdAt < stale || room.host.closed) rooms.delete(code);
    }
  }, 25_000);
  keepalive.unref?.();
}

module.exports = {
  initGamesTables,
  handleGamesHttp,
  attachGamesWebSocket,
  createHandoffTicket,
  consumeHandoffTicket,
  issueGamesToken,
  verifyGamesToken,
  VALID_GAMES,
};
