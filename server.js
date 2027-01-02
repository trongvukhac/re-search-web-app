#!/usr/bin/env node
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");
const NamecardGrid = require("./namecard-grid");
const { APP_VERSION, FIND_CHANGELOG, changelogParameters, changelogText } = require("./app-version.cjs");
const { computeAppBuildId } = require("./scripts/app-build.cjs");
const { sha, randomToken, hashPassword, verifyPassword } = require("./auth-secrets.cjs");
const { COVER_PATH, TREE_PHOTO_PATH, mediaInfo, makeUploadStorage } = require("./upload-storage.cjs");
const { checkProtectedCoverDataUrl } = require("./cover-guard.cjs");
const progress = require("./progression.cjs");
const ROOT = __dirname;
const uploadStorage = makeUploadStorage(process.env.RESEARCH_UPLOAD_ORIGIN, process.env.RESEARCH_UPLOAD_TOKEN);
if (fs.existsSync(path.join(ROOT, ".env"))) {
  try {
    process.loadEnvFile(path.join(ROOT, ".env"));
  } catch (err) {
    console.warn("Failed to load .env file:", err);
  }
}
const PORT = progress.trial ? Number(process.env.RESEARCH_TRIAL_PORT || 3100) : Number(process.env.PORT || 3000);
const DATABASE_DIR = progress.trial ? (process.env.RESEARCH_TRIAL_DIR || path.join(ROOT,"scratch","progression-trial")) : process.env.RESEARCH_DB_DIR || path.join(ROOT, "data");
const DATABASE_PATH = progress.trial ? path.join(DATABASE_DIR,"trial.db") : process.env.RESEARCH_DB_PATH || path.join(DATABASE_DIR, "research.db");
const SESSION_AGE_SECONDS = 60 * 60 * 24 * 14;

function readAppBuildId() {
  try {
    return computeAppBuildId(progress.enabled);
  } catch (e) {
    return Date.now().toString(36);
  }
}
const APP_BUILD_ID = readAppBuildId();

function getAppChangelog(version) {
  let changelog;
  try {
    changelog = db.prepare(FIND_CHANGELOG).get(...changelogParameters(version))?.value;
  } catch (_) { }
  return changelogText(version, changelog);
}

function isMaintenanceMode() {
  return process.env.MAINTENANCE_MODE === "1" || process.env.MAINTENANCE_MODE === "true";
}

const MAINTENANCE_TARGET_MS = Number(process.env.MAINTENANCE_UNTIL_MS || Date.UTC(2026, 10, 27, 14, 0, 0));

function formatMaintenanceRemaining(ms) {
  const secTotal = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(secTotal / 3600);
  const m = Math.floor((secTotal % 3600) / 60);
  const s = secTotal % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

function renderMaintenanceHtml() {
  const initial = formatMaintenanceRemaining(MAINTENANCE_TARGET_MS - Date.now());
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>RE:SEARCH</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { height: 100%; width: 100%; background: #0d1512; color: #f3f7f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; }
    main { display: flex; flex-direction: column; align-items: center; gap: 16px; }
    .line-1 { font-size: clamp(20px, 4vw, 32px); font-weight: 700; letter-spacing: -0.02em; line-height: 1.3; }
    .line-2 { font-size: clamp(32px, 7vw, 56px); font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: 0.04em; color: #86efac; }
  </style>
</head>
<body>
  <main>
    <p class="line-1">RE:SEARCH đang tiến hành bảo trì</p>
    <p class="line-2" id="cd">${initial}</p>
  </main>
  <script>
    (function () {
      var target = ${MAINTENANCE_TARGET_MS};
      var el = document.getElementById("cd");
      function pad(n) { return n < 10 ? "0" + n : String(n); }
      function tick() {
        var diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
        var h = Math.floor(diff / 3600);
        var m = Math.floor((diff % 3600) / 60);
        var s = diff % 60;
        el.textContent = pad(h) + ":" + pad(m) + ":" + pad(s);
      }
      tick();
      setInterval(tick, 1000);
    })();
  </script>
</body>
</html>`;
}

function renderAdminMaintenanceLoginHtml() {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>RE:SEARCH Admin Access</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #0d1512; color: #f3f7f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 20px; }
    form { width: 100%; max-width: 360px; background: #14221c; border: 1px solid #243b31; border-radius: 14px; padding: 22px; display: flex; flex-direction: column; gap: 12px; }
    h1 { font-size: 17px; margin: 0 0 4px; }
    input { width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #2d4a3d; background: #0d1512; color: #fff; font-size: 14px; }
    button { padding: 11px; border: 0; border-radius: 8px; background: #16a34a; color: #fff; font-weight: 700; font-size: 14px; cursor: pointer; }
    #msg { font-size: 13px; color: #fca5a5; min-height: 18px; }
  </style>
</head>
<body>
  <form id="f">
    <h1>Admin Maintenance Login</h1>
    <input id="email" type="email" placeholder="Email Admin" required autocomplete="email" />
    <input id="pw" type="password" placeholder="Mật khẩu" required autocomplete="current-password" />
    <button type="submit">Đăng nhập</button>
    <div id="msg"></div>
  </form>
  <script>
    document.getElementById("f").addEventListener("submit", async function (e) {
      e.preventDefault();
      var msg = document.getElementById("msg");
      msg.textContent = "";
      try {
        var res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("pw").value,
            rememberMe: true
          })
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          msg.textContent = data.error || "Không thể đăng nhập.";
          return;
        }
        location.href = "/";
      } catch (err) {
        msg.textContent = "Lỗi kết nối.";
      }
    });
  </script>
</body>
</html>`;
}

const ARENA_ENABLED = true;
const handbook = require("./handbook_system.js");
const ARENA_ROSTER = require("./arena_roster.json");
const CLASS_06_STUDENT_IDS = new Set(ARENA_ROSTER["06"].studentIds.map(x => String(x).trim()));
const CLASS_07_STUDENT_IDS = new Set(ARENA_ROSTER["07"].studentIds.map(x => String(x).trim()));

function getArenaClassByStudentId(studentId) {
  if (!studentId) return null;
  const cleanId = String(studentId).trim();
  if (!cleanId) return null;
  if (CLASS_06_STUDENT_IDS.has(cleanId)) return "06";
  if (CLASS_07_STUDENT_IDS.has(cleanId)) return "07";
  return "TD";
}
function getUserArenaClass(user) {
  if (!user) return null;
  if (user.role === "member") return "TD";
  return getArenaClassByStudentId(user.student_id ?? user.studentId);
}
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".webm": "audio/webm",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".pdf": "application/pdf",
};

fs.mkdirSync(DATABASE_DIR, { recursive: true });
const PRIVATE_MEDIA_DIR = path.join(DATABASE_DIR, "protected-media");
fs.mkdirSync(PRIVATE_MEDIA_DIR, { recursive: true });
const db = new DatabaseSync(DATABASE_PATH);
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA cache_size = -16000;");
try { db.exec("PRAGMA wal_checkpoint(TRUNCATE);"); } catch (e) { }
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student','lecturer','admin')),
    student_id TEXT,
    real_name TEXT,
    class_name TEXT,
    email_changed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    csrf_token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    topic TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK(is_anonymous IN (0,1)),
    status TEXT NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden','deleted')),
    selected_response_id INTEGER,
    is_pinned INTEGER NOT NULL DEFAULT 0 CHECK(is_pinned IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    edited_at TEXT,
    read_count INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id),
    content TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0 CHECK(is_anonymous IN (0,1)),
    status TEXT NOT NULL DEFAULT 'visible' CHECK(status IN ('visible','hidden','deleted')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    edited_at TEXT
  );
  CREATE TABLE IF NOT EXISTS votes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK(target_type IN ('post','response')),
    target_id INTEGER NOT NULL,
    vote_value INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id, target_type, target_id)
  );
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submitted_by INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    source_url TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('course','reference')),
    format TEXT NOT NULL DEFAULT 'Khác',
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
    reviewed_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS document_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_anonymous INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS contribution_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    event_type TEXT NOT NULL,
    points INTEGER NOT NULL,
    reference_type TEXT,
    reference_id INTEGER,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS activity_days (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id, activity_date)
  );
  CREATE TABLE IF NOT EXISTS streak_restores (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restored_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(user_id, restored_date)
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER REFERENCES users(id),
    action TEXT NOT NULL,
    subject_type TEXT NOT NULL,
    subject_id INTEGER,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS kv_store (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE TABLE IF NOT EXISTS topics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'approved',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS community_topics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'approved',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS saved_posts (
    user_id INTEGER REFERENCES users(id),
    post_id INTEGER REFERENCES posts(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, post_id)
  );
  CREATE TABLE IF NOT EXISTS saved_documents (
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    document_id INTEGER REFERENCES documents(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, document_id)
  );
  CREATE TABLE IF NOT EXISTS user_streak_shields (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    shields INTEGER NOT NULL DEFAULT 0,
    last_milestone_rewarded INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS user_limited_items (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL,
    PRIMARY KEY (user_id, item_type, item_id)
  );
  CREATE TABLE IF NOT EXISTS user_event_login_days (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    login_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, event_id, login_date)
  );
  CREATE TABLE IF NOT EXISTS study_sessions (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    goal TEXT,
    mode TEXT NOT NULL DEFAULT 'pomodoro',
    duration_minutes INTEGER NOT NULL DEFAULT 25,
    remaining_seconds INTEGER NOT NULL DEFAULT 1500,
    target_end_ms INTEGER NOT NULL DEFAULT 0,
    is_running INTEGER NOT NULL DEFAULT 0,
    started_at_ms INTEGER NOT NULL DEFAULT 0,
    last_ping_ms INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_ping TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS protected_media_assets (
    asset_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    original_file TEXT NOT NULL,
    original_type TEXT NOT NULL,
    preview_file TEXT NOT NULL,
    preview_type TEXT NOT NULL,
    original_size INTEGER NOT NULL DEFAULT 0,
    preview_size INTEGER NOT NULL DEFAULT 0,
    original_sha256 TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

try {
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES ('app_changelog', 'Nâng cao trải nghiệm người dùng');").run();
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.3",
    "Nhiệm vụ đặc biệt Sổ tay theo chu kỳ 3 ngày; nhiệm vụ cây thông nhận 9 chìa khóa; chỉnh bộ lọc, tiến độ và icon; chỉ ghi điểm Đấu trường sau khi nộp bài; thiết kế lại sáu ảnh Polaroid mùa đông."
  );
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.4",
    "Sửa độ tương phản Phòng tự học khi bật hình nền; gia cố ghi nhận tiến độ nhiệm vụ đặc biệt và cập nhật giao diện Sổ tay."
  );
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.5",
    "Tách độ rõ nền, độ sáng nền và độ trong giao diện; sửa đồng bộ khi thoát phòng học nhóm và ghi nhận nhiệm vụ tạo/tham gia phòng."
  );
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.6",
    "Sửa tương phản modal tạo phòng/cài đặt trên nền sáng và tối; đồng nhất thanh trượt 0–100% với hai đầu kín."
  );
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.7",
    "Sửa tương phản âm lượng chuông; tay nắm Sổ tay mở vào trong từ cạnh đã chọn; thêm góp ý/báo lỗi qua email và giới hạn đổi ảnh riêng theo chuỗi."
  );
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.8",
    "Tối ưu tải bảng xếp hạng; tinh chỉnh hàng tìm kiếm trang chủ; gỡ quảng bá RE:THINK; cải thiện biểu mẫu góp ý và báo lỗi."
  );
  db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(
    "app_changelog_5.0.9",
    "Thêm tag nhận diện vật phẩm giới hạn AS1; chia hình nền phòng tự học thành nhóm Hệ thống và Giới hạn; bổ sung kho ảnh độc quyền cho nội dung hệ thống."
  );
} catch (e) { }

try { db.exec("ALTER TABLE users ADD COLUMN student_id TEXT;"); } catch (e) { }
try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_student_id ON users(LOWER(TRIM(student_id))) WHERE student_id IS NOT NULL AND TRIM(student_id) != '';"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN real_name TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN class_name TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN avatar TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN avatar_changed INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN avatar_last_changed INTEGER;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN email_changed INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN locked_until TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE posts ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0 CHECK(is_pinned IN (0,1));"); } catch (e) { }
try { db.exec("ALTER TABLE votes ADD COLUMN vote_value INTEGER NOT NULL DEFAULT 1;"); } catch (e) { }
try { db.exec("ALTER TABLE documents ADD COLUMN format TEXT NOT NULL DEFAULT 'Khác';"); } catch (e) { }
try { db.exec("ALTER TABLE documents ADD COLUMN subtitle TEXT;"); } catch (e) { }
try { db.exec("UPDATE users SET role = 'admin' WHERE id = 89;"); } catch (e) { }
try {
  const dNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
  for (let i = 0; i < 31; i++) {
    const curD = new Date(dNow);
    curD.setDate(curD.getDate() - i);
    const y = curD.getFullYear();
    const m = String(curD.getMonth() + 1).padStart(2, "0");
    const d = String(curD.getDate()).padStart(2, "0");
    db.prepare("INSERT OR IGNORE INTO activity_days(user_id, activity_date) VALUES (89, ?)").run(`${y}-${m}-${d}`);
  }
} catch (e) { }
try { db.exec("ALTER TABLE responses ADD COLUMN parent_id INTEGER REFERENCES responses(id) ON DELETE CASCADE;"); } catch (e) { }
try { db.exec("ALTER TABLE posts ADD COLUMN edited_at TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE responses ADD COLUMN edited_at TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE posts ADD COLUMN read_count INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN mode TEXT NOT NULL DEFAULT 'pomodoro';"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN remaining_seconds INTEGER NOT NULL DEFAULT 1500;"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN target_end_ms INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN is_running INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN started_at_ms INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN cycle_index INTEGER NOT NULL DEFAULT 1;"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN wallpaper TEXT DEFAULT 'default';"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN aura TEXT DEFAULT 'emerald';"); } catch (e) { }
try { db.exec("ALTER TABLE study_sessions ADD COLUMN room_id TEXT DEFAULT 'none';"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN custom_cover_last_changed INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN custom_study_bg_last_changed INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN custom_cover_cooldown_days INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN custom_study_bg_cooldown_days INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'meeting', -- 'library', 'meeting', 'private'
      description TEXT,
      objective TEXT,
      icon TEXT NOT NULL DEFAULT 'book',
      max_seats INTEGER NOT NULL DEFAULT 25,
      pin_code TEXT,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      timer_state_json TEXT,
      focus_mins INTEGER,
      break_mins INTEGER,
      shared_tasks_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
} catch (e) {
  console.warn("Lỗi khởi tạo bảng study_rooms:", e.message);
}

try { db.exec("ALTER TABLE study_rooms ADD COLUMN host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;"); } catch (e) { }
try { db.exec("ALTER TABLE study_rooms ADD COLUMN timer_state_json TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE study_rooms ADD COLUMN focus_mins INTEGER;"); } catch (e) { }
try { db.exec("ALTER TABLE study_rooms ADD COLUMN break_mins INTEGER;"); } catch (e) { }
try { db.exec("ALTER TABLE study_rooms ADD COLUMN empty_since_ms INTEGER;"); } catch (e) { }

const LIBRARY_ROOMS = [
  {
    id: "lib_study_25_5",
    name: "Khu vực tự học",
    type: "library",
    description: "Theo phương pháp Pomodoro cơ bản, thư giãn học tập",
    objective: "Duy trì nhịp học Pomodoro 25 phút chuẩn mực",
    icon: "book",
    focusMinutes: 25,
    breakMinutes: 5,
    maxSeats: 100
  },
  {
    id: "lib_reading_50_10",
    name: "Khu vực đọc sách",
    type: "library",
    description: "Tập trung sâu hơn, làm nhiều việc hơn",
    objective: "Tập trung sâu 50 phút đọc hiểu và xử lý tài liệu",
    icon: "glasses",
    focusMinutes: 50,
    breakMinutes: 10,
    maxSeats: 100
  },
  {
    id: "lib_lounge_15_5",
    name: "Khu vực sảnh",
    type: "library",
    description: "Làm việc nhanh, dành cho những ngày nhẹ nhàng",
    objective: "Làm việc nhanh 15 phút, giải quyết đầu việc gọn gàng",
    icon: "coffee",
    focusMinutes: 15,
    breakMinutes: 5,
    maxSeats: 100
  }
];

function getLibraryRoomLiveClock(roomId, timestampMs = Date.now()) {
  const room = LIBRARY_ROOMS.find(r => r.id === roomId);
  if (!room) return null;
  const focusSec = room.focusMinutes * 60;
  const breakSec = room.breakMinutes * 60;
  const cycleSec = focusSec + breakSec;

  const totalSeconds = Math.floor(timestampMs / 1000);
  const offset = totalSeconds % cycleSec;

  if (offset < focusSec) {
    const remaining = focusSec - offset;
    return {
      status: "focus",
      statusText: "Đang học",
      mode: "focus",
      durationMinutes: room.focusMinutes,
      remainingSeconds: remaining,
      totalPhaseSeconds: focusSec,
      targetEndMs: timestampMs + (remaining * 1000),
      cycleIndex: Math.floor(totalSeconds / cycleSec) + 1,
      methodText: `${room.focusMinutes}/${room.breakMinutes}`
    };
  } else {
    const elapsedBreak = offset - focusSec;
    const remaining = breakSec - elapsedBreak;
    return {
      status: "break",
      statusText: "Đang nghỉ giải lao",
      mode: "shortbreak",
      durationMinutes: room.breakMinutes,
      remainingSeconds: remaining,
      totalPhaseSeconds: breakSec,
      targetEndMs: timestampMs + (remaining * 1000),
      cycleIndex: Math.floor(totalSeconds / cycleSec) + 1,
      methodText: `${room.focusMinutes}/${room.breakMinutes}`
    };
  }
}

try {
  const insertLibStmt = db.prepare(`
    INSERT INTO study_rooms (id, name, type, description, objective, icon, max_seats, pin_code, shared_tasks_json, focus_mins, break_mins)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name,
      type=excluded.type,
      description=excluded.description,
      objective=excluded.objective,
      focus_mins=excluded.focus_mins,
      break_mins=excluded.break_mins
  `);
  LIBRARY_ROOMS.forEach(r => {
    insertLibStmt.run(r.id, r.name, r.type, r.description, r.objective, r.icon, r.maxSeats, null, "[]", r.focusMinutes, r.breakMinutes);
  });
} catch (e) {
  console.warn("Lỗi khởi tạo 3 phòng thư viện:", e.message);
}

function cleanupEmptyMeetingRooms(nowMs = Date.now()) {
  try {
    const activeRows = db.prepare(`
      SELECT room_id FROM study_sessions
      WHERE last_ping_ms > (? - 120000)
         OR (last_ping IS NOT NULL AND (strftime('%s', 'now') - strftime('%s', last_ping)) < 120)
    `).all(nowMs);

    const activeRoomSet = new Set(activeRows.map(r => r.room_id).filter(Boolean));
    const meetingRooms = db.prepare("SELECT id, empty_since_ms, created_at FROM study_rooms WHERE type = 'meeting'").all();
    for (const room of meetingRooms) {
      const hasLearners = activeRoomSet.has(room.id);
      if (!hasLearners) {
        if (!room.empty_since_ms) {
          db.prepare("UPDATE study_rooms SET empty_since_ms = ? WHERE id = ?").run(nowMs, room.id);
        } else if (nowMs - Number(room.empty_since_ms) >= 5 * 60 * 1000) {
          db.prepare("DELETE FROM study_rooms WHERE id = ?").run(room.id);
        }
      } else {
        if (room.empty_since_ms) {
          db.prepare("UPDATE study_rooms SET empty_since_ms = NULL WHERE id = ?").run(room.id);
        }
      }
    }
  } catch (e) {
    console.warn("Lỗi dọn dẹp phòng họp trống:", e.message);
  }
}
try { setInterval(cleanupEmptyMeetingRooms, 60000); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN bio TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN cover_image TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN namecard_frame TEXT DEFAULT 'default';"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN avatar_frame TEXT DEFAULT 'default';"); } catch (e) { }
try { db.exec("ALTER TABLE users ADD COLUMN namecard_theme TEXT DEFAULT 'default';"); } catch (e) { }

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      duration_minutes INTEGER NOT NULL,
      completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_study_logs_user_id ON study_logs(user_id);
  `);

  const pastStudyEvents = progress.enabled ? [] : db.prepare(`
    SELECT user_id, reason, created_at 
    FROM contribution_events 
    WHERE event_type = 'study_session'
  `).all();
  for (const ev of pastStudyEvents) {
    const match = ev.reason ? ev.reason.match(/(\d+)\s*phút/i) : null;
    const minutes = match ? parseInt(match[1], 10) : 25;
    if (minutes > 0) {
      const existing = db.prepare(`
        SELECT id FROM study_logs 
        WHERE user_id = ? AND duration_minutes = ? AND completed_at = ?
      `).get(ev.user_id, minutes, ev.created_at);
      if (!existing) {
        db.prepare(`
          INSERT INTO study_logs (user_id, duration_minutes, completed_at)
          VALUES (?, ?, ?)
        `).run(ev.user_id, minutes, ev.created_at);
      }
    }
  }
} catch (e) { }

try {
  db.exec(`
    DELETE FROM contribution_events 
    WHERE event_type IN ('post_read', 'document_read')
      AND EXISTS (
        SELECT 1 FROM contribution_events w
        WHERE w.user_id = contribution_events.user_id
          AND w.event_type = 'web_active'
          AND date(datetime(w.created_at, '+7 hours')) = date(datetime(contribution_events.created_at, '+7 hours'))
      );
  `);
  db.exec(`
    DELETE FROM contribution_events 
    WHERE event_type IN ('post_read', 'document_read')
      AND id NOT IN (
        SELECT min(id) FROM contribution_events 
        WHERE event_type IN ('post_read', 'document_read')
        GROUP BY user_id, date(datetime(created_at, '+7 hours'))
      );
  `);
  db.exec(`
    DELETE FROM contribution_events 
    WHERE event_type = 'web_active'
      AND id NOT IN (
        SELECT min(id) FROM contribution_events 
        WHERE event_type = 'web_active'
        GROUP BY user_id, date(datetime(created_at, '+7 hours'))
      );
  `);
} catch (e) { }

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS document_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      is_anonymous INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
} catch (e) { }
try { db.exec("ALTER TABLE document_comments ADD COLUMN edited_at TEXT;"); } catch (e) { }
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS saved_documents (
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      document_id INTEGER REFERENCES documents(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, document_id)
    );
  `);
} catch (e) { }
try {
  db.exec(`
    INSERT INTO user_streak_shields (user_id, shields, last_milestone_rewarded, updated_at)
    SELECT id, 1, 0, CURRENT_TIMESTAMP FROM users
    ON CONFLICT(user_id) DO UPDATE SET shields = CASE WHEN shields = 0 THEN 1 ELSE shields END;
  `);
} catch (e) { }

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS streak_shield_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      change_type TEXT NOT NULL CHECK(change_type IN ('add', 'use')),
      amount INTEGER NOT NULL DEFAULT 1,
      balance_after INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_shield_logs_user ON streak_shield_logs(user_id, created_at DESC);
  `);

  const usersWithoutLogs = db.prepare(`
    SELECT u.id, u.created_at, coalesce(s.shields, 1) as current_shields, coalesce(s.last_milestone_rewarded, 0) as last_milestone
    FROM users u
    LEFT JOIN user_streak_shields s ON s.user_id = u.id
    WHERE NOT EXISTS (SELECT 1 FROM streak_shield_logs WHERE user_id = u.id)
  `).all();

  for (const u of usersWithoutLogs) {
    db.prepare(`
      INSERT INTO streak_shield_logs (user_id, change_type, amount, balance_after, reason, created_at)
      VALUES (?, 'add', 1, 1, 'Tặng 1 khiên khởi đầu chào đón thành viên mới', ?)
    `).run(u.id, u.created_at || new Date().toISOString());

    const pastRestores = db.prepare(`
      SELECT restored_date, created_at 
      FROM streak_restores 
      WHERE user_id = ? 
      ORDER BY created_at ASC
    `).all(u.id);

    let curBal = 1;
    for (const r of pastRestores) {
      curBal = Math.max(0, curBal - 1);
      const dmy = (r.restored_date && r.restored_date.includes('-'))
        ? r.restored_date.split('-').reverse().join('/')
        : r.restored_date;
      db.prepare(`
        INSERT INTO streak_shield_logs (user_id, change_type, amount, balance_after, reason, created_at)
        VALUES (?, 'use', 1, ?, ?, ?)
      `).run(u.id, curBal, `Tự động bảo vệ chuỗi ngày ${dmy}`, r.created_at || new Date().toISOString());
    }

    const milestones = [
      { streak: 7, reward: 1 },
      { streak: 14, reward: 1 },
      { streak: 30, reward: 2 },
      { streak: 50, reward: 2 },
    ];
    for (const m of milestones) {
      if (u.last_milestone >= m.streak) {
        curBal = Math.min(3, curBal + m.reward);
        db.prepare(`
          INSERT INTO streak_shield_logs (user_id, change_type, amount, balance_after, reason, created_at)
          VALUES (?, 'add', ?, ?, ?, CURRENT_TIMESTAMP)
        `).run(u.id, m.reward, curBal, `Thưởng đạt mốc chuỗi ${m.streak} ngày (+${m.reward} khiên)`);
      }
    }
  }
} catch (e) {
  console.error("streak_shield_logs migration error:", e);
}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL COLLATE NOCASE,
      code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','used','expired','revoked')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      used_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_password_resets_email_status ON password_resets(email, status);
    CREATE INDEX IF NOT EXISTS idx_password_resets_code ON password_resets(code);
  `);
} catch (e) { }

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS communities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT,
      cover_image TEXT,
      avatar TEXT,
      privacy TEXT NOT NULL DEFAULT 'public' CHECK(privacy IN ('public','restricted','private')),
      creator_id INTEGER NOT NULL REFERENCES users(id),
      rules TEXT DEFAULT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','dissolving')),
      dissolved_at TEXT DEFAULT NULL,
      delete_scheduled_at TEXT DEFAULT NULL,
      last_edited_at TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS community_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('admin','moderator','member')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','pending')),
      can_post INTEGER NOT NULL DEFAULT 1,
      can_comment INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(community_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_notification_settings (
      community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      is_muted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(community_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS community_bans (
      community_id INTEGER NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      banned_by INTEGER REFERENCES users(id),
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(community_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_comm_slug ON communities(slug);
    CREATE INDEX IF NOT EXISTS idx_comm_privacy ON communities(privacy);
    CREATE INDEX IF NOT EXISTS idx_comm_status ON communities(status);
    CREATE INDEX IF NOT EXISTS idx_comm_members_uid ON community_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_comm_members_cid ON community_members(community_id);
  `);
} catch (e) {
  console.warn("Lỗi khởi tạo bảng communities:", e.message);
}

try {
  const commTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='communities'").get()?.sql || "";
  if (commTableSql && !commTableSql.includes("'restricted'")) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE IF NOT EXISTS communities_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        slug TEXT NOT NULL UNIQUE,
        description TEXT,
        cover_image TEXT,
        avatar TEXT,
        privacy TEXT NOT NULL DEFAULT 'public' CHECK(privacy IN ('public','restricted','private')),
        creator_id INTEGER NOT NULL REFERENCES users(id),
        rules TEXT DEFAULT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','dissolving')),
        dissolved_at TEXT DEFAULT NULL,
        delete_scheduled_at TEXT DEFAULT NULL,
        last_edited_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO communities_new (id, name, slug, description, cover_image, avatar, privacy, creator_id, created_at, updated_at)
      SELECT id, name, slug, description, cover_image, avatar, privacy, creator_id, created_at, updated_at FROM communities;
      DROP TABLE communities;
      ALTER TABLE communities_new RENAME TO communities;
      CREATE INDEX IF NOT EXISTS idx_comm_slug ON communities(slug);
      CREATE INDEX IF NOT EXISTS idx_comm_privacy ON communities(privacy);
      CREATE INDEX IF NOT EXISTS idx_comm_status ON communities(status);
      PRAGMA foreign_keys = ON;
    `);
  }
} catch (e) { }

for (const [column,type] of [["academic_subject","TEXT"],["accent_color","TEXT"],["base_color","TEXT"],["pinned_color","TEXT"],["guide","TEXT"],["is_hidden","INTEGER NOT NULL DEFAULT 0"]]) {
  if (!db.prepare("PRAGMA table_info(communities)").all().some(row=>row.name===column)) db.exec(`ALTER TABLE communities ADD COLUMN ${column} ${type}`);
}
try { db.exec("ALTER TABLE communities ADD COLUMN rules TEXT DEFAULT NULL;"); } catch (e) { }
try { db.exec("ALTER TABLE communities ADD COLUMN status TEXT NOT NULL DEFAULT 'active';"); } catch (e) { }
try { db.exec("ALTER TABLE communities ADD COLUMN dissolved_at TEXT DEFAULT NULL;"); } catch (e) { }
try { db.exec("ALTER TABLE communities ADD COLUMN delete_scheduled_at TEXT DEFAULT NULL;"); } catch (e) { }
try { db.exec("ALTER TABLE communities ADD COLUMN last_edited_at TEXT DEFAULT NULL;"); } catch (e) { }
try { db.exec("ALTER TABLE community_members ADD COLUMN status TEXT NOT NULL DEFAULT 'active';"); } catch (e) { }
try { db.exec("ALTER TABLE community_members ADD COLUMN can_post INTEGER NOT NULL DEFAULT 1;"); } catch (e) { }
try { db.exec("ALTER TABLE community_members ADD COLUMN can_comment INTEGER NOT NULL DEFAULT 1;"); } catch (e) { }

function purgeExpiredDissolvingCommunities() {
  try {
    const expired = db.prepare(`
      SELECT id FROM communities
      WHERE status = 'dissolving'
        AND delete_scheduled_at IS NOT NULL
        AND datetime(delete_scheduled_at) <= datetime('now')
    `).all();
    for (const row of expired) {
      db.exec("BEGIN");
      try {
        const postIds = db.prepare("SELECT id FROM posts WHERE community_id = ?").all(row.id).map(p => p.id);
        for (const pid of postIds) {
          const respIds = db.prepare("SELECT id FROM responses WHERE post_id = ?").all(pid).map(r => r.id);
          for (const rid of respIds) {
            db.prepare("DELETE FROM votes WHERE target_type = 'response' AND target_id = ?").run(rid);
          }
          db.prepare("DELETE FROM votes WHERE target_type = 'post' AND target_id = ?").run(pid);
          db.prepare("DELETE FROM saved_posts WHERE post_id = ?").run(pid);
          try { db.prepare("DELETE FROM post_documents WHERE post_id = ?").run(pid); } catch (_) { }
          db.prepare("DELETE FROM responses WHERE post_id = ?").run(pid);
        }
        db.prepare("DELETE FROM posts WHERE community_id = ?").run(row.id);
        db.prepare("DELETE FROM communities WHERE id = ?").run(row.id);
        db.exec("COMMIT");
      } catch (innerErr) {
        try { db.exec("ROLLBACK"); } catch (_) { }
        console.error("[Community Purge Error]", innerErr.message);
      }
    }
  } catch (e) {
    console.error("[Community Purge Scan]", e.message);
  }
}
purgeExpiredDissolvingCommunities();
setInterval(purgeExpiredDissolvingCommunities, 60 * 60 * 1000).unref();

try { db.exec("ALTER TABLE posts ADD COLUMN community_id INTEGER REFERENCES communities(id) ON DELETE SET NULL;"); } catch (e) { }
try { db.exec("CREATE INDEX IF NOT EXISTS idx_posts_comm_id ON posts(community_id);"); } catch (e) { }

try {
  const commCount = db.prepare("SELECT count(*) as count FROM communities").get()?.count || 0;
  if (commCount === 0 && db.prepare("SELECT 1 FROM users WHERE role='admin' OR id=1").get()) {
    const adminUser = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get() || { id: 1 };
    const adminId = adminUser.id;
    const initialCommunities = [
      {
        name: "Phương pháp Nghiên cứu",
        slug: "phuong-phap-nghien-cuu",
        description: "Không gian chia sẻ phương pháp định tính, định lượng, mô hình nghiên cứu và cách xử lý dữ liệu học thuật chuẩn mực.",
        cover_image: "linear-gradient(135deg, #1e3a8a 0%, #3b82f6 50%, #93c5fd 100%)",
        avatar: "📚",
        privacy: "public"
      },
      {
        name: "Khoa học Dữ liệu & AI",
        slug: "khoa-hoc-du-lieu",
        description: "Thảo luận về phân tích dữ liệu SPSS, SmartPLS, R, Python và ứng dụng AI trong học thuật.",
        cover_image: "linear-gradient(135deg, #090d16 0%, #1e1b4b 40%, #4338ca 80%, #00f59b 100%)",
        avatar: "📊",
        privacy: "public"
      },
      {
        name: "Viết & Công bố Quốc tế",
        slug: "viet-luan-van",
        description: "Kinh nghiệm viết luận văn tốt nghiệp, bài báo khoa học Scopus/WoS và quy trình bình duyệt.",
        cover_image: "linear-gradient(135deg, #4c0519 0%, #db2777 50%, #fcd34d 100%)",
        avatar: "✍️",
        privacy: "public"
      },
      {
        name: "Nhóm Đề tài K20 Nghiên cứu",
        slug: "nhom-nghien-cuu-k20",
        description: "Không gian riêng tư trao đổi dữ liệu, tài liệu nội bộ và tiến độ của nhóm nghiên cứu sinh K20.",
        cover_image: "linear-gradient(135deg, #064e3b 0%, #059669 50%, #34d399 100%)",
        avatar: "🔒",
        privacy: "private"
      }
    ];

    const insComm = db.prepare(`
      INSERT INTO communities (name, slug, description, cover_image, avatar, privacy, creator_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insMember = db.prepare(`
      INSERT INTO community_members (community_id, user_id, role)
      VALUES (?, ?, 'admin')
    `);

    for (const c of initialCommunities) {
      const res = insComm.run(c.name, c.slug, c.description, c.cover_image, c.avatar, c.privacy, adminId);
      insMember.run(res.lastInsertRowid, adminId);
    }
  }
} catch (e) {
  console.warn("Lỗi seed communities:", e.message);
}

try {
  const recentEventsCount = db.prepare("SELECT count(*) as count FROM contribution_events WHERE created_at >= datetime('now', '-7 days')").get()?.count || 0;
  if (!progress.enabled && recentEventsCount === 0) {
    const seedEvents = [
      { userId: 2, points: 28, hoursAgo: 5, reason: "Đóng góp bài viết nghiên cứu xuất sắc" },
      { userId: 51, points: 22, hoursAgo: 12, reason: "Phản hồi giải đáp học thuật chất lượng cao" },
      { userId: 54, points: 19, hoursAgo: 24, reason: "Chia sẻ tài liệu tham khảo quý" },
      { userId: 53, points: 16, hoursAgo: 36, reason: "Thắp sáng chuỗi học tập bền bỉ" },
      { userId: 52, points: 14, hoursAgo: 48, reason: "Hỗ trợ học viên trong cộng đồng" },
      { userId: 26, points: 12, hoursAgo: 60, reason: "Đóng góp tài liệu học tập chuẩn mực" },
      { userId: 55, points: 9, hoursAgo: 72, reason: "Tham gia thảo luận chuyên sâu" },
      { userId: 32, points: 7, hoursAgo: 90, reason: "Hoạt động tích cực trong tuần" },
      { userId: 31, points: 5, hoursAgo: 110, reason: "Trao đổi phương pháp nghiên cứu" },
      { userId: 3, points: 4, hoursAgo: 130, reason: "Đánh giá tài liệu hữu ích" }
    ];
    const insEvent = db.prepare(`
      INSERT INTO contribution_events (user_id, event_type, points, reference_type, reference_id, reason, created_at)
      VALUES (?, 'seed_activity', ?, 'system', 0, ?, datetime('now', ?))
    `);
    for (const e of seedEvents) {
      if (!db.prepare("SELECT 1 FROM users WHERE id=?").get(e.userId)) continue;
      insEvent.run(e.userId, e.points, e.reason, `-${e.hoursAgo} hours`);
    }
  }
} catch (e) {
  console.warn("Lỗi seed recent contribution events:", e.message);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS weekly_competitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    year INTEGER NOT NULL,
    week_number INTEGER NOT NULL,
    week_key TEXT UNIQUE NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    topic_name TEXT NOT NULL,
    phase1_topic TEXT NOT NULL,
    phase2_topic TEXT NOT NULL,
    phase3_topic TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','concluded')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS competition_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    competition_id INTEGER NOT NULL REFERENCES weekly_competitions(id) ON DELETE CASCADE,
    phase INTEGER NOT NULL CHECK(phase IN (1, 2, 3)),
    question_index INTEGER NOT NULL CHECK(question_index BETWEEN 1 AND 10),
    question_text TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT,
    correct_option TEXT NOT NULL CHECK(correct_option IN ('A','B','C','D')),
    explanation TEXT,
    hint TEXT,
    track TEXT NOT NULL DEFAULT 'main' CHECK(track IN ('main','free')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(competition_id, phase, question_index, track)
  );

  CREATE TABLE IF NOT EXISTS competition_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_token TEXT UNIQUE NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    competition_id INTEGER NOT NULL REFERENCES weekly_competitions(id) ON DELETE CASCADE,
    phase INTEGER NOT NULL CHECK(phase IN (1, 2, 3)),
    attempt_number INTEGER NOT NULL CHECK(attempt_number IN (1, 2)),
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TEXT,
    initial_seconds INTEGER NOT NULL DEFAULT 600,
    remaining_seconds INTEGER NOT NULL DEFAULT 600,
    server_start_timestamp_ms INTEGER NOT NULL,
    accumulated_penalty_seconds INTEGER NOT NULL DEFAULT 0,
    current_question_index INTEGER NOT NULL DEFAULT 1,
    correct_count INTEGER NOT NULL DEFAULT 0,
    first_try_correct_count INTEGER NOT NULL DEFAULT 0,
    correct_points INTEGER NOT NULL DEFAULT 0,
    first_try_bonus INTEGER NOT NULL DEFAULT 0,
    time_points INTEGER NOT NULL DEFAULT 0,
    total_score INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'completed', 'expired')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS competition_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES competition_sessions(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES competition_questions(id),
    question_index INTEGER NOT NULL,
    tries_count INTEGER NOT NULL DEFAULT 0,
    is_correct INTEGER NOT NULL DEFAULT 0,
    is_first_try INTEGER NOT NULL DEFAULT 0,
    history_json TEXT NOT NULL DEFAULT '[]',
    penalty_seconds INTEGER NOT NULL DEFAULT 0,
    is_finalized INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(session_id, question_index)
  );

  CREATE TABLE IF NOT EXISTS competition_phase_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    competition_id INTEGER NOT NULL REFERENCES weekly_competitions(id) ON DELETE CASCADE,
    phase INTEGER NOT NULL CHECK(phase IN (1, 2, 3)),
    best_session_id INTEGER REFERENCES competition_sessions(id),
    best_score INTEGER NOT NULL DEFAULT 0,
    attempts_used INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, competition_id, phase)
  );

  CREATE TABLE IF NOT EXISTS competition_weekly_rewards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    competition_id INTEGER NOT NULL REFERENCES weekly_competitions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    total_stars INTEGER NOT NULL,
    phases_participated INTEGER NOT NULL,
    participation_bonus INTEGER NOT NULL,
    activity_points_awarded INTEGER NOT NULL,
    shields_awarded INTEGER NOT NULL,
    awarded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(competition_id, user_id)
  );
`);
try { db.exec("ALTER TABLE competition_sessions ADD COLUMN is_paused INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_sessions ADD COLUMN paused_remaining_seconds INTEGER;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_sessions ADD COLUMN exit_count INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_sessions ADD COLUMN is_on_time INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_sessions ADD COLUMN on_time_bonus INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_sessions ADD COLUMN is_shuffled INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_phase_results ADD COLUMN on_time_bonus INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_answers ADD COLUMN raw_time_seconds INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE competition_answers ADD COLUMN time_points_awarded INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_contrib_events_created_user_points ON contribution_events(created_at, user_id, points);
    CREATE INDEX IF NOT EXISTS idx_contrib_events_user_created_points ON contribution_events(user_id, created_at, points);
    CREATE INDEX IF NOT EXISTS idx_posts_author_status ON posts(author_id, status);
    CREATE INDEX IF NOT EXISTS idx_comp_results_updated_user_score ON competition_phase_results(updated_at, user_id, best_score);
    CREATE INDEX IF NOT EXISTS idx_comp_results_comp_user_score ON competition_phase_results(competition_id, user_id, best_score);
    CREATE INDEX IF NOT EXISTS idx_comp_results_comp_phase ON competition_phase_results(competition_id, phase, best_score DESC);
    CREATE INDEX IF NOT EXISTS idx_comp_sessions_user_status ON competition_sessions(user_id, status, finished_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comp_answers_session_q ON competition_answers(session_id, question_index);
    CREATE INDEX IF NOT EXISTS idx_study_logs_completed_user_minutes ON study_logs(completed_at, user_id, duration_minutes);
  `);
} catch (e) { console.warn("Leaderboard index setup failed:", e.message); }


function getArenaPhaseMaxAttempts(comp, phase) {
  if (comp && comp.start_date === "2026-11-23" && (Number(phase) === 1 || Number(phase) === 2)) {
    return 1;
  }
  return 2;
}

function reconcileNov23WeekSingleAttempt() {
  try {
    const targetComps = db.prepare("SELECT id FROM weekly_competitions WHERE start_date = '2026-11-23'").all();
    if (!targetComps.length) return;
    db.exec("BEGIN IMMEDIATE");
    for (const c of targetComps) {
      for (const phase of [1, 2]) {
        const resultRows = db.prepare(
          "SELECT id, user_id FROM competition_phase_results WHERE competition_id = ? AND phase = ?"
        ).all(c.id, phase);
        for (const r of resultRows) {
          const s1 = db.prepare(
            "SELECT id, total_score, on_time_bonus, finished_at FROM competition_sessions WHERE competition_id = ? AND phase = ? AND user_id = ? AND attempt_number = 1 AND status IN ('completed', 'expired') ORDER BY id ASC LIMIT 1"
          ).get(c.id, phase, r.user_id);
          if (s1) {
            db.prepare(
              "UPDATE competition_phase_results SET best_session_id = ?, best_score = ?, attempts_used = 1, on_time_bonus = ?, updated_at = COALESCE(?, CURRENT_TIMESTAMP) WHERE id = ?"
            ).run(s1.id, s1.total_score || 0, s1.on_time_bonus || 0, s1.finished_at || null, r.id);
          } else {
            db.prepare("DELETE FROM competition_phase_results WHERE id = ?").run(r.id);
          }
        }
        db.prepare(
          "UPDATE competition_phase_results SET best_session_id = NULL WHERE best_session_id IN (SELECT id FROM competition_sessions WHERE competition_id = ? AND phase = ? AND attempt_number >= 2)"
        ).run(c.id, phase);
        db.prepare(
          "DELETE FROM competition_answers WHERE session_id IN (SELECT id FROM competition_sessions WHERE competition_id = ? AND phase = ? AND attempt_number >= 2)"
        ).run(c.id, phase);
        db.prepare(
          "DELETE FROM competition_sessions WHERE competition_id = ? AND phase = ? AND attempt_number >= 2"
        ).run(c.id, phase);
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch (_) { }
    console.error("[Arena Migration 2026-11-23 Single Attempt]", err.message);
  }
}
reconcileNov23WeekSingleAttempt();

function revokeNov23MidweekPhase12Rewards() {
  const migrationKey = "arena_nov23_revoke_midweek_p12_v1";
  try {
    if (db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(migrationKey)) return;
    const targetComps = db.prepare(
      "SELECT id, week_key FROM weekly_competitions WHERE start_date = '2026-11-23' AND status != 'concluded'"
    ).all();
    db.exec("BEGIN IMMEDIATE");
    for (const c of targetComps) {
      db.prepare("DELETE FROM competition_phase_rewards WHERE competition_id = ? AND phase IN (1, 2)").run(c.id);
      db.prepare(`
        DELETE FROM contribution_events
        WHERE event_type = 'arena_phase_reward'
          AND reference_type = 'competition'
          AND reference_id = ?
          AND (reason LIKE '%Chặng 1 Đấu trường%' OR reason LIKE '%Chặng 2 Đấu trường%')
      `).run(c.id);
      const weekPat1 = `%Chặng 1 Đấu trường (${c.week_key}%`;
      const weekPat2 = `%Chặng 2 Đấu trường (${c.week_key}%`;
      const doubleRows = db.prepare(`
        SELECT id, user_id, points, reference_id
        FROM contribution_events
        WHERE event_type = 'double_card_bonus'
          AND (reason LIKE ? OR reason LIKE ?)
      `).all(weekPat1, weekPat2);
      const restoreByCard = new Map();
      for (const dr of doubleRows) {
        const restorePts = Math.max(0, Number(dr.points) || 0);
        db.prepare("DELETE FROM contribution_events WHERE id = ?").run(dr.id);
        if (restorePts > 0) {
          const mapKey = `${dr.user_id}:${dr.reference_id || `ev_${dr.id}`}`;
          const prev = restoreByCard.get(mapKey);
          if (prev) {
            prev.points += restorePts;
          } else {
            restoreByCard.set(mapKey, { userId: dr.user_id, refId: dr.reference_id, points: restorePts });
          }
        }
      }
      for (const entry of restoreByCard.values()) {
        let restored = false;
        if (entry.refId) {
          const upd = db.prepare(`
            UPDATE user_inventory
            SET remaining_bonus = remaining_bonus + ?, activated_at = COALESCE(activated_at, CURRENT_TIMESTAMP)
            WHERE id = ? AND user_id = ? AND category = 'the_diem'
          `).run(entry.points, entry.refId, entry.userId);
          if (upd.changes > 0) restored = true;
        }
        if (!restored) {
          const lv = entry.points > 10 ? 3 : (entry.points > 5 ? 2 : 1);
          const rarity = lv === 3 ? "legendary" : (lv === 2 ? "epic" : "rare");
          db.prepare(`
            INSERT INTO user_inventory (user_id, item_key, category, rarity, level, quantity, remaining_bonus, activated_at)
            VALUES (?, ?, 'the_diem', ?, ?, 1, ?, CURRENT_TIMESTAMP)
          `).run(entry.userId, `double_pts_${lv}`, rarity, lv, entry.points);
        }
      }
    }
    db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, CURRENT_TIMESTAMP)").run(migrationKey);
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch (_) { }
    console.error("[Arena Migration 2026-11-23 Revoke Midweek P12]", err.message);
  }
}
revokeNov23MidweekPhase12Rewards();

function backfillSiteReviewRewards() {
  const migrationKey = "site_reviews_backfill_reward_v1";
  try {
    if (db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(migrationKey)) return;
    const pendingStudents = db.prepare(`
      SELECT DISTINCT r.user_id as userId
      FROM site_reviews r
      JOIN users u ON u.id = r.user_id
      WHERE u.role = 'student'
        AND NOT EXISTS (
          SELECT 1 FROM contribution_events c
          WHERE c.user_id = r.user_id AND c.event_type = 'review_platform'
        )
    `).all();
    db.exec("BEGIN IMMEDIATE");
    const insEvent = db.prepare(`
      INSERT INTO contribution_events (user_id, event_type, points, reference_type, reference_id, reason)
      VALUES (?, 'review_platform', 10, 'site_review', ?, 'Đóng góp đánh giá & phản hồi website')
    `);
    const insKv = db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, CURRENT_TIMESTAMP)");
    for (const s of pendingStudents) {
      insEvent.run(s.userId, s.userId);
      insKv.run(`site_review_rewarded_${s.userId}`);
    }
    const existingRewardUsers = db.prepare("SELECT DISTINCT user_id FROM contribution_events WHERE event_type = 'review_platform'").all();
    for (const r of existingRewardUsers) {
      insKv.run(`site_review_rewarded_${r.user_id}`);
    }
    insKv.run(migrationKey);
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch (_) { }
    console.error("[Migration Site Review Backfill]", err.message);
  }
}
if (!progress.enabled && db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='site_reviews'").get()) backfillSiteReviewRewards();

function bulkMaintenanceGift20261128() {
  const GUARD = "bulk_gift_maintenance_2026_1128";
  try {
    if (db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(GUARD)) return;
    const users = db.prepare(
      "SELECT id FROM users WHERE id != 89 ORDER BY id ASC"
    ).all();
    const ensureWallet = db.prepare(`
      INSERT OR IGNORE INTO user_chest_wallet (user_id, keys_count, pity_counter, total_opened)
      VALUES (?, 0, 0, 0)
    `);
    const addKeys = db.prepare(`
      UPDATE user_chest_wallet SET keys_count = keys_count + 3, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `);
    const insNotif = db.prepare(`
      INSERT INTO notifications (user_id, stream, category, title, content, link, actor_id, is_read, created_at)
      VALUES (?, 'activity', 'handbook',
        'Quà đền bù bảo trì từ RE:SEARCH',
        'Cảm ơn bạn đã kiên nhẫn chờ đợi trong thời gian RE:SEARCH bảo trì và cập nhật hệ thống. Một phần quà nhỏ đã được gửi đến bạn như lời cảm ơn vì đã luôn đồng hành. Chúc bạn có thêm nhiều trải nghiệm thú vị tại RE:SEARCH nhé! ❤️',
        '#handbook', 89, 0, CURRENT_TIMESTAMP)
    `);
    db.exec("BEGIN IMMEDIATE");
    let count = 0;
    for (const u of users) {
      ensureWallet.run(u.id);
      addKeys.run(u.id);
      insNotif.run(u.id);
      count++;
    }
    db.prepare("INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)").run(
      GUARD, new Date().toISOString()
    );
    db.exec("COMMIT");
    console.log(`[Maintenance Gift] Đã tặng 3 chìa khoá cho ${count} tài khoản.`);
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch (_) { }
    console.error("[Maintenance Gift] Lỗi:", err.message);
  }
}
if (!progress.enabled && db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='user_chest_wallet'").get()) bulkMaintenanceGift20261128();

try { db.exec("ALTER TABLE posts ADD COLUMN deleted_at TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE responses ADD COLUMN deleted_at TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE posts ADD COLUMN document_id INTEGER REFERENCES documents(id);"); } catch (e) { }
try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS post_documents (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (post_id, document_id)
    );
    CREATE INDEX IF NOT EXISTS idx_post_documents_post_id ON post_documents(post_id);
    CREATE INDEX IF NOT EXISTS idx_post_documents_doc_id ON post_documents(document_id);
    INSERT OR IGNORE INTO post_documents (post_id, document_id, sort_order)
    SELECT id, document_id, 0 FROM posts WHERE document_id IS NOT NULL;
  `);
} catch (e) { }

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      content TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_site_reviews_created_at ON site_reviews(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_site_reviews_rating ON site_reviews(rating DESC);
  `);
} catch (e) {
  console.error("[DB Schema site_reviews]", e);
}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS namecard_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(from_user_id, to_user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_namecard_likes_to_user ON namecard_likes(to_user_id);
    CREATE INDEX IF NOT EXISTS idx_namecard_likes_from_user ON namecard_likes(from_user_id);
  `);
} catch (e) {
  console.error("[DB Schema namecard_likes]", e);
}

try {
  if (!db.prepare("PRAGMA table_info(users)").all().some(col => col.name === "invite_code")) {
    db.exec("ALTER TABLE users ADD COLUMN invite_code TEXT;");
  }
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code) WHERE invite_code IS NOT NULL;

    CREATE TABLE IF NOT EXISTS user_follows (
      follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notify_posts INTEGER NOT NULL DEFAULT 1 CHECK(notify_posts IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (follower_id, followee_id)
    );
    CREATE INDEX IF NOT EXISTS idx_user_follows_followee ON user_follows(followee_id, notify_posts);

    CREATE TABLE IF NOT EXISTS user_referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inviter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invitee_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      milestone_slot INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_user_referrals_inviter ON user_referrals(inviter_id);

    CREATE TABLE IF NOT EXISTS partner_daily_coins (
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day_key TEXT NOT NULL,
      mail_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (sender_id, receiver_id, day_key)
    );
    CREATE INDEX IF NOT EXISTS idx_partner_daily_coins_receiver_day ON partner_daily_coins(receiver_id, day_key);
  `);
  if (!db.prepare("PRAGMA table_info(user_follows)").all().some(col => col.name === "nickname")) {
    db.exec("ALTER TABLE user_follows ADD COLUMN nickname TEXT NOT NULL DEFAULT ''");
  }
} catch (e) {
  console.error("[DB Schema partners]", e);
}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_arcade_records (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_key TEXT NOT NULL, size INTEGER NOT NULL, score INTEGER NOT NULL,
      PRIMARY KEY(user_id,game_key,size)
    );
    CREATE TABLE IF NOT EXISTS user_brain_game_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_key TEXT NOT NULL CHECK(game_key IN ('sudoku', 'tango', 'queens', 'lines')),
      day_key TEXT NOT NULL,
      is_daily INTEGER NOT NULL DEFAULT 1 CHECK(is_daily IN (0, 1)),
      solve_seconds INTEGER NOT NULL,
      hints_used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_brain_game_daily_unique
      ON user_brain_game_runs(user_id, game_key, day_key) WHERE is_daily = 1;
    CREATE INDEX IF NOT EXISTS idx_brain_game_user_game
      ON user_brain_game_runs(user_id, game_key, day_key);
  `);
} catch (e) {
  console.error("[DB Schema brain_games]", e);
}

const arcadeCore = require("./public/assets/games/arcade-core.js");
const gamesRealtime = require("./games_realtime.cjs");
gamesRealtime.initGamesTables(db);
const brainCore = require("./public/assets/games/brain-core.js");
const brainBoards = new Map();
const BRAIN_GAME_KEYS = ["sudoku", "tango", "queens", "lines"];
const BRAIN_GAME_LABELS = {
  sudoku: "Mini Sudoku - Con số độc nhất",
  tango: "Cân bằng xu",
  queens: "Sắp xếp linh thú",
  lines: "Con đường dẫn lối"
};
const BRAIN_DAILY_SINGLE_RP = 5;

function shiftIsoDayKey(ymd, deltaDays) {
  const [y, m, d] = String(ymd || "2026-12-28").split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function buildBrainGamesUserState(userId) {
  const todayKey = progress.day();
  const epochStartMs = Date.parse("2026-09-01T00:00:00Z");
  const todayMs = Date.parse(`${todayKey}T00:00:00Z`);
  const puzzleNumber = Math.max(1, Math.floor((todayMs - epochStartMs) / 86400000) + 1);

  const games = {};
  let dailySolvedCount = 0;

  for (const key of BRAIN_GAME_KEYS) {
    if (!userId) {
      games[key] = {
        plays: 0,
        winRate: 100,
        bestSeconds: null,
        currentStreak: 0,
        maxStreak: 0,
        solvedToday: false,
        todaySeconds: null,
        todayHints: 0
      };
      continue;
    }

    const agg = db.prepare(`
      SELECT COUNT(*) AS plays, MIN(solve_seconds) AS bestSeconds
      FROM user_brain_game_runs
      WHERE user_id = ? AND game_key = ?
    `).get(userId, key);

    const todayRow = db.prepare(`
      SELECT solve_seconds, hints_used
      FROM user_brain_game_runs
      WHERE user_id = ? AND game_key = ? AND day_key = ? AND is_daily = 1
    `).get(userId, key, todayKey);

    const dailyDays = db.prepare(`
      SELECT DISTINCT day_key
      FROM user_brain_game_runs
      WHERE user_id = ? AND game_key = ? AND is_daily = 1
      ORDER BY day_key ASC
    `).all(userId, key).map(r => r.day_key);

    let maxStreak = 0;
    let run = 0;
    let prevDay = null;
    for (const dk of dailyDays) {
      if (prevDay && shiftIsoDayKey(prevDay, 1) === dk) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > maxStreak) maxStreak = run;
      prevDay = dk;
    }

    const daySet = new Set(dailyDays);
    let currentStreak = 0;
    const yesterdayKey = shiftIsoDayKey(todayKey, -1);
    let cursor = daySet.has(todayKey) ? todayKey : (daySet.has(yesterdayKey) ? yesterdayKey : null);
    while (cursor && daySet.has(cursor)) {
      currentStreak += 1;
      cursor = shiftIsoDayKey(cursor, -1);
    }

    const solvedToday = Boolean(todayRow);
    if (solvedToday) dailySolvedCount += 1;

    games[key] = {
      plays: Number(agg?.plays || 0),
      winRate: 100,
      bestSeconds: agg?.bestSeconds != null ? Number(agg.bestSeconds) : null,
      currentStreak,
      maxStreak,
      solvedToday,
      todaySeconds: todayRow ? Number(todayRow.solve_seconds) : null,
      todayHints: todayRow ? Number(todayRow.hints_used || 0) : 0
    };
  }

  const arcade = {
    merge: { bestScore: 0, bestSize: 4, bySize: {} },
    blocks: { bestScore: 0, bestSize: 8, bySize: {} }
  };
  if (userId) {
    const arcRows = db.prepare(
      "SELECT game_key, size, score FROM user_arcade_records WHERE user_id = ? ORDER BY score DESC, size DESC"
    ).all(userId);
    for (const r of arcRows) {
      const bucket = arcade[r.game_key];
      if (!bucket) continue;
      const sc = Number(r.score || 0);
      const sz = Number(r.size || 0);
      bucket.bySize[sz] = sc;
      if (sc > bucket.bestScore) {
        bucket.bestScore = sc;
        bucket.bestSize = sz;
      }
    }
  }

  return {
    todayKey,
    puzzleNumber,
    dailySolvedCount,
    dailyTotalCount: BRAIN_GAME_KEYS.length,
    singleRewardRp: BRAIN_DAILY_SINGLE_RP,
    games,
    arcade
  };
}

const PARTNER_INVITE_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PARTNER_DAILY_COIN_AMOUNT = 5;
const PARTNER_INVITE_MILESTONES = [
  { slot: 1, label: "200 RP vàng", shortLabel: "200 RP", rewardKind: "rp", rpAmount: 200, quantity: 200, iconType: "rp" },
  { slot: 2, label: "5 Chìa khoá", shortLabel: "x5 Khoá", rewardKind: "keys", itemKey: "keys", quantity: 5, iconType: "keys" },
  { slot: 3, label: "4 Vé hộp thường", shortLabel: "x4 Vé thường", rewardKind: "item", itemKey: "blind_ticket", quantity: 4, iconType: "blind_ticket" },
  { slot: 4, label: "10 Chìa khoá", shortLabel: "x10 Khoá", rewardKind: "keys", itemKey: "keys", quantity: 10, iconType: "keys" },
  { slot: 5, label: "5 Vé hộp độc bản", shortLabel: "x5 Vé độc bản", rewardKind: "item", itemKey: "limited_ticket", quantity: 5, iconType: "limited_ticket" },
];

function ensureUserInviteCode(userId) {
  if (!userId) return "";
  const existing = db.prepare("SELECT invite_code FROM users WHERE id = ?").get(userId);
  if (!existing) return "";
  if (existing.invite_code) return existing.invite_code;
  for (let attempt = 0; attempt < 16; attempt++) {
    let suffix = "";
    const bytes = crypto.randomBytes(5);
    for (let i = 0; i < 5; i++) {
      suffix += PARTNER_INVITE_CHARSET[bytes[i] % PARTNER_INVITE_CHARSET.length];
    }
    const candidate = `RS${suffix}`;
    try {
      const res = db.prepare("UPDATE users SET invite_code = ? WHERE id = ? AND invite_code IS NULL").run(candidate, userId);
      if (res.changes > 0) return candidate;
      const recheck = db.prepare("SELECT invite_code FROM users WHERE id = ?").get(userId);
      if (recheck && recheck.invite_code) return recheck.invite_code;
    } catch (_) { }
  }
  return `RS${String(userId).padStart(5, "0")}`;
}

function resolvePartnerTargetUser(rawQuery) {
  if (rawQuery == null) return null;
  const cleaned = String(rawQuery).trim();
  if (!cleaned) return null;
  const upper = cleaned.toUpperCase().replace(/^[@#]+/, "").replace(/^ID\s+/i, "").trim();
  let row = null;
  if (/^\d+$/.test(upper)) {
    row = db.prepare("SELECT * FROM users WHERE id = ?").get(Number(upper));
  } else {
    row = db.prepare("SELECT * FROM users WHERE upper(invite_code) = ?").get(upper);
    if (!row && /^RS0*\d+$/.test(upper)) {
      const numId = Number(upper.slice(2));
      if (numId > 0) row = db.prepare("SELECT * FROM users WHERE id = ?").get(numId);
    }
  }
  if (!row) return null;
  if (row.display_name === "Vô danh" || (row.email && row.email.startsWith("deleted_"))) return null;
  return row;
}

function applyPartnerInviteCode(inviteeId, rawCode) {
  const invitee = db.prepare("SELECT id, display_name, created_at FROM users WHERE id = ?").get(inviteeId);
  if (!invitee) throw new Error("Không tìm thấy tài khoản.");
  const inviter = resolvePartnerTargetUser(rawCode);
  if (!inviter || inviter.invite_code !== String(rawCode).trim().toUpperCase()) throw new Error("Mã mời cộng sự không tồn tại.");
  if (inviter.id === invitee.id) throw new Error("Bạn không thể tự nhập mã mời của chính mình.");

  const alreadyBound = db.prepare("SELECT inviter_id FROM user_referrals WHERE invitee_id = ?").get(invitee.id);
  if (alreadyBound) throw new Error("Tài khoản của bạn đã liên kết lời mời cộng sự trước đó.");

  const circular = db.prepare("SELECT 1 FROM user_referrals WHERE inviter_id = ? AND invitee_id = ?").get(invitee.id, inviter.id);
  if (circular) throw new Error("Không thể nhập mã mời chéo giữa hai tài khoản.");

  if (invitee.created_at) {
    const createdStr = invitee.created_at.endsWith("Z") ? invitee.created_at : invitee.created_at.replace(" ", "T") + "Z";
    const createdMs = Date.parse(createdStr);
    if (Number.isFinite(createdMs) && Date.now() - createdMs > 7 * 24 * 60 * 60 * 1000) {
      throw new Error("Mã mời cộng sự mới chỉ áp dụng cho tài khoản đăng ký trong vòng 7 ngày.");
    }
  }

  let grantedMilestone = null;
  db.exec("BEGIN IMMEDIATE");
  try {
    const currentCount = db.prepare("SELECT COUNT(*) AS count FROM user_referrals WHERE inviter_id = ?").get(inviter.id)?.count || 0;
    const slot = currentCount < 5 ? (currentCount + 1) : null;
    db.prepare("INSERT INTO user_referrals (inviter_id, invitee_id, milestone_slot) VALUES (?, ?, ?)").run(inviter.id, invitee.id, slot);

    // Tự động theo dõi hai chiều để trở thành Cộng sự ngay lập tức
    db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, followee_id, notify_posts) VALUES (?, ?, 1)").run(inviter.id, invitee.id);
    db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, followee_id, notify_posts) VALUES (?, ?, 1)").run(invitee.id, inviter.id);

    // Thưởng chào mừng cộng sự mới
    handbook.createHandbookGiftClaim(db, {
      targetUserId: invitee.id,
      actorId: inviter.id,
      rewardKind: "rp",
      rpAmount: 100,
      mailTitle: "Quà chào mừng cộng sự mới",
      mailBody: `Chào mừng bạn kết nối cộng sự cùng ${inviter.display_name}. Nhận 100 RP vàng khởi đầu tại đây.`,
      mailSource: "invite_welcome"
    });

    if (slot) {
      const m = PARTNER_INVITE_MILESTONES.find(x => x.slot === slot);
      if (m) {
        grantedMilestone = m;
        handbook.createHandbookGiftClaim(db, {
          targetUserId: inviter.id,
          actorId: invitee.id,
          rewardKind: m.rewardKind,
          itemKey: m.itemKey || null,
          quantity: m.quantity || 1,
          rpAmount: m.rpAmount || 0,
          mailTitle: `Thưởng mời cộng sự mốc ${slot}/5`,
          mailBody: `${invitee.display_name} đã tham gia qua lời mời của bạn. Phần thưởng mốc ${slot}/5 đã sẵn sàng.`,
          mailSource: "invite_reward"
        });
      }
    }
    db.exec("COMMIT");
  } catch (err) {
    try { db.exec("ROLLBACK"); } catch (_) { }
    throw err;
  }

  createNotification(
    inviter.id,
    "activity",
    "community",
    "Cộng sự mới từ lời mời",
    `${invitee.display_name} đã chấp nhận lời mời và trở thành cộng sự của bạn.`,
    `#namecard/${invitee.id}`,
    invitee.id
  );

  return {
    inviter: { id: inviter.id, displayName: inviter.display_name },
    grantedMilestone
  };
}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS christmas_tree_ornaments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slot_kind TEXT NOT NULL CHECK (slot_kind IN ('polaroid', 'card', 'gift', 'accessory')),
      item_style TEXT NOT NULL,
      item_finish TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      photo_data TEXT NOT NULL DEFAULT '',
      photo_full_data TEXT NOT NULL DEFAULT '',
      card_name TEXT NOT NULL DEFAULT '',
      card_year TEXT NOT NULL DEFAULT '2026',
      frame_color TEXT NOT NULL DEFAULT '#FFFAF0',
      accent_color TEXT NOT NULL DEFAULT '#FFD700',
      pos_u REAL NOT NULL,
      pos_angle REAL NOT NULL,
      is_sealed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, slot_kind)
    );
    CREATE INDEX IF NOT EXISTS idx_christmas_tree_created ON christmas_tree_ornaments(created_at DESC);
  `);
  const schemaRow = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'christmas_tree_ornaments'").get();
  const tableSql = (schemaRow && schemaRow.sql) || "";
  if (tableSql && (!tableSql.includes("'card'") || !tableSql.includes("'gift'"))) {
    const oldCols = db.prepare("PRAGMA table_info(christmas_tree_ornaments)").all().map((c) => c.name);
    const hasSealed = oldCols.includes("is_sealed");
    const hasFinish = oldCols.includes("item_finish");
    const hasCardName = oldCols.includes("card_name");
    const hasCardYear = oldCols.includes("card_year");
    db.exec("PRAGMA foreign_keys = OFF;");
    try {
      db.exec(`
        BEGIN;
        DROP TABLE IF EXISTS christmas_tree_ornaments_v2;
        CREATE TABLE christmas_tree_ornaments_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          slot_kind TEXT NOT NULL CHECK (slot_kind IN ('polaroid', 'card', 'gift', 'accessory')),
          item_style TEXT NOT NULL,
          item_finish TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL DEFAULT '',
          photo_data TEXT NOT NULL DEFAULT '',
          card_name TEXT NOT NULL DEFAULT '',
          card_year TEXT NOT NULL DEFAULT '2026',
          frame_color TEXT NOT NULL DEFAULT '#FFFAF0',
          accent_color TEXT NOT NULL DEFAULT '#FFD700',
          pos_u REAL NOT NULL,
          pos_angle REAL NOT NULL,
          is_sealed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id, slot_kind)
        );
        INSERT OR IGNORE INTO christmas_tree_ornaments_v2 (
          id, user_id, slot_kind, item_style, item_finish, message, photo_data, card_name, card_year,
          frame_color, accent_color, pos_u, pos_angle, is_sealed, created_at, updated_at
        )
        SELECT
          id,
          user_id,
          CASE
            WHEN slot_kind = 'accessory' AND item_style LIKE 'gift_%' THEN 'gift'
            ELSE slot_kind
          END AS slot_kind,
          item_style,
          ${hasFinish ? "item_finish" : "''"} AS item_finish,
          message,
          photo_data,
          ${hasCardName ? "card_name" : "''"} AS card_name,
          ${hasCardYear ? "card_year" : "'2026'"} AS card_year,
          frame_color,
          accent_color,
          pos_u,
          pos_angle,
          ${hasSealed ? "is_sealed" : "0"} AS is_sealed,
          created_at,
          updated_at
        FROM christmas_tree_ornaments;
        DROP TABLE christmas_tree_ornaments;
        ALTER TABLE christmas_tree_ornaments_v2 RENAME TO christmas_tree_ornaments;
        CREATE INDEX IF NOT EXISTS idx_christmas_tree_created ON christmas_tree_ornaments(created_at DESC);
        COMMIT;
      `);
    } catch (err) {
      try { db.exec("ROLLBACK;"); } catch { }
      throw err;
    } finally {
      try { db.exec("PRAGMA foreign_keys = ON;"); } catch { }
    }
  }
  const treeCols = db.prepare("PRAGMA table_info(christmas_tree_ornaments)").all();
  if (!treeCols.some((c) => c.name === "is_sealed")) {
    db.exec("ALTER TABLE christmas_tree_ornaments ADD COLUMN is_sealed INTEGER NOT NULL DEFAULT 0");
  }
  if (!treeCols.some((c) => c.name === "item_finish")) {
    db.exec("ALTER TABLE christmas_tree_ornaments ADD COLUMN item_finish TEXT NOT NULL DEFAULT ''");
  }
  if (!treeCols.some((c) => c.name === "card_name")) {
    db.exec("ALTER TABLE christmas_tree_ornaments ADD COLUMN card_name TEXT NOT NULL DEFAULT ''");
  }
  if (!treeCols.some((c) => c.name === "card_year")) {
    db.exec("ALTER TABLE christmas_tree_ornaments ADD COLUMN card_year TEXT NOT NULL DEFAULT ''");
  }
  if (!treeCols.some((c) => c.name === "photo_full_data")) {
    db.exec("ALTER TABLE christmas_tree_ornaments ADD COLUMN photo_full_data TEXT NOT NULL DEFAULT ''");
  }
  const streakShieldCols = db.prepare("PRAGMA table_info(user_streak_shields)").all();
  if (!streakShieldCols.some((c) => c.name === "custom_streak")) {
    db.exec("ALTER TABLE user_streak_shields ADD COLUMN custom_streak INTEGER DEFAULT NULL");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS christmas_tree_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ornament_id INTEGER NOT NULL REFERENCES christmas_tree_ornaments(id) ON DELETE CASCADE,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      liked_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(ornament_id, from_user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_christmas_tree_likes_ornament ON christmas_tree_likes(ornament_id);
    CREATE INDEX IF NOT EXISTS idx_christmas_tree_likes_daily ON christmas_tree_likes(from_user_id, liked_date);
  `);
} catch (e) {
  console.error("[DB Schema christmas_tree_ornaments]", e);
}

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      stream TEXT NOT NULL DEFAULT 'activity' CHECK(stream IN ('activity', 'announcement')),
      category TEXT NOT NULL DEFAULT 'post' CHECK(category IN ('post', 'response', 'document', 'saved', 'study', 'arena', 'announcement', 'community', 'handbook')),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '',
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user_stream ON notifications(user_id, stream, created_at);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
  `);

  try {
    const testInsert = db.prepare("INSERT INTO notifications (user_id, stream, category, title, content) VALUES (1, 'activity', 'handbook', '__test__', '__test__')");
    testInsert.run();
    db.prepare("DELETE FROM notifications WHERE title = '__test__'").run();
  } catch (e) {
    if (e && e.message && e.message.includes("CHECK constraint failed")) {
      db.exec(`
        CREATE TABLE notifications_migrated (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          stream TEXT NOT NULL DEFAULT 'activity' CHECK(stream IN ('activity', 'announcement')),
          category TEXT NOT NULL DEFAULT 'post' CHECK(category IN ('post', 'response', 'document', 'saved', 'study', 'arena', 'announcement', 'community', 'handbook')),
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          link TEXT NOT NULL DEFAULT '',
          actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
          is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO notifications_migrated SELECT * FROM notifications;
        DROP TABLE notifications;
        ALTER TABLE notifications_migrated RENAME TO notifications;
        CREATE INDEX IF NOT EXISTS idx_notifications_user_stream ON notifications(user_id, stream, created_at);
        CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
      `);
      console.log("[DB Migration] Successfully migrated notifications table to support 'community' category.");
    }
  }
} catch (e) {
  console.error("[DB Schema notifications]", e);
}

function createNotification(userId, stream, category, title, content, link = "", actorId = null) {
  try {
    if (!userId) return;
    if (category === "study" || category === "arena") {
      const existing = db.prepare(`
        SELECT id FROM notifications 
        WHERE user_id = ? AND category = ? AND title = ? AND date(created_at) = date('now')
        LIMIT 1
      `).get(userId, category, title);
      if (existing) return;
    }
    if (actorId && link) {
      const recentDup = db.prepare(`
        SELECT id FROM notifications
        WHERE user_id = ? AND actor_id = ? AND category = ? AND link = ?
          AND created_at >= datetime('now', '-60 seconds')
        LIMIT 1
      `).get(userId, actorId, category, link);
      if (recentDup) return;
    }

    db.prepare(`
      INSERT INTO notifications (user_id, stream, category, title, content, link, actor_id, is_read)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).run(userId, stream, category, title, content, link, actorId);
  } catch (err) {
    console.error("[createNotification]", err.message);
  }
}

function broadcastNotification(title, content, link = "", actorId = null) {
  try {
    const allUsers = db.prepare("SELECT id FROM users").all();
    const insertStmt = db.prepare(`
      INSERT INTO notifications (user_id, stream, category, title, content, link, actor_id, is_read)
      VALUES (?, 'announcement', 'announcement', ?, ?, ?, ?, 0)
    `);
    db.exec("BEGIN TRANSACTION;");
    for (const u of allUsers) {
      insertStmt.run(u.id, title, content, link, actorId);
    }
    db.exec("COMMIT;");
  } catch (err) {
    try { db.exec("ROLLBACK;"); } catch (e) { }
    console.error("[broadcastNotification]", err.message);
  }
}

try {
  const notifCount = db.prepare("SELECT count(*) as count FROM notifications").get()?.count || 0;
  if (notifCount === 0) {
    const adminUser = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    const adminId = adminUser ? adminUser.id : null;
    broadcastNotification(
      "Mùa lễ hội Giáng sinh 2026 trên RE:SEARCH",
      "Chào mừng Mùa lễ hội Giáng sinh! Giao diện cây thông Noel và hiệu ứng lễ hội đã chính thức mở. Hãy trang trí cây thông của bạn nhé!",
      "#home",
      adminId
    );
    broadcastNotification(
      "Hệ thống Thông báo thời gian thực",
      "RE:SEARCH chính thức ra mắt trung tâm thông báo thời gian thực. Theo dõi phản hồi, tài liệu và các cập nhật quan trọng ngay lập tức.",
      "#home",
      adminId
    );
    broadcastNotification(
      "Đấu trường học thuật Arena Tuần mới",
      "Đấu trường Arena Tuần mới đã mở cổng. Hãy tham gia thử sức và ghi danh trên bảng vàng!",
      "#arena",
      adminId
    );
  }
} catch (e) {
  console.error("[Notif Initial Seed]", e.message);
}



function cleanupExpiredTrash() {
  try {
    const expiredPosts = db.prepare("SELECT id FROM posts WHERE status = 'deleted' AND deleted_at IS NOT NULL AND datetime(deleted_at) < datetime('now', '-7 days')").all();
    if (expiredPosts.length > 0) {
      const expiredPostIds = expiredPosts.map(p => p.id);
      const placeholders = expiredPostIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM responses WHERE post_id IN (${placeholders})`).run(...expiredPostIds);
      db.prepare(`DELETE FROM saved_posts WHERE post_id IN (${placeholders})`).run(...expiredPostIds);
      db.prepare(`DELETE FROM votes WHERE target_type='post' AND target_id IN (${placeholders})`).run(...expiredPostIds);
      const deletedPosts = db.prepare(`DELETE FROM posts WHERE id IN (${placeholders})`).run(...expiredPostIds);
      console.log(`[Trash Cleanup] Đã xóa vĩnh viễn ${deletedPosts.changes} bài đăng quá hạn 7 ngày.`);
    }

    const deletedResponses = db.prepare("DELETE FROM responses WHERE status = 'deleted' AND deleted_at IS NOT NULL AND datetime(deleted_at) < datetime('now', '-7 days')").run();
    if (deletedResponses.changes > 0) {
      console.log(`[Trash Cleanup] Đã xóa vĩnh viễn ${deletedResponses.changes} phản hồi quá hạn 7 ngày.`);
    }
  } catch (e) {
    console.error("[Trash Cleanup Error]", e);
  }
}

try {
  const p2SessionsToHeal = db.prepare(`
    SELECT id, user_id, competition_id, phase, total_score 
    FROM competition_sessions 
    WHERE competition_id = 5 AND phase = 2 AND on_time_bonus = 0 AND date(created_at) = '2026-10-22'
  `).all();
  for (const s of p2SessionsToHeal) {
    db.prepare(`
      UPDATE competition_sessions 
      SET is_on_time = 1, on_time_bonus = 50, total_score = total_score + 50 
      WHERE id = ?
    `).run(s.id);
    db.prepare(`
      UPDATE competition_phase_results
      SET on_time_bonus = 50, best_score = best_score + 50 
      WHERE user_id = ? AND competition_id = ? AND phase = 2 AND on_time_bonus = 0
    `).run(s.user_id, s.competition_id);
    console.log(`[Auto-heal] Đã tự động cộng 50 sao đúng hạn Chặng 2 cho session ${s.id}, user ${s.user_id}`);
  }
} catch (e) {
  console.error("[Auto-heal Error]", e);
}

try {
  db.exec("ALTER TABLE weekly_competitions ADD COLUMN is_paused INTEGER NOT NULL DEFAULT 0;");
} catch (e) {
}

try { db.exec("ALTER TABLE weekly_competitions ADD COLUMN free_week_number INTEGER NOT NULL DEFAULT 1;"); } catch (e) { }
try { db.exec("ALTER TABLE weekly_competitions ADD COLUMN free_is_paused INTEGER NOT NULL DEFAULT 0;"); } catch (e) { }
try { db.exec("ALTER TABLE weekly_competitions ADD COLUMN free_topic_name TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE weekly_competitions ADD COLUMN free_phase1_topic TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE weekly_competitions ADD COLUMN free_phase2_topic TEXT;"); } catch (e) { }
try { db.exec("ALTER TABLE weekly_competitions ADD COLUMN free_phase3_topic TEXT;"); } catch (e) { }

try {
  const qTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='competition_questions'").get()?.sql || "";
  if (qTableSql && (!qTableSql.includes("track") || !qTableSql.includes("'D'") || !qTableSql.includes("option_d") || !qTableSql.includes("hint"))) {
    const qCols = new Set(db.prepare("PRAGMA table_info(competition_questions)").all().map((c) => c.name));
    const selOptD = qCols.has("option_d") ? "option_d" : "NULL";
    const selHint = qCols.has("hint") ? "hint" : "NULL";
    const selTrack = qCols.has("track") ? "track" : "'main'";
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec("BEGIN;");
    try {
      db.exec(`
        CREATE TABLE competition_questions_v3 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          competition_id INTEGER NOT NULL REFERENCES weekly_competitions(id) ON DELETE CASCADE,
          phase INTEGER NOT NULL CHECK(phase IN (1, 2, 3)),
          question_index INTEGER NOT NULL CHECK(question_index BETWEEN 1 AND 10),
          question_text TEXT NOT NULL,
          option_a TEXT NOT NULL,
          option_b TEXT NOT NULL,
          option_c TEXT NOT NULL,
          option_d TEXT,
          correct_option TEXT NOT NULL CHECK(correct_option IN ('A','B','C','D')),
          explanation TEXT,
          hint TEXT,
          track TEXT NOT NULL DEFAULT 'main' CHECK(track IN ('main','free')),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(competition_id, phase, question_index, track)
        );
        INSERT INTO competition_questions_v3 (
          id, competition_id, phase, question_index, question_text,
          option_a, option_b, option_c, option_d, correct_option, explanation, hint, track, created_at
        )
        SELECT
          id, competition_id, phase, question_index, question_text,
          option_a, option_b, option_c, ${selOptD}, correct_option, explanation, ${selHint}, ${selTrack}, created_at
        FROM competition_questions;
        DROP TABLE competition_questions;
        ALTER TABLE competition_questions_v3 RENAME TO competition_questions;
      `);
      db.exec("COMMIT;");
      console.log("[Migration] Đã nâng cấp bảng competition_questions hỗ trợ 4 đáp án (A/B/C/D), hint và track");
    } catch (innerErr) {
      db.exec("ROLLBACK;");
      throw innerErr;
    } finally {
      db.exec("PRAGMA foreign_keys = ON;");
    }
  }
} catch (e) {
  console.error("[Migration error competition_questions]", e);
}

try {
  const usersTableSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get()?.sql || "";
  const needsUsersMigration = !usersTableSql.includes("'member'") || !usersTableSql.includes("last_active_at");
  if (needsUsersMigration) {
    db.exec("PRAGMA foreign_keys = OFF;");
    db.exec(`
      CREATE TABLE users_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student','lecturer','admin','ta','member')),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        student_id TEXT,
        real_name TEXT,
        class_name TEXT,
        avatar TEXT,
        avatar_changed INTEGER NOT NULL DEFAULT 0,
        locked_until TEXT,
        bio TEXT,
        cover_image TEXT,
        custom_cover_last_changed INTEGER NOT NULL DEFAULT 0,
        custom_cover_cooldown_days INTEGER NOT NULL DEFAULT 0,
        custom_study_bg_last_changed INTEGER NOT NULL DEFAULT 0,
        custom_study_bg_cooldown_days INTEGER NOT NULL DEFAULT 0,
        namecard_frame TEXT DEFAULT 'default',
        avatar_frame TEXT DEFAULT 'default',
        namecard_theme TEXT DEFAULT 'default',
        avatar_last_changed INTEGER,
        email_changed INTEGER NOT NULL DEFAULT 0,
        last_active_at INTEGER,
        inactivity_confirmed_at INTEGER
      );
    `);

    db.exec(`
      INSERT INTO users_v2 (
        id, email, password_hash, display_name, role, created_at, updated_at,
        student_id, real_name, class_name, avatar, avatar_changed, locked_until,
        bio, cover_image, namecard_frame, avatar_frame, namecard_theme, avatar_last_changed, email_changed,
        custom_cover_last_changed, custom_cover_cooldown_days,
        custom_study_bg_last_changed, custom_study_bg_cooldown_days
      )
      SELECT 
        id, email, password_hash, display_name, role, created_at, updated_at,
        student_id, real_name, class_name, avatar, avatar_changed, locked_until,
        bio, cover_image, namecard_frame, 'default', namecard_theme, avatar_last_changed, email_changed,
        custom_cover_last_changed, custom_cover_cooldown_days,
        custom_study_bg_last_changed, custom_study_bg_cooldown_days
      FROM users;
    `);

    db.exec(`
      DROP TABLE users;
      ALTER TABLE users_v2 RENAME TO users;
    `);
    db.exec("PRAGMA foreign_keys = ON;");
    console.log("[Migration] users table successfully updated to support 'member' role and inactivity tracking.");
  }
  if (!db.prepare("PRAGMA table_info(users)").all().some(column => column.name === "namecard_layout")) {
    db.exec("ALTER TABLE users ADD COLUMN namecard_layout TEXT");
  }
  if (!db.prepare("PRAGMA table_info(users)").all().some(column => column.name === "invite_code")) {
    db.exec("ALTER TABLE users ADD COLUMN invite_code TEXT");
  }
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code) WHERE invite_code IS NOT NULL");

  handbook.initHandbookTables(db);
  if (progress.enabled) progress.init(db);

  try {
    const recoveryKey = "streak_shield_recovery_2026_12_02";
    const alreadyRecovered = db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(recoveryKey);
    if (!alreadyRecovered) {
      const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
      const [ty, tm, td] = todayVN.split("-").map(Number);
      const yDate = new Date(Date.UTC(ty, tm - 1, td));
      yDate.setUTCDate(yDate.getUTCDate() - 1);
      const yesterdayVN = yDate.toISOString().slice(0, 10);

      const addDaysYMD = (ymd, delta) => {
        const [y, m, d] = ymd.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + delta));
        return dt.toISOString().slice(0, 10);
      };

      db.exec("BEGIN IMMEDIATE");
      try {
        const users = db.prepare("SELECT id, role FROM users").all();
        const insertRestore = db.prepare("INSERT OR IGNORE INTO streak_restores (user_id, restored_date) VALUES (?, ?)");
        let restoredStreaksCount = 0;
        let restoredShieldsUsers = 0;

        for (const u of users) {
          if (u.id === 89 || u.role === "admin" || u.role === "ta") continue;

          const acts = db.prepare("SELECT activity_date FROM activity_days WHERE user_id = ?").all(u.id).map(r => r.activity_date);
          const ress = db.prepare("SELECT restored_date FROM streak_restores WHERE user_id = ?").all(u.id).map(r => r.restored_date);
          const actSet = new Set(acts);
          const resSet = new Set(ress);
          const combinedSet = new Set([...acts, ...ress]);

          let anchorDate = null;
          let maxRunFrom28 = 0;
          let probe = "2026-11-28";
          while (probe <= yesterdayVN) {
            if (combinedSet.has(probe)) {
              let runLen = 0;
              let back = probe;
              while (combinedSet.has(back)) {
                if (actSet.has(back)) runLen++;
                back = addDaysYMD(back, -1);
              }
              if (runLen >= 7 && runLen >= maxRunFrom28) {
                maxRunFrom28 = runLen;
                anchorDate = probe;
              }
            }
            probe = addDaysYMD(probe, 1);
          }

          if (anchorDate && anchorDate < yesterdayVN) {
            let gapDays = [];
            let cur = addDaysYMD(anchorDate, 1);
            while (cur <= yesterdayVN) {
              if (!combinedSet.has(cur)) {
                gapDays.push(cur);
              }
              cur = addDaysYMD(cur, 1);
            }
            if (gapDays.length > 0) {
              for (const gd of gapDays) {
                insertRestore.run(u.id, gd);
              }
              restoredStreaksCount++;
            }
          }

          const shieldRow = db.prepare("SELECT shields, shields_migrated FROM user_streak_shields WHERE user_id = ?").get(u.id);
          if (shieldRow && shieldRow.shields_migrated) {
            const currentInv = handbook.getInventoryShieldsCount(db, u.id);
            const lastLog = db.prepare("SELECT balance_after FROM streak_shield_logs WHERE user_id = ? ORDER BY id DESC LIMIT 1").get(u.id);
            const expectedFromLog = lastLog ? Number(lastLog.balance_after) || 0 : 0;
            const maxCap = handbook.getMaxShieldsForStreak(maxRunFrom28);
            const targetShields = Math.min(maxCap, expectedFromLog);
            if (targetShields > currentInv) {
              const missing = targetShields - currentInv;
              const after = handbook.grantShieldWithCapacity(db, u.id, "shield_normal", 1, 7, "common", maxCap, missing, "Khôi phục khiên sau lỗi hết hạn hệ thống");
              if (!progress.enabled) logShieldTransaction(u.id, "add", missing, after, "Khôi phục khiên sau lỗi hết hạn hệ thống (hạn 7 ngày)");
              restoredShieldsUsers++;
            }
          }
        }

        db.prepare("INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)").run(
          recoveryKey,
          JSON.stringify({ at: new Date().toISOString(), restoredStreaksCount, restoredShieldsUsers })
        );
        db.exec("COMMIT");
        console.log(`[Recovery] streak_shield_recovery_2026_12_02: restoredStreaks=${restoredStreaksCount}, restoredShieldsUsers=${restoredShieldsUsers}`);
      } catch (innerErr) {
        try { db.exec("ROLLBACK"); } catch (_) { }
        throw innerErr;
      }
    }
  } catch (e) { console.error("[Migration streak_shield_recovery_2026_12_02]", e); }

  try {
    const compKey = "shield_compensation_mail_2026_12_02";
    const alreadySent = db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(compKey);
    if (!alreadySent) {
      const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
      const actorId = adminRow ? adminRow.id : null;
      const allUsers = db.prepare("SELECT id FROM users").all();
      const mailTitle = "Thư đền bù từ RE:SEARCH";
      const mailContent = "Hệ thống khiên giữ chuỗi vừa qua đã gặp sự cố và hiện đã được khắc phục. Dưới đây là phần quà nhỏ, cảm ơn bạn đã đồng hành cùng RE:SEARCH.";

      db.exec("BEGIN IMMEDIATE");
      try {
        for (const u of allUsers) {
          handbook.createHandbookGiftClaim(db, {
            targetUserId: u.id,
            actorId,
            rewardKind: "keys",
            itemKey: "keys",
            level: 1,
            quantity: 6,
            mailTitle,
            mailBody: mailContent,
            mailSource: "admin"
          });
        }
        db.prepare("INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)").run(
          compKey,
          JSON.stringify({ at: new Date().toISOString(), totalUsers: allUsers.length })
        );
        db.exec("COMMIT");
        console.log(`[Compensation] shield_compensation_mail_2026_12_02: sent 6 keys to ${allUsers.length} users`);
      } catch (innerErr) {
        try { db.exec("ROLLBACK"); } catch (_) { }
        throw innerErr;
      }
    }
  } catch (e) { console.error("[Migration shield_compensation_mail_2026_12_02]", e); }

  try {
    const maintCompKey = "maintenance_compensation_mail_2026_12_21";
    const alreadySentMaint = db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(maintCompKey);
    if (!alreadySentMaint) {
      const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1").get();
      const actorId = adminRow ? adminRow.id : null;
      const allUsers = db.prepare("SELECT id FROM users").all();
      const mailBody = "RE:SEARCH cảm ơn bạn đã kiên nhẫn chờ đợi trong thời gian bảo trì nâng cấp phiên bản 5.4.0. Hãy nhận quà đền bù bên dưới!";
      const giftSpecs = [
        { rewardKind: "item", itemKey: "double_xp_2", level: 2, quantity: 1, title: "Quà đền bù bảo trì · 1 Thẻ x2 XP (Cấp II)" },
        { rewardKind: "item", itemKey: "double_rp_2", level: 2, quantity: 1, title: "Quà đền bù bảo trì · 1 Thẻ x2 RP (Cấp II)" },
        { rewardKind: "keys", itemKey: "keys", level: 1, quantity: 6, title: "Quà đền bù bảo trì · 6 Chìa khóa Rương" },
      ];

      db.exec("BEGIN IMMEDIATE");
      try {
        for (const u of allUsers) {
          for (const g of giftSpecs) {
            handbook.createHandbookGiftClaim(db, {
              targetUserId: u.id,
              actorId,
              rewardKind: g.rewardKind,
              itemKey: g.itemKey,
              level: g.level,
              quantity: g.quantity,
              mailTitle: g.title,
              mailBody,
              mailSource: "admin"
            });
          }
        }
        db.prepare("INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)").run(
          maintCompKey,
          JSON.stringify({ at: new Date().toISOString(), totalUsers: allUsers.length })
        );
        db.exec("COMMIT");
        console.log(`[Compensation] ${maintCompKey}: sent 1 double_xp_2, 1 double_rp_2, 6 keys to ${allUsers.length} users`);
      } catch (innerErr) {
        try { db.exec("ROLLBACK"); } catch (_) { }
        throw innerErr;
      }
    }
  } catch (e) { console.error("[Migration maintenance_compensation_mail_2026_12_21]", e); }

  try {
    const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    if (todayVN <= "2026-12-24") {
      const decoratedUsers = db.prepare("SELECT DISTINCT user_id FROM christmas_tree_ornaments WHERE created_at <= '2026-12-24 23:59:59'").all();
      const markClaimed = db.prepare("INSERT OR IGNORE INTO special_quest_events(user_id,event_key,reference_key) VALUES(?,?,?)");
      const ensureWallet = db.prepare("INSERT OR IGNORE INTO user_chest_wallet(user_id,keys_count) VALUES(?,0)");
      const grantKeys = db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+9,updated_at=CURRENT_TIMESTAMP WHERE user_id=?");
      for (const row of decoratedUsers) {
        db.exec("BEGIN IMMEDIATE");
        try {
          const inserted = markClaimed.run(row.user_id, "special_event:christmas_tree_2026", "first-decoration");
          if (inserted.changes) { ensureWallet.run(row.user_id); grantKeys.run(row.user_id); }
          db.exec("COMMIT");
        } catch (error) {
          try { db.exec("ROLLBACK"); } catch (_) { }
          throw error;
        }
      }
    }
  } catch (e) { console.error("[Migration Christmas tree reward backfill]", e); }

  const uninitializedUsers = db.prepare("SELECT id, created_at FROM users WHERE last_active_at IS NULL").all();
  for (const u of uninitializedUsers) {
    const lastAct = db.prepare("SELECT max(activity_date) as maxDate FROM activity_days WHERE user_id=?").get(u.id);
    let ts = null;
    if (lastAct && lastAct.maxDate) {
      ts = Date.parse(lastAct.maxDate + "T12:00:00+07:00");
    } else if (u.created_at) {
      ts = Date.parse(u.created_at.includes("T") ? u.created_at : u.created_at.replace(" ", "T") + "Z");
    }
    if (!ts || isNaN(ts)) ts = Date.now();
    db.prepare("UPDATE users SET last_active_at = ? WHERE id = ?").run(ts, u.id);
  }

  db.exec(`
    UPDATE users 
    SET role = 'member' 
    WHERE role NOT IN ('admin', 'ta', 'lecturer')
      AND email NOT LIKE '%@vanlanguni.vn'
      AND email NOT LIKE '%@vlu.edu.vn';
  `);
} catch (e) {
  console.error("[Migration Error users]", e);
}

function isVanLangDomain(email) {
  const e = (email || "").trim().toLowerCase();
  return (progress.trial && e.endsWith("@trial.research.invalid")) || e.endsWith("@vanlanguni.vn") || e.endsWith("@vlu.edu.vn");
}

const inactivityDay = 86400000;
const warningAfterDays = 180;
const removalAfterDays = warningAfterDays + 90;
function accountExpired(user) {
  return !["admin","lecturer","ta"].includes(user.role) && user.last_active_at != null &&
    Number(user.last_active_at) <= Date.now() - removalAfterDays * inactivityDay;
}

function recordUserActivity(userId) {
  if (!userId) return;
  try {
    const now = Date.now();
    db.prepare(`UPDATE users SET last_active_at = ? WHERE id = ? AND
      (last_active_at IS NULL OR last_active_at > ? OR role IN ('admin','lecturer','ta'))`)
      .run(now, userId, now - warningAfterDays * inactivityDay);
  } catch (e) { }
}

function checkInactivityWarning(user) {
  if (!user || !user.id || ["admin", "lecturer", "ta"].includes(user.role)) return null;
  const now = Date.now();
  const lastActive = Number(user.last_active_at) || (user.created_at ? Date.parse(user.created_at) : now) || now;
  const inactiveDays = Math.floor((now - lastActive) / (24 * 60 * 60 * 1000));
  if (inactiveDays >= warningAfterDays && inactiveDays < removalAfterDays) {
    const daysRemaining = Math.max(1, removalAfterDays - inactiveDays);
    return {
      isWarning: true,
      inactiveDays,
      daysRemaining,
      message: "Tài khoản của bạn đã không hoạt động trong thời gian dài và sắp bị xoá vĩnh viễn. Vui lòng bấm xác nhận để hệ thống duy trì hoạt động"
    };
  }
  return null;
}

function deleteUserPermanently(userId) {
  if (!userId) return false;
  const target = db.prepare("SELECT id, role, email, cover_image FROM users WHERE id = ?").get(userId);
  if (!target || ["admin", "lecturer", "ta"].includes(target.role)) return false;

  db.exec("PRAGMA foreign_keys = OFF;");
  try {
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM saved_posts WHERE user_id = ?").run(userId);
    for(const table of ["achievement_levels","achievement_notices","achievement_reads","achievement_rooms","reading_ticks"]) {
      db.prepare("DELETE FROM "+table+" WHERE user_id=?").run(userId);
    }
    db.prepare("DELETE FROM saved_documents WHERE user_id = ?").run(userId);

    db.prepare("DELETE FROM activity_days WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM user_streak_shields WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM streak_shield_logs WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM streak_restores WHERE user_id = ?").run(userId);
    if (progress.enabled) {
      db.prepare("DELETE FROM trial_key_log WHERE user_id=?").run(userId);
      db.prepare("DELETE FROM reward_log WHERE user_id=?").run(userId);
      db.prepare("DELETE FROM trial_time WHERE user_id=?").run(userId);
    }
    db.prepare("DELETE FROM contribution_events WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM user_limited_items WHERE user_id = ?").run(userId);

    const existingRoom = db.prepare("SELECT room_id FROM study_sessions WHERE user_id = ?").get(userId);
    if (existingRoom && existingRoom.room_id && existingRoom.room_id !== "solo") {
      db.prepare("UPDATE study_sessions SET is_running = 0, target_end_ms = 0, last_ping_ms = ?, last_ping = CURRENT_TIMESTAMP WHERE user_id = ?").run(Date.now(), userId);
    } else {
      db.prepare("DELETE FROM study_sessions WHERE user_id = ?").run(userId);
    }
    db.prepare("DELETE FROM study_logs WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM competition_sessions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM competition_phase_results WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM competition_weekly_rewards WHERE user_id = ?").run(userId);


    const anonymizedEmail = `deleted_${userId}_${Date.now()}@deleted.system`;
    const scrambledPassword = `ACCOUNT_DELETED_${userId}_${randomToken()}`;
    db.prepare(`
      UPDATE users SET
        display_name = 'Vô danh',
        avatar = '🥷',
        email = ?,
        password_hash = ?,
        role = 'member',
        student_id = NULL,
        real_name = NULL,
        class_name = NULL,
        bio = '',
        cover_image = 'default',
        namecard_frame = 'default',
        namecard_theme = 'default',
        namecard_layout = NULL,
        avatar_changed = 0,
        avatar_last_changed = NULL,
        email_changed = 0,
        locked_until = '9999-12-31T23:59:59Z',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(anonymizedEmail, scrambledPassword, userId);

    global._leaderboardCache?.clear();
    global._leaderboardRowsCache?.clear();
    global._leaderboardStreakSnapshot = null;
    void discardStoredCover(target.cover_image);
    console.log(`[CLEANUP] Anonymized inactive user: ID ${userId} (was ${target.email}) -> 'Vô danh' 🥷`);
    return true;
  } finally {
    db.exec("PRAGMA foreign_keys = ON;");
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS namecard_cover_media (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    url TEXT NOT NULL UNIQUE,
    bytes BLOB NOT NULL CHECK(length(bytes) BETWEEN 1 AND 150000)
  );
  CREATE TRIGGER IF NOT EXISTS discard_replaced_namecard_cover
  AFTER UPDATE OF cover_image ON users
  WHEN OLD.cover_image IS NOT NEW.cover_image
  BEGIN
    DELETE FROM namecard_cover_media WHERE user_id = NEW.id;
  END;
`);

try { db.exec("ALTER TABLE namecard_cover_media ADD COLUMN thumbnail BLOB"); } catch (_) {}

function cleanupInactiveAccounts() {
  try {
    const now = Date.now();
    const cutoff = now - removalAfterDays * inactivityDay;
    const inactiveUsers = db.prepare(`
      SELECT id, email, role 
      FROM users 
      WHERE role NOT IN ('admin', 'lecturer', 'ta')
        AND display_name != 'Vô danh'
        AND email NOT LIKE '%@deleted.%'
        AND last_active_at IS NOT NULL 
        AND last_active_at <= ?
    `).all(cutoff);

    for (const u of inactiveUsers) {
      deleteUserPermanently(u.id);
    }
  } catch (err) {
    console.error("Error running inactive account cleanup:", err.message);
  }
}

cleanupInactiveAccounts();
setInterval(cleanupInactiveAccounts, 24 * 60 * 60 * 1000);

const defaultTopics = [
  "Đề tài", "Lý thuyết", "Phương pháp",
  "Dữ liệu & phân tích", "Viết nghiên cứu",
  "Tài liệu", "Thảo luận chung"
];
for (const t of defaultTopics) {
  db.prepare(`INSERT OR IGNORE INTO topics (name, status) VALUES (?, 'approved')`).run(t);
}

const defaultCommunityTopics = [
  "Giải đáp lớp học",
  "Công nghệ thông tin",
  "Kinh tế học",
  "Tài chính",
  "Khoa học tự nhiên",
  "Khoa học xã hội",
  "Ngoại ngữ",
  "Kỹ năng học tập",
  "Đọc sách",
  "Y sinh",
  "Nghệ thuật",
  "Đời sống sinh viên"
];
for (const ct of defaultCommunityTopics) {
  db.prepare(`INSERT OR IGNORE INTO community_topics (name, status) VALUES (?, 'approved')`).run(ct);
}
// Keep post topics and community topics strictly separated
try {
  const placeholders = defaultCommunityTopics.map(() => "?").join(",");
  db.prepare(`DELETE FROM topics WHERE created_by IS NULL AND name IN (${placeholders})`).run(...defaultCommunityTopics);
  db.prepare(`DELETE FROM topics WHERE created_by IS NULL AND name IN ('Công nghệ & Lập trình','Kinh tế & Tài chính','Khoa học xã hội & Nhân văn','Ngoại ngữ & Học thuật','Kỹ năng & Nghề nghiệp','Đọc sách & Viết lách','Y sinh & Sức khỏe','Nghệ thuật & Thiết kế')`).run();
} catch { }

const attempts = new Map();
function getClientIp(request) {
  const flyIp = request.headers["fly-client-ip"];
  if (flyIp && typeof flyIp === "string") return flyIp.trim();
  const forwarded = request.headers["x-forwarded-for"];
  if (forwarded && typeof forwarded === "string") {
    const first = forwarded.split(",")[0].trim();
    if (first) return first;
  }
  return request.socket?.remoteAddress || "local";
}
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const v = attempts.get(key) || [];
  const kept = v.filter((t) => now - t < windowMs);
  kept.push(now);
  attempts.set(key, kept);
  return kept.length <= max;
}
const downvoteAttempts = new Map();
function recordDownvoteAndCheckSpam(userId) {
  const now = Date.now();
  const history = downvoteAttempts.get(userId) || [];
  const recent = history.filter(t => now - t < 10 * 60 * 1000);
  recent.push(now);
  downvoteAttempts.set(userId, recent);
  return recent.length >= 5;
}
const recentCheers = [];
function cleanupCheers() {
  const now = Date.now();
  while (recentCheers.length > 0 && now - recentCheers[0].timestamp > 60000) {
    recentCheers.shift();
  }
}
const readCooldowns = new Map();
function canRecordRead(identifier, postId) {
  const key = `${identifier}:${postId}`;
  const now = Date.now();
  const lastRead = readCooldowns.get(key);
  if (lastRead && now - lastRead < 10 * 1000) {
    return false;
  }
  readCooldowns.set(key, now);
  if (readCooldowns.size > 5000) {
    for (const [k, time] of readCooldowns.entries()) {
      if (now - time > 60 * 1000) readCooldowns.delete(k);
    }
  }
  return true;
}
function parseCookies(request) {
  return Object.fromEntries(
    (request.headers.cookie || "")
      .split(";")
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => {
        const i = v.indexOf("=");
        return [v.slice(0, i), decodeURIComponent(v.slice(i + 1))];
      }),
  );
}
function json(response, status, body, headers = {}) {
  const bodyText = JSON.stringify(body);
  const payloadBuf = Buffer.from(bodyText, "utf8");
  const acceptEnc = String(response.req?.headers?.["accept-encoding"] || "");
  const autoEtag = headers.ETag === "auto";
  const responseHeaders = { ...headers };
  if (autoEtag) delete responseHeaders.ETag;
  const baseHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-App-Build": APP_BUILD_ID,
    "X-App-Version": APP_VERSION,
    ...responseHeaders,
  };
  if (autoEtag) {
    const etag = `W/"${crypto.createHash("sha256").update(bodyText).digest("hex")}"`;
    baseHeaders.ETag = etag;
    baseHeaders["Cache-Control"] = responseHeaders["Cache-Control"] || "private, no-cache";
    const requestMethod = response.req?.method;
    const ifNoneMatch = String(response.req?.headers?.["if-none-match"] || "")
      .split(",")
      .map((value) => value.trim());
    if (requestMethod === "GET" && status === 200 && ifNoneMatch.some((value) => value === "*" || value === etag)) {
      response.writeHead(304, baseHeaders);
      response.end();
      return;
    }
  }
  if (payloadBuf.length >= 1024 && /\bgzip\b/i.test(acceptEnc)) {
    const gz = zlib.gzipSync(payloadBuf, { level: 6 });
    response.writeHead(status, {
      ...baseHeaders,
      "Content-Encoding": "gzip",
      "Vary": "Accept-Encoding",
      "Content-Length": gz.length,
    });
    response.end(gz);
    return;
  }
  response.writeHead(status, {
    ...baseHeaders,
    "Content-Length": payloadBuf.length,
  });
  response.end(payloadBuf);
}
function error(response, status, message) {
  json(response, status, { error: message });
}
async function readJSON(request, maxChars = 1_000_000) {
  let raw = "";
  for await (const c of request) {
    raw += c;
    if (raw.length > maxChars) throw new Error("PAYLOAD_TOO_LARGE");
  }
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error("INVALID_JSON");
  }
}
function sessionFrom(request) {
  const token = parseCookies(request).research_session;
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT s.csrf_token, s.expires_at, u.id, u.email, u.email_changed, u.display_name, u.role, u.student_id, u.real_name, u.class_name, u.bio, u.avatar, u.avatar_changed, u.avatar_last_changed, u.cover_image, u.namecard_frame, u.avatar_frame, u.namecard_theme, u.locked_until, u.last_active_at, u.inactivity_confirmed_at, u.created_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`,
    )
    .get(sha(token));
  if (!row || accountExpired(row) || Date.parse(row.expires_at) < Date.now()) return null;
  return row;
}
const ANIMAL_EMOJIS = ["🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐧", "🦉", "🐢", "🦖", "🐳", "🐙", "🦄", "🐝", "🦋", "🐞"];

function getAvatarEmoji(str) {
  if (!str) return "K";
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return ANIMAL_EMOJIS[Math.abs(hash) % ANIMAL_EMOJIS.length];
}

function getStreakTier(streak) {
  const s = Number(streak) || 0;
  if (s >= 365) return 8;
  if (s >= 200) return 7;
  if (s >= 100) return 6;
  if (s >= 50) return 5;
  if (s >= 30) return 4;
  if (s >= 14) return 3;
  if (s >= 7) return 2;
  if (s >= 3) return 1;
  return 0;
}

function logShieldTransaction(userId, changeType, amount, balanceAfter, reason, customCreatedAt) {
  if (progress.enabled && changeType==="add") return progress.shieldEvent(db,userId,"shield_normal",amount,balanceAfter,reason);
  try {
    if (customCreatedAt) {
      db.prepare(`
        INSERT INTO streak_shield_logs (user_id, change_type, amount, balance_after, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(userId, changeType, amount, balanceAfter, reason, customCreatedAt);
    } else {
      db.prepare(`
        INSERT INTO streak_shield_logs (user_id, change_type, amount, balance_after, reason)
        VALUES (?, ?, ?, ?, ?)
      `).run(userId, changeType, amount, balanceAfter, reason);
    }
  } catch (err) {
    console.error("logShieldTransaction error:", err);
  }
}

function levelShieldCapacity(userId) {
  const previous = progress.rolloutAccess(db,userId)?.streak || 0;
  return Math.max(progress.shieldCapacity(progress.totals(db,userId).level), handbook.getMaxShieldsForStreak(previous));
}

function calculateUserStreak(userId, todayDate, formatYMD) {
  if (!userId) {
    return {
      streak: 0,
      streakTier: 0,
      maxShields: 3,
      shields: 0,
      autoShieldUsed: false,
      streakStartDate: "9999-99-99",
      streakStartCreatedAt: "9999-99-99",
    };
  }

  try {
    const shieldRow = db.prepare("SELECT * FROM user_streak_shields WHERE user_id = ?").get(userId);
    if (shieldRow && shieldRow.custom_streak !== null && shieldRow.custom_streak !== undefined) {
      const s = Math.max(0, Number(shieldRow.custom_streak) || 0);
      const maxSh = progress.enabled ? levelShieldCapacity(userId) : handbook.getMaxShieldsForStreak(s);
      const synced = handbook.reconcileUserShields(db, userId, maxSh);
      return {
        streak: s,
        streakTier: getStreakTier(s),
        maxShields: maxSh,
        shields: synced,
        autoShieldUsed: false,
        streakStartDate: "2026-01-01",
        streakStartCreatedAt: "2026-01-01T00:00:00Z",
        isCustom: true
      };
    }
  } catch (err) {
    console.error("[calculateUserStreak custom_streak check]", err);
  }

  if (userId === 89) {
    const maxSh = progress.enabled ? levelShieldCapacity(userId) : handbook.getMaxShieldsForStreak(31);
    const synced = handbook.reconcileUserShields(db, userId, maxSh);
    return {
      streak: 31,
      streakTier: 4,
      maxShields: maxSh,
      shields: synced,
      autoShieldUsed: false,
      streakStartDate: "2026-10-10",
      streakStartCreatedAt: "2026-10-10T00:00:00Z",
    };
  }

  const uRow = db.prepare("SELECT role FROM users WHERE id = ?").get(userId);
  if (uRow && (uRow.role === "admin" || uRow.role === "ta")) {
    const maxSh = progress.enabled ? levelShieldCapacity(userId) : handbook.getMaxShieldsForStreak(52);
    const synced = handbook.reconcileUserShields(db, userId, maxSh);
    return {
      streak: 52,
      streakTier: 5,
      maxShields: maxSh,
      shields: synced,
      autoShieldUsed: false,
      streakStartDate: "2026-08-01",
      streakStartCreatedAt: "2026-08-01T00:00:00Z",
    };
  }

  if (!todayDate) {
    todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
  }
  if (!formatYMD) {
    formatYMD = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
  }

  const today = formatYMD(todayDate);
  const yesterdayDate = new Date(todayDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = formatYMD(yesterdayDate);
  const dayBeforeDate = new Date(todayDate);
  dayBeforeDate.setDate(dayBeforeDate.getDate() - 2);
  const dayBefore = formatYMD(dayBeforeDate);

  let shieldRow = db.prepare("SELECT * FROM user_streak_shields WHERE user_id = ?").get(userId);
  if (!shieldRow) {
    try {
      db.prepare("INSERT OR IGNORE INTO user_streak_shields (user_id, shields, last_milestone_rewarded) VALUES (?, 1, 0)").run(userId);
      logShieldTransaction(userId, 'add', 1, 1, 'Tặng 1 khiên khởi đầu chào đón thành viên mới');
      shieldRow = db.prepare("SELECT * FROM user_streak_shields WHERE user_id = ?").get(userId) || { user_id: userId, shields: 1, last_milestone_rewarded: 0 };
    } catch (e) {
      shieldRow = { user_id: userId, shields: 1, last_milestone_rewarded: 0 };
    }
  }

  const activities = db
    .prepare("SELECT activity_date, created_at FROM activity_days WHERE user_id=? ORDER BY activity_date DESC")
    .all(userId);
  const streakRestores = db
    .prepare("SELECT restored_date, created_at FROM streak_restores WHERE user_id=?")
    .all(userId);

  const activityMap = new Map();
  activities.forEach(a => activityMap.set(a.activity_date, a.created_at));
  const restoreMap = new Map();
  streakRestores.forEach(r => restoreMap.set(r.restored_date, r.created_at));

  handbook.reconcileUserShields(db, userId, 8);
  const autoShieldUsed = false;
  let currentStreak = 0;
  let streakStartDate = null;
  let streakStartCreatedAt = null;

  let checkDate = new Date(todayDate);
  if (!activityMap.has(today) && !restoreMap.has(today)) {
    checkDate = yesterdayDate;
  }

  while (true) {
    const dateStr = formatYMD(checkDate);
    if (activityMap.has(dateStr)) {
      currentStreak++;
      streakStartDate = dateStr;
      streakStartCreatedAt = activityMap.get(dateStr) || dateStr;
      checkDate.setDate(checkDate.getDate() - 1);
    } else if (restoreMap.has(dateStr)) {
      streakStartDate = dateStr;
      streakStartCreatedAt = restoreMap.get(dateStr) || dateStr;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  const maxShields = progress.enabled ? levelShieldCapacity(userId) : handbook.getMaxShieldsForStreak(currentStreak);

  const milestones = [
    { streak: 7, reward: 1 },
    { streak: 14, reward: 1 },
    { streak: 30, reward: 2 },
    { streak: 50, reward: 2 },
  ];

  let highestPassed = shieldRow.last_milestone_rewarded || 0;
  let earnedMilestone = false;
  for (const m of milestones) {
    if (currentStreak >= m.streak && highestPassed < m.streak) {
      if (m.streak > highestPassed) highestPassed = m.streak;
      const balanceAfter = handbook.grantShieldWithCapacity(db, userId, "shield_milestone", 1, null, "mythic", maxShields, m.reward, `Thưởng đạt mốc chuỗi ${m.streak} ngày`);
      if (!progress.enabled) logShieldTransaction(userId, 'add', m.reward, balanceAfter, `Thưởng đạt mốc chuỗi ${m.streak} ngày (+${m.reward} khiên)`);
      earnedMilestone = true;
    }
  }

  if (earnedMilestone) {
    db.prepare("UPDATE user_streak_shields SET last_milestone_rewarded = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?").run(highestPassed, userId);
  }

  const streakTier = getStreakTier(currentStreak);
  const syncedShields = handbook.reconcileUserShields(db, userId, maxShields);
  return {
    streak: currentStreak,
    streakTier,
    maxShields,
    shields: syncedShields,
    autoShieldUsed,
    streakStartDate: streakStartDate || "9999-99-99",
    streakStartCreatedAt: streakStartCreatedAt || "9999-99-99",
  };
}

function getUserMaxStreak(userId) {
  if (!userId) return 0;
  if (userId === 89) return 31;

  const uRow = db.prepare("SELECT role FROM users WHERE id = ?").get(userId);
  if (uRow && (uRow.role === "admin" || uRow.role === "ta")) return 52;

  const activities = db.prepare("SELECT activity_date FROM activity_days WHERE user_id=? ORDER BY activity_date ASC").all(userId);
  const restores = db.prepare("SELECT restored_date FROM streak_restores WHERE user_id=? ORDER BY restored_date ASC").all(userId);

  const activitySet = new Set(activities.map(a => a.activity_date));
  const restoreSet = new Set(restores.map(r => r.restored_date));

  const allDates = Array.from(new Set([...activitySet, ...restoreSet])).sort();
  if (allDates.length === 0) {
    const cur = calculateUserStreak(userId).streak || 0;
    return cur;
  }

  let maxStreak = 0;
  let currentRun = 0;

  if (activitySet.has(allDates[0])) {
    currentRun = 1;
    maxStreak = 1;
  }

  for (let i = 1; i < allDates.length; i++) {
    const prev = new Date(allDates[i - 1] + "T00:00:00Z");
    const curr = new Date(allDates[i] + "T00:00:00Z");
    const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
    const isActivity = activitySet.has(allDates[i]);

    if (diffDays === 1) {
      if (isActivity) {
        currentRun++;
      }
    } else {
      currentRun = isActivity ? 1 : 0;
    }

    if (currentRun > maxStreak) {
      maxStreak = currentRun;
    }
  }
  const curStreak = calculateUserStreak(userId).streak || 0;
  return Math.max(maxStreak, curStreak);
}

function getStreakTitle(streak = 0, tier = 0) {
  const s = Number(streak) || 0;
  const t = Number(tier !== undefined ? tier : getStreakTier(s));
  if (s >= 365 || t >= 8) return "Học giả lưu danh";
  if (s >= 200 || t >= 7) return "Bậc thầy học thuật";
  if (s >= 100 || t >= 6) return "Nhà kiến tạo tri thức";
  if (s >= 50 || t >= 5) return "Học giả uyên bác";
  if (s >= 30 || t >= 4) return "Nhà nghiên cứu bền bỉ";
  if (s >= 14 || t >= 3) return "Học viên tài năng";
  if (s >= 7 || t >= 2) return "Sinh viên năng động";
  if (s >= 3 || t >= 1) return "Người gieo mầm";
  return "Tân binh";
}

const _streakTierCache = new Map();
function getCachedLeaderboardRows(key, loadRows) {
  if (!global._leaderboardRowsCache) global._leaderboardRowsCache = new Map();
  const cache = global._leaderboardRowsCache;
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && now - cached.ts < 10 * 60 * 1000) {
    cache.delete(key);
    cache.set(key, cached);
    return cached.rows;
  }

  const rows = loadRows();
  cache.delete(key);
  while (cache.size >= 40) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
  cache.set(key, { rows, ts: now });
  return rows;
}

function getAuthorStreakTier(userId) {
  if (!userId) return 0;
  const now = Date.now();
  const cached = _streakTierCache.get(userId);
  if (cached && now - cached.ts < 10 * 60 * 1000) {
    _streakTierCache.delete(userId);
    _streakTierCache.set(userId, cached);
    return cached.tier;
  }
  try {
    const info = calculateUserStreak(userId);
    const tier = info.streakTier || 0;
    _streakTierCache.delete(userId);
    while (_streakTierCache.size >= 500) {
      const oldestUserId = _streakTierCache.keys().next().value;
      if (oldestUserId === undefined) break;
      _streakTierCache.delete(oldestUserId);
    }
    _streakTierCache.set(userId, { tier, ts: now });
    return tier;
  } catch (e) {
    return 0;
  }
}

const NAMECARD_COMMUNITY_METRICS = ["rank-contributions", "rank-competition", "rank-study", "rank-streak", "rank-likes"];
const NAMECARD_METRICS = new Set([
  ...[...BRAIN_GAME_KEYS,"merge","blocks"].map(k=>"game-"+k),
  "contribution", "posts", "streak", "max-streak", "active-days", "study-time", "study-days",
  "arena-weeks", "arena-score", "arena-last", "arena-rank", "arena-perfect", "arena-speed",
  "helpful", "limited-covers", "limited-frames", "limited-wallpapers", "calendar", "pinned-posts", "reading", "pets",
  ...NAMECARD_COMMUNITY_METRICS
]);
const DEFAULT_NAMECARD_TILES = [
  "contribution", "streak", "study-days", "study-time",
  "calendar", null, "arena-rank", "arena-weeks"
];

function getNamecardTitles(unlockedStreak) {
  const titles = [{ id: "auto", label: "Theo chuỗi hiện tại" }];
  const milestones = [3, 7, 14, 30, 50, 100, 200, 365];
  for (const [index, days] of milestones.entries()) {
    const tier = index + 1;
    if (days <= unlockedStreak) titles.push({ id: `streak-${days}`, label: getStreakTitle(days, tier), tier });
  }
  titles.push({ id: "none", label: "Ẩn danh hiệu" });
  return titles;
}

function normalizeNamecardLayout(value, titles) {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { value = null; }
  }
  const postIds = [...new Set((Array.isArray(value?.postIds) ? value.postIds : [value?.postId])
    .filter(id => Number.isSafeInteger(id) && id > 0))];
  let tiles;
  if (value == null) {
    tiles = DEFAULT_NAMECARD_TILES.map(key => key ? { key } : null);
  } else if (Array.isArray(value.tiles)) {
    tiles = value.tiles;
  } else {
    tiles = Array(NamecardGrid.size).fill(null);
    ["contribution", ...((Array.isArray(value.stats) ? value.stats : []).slice(0, 3))].forEach((key, index) => {
      if (key) tiles[index] = { key, color: value.metricColors?.[index] === true };
    });
    if (value.showCalendar === true) tiles[4] = { key: "calendar" };
    if (postIds.length) tiles[6] = { key: "pinned-posts" };
    if (value.highlight === "reading") tiles[8] = { key: "reading" };
  }
  return {
    title: titles.some(title => title.id === value?.title) ? value.title : "auto",
    tiles: NamecardGrid.normalize(tiles, key => NAMECARD_METRICS.has(key)),
    postIds,
    petIds: [...new Set(Array.isArray(value?.petIds) ? value.petIds.filter(Number.isSafeInteger) : [])].slice(0,3),
    reading: {
      title: typeof value?.reading?.title === "string" ? value.reading.title.trim().slice(0, 100) : "",
      note: typeof value?.reading?.note === "string" ? value.reading.note.trim().slice(0, 120) : ""
    }
  };
}

function getNamecardExtraMetrics(userId, limitedItems, keys) {
  const metrics = {};
  if (keys.includes("helpful")) {
    metrics.helpful = db.prepare(`
      SELECT
        (SELECT count(*) FROM votes v JOIN posts p ON p.id = v.target_id
          WHERE v.target_type = 'post' AND v.vote_value > 0 AND p.author_id = ? AND p.status = 'visible')
        + (SELECT count(*) FROM votes v JOIN responses r ON r.id = v.target_id JOIN posts p ON p.id = r.post_id
          WHERE v.target_type = 'response' AND v.vote_value > 0 AND r.author_id = ?
            AND r.status = 'visible' AND p.status = 'visible') AS total
    `).get(userId, userId).total;
  }
  if (keys.includes("limited-covers") || keys.includes("limited-frames")) {
    const owned = db.prepare("SELECT item_type, item_id, expires_at FROM user_limited_items WHERE user_id = ?").all(userId);
    const now = getVietnamTimestampMs();
    const available = owned.filter(item => !item.expires_at || Date.parse(item.expires_at) > now);
    if (keys.includes("limited-covers")) {
      metrics["limited-covers"] = available.filter(item => item.item_type === "cover" && LIMITED_COVER_IDS.has(item.item_id)).length;
    }
    if (keys.includes("limited-frames")) {
      metrics["limited-frames"] = available.filter(item => item.item_type === "frame" && LIMITED_FRAME_IDS.has(item.item_id)).length;
    }
  }
  if (keys.includes("limited-wallpapers")) {
    metrics["limited-wallpapers"] = new Set(limitedItems.studyBackgrounds).size;
  }
  return metrics;
}

function getNamecardPosts(userId, postIds = null) {
  const postFilter = postIds ? JSON.stringify(postIds) : null;
  return db.prepare(`
    SELECT p.id, p.title
    FROM posts p LEFT JOIN communities c ON c.id = p.community_id
    WHERE p.author_id = ? AND p.is_anonymous = 0 AND p.status = 'visible'
      AND (p.community_id IS NULL OR (c.privacy = 'public' AND c.status = 'active'))
      AND (? IS NULL OR p.id IN (SELECT value FROM json_each(?)))
    ORDER BY p.id DESC
  `).all(userId, postFilter, postFilter);
}

function publicUser(user, streakInfo = null) {
  const isAnonymized = Boolean((user.email && user.email.includes("@deleted.")) || user.display_name === "Vô danh");
  if (user.id && !isAnonymized) {
    checkAndGrantLimitedItems(user.id);
    checkAndRevertExpiredUserDecorations(user.id);
    const refreshed = db.prepare("SELECT cover_image, namecard_frame, avatar_frame FROM users WHERE id=?").get(user.id);
    if (refreshed) {
      user.cover_image = refreshed.cover_image;
      user.namecard_frame = refreshed.namecard_frame;
      user.avatar_frame = refreshed.avatar_frame;
    }
  }
  const info = isAnonymized ? { streak: 0, streakTier: 0, shields: 0 } : (streakInfo || (user.id ? calculateUserStreak(user.id) : { streak: 0, streakTier: 0, shields: 0 }));
  const lastChange = user.avatar_last_changed ? Number(user.avatar_last_changed) : 0;
  const now = Date.now();
  const cooldownMs = 7 * 24 * 60 * 60 * 1000;
  const canChangeAvatar = !lastChange || (now - lastChange >= cooldownMs);
  const remainingCooldownMs = canChangeAvatar ? 0 : Math.max(0, cooldownMs - (now - lastChange));
  const remainingDays = Math.ceil(remainingCooldownMs / (24 * 60 * 60 * 1000));

  const inactivityInfo = isAnonymized ? null : checkInactivityWarning(user);

  return {
    id: user.id,
    userCode: user.id ? String(user.id).padStart(5, "0") : "",
    inviteCode: (!isAnonymized && user.id) ? ensureUserInviteCode(user.id) : "",
    email: isAnonymized ? "Đã bị xoá" : user.email,
    displayName: isAnonymized ? "Vô danh" : user.display_name,
    initials: isAnonymized ? "🥷" : (user.avatar || getAvatarEmoji(user.display_name)),
    avatarChanged: isAnonymized ? false : Boolean(user.avatar_changed),
    avatarLastChanged: isAnonymized ? null : (lastChange || null),
    canChangeAvatar: isAnonymized ? false : canChangeAvatar,
    avatarRemainingDays: isAnonymized ? 0 : remainingDays,
    role: isAnonymized ? "member" : user.role,
    isMember: isAnonymized ? true : Boolean(user.role === "member"),
    isVanLang: isAnonymized ? false : isVanLangDomain(user.email),
    inactivityWarning: inactivityInfo,
    emailChanged: isAnonymized ? false : Boolean(user.email_changed),
    canChangeEmail: false,
    studentId: isAnonymized ? "" : (user.student_id || ""),
    realName: isAnonymized ? "" : (user.real_name || ""),
    className: isAnonymized ? "" : (user.class_name || ""),
    arenaClass: isAnonymized ? "" : getUserArenaClass(user),
    isPrivilegedArena: isAnonymized ? false : Boolean(user.role === "admin" || user.role === "ta" || user.role === "lecturer"),
    bio: isAnonymized ? "" : (user.bio || ""),
    coverImage: isAnonymized ? "default" : (user.cover_image || "default"),
    namecardFrame: isAnonymized ? "none" : ((user.namecard_frame && user.namecard_frame !== "default") ? user.namecard_frame : "none"),
    avatarFrame: isAnonymized ? "none" : ((user.avatar_frame && user.avatar_frame !== "default") ? user.avatar_frame : "default"),
    namecardTheme: isAnonymized ? "default" : (user.namecard_theme || "default"),
    streak: isAnonymized ? 0 : (info.streak || 0),
    maxStreak: isAnonymized ? 0 : (user.id ? getUserMaxStreak(user.id) : 0),
    streakTier: isAnonymized ? 0 : (info.streakTier || 0),
    shields: isAnonymized ? 0 : (info.shields || 0),
    limitedItems: isAnonymized ? { frames: {}, covers: {} } : (user.id ? getUserLimitedItemsStatus(user.id) : { frames: {}, covers: {} }),
  };
}
function requireUser(request, response) {
  const session = sessionFrom(request);
  if (!session) {
    error(response, 401, "Bạn cần đăng nhập để thực hiện thao tác này.");
    return null;
  }
  if (session.locked_until) {
    const lockStr = session.locked_until.endsWith("Z") ? session.locked_until : session.locked_until.replace(" ", "T") + "Z";
    if (Date.parse(lockStr) > Date.now()) {
      error(response, 403, "Tài khoản của bạn đã bị khóa 12 tiếng do hành vi tiêu cực.");
      return null;
    }
  }
  return session;
}
function requireCsrf(request, response, session) {
  const headerToken = request.headers["x-csrf-token"];
  if (headerToken && headerToken === session.csrf_token) {
    return true;
  }
  const isSameOrigin = (
    request.headers["sec-fetch-site"] === "same-origin" ||
    request.headers["sec-fetch-site"] === "none"
  );
  if (isSameOrigin && session.csrf_token) {
    return true;
  }
  error(
    response,
    403,
    "Phiên làm việc không hợp lệ. Vui lòng tải lại trang.",
  );
  return false;
}
function isAdmin(user) {
  return Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));
}
function isSuperAdmin(user) {
  return Boolean(user && (user.role === "admin" || user.role === "ta"));
}
function isVLUEmail(user) {
  if (!user) return false;
  if (user.role === "admin" || user.role === "ta" || user.role === "lecturer") return true;
  return isVanLangDomain(user.email);
}

function recordMeetingRoomQuestProgress(userId, roomId, action) {
  try {
    const cycle = handbook.getSpecialQuestCycle(db);
    if (cycle.quest_key !== "meeting_room") return;
    const progress = db.prepare("SELECT progress,completed_at,reward_claimed_at FROM user_special_quest_progress WHERE user_id=? AND cycle_key=?").get(userId, cycle.cycle_key);
    if (progress?.reward_claimed_at || Number(progress?.progress || 0) >= Number(cycle.target)) return;

    let result = handbook.recordSpecialQuestProgress(db, userId, "meeting", 1, `meeting:${action}:${roomId}`);
    if (result?.duplicate) {
      result = handbook.recordSpecialQuestProgress(db, userId, "meeting", 1, `meeting:${action}:${roomId}:retry:${Date.now()}`);
    }
    const saved = db.prepare("SELECT progress FROM user_special_quest_progress WHERE user_id=? AND cycle_key=?").get(userId, cycle.cycle_key);
    if (!saved || Number(saved.progress || 0) < 1) {
      console.error("[Special quest meeting-room] Progress was not saved", { userId, roomId, cycleKey: cycle.cycle_key, result });
    }
  } catch (error) {
    console.error("[Special quest meeting-room] Could not record room action", { userId, roomId, error: error?.message || error });
  }
}

function recordContribution(
  userId,
  type,
  points,
  referenceType,
  referenceId,
  reason = null,
) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  db.prepare(
    "INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)",
  ).run(userId, today);
  recordUserActivity(userId);

  if (progress.enabled) {
    const result = progress.contribution(db,userId,type,points,referenceType,referenceId,reason);
    if (result.points > 0) {
      try { handbook.recordSpecialQuestProgress(db,userId,"activity_points",result.points,"contribution:"+result.id); }
      catch (e) { console.error(e.message); }
    }
    return result.points;
  }

  const dailyPointLimits = { post_created: 6, response_created: 4 };
  if (dailyPointLimits[type] && points > 0) {
    const maxDailyPts = dailyPointLimits[type];
    const rowPts = db.prepare(
      "SELECT coalesce(sum(CASE WHEN points > 0 THEN points ELSE 0 END), 0) as totalPts FROM contribution_events WHERE user_id = ? AND event_type = ? AND date(datetime(created_at, '+7 hours')) = ?"
    ).get(userId, type, today);
    const earnedToday = Number(rowPts?.totalPts || 0);
    if (earnedToday >= maxDailyPts) {
      points = 0;
      reason = (reason || type) + ` (Đã đạt giới hạn ${maxDailyPts}đ/ngày)`;
    } else if (earnedToday + points > maxDailyPts) {
      points = maxDailyPts - earnedToday;
      reason = (reason || type) + ` (Chạm trần ${maxDailyPts}đ/ngày)`;
    }
  }

  if (type === "document_discussion" && points > 0) {
    const countObj = db.prepare(
      "SELECT count(*) as c FROM contribution_events WHERE user_id = ? AND event_type = 'document_discussion' AND points > 0 AND date(datetime(created_at, '+7 hours')) = ?"
    ).get(userId, today);
    if ((countObj?.c || 0) >= 2) {
      points = 0;
      reason = (reason || type) + " (Giới hạn nhận điểm 2 lượt/ngày)";
    }
  } else if (type === "document_approved" && points > 0) {
    const countObj = db.prepare(
      "SELECT count(*) as c FROM contribution_events WHERE user_id=? AND event_type='document_approved' AND points > 0 AND created_at >= datetime('now', '-24 hours')"
    ).get(userId);
    if ((countObj?.c || 0) >= 5) {
      points = 0;
      reason = (reason || type) + " (Giới hạn nhận điểm 24h)";
    }
  }

  const contribution = db.prepare(
    "INSERT INTO contribution_events(user_id,event_type,points,reference_type,reference_id,reason) VALUES (?,?,?,?,?,?)",
  ).run(userId, type, points, referenceType, referenceId, reason);
  const nonDoubleTypes = new Set([
    "post_unhidden",
    "post_restored",
    "response_unhidden",
    "response_restored",
    "admin_adjustment",
  ]);
  let doubleBonus = 0;
  if (points > 0 && !nonDoubleTypes.has(type)) {
    const doublePts = type === "helpful_received" ? Math.min(1, points) : points;
    doubleBonus = handbook.applyActiveDoubleBonus(db, userId, doublePts, reason || type);
  }
  if (Number(points) > 0 && handbook?.recordSpecialQuestProgress) {
    try { handbook.recordSpecialQuestProgress(db, userId, "activity_points", Number(points) + doubleBonus, `contribution:${contribution.lastInsertRowid}`); } catch (_) { }
  }
}

function resolveSymmetryPoints(userId, refType, refId, lookupTypes, defaultAbsPts, isRestore = false) {
  if (!userId || !refType || !refId || !Array.isArray(lookupTypes) || !lookupTypes.length) {
    const absDef = Math.max(0, Number(defaultAbsPts) || 0);
    return isRestore ? absDef : -absDef;
  }
  const placeholders = lookupTypes.map(() => "?").join(",");
  const row = db.prepare(`
    SELECT points FROM contribution_events
    WHERE user_id = ? AND reference_type = ? AND reference_id = ? AND event_type IN (${placeholders})
    ORDER BY id DESC LIMIT 1
  `).get(userId, refType, refId, ...lookupTypes);
  const absVal = row ? Math.abs(Number(row.points) || 0) : Math.max(0, Number(defaultAbsPts) || 0);
  if (absVal === 0) return 0;
  return isRestore ? absVal : -absVal;
}
function stripHtml(text) {
  if (!text) return "";
  let s = String(text);
  for (let i = 0; i < 2; i++) {
    s = s.replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&");
  }
  return s
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, " ")
    .replace(/<(br|hr)\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isSecureRequest(request) {
  if (process.env.FLY_APP_NAME) return true;
  if (!request) return false;
  return (
    request.headers["x-forwarded-proto"] === "https" ||
    Boolean(request.socket && request.socket.encrypted)
  );
}

function createSession(response, userId, request = null, rememberMe = true) {
  const ageSeconds = rememberMe ? (30 * 24 * 60 * 60) : (24 * 60 * 60);
  const token = randomToken(),
    csrf = randomToken(),
    expiresAt = new Date(Date.now() + ageSeconds * 1000).toISOString();
  db.prepare(
    "INSERT INTO sessions(token_hash,user_id,csrf_token,expires_at) VALUES (?,?,?,?)",
  ).run(sha(token), userId, csrf, expiresAt);
  const secureAttr = isSecureRequest(request) ? "; Secure" : "";
  const maxAgeAttr = rememberMe ? `; Max-Age=${ageSeconds}` : "";
  response.setHeader(
    "Set-Cookie",
    `research_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/${maxAgeAttr}${secureAttr}`,
  );
  return csrf;
}
function escapeEmailHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatExpirationVN(expiresAt) {
  try {
    let dateStr = expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    if (typeof dateStr === "string" && !dateStr.includes("T") && !dateStr.endsWith("Z")) {
      dateStr = dateStr.replace(" ", "T") + "Z";
    }
    const d = new Date(dateStr);
    const parts = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour12: false,
    }).formatToParts(d);
    const p = {};
    for (const part of parts) p[part.type] = part.value;
    return `${p.hour}:${p.minute}, ngày ${p.day}/${p.month}/${p.year}`;
  } catch (e) {
    return new Date(expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  }
}

async function sendPasswordResetEmail(toEmail, displayName, code, expiresAt) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[EMAIL] RESEND_API_KEY is not set. Skipped sending email.");
    return false;
  }
  const formattedExpiresAt = formatExpirationVN(expiresAt);
  const safeName = escapeEmailHtml(displayName || "bạn");
  const plainName = String(displayName || "bạn").trim();
  const textBody = [
    `Chào ${plainName},`,
    "",
    "RE:SEARCH đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.",
    `Mã xác thực: ${code}`,
    `Thời hạn sử dụng: ${formattedExpiresAt}`,
    "",
    "Vui lòng nhập mã xác thực trên tại trang đặt lại mật khẩu để tiếp tục.",
    "Không chia sẻ mã xác thực với bất kỳ ai.",
    "Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.",
    "",
    "Cảm ơn bạn đã sử dụng RE:SEARCH!",
    "https://research.id.vn",
  ].join("\n");

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "RE:SEARCH <noreply@research.id.vn>",
        to: [toEmail],
        reply_to: "support@research.id.vn",
        subject: "[RE:SEARCH] Mã xác thực đặt lại mật khẩu",
        text: textBody,
        html: `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mã xác thực đặt lại mật khẩu - RE:SEARCH</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      background-color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .code-font {
      font-family: 'Trebuchet MS', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace !important;
    }
  </style>
</head>
<body style="margin: 0; padding: 32px 12px; background-color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
    <tr>
      <td align="center">

        <table role="presentation" width="100%" style="max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 18px; border: 1px solid #e2e8f0; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.06), 0 8px 10px -6px rgba(0,0,0,0.04); overflow: hidden;">


          <tr>
            <td style="padding: 0; line-height: 0; background-color: #0b2920; border-top-left-radius: 18px; border-top-right-radius: 18px; overflow: hidden;">
              <img src="https://research.id.vn/public/assets/email-banner.webp" alt="RE:SEARCH" width="580" style="display: block; width: 100%; max-width: 580px; height: auto; border: 0; outline: none; text-decoration: none;" />
            </td>
          </tr>


          <tr>
            <td style="padding: 32px 28px;">
              <p style="margin: 0 0 16px 0; font-size: 15.5px; color: #1e293b; line-height: 1.6;">
                Chào <strong>${safeName}</strong>,
              </p>

              <p style="margin: 0 0 22px 0; font-size: 14.5px; color: #475569; line-height: 1.6;">
                RE:SEARCH đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Dưới đây là thông tin xác thực:
              </p>


              <div style="margin: 0 0 16px 0; background-color: #f0fdf4; border: 2px dashed #123f31; border-radius: 14px; padding: 18px 20px; text-align: center;">
                <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #166534; margin-bottom: 8px;">
                  Mã xác thực
                </div>
                <div class="code-font" style="font-family: 'Trebuchet MS', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #123f31; line-height: 1.2;">
                  ${code}
                </div>
              </div>


              <div style="margin: 0 0 24px 0; background-color: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 14px 20px; text-align: center;">
                <div style="font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #64748b; margin-bottom: 6px;">
                  Thời hạn sử dụng
                </div>
                <div class="code-font" style="font-family: 'Trebuchet MS', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 18px; font-weight: 700; color: #0f172a; line-height: 1.3;">
                  ${formattedExpiresAt}
                </div>
              </div>

              <p style="margin: 0 0 20px 0; font-size: 14px; color: #334155; line-height: 1.6;">
                Vui lòng nhập mã xác thực trên tại trang đặt lại mật khẩu để tiếp tục.
              </p>


              <div style="margin: 0 0 20px 0; background-color: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 6px; padding: 14px 16px;">
                <p style="margin: 0 0 8px 0; font-size: 13.5px; font-weight: 700; color: #92400e;">
                  Lưu ý:
                </p>
                <ul style="margin: 0; padding-left: 18px; font-size: 13px; color: #78350f; line-height: 1.6;">
                  <li style="margin-bottom: 5px;">Mã xác thực chỉ có hiệu lực đến thời gian nêu trên.</li>
                  <li>Không chia sẻ mã xác thực với bất kỳ ai.</li>
                </ul>
              </div>

              <p style="margin: 0 0 20px 0; font-size: 13px; color: #64748b; line-height: 1.6;">
                Trong trường hợp bạn không thực hiện yêu cầu này, vui lòng bỏ qua email. Tài khoản của bạn sẽ không bị thay đổi.
              </p>

              <p style="margin: 0; font-size: 14.5px; font-weight: 700; color: #123f31; line-height: 1.5;">
                Cảm ơn bạn đã sử dụng RE:SEARCH!
              </p>
            </td>
          </tr>


          <tr>
            <td style="background-color: #f8fafc; padding: 18px 24px; text-align: center; border-top: 1px solid #f1f5f9;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
                Đây là email tự động từ máy chủ <strong style="color: #64748b;">RE:SEARCH</strong> (<a href="https://research.id.vn" target="_blank" style="color: #123f31; text-decoration: none; font-weight: 600;">research.id.vn</a>).<br>
                Nếu cần hỗ trợ, vui lòng liên hệ <a href="mailto:support@research.id.vn" style="color: #123f31; text-decoration: none; font-weight: 600;">support@research.id.vn</a>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
      }),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[EMAIL_ERROR] Resend rejected reset email for ${toEmail} (${res.status}):`, result);
      return false;
    }
    console.log(`[EMAIL_SENT] Resend result for ${toEmail}:`, result);
    return true;
  } catch (err) {
    console.error("[EMAIL_ERROR] Failed to send email via Resend:", err);
    return false;
  }
}

async function sendSupportFeedbackEmail(data) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[FEEDBACK_EMAIL] RESEND_API_KEY is not set. Skipped sending feedback.");
    return false;
  }
  const supportInbox = (process.env.SUPPORT_INBOX_EMAIL || "trong.vukhac.05@gmail.com").trim();
  const safe = (value) => escapeEmailHtml(String(value || ""));
  const attachments = (data.attachments || []).map((file) => ({
    filename: file.filename,
    content: file.content,
    content_type: file.contentType === "image/jpeg" ? "image/jpeg" : "image/webp",
  }));
  const kind = data.type === "suggestion" ? "Góp ý" : "Báo lỗi";
  const subject = `[RE:SEARCH] ${kind}: ${String(data.message).trim().slice(0, 90).replace(/[\r\n]+/g, " ")}`;
  const textBody = [
    `${kind} từ RE:SEARCH`,
    `Phiên bản: ${data.version || ""}`,
    `Người gửi: ${data.name || "Không cung cấp"}`,
    `Email phản hồi: ${data.email || ""}`,
    `Thiết bị/trình duyệt: ${data.device || ""}`,
    "",
    "Nội dung:",
    String(data.message || ""),
    "",
    "Thông tin kỹ thuật:",
    String(data.technical || ""),
  ].join("\n");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "RE:SEARCH <noreply@research.id.vn>",
        to: [supportInbox],
        reply_to: data.email,
        subject,
        text: textBody,
        html: `<h2>${kind} từ RE:SEARCH</h2><p><b>Phiên bản:</b> ${safe(data.version)}</p><p><b>Người gửi:</b> ${safe(data.name) || "Không cung cấp"}</p><p><b>Email phản hồi:</b> ${safe(data.email)}</p><p><b>Thiết bị/trình duyệt:</b> ${safe(data.device)}</p><p><b>Nội dung:</b></p><div style="white-space:pre-wrap">${safe(data.message)}</div><hr><p><b>Thông tin kỹ thuật:</b></p><pre style="white-space:pre-wrap">${safe(data.technical)}</pre>`,
        attachments,
      }),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[FEEDBACK_EMAIL] Resend rejected feedback (${res.status}):`, result);
      return false;
    }
    console.log(`[FEEDBACK_EMAIL_SENT] Resend result:`, result);
    return true;
  } catch (err) {
    console.error("[FEEDBACK_EMAIL] Failed to send feedback:", err);
    return false;
  }
}

function clearSession(request, response) {
  const token = parseCookies(request).research_session;
  if (token)
    db.prepare("DELETE FROM sessions WHERE token_hash=?").run(sha(token));
  const secureAttr = isSecureRequest(request) ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `research_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureAttr}`,
  );
}

function getPostLinkedDocuments(postId) {
  try {
    const rows = db.prepare(`
      SELECT d.id, d.title, d.subtitle, d.format, d.category, d.source_url
      FROM post_documents pd
      JOIN documents d ON d.id = pd.document_id
      WHERE pd.post_id = ?
      ORDER BY pd.sort_order ASC, pd.created_at ASC
    `).all(postId);
    return rows.map(d => ({
      id: Number(d.id),
      title: d.title,
      subtitle: d.subtitle || "",
      format: d.format || "Khác",
      category: d.category || "",
      sourceUrl: d.source_url || ""
    }));
  } catch (e) {
    return [];
  }
}

function serializePost(row, viewer, preloadedDocs) {
  let linkedDocs = preloadedDocs;
  if (!Array.isArray(linkedDocs)) {
    linkedDocs = getPostLinkedDocuments(row.id);
  }
  let fallbackDoc = null;
  if (row.doc_id && row.doc_title) {
    fallbackDoc = {
      id: Number(row.doc_id),
      title: row.doc_title,
      format: row.doc_format || "Khác",
      category: row.doc_category || "",
      sourceUrl: row.doc_source_url || ""
    };
  } else if (row.document_id) {
    try {
      const d = db.prepare("SELECT id, title, subtitle, format, category, source_url FROM documents WHERE id=?").get(row.document_id);
      if (d) {
        fallbackDoc = {
          id: Number(d.id),
          title: d.title,
          subtitle: d.subtitle || "",
          format: d.format || "Khác",
          category: d.category || "",
          sourceUrl: d.source_url || ""
        };
      }
    } catch (e) { }
  }

  if (linkedDocs.length === 0 && fallbackDoc) {
    linkedDocs = [fallbackDoc];
  }
  const primaryDoc = linkedDocs[0] || fallbackDoc || null;

  const community = (row.comm_id || row.community_id) ? {
    id: Number(row.comm_id || row.community_id),
    name: row.comm_name || row.community_name || "",
    slug: row.comm_slug || row.community_slug || "",
    avatar: row.comm_avatar || row.community_avatar || "👥",
    privacy: row.comm_privacy || row.community_privacy || "public",
    keyColor: row.comm_accent_color || "",
    baseColor: row.comm_base_color || "",
    pinnedColor: row.comm_pinned_color || ""
  } : null;

  return {
    id: row.id,
    title: row.title,
    content: row.content,
    topic: row.topic,
    communityId: community ? community.id : null,
    community,
    documentId: primaryDoc ? primaryDoc.id : (row.document_id || null),
    documentIds: linkedDocs.map(d => d.id),
    linkedDocument: primaryDoc,
    linkedDocuments: linkedDocs,
    isAnonymous: Boolean(row.is_anonymous),
    author:
      row.is_anonymous && !isAdmin(viewer)
        ? { displayName: "Sinh viên ẩn danh", initials: "?", streakTier: 0, namecardFrame: "default", avatarFrame: "default", level: null }
        : {
          id: row.author_id,
          displayName: row.display_name,
          initials: row.avatar || getAvatarEmoji(row.display_name),
          role: row.role,
          streakTier: getAuthorStreakTier(row.author_id),
          namecardFrame: row.namecard_frame || "default",
          avatarFrame: row.avatar_frame || "default",
          level: progress.enabled ? (() => { try { return progress.totals(db, row.author_id).level; } catch { return null; } })() : null,
        },
    createdAt: row.created_at.replace(' ', 'T') + 'Z',
    updatedAt: row.updated_at.replace(' ', 'T') + 'Z',
    editedAt: row.edited_at ? row.edited_at.replace(' ', 'T') + 'Z' : null,
    isAuthor: viewer && viewer.id === row.author_id,
    helpfulCount: Number(row.helpful_count),
    responseCount: Number(row.response_count),
    selectedResponseId: row.selected_response_id,
    isPinned: Boolean(row.is_pinned),
    lecturerRecommended: Boolean(row.lecturer_recommended > 0),
    isSaved: Boolean(row.is_saved),
    readCount: Number(row.read_count || 0),
    status: row.status || 'visible',
  };
}
function listPosts(viewer, search = "", communityFilter = null, page = null, mineOnly = false) {
  const needle = `%${search.trim()}%`;
  const viewerId = (viewer && viewer.id != null) ? Number(viewer.id) : null;
  const isAdminOrTa = Boolean(viewer && (viewer.role === 'admin' || viewer.role === 'ta'));

  let commFilterSql = "";
  const params = [needle, needle, needle];

  if (communityFilter && String(communityFilter).trim() !== "" && String(communityFilter).trim() !== "all") {
    const cf = String(communityFilter).trim();
    commFilterSql = " AND (comm.slug = ? OR comm.id = ?)";
    params.push(cf, Number(cf) || 0);
  }

  if (!commFilterSql && !mineOnly && !isAdminOrTa) commFilterSql = " AND COALESCE(comm.is_hidden,0)=0";
  if (mineOnly) {
    if (viewerId === null) return [];
    commFilterSql += " AND p.author_id = ?";
    params.push(viewerId);
  }

  if (page?.topic) {
    const firstTopic = String(page.topic).split(",")[0].trim();
    commFilterSql += " AND (p.topic = ? OR instr(', ' || p.topic || ', ', ', ' || ? || ', ') > 0) AND p.id<>?";
    params.push(page.topic, firstTopic, page.exclude);
  }
  const privacySql = `
    AND (
      p.community_id IS NULL
      OR comm.privacy IN ('public', 'restricted')
      OR (
        comm.privacy = 'private'
        AND (
          ? = 1
          OR (? IS NOT NULL AND p.author_id = ?)
          OR (? IS NOT NULL AND EXISTS (SELECT 1 FROM community_members cm WHERE cm.community_id = p.community_id AND cm.user_id = ? AND (cm.status IS NULL OR cm.status = 'active')))
        )
      )
    )
  `;
  params.push(isAdminOrTa ? 1 : 0, viewerId, viewerId, viewerId, viewerId);

  const pinOrder = page ? "(p.is_pinned=1 AND p.community_id IS NULL)" : "p.is_pinned";
  let cursorSql = "";
  if (page?.before) {
    cursorSql = ` AND (${pinOrder},p.created_at,p.id) < (?,?,?)`;
    params.push(...page.before);
  }
  const rows = db
    .prepare(
      `SELECT p.*,
              u.display_name, u.avatar, u.role, u.namecard_frame, u.avatar_frame,
              doc.id as doc_id, doc.title as doc_title, doc.format as doc_format, doc.category as doc_category, doc.source_url as doc_source_url,
              comm.id as comm_id, comm.name as comm_name, comm.slug as comm_slug, comm.avatar as comm_avatar, comm.privacy as comm_privacy, comm.accent_color as comm_accent_color, comm.base_color as comm_base_color, comm.pinned_color as comm_pinned_color,
              (SELECT coalesce(sum(vote_value),0) FROM votes v WHERE v.target_type='post' AND v.target_id=p.id) helpful_count,
              (SELECT count(*) FROM responses r WHERE r.post_id=p.id AND r.status='visible') response_count,
              (SELECT count(*) FROM votes v JOIN users vu ON vu.id=v.user_id WHERE v.target_type='post' AND v.target_id=p.id AND v.vote_value > 0 AND vu.role='lecturer') lecturer_recommended
       FROM posts p
       JOIN users u ON u.id=p.author_id
       LEFT JOIN documents doc ON doc.id=p.document_id
       LEFT JOIN communities comm ON comm.id=p.community_id
       WHERE p.status='visible' AND (p.title LIKE ? OR p.content LIKE ? OR p.topic LIKE ?)
       ${commFilterSql}
       ${privacySql}
       ${cursorSql} ORDER BY ${pinOrder} DESC, p.created_at DESC, p.id DESC ${page ? "LIMIT 6" : ""}`,
    )
    .all(...params);

  if (rows.length === 0) return [];
  const postIds = rows.map(r => r.id);
  const docMap = new Map();
  try {
    const placeholders = postIds.map(() => '?').join(',');
    const pDocs = db.prepare(`
      SELECT pd.post_id, d.id, d.title, d.format, d.category, d.source_url
      FROM post_documents pd
      JOIN documents d ON d.id = pd.document_id
      WHERE pd.post_id IN (${placeholders})
      ORDER BY pd.sort_order ASC, pd.created_at ASC
    `).all(...postIds);
    for (const pd of pDocs) {
      if (!docMap.has(pd.post_id)) docMap.set(pd.post_id, []);
      docMap.get(pd.post_id).push({
        id: Number(pd.id),
        title: pd.title,
        format: pd.format || "Khác",
        category: pd.category || "",
        sourceUrl: pd.source_url || ""
      });
    }
  } catch (e) { }

  return rows.map((r) => serializePost(r, viewer, docMap.get(r.id)));
}
function bootstrapAdmin() {
  const email = process.env.RESEARCH_INITIAL_ADMIN_EMAIL;
  const password = process.env.RESEARCH_INITIAL_ADMIN_PASSWORD;
  if (
    !email ||
    !password ||
    db.prepare("SELECT count(*) count FROM users").get().count
  )
    return;
  if (password.length < 12)
    throw new Error(
      "RESEARCH_INITIAL_ADMIN_PASSWORD phải có ít nhất 12 ký tự.",
    );
  db.prepare(
    "INSERT INTO users(email,password_hash,display_name,role) VALUES (?,?,?,?)",
  ).run(
    email,
    hashPassword(password),
    process.env.RESEARCH_INITIAL_ADMIN_NAME || "TA Quản trị",
    "admin",
  );
  console.log(`Đã tạo TA/Admin đầu tiên: ${email}`);
}
if (!progress.trial) bootstrapAdmin();
else {
  progress.atomic(db,()=>{
    const email = "guide@research.invalid";
    const owner = db.prepare("SELECT id FROM users WHERE email=?").get(email);
    const guide = owner?.id ?? db.prepare("INSERT INTO users(email,password_hash,display_name,role) VALUES(?,?,?,?)").run(email,hashPassword(crypto.randomUUID()),"RE:SEARCH","member").lastInsertRowid;
    const url = "/public/assets/points/guide.html";
    if (!db.prepare("SELECT 1 FROM documents WHERE source_url=?").get(url)) {
      db.prepare("INSERT INTO documents(submitted_by,title,description,source_url,category,format,status) VALUES(?,?,?,?,?,?,?)")
        .run(guide,"Mỗi lần đóng góp, bạn nhận được gì?","Tìm hiểu XP, RP và AP trong Sổ tay khám phá.",url,"reference","HTML","approved");
    }
    if (!owner) {
      db.prepare("INSERT INTO posts(author_id,title,content,topic) VALUES(?,?,?,?)").run(guide,"Bắt đầu hành trình khám phá","<p>Trong bản thử nghiệm, hãy lưu bài viết này để quay lại từ Tài khoản. Đọc đủ một phút để hoàn thành nhiệm vụ đầu tiên trên diễn đàn.</p><p>Bạn có thể mở Sổ tay khám phá để xem XP, số dư RP và tiến độ đóng góp trong ngày. Mỗi AP hợp lệ tạo 5 RP. Khi đạt trần 15 AP, bạn vẫn có thể nhận XP và phần thưởng Arena.</p>","Thảo luận chung");
    }
  });
  bootstrapTrialAdmin();
}
function bootstrapTrialAdmin() {
  try {
    const email = "admin@research.local";
    const pwHash = hashPassword("Admin123!");
    let row = db.prepare("SELECT id FROM users WHERE email=?").get(email);
    let adminId;
    if (!row) {
      adminId = Number(
        db.prepare("INSERT INTO users(email,password_hash,display_name,role,last_active_at) VALUES(?,?,?,?,?)")
          .run(email, pwHash, "Quản trị RE:SEARCH", "admin", Date.now()).lastInsertRowid
      );
      console.log("Đã tạo tài khoản Admin local: admin@research.local / Admin123!");
    } else {
      adminId = Number(row.id);
      db.prepare("UPDATE users SET password_hash=?, display_name=?, role='admin' WHERE id=?").run(pwHash, "Quản trị RE:SEARCH", adminId);
    }
    const hasTable = (name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    if (hasTable("reward_log")) {
      const hasSeed = db.prepare("SELECT 1 FROM reward_log WHERE user_id=? AND source='trial_admin_seed'").get(adminId);
      if (!hasSeed) {
        db.prepare("INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,?,?,?,?,?,0,0)")
          .run(adminId, "trial_admin_seed", "Cấp tài nguyên Admin local", today, 250000, 50000);
      }
      for (const s of ["intro:feed","intro:post","intro:profile","intro:submit","intro:doc","intro:library","intro:community","intro:study","intro:arena","intro:explore"]) {
        if (!db.prepare("SELECT 1 FROM reward_log WHERE user_id=? AND source=?").get(adminId, s)) {
          db.prepare("INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,?,?,?,0,0,0,0)")
            .run(adminId, s, "Mở khóa Admin", today);
        }
      }
    }
    if (hasTable("user_memberships")) {
      const ms = db.prepare("SELECT user_id, red_rp FROM user_memberships WHERE user_id=?").get(adminId);
      if (!ms) {
        db.prepare("INSERT INTO user_memberships(user_id,red_rp,days_remaining,total_days_granted,total_days_claimed) VALUES(?,5000,30,30,0)").run(adminId);
      } else if (Number(ms.red_rp || 0) < 5000) {
        db.prepare("UPDATE user_memberships SET red_rp=5000, days_remaining=MAX(days_remaining,30) WHERE user_id=?").run(adminId);
      }
    }
    if (hasTable("user_chest_wallet")) {
      const cw = db.prepare("SELECT user_id, keys_count FROM user_chest_wallet WHERE user_id=?").get(adminId);
      if (!cw) {
        db.prepare("INSERT INTO user_chest_wallet(user_id,keys_count) VALUES(?,100)").run(adminId);
      } else if (Number(cw.keys_count || 0) < 100) {
        db.prepare("UPDATE user_chest_wallet SET keys_count=100 WHERE user_id=?").run(adminId);
      }
    }
    if (hasTable("shelf_purchases")) {
      const bt = db.prepare("SELECT qty FROM shelf_purchases WHERE user_id=? AND sku='blind_tickets_bonus'").get(adminId);
      if (!bt) {
        db.prepare("INSERT INTO shelf_purchases(user_id,sku,qty) VALUES(?, 'blind_tickets_bonus', 50)").run(adminId);
      } else if (Number(bt.qty || 0) < 50) {
        db.prepare("UPDATE shelf_purchases SET qty=50 WHERE user_id=? AND sku='blind_tickets_bonus'").run(adminId);
      }
    }
  } catch (e) {
    console.warn("bootstrapTrialAdmin warning:", e.message);
  }
}

const AUDIO_CDN_BASE = "https://research-audio.research-media.workers.dev";
const AUDIO_TRACK_URLS = {
  env_1: `${AUDIO_CDN_BASE}/env_1.mp3`,
  env_2: `${AUDIO_CDN_BASE}/env_2.mp3`,
  env_3: `${AUDIO_CDN_BASE}/env_3.mp3`,
  env_4: `${AUDIO_CDN_BASE}/env_4.mp3`,

  mix_1: `${AUDIO_CDN_BASE}/mix_1.mp3`,
  mix_2: `${AUDIO_CDN_BASE}/mix_2.mp3`,
  mix_3: `${AUDIO_CDN_BASE}/mix_3.mp3`,
  mix_4: `${AUDIO_CDN_BASE}/mix_4.mp3`,
  mix_5: `${AUDIO_CDN_BASE}/mix_5.mp3`,
  mix_6: `${AUDIO_CDN_BASE}/mix_6.mp3`,
  mix_7: `${AUDIO_CDN_BASE}/mix_7.mp3`,
  mix_8: `${AUDIO_CDN_BASE}/mix_8.mp3`,
  mix_9: `${AUDIO_CDN_BASE}/mix_9.mp3`,

  music_1: `${AUDIO_CDN_BASE}/music_1.mp3`,
  music_2: `${AUDIO_CDN_BASE}/music_2.mp3`,
  music_3: `${AUDIO_CDN_BASE}/music_3.mp3`,
  music_4: `${AUDIO_CDN_BASE}/music_4.mp3`,

  arena_music_1: `${AUDIO_CDN_BASE}/arena_music_1.mp3`,
  arena_music_2: `${AUDIO_CDN_BASE}/arena_music_2.mp3`,
  arena_music_3: `${AUDIO_CDN_BASE}/arena_music_3.mp3`,
  christmas: `${AUDIO_CDN_BASE}/christmas.mp3`,
  sunday_award: `${AUDIO_CDN_BASE}/sunday-award.mp3`
};

function streamAudioTrack(request, response, trackId) {
  const targetUrl = AUDIO_TRACK_URLS[trackId];
  if (!targetUrl) {
    return error(response, 404, "Không tìm thấy tệp âm thanh.");
  }

  response.writeHead(302, {
    Location: targetUrl,
    "Cache-Control": "public, max-age=86400",
    "X-Content-Type-Options": "nosniff"
  });
  response.end();
}


let simulatedTimeOffsetMs = 0;

function getVietnamNow() {
  const effectiveMs = Date.now() + simulatedTimeOffsetMs;
  return new Date(new Date(effectiveMs).toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
}

function getVietnamRealNow() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
}

function getVietnamTimestampMs() {
  return Date.now() + simulatedTimeOffsetMs;
}

function formatYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDMY(date) {
  if (!date) return "";
  if (typeof date === "string" && date.includes("-")) {
    const parts = date.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const d = new Date(date);
  if (isNaN(d.getTime())) return String(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}


const CHRISTMAS_2026_START_YMD = "2026-11-11";
const CHRISTMAS_2026_END_YMD = "2026-12-31";
const CHRISTMAS_2026_EXPIRES_AT = "2026-12-31T23:59:59+07:00";

// Sự kiện Giáng sinh 2026 đã lưu trữ sang nhánh event/christmas-2026.
// Giữ nguyên bảng christmas_tree_ornaments & GET /api/christmas-tree để Quả cầu Noel 2026 trong Thư viện cá nhân hiển thị đủ trang trí.
function isChristmas2026Window() {
  return false;
}

function isChristmas2026Expired() {
  return true;
}

const recordedEventLoginCache = new Set();

function recordEventLoginDay(userId, eventId = "phep_mau_mua_dong") {
  if (!userId) return 0;
  const vnNow = getVietnamNow();
  const ymd = formatYMD(vnNow);
  if (ymd >= CHRISTMAS_2026_START_YMD && ymd <= CHRISTMAS_2026_END_YMD) {
    const cacheKey = `${userId}:${eventId}:${ymd}`;
    if (!recordedEventLoginCache.has(cacheKey)) {
      db.prepare(`
        INSERT OR IGNORE INTO user_event_login_days (user_id, event_id, login_date)
        VALUES (?, ?, ?)
      `).run(userId, eventId, ymd);
      recordedEventLoginCache.add(cacheKey);
      if (recordedEventLoginCache.size > 10000) recordedEventLoginCache.clear();
    }
  }
  return getEventLoginDaysCount(userId, eventId);
}

function getEventLoginDaysCount(userId, eventId = "phep_mau_mua_dong") {
  if (!userId) return 0;
  const row = db.prepare(`
    SELECT COUNT(*) AS cnt
    FROM user_event_login_days
    WHERE user_id = ? AND event_id = ? AND login_date >= ? AND login_date <= ?
  `).get(userId, eventId, CHRISTMAS_2026_START_YMD, CHRISTMAS_2026_END_YMD);
  return Number(row?.cnt || 0);
}

const LIMITED_COVER_IDS = new Set(["ton_vinh_phai_dep", "bua_tiec_ma_mi", "chinh_phuc_bau_troi", "phep_mau_mua_dong", "thao_nguyen_ky_bi", "luu_thuy_lap_lanh"]);
const LIMITED_FRAME_IDS = new Set(["ton_vinh_phai_dep", "bua_tiec_ma_mi", "chinh_phuc_bau_troi", "phep_mau_mua_dong", "thao_nguyen_ky_bi", "luu_thuy_lap_lanh"]);

const STREAK_PERK_ITEMS = [
  { minStreak: 3, graceDays: 3, frameId: "leaves", coverId: "khu_rung_tri_thuc" },
  { minStreak: 7, graceDays: 7, frameId: "sakura", coverId: "mua_anh_dao_no" },
  { minStreak: 14, graceDays: 14, frameId: "ice", coverId: "vuong_quoc_mua_dong" },
  { minStreak: 30, graceDays: 30, frameId: "stars", coverId: "tinh_tu_sao_troi" },
  { minStreak: 50, graceDays: 45, frameId: "gold", coverId: "ky_nguyen_hoang_kim", customCover: true },
  { minStreak: 100, graceDays: 60, frameId: "thung_lung_suong_thu", coverId: "thung_lung_suong_thu" },
  { minStreak: 200, graceDays: 90, frameId: "thien_ha_huyen_ao", coverId: "thien_ha_huyen_ao" },
  { minStreak: 365, graceDays: 120, frameId: "pha_le_hoang_gia", coverId: "pha_le_hoang_gia" },
];

const STREAK_FRAME_IDS = new Set(STREAK_PERK_ITEMS.map(p => p.frameId));
const STREAK_COVER_IDS = new Set(STREAK_PERK_ITEMS.map(p => p.coverId));
const AVATAR_STREAK_PERK_MAP = new Map([
  ["streak_2", "sakura"],
  ["streak_3", "ice"],
  ["streak_4", "stars"],
  ["streak_5", "gold"],
  ["streak_6", "thung_lung_suong_thu"],
  ["streak_7", "thien_ha_huyen_ao"],
  ["streak_8", "pha_le_hoang_gia"],
]);

function getCustomUploadCooldownDays(streak) {
  const value = Number(streak) || 0;
  if (value >= 365) return 7;
  if (value >= 200) return 14;
  if (value >= 100) return 21;
  return 28;
}

const LIMITED_THEMES = [
  {
    id: "ton_vinh_phai_dep",
    name: "Tôn vinh phái đẹp",
    coverId: "ton_vinh_phai_dep",
    frameId: "ton_vinh_phai_dep",
    durationDays: 30,
    isEligible: (vnDate) => {
      const m = vnDate.getMonth() + 1;
      const d = vnDate.getDate();
      if (m === 10 && d >= 19 && d <= 21) return true;
      if (m === 3 && d >= 7 && d <= 9) return true;
      return false;
    }
  },
  {
    id: "bua_tiec_ma_mi",
    name: "Bữa tiệc ma mị",
    coverId: "bua_tiec_ma_mi",
    frameId: "bua_tiec_ma_mi",
    durationDays: 30,
    isEligible: (vnDate) => {
      const m = vnDate.getMonth() + 1;
      const d = vnDate.getDate();
      if (m === 10 && d >= 26 && d <= 31) return true;
      if (m === 11 && d === 1) return true;
      return false;
    }
  },
  {
    id: "chinh_phuc_bau_troi",
    name: "Chinh phục bầu trời",
    coverId: "chinh_phuc_bau_troi",
    frameId: "chinh_phuc_bau_troi",
    durationDays: 30,
    isEligible: () => false,
    isSeasonReward: true
  },
  {
    id: "phep_mau_mua_dong",
    name: "Phép màu mùa đông",
    coverId: "phep_mau_mua_dong",
    frameId: "phep_mau_mua_dong",
    fixedExpiresAt: CHRISTMAS_2026_EXPIRES_AT,
    isEligible: (vnDate, userId) => {
      if (!isChristmas2026Window(vnDate)) return false;
      return getEventLoginDaysCount(userId, "phep_mau_mua_dong") >= 3;
    }
  },
  {
    id: "thao_nguyen_ky_bi",
    name: "Thảo nguyên kỳ bí",
    coverId: "thao_nguyen_ky_bi",
    frameId: "thao_nguyen_ky_bi",
    isEligible: () => false,
    isExchangeEvent: true
  },
  {
    id: "luu_thuy_lap_lanh",
    name: "Lưu thuỷ lấp lánh",
    coverId: "luu_thuy_lap_lanh",
    frameId: "luu_thuy_lap_lanh",
    isEligible: () => false,
    isExchangeEvent: true
  }
];

// Clear retired selections only. Keep unrelated cosmetics and purchase history.
db.exec(`
  UPDATE users SET namecard_frame='none' WHERE namecard_frame='khoi_nguyen';
  UPDATE users SET cover_image='default' WHERE cover_image='khoi_nguyen';
  UPDATE users SET avatar_frame='default' WHERE avatar_frame IN
    ('khoi_nguyen','ton_vinh_phai_dep','bua_tiec_ma_mi','chinh_phuc_bau_troi',
     'phep_mau_mua_dong','thao_nguyen_ky_bi','luu_thuy_lap_lanh')
    OR avatar_frame GLOB 'streak_[2-8]';
`);

const ARENA_SEASONS = [
  {
    code: "AS1",
    label: "Mùa AS1",
    title: "Chinh phục bầu trời",
    startMs: Date.parse("2026-10-05T00:00:00+07:00"),
    endExclusiveMs: Date.parse("2026-12-21T00:00:00+07:00"),
    coverId: "chinh_phuc_bau_troi",
    frameId: "chinh_phuc_bau_troi",
    studyBgKey: "sky_observatory"
  }
];

function activeArenaSeason(now = Date.now()) {
  return ARENA_SEASONS.find(s => s.startMs <= now && now < s.endExclusiveMs);
}

function previousArenaSeason(now = Date.now()) {
  return ARENA_SEASONS.filter(s => s.endExclusiveMs <= now)
    .sort((a,b) => b.endExclusiveMs - a.endExclusiveMs)[0];
}

function toSqlUtcDateTime(ms) {
  return new Date(ms).toISOString().replace("T", " ").substring(0, 19);
}

function checkAndGrantArenaSkyLimitedItems(userId, vnNow) {
  return;
}

function syncUserStreakPerkItems(userId, vnNow = getVietnamNow()) {
  if (!userId) return;
  const userRow = db.prepare("SELECT id, role FROM users WHERE id=?").get(userId);
  if (!userRow) return;
  const isPrivileged = userRow.role === "admin" || userRow.role === "ta";

  const streakInfo = calculateUserStreak(userId);
  const curStreak = Number(streakInfo?.streak || 0);
  const nowMs = vnNow.getTime();

  for (const perk of STREAK_PERK_ITEMS) {
    if (isPrivileged || curStreak >= perk.minStreak) {
      const expiresAt = new Date(nowMs + perk.graceDays * 24 * 60 * 60 * 1000).toISOString();
      const unlockedAt = vnNow.toISOString();

      const itemsToSync = [
        { type: "frame", id: perk.frameId },
        { type: "cover", id: perk.coverId }
      ];
      if (perk.customCover) {
        itemsToSync.push({ type: "custom_cover", id: "custom_upload" });
      }

      for (const it of itemsToSync) {
        if (progress.enabled && (it.type !== "frame" || it.id === "leaves")) continue;
        const existing = db.prepare(
          "SELECT expires_at FROM user_limited_items WHERE user_id=? AND item_type=? AND item_id=?"
        ).get(userId, it.type, it.id);

        if (!existing) {
          db.prepare(`
            INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at)
            VALUES (?, ?, ?, ?, ?)
          `).run(userId, it.type, it.id, unlockedAt, expiresAt);
        } else {
          db.prepare(`
            UPDATE user_limited_items
            SET expires_at=?
            WHERE user_id=? AND item_type=? AND item_id=?
          `).run(expiresAt, userId, it.type, it.id);
        }
      }
    }
  }
}

function memberFrameActive(userId) {
  const row = db.prepare("SELECT expires_at, days_remaining FROM user_memberships WHERE user_id=?").get(userId);
  return handbook.membershipActive(row);
}

function checkAndRevertExpiredUserDecorations(userId) {
  if (!userId) return;
  const userRow = db.prepare("SELECT id, role, cover_image, namecard_frame, avatar_frame FROM users WHERE id=?").get(userId);
  if (!userRow) return;

  if (userRow.namecard_frame === "rose_member" && !memberFrameActive(userId)) {
    db.prepare("UPDATE users SET namecard_frame='none' WHERE id=? AND namecard_frame='rose_member'").run(userId);
    userRow.namecard_frame = "none";
  }
  if (userRow.role === "admin" || userRow.role === "ta") return;

  const limitedStatus = getUserLimitedItemsStatus(userId);
  let updated = false;
  let newFrame = userRow.namecard_frame;
  let newAvatarFrame = userRow.avatar_frame;
  let newCover = userRow.cover_image;

  if (LIMITED_FRAME_IDS.has(userRow.namecard_frame) || STREAK_FRAME_IDS.has(userRow.namecard_frame)) {
    const frameStatus = limitedStatus.frames[userRow.namecard_frame];
    if (!frameStatus || !frameStatus.isUnlocked) {
      newFrame = "none";
      updated = true;
    }
  }

  if (AVATAR_STREAK_PERK_MAP.has(userRow.avatar_frame)) {
    const mappedFrameId = AVATAR_STREAK_PERK_MAP.get(userRow.avatar_frame);
    const avatarFrameStatus = limitedStatus.frames[mappedFrameId];
    if (!avatarFrameStatus || !avatarFrameStatus.isUnlocked) {
      newAvatarFrame = "default";
      updated = true;
    }
  } else if (LIMITED_FRAME_IDS.has(userRow.avatar_frame) || STREAK_FRAME_IDS.has(userRow.avatar_frame)) {
    const avatarFrameStatus = limitedStatus.frames[userRow.avatar_frame];
    if (!avatarFrameStatus || !avatarFrameStatus.isUnlocked) {
      newAvatarFrame = "default";
      updated = true;
    }
  }

  if (LIMITED_COVER_IDS.has(userRow.cover_image) || STREAK_COVER_IDS.has(userRow.cover_image)) {
    const coverStatus = limitedStatus.covers[userRow.cover_image];
    if (!coverStatus || !coverStatus.isUnlocked) {
      newCover = "default";
      updated = true;
    }
  } else if (userRow.cover_image && (/^(?:data:image\/|http)/.test(userRow.cover_image) || userRow.cover_image.startsWith("/api/namecard-cover/"))) {
    if (!limitedStatus.canUploadCustomCover) {
      newCover = "default";
      updated = true;
    }
  }

  if (updated) {
    db.prepare("UPDATE users SET namecard_frame=?, avatar_frame=?, cover_image=?, updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .run(newFrame, newAvatarFrame, newCover, userId);
    if (newCover !== userRow.cover_image) void discardStoredCover(userRow.cover_image);
  }
}

function sweepExpiredUserDecorations() {
  try {
    const usersWithSpecial = db.prepare(`
      SELECT id FROM users 
      WHERE namecard_frame='rose_member' OR role NOT IN ('admin', 'ta')
        AND (
          namecard_frame IN ('ton_vinh_phai_dep', 'bua_tiec_ma_mi', 'chinh_phuc_bau_troi', 'phep_mau_mua_dong', 'thao_nguyen_ky_bi', 'luu_thuy_lap_lanh', 'leaves', 'sakura', 'ice', 'stars', 'gold', 'thung_lung_suong_thu', 'thien_ha_huyen_ao', 'pha_le_hoang_gia')
          OR avatar_frame IN ('ton_vinh_phai_dep', 'bua_tiec_ma_mi', 'chinh_phuc_bau_troi', 'phep_mau_mua_dong', 'thao_nguyen_ky_bi', 'luu_thuy_lap_lanh', 'leaves', 'sakura', 'ice', 'stars', 'gold', 'thung_lung_suong_thu', 'thien_ha_huyen_ao', 'pha_le_hoang_gia', 'streak_2', 'streak_3', 'streak_4', 'streak_5', 'streak_6', 'streak_7', 'streak_8')
          OR cover_image IN ('ton_vinh_phai_dep', 'bua_tiec_ma_mi', 'chinh_phuc_bau_troi', 'phep_mau_mua_dong', 'thao_nguyen_ky_bi', 'luu_thuy_lap_lanh', 'khu_rung_tri_thuc', 'mua_anh_dao_no', 'vuong_quoc_mua_dong', 'tinh_tu_sao_troi', 'ky_nguyen_hoang_kim', 'thung_lung_suong_thu', 'thien_ha_huyen_ao', 'pha_le_hoang_gia')
          OR cover_image LIKE 'data:image/%'
          OR cover_image LIKE '/api/namecard-cover/%'
        )
    `).all();

    for (const u of usersWithSpecial) {
      checkAndRevertExpiredUserDecorations(u.id);
    }
  } catch (err) {
    console.error("Lỗi quét thu hồi namecard hết hạn:", err);
  }
}

function checkAndGrantLimitedItems(userId) {
  if (!userId) return;
  const vnNow = getVietnamNow();

  for (const theme of LIMITED_THEMES) {
    if (typeof theme.isEligible === "function" && theme.isEligible(vnNow, userId)) {
      const expiresAt = theme.fixedExpiresAt
        ? theme.fixedExpiresAt
        : new Date(vnNow.getTime() + theme.durationDays * 24 * 60 * 60 * 1000).toISOString();
      const unlockedAt = new Date(getVietnamTimestampMs()).toISOString();

      const itemsToGrant = [
        { type: "frame", id: theme.frameId },
        { type: "cover", id: theme.coverId }
      ];

      for (const item of itemsToGrant) {
        const existing = db.prepare(
          "SELECT expires_at FROM user_limited_items WHERE user_id=? AND item_type=? AND item_id=?"
        ).get(userId, item.type, item.id);

        if (!existing) {
          db.prepare(`
            INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at)
            VALUES (?, ?, ?, ?, ?)
          `).run(userId, item.type, item.id, unlockedAt, expiresAt);
        } else {
          if (new Date(expiresAt) > new Date(existing.expires_at)) {
            db.prepare(`
              UPDATE user_limited_items
              SET expires_at=?
              WHERE user_id=? AND item_type=? AND item_id=?
            `).run(expiresAt, userId, item.type, item.id);
          }
        }
      }
    }
  }

  checkAndGrantArenaSkyLimitedItems(userId, vnNow);

  syncUserStreakPerkItems(userId, vnNow);

  checkAndRevertExpiredUserDecorations(userId);
}

function getUserLimitedItemsStatus(userId) {
  if (!userId) return { frames: {}, covers: {}, canUploadCustomCover: false, customCoverRemainingDays: 0, customCoverMaintaining: false };

  const userRow = db.prepare("SELECT role, custom_cover_last_changed, custom_study_bg_last_changed, custom_cover_cooldown_days, custom_study_bg_cooldown_days, m.expires_at, m.days_remaining FROM users u LEFT JOIN user_memberships m ON m.user_id=u.id WHERE u.id=?").get(userId);
  const isPrivileged = userRow && (userRow.role === "admin" || userRow.role === "ta");

  const streakInfo = calculateUserStreak(userId);
  const curStreak = Number(streakInfo?.streak || 0);
  const eligibleStreak = Math.max(curStreak, getUserMaxStreak(userId));
  const currentTierCooldownDays = !isPrivileged && curStreak >= 50 ? getCustomUploadCooldownDays(curStreak) : 0;
  const coverLastChanged = Number(userRow?.custom_cover_last_changed || 0);
  const bgLastChanged = Number(userRow?.custom_study_bg_last_changed || 0);
  const coverCooldownAtLastChange = Number(userRow?.custom_cover_cooldown_days) || currentTierCooldownDays || 28;
  const bgCooldownAtLastChange = Number(userRow?.custom_study_bg_cooldown_days) || currentTierCooldownDays || 28;
  const coverRemainingMs = coverLastChanged && !isPrivileged ? Math.max(0, coverCooldownAtLastChange * 86400000 - (Date.now() - coverLastChanged)) : 0;
  const bgRemainingMs = bgLastChanged && !isPrivileged ? Math.max(0, bgCooldownAtLastChange * 86400000 - (Date.now() - bgLastChanged)) : 0;
  const coverCooldownDays = isPrivileged ? 0 : (coverRemainingMs > 0 ? coverCooldownAtLastChange : (currentTierCooldownDays || coverCooldownAtLastChange));
  const bgCooldownDays = isPrivileged ? 0 : (bgRemainingMs > 0 ? bgCooldownAtLastChange : (currentTierCooldownDays || bgCooldownAtLastChange));

  const rows = db.prepare(
    "SELECT item_type, item_id, unlocked_at, expires_at FROM user_limited_items WHERE user_id=?"
  ).all(userId);
  const vnNow = getVietnamNow();
  const now = getVietnamTimestampMs();
  const xmasLoginDays = getEventLoginDaysCount(userId, "phep_mau_mua_dong");
  const xmasExpired = isChristmas2026Expired(vnNow);
  const res = {
    frames: { rose_member: { isUnlocked: handbook.membershipActive(userRow) } },
    covers: {},
    canUploadCustomCover: false,
    customCoverRemainingDays: 0,
    customCoverMaintaining: false,
    customCoverCooldownDays: coverCooldownDays,
    customCoverCooldownRemainingDays: Math.ceil(coverRemainingMs / 86400000),
    canChangeCustomCover: false,
    customStudyBackgroundEligible: isPrivileged || curStreak >= 50,
    customStudyBackgroundCooldownDays: bgCooldownDays,
    customStudyBackgroundCooldownRemainingDays: Math.ceil(bgRemainingMs / 86400000),
    canChangeCustomStudyBackground: (isPrivileged || eligibleStreak >= 50) && bgRemainingMs === 0,
    eventProgress: {
      phep_mau_mua_dong: {
        loginDays: xmasLoginDays,
        requiredDays: 3,
        isExpired: xmasExpired,
        isWindowActive: isChristmas2026Window(vnNow),
        expiresAt: CHRISTMAS_2026_EXPIRES_AT
      }
    }
  };

  const rowMap = new Map();
  for (const r of rows) {
    rowMap.set(`${r.item_type}:${r.item_id}`, r);
  }

  for (const theme of LIMITED_THEMES) {
    const isSeasonItem = theme.id === "chinh_phuc_bau_troi";
    const isFixedThemeExpired = Boolean(theme.fixedExpiresAt) && (new Date(theme.fixedExpiresAt).getTime() <= now);
    const frameRow = rowMap.get(`frame:${theme.frameId}`);
    if (isPrivileged || (frameRow && (frameRow.expires_at === null || String(frameRow.expires_at).startsWith("2099-")))) {
      res.frames[theme.frameId] = { isUnlocked: true, expiresAt: null, remainingDays: 9999, isPermanent: true, isMaintaining: false, ...(isSeasonItem ? { isSeasonReward: true } : {}) };
    } else if (frameRow && !isFixedThemeExpired) {
      const expTime = new Date(frameRow.expires_at).getTime();
      const isUnlocked = expTime > now;
      const remainingDays = isUnlocked ? Math.ceil((expTime - now) / (24 * 60 * 60 * 1000)) : 0;
      res.frames[theme.frameId] = { isUnlocked, expiresAt: frameRow.expires_at, remainingDays, isPermanent: false, isMaintaining: false, ...(isSeasonItem ? { isSeasonReward: true, isLocked: !isUnlocked } : {}) };
    } else {
      res.frames[theme.frameId] = { isUnlocked: false, expiresAt: frameRow?.expires_at || null, remainingDays: 0, isPermanent: false, isMaintaining: false, ...(isSeasonItem ? { isLocked: true, isSeasonReward: true } : {}) };
    }

    const coverRow = rowMap.get(`cover:${theme.coverId}`);
    if (isPrivileged || (coverRow && (coverRow.expires_at === null || String(coverRow.expires_at).startsWith("2099-")))) {
      res.covers[theme.coverId] = { isUnlocked: true, expiresAt: null, remainingDays: 9999, isPermanent: true, isMaintaining: false, ...(isSeasonItem ? { isSeasonReward: true } : {}) };
    } else if (coverRow && !isFixedThemeExpired) {
      const expTime = new Date(coverRow.expires_at).getTime();
      const isUnlocked = expTime > now;
      const remainingDays = isUnlocked ? Math.ceil((expTime - now) / (24 * 60 * 60 * 1000)) : 0;
      res.covers[theme.coverId] = { isUnlocked, expiresAt: coverRow.expires_at, remainingDays, isPermanent: false, isMaintaining: false, ...(isSeasonItem ? { isSeasonReward: true, isLocked: !isUnlocked } : {}) };
    } else {
      res.covers[theme.coverId] = { isUnlocked: false, expiresAt: coverRow?.expires_at || null, remainingDays: 0, isPermanent: false, isMaintaining: false, ...(isSeasonItem ? { isLocked: true, isSeasonReward: true } : {}) };
    }
  }

  for (const perk of STREAK_PERK_ITEMS) {
    const isMaintaining = isPrivileged || curStreak >= perk.minStreak;

    const frameRow = rowMap.get(`frame:${perk.frameId}`);
    if (isPrivileged) {
      res.frames[perk.frameId] = { isUnlocked: true, expiresAt: null, remainingDays: 9999, isPermanent: true, isMaintaining: true, minDays: perk.minStreak, graceDays: perk.graceDays };
    } else if (isMaintaining) {
      res.frames[perk.frameId] = { isUnlocked: true, expiresAt: frameRow?.expires_at, remainingDays: perk.graceDays, isPermanent: false, isMaintaining: true, minDays: perk.minStreak, graceDays: perk.graceDays };
    } else if (frameRow) {
      const expTime = new Date(frameRow.expires_at).getTime();
      const isUnlocked = expTime > now;
      const remainingDays = isUnlocked ? Math.ceil((expTime - now) / (24 * 60 * 60 * 1000)) : 0;
      res.frames[perk.frameId] = { isUnlocked, expiresAt: frameRow.expires_at, remainingDays, isPermanent: false, isMaintaining: false, minDays: perk.minStreak, graceDays: perk.graceDays };
    } else {
      res.frames[perk.frameId] = { isUnlocked: false, expiresAt: null, remainingDays: 0, isPermanent: false, isMaintaining: false, minDays: perk.minStreak, graceDays: perk.graceDays };
    }

    const coverRow = rowMap.get(`cover:${perk.coverId}`);
    if (isPrivileged) {
      res.covers[perk.coverId] = { isUnlocked: true, expiresAt: null, remainingDays: 9999, isPermanent: true, isMaintaining: true, minDays: perk.minStreak, graceDays: perk.graceDays };
    } else if (isMaintaining) {
      res.covers[perk.coverId] = { isUnlocked: true, expiresAt: coverRow?.expires_at, remainingDays: perk.graceDays, isPermanent: false, isMaintaining: true, minDays: perk.minStreak, graceDays: perk.graceDays };
    } else if (coverRow) {
      const expTime = new Date(coverRow.expires_at).getTime();
      const isUnlocked = expTime > now;
      const remainingDays = isUnlocked ? Math.ceil((expTime - now) / (24 * 60 * 60 * 1000)) : 0;
      res.covers[perk.coverId] = { isUnlocked, expiresAt: coverRow.expires_at, remainingDays, isPermanent: false, isMaintaining: false, minDays: perk.minStreak, graceDays: perk.graceDays };
    } else {
      res.covers[perk.coverId] = { isUnlocked: false, expiresAt: null, remainingDays: 0, isPermanent: false, isMaintaining: false, minDays: perk.minStreak, graceDays: perk.graceDays };
    }

    if (perk.customCover) {
      const customRow = rowMap.get("custom_cover:custom_upload");
      if (isPrivileged) {
        res.canUploadCustomCover = true;
        res.customCoverRemainingDays = 9999;
        res.customCoverMaintaining = true;
      } else if (isMaintaining) {
        res.canUploadCustomCover = true;
        res.customCoverRemainingDays = perk.graceDays;
        res.customCoverMaintaining = true;
      } else if (customRow && eligibleStreak >= 50) {
        const expTime = new Date(customRow.expires_at).getTime();
        const isUnlocked = expTime > now;
        res.canUploadCustomCover = isUnlocked;
        res.customCoverRemainingDays = isUnlocked ? Math.ceil((expTime - now) / (24 * 60 * 60 * 1000)) : 0;
        res.customCoverMaintaining = false;
      }
    }
  }

  if (progress.enabled) {
    const level = progress.totals(db,userId).level;
    const highestAward = db.prepare("SELECT max(level) AS level FROM trial_level_awards WHERE user_id=?").get(userId).level || 1;
    const graduate = progress.has(db,userId,"graduate");
    const grace = progress.rolloutAccess(db,userId);
    const access = (type, id, earned, oldDays) => {
      const item = rowMap.get(type + ":" + id);
      if (isPrivileged || earned || item?.expires_at?.startsWith("2099-")) {
        return {isUnlocked:true, isPermanent:true, isMaintaining:true, remainingDays:9999};
      }
      const expiry = Date.parse(item?.expires_at) || 0;
      const rollout = grace ? grace.until - 30 * 86400000 : 0;
      const eligible = grace && (grace.streak >= oldDays || expiry > rollout);
      const until = eligible ? Math.max(expiry, grace.until) : expiry;
      const remainingDays = Math.max(0, Math.ceil((until - Date.now()) / 86400000));
      return {isUnlocked:remainingDays > 0, remainingDays, isPermanent:false, isMaintaining:false,
        expiresAt:until ? new Date(until).toISOString() : null};
    };
    res.frames.leaves = access("frame","leaves",graduate,3);
    res.covers.khu_rung_tri_thuc = access("cover","khu_rung_tri_thuc",graduate,3);
    for (const [threshold,[id]] of Object.entries(progress.covers)) {
      const perk = STREAK_PERK_ITEMS.find(p => p.coverId === id);
      res.covers[id] = access("cover",id,Math.max(level,highestAward) >= Number(threshold),perk.minStreak);
    }
    const upload = access("custom_cover","custom_upload",level >= 30,50);
    res.canUploadCustomCover = upload.isUnlocked;
    res.customCoverRemainingDays = upload.remainingDays;
    res.customCoverMaintaining = upload.isPermanent;
  }
  res.canChangeCustomCover = res.canUploadCustomCover && coverRemainingMs === 0;

  try {
    const rawBgs = db.prepare("SELECT bg_key, expires_at FROM user_study_backgrounds WHERE user_id = ?").all(userId);
    res.studyBackgrounds = rawBgs
      .filter((r) => {
        if (isPrivileged || !r.expires_at || String(r.expires_at).startsWith("2099-")) return true;
        const t = Date.parse(r.expires_at);
        return !Number.isNaN(t) && t > Date.now();
      })
      .map((r) => r.bg_key);
  } catch (_) {
    res.studyBackgrounds = [];
  }

  const purchased = db.prepare("SELECT sku FROM shelf_purchases WHERE user_id=? AND qty>0 AND (sku GLOB 'studio_*' OR sku GLOB 'wallpaper_*' OR sku GLOB 'clock_*')")
    .all(userId).map(row => row.sku);
  res.studioSets = purchased.filter(key => key.startsWith("studio_"));
  res.shopWallpapers = purchased.filter(key => key.startsWith("wallpaper_")).map(key => key.slice(10));
  res.shopClocks = purchased.filter(key => key.startsWith("clock_")).map(key => key.slice(6));
  const waterRing = rows.some(row => row.item_type === "frame" && row.item_id === "avatar_luu_thuy" &&
    (!row.expires_at || Date.parse(row.expires_at) > Date.now()));
  res.frames.avatar_luu_thuy = {isUnlocked: isPrivileged || waterRing, isPermanent: isPrivileged || waterRing};
  return res;
}

function getWeekRange(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const target = new Date(monday.valueOf());
  const dayNr = (monday.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target) / 604800000);
  const year = monday.getFullYear();
  const weekKey = `${year}-W${String(weekNumber).padStart(2, "0")}`;

  return { monday, sunday, mondayStr: formatYMD(monday), sundayStr: formatYMD(sunday), year, weekNumber, weekKey };
}

function getPhaseForDayOfWeek(dayOfWeek, hours = 18) {
  if (dayOfWeek === 1 || dayOfWeek === 2 || (dayOfWeek === 3 && hours < 10)) return 1;
  if (dayOfWeek === 3 || dayOfWeek === 4 || (dayOfWeek === 5 && hours < 10)) return 2;
  if (dayOfWeek === 5 || dayOfWeek === 6 || (dayOfWeek === 0 && hours < 12)) return 3;
  return 0;
}

function getArenaUnlockedAttempts(comp, phase, date) {
  const day = date.getDay() || 7;
  const firstDay = phase * 2 - 1;
  const opened = day - firstDay + Number(date.getHours() >= 18);
  return Math.max(0, Math.min(getArenaPhaseMaxAttempts(comp, phase), opened));
}

function canUseArenaAttempts(comp, phase, date, timeState, isPreview = false) {
  if (comp.status === "concluded" || timeState.isSunday || getArenaUnlockedAttempts(comp, phase, date) === 0) return false;
  if (timeState.state === "open" || isPreview) return true;
  if (!timeState.canCatchUp) return false;
  const day = date.getDay();
  return (day === 3 && phase === 1) || (day === 5 && phase <= 2);
}

function isPhaseOnTimeWindow(comp, phase, vnDate) {
  if (phase !== 1 && phase !== 2) return false;
  if (!comp || !comp.start_date || !vnDate) return false;

  const ymd = formatYMD(vnDate);
  if (ymd < comp.start_date || (comp.end_date && ymd > comp.end_date)) return false;

  const dayOfWeek = vnDate.getDay();
  const hours = vnDate.getHours();

  if (phase === 1) {
    if (dayOfWeek === 1) return hours >= 18;
    if (dayOfWeek === 2) return true;
    if (dayOfWeek === 3) return hours < 10;
    return false;
  }

  if (phase === 2) {
    if (dayOfWeek === 3) return hours >= 18;
    if (dayOfWeek === 4) return true;
    if (dayOfWeek === 5) return hours < 10;
    return false;
  }

  return false;
}

const SAMPLE_COMPETITION_QUESTIONS = {
  1: [
    {
      index: 1,
      text: "Khoảng trống nghiên cứu (Research Gap) trong bài báo khoa học là gì?",
      optionA: "Vùng kiến thức chưa được giải quyết hoặc chưa được khám phá đầy đủ trong các tài liệu trước đây.",
      optionB: "Khoảng cách thời gian nghỉ giữa hai dự án nghiên cứu khoa học.",
      optionC: "Số trang tài liệu còn thiếu trong báo cáo nghiệm thu đề tài.",
      correct: "A",
      explanation: "Research Gap là vấn đề hoặc khoảng trống tri thức mà các công trình nghiên cứu trước chưa giải quyết trọn vẹn."
    },
    {
      index: 2,
      text: "Biến độc lập (Independent Variable) trong mô hình nghiên cứu có vai trò gì?",
      optionA: "Biến chịu sự tác động và thay đổi theo sự biến thiên của biến khác.",
      optionB: "Biến được xem là nguyên nhân hoặc yếu tố chủ động tạo ra sự thay đổi ở biến phụ thuộc.",
      optionC: "Biến hoàn toàn không có bất kỳ mối tương quan nào trong mô hình nghiên cứu.",
      correct: "B",
      explanation: "Biến độc lập là yếu tố tác động, nguyên nhân làm thay đổi giá trị của biến phụ thuộc."
    },
    {
      index: 3,
      text: "Mục đích quan trọng nhất của việc Tổng quan tài liệu (Literature Review) là gì?",
      optionA: "Tóm tắt lại toàn bộ sách giáo khoa nhập môn của chuyên ngành.",
      optionB: "Sao chép lại nguyên văn bảng số liệu của các nghiên cứu trước để tiết kiệm chi phí.",
      optionC: "Hệ thống hóa nền tảng lý thuyết và xác định khoảng trống nghiên cứu cần giải quyết.",
      correct: "C",
      explanation: "Tổng quan tài liệu giúp xác định cơ sở lý thuyết, các nghiên cứu tương tự và tìm ra khoảng trống tri thức cần thực hiện."
    },
    {
      index: 4,
      text: "Phương pháp chọn mẫu ngẫu nhiên đơn giản (Simple Random Sampling) có đặc điểm nào?",
      optionA: "Mọi phần tử trong tổng thể đều có xác suất được chọn vào mẫu như nhau.",
      optionB: "Chỉ chọn những đối tượng thuận tiện nhất ở gần người nghiên cứu.",
      optionC: "Chọn đối tượng dựa trên sự quen biết cá nhân của nghiên cứu viên.",
      correct: "A",
      explanation: "Chọn mẫu ngẫu nhiên đơn giản đảm bảo mọi phần tử trong quần thể đều có cơ hội được chọn ngang nhau."
    },
    {
      index: 5,
      text: "Giả thuyết không (Null Hypothesis - H0) thường phát biểu điều gì?",
      optionA: "Có sự khác biệt hoặc mối quan hệ tác động rất lớn giữa các biến số.",
      optionB: "Không có sự khác biệt hoặc không có mối liên hệ có ý nghĩa thống kê giữa các biến.",
      optionC: "Đề tài nghiên cứu đã thất bại và không thể thu thập dữ liệu.",
      correct: "B",
      explanation: "Giả thuyết không (H0) giả định rằng không có sự khác biệt hoặc không có tác động giữa các nhóm khảo sát."
    },
    {
      index: 6,
      text: "Độ tin cậy (Reliability) của thang đo phản ánh tiêu chí nào sau đây?",
      optionA: "Mức độ thang đo đo đúng bản chất của khái niệm cần đo lường.",
      optionB: "Mức độ ổn định và tính nhất quán của kết quả qua các lần đo lường lặp lại.",
      optionC: "Tốc độ phản hồi khảo sát trung bình của người tham gia.",
      correct: "B",
      explanation: "Độ tin cậy thể hiện tính nhất quán và khả năng lặp lại kết quả của công cụ đo lường."
    },
    {
      index: 7,
      text: "Phương pháp nghiên cứu định tính (Qualitative Research) phù hợp nhất khi nào?",
      optionA: "Khi muốn đo lường chính xác số liệu và kiểm định mô hình định lượng diện rộng.",
      optionB: "Khi muốn khám phá sâu hiện tượng mới, tìm hiểu ý nghĩa, động cơ và bối cảnh trải nghiệm.",
      optionC: "Khi muốn khảo sát tự động hàng triệu đối tượng trong thời gian 1 giờ.",
      correct: "B",
      explanation: "Nghiên cứu định tính tập trung vào việc hiểu sâu bản chất, hành vi, động cơ và bối cảnh hiện tượng."
    },
    {
      index: 8,
      text: "Tính giá trị nội tại (Internal Validity) của nghiên cứu đề cập đến điều gì?",
      optionA: "Mức độ kết luận về mối quan hệ nhân quả có thực sự đúng và không bị biến nhiễu chi phối.",
      optionB: "Khả năng mở rộng và khái quát hóa kết quả nghiên cứu ra toàn bộ thế giới.",
      optionC: "Tổng số nguồn tài trợ tài chính được duyệt nội bộ cho đề tài.",
      correct: "A",
      explanation: "Tính giá trị nội tại phản ánh độ tin cậy của mối quan hệ nhân quả giữa biến độc lập và phụ thuộc."
    },
    {
      index: 9,
      text: "Thiết kế nghiên cứu cắt ngang (Cross-sectional Study) có đặc trưng cơ bản nào?",
      optionA: "Thu thập dữ liệu từ các đối tượng nghiên cứu tại một thời điểm xác định duy nhất.",
      optionB: "Theo dõi và đo lường sự biến đổi của một nhóm đối tượng liên tục trong nhiều năm.",
      optionC: "Thực hiện thí nghiệm có đối chứng lặp đi lặp lại trong phòng lab kín.",
      correct: "A",
      explanation: "Nghiên cứu cắt ngang thu thập dữ liệu tại một thời điểm xác định nhằm mô tả thực trạng hiện tượng."
    },
    {
      index: 10,
      text: "Nguyên tắc đạo đức cốt lõi hàng đầu trong nghiên cứu có người tham gia là gì?",
      optionA: "Công khai toàn bộ danh tính và số điện thoại của người tham gia lên báo cáo.",
      optionB: "Sự đồng thuận tự nguyện có hiểu biết (Informed Consent) và bảo mật thông tin cá nhân.",
      optionC: "Ép buộc người tham gia phải trả lời đúng theo kỳ vọng của nghiên cứu viên.",
      correct: "B",
      explanation: "Sự đồng thuận có hiểu biết (Informed Consent) là nguyên tắc đạo đức cốt lõi trong nghiên cứu với con người."
    }
  ],
  2: [
    {
      index: 1,
      text: "Trong kiểm định thống kê, giá trị p-value < 0.05 (mức ý nghĩa 5%) cho thấy điều gì?",
      optionA: "Bác bỏ giả thuyết không H0 và kết luận kết quả có ý nghĩa thống kê.",
      optionB: "Chấp nhận giả thuyết H0 và kết luận không có sự khác biệt nào.",
      optionC: "Dữ liệu khảo sát không hợp lệ và phải xóa bỏ toàn bộ tập mẫu.",
      correct: "A",
      explanation: "p-value < 0.05 chỉ ra rằng xác suất xảy ra ngẫu nhiên là rất nhỏ, do đó bác bỏ H0 để chấp nhận H1."
    },
    {
      index: 2,
      text: "Hệ số tương quan Pearson (r) có giá trị nằm trong khoảng giới hạn nào?",
      optionA: "Từ 0 đến +1.",
      optionB: "Từ -1 đến +1.",
      optionC: "Từ -100 đến +100.",
      correct: "B",
      explanation: "Hệ số tương quan Pearson luôn nằm trong khoảng [-1, 1], với -1 là tương quan nghịch hoàn hảo và +1 là thuận hoàn hảo."
    },
    {
      index: 3,
      text: "Hệ số Cronbach's Alpha thường được dùng trong phân tích dữ liệu nhằm mục đích gì?",
      optionA: "Đánh giá độ tin cậy và sự nhất quán nội tại (Internal Consistency) của thang đo.",
      optionB: "Đo lường thời gian chạy thuật toán hồi quy của máy tính.",
      optionC: "Tính toán giá trị trung bình cộng của biến định lượng.",
      correct: "A",
      explanation: "Cronbach's Alpha đo lường độ tin cậy và sự nhất quán nội tại giữa các câu hỏi trong cùng một thang đo."
    },
    {
      index: 4,
      text: "Kiểm định Independent Samples T-Test phù hợp để sử dụng trong trường hợp nào?",
      optionA: "So sánh giá trị trung bình của 2 nhóm mẫu độc lập trên một biến định lượng liên tục.",
      optionB: "So sánh tỷ lệ phần trăm của 10 nhóm định danh khác nhau.",
      optionC: "Dự báo giá trị của chuỗi thời gian trong tương lai 5 năm.",
      correct: "A",
      explanation: "Independent Samples T-Test dùng để so sánh trung bình (mean) giữa hai nhóm mẫu riêng biệt độc lập."
    },
    {
      index: 5,
      text: "Phân tích phương sai một yếu tố (One-Way ANOVA) được sử dụng khi nào?",
      optionA: "So sánh giá trị trung bình giữa 3 nhóm mẫu độc lập trở lên.",
      optionB: "Kiểm tra mối quan hệ phi tuyến tính giữa 2 biến nhị phân.",
      optionC: "Tính toán khoảng cách Euclid giữa các cụm dữ liệu.",
      correct: "A",
      explanation: "ANOVA một yếu tố cho phép so sánh giá trị trung bình giữa 3 nhóm mẫu độc lập trở lên."
    },
    {
      index: 6,
      text: "Trong phân tích hồi quy tuyến tính, hệ số xác định R-squared (R²) cho biết điều gì?",
      optionA: "Tỷ lệ phần trăm sự biến thiên của biến phụ thuộc được giải thích bởi các biến độc lập.",
      optionB: "Số lượng quan sát tối thiểu cần có để chạy mô hình.",
      optionC: "Sai số ngẫu nhiên của mô hình phân tích.",
      correct: "A",
      explanation: "R² (Hệ số xác định) phản ánh mức độ phù hợp của mô hình, biểu thị phần trăm biến thiên của Y do các X giải thích."
    },
    {
      index: 7,
      text: "Điểm dị biệt (Outlier) trong tập dữ liệu khảo sát là gì?",
      optionA: "Giá trị nằm cách biệt bất thường so với phần lớn các quan sát khác trong mẫu dữ liệu.",
      optionB: "Giá trị xuất hiện với tần số nhiều nhất trong mẫu (Mode).",
      optionC: "Dòng dữ liệu bị bỏ trống do người dùng không nhập thông tin.",
      correct: "A",
      explanation: "Outlier là các giá trị ngoại lai, quá lớn hoặc quá nhỏ bất thường so với phân phối dữ liệu chung."
    },
    {
      index: 8,
      text: "Thang đo Likert 5 mức độ (từ 'Rất không đồng ý' đến 'Rất đồng ý') thuộc loại thang đo nào?",
      optionA: "Thang đo định danh (Nominal Scale).",
      optionB: "Thang đo thứ bậc (Ordinal Scale).",
      optionC: "Thang đo tỷ lệ tuyệt đối (Ratio Scale).",
      correct: "B",
      explanation: "Thang đo Likert sắp xếp theo thứ tự mức độ thái độ/ý kiến nên bản chất là thang đo thứ bậc (Ordinal)."
    },
    {
      index: 9,
      text: "Độ lệch chuẩn (Standard Deviation) đo lường đặc trưng thống kê nào sau đây?",
      optionA: "Mức độ phân tán của các giá trị quan sát xung quanh giá trị trung bình.",
      optionB: "Tổng số lượng câu hỏi có trong bảng khảo sát.",
      optionC: "Thời gian trung bình để hoàn thành một lượt khảo sát.",
      correct: "A",
      explanation: "Độ lệch chuẩn phản ánh độ phân tán hay mức độ biến động của các quan sát so với giá trị trung bình."
    },
    {
      index: 10,
      text: "Hiện tượng Đa cộng tuyến (Multicollinearity) trong mô hình hồi quy xảy ra khi nào?",
      optionA: "Các biến độc lập trong mô hình có mối tương quan tuyến tính rất cao với nhau.",
      optionB: "Kích thước mẫu khảo sát vượt quá 10.000 đối tượng.",
      optionC: "Biến phụ thuộc có giá trị hoàn toàn không đổi.",
      correct: "A",
      explanation: "Đa cộng tuyến xảy ra khi giữa các biến độc lập có tương quan cao, làm sai lệch ước lượng hệ số hồi quy."
    }
  ],
  3: [
    {
      index: 1,
      text: "Cấu trúc IMRaD phổ biến trong bài báo khoa học quốc tế gồm những phần cốt lõi nào?",
      optionA: "Introduction, Methodology, Results, and Discussion.",
      optionB: "Index, Main text, References, and Data analysis.",
      optionC: "Information, Motivation, Research, and Documentation.",
      correct: "A",
      explanation: "IMRaD gồm 4 phần cốt lõi: Mở đầu (Introduction), Phương pháp (Methods), Kết quả (Results) và Thảo luận (Discussion)."
    },
    {
      index: 2,
      text: "Hành vi Đạo văn (Plagiarism) trong công bố học thuật được định nghĩa là gì?",
      optionA: "Trích dẫn đầy đủ nguồn gốc bài báo của tác giả khác theo đúng chuẩn quy định.",
      optionB: "Sử dụng ý tưởng, từ ngữ hoặc kết quả của người khác mà không trích dẫn nguồn hợp lệ.",
      optionC: "Hợp tác nghiên cứu với tác giả thuộc trường đại học khác.",
      correct: "B",
      explanation: "Đạo văn là việc sử dụng công trình, ý tưởng hoặc từ ngữ của người khác mà không trích dẫn hoặc thừa nhận quyền tác giả."
    },
    {
      index: 3,
      text: "Mã định danh số DOI (Digital Object Identifier) trên ấn phẩm khoa học dùng để làm gì?",
      optionA: "Cung cấp đường liên kết truy cập vĩnh viễn và duy nhất đến bài báo trên internet.",
      optionB: "Giới hạn số lượt xem bài báo chỉ dành riêng cho tác giả.",
      optionC: "Tính toán số tiền bản quyền tác giả phải nộp hàng năm.",
      correct: "A",
      explanation: "DOI là chuỗi ký tự duy nhất cung cấp liên kết truy cập cố định và đáng tin cậy đến ấn phẩm khoa học trực tuyến."
    },
    {
      index: 4,
      text: "Quy trình phản biện kín kép (Double-Blind Peer Review) có đặc điểm nào sau đây?",
      optionA: "Cả tác giả bài báo và người phản biện đều được giấu danh tính đối với nhau.",
      optionB: "Tác giả biết người phản biện nhưng người phản biện không biết tác giả.",
      optionC: "Bài viết được công khai bình chọn trực tiếp trên diễn đàn mở.",
      correct: "A",
      explanation: "Double-blind review ẩn danh tính của cả hai bên nhằm đảm bảo tính khách quan và công bằng tối đa trong đánh giá học thuật."
    },
    {
      index: 5,
      text: "Theo chuẩn trích dẫn APA 7th, định dạng trích dẫn trong văn bản (In-text citation) nào là đúng?",
      optionA: "[Nguyen, 2023, tap 1]",
      optionB: "(Nguyen, 2023) hoặc Nguyen (2023)",
      optionC: "<Citation: Nguyen_2023>",
      correct: "B",
      explanation: "Chuẩn APA 7th quy định trích dẫn họ tác giả và năm xuất bản trong ngoặc đơn dạng (Author, Year)."
    },
    {
      index: 6,
      text: "Phần Tóm tắt bài báo (Abstract) có dung lượng phổ biến khoảng bao nhiêu từ?",
      optionA: "Từ 150 đến 250 từ.",
      optionB: "Từ 1.000 đến 2.000 từ.",
      optionC: "Chỉ đúng 1 câu duy nhất.",
      correct: "A",
      explanation: "Tóm tắt bài báo (Abstract) thường cô đọng toàn bộ nghiên cứu trong khoảng 150 - 250 từ."
    },
    {
      index: 7,
      text: "Chỉ số H-index của một nhà khoa học thể hiện điều gì?",
      optionA: "Số năm thâm niên làm việc tại các viện nghiên cứu khoa học.",
      optionB: "Số lượng bài báo (h) đã được trích dẫn ít nhất (h) lần, đo lường năng suất và tầm ảnh hưởng.",
      optionC: "Số lượng đề tài nghiên cứu đã được nghiệm thu loại xuất sắc.",
      correct: "B",
      explanation: "H-index đánh giá đồng thời cả năng suất công bố và tầm ảnh hưởng trích dẫn của nhà khoa học."
    },
    {
      index: 8,
      text: "Phần Thảo luận (Discussion) trong bài báo khoa học có vai trò quan trọng nhất là gì?",
      optionA: "Chép lại toàn bộ các bảng số liệu kết quả mà không đưa ra nhận xét.",
      optionB: "Diễn giải ý nghĩa phát hiện, so sánh với các nghiên cứu trước và nêu hạn chế của đề tài.",
      optionC: "Cung cấp thông tin tiểu sử cá nhân và sở thích của nhóm tác giả.",
      correct: "B",
      explanation: "Phần Discussion diễn giải ý nghĩa phát hiện, liên hệ với lý thuyết/thực nghiệm trước đó và chỉ ra giới hạn nghiên cứu."
    },
    {
      index: 9,
      text: "Hiện tượng Tự đạo văn (Self-plagiarism) xảy ra trong trường hợp nào?",
      optionA: "Sử dụng lại các đoạn nội dung lớn từ bài viết đã công bố của chính mình mà không trích dẫn.",
      optionB: "Trích dẫn đầy đủ và chuẩn xác các công trình trước đây của chính mình.",
      optionC: "Đăng tải bài báo lên website cá nhân sau khi được tạp chí cho phép.",
      correct: "A",
      explanation: "Tự đạo văn là việc tái sử dụng nội dung công trình đã công bố của chính mình mà không có trích dẫn rõ ràng."
    },
    {
      index: 10,
      text: "Từ khóa (Keywords) trong bài báo khoa học nhằm phục vụ mục đích chính nào?",
      optionA: "Giúp người đọc và hệ thống cơ sở dữ liệu học thuật dễ dàng tìm kiếm và lập chỉ mục bài báo.",
      optionB: "Đếm số lượng chữ cái có trong bài báo khoa học.",
      optionC: "Thay thế hoàn toàn cho danh mục tài liệu tham khảo ở cuối bài.",
      correct: "A",
      explanation: "Keywords giúp định vị, lập chỉ mục và tăng khả năng bài báo được tìm thấy trong các cơ sở dữ liệu học thuật."
    }
  ]
};

function seedSampleCompetitionQuestions(competitionId, track = "main") {
  const insertQuestion = db.prepare(`
    INSERT OR IGNORE INTO competition_questions (
      competition_id, phase, question_index, question_text, option_a, option_b, option_c, correct_option, explanation, track
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const phase of [1, 2, 3]) {
    const list = SAMPLE_COMPETITION_QUESTIONS[phase] || [];
    for (const q of list) {
      insertQuestion.run(
        competitionId,
        phase,
        q.index,
        track === "free" ? `[Tự do] ${q.text}` : q.text,
        q.optionA,
        q.optionB,
        q.optionC,
        q.correct,
        q.explanation,
        track
      );
    }
  }
}

const ARENA_POSITIONAL_OPTION_RE = /(?:cả\s+(?:a\s*(?:và|&|,)\s*b|hai\s+(?:đáp\s+án|phương\s+án|ý)\s+trên|2\s+(?:đáp\s+án|phương\s+án|ý)\s+trên)|tất\s+cả\s+(?:các\s+)?(?:đáp\s+án|phương\s+án|câu|ý)\s+trên|tất\s+cả\s+đều\s+đúng)/i;

function createSeededRng(seedStr) {
  const hash = crypto.createHash("sha256").update(String(seedStr)).digest();
  let a = hash.readUInt32LE(0);
  let b = hash.readUInt32LE(4);
  let c = hash.readUInt32LE(8);
  let d = hash.readUInt32LE(12);
  const next = () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = ((a + b) | 0) + d | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 15; i++) next();
  return next;
}

function deterministicShuffle(items, seedStr) {
  const arr = [...items];
  const rng = createSeededRng(seedStr);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getCompetitionPhaseRawQuestions(competitionId, phase, track) {
  return db.prepare(
    "SELECT id, question_index, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, hint FROM competition_questions WHERE competition_id = ? AND phase = ? AND track = ? ORDER BY question_index ASC"
  ).all(competitionId, phase, track);
}

let competitionResultsVersion = Date.now();
const arenaReadCache = new Map();
const ARENA_CACHE_TTL_MS = 15000;
const ARENA_CACHE_MAX_ENTRIES = 30;

function arenaCacheGet(key) {
  const entry = arenaReadCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    arenaReadCache.delete(key);
    return null;
  }
  return entry.value;
}
function arenaCacheSet(key, value) {
  if (arenaReadCache.size >= ARENA_CACHE_MAX_ENTRIES) {
    const firstKey = arenaReadCache.keys().next().value;
    if (firstKey !== undefined) arenaReadCache.delete(firstKey);
  }
  arenaReadCache.set(key, { value, expiresAt: Date.now() + ARENA_CACHE_TTL_MS });
}
function getDynamicArenaSeasonMeta() {
  try {
    const row = db.prepare("SELECT value FROM kv_store WHERE key = 'arena_season_config'").get();
    if (row?.value) {
      const cfg = JSON.parse(row.value);
      if (cfg && cfg.seasonCode && cfg.seasonTitle) {
        return {
          seasonCode: String(cfg.seasonCode),
          seasonTitle: String(cfg.seasonTitle),
          seasonDates: String(cfg.seasonDates || "")
        };
      }
    }
  } catch (_) { }
  const cur = activeArenaSeason() || ARENA_SEASONS[ARENA_SEASONS.length - 1];
  return cur ? {
    seasonCode: `MÙA ${cur.code}`,
    seasonTitle: cur.title || "Chinh phục bầu trời",
    seasonDates: cur.dates || "05/10/2026 – 20/12/2026"
  } : {
    seasonCode: "MÙA AS1",
    seasonTitle: "Chinh phục bầu trời",
    seasonDates: "05/10/2026 – 20/12/2026"
  };
}

function notifyCompetitionResultsChanged() {
  competitionResultsVersion = Date.now();
  arenaReadCache.clear();
}

function updateUserPhaseBestScore(userId, competitionId, phase, score, sessionId, onTimeBonus = 0) {
  // Only skip archived/concluded competitions; allow active weeks even between named seasons.
  const compRow = db.prepare("SELECT status FROM weekly_competitions WHERE id = ?").get(competitionId);
  if (!compRow || (compRow.status === "concluded" && !activeArenaSeason())) return 0;
  const existing = db.prepare(
    "SELECT * FROM competition_phase_results WHERE user_id = ? AND competition_id = ? AND phase = ?"
  ).get(userId, competitionId, phase);

  notifyCompetitionResultsChanged();

  if (existing) {
    const newBest = Math.max(existing.best_score, score);
    const newAttempts = existing.attempts_used + 1;
    const bestSessionId = (score >= existing.best_score) ? sessionId : existing.best_session_id;
    const bestBonus = (score >= existing.best_score) ? (onTimeBonus || 0) : (existing.on_time_bonus || 0);

    db.prepare(`
      UPDATE competition_phase_results
      SET best_score = ?, attempts_used = ?, best_session_id = ?, on_time_bonus = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newBest, newAttempts, bestSessionId, bestBonus, existing.id);
    return newBest;
  } else {
    db.prepare(`
      INSERT INTO competition_phase_results (user_id, competition_id, phase, best_session_id, best_score, attempts_used, on_time_bonus)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(userId, competitionId, phase, sessionId, score, onTimeBonus || 0);
    return score;
  }
}

function getArenaResultPayload(userId, competitionId, phase, sessionId = null) {
  const record = db.prepare(`
    SELECT * FROM competition_phase_results WHERE user_id = ? AND competition_id = ? AND phase = ?
  `).get(userId, competitionId, phase);
  const attempts = db.prepare(`
    SELECT * FROM competition_sessions
    WHERE user_id = ? AND competition_id = ? AND phase = ? AND status IN ('completed', 'expired')
    ORDER BY attempt_number, id
  `).all(userId, competitionId, phase);

  const official = attempts.find(attempt => attempt.id === record?.best_session_id) ||
    attempts.reduce((best, attempt) => !best || attempt.total_score > best.total_score ? attempt : best, null);
  const played = attempts.find(attempt => attempt.id === sessionId) || official;
  if (!played && !record) return null;

  const officialScore = record?.best_score ?? official?.total_score ?? 0;
  return {
    phase,
    attemptNumber: played?.attempt_number ?? null,
    totalScore: played?.total_score ?? officialScore,
    phaseBestScore: officialScore,
    bestScore: officialScore,
    officialAttemptNumber: official?.attempt_number ?? null,
    attempts: attempts.map(attempt => ({
      attemptNumber: attempt.attempt_number,
      score: attempt.total_score,
      isOfficial: attempt.id === official?.id
    })),
    correctCount: played?.correct_count ?? 0,
    correctAnswersCount: played?.correct_count ?? 0,
    correctPoints: played?.correct_points ?? 0,
    firstTryCount: played?.first_try_correct_count ?? 0,
    firstTryBonusPoints: played?.first_try_bonus ?? 0,
    timePoints: played?.time_points ?? 0,
    remainingSeconds: played?.remaining_seconds ?? 0,
    onTimeBonus: played?.on_time_bonus ?? record?.on_time_bonus ?? 0,
    finishedAt: played?.finished_at || record?.updated_at || ""
  };
}

const ARENA_QUESTION_SECONDS = 60;

function formatNextQuestionPayload(q) {
  if (!q) return null;
  return {
    id: q.id,
    index: q.questionIndex,
    text: q.questionText,
    optionA: q.optionA,
    optionB: q.optionB,
    optionC: q.optionC,
    optionD: q.optionD || null
  };
}

function arenaReview(session, shuffledQuestions, activeItems) {
  const wrongRows = db.prepare("SELECT question_index, history_json FROM competition_answers WHERE session_id = ? AND is_correct = 0 ORDER BY question_index ASC").all(session.id);
  const wrongIndices = wrongRows.map(r => r.question_index);
  const wrongSelectedMap = new Map();
  for (const r of wrongRows) {
    let sel = null;
    try {
      const h = JSON.parse(r.history_json || "[]");
      if (Array.isArray(h) && h.length > 0) {
        const lastOpt = String(h[h.length - 1] || "").toUpperCase().trim();
        if (["A", "B", "C", "D"].includes(lastOpt)) sel = lastOpt;
      }
    } catch (_) { }
    wrongSelectedMap.set(r.question_index, sel);
  }
  if (wrongIndices.length > 0) {
    const questionsSummary = shuffledQuestions.map(sq => ({
      index: sq.questionIndex,
      questionText: sq.questionText,
      text: sq.questionText,
      optionA: sq.optionA,
      optionB: sq.optionB,
      optionC: sq.optionC,
      optionD: sq.optionD || null,
      selectedOption: wrongSelectedMap.has(sq.questionIndex) ? wrongSelectedMap.get(sq.questionIndex) : null,
      isWrong: wrongIndices.includes(sq.questionIndex)
    }));

    return {
      cloakReview: true,
      cloakLimit: Number(activeItems.cloakLimit),
      wrongQuestionIndices: wrongIndices,
      questionsSummary,
      sessionCompleted: false,
      isQuizCompleted: false
    };
  }
  return null;
}

function syncUnpausedSessionTimeout(session, userId, nowMs, questionsOverride = null) {
  if (!session || session.status !== "in_progress") {
    return { expired: session?.status === "expired", session, remaining: 0 };
  }
  const items = JSON.parse(session.active_items_json || "{}");
  if (items.cloakPending) return {expired:false,session,remaining:1,review:true};
  if (session.is_paused) {
    return {
      expired: false,
      session,
      remaining: Math.min(ARENA_QUESTION_SECONDS, Math.max(0, Number(session.remaining_seconds) || 0))
    };
  }

  const baseRem = Math.min(ARENA_QUESTION_SECONDS, Math.max(0, Number(session.remaining_seconds ?? ARENA_QUESTION_SECONDS)));
  const elapsed = Math.max(0, Math.floor((nowMs - session.server_start_timestamp_ms) / 1000));
  const rem = baseRem - elapsed - (session.accumulated_penalty_seconds || 0);
  if (rem >= -2) {
    return { expired: false, session, remaining: Math.max(1, Math.min(ARENA_QUESTION_SECONDS, rem)) };
  }

  let questions = questionsOverride;
  if (!questions) {
    const uRow = db.prepare("SELECT student_id, role FROM users WHERE id = ?").get(userId);
    const cls = uRow ? getUserArenaClass(uRow) : null;
    const track = cls === "TD" ? "free" : "main";
    const rawQs = getCompetitionPhaseRawQuestions(session.competition_id, session.phase, track);
    questions = getCompetitionQuestionsForUser(rawQs, {
      userId,
      competitionId: session.competition_id,
      phase: session.phase,
      track,
      isShuffled: Boolean(session.is_shuffled)
    });
  }

  const totalQuestions = Math.max(1, questions.length || 10);
  const currentIdx = Math.max(1, Number(session.current_question_index) || 1);
  const overdue = Math.max(0, -rem);
  const skippedCount = 1 + Math.floor(overdue / ARENA_QUESTION_SECONDS);
  const newIdx = currentIdx + skippedCount;

  const effects = JSON.parse(session.item_effects_json || "{}");
  const finishSkipped = db.prepare(`
    INSERT INTO competition_answers(session_id,question_id,question_index,tries_count,is_correct,is_first_try,history_json,is_finalized)
    VALUES(?,?,?,1,?,?,?,1)
    ON CONFLICT(session_id,question_index) DO UPDATE SET tries_count=tries_count+1,
      is_correct=excluded.is_correct,is_first_try=excluded.is_first_try,history_json=excluded.history_json,is_finalized=1
    WHERE is_finalized=0`);
  const stopIdx = Math.min(totalQuestions, newIdx - 1);
  for (let idx=currentIdx; idx<=stopIdx; idx++) {
    const q = questions[idx-1];
    if (!q) continue;
    const option = effects["q_"+idx]?.savedOption || "TIMEOUT";
    const correct = Number(option===q.correctOption);
    const result = finishSkipped.run(session.id,q.id,idx,correct,correct,JSON.stringify([option]));
    if (correct && result.changes) {
      session.correct_count++;
      session.first_try_correct_count++;
      session.correct_points += session.phase===3 ? 90 : 60;
      db.prepare("UPDATE competition_sessions SET correct_count=?,first_try_correct_count=?,correct_points=? WHERE id=?")
        .run(session.correct_count,session.first_try_correct_count,session.correct_points,session.id);
    }
  }

  if (newIdx > totalQuestions) {
    if (items.cloakLimit && !items.cloakUsed && arenaReview(session,questions,items)) {
      items.cloakPending = true;
      session.active_items_json = JSON.stringify(items);
      session.current_question_index = totalQuestions;
      db.prepare("UPDATE competition_sessions SET current_question_index=?, active_items_json=? WHERE id=?")
        .run(totalQuestions,session.active_items_json,session.id);
      return {expired:false,session,remaining:1,review:true};
    }
    const vnNow = getVietnamNow();
    const comp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(session.competition_id);
    const isSessionOnTime = comp ? isPhaseOnTimeWindow(comp, session.phase, vnNow) : false;
    const onTimeBonus = (session.is_on_time === 1 && isSessionOnTime && Number(session.phase) !== 3) ? 50 : 0;
    const finalScore = (session.correct_points || 0) + (session.first_try_bonus || 0) + (session.time_points || 0) + onTimeBonus;

    db.prepare(`
      UPDATE competition_sessions
      SET status = 'expired', remaining_seconds = 0, is_paused = 0, is_on_time = ?, on_time_bonus = ?, total_score = ?, finished_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(onTimeBonus > 0 ? 1 : 0, onTimeBonus, finalScore, session.id);

    const bestScore = updateUserPhaseBestScore(userId, session.competition_id, session.phase, finalScore, session.id, onTimeBonus);
    const updated = db.prepare("SELECT * FROM competition_sessions WHERE id = ?").get(session.id);
    return { expired: true, session: updated, remaining: 0, finalScore, bestScore, onTimeBonus };
  }

  const nextRem = Math.max(1, ARENA_QUESTION_SECONDS - (overdue % ARENA_QUESTION_SECONDS));
  db.prepare(`
    UPDATE competition_sessions
    SET current_question_index = ?, remaining_seconds = ?, server_start_timestamp_ms = ?, accumulated_penalty_seconds = 0, is_paused = 0
    WHERE id = ?
  `).run(newIdx, nextRem, nowMs, session.id);

  const updated = db.prepare("SELECT * FROM competition_sessions WHERE id = ?").get(session.id);
  return { expired: false, session: updated, remaining: nextRem };
}

function getCompetitionQuestionsForUser(rawQuestions, { userId, competitionId, phase, track, isShuffled }) {
  const sorted = [...rawQuestions].sort((a, b) => (a.question_index - b.question_index) || (a.id - b.id));
  if (!isShuffled) {
    return sorted.map((q, idx) => ({
      id: q.id,
      questionIndex: idx + 1,
      originalQuestionIndex: q.question_index,
      questionText: q.question_text,
      optionA: q.option_a,
      optionB: q.option_b,
      optionC: q.option_c,
      optionD: q.option_d || null,
      correctOption: String(q.correct_option || "A").toUpperCase(),
      explanation: q.explanation || "",
      hint: q.hint || ""
    }));
  }

  const orderedQuestions = deterministicShuffle(
    sorted,
    `arena:q_order:v1:user=${userId}:comp=${competitionId}:phase=${phase}:track=${track}`
  );

  return orderedQuestions.map((q, idx) => {
    const origCorrect = String(q.correct_option || "A").toUpperCase();
    const optEntries = [
      { key: "A", text: q.option_a },
      { key: "B", text: q.option_b },
      { key: "C", text: q.option_c }
    ];
    if (q.option_d) {
      optEntries.push({ key: "D", text: q.option_d });
    }

    let shuffledOpts = optEntries;
    const aPositional = ARENA_POSITIONAL_OPTION_RE.test(q.option_a || "");
    const bPositional = ARENA_POSITIONAL_OPTION_RE.test(q.option_b || "");
    const cPositional = ARENA_POSITIONAL_OPTION_RE.test(q.option_c || "");
    const optSeed = `arena:opt_order:v1:user=${userId}:comp=${competitionId}:phase=${phase}:track=${track}:qidx=${q.question_index}`;

    if (!aPositional && !bPositional && !cPositional) {
      shuffledOpts = deterministicShuffle(optEntries, optSeed);
    } else if (!aPositional && !bPositional && cPositional) {
      const ab = deterministicShuffle([optEntries[0], optEntries[1]], optSeed);
      shuffledOpts = optEntries.length === 4 ? [ab[0], ab[1], optEntries[2], optEntries[3]] : [ab[0], ab[1], optEntries[2]];
    }

    const correctPos = shuffledOpts.findIndex(opt => opt.key === origCorrect);
    const mappedCorrect = ["A", "B", "C", "D"][correctPos >= 0 ? correctPos : 0];

    return {
      id: q.id,
      questionIndex: idx + 1,
      originalQuestionIndex: q.question_index,
      questionText: q.question_text,
      optionA: shuffledOpts[0].text,
      optionB: shuffledOpts[1].text,
      optionC: shuffledOpts[2].text,
      optionD: shuffledOpts[3]?.text || null,
      correctOption: mappedCorrect,
      explanation: q.explanation || "",
      hint: q.hint || ""
    };
  });
}

function getArenaWeekRange(vnDate) {
  const competitionDate = new Date(vnDate);
  if (competitionDate.getDay() === 1 && competitionDate.getHours() < 10) {
    competitionDate.setDate(competitionDate.getDate() - 1);
  }
  return getWeekRange(competitionDate);
}

function getOrCreateCurrentCompetition(vnDate) {
  const { weekKey, mondayStr, sundayStr, year, weekNumber } = getArenaWeekRange(vnDate);
  let comp = db.prepare("SELECT * FROM weekly_competitions WHERE week_key = ?").get(weekKey);
  if (!comp) {
    db.prepare(`
      INSERT INTO weekly_competitions (
        year, week_number, week_key, start_date, end_date, topic_name, phase1_topic, phase2_topic, phase3_topic, status,
        free_week_number, free_is_paused, free_topic_name, free_phase1_topic, free_phase2_topic, free_phase3_topic
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, 0, ?, ?, ?, ?)
    `).run(
      year,
      weekNumber,
      weekKey,
      mondayStr,
      sundayStr,
      "Phương pháp Nghiên cứu & Xử lý Dữ liệu Khoa học",
      "Phương pháp & Thiết kế Nghiên cứu Khoa học",
      "Thu thập & Phân tích Dữ liệu Nghiên cứu",
      "Viết báo cáo & Trích dẫn Khoa học",
      "Phương pháp Nghiên cứu Khoa học (Bảng Tự do)",
      "Nhập môn & Đặt vấn đề Nghiên cứu",
      "Thu thập & Xử lý Dữ liệu",
      "Viết báo cáo & Đạo đức Khoa học"
    );
    comp = db.prepare("SELECT * FROM weekly_competitions WHERE week_key = ?").get(weekKey);
    seedSampleCompetitionQuestions(comp.id, "main");
    seedSampleCompetitionQuestions(comp.id, "free");
  }
  return comp;
}

function getCompetitionTimeState(vnDate, comp, track = "main") {
  const isFree = (track === "free");
  const isPaused = Boolean(comp && (isFree ? comp.free_is_paused : comp.is_paused));
  const weekTopic = comp
    ? (isFree ? (comp.free_topic_name || comp.topic_name || "Đấu trường Arena") : comp.topic_name)
    : "Đấu trường Arena";

  if (isPaused) {
    return {
      phase: 1,
      dayOfWeek: vnDate.getDay(),
      isSaturday: false,
      isSunday: false,
      isArenaPaused: true,
      openScheduleText: "Tạm đóng tuần này",
      state: "paused",
      stateLabel: "TẠM ĐÓNG TUẦN NÀY",
      ctaText: "Xem thông báo",
      phaseName: "Tạm ngưng hoạt động",
      phaseTopic: weekTopic,
      secondsUntilNext: 0,
      nextStateLabel: "Tạm đóng tuần này",
      isReady: true,
      visible: true,
      track
    };
  }

  const dayOfWeek = vnDate.getDay();
  const hours = vnDate.getHours();
  const minutes = vnDate.getMinutes();
  const seconds = vnDate.getSeconds();
  const timeInMinutes = hours * 60 + minutes;
  const secOfDay = (hours * 3600) + (minutes * 60) + seconds;

  if ((dayOfWeek === 0 && hours >= 12) || (dayOfWeek === 1 && hours < 10)) {
    const secondsUntilMon10 = (dayOfWeek === 0 ? 86400 : 0) + (10 * 3600) - secOfDay;
    return {
      phase: 3,
      dayOfWeek,
      isSaturday: false,
      isSunday: true,
      isPracticeWindow: true,
      canCatchUp: false,
      openScheduleText: "Đã đóng cổng",
      state: "sunday_summary",
      stateLabel: "TỔNG KẾT TUẦN",
      ctaText: "Xem bảng vinh danh",
      phaseName: "Tổng kết tuần thi đấu",
      phaseTopic: weekTopic,
      secondsUntilNext: Math.max(0, secondsUntilMon10),
      nextStateLabel: "Chuẩn bị tuần mới (Thứ Hai 10:00)",
      isReady: true,
      visible: true,
      track
    };
  }

  const phase = getPhaseForDayOfWeek(dayOfWeek, hours);
  const phaseTopic = isFree
    ? (phase === 1 ? (comp.free_phase1_topic || comp.phase1_topic) : (phase === 2 ? (comp.free_phase2_topic || comp.phase2_topic) : (comp.free_phase3_topic || comp.phase3_topic)))
    : (phase === 1 ? comp.phase1_topic : (phase === 2 ? comp.phase2_topic : comp.phase3_topic));
  const phaseDays = phase === 1 ? "Thứ Hai – Thứ Tư 10:00" : phase === 2 ? "Thứ Tư – Thứ Sáu 10:00" : "Thứ Sáu – Chủ Nhật 12:00";
  const phaseName = `Chặng ${phase} (${phaseDays})`;

  const qCount = db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = ? AND track = ?").get(comp.id, phase, track)?.c || 0;
  const isReady = qCount >= 10;

  let state = "reviewing";
  let stateLabel = "CHUẨN BỊ";
  let ctaText = "Xem thể lệ & Chuẩn bị";
  let secondsUntilNext = 0;
  let nextStateLabel = "Sắp mở cổng";
  let canCatchUp = false;
  let isPracticeWindow = false;

  const openScheduleText = phase === 1
    ? "18:00 T2 – 10:00 T4"
    : (phase === 2 ? "18:00 T4 – 10:00 T6" : "18:00 T6 – 12:00 CN");

  if (dayOfWeek === 0 && hours < 12) {
    state = "open";
    stateLabel = "ĐANG MỞ CỔNG";
    ctaText = "Tham gia ngay";
    secondsUntilNext = Math.max(0, (12 * 3600) - secOfDay);
    nextStateLabel = "Đóng cổng tuần thi đấu (Chủ Nhật 12:00)";
  } else if (dayOfWeek === 1) {
    if (hours < 15) {
      state = "reviewing";
      stateLabel = "CHUẨN BỊ TUẦN MỚI";
      ctaText = "Xem thể lệ & Bảng vàng";
      secondsUntilNext = Math.max(0, (15 * 3600) - secOfDay);
      nextStateLabel = "Đếm ngược mở cổng Chặng 1 (15:00)";
    } else if (hours < 18) {
      state = "upcoming";
      stateLabel = "ĐANG ĐẾM NGƯỢC";
      ctaText = "Xem thể lệ & Chuẩn bị";
      secondsUntilNext = Math.max(0, (18 * 3600) - secOfDay);
      nextStateLabel = "Mở cổng Chặng 1 Lượt 1 (18:00)";
    } else {
      state = "open";
      stateLabel = "ĐANG MỞ CỔNG";
      ctaText = "Tham gia ngay";
      secondsUntilNext = (86400 - secOfDay) + (10 * 3600);
      nextStateLabel = "Đóng cổng Lượt 1 Chặng 1 (Thứ Ba 10:00)";
    }
  } else {
    if (hours < 10) {
      state = "open";
      stateLabel = "ĐANG MỞ CỔNG";
      ctaText = "Tham gia ngay";
      secondsUntilNext = Math.max(0, (10 * 3600) - secOfDay);
      nextStateLabel = `Tổng kết lượt thi Chặng ${phase} (10:00)`;
    } else if (hours < 15) {
      canCatchUp = (dayOfWeek === 3 || dayOfWeek === 5);
      state = "reviewing";
      stateLabel = canCatchUp ? "TỔNG KẾT & LÀM BÙ" : "TỔNG KẾT LƯỢT THI";
      ctaText = canCatchUp ? "Làm bù chặng bỏ lỡ" : "Xem bảng xếp hạng";
      secondsUntilNext = Math.max(0, (15 * 3600) - secOfDay);
      nextStateLabel = "Đếm ngược mở lượt tiếp theo (15:00)";
    } else if (hours < 18) {
      state = "upcoming";
      stateLabel = "ĐANG ĐẾM NGƯỢC";
      ctaText = "Xem thể lệ & Chuẩn bị";
      secondsUntilNext = Math.max(0, (18 * 3600) - secOfDay);
      nextStateLabel = `Mở cổng Chặng ${phase} (18:00)`;
    } else {
      state = "open";
      stateLabel = "ĐANG MỞ CỔNG";
      ctaText = "Tham gia ngay";
      if (dayOfWeek === 6) {
        secondsUntilNext = (86400 - secOfDay) + (12 * 3600);
        nextStateLabel = "Đóng cổng tuần thi đấu (Chủ Nhật 12:00)";
      } else {
        secondsUntilNext = (86400 - secOfDay) + (10 * 3600);
        nextStateLabel = `Đóng lượt thi Chặng ${phase} (10:00 hôm sau)`;
      }
    }
  }

  return {
    phase,
    dayOfWeek,
    isSaturday: (dayOfWeek === 6),
    isSunday: false,
    isPracticeWindow,
    canCatchUp,
    openScheduleText,
    state: isReady ? state : "not_ready",
    stateLabel,
    ctaText,
    phaseName,
    phaseTopic,
    secondsUntilNext: Math.max(0, secondsUntilNext),
    nextStateLabel,
    isReady,
    questionsCount: qCount,
    visible: isReady
  };
}

function matchesArenaLeaderboardClass(row, classCode) {
  return getUserArenaClass(row) === classCode;
}

function getArenaFinalStandings(comp, phase, classCode) {
  const identity = `u.id AS userId, u.display_name AS displayName, u.avatar, u.role,
    u.cover_image AS coverImage, u.namecard_frame AS namecardFrame,
    u.student_id AS studentId, u.class_name AS className`;
  if (phase === "week") {
    return db.prepare(`
      SELECT ${identity}, w.rank AS awardedRank, w.total_stars AS totalScore,
        w.phases_participated AS phasesCount, w.shields_awarded AS rewardAmount
      FROM competition_weekly_rewards w JOIN users u ON u.id = w.user_id
      WHERE w.competition_id = ?
      ORDER BY w.rank, w.user_id
    `).all(comp.id).filter(row => matchesArenaLeaderboardClass(row, classCode));
  }

  return db.prepare(`
    SELECT ${identity}, reward.rank AS awardedRank, result.best_score AS totalScore,
      reward.points_awarded AS rewardAmount,
      COALESCE((
        SELECT SUM(event.points)
        FROM contribution_events event
        WHERE event.user_id = reward.user_id AND event.event_type = 'double_card_bonus'
          AND event.created_at >= reward.created_at
          AND event.reason = printf('Thẻ x2 điểm (Thưởng Hạng %d Chặng %d Đấu trường (%s - Bảng %s): +%dđ): +%dđ',
            reward.rank, reward.phase, ?, reward.class_code, reward.points_awarded, event.points)
      ), 0) AS bonusPoints
    FROM competition_phase_rewards reward
    JOIN users u ON u.id = reward.user_id
    JOIN competition_phase_results result ON result.user_id = reward.user_id
      AND result.competition_id = reward.competition_id AND result.phase = reward.phase
    WHERE reward.competition_id = ? AND reward.phase = ? AND reward.class_code = ?
    ORDER BY reward.rank, reward.user_id
  `).all(comp.week_key, comp.id, Number(phase), classCode);
}

function awardCompetitionSundayRewards(competitionId) {
  try {
    const comp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(competitionId);
    if (!comp) return { error: "Không tìm thấy tuần thi đấu." };

    const participants = db.prepare(`
      SELECT 
        u.id as userId,
        u.display_name as displayName,
        u.email,
        u.role,
        u.student_id as studentId,
        u.class_name as className,
        count(DISTINCT r.phase) as phasesParticipated,
        sum(r.best_score) as totalStars,
        sum(coalesce(cs.time_points, 0)) as totalTimePoints,
        min(r.updated_at) as firstCompletedAt
      FROM users u
      JOIN competition_phase_results r ON u.id = r.user_id
      LEFT JOIN competition_sessions cs ON cs.id = r.best_session_id
      WHERE r.competition_id = ?
        AND u.role NOT IN ('admin', 'ta', 'lecturer')
      GROUP BY u.id
      ORDER BY totalStars DESC, totalTimePoints DESC, firstCompletedAt ASC
    `).all(competitionId);

    if (!participants.length) {
      db.prepare("UPDATE weekly_competitions SET status = 'concluded' WHERE id = ?").run(competitionId);
      return { awarded: 0, message: "Chưa có thành viên nào tham gia tuần này." };
    }

    const insertReward = db.prepare(`
      INSERT OR IGNORE INTO competition_weekly_rewards (
        competition_id, user_id, rank, total_stars, phases_participated, participation_bonus, activity_points_awarded, shields_awarded
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const upsertTicket = db.prepare(`
      INSERT INTO shelf_purchases (user_id, sku, qty)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id, sku) DO UPDATE SET qty = qty + excluded.qty
    `);

    let awardedCount = 0;
    const classes = ["06", "07", "TD"];

    db.exec("BEGIN");
    try {
      const p1Res = handbook.awardArenaPhasePoints(db, competitionId, 1);
      const p2Res = handbook.awardArenaPhasePoints(db, competitionId, 2);
      const p3Res = handbook.awardArenaPhasePoints(db, competitionId, 3);
      awardedCount = (p1Res.awarded || 0) + (p2Res.awarded || 0) + (p3Res.awarded || 0);

      for (const cls of classes) {
        const classParts = participants.filter(p => getUserArenaClass(p) === cls);

        for (let i = 0; i < classParts.length; i++) {
          const p = classParts[i];
          const rank = i + 1;

          const existing = db.prepare("SELECT id FROM competition_weekly_rewards WHERE competition_id = ? AND user_id = ?").get(competitionId, p.userId);
          if (existing) continue;

          const weeklyKeys = rank === 1 ? 9 : (rank <= 3 ? 6 : (rank <= 10 ? 3 : 1));
          const weeklyRp = rank === 1 ? 80 : (rank <= 3 ? 50 : (rank <= 10 ? 30 : 15));
          const stdTickets = rank === 1 ? 3 : (rank <= 3 ? 2 : (rank <= 10 ? 1 : 0));
          const ltdTickets = rank === 1 ? 2 : (rank <= 3 ? 1 : 0);

          if (weeklyKeys > 0) {
            db.prepare(`
              INSERT INTO user_chest_wallet (user_id, keys_count, pity_counter, total_opened)
              VALUES (?, ?, 0, 0)
              ON CONFLICT(user_id) DO UPDATE SET
                keys_count = keys_count + ?,
                updated_at = CURRENT_TIMESTAMP
            `).run(p.userId, weeklyKeys, weeklyKeys);
          }
          if (weeklyRp > 0) {
            progress.credit(db, p.userId, `arena_week:${competitionId}`, `Thưởng Hạng ${rank} tuần Đấu trường (${comp.week_key})`, 0, weeklyRp);
          }
          if (stdTickets > 0) upsertTicket.run(p.userId, "blind_tickets_bonus", stdTickets);
          if (ltdTickets > 0) upsertTicket.run(p.userId, "blind_limited", ltdTickets);

          insertReward.run(
            competitionId,
            p.userId,
            rank,
            p.totalStars,
            p.phasesParticipated,
            0,
            0,
            weeklyKeys
          );

          awardedCount++;
        }
      }

      db.prepare("UPDATE weekly_competitions SET status = 'concluded' WHERE id = ?").run(competitionId);
      db.exec("COMMIT");
      console.log(`[Weekly Competition] Đã tổng kết và trao thưởng theo chặng cho tuần ${comp.week_key} (${awardedCount} mục)`);
      return { awarded: awardedCount, ok: true };
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  } catch (err) {
    console.error("Lỗi trao thưởng thi đua tuần:", err);
    return { error: err.message };
  }
}

const MAX_ANIMATED_COVER_BYTES = 150_000;

function readMp4Boxes(bytes, start = 0, end = bytes.length) {
  const boxes = [];
  while (start + 8 <= end) {
    let size = bytes.readUInt32BE(start);
    let headerSize = 8;
    if (size === 1) {
      headerSize = 16;
      if (start + headerSize > end) return [];
      size = Number(bytes.readBigUInt64BE(start + 8));
    } else if (size === 0) {
      size = end - start;
    }
    if (size < headerSize || size > end - start) return [];
    boxes.push({ type: bytes.toString("ascii", start + 4, start + 8), start: start + headerSize, end: start + size });
    start += size;
  }
  return start === end ? boxes : [];
}

function isShortCoverVideo(bytes) {
  const boxes = readMp4Boxes(bytes);
  const movie = boxes.find(box => box.type === "moov");
  if (boxes[0]?.type !== "ftyp" || !movie || !boxes.some(box => box.type === "mdat" && box.start < box.end)) return false;
  if (boxes.some(box => box.type === "moof")) return false;
  const movieBoxes = readMp4Boxes(bytes, movie.start, movie.end);
  const header = movieBoxes.find(box => box.type === "mvhd");
  if (!header || header.end - header.start < 20) return false;
  const version = bytes[header.start];
  if (version > 1 || (version === 1 && header.end - header.start < 32)) return false;
  const timescaleOffset = header.start + (version === 1 ? 20 : 12);
  const timescale = bytes.readUInt32BE(timescaleOffset);
  const duration = version === 1 ? Number(bytes.readBigUInt64BE(timescaleOffset + 4)) : bytes.readUInt32BE(timescaleOffset + 4);
  if (!timescale || !duration || duration > 5 * timescale) return false;

  return movieBoxes.filter(box => box.type === "trak").some(track => {
    const trackBoxes = readMp4Boxes(bytes, track.start, track.end);
    const media = trackBoxes.find(box => box.type === "mdia");
    const dimensions = trackBoxes.find(box => box.type === "tkhd");
    if (!media || !dimensions || dimensions.end - dimensions.start < 84) return false;
    const handler = readMp4Boxes(bytes, media.start, media.end).find(box => box.type === "hdlr");
    if (!handler || handler.end - handler.start < 12 || bytes.toString("ascii", handler.start + 8, handler.start + 12) !== "vide") return false;
    const width = bytes.readUInt32BE(dimensions.end - 8) / 65536;
    const height = bytes.readUInt32BE(dimensions.end - 4) / 65536;
    return width > 0 && height > 0 && width <= 960 && height <= 960;
  });
}

function decodeAnimatedNamecardCover(value) {
  if (value.length > 4 * Math.ceil(MAX_ANIMATED_COVER_BYTES / 3) + 32) return null;
  const match = /^data:(image\/gif|video\/mp4);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > MAX_ANIMATED_COVER_BYTES || bytes.toString("base64") !== match[2]) return null;
  if (match[1] === "video/mp4") {
    return isShortCoverVideo(bytes) ? { bytes, extension: "mp4" } : null;
  }
  if (bytes.length < 14 || !/^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6))) return null;
  const width = bytes.readUInt16LE(6);
  const height = bytes.readUInt16LE(8);
  return width && height && width <= 960 && height <= 960 && bytes.at(-1) === 0x3b
    ? { bytes, extension: "gif" } : null;
}

async function serveNamecardCover(request, response, url, match) {
  const [, userId, , , thumbnail] = match;
  const coverUrl = thumbnail ? url.slice(0, -6) : url;
  const active = uploadStorage && db.prepare("SELECT 1 FROM users WHERE id=? AND cover_image=?").get(Number(userId), coverUrl);
  const stored = active && await uploadStorage.read(url);
  const legacy = stored ? null : db.prepare("SELECT bytes, thumbnail FROM namecard_cover_media WHERE url = ?").get(coverUrl);
  const data = stored || (thumbnail ? legacy?.thumbnail : legacy?.bytes);
  if (!data) return error(response, 404, thumbnail ? "Chưa có ảnh thu nhỏ. Vui lòng tải lại bìa." : "Không tìm thấy ảnh bìa.");
  const size = data.length;
  const headers = {
    "Content-Type": mediaInfo(url).contentType,
    "Cache-Control": "public, max-age=86400, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || "");
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else {
      start = Math.max(0, size - Number(range[2]));
    }
    if (start > end) {
      response.writeHead(416, { ...headers, "Cache-Control": "no-store", "Content-Range": `bytes */${size}` });
      return response.end();
    }
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = end - start + 1;
  response.writeHead(headers["Content-Range"] ? 206 : 200, headers);
  return response.end(request.method === "HEAD" ? undefined : data.subarray(start, end + 1));
}

async function discardStoredUploads(paths) {
  const results = await Promise.allSettled(paths.map(file => uploadStorage.remove(file)));
  for (const result of results) {
    if (result.status === "rejected") console.warn("Could not remove an unreferenced R2 upload:", result.reason.message);
  }
}

async function discardStoredCover(url) {
  if (uploadStorage && COVER_PATH.test(url || "")) {
    await discardStoredUploads([url, `${url}/thumb`]);
  }
}

async function api(request, response, url) {
  let rankingIds;
  const pathName = url.pathname;
  const method = request.method;
  if(progress.enabled){
    const feature = pathName.split("/")[2];
    const stepKey = {documents:"doc", study:"study", competition:"arena"}[feature];
    const gatedHandbook = feature==="handbook" && !["state","heartbeat","discover","onboarding","membership"].includes(pathName.split("/")[3]);
    const giftClaim = method==="POST" && /^\/api\/handbook\/gifts\/\d+\/claim$/.test(pathName);
    if((stepKey && !["/api/competition/as1-recap","/api/competition/as1-claim"].includes(pathName)) || (gatedHandbook && !giftClaim)){
      const viewer=sessionFrom(request);
      if(viewer && viewer.role!=="admin" && !progress.existingMember(db, viewer.id)){
        const index = progress.steps.findIndex(step=>step.key===stepKey);
        const locked = gatedHandbook ? !progress.has(db,viewer.id,"intro:explore") : !progress.has(db,viewer.id,"intro:"+stepKey) && progress.steps.slice(0,index).some(step=>!progress.has(db,viewer.id,"intro:"+step.key));
        if(locked)return error(response,403,gatedHandbook?"Sổ tay khám phá mở ở cấp 10.":"Tính năng mở khi đến nhiệm vụ tương ứng.");
      }
    }
  }
  if (progress.enabled && method==="POST" && pathName==="/api/trial/level-seen") {
    const user = requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return;
    const {level} = await readJSON(request);
    db.prepare("UPDATE trial_level_awards SET seen=1 WHERE user_id=? AND level=?").run(user.id,Number(level));
    return json(response,200,{ok:true});
  }
  if (progress.trial && method==="POST" && pathName==="/api/trial/start") {
    if (request.headers["x-research-trial"]!=="start" || sessionFrom(request)) return error(response,403,"Không thể mở phiên thử nghiệm.");
    const id = db.prepare("INSERT INTO users(email,password_hash,display_name,role,last_active_at) VALUES(?,?,?,?,?)")
      .run(crypto.randomUUID()+"@trial.research.invalid",hashPassword(crypto.randomUUID()),"Nhà khám phá","student",Date.now()).lastInsertRowid;
    createSession(response,id,request,true);
    return json(response,201,{ok:true});
  }
  if (method === "GET" && pathName.endsWith("/thumb") && ANIMATED_COVER_ROUTE.test(pathName.slice(0, -6))) {
    const asset = db.prepare("SELECT thumbnail FROM namecard_cover_media WHERE url=?").get(pathName.slice(0, -6));
    if (!asset?.thumbnail) return error(response, 404, "Chưa có ảnh thu nhỏ. Vui lòng tải lại bìa.");
    response.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=86400", "Content-Length": asset.thumbnail.length });
    return response.end(asset.thumbnail);
  }
  if (progress.enabled && method==="POST" && pathName==="/api/trial/level-seen") {
    const user = requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return;
    const {level} = await readJSON(request);
    db.prepare("UPDATE trial_level_awards SET seen=1 WHERE user_id=? AND level=?").run(user.id,Number(level));
    return json(response,200,{ok:true});
  }
  if (progress.enabled && method==="POST" && pathName==="/api/trial/start") {
    if (request.headers["x-research-trial"]!=="start" || sessionFrom(request)) return error(response,403,"Không thể mở phiên thử nghiệm.");
    const id = db.prepare("INSERT INTO users(email,password_hash,display_name,role,last_active_at) VALUES(?,?,?,?,?)")
      .run(crypto.randomUUID()+"@trial.research.invalid",hashPassword(crypto.randomUUID()),"Nhà khám phá","student",Date.now()).lastInsertRowid;
    createSession(response,id,request,true);
    return json(response,201,{ok:true});
  }
  const namecardCoverMedia = COVER_PATH.exec(pathName);
  if ((method === "GET" || method === "HEAD") && namecardCoverMedia) {
    return serveNamecardCover(request, response, pathName, namecardCoverMedia);
  }
  const protectedPreviewMatch = pathName.match(/^\/api\/protected-media\/([a-z0-9][a-z0-9_-]{2,63})\/preview$/i);
  if (method === "GET" && protectedPreviewMatch) {
    const asset = db.prepare("SELECT preview_file, preview_type FROM protected_media_assets WHERE asset_id=?").get(protectedPreviewMatch[1]);
    if (!asset) return error(response, 404, "Không tìm thấy ảnh xem trước.");
    const previewPath = path.resolve(PRIVATE_MEDIA_DIR, asset.preview_file);
    if (!previewPath.startsWith(PRIVATE_MEDIA_DIR + path.sep) || !fs.existsSync(previewPath)) {
      return error(response, 404, "Ảnh xem trước hiện không khả dụng.");
    }
    const contentType = asset.preview_type;
    response.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": fs.statSync(previewPath).size,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "Cross-Origin-Resource-Policy": "same-site",
    });
    return response.end(fs.readFileSync(previewPath));
  }

  if (method === "GET" && pathName === "/api/admin/protected-media") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    const assets = db.prepare(`
      SELECT asset_id AS id, name, original_type AS originalType, preview_type AS previewType,
             original_sha256 AS originalSha256, created_at AS createdAt
      FROM protected_media_assets ORDER BY created_at DESC, asset_id ASC
    `).all().map((asset) => ({ ...asset, previewUrl: `/api/protected-media/${encodeURIComponent(asset.id)}/preview` }));
    return json(response, 200, { assets });
  }

  const protectedMediaAdminMatch = pathName.match(/^\/api\/admin\/protected-media\/([a-z0-9][a-z0-9_-]{2,63})$/i);
  if (method === "DELETE" && protectedMediaAdminMatch) {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;
    const asset = db.prepare("SELECT original_file, preview_file FROM protected_media_assets WHERE asset_id=?").get(protectedMediaAdminMatch[1]);
    if (!asset) return error(response, 404, "Không tìm thấy ảnh trong kho riêng.");
    for (const filename of [asset.original_file, asset.preview_file]) {
      const target = path.resolve(PRIVATE_MEDIA_DIR, filename);
      if (target.startsWith(PRIVATE_MEDIA_DIR + path.sep)) {
        try { fs.unlinkSync(target); } catch (unlinkError) { if (unlinkError.code !== "ENOENT") throw unlinkError; }
      }
    }
    db.prepare("DELETE FROM protected_media_assets WHERE asset_id=?").run(protectedMediaAdminMatch[1]);
    return json(response, 200, { ok: true });
  }

  if (method === "POST" && pathName === "/api/admin/protected-media") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;
    if (!rateLimit(`protected-media:${user.id}`, 10, 60 * 60 * 1000)) {
      return error(response, 429, "Bạn đã tải lên nhiều ảnh độc quyền trong thời gian ngắn.");
    }

    const body = await readJSON(request, 17_000_000);
    const assetId = String(body.id || "").trim().toLowerCase();
    const assetName = String(body.name || "").trim().slice(0, 120);
    if (!/^[a-z0-9][a-z0-9_-]{2,63}$/.test(assetId) || !assetName) {
      return error(response, 400, "Mã ảnh cần dài 3–64 ký tự, chỉ gồm chữ thường, số, gạch ngang hoặc gạch dưới; tên ảnh không được để trống.");
    }
    if (db.prepare("SELECT 1 FROM protected_media_assets WHERE asset_id=?").get(assetId)) {
      return error(response, 409, "Mã ảnh này đã được sử dụng.");
    }

    const parseImageData = (value, maxBytes, label) => {
      const match = String(value || "").match(/^data:(image\/(?:webp|png|jpeg|jpg));base64,([A-Za-z0-9+/]+={0,2})$/i);
      if (!match) throw new Error(`${label} không đúng định dạng ảnh hỗ trợ.`);
      const contentType = match[1].toLowerCase().replace("image/jpg", "image/jpeg");
      const bytes = Buffer.from(match[2], "base64");
      if (!bytes.length || bytes.length > maxBytes) throw new Error(`${label} vượt quá giới hạn dung lượng.`);
      const isWebp = contentType === "image/webp" && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
      const isPng = contentType === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      const isJpeg = contentType === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      if (!isWebp && !isPng && !isJpeg) throw new Error(`${label} có phần mở đầu tệp không hợp lệ.`);
      return { contentType, bytes };
    };

    let original;
    let preview;
    try {
      original = parseImageData(body.originalImage, 10 * 1024 * 1024, "Ảnh gốc");
      preview = parseImageData(body.previewImage, 1_500_000, "Ảnh xem trước có watermark");
    } catch (validationError) {
      return error(response, 400, validationError.message);
    }
    const storedBytes = Number(db.prepare("SELECT COALESCE(SUM(original_size + preview_size),0) AS total FROM protected_media_assets").get()?.total || 0);
    if (storedBytes + original.bytes.length + preview.bytes.length > 200 * 1024 * 1024) {
      return error(response, 507, "Kho ảnh riêng đã đạt giới hạn 200 MB. Hãy dọn các ảnh không còn dùng trước khi thêm ảnh mới.");
    }

    const extensionForType = (type) => type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg";
    const originalFile = `${assetId}.source.${extensionForType(original.contentType)}`;
    const previewFile = `${assetId}.preview.${extensionForType(preview.contentType)}`;
    const originalPath = path.join(PRIVATE_MEDIA_DIR, originalFile);
    const previewPath = path.join(PRIVATE_MEDIA_DIR, previewFile);
    if (fs.existsSync(originalPath) || fs.existsSync(previewPath)) return error(response, 409, "Tệp ảnh có mã này đã tồn tại.");

    try {
      fs.writeFileSync(originalPath, original.bytes, { flag: "wx", mode: 0o600 });
      fs.writeFileSync(previewPath, preview.bytes, { flag: "wx", mode: 0o600 });
      const originalSha256 = crypto.createHash("sha256").update(original.bytes).digest("hex");
      db.prepare(`
        INSERT INTO protected_media_assets(asset_id,name,original_file,original_type,preview_file,preview_type,original_size,preview_size,original_sha256,created_by)
        VALUES(?,?,?,?,?,?,?,?,?,?)
      `).run(assetId, assetName, originalFile, original.contentType, previewFile, preview.contentType, original.bytes.length, preview.bytes.length, originalSha256, user.id);
    } catch (saveError) {
      try { fs.unlinkSync(originalPath); } catch (_) { }
      try { fs.unlinkSync(previewPath); } catch (_) { }
      console.error("Protected media save failed:", saveError);
      return error(response, 500, "Không thể lưu ảnh vào kho riêng trên máy chủ.");
    }

    return json(response, 201, {
      ok: true,
      asset: { id: assetId, name: assetName, previewUrl: `/api/protected-media/${encodeURIComponent(assetId)}/preview`, originalSha256: crypto.createHash("sha256").update(original.bytes).digest("hex") },
    });
  }

  if (["GET", "HEAD"].includes(method) && pathName.startsWith("/api/audio/")) {
    const trackId = pathName.replace("/api/audio/", "").replace(".mp3", "").split("/").pop();
    if (!AUDIO_TRACK_URLS[trackId]) {
      return error(response, 404, "Không tìm thấy track âm thanh.");
    }
    return await streamAudioTrack(request, response, trackId);
  }
  if (pathName.startsWith("/api/handbook/")) {
    const handled = await handbook.handleHandbookApi({
      method, pathName, request, response, db, requireUser, requireCsrf, readJSON, json, error, sessionFrom, calculateUserStreak, isAdmin
    });
    if (handled !== false) return handled;
  }
  if (method === "GET" && pathName === "/api/health")
    return json(response, 200, { ok: true });
  if (method === "POST" && pathName === "/api/feedback") {
    const clientIp = getClientIp(request);
    if (!rateLimit(`feedback:${clientIp}`, 5, 60 * 60 * 1000)) {
      return error(response, 429, "Bạn đã gửi nhiều phản hồi trong thời gian ngắn. Vui lòng thử lại sau.");
    }
    const origin = request.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host !== request.headers.host && origin !== "https://re-search-web-app.vercel.app") return error(response, 403, "Yêu cầu không hợp lệ.");
      } catch (_) { return error(response, 403, "Yêu cầu không hợp lệ."); }
    }
    const body = await readJSON(request, 1_800_000);
    const name = String(body.name || "").trim().slice(0, 100);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 254);
    const device = String(body.device || "").trim().slice(0, 160);
    const message = String(body.message || "").trim();
    const technical = String(body.technical || "").slice(0, 2500);
    const type = body.type === "suggestion" ? "suggestion" : "bug";
    const files = Array.isArray(body.attachments) ? body.attachments : [];
    if (body.consent !== true) return error(response, 400, "Bạn cần đồng ý gửi thông tin để tiếp tục.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return error(response, 400, "Vui lòng nhập email phản hồi hợp lệ.");
    if (device.length < 2 || message.length < 10 || message.length > 5000) return error(response, 400, "Vui lòng nhập thiết bị và nội dung phản hồi (10 đến 5000 ký tự).");
    if (files.length > 3) return error(response, 400, "Bạn chỉ có thể đính kèm tối đa 3 ảnh.");
    let totalAttachmentBytes = 0;
    const attachments = [];
    for (const file of files) {
      const content = String(file?.content || "");
      if (!(["image/webp", "image/jpeg"].includes(file?.contentType)) || !/^[A-Za-z0-9+/]+={0,2}$/.test(content)) return error(response, 400, "Tệp đính kèm không hợp lệ.");
      const bytes = Buffer.from(content, "base64");
      totalAttachmentBytes += bytes.length;
      if (bytes.length > 400000 || totalAttachmentBytes > 1200000) return error(response, 400, "Ảnh đính kèm vượt quá 400 KB mỗi ảnh hoặc 1,2 MB tổng cộng.");
      const isWebp = file.contentType === "image/webp" && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP";
      const isJpeg = file.contentType === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      if (!isWebp && !isJpeg) return error(response, 400, "Ảnh đính kèm không đúng định dạng.");
      attachments.push({
        filename: `${String(file.filename || "screenshot").replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 75)}.${isWebp ? "webp" : "jpg"}`,
        content,
        contentType: file.contentType,
      });
    }
    const sent = await sendSupportFeedbackEmail({ name, email, device, message, technical, type, attachments, version: APP_VERSION });
    if (!sent) return error(response, 503, "Hiện chưa gửi được email hỗ trợ. Vui lòng thử lại sau hoặc gửi trực tiếp tới support@research.id.vn.");
    return json(response, 200, { success: true });
  }
  if (method === "GET" && pathName === "/api/session") {
    const session = sessionFrom(request);
    if (session) {
      const warning = checkInactivityWarning(session);
      if (!warning) {
        recordUserActivity(session.id);
      }
      recordEventLoginDay(session.id);
      checkAndGrantLimitedItems(session.id);
    }
    return json(response, 200, {
      authenticated: Boolean(session),
      user: session ? publicUser(session) : null,
      csrfToken: session?.csrf_token || null,
    });
  }

  if (method === "POST" && pathName === "/api/auth/confirm-maintain-account") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const now = Date.now();
    db.prepare("UPDATE users SET last_active_at = ?, inactivity_confirmed_at = ? WHERE id = ?").run(now, now, user.id);

    const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    db.prepare("INSERT OR IGNORE INTO activity_days(user_id, activity_date) VALUES (?, ?)").run(user.id, todayVN);

    const updatedUser = db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
    return json(response, 200, {
      ok: true,
      message: "Đã xác nhận duy trì tài khoản thành công. Chu kỳ hoạt động 180 ngày tiếp theo đã được bắt đầu.",
      user: publicUser(updatedUser)
    });
  }

  if (method === "POST" && pathName === "/api/auth/restore-streak") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const {shieldIds} = await readJSON(request).catch(() => ({})) || {};
    const preStreak = calculateUserStreak(user.id);
    if ((preStreak.shields || 0) < 1) {
      return error(response, 400, "Bạn không có đủ khiên bảo vệ để khôi phục chuỗi.");
    }

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const formatYMD = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };

    const { missingDays, hasPriorStreak } = handbook.getStreakRestoreGap(db, user.id, formatYMD(todayDate));

    if (missingDays.length === 0) {
      return error(response, 400, "Chuỗi của bạn hiện đang liền mạch, không cần khôi phục.");
    }

    if (!hasPriorStreak) {
      return error(response, 400, "Không tìm thấy chuỗi hoạt động trước đó để khôi phục.");
    }

    if ((preStreak.shields || 0) < missingDays.length) {
      return error(response, 400, `Bạn cần ${missingDays.length} khiên để khôi phục chuỗi ngày bị nhỡ.`);
    }

    if (!Array.isArray(shieldIds) || shieldIds.length !== missingDays.length || !shieldIds.every(id => Number.isSafeInteger(id) && id > 0)) {
      return error(response,400,`Hãy chọn đúng ${missingDays.length} khiên để khôi phục chuỗi.`);
    }
    db.exec("BEGIN TRANSACTION;");
    try {
      for (const d of missingDays) {
        db.prepare("INSERT OR IGNORE INTO streak_restores(user_id, restored_date) VALUES (?,?)").run(user.id, d);
      }

      for (let k = 0; k < missingDays.length; k++) {
        const used = handbook.consumeSoonestInventoryShield(db, user.id, {inventoryId:shieldIds[k], reason: `Khôi phục thủ công chuỗi ngày ${formatDMY(missingDays[k])}`});
        if (!used) {
          db.exec("ROLLBACK");
          return error(response,409,"Khiên đã hết hạn hoặc không còn đủ. Vui lòng chọn lại.");
        }
      }
      const newShieldCount = handbook.reconcileUserShields(db, user.id, preStreak.maxShields || 3);
      if (!progress.enabled) logShieldTransaction(user.id, 'use', missingDays.length, newShieldCount, `Khôi phục thủ công chuỗi ngày ${missingDays.map(formatDMY).join(', ')}`);
      db.exec("COMMIT;");
    } catch (err) {
      try { db.exec("ROLLBACK;"); } catch { }
      return error(response, 500, "Không thể khôi phục chuỗi lúc này.");
    }

    const streakInfo = calculateUserStreak(user.id, todayDate, formatYMD);
    recordUserActivity(user.id);
    return json(response, 200, {
      success: true,
      shields: streakInfo.shields,
      streak: streakInfo.streak,
      restoredDates: missingDays
    });
  }

  if (method === "POST" && pathName === "/api/auth/record-active-time") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const body = await readJSON(request);
    const seconds = Number(body?.seconds || 0);
    if (!Number.isFinite(seconds) || seconds < 60) {
      return json(response, 200, { success: true, eligible: false, message: "Chưa đủ 1 phút hoạt động." });
    }

    const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

    db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(user.id, todayVN);
    recordUserActivity(user.id);

    const alreadyLoggedWebActive = db.prepare(`
      SELECT 1 FROM contribution_events 
      WHERE user_id = ? AND event_type = 'web_active' 
        AND date(datetime(created_at, '+7 hours')) = ?
      LIMIT 1
    `).get(user.id, todayVN);

    let isNewToday = false;
    if (!alreadyLoggedWebActive) {
      db.prepare(
        "INSERT INTO contribution_events(user_id,event_type,points,reference_type,reference_id,reason) VALUES (?,?,?,?,?,?)"
      ).run(user.id, "web_active", 0, "web", 0, "Hoạt động sôi nổi trên web 1 phút để thắp sáng chuỗi");
      isNewToday = true;
    }

    db.prepare(`
      DELETE FROM contribution_events
      WHERE user_id = ? AND event_type IN ('post_read', 'document_read')
        AND date(datetime(created_at, '+7 hours')) = ?
    `).run(user.id, todayVN);

    const streakInfo = calculateUserStreak(user.id);
    return json(response, 200, {
      success: true,
      eligible: true,
      isNewToday,
      streak: streakInfo.streak,
      activityDate: todayVN
    });
  }

  if (method === "POST" && pathName === "/api/auth/register") {
    const clientIp = getClientIp(request);
    if (
      !rateLimit(`register:${clientIp}`, 5, 60 * 60 * 1000)
    )
      return error(response, 429, "Bạn đã thử đăng ký quá nhiều lần.");
    const { email, password, displayName, rememberMe, inviteCode } = await readJSON(request);
    if (
      !/^\S+@\S+\.\S+$/.test(email || "") ||
      typeof displayName !== "string" ||
      displayName.trim().length < 2 ||
      typeof password !== "string" ||
      password.length < 12
    )
      return error(
        response,
        400,
        "Hãy nhập email hợp lệ, tên hiển thị và mật khẩu từ 12 ký tự.",
      );
    try {
      const cleanEmail = email.trim().toLowerCase();
      const isVLU = isVanLangDomain(cleanEmail);
      const role = isVLU ? "student" : "member";
      const now = Date.now();

      const result = db
        .prepare(
          "INSERT INTO users(email,password_hash,display_name,role,last_active_at) VALUES (?,?,?,?,?)",
        )
        .run(
          cleanEmail,
          hashPassword(password),
          displayName.trim().slice(0, 80),
          role,
          now,
        );
      const user = db
        .prepare("SELECT * FROM users WHERE id=?")
        .get(result.lastInsertRowid);
      db.prepare("INSERT OR IGNORE INTO user_streak_shields (user_id, shields, last_milestone_rewarded) VALUES (?, 1, 0)").run(user.id);
      logShieldTransaction(user.id, 'add', 1, 1, 'Tặng 1 khiên khởi đầu chào đón thành viên mới');
      recordEventLoginDay(user.id);
      checkAndGrantLimitedItems(user.id);
      if (inviteCode && typeof inviteCode === "string" && inviteCode.trim()) {
        try { applyPartnerInviteCode(user.id, inviteCode.trim()); } catch (_) { }
      }
      const isRemember = rememberMe !== false;
      if (isMaintenanceMode() && user.role !== "admin") {
        return error(response, 503, "RE:SEARCH đang tiến hành bảo trì");
      }
      const csrfToken = createSession(response, user.id, request, isRemember);
      const freshRegUser = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
      return json(response, 201, { user: publicUser(freshRegUser), csrfToken });
    } catch (e) {
      return error(
        response,
        e.message.includes("UNIQUE") ? 409 : 500,
        e.message.includes("UNIQUE")
          ? "Email này đã được dùng."
          : "Không thể tạo tài khoản.",
      );
    }
  }
  if (method === "POST" && pathName === "/api/auth/login") {
    const clientIp = getClientIp(request);
    if (!rateLimit(`login:${clientIp}`, 10, 15 * 60 * 1000))
      return error(response, 429, "Bạn đã thử đăng nhập quá nhiều lần.");
    const { email, password, rememberMe } = await readJSON(request);
    const user = db
      .prepare("SELECT * FROM users WHERE email=?")
      .get((email || "").trim().toLowerCase());
    if (!user || !verifyPassword(password || "", user.password_hash))
      return error(response, 401, "Email hoặc mật khẩu chưa đúng.");

    const now = Date.now();
    const lastActive = Number(user.last_active_at) || (user.created_at ? Date.parse(user.created_at) : now) || now;
    const inactiveDays = Math.floor((now - lastActive) / (24 * 60 * 60 * 1000));
    if (inactiveDays >= removalAfterDays && !["admin", "lecturer", "ta"].includes(user.role)) {
      deleteUserPermanently(user.id);
      return error(response, 403, "Tài khoản của bạn đã bị xoá vĩnh viễn do không hoạt động trong 270 ngày.");
    }

    const warning = checkInactivityWarning(user);
    if (!warning) {
      recordUserActivity(user.id);
    }
    recordEventLoginDay(user.id);
    checkAndGrantLimitedItems(user.id);
    const isRemember = rememberMe !== false;
    if (isMaintenanceMode() && user.role !== "admin") {
      return error(response, 503, "RE:SEARCH đang tiến hành bảo trì");
    }
    const csrfToken = createSession(response, user.id, request, isRemember);
    const freshUser = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    return json(response, 200, { user: publicUser(freshUser), csrfToken });
  }
  if (method === "POST" && pathName === "/api/auth/google") {
    const { credential, rememberMe, inviteCode } = await readJSON(request);
    if (!credential) return error(response, 400, "Thiếu Google credential token.");
    try {
      const gRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      if (!gRes.ok) {
        return error(response, 401, "Google token không hợp lệ hoặc đã hết hạn.");
      }
      const gUser = await gRes.json();
      const email = (gUser.email || "").trim().toLowerCase();
      if (!email) return error(response, 400, "Không lấy được email từ tài khoản Google.");

      let user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
      if (!user) {
        const isVLU = isVanLangDomain(email);
        const role = isVLU ? "student" : "member";
        const displayName = (gUser.name || email.split("@")[0]).slice(0, 80);
        const now = Date.now();
        const randPass = crypto.randomBytes(32).toString("hex");
        const res = db.prepare(
          "INSERT INTO users(email,password_hash,display_name,role,last_active_at) VALUES (?,?,?,?,?)"
        ).run(email, hashPassword(randPass), displayName, role, now);
        user = db.prepare("SELECT * FROM users WHERE id=?").get(res.lastInsertRowid);
        db.prepare("INSERT OR IGNORE INTO user_streak_shields (user_id, shields, last_milestone_rewarded) VALUES (?, 1, 0)").run(user.id);
        logShieldTransaction(user.id, "add", 1, 1, "Tặng 1 khiên khởi đầu chào đón thành viên mới");
        if (inviteCode && typeof inviteCode === "string" && inviteCode.trim()) {
          try { applyPartnerInviteCode(user.id, inviteCode.trim()); } catch (_) { }
        }
      }

      if (accountExpired(user)) return error(response, 403, "Đã hết hạn xác nhận duy trì tài khoản.");
      recordUserActivity(user.id);
      recordEventLoginDay(user.id);
      checkAndGrantLimitedItems(user.id);
      if (inviteCode && typeof inviteCode === "string" && inviteCode.trim()) {
        try { applyPartnerInviteCode(user.id, inviteCode.trim()); } catch (_) { }
      }
      const isRemember = rememberMe !== false;
      if (isMaintenanceMode() && user.role !== "admin") {
        return error(response, 503, "RE:SEARCH đang tiến hành bảo trì");
      }
      const csrfToken = createSession(response, user.id, request, isRemember);
      const freshUser = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
      return json(response, 200, { user: publicUser(freshUser), csrfToken });
    } catch (err) {
      console.error("[GOOGLE_AUTH_ERROR]", err);
      return error(response, 500, "Lỗi kết nối tới máy chủ Google.");
    }
  }
  if (method === "POST" && pathName === "/api/auth/logout") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    clearSession(request, response);
    return json(response, 200, { ok: true });
  }
  if (method === "POST" && pathName === "/api/auth/forgot-password-request") {
    const ip = getClientIp(request);
    if (!rateLimit(`forgot-pw:${ip}`, 5, 15 * 60 * 1000))
      return error(
        response,
        429,
        "Bạn đã gửi yêu cầu quá nhiều lần. Vui lòng thử lại sau 15 phút.",
      );
    const { email } = await readJSON(request);
    const cleanEmail = (email || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      return error(response, 400, "Vui lòng nhập địa chỉ email hợp lệ.");
    }
    const user = db
      .prepare("SELECT id, email, display_name, role FROM users WHERE lower(email)=lower(?)")
      .get(cleanEmail);
    if (!user) {
      return error(
        response,
        404,
        "Không tìm thấy tài khoản với email này. Vui lòng kiểm tra lại chính xác email sinh viên của bạn.",
      );
    }

    const existing = db
      .prepare(
        "SELECT id, code, expires_at FROM password_resets WHERE user_id=? AND status='pending' AND datetime(expires_at) >= datetime('now') ORDER BY id DESC LIMIT 1",
      )
      .get(user.id);

    let code;
    let expiresAt;

    if (existing) {
      code = existing.code;
      expiresAt = existing.expires_at;
      console.log(
        `[PASSWORD_RESET_REQUEST] User: ${user.display_name} (${user.email}) -> Tái sử dụng mã pending còn hạn: ${code} (Expires: ${expiresAt})`,
      );
    } else {
      db.prepare("DELETE FROM password_resets WHERE user_id=?").run(user.id);

      code = crypto.randomInt(100000, 1000000).toString();
      expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      db.prepare(
        "INSERT INTO password_resets (user_id, email, code, status, expires_at) VALUES (?, ?, ?, 'pending', ?)",
      ).run(user.id, user.email.toLowerCase(), code, expiresAt);

      console.log(
        `[PASSWORD_RESET_REQUEST] User: ${user.display_name} (${user.email}) -> Sinh mã mới: ${code} (Expires: ${expiresAt})`,
      );
    }

    const sent = await sendPasswordResetEmail(user.email, user.display_name, code, expiresAt);
    if (!sent) {
      return error(
        response,
        503,
        "Hiện chưa gửi được email xác thực. Vui lòng thử lại sau hoặc liên hệ support@research.id.vn.",
      );
    }

    return json(response, 200, {
      ok: true,
      message:
        "Mã xác thực 6 chữ số đã được gửi đến email của bạn! Vui lòng kiểm tra Hộp thư đến (hoặc Thư rác/Spam).",
      email: user.email,
    });
  }
  if (method === "POST" && pathName === "/api/auth/reset-password") {
    const ip = getClientIp(request);
    if (!rateLimit(`reset-pw:${ip}`, 10, 15 * 60 * 1000))
      return error(
        response,
        429,
        "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ít phút.",
      );
    const { email, code, newPassword } = await readJSON(request);
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanCode = (code || "").toString().trim();

    if (!cleanEmail || !cleanCode || !newPassword) {
      return error(
        response,
        400,
        "Vui lòng điền đầy đủ Email, mã xác thực 6 chữ số và mật khẩu mới.",
      );
    }
    if (typeof newPassword !== "string" || newPassword.length < 12) {
      return error(
        response,
        400,
        "Mật khẩu mới phải có độ dài tối thiểu 12 ký tự.",
      );
    }

    const resetReq = db
      .prepare(
        "SELECT * FROM password_resets WHERE lower(email)=lower(?) AND code=? AND status='pending' ORDER BY id DESC LIMIT 1",
      )
      .get(cleanEmail, cleanCode);

    if (!resetReq) {
      return error(
        response,
        400,
        "Mã xác thực không hợp lệ hoặc đã hết hạn/bị xóa. Vui lòng liên hệ với TA/Admin để lấy mã.",
      );
    }

    if (new Date(resetReq.expires_at).getTime() < Date.now()) {
      db.prepare("DELETE FROM password_resets WHERE id=?").run(resetReq.id);
      return error(
        response,
        400,
        "Mã xác thực này đã hết hạn và đã bị xóa. Vui lòng liên hệ với TA/Admin để lấy mã mới.",
      );
    }

    db.prepare(
      "UPDATE users SET password_hash=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(hashPassword(newPassword), resetReq.user_id);

    db.prepare("DELETE FROM password_resets WHERE id=?").run(resetReq.id);

    db.prepare("DELETE FROM sessions WHERE user_id=?").run(resetReq.user_id);

    return json(response, 200, {
      ok: true,
      message:
        "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.",
    });
  }
  function getCommunityMembersPreview(commId, creatorId) {
    try {
      const creator = db.prepare(`
      SELECT id, display_name as displayName, avatar, role, namecard_frame as namecardFrame, avatar_frame as avatarFrame
      FROM users WHERE id = ?
    `).get(creatorId) || null;

      const recent = db.prepare(`
      SELECT u.id, u.display_name as displayName, u.avatar, u.role, u.namecard_frame as namecardFrame, u.avatar_frame as avatarFrame
      FROM community_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.community_id = ? AND cm.user_id != ? AND (cm.status IS NULL OR cm.status = 'active')
      ORDER BY cm.created_at DESC
      LIMIT 8
    `).all(commId, creatorId);

      const total = db.prepare("SELECT count(*) as count FROM community_members WHERE community_id = ? AND (status IS NULL OR status = 'active')").get(commId)?.count || 0;

      return {
        creator: creator ? {
          id: creator.id,
          displayName: creator.displayName,
          avatar: creator.avatar || getAvatarEmoji(creator.displayName),
          role: creator.role,
          streakTier: getAuthorStreakTier(creator.id),
          namecardFrame: creator.namecardFrame || "none",
          avatarFrame: creator.avatarFrame || "default"
        } : null,
        recent: recent.map(r => ({
          id: r.id,
          displayName: r.displayName,
          avatar: r.avatar || getAvatarEmoji(r.displayName),
          role: r.role,
          streakTier: getAuthorStreakTier(r.id),
          namecardFrame: r.namecardFrame || "none",
          avatarFrame: r.avatarFrame || "default"
        })),
        total: Number(total)
      };
    } catch (e) {
      return { creator: null, recent: [], total: 0 };
    }
  }
  function getCommunityModerators(commId, creatorId) {
    try {
      return db.prepare(`
        SELECT u.id, u.display_name as displayName, u.avatar, u.role, u.namecard_frame as namecardFrame, u.avatar_frame as avatarFrame,
               COALESCE(cm.role, CASE WHEN u.id = ? THEN 'admin' ELSE 'member' END) as commRole
        FROM users u
        LEFT JOIN community_members cm ON cm.user_id = u.id AND cm.community_id = ?
        WHERE u.id = ? OR (cm.community_id = ? AND cm.role IN ('admin', 'moderator') AND (cm.status IS NULL OR cm.status = 'active'))
        GROUP BY u.id
        ORDER BY CASE WHEN u.id = ? THEN 0 WHEN cm.role = 'admin' THEN 1 ELSE 2 END, cm.created_at ASC
        LIMIT 8
      `).all(creatorId, commId, creatorId, commId, creatorId).map(m => ({
        id: m.id,
        displayName: m.displayName,
        initials: m.avatar || getAvatarEmoji(m.displayName),
        role: m.role,
        commRole: m.id === creatorId ? "admin" : m.commRole,
        isCreator: m.id === creatorId,
        streakTier: getAuthorStreakTier(m.id),
        namecardFrame: m.namecardFrame || "default",
        avatarFrame: m.avatarFrame || "default",
      }));
    } catch {
      return [];
    }
  }

  if (method === "GET" && pathName === "/api/communities") {
    const viewer = sessionFrom(request);
    const viewerId = (viewer && viewer.id != null) ? Number(viewer.id) : null;
    const isAdminOrTa = Boolean(viewer && (viewer.role === "admin" || viewer.role === "ta"));

    const rows = db.prepare(`
      SELECT 
        c.id, c.name, c.slug, c.description, c.academic_subject AS subject,c.accent_color AS accent, c.base_color AS baseColor, c.pinned_color AS pinnedColor, c.cover_image as coverImage, c.avatar, c.privacy,
        c.rules, c.guide, COALESCE(c.is_hidden, 0) as isHidden, c.status, c.dissolved_at as dissolvedAt, c.delete_scheduled_at as deleteScheduledAt, c.last_edited_at as lastEditedAt,
        c.creator_id as creatorId, c.created_at as createdAt,
        u.display_name as creatorName,
        (SELECT count(*) FROM community_members cm WHERE cm.community_id = c.id AND (cm.status IS NULL OR cm.status = 'active')) as membersCount,
        (SELECT count(*) FROM community_members cm WHERE cm.community_id = c.id AND cm.status = 'pending') as pendingCount,
        (SELECT count(*) FROM posts p WHERE p.community_id = c.id AND p.status = 'visible') as postsCount,
        ${viewerId ? `(SELECT role FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : 'NULL'} as userRole,
        ${viewerId ? `(SELECT status FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : 'NULL'} as memberStatus,
        ${viewerId ? `(SELECT can_post FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : '1'} as userCanPost,
        ${viewerId ? `(SELECT can_comment FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : '1'} as userCanComment,
        ${viewerId ? `(SELECT is_muted FROM community_notification_settings cns WHERE cns.community_id = c.id AND cns.user_id = ${viewerId})` : '0'} as isMuted,
        ${viewerId ? `(SELECT 1 FROM community_bans cb WHERE cb.community_id = c.id AND cb.user_id = ${viewerId})` : '0'} as isBanned
      FROM communities c
      JOIN users u ON u.id = c.creator_id
      ORDER BY c.created_at ASC
    `).all();

    const list = rows
      .filter(r => {
        const isMember = r.userRole != null && r.memberStatus === 'active';
        const isCreator = viewerId != null && viewerId === r.creatorId;
        const isCommAdmin = isMember && ['admin','moderator'].includes(r.userRole);
        const isManager = Boolean(isCreator || isCommAdmin || isAdminOrTa);
        if (r.isHidden && !isManager && !isMember) return false;
        return true;
      })
      .map(r => {
      const isMember = r.userRole != null && r.memberStatus === 'active';
      const isPending = r.userRole != null && r.memberStatus === 'pending';
      const isCreator = viewerId != null && viewerId === r.creatorId;
      const isCommAdmin = isMember && ['admin','moderator'].includes(r.userRole);
      const isManager = Boolean(isCreator || isCommAdmin || isAdminOrTa);

      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description || "",
        subject:r.subject || "", accent:r.accent || "",
        keyColor: r.accent || "", baseColor: r.baseColor || "", pinnedColor: r.pinnedColor || "",
        coverImage: r.coverImage || "default",
        createdAt: r.createdAt || null,
        avatar: r.avatar || "📚",
        privacy: r.privacy,
        rules: r.rules || "",
        guide: r.guide || "",
        isHidden: Boolean(r.isHidden),
        status: r.status || "active",
        dissolvedAt: r.dissolvedAt || null,
        deleteScheduledAt: r.deleteScheduledAt || null,
        lastEditedAt: r.lastEditedAt || null,
        creatorId: r.creatorId,
        creatorName: r.creatorName,
        membersCount: Number(r.membersCount || 0),
        pendingCount: isManager ? Number(r.pendingCount || 0) : 0,
        postsCount: Number(r.postsCount || 0),
        isMember,
        isPending,
        isCreator,
        isManager,
        userRole: r.userRole || null,
        memberStatus: r.memberStatus || null,
        canPost: isCreator ? true : ((r.userRole != null && r.userCanPost === 0) ? false : (isManager || (isMember && r.userCanPost !== 0))),
        canComment: isCreator ? true : ((r.userRole != null && r.userCanComment === 0) ? false : (isManager || (isMember && r.userCanComment !== 0))),
        isMuted: Boolean(r.isMuted),
        isBanned: Boolean(r.isBanned),
        canView: r.privacy !== "private" || isMember || isManager || isAdminOrTa,
        membersPreview: getCommunityMembersPreview(r.id, r.creatorId),
        moderators: getCommunityModerators(r.id, r.creatorId)
      };
    });

    return json(response, 200, { communities: list }, { ETag: "auto", "Cache-Control": "private, no-cache" });
  }

  const commDetailMatch = pathName.match(/^\/api\/communities\/([a-zA-Z0-9_-]+)$/);
  if (method === "GET" && commDetailMatch && pathName !== "/api/communities/join" && pathName !== "/api/communities/leave") {
    const rawParam = commDetailMatch[1];
    const isNum = /^\d+$/.test(rawParam);
    const viewer = sessionFrom(request);
    const viewerId = (viewer && viewer.id != null) ? Number(viewer.id) : null;
    const isAdminOrTa = Boolean(viewer && (viewer.role === "admin" || viewer.role === "ta"));

    const comm = db.prepare(`
      SELECT 
        c.id, c.name, c.slug, c.description, c.academic_subject AS subject,c.accent_color AS accent, c.base_color AS baseColor, c.pinned_color AS pinnedColor, c.cover_image as coverImage, c.avatar, c.privacy,
        c.rules, c.guide, COALESCE(c.is_hidden, 0) as isHidden, c.status, c.dissolved_at as dissolvedAt, c.delete_scheduled_at as deleteScheduledAt, c.last_edited_at as lastEditedAt,
        c.creator_id as creatorId, c.created_at as createdAt,
        u.display_name as creatorName,
        (SELECT count(*) FROM community_members cm WHERE cm.community_id = c.id AND (cm.status IS NULL OR cm.status = 'active')) as membersCount,
        (SELECT count(*) FROM community_members cm WHERE cm.community_id = c.id AND cm.status = 'pending') as pendingCount,
        (SELECT count(*) FROM posts p WHERE p.community_id = c.id AND p.status = 'visible') as postsCount,
        ${viewerId ? `(SELECT role FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : 'NULL'} as userRole,
        ${viewerId ? `(SELECT status FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : 'NULL'} as memberStatus,
        ${viewerId ? `(SELECT can_post FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : '1'} as userCanPost,
        ${viewerId ? `(SELECT can_comment FROM community_members cm WHERE cm.community_id = c.id AND cm.user_id = ${viewerId})` : '1'} as userCanComment,
        ${viewerId ? `(SELECT is_muted FROM community_notification_settings cns WHERE cns.community_id = c.id AND cns.user_id = ${viewerId})` : '0'} as isMuted,
        ${viewerId ? `(SELECT 1 FROM community_bans cb WHERE cb.community_id = c.id AND cb.user_id = ${viewerId})` : '0'} as isBanned
      FROM communities c
      JOIN users u ON u.id = c.creator_id
      WHERE ${isNum ? "c.id = ?" : "c.slug = ?"}
    `).get(isNum ? Number(rawParam) : rawParam);

    if (!comm) return error(response, 404, "Không tìm thấy cộng đồng.");

    const isMember = comm.userRole != null && comm.memberStatus === 'active';
    const isPending = comm.userRole != null && comm.memberStatus === 'pending';
    const isCreator = viewerId != null && viewerId === comm.creatorId;
    const isCommAdmin = isMember && ['admin','moderator'].includes(comm.userRole);
    const isManager = Boolean(isCreator || isCommAdmin || isAdminOrTa);
    const canView = comm.privacy !== "private" || isMember || isManager || isAdminOrTa;

    return json(response, 200, {
      community: {
        id: comm.id,
        name: comm.name,
        slug: comm.slug,
        description: comm.description || "",
        subject: comm.subject || "",
        accent: comm.accent || "",
        keyColor: comm.accent || "",
        baseColor: comm.baseColor || "",
        pinnedColor: comm.pinnedColor || "",
        coverImage: comm.coverImage || "default",
        createdAt: comm.createdAt || null,
        avatar: comm.avatar || "📚",
        privacy: comm.privacy,
        rules: comm.rules || "",
        guide: comm.guide || "",
        isHidden: Boolean(comm.isHidden),
        status: comm.status || "active",
        dissolvedAt: comm.dissolvedAt || null,
        deleteScheduledAt: comm.deleteScheduledAt || null,
        lastEditedAt: comm.lastEditedAt || null,
        creatorId: comm.creatorId,
        creatorName: comm.creatorName,
        membersCount: Number(comm.membersCount || 0),
        pendingCount: isManager ? Number(comm.pendingCount || 0) : 0,
        postsCount: Number(comm.postsCount || 0),
        isMember,
        isPending,
        isCreator,
        isManager,
        userRole: comm.userRole || null,
        memberStatus: comm.memberStatus || null,
        canPost: isCreator ? true : ((comm.userRole != null && comm.userCanPost === 0) ? false : (isManager || (isMember && comm.userCanPost !== 0))),
        canComment: isCreator ? true : ((comm.userRole != null && comm.userCanComment === 0) ? false : (isManager || (isMember && comm.userCanComment !== 0))),
        isMuted: Boolean(comm.isMuted),
        isBanned: Boolean(comm.isBanned),
        canView,
        membersPreview: getCommunityMembersPreview(comm.id, comm.creatorId),
        moderators: getCommunityModerators(comm.id, comm.creatorId)
      }
    });
  }

  if (method === "POST" && pathName === "/api/communities") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const streakInfo = calculateUserStreak(user.id);
    const userStreak = Number(streakInfo.streak || 0);
    const isEligible = user.role === "admin" || user.role === "ta" || (progress.enabled ? progress.hasPerk(db,user.id,20,50) : userStreak >= 50);
    if (!isEligible) {
      return error(response, 403, progress.enabled ? "Tạo cộng đồng mở ở cấp 20." : `Quyền tạo mới cộng đồng chỉ dành cho thành viên đạt chuỗi 50 ngày trở lên (Học giả uyên bác) hoặc Quản trị viên. Chuỗi hiện tại của bạn: ${userStreak} ngày.`);
    }

    const { name, slug: rawSlug, description, coverImage, avatar, privacy, rules, subject, accent } = await readJSON(request);
    if (!name || typeof name !== "string" || name.trim().length < 3 || name.trim().length > 50) {
      return error(response, 400, "Tên cộng đồng phải từ 3 đến 50 ký tự.");
    }
    const cleanPrivacy = ["public", "restricted", "private"].includes(privacy) ? privacy : "public";
    const trimmedName = name.trim();

    const slugSource = (typeof rawSlug === "string" && rawSlug.trim()) ? rawSlug.trim() : trimmedName;
    let slug = slugSource
      .toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50);
    if (!slug || slug.length < 3) slug = `community-${Date.now()}`;

    const existing = db.prepare("SELECT id FROM communities WHERE LOWER(name) = LOWER(?) OR slug = ?").get(trimmedName, slug);
    if (existing) {
      return error(response, 400, "Tên hoặc định danh cộng đồng này đã tồn tại, vui lòng chọn tên khác.");
    }

    const defaultRules = typeof rules === "string" && rules.trim() ? rules.trim().slice(0, 2000) : "1. Tôn trọng và văn minh trong thảo luận học thuật.\n2. Không chia sẻ tài liệu vi phạm bản quyền hoặc thông tin sai lệch.\n3. Đăng bài đúng chủ đề và ghi rõ nguồn tham khảo.";
    const defaultGuide = "Chào mừng bạn đến với cộng đồng! Hãy đọc kỹ phần giới thiệu, chọn đúng chủ đề khi đăng bài và tích cực trao đổi học thuật cùng mọi người.";

    const rawCommCover = typeof coverImage === "string" ? coverImage.trim() : "default";
    if (rawCommCover.startsWith("data:image/")) {
      if (!/^data:image\/(webp|png|jpeg|jpg|gif);base64,/i.test(rawCommCover)) {
        return error(response, 400, "Ảnh bìa cần là PNG, JPG, WebP hoặc GIF hợp lệ.");
      }
      if (rawCommCover.length > 420000) {
        return error(response, 400, "Ảnh bìa quá lớn (tối đa ~300 KB sau nén).");
      }
      const coverGuard = checkProtectedCoverDataUrl(rawCommCover);
      if (coverGuard.blocked) {
        return error(response, 403, "Không thể tải lên ảnh bìa thuộc bộ sưu tập giới hạn hoặc mốc chuỗi của RE:SEARCH.");
      }
    } else if (/\/?covers\//i.test(rawCommCover) || /public\/assets\//i.test(rawCommCover)) {
      return error(response, 403, "Không thể sử dụng ảnh bìa thuộc bộ sưu tập giới hạn của RE:SEARCH.");
    }

    const result = db.prepare(`
      INSERT INTO communities (name, slug, description, cover_image, avatar, privacy, creator_id, rules, guide, academic_subject,accent_color,status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(
      trimmedName,
      slug,
      (typeof description === "string" ? description.trim() : "").slice(0, 500),
      rawCommCover.slice(0, 420000) || "default",
      typeof avatar === "string" && avatar.trim() ? avatar.trim() : "📚",
      cleanPrivacy,
      user.id,
      defaultRules, defaultGuide, String(subject || "").trim().slice(0, 80),
      /^#[0-9a-f]{6}$/i.test(accent) ? accent : null
    );

    const newCommId = result.lastInsertRowid;
    db.prepare(`
      INSERT INTO community_members (community_id, user_id, role, status, can_post, can_comment)
      VALUES (?, ?, 'admin', 'active', 1, 1)
    `).run(newCommId, user.id);

    try {
      recordContribution(user.id, "community_created", 15, "community", newCommId, `Sáng lập cộng đồng "${trimmedName}"`);
    } catch (e) { }

    const createdSubject = String(subject || "").trim().slice(0, 80);
    const createdAccent = /^#[0-9a-f]{6}$/i.test(accent) ? accent : "";
    return json(response, 201, {
      ok: true,
      community: {
        id: newCommId,
        name: trimmedName,
        slug,
        description: description || "",
        subject: createdSubject,
        accent: createdAccent,
        keyColor: createdAccent,
        baseColor: "",
        pinnedColor: "",
        coverImage: rawCommCover.slice(0, 420000) || "default",
        avatar: avatar || "📚",
        privacy: cleanPrivacy,
        rules: defaultRules,
        guide: defaultGuide,
        status: "active",
        creatorId: user.id,
        creatorName: user.displayName,
        membersCount: 1,
        pendingCount: 0,
        postsCount: 0,
        isMember: true,
        isPending: false,
        isCreator: true,
        isManager: true,
        userRole: "admin",
        memberStatus: "active",
        canPost: true,
        canComment: true,
        isMuted: false,
        canView: true
      }
    });
  }

  const joinMatch = pathName.match(/^\/api\/communities\/(\d+)\/join$/);
  if (method === "POST" && joinMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(joinMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");

    if (comm.status === "dissolving") {
      return error(response, 400, "Cộng đồng đã giải tán, không thể tham gia.");
    }

    const banned = db.prepare("SELECT 1 FROM community_bans WHERE community_id = ? AND user_id = ?").get(commId, user.id);
    if (banned) {
      return error(response, 403, "Bạn đã bị chặn khỏi cộng đồng này.");
    }

    const existingMember = db.prepare("SELECT id, role, status FROM community_members WHERE community_id = ? AND user_id = ?").get(commId, user.id);
    if (existingMember) {
      if (existingMember.status === "pending") {
        return json(response, 200, { ok: true, message: "Yêu cầu gia nhập của bạn đang chờ quản trị viên phê duyệt.", isPending: true, isMember: false });
      }
      return json(response, 200, { ok: true, message: "Bạn đã là thành viên của cộng đồng này.", isMember: true, role: existingMember.role });
    }

    if (comm.privacy === "private") {
      db.prepare("INSERT INTO community_members (community_id, user_id, role, status, can_post, can_comment) VALUES (?, ?, 'member', 'pending', 1, 1)").run(commId, user.id);
      try {
        const managerIds = new Set([comm.creator_id]);
        const staffRows = db.prepare("SELECT user_id FROM community_members WHERE community_id = ? AND status = 'active' AND role IN ('admin', 'moderator')").all(commId);
        for (const sr of staffRows) managerIds.add(sr.user_id);
        managerIds.delete(user.id);
        for (const mgrId of managerIds) {
          createNotification(
            mgrId,
            "activity",
            "community",
            "Yêu cầu tham gia cộng đồng",
            `${user.display_name} đã gửi yêu cầu tham gia "${comm.name}".`,
            `/re/${comm.slug}`,
            user.id
          );
        }
      } catch (_) { }
      return json(response, 200, { ok: true, message: "Đã gửi yêu cầu tham gia. Vui lòng chờ quản trị viên phê duyệt.", isPending: true, isMember: false });
    }

    const initialCanPost = comm.privacy === "restricted" ? 0 : 1;
    const initialCanComment = 1;
    db.prepare("INSERT INTO community_members (community_id, user_id, role, status, can_post, can_comment) VALUES (?, ?, 'member', 'active', ?, ?)").run(commId, user.id, initialCanPost, initialCanComment);
    const membersCount = db.prepare("SELECT count(*) as count FROM community_members WHERE community_id = ? AND (status IS NULL OR status = 'active')").get(commId)?.count || 1;

    return json(response, 200, {
      ok: true,
      message: comm.privacy === "restricted"
        ? `Đã tham gia cộng đồng "${comm.name}" (chế độ Hạn chế: quản trị viên sẽ cấp quyền đăng bài).`
        : `Đã tham gia cộng đồng "${comm.name}"!`,
      isMember: true,
      role: "member",
      canPost: initialCanPost === 1,
      membersCount
    });
  }

  const leaveMatch = pathName.match(/^\/api\/communities\/(\d+)\/leave$/);
  if (method === "POST" && leaveMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(leaveMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");

    if (comm.creator_id === user.id) {
      return error(response, 400, "Bạn là người sáng lập của cộng đồng này nên không thể rời khỏi. Nếu muốn dừng hoạt động, bạn có thể chọn Giải tán cộng đồng.");
    }

    db.prepare("DELETE FROM community_members WHERE community_id = ? AND user_id = ?").run(commId, user.id);
    const membersCount = db.prepare("SELECT count(*) as count FROM community_members WHERE community_id = ? AND (status IS NULL OR status = 'active')").get(commId)?.count || 0;

    return json(response, 200, { ok: true, message: `Đã rời cộng đồng "${comm.name}".`, isMember: false, membersCount });
  }

  const dissolveMatch = pathName.match(/^\/api\/communities\/(\d+)\/dissolve$/);
  if (method === "POST" && dissolveMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(dissolveMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");

    const isCreatorOrAdmin = user.role === "admin" || comm.creator_id === user.id;
    if (!isCreatorOrAdmin) {
      return error(response, 403, "Chỉ Quản trị viên (Admin) và Người sáng lập mới có quyền giải tán cộng đồng.");
    }
    if (comm.status === "dissolving") {
      return error(response, 400, "Cộng đồng này đã ở trạng thái giải tán.");
    }

    const deleteScheduledAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(`
      UPDATE communities SET
        status = 'dissolving',
        dissolved_at = CURRENT_TIMESTAMP,
        delete_scheduled_at = ?
      WHERE id = ?
    `).run(deleteScheduledAt, commId);

    return json(response, 200, {
      ok: true,
      message: "Cộng đồng đã giải tán. Mọi bài đăng và hoạt động sẽ được xóa vĩnh viễn sau 30 ngày.",
      status: "dissolving",
      deleteScheduledAt
    });
  }

  const cancelDissolveMatch = pathName.match(/^\/api\/communities\/(\d+)\/cancel-dissolve$/);
  if (method === "POST" && cancelDissolveMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(cancelDissolveMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");

    const isCreatorOrAdmin = user.role === "admin" || comm.creator_id === user.id;
    if (!isCreatorOrAdmin) {
      return error(response, 403, "Chỉ Quản trị viên (Admin) và Người sáng lập mới có quyền hủy giải tán.");
    }
    if (comm.status !== "dissolving") {
      return error(response, 400, "Cộng đồng không ở trạng thái giải tán.");
    }

    db.prepare(`
      UPDATE communities SET
        status = 'active',
        dissolved_at = NULL,
        delete_scheduled_at = NULL,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(commId);

    return json(response, 200, {
      ok: true,
      message: "Đã hủy giải tán và khôi phục hoạt động cho cộng đồng.",
      status: "active",
      deleteScheduledAt: null
    });
  }

  const appearanceMatch = pathName.match(/^\/api\/communities\/(\d+)\/appearance$/);
  if (method === "POST" && appearanceMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(appearanceMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") {
      return error(response, 400, "Cộng đồng đang giải tán, không thể chỉnh sửa giao diện.");
    }
    if (!isCommunityAdminOrHigher(comm, user)) {
      return error(response, 403, "Chỉ Người sáng lập hoặc Quản trị viên mới có quyền tùy chỉnh giao diện cộng đồng.");
    }
    const { keyColor, baseColor, pinnedColor, coverImage } = await readJSON(request);
    const hexOrNull = (val) => (typeof val === "string" && /^#[0-9a-f]{6}$/i.test(val.trim())) ? val.trim() : null;
    const nextKey = keyColor === "" ? null : (hexOrNull(keyColor) ?? comm.accent_color);
    const nextBase = baseColor === "" ? null : (hexOrNull(baseColor) ?? comm.base_color);
    const nextPinned = pinnedColor === "" ? null : (hexOrNull(pinnedColor) ?? comm.pinned_color);
    let nextCover = comm.cover_image || "default";
    if (typeof coverImage === "string" && coverImage.trim()) {
      const trimmedCover = coverImage.trim();
      const userLevel = progress.enabled ? (() => { try { return progress.totals(db, user.id).level; } catch { return 1; } })() : 60;
      const isPrivileged = user.role === "admin" || user.role === "ta";
      const isPresetGradient = trimmedCover === "default" || trimmedCover.startsWith("linear-gradient(");
      if (!isPresetGradient && !isPrivileged && userLevel < 60) {
        return error(response, 403, "Ảnh bìa cộng đồng tùy chỉnh yêu cầu đạt cấp 60 trở lên.");
      }
      if (trimmedCover.startsWith("data:image/")) {
        if (!/^data:image\/(webp|png|jpeg|jpg|gif);base64,/i.test(trimmedCover)) {
          return error(response, 400, "Ảnh bìa cần là PNG, JPG, WebP hoặc GIF hợp lệ.");
        }
        if (trimmedCover.length > 420000) {
          return error(response, 400, "Ảnh bìa quá lớn (tối đa ~300 KB sau nén).");
        }
        const coverGuard = checkProtectedCoverDataUrl(trimmedCover);
        if (coverGuard.blocked) {
          return error(response, 403, "Không thể tải lên ảnh bìa thuộc bộ sưu tập giới hạn hoặc mốc chuỗi của RE:SEARCH.");
        }
        nextCover = trimmedCover;
      } else if (/\/?covers\//i.test(trimmedCover) || /public\/assets\//i.test(trimmedCover)) {
        return error(response, 403, "Không thể sử dụng ảnh bìa thuộc bộ sưu tập giới hạn của RE:SEARCH.");
      } else {
        nextCover = trimmedCover.slice(0, 500);
      }
    }
    db.prepare(`
      UPDATE communities SET accent_color = ?, base_color = ?, pinned_color = ?, cover_image = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nextKey, nextBase, nextPinned, nextCover, commId);
    return json(response, 200, {
      ok: true,
      message: "Đã cập nhật giao diện cộng đồng!",
      appearance: {
        keyColor: nextKey || "",
        baseColor: nextBase || "",
        pinnedColor: nextPinned || "",
        coverImage: nextCover,
      }
    });
  }

    const patchCommMatch = pathName.match(/^\/api\/communities\/(\d+)$/);
  if (method === "PATCH" && patchCommMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(patchCommMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán, không thể chỉnh sửa.");
    if (!isCommunityAdminOrHigher(comm, user)) return error(response, 403, "Không có quyền chỉnh sửa cộng đồng.");
    const { avatar } = await readJSON(request);
    if (typeof avatar === "string" && avatar.trim()) {
      db.prepare("UPDATE communities SET avatar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(avatar.trim().slice(0, 16), commId);
    }
    return json(response, 200, { ok: true });
  }

  const modSettingsMatch = pathName.match(/^\/api\/communities\/(\d+)\/mod-settings$/);
  if (method === "POST" && modSettingsMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(modSettingsMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") {
      return error(response, 400, "Cộng đồng đang giải tán, không thể thay đổi cài đặt.");
    }
    if (!canManageCommunity(comm, user)) {
      return error(response, 403, "Bạn không có quyền quản lý cài đặt cộng đồng này.");
    }
    const { section, name, description, guide, avatar, subject, privacy, isHidden, rules } = await readJSON(request);
    if (section === "general") {
      const nextName = typeof name === "string" ? name.trim() : comm.name;
      if (nextName !== comm.name && !isCommunityAdminOrHigher(comm, user)) {
        return error(response, 403, "Chỉ Người sáng lập hoặc Quản trị viên mới có quyền đổi tên cộng đồng.");
      }
      if (!nextName || nextName.length < 3 || nextName.length > 50) {
        return error(response, 400, "Tên cộng đồng phải từ 3 đến 50 ký tự.");
      }
      const dup = db.prepare("SELECT id FROM communities WHERE LOWER(name) = LOWER(?) AND id != ?").get(nextName, commId);
      if (dup) return error(response, 400, "Tên cộng đồng này đã tồn tại.");
      const nextDesc = typeof description === "string" ? description.trim().slice(0, 500) : (comm.description || "");
      const nextGuide = typeof guide === "string" ? guide.trim().slice(0, 3000) : (comm.guide || "");
      const nextAvatar = (typeof avatar === "string" && avatar.trim()) ? avatar.trim().slice(0, 16) : (comm.avatar || "📚");
      const nextSubject = typeof subject === "string" ? subject.trim().slice(0, 80) : (comm.academic_subject || "");
      db.prepare("UPDATE communities SET name = ?, description = ?, guide = ?, avatar = ?, academic_subject = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(nextName, nextDesc, nextGuide, nextAvatar, nextSubject, commId);
      return json(response, 200, { ok: true, name: nextName, description: nextDesc, guide: nextGuide, avatar: nextAvatar, subject: nextSubject });
    }
    if (section === "privacy") {
      if (!isCommunityAdminOrHigher(comm, user)) {
        return error(response, 403, "Chỉ Người sáng lập hoặc Quản trị viên mới có quyền thay đổi quyền riêng tư.");
      }
      const nextPrivacy = ["public", "restricted", "private"].includes(privacy) ? privacy : comm.privacy;
      const nextHidden = isHidden ? 1 : 0;
      db.prepare("UPDATE communities SET privacy = ?, is_hidden = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(nextPrivacy, nextHidden, commId);
      return json(response, 200, { ok: true, privacy: nextPrivacy, isHidden: Boolean(nextHidden) });
    }
    if (section === "rules") {
      if (typeof rules !== "string" || rules.length > 3000) return error(response, 400, "Nội quy quá dài. Vui lòng rút gọn.");
      const nextRules = rules.trim();
      db.prepare("UPDATE communities SET rules = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(nextRules, commId);
      return json(response, 200, { ok: true, rules: nextRules });
    }
    return error(response, 400, "Phân mục cài đặt không hợp lệ.");
  }

  const editCommMatch = pathName.match(/^\/api\/communities\/(\d+)\/edit$/);
  if (method === "POST" && editCommMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(editCommMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán, không thể chỉnh sửa.");

    const isCreatorOrAdmin = user.role === "admin" || comm.creator_id === user.id;
    if (!isCreatorOrAdmin) {
      return error(response, 403, "Chỉ Người sáng lập hoặc Quản trị viên mới có quyền chỉnh sửa thông tin cộng đồng.");
    }

    if (user.role !== "admin" && comm.last_edited_at) {
      const isoEdited = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(comm.last_edited_at) ? comm.last_edited_at : comm.last_edited_at.replace(" ", "T") + "Z";
      const lastEdited = new Date(isoEdited).getTime();
      const diffMs = Date.now() - lastEdited;
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      if (diffDays < 14) {
        const remainingDays = Math.ceil(14 - diffDays);
        return error(response, 400, `Thông tin cộng đồng chỉ được sửa 14 ngày một lần. Vui lòng thử lại sau ${remainingDays} ngày nữa.`);
      }
    }

    const { name, description, coverImage, avatar, privacy, rules, subject, accent } = await readJSON(request);
    if (!name || typeof name !== "string" || name.trim().length < 3 || name.trim().length > 50) {
      return error(response, 400, "Tên cộng đồng phải từ 3 đến 50 ký tự.");
    }
    const cleanPrivacy = ["public", "restricted", "private"].includes(privacy) ? privacy : "public";
    const trimmedName = name.trim();

    const existing = db.prepare("SELECT id FROM communities WHERE LOWER(name) = LOWER(?) AND id != ?").get(trimmedName, commId);
    if (existing) {
      return error(response, 400, "Tên cộng đồng này đã được sử dụng bởi cộng đồng khác.");
    }

    db.prepare(`
      UPDATE communities SET
        name = ?,
        description = ?,
        cover_image = ?,
        avatar = ?,
        privacy = ?,
        rules = ?, academic_subject=?, accent_color=?,
        last_edited_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      trimmedName,
      (typeof description === "string" ? description.trim() : "").slice(0, 500),
      typeof coverImage === "string" && coverImage ? coverImage.trim() : (comm.cover_image || "default"),
      typeof avatar === "string" && avatar.trim() ? avatar.trim() : (comm.avatar || "📚"),
      cleanPrivacy,
      typeof rules === "string" ? rules.trim().slice(0, 2000) : (comm.rules || ""),
      user.role==="admin" ? String(subject ?? comm.academic_subject ?? "").trim().slice(0,80) : comm.academic_subject,
      user.role==="admin" && /^#[0-9a-f]{6}$/i.test(accent) ? accent : comm.accent_color,
      commId
    );

    return json(response, 200, {
      ok: true,
      message: "Cập nhật thông tin cộng đồng thành công!",
      community: {
        id: commId,
        name: trimmedName,
        slug: comm.slug,
        description: description || "",
        coverImage: coverImage || comm.cover_image,
        avatar: avatar || comm.avatar,
        privacy: cleanPrivacy,
        rules: rules || "",
        lastEditedAt: new Date().toISOString()
      }
    });
  }

  const membersMatch = pathName.match(/^\/api\/communities\/(\d+)\/members$/);
  if (method === "GET" && membersMatch) {
    const viewer = sessionFrom(request);
    const viewerId = (viewer && viewer.id != null) ? Number(viewer.id) : null;
    const commId = Number(membersMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");

    const isManager = canManageCommunity(comm, viewer);

    if (comm.privacy === "private" && !isManager) {
      const isMember = viewerId ? db.prepare("SELECT 1 FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'active'").get(commId, viewerId) : false;
      if (!isMember) {
        return error(response, 403, "Bạn không có quyền xem thành viên của cộng đồng riêng tư này.");
      }
    }

    const rows = db.prepare(`
      SELECT 
        cm.id, cm.user_id as userId, cm.role as commRole, cm.status, 
        cm.can_post as canPost, cm.can_comment as canComment, cm.created_at as joinedAt,
        u.display_name as displayName, u.avatar, u.role as userRole, u.cover_image as coverImage, u.student_id as studentId,
        u.namecard_frame as namecardFrame, u.avatar_frame as avatarFrame
      FROM community_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.community_id = ?
      ORDER BY 
        CASE WHEN u.id = ? THEN 0 WHEN cm.role = 'admin' THEN 1 WHEN cm.role = 'moderator' THEN 2 ELSE 3 END,
        cm.created_at ASC
    `).all(commId, comm.creator_id);

    const activeMembers = [];
    const pendingMembers = [];

    rows.forEach(r => {
      const isSelf = viewer && viewer.id === r.userId;
      const item = {
        id: r.id,
        userId: r.userId,
        displayName: r.displayName,
        avatar: r.avatar || getAvatarEmoji(r.displayName),
        coverImage: r.coverImage || "default",
        userRole: r.userRole,
        commRole: r.commRole,
        isCreator: r.userId === comm.creator_id,
        status: r.status || "active",
        canPost: r.canPost !== 0,
        canComment: r.canComment !== 0,
        joinedAt: r.joinedAt,
        studentId: isSelf ? r.studentId : null,
        streakTier: getAuthorStreakTier(r.userId),
        namecardFrame: r.namecardFrame || "none",
        avatarFrame: r.avatarFrame || "default"
      };
      if (r.status === "pending") {
        pendingMembers.push(item);
      } else {
        activeMembers.push(item);
      }
    });

    const bannedMembers = isManager ? db.prepare(`
      SELECT cb.user_id as userId, cb.reason, cb.created_at as bannedAt,
             u.display_name as displayName, u.avatar, u.role as userRole, u.avatar_frame as avatarFrame
      FROM community_bans cb
      JOIN users u ON u.id = cb.user_id
      WHERE cb.community_id = ?
      ORDER BY cb.created_at DESC
    `).all(commId).map(b => ({
      userId: b.userId,
      displayName: b.displayName,
      avatar: b.avatar || getAvatarEmoji(b.displayName),
      userRole: b.userRole,
      avatarFrame: b.avatarFrame || "default",
      streakTier: getAuthorStreakTier(b.userId),
      reason: b.reason || "",
      bannedAt: b.bannedAt
    })) : [];

    return json(response, 200, {
      members: activeMembers,
      pendingMembers: isManager ? pendingMembers : [],
      bannedMembers,
      isManager,
      commPrivacy: comm.privacy,
      commStatus: comm.status,
      creatorId: comm.creator_id,
      totalCount: activeMembers.length,
      pendingCount: pendingMembers.length,
      bannedCount: bannedMembers.length
    });
  }

  function isPlatformMod(u) {
    return Boolean(u && (u.role === "admin" || u.role === "ta"));
  }
  function isCommunityStaff(id, uid) {
    return Boolean(db.prepare("SELECT 1 FROM community_members WHERE community_id=? AND user_id=? AND status='active' AND role IN ('admin','moderator')").get(id, uid));
  }
  function isCommunityAdminOrHigher(comm, u) {
    if (!comm || !u) return false;
    if (isPlatformMod(u) || comm.creator_id === u.id) return true;
    return Boolean(db.prepare("SELECT 1 FROM community_members WHERE community_id=? AND user_id=? AND status='active' AND role='admin'").get(comm.id, u.id));
  }
  function canManageCommunity(comm, u) {
    if (!comm || !u) return false;
    return Boolean(isPlatformMod(u) || comm.creator_id === u.id || isCommunityStaff(comm.id, u.id));
  }

  const roleChange = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/role$/);
  if (method === "POST" && roleChange) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const [, id, uid] = roleChange.map(Number);
    const { role } = await readJSON(request);
    const comm = db.prepare("SELECT creator_id, status FROM communities WHERE id=?").get(id);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán, không thể thay đổi vai trò.");
    if ((!isPlatformMod(user) && user.id !== comm.creator_id) || uid === user.id || uid === comm.creator_id)
      return error(response, 403, "Bạn không thể thay đổi vai trò này.");
    if (!["member","moderator"].includes(role)) return error(response, 400, "Vai trò không hợp lệ.");
    const result = db.prepare("UPDATE community_members SET role=? WHERE community_id=? AND user_id=? AND status='active' AND role IN ('member','moderator')").run(role,id,uid);
    if (!result.changes) return error(response, 400, "Hãy chọn thành viên đang hoạt động.");
    return json(response, 200, {ok:true});
  }

  const kickMatch = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/kick$/);
  if (method === "POST" && kickMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(kickMatch[1]);
    const targetUserId = Number(kickMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");

    const isManager = isPlatformMod(user) || comm.creator_id === user.id ||
      (isCommunityStaff(commId, user.id) && !isCommunityStaff(commId, targetUserId));
    if (targetUserId === comm.creator_id || targetUserId === user.id) return error(response, 403, "Không thể thao tác với tài khoản này.");
    if (!isManager) {
      return error(response, 403, "Bạn không có quyền mời thành viên rời cộng đồng.");
    }

    db.prepare("DELETE FROM community_members WHERE community_id = ? AND user_id = ?").run(commId, targetUserId);
    createNotification(
      targetUserId,
      "activity",
      "community",
      `Cộng đồng ${comm.name}`,
      `Bạn đã được quản trị viên mời rời khỏi cộng đồng "${comm.name}".`,
      `/re/${comm.slug}`,
      user.id
    );
    return json(response, 200, { ok: true, message: "Đã mời thành viên rời khỏi cộng đồng." });
  }

  const banMatch = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/ban$/);
  if (method === "POST" && banMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(banMatch[1]);
    const targetUserId = Number(banMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");
    if (targetUserId === comm.creator_id || targetUserId === user.id) return error(response, 403, "Không thể thao tác với tài khoản này.");

    const isManager = isPlatformMod(user) || comm.creator_id === user.id ||
      (isCommunityStaff(commId, user.id) && !isCommunityStaff(commId, targetUserId));
    if (!isManager) return error(response, 403, "Bạn không có quyền chặn thành viên này.");

    const { reason } = await readJSON(request).catch(() => ({ reason: "" }));
    const cleanReason = typeof reason === "string" ? reason.trim().slice(0, 300) : "";
    db.prepare("DELETE FROM community_members WHERE community_id = ? AND user_id = ?").run(commId, targetUserId);
    db.prepare(`
      INSERT INTO community_bans (community_id, user_id, banned_by, reason)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(community_id, user_id) DO UPDATE SET banned_by = excluded.banned_by, reason = excluded.reason, created_at = CURRENT_TIMESTAMP
    `).run(commId, targetUserId, user.id, cleanReason);
    createNotification(
      targetUserId,
      "activity",
      "community",
      `Bị chặn khỏi ${comm.name}`,
      cleanReason ? `Bạn đã bị chặn khỏi "${comm.name}". Lý do: ${cleanReason}` : `Bạn đã bị chặn khỏi cộng đồng "${comm.name}".`,
      `/re/${comm.slug}`,
      user.id
    );
    return json(response, 200, { ok: true, message: "Đã chặn thành viên khỏi cộng đồng." });
  }

  const unbanMatch = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/unban$/);
  if (method === "POST" && unbanMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(unbanMatch[1]);
    const targetUserId = Number(unbanMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");
    if (!canManageCommunity(comm, user)) return error(response, 403, "Bạn không có quyền bỏ chặn thành viên.");

    db.prepare("DELETE FROM community_bans WHERE community_id = ? AND user_id = ?").run(commId, targetUserId);
    return json(response, 200, { ok: true, message: "Đã bỏ chặn thành viên." });
  }

  const transferOwnerMatch = pathName.match(/^\/api\/communities\/(\d+)\/transfer-ownership$/);
  if (method === "POST" && transferOwnerMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(transferOwnerMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán, không thể chuyển quyền sở hữu.");
    if (user.role !== "admin" && user.id !== comm.creator_id) {
      return error(response, 403, "Chỉ Người sáng lập hoặc Quản trị viên mới có quyền chuyển quyền sở hữu.");
    }
    const { targetUserId } = await readJSON(request);
    const nextOwnerId = Number(targetUserId);
    if (!nextOwnerId || nextOwnerId === comm.creator_id) {
      return error(response, 400, "Hãy chọn một thành viên hợp lệ khác.");
    }
    const targetMember = db.prepare("SELECT id FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'active'").get(commId, nextOwnerId);
    if (!targetMember) {
      return error(response, 400, "Người nhận phải là thành viên đang hoạt động của cộng đồng.");
    }
    db.exec("BEGIN");
    try {
      const oldCreatorId = comm.creator_id;
      db.prepare("UPDATE communities SET creator_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(nextOwnerId, commId);
      db.prepare("UPDATE community_members SET role = 'admin', can_post = 1, can_comment = 1 WHERE community_id = ? AND user_id = ?").run(commId, nextOwnerId);
      db.prepare(`
        INSERT INTO community_members (community_id, user_id, role, status, can_post, can_comment)
        VALUES (?, ?, 'moderator', 'active', 1, 1)
        ON CONFLICT(community_id, user_id) DO UPDATE SET role = 'moderator', status = 'active'
      `).run(commId, oldCreatorId);
      db.exec("COMMIT");
    } catch (e) {
      try { db.exec("ROLLBACK"); } catch (_) { }
      return error(response, 500, "Không thể chuyển quyền sở hữu.");
    }
    createNotification(
      nextOwnerId,
      "activity",
      "community",
      "Nhận quyền sáng lập cộng đồng",
      `Bạn đã trở thành người sáng lập của cộng đồng "${comm.name}".`,
      `/re/${comm.slug}`,
      user.id
    );
    return json(response, 200, { ok: true, message: "Đã chuyển quyền sáng lập thành công." });
  }

  const removeCommPostMatch = pathName.match(/^\/api\/communities\/(\d+)\/posts\/(\d+)\/remove$/);
  if (method === "POST" && removeCommPostMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(removeCommPostMatch[1]);
    const postId = Number(removeCommPostMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");
    if (!canManageCommunity(comm, user)) {
      return error(response, 403, "Bạn không có quyền gỡ bài viết trong cộng đồng này.");
    }
    const post = db.prepare("SELECT id, author_id, title, community_id FROM posts WHERE id = ? AND community_id = ?").get(postId, commId);
    if (!post) return error(response, 404, "Không tìm thấy bài viết trong cộng đồng này.");
    db.prepare("UPDATE posts SET status = 'hidden', is_pinned = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(postId);
    if (post.author_id && post.author_id !== user.id) {
      createNotification(
        post.author_id,
        "activity",
        "community",
        "Bài viết đã bị gỡ khỏi cộng đồng",
        `Bài "${String(post.title || "").slice(0, 45)}" trong "${comm.name}" đã bị ban điều hành gỡ.`,
        `/re/${comm.slug}`,
        user.id
      );
    }
    return json(response, 200, { ok: true, message: "Đã gỡ bài viết khỏi cộng đồng." });
  }

  const permMatch = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/permissions$/);
  if (method === "POST" && permMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(permMatch[1]);
    const targetUserId = Number(permMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");

    const isManager = isPlatformMod(user) || comm.creator_id === user.id ||
      (isCommunityStaff(commId, user.id) && !isCommunityStaff(commId, targetUserId));
    if (targetUserId === comm.creator_id || targetUserId === user.id) return error(response, 403, "Không thể thao tác với tài khoản này.");
    if (!isManager) {
      return error(response, 403, "Bạn không có quyền thay đổi quyền hạn thành viên.");
    }

    const { canPost, canComment } = await readJSON(request);
    db.prepare(`
      UPDATE community_members SET
        can_post = ?,
        can_comment = ?
      WHERE community_id = ? AND user_id = ?
    `).run(canPost ? 1 : 0, canComment ? 1 : 0, commId, targetUserId);

    return json(response, 200, { ok: true, message: "Đã cập nhật quyền hạn thành viên thành công." });
  }

  const approveMatch = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/approve$/);
  if (method === "POST" && approveMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(approveMatch[1]);
    const targetUserId = Number(approveMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");

    const isManager = isPlatformMod(user) || comm.creator_id === user.id ||
      (isCommunityStaff(commId, user.id) && !isCommunityStaff(commId, targetUserId));
    if (targetUserId === comm.creator_id || targetUserId === user.id) return error(response, 403, "Không thể thao tác với tài khoản này.");
    if (!isManager) {
      return error(response, 403, "Bạn không có quyền phê duyệt thành viên.");
    }

    const { canPost, canComment } = await readJSON(request).catch(() => ({ canPost: true, canComment: true }));
    db.prepare(`
      UPDATE community_members SET
        status = 'active',
        can_post = ?,
        can_comment = ?
      WHERE community_id = ? AND user_id = ? AND status = 'pending'
    `).run(canPost === false ? 0 : 1, canComment === false ? 0 : 1, commId, targetUserId);

    createNotification(
      targetUserId,
      "activity",
      "community",
      `Gia nhập cộng đồng thành công`,
      `Yêu cầu tham gia cộng đồng "${comm.name}" của bạn đã được quản trị viên phê duyệt.`,
      `/re/${comm.slug}`,
      user.id
    );

    return json(response, 200, { ok: true, message: "Đã duyệt thành viên gia nhập cộng đồng." });
  }

  const rejectMatch = pathName.match(/^\/api\/communities\/(\d+)\/members\/(\d+)\/reject$/);
  if (method === "POST" && rejectMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(rejectMatch[1]);
    const targetUserId = Number(rejectMatch[2]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");
    if (comm.status === "dissolving") return error(response, 400, "Cộng đồng đang giải tán.");

    const isManager = isPlatformMod(user) || comm.creator_id === user.id ||
      (isCommunityStaff(commId, user.id) && !isCommunityStaff(commId, targetUserId));
    if (targetUserId === comm.creator_id || targetUserId === user.id) return error(response, 403, "Không thể thao tác với tài khoản này.");
    if (!isManager) {
      return error(response, 403, "Bạn không có quyền từ chối yêu cầu.");
    }

    db.prepare("DELETE FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'pending'").run(commId, targetUserId);
    return json(response, 200, { ok: true, message: "Đã từ chối yêu cầu gia nhập." });
  }

  const notifyMatch = pathName.match(/^\/api\/communities\/(\d+)\/notifications$/);
  if (method === "POST" && notifyMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const commId = Number(notifyMatch[1]);
    const comm = db.prepare("SELECT * FROM communities WHERE id = ?").get(commId);
    if (!comm) return error(response, 404, "Cộng đồng không tồn tại.");

    const existing = db.prepare("SELECT is_muted FROM community_notification_settings WHERE community_id = ? AND user_id = ?").get(commId, user.id);
    const newMuted = existing ? (existing.is_muted ? 0 : 1) : 1;

    db.prepare(`
      INSERT INTO community_notification_settings (community_id, user_id, is_muted)
      VALUES (?, ?, ?)
      ON CONFLICT(community_id, user_id) DO UPDATE SET is_muted = excluded.is_muted
    `).run(commId, user.id, newMuted);

    return json(response, 200, {
      ok: true,
      isMuted: Boolean(newMuted),
      message: newMuted ? "Đã tắt thông báo cho cộng đồng này." : "Đã bật thông báo cho cộng đồng này."
    });
  }

  const previewFiles = {
    "/api/admin/preview": ["index.html","text/html"],
    "/api/admin/preview/app.js": ["app.js","text/javascript"],
    "/api/admin/preview/styles.css": ["styles.css","text/css"]
  };
  const previewFile = previewFiles[pathName];
  if (previewFile) {
    const admin = requireUser(request,response);
    if (!admin) return;
    if (admin.role !== "admin") return error(response,403,"Chỉ dành cho Admin.");
    if (method==="GET") {
      const [file,mime] = previewFile;
      const isVersionedAsset = file !== "index.html" && url.searchParams.has("v");
      response.setHeader("Cache-Control", isVersionedAsset ? "private, max-age=3600" : "private, no-store");
      response.setHeader("Content-Type", mime + "; charset=utf-8");
      const raw = fs.readFileSync(path.join(ROOT,"admin-preview",file));
      if (String(request.headers["accept-encoding"] || "").includes("gzip")) {
        response.setHeader("Content-Encoding", "gzip");
        response.setHeader("Vary", "Accept-Encoding");
        return response.end(zlib.gzipSync(raw, { level: 6 }));
      }
      return response.end(raw);
    }
  }
  if (method === "GET" && pathName === "/api/feed") {
    let before = null;
    if (url.searchParams.has("before")) {
      try { before = JSON.parse(url.searchParams.get("before")); } catch {}
      if (!Array.isArray(before) || before.length !== 3 || ![0,1].includes(before[0]) || typeof before[1] !== "string" || before[1].length > 32 || !Number.isSafeInteger(before[2])) return error(response,400,"Mốc bài viết không hợp lệ.");
    }
    const rows = listPosts(sessionFrom(request),"",null,{before, topic: url.searchParams.get("topic"), exclude: 0});
    const posts = rows.slice(0,5);
    const last = posts.at(-1);
    const next = rows.length > 5 ? [Number(last.isPinned && !last.community),last.createdAt.replace("T"," ").replace(/Z$/,""),last.id] : null;
    return json(response,200,{posts,next});
  }
  if (method === "GET" && pathName === "/api/me/feed-activity") {
    const user = requireUser(request,response);
    if (!user) return;
    const today = progress.day();
    const monday = new Date(today+"T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    const start=monday.toISOString().slice(0,10);
    const days=db.prepare("SELECT activity_date AS day FROM activity_days WHERE user_id=? AND activity_date BETWEEN ? AND ? UNION SELECT restored_date FROM streak_restores WHERE user_id=? AND restored_date BETWEEN ? AND ?").all(user.id,start,today,user.id,start,today);
    const minutes=db.prepare("SELECT coalesce(sum(duration_minutes),0) AS n FROM study_logs WHERE user_id=? AND date(completed_at,'+7 hours')=?").get(user.id,today).n;
    const sessions=db.prepare("SELECT count(*) AS n FROM study_logs WHERE user_id=? AND date(completed_at,'+7 hours')=?").get(user.id,today).n;
    const energy=db.prepare("SELECT total_energy FROM daily_energy_logs WHERE user_id=? AND date_key=?").get(user.id,today)?.total_energy || 0;
    const {streak, streakTier, maxShields, shields} = calculateUserStreak(user.id);
    return json(response,200,{start,today,streak,streakTier,maxShields,shields,days:days.map(row=>row.day),minutes,sessions,energy,ap:progress.todayAP(db,user.id)});
  }
  if (method === "GET" && pathName === "/api/posts") {
    const viewer = sessionFrom(request);
    const searchQuery = url.searchParams.get("q") || "";
    const commFilter = url.searchParams.get("community") || url.searchParams.get("community_id") || url.searchParams.get("community_slug") || null;
    const mineOnly = url.searchParams.get("mine") === "1";
    const postList = listPosts(viewer, searchQuery, commFilter, null, mineOnly);
    const statsRow = db.prepare(`
      SELECT 
        count(*) as totalPosts,
        count(CASE WHEN (SELECT count(*) FROM responses r WHERE r.post_id = p.id AND r.status = 'visible') > 0 THEN 1 END) as answeredPosts
      FROM posts p
      WHERE p.status = 'visible'
    `).get();
    const totalPosts = Number(statsRow?.totalPosts || 0);
    const answeredPosts = Number(statsRow?.answeredPosts || 0);
    const answeredRatio = totalPosts > 0 ? Math.round((answeredPosts / totalPosts) * 100) : 0;

    return json(response, 200, {
      posts: postList,
      stats: {
        totalPosts,
        answeredPosts,
        answeredRatio
      }
    }, { ETag: "auto", "Cache-Control": "private, no-cache" });
  }
  if (method === "POST" && pathName === "/api/posts") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`post:${user.id}`, 8, 60 * 60 * 1000))
      return error(
        response,
        429,
        "Bạn đã đăng quá nhiều bài thảo luận trong một giờ.",
      );
    const { title, content, topic, topics, isAnonymous, documentId, documentIds, communityId } = await readJSON(request);
    const allowedTopics = db.prepare("SELECT name FROM topics WHERE status = 'approved'").all().map(t => t.name);
    const rawTopics = Array.isArray(topics)
      ? topics
      : (typeof topic === "string" ? topic.split(",").map(s => s.trim()).filter(Boolean) : []);
    const uniqueTopics = [...new Set(rawTopics.map(t => String(t).trim()).filter(Boolean))];
    if (
      typeof title !== "string" ||
      title.trim().length < 12 ||
      title.trim().length > 140 ||
      typeof content !== "string" ||
      content.trim().length < 25 ||
      content.trim().length > 10000 ||
      uniqueTopics.length < 1 ||
      uniqueTopics.length > 3 ||
      uniqueTopics.some(t => !allowedTopics.includes(t))
    )
      return error(response, 400, "Nội dung bài đăng hoặc chủ đề chưa hợp lệ (chọn tối đa 3 chủ đề).");
    const topicStr = uniqueTopics.join(", ");
    const anonymous = isAdmin(user) ? 0 : isAnonymous ? 1 : 0;

    let validCommId = null;
    if (communityId) {
      const comm = db.prepare("SELECT id, privacy, status, creator_id FROM communities WHERE id = ?").get(Number(communityId));
      if (!comm) {
        return error(response, 404, "Cộng đồng không tồn tại.");
      }
      if (comm.status === "dissolving") {
        return error(response, 400, "Cộng đồng đã giải tán, không thể đăng bài thảo luận mới.");
      }
      const isCommCreator = comm.creator_id === user.id;
      const isPrivileged = user.role === "admin" || user.role === "ta" || isCommCreator;
      if (!isPrivileged) {
        const isBanned = db.prepare("SELECT 1 FROM community_bans WHERE community_id = ? AND user_id = ?").get(comm.id, user.id);
        if (isBanned) {
          return error(response, 403, "Bạn đã bị chặn khỏi cộng đồng này.");
        }
      }
      const memRecord = db.prepare("SELECT status, can_post FROM community_members WHERE community_id = ? AND user_id = ?").get(comm.id, user.id);

      if (!isCommCreator && memRecord && memRecord.can_post === 0) {
        return error(response, 403, "Bạn đã bị hạn chế quyền đăng bài trong cộng đồng này.");
      }
      if (comm.privacy === "private") {
        if (!isPrivileged && (!memRecord || memRecord.status !== "active")) {
          return error(response, 403, "Bạn chưa phải thành viên chính thức của cộng đồng riêng tư này.");
        }
      } else if (comm.privacy === "restricted") {
        if (!isPrivileged && (!memRecord || memRecord.status !== "active")) {
          return error(response, 403, "Cộng đồng ở chế độ Hạn chế: Bạn cần tham gia và được quản trị viên cấp quyền đăng bài.");
        }
      }
      validCommId = comm.id;
    }

    let rawIds = [];
    if (Array.isArray(documentIds)) {
      rawIds = documentIds;
    } else if (typeof documentIds === "string") {
      try { rawIds = JSON.parse(documentIds); } catch (e) { rawIds = documentIds.split(",").map(s => s.trim()); }
    } else if (documentId) {
      rawIds = [documentId];
    }
    const validDocIds = [];
    for (const rid of rawIds) {
      const num = Number(rid);
      if (num > 0 && !validDocIds.includes(num)) {
        const docExists = db.prepare("SELECT id FROM documents WHERE id=? AND status='approved'").get(num);
        if (docExists) validDocIds.push(num);
      }
    }
    const primaryDocId = validDocIds[0] || null;

    const result = db
      .prepare(
        "INSERT INTO posts(author_id,title,content,topic,is_anonymous,document_id,community_id) VALUES (?,?,?,?,?,?,?)",
      )
      .run(user.id, title.trim(), content.trim(), topicStr, anonymous, primaryDocId, validCommId);
    const newPostId = result.lastInsertRowid;
    if (validDocIds.length > 0) {
      const insertPd = db.prepare("INSERT OR IGNORE INTO post_documents(post_id, document_id, sort_order) VALUES (?, ?, ?)");
      validDocIds.forEach((dId, idx) => {
        insertPd.run(newPostId, dId, idx);
      });
    }

    recordContribution(
      user.id,
      "post_created",
      3,
      "post",
      newPostId,
      "Đăng bài thảo luận",
    );

    if (!anonymous) {
      try {
        let commForNotif = null;
        if (validCommId) {
          commForNotif = db.prepare("SELECT id, name, privacy, creator_id FROM communities WHERE id = ?").get(validCommId);
        }
        const followers = db.prepare(`
          SELECT uf.follower_id, u.role
          FROM user_follows uf
          JOIN users u ON u.id = uf.follower_id
          WHERE uf.followee_id = ? AND uf.notify_posts = 1
        `).all(user.id);

        for (const f of followers) {
          if (f.follower_id === user.id) continue;
          if (commForNotif && commForNotif.privacy === "private") {
            const isPrivAllowed = f.role === "admin" || f.role === "ta" || commForNotif.creator_id === f.follower_id ||
              Boolean(db.prepare("SELECT 1 FROM community_members WHERE community_id = ? AND user_id = ? AND status = 'active'").get(commForNotif.id, f.follower_id));
            if (!isPrivAllowed) continue;
          }
          const shortTitle = title.trim().length > 84 ? `${title.trim().slice(0, 81)}...` : title.trim();
          createNotification(
            f.follower_id,
            "activity",
            "post",
            `${user.display_name} vừa đăng bài mới`,
            `Bài thảo luận: "${shortTitle}"`,
            `#post/${newPostId}`,
            user.id
          );
        }
      } catch (notifErr) {
        console.error("[Follower Post Notification Error]", notifErr);
      }
    }
    const todayVNPost = handbook ? (new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date())) : "";
    if (todayVNPost) db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(user.id, todayVNPost);
    recordUserActivity(user.id);
    handbook.recordDailyTaskProgress(db, user.id, "create_post", newPostId);

    if (validCommId) {
      try {
        const commInfo = db.prepare("SELECT name, slug FROM communities WHERE id = ?").get(validCommId);
        if (commInfo) {
          const membersToNotify = db.prepare(`
            SELECT cm.user_id 
            FROM community_members cm
            LEFT JOIN community_notification_settings cns ON cns.community_id = cm.community_id AND cns.user_id = cm.user_id
            WHERE cm.community_id = ? 
              AND cm.user_id != ? 
              AND (cm.status IS NULL OR cm.status = 'active')
              AND (cns.is_muted IS NULL OR cns.is_muted = 0)
          `).all(validCommId, user.id);

          const authorDisplayName = anonymous ? "Thành viên ẩn danh" : user.display_name;
          const notifTitle = `Bài đăng mới trong ${commInfo.name}`;
          const notifContent = `${authorDisplayName} vừa đăng bài: "${title.trim().substring(0, 45)}" trong cộng đồng "${commInfo.name}"`;
          const notifLink = `#post/${newPostId}`;

          for (const m of membersToNotify) {
            createNotification(
              m.user_id,
              "activity",
              "community",
              notifTitle,
              notifContent,
              notifLink,
              user.id
            );
          }
        }
      } catch (err) {
        console.error("[Notif: new post in community]", err);
      }
    }
    const post = db
      .prepare(
        `SELECT p.*,
                u.display_name,u.avatar,u.role,u.namecard_frame,u.avatar_frame,
                doc.id as doc_id, doc.title as doc_title, doc.format as doc_format, doc.category as doc_category, doc.source_url as doc_source_url,
                comm.id as comm_id, comm.name as comm_name, comm.slug as comm_slug, comm.avatar as comm_avatar, comm.privacy as comm_privacy, comm.accent_color as comm_accent_color, comm.base_color as comm_base_color, comm.pinned_color as comm_pinned_color,
                0 helpful_count,0 response_count
         FROM posts p
         JOIN users u ON u.id=p.author_id
         LEFT JOIN documents doc ON doc.id=p.document_id
         LEFT JOIN communities comm ON comm.id=p.community_id
         WHERE p.id=?`,
      )
      .get(newPostId);
    return json(response, 201, { post: serializePost(post, user) });
  }
  const postIdMatch = pathName.match(/^\/api\/posts\/(\d+)$/);
  if (method === "GET" && postIdMatch) {
    const viewer = sessionFrom(request) || { role: "student" };
    const allowHidden = isAdmin(viewer) ? 1 : 0;
    const row = db
      .prepare(
        `SELECT p.*,
                u.display_name,u.avatar,u.role,u.namecard_frame,u.avatar_frame,
                doc.id as doc_id, doc.title as doc_title, doc.format as doc_format, doc.category as doc_category, doc.source_url as doc_source_url,
                comm.id as comm_id, comm.name as comm_name, comm.slug as comm_slug, comm.avatar as comm_avatar, comm.privacy as comm_privacy, comm.accent_color as comm_accent_color, comm.base_color as comm_base_color, comm.pinned_color as comm_pinned_color,
                (SELECT coalesce(sum(vote_value),0) FROM votes v WHERE v.target_type='post' AND v.target_id=p.id) helpful_count,
                (SELECT count(*) FROM responses r WHERE r.post_id=p.id AND (r.status='visible' OR (r.status='hidden' AND ?=1))) response_count,
                (SELECT count(*) FROM votes v JOIN users vu ON vu.id=v.user_id WHERE v.target_type='post' AND v.target_id=p.id AND v.vote_value > 0 AND vu.role='lecturer') lecturer_recommended,
                (SELECT 1 FROM saved_posts sp WHERE sp.post_id=p.id AND sp.user_id=?) is_saved
         FROM posts p
         JOIN users u ON u.id=p.author_id
         LEFT JOIN documents doc ON doc.id=p.document_id
         LEFT JOIN communities comm ON comm.id=p.community_id
         WHERE p.id=? AND (p.status='visible' OR (p.status='hidden' AND ?=1))`,
      )
      .get(allowHidden, viewer?.id || null, Number(postIdMatch[1]), allowHidden);
    if (!row) return error(response, 404, "Không tìm thấy bài đăng.");

    if (row.comm_privacy === "private") {
      const isMember = viewer?.id ? db.prepare("SELECT 1 FROM community_members WHERE community_id = ? AND user_id = ? AND coalesce(status,'active')='active'").get(row.comm_id, viewer.id) : null;
      const isAuthor = viewer && viewer.id === row.author_id;
      const isPrivileged = viewer && (viewer.role === "admin" || viewer.role === "ta");
      if (!isMember && !isAuthor && !isPrivileged) {
        return error(response, 403, "Bài viết thuộc cộng đồng riêng tư. Bạn cần là thành viên để xem.");
      }
    }
    const responses = db
      .prepare(
        `SELECT r.*,u.display_name,u.avatar,u.role,u.avatar_frame,(SELECT coalesce(sum(vote_value),0) FROM votes v WHERE v.target_type='response' AND v.target_id=r.id) helpful_count,(SELECT count(*) FROM votes v JOIN users vu ON vu.id=v.user_id WHERE v.target_type='response' AND v.target_id=r.id AND v.vote_value > 0 AND vu.role='lecturer') lecturer_recommended FROM responses r JOIN users u ON u.id=r.author_id WHERE r.post_id=? AND (r.status='visible' OR (r.status='hidden' AND ?=1)) ORDER BY r.created_at ASC`,
      )
      .all(row.id, allowHidden)
      .map((r) => ({
        id: r.id,
        parentId: r.parent_id || null,
        content: r.content,
        createdAt: r.created_at.replace(' ', 'T') + 'Z',
        editedAt: r.edited_at ? r.edited_at.replace(' ', 'T') + 'Z' : null,
        isAuthor: viewer && viewer.id === r.author_id,
        helpfulCount: Number(r.helpful_count),
        lecturerRecommended: Boolean(r.lecturer_recommended > 0),
        selected: row.selected_response_id === r.id,
        author: r.is_anonymous && !isAdmin(viewer)
          ? {
            displayName: "Sinh viên ẩn danh",
            role: "student",
            initials: "?",
            streakTier: 0,
            avatarFrame: "default",
          }
          : {
            id: r.author_id,
            displayName: r.display_name,
            role: r.role,
            initials: r.avatar || getAvatarEmoji(r.display_name),
            streakTier: getAuthorStreakTier(r.author_id),
            avatarFrame: r.avatar_frame || "default",
          },
        anonymous: Boolean(r.is_anonymous),
      }));
    const authorStats = row.is_anonymous ? null : (() => {
      const st = calculateUserStreak(row.author_id);
      const streakTitle = getStreakTitle(st.streak);
      let badge = null;
      let displayTitle = streakTitle;
      try {
        const uRow = db.prepare("SELECT namecard_layout FROM users WHERE id=?").get(row.author_id);
        const titles = [...getNamecardTitles(Math.max(st.streak, st.maxStreak || 0)), ...achievements.owned(db, row.author_id)];
        const layout = normalizeNamecardLayout(uRow?.namecard_layout, titles);
        const selected = titles.find(t => t.id === layout.title);
        if (selected?.level) badge = selected;
        displayTitle = layout.title === "auto" ? streakTitle : layout.title === "none" ? "" : (selected?.label || streakTitle);
      } catch {}
      return {
        level: progress.enabled ? progress.totals(db, row.author_id).level : null,
        streakTier: getAuthorStreakTier(row.author_id),
        namecardFrame: row.namecard_frame || "default",
        avatarFrame: row.avatar_frame || "default",
        title: displayTitle || streakTitle,
        badge,
        ap: db.prepare("SELECT coalesce(sum(points),0) n FROM contribution_events WHERE user_id=?").get(row.author_id).n,
        posts: db.prepare("SELECT count(*) n FROM posts WHERE author_id=? AND status='visible'").get(row.author_id).n,
        helpful: db.prepare("SELECT count(*) n FROM votes v WHERE vote_value>0 AND ((target_type='post' AND EXISTS(SELECT 1 FROM posts p WHERE p.id=v.target_id AND p.author_id=? AND p.status='visible')) OR (target_type='response' AND EXISTS(SELECT 1 FROM responses r WHERE r.id=v.target_id AND r.author_id=? AND r.status='visible')))").get(row.author_id, row.author_id).n
      };
    })();
    const related=listPosts(viewer,"",null,{topic:row.topic,exclude:row.id}).slice(0,3).map(p=>({id:p.id,title:p.title}));
    return json(response, 200, { post: serializePost(row, viewer), responses,authorStats,related });

  }
  const readMatch = pathName.match(/^\/api\/posts\/(\d+)\/read$/);
  if (method === "POST" && readMatch) {
    const postId = Number(readMatch[1]);
    const post = db.prepare("SELECT id, read_count FROM posts WHERE id=? AND status='visible'").get(postId);
    if (!post) return error(response, 404, "Không tìm thấy bài đăng.");
    const viewer = sessionFrom(request);
    const identifier = viewer ? `u:${viewer.id}` : `ip:${getClientIp(request)}`;
    if (viewer) {
      const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
      db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(viewer.id, todayVN);

      const hasWebActiveToday = db.prepare(`
        SELECT 1 FROM contribution_events 
        WHERE user_id = ? AND event_type = 'web_active' 
          AND date(datetime(created_at, '+7 hours')) = ?
        LIMIT 1
      `).get(viewer.id, todayVN);

      if (!hasWebActiveToday) {
        const hasReadToday = db.prepare(`
          SELECT 1 FROM contribution_events 
          WHERE user_id = ? AND event_type IN ('post_read', 'document_read') 
            AND date(datetime(created_at, '+7 hours')) = ?
          LIMIT 1
        `).get(viewer.id, todayVN);

        if (!hasReadToday) {
          db.prepare(
            "INSERT INTO contribution_events(user_id,event_type,points,reference_type,reference_id,reason) VALUES (?,?,?,?,?,?)"
          ).run(viewer.id, "post_read", 0, "post", postId, "Đọc bài đăng giữ chuỗi");
        }
      }
    }
    if (canRecordRead(identifier, postId)) {
      db.prepare("UPDATE posts SET read_count = read_count + 1 WHERE id=?").run(postId);
      const updated = db.prepare("SELECT read_count FROM posts WHERE id=?").get(postId);
      return json(response, 200, { success: true, counted: true, readCount: Number(updated.read_count || 0) });
    } else {
      return json(response, 200, { success: true, counted: false, readCount: Number(post.read_count || 0) });
    }
  }
  const saveMatch = pathName.match(/^\/api\/posts\/(\d+)\/save$/);
  if (method === "POST" && saveMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const postId = Number(saveMatch[1]);
    const existing = db.prepare("SELECT 1 FROM saved_posts WHERE user_id=? AND post_id=?").get(user.id, postId);
    if (existing) {
      db.prepare("DELETE FROM saved_posts WHERE user_id=? AND post_id=?").run(user.id, postId);
      return json(response, 200, { isSaved: false });
    } else {
      db.prepare("INSERT INTO saved_posts(user_id, post_id) VALUES (?,?)").run(user.id, postId);
      if (progress.enabled) progress.discover(db,user.id,"save");
      return json(response, 200, { isSaved: true });
    }
  }
  const savedPostsMatch = pathName.match(/^\/api\/users\/(\d+)\/saved-posts$/);
  if (method === "GET" && savedPostsMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    const targetUserId = Number(savedPostsMatch[1]);
    if (user.id !== targetUserId && !isAdmin(user)) return error(response, 403, "Không có quyền.");
    const rows = db.prepare(`SELECT p.*,u.display_name,u.avatar,u.role,(SELECT coalesce(sum(vote_value),0) FROM votes v WHERE v.target_type='post' AND v.target_id=p.id) helpful_count,(SELECT count(*) FROM responses r WHERE r.post_id=p.id AND r.status='visible') response_count,(SELECT count(*) FROM votes v JOIN users vu ON vu.id=v.user_id WHERE v.target_type='post' AND v.target_id=p.id AND v.vote_value > 0 AND vu.role='lecturer') lecturer_recommended, 1 as is_saved FROM posts p JOIN users u ON u.id=p.author_id JOIN saved_posts sp ON sp.post_id=p.id WHERE sp.user_id=? AND p.status='visible' ORDER BY sp.created_at DESC`).all(targetUserId);
    return json(response, 200, { posts: rows.map(r => serializePost(r, user)) });
  }
  const responseMatch = pathName.match(/^\/api\/posts\/(\d+)\/responses$/);
  if (method === "POST" && responseMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`response:${user.id}`, 20, 60 * 60 * 1000))
      return error(response, 429, "Bạn đã phản hồi quá nhiều, thử lại sau.");
    const { content, isAnonymous, parentId } = await readJSON(request);
    if (typeof content !== "string") {
      return error(response, 400, "Định dạng không hợp lệ.");
    }
    if (content.trim().length < 10) {
      return error(response, 400, "Phản hồi cần có ít nhất 10 ký tự.");
    }
    if (content.trim().length > 50000) {
      return error(response, 400, "Phản hồi quá dài (vượt quá giới hạn cho phép).");
    }
    const post = db
      .prepare("SELECT id, community_id FROM posts WHERE id=? AND status='visible'")
      .get(Number(responseMatch[1]));
    if (!post) return error(response, 404, "Không tìm thấy bài đăng.");

    if (post.community_id) {
      const comm = db.prepare("SELECT id, privacy, status, creator_id FROM communities WHERE id = ?").get(post.community_id);
      if (comm) {
        if (comm.status === "dissolving") {
          return error(response, 400, "Cộng đồng đã giải tán, không thể gửi phản hồi mới.");
        }
        const isCommCreator = comm.creator_id === user.id;
        const isPrivileged = user.role === "admin" || user.role === "ta" || isCommCreator;
        if (!isPrivileged) {
          const isBanned = db.prepare("SELECT 1 FROM community_bans WHERE community_id = ? AND user_id = ?").get(comm.id, user.id);
          if (isBanned) {
            return error(response, 403, "Bạn đã bị chặn khỏi cộng đồng này.");
          }
        }
        const memRecord = db.prepare("SELECT status, can_comment FROM community_members WHERE community_id = ? AND user_id = ?").get(comm.id, user.id);
        if (!isCommCreator && memRecord && memRecord.can_comment === 0) {
          return error(response, 403, "Bạn đã bị hạn chế quyền thảo luận/bình luận trong cộng đồng này.");
        }
        if (comm.privacy === "private") {
          if (!isPrivileged && (!memRecord || memRecord.status !== "active")) {
            return error(response, 403, "Bạn cần là thành viên chính thức của cộng đồng riêng tư để thảo luận.");
          }
        } else if (comm.privacy === "restricted") {
          if (!isPrivileged && (!memRecord || memRecord.status !== "active")) {
            return error(response, 403, "Cộng đồng ở chế độ Hạn chế: Bạn cần tham gia và được cấp quyền thảo luận.");
          }
        }
      }
    }

    let finalParentId = null;
    if (parentId) {
      const parent = db.prepare("SELECT id FROM responses WHERE id=? AND post_id=? AND status='visible'").get(parentId, post.id);
      if (!parent) return error(response, 400, "Bình luận cha không hợp lệ.");
      finalParentId = parent.id;
    }

    const anonymous = isAdmin(user) ? 0 : isAnonymous ? 1 : 0;
    const result = db
      .prepare(
        "INSERT INTO responses(post_id,author_id,content,is_anonymous,parent_id) VALUES (?,?,?,?,?)",
      )
      .run(post.id, user.id, content.trim(), anonymous, finalParentId);
    const points = finalParentId ? 1 : 2;
    recordContribution(
      user.id,
      "response_created",
      points,
      "response",
      result.lastInsertRowid,
      finalParentId ? "Phản hồi bình luận" : "Trả lời bài viết",
    );
    const todayVNResp = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(user.id, todayVNResp);
    recordUserActivity(user.id);
    handbook.recordDailyTaskProgress(db, user.id, "reply_post", result.lastInsertRowid);

    try {
      const postAuthor = db.prepare("SELECT author_id, title, community_id FROM posts WHERE id = ?").get(post.id);
      if (postAuthor && postAuthor.author_id !== user.id) {
        const authorName = anonymous ? "Thành viên ẩn danh" : user.display_name;
        let commInfo = null;
        if (postAuthor.community_id) {
          commInfo = db.prepare("SELECT name, slug FROM communities WHERE id = ?").get(postAuthor.community_id);
        }
        const notifTitle = commInfo ? `Phản hồi mới trong ${commInfo.name}` : "Bình luận mới về bài viết";
        const notifContent = commInfo
          ? `${authorName} đã phản hồi bài viết "${postAuthor.title.substring(0, 40)}" của bạn trong cộng đồng "${commInfo.name}"`
          : `${authorName} đã phản hồi bài viết: "${postAuthor.title.substring(0, 45)}"`;

        createNotification(
          postAuthor.author_id,
          "activity",
          commInfo ? "community" : "post",
          notifTitle,
          notifContent,
          `#post/${post.id}`,
          anonymous ? null : user.id
        );
      }
      if (finalParentId) {
        const parentResp = db.prepare("SELECT author_id FROM responses WHERE id = ?").get(finalParentId);
        if (parentResp && parentResp.author_id !== user.id && parentResp.author_id !== postAuthor?.author_id) {
          const authorName = anonymous ? "Thành viên ẩn danh" : user.display_name;
          createNotification(
            parentResp.author_id,
            "activity",
            "response",
            "Phản hồi bình luận của bạn",
            `${authorName} đã trả lời bình luận của bạn`,
            `#post/${post.id}`,
            anonymous ? null : user.id
          );
        }
      }
      const savedUsers = db.prepare("SELECT user_id FROM saved_posts WHERE post_id = ? AND user_id != ?").all(post.id, user.id);
      for (const su of savedUsers) {
        if (su.user_id !== postAuthor?.author_id) {
          createNotification(
            su.user_id,
            "activity",
            "saved",
            "Bài viết đã lưu có phản hồi mới",
            `Bài viết "${postAuthor?.title.substring(0, 45)}" bạn đã lưu vừa có thêm phản hồi mới`,
            `#post/${post.id}`,
            user.id
          );
        }
      }
    } catch (e) {
      console.error("[Notif Hook Response]", e.message);
    }

    return json(response, 201, { id: Number(result.lastInsertRowid) });
  }

  const editMatch = pathName.match(/^\/api\/(posts|responses)\/(\d+)$/);
  if (method === "PATCH" && editMatch) {
    const type = editMatch[1];
    const id = parseInt(editMatch[2], 10);
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const { content, title, documentId, documentIds } = await readJSON(request);
    if (typeof content !== "string") {
      return error(response, 400, "Định dạng không hợp lệ.");
    }
    if (content.trim().length < 10) {
      return error(response, 400, "Nội dung phản hồi cần có ít nhất 10 ký tự.");
    }
    if (content.trim().length > 50000) {
      return error(response, 400, "Nội dung phản hồi quá dài.");
    }

    const row = db.prepare(`SELECT author_id, created_at, status FROM ${type} WHERE id=?`).get(id);
    if (!row) return error(response, 404, "Không tìm thấy.");
    if (row.status !== "visible") return error(response, 403, "Không thể chỉnh sửa nội dung đã bị ẩn.");
    if (row.author_id !== user.id) return error(response, 403, "Chỉ tác giả mới được phép chỉnh sửa.");

    if (!isAdmin(user)) {
      const createdAtTime = new Date(row.created_at.replace(' ', 'T') + 'Z').getTime();
      if (Date.now() - createdAtTime > 30 * 60 * 1000) {
        return error(response, 403, "Đã hết thời hạn 30 phút để chỉnh sửa.");
      }
    }

    if (type === "posts") {
      if (typeof title !== "string" || title.trim().length < 5) {
        return error(response, 400, "Tiêu đề quá ngắn.");
      }
      if (documentIds !== undefined || documentId !== undefined) {
        let rawIds = [];
        if (Array.isArray(documentIds)) {
          rawIds = documentIds;
        } else if (typeof documentIds === "string") {
          try { rawIds = JSON.parse(documentIds); } catch (e) { rawIds = documentIds.split(",").map(s => s.trim()); }
        } else if (documentId) {
          rawIds = [documentId];
        }
        const validDocIds = [];
        for (const rid of rawIds) {
          const num = Number(rid);
          if (num > 0 && !validDocIds.includes(num)) {
            const docExists = db.prepare("SELECT id FROM documents WHERE id=? AND status='approved'").get(num);
            if (docExists) validDocIds.push(num);
          }
        }
        const primaryDocId = validDocIds[0] || null;
        db.prepare(`UPDATE posts SET title=?, content=?, document_id=?, edited_at=CURRENT_TIMESTAMP WHERE id=?`).run(title.trim(), content.trim(), primaryDocId, id);
        db.prepare("DELETE FROM post_documents WHERE post_id=?").run(id);
        if (validDocIds.length > 0) {
          const insertPd = db.prepare("INSERT OR IGNORE INTO post_documents(post_id, document_id, sort_order) VALUES (?, ?, ?)");
          validDocIds.forEach((dId, idx) => {
            insertPd.run(id, dId, idx);
          });
        }
      } else {
        db.prepare(`UPDATE posts SET title=?, content=?, edited_at=CURRENT_TIMESTAMP WHERE id=?`).run(title.trim(), content.trim(), id);
      }
    } else {
      db.prepare(`UPDATE responses SET content=?, edited_at=CURRENT_TIMESTAMP WHERE id=?`).run(content.trim(), id);
    }
    return json(response, 200, { success: true });
  }
  const voteMatch = pathName.match(/^\/api\/(posts|responses)\/(\d+)\/vote$/);
  if (method === "POST" && voteMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`vote:${user.id}`, 60, 60 * 60 * 1000))
      return error(response, 429, "Bạn thao tác quá nhanh, thử lại sau.");
    const { value } = await readJSON(request);
    if (![-1, 1].includes(value)) return error(response, 400, "Invalid vote");

    if (value === -1) {
      if (recordDownvoteAndCheckSpam(user.id)) {
        const lockedUntil = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
        db.prepare("UPDATE users SET locked_until=? WHERE id=?").run(lockedUntil, user.id);
        recordContribution(user.id, "penalty", -50, null, null, "Hệ thống nhận diện hành vi tiêu cực với cộng đồng");
        downvoteAttempts.delete(user.id);
        return error(response, 403, "Tài khoản của bạn đã bị khóa 12 tiếng do hành vi tiêu cực.");
      }
    }

    const [, kind, idText] = voteMatch;
    const targetType = kind === "posts" ? "post" : "response";
    const table = targetType === "post" ? "posts" : "responses";
    const target = db
      .prepare(`SELECT author_id FROM ${table} WHERE id=? AND status='visible'`)
      .get(Number(idText));
    if (!target) return error(response, 404, "Không tìm thấy nội dung.");
    if (target.author_id === user.id)
      return error(response, 400, "Bạn không thể tự vote nội dung của mình.");

    const existingVote = db.prepare(
      "SELECT vote_value FROM votes WHERE user_id=? AND target_type=? AND target_id=?"
    ).get(user.id, targetType, Number(idText));
    const oldValue = existingVote ? existingVote.vote_value : 0;
    if (oldValue === value) {
      return json(response, 200, { ok: true, unchanged: true });
    }

    try {
      db.prepare(
        "INSERT INTO votes(user_id,target_type,target_id,vote_value) VALUES (?,?,?,?) ON CONFLICT(user_id,target_type,target_id) DO UPDATE SET vote_value=?",
      ).run(user.id, targetType, Number(idText), value, value);
      if (value > 0 && oldValue <= 0) {
        try { handbook.recordSpecialQuestProgress(db, user.id, "helpful_vote", 1, `${targetType}:${idText}`); } catch (_) { }
      }
      const delta = value - oldValue;
      if (delta !== 0) {
        recordContribution(
          target.author_id,
          "helpful_received",
          delta,
          targetType,
          Number(idText),
        );
        if (value > 0 && delta > 0) {
          try { handbook.recordSpecialQuestProgress(db, target.author_id, "helpful_received", 1, `${targetType}:${idText}:${user.id}`); } catch (_) { }
        }
      }
      if (value > 0 && delta > 0 && target.author_id !== user.id) {
        try {
          if (targetType === "post") {
            const postRow = db.prepare("SELECT title, community_id FROM posts WHERE id = ?").get(Number(idText));
            let commInfo = null;
            if (postRow && postRow.community_id) {
              commInfo = db.prepare("SELECT name, slug FROM communities WHERE id = ?").get(postRow.community_id);
            }
            const notifTitle = commInfo ? `Lượt vote bài viết trong ${commInfo.name}` : "Lượt hữu ích bài viết";
            const notifContent = commInfo
              ? `${user.display_name} đã đánh giá bài viết "${postRow.title.substring(0, 40)}" của bạn trong cộng đồng "${commInfo.name}" hữu ích`
              : `${user.display_name} đã đánh giá bài viết của bạn hữu ích`;

            createNotification(
              target.author_id,
              "activity",
              commInfo ? "community" : "post",
              notifTitle,
              notifContent,
              `#post/${idText}`,
              user.id
            );
          } else {
            const respRow = db.prepare("SELECT post_id FROM responses WHERE id = ?").get(Number(idText));
            createNotification(
              target.author_id,
              "activity",
              "response",
              "Lượt hữu ích bình luận",
              `${user.display_name} đã đánh giá bình luận của bạn hữu ích`,
              `#post/${respRow ? respRow.post_id : idText}`,
              user.id
            );
          }
        } catch (e) {
          console.error("[Notif Hook Vote]", e.message);
        }
      }
      return json(response, 201, { ok: true });
    } catch {
      return error(response, 409, "Không thể cập nhật đánh giá.");
    }
  }
  function getLeaderboardPeriodRange(period, isPrevious = false) {
    const now = new Date();
    const vnTime = new Date(now.getTime() + (7 * 60 * 60 * 1000));
    const year = vnTime.getUTCFullYear();
    const month = vnTime.getUTCMonth();
    const date = vnTime.getUTCDate();
    const day = vnTime.getUTCDay();

    let startYear = year;
    let startMonth = month;
    let startDate = date;

    let endYear = null;
    let endMonth = null;
    let endDate = null;

    if (period === "week") {
      const diffToMonday = (day === 0 ? -6 : 1) - day;
      const mondayVN = new Date(Date.UTC(year, month, date + diffToMonday));
      if (isPrevious) {
        const prevMondayVN = new Date(Date.UTC(mondayVN.getUTCFullYear(), mondayVN.getUTCMonth(), mondayVN.getUTCDate() - 7));
        startYear = prevMondayVN.getUTCFullYear();
        startMonth = prevMondayVN.getUTCMonth();
        startDate = prevMondayVN.getUTCDate();

        endYear = mondayVN.getUTCFullYear();
        endMonth = mondayVN.getUTCMonth();
        endDate = mondayVN.getUTCDate();
      } else {
        startYear = mondayVN.getUTCFullYear();
        startMonth = mondayVN.getUTCMonth();
        startDate = mondayVN.getUTCDate();
      }
    } else if (period === "month") {
      if (isPrevious) {
        const prevMonthDate = new Date(Date.UTC(year, month - 1, 1));
        startYear = prevMonthDate.getUTCFullYear();
        startMonth = prevMonthDate.getUTCMonth();
        startDate = 1;

        endYear = year;
        endMonth = month;
        endDate = 1;
      } else {
        startDate = 1;
      }
    } else if (period === "quarter") {
      const currentQMonth = Math.floor(month / 3) * 3;
      if (isPrevious) {
        const prevQDate = new Date(Date.UTC(year, currentQMonth - 3, 1));
        startYear = prevQDate.getUTCFullYear();
        startMonth = prevQDate.getUTCMonth();
        startDate = 1;
        endYear = year;
        endMonth = currentQMonth;
        endDate = 1;
      } else {
        startMonth = currentQMonth;
        startDate = 1;
      }
    } else {
      return { start: "1970-01-01 00:00:00", end: null };
    }

    const utcStartMs = Date.UTC(startYear, startMonth, startDate, 0, 0, 0) - (7 * 60 * 60 * 1000);
    const startStr = new Date(utcStartMs).toISOString().replace("T", " ").substring(0, 19);

    let endStr = null;
    if (endYear !== null) {
      const utcEndMs = Date.UTC(endYear, endMonth, endDate, 0, 0, 0) - (7 * 60 * 60 * 1000);
      endStr = new Date(utcEndMs).toISOString().replace("T", " ").substring(0, 19);
    }

    return { start: startStr, end: endStr };
  }

  function namedRank(name) {
    return name?.trim() && name.trim().toLowerCase() !== "vô danh";
  }
  function visibleRanks(rows) {
    return rows.filter(r => namedRank(r.displayName) && (!rankingIds || rankingIds.has(r.id ?? r.userId)));
  }
  function scopedLeaderboardRows(key, load) {
    return visibleRanks(getCachedLeaderboardRows(key, load));
  }

  function getContributionsPeriodLeaderboard(period, currentUserId, isPrevious = false) {
    const range = getLeaderboardPeriodRange(period, isPrevious);
    const timeFilter = range.end ? "c.created_at >= ? AND c.created_at < ?" : "c.created_at >= ?";
    const params = range.end ? [range.start, range.end] : [range.start];
    const rows = scopedLeaderboardRows(`contributions:${period}:${isPrevious ? "previous" : "current"}`, () => db.prepare(`
    SELECT u.id, u.display_name as displayName, u.avatar, u.role, u.cover_image as coverImage, u.namecard_frame as namecardFrame,
           coalesce(sum(c.points), 0) as periodPoints,
           max(c.created_at) as lastEventAt
    FROM users u
    JOIN contribution_events c ON u.id = c.user_id AND ${timeFilter}
    WHERE u.role NOT IN ('admin', 'lecturer', 'member') AND u.id != 89
    GROUP BY u.id
    HAVING periodPoints > 0
    ORDER BY periodPoints DESC, (SELECT count(*) FROM posts p WHERE p.author_id = u.id AND p.status = 'visible') DESC, lastEventAt ASC, u.id ASC
  `).all(...params));

    const top10 = rows.slice(0, 10).map((u, idx) => ({
      userId: u.id,
      id: u.id,
      displayName: u.displayName,
      avatar: u.avatar,
      initials: u.avatar || getAvatarEmoji(u.displayName),
      role: u.role,
      coverImage: u.coverImage || "default",
      namecardFrame: u.namecardFrame || "none",
      score: Number(u.periodPoints),
      unit: "điểm hoạt động",
      streakTier: getAuthorStreakTier(u.id),
      rank: idx + 1
    }));

    let currentUserEntry = null;
    if (currentUserId) {
      const isStudent = db.prepare("SELECT 1 FROM users WHERE id = ? AND role NOT IN ('admin', 'lecturer', 'member') AND id != 89").get(currentUserId);
      const userIdx = rows.findIndex(r => r.id === currentUserId);
      if (userIdx !== -1) {
        const u = rows[userIdx];
        currentUserEntry = {
          userId: u.id,
          id: u.id,
          displayName: u.displayName,
          avatar: u.avatar,
          initials: u.avatar || getAvatarEmoji(u.displayName),
          role: u.role,
          coverImage: u.coverImage || "default",
          namecardFrame: u.namecardFrame || "none",
          score: Number(u.periodPoints),
          unit: "điểm hoạt động",
          streakTier: getAuthorStreakTier(u.id),
          rank: userIdx + 1,
          isParticipant: Boolean(isStudent),
          isCurrentUser: true
        };
      } else {
        const u = db.prepare("SELECT id, display_name as displayName, avatar, role, cover_image as coverImage, namecard_frame as namecardFrame FROM users WHERE id = ?").get(currentUserId);
        if (u) {
          currentUserEntry = {
            userId: u.id,
            id: u.id,
            displayName: u.displayName,
            avatar: u.avatar,
            initials: u.avatar || getAvatarEmoji(u.displayName),
            role: u.role,
            coverImage: u.coverImage || "default",
            namecardFrame: u.namecardFrame || "none",
            score: 0,
            unit: "điểm hoạt động",
            streakTier: getAuthorStreakTier(u.id),
            rank: rows.length + 1,
            isParticipant: Boolean(isStudent),
            isCurrentUser: true
          };
        }
      }
    }

    return { top10, currentUserEntry };
  }

  function getCompetitionPeriodLeaderboard(period, currentUserId, isPrevious = false) {
    const season = isPrevious && period === "quarter" ? previousArenaSeason() : activeArenaSeason();
    if (!season && !isPrevious) return {top10:[],currentUserEntry:null,paused:true};
    if (!season && period === "quarter") return {top10:[],currentUserEntry:null};
    const range = period === "quarter"
      ? {start:toSqlUtcDateTime(season.startMs),end:toSqlUtcDateTime(season.endExclusiveMs)}
      : getLeaderboardPeriodRange(period,isPrevious);
    if (!isPrevious) {
      const start = toSqlUtcDateTime(season.startMs);
      if (range.start < start) range.start = start;
      range.end = toSqlUtcDateTime(season.endExclusiveMs);
    }
    const timeFilter = range.end ? "r.updated_at >= ? AND r.updated_at < ?" : "r.updated_at >= ?";
    const params = range.end ? [range.start, range.end] : [range.start];
    const rows = scopedLeaderboardRows(`competition:${range.start}:${range.end}:${period}:${isPrevious ? "previous" : "current"}`, () => db.prepare(`
      SELECT 
        u.id, u.id as userId, u.display_name as displayName, u.avatar, u.role, u.cover_image as coverImage, u.namecard_frame as namecardFrame,
        sum(r.best_score) as periodScore,
        min(r.updated_at) as firstCompletedAt
      FROM users u
      JOIN competition_phase_results r ON u.id = r.user_id AND ${timeFilter}
      WHERE u.role NOT IN ('admin', 'lecturer') AND u.id != 89
      GROUP BY u.id
      HAVING periodScore > 0
      ORDER BY periodScore DESC, firstCompletedAt ASC, u.id ASC
    `).all(...params));

    const top10 = rows.slice(0, 10).map((u, idx) => ({
      userId: u.id,
      id: u.id,
      displayName: u.displayName,
      avatar: u.avatar,
      initials: u.avatar || getAvatarEmoji(u.displayName),
      role: u.role,
      coverImage: u.coverImage || "default",
      namecardFrame: u.namecardFrame || "none",
      score: Number(u.periodScore || 0),
      unit: "điểm",
      streakTier: getAuthorStreakTier(u.id),
      rank: idx + 1
    }));

    let currentUserEntry = null;
    if (currentUserId) {
      const isStudent = db.prepare("SELECT 1 FROM users WHERE id = ? AND role NOT IN ('admin', 'lecturer') AND id != 89").get(currentUserId);
      const userIdx = rows.findIndex(r => r.id === currentUserId);
      if (userIdx !== -1) {
        const u = rows[userIdx];
        currentUserEntry = {
          userId: u.id,
          id: u.id,
          displayName: u.displayName,
          avatar: u.avatar,
          initials: u.avatar || getAvatarEmoji(u.displayName),
          role: u.role,
          coverImage: u.coverImage || "default",
          namecardFrame: u.namecardFrame || "none",
          score: Number(u.periodScore || 0),
          unit: "điểm",
          streakTier: getAuthorStreakTier(u.id),
          rank: userIdx + 1,
          isParticipant: Boolean(isStudent),
          isCurrentUser: true
        };
      } else {
        const u = db.prepare("SELECT id, display_name as displayName, avatar, role, cover_image as coverImage, namecard_frame as namecardFrame FROM users WHERE id = ?").get(currentUserId);
        if (u) {
          currentUserEntry = {
            userId: u.id,
            id: u.id,
            displayName: u.displayName,
            avatar: u.avatar,
            initials: u.avatar || getAvatarEmoji(u.displayName),
            role: u.role,
            coverImage: u.coverImage || "default",
            namecardFrame: u.namecardFrame || "none",
            score: 0,
            unit: "điểm",
            streakTier: getAuthorStreakTier(u.id),
            rank: rows.length + 1,
            isParticipant: Boolean(isStudent),
            isCurrentUser: true
          };
        }
      }
    }

    return { top10, currentUserEntry, seasonLabel: season?.label, seasonEnd: season?.endExclusiveMs };
  }

  function getStudyPeriodLeaderboard(period, currentUserId, isPrevious = false) {
    const range = getLeaderboardPeriodRange(period, isPrevious);
    const timeFilter = range.end ? "s.completed_at >= ? AND s.completed_at < ?" : "s.completed_at >= ?";
    const params = range.end ? [range.start, range.end] : [range.start];
    const rows = scopedLeaderboardRows(`study:${period}:${isPrevious ? "previous" : "current"}`, () => db.prepare(`
      SELECT 
        u.id, u.id as userId, u.display_name as displayName, u.avatar, u.role, u.cover_image as coverImage, u.namecard_frame as namecardFrame,
        sum(s.duration_minutes) as periodMinutes,
        max(s.completed_at) as lastStudyAt
      FROM users u
      JOIN study_logs s ON u.id = s.user_id AND ${timeFilter}
      WHERE u.role NOT IN ('admin', 'lecturer') AND u.id != 89
      GROUP BY u.id
      HAVING periodMinutes > 0
      ORDER BY periodMinutes DESC, lastStudyAt ASC, u.id ASC
    `).all(...params));

    const top10 = rows.slice(0, 10).map((u, idx) => {
      const mins = Number(u.periodMinutes || 0);
      return {
        userId: u.id,
        id: u.id,
        displayName: u.displayName,
        avatar: u.avatar,
        initials: u.avatar || getAvatarEmoji(u.displayName),
        role: u.role,
        coverImage: u.coverImage || "default",
        namecardFrame: u.namecardFrame || "none",
        totalMinutes: mins,
        score: mins,
        hours: Math.floor(mins / 60),
        unit: "giờ tự học",
        streakTier: getAuthorStreakTier(u.id),
        rank: idx + 1
      };
    });

    let currentUserEntry = null;
    if (currentUserId) {
      const isStudent = db.prepare("SELECT 1 FROM users WHERE id = ? AND role NOT IN ('admin', 'lecturer') AND id != 89").get(currentUserId);
      const userIdx = rows.findIndex(r => r.id === currentUserId);
      if (userIdx !== -1) {
        const u = rows[userIdx];
        const mins = Number(u.periodMinutes || 0);
        currentUserEntry = {
          userId: u.id,
          id: u.id,
          displayName: u.displayName,
          avatar: u.avatar,
          initials: u.avatar || getAvatarEmoji(u.displayName),
          role: u.role,
          coverImage: u.coverImage || "default",
          namecardFrame: u.namecardFrame || "none",
          totalMinutes: mins,
          score: mins,
          hours: Math.floor(mins / 60),
          unit: "giờ tự học",
          streakTier: getAuthorStreakTier(u.id),
          rank: userIdx + 1,
          isParticipant: Boolean(isStudent),
          isCurrentUser: true
        };
      } else {
        const u = db.prepare("SELECT id, display_name as displayName, avatar, role, cover_image as coverImage, namecard_frame as namecardFrame FROM users WHERE id = ?").get(currentUserId);
        if (u) {
          currentUserEntry = {
            userId: u.id,
            id: u.id,
            displayName: u.displayName,
            avatar: u.avatar,
            initials: u.avatar || getAvatarEmoji(u.displayName),
            role: u.role,
            coverImage: u.coverImage || "default",
            namecardFrame: u.namecardFrame || "none",
            totalMinutes: 0,
            score: 0,
            hours: 0,
            unit: "giờ tự học",
            streakTier: getAuthorStreakTier(u.id),
            rank: rows.length + 1,
            isParticipant: Boolean(isStudent),
            isCurrentUser: true
          };
        }
      }
    }

    return { top10, currentUserEntry };
  }

  function getCommunityStreakLeaderboardRows() {
    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const formatYMD = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };

    const todayKey = formatYMD(todayDate);
    const cachedStreakSnapshot = global._leaderboardStreakSnapshot;
    let streakList = cachedStreakSnapshot && cachedStreakSnapshot.date === todayKey
      && Date.now() - cachedStreakSnapshot.ts < 10 * 60 * 1000
      ? cachedStreakSnapshot.rows
      : null;
    if (!streakList) {
      const students = db
        .prepare("SELECT id, display_name as displayName, avatar, role, cover_image as coverImage, namecard_frame as namecardFrame, student_id as studentId, class_name as className FROM users WHERE role NOT IN ('admin', 'lecturer') AND id != 89")
        .all();

      streakList = students.map(s => {
        const streakInfo = calculateUserStreak(s.id, todayDate, formatYMD);
        return {
          id: s.id,
          userId: s.id,
          displayName: s.displayName,
          avatar: s.avatar,
          initials: s.avatar || getAvatarEmoji(s.displayName),
          role: s.role,
          coverImage: s.coverImage || "default",
          namecardFrame: s.namecardFrame || "none",
          streak: streakInfo.streak,
          streakTier: streakInfo.streakTier,
          streakStartDate: streakInfo.streakStartDate,
          streakStartCreatedAt: streakInfo.streakStartCreatedAt
        };
      });

      streakList.sort((a, b) => {
        if (b.streak !== a.streak) return b.streak - a.streak;
        if (a.streakStartDate !== b.streakStartDate) return a.streakStartDate.localeCompare(b.streakStartDate);
        if (a.streakStartCreatedAt !== b.streakStartCreatedAt) return a.streakStartCreatedAt.localeCompare(b.streakStartCreatedAt);
        return a.id - b.id;
      });
      global._leaderboardStreakSnapshot = { date: todayKey, rows: streakList, ts: Date.now() };
    }

    return visibleRanks(streakList);
  }

  function getCommunityLikesLeaderboardRows() {
    return scopedLeaderboardRows("alltime:likes", () => db
      .prepare(`
        SELECT
          u.id,
          u.display_name as displayName,
          u.avatar,
          u.role,
          u.cover_image as coverImage,
          u.namecard_frame as namecardFrame,
          COUNT(nl.id) as likesCount,
          MAX(nl.created_at) as reachedAt
        FROM users u
        JOIN namecard_likes nl ON u.id = nl.to_user_id
        WHERE u.id != 89
        GROUP BY u.id
        ORDER BY likesCount DESC, reachedAt ASC, u.id ASC
      `)
      .all());
  }

  function getNamecardCommunityRanks(userId, keys) {
    const ranks = {};
    const nowMs = Date.now();
    const month = new Date(nowMs + 7 * 3600000).getUTCMonth() + 1;
    const periods = { week: "Tuần này", month: `Tháng ${month}`, quarter: `Quý ${Math.ceil(month / 3)}` };
    const periodicBoards = {
      "rank-contributions": getContributionsPeriodLeaderboard,
      "rank-competition": getCompetitionPeriodLeaderboard,
      "rank-study": getStudyPeriodLeaderboard
    };
    for (const key of keys) {
      const board = periodicBoards[key];
      const record = (rows, period) => {
        const index = rows.slice(0, 10).findIndex(row => (row.userId ?? row.id) === userId);
        if (index >= 0 && (!ranks[key] || index + 1 < ranks[key].rank)) ranks[key] = { rank: index + 1, period };
      };
      if (board) {
        for (const [period, label] of Object.entries(periods)) {
          const season = key === "rank-competition" && period === "quarter"
            ? ARENA_SEASONS.find(entry => nowMs >= entry.startMs && nowMs < entry.endExclusiveMs) : null;
          record(board(period, null).top10, season?.label || label);
        }
      } else if (key === "rank-streak") record(getCommunityStreakLeaderboardRows(), "");
      else if (key === "rank-likes") record(getCommunityLikesLeaderboardRows(), "");
    }
    return ranks;
  }

  if (method === "GET" && pathName === "/api/leaderboard") {
    const viewer = sessionFrom(request);
    const scope = ["class", "partners"].includes(url.searchParams.get("scope")) ? url.searchParams.get("scope") : "community";
    let scopeNotice = "";
    if (scope !== "community") {
      rankingIds = new Set();
      if (!viewer) scopeNotice = "Đăng nhập để xem bảng xếp hạng này.";
      else if (scope === "partners") {
        rankingIds.add(viewer.id);
        for (const r of db.prepare(`SELECT a.followee_id id FROM user_follows a JOIN user_follows b
          ON b.follower_id=a.followee_id AND b.followee_id=a.follower_id WHERE a.follower_id=?`).all(viewer.id)) rankingIds.add(r.id);
      } else if (viewer.class_name?.trim()) {
        for (const r of db.prepare("SELECT id FROM users WHERE trim(class_name)=? COLLATE NOCASE").all(viewer.class_name.trim())) rankingIds.add(r.id);
      } else scopeNotice = "Chưa có dữ liệu lớp của bạn.";
    }
    const user = viewer && !scopeNotice && namedRank(viewer.display_name) ? viewer : null;
    const reqPeriod = ["week", "month", "quarter"].includes(url.searchParams.get("period")) ? url.searchParams.get("period") : "week";
    const reqCycle = url.searchParams.get("cycle") === "previous" ? "previous" : "current";
    const lbCacheKey = scope + ":" + (rankingIds ? [...rankingIds].join(",") : "") + ":" + (viewer?.id || 0) + ":" + (activeArenaSeason()?.code || "off") + ":" + (user?.id || 0);
    const leaderboardCacheTtl = 10 * 60 * 1000;
    const selectLeaderboardView = (data) => {
      const cycleData = reqCycle === "previous" ? data.previousPeriods?.contributions : data.periods?.contributions;
      const activePeriodData = cycleData?.[reqPeriod] || cycleData?.week || { top10: [], currentUserEntry: null };
      return {
        ...data,
        period: reqPeriod,
        cycle: reqCycle,
        top10: activePeriodData.top10,
        currentUserEntry: activePeriodData.currentUserEntry
      };
    };
    if (!global._leaderboardCache) global._leaderboardCache = new Map();
    const now = Date.now();
    const lbCached = global._leaderboardCache.get(lbCacheKey);
    if (lbCached && now - lbCached.ts < leaderboardCacheTtl) {
      global._leaderboardCache.delete(lbCacheKey);
      global._leaderboardCache.set(lbCacheKey, lbCached);
      return json(response, 200, selectLeaderboardView(lbCached.data), { ETag: "auto", "Cache-Control": "private, no-cache" });
    }

    const allContribStudents = scopedLeaderboardRows("alltime:contributions", () => db
      .prepare(`
        SELECT u.id, u.display_name as displayName, u.avatar, u.role, u.cover_image as coverImage, u.namecard_frame as namecardFrame, coalesce(sum(c.points), 0) as totalPoints
        FROM users u
        LEFT JOIN contribution_events c ON u.id = c.user_id
        WHERE u.role NOT IN ('admin', 'lecturer', 'member') AND u.id != 89
        GROUP BY u.id
        ORDER BY totalPoints DESC, u.id ASC
      `)
      .all());

    const topUsers = allContribStudents.slice(0, 10).map((u, idx) => ({
      id: u.id,
      userId: u.id,
      displayName: u.displayName,
      avatar: u.avatar,
      initials: u.avatar || getAvatarEmoji(u.displayName),
      role: u.role,
      coverImage: u.coverImage || "default",
      namecardFrame: u.namecardFrame || "none",
      totalPoints: Number(u.totalPoints),
      streakTier: getAuthorStreakTier(u.id),
      rank: idx + 1
    }));

    const streakList = getCommunityStreakLeaderboardRows();

    const topStreakUsers = streakList.slice(0, 10).map((s, idx) => ({
      ...s,
      userId: s.id,
      rank: idx + 1
    }));

    const season = activeArenaSeason();
    const arenaRows = !season ? [] : scopedLeaderboardRows("arena:" + season.code, () => db.prepare(`
      SELECT 
        u.id as userId,
        u.display_name as displayName,
        u.avatar,
        u.role,
        u.cover_image as coverImage,
        u.namecard_frame as namecardFrame,
        u.student_id as studentId,
        u.class_name as className,
        sum(r.best_score) as totalScore,
        count(DISTINCT r.competition_id) as weeksCount,
        min(r.updated_at) as firstCompletedAt
      FROM users u
      JOIN competition_phase_results r ON u.id = r.user_id
      JOIN weekly_competitions c ON r.competition_id = c.id
      WHERE r.updated_at >= ? AND r.updated_at < ? AND c.status = 'concluded' AND u.role NOT IN ('admin', 'lecturer') AND u.id != 89
      GROUP BY u.id
      ORDER BY totalScore DESC, firstCompletedAt ASC, u.id ASC
    `).all(toSqlUtcDateTime(season.startMs),toSqlUtcDateTime(season.endExclusiveMs)));

    const topArenaUsers = arenaRows.slice(0, 10).map((row, idx) => ({
      id: row.userId,
      userId: row.userId,
      displayName: row.displayName,
      avatar: row.avatar,
      initials: row.avatar || getAvatarEmoji(row.displayName),
      role: row.role,
      coverImage: row.coverImage || "default",
      namecardFrame: row.namecardFrame || "none",
      score: Number(row.totalScore || 0),
      streakTier: getAuthorStreakTier(row.userId),
      rank: idx + 1
    }));

    const explorers = scopedLeaderboardRows("alltime:levels", () => db.prepare(`
      SELECT u.id, u.display_name displayName, u.avatar, u.role, u.cover_image coverImage, u.namecard_frame namecardFrame,
        sum(r.xp) xp, max(CASE WHEN r.xp>0 THEN r.id END) reached
      FROM users u JOIN reward_log r ON r.user_id=u.id WHERE u.id!=89
      GROUP BY u.id HAVING sum(r.xp)>0 ORDER BY xp DESC, reached ASC, u.id ASC
    `).all());
    const explorerEntry = (row,index) => {
      const level = progress.levelOf(row.xp).level;
      return {id:row.id,userId:row.id,displayName:row.displayName,avatar:row.avatar,initials:row.avatar || getAvatarEmoji(row.displayName),
        role:row.role,coverImage:row.coverImage || "default",namecardFrame:row.namecardFrame || "none",
        rank:index+1,streakTier:getAuthorStreakTier(row.id),level,score:level};
    };
    const explorerIndex = user ? explorers.findIndex(row=>row.id===user.id) : -1;
    const allLikesUsers = getCommunityLikesLeaderboardRows();

    const topLikesUsers = allLikesUsers.slice(0, 10).map((u, idx) => ({
      id: u.id,
      userId: u.id,
      displayName: u.displayName,
      avatar: u.avatar,
      initials: u.avatar || getAvatarEmoji(u.displayName),
      role: u.role,
      coverImage: u.coverImage || "default",
      namecardFrame: u.namecardFrame || "none",
      likesCount: Number(u.likesCount),
      streakTier: getAuthorStreakTier(u.id),
      reachedAt: u.reachedAt,
      rank: idx + 1
    }));

    const allStudyUsers = scopedLeaderboardRows("alltime:study", () => db
      .prepare(`
        SELECT 
          u.id, 
          u.display_name as displayName, 
          u.avatar, 
          u.role,
          u.cover_image as coverImage,
          u.namecard_frame as namecardFrame,
          coalesce(sum(s.duration_minutes), 0) as totalMinutes,
          max(s.completed_at) as reachedAt
        FROM users u
        JOIN study_logs s ON u.id = s.user_id
        WHERE u.role NOT IN ('admin', 'lecturer') AND u.id != 89
        GROUP BY u.id
        HAVING totalMinutes > 0
        ORDER BY totalMinutes DESC, reachedAt ASC, u.id ASC
      `)
      .all());

    const topStudyUsers = allStudyUsers.slice(0, 10).map((u, idx) => ({
      id: u.id,
      userId: u.id,
      displayName: u.displayName,
      avatar: u.avatar,
      initials: u.avatar || getAvatarEmoji(u.displayName),
      role: u.role,
      coverImage: u.coverImage || "default",
      namecardFrame: u.namecardFrame || "none",
      totalMinutes: Number(u.totalMinutes),
      score: Number(u.totalMinutes),
      hours: Math.floor(Number(u.totalMinutes) / 60),
      streakTier: getAuthorStreakTier(u.id),
      reachedAt: u.reachedAt,
      rank: idx + 1
    }));

    let currentUserData = null;
    if (user) {
      const isMember = user.role === "member";
      const isAdmin = user.role === "admin";
      const isLecturer = user.role === "lecturer";
      const isStudent = !isAdmin && !isLecturer && !isMember;

      let myContribRank = null;
      let myContribPoints = 0;
      if (isStudent) {
        const myContribIdx = allContribStudents.findIndex(u => u.id === user.id);
        myContribRank = myContribIdx !== -1 ? myContribIdx + 1 : allContribStudents.length + 1;
        const myContribItem = myContribIdx !== -1 ? allContribStudents[myContribIdx] : null;
        myContribPoints = myContribItem ? Number(myContribItem.totalPoints) : 0;
      } else {
        const userPointsRow = db.prepare("SELECT coalesce(sum(points), 0) as pts FROM contribution_events WHERE user_id = ?").get(user.id);
        myContribPoints = Number(userPointsRow?.pts || 0);
      }

      let myStreakRank = null;
      let myStreakItem = null;
      if (!isAdmin && !isLecturer) {
        const myStreakIdx = streakList.findIndex(s => s.id === user.id);
        myStreakRank = myStreakIdx !== -1 ? myStreakIdx + 1 : streakList.length + 1;
        myStreakItem = myStreakIdx !== -1 ? streakList[myStreakIdx] : null;
      }

      let myArenaRank = null;
      let myArenaScore = 0;
      if (!isAdmin && !isLecturer) {
        const myArenaIdx = arenaRows.findIndex(r => r.userId === user.id);
        if (myArenaIdx !== -1) {
          myArenaRank = myArenaIdx + 1;
          myArenaScore = Number(arenaRows[myArenaIdx].totalScore || 0);
        } else {
          myArenaRank = arenaRows.length + 1;
          myArenaScore = 0;
        }
      }

      const myLikesIdx = allLikesUsers.findIndex(u => u.id === user.id);
      let myLikesRank = null;
      let myLikesCount = 0;
      if (myLikesIdx !== -1) {
        myLikesRank = myLikesIdx + 1;
        myLikesCount = Number(allLikesUsers[myLikesIdx].likesCount);
      } else {
        const userLikesRow = db.prepare("SELECT COUNT(*) as count FROM namecard_likes WHERE to_user_id = ?").get(user.id);
        myLikesCount = Number(userLikesRow?.count || 0);
        myLikesRank = null;
      }

      const myStudyIdx = allStudyUsers.findIndex(u => u.id === user.id);
      let myStudyRank = null;
      let myStudyMinutes = 0;
      let myStudyHours = 0;
      if (myStudyIdx !== -1) {
        myStudyRank = myStudyIdx + 1;
        myStudyMinutes = Number(allStudyUsers[myStudyIdx].totalMinutes);
        myStudyHours = Math.floor(myStudyMinutes / 60);
      } else {
        const userStudyRow = db.prepare("SELECT coalesce(sum(duration_minutes), 0) as totalMinutes FROM study_logs WHERE user_id = ?").get(user.id);
        myStudyMinutes = Number(userStudyRow?.totalMinutes || 0);
        myStudyHours = Math.floor(myStudyMinutes / 60);
        myStudyRank = null;
      }

      if (user.id === 89) {
        myContribRank = null;
        myStreakRank = null;
        myArenaRank = null;
        myLikesRank = null;
        myStudyRank = null;
      }

      currentUserData = {
        id: user.id,
        displayName: user.display_name,
        avatar: user.avatar,
        initials: user.avatar || getAvatarEmoji(user.display_name),
        role: user.role,
        coverImage: user.cover_image || "default",
        isMember,
        isAdmin,
        streakTier: getAuthorStreakTier(user.id),
        contributions: {
          rank: myContribRank,
          totalPoints: myContribPoints,
          isParticipant: isStudent
        },
        streak: {
          rank: myStreakRank,
          streak: myStreakItem ? myStreakItem.streak : 0,
          streakTier: myStreakItem ? myStreakItem.streakTier : 0,
          isParticipant: !isAdmin && !isLecturer
        },
        arena: {
          rank: season ? myArenaRank : null,
          score: season ? myArenaScore : 0,
          isParticipant: Boolean(season && !isAdmin && !isLecturer)
        },
        likes: {
          rank: myLikesRank,
          count: myLikesCount,
          isParticipant: true
        },
        study: {
          rank: myStudyRank,
          totalMinutes: myStudyMinutes,
          hours: myStudyHours,
          score: myStudyMinutes,
          isParticipant: !isAdmin && !isLecturer
        }
      };
    }

    const currentUserId = user ? user.id : null;

    const contribWeek = getContributionsPeriodLeaderboard("week", currentUserId, false);
    const contribMonth = getContributionsPeriodLeaderboard("month", currentUserId, false);
    const contribQuarter = getContributionsPeriodLeaderboard("quarter", currentUserId, false);

    const competitionWeek = getCompetitionPeriodLeaderboard("week", currentUserId, false);
    const competitionMonth = getCompetitionPeriodLeaderboard("month", currentUserId, false);
    const competitionQuarter = getCompetitionPeriodLeaderboard("quarter", currentUserId, false);

    const studyWeek = getStudyPeriodLeaderboard("week", currentUserId, false);
    const studyMonth = getStudyPeriodLeaderboard("month", currentUserId, false);
    const studyQuarter = getStudyPeriodLeaderboard("quarter", currentUserId, false);

    const prevContribWeek = getContributionsPeriodLeaderboard("week", currentUserId, true);
    const prevContribMonth = getContributionsPeriodLeaderboard("month", currentUserId, true);
    const prevContribQuarter = getContributionsPeriodLeaderboard("quarter", currentUserId, true);

    const prevCompetitionWeek = getCompetitionPeriodLeaderboard("week", currentUserId, true);
    const prevCompetitionMonth = getCompetitionPeriodLeaderboard("month", currentUserId, true);
    const prevCompetitionQuarter = getCompetitionPeriodLeaderboard("quarter", currentUserId, true);

    const prevStudyWeek = getStudyPeriodLeaderboard("week", currentUserId, true);
    const prevStudyMonth = getStudyPeriodLeaderboard("month", currentUserId, true);
    const prevStudyQuarter = getStudyPeriodLeaderboard("quarter", currentUserId, true);

    const activePeriodData = reqPeriod === "month" ? contribMonth : (reqPeriod === "quarter" ? contribQuarter : contribWeek);

    const leaderboardPayload = {
      scope, scopeNotice,
      leaderboard: topUsers,
      streakLeaderboard: topStreakUsers,
      arenaLeaderboard: topArenaUsers,
      arenaPaused: !season,
      levelLeaderboard: explorers.slice(0,10).map(explorerEntry),
      levelCurrentUser: explorerIndex < 0 ? null : explorerEntry(explorers[explorerIndex],explorerIndex),
      likesLeaderboard: topLikesUsers,
      studyLeaderboard: topStudyUsers,
      currentUser: currentUserData,
      period: reqPeriod,
      cycle: reqCycle,
      top10: activePeriodData.top10,
      currentUserEntry: activePeriodData.currentUserEntry,
      periods: {
        week: contribWeek,
        month: contribMonth,
        quarter: contribQuarter,
        contributions: {
          week: contribWeek,
          month: contribMonth,
          quarter: contribQuarter
        },
        competition: {
          week: competitionWeek,
          month: competitionMonth,
          quarter: competitionQuarter
        },
        study: {
          week: studyWeek,
          month: studyMonth,
          quarter: studyQuarter
        }
      },
      previousPeriods: {
        week: prevContribWeek,
        month: prevContribMonth,
        quarter: prevContribQuarter,
        contributions: {
          week: prevContribWeek,
          month: prevContribMonth,
          quarter: prevContribQuarter
        },
        competition: {
          week: prevCompetitionWeek,
          month: prevCompetitionMonth,
          quarter: prevCompetitionQuarter
        },
        study: {
          week: prevStudyWeek,
          month: prevStudyMonth,
          quarter: prevStudyQuarter
        }
      }
    };
    global._leaderboardCache.delete(lbCacheKey);
    while (global._leaderboardCache.size >= 200) {
      const oldestKey = global._leaderboardCache.keys().next().value;
      if (oldestKey === undefined) break;
      global._leaderboardCache.delete(oldestKey);
    }
    global._leaderboardCache.set(lbCacheKey, { data: leaderboardPayload, ts: Date.now() });
    return json(response, 200, selectLeaderboardView(leaderboardPayload), { ETag: "auto", "Cache-Control": "private, no-cache" });
  }
  if (pathName === "/api/me/achievements" && ["GET","PATCH","POST"].includes(method)) {
    const user = requireUser(request,response);
    if (!user || (method !== "GET" && !requireCsrf(request,response,user))) return;
    const uid = user.id;
    if (method === "POST") {
      const tick = await readJSON(request);
      if (Number.isSafeInteger(tick?.ack) && tick.ack > 0) {
        db.prepare("DELETE FROM achievement_notices WHERE user_id=? AND id<=?").run(uid,tick.ack);
        return json(response,200,{ok:true});
      }
      return achievements.reading(db,uid,tick || {}) ? json(response,200,{ok:true}) : error(response,400,"Phiên đọc không hợp lệ.");
    }
    const choice = method === "PATCH" ? (await readJSON(request))?.title : null;
    const raw = db.prepare("SELECT namecard_layout FROM users WHERE id=?").get(uid).namecard_layout;
    const titles = [...getNamecardTitles(365),...achievements.owned(db,uid)];
    const layout = normalizeNamecardLayout(raw,titles);
    if (method === "PATCH") {
      if (choice !== "auto" && !achievements.owned(db,uid).some(t=>t.id===choice))
        return error(response,403,"Bạn chưa mở danh hiệu này.");
      layout.title = choice;
      db.prepare("UPDATE users SET namecard_layout=? WHERE id=?").run(JSON.stringify(layout),uid);
      return json(response,200,{title:choice});
    }
    return json(response,200,{title:layout.title,...achievements.snapshot(db,uid,layout,getUserArenaClass(user)==="TD"?"free":"main")});
  }
  if (method === "GET" && pathName === "/api/me/contributions") {
    const user = requireUser(request, response);
    if (!user) return;
    const stats = db
      .prepare(
        "SELECT coalesce(sum(points),0) total FROM contribution_events WHERE user_id=?",
      )
      .get(user.id);
    const postCount = db.prepare("SELECT count(*) as c FROM posts WHERE author_id=? AND status='visible'").get(user.id).c;
    const responseCount = db.prepare("SELECT count(*) as c FROM responses WHERE author_id=? AND status='visible'").get(user.id).c;
    stats.count = postCount + responseCount;
    const activity = db
      .prepare(
        "SELECT activity_date FROM activity_days WHERE user_id=? ORDER BY activity_date DESC",
      )
      .all(user.id)
      .map((x) => x.activity_date);

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const formatYMD = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };
    const streakInfo = calculateUserStreak(user.id, todayDate, formatYMD);
    const restoreGap = handbook.getStreakRestoreGap(db, user.id, formatYMD(todayDate));
    const canRestoreStreak = restoreGap.hasPriorStreak && restoreGap.missingDays.length > 0
      && streakInfo.shields >= restoreGap.missingDays.length;
    const restoreShieldsCost = canRestoreStreak ? restoreGap.missingDays.length : 0;

    const query = `
      SELECT 
        c.event_type as action, 
        c.points, 
        c.created_at,
        c.reason,
        CASE
          WHEN c.reference_type = 'post' THEN (SELECT title FROM posts WHERE id = c.reference_id)
          WHEN c.reference_type = 'response' THEN (SELECT content FROM responses WHERE id = c.reference_id)
          WHEN c.reference_type = 'document' THEN (SELECT title FROM documents WHERE id = c.reference_id)
          ELSE NULL
        END as reference_content
      FROM contribution_events c 
      WHERE c.user_id=? 
      ORDER BY c.created_at DESC, c.id DESC
    `;
    const recent = db.prepare(query + " LIMIT 5").all(user.id);
    return json(response, 200, {
      total: Number(stats.total),
      count: Number(stats.count),
      activityDays: activity,
      streak: streakInfo.streak,
      streakTier: streakInfo.streakTier,
      maxShields: streakInfo.maxShields || 3,
      shields: streakInfo.shields,
      autoShieldUsed: Boolean(streakInfo.autoShieldUsed),
      canRestoreStreak: canRestoreStreak,
      restoreShieldsCost: restoreShieldsCost,
      recentContributions: recent.map((r) => ({
        action: r.action,
        points: r.points,
        date: r.created_at.replace(' ', 'T') + 'Z',
        reason: stripHtml(r.reason),
        referenceContent: stripHtml(r.reference_content),
      })),
    });
  }
  if (method === "GET" && pathName === "/api/me/shields") {
    const user = requireUser(request, response);
    if (!user) return;

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const streakInfo = calculateUserStreak(user.id, todayDate);

    let logs = db.prepare(`
      SELECT id, change_type, amount, balance_after, reason, created_at ${progress.enabled ? ",item_key" : ""}
      FROM streak_shield_logs
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 100
    `).all(user.id);

    if (!logs.length) {
      const uRow = db.prepare("SELECT role, created_at FROM users WHERE id = ?").get(user.id);
      if (uRow && (uRow.role === "admin" || uRow.role === "ta")) {
        logs = [{
          id: 1,
          change_type: 'add',
          amount: 3,
          balance_after: 3,
          reason: 'Đặc quyền khiên tối đa cho Quản trị viên / TA',
          created_at: uRow.created_at || new Date().toISOString()
        }];
      } else {
        logShieldTransaction(user.id, 'add', 1, streakInfo.shields, 'Tặng 1 khiên khởi đầu chào đón thành viên mới');
        logs = db.prepare(`
          SELECT id, change_type, amount, balance_after, reason, created_at ${progress.enabled ? ",item_key" : ""}
          FROM streak_shield_logs
          WHERE user_id = ?
          ORDER BY id DESC
          LIMIT 100
        `).all(user.id);
      }
    }

    const activeShields = db.prepare(`
      SELECT id, item_key, rarity, level, quantity, expires_at
      FROM user_inventory
      WHERE user_id = ? AND category = 'khien' AND quantity > 0
      ORDER BY
        CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END ASC,
        julianday(expires_at) ASC,
        CASE rarity WHEN 'common' THEN 1 WHEN 'rare' THEN 2 WHEN 'epic' THEN 3 WHEN 'legendary' THEN 4 ELSE 5 END ASC,
        id ASC
    `).all(user.id).map((r) => {
      const meta = handbook.ITEM_METADATA[r.item_key] || {};
      const expMs = r.expires_at ? Date.parse(r.expires_at) : null;
      return {
        id: r.id,
        itemKey: r.item_key,
        name: meta.name || r.item_key,
        rarity: r.rarity || meta.rarity || "common",
        level: r.level || 1,
        quantity: Number(r.quantity || 1),
        expiresAt: r.expires_at || null,
        isPermanent: !r.expires_at,
        remainingDays: expMs ? Math.max(1, Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000))) : null
      };
    });

    return json(response, 200, {
      shields: streakInfo.shields,
      maxShields: streakInfo.maxShields || 3,
      streak: streakInfo.streak,
      streakTier: streakInfo.streakTier,
      autoShieldUsed: Boolean(streakInfo.autoShieldUsed),
      activeShields,
      logs: logs.map(l => ({
        id: l.id,
        changeType: l.change_type,
        itemKey: l.item_key,
        amount: l.amount,
        balanceAfter: l.balance_after,
        reason: l.reason,
        createdAt: l.created_at
      }))
    });
  }
  if (progress.enabled && method === "GET" && pathName === "/api/me/points-history") {
    const user = requireUser(request, response);
    if (!user) return;
    const page = progress.history(db, user.id, url.searchParams.get("kind"), Number(url.searchParams.get("before")), url.searchParams.get("flow") || "all");
    if (!page) return json(response, 400, { error: "Loại giao dịch hoặc mốc thời gian không hợp lệ." });
    return json(response, 200, page);
  }
  if (method === "GET" && pathName === "/api/me/history") {
    const user = requireUser(request, response);
    if (!user) return;
    const history = db
      .prepare(`
        SELECT 
          c.event_type as action, 
          c.points, 
          c.created_at,
          c.reason,
          CASE
            WHEN c.reference_type = 'post' THEN (SELECT title FROM posts WHERE id = c.reference_id)
            WHEN c.reference_type = 'response' THEN (SELECT content FROM responses WHERE id = c.reference_id)
            WHEN c.reference_type = 'document' THEN (SELECT title FROM documents WHERE id = c.reference_id)
            ELSE NULL
          END as reference_content
        FROM contribution_events c 
        WHERE c.user_id=? 
        ORDER BY c.created_at DESC, c.id DESC
      `)
      .all(user.id);
    return json(response, 200, {
      history: history.map((r) => ({
        action: r.action,
        points: r.points,
        date: r.created_at.replace(' ', 'T') + 'Z',
        reason: stripHtml(r.reason),
        referenceContent: stripHtml(r.reference_content),
      })),
    });
  }
  if (method === "PATCH" && pathName === "/api/me/avatar") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const currentUser = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    if (!currentUser) return error(response, 404, "Không tìm thấy người dùng.");

    const lastChanged = currentUser.avatar_last_changed ? Number(currentUser.avatar_last_changed) : 0;
    const now = Date.now();
    const cooldownMs = 7 * 24 * 60 * 60 * 1000;
    if (lastChanged && (now - lastChanged) < cooldownMs) {
      const waitDays = Math.ceil((cooldownMs - (now - lastChanged)) / (24 * 60 * 60 * 1000));
      return error(response, 400, `Bạn chỉ có thể đổi avatar 1 lần mỗi 7 ngày. Vui lòng thử lại sau ${waitDays} ngày.`);
    }

    const { avatar } = await readJSON(request);
    if (!avatar || typeof avatar !== "string" || avatar.trim().length === 0 || avatar.length > 8) {
      return error(response, 400, "Avatar không hợp lệ (hãy chọn 1 icon ngắn).");
    }

    db.prepare("UPDATE users SET avatar=?, avatar_changed=1, avatar_last_changed=? WHERE id=?").run(avatar.trim(), now, user.id);
    const updated = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    return json(response, 200, { success: true, user: publicUser(updated) });
  }

  const namecardMatch = pathName.match(/^\/api\/users\/(\d+)\/namecard$/);
  if (method === "GET" && namecardMatch) {
    const targetUserId = Number(namecardMatch[1]);
    const targetUser = db.prepare("SELECT id, display_name, email, role, avatar, bio, cover_image, namecard_frame, avatar_frame, namecard_theme, namecard_layout, student_id, real_name, class_name, created_at FROM users WHERE id = ?").get(targetUserId);
    if (!targetUser) return error(response, 404, "Không tìm thấy người dùng.");

    checkAndGrantLimitedItems(targetUser.id);
    checkAndRevertExpiredUserDecorations(targetUser.id);
    const refreshedTarget = db.prepare("SELECT cover_image, namecard_frame, avatar_frame FROM users WHERE id = ?").get(targetUser.id);
    if (refreshedTarget) {
      targetUser.cover_image = refreshedTarget.cover_image;
      targetUser.namecard_frame = refreshedTarget.namecard_frame;
      targetUser.avatar_frame = refreshedTarget.avatar_frame;
    }

    const viewer = sessionFrom(request);
    const isSelf = Boolean(viewer && viewer.id === targetUser.id);
    if (isSelf && progress.enabled) progress.discover(db,viewer.id,"profile");
    const isPrivileged = Boolean(viewer && isSuperAdmin(viewer));

    const streakInfo = calculateUserStreak(targetUser.id);
    const currentStreak = streakInfo.streak || 0;
    const streakTier = streakInfo.streakTier || 0;
    const maxStreak = getUserMaxStreak(targetUser.id);
    const streakTitle = getStreakTitle(currentStreak, streakTier);

    const todayVN = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const todayDay = todayVN.getDay();
    const vnDayIndex = todayDay === 0 ? 6 : todayDay - 1;
    const monday = new Date(todayVN);
    monday.setDate(todayVN.getDate() - vnDayIndex);

    const weekDates = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      weekDates.push(`${y}-${m}-${day}`);
    }

    const activeDaysRows = db.prepare("SELECT activity_date FROM activity_days WHERE user_id = ?").all(targetUser.id);
    const restoreDaysRows = db.prepare("SELECT restored_date FROM streak_restores WHERE user_id = ?").all(targetUser.id);
    const activeSet = new Set([...activeDaysRows.map(r => r.activity_date), ...restoreDaysRows.map(r => r.restored_date)]);

    const weekDays = weekDates.map((dateStr, idx) => ({
      label: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"][idx],
      date: dateStr,
      isActive: activeSet.has(dateStr),
      isToday: idx === vnDayIndex,
      isPast: idx < vnDayIndex
    }));

    const contribRow = db.prepare("SELECT coalesce(sum(points), 0) as total FROM contribution_events WHERE user_id = ?").get(targetUser.id);
    const postsCount = db.prepare("SELECT count(*) as c FROM posts WHERE author_id = ? AND status = 'visible'").get(targetUser.id).c;
    const responsesCount = db.prepare("SELECT count(*) as c FROM responses WHERE author_id = ? AND status = 'visible'").get(targetUser.id).c;
    const activeDaysCount = activeDaysRows.length;

    const studyDaysRow = db.prepare(`
      SELECT count(DISTINCT study_date) as days FROM (
        SELECT date(datetime(completed_at, '+7 hours')) as study_date FROM study_logs WHERE user_id = ?
        UNION
        SELECT date(datetime(created_at, '+7 hours')) as study_date FROM contribution_events WHERE user_id = ? AND event_type = 'study_session'
      )
    `).get(targetUser.id, targetUser.id);
    const studyDays = studyDaysRow?.days || 0;

    const studyMinsRow = db.prepare("SELECT coalesce(sum(duration_minutes), 0) as totalMinutes FROM study_logs WHERE user_id = ?").get(targetUser.id);
    const totalStudyMinutes = Number(studyMinsRow?.totalMinutes || 0);

    const weeksParticipatedRow = db.prepare(`
      SELECT count(DISTINCT competition_id) as c FROM (
        SELECT competition_id FROM competition_sessions WHERE user_id = ? AND status = 'completed'
        UNION
        SELECT competition_id FROM competition_phase_results WHERE user_id = ?
      )
    `).get(targetUser.id, targetUser.id);
    const weeksParticipated = weeksParticipatedRow?.c || 0;

    const bestWeekRow = db.prepare(`
      SELECT coalesce(max(week_total), 0) as bestWeekScore FROM (
        SELECT sum(best_score) as week_total
        FROM competition_phase_results
        WHERE user_id = ?
        GROUP BY competition_id
      )
    `).get(targetUser.id);
    const bestWeekScore = bestWeekRow?.bestWeekScore || 0;

    const { mondayStr: currentWeekMondayStr } = getArenaWeekRange(todayVN);
    const prevComp = db.prepare("SELECT id FROM weekly_competitions WHERE start_date < ? ORDER BY start_date DESC LIMIT 1").get(currentWeekMondayStr);
    let lastWeekScore = 0;
    if (prevComp) {
      const prevRow = db.prepare("SELECT coalesce(sum(best_score), 0) as s FROM competition_phase_results WHERE user_id = ? AND competition_id = ?").get(targetUser.id, prevComp.id);
      lastWeekScore = prevRow?.s || 0;
    }

    let bestRank = null;
    const bestRankRow = db.prepare(`
      SELECT min(r.rank) as r 
      FROM competition_weekly_rewards r
      JOIN weekly_competitions c ON r.competition_id = c.id
      WHERE r.user_id = ? AND r.rank > 0 AND c.status = 'concluded'
    `).get(targetUser.id);
    if (bestRankRow && bestRankRow.r) {
      bestRank = bestRankRow.r;
    }
    const phaseRankRow = db.prepare(`
      SELECT min(phase_rank) as bestRank FROM (
        SELECT r.user_id, RANK() OVER (PARTITION BY r.competition_id, r.phase ORDER BY r.best_score DESC, r.updated_at ASC) as phase_rank
        FROM competition_phase_results r
        JOIN weekly_competitions c ON r.competition_id = c.id
        WHERE c.status = 'concluded'
      ) WHERE user_id = ?
    `).get(targetUser.id);
    if (phaseRankRow && phaseRankRow.bestRank) {
      bestRank = bestRank ? Math.min(bestRank, phaseRankRow.bestRank) : phaseRankRow.bestRank;
    }

    const perfectRow = db.prepare(`
      SELECT count(DISTINCT a.question_id) as c 
      FROM competition_answers a 
      JOIN competition_sessions s ON a.session_id = s.id 
      WHERE s.user_id = ? AND a.is_correct = 1 AND a.is_first_try = 1
    `).get(targetUser.id);
    const perfectCount = perfectRow?.c || 0;

    const fastest10Row = db.prepare(`
      SELECT min(initial_seconds - remaining_seconds) as min_time 
      FROM competition_sessions 
      WHERE user_id = ? AND status = 'completed' AND correct_count = 10 AND (initial_seconds - remaining_seconds) > 0
    `).get(targetUser.id);
    let fastestSeconds = fastest10Row?.min_time || null;
    if (!fastestSeconds) {
      const fastestAnyRow = db.prepare(`
        SELECT min(initial_seconds - remaining_seconds) as min_time 
        FROM competition_sessions 
        WHERE user_id = ? AND status = 'completed' AND (initial_seconds - remaining_seconds) > 0
      `).get(targetUser.id);
      fastestSeconds = fastestAnyRow?.min_time || null;
    }

    const canUploadCustomCover = progress.enabled ? getUserLimitedItemsStatus(targetUser.id).canUploadCustomCover : Boolean(currentStreak >= 30 || maxStreak >= 30 || targetUser.role === "admin" || targetUser.role === "ta");

    checkAndGrantLimitedItems(targetUser.id);
    const limitedItems = getUserLimitedItemsStatus(targetUser.id);

    const isAnonymized = Boolean((targetUser.email && targetUser.email.includes("@deleted.")) || targetUser.display_name === "Vô danh");
    if (isAnonymized) {
      return json(response, 200, {
        user: {
          id: targetUser.id,
          userCode: String(targetUser.id).padStart(5, '0'),
          displayName: "Vô danh",
          avatar: "🥷",
          role: "member",
          bio: "",
          coverImage: "default",
          namecardFrame: "none",
          avatarFrame: "none",
          namecardTheme: "default",
          isSelf: false,
          canUploadCustomCover: false,
          limitedItems: { frames: {}, covers: {} },
          studentId: "Đã bị xoá",
          realName: "Đã bị xoá",
          className: "Đã bị xoá",
          email: "Đã bị xoá",
          isPrivilegedViewer: isPrivileged,
        },
        streakCard: {
          streak: 0,
          streakTier: 0,
          streakTitle: "Vô danh",
          shields: 0,
          autoShieldUsed: false,
          weekDays: weekDays.map((d) => ({ ...d, isActive: false }))
        },
        forum: {
          contributionPoints: 0,
          postsAndResponsesCount: 0,
          maxStreak: 0,
          currentStreak: 0,
          activeDaysCount: 0
        },
        study: {
          studyDaysCount: 0,
          totalStudyMinutes: 0
        },
        arena: {
          weeksParticipated: 0,
          bestWeekScore: 0,
          lastWeekScore: 0,
          bestRank: null,
          perfectCount: 0,
          fastestSeconds: null
        }
      });
    }

    const likesRow = db.prepare("SELECT COUNT(*) AS count FROM namecard_likes WHERE to_user_id = ?").get(targetUser.id);
    const likesCount = Number(likesRow?.count || 0);
    let hasLiked = false;
    let isFollowing = false;
    let followsViewer = false;
    let notifyPosts = true;
    if (viewer && viewer.id !== targetUser.id) {
      const existingLike = db.prepare("SELECT 1 FROM namecard_likes WHERE from_user_id = ? AND to_user_id = ?").get(viewer.id, targetUser.id);
      hasLiked = Boolean(existingLike);
      const followRow = db.prepare("SELECT notify_posts FROM user_follows WHERE follower_id = ? AND followee_id = ?").get(viewer.id, targetUser.id);
      if (followRow) {
        isFollowing = true;
        notifyPosts = followRow.notify_posts !== 0;
      }
      const reverseRow = db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND followee_id = ?").get(targetUser.id, viewer.id);
      followsViewer = Boolean(reverseRow);
    }
    const isPartner = Boolean(isFollowing && followsViewer);
    const followersCount = Number(db.prepare("SELECT COUNT(*) AS count FROM user_follows WHERE followee_id = ?").get(targetUser.id)?.count || 0);
    const followingCount = Number(db.prepare("SELECT COUNT(*) AS count FROM user_follows WHERE follower_id = ?").get(targetUser.id)?.count || 0);
    const partnersCount = Number(db.prepare(`
      SELECT COUNT(*) AS count
      FROM user_follows a
      JOIN user_follows b ON a.followee_id = b.follower_id AND b.followee_id = a.follower_id
      WHERE a.follower_id = ?
    `).get(targetUser.id)?.count || 0);
    const targetInviteCode = ensureUserInviteCode(targetUser.id);
    const titles = [...getNamecardTitles(Math.max(currentStreak, maxStreak)),...achievements.owned(db,targetUser.id)];
    const layout = normalizeNamecardLayout(targetUser.namecard_layout, titles);
    const tileKeys = layout.tiles.flatMap(tile => tile ? [tile.key] : []);
    const ownedPets = isSelf || tileKeys.includes("pets") ? handbook.ownedNamecardPets(db, targetUser.id) : [];
    const selectedPets = layout.petIds.map(id => ownedPets.find(p => p.id === id)).filter(Boolean);
    layout.petIds = selectedPets.map(p => p.id);
    const editablePosts = isSelf ? getNamecardPosts(targetUser.id) : null;
    if (editablePosts) {
      const publicPostIds = new Set(editablePosts.map(post => post.id));
      layout.postIds = layout.postIds.filter(id => publicPostIds.has(id));
    }
    const pinnedPosts = tileKeys.includes("pinned-posts") && layout.postIds.length
      ? (editablePosts ? editablePosts.filter(post => layout.postIds.includes(post.id)) : getNamecardPosts(targetUser.id, layout.postIds))
      : [];
    const reading = tileKeys.includes("reading") && layout.reading.title ? layout.reading : null;
    const selectedTitle = titles.find(title => title.id === layout.title);
    const displayTitle = layout.title === "auto" ? streakTitle : layout.title === "none" ? "" : selectedTitle.label;
    const displayTitleTier = layout.title === "auto" ? streakTier : selectedTitle.tier ?? null;
    const communityRanks = getNamecardCommunityRanks(targetUser.id, isSelf ? NAMECARD_COMMUNITY_METRICS : tileKeys);
    const extraMetrics = getNamecardExtraMetrics(targetUser.id, limitedItems, isSelf ? [...NAMECARD_METRICS] : tileKeys);
    const showcase = { badge: selectedTitle?.level ? selectedTitle : null, displayTitle, displayTitleTier, tiles: layout.tiles, communityRanks, extraMetrics, pinnedPosts, reading };
    if (isSelf || tileKeys.some(key=>key.startsWith("game-"))) {
      const records = {};
      for (const r of db.prepare("SELECT game_key, MIN(solve_seconds) seconds, COUNT(*) wins FROM user_brain_game_runs WHERE user_id=? AND is_daily=1 GROUP BY game_key").all(targetUser.id)) {
        if (isSelf || tileKeys.includes("game-"+r.game_key)) records[r.game_key]={seconds:r.seconds,wins:r.wins};
      }
      for (const r of db.prepare("SELECT game_key, size, score FROM user_arcade_records WHERE user_id=? ORDER BY score DESC, size DESC").all(targetUser.id)) {
        if (isSelf || tileKeys.includes("game-"+r.game_key)) records[r.game_key] ??= {size:r.size,score:r.score};
      }
      showcase.gameRecords=records;
    }
    if (tileKeys.includes("pets")) showcase.pets = selectedPets;
    if (tileKeys.includes("calendar") || isSelf) {
      const { year, month, days } = handbook.getMonthlyEnergyCalendar(db, targetUser.id);
      const calendar = { year, month, levels: days.map(day => day.level) };
      if (tileKeys.includes("calendar")) showcase.calendar = calendar;
      if (isSelf) showcase.editor = { layout, titles, posts: editablePosts, calendar, ownedPets };
    }

    return json(response, 200, {
      showcase,
      user: {
        level: progress.enabled ? progress.totals(db,targetUser.id).level : undefined,
        graduated: progress.enabled ? progress.has(db,targetUser.id,"graduate") : undefined,
        id: targetUser.id,
        userCode: String(targetUser.id).padStart(5, '0'),
        inviteCode: targetInviteCode,
        displayName: targetUser.display_name,
        avatar: targetUser.avatar || getAvatarEmoji(targetUser.display_name),
        role: targetUser.role,
        bio: targetUser.bio || "Hỏi, trao đổi, cùng tiến bộ 🌱\nTìm hiểu sâu hơn, mỗi ngày một chút.",
        coverImage: targetUser.cover_image || "default",
        namecardFrame: (targetUser.namecard_frame && targetUser.namecard_frame !== "default") ? targetUser.namecard_frame : "none",
        avatarFrame: (targetUser.avatar_frame && targetUser.avatar_frame !== "default") ? targetUser.avatar_frame : "default",
        namecardTheme: targetUser.namecard_theme || "default",
        isSelf,
        canUploadCustomCover,
        limitedItems,
        likesCount,
        hasLiked,
        isFollowing,
        followsViewer,
        isPartner,
        notifyPosts,
        followersCount,
        followingCount,
        partnersCount,
        ...(isPrivileged ? {
          studentId: targetUser.student_id || null,
          realName: targetUser.real_name || null,
          className: targetUser.class_name || null,
          email: targetUser.email || null,
          isPrivilegedViewer: true,
        } : {})
      },
      streakCard: {
        streak: currentStreak,
        streakTier,
        streakTitle,
        maxShields: streakInfo.maxShields || 3,
        shields: streakInfo.shields || 0,
        autoShieldUsed: Boolean(streakInfo.autoShieldUsed),
        weekDays
      },
      forum: {
        contributionPoints: contribRow?.total || 0,
        postsAndResponsesCount: postsCount + responsesCount,
        maxStreak,
        currentStreak,
        activeDaysCount
      },
      study: {
        studyDaysCount: studyDays,
        totalStudyMinutes
      },
      arena: {
        weeksParticipated,
        bestWeekScore,
        lastWeekScore,
        bestRank,
        perfectCount,
        fastestSeconds
      }
    });
  }

  if (method === "PATCH" && pathName === "/api/me/profile") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const body = await readJSON(request);
    const {
      coverThumbnail,
      email,
      studentId,
      realName,
      className,
      displayName,
      bio,
      avatar,
      coverImage,
      namecardFrame,
      avatarFrame,
      namecardTheme,
      namecardLayout,
    } = body;

    const currentUser = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    if (!currentUser) return error(response, 404, "Không tìm thấy người dùng.");

    let newEmail = currentUser.email;
    let emailChanged = currentUser.email_changed || 0;
    if (typeof email === "string" && email.trim() && email.trim().toLowerCase() !== currentUser.email.toLowerCase()) {
      if (currentUser.email_changed) {
        return error(response, 400, "Bạn đã sử dụng lượt đổi email duy nhất của tài khoản.");
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
        return error(response, 400, "Định dạng email không hợp lệ.");
      }
      if (currentUser.role === "student" && !isVLUEmail({ email: normalizedEmail, role: currentUser.role })) {
        return error(response, 400, "Tài khoản sinh viên chỉ có thể đổi sang email Văn Lang (@vanlanguni.vn hoặc @vlu.edu.vn).");
      }
      const existing = db.prepare("SELECT id FROM users WHERE email=? AND id!=?").get(normalizedEmail, user.id);
      if (existing) {
        return error(response, 409, "Email này đã được sử dụng bởi một tài khoản khác.");
      }
      newEmail = normalizedEmail;
      emailChanged = 1;
    }

    const streakInfo = calculateUserStreak(user.id);
    const maxStreak = getUserMaxStreak(user.id);
    const unlockedStreak = Math.max(streakInfo.streak || 0, maxStreak);
    const isPrivileged = currentUser.role === "admin" || currentUser.role === "ta";
    let savedNamecardLayout = currentUser.namecard_layout;
    if (namecardLayout !== undefined) {
      if (!namecardLayout || typeof namecardLayout !== "object" || Array.isArray(namecardLayout)) {
        return error(response, 400, "Bố cục thẻ tên không hợp lệ.");
      }
      const titles = [...getNamecardTitles(unlockedStreak),...achievements.owned(db,user.id)];
      if (!titles.some(title => title.id === namecardLayout.title)) {
        return error(response, 400, "Danh hiệu này chưa được mở khoá.");
      }
      const layout = normalizeNamecardLayout(namecardLayout, titles);
      if (namecardLayout.tiles !== undefined &&
          (!Array.isArray(namecardLayout.tiles) || namecardLayout.tiles.length !== NamecardGrid.size ||
            namecardLayout.tiles.filter(Boolean).length !== layout.tiles.filter(Boolean).length)) {
        return error(response, 400, "Các ô trên Namecard bị trùng, chồng lên nhau hoặc vượt khỏi hàng.");
      }
      if (namecardLayout.petIds !== undefined &&
          (!Array.isArray(namecardLayout.petIds) || namecardLayout.petIds.length !== layout.petIds.length)) {
        return error(response, 400, "Chỉ chọn tối đa 3 phiên bản thú cưng khác nhau.");
      }
      if (layout.tiles.some(tile => tile?.key === "pets") && !layout.petIds.length) {
        return error(response, 400, "Chọn ít nhất một thú cưng để trưng bày.");
      }
      if (layout.petIds.length) {
        const owned = new Set(handbook.ownedNamecardPets(db,user.id).map(p => p.id));
        if (layout.petIds.some(id => !owned.has(id))) return error(response, 403, "Bạn chưa sở hữu thú cưng này.");
      }
      if (layout.postIds.length && getNamecardPosts(user.id, layout.postIds).length !== layout.postIds.length) {
        return error(response, 400, "Chỉ có thể ghim bài viết công khai có tên tác giả của bạn.");
      }
      if (layout.tiles.some(tile => tile?.key === "reading") && !layout.reading.title) {
        return error(response, 400, "Hãy nhập tên tài liệu muốn giới thiệu.");
      }
      savedNamecardLayout = JSON.stringify(layout);
    }

    const COVER_DAYS_MAP = new Map([
      ["default", 0],
      ["khu_rung_tri_thuc", 3],
      ["mua_anh_dao_no", 7],
      ["vuong_quoc_mua_dong", 14],
      ["tinh_tu_sao_troi", 30],
      ["ky_nguyen_hoang_kim", 50],
      ["thung_lung_suong_thu", 100],
      ["thien_ha_huyen_ao", 200],
      ["pha_le_hoang_gia", 365],
    ]);

    checkAndGrantLimitedItems(user.id);
    const userLimited = getUserLimitedItemsStatus(user.id);

    let newCoverImage = currentUser.cover_image || "default";
    let animatedCover;
    let storedCover;
    let customCoverLastChanged = Number(currentUser.custom_cover_last_changed || 0);
    let customCoverCooldownDays = Number(currentUser.custom_cover_cooldown_days || 0);
    if (typeof coverImage === "string") {
      const trimmedCover = coverImage.trim();
      if (trimmedCover === "khoi_nguyen") return error(response,400,"Ảnh bìa không hợp lệ.");
      const isAnimatedUpload = /^data:(?:image\/gif(?:;|,)|video\/)/i.test(trimmedCover);
      if (trimmedCover.startsWith("/api/namecard-cover/")) {
        if (trimmedCover !== currentUser.cover_image) {
          return error(response, 400, "Vui lòng tải tệp mới để đổi bìa động.");
        }
      } else if (isAnimatedUpload || trimmedCover.startsWith("data:image/")) {
        const canUpload = userLimited.canUploadCustomCover || isPrivileged;
        if (!canUpload) {
          return error(response, 403, progress.enabled ? "Tải ảnh bìa cá nhân mở ở cấp 30." : "Bạn cần đạt mốc chuỗi hoạt động 50 ngày để mở khóa tải ảnh bìa riêng.");
        }
        if (trimmedCover !== (currentUser.cover_image || "default") && !isPrivileged) {
          const currentStreak = Number(streakInfo?.streak || 0);
          const cooldownDays = currentStreak >= 50 ? getCustomUploadCooldownDays(currentStreak) : 28;
          const cooldownAtLastChange = customCoverLastChanged ? (customCoverCooldownDays || cooldownDays) : 0;
          const remainingMs = customCoverLastChanged ? Math.max(0, cooldownAtLastChange * 86400000 - (Date.now() - customCoverLastChanged)) : 0;
          if (remainingMs > 0) return error(response, 429, `Bạn đã đạt chuỗi ${unlockedStreak} ngày: chỉ đổi ảnh bìa tải lên mỗi ${cooldownAtLastChange} ngày. Còn ${Math.ceil(remainingMs / 86400000)} ngày nữa.`);
          customCoverLastChanged = Date.now();
          customCoverCooldownDays = cooldownDays;
        }
        if (isAnimatedUpload && trimmedCover !== currentUser.cover_image) {
          animatedCover = decodeAnimatedNamecardCover(trimmedCover);
          if (!animatedCover) {
            return error(response, 400, "Bìa động cần là GIF hoặc MP4 hợp lệ, tối đa 150 KB và 960 px mỗi cạnh. Video tối đa 5 giây.");
          }
          const hash = uploadStorage
            ? sha(crypto.randomBytes(32))
            : sha(animatedCover.bytes);
          newCoverImage = `/api/namecard-cover/${user.id}/${hash}.${animatedCover.extension}`;
          if (uploadStorage) storedCover = animatedCover.bytes;
        } else if (trimmedCover.length > 250000) {
          return error(response, 400, "Dung lượng ảnh bìa quá lớn (tối đa ~150KB). Vui lòng nén hoặc chọn ảnh nhỏ hơn.");
        } else if (trimmedCover !== currentUser.cover_image) {
          const coverGuard = checkProtectedCoverDataUrl(trimmedCover);
          if (coverGuard.blocked) {
            return error(response, 403, "Không thể tải lên ảnh bìa thuộc bộ sưu tập giới hạn hoặc mốc chuỗi của RE:SEARCH.");
          }
          if (uploadStorage) {
            const photo = decodeTreeImageDataUrl(trimmedCover, 187_500);
            if (!photo) return error(response, 400, "Ảnh bìa cần là PNG, JPG hoặc WebP hợp lệ.");
            newCoverImage = `/api/namecard-cover/${user.id}/${sha(crypto.randomBytes(32))}.${photo.ext}`;
            storedCover = photo.buf;
          } else {
            newCoverImage = trimmedCover;
          }
        } else {
          newCoverImage = trimmedCover;
        }
      } else if (handbook.studioSets.some(set => set.key === trimmedCover)) {
        if (!userLimited.studioSets.includes(trimmedCover + "_cover")) return error(response,403,"Bạn chưa mua vật phẩm này.");
        newCoverImage = trimmedCover;
      } else if (LIMITED_COVER_IDS.has(trimmedCover) || STREAK_COVER_IDS.has(trimmedCover)) {
        const coverStatus = userLimited.covers[trimmedCover];
        const isCoverUnlocked = isPrivileged || (coverStatus && coverStatus.isUnlocked);
        if (!isCoverUnlocked) {
          if (trimmedCover === "chinh_phuc_bau_troi") {
            return error(response, 403, "Ảnh bìa này là phần thưởng Đấu trường Arena mùa AS1 (2026).");
          }
          const perk = STREAK_PERK_ITEMS.find(p => p.coverId === trimmedCover);
          if (perk) {
            return error(response, 403, `Ảnh bìa này yêu cầu chuỗi hoạt động ${perk.minStreak}+ ngày (hoặc hạn dùng sau đứt chuỗi đã hết).`);
          }
          if (trimmedCover === "thao_nguyen_ky_bi" || trimmedCover === "luu_thuy_lap_lanh") {
            return error(response, 403, "Nhận qua sự kiện đổi thưởng giới hạn.");
          }
          return error(response, 403, "Ảnh bìa này nhận được qua hoạt động giới hạn và hiện đang bị khóa.");
        }
        newCoverImage = trimmedCover;
      } else if (/\/?covers\//i.test(trimmedCover) || /public\/assets\//i.test(trimmedCover)) {
        return error(response, 403, "Không thể sử dụng ảnh bìa thuộc bộ sưu tập giới hạn của RE:SEARCH.");
      } else if (trimmedCover === "default" || /^color:#[0-9a-f]{6}$/i.test(trimmedCover) || /^[a-z0-9_-]{1,64}$/i.test(trimmedCover)) {
        newCoverImage = trimmedCover;
      } else {
        return error(response, 400, "Ảnh bìa không hợp lệ.");
      }
    }

    let newAvatar = currentUser.avatar;
    let avatarChanged = currentUser.avatar_changed;
    let avatarLastChanged = currentUser.avatar_last_changed;
    if (typeof avatar === "string" && avatar.trim() && avatar.trim() !== currentUser.avatar) {
      const lastChangedTime = currentUser.avatar_last_changed ? Number(currentUser.avatar_last_changed) : 0;
      const now = Date.now();
      const cooldownMs = 7 * 24 * 60 * 60 * 1000;
      if (lastChangedTime && (now - lastChangedTime) < cooldownMs) {
        const waitDays = Math.ceil((cooldownMs - (now - lastChangedTime)) / (24 * 60 * 60 * 1000));
        return error(response, 400, `Bạn chỉ có thể đổi avatar 1 lần mỗi 7 ngày. Vui lòng thử lại sau ${waitDays} ngày.`);
      }
      newAvatar = avatar.trim().slice(0, 8);
      avatarChanged = 1;
      avatarLastChanged = now;
    }

    const newDisplayName = (typeof displayName === "string" && displayName.trim()) ? displayName.trim().slice(0, 80) : currentUser.display_name;
    const newBio = typeof bio === "string" ? bio.trim().slice(0, 200) : currentUser.bio;
    const allowedFrames = new Map([
      ["none", 0], ["default", 0],
      ["basic_ocean", 0], ["basic_emerald", 0], ["basic_sunset", 0],
      ["basic_aurora", 0], ["basic_royal", 0], ["basic_midnight", 0],
      ["basic_slate", 0], ["basic_deep_green", 0], ["basic_pure_black", 0],
      ["leaves", 3], ["sakura", 7], ["ice", 14], ["stars", 30], ["gold", 50],
      ["thung_lung_suong_thu", 100], ["thien_ha_huyen_ao", 200], ["pha_le_hoang_gia", 365],
    ]);
    const validateFrameChoice = (requested, label) => {
      if (LIMITED_FRAME_IDS.has(requested) || STREAK_FRAME_IDS.has(requested)) {
        const frameStatus = userLimited.frames[requested];
        const isFrameUnlocked = isPrivileged || (frameStatus && frameStatus.isUnlocked);
        if (!isFrameUnlocked) {
          if (requested === "chinh_phuc_bau_troi") {
            return `${label} này là phần thưởng Đấu trường Arena mùa AS1 (2026).`;
          }
          const perk = STREAK_PERK_ITEMS.find(p => p.frameId === requested);
          if (perk) {
            return `${label} này yêu cầu chuỗi hoạt động ${perk.minStreak}+ ngày (hoặc hạn dùng sau đứt chuỗi đã hết).`;
          }
          if (requested === "thao_nguyen_ky_bi" || requested === "luu_thuy_lap_lanh") {
            return "Nhận qua sự kiện đổi thưởng giới hạn.";
          }
          return `${label} này nhận được qua hoạt động giới hạn và hiện đang bị khóa.`;
        }
      } else {
        const frameRequirement = allowedFrames.get(requested);
        if (frameRequirement === undefined) return `${label} không hợp lệ.`;
      }
      return null;
    };
    const requestedFrame = typeof namecardFrame === "string" ? namecardFrame.trim() : (currentUser.namecard_frame || "none");
    const frameErr = requestedFrame === "rose_member"
      ? (userLimited.frames.rose_member.isUnlocked ? null : "Khung Hồng ngọc chỉ dành cho hội viên còn hạn.")
      : validateFrameChoice(requestedFrame, "Khung Namecard");
    if (frameErr) {
      return error(response, frameErr.endsWith("không hợp lệ.") ? 400 : 403, frameErr);
    }
    const requestedAvatarFrame = typeof avatarFrame === "string" ? avatarFrame.trim() : (currentUser.avatar_frame || "default");
    let avatarFrameErr = null;
    if (handbook.studioSets.some(set => set.key === requestedAvatarFrame)) {
      if (!userLimited.studioSets.includes(requestedAvatarFrame + "_ring")) avatarFrameErr = "Bạn chưa mua vật phẩm này.";
    } else if (requestedAvatarFrame === "avatar_luu_thuy") {
      if (!userLimited.frames.avatar_luu_thuy?.isUnlocked) avatarFrameErr = "Bạn chưa đổi viền avatar Lưu thuỷ lấp lánh.";
    } else if (!["none","default"].includes(requestedAvatarFrame) &&
               !(requestedAvatarFrame.startsWith("basic_") && allowedFrames.has(requestedAvatarFrame))) {
      avatarFrameErr = "Viền avatar không hợp lệ.";
    }
    if (avatarFrameErr) {
      return error(response, avatarFrameErr.endsWith("không hợp lệ.") ? 400 : 403, avatarFrameErr);
    }
    const newFrame = requestedFrame;
    const newAvatarFrame = requestedAvatarFrame;
    const newTheme = typeof namecardTheme === "string" ? namecardTheme.trim() : (currentUser.namecard_theme || "default");
    let newStudentId = currentUser.student_id;
    if (typeof studentId === "string") {
      const trimmedStudentId = studentId.trim().slice(0, 30);
      if (trimmedStudentId) {
        const existingStudent = db.prepare(
          "SELECT id FROM users WHERE LOWER(TRIM(student_id)) = LOWER(?) AND id != ?"
        ).get(trimmedStudentId, user.id);

        if (existingStudent) {
          return error(response, 400, "Mã số sinh viên đã có người sử dụng");
        }
        newStudentId = trimmedStudentId;
      } else {
        newStudentId = null;
      }
    }
    const newRealName = typeof realName === "string" ? realName.trim().slice(0, 80) : currentUser.real_name;
    let newClassName = typeof className === "string" ? className.trim().slice(0, 50) : currentUser.class_name;

    let newRole = currentUser.role;
    if (currentUser.role !== "admin" && currentUser.role !== "ta" && currentUser.role !== "lecturer") {
      newRole = isVanLangDomain(newEmail) ? "student" : "member";
    }

    let savingCover = false;
    let appliedCover = false;
    const uploadedCoverPaths = [];
    try {
      if (storedCover) {
        uploadedCoverPaths.push(newCoverImage);
        await uploadStorage.write(newCoverImage, storedCover);
        const thumbnail = typeof coverThumbnail === "string" && coverThumbnail.length < 50_000
          ? decodeTreeImageDataUrl(coverThumbnail, 37_500)
          : null;
        if (animatedCover && thumbnail?.ext === "webp") {
          const thumbnailPath = `${newCoverImage}/thumb`;
          uploadedCoverPaths.push(thumbnailPath);
          await uploadStorage.write(thumbnailPath, thumbnail.buf);
        }
        const latest = db.prepare("SELECT cover_image FROM users WHERE id=?").get(user.id);
        if (!latest || latest.cover_image !== currentUser.cover_image) {
          await discardStoredUploads(uploadedCoverPaths);
          return error(response, 409, "Ảnh bìa đã được cập nhật ở phiên khác. Vui lòng thử lại.");
        }
      }
      if (!storedCover && animatedCover && newCoverImage !== currentUser.cover_image) {
        db.exec("BEGIN");
        savingCover = true;
      }
      db.prepare(`
        UPDATE users 
        SET email=?, role=?, email_changed=?, student_id=?, real_name=?, class_name=?, display_name=?, bio=?, avatar=?, avatar_changed=?, avatar_last_changed=?, cover_image=?, custom_cover_last_changed=?, custom_cover_cooldown_days=?, namecard_frame=?, avatar_frame=?, namecard_theme=?, namecard_layout=?, updated_at=CURRENT_TIMESTAMP
        WHERE id=?
      `).run(
        newEmail,
        newRole,
        emailChanged,
        newStudentId || null,
        newRealName || null,
        newClassName || null,
        newDisplayName,
        newBio || null,
        newAvatar,
        avatarChanged,
        avatarLastChanged,
        newCoverImage,
        customCoverLastChanged,
        customCoverCooldownDays,
        newFrame,
        newAvatarFrame,
        newTheme,
        savedNamecardLayout,
        user.id,
      );
      if (savingCover) {
        db.prepare("INSERT INTO namecard_cover_media (user_id, url, bytes, thumbnail) VALUES (?, ?, ?, ?)")
          .run(user.id, newCoverImage, animatedCover.bytes, typeof coverThumbnail === "string" && /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(coverThumbnail) && coverThumbnail.length < 50000 ? Buffer.from(coverThumbnail.split(",")[1], "base64") : null);
        db.exec("COMMIT");
        savingCover = false;
      }
      appliedCover = true;
      if (newCoverImage !== currentUser.cover_image) await discardStoredCover(currentUser.cover_image);
      if ((newCoverImage !== (currentUser.cover_image || "default") || newFrame !== (currentUser.namecard_frame || "default")) && handbook?.recordSpecialQuestProgress) {
        try { handbook.recordSpecialQuestProgress(db, user.id, "profile", 1, `profile:${Date.now()}`); } catch (_) { }
      }
      recordUserActivity(user.id);
    } catch (e) {
      if (savingCover) db.exec("ROLLBACK");
      if (!appliedCover && uploadedCoverPaths.length) await discardStoredUploads(uploadedCoverPaths);
      if (e.message && (e.message.includes("UNIQUE") || e.message.includes("student_id"))) {
        return error(response, 400, "Mã số sinh viên đã có người sử dụng");
      }
      throw e;
    }

    const updatedUser = db.prepare("SELECT * FROM users WHERE id=?").get(user.id);
    return json(response, 200, { ok: true, user: publicUser(updatedUser) });
  }

  const likeNamecardMatch = pathName.match(/^\/api\/users\/(\d+)\/like-namecard$/);
  if (method === "POST" && likeNamecardMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;

    const targetUserId = Number(likeNamecardMatch[1]);
    const targetUser = db.prepare("SELECT id FROM users WHERE id = ?").get(targetUserId);
    if (!targetUser) return error(response, 404, "Không tìm thấy người dùng.");

    if (user.id === targetUserId) {
      return error(response, 400, "Không thể tự yêu thích thẻ tên của chính mình.");
    }

    const existing = db.prepare("SELECT id FROM namecard_likes WHERE from_user_id = ? AND to_user_id = ?").get(user.id, targetUserId);
    if (existing) {
      return error(response, 400, "Bạn đã yêu thích thẻ tên này rồi.");
    }

    try {
      db.prepare("INSERT INTO namecard_likes (from_user_id, to_user_id) VALUES (?, ?)").run(user.id, targetUserId);
    } catch (e) {
      return error(response, 400, "Không thể yêu thích thẻ tên.");
    }
    try { handbook.recordSpecialQuestProgress(db, user.id, "namecard_like", 1, String(targetUserId)); } catch (_) { }

    const likesRow = db.prepare("SELECT COUNT(*) AS count FROM namecard_likes WHERE to_user_id = ?").get(targetUserId);
    const likesCount = Number(likesRow?.count || 0);

    return json(response, 200, { ok: true, likesCount, hasLiked: true });
  }

  const namecardLikesListMatch = pathName.match(/^\/api\/users\/(\d+)\/namecard-likes$/);
  if (method === "GET" && namecardLikesListMatch) {
    const user = requireUser(request, response);
    if (!user) return;

    const targetUserId = Number(namecardLikesListMatch[1]);
    if (user.id !== targetUserId) {
      return error(response, 403, "Chỉ chủ sở hữu thẻ tên mới có quyền xem danh sách người yêu thích.");
    }

    const countRow = db.prepare("SELECT COUNT(*) AS count FROM namecard_likes WHERE to_user_id = ?").get(targetUserId);
    const totalCount = Number(countRow?.count || 0);

    const rows = db.prepare(`
      SELECT nl.id, nl.from_user_id, nl.created_at,
             u.display_name, u.avatar, u.role,
             (SELECT 1 FROM namecard_likes WHERE from_user_id = ? AND to_user_id = nl.from_user_id) AS has_liked_back
      FROM namecard_likes nl
      JOIN users u ON u.id = nl.from_user_id
      WHERE nl.to_user_id = ?
      ORDER BY nl.created_at DESC
      LIMIT 50
    `).all(user.id, targetUserId);

    const list = rows.map(r => ({
      id: r.id,
      fromUserId: r.from_user_id,
      displayName: r.display_name,
      avatar: r.avatar || getAvatarEmoji(r.display_name),
      role: r.role,
      streakTier: getAuthorStreakTier(r.from_user_id),
      createdAt: r.created_at.replace(' ', 'T') + 'Z',
      hasLikedBack: Boolean(r.has_liked_back)
    }));

    return json(response, 200, { likes: list, total: totalCount });
  }

  if (method === "POST" && pathName === "/api/me/change-password") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const { currentPassword, newPassword } = await readJSON(request);

    if (typeof currentPassword !== "string" || !currentPassword) {
      return error(response, 400, "Vui lòng nhập mật khẩu hiện tại.");
    }
    if (typeof newPassword !== "string" || newPassword.length < 12) {
      return error(
        response,
        400,
        "Mật khẩu mới phải có độ dài tối thiểu 12 ký tự.",
      );
    }

    const fullUser = db
      .prepare("SELECT * FROM users WHERE id=?")
      .get(user.id);
    if (!fullUser || !verifyPassword(currentPassword, fullUser.password_hash)) {
      return error(response, 400, "Mật khẩu hiện tại không chính xác.");
    }
    if (verifyPassword(newPassword, fullUser.password_hash)) {
      return error(
        response,
        400,
        "Mật khẩu mới không được trùng với mật khẩu hiện tại.",
      );
    }

    db.prepare(
      "UPDATE users SET password_hash=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(hashPassword(newPassword), user.id);

    const curToken = parseCookies(request).research_session;
    if (curToken) {
      db.prepare("DELETE FROM sessions WHERE user_id=? AND token_hash!=?").run(user.id, sha(curToken));
    } else {
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(user.id);
    }

    return json(response, 200, {
      ok: true,
      message: "Đổi mật khẩu thành công!",
    });
  }

  if (method === "GET" && pathName === "/api/community-topics") {
    const viewer = sessionFrom(request);
    const rows = db
      .prepare(
        isAdmin(viewer)
          ? `SELECT t.*, u.display_name FROM community_topics t LEFT JOIN users u ON u.id=t.created_by ORDER BY t.status DESC, t.created_at ASC`
          : `SELECT t.* FROM community_topics t WHERE t.status='approved' ORDER BY t.created_at ASC`
      )
      .all();
    return json(response, 200, {
      topics: rows.map(t => ({
        id: t.id,
        name: t.name,
        status: t.status,
        createdBy: t.display_name,
        createdAt: t.created_at.replace(" ", "T") + "Z",
      }))
    }, { ETag: "auto", "Cache-Control": "private, no-cache" });
  }
  if (method === "POST" && pathName === "/api/community-topics") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`commtopic:${user.id}`, 5, 60 * 60 * 1000))
      return error(response, 429, "Bạn đề xuất chủ đề cộng đồng quá nhiều, thử lại sau.");
    const { name } = await readJSON(request);
    try {
      const trimmed = typeof name === "string" ? name.trim() : "";
      if (trimmed.length < 3 || trimmed.length > 50) {
        return error(response, 400, "Tên chủ đề cộng đồng phải từ 3 đến 50 ký tự.");
      }
      if (trimmed.includes("&")) {
        return error(response, 400, "Mỗi chủ đề cộng đồng chỉ đại diện 1 khía cạnh, không ghép bằng dấu '&'.");
      }
      const existing = db.prepare("SELECT * FROM community_topics WHERE name COLLATE NOCASE = ?").get(trimmed);
      if (existing) {
        return error(response, 400, "Chủ đề cộng đồng này đã tồn tại.");
      }
      const isTaOrAdmin = isAdmin(user);
      db.prepare("INSERT INTO community_topics (name, status, created_by) VALUES (?, ?, ?)")
        .run(trimmed, isTaOrAdmin ? "approved" : "pending", user.id);
      return json(response, 200, { ok: true, status: isTaOrAdmin ? "approved" : "pending" });
    } catch (e) {
      return error(response, 500, "Lỗi khi thêm chủ đề cộng đồng: " + e.message);
    }
  }
  const adminCommTopicMatch = pathName.match(/^\/api\/admin\/community-topics\/(\d+)\/review$/);
  if (method === "POST" && adminCommTopicMatch) {
    const admin = requireAdmin(request, response);
    if (!admin || !requireCsrf(request, response, admin)) return;
    const id = Number(adminCommTopicMatch[1]);
    const { action } = await readJSON(request);
    const found = db.prepare("SELECT id FROM community_topics WHERE id=?").get(id);
    if (!found) return error(response, 404, "Không tìm thấy chủ đề cộng đồng.");
    if (action === "approve") {
      db.prepare("UPDATE community_topics SET status='approved' WHERE id=?").run(id);
    } else {
      db.prepare("DELETE FROM community_topics WHERE id=?").run(id);
    }
    return json(response, 200, { ok: true });
  }
  if (method === "GET" && pathName === "/api/topics") {
    const viewer = sessionFrom(request);
    const rows = db
      .prepare(
        isAdmin(viewer)
          ? `SELECT t.*, u.display_name FROM topics t LEFT JOIN users u ON u.id=t.created_by ORDER BY t.status DESC, t.created_at ASC`
          : `SELECT t.* FROM topics t WHERE t.status='approved' ORDER BY t.created_at ASC`
      )
      .all();
    return json(response, 200, {
      topics: rows.map(t => ({
        id: t.id,
        name: t.name,
        status: t.status,
        createdBy: t.display_name,
        createdAt: t.created_at.replace(' ', 'T') + 'Z',
      }))
    }, { ETag: "auto", "Cache-Control": "private, no-cache" });
  }
  if (method === "POST" && pathName === "/api/topics") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`topic:${user.id}`, 5, 60 * 60 * 1000))
      return error(response, 429, "Bạn đề xuất chủ đề quá nhiều, thử lại sau.");
    const { name } = await readJSON(request);
    try {
      if (typeof name !== "string" || name.trim().length < 3 || name.trim().length > 50) {
        return error(response, 400, "Tên chủ đề phải từ 3 đến 50 ký tự.");
      }
      const existing = db.prepare("SELECT * FROM topics WHERE name COLLATE NOCASE = ?").get(name.trim());
      if (existing) {
        return error(response, 400, "Chủ đề này đã tồn tại.");
      }
      const isTaOrAdmin = isAdmin(user);
      db.prepare("INSERT INTO topics (name, status, created_by) VALUES (?, ?, ?)")
        .run(name.trim(), isTaOrAdmin ? 'approved' : 'pending', user.id);

      return json(response, 200, { ok: true, status: isTaOrAdmin ? 'approved' : 'pending' });
    } catch (e) {
      return error(response, 500, "Lỗi khi thêm chủ đề: " + e.message);
    }
  }
  if (method === "GET" && pathName === "/api/site-reviews") {
    try {
      const viewer = sessionFrom(request);
      const rows = db
        .prepare(`
          SELECT r.*, u.display_name, u.email, u.role, u.avatar, u.real_name, u.class_name, u.namecard_frame, u.namecard_theme
          FROM site_reviews r
          JOIN users u ON u.id = r.user_id
          ORDER BY r.created_at DESC
        `)
        .all();

      const enrichedReviews = rows.map((r) => {
        const streakInfo = calculateUserStreak(r.user_id);
        let parsedTags = [];
        try {
          parsedTags = JSON.parse(r.tags || "[]");
        } catch (e) {
          parsedTags = [];
        }
        return {
          id: r.id,
          userId: r.user_id,
          rating: r.rating,
          content: r.content,
          tags: parsedTags,
          createdAt: (r.created_at || "").replace(" ", "T") + "Z",
          updatedAt: (r.updated_at || "").replace(" ", "T") + "Z",
          user: {
            id: r.user_id,
            displayName: r.display_name,
            initials: r.avatar || getAvatarEmoji(r.display_name),
            role: r.role,
            streak: streakInfo.streak || 0,
            streakTier: streakInfo.streakTier || 0,
            namecardFrame: r.namecard_frame || "none",
            className: r.class_name || "",
          },
        };
      });

      const totalCount = enrichedReviews.length;
      const sumRatings = enrichedReviews.reduce((sum, r) => sum + r.rating, 0);
      const avgRating = totalCount > 0 ? (sumRatings / totalCount).toFixed(1) : 0;

      const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      const tagCounts = {};
      enrichedReviews.forEach((r) => {
        if (distribution[r.rating] !== undefined) distribution[r.rating]++;
        r.tags.forEach((tag) => {
          tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        });
      });

      let myReview = null;
      if (viewer) {
        myReview = enrichedReviews.find((r) => r.userId === viewer.id) || null;
      }

      return json(response, 200, {
        ok: true,
        stats: {
          averageRating: Number(avgRating),
          totalReviews: totalCount,
          distribution,
          topTags: Object.entries(tagCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([tag, count]) => ({ tag, count })),
        },
        reviews: enrichedReviews,
        myReview,
      });
    } catch (e) {
      console.error("[Site Reviews GET Error]", e);
      return error(response, 500, "Không thể tải đánh giá website.");
    }
  }

  if (method === "POST" && pathName === "/api/site-reviews") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    try {
      const body = await readJSON(request);
      let rating = parseInt(body.rating, 10);
      if (isNaN(rating) || rating < 1 || rating > 5) {
        return error(response, 400, "Số sao đánh giá phải từ 1 đến 5 sao.");
      }

      const content = typeof body.content === "string" ? body.content.trim() : "";
      if (content.length < 6) {
        return error(response, 400, "Nội dung đánh giá cần có ít nhất 6 ký tự.");
      }
      if (content.length > 1000) {
        return error(response, 400, "Nội dung đánh giá không được vượt quá 1000 ký tự.");
      }

      let tags = [];
      if (Array.isArray(body.tags)) {
        tags = body.tags
          .filter((t) => typeof t === "string" && t.trim().length > 0)
          .map((t) => t.trim().slice(0, 50))
          .slice(0, 8);
      }
      const tagsJson = JSON.stringify(tags);

      const existing = db.prepare("SELECT id FROM site_reviews WHERE user_id = ?").get(user.id);

      db.prepare(`
        INSERT INTO site_reviews (user_id, rating, content, tags, created_at, updated_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
          rating = excluded.rating,
          content = excluded.content,
          tags = excluded.tags,
          updated_at = CURRENT_TIMESTAMP
      `).run(user.id, rating, content, tagsJson);

      const rewardKvKey = `site_review_rewarded_${user.id}`;
      const alreadyRewarded = Boolean(
        db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(rewardKvKey) ||
        db.prepare("SELECT 1 FROM contribution_events WHERE user_id = ? AND event_type = 'review_platform' LIMIT 1").get(user.id)
      );
      if (alreadyRewarded) {
        db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, CURRENT_TIMESTAMP)").run(rewardKvKey);
      } else if (!existing) {
        try {
          recordContribution(user.id, "review_platform", 10, "site_review", user.id, "Đóng góp đánh giá & phản hồi website");
          db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, CURRENT_TIMESTAMP)").run(rewardKvKey);
        } catch (e) { }
      }

      return json(response, 200, {
        ok: true,
        message: existing ? "Đã cập nhật đánh giá của bạn thành công!" : "Cảm ơn bạn đã gửi đánh giá quý báu cho nền tảng!",
        isNew: !existing,
      });
    } catch (e) {
      console.error("[Site Reviews POST Error]", e);
      return error(response, 500, "Không thể lưu đánh giá: " + e.message);
    }
  }

  if (method === "DELETE" && pathName.startsWith("/api/site-reviews/")) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const reviewId = parseInt(pathName.replace("/api/site-reviews/", ""), 10);
    if (!reviewId) return error(response, 400, "Mã đánh giá không hợp lệ.");

    const review = db.prepare("SELECT * FROM site_reviews WHERE id = ?").get(reviewId);
    if (!review) return error(response, 404, "Không tìm thấy đánh giá.");

    if (review.user_id !== user.id && user.role !== "admin") {
      return error(response, 403, "Bạn không có quyền xóa đánh giá này.");
    }

    db.prepare("DELETE FROM site_reviews WHERE id = ?").run(reviewId);
    return json(response, 200, { ok: true, message: "Đã xóa đánh giá thành công." });
  }

  const TREE_STREAK_TIER_REQUIREMENTS = [0, 3, 7, 14, 30, 50];

  const TREE_POLAROID_FRAMES = new Map([
    ["classic", { frameColor: "#FFFAF0", accentColor: "#F0E68C", gradientStops: null, minTier: 0 }],
    ["warm_gold", { frameColor: "#FEF3C7", accentColor: "#F59E0B", gradientStops: null, minTier: 0 }],
    ["blush", { frameColor: "#FFE4E6", accentColor: "#FB7185", gradientStops: null, minTier: 0 }],
    ["lavender", { frameColor: "#EDE9FE", accentColor: "#A78BFA", gradientStops: null, minTier: 0 }],
    ["mint", { frameColor: "#DCFCE7", accentColor: "#34D399", gradientStops: null, minTier: 0 }],
    ["grad_frost_sky", { frameColor: "#DBEAFE", accentColor: "#0284C7", gradientStops: ["#EFF6FF", "#BAE6FD", "#60A5FA"], minTier: 1 }],
    ["grad_champagne_gold", { frameColor: "#FEF08A", accentColor: "#D97706", gradientStops: ["#FFFBEB", "#FDE047", "#F59E0B"], minTier: 2 }],
    ["grad_aurora_borealis", { frameColor: "#A7F3D0", accentColor: "#7C3AED", gradientStops: ["#34D399", "#38BDF8", "#A855F7"], minTier: 3 }],
    ["grad_crimson_velvet", { frameColor: "#FECDD3", accentColor: "#BE123C", gradientStops: ["#FFE4E6", "#FB7185", "#9F1239"], minTier: 4 }],
    ["grad_mythic_prism", { frameColor: "#F5D0FE", accentColor: "#EC4899", gradientStops: ["#F43F5E", "#F59E0B", "#10B981", "#3B82F6", "#A855F7"], minTier: 5 }]
  ]);

  const TREE_CARD_TEMPLATES = new Map([
    ["card_sparkle", { label: "Lấp lánh", frameColor: "#FFFFFF", accentColor: "#D97706", maxChars: 340, minTier: 0 }],
    ["card_gift", { label: "Món quà Giáng sinh", frameColor: "#FFFFFF", accentColor: "#15803D", maxChars: 300, minTier: 0 }],
    ["card_ribbon", { label: "Nơ nhỏ nhắn", frameColor: "#FFFFFF", accentColor: "#B91C1C", maxChars: 210, minTier: 0 }],
    ["card_snowglobe", { label: "Quả cầu tuyết", frameColor: "#FFFFFF", accentColor: "#0284C7", maxChars: 300, minTier: 0 }],
    ["card_santa_letter", { label: "Thư gửi Ông già Noel", frameColor: "#FFFFFF", accentColor: "#DC2626", maxChars: 340, minTier: 0 }],
    ["card_reindeer", { label: "Tuần lộc", frameColor: "#FFFFFF", accentColor: "#15803D", maxChars: 340, minTier: 0 }]
  ]);

  const LEGACY_CARD_TEMPLATE_MAP = {
    card_lights: "card_sparkle",
    card_envelope: "card_gift",
    card_midnight_gold: "card_ribbon"
  };

  function normalizeCardTemplateKey(style) {
    if (TREE_CARD_TEMPLATES.has(style)) return style;
    return LEGACY_CARD_TEMPLATE_MAP[style] || "card_sparkle";
  }

  const TREE_CARD_FINISHES = new Map([
    ["pastel_white", { label: "Trắng tinh khôi", bgColor: "#FFFFFF", gradientStops: null, minTier: 0 }],
    ["pastel_green", { label: "Xanh lá pastel", bgColor: "#DCFCE7", gradientStops: null, minTier: 0 }],
    ["pastel_cream", { label: "Kem vani", bgColor: "#FEF9E7", gradientStops: null, minTier: 0 }],
    ["pastel_pink", { label: "Hồng phấn", bgColor: "#FFE4E6", gradientStops: null, minTier: 0 }],
    ["pastel_sky", { label: "Xanh băng", bgColor: "#E0F2FE", gradientStops: null, minTier: 0 }],
    ["pastel_lavender", { label: "Tím oải hương", bgColor: "#F3E8FF", gradientStops: null, minTier: 0 }],
    ["grad_frost_sky", { label: "Băng Lam", bgColor: "#E0F2FE", gradientStops: ["#E0F2FE", "#DBEAFE", "#F3E8FF"], minTier: 1 }],
    ["grad_champagne_gold", { label: "Ánh Kim", bgColor: "#FEF9C3", gradientStops: ["#FFFBEB", "#FEF3C7", "#FDE68A"], minTier: 2 }],
    ["grad_aurora_borealis", { label: "Cực Quang", bgColor: "#D1FAE5", gradientStops: ["#D1FAE5", "#CCFBF1", "#E0F2FE"], minTier: 3 }],
    ["grad_crimson_velvet", { label: "Hồng Ngọc", bgColor: "#FFE4E6", gradientStops: ["#FFE4E6", "#FECDD3", "#FEF3C7"], minTier: 4 }],
    ["grad_mythic_prism", { label: "Đa sắc", bgColor: "#F3E8FF", gradientStops: ["#F3E8FF", "#FFE4E6", "#DCFCE7"], minTier: 5 }]
  ]);

  function normalizeCardFinishKey(finish) {
    if (TREE_CARD_FINISHES.has(finish)) return finish;
    if (finish === "classic" || !finish) return "pastel_white";
    return "pastel_white";
  }

  function xmasTodayDateVN() {
    return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  }

  const TREE_GIFT_STYLES = new Map([
    ["gift_red", { frameColor: "#D32F2F", accentColor: "#FFD700", gradientStops: null, minTier: 0 }],
    ["gift_blue", { frameColor: "#1976D2", accentColor: "#FFD700", gradientStops: null, minTier: 0 }],
    ["gift_gold", { frameColor: "#D97706", accentColor: "#D32F2F", gradientStops: null, minTier: 0 }],
    ["gift_emerald", { frameColor: "#15803D", accentColor: "#FFFBEB", gradientStops: null, minTier: 0 }],
    ["gift_grad_glacier", { frameColor: "#2563EB", accentColor: "#E0F2FE", gradientStops: ["#0EA5E9", "#2563EB", "#93C5FD"], minTier: 1 }],
    ["gift_grad_sunset_gold", { frameColor: "#EA580C", accentColor: "#991B1B", gradientStops: ["#FDE047", "#F59E0B", "#EA580C"], minTier: 2 }],
    ["gift_grad_aurora", { frameColor: "#06B6D4", accentColor: "#FEF08A", gradientStops: ["#10B981", "#06B6D4", "#8B5CF6"], minTier: 3 }],
    ["gift_grad_royal_ruby", { frameColor: "#DC2626", accentColor: "#FDE68A", gradientStops: ["#9F1239", "#DC2626", "#F43F5E"], minTier: 4 }],
    ["gift_grad_prism", { frameColor: "#8B5CF6", accentColor: "#FFFFFF", gradientStops: ["#EC4899", "#8B5CF6", "#3B82F6", "#10B981", "#F59E0B"], minTier: 5 }]
  ]);

  const TREE_ACCESSORY_STYLES = new Map([
    ["bauble_ruby", { frameColor: "#DC2626", accentColor: "#FEE2E2", gradientStops: null, minTier: 0 }],
    ["bauble_gold", { frameColor: "#F59E0B", accentColor: "#FEF3C7", gradientStops: null, minTier: 0 }],
    ["bauble_sapphire", { frameColor: "#2563EB", accentColor: "#DBEAFE", gradientStops: null, minTier: 0 }],
    ["bauble_emerald", { frameColor: "#10B981", accentColor: "#D1FAE5", gradientStops: null, minTier: 0 }],
    ["fairy_garland", { frameColor: "#FFD54F", accentColor: "#38BDF8", gradientStops: null, minTier: 0 }],
    ["bauble_grad_ice", { frameColor: "#38BDF8", accentColor: "#1D4ED8", gradientStops: ["#E0F2FE", "#38BDF8", "#1D4ED8"], minTier: 1 }],
    ["star_grad_gold", { frameColor: "#FBBF24", accentColor: "#D97706", gradientStops: ["#FEF9C3", "#FBBF24", "#D97706"], minTier: 2 }],
    ["bauble_grad_aurora", { frameColor: "#34D399", accentColor: "#A855F7", gradientStops: ["#34D399", "#38BDF8", "#A855F7"], minTier: 3 }],
    ["ribbon_grad_velvet", { frameColor: "#E11D48", accentColor: "#FBBF24", gradientStops: ["#F43F5E", "#BE123C", "#FBBF24"], minTier: 4 }],
    ["prism_multi_garland", { frameColor: "#EC4899", accentColor: "#38BDF8", gradientStops: ["#F43F5E", "#F59E0B", "#10B981", "#38BDF8", "#C084FC"], minTier: 5 }]
  ]);

  const decorationsClosed = () => Date.now() >= Date.parse("2026-12-25T00:00:00+07:00");
  const CHRISTMAS_2026_REVEAL_AT = "2026-12-24T20:00:00+07:00";
  const CHRISTMAS_2026_REVEAL_MS = Date.parse(CHRISTMAS_2026_REVEAL_AT);
  const CHRISTMAS_LOCKED_NOTICE = "Chờ tới Giáng sinh để mở quà nhé!";

  const TREE_PHOTO_PRESETS = new Set([
    "preset:aurora",
    "preset:fireplace",
    "preset:snowman",
    "preset:starlight",
    "preset:cabin",
    "preset:study_night"
  ]);

  function resolveOrnamentGradientStops(slotKind, itemStyle, itemFinish) {
    if (slotKind === "polaroid") {
      return (TREE_POLAROID_FRAMES.get(itemStyle) || {}).gradientStops || null;
    }
    if (slotKind === "card") {
      const fin = TREE_CARD_FINISHES.get(normalizeCardFinishKey(itemFinish));
      return (fin && fin.gradientStops) || null;
    }
    if (slotKind === "gift") {
      return (TREE_GIFT_STYLES.get(itemStyle) || {}).gradientStops || null;
    }
    if (slotKind === "accessory") {
      return (TREE_ACCESSORY_STYLES.get(itemStyle) || {}).gradientStops || null;
    }
    return null;
  }

  function buildChristmasTreeLikesLeaderboard(viewer, preloadedRows = null, preloadedLikesCountMap = null) {
    const rows = preloadedRows || db.prepare(`
      SELECT o.id, o.user_id, u.display_name, u.avatar, u.role, u.cover_image, u.namecard_frame
      FROM christmas_tree_ornaments o
      JOIN users u ON u.id = o.user_id
    `).all();
    let likesCountMap = preloadedLikesCountMap;
    if (!likesCountMap) {
      likesCountMap = new Map();
      db.prepare("SELECT ornament_id, COUNT(*) AS cnt FROM christmas_tree_likes GROUP BY ornament_id").all().forEach((lr) => {
        likesCountMap.set(Number(lr.ornament_id), Number(lr.cnt || 0));
      });
    }
    const userLastLikedMap = new Map();
    db.prepare(`
      SELECT o.user_id AS userId, MAX(l.created_at) AS lastLikedAt
      FROM christmas_tree_likes l
      JOIN christmas_tree_ornaments o ON o.id = l.ornament_id
      GROUP BY o.user_id
    `).all().forEach((lr) => {
      userLastLikedMap.set(Number(lr.userId), lr.lastLikedAt || "");
    });

    const perUserMap = new Map();
    for (const r of rows) {
      const uid = Number(r.user_id);
      if (!uid || uid === 89) continue;
      let agg = perUserMap.get(uid);
      if (!agg) {
        agg = {
          userId: uid,
          displayName: r.display_name || "Thành viên",
          avatar: r.avatar || getAvatarEmoji(r.display_name || "R"),
          initials: r.avatar || getAvatarEmoji(r.display_name || "R"),
          role: r.role || "student",
          coverImage: r.cover_image || "default",
          namecardFrame: (r.namecard_frame && r.namecard_frame !== "default") ? r.namecard_frame : "none",
          likesCount: 0,
          ornamentCount: 0,
          lastLikedAt: userLastLikedMap.get(uid) || ""
        };
        perUserMap.set(uid, agg);
      }
      agg.ornamentCount += 1;
      agg.likesCount += (likesCountMap.get(Number(r.id)) || 0);
    }

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const sorted = Array.from(perUserMap.values())
      .filter((entry) => entry.likesCount > 0)
      .sort((a, b) => (
        b.likesCount - a.likesCount ||
        String(a.lastLikedAt).localeCompare(String(b.lastLikedAt)) ||
        a.userId - b.userId
      ));

    const ranked = sorted.map((entry, idx) => {
      const streakInfo = calculateUserStreak(entry.userId, todayDate);
      return {
        rank: idx + 1,
        userId: entry.userId,
        displayName: entry.displayName,
        avatar: entry.avatar,
        initials: entry.initials,
        role: entry.role,
        coverImage: entry.coverImage,
        namecardFrame: entry.namecardFrame,
        streakTier: Number(streakInfo?.streakTier || 0),
        likesCount: entry.likesCount,
        score: entry.likesCount,
        ornamentCount: entry.ornamentCount,
        isCurrentUser: Boolean(viewer && Number(viewer.id) === entry.userId)
      };
    });

    return {
      top10: ranked.slice(0, 10),
      totalRanked: ranked.length,
      currentUserEntry: viewer ? (ranked.find((e) => e.userId === Number(viewer.id)) || null) : null
    };
  }

  function buildChristmasTreePayload(viewer) {
    const rows = db.prepare(`
      SELECT o.*, u.display_name, u.avatar, u.role, u.cover_image, u.namecard_frame
      FROM christmas_tree_ornaments o
      JOIN users u ON u.id = o.user_id
      ORDER BY o.updated_at DESC, o.id DESC
    `).all();
    const likesCountMap = new Map();
    db.prepare("SELECT ornament_id, COUNT(*) AS cnt FROM christmas_tree_likes GROUP BY ornament_id").all().forEach((lr) => {
      likesCountMap.set(Number(lr.ornament_id), Number(lr.cnt || 0));
    });
    const viewerLikedSet = new Set();
    if (viewer && viewer.id) {
      db.prepare("SELECT ornament_id FROM christmas_tree_likes WHERE from_user_id = ?").all(viewer.id).forEach((lr) => {
        viewerLikedSet.add(Number(lr.ornament_id));
      });
    }

    const isAdmin = Boolean(viewer && viewer.role === "admin");
    const isRevealed = Date.now() >= CHRISTMAS_2026_REVEAL_MS;
    const viewerStreakInfo = viewer && viewer.id ? calculateUserStreak(viewer.id) : null;

    const items = rows.map((r) => {
      const slotKind = (r.slot_kind === "accessory" && String(r.item_style || "").startsWith("gift_"))
        ? "gift"
        : r.slot_kind;
      const isSelf = Boolean(viewer && r.user_id === viewer.id);
      const isAccessory = slotKind === "accessory";
      const isSealed = isAccessory ? false : Boolean(Number(r.is_sealed));
      const isMysteryLocked = !isAccessory && isSealed && !isRevealed;
      const normStyle = slotKind === "card" ? normalizeCardTemplateKey(r.item_style) : r.item_style;
      const normFinish = slotKind === "card" ? normalizeCardFinishKey(r.item_finish) : (r.item_finish || "");
      const gradientStops = resolveOrnamentGradientStops(slotKind, normStyle, normFinish);
      const cardFinishSpec = slotKind === "card" ? TREE_CARD_FINISHES.get(normFinish) : null;
      const resolvedFrameColor = (cardFinishSpec && cardFinishSpec.bgColor) ? cardFinishSpec.bgColor : (r.frame_color || "#FFFAF0");

      const item = {
        id: r.id,
        userId: r.user_id,
        authorName: r.display_name || "Thành viên",
        authorAvatar: r.avatar || getAvatarEmoji(r.display_name || "R"),
        authorRole: r.role || "student",
        slotKind,
        itemStyle: normStyle,
        itemFinish: normFinish,
        gradientStops,
        message: (isAccessory || isMysteryLocked) ? "" : (r.message || ""),
        photoData: (isAccessory || slotKind !== "polaroid" || isMysteryLocked) ? "" : (r.photo_data || ""),
        photoFullData: (isAccessory || slotKind !== "polaroid" || isMysteryLocked) ? "" : (r.photo_full_data || r.photo_data || ""),
        cardName: (slotKind === "card" && !isMysteryLocked) ? (r.card_name || r.display_name || "Thành viên") : "",
        frameColor: resolvedFrameColor,
        accentColor: r.accent_color || "#FFD700",
        posU: Number(r.pos_u),
        posAngle: Number(r.pos_angle),
        isSealed,
        isMysteryLocked,
        revealAt: CHRISTMAS_2026_REVEAL_AT,
        lockedNotice: isMysteryLocked ? CHRISTMAS_LOCKED_NOTICE : "",
        likesCount: likesCountMap.get(Number(r.id)) || 0,
        hasLiked: viewerLikedSet.has(Number(r.id)),
        createdAt: (r.created_at || "").replace(" ", "T") + "Z",
        updatedAt: (r.updated_at || "").replace(" ", "T") + "Z",
        isSelf,
        canDelete: Boolean(viewer && (isAdmin || (!decorationsClosed() && r.user_id === viewer.id)))
      };
      if (isSelf && isMysteryLocked) {
        item.ownerDraft = {
          message: r.message || "",
          photoData: r.photo_data || "",
          photoFullData: r.photo_full_data || r.photo_data || "",
          cardName: r.card_name || r.display_name || "",
          itemFinish: normFinish,
          isSealed: true
        };
      }
      return item;
    });
    const uniqueUsers = new Set(items.map((x) => x.userId));
    return {
      active: isChristmas2026Window(),
      decorationsClosed: decorationsClosed(),
      expiresAt: CHRISTMAS_2026_EXPIRES_AT,
      revealAt: CHRISTMAS_2026_REVEAL_AT,
      revealAtMs: CHRISTMAS_2026_REVEAL_MS,
      isMysteryRevealed: isRevealed,
      lockedNotice: CHRISTMAS_LOCKED_NOTICE,
      viewerAccess: viewerStreakInfo ? {
        streak: Number(viewerStreakInfo.streak || 0),
        streakTier: Number(viewerStreakInfo.streakTier || 0),
        canUploadPhoto: Number(viewerStreakInfo.streak || 0) >= 3
      } : null,
      stats: {
        totalItems: items.length,
        contributors: uniqueUsers.size,
        polaroids: items.filter((x) => x.slotKind === "polaroid").length,
        cards: items.filter((x) => x.slotKind === "card").length,
        gifts: items.filter((x) => x.slotKind === "gift").length,
        accessories: items.filter((x) => x.slotKind === "accessory").length
      },
      likesLeaderboard: buildChristmasTreeLikesLeaderboard(viewer, rows, likesCountMap),
      items
    };
  }

  function pickChristmasTreeSpot(slotKind, itemStyle, existingRows) {
    const isBaseGift = slotKind === "gift";
    const minU = isBaseGift ? 0.015 : (slotKind === "polaroid" ? 0.25 : (slotKind === "card" ? 0.23 : 0.20));
    const maxU = isBaseGift ? 0.115 : (slotKind === "polaroid" ? 0.78 : (slotKind === "card" ? 0.80 : 0.87));
    let bestU = minU + Math.random() * (maxU - minU);
    let bestAngle = Math.random() * Math.PI * 2;
    let bestScore = -1;
    for (let k = 0; k < 28; k++) {
      const candU = minU + Math.random() * (maxU - minU);
      const candA = Math.random() * Math.PI * 2;
      let minDist = 99;
      for (const r of existingRows) {
        const du = candU - Number(r.pos_u);
        let da = Math.abs(candA - Number(r.pos_angle));
        if (da > Math.PI) da = Math.PI * 2 - da;
        const d = Math.hypot(du * 1.8, da * 0.45);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        bestU = candU;
        bestAngle = candA;
      }
    }
    return { posU: Number(bestU.toFixed(4)), posAngle: Number(bestAngle.toFixed(4)) };
  }

  const TREE_PHOTO_DIR = path.join(DATABASE_DIR, "tree-photos");
  const TREE_PHOTO_URL_PREFIX = "/api/christmas-tree/photos/";

  function isValidTreeImageMagic(ext, buf) {
    if (!Buffer.isBuffer(buf) || buf.length < 16) return false;
    if (ext === "webp") {
      return buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
    }
    if (ext === "png") {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }

  function decodeTreeImageDataUrl(dataUrl, maxBytes) {
    const m = typeof dataUrl === "string" && dataUrl.match(/^data:image\/(webp|png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i);
    if (!m) return null;
    const rawMime = m[1].toLowerCase();
    const ext = rawMime === "webp" ? "webp" : (rawMime === "png" ? "png" : "jpg");
    const buf = Buffer.from(m[2], "base64");
    if (!buf.length || buf.length > maxBytes || !isValidTreeImageMagic(ext, buf)) {
      return null;
    }
    return { ext, buf };
  }

  async function writeTreePhotoFile(userId, suffix, ext, buf, pending) {
    const token = crypto.randomBytes(12).toString("hex");
    const filename = `u${Number(userId)}_${token}_${suffix}.${ext}`;
    const url = `${TREE_PHOTO_URL_PREFIX}${filename}`;
    if (uploadStorage) {
      pending.push(url);
      await uploadStorage.write(url, buf);
    } else {
      fs.mkdirSync(TREE_PHOTO_DIR, { recursive: true });
      fs.writeFileSync(path.join(TREE_PHOTO_DIR, filename), buf);
    }
    return url;
  }

  async function cleanupOrphanedTreePhotoUrls(urls) {
    if (!Array.isArray(urls)) return;
    const seen = new Set();
    for (const url of urls) {
      if (typeof url !== "string" || !url.startsWith(TREE_PHOTO_URL_PREFIX) || seen.has(url)) continue;
      seen.add(url);
      const basename = url.slice(TREE_PHOTO_URL_PREFIX.length);
      if (!/^[a-zA-Z0-9_-]+\.(webp|png|jpe?g)$/.test(basename)) continue;
      const inUse = db.prepare("SELECT 1 FROM christmas_tree_ornaments WHERE photo_data = ? OR photo_full_data = ? LIMIT 1").get(url, url);
      if (inUse) continue;
      if (uploadStorage) await discardStoredUploads([url]);
      try {
        const target = path.join(TREE_PHOTO_DIR, basename);
        if (fs.existsSync(target)) fs.unlinkSync(target);
      } catch { }
    }
  }

  const treePhotoServeMatch = TREE_PHOTO_PATH.exec(pathName);
  if (method === "GET" && treePhotoServeMatch) {
    const filename = treePhotoServeMatch[1];
    const filePath = path.join(TREE_PHOTO_DIR, filename);
    try {
      const referenced = uploadStorage && db.prepare("SELECT 1 FROM christmas_tree_ornaments WHERE photo_data = ? OR photo_full_data = ? LIMIT 1").get(pathName, pathName);
      const stored = referenced && await uploadStorage.read(pathName);
      const data = stored || (fs.existsSync(filePath) && fs.readFileSync(filePath));
      if (!data) return error(response, 404, "Không tìm thấy ảnh Polaroid.");
      response.writeHead(200, {
        "Content-Type": mediaInfo(pathName).contentType,
        "Content-Length": data.length,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff"
      });
      response.end(data);
    } catch {
      return error(response, 500, "Không thể đọc ảnh Polaroid.");
    }
    return;
  }

  if (method === "GET" && pathName === "/api/christmas-tree") {
    try {
      const viewer = sessionFrom(request);
      return json(response, 200, { ok: true, ...buildChristmasTreePayload(viewer) });
    } catch (e) {
      console.error("[Christmas Tree GET Error]", e);
      return error(response, 500, "Không thể tải cây thông cộng đồng.");
    }
  }

  if ((method === "PUT" || method === "POST") && pathName === "/api/christmas-tree") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!isChristmas2026Window() || decorationsClosed()) {
      return error(response, 403, "Sự kiện trang trí cây thông Giáng sinh 2026 đã kết thúc.");
    }

    const pendingPhotos = [];
    let savedPhotos = false;
    try {
      const body = await readJSON(request);
      if (decorationsClosed()) return error(response, 403, "Đã hết thời gian trang trí cây thông.");
      const VALID_SLOTS = new Set(["polaroid", "card", "gift", "accessory"]);
      const slotKind = VALID_SLOTS.has(body.slotKind) ? body.slotKind : "";
      if (!slotKind) {
        return error(response, 400, "Loại trang trí không hợp lệ.");
      }

      const userRows = db.prepare("SELECT * FROM christmas_tree_ornaments WHERE user_id = ?").all(user.id);
      const existing = userRows.find((r) => r.slot_kind === slotKind) || null;
      if (!existing && userRows.length >= 2) {
        return error(
          response,
          400,
          "Mỗi tài khoản chỉ được chọn treo tối đa 2 trong 4 loại (Polaroid, Thiệp, Hộp quà, Phụ kiện). Hãy gỡ bớt 1 món trước khi treo loại mới."
        );
      }

      const streakInfo = calculateUserStreak(user.id);
      const userStreak = Number(streakInfo.streak || 0);
      const userTier = Number(streakInfo.streakTier || 0);

      const rawStyle = typeof body.itemStyle === "string" ? body.itemStyle.trim() : "";
      const rawFinish = typeof body.itemFinish === "string" ? body.itemFinish.trim() : "pastel_white";
      const shufflePosition = Boolean(body.shufflePosition);
      const isRevealed = Date.now() >= CHRISTMAS_2026_REVEAL_MS;
      let isSealed = (!isRevealed && Boolean(body.isSealed)) ? 1 : 0;

      let frameColor = "#FFFAF0";
      let accentColor = "#FFD700";
      let itemFinish = "";
      let savedStyle = rawStyle;
      let message = "";
      let photoData = "";
      let photoFullData = "";
      let cardName = "";
      const cardYear = "";

      if (slotKind === "polaroid") {
        const styleSpec = TREE_POLAROID_FRAMES.get(rawStyle);
        if (!styleSpec) {
          return error(response, 400, "Kiểu khung Polaroid không hợp lệ.");
        }
        if (userTier < styleSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[styleSpec.minTier] || 3;
          return error(response, 403, `Kiểu khung gradient này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        frameColor = styleSpec.frameColor;
        accentColor = styleSpec.accentColor;
        message = typeof body.message === "string" ? body.message.trim().slice(0, 140) : "";

        const rawPhoto = typeof body.photoData === "string" ? body.photoData.trim() : "";
        const rawPhotoFull = typeof body.photoFullData === "string" ? body.photoFullData.trim() : "";
        if (rawPhoto) {
          if (TREE_PHOTO_PRESETS.has(rawPhoto)) {
            photoData = rawPhoto;
            photoFullData = "";
          } else if (
            existing &&
            existing.slot_kind === "polaroid" &&
            rawPhoto === existing.photo_data &&
            (rawPhoto.startsWith(TREE_PHOTO_URL_PREFIX) || rawPhoto.startsWith("data:image/"))
          ) {
            photoData = existing.photo_data;
            photoFullData = existing.photo_full_data || existing.photo_data;
          } else if (rawPhoto.startsWith("data:image/")) {
            if (userStreak < 3) {
              return error(response, 403, "Cần đạt chuỗi hoạt động từ 3 ngày trở lên để tải ảnh kỷ niệm từ máy lên Polaroid.");
            }
            const decodedThumb = decodeTreeImageDataUrl(rawPhoto, rawPhotoFull ? 48 * 1024 : 180 * 1024);
            if (!decodedThumb) {
              return error(response, 400, "Ảnh Polaroid thu gọn không hợp lệ hoặc vượt quá dung lượng cho phép.");
            }
            if (rawPhotoFull && rawPhotoFull.startsWith("data:image/")) {
              const decodedFull = decodeTreeImageDataUrl(rawPhotoFull, 180 * 1024);
              if (!decodedFull) {
                return error(response, 400, "Ảnh Polaroid độ phân giải cao không hợp lệ hoặc vượt quá ~180KB.");
              }
              photoData = await writeTreePhotoFile(user.id, "t", decodedThumb.ext, decodedThumb.buf, pendingPhotos);
              photoFullData = await writeTreePhotoFile(user.id, "hd", decodedFull.ext, decodedFull.buf, pendingPhotos);
            } else {
              const url = await writeTreePhotoFile(user.id, "hd", decodedThumb.ext, decodedThumb.buf, pendingPhotos);
              photoData = url;
              photoFullData = url;
            }
          } else {
            return error(response, 400, "Định dạng ảnh Polaroid không hợp lệ (chỉ hỗ trợ PNG, JPG, WEBP).");
          }
        }
        if (!photoData) {
          return error(response, 400, "Hãy chọn ảnh minh họa hoặc tải ảnh kỷ niệm cho khung Polaroid.");
        }
      } else if (slotKind === "card") {
        const normStyle = TREE_CARD_TEMPLATES.has(rawStyle) ? rawStyle : LEGACY_CARD_TEMPLATE_MAP[rawStyle];
        const tplSpec = normStyle ? TREE_CARD_TEMPLATES.get(normStyle) : null;
        if (!tplSpec) {
          return error(response, 400, "Mẫu thiệp Giáng sinh không hợp lệ.");
        }
        const normFinish = normalizeCardFinishKey(rawFinish || "pastel_white");
        const finishSpec = TREE_CARD_FINISHES.get(normFinish);
        if (!finishSpec) {
          return error(response, 400, "Màu nền thiệp không hợp lệ.");
        }
        if (userTier < finishSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[finishSpec.minTier] || 3;
          return error(response, 403, `Màu nền thiệp gradient này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        savedStyle = normStyle;
        itemFinish = normFinish;
        frameColor = finishSpec.bgColor || "#FFFFFF";
        accentColor = tplSpec.accentColor;
        cardName = (typeof body.cardName === "string" ? body.cardName.trim() : "").slice(0, 40) || (user.display_name || "Thành viên");
        const maxLen = tplSpec.maxChars || 300;
        message = typeof body.message === "string" ? body.message.trim().slice(0, maxLen) : "";
        if (message.length < 2) {
          return error(response, 400, "Hãy viết lời chúc trên tấm thiệp (ít nhất 2 ký tự).");
        }
      } else if (slotKind === "gift") {
        const giftSpec = TREE_GIFT_STYLES.get(rawStyle);
        if (!giftSpec) {
          return error(response, 400, "Kiểu hộp quà không hợp lệ.");
        }
        if (userTier < giftSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[giftSpec.minTier] || 3;
          return error(response, 403, `Kiểu hộp quà gradient này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        frameColor = giftSpec.frameColor;
        accentColor = giftSpec.accentColor;
        message = typeof body.message === "string" ? body.message.trim().slice(0, 200) : "";
      } else {
        const accSpec = TREE_ACCESSORY_STYLES.get(rawStyle);
        if (!accSpec) {
          return error(response, 400, "Loại phụ kiện không hợp lệ.");
        }
        if (userTier < accSpec.minTier) {
          const needDays = TREE_STREAK_TIER_REQUIREMENTS[accSpec.minTier] || 3;
          return error(response, 403, `Phụ kiện đặc biệt này yêu cầu chuỗi hoạt động từ ${needDays} ngày trở lên.`);
        }
        frameColor = accSpec.frameColor;
        accentColor = accSpec.accentColor;
        message = "";
        isSealed = 0;
      }

      const others = db.prepare("SELECT pos_u, pos_angle FROM christmas_tree_ornaments WHERE slot_kind = ? AND user_id != ?").all(slotKind, user.id);

      let spot;
      if (existing && !shufflePosition) {
        spot = { posU: existing.pos_u, posAngle: existing.pos_angle };
      } else {
        spot = pickChristmasTreeSpot(slotKind, rawStyle, others);
      }

      if (pendingPhotos.length) {
        const latest = db.prepare("SELECT id, photo_data, photo_full_data FROM christmas_tree_ornaments WHERE user_id=? AND slot_kind=?").get(user.id, slotKind);
        if (latest?.id !== existing?.id || latest?.photo_data !== existing?.photo_data || latest?.photo_full_data !== existing?.photo_full_data) {
          await discardStoredUploads(pendingPhotos);
          return error(response, 409, "Ảnh đã được cập nhật ở phiên khác. Vui lòng thử lại.");
        }
      }

      db.prepare(`
        INSERT INTO christmas_tree_ornaments (
          user_id, slot_kind, item_style, item_finish, message, photo_data, photo_full_data, card_name, card_year,
          frame_color, accent_color, pos_u, pos_angle, is_sealed, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id, slot_kind) DO UPDATE SET
          item_style = excluded.item_style,
          item_finish = excluded.item_finish,
          message = excluded.message,
          photo_data = excluded.photo_data,
          photo_full_data = excluded.photo_full_data,
          card_name = excluded.card_name,
          card_year = excluded.card_year,
          frame_color = excluded.frame_color,
          accent_color = excluded.accent_color,
          pos_u = excluded.pos_u,
          pos_angle = excluded.pos_angle,
          is_sealed = excluded.is_sealed,
          updated_at = CURRENT_TIMESTAMP
      `).run(
        user.id,
        slotKind,
        savedStyle,
        itemFinish,
        message,
        photoData,
        photoFullData,
        cardName,
        cardYear,
        frameColor,
        accentColor,
        spot.posU,
        spot.posAngle,
        isSealed
      );

      savedPhotos = true;
      const todayVNTree = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
      if (!existing && todayVNTree <= "2026-12-24") {
        const oneTime = db.prepare("INSERT OR IGNORE INTO special_quest_events(user_id,event_key,reference_key) VALUES(?,?,?)")
          .run(user.id, "special_event:christmas_tree_2026", "first-decoration");
        if (oneTime.changes) {
          db.prepare("INSERT OR IGNORE INTO user_chest_wallet(user_id,keys_count) VALUES(?,0)").run(user.id);
          db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+9,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").run(user.id);
        }
      }

      if (existing) {
        const replaced = [];
        if (existing.photo_data && existing.photo_data !== photoData) replaced.push(existing.photo_data);
        if (existing.photo_full_data && existing.photo_full_data !== photoFullData) replaced.push(existing.photo_full_data);
        await cleanupOrphanedTreePhotoUrls(replaced);
      }

      return json(response, 200, {
        ok: true,
        message: existing ? "Đã cập nhật đồ trang trí trên cây thông!" : "Đã treo lên cây thông Giáng sinh chung!",
        ...buildChristmasTreePayload(user)
      });
    } catch (e) {
      if (!savedPhotos && pendingPhotos.length) await discardStoredUploads(pendingPhotos);
      if (e && e.message === "PAYLOAD_TOO_LARGE") {
        return error(response, 413, "Dữ liệu tải lên quá lớn.");
      }
      console.error("[Christmas Tree PUT Error]", e);
      return error(response, 500, "Không thể lưu đồ trang trí lên cây thông.");
    }
  }

  const treeLikeMatch = pathName.match(/^\/api\/christmas-tree\/(\d+)\/like$/);
  if (method === "POST" && treeLikeMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!isChristmas2026Window()) {
      return error(response, 403, "Sự kiện trang trí cây thông Giáng sinh 2026 đã kết thúc.");
    }
    const itemId = Number(treeLikeMatch[1]);
    const target = db.prepare("SELECT id, user_id FROM christmas_tree_ornaments WHERE id = ?").get(itemId);
    if (!target) return error(response, 404, "Không tìm thấy món trang trí.");
    if (target.user_id === user.id) {
      return error(response, 400, "Không thể tự thả tim trang trí của chính mình.");
    }
    const alreadyLiked = db.prepare("SELECT id FROM christmas_tree_likes WHERE ornament_id = ? AND from_user_id = ?").get(itemId, user.id);
    if (alreadyLiked) {
      return error(response, 400, "Bạn đã thả tim món trang trí này rồi.");
    }
    const todayVN = xmasTodayDateVN();
    const todayRow = db.prepare("SELECT COUNT(*) AS cnt FROM christmas_tree_likes WHERE from_user_id = ? AND liked_date = ?").get(user.id, todayVN);
    if (Number(todayRow?.cnt || 0) >= 5) {
      return error(response, 429, "Hôm nay bạn đã thả tim hết lượt rồi, hẹn ngày mai tiếp tục nhé!");
    }
    try {
      db.prepare("INSERT INTO christmas_tree_likes (ornament_id, from_user_id, liked_date) VALUES (?, ?, ?)").run(itemId, user.id, todayVN);
    } catch (e) {
      return error(response, 400, "Không thể thả tim món trang trí.");
    }
    const cntRow = db.prepare("SELECT COUNT(*) AS cnt FROM christmas_tree_likes WHERE ornament_id = ?").get(itemId);
    return json(response, 200, {
      ok: true,
      id: itemId,
      likesCount: Number(cntRow?.cnt || 0),
      hasLiked: true,
      likesLeaderboard: buildChristmasTreeLikesLeaderboard(user)
    });
  }

  const treeLikesListMatch = pathName.match(/^\/api\/christmas-tree\/(\d+)\/likes$/);
  if (method === "GET" && treeLikesListMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    const itemId = Number(treeLikesListMatch[1]);
    const target = db.prepare("SELECT id, user_id FROM christmas_tree_ornaments WHERE id = ?").get(itemId);
    if (!target) return error(response, 404, "Không tìm thấy món trang trí.");
    if (target.user_id !== user.id && user.role !== "admin") {
      return error(response, 403, "Chỉ chủ nhân món trang trí mới có thể xem danh sách này.");
    }
    const likes = db.prepare(`
      SELECT u.id AS userId, u.display_name AS displayName, u.avatar, u.role, l.created_at AS createdAt
      FROM christmas_tree_likes l
      JOIN users u ON u.id = l.from_user_id
      WHERE l.ornament_id = ?
      ORDER BY l.id DESC
    `).all(itemId).map((row) => ({
      ...row,
      createdAt: (row.createdAt || "").replace(" ", "T") + "Z"
    }));
    return json(response, 200, { ok: true, id: itemId, total: likes.length, likes });
  }

  const treeDeleteMatch = pathName.match(/^\/api\/christmas-tree\/(\d+)$/);
  if (method === "DELETE" && treeDeleteMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (user.role !== "admin") return error(response, 403, "Sự kiện trang trí cây thông Giáng sinh 2026 đã kết thúc.");
    const itemId = Number(treeDeleteMatch[1]);
    if (!itemId) return error(response, 400, "Mã vật trang trí không hợp lệ.");

    const existing = db.prepare("SELECT * FROM christmas_tree_ornaments WHERE id = ?").get(itemId);
    if (!existing) return error(response, 404, "Không tìm thấy vật trang trí.");

    const isAdmin = user.role === "admin";
    if (existing.user_id !== user.id && !isAdmin) {
      return error(response, 403, "Chỉ chủ nhân món quà và admin mới có quyền gỡ món quà của cá nhân đó.");
    }

    db.prepare("DELETE FROM christmas_tree_ornaments WHERE id = ?").run(itemId);
    await cleanupOrphanedTreePhotoUrls([existing.photo_data, existing.photo_full_data]);
    return json(response, 200, {
      ok: true,
      message: "Đã gỡ khỏi cây thông Giáng sinh.",
      ...buildChristmasTreePayload(user)
    });
  }

  if (method === "GET" && pathName === "/api/documents") {
    const viewer = sessionFrom(request);
    const rows = db
      .prepare(
        `SELECT d.*, u.display_name, u.avatar, u.role,
                (SELECT 1 FROM saved_documents sd WHERE sd.document_id = d.id AND sd.user_id = ?) is_saved
         FROM documents d 
         JOIN users u ON u.id = d.submitted_by 
         WHERE d.status = 'approved' OR ? = 'admin' 
         ORDER BY d.created_at DESC`,
      )
      .all(viewer?.id || null, viewer?.role || "student");
    return json(response, 200, {
      documents: rows.map((d) => ({
        id: d.id,
        title: d.title,
        subtitle: d.subtitle || "",
        description: d.description,
        sourceUrl: d.source_url,
        category: d.category,
        format: d.format,
        status: d.status,
        submittedBy: d.display_name,
        submittedById: d.submitted_by,
        submittedByRole: d.role,
        submittedByAvatar: d.avatar || getAvatarEmoji(d.display_name),
        submittedByStreakTier: getAuthorStreakTier(d.submitted_by),
        createdAt: d.created_at.replace(' ', 'T') + 'Z',
        isSaved: Boolean(d.is_saved),
      })),
    }, { ETag: "auto", "Cache-Control": "private, no-cache" });
  }
  if (method === "POST" && pathName === "/api/documents") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`document:${user.id}`, 15, 60 * 60 * 1000))
      return error(response, 429, "Bạn đăng tài liệu quá nhiều, thử lại sau.");
    const { title, subtitle, description, sourceUrl, category, format } =
      await readJSON(request);
    try {
      const link = new URL(sourceUrl);
      if (!["https:", "http:"].includes(link.protocol)) throw new Error();
      const ALLOWED_DOC_FORMATS = [
        "PDF",
        "Word",
        "Slide",
        "Bảng tính",
        "Hình ảnh",
        "Video",
        "Audio",
        "Mã nguồn",
        "Tập dữ liệu",
        "Ebook",
        "Khác"
      ];
      let normalizedFormat = typeof format === "string" ? format.trim() : "Khác";
      const formatAliases = {
        "docx": "Word", "doc": "Word",
        "pptx": "Slide", "ppt": "Slide",
        "excel": "Bảng tính", "xlsx": "Bảng tính", "xls": "Bảng tính", "csv": "Bảng tính",
        "image": "Hình ảnh", "infographic": "Hình ảnh", "png": "Hình ảnh", "jpg": "Hình ảnh",
        "mp4": "Video",
        "mp3": "Audio", "podcast": "Audio",
        "notebook": "Mã nguồn", "code": "Mã nguồn", "python": "Mã nguồn", "r": "Mã nguồn",
        "dataset": "Tập dữ liệu", "spss": "Tập dữ liệu",
        "ebook": "Ebook", "epub": "Ebook"
      };
      if (formatAliases[normalizedFormat.toLowerCase()]) {
        normalizedFormat = formatAliases[normalizedFormat.toLowerCase()];
      }
      if (!ALLOWED_DOC_FORMATS.includes(normalizedFormat)) {
        normalizedFormat = "Khác";
      }

      if (
        typeof title !== "string" ||
        title.trim().length < 3 ||
        typeof description !== "string" ||
        description.trim().length < 3 ||
        !["course", "reference"].includes(category)
      )
        throw new Error();
      const cleanSubtitle = typeof subtitle === "string" ? subtitle.trim().slice(0, 200) : "";
      const result = db
        .prepare(
          "INSERT INTO documents(submitted_by,title,subtitle,description,source_url,category,format,status,reviewed_by) VALUES (?,?,?,?,?,?,?,?,?)",
        )
        .run(
          user.id,
          title.trim(),
          cleanSubtitle,
          description.trim(),
          link.href,
          category,
          normalizedFormat,
          isAdmin(user) ? "approved" : "pending",
          isAdmin(user) ? user.id : null,
        );
      if (category === "reference") {
        try { handbook.recordSpecialQuestProgress(db, user.id, "reference", 1, `document:${result.lastInsertRowid}`); } catch (_) { }
      }
      if (isAdmin(user)) {
        recordContribution(
          user.id,
          "document_approved",
          5,
          "document",
          result.lastInsertRowid,
        );
      }
      return json(response, 201, {
        id: Number(result.lastInsertRowid),
        status: isAdmin(user) ? "approved" : "pending",
      });
    } catch {
      return error(response, 400, "Thông tin tài liệu chưa hợp lệ.");
    }
  }
  const patchDocMatch = pathName.match(/^\/api\/documents\/(\d+)$/);
  if (method === "PATCH" && patchDocMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const docId = Number(patchDocMatch[1]);
    const doc = db.prepare("SELECT * FROM documents WHERE id=?").get(docId);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");

    if (doc.submitted_by !== user.id && user.role !== "admin") {
      return error(response, 403, "Chỉ tác giả hoặc Admin mới có quyền chỉnh sửa tài liệu này.");
    }

    if (!isAdmin(user)) {
      const createdAtTime = new Date(doc.created_at.replace(' ', 'T') + 'Z').getTime();
      if (Date.now() - createdAtTime > 30 * 60 * 1000) {
        return error(response, 403, "Đã hết thời hạn 30 phút để chỉnh sửa tài liệu.");
      }
    }

    const { title, subtitle, description, sourceUrl, category, format } = await readJSON(request);
    try {
      const link = new URL(sourceUrl);
      if (!["https:", "http:"].includes(link.protocol)) throw new Error();

      const ALLOWED_DOC_FORMATS = [
        "PDF",
        "Word",
        "Slide",
        "Bảng tính",
        "Hình ảnh",
        "Video",
        "Audio",
        "Mã nguồn",
        "Tập dữ liệu",
        "Ebook",
        "Khác"
      ];
      let normalizedFormat = typeof format === "string" ? format.trim() : "Khác";
      const formatAliases = {
        "docx": "Word", "doc": "Word",
        "pptx": "Slide", "ppt": "Slide",
        "excel": "Bảng tính", "xlsx": "Bảng tính", "xls": "Bảng tính", "csv": "Bảng tính",
        "image": "Hình ảnh", "infographic": "Hình ảnh", "png": "Hình ảnh", "jpg": "Hình ảnh",
        "mp4": "Video",
        "mp3": "Audio", "podcast": "Audio",
        "notebook": "Mã nguồn", "code": "Mã nguồn", "python": "Mã nguồn", "r": "Mã nguồn",
        "dataset": "Tập dữ liệu", "spss": "Tập dữ liệu",
        "ebook": "Ebook", "epub": "Ebook"
      };
      if (formatAliases[normalizedFormat.toLowerCase()]) {
        normalizedFormat = formatAliases[normalizedFormat.toLowerCase()];
      }
      if (!ALLOWED_DOC_FORMATS.includes(normalizedFormat)) {
        normalizedFormat = "Khác";
      }

      if (
        typeof title !== "string" ||
        title.trim().length < 3 ||
        typeof description !== "string" ||
        description.trim().length < 3 ||
        !["course", "reference"].includes(category)
      ) {
        return error(response, 400, "Thông tin tài liệu chưa hợp lệ.");
      }

      const cleanSubtitle = typeof subtitle === "string" ? subtitle.trim().slice(0, 200) : "";

      db.prepare(
        "UPDATE documents SET title=?, subtitle=?, description=?, source_url=?, category=?, format=?, updated_at=CURRENT_TIMESTAMP WHERE id=?"
      ).run(
        title.trim(),
        cleanSubtitle,
        description.trim(),
        link.href,
        category,
        normalizedFormat,
        docId
      );

      db.prepare(
        "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)"
      ).run(user.id, "document_edited", "document", docId, "Chỉnh sửa tài liệu");

      return json(response, 200, {
        success: true,
        document: {
          id: docId,
          title: title.trim(),
          subtitle: cleanSubtitle,
          description: description.trim(),
          sourceUrl: link.href,
          category,
          format: normalizedFormat
        }
      });
    } catch {
      return error(response, 400, "Thông tin tài liệu chưa hợp lệ.");
    }
  }
  const docReadMatch = pathName.match(/^\/api\/documents\/(\d+)\/read$/);
  if (method === "POST" && docReadMatch) {
    const docId = Number(docReadMatch[1]);
    const doc = db.prepare("SELECT id FROM documents WHERE id=? AND status='approved'").get(docId);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");
    const viewer = sessionFrom(request);
    if (viewer) {
      const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
      db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(viewer.id, todayVN);

      const hasWebActiveToday = db.prepare(`
        SELECT 1 FROM contribution_events 
        WHERE user_id = ? AND event_type = 'web_active' 
          AND date(datetime(created_at, '+7 hours')) = ?
        LIMIT 1
      `).get(viewer.id, todayVN);

      if (!hasWebActiveToday) {
        const hasReadToday = db.prepare(`
          SELECT 1 FROM contribution_events 
          WHERE user_id = ? AND event_type IN ('post_read', 'document_read') 
            AND date(datetime(created_at, '+7 hours')) = ?
          LIMIT 1
        `).get(viewer.id, todayVN);

        if (!hasReadToday) {
          db.prepare(
            "INSERT INTO contribution_events(user_id,event_type,points,reference_type,reference_id,reason) VALUES (?,?,?,?,?,?)"
          ).run(viewer.id, "document_read", 0, "document", docId, "Xem tài liệu giữ chuỗi");
        }
      }
    }
    return json(response, 200, { success: true });
  }

  const saveDocMatch = pathName.match(/^\/api\/documents\/(\d+)\/save$/);
  if (method === "POST" && saveDocMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const docId = Number(saveDocMatch[1]);
    const doc = db.prepare("SELECT id FROM documents WHERE id=?").get(docId);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");
    const existing = db.prepare("SELECT 1 FROM saved_documents WHERE user_id=? AND document_id=?").get(user.id, docId);
    if (existing) {
      db.prepare("DELETE FROM saved_documents WHERE user_id=? AND document_id=?").run(user.id, docId);
      return json(response, 200, { isSaved: false });
    } else {
      db.prepare("INSERT INTO saved_documents(user_id, document_id) VALUES (?,?)").run(user.id, docId);
      return json(response, 200, { isSaved: true });
    }
  }

  const savedDocsMatch = pathName.match(/^\/api\/users\/(\d+)\/saved-documents$/);
  if (method === "GET" && savedDocsMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    const targetUserId = Number(savedDocsMatch[1]);
    if (user.id !== targetUserId && !isAdmin(user)) return error(response, 403, "Không có quyền.");
    const rows = db.prepare(`
      SELECT d.*, u.display_name, 1 as is_saved
      FROM documents d
      JOIN users u ON u.id = d.submitted_by
      JOIN saved_documents sd ON sd.document_id = d.id
      WHERE sd.user_id = ? AND d.status = 'approved'
      ORDER BY sd.created_at DESC
    `).all(targetUserId);
    return json(response, 200, {
      documents: rows.map(d => ({
        id: d.id,
        title: d.title,
        subtitle: d.subtitle || "",
        description: d.description,
        sourceUrl: d.source_url,
        category: d.category,
        format: d.format,
        status: d.status,
        submittedBy: d.display_name,
        submittedByStreakTier: getAuthorStreakTier(d.submitted_by),
        createdAt: d.created_at.replace(' ', 'T') + 'Z',
        isSaved: true
      }))
    });
  }

  const docCommentsMatch = pathName.match(/^\/api\/documents\/(\d+)\/comments$/);
  if (method === "GET" && docCommentsMatch) {
    const docId = Number(docCommentsMatch[1]);
    const doc = db.prepare("SELECT id FROM documents WHERE id=?").get(docId);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");
    const viewer = sessionFrom(request);
    const comments = db
      .prepare(
        `SELECT c.*, u.display_name, u.avatar, u.role
         FROM document_comments c
         JOIN users u ON u.id = c.user_id
         WHERE c.document_id = ?
         ORDER BY c.created_at ASC`
      )
      .all(docId)
      .map((c) => ({
        id: c.id,
        documentId: c.document_id,
        content: c.content,
        createdAt: c.created_at.replace(' ', 'T') + 'Z',
        editedAt: c.edited_at ? c.edited_at.replace(' ', 'T') + 'Z' : null,
        isAuthor: viewer && viewer.id === c.user_id,
        author: c.is_anonymous && !isAdmin(viewer)
          ? {
            displayName: "Sinh viên ẩn danh",
            role: "student",
            initials: "?",
            streakTier: 0,
          }
          : {
            id: c.user_id,
            displayName: c.display_name,
            role: c.role,
            initials: c.avatar || getAvatarEmoji(c.display_name),
            streakTier: getAuthorStreakTier(c.user_id),
          },
        anonymous: Boolean(c.is_anonymous),
      }));
    return json(response, 200, { comments });
  }

  if (method === "POST" && docCommentsMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`doc_comment:${user.id}`, 25, 60 * 60 * 1000))
      return error(response, 429, "Bạn đã gửi quá nhiều thảo luận. Hãy thử lại sau.");

    const docId = Number(docCommentsMatch[1]);
    const doc = db.prepare("SELECT id, title FROM documents WHERE id=?").get(docId);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");

    const { content, isAnonymous } = await readJSON(request);
    if (typeof content !== "string" || content.trim().length === 0) {
      return error(response, 400, "Vui lòng nhập nội dung thảo luận.");
    }
    if (content.trim().length > 3000) {
      return error(response, 400, "Nội dung thảo luận không được vượt quá 3000 ký tự.");
    }

    const res = db
      .prepare(
        "INSERT INTO document_comments(document_id, user_id, content, is_anonymous) VALUES (?,?,?,?)"
      )
      .run(docId, user.id, content.trim(), isAnonymous ? 1 : 0);

    const todayVN = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(user.id, todayVN);

    recordContribution(
      user.id,
      "document_discussion",
      2,
      "document_comment",
      res.lastInsertRowid,
      `Bạn đã thảo luận về tài liệu "${doc.title.trim()}"`
    );

    try {
      const docOwner = db.prepare("SELECT submitted_by, title FROM documents WHERE id = ?").get(docId);
      if (docOwner && docOwner.submitted_by !== user.id) {
        const commenterName = isAnonymous ? "Thành viên ẩn danh" : user.display_name;
        createNotification(
          docOwner.submitted_by,
          "activity",
          "document",
          "Thảo luận mới về tài liệu",
          `${commenterName} đã thảo luận về tài liệu "${docOwner.title.substring(0, 45)}"`,
          `#doc/${docId}`,
          isAnonymous ? null : user.id
        );
      }
      const savedDocUsers = db.prepare("SELECT user_id FROM saved_documents WHERE document_id = ? AND user_id != ?").all(docId, user.id);
      for (const su of savedDocUsers) {
        if (su.user_id !== docOwner?.submitted_by) {
          createNotification(
            su.user_id,
            "activity",
            "saved",
            "Tài liệu đã lưu có thảo luận mới",
            `Tài liệu "${docOwner?.title.substring(0, 45)}" bạn đã lưu vừa có thảo luận mới`,
            `#doc/${docId}`,
            user.id
          );
        }
      }
    } catch (e) {
      console.error("[Notif Hook Doc Comment]", e.message);
    }

    const inserted = db
      .prepare(
        `SELECT c.*, u.display_name, u.avatar, u.role
         FROM document_comments c
         JOIN users u ON u.id = c.user_id
         WHERE c.id = ?`
      )
      .get(res.lastInsertRowid);

    return json(response, 201, {
      comment: {
        id: inserted.id,
        documentId: inserted.document_id,
        content: inserted.content,
        createdAt: inserted.created_at.replace(' ', 'T') + 'Z',
        editedAt: null,
        isAuthor: true,
        author: inserted.is_anonymous && !isAdmin(user)
          ? {
            displayName: "Sinh viên ẩn danh",
            role: "student",
            initials: "?",
            streakTier: 0,
          }
          : {
            id: inserted.user_id,
            displayName: inserted.display_name,
            role: inserted.role,
            initials: inserted.avatar || getAvatarEmoji(inserted.display_name),
            streakTier: getAuthorStreakTier(inserted.user_id),
          },
        anonymous: Boolean(inserted.is_anonymous),
      }
    });
  }

  const patchDocCommentMatch = pathName.match(/^\/api\/documents\/comments\/(\d+)$/);
  if (method === "PATCH" && patchDocCommentMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const commentId = Number(patchDocCommentMatch[1]);
    const comment = db.prepare("SELECT * FROM document_comments WHERE id=?").get(commentId);
    if (!comment) return error(response, 404, "Không tìm thấy thảo luận.");

    if (comment.user_id !== user.id) {
      return error(response, 403, "Chỉ tác giả mới được phép chỉnh sửa thảo luận.");
    }

    if (!isAdmin(user)) {
      const createdAtTime = new Date(comment.created_at.replace(' ', 'T') + 'Z').getTime();
      if (Date.now() - createdAtTime > 30 * 60 * 1000) {
        return error(response, 403, "Đã hết thời hạn 30 phút để chỉnh sửa thảo luận.");
      }
    }

    const { content } = await readJSON(request);
    if (typeof content !== "string" || content.trim().length === 0) {
      return error(response, 400, "Vui lòng nhập nội dung thảo luận.");
    }
    if (content.trim().length > 3000) {
      return error(response, 400, "Nội dung thảo luận không được vượt quá 3000 ký tự.");
    }

    db.prepare("UPDATE document_comments SET content=?, edited_at=CURRENT_TIMESTAMP WHERE id=?").run(
      content.trim(),
      commentId
    );

    return json(response, 200, { success: true });
  }

  const delDocCommentMatch = pathName.match(/^\/api\/documents\/comments\/(\d+)$/);
  if (method === "DELETE" && delDocCommentMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;

    const commentId = Number(delDocCommentMatch[1]);
    const comment = db.prepare("SELECT * FROM document_comments WHERE id=?").get(commentId);
    if (!comment) return error(response, 404, "Không tìm thấy thảo luận.");

    const isOwner = comment.user_id === user.id;
    const isPrivileged = user.role === "admin" || user.role === "lecturer" || user.role === "ta";
    if (!isOwner && !isPrivileged) {
      return error(response, 403, "Bạn không có quyền xoá thảo luận này.");
    }

    const doc = db.prepare("SELECT title FROM documents WHERE id=?").get(comment.document_id);

    const deductPts = resolveSymmetryPoints(
      comment.user_id,
      "document_comment",
      commentId,
      ["document_discussion"],
      2,
      false
    );
    recordContribution(
      comment.user_id,
      "document_comment_deleted",
      deductPts,
      "document_comment",
      commentId,
      `Thảo luận về tài liệu "${doc?.title ? doc.title.trim() : ''}" đã bị xóa`
    );

    db.prepare("DELETE FROM document_comments WHERE id=?").run(commentId);
    return json(response, 200, { success: true });
  }


  if (method === "GET" && pathName === "/api/study/rooms") {
    const nowMs = Date.now();
    cleanupEmptyMeetingRooms(nowMs);
    const activeRows = db.prepare(`
      SELECT room_id, user_id, is_running FROM study_sessions
      WHERE last_ping_ms > (? - 120000)
         OR (last_ping IS NOT NULL AND (strftime('%s', 'now') - strftime('%s', last_ping)) < 120)
    `).all(nowMs);

    const roomOccupancyMap = {};
    let privatePodsCount = 0;
    activeRows.forEach(r => {
      const rid = r.room_id || 'none';
      if (rid.startsWith('private_') || rid === 'commons' || rid === 'none' || !rid) {
        if (r.is_running === 1) {
          privatePodsCount++;
        }
      } else {
        roomOccupancyMap[rid] = (roomOccupancyMap[rid] || 0) + 1;
      }
    });

    const libraryRooms = LIBRARY_ROOMS.map(lr => {
      const liveClock = getLibraryRoomLiveClock(lr.id, nowMs);
      return {
        id: lr.id,
        name: lr.name,
        type: 'library',
        method: `${lr.focusMinutes}/${lr.breakMinutes}`,
        description: lr.description,
        objective: lr.objective,
        icon: lr.icon,
        maxSeats: lr.maxSeats,
        occupancy: roomOccupancyMap[lr.id] || 0,
        liveClock
      };
    });

    const meetingRows = db.prepare(`
      SELECT r.*, u.display_name as host_name
      FROM study_rooms r
      LEFT JOIN users u ON r.host_user_id = u.id
      WHERE r.type = 'meeting'
      ORDER BY r.created_at DESC
      LIMIT 30
    `).all();

    const meetingRooms = meetingRows.map(rm => {
      let tasks = [];
      try { tasks = JSON.parse(rm.shared_tasks_json || "[]"); } catch (e) { }
      let timerState = null;
      try { timerState = JSON.parse(rm.timer_state_json || "null"); } catch (e) { }
      return {
        id: rm.id,
        name: rm.name,
        type: 'meeting',
        hasPin: Boolean(rm.pin_code),
        hostId: rm.host_user_id,
        hostName: rm.host_name || "Chủ phòng",
        occupancy: roomOccupancyMap[rm.id] || 0,
        taskCount: tasks.length,
        tasksDoneCount: tasks.filter(t => t.done).length,
        timerState
      };
    });

    let totalCampusLearners = 0;
    activeRows.forEach(r => {
      const rid = r.room_id || 'none';
      const isLib = rid.startsWith('lib_');
      const meetRoom = rid.startsWith('meet_') ? meetingRooms.find(m => m.id === rid) : null;
      const isMeetRunning = Boolean(meetRoom && meetRoom.timerState && meetRoom.timerState.isRunning);
      if (r.is_running === 1 || isLib || isMeetRunning) {
        totalCampusLearners++;
      }
    });

    return json(response, 200, {
      libraryRooms,
      meetingRooms,
      privatePodsCount,
      totalCampusLearners
    });
  }

  if (method === "POST" && pathName === "/api/study/rooms/join") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = String(body.roomId || '').trim();
      const pinCode = String(body.pinCode || '').trim();
      const nowMs = Date.now();

      if (!roomId) {
        return error(response, 400, "Vui lòng chỉ định phòng học.");
      }

      if (roomId === 'private' || roomId.startsWith('private_')) {
        const podId = `private_${user.id}`;
        db.prepare(`
          INSERT INTO study_sessions (user_id, room_id, started_at_ms, last_ping_ms, started_at, last_ping)
          VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id) DO UPDATE SET
            room_id = excluded.room_id,
            last_ping_ms = excluded.last_ping_ms,
            last_ping = CURRENT_TIMESTAMP
        `).run(user.id, podId, nowMs, nowMs);

        return json(response, 200, {
          success: true,
          room: {
            id: podId,
            name: "Phòng học cá nhân",
            type: "private",
            icon: "lock",
            description: "Không gian học một mình hoàn toàn riêng tư",
            occupancy: 1,
            isHost: true
          }
        });
      }

      const libRoom = LIBRARY_ROOMS.find(lr => lr.id === roomId);
      if (libRoom) {
        db.prepare(`
          INSERT INTO study_sessions (user_id, room_id, started_at_ms, last_ping_ms, started_at, last_ping)
          VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT(user_id) DO UPDATE SET
            room_id = excluded.room_id,
            last_ping_ms = excluded.last_ping_ms,
            last_ping = CURRENT_TIMESTAMP
        `).run(user.id, libRoom.id, nowMs, nowMs);

        const liveClock = getLibraryRoomLiveClock(libRoom.id, nowMs);
        return json(response, 200, {
          success: true,
          room: {
            id: libRoom.id,
            name: libRoom.name,
            type: "library",
            method: `${libRoom.focusMinutes}/${libRoom.breakMinutes}`,
            description: libRoom.description,
            icon: libRoom.icon,
            maxSeats: libRoom.maxSeats,
            liveClock
          }
        });
      }

      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(roomId);
      if (!room) {
        return error(response, 404, "Không tìm thấy phòng học nhóm này. Vui lòng kiểm tra lại mã số 4 chữ số.");
      }

      if (room.pin_code) {
        const isHostOrAdmin = (user.id === room.host_user_id || user.role === 'admin');
        if (!isHostOrAdmin && pinCode !== room.pin_code) {
          return json(response, 200, {
            success: false,
            requiresPin: true,
            roomId: room.id,
            roomName: room.name,
            error: pinCode ? "Mật khẩu phòng học nhóm không chính xác (gồm 4 chữ số)." : "Phòng học nhóm yêu cầu mật khẩu 4 chữ số."
          });
        }
      }

      if (room.empty_since_ms) {
        try { db.prepare("UPDATE study_rooms SET empty_since_ms = NULL WHERE id = ?").run(room.id); } catch (e) { }
      }

      db.prepare(`
        INSERT INTO study_sessions (user_id, room_id, started_at_ms, last_ping_ms, started_at, last_ping)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
          room_id = excluded.room_id,
          last_ping_ms = excluded.last_ping_ms,
          last_ping = CURRENT_TIMESTAMP
      `).run(user.id, roomId, nowMs, nowMs);

      recordMeetingRoomQuestProgress(user.id, roomId, "join");

      let sharedTasks = [];
      try { sharedTasks = JSON.parse(room.shared_tasks_json || "[]"); } catch (e) { }
      let timerState = null;
      try { timerState = JSON.parse(room.timer_state_json || "null"); } catch (e) { }

      const hostUser = room.host_user_id ? db.prepare("SELECT display_name FROM users WHERE id = ?").get(room.host_user_id) : null;

      return json(response, 200, {
        success: true,
        room: {
          id: room.id,
          name: room.name,
          type: room.type,
          icon: room.icon || "users",
          hasPin: Boolean(room.pin_code),
          hostId: room.host_user_id,
          hostName: hostUser?.display_name || "Chủ phòng",
          isHost: (user.id === room.host_user_id),
          timerState,
          sharedTasks
        }
      });
    } catch (e) {
      console.error("join room error:", e);
      return error(response, 400, "Không thể tham gia không gian học.");
    }
  }

  if (method === "POST" && pathName === "/api/study/rooms/leave") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    db.prepare("UPDATE study_sessions SET room_id = 'commons', last_ping_ms = ?, last_ping = CURRENT_TIMESTAMP WHERE user_id = ?").run(Date.now(), user.id);
    return json(response, 200, { success: true, roomId: 'commons' });
  }

  if (method === "POST" && pathName === "/api/study/rooms/create") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const name = (body.name || '').trim().slice(0, 60);
      if (name.length < 2) {
        return error(response, 400, "Vui lòng nhập tên phòng học nhóm (từ 2 đến 60 ký tự).");
      }

      let pinCode = (body.pinCode || '').trim();
      if (pinCode && !/^\d{4}$/.test(pinCode)) {
        return error(response, 400, "Mật khẩu phòng (nếu có) phải gồm đúng 4 chữ số.");
      }
      if (!pinCode) pinCode = null;

      let newId = "";
      for (let attempt = 0; attempt < 100; attempt++) {
        const candidate = Math.floor(1000 + Math.random() * 9000).toString();
        const exists = db.prepare("SELECT id FROM study_rooms WHERE id = ?").get(candidate);
        if (!exists) {
          newId = candidate;
          break;
        }
      }
      if (!newId) newId = Math.floor(1000 + Math.random() * 9000).toString();

      const initialFocusMins = Number(body.focusMins) || 25;
      const initialTimer = {
        mode: "focus",
        timerPreset: String(body.timerPreset || "25_5").trim(),
        focusMins: initialFocusMins,
        shortBreakMins: Number(body.shortBreakMins) || 5,
        longBreakMins: Number(body.longBreakMins) || 15,
        longBreakInterval: Number(body.longBreakInterval) || 4,
        flowtimeRatio: String(body.flowtimeRatio || "1/4").trim(),
        durationMinutes: initialFocusMins,
        remainingSeconds: initialFocusMins * 60,
        isRunning: false,
        targetEndMs: 0,
        cycleIndex: 1,
        updatedAt: Date.now()
      };

      const nowMs = Date.now();
      const rawInitialTasks = Array.isArray(body.initialTasks) ? body.initialTasks : [];
      const userAvatar = user.avatar || (user.role === 'admin' ? '🛡️' : (user.role === 'ta' ? '🎓' : '👑'));
      const userName = user.display_name || user.name || "Chủ phòng";
      const initialTasks = rawInitialTasks.map((tText, idx) => ({
        id: `st_${nowMs}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
        text: String(tText).trim().slice(0, 120),
        status: "chuan_bi",
        tagId: "",
        done: false,
        by: null,
        lastEditedBy: {
          userId: user.id,
          name: userName,
          avatar: userAvatar,
          updatedAt: nowMs
        },
        createdAt: nowMs + idx
      })).filter(t => t.text.length > 0);

      db.prepare(`
        INSERT INTO study_rooms (id, name, type, description, icon, max_seats, pin_code, created_by, host_user_id, timer_state_json, shared_tasks_json)
        VALUES (?, ?, 'meeting', ?, 'users', 30, ?, ?, ?, ?, ?)
      `).run(newId, name, `Phòng họp học tập #${newId}`, pinCode, user.id, user.id, JSON.stringify(initialTimer), JSON.stringify(initialTasks));

      db.prepare(`
        INSERT INTO study_sessions (user_id, room_id, started_at_ms, last_ping_ms, started_at, last_ping)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
          room_id = excluded.room_id,
          last_ping_ms = excluded.last_ping_ms,
          last_ping = CURRENT_TIMESTAMP
      `).run(user.id, newId, nowMs, nowMs);

      recordMeetingRoomQuestProgress(user.id, newId, "create");

      return json(response, 200, {
        success: true,
        room: {
          id: newId,
          name,
          type: "meeting",
          icon: "users",
          hasPin: Boolean(pinCode),
          pinCode: pinCode || undefined,
          hostId: user.id,
          hostName: user.display_name || user.name || "Bạn",
          isHost: true,
          timerState: initialTimer,
          sharedTasks: initialTasks
        }
      });
    } catch (e) {
      console.error("create meeting room error:", e);
      return error(response, 400, "Không thể tạo phòng học nhóm.");
    }
  }

  if (method === "POST" && pathName === "/api/study/rooms/meeting/timer") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = String(body.roomId || '').trim();
      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ? AND type = 'meeting'").get(roomId);
      if (!room) return error(response, 404, "Phòng học nhóm không tồn tại.");

      const isHostOrAdmin = (String(user.id) === String(room.host_user_id) || Number(user.id) === Number(room.host_user_id) || user.role === 'admin');
      if (!isHostOrAdmin) {
        return error(response, 403, "Chỉ chủ phòng mới có quyền điều khiển đồng hồ chung.");
      }

      const t = body.timerState || body;
      const isRunning = Boolean(t.isRunning !== undefined ? t.isRunning : body.isRunning);
      const remainingSeconds = Number(t.remainingSeconds !== undefined ? t.remainingSeconds : body.remainingSeconds) || 0;
      let targetEndMs = Number(t.targetEndMs || body.targetEndMs) || 0;
      if (isRunning && targetEndMs <= 0 && remainingSeconds > 0) {
        targetEndMs = Date.now() + remainingSeconds * 1000;
      }
      const timerState = {
        mode: t.mode || body.mode || "focus",
        timerPreset: t.timerPreset || body.timerPreset || "25_5",
        focusMins: Number(t.focusMins !== undefined ? t.focusMins : body.focusMins) || undefined,
        shortBreakMins: Number(t.shortBreakMins !== undefined ? t.shortBreakMins : body.shortBreakMins) || undefined,
        longBreakMins: Number(t.longBreakMins !== undefined ? t.longBreakMins : body.longBreakMins) || undefined,
        longBreakInterval: Number(t.longBreakInterval !== undefined ? t.longBreakInterval : body.longBreakInterval) || undefined,
        flowtimeRatio: t.flowtimeRatio || body.flowtimeRatio || undefined,
        durationMinutes: Number(t.durationMinutes || body.durationMinutes) || 25,
        remainingSeconds,
        isRunning,
        targetEndMs,
        cycleIndex: Number(t.cycleIndex || body.cycleIndex) || 1,
        updatedAt: Date.now()
      };

      db.prepare("UPDATE study_rooms SET timer_state_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(JSON.stringify(timerState), roomId);

      return json(response, 200, { success: true, timerState });
    } catch (e) {
      return error(response, 400, "Không thể cập nhật đồng hồ phòng học nhóm.");
    }
  }

  function canAccessStudyRoom(room, user) {
    if (!room) return false;
    if (!room.pin_code) return true;
    if (!user) return false;
    if (isAdmin(user) || room.host_user_id === user.id) return true;
    return Boolean(db.prepare("SELECT 1 FROM study_sessions WHERE user_id = ? AND room_id = ?").get(user.id, room.id));
  }

  if (method === "POST" && pathName === "/api/study/rooms/task/cycle-status") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = (body.roomId || '').trim();
      const taskId = String(body.taskId || '').trim();
      if (!roomId || !taskId) return error(response, 400, "Thiếu thông tin.");

      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(roomId);
      if (!room) return error(response, 404, "Phòng không tồn tại.");
      if (!canAccessStudyRoom(room, user)) return error(response, 403, "Bạn cần tham gia phòng học có mã PIN trước.");

      let tasks = [];
      try { tasks = JSON.parse(room.shared_tasks_json || "[]"); } catch (e) { }
      const target = tasks.find(t => String(t.id) === taskId);
      if (!target) return error(response, 404, "Nhiệm vụ không tồn tại.");

      const statuses = ["chua_lam", "chuan_bi", "dang_thuc_hien", "pct_25", "pct_50", "pct_75", "pct_99", "hoan_thanh", "hoan", "huy"];
      const currentStatus = target.status || (target.done ? "hoan_thanh" : "chua_lam");
      const curIdx = statuses.indexOf(currentStatus);
      const nextStatus = statuses[(curIdx + 1) % statuses.length];

      target.status = nextStatus;
      target.done = (nextStatus === "hoan_thanh");
      target.lastEditedBy = {
        userId: user.id,
        name: user.display_name || user.name || "Thành viên phòng",
        avatar: user.avatar || (user.role === 'admin' ? '🛡️' : (user.role === 'ta' ? '🎓' : '🦊')),
        updatedAt: Date.now()
      };

      db.prepare("UPDATE study_rooms SET shared_tasks_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(JSON.stringify(tasks), roomId);

      return json(response, 200, { success: true, tasks, sharedTasks: tasks });
    } catch (e) {
      return error(response, 400, "Không thể cập nhật trạng thái nhiệm vụ.");
    }
  }

  if (method === "POST" && pathName === "/api/study/rooms/task/toggle") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = (body.roomId || '').trim();
      const taskId = String(body.taskId || '').trim();
      if (!roomId || !taskId) return error(response, 400, "Thiếu thông tin.");

      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(roomId);
      if (!room) return error(response, 404, "Phòng không tồn tại.");
      if (!canAccessStudyRoom(room, user)) return error(response, 403, "Bạn cần tham gia phòng học có mã PIN trước.");

      let tasks = [];
      try { tasks = JSON.parse(room.shared_tasks_json || "[]"); } catch (e) { }
      const target = tasks.find(t => String(t.id) === taskId);
      if (!target) return error(response, 404, "Nhiệm vụ không tồn tại.");

      target.done = !target.done;
      target.status = target.done ? "hoan_thanh" : "chua_lam";
      target.by = target.done ? (user.display_name || user.name || "Thành viên phòng") : null;
      target.lastEditedBy = {
        userId: user.id,
        name: user.display_name || user.name || "Thành viên phòng",
        avatar: user.avatar || (user.role === 'admin' ? '🛡️' : (user.role === 'ta' ? '🎓' : '🦊')),
        updatedAt: Date.now()
      };

      db.prepare("UPDATE study_rooms SET shared_tasks_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(JSON.stringify(tasks), roomId);

      return json(response, 200, { success: true, tasks, sharedTasks: tasks, completed: target.done });
    } catch (e) {
      return error(response, 400, "Không thể cập nhật nhiệm vụ chung.");
    }
  }

  if (method === "POST" && pathName === "/api/study/rooms/task/add") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = (body.roomId || '').trim();
      const text = (body.text || body.taskText || '').trim().slice(0, 120);
      if (!roomId || !text) return error(response, 400, "Vui lòng nhập nội dung nhiệm vụ.");

      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(roomId);
      if (!room) return error(response, 404, "Phòng không tồn tại.");
      if (!canAccessStudyRoom(room, user)) return error(response, 403, "Bạn cần tham gia phòng học có mã PIN trước.");

      let tasks = [];
      try { tasks = JSON.parse(room.shared_tasks_json || "[]"); } catch (e) { }
      tasks.push({
        id: `st_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        text,
        status: body.status || "chuan_bi",
        tagId: body.tagId || "",
        done: false,
        by: null,
        lastEditedBy: {
          userId: user.id,
          name: user.display_name || user.name || "Thành viên phòng",
          avatar: user.avatar || (user.role === 'admin' ? '🛡️' : (user.role === 'ta' ? '🎓' : '🦊')),
          updatedAt: Date.now()
        },
        createdAt: Date.now()
      });

      db.prepare("UPDATE study_rooms SET shared_tasks_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(JSON.stringify(tasks), roomId);

      return json(response, 200, { success: true, tasks, sharedTasks: tasks });
    } catch (e) {
      return error(response, 400, "Không thể thêm nhiệm vụ.");
    }
  }

  if (method === "POST" && pathName === "/api/study/rooms/task/edit") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = (body.roomId || '').trim();
      const taskId = String(body.taskId || '').trim();
      const text = (body.text || '').trim().slice(0, 120);
      if (!roomId || !taskId || !text) return error(response, 400, "Thiếu thông tin chỉnh sửa.");

      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(roomId);
      if (!room) return error(response, 404, "Phòng không tồn tại.");
      if (!canAccessStudyRoom(room, user)) return error(response, 403, "Bạn cần tham gia phòng học có mã PIN trước.");

      let tasks = [];
      try { tasks = JSON.parse(room.shared_tasks_json || "[]"); } catch (e) { }
      const target = tasks.find(t => String(t.id) === taskId);
      if (!target) return error(response, 404, "Nhiệm vụ không tồn tại.");

      target.text = text;
      target.lastEditedBy = {
        userId: user.id,
        name: user.display_name || user.name || "Thành viên phòng",
        avatar: user.avatar || (user.role === 'admin' ? '🛡️' : (user.role === 'ta' ? '🎓' : '🦊')),
        updatedAt: Date.now()
      };
      db.prepare("UPDATE study_rooms SET shared_tasks_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(JSON.stringify(tasks), roomId);

      return json(response, 200, { success: true, tasks, sharedTasks: tasks });
    } catch (e) {
      return error(response, 400, "Không thể sửa nhiệm vụ.");
    }
  }

  if (method === "POST" && pathName === "/api/study/rooms/task/delete") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const roomId = (body.roomId || '').trim();
      const taskId = String(body.taskId || '').trim();
      if (!roomId || !taskId) return error(response, 400, "Thiếu thông tin xóa.");

      const room = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(roomId);
      if (!room) return error(response, 404, "Phòng không tồn tại.");
      if (!canAccessStudyRoom(room, user)) return error(response, 403, "Bạn cần tham gia phòng học có mã PIN trước.");

      let tasks = [];
      try { tasks = JSON.parse(room.shared_tasks_json || "[]"); } catch (e) { }
      tasks = tasks.filter(t => String(t.id) !== taskId);

      db.prepare("UPDATE study_rooms SET shared_tasks_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
        .run(JSON.stringify(tasks), roomId);

      return json(response, 200, { success: true, tasks, sharedTasks: tasks });
    } catch (e) {
      return error(response, 400, "Không thể xóa nhiệm vụ.");
    }
  }

  if (method === "GET" && pathName === "/api/study/lounge") {
    cleanupCheers();
    const user = sessionFrom(request);
    const nowMs = Date.now();
    const query = new URL(request.url, `http://${request.headers.host}`).searchParams;
    let targetRoomId = query.get("roomId");

    if (!targetRoomId || targetRoomId === 'commons' || targetRoomId === 'none') {
      targetRoomId = 'commons';
    }

    cleanupEmptyMeetingRooms(nowMs);

    const allActiveRows = db.prepare(`
      SELECT s.user_id, s.room_id, s.goal, s.mode, s.duration_minutes, s.remaining_seconds,
             s.target_end_ms, s.is_running, s.started_at_ms, s.last_ping_ms,
             s.cycle_index, s.started_at, s.last_ping, s.wallpaper, s.aura,
             u.display_name, u.role, u.avatar
      FROM study_sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.last_ping_ms > (? - 120000)
         OR (s.last_ping IS NOT NULL AND (strftime('%s', 'now') - strftime('%s', s.last_ping)) < 120)
      ORDER BY s.is_running DESC, s.last_ping_ms DESC
    `).all(nowMs);

    const roomOccupancyMap = {};
    let privatePodsCount = 0;
    allActiveRows.forEach(r => {
      const rid = r.room_id || 'none';
      if (rid.startsWith('private_') || rid === 'commons' || rid === 'none' || !rid) {
        if (r.is_running === 1) {
          privatePodsCount++;
        }
      } else {
        roomOccupancyMap[rid] = (roomOccupancyMap[rid] || 0) + 1;
      }
    });

    const libraryRooms = LIBRARY_ROOMS.map(lr => {
      const liveClock = getLibraryRoomLiveClock(lr.id, nowMs);
      return {
        id: lr.id,
        name: lr.name,
        type: 'library',
        method: `${lr.focusMinutes}/${lr.breakMinutes}`,
        description: lr.description,
        objective: lr.objective,
        icon: lr.icon,
        maxSeats: lr.maxSeats,
        occupancy: roomOccupancyMap[lr.id] || 0,
        liveClock
      };
    });

    const meetingRows = db.prepare(`
      SELECT r.*, u.display_name as host_name
      FROM study_rooms r
      LEFT JOIN users u ON r.host_user_id = u.id
      WHERE r.type = 'meeting'
      ORDER BY r.created_at DESC
      LIMIT 30
    `).all();

    const meetingRooms = meetingRows.map(rm => {
      let tasks = [];
      try { tasks = JSON.parse(rm.shared_tasks_json || "[]"); } catch (e) { }
      let timerState = null;
      try { timerState = JSON.parse(rm.timer_state_json || "null"); } catch (e) { }
      return {
        id: rm.id,
        name: rm.name,
        type: 'meeting',
        hasPin: Boolean(rm.pin_code),
        hostId: rm.host_user_id,
        hostName: rm.host_name || "Chủ phòng",
        occupancy: roomOccupancyMap[rm.id] || 0,
        taskCount: tasks.length,
        tasksDoneCount: tasks.filter(t => t.done).length,
        timerState
      };
    });

    let currentRoom = null;
    let targetLearners = [];

    if (targetRoomId && targetRoomId !== 'none' && targetRoomId !== 'commons') {
      if (targetRoomId.startsWith('private_')) {
        currentRoom = {
          id: targetRoomId,
          name: "Phòng học cá nhân",
          type: "private",
          icon: "lock",
          description: "Không gian học một mình hoàn toàn riêng tư",
          occupancy: 1,
          isHost: true
        };
        targetLearners = allActiveRows.filter(r => user && r.user_id === user.id);
      } else {
        const libRoom = LIBRARY_ROOMS.find(lr => lr.id === targetRoomId);
        if (libRoom) {
          const liveClock = getLibraryRoomLiveClock(libRoom.id, nowMs);
          currentRoom = {
            id: libRoom.id,
            name: libRoom.name,
            type: "library",
            method: `${libRoom.focusMinutes}/${libRoom.breakMinutes}`,
            description: libRoom.description,
            icon: libRoom.icon,
            maxSeats: libRoom.maxSeats,
            occupancy: roomOccupancyMap[libRoom.id] || 0,
            liveClock
          };
          targetLearners = allActiveRows.filter(r => r.room_id === targetRoomId);
        } else {
          const meetingRoom = db.prepare("SELECT * FROM study_rooms WHERE id = ?").get(targetRoomId);
          if (meetingRoom) {
            const hasAccess = canAccessStudyRoom(meetingRoom, user);
            let sharedTasks = [];
            let timerState = null;
            if (hasAccess) {
              try { sharedTasks = JSON.parse(meetingRoom.shared_tasks_json || "[]"); } catch (e) { }
              try { timerState = JSON.parse(meetingRoom.timer_state_json || "null"); } catch (e) { }
            }
            const hostUser = meetingRoom.host_user_id ? db.prepare("SELECT display_name FROM users WHERE id = ?").get(meetingRoom.host_user_id) : null;

            currentRoom = {
              id: meetingRoom.id,
              name: meetingRoom.name,
              type: "meeting",
              icon: meetingRoom.icon || "users",
              hasPin: Boolean(meetingRoom.pin_code),
              pinLocked: Boolean(meetingRoom.pin_code && !hasAccess),
              hostId: meetingRoom.host_user_id,
              hostName: hostUser?.display_name || "Chủ phòng",
              isHost: user ? (user.id === meetingRoom.host_user_id) : false,
              occupancy: roomOccupancyMap[meetingRoom.id] || 0,
              timerState,
              sharedTasks
            };
            targetLearners = allActiveRows.filter(r => r.room_id === targetRoomId);
          }
        }
      }
    } else {
      targetLearners = allActiveRows.filter(r => !r.room_id || r.room_id === 'commons' || r.room_id === 'none');
    }

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const learners = targetLearners.map(r => {
      const streakInfo = calculateUserStreak(r.user_id, todayDate);
      let remainingSecs = r.remaining_seconds;
      if (r.is_running && r.target_end_ms > 0) {
        remainingSecs = Math.max(0, Math.ceil((r.target_end_ms - nowMs) / 1000));
      }
      return {
        userId: r.user_id,
        name: r.display_name || "Học giả NCKH",
        role: r.role,
        avatar: r.avatar || (r.role === 'admin' ? '🛡️' : (r.role === 'ta' ? '🎓' : '🦊')),
        streak: streakInfo.streak,
        streakTier: streakInfo.streakTier,
        goal: r.goal || "Nghiên cứu khoa học",
        mode: r.mode || "focus",
        durationMinutes: r.duration_minutes || 25,
        remainingSeconds: remainingSecs,
        cycleIndex: r.cycle_index || 1,
        isRunning: Boolean(r.is_running),
        wallpaper: r.wallpaper || 'default',
        aura: r.aura || 'emerald',
        roomId: r.room_id || 'none',
        isSelf: user ? user.id === r.user_id : false
      };
    });

    let mySession = null;
    if (user) {
      const myRow = db.prepare("SELECT * FROM study_sessions WHERE user_id = ?").get(user.id);
      if (myRow) {
        let remainingSecs = myRow.remaining_seconds;
        if (myRow.is_running && myRow.target_end_ms > 0) {
          remainingSecs = Math.max(0, Math.ceil((myRow.target_end_ms - nowMs) / 1000));
        }
        mySession = {
          mode: myRow.mode || 'focus',
          durationMinutes: myRow.duration_minutes || 25,
          remainingSeconds: remainingSecs,
          cycleIndex: myRow.cycle_index || 1,
          targetEndMs: myRow.target_end_ms || 0,
          isRunning: Boolean(myRow.is_running),
          goal: myRow.goal || '',
          wallpaper: myRow.wallpaper || 'default',
          aura: myRow.aura || 'emerald',
          roomId: myRow.room_id || 'none',
          startedAtMs: myRow.started_at_ms || nowMs,
          lastPingMs: myRow.last_ping_ms || nowMs
        };
      }
    }

    let myCheers = [];
    if (user) {
      myCheers = recentCheers.filter(c => c.recipientId === user.id && (Date.now() - c.timestamp) < 45000);
    }

    let totalCampusLearners = 0;
    allActiveRows.forEach(r => {
      const rid = r.room_id || 'none';
      const isLib = rid.startsWith('lib_');
      const meetRoom = rid.startsWith('meet_') ? meetingRooms.find(m => m.id === rid) : null;
      const isMeetRunning = Boolean(meetRoom && meetRoom.timerState && meetRoom.timerState.isRunning);
      if (r.is_running === 1 || isLib || isMeetRunning) {
        totalCampusLearners++;
      }
    });

    return json(response, 200, {
      learners,
      activeCount: targetLearners.length,
      totalCampusLearners,
      currentRoom,
      libraryRooms,
      meetingRooms,
      privatePodsCount,
      mySession,
      myCheers
    });
  }

  if (method === "POST" && pathName === "/api/study/custom-background-change") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    await readJSON(request);
    if (!rateLimit(`custom-study-bg:${user.id}`, 1, 10 * 1000)) return error(response, 429, "Vui lòng chờ một chút trước khi thử lại.");
    const row = db.prepare("SELECT role, custom_study_bg_last_changed, custom_study_bg_cooldown_days FROM users WHERE id=?").get(user.id);
    const isPrivileged = row?.role === "admin" || row?.role === "ta";
    const streakInfo = calculateUserStreak(user.id);
    const streak = Number(streakInfo?.streak || 0);
    if (!isPrivileged && streak < 50) return error(response, 403, "Tải ảnh nền cá nhân được mở khóa khi đạt chuỗi hoạt động 50 ngày.");
    const cooldownDays = getCustomUploadCooldownDays(streak);
    const now = Date.now();
    const lastChanged = Number(row?.custom_study_bg_last_changed || 0);
    const cooldownAtLastChange = lastChanged ? (Number(row?.custom_study_bg_cooldown_days) || cooldownDays) : 0;
    const remainingMs = lastChanged && !isPrivileged ? Math.max(0, cooldownAtLastChange * 86400000 - (now - lastChanged)) : 0;
    if (remainingMs > 0) return error(response, 429, `Chuỗi ${streak} ngày: chỉ đổi ảnh nền tải lên mỗi ${cooldownAtLastChange} ngày. Còn ${Math.ceil(remainingMs / 86400000)} ngày nữa.`);
    if (!isPrivileged) db.prepare("UPDATE users SET custom_study_bg_last_changed=?, custom_study_bg_cooldown_days=? WHERE id=?").run(now, cooldownDays, user.id);
    return json(response, 200, { success: true, cooldownDays: isPrivileged ? 0 : cooldownDays, nextChangeAt: isPrivileged ? null : now + cooldownDays * 86400000 });
  }

  if (method === "POST" && pathName === "/api/study/sync") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const validModes = ['focus', 'pomodoro', 'deep', 'shortbreak', 'longbreak', 'flowtime'];
      const mode = validModes.includes(body.mode) ? body.mode : 'focus';
      const durationMinutes = Math.max(1, Math.min(720, Number(body.durationMinutes) || 25));
      const cycleIndex = Math.max(1, Math.min(4, Number(body.cycleIndex) || 1));
      const isRunning = body.isRunning ? 1 : 0;
      const goal = (body.goal || "").trim().slice(0, 100);
      const wallpaper = typeof body.wallpaper === 'string' ? body.wallpaper.slice(0, 50) : 'default';
      const aura = typeof body.aura === 'string' ? body.aura.slice(0, 50) : 'emerald';
      let roomId = typeof body.roomId === 'string' ? body.roomId.slice(0, 50) : 'commons';
      const nowMs = Date.now();
      let remainingSeconds = Math.max(0, Math.min(durationMinutes * 60, Number(body.remainingSeconds) || (durationMinutes * 60)));
      let targetEndMs = Number(body.targetEndMs) || 0;

      if (isRunning) {
        if (!targetEndMs || targetEndMs <= nowMs) {
          targetEndMs = nowMs + remainingSeconds * 1000;
        } else {
          remainingSeconds = Math.max(0, Math.ceil((targetEndMs - nowMs) / 1000));
        }
      } else {
        targetEndMs = 0;
      }

      const existing = db.prepare("SELECT * FROM study_sessions WHERE user_id = ?").get(user.id);
      if (existing) {
        const persistedRoomId = existing.room_id && existing.room_id !== "none" ? existing.room_id : "commons";
        if (roomId !== persistedRoomId) roomId = persistedRoomId;
      }
      const startedAtMs = existing && existing.started_at_ms ? existing.started_at_ms : nowMs;

      db.prepare(`
        INSERT INTO study_sessions (
          user_id, goal, mode, duration_minutes, remaining_seconds, target_end_ms, is_running, started_at_ms, last_ping_ms, cycle_index, wallpaper, aura, room_id, started_at, last_ping
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
          goal = excluded.goal,
          mode = excluded.mode,
          duration_minutes = excluded.duration_minutes,
          remaining_seconds = excluded.remaining_seconds,
          target_end_ms = excluded.target_end_ms,
          is_running = excluded.is_running,
          last_ping_ms = excluded.last_ping_ms,
          cycle_index = excluded.cycle_index,
          wallpaper = excluded.wallpaper,
          aura = excluded.aura,
          room_id = excluded.room_id,
          last_ping = CURRENT_TIMESTAMP
      `).run(user.id, goal, mode, durationMinutes, remainingSeconds, targetEndMs, isRunning, startedAtMs, nowMs, cycleIndex, wallpaper, aura, roomId);

      if (progress.enabled) {
        const studying = Boolean(isRunning && !["shortbreak","longbreak"].includes(mode));
        progress.clock(db,user.id,"focus",studying);
        if (studying) progress.discover(db,user.id,"study");
      }
      return json(response, 200, {
        success: true,
        mySession: {
          mode,
          durationMinutes,
          remainingSeconds,
          cycleIndex,
          targetEndMs,
          isRunning: Boolean(isRunning),
          goal,
          wallpaper,
          aura,
          roomId,
          startedAtMs,
          lastPingMs: nowMs
        }
      });
    } catch (e) {
      console.error("study sync error:", e);
      return error(response, 400, "Dữ liệu không hợp lệ.");
    }
  }

  if (method === "POST" && pathName === "/api/study/ping") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const goal = (body.goal || "").trim().slice(0, 100);
      const mode = (body.mode === 'deep' || body.mode === 'shortbreak') ? body.mode : 'pomodoro';
      const durationMinutes = Math.max(1, Math.min(720, Number(body.durationMinutes) || 25));
      const remainingSeconds = Math.max(0, Number(body.remainingSeconds) || 0);
      const targetEndMs = Number(body.targetEndMs) || 0;
      const isRunning = body.isRunning ? 1 : 0;
      const nowMs = Date.now();

      db.prepare(`
        INSERT INTO study_sessions (
          user_id, goal, mode, duration_minutes, remaining_seconds, target_end_ms, is_running, started_at_ms, last_ping_ms, started_at, last_ping
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET
          goal = excluded.goal,
          mode = excluded.mode,
          duration_minutes = excluded.duration_minutes,
          remaining_seconds = excluded.remaining_seconds,
          target_end_ms = excluded.target_end_ms,
          is_running = excluded.is_running,
          last_ping_ms = excluded.last_ping_ms,
          last_ping = CURRENT_TIMESTAMP
      `).run(user.id, goal, mode, durationMinutes, remainingSeconds, targetEndMs, isRunning, nowMs, nowMs);

      return json(response, 200, { success: true });
    } catch {
      return error(response, 400, "Dữ liệu không hợp lệ.");
    }
  }

  if (method === "POST" && pathName === "/api/study/leave") {
    const user = sessionFrom(request);
    if (user) {
      if (progress.enabled) progress.clock(db,user.id,"focus",false,true);
      db.prepare("DELETE FROM study_sessions WHERE user_id = ?").run(user.id);
    }
    return json(response, 200, { success: true });
  }

  function recordCompletedStudySession(userId, minutes, cycles, goal) {
    if (progress.enabled) {
      const elapsed = progress.elapsed(db,userId,"focus");
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 240 || minutes*60000 > elapsed + 1500) throw Error("Chưa đủ thời gian học");
      progress.clock(db,userId,"focus",false,true);
    }
    const todayVNStudy = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

    if (minutes > 0) {
      try {
        const insertedLog = db.prepare("INSERT INTO study_logs (user_id, duration_minutes) VALUES (?, ?)").run(userId, minutes);
        var completedStudyLogId = insertedLog.lastInsertRowid;
      } catch (e) { }
    }

    const todayMinutesRow = db.prepare(`
      SELECT coalesce(sum(duration_minutes), 0) AS totalMins
      FROM study_logs
      WHERE user_id = ? AND date(datetime(completed_at, '+7 hours')) = ?
    `).get(userId, todayVNStudy);
    const totalTodayMinutes = Number(todayMinutesRow?.totalMins || 0);
    const activeRoomId = String(db.prepare("SELECT room_id FROM study_sessions WHERE user_id=?").get(userId)?.room_id || "");
    try {
      const logId = completedStudyLogId || `fallback:${userId}:${Date.now()}:${Math.random()}`;
      handbook.recordSpecialQuestProgress(db, userId, "study_minutes", minutes, `study-log:${logId}`);
      if (activeRoomId.startsWith("lib_") || /Thư viện 24\/7/i.test(String(goal || ""))) {
        handbook.recordSpecialQuestProgress(db, userId, "library_minutes", minutes, `library-log:${logId}`);
      }
    } catch (_) { }

    const hasDailyStudyReward = !progress.enabled && db.prepare(`
      SELECT count(*) as c FROM contribution_events
      WHERE user_id = ? AND event_type IN ('study_session', 'handbook_study_25m') AND points > 0
        AND date(datetime(created_at, '+7 hours')) = ?
    `).get(userId, todayVNStudy).c > 0;

    let pointsAwarded = 0;
    let studyTaskRes = null;

    if (minutes >= 25 || totalTodayMinutes >= 25) {
      const eligibleMinutes = progress.enabled ? db.prepare("SELECT coalesce(sum(duration_minutes),0) n FROM study_logs WHERE user_id=? AND date(completed_at,'+7 hours')=? AND id>coalesce((SELECT study_id FROM trial_handbook_unlock WHERE user_id=?),0)").get(userId,todayVNStudy,userId).n : totalTodayMinutes;
      if(eligibleMinutes>=25) studyTaskRes = handbook.recordDailyTaskProgress(db, userId, "study_25m", Math.floor(eligibleMinutes/25));
      if (progress.enabled) {
        db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(userId, todayVNStudy);
        recordUserActivity(userId);
        pointsAwarded = handbook.grantStudyBlocks(db,userId,totalTodayMinutes);
      } else if (!hasDailyStudyReward) {
        pointsAwarded = recordContribution(
          userId,
          "study_session",
          2,
          "study",
          0,
          `Hoàn thành ca tự học tập trung (${minutes >= 25 ? minutes : totalTodayMinutes} phút)`
        ) ?? 2;
      } else {
        recordContribution(
          userId,
          "study_session",
          0,
          "study",
          0,
          `Hoàn thành ca tự học tập trung (${minutes} phút) (Giới hạn nhận điểm 1 lần/ngày)`
        );
      }
    } else if (minutes >= 10 || cycles >= 1) {
      db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES (?,?)").run(userId, todayVNStudy);
      recordUserActivity(userId);
      recordContribution(
        userId,
        "study_session",
        0,
        "study",
        0,
        `Hoàn thành ca tự học (${minutes} phút - cần tổng 25 phút/ngày để nhận +2đ)`
      );
    }

    const isTaskDone = minutes >= 25 || totalTodayMinutes >= 25;
    const toastMessage = isTaskDone
      ? `Hoàn thành ${minutes >= 25 ? minutes : totalTodayMinutes} phút tự học!${pointsAwarded > 0 ? ` (+${pointsAwarded}đ)` : ""}${studyTaskRes?.addedEnergy ? ` (+${studyTaskRes.addedEnergy} năng lượng)` : ""}`
      : `Hoàn tất ca học (${minutes} phút)! Hoạt động đã được ghi nhận.`;
    const existingRoom = db.prepare("SELECT room_id FROM study_sessions WHERE user_id = ?").get(userId);
    if (existingRoom && existingRoom.room_id && existingRoom.room_id !== "solo") {
      db.prepare("UPDATE study_sessions SET is_running = 0, target_end_ms = 0, last_ping_ms = ?, last_ping = CURRENT_TIMESTAMP WHERE user_id = ?").run(Date.now(), userId);
    } else {
      db.prepare("DELETE FROM study_sessions WHERE user_id = ?").run(userId);
    }

    const streakInfo = calculateUserStreak(userId);
    return {
      success: true,
      pointsAwarded,
      message: toastMessage,
      streak: streakInfo.streak,
      streakTier: streakInfo.streakTier
    };
  }

  if (method === "POST" && pathName === "/api/study/complete") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const body = await readJSON(request);
      const minutes = Number(body.durationMinutes) || 0;
      const cycles = Math.max(0, Number(body.cyclesCompleted) || (minutes >= 40 ? 2 : (minutes >= 20 ? 1 : 0)));
      const goal = (body.goal || "Tự học NCKH").trim().slice(0, 100);
      const result = recordCompletedStudySession(user.id, minutes, cycles, goal);
      return json(response, 200, result);
    } catch {
      return error(response, 400, "Không thể lưu ca tự học.");
    }
  }

  if (method === "POST" && pathName === "/api/study/complete-beacon") {
    const user = sessionFrom(request);
    if (!user) {
      return json(response, 401, { error: "Yêu cầu đăng nhập." });
    }
    try {
      const body = await readJSON(request);
      const minutes = Number(body.durationMinutes) || 0;
      const cycles = Math.max(0, Number(body.cyclesCompleted) || 0);
      const goal = (body.goal || "Tự học NCKH").trim().slice(0, 100);
      if (minutes >= 1 && minutes <= 240) {
        const result = recordCompletedStudySession(user.id, minutes, cycles, goal);
        return json(response, 200, result);
      }
      return json(response, 200, { success: false, reason: "Số phút học không hợp lệ hoặc < 1 phút." });
    } catch {
      return error(response, 400, "Không thể lưu ca tự học qua beacon.");
    }
  }

  if (method === "POST" && pathName === "/api/study/cheer") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    try {
      const senderStreak = calculateUserStreak(user.id);
      if ((progress.enabled ? !progress.hasPerk(db,user.id,12,3) : (senderStreak.streak || 0) < 3) && !isAdmin(user)) {
        return error(response, 403, progress.enabled ? "Cổ vũ mở ở cấp 12." : "Cần đạt chuỗi hoạt động từ 3 ngày để mở khóa tính năng cổ vũ.");
      }
      const body = await readJSON(request);
      const recipientId = Number(body.recipientId);
      const allowedCheers = ["👏", "☕", "🔥", "❤️", "💡", "🚀"];
      const cheerType = allowedCheers.includes(body.cheerType) ? body.cheerType : "👏";
      if (!recipientId || recipientId === user.id) {
        return error(response, 400, "Người nhận không hợp lệ.");
      }

      const now = Date.now();
      const recentDup = recentCheers.find(
        c => c.recipientId === recipientId && c.senderId === user.id && (now - c.timestamp) < 2000
      );
      if (recentDup) {
        return json(response, 200, { success: true, debounced: true });
      }

      cleanupCheers();
      recentCheers.push({
        id: Date.now() + Math.random(),
        recipientId,
        senderId: user.id,
        senderName: user.display_name || user.displayName || user.email.split("@")[0],
        senderAvatar: user.avatar || "🦊",
        senderStreakTier: senderStreak.streakTier !== undefined ? senderStreak.streakTier : getAuthorStreakTier(user.id),
        cheerType,
        timestamp: Date.now()
      });
      return json(response, 200, { success: true });
    } catch {
      return error(response, 400, "Không thể gửi cổ vũ.");
    }
  }

  if (method === "GET" && pathName === "/api/admin/overview") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;
    const count = (q) => Number(db.prepare(q).get().count);
    return json(response, 200, {
      members: count("SELECT count(*) count FROM users"),
      posts: count("SELECT count(*) count FROM posts"),
      unanswered: count(
        "SELECT count(*) count FROM posts WHERE status='visible' AND id NOT IN (SELECT post_id FROM responses WHERE status='visible')",
      ),
      pendingDocuments: count(
        "SELECT count(*) count FROM documents WHERE status='pending'",
      ),
      pendingTopics: count(
        "SELECT count(*) count FROM topics WHERE status='pending'",
      ),
      pendingPasswordResets: count(
        "SELECT count(*) count FROM password_resets WHERE status='pending' AND datetime(expires_at) >= datetime('now')",
      ),
    });
  }
  if (method === "GET" && pathName === "/api/admin/users") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;
    const users = db
      .prepare(
        "SELECT u.id, u.email, u.display_name, u.role, u.created_at, u.student_id, u.real_name, u.class_name, coalesce(sum(c.points), 0) as totalPoints FROM users u LEFT JOIN contribution_events c ON u.id = c.user_id GROUP BY u.id ORDER BY u.created_at DESC",
      )
      .all()
      .map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.display_name,
        role: u.role,
        createdAt: u.created_at.replace(' ', 'T') + 'Z',
        totalPoints: u.totalPoints,
        studentId: u.student_id || null,
        realName: u.real_name || null,
        className: u.class_name || null,
        streak: calculateUserStreak(u.id).streak,
        streakTier: getAuthorStreakTier(u.id),
      }));
    return json(response, 200, { users });
  }
  const adminUserByIdMatch = pathName.match(/^\/api\/admin\/users\/(\d+)$/);
  if (method === "GET" && adminUserByIdMatch) {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;
    const targetId = Number(adminUserByIdMatch[1]);
    const target = db
      .prepare(
        "SELECT u.id, u.email, u.display_name, u.role, u.created_at, u.student_id, u.real_name, u.class_name, u.bio, u.avatar, u.cover_image, coalesce(sum(c.points), 0) as totalPoints FROM users u LEFT JOIN contribution_events c ON u.id = c.user_id WHERE u.id = ? GROUP BY u.id",
      )
      .get(targetId);
    if (!target) return error(response, 404, "Không tìm thấy người dùng với ID này.");
    return json(response, 200, {
      user: {
        id: target.id,
        userCode: String(target.id).padStart(5, '0'),
        email: target.email,
        displayName: target.display_name,
        role: target.role,
        createdAt: target.created_at.replace(' ', 'T') + 'Z',
        totalPoints: target.totalPoints,
        studentId: target.student_id || null,
        realName: target.real_name || null,
        className: target.class_name || null,
        bio: target.bio || "",
        avatar: target.avatar,
        coverImage: target.cover_image,
        streakTier: getAuthorStreakTier(target.id),
      }
    });
  }
  const roleMatch = pathName.match(/^\/api\/admin\/users\/(\d+)\/role$/);
  if (method === "PATCH" && roleMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isSuperAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const { role, reason } = await readJSON(request);
    if (!["student", "lecturer", "admin"].includes(role))
      return error(response, 400, "Vai trò không hợp lệ.");
    const targetId = Number(roleMatch[1]);
    if (targetId === user.id && role !== "admin")
      return error(
        response,
        400,
        "TA/Admin không thể tự hạ quyền tài khoản hiện tại.",
      );
    const changed = db
      .prepare(
        "UPDATE users SET role=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
      .run(role, targetId);
    if (!changed.changes)
      return error(response, 404, "Không tìm thấy tài khoản.");
    db.prepare(
      "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
    ).run(
      user.id,
      "role_changed",
      "user",
      targetId,
      typeof reason === "string" ? reason.slice(0, 500) : null,
    );
    return json(response, 200, { ok: true });
  }
  const streakMatch = pathName.match(/^\/api\/admin\/users\/(\d+)\/streak$/);
  if (method === "PATCH" && streakMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isSuperAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const targetId = Number(streakMatch[1]);
    const body = await readJSON(request);
    const streakVal = (body.streak === null || body.streak === undefined || body.streak === "" || isNaN(Number(body.streak)))
      ? null
      : Math.max(0, parseInt(body.streak, 10));

    db.prepare(`
      INSERT INTO user_streak_shields (user_id, shields, last_milestone_rewarded, custom_streak)
      VALUES (?, 3, 0, ?)
      ON CONFLICT(user_id) DO UPDATE SET custom_streak = excluded.custom_streak, updated_at = CURRENT_TIMESTAMP
    `).run(targetId, streakVal);

    const info = calculateUserStreak(targetId);
    db.prepare(
      "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
    ).run(
      user.id,
      "streak_adjusted",
      "user",
      targetId,
      `Chỉnh chuỗi thành ${streakVal !== null ? streakVal + ' ngày' : 'Mặc định'}`,
    );
    return json(response, 200, {
      success: true,
      userId: targetId,
      streak: info.streak,
      streakTier: info.streakTier,
      streakTitle: getStreakTitle(info.streak, info.streakTier)
    });
  }
  const giftMatch = pathName.match(/^\/api\/admin\/users\/(\d+)\/gift$/);
  if (method === "POST" && giftMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isSuperAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const targetId = Number(giftMatch[1]);
    const targetUser = db.prepare("SELECT id, display_name FROM users WHERE id = ?").get(targetId);
    if (!targetUser) return error(response, 404, "Không tìm thấy thành viên.");

    const body = await readJSON(request).catch(() => ({}));
    const rewardKind = body.rewardKind === "item" ? "item" : "keys";
    const itemKey = rewardKind === "keys" ? "keys" : String(body.itemKey || "").trim();
    const level = Math.min(3, Math.max(1, parseInt(body.level, 10) || 1));
    const quantity = Math.min(999, Math.max(1, parseInt(body.quantity, 10) || 1));

    try {
      const claim = handbook.createHandbookGiftClaim(db, {
        targetUserId: targetId,
        actorId: user.id,
        rewardKind,
        itemKey,
        level,
        quantity,
        mailTitle: "Quà tặng từ RE:SEARCH",
        mailBody: "Cảm ơn bạn đã đồng hành cùng RE:SEARCH. Đây là món quà nhỏ thay cho lời cảm ơn chân thành mà RE:SEARCH muốn gửi đến bạn.",
        mailSource: "admin"
      });
      db.prepare(
        "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)"
      ).run(
        user.id,
        "admin_gift_sent",
        "user",
        targetId,
        `Tặng ${claim.ctaLabel} cho ${targetUser.display_name}`
      );
      return json(response, 200, {
        ok: true,
        claim,
        message: `Đã gửi quà tặng (${claim.ctaLabel}) vào hòm thư của ${targetUser.display_name}!`
      });
    } catch (err) {
      return error(response, 400, err.message || "Không thể gửi quà tặng.");
    }
  }
  const moderationMatch = pathName.match(
    /^\/api\/admin\/posts\/(\d+)\/status$/,
  );
  if (method === "PATCH" && moderationMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const { status, reason } = await readJSON(request);
    if (!["visible", "hidden", "deleted"].includes(status))
      return error(response, 400, "Trạng thái không hợp lệ.");
    const postId = Number(moderationMatch[1]);
    const post = db.prepare("SELECT author_id, status FROM posts WHERE id=?").get(postId);
    if (!post) return error(response, 404, "Không tìm thấy bài đăng.");
    const oldStatus = post.status;

    if (status !== oldStatus) {
      if (status === "deleted") {
        db.prepare("UPDATE posts SET status=?, deleted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, postId);
      } else {
        db.prepare("UPDATE posts SET status=?, deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, postId);
      }

      if (status === "deleted" && oldStatus === "visible") {
        const postDeduct = resolveSymmetryPoints(post.author_id, "post", postId, ["post_created", "post_unhidden", "post_restored"], 3, false);
        recordContribution(
          post.author_id,
          "post_deleted",
          postDeduct,
          "post",
          postId,
          "Bài đăng bị chuyển vào Thùng rác bởi Admin"
        );
        const responses = db.prepare("SELECT id, author_id, parent_id FROM responses WHERE post_id=? AND status='visible'").all(postId);
        for (const r of responses) {
          const respDeduct = resolveSymmetryPoints(r.author_id, "response", r.id, ["response_created", "response_unhidden", "response_restored"], r.parent_id ? 1 : 2, false);
          recordContribution(
            r.author_id,
            "response_deleted",
            respDeduct,
            "response",
            r.id,
            "Bài đăng gốc bị chuyển vào Thùng rác bởi Admin"
          );
          db.prepare("UPDATE responses SET status='deleted', deleted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
        }

        try {
          if (post.author_id !== user.id) {
            createNotification(
              post.author_id,
              "activity",
              "post",
              "Bài viết bị chuyển vào Thùng rác",
              `Bài viết "${post.title ? post.title.substring(0, 45) : ''}" đã bị chuyển vào thùng rác bởi quản trị viên`,
              "#forum",
              user.id
            );
          }
          const savedUsers = db.prepare("SELECT user_id FROM saved_posts WHERE post_id = ?").all(postId);
          for (const su of savedUsers) {
            if (su.user_id !== post.author_id && su.user_id !== user.id) {
              createNotification(
                su.user_id,
                "activity",
                "saved",
                "Bài viết đã lưu bị gỡ bỏ",
                `Bài viết "${post.title ? post.title.substring(0, 45) : ''}" bạn đã lưu vừa bị gỡ bỏ`,
                "#forum",
                user.id
              );
            }
          }
        } catch (e) {
          console.error("[Notif Hook Admin Delete Post]", e.message);
        }
      }
      else if (status === "deleted" && oldStatus === "hidden") {
        db.prepare("UPDATE responses SET status='deleted', deleted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE post_id=? AND status='hidden'").run(postId);
      }
      else if (status === "hidden" && oldStatus === "visible") {
        const postDeduct = resolveSymmetryPoints(post.author_id, "post", postId, ["post_created", "post_unhidden", "post_restored"], 3, false);
        recordContribution(
          post.author_id,
          "post_hidden",
          postDeduct,
          "post",
          postId,
          "Bài đăng bị ẩn bởi Admin"
        );
        const responses = db.prepare("SELECT id, author_id, parent_id FROM responses WHERE post_id=? AND status='visible'").all(postId);
        for (const r of responses) {
          const respDeduct = resolveSymmetryPoints(r.author_id, "response", r.id, ["response_created", "response_unhidden", "response_restored"], r.parent_id ? 1 : 2, false);
          recordContribution(
            r.author_id,
            "response_hidden",
            respDeduct,
            "response",
            r.id,
            "Bài đăng gốc bị ẩn bởi Admin"
          );
          db.prepare("UPDATE responses SET status='hidden', deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
        }
      }
      else if (status === "hidden" && oldStatus === "deleted") {
        db.prepare("UPDATE responses SET status='hidden', deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE post_id=? AND status='deleted'").run(postId);
      }
      else if (status === "visible" && oldStatus === "hidden") {
        const postRestore = resolveSymmetryPoints(post.author_id, "post", postId, ["post_hidden", "post_deleted"], 3, true);
        recordContribution(
          post.author_id,
          "post_unhidden",
          postRestore,
          "post",
          postId,
          "Admin mở lại (huỷ ẩn) bài đăng"
        );
        const responses = db.prepare("SELECT id, author_id, parent_id FROM responses WHERE post_id=? AND status='hidden'").all(postId);
        for (const r of responses) {
          const respRestore = resolveSymmetryPoints(r.author_id, "response", r.id, ["response_hidden", "response_deleted"], r.parent_id ? 1 : 2, true);
          recordContribution(
            r.author_id,
            "response_unhidden",
            respRestore,
            "response",
            r.id,
            "Bình luận được mở lại do bài viết gốc được huỷ ẩn"
          );
          db.prepare("UPDATE responses SET status='visible', deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
        }
      }
      else if (status === "visible" && oldStatus === "deleted") {
        const postRestore = resolveSymmetryPoints(post.author_id, "post", postId, ["post_deleted", "post_hidden"], 3, true);
        recordContribution(
          post.author_id,
          "post_restored",
          postRestore,
          "post",
          postId,
          "Admin khôi phục bài đăng từ thùng rác"
        );
        const responses = db.prepare("SELECT id, author_id, parent_id FROM responses WHERE post_id=? AND status='deleted'").all(postId);
        for (const r of responses) {
          const respRestore = resolveSymmetryPoints(r.author_id, "response", r.id, ["response_deleted", "response_hidden"], r.parent_id ? 1 : 2, true);
          recordContribution(
            r.author_id,
            "response_restored",
            respRestore,
            "response",
            r.id,
            "Bình luận được khôi phục do bài viết gốc được phục hồi"
          );
          db.prepare("UPDATE responses SET status='visible', deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
        }
      }

      db.prepare(
        "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
      ).run(
        user.id,
        `post_${status}`,
        "post",
        postId,
        typeof reason === "string" ? reason.slice(0, 500) : null,
      );
    }

    return json(response, 200, { ok: true });
  }
  const responseModMatch = pathName.match(
    /^\/api\/admin\/responses\/(\d+)\/status$/,
  );
  if (method === "PATCH" && responseModMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const { status, reason } = await readJSON(request);
    if (!["visible", "hidden", "deleted"].includes(status))
      return error(response, 400, "Trạng thái không hợp lệ.");
    const responseId = Number(responseModMatch[1]);
    const resp = db.prepare("SELECT author_id, status, parent_id FROM responses WHERE id=?").get(responseId);
    if (!resp) return error(response, 404, "Không tìm thấy bình luận.");
    const oldStatus = resp.status;

    if (status !== oldStatus) {
      if (status === "deleted") {
        db.prepare("UPDATE responses SET status=?, deleted_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, responseId);
      } else {
        db.prepare("UPDATE responses SET status=?, deleted_at=NULL, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, responseId);
      }

      if ((status === "deleted" || status === "hidden") && oldStatus === "visible") {
        const deductPts = resolveSymmetryPoints(resp.author_id, "response", responseId, ["response_created", "response_unhidden", "response_restored"], resp.parent_id ? 1 : 2, false);
        recordContribution(
          resp.author_id,
          `response_${status}`,
          deductPts,
          "response",
          responseId,
          `Bình luận bị ${status === "hidden" ? "ẩn" : "xoá"} bởi Admin`
        );
      } else if (status === "visible" && oldStatus === "hidden") {
        const restorePts = resolveSymmetryPoints(resp.author_id, "response", responseId, ["response_hidden", "response_deleted"], resp.parent_id ? 1 : 2, true);
        recordContribution(
          resp.author_id,
          "response_unhidden",
          restorePts,
          "response",
          responseId,
          "Admin mở lại (huỷ ẩn) bình luận"
        );
      } else if (status === "visible" && oldStatus === "deleted") {
        const restorePts = resolveSymmetryPoints(resp.author_id, "response", responseId, ["response_deleted", "response_hidden"], resp.parent_id ? 1 : 2, true);
        recordContribution(
          resp.author_id,
          "response_restored",
          restorePts,
          "response",
          responseId,
          "Admin khôi phục bình luận từ thùng rác"
        );
      }

      db.prepare(
        "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
      ).run(
        user.id,
        `response_${status}`,
        "response",
        responseId,
        typeof reason === "string" ? reason.slice(0, 500) : null,
      );
    }
    return json(response, 200, { ok: true });
  }
  const pinMatch = pathName.match(/^\/api\/admin\/posts\/(\d+)\/pin$/);
  if (method === "PATCH" && pinMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    const { isPinned } = await readJSON(request);
    const postId = Number(pinMatch[1]);
    const targetPost = db.prepare("SELECT id, community_id FROM posts WHERE id = ?").get(postId);
    if (!targetPost) return error(response, 404, "Không tìm thấy bài đăng.");

    const comm = targetPost.community_id != null
      ? db.prepare("SELECT id, creator_id, status FROM communities WHERE id = ?").get(targetPost.community_id)
      : null;
    if (comm && comm.status === "dissolving") {
      return error(response, 400, "Cộng đồng đang giải tán, không thể ghim bài.");
    }
    const allowed = isAdmin(user) || (comm && canManageCommunity(comm, user));
    if (!allowed) {
      return error(response, 403, "Chỉ Ban điều hành cộng đồng hoặc TA/Admin mới có quyền này.");
    }
    if (isPinned) {
      const currentPinned = targetPost.community_id != null
        ? db.prepare("SELECT COUNT(*) AS count FROM posts WHERE is_pinned = 1 AND community_id = ? AND id != ? AND status = 'visible'").get(targetPost.community_id, postId)
        : db.prepare("SELECT COUNT(*) AS count FROM posts WHERE is_pinned = 1 AND community_id IS NULL AND id != ? AND status = 'visible'").get(postId);
      if (currentPinned && currentPinned.count >= 3) {
        return error(response, 400, "Chỉ được ghim tối đa 3 bài đăng cùng lúc trong phạm vi này. Vui lòng bỏ ghim bài khác trước.");
      }
    }
    const changed = db
      .prepare(
        "UPDATE posts SET is_pinned=?, updated_at=CURRENT_TIMESTAMP WHERE id=?",
      )
      .run(isPinned ? 1 : 0, postId);
    if (!changed.changes)
      return error(response, 404, "Không tìm thấy bài đăng.");
    return json(response, 200, { ok: true });
  }
  const topicReviewMatch = pathName.match(
    /^\/api\/admin\/topics\/(\d+)\/review$/,
  );
  if (method === "PATCH" && topicReviewMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const { action } = await readJSON(request);
    const id = Number(topicReviewMatch[1]);
    const topic = db.prepare("SELECT id FROM topics WHERE id=?").get(id);
    if (!topic) return error(response, 404, "Không tìm thấy chủ đề.");
    if (action === "approve") {
      db.prepare("UPDATE topics SET status='approved' WHERE id=?").run(id);
    } else if (action === "reject") {
      db.prepare("DELETE FROM topics WHERE id=?").run(id);
    } else {
      return error(response, 400, "Action không hợp lệ");
    }
    db.prepare(
      "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
    ).run(
      user.id,
      `topic_${action}`,
      "topic",
      id,
      null,
    );
    return json(response, 200, { ok: true });
  }
  const documentReviewMatch = pathName.match(
    /^\/api\/admin\/documents\/(\d+)\/review$/,
  );
  if (method === "PATCH" && documentReviewMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const { status, reason } = await readJSON(request);
    if (!["approved", "rejected"].includes(status))
      return error(response, 400, "Trạng thái duyệt không hợp lệ.");
    const id = Number(documentReviewMatch[1]);
    const doc = db
      .prepare("SELECT submitted_by, title FROM documents WHERE id=?")
      .get(id);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");
    db.prepare(
      "UPDATE documents SET status=?,reviewed_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?",
    ).run(status, user.id, id);
    if (status === "approved") {
      recordContribution(
        doc.submitted_by,
        "document_approved",
        5,
        "document",
        id,
      );
      try {
        if (doc.submitted_by !== user.id) {
          createNotification(
            doc.submitted_by,
            "activity",
            "document",
            "Tài liệu được duyệt",
            `Tài liệu "${doc.title ? doc.title.substring(0, 45) : ''}" của bạn đã được duyệt thành công`,
            `#doc/${id}`,
            user.id
          );
        }
      } catch (e) {
        console.error("[Notif Hook Doc Approved]", e.message);
      }
    }
    db.prepare(
      "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
    ).run(
      user.id,
      `document_${status}`,
      "document",
      id,
      typeof reason === "string" ? reason.slice(0, 500) : null,
    );
    return json(response, 200, { ok: true });
  }
  const deleteDocMatch = pathName.match(
    /^\/api\/admin\/documents\/(\d+)$/,
  );
  if (method === "DELETE" && deleteDocMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const id = Number(deleteDocMatch[1]);
    const doc = db.prepare("SELECT id FROM documents WHERE id=?").get(id);
    if (!doc) return error(response, 404, "Không tìm thấy tài liệu.");
    db.prepare("DELETE FROM saved_documents WHERE document_id=?").run(id);
    db.prepare("DELETE FROM document_comments WHERE document_id=?").run(id);
    db.prepare("DELETE FROM post_documents WHERE document_id=?").run(id);
    db.prepare("UPDATE posts SET document_id=NULL WHERE document_id=?").run(id);
    db.prepare("DELETE FROM documents WHERE id=?").run(id);
    db.prepare(
      "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
    ).run(user.id, "document_deleted", "document", id, "Xóa tài liệu");
    return json(response, 200, { ok: true });
  }
  if (method === "POST" && pathName === "/api/admin/contributions/adjust") {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    if (!isSuperAdmin(user))
      return error(response, 403, "Chỉ TA/Admin mới có quyền này.");
    const { userId, points, reason } = await readJSON(request);
    if (
      !Number.isInteger(userId) ||
      !Number.isInteger(points) ||
      points === 0 ||
      Math.abs(points) > 1000 ||
      typeof reason !== "string" ||
      reason.trim().length < 5
    )
      return error(
        response,
        400,
        "Điều chỉnh điểm cần có người nhận, giá trị hợp lệ và lý do rõ ràng.",
      );
    const target = db.prepare("SELECT id FROM users WHERE id=?").get(userId);
    if (!target) return error(response, 404, "Không tìm thấy tài khoản.");
    recordContribution(
      userId,
      "admin_adjustment",
      points,
      "user",
      userId,
      reason.trim().slice(0, 500),
    );
    db.prepare(
      "INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)",
    ).run(
      user.id,
      "contribution_adjusted",
      "user",
      userId,
      reason.trim().slice(0, 500),
    );
    return json(response, 200, { ok: true });
  }

  if (method === "GET" && pathName === "/api/app-version") {
    return json(response, 200, {
      ok: true,
      version: APP_VERSION,
      buildId: APP_BUILD_ID,
      changelog: getAppChangelog(APP_VERSION),
      serverTime: new Date().toISOString()
    });
  }

  if (method === "GET" && pathName === "/api/changelog") {
    const targetVersion = (url.searchParams.get("version") || APP_VERSION).trim();
    return json(response, 200, {
      ok: true,
      version: targetVersion,
      currentVersion: APP_VERSION,
      changelog: getAppChangelog(targetVersion)
    });
  }

  if (method === "POST" && pathName === "/api/admin/changelog") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!isAdmin(user) && !isSuperAdmin(user)) {
      return error(response, 403, "Chỉ Quản trị viên mới có quyền cập nhật nhật ký phiên bản.");
    }
    const body = await readJSON(request);
    const targetVersion = String(body.version || APP_VERSION).trim();
    const changelogText = String(body.changelog || body.text || "").trim() || "Nâng cao trải nghiệm người dùng";
    try {
      db.prepare(`
        INSERT INTO kv_store (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(`app_changelog_${targetVersion}`, changelogText);
      if (targetVersion === APP_VERSION) {
        db.prepare(`
          INSERT INTO kv_store (key, value)
          VALUES ('app_changelog', ?)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `).run(changelogText);
      }
    } catch (e) {
      return error(response, 500, "Lỗi khi lưu nhật ký phiên bản: " + e.message);
    }
    return json(response, 200, {
      ok: true,
      version: targetVersion,
      currentVersion: APP_VERSION,
      changelog: changelogText
    });
  }

  if (method === "GET" && pathName === "/api/admin/password-resets") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;

    db.prepare(
      "DELETE FROM password_resets WHERE datetime(expires_at) < datetime('now') OR status != 'pending'",
    ).run();

    const rows = db
      .prepare(
        `SELECT 
          pr.id,
          pr.user_id,
          pr.email,
          pr.code,
          pr.status,
          pr.expires_at,
          pr.created_at,
          pr.used_at,
          u.display_name,
          u.student_id,
          u.real_name,
          u.class_name,
          u.role
        FROM password_resets pr
        JOIN users u ON u.id = pr.user_id
        WHERE pr.status = 'pending' AND datetime(pr.expires_at) >= datetime('now')
        ORDER BY pr.id DESC
        LIMIT 100`,
      )
      .all();

    const pendingCount = db
      .prepare(
        "SELECT count(*) as count FROM password_resets WHERE status='pending' AND datetime(expires_at) >= datetime('now')",
      )
      .get().count;

    return json(response, 200, {
      requests: rows,
      pendingCount: Number(pendingCount),
    });
  }

  if (method === "POST" && pathName === "/api/admin/password-resets/revoke") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;
    if (!requireCsrf(request, response, user)) return;

    const { id } = await readJSON(request);
    db.prepare("DELETE FROM password_resets WHERE id=?").run(id);

    return json(response, 200, {
      ok: true,
      message: "Đã hủy và xóa mã xác thực này thành công.",
    });
  }

  if (method === "GET" && pathName === "/api/admin/hidden") {
    const user = requireUser(request, response);
    if (!user || !isAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;

    const hiddenPosts = db.prepare(`
      SELECT p.id, p.title, p.content, p.topic, p.author_id, p.updated_at, p.created_at,
             u.display_name as author_name, u.role as author_role, u.student_id
      FROM posts p
      JOIN users u ON u.id = p.author_id
      WHERE p.status = 'hidden'
      ORDER BY p.updated_at DESC
    `).all();

    const hiddenResponses = db.prepare(`
      SELECT r.id, r.post_id, r.content, r.author_id, r.updated_at, r.created_at,
             u.display_name as author_name, u.role as author_role, u.student_id,
             p.title as post_title
      FROM responses r
      JOIN users u ON u.id = r.author_id
      LEFT JOIN posts p ON p.id = r.post_id
      WHERE r.status = 'hidden'
      ORDER BY r.updated_at DESC
    `).all();

    return json(response, 200, {
      posts: hiddenPosts.map(p => ({
        id: p.id,
        type: 'post',
        title: p.title,
        excerpt: p.content.slice(0, 160),
        topic: p.topic,
        authorName: p.author_name,
        authorRole: p.author_role,
        studentId: p.student_id,
        createdAt: p.created_at,
        hiddenAt: p.updated_at || p.created_at
      })),
      responses: hiddenResponses.map(r => ({
        id: r.id,
        type: 'response',
        postId: r.post_id,
        postTitle: r.post_title || `Bài viết #${r.post_id}`,
        content: r.content,
        excerpt: r.content.replace(/<[^>]*>/g, '').slice(0, 160),
        authorName: r.author_name,
        authorRole: r.author_role,
        studentId: r.student_id,
        createdAt: r.created_at,
        hiddenAt: r.updated_at || r.created_at
      }))
    });
  }

  if (method === "POST" && pathName === "/api/admin/handbook/special-quest/reroll") {
    const user = requireUser(request, response);
    if (!user) return;
    if (user.role !== "admin") return error(response, 403, "Chỉ quản trị viên mới có thể đổi nhiệm vụ kiểm thử.");
    if (!requireCsrf(request, response, user)) return;
    try {
      const cycle = handbook.rerollSpecialQuestCycle(db);
      return json(response, 200, { success: true, quest: { key: cycle.quest_key, label: cycle.label, target: cycle.target, reward: cycle.reward, endsAt: cycle.ends_at } });
    } catch (e) {
      console.error("[Admin special quest reroll]", e);
      return error(response, 500, "Không thể đổi nhiệm vụ kiểm thử.");
    }
  }

  if (method === "GET" && pathName === "/api/admin/trash") {
    const user = requireUser(request, response);
    if (!user || !isAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;

    cleanupExpiredTrash();

    const deletedPosts = db.prepare(`
      SELECT p.id, p.title, p.content, p.topic, p.author_id, p.deleted_at, p.created_at,
             u.display_name as author_name, u.role as author_role, u.student_id
      FROM posts p
      JOIN users u ON u.id = p.author_id
      WHERE p.status = 'deleted'
      ORDER BY p.deleted_at DESC
    `).all();

    const deletedResponses = db.prepare(`
      SELECT r.id, r.post_id, r.content, r.author_id, r.deleted_at, r.created_at,
             u.display_name as author_name, u.role as author_role, u.student_id,
             p.title as post_title
      FROM responses r
      JOIN users u ON u.id = r.author_id
      LEFT JOIN posts p ON p.id = r.post_id
      WHERE r.status = 'deleted'
      ORDER BY r.deleted_at DESC
    `).all();

    return json(response, 200, {
      posts: deletedPosts.map(p => ({
        id: p.id,
        type: 'post',
        title: p.title,
        excerpt: p.content.slice(0, 160),
        topic: p.topic,
        authorName: p.author_name,
        authorRole: p.author_role,
        studentId: p.student_id,
        createdAt: p.created_at,
        deletedAt: p.deleted_at || p.created_at
      })),
      responses: deletedResponses.map(r => ({
        id: r.id,
        type: 'response',
        postId: r.post_id,
        postTitle: r.post_title || `Bài viết #${r.post_id}`,
        content: r.content,
        excerpt: r.content.replace(/<[^>]*>/g, '').slice(0, 160),
        authorName: r.author_name,
        authorRole: r.author_role,
        studentId: r.student_id,
        createdAt: r.created_at,
        deletedAt: r.deleted_at || r.created_at
      }))
    });
  }

  if (method === "POST" && pathName === "/api/admin/trash/restore") {
    const user = requireUser(request, response);
    if (!user || !isAdmin(user))
      return user
        ? error(response, 403, "Chỉ TA/Admin mới có quyền này.")
        : undefined;
    if (!requireCsrf(request, response, user)) return;

    const { type, id } = await readJSON(request);
    const targetId = Number(id);
    if (!['post', 'response'].includes(type) || !targetId) {
      return error(response, 400, "Dữ liệu yêu cầu không hợp lệ.");
    }

    if (type === 'post') {
      const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(targetId);
      if (!post) return error(response, 404, "Không tìm thấy bài viết.");
      db.prepare("UPDATE posts SET status = 'visible', deleted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(targetId);
      const postRestore = resolveSymmetryPoints(post.author_id, "post", targetId, ["post_deleted", "post_hidden"], 3, true);
      recordContribution(
        post.author_id,
        'post_restored',
        postRestore,
        'post',
        targetId,
        'Admin khôi phục bài đăng từ thùng rác'
      );
      const relatedResponses = db.prepare("SELECT id, author_id, parent_id FROM responses WHERE post_id = ? AND status = 'deleted'").all(targetId);
      for (const r of relatedResponses) {
        db.prepare("UPDATE responses SET status = 'visible', deleted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(r.id);
        const respRestore = resolveSymmetryPoints(r.author_id, "response", r.id, ["response_deleted", "response_hidden"], r.parent_id ? 1 : 2, true);
        recordContribution(
          r.author_id,
          'response_restored',
          respRestore,
          'response',
          r.id,
          'Khôi phục bình luận do bài viết gốc được phục hồi'
        );
      }
      db.prepare("INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)").run(
        user.id,
        'post_restored',
        'post',
        targetId,
        'Khôi phục bài đăng từ thùng rác'
      );
      return json(response, 200, { ok: true, message: "Đã khôi phục bài đăng thành công." });
    } else {
      const resp = db.prepare("SELECT * FROM responses WHERE id = ?").get(targetId);
      if (!resp) return error(response, 404, "Không tìm thấy phản hồi.");

      const parentPost = db.prepare("SELECT status FROM posts WHERE id = ?").get(resp.post_id);
      if (parentPost && parentPost.status === 'deleted') {
        return error(response, 400, "Không thể khôi phục bình luận vì bài đăng gốc đang nằm trong thùng rác. Vui lòng khôi phục bài đăng trước.");
      }

      db.prepare("UPDATE responses SET status = 'visible', deleted_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(targetId);
      const respRestore = resolveSymmetryPoints(resp.author_id, "response", targetId, ["response_deleted", "response_hidden"], resp.parent_id ? 1 : 2, true);
      recordContribution(
        resp.author_id,
        'response_restored',
        respRestore,
        'response',
        targetId,
        'Admin khôi phục phản hồi từ thùng rác'
      );
      db.prepare("INSERT INTO audit_logs(actor_id,action,subject_type,subject_id,reason) VALUES (?,?,?,?,?)").run(
        user.id,
        'response_restored',
        'response',
        targetId,
        'Khôi phục bình luận từ thùng rác'
      );
      return json(response, 200, { ok: true, message: "Đã khôi phục phản hồi thành công." });
    }
  }

  if (method === "GET" && pathName === "/api/competition/status") {
    const user = sessionFrom(request);
    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const studentClass = user ? getUserArenaClass(user) : null;
    const track = (studentClass === "TD") ? "free" : "main";
    const isFree = (track === "free");
    const timeState = getCompetitionTimeState(vnNow, comp, track);

    let userStatus = {
      authenticated: false,
      requiresStudentId: false,
      arenaClass: null,
      attemptsUsed: 0,
      maxAttempts: getArenaPhaseMaxAttempts(comp, timeState.phase || 1),
      unlockedAttempts: getArenaUnlockedAttempts(comp, timeState.phase || 1, vnNow),
      canPlay: false,
      bestScore: 0,
      hasPlayedPhase: false
    };

    if (user) {
      const phaseToQuery = timeState.phase || 1;
      const phaseMaxAttempts = getArenaPhaseMaxAttempts(comp, phaseToQuery);
      const phaseRes = db.prepare(
        "SELECT best_score, attempts_used FROM competition_phase_results WHERE user_id = ? AND competition_id = ? AND phase = ?"
      ).get(user.id, comp.id, phaseToQuery);

      const attemptsUsed = phaseRes?.attempts_used || 0;
      const unlockedAttempts = getArenaUnlockedAttempts(comp, phaseToQuery, vnNow);
      const bestScore = phaseRes?.best_score || 0;
      const hasPlayedPhase = attemptsUsed > 0;
      const isPrivileged = Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));
      const arenaClass = getUserArenaClass(user);
      const requiresStudentId = Boolean(!isPrivileged && !arenaClass);
      const canPlay = !requiresStudentId && timeState.isReady && attemptsUsed < unlockedAttempts &&
        canUseArenaAttempts(comp, phaseToQuery, vnNow, timeState, isSuperAdmin(user));

      userStatus = {
        authenticated: true,
        requiresStudentId,
        arenaClass,
        attemptsUsed,
        maxAttempts: phaseMaxAttempts,
        unlockedAttempts,
        canPlay,
        bestScore,
        hasPlayedPhase
      };
    }

    const isPrivileged = Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));
    const compWeekNumber = isFree ? (comp.free_week_number || 1) : comp.week_number;
    const compTopicName = isFree ? (comp.free_topic_name || comp.topic_name) : comp.topic_name;
    const compPhase1 = isFree ? (comp.free_phase1_topic || comp.phase1_topic) : comp.phase1_topic;
    const compPhase2 = isFree ? (comp.free_phase2_topic || comp.phase2_topic) : comp.phase2_topic;
    const compPhase3 = isFree ? (comp.free_phase3_topic || comp.phase3_topic) : comp.phase3_topic;
    const compPaused = isFree ? Boolean(comp.free_is_paused) : Boolean(comp.is_paused);

    return json(response, 200, {
      ok: true,
      requiresStudentId: Boolean(user && !isPrivileged && !userStatus.arenaClass),
      arenaClass: userStatus.arenaClass,
      isPrivilegedArena: isPrivileged,
      resultsVersion: competitionResultsVersion,
      serverTime: vnNow.toISOString(),
      serverTimestampMs: getVietnamTimestampMs(),
      isSimulated: simulatedTimeOffsetMs !== 0,
      week: {
        id: comp.id,
        weekKey: comp.week_key,
        weekNumber: compWeekNumber,
        startDate: comp.start_date,
        endDate: comp.end_date,
        topicName: compTopicName,
        phase1Topic: compPhase1,
        phase2Topic: compPhase2,
        phase3Topic: compPhase3,
        status: comp.status,
        isPaused: compPaused,
        track
      },
      ...timeState,
      isArenaPaused: compPaused,
      track,
      ...getDynamicArenaSeasonMeta(),
      userStatus
    });
  }

  if (method==="POST" && pathName==="/api/competition/as1-claim") {
    const user=requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return;
    const season=ARENA_SEASONS.find(s=>s.code==="AS1");
    const start=toSqlUtcDateTime(season.startMs), end=toSqlUtcDateTime(season.endExclusiveMs);
    const key="as1_receipt_"+user.id;
    let items=[];
    db.exec("BEGIN IMMEDIATE");
    try {
      const rank=arenaSeasonRows(start,end,false).findIndex(r=>r.userId===user.id)+1;
      const status=as1Reward(user,rank,season);
      if(status!=="available"){
        db.exec("ROLLBACK");
        return status==="settled"?json(response,200,{claimed:true,limitedItems:getUserLimitedItemsStatus(user.id),items:readSeasonReceipt(user.id)}):error(response,403,"Bạn chưa đủ điều kiện nhận thưởng mùa AS1.");
      }
      const permanent="2099-12-31T23:59:59.000Z";
      const expiry=new Date(Date.now()+30*86400000).toISOString();
      const plays=db.prepare("SELECT count(*) n FROM competition_sessions WHERE user_id=? AND status IN ('completed','expired') AND coalesce(finished_at,created_at)>=? AND coalesce(finished_at,created_at)<?").get(user.id,start,end).n;
      if (plays>=2) {
        grantLimitedDecorWithExpiry(user.id,"cover",season.coverId,expiry);
        grantStudyBackgroundWithExpiry(user.id,season.studyBgKey,expiry);
      }
      if(rank && rank<=20) grantStudyBackgroundWithExpiry(user.id,season.studyBgKey,permanent);
      if(rank && rank<=10) grantLimitedDecorWithExpiry(user.id,"cover",season.coverId,permanent);
      if(rank && rank<=3) grantLimitedDecorWithExpiry(user.id,"frame",season.frameId,permanent);
      const top20=rank>0 && rank<=20;
      const top10=top20 && rank<=10;
      const details=(type,forever)=>({name:type+" · Chinh phục bầu trời",duration:forever?"Vĩnh viễn":"30 ngày",expiresAt:forever?null:expiry});
      if(plays>=2 || top20) items.push(details("Hình nền Phòng tự học",top20));
      if(plays>=2 || top10) items.push(details("Ảnh bìa Namecard",top10));
      if(rank>0 && rank<=3) items.push(details("Khung Namecard",true));
      db.prepare("INSERT INTO kv_store(key,value) VALUES(?,?)").run(key,JSON.stringify(items));
      createNotification(user.id,"activity","arena","Đã nhận thưởng mùa AS1",items.map(item=>item.name+" ("+item.duration+")").join(" · "),"#arena",null);
      db.exec("COMMIT");
    } catch(err){db.exec("ROLLBACK");throw err;}
    return json(response,200,{claimed:true,items,limitedItems:getUserLimitedItemsStatus(user.id)});
  }
  if (method === "GET" && pathName === "/api/competition/as1-recap") {
    const user = sessionFrom(request);
    const season = ARENA_SEASONS.find(s=>s.code==="AS1");
    const rows = arenaSeasonRows(toSqlUtcDateTime(season.startMs),toSqlUtcDateTime(season.endExclusiveMs),false);
    const mine = user ? rows.findIndex(r=>r.userId===user.id) : -1;
    const entry = (r,i)=>({rank:i+1,userId:r.userId,displayName:r.name,score:r.periodScore,
      avatar:r.avatar,initials:r.avatar||getAvatarEmoji(r.name),role:r.role,coverImage:r.coverImage,
      namecardFrame:r.namecardFrame,streakTier:getAuthorStreakTier(r.userId)});
    response.setHeader("Cache-Control","private, no-store");
    return json(response,200,{reward:as1Reward(user,mine+1,season),items:user?readSeasonReceipt(user.id):[],count:rows.length,top:rows.slice(0,20).map(entry),
      me:mine<0 ? null : entry(rows[mine],mine)});
  }

  if (method === "GET" && pathName === "/api/competition/overview") {
    const user = sessionFrom(request);
    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const studentClass = user ? getUserArenaClass(user) : null;
    const track = (studentClass === "TD") ? "free" : "main";
    const isFree = (track === "free");
    const paused = isFree ? Boolean(comp && comp.free_is_paused) : Boolean(comp && comp.is_paused);
    if (paused && (!user || user.role !== "admin")) {
      return json(response, 200, { ok: true, isArenaPaused: true, locked: true, track });
    }
    const timeState = getCompetitionTimeState(vnNow, comp, track);

    const p1Topic = isFree ? (comp.free_phase1_topic || comp.phase1_topic) : comp.phase1_topic;
    const p2Topic = isFree ? (comp.free_phase2_topic || comp.phase2_topic) : comp.phase2_topic;
    const p3Topic = isFree ? (comp.free_phase3_topic || comp.phase3_topic) : comp.phase3_topic;

    let userSummary = null;
    let userStatus = null;
    let defaultAvailablePhase = null;
    const curPhase = timeState.phase || 1;
    let phasesStatus = [p1Topic, p2Topic, p3Topic].map((topic, index) => {
      const phase = index + 1;
      return {
        phase,
        name: `Chặng ${phase}`,
        days: ["Thứ Hai – Thứ Ba", "Thứ Tư – Thứ Năm", "Thứ Sáu – Thứ Bảy"][index],
        topic,
        attemptsUsed: 0,
        maxAttempts: getArenaPhaseMaxAttempts(comp, phase),
        unlockedAttempts: getArenaUnlockedAttempts(comp, phase, vnNow),
        isCurrent: curPhase === phase && !timeState.isSunday,
        isAvailable: canUseArenaAttempts(comp, phase, vnNow, timeState),
        isCompleted: false,
        bestScore: 0
      };
    });

    if (user) {

      const activeSession = db.prepare(
        "SELECT * FROM competition_sessions WHERE user_id = ? AND competition_id = ? AND status = 'in_progress'"
      ).get(user.id, comp.id);

      let hasActiveSession = false;
      let activePhase = curPhase;
      let activeRemaining = 0;
      let activeQuestionIndex = 1;
      let isPaused = false;
      let exitCount = 0;

      if (activeSession) {
        const nowMs = getVietnamTimestampMs();
        const syncState = syncUnpausedSessionTimeout(activeSession, user.id, nowMs);
        if (!syncState.expired && syncState.remaining > 0) {
          hasActiveSession = true;
          activePhase = syncState.session.phase;
          activeRemaining = syncState.remaining;
          activeQuestionIndex = syncState.session.current_question_index || 1;
          isPaused = Boolean(syncState.session.is_paused);
          exitCount = syncState.session.exit_count || 0;
        }
      }

      const pResults = db.prepare(
        `SELECT r.phase, r.best_score, r.attempts_used,
          COALESCE(s.on_time_bonus, r.on_time_bonus, 0) AS official_on_time_bonus
        FROM competition_phase_results r LEFT JOIN competition_sessions s ON s.id = r.best_session_id
        WHERE r.user_id = ? AND r.competition_id = ?`
      ).all(user.id, comp.id);

      const p1Row = pResults.find(r => r.phase === 1);
      const p2Row = pResults.find(r => r.phase === 2);
      const p3Row = pResults.find(r => r.phase === 3);

      const p1 = p1Row?.best_score || 0;
      const p2 = p2Row?.best_score || 0;
      const p3 = p3Row?.best_score || 0;

      let phasesParticipated = 0;
      if (p1 > 0 || (p1Row && p1Row.attempts_used > 0)) phasesParticipated++;
      if (p2 > 0 || (p2Row && p2Row.attempts_used > 0)) phasesParticipated++;
      if (p3 > 0 || (p3Row && p3Row.attempts_used > 0)) phasesParticipated++;

      let bonusPoints = 0;
      if (phasesParticipated === 1) bonusPoints = 1;
      else if (phasesParticipated === 2) bonusPoints = 3;
      else if (phasesParticipated >= 3) bonusPoints = 5;

      const p1Bonus = p1Row?.official_on_time_bonus || 0;
      const p2Bonus = p2Row?.official_on_time_bonus || 0;

      const totalOnTimeBonus = p1Bonus + p2Bonus;
      const weeklyTotal = p1 + p2 + p3;

      userSummary = {
        phase1Score: p1,
        phase2Score: p2,
        phase3Score: p3,
        weeklyTotal,
        totalOnTimeBonus,
        phasesParticipated,
        bonusPoints
      };

      const completedRows = db.prepare(`
        SELECT phase, COUNT(*) AS count FROM competition_sessions
        WHERE user_id = ? AND competition_id = ? AND status IN ('completed', 'expired')
        GROUP BY phase
      `).all(user.id, comp.id);

      phasesStatus = phasesStatus.map(phaseStatus => {
        const { phase, maxAttempts, unlockedAttempts } = phaseStatus;
        const result = pResults.find(row => row.phase === phase);
        const attemptsUsed = Math.max(result?.attempts_used || 0, completedRows.find(row => row.phase === phase)?.count || 0);
        const hasActive = hasActiveSession && activePhase === phase;
        const canUse = canUseArenaAttempts(comp, phase, vnNow, timeState, isSuperAdmin(user));
        const isOnTime = canUse && isPhaseOnTimeWindow(comp, phase, vnNow);
        return {
          ...phaseStatus,
          attemptsUsed,
          availableAttempts: canUse ? Math.max(0, unlockedAttempts - attemptsUsed) : 0,
          isCompleted: attemptsUsed >= maxAttempts,
          score: result?.best_score ?? 0,
          bestScore: result?.best_score ?? 0,
          isAvailable: canUse && (hasActive || (!hasActiveSession && attemptsUsed < unlockedAttempts)),
          isCatchUp: canUse && phase <= 2 && !isOnTime,
          isOnTime,
          onTimeBonusEligible: isOnTime ? 50 : 0,
          onTimeBonusEarned: [p1Bonus, p2Bonus, 0][phase - 1],
          hasActive,
          activeRemaining: hasActive ? activeRemaining : 0
        };
      });

      const current = phasesStatus[curPhase - 1];
      const resume = phasesStatus.find(phase => phase.hasActive && phase.isAvailable);
      defaultAvailablePhase = resume?.phase || (current.isAvailable ? current.phase : null) ||
        phasesStatus.find(phase => phase.isAvailable)?.phase || null;

      userStatus = {
        attemptsUsed: current.attemptsUsed,
        maxAttempts: current.maxAttempts,
        unlockedAttempts: current.unlockedAttempts,
        hasActiveSession,
        activePhase,
        activeRemaining,
        activeQuestionIndex,
        isPaused,
        exitCount,
        defaultAvailablePhase,
        phasesStatus,
        totalOnTimeBonus,
        bestScore: (curPhase === 1 ? p1 : (curPhase === 2 ? p2 : p3))
      };
    }

    let userWeeklyReward = null;
    if (user) {
      try {
        userWeeklyReward = db.prepare(
          "SELECT * FROM competition_weekly_rewards WHERE competition_id = ? AND user_id = ?"
        ).get(comp.id, user.id) || null;
      } catch (e) { }
    }

    const isPrivileged = Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));
    const arenaClass = user ? getUserArenaClass(user) : null;
    const requiresStudentId = Boolean(user && !isPrivileged && !arenaClass);

    return json(response, 200, {
      ok: true,
      requiresStudentId,
      arenaClass,
      resultsVersion: competitionResultsVersion,
      week: {
        ...comp,
        week_number: isFree ? (comp.free_week_number || 1) : comp.week_number,
        topic_name: isFree ? (comp.free_topic_name || comp.topic_name) : comp.topic_name,
        phase1_topic: p1Topic,
        phase2_topic: p2Topic,
        phase3_topic: p3Topic,
        is_paused: paused,
        track
      },
      phase: timeState.phase,
      isSunday: Boolean(timeState.isSunday),
      timeState,
      userSummary,
      userStatus: userStatus ? { ...userStatus, requiresStudentId, arenaClass } : null,
      userWeeklyReward,
      totalOnTimeBonus: userStatus?.totalOnTimeBonus ?? userSummary?.totalOnTimeBonus ?? 0,
      defaultAvailablePhase,
      phasesStatus,
      isArenaPaused: paused,
      track,
      ...getDynamicArenaSeasonMeta()
    });
  }

  if (method === "GET" && pathName === "/api/competition/practice/questions") {
    const user = requireUser(request, response);
    if (!user) return;

    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const studentClass = getUserArenaClass(user);
    const track = (studentClass === "TD") ? "free" : "main";
    const isPaused = (track === "free") ? Boolean(comp && comp.free_is_paused) : Boolean(comp && comp.is_paused);
    if (comp && isPaused && user.role !== "admin") {
      return error(response, 403, "Đấu trường tạm ngưng hoạt động trong tuần này. Hãy chờ thông báo mới nhất từ Quản trị viên về các tuần thi đấu tiếp theo nhé!");
    }

    if (!isVLUEmail(user) && user.role !== "member") {
      return error(response, 403, "Tài khoản của bạn không có quyền tham gia Đấu trường Arena.");
    }

    const isPrivileged = Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));
    const requestedCompId = Number(url.searchParams.get("competitionId") || 0);
    let practiceComp = null;
    if (requestedCompId > 0) {
      const candidate = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(requestedCompId);
      if (candidate && (candidate.status === "concluded" || candidate.id < comp.id || isPrivileged)) {
        practiceComp = candidate;
      }
    }
    const timeState = getCompetitionTimeState(vnNow, comp, track);
    if (!practiceComp) {
      if (timeState.isSunday || timeState.isPracticeWindow || isPrivileged) {
        practiceComp = (timeState.isPracticeWindow && !timeState.isSunday)
          ? (db.prepare("SELECT * FROM weekly_competitions WHERE id < ? ORDER BY id DESC LIMIT 1").get(comp.id) || comp)
          : comp;
      } else {
        // Allow practicing any concluded past week anytime (even off-season or mid-week).
        practiceComp = db.prepare("SELECT * FROM weekly_competitions WHERE status = 'concluded' ORDER BY id DESC LIMIT 1").get()
          || db.prepare("SELECT * FROM weekly_competitions WHERE id < ? ORDER BY id DESC LIMIT 1").get(comp.id);
      }
    }
    if (!practiceComp) {
      return error(response, 403, "Chế độ luyện tập và xem đáp án mở từ Chủ Nhật 12:00 đến Thứ Hai 10:00.");
    }
    if (!isPrivileged) {
      const arenaClass = getUserArenaClass(user);
      if (!arenaClass) {
        return json(response, 403, {
          ok: false,
          requiresStudentId: true,
          error: "Bạn cần cập nhật mã số sinh viên trước khi tham gia Arena"
        });
      }
    }

    const targetPhase = Math.max(1, Math.min(3, parseInt(url.searchParams.get("phase") || "1", 10)));
    const pCacheKey = `practice:${practiceComp.id}:${targetPhase}:${track}:${competitionResultsVersion}`;
    const cachedPractice = arenaCacheGet(pCacheKey);
    if (cachedPractice) return json(response, 200, cachedPractice);

    const phaseTopic = (track === "free")
      ? ((targetPhase === 1 ? practiceComp.free_phase1_topic : targetPhase === 2 ? practiceComp.free_phase2_topic : practiceComp.free_phase3_topic) || practiceComp.free_topic_name || practiceComp.topic_name)
      : (practiceComp[`phase${targetPhase}_topic`] || practiceComp.topic_name || "Nội dung câu hỏi chuyên đề");

    let questions = db.prepare(
      "SELECT id, question_index, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, hint FROM competition_questions WHERE competition_id = ? AND phase = ? AND track = ? ORDER BY question_index ASC"
    ).all(practiceComp.id, targetPhase, track);

    if (questions.length === 0 && track === "free") {
      seedSampleCompetitionQuestions(practiceComp.id, "free");
      questions = db.prepare(
        "SELECT id, question_index, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, hint FROM competition_questions WHERE competition_id = ? AND phase = ? AND track = ? ORDER BY question_index ASC"
      ).all(practiceComp.id, targetPhase, track);
    }

    const payload = {
      ok: true,
      mode: "practice",
      competitionId: practiceComp.id,
      weekKey: practiceComp.week_key,
      phase: targetPhase,
      phaseTopic,
      weekTopic: practiceComp.topic_name,
      questions: questions.map(q => {
        const unifiedExp = String(q.explanation || q.hint || "").trim();
        return {
          id: q.id,
          questionIndex: q.question_index,
          questionText: q.question_text,
          optionA: q.option_a,
          optionB: q.option_b,
          optionC: q.option_c,
          optionD: q.option_d || null,
          correctOption: q.correct_option,
          hint: q.hint || "",
          explanation: unifiedExp
        };
      })
    };
    arenaCacheSet(pCacheKey, payload);
    return json(response, 200, payload);
  }

  if (method === "GET" && pathName === "/api/competition/dashboard") {
    const user = requireUser(request, response);
    if (!user) return;
    const vnNow = getVietnamNow();
    const isPrivileged = Boolean(user.role === "admin" || user.role === "ta" || user.role === "lecturer");

    const agg = db.prepare(`
      SELECT
        COUNT(*) as totalSessions,
        COALESCE(SUM(correct_count), 0) as totalCorrect,
        COALESCE(MAX(total_score), 0) as bestScore,
        COALESCE(SUM(total_score), 0) as totalScore,
        COALESCE(SUM(time_points), 0) as totalTimePoints,
        COUNT(DISTINCT competition_id) as weeksParticipated
      FROM competition_sessions
      WHERE user_id = ? AND status = 'completed'
    `).get(user.id) || {};

    const totalQRow = db.prepare(`
      SELECT COUNT(*) as totalQuestions
      FROM competition_answers ca
      JOIN competition_sessions cs ON cs.id = ca.session_id
      WHERE cs.user_id = ? AND cs.status = 'completed'
    `).get(user.id);
    const totalQuestions = Number(totalQRow?.totalQuestions || 0);
    const totalCorrect = Number(agg.totalCorrect || 0);
    const accuracyPct = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

    const avgRawTimeRow = db.prepare(`
      SELECT AVG(CASE WHEN ca.raw_time_seconds > 0 THEN (60 - ca.raw_time_seconds) ELSE NULL END) as avgSec
      FROM competition_answers ca
      JOIN competition_sessions cs ON cs.id = ca.session_id
      WHERE cs.user_id = ? AND cs.status = 'completed'
    `).get(user.id);
    const avgSecondsPerQuestion = avgRawTimeRow?.avgSec != null ? Math.round(Number(avgRawTimeRow.avgSec) * 10) / 10 : null;

    const recentRows = db.prepare(`
      SELECT
        cs.id, cs.competition_id as competitionId, cs.phase, cs.attempt_number as attemptNumber,
        cs.correct_count as correctCount, cs.correct_points as correctPoints,
        cs.time_points as timePoints, cs.on_time_bonus as onTimeBonus,
        cs.total_score as totalScore, cs.finished_at as finishedAt,
        wc.week_key as weekKey, wc.topic_name as weekTopic, wc.status as compStatus,
        wc.phase1_topic as p1Topic, wc.phase2_topic as p2Topic, wc.phase3_topic as p3Topic,
        (SELECT COUNT(*) FROM competition_answers ca WHERE ca.session_id = cs.id) as questionCount
      FROM competition_sessions cs
      JOIN weekly_competitions wc ON wc.id = cs.competition_id
      WHERE cs.user_id = ? AND cs.status = 'completed'
      ORDER BY cs.finished_at DESC, cs.id DESC
      LIMIT 20
    `).all(user.id);

    const sessions = recentRows.map(r => {
      const compMeta = { id: r.competitionId, status: r.compStatus, week_key: r.weekKey };
      const phaseClosed = r.compStatus === "concluded" || (() => {
        try {
          const ts = getCompetitionTimeState(vnNow, compMeta, "main");
          return Boolean(ts.isSunday || ts.isPracticeWindow || Number(ts.currentPhase || 0) > Number(r.phase));
        } catch (_) { return false; }
      })();
      return {
        id: r.id,
        competitionId: r.competitionId,
        weekKey: r.weekKey,
        weekTopic: r.weekTopic || "",
        phase: r.phase,
        phaseTopic: r.phase === 1 ? r.p1Topic : r.phase === 2 ? r.p2Topic : r.p3Topic,
        attemptNumber: r.attemptNumber,
        correctCount: Number(r.correctCount || 0),
        questionCount: Number(r.questionCount || 10),
        correctPoints: Number(r.correctPoints || 0),
        timePoints: Number(r.timePoints || 0),
        onTimeBonus: Number(r.onTimeBonus || 0),
        totalScore: Number(r.totalScore || 0),
        finishedAt: r.finishedAt,
        canReview: Boolean(isPrivileged || phaseClosed)
      };
    });

    const practiceWeeks = db.prepare(`
      SELECT id, week_key as weekKey, topic_name as topicName, status
      FROM weekly_competitions
      WHERE status = 'concluded' OR id < (SELECT COALESCE(MAX(id), 0) FROM weekly_competitions)
      ORDER BY id DESC
      LIMIT 12
    `).all();

    return json(response, 200, {
      ok: true,
      summary: {
        totalSessions: Number(agg.totalSessions || 0),
        totalCorrect,
        totalQuestions,
        totalWrong: Math.max(0, totalQuestions - totalCorrect),
        accuracyPct,
        bestScore: Number(agg.bestScore || 0),
        totalScore: Number(agg.totalScore || 0),
        avgSecondsPerQuestion,
        weeksParticipated: Number(agg.weeksParticipated || 0)
      },
      sessions,
      practiceWeeks
    });
  }

  const sessionReviewMatch = pathName.match(/^\/api\/competition\/session\/(\d+)\/review$/);
  if (method === "GET" && sessionReviewMatch) {
    const user = requireUser(request, response);
    if (!user) return;
    const sid = Number(sessionReviewMatch[1]);
    const sess = db.prepare(`
      SELECT cs.*, wc.week_key as weekKey, wc.topic_name as weekTopic, wc.status as compStatus
      FROM competition_sessions cs
      JOIN weekly_competitions wc ON wc.id = cs.competition_id
      WHERE cs.id = ?
    `).get(sid);
    if (!sess) return error(response, 404, "Không tìm thấy phiên thi đấu.");
    const isPrivileged = Boolean(user.role === "admin" || user.role === "ta" || user.role === "lecturer");
    if (sess.user_id !== user.id && !isPrivileged) {
      return error(response, 403, "Bạn không có quyền xem bài làm này.");
    }
    if (sess.status !== "completed") {
      return error(response, 400, "Phiên thi chưa hoàn thành.");
    }
    const vnNow = getVietnamNow();
    const phaseClosed = sess.compStatus === "concluded" || (() => {
      try {
        const ts = getCompetitionTimeState(vnNow, { id: sess.competition_id, status: sess.compStatus, week_key: sess.weekKey }, "main");
        return Boolean(ts.isSunday || ts.isPracticeWindow || Number(ts.currentPhase || 0) > Number(sess.phase));
      } catch (_) { return false; }
    })();
    if (!isPrivileged && !phaseClosed) {
      return error(response, 403, "Xem lại bài làm sẽ mở sau khi chặng thi kết thúc.");
    }

    const ansRows = db.prepare(`
      SELECT ca.question_index as questionIndex, ca.is_correct as isCorrect, ca.history_json as historyJson,
             ca.raw_time_seconds as rawTimeSeconds, ca.time_points_awarded as timePointsAwarded,
             q.question_text as questionText, q.option_a as optionA, q.option_b as optionB,
             q.option_c as optionC, q.option_d as optionD, q.correct_option as correctOption,
             q.explanation, q.hint
      FROM competition_answers ca
      JOIN competition_questions q ON q.id = ca.question_id
      WHERE ca.session_id = ?
      ORDER BY ca.question_index ASC
    `).all(sid);

    return json(response, 200, {
      ok: true,
      session: {
        id: sess.id,
        weekKey: sess.weekKey,
        weekTopic: sess.weekTopic || "",
        phase: sess.phase,
        attemptNumber: sess.attempt_number,
        totalScore: Number(sess.total_score || 0),
        correctCount: Number(sess.correct_count || 0),
        finishedAt: sess.finished_at
      },
      items: ansRows.map(a => {
        let hist = [];
        try { hist = JSON.parse(a.historyJson || "[]"); } catch (_) { }
        const selectedOption = hist.length ? String(hist[hist.length - 1]).toUpperCase() : null;
        return {
          questionIndex: a.questionIndex,
          questionText: a.questionText,
          optionA: a.optionA,
          optionB: a.optionB,
          optionC: a.optionC,
          optionD: a.optionD || null,
          selectedOption,
          correctOption: a.correctOption,
          isCorrect: Boolean(a.isCorrect),
          rawTimeSeconds: Number(a.rawTimeSeconds || 0),
          timePointsAwarded: Number(a.timePointsAwarded || 0),
          explanation: String(a.explanation || a.hint || "").trim()
        };
      })
    });
  }

  if (method === "GET" && pathName === "/api/competition/phase/result") {
    const user = requireUser(request, response);
    if (!user) return;

    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const phase = Math.min(3, Math.max(1, Number(url.searchParams.get("phase")) || 1));

    const result = getArenaResultPayload(user.id, comp.id, phase);
    if (!result) return error(response, 404, `Bạn chưa có kết quả bài thi cho Chặng ${phase}.`);
    return json(response, 200, { ok: true, phase, result: { ...result, isHistorical: true } });
  }

  if (method === "GET" && pathName === "/api/competition/leaderboard") {
    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const user = sessionFrom(request);
    const isPrivileged = Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));

    let targetClass = (CLASS_06_STUDENT_IDS.size === 0 && CLASS_07_STUDENT_IDS.size === 0) ? "TD" : "06";
    if (isPrivileged) {
      const qClass = url.searchParams.get("class");
      if (qClass === "07" || qClass === "06" || qClass === "TD") {
        targetClass = qClass;
      }
    } else {
      if (!user) {
        return error(response, 401, "Bạn cần đăng nhập để xem Bảng xếp hạng.");
      }
      const studentClass = getUserArenaClass(user);
      if (!studentClass) {
        return json(response, 403, {
          ok: false,
          requiresStudentId: true,
          error: "Bạn cần cập nhật mã số sinh viên trước khi tham gia Arena"
        });
      }
      targetClass = studentClass;
    }

    const timeState = getCompetitionTimeState(vnNow, comp, targetClass === "TD" ? "free" : "main");
    const isSummary = Boolean(timeState.isSunday);
    const requestedPhase = url.searchParams.get("phase");
    const phase = ["1", "2", "3", "week"].includes(requestedPhase)
      ? requestedPhase : isSummary ? "week" : String(timeState.phase || 1);
    const isWeek = phase === "week";
    const canShow = isPrivileged || isSummary ||
      (!isWeek && ["reviewing", "summary"].includes(timeState.state));
    const rewardsFinalized = canShow && comp.status === "concluded";
    const classTitle = targetClass === "TD" ? "Bảng thi Tự do" : `Bảng thi lớp ${targetClass}`;

    let results = [];
    if (rewardsFinalized) {
      results = getArenaFinalStandings(comp, phase, targetClass);
    } else if (canShow && isWeek) {
      results = db.prepare(`
        SELECT 
          u.id as userId,
          u.display_name as displayName,
          u.avatar,
          u.role,
          u.cover_image as coverImage,
          u.namecard_frame as namecardFrame,
          u.student_id as studentId,
          u.class_name as className,
          coalesce(s.shields, 0) as shields,
          sum(r.best_score) as totalScore,
          sum(coalesce(cs.time_points, 0)) as totalTimePoints,
          count(DISTINCT r.phase) as phasesCount,
          min(r.updated_at) as firstCompletedAt
        FROM users u
        JOIN competition_phase_results r ON u.id = r.user_id
        LEFT JOIN competition_sessions cs ON cs.id = r.best_session_id
        LEFT JOIN user_streak_shields s ON s.user_id = u.id
        WHERE r.competition_id = ?
          AND u.role NOT IN ('admin', 'ta', 'lecturer')
        GROUP BY u.id
        ORDER BY totalScore DESC, totalTimePoints DESC, firstCompletedAt ASC
      `).all(comp.id);
    } else if (canShow) {
      results = db.prepare(`
        SELECT 
          u.id as userId,
          u.display_name as displayName,
          u.avatar,
          u.role,
          u.cover_image as coverImage,
          u.namecard_frame as namecardFrame,
          u.student_id as studentId,
          u.class_name as className,
          coalesce(s.shields, 0) as shields,
          r.best_score as totalScore,
          coalesce(cs.time_points, 0) as totalTimePoints,
          r.attempts_used as attemptsUsed,
          r.updated_at as completedAt
        FROM users u
        JOIN competition_phase_results r ON u.id = r.user_id
        LEFT JOIN competition_sessions cs ON cs.id = r.best_session_id
        LEFT JOIN user_streak_shields s ON s.user_id = u.id
        WHERE r.competition_id = ? AND r.phase = ?
          AND u.role NOT IN ('admin', 'ta', 'lecturer')
        ORDER BY r.best_score DESC, totalTimePoints DESC, r.updated_at ASC
      `).all(comp.id, Number(phase));
    }

    const filteredResults = rewardsFinalized ? results : results.filter(row => matchesArenaLeaderboardClass(row, targetClass));

    const todayDate = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
    const formatted = filteredResults.map((row, idx) => {
      const streakInfo = calculateUserStreak(row.userId, todayDate);
      return {
        rank: row.awardedRank ?? idx + 1,
        userId: row.userId,
        displayName: row.displayName,
        avatar: row.avatar || getAvatarEmoji(row.displayName),
        role: row.role,
        coverImage: row.coverImage || "default",
        namecardFrame: (row.namecardFrame && row.namecardFrame !== "default") ? row.namecardFrame : "none",
        streak: streakInfo.streak,
        streakTier: streakInfo.streakTier,
        shields: row.shields ?? streakInfo.shields ?? 0,
        score: row.totalScore,
        phasesCount: row.phasesCount,
        ...(rewardsFinalized ? { rewardAmount: row.rewardAmount, bonusPoints: row.bonusPoints || 0 } : {}),
        isCurrentUser: Boolean(user && user.id === row.userId)
      };
    });

    const top10 = formatted.filter(row => row.rank <= 10).slice(0, 10);
    let currentUserEntry = null;

    if (user) {
      const myIndex = formatted.findIndex(r => r.userId === user.id);
      if (myIndex !== -1) {
        const myRank = formatted[myIndex].rank;
        const myItem = formatted[myIndex];
        currentUserEntry = {
          rank: myRank,
          userId: myItem.userId,
          displayName: myItem.displayName,
          initials: myItem.initials || myItem.displayName?.slice(0, 2) || "U",
          avatar: myItem.avatar,
          role: myItem.role,
          coverImage: myItem.coverImage || "default",
          namecardFrame: myItem.namecardFrame || "none",
          streak: myItem.streak,
          streakTier: myItem.streakTier,
          score: myItem.score,
          isTop10: myRank <= 10,
          isTop11Plus: myRank > 10,
          label: myRank > 10 ? "Top 11+" : `#${myRank}`
        };
      }
    }

    return json(response, 200, {
      ok: true,
      resultsVersion: competitionResultsVersion,
      phase,
      isWeek,
      isSummary,
      rewardsFinalized,
      classCode: targetClass,
      classTitle,
      phaseTitle: `Bảng xếp hạng - ${classTitle}`,
      weekKey: comp.week_key,
      weekNumber: (targetClass === "TD" ? (comp.free_week_number || 1) : (comp.week_number || 1)),
      weekNumberStr: String(targetClass === "TD" ? (comp.free_week_number || 1) : (comp.week_number || 1)).padStart(2, "0"),
      canShow,
      isPrivileged,
      isMember: Boolean(user && user.role === "member"),
      isSpectator: false,
      message: canShow ? null : "Bảng xếp hạng chỉ hiển thị khi đến khung giờ tổng kết",
      totalParticipants: canShow ? formatted.length : 0,
      top10: canShow ? top10 : [],
      currentUserEntry: canShow ? currentUserEntry : null,
      currentUserRank: canShow ? currentUserEntry : null,
      isLocked: isWeek ? isSummary : (timeState.phase > Number(phase) || isSummary)
    });
  }

  if (method === "POST" && pathName === "/api/competition/session/start") {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;

    const vnNow = getVietnamNow();
    const curComp = getOrCreateCurrentCompetition(vnNow);
    const studentClass = getUserArenaClass(user);
    const track = (studentClass === "TD") ? "free" : "main";
    const isCompPaused = (track === "free") ? Boolean(curComp && curComp.free_is_paused) : Boolean(curComp && curComp.is_paused);
    if (curComp && isCompPaused && user.role !== "admin") {
      return error(response, 403, "Đấu trường tạm ngưng hoạt động trong tuần này. Hãy chờ thông báo mới nhất từ Quản trị viên về các tuần thi đấu tiếp theo nhé!");
    }

    if (!isVLUEmail(user) && user.role !== "member") {
      return error(response, 403, "Tài khoản của bạn không có quyền tham gia Đấu trường Arena.");
    }

    const isPrivileged = Boolean(user && (user.role === "admin" || user.role === "ta" || user.role === "lecturer"));
    if (!isPrivileged) {
      const arenaClass = getUserArenaClass(user);
      if (!arenaClass) {
        return json(response, 403, {
          ok: false,
          requiresStudentId: true,
          error: "Bạn cần cập nhật mã số sinh viên trước khi tham gia Arena"
        });
      }
    }

    const comp = curComp;
    const timeState = getCompetitionTimeState(vnNow, comp, track);

    const body = await readJSON(request);
    const requestedPhase = Number(body?.phase || body?.targetPhase);
    const eyeInvId = Number(body?.eyeInvId || 0);
    const cloakInvId = Number(body?.cloakInvId || 0);
    if (requestedPhase && ![1, 2, 3].includes(requestedPhase)) {
      return error(response, 400, "Chặng này không hợp lệ.");
    }

    const nowMs = getVietnamTimestampMs();
    const currentPhase = timeState.phase || 1;

    let activeSession = db.prepare(
      "SELECT * FROM competition_sessions WHERE user_id = ? AND competition_id = ? AND status = 'in_progress'"
    ).get(user.id, comp.id);

    if (activeSession && (eyeInvId > 0 || cloakInvId > 0)) {
      return error(response, 400, "Lượt thi đang dở được tiếp tục với vật phẩm đã trang bị từ trước; không thể đổi trang bị giữa lượt.");
    }

    if (activeSession && requestedPhase && requestedPhase !== activeSession.phase) {
      return error(response, 400, `Bạn đang có bài thi Chặng ${activeSession.phase} dở dang.`);
    }

    const sessionPhase = activeSession?.phase || requestedPhase || currentPhase;
    const unlockedAttempts = getArenaUnlockedAttempts(comp, sessionPhase, vnNow);
    if (!canUseArenaAttempts(comp, sessionPhase, vnNow, timeState, isSuperAdmin(user))) {
      return error(response, 403, "Chặng này chưa mở hoặc đã hết giờ thi.");
    }

    let completedCountForPhase = Math.max(0, (activeSession?.attempt_number || 1) - 1);
    if (!activeSession) {
      const completedSessions = db.prepare(`
        SELECT COUNT(*) AS count FROM competition_sessions
        WHERE user_id = ? AND competition_id = ? AND phase = ? AND status IN ('completed', 'expired')
      `).get(user.id, comp.id, sessionPhase).count;
      const phaseResult = db.prepare(`
        SELECT attempts_used FROM competition_phase_results
        WHERE user_id = ? AND competition_id = ? AND phase = ?
      `).get(user.id, comp.id, sessionPhase);
      completedCountForPhase = Math.max(completedSessions, phaseResult?.attempts_used || 0);
      if (completedCountForPhase >= getArenaPhaseMaxAttempts(comp, sessionPhase)) {
        return error(response, 400, "Bạn đã dùng hết lượt của chặng này.");
      }
      if (completedCountForPhase >= unlockedAttempts) {
        return error(response, 403, "Bạn đã dùng hết lượt đã mở. Lượt tiếp theo mở lúc 18:00 ngày kế tiếp của chặng.");
      }
    }

    if (!progress.enabled) { try { handbook.recordDailyTaskProgress(db, user.id, "arena_play", comp.id); } catch (_) { } }

    const phase = sessionPhase;
    let rawQuestions = getCompetitionPhaseRawQuestions(comp.id, phase, track);

    if (rawQuestions.length < 10 && track === "free") {
      seedSampleCompetitionQuestions(comp.id, "free");
      rawQuestions = getCompetitionPhaseRawQuestions(comp.id, phase, track);
    }

    if (rawQuestions.length < 10) {
      return error(response, 400, "Bộ câu hỏi cho chặng này chưa sẵn sàng.");
    }

    const isResumed = Boolean(activeSession);
    if (activeSession) {
      const preQuestions = getCompetitionQuestionsForUser(rawQuestions, {
        userId: user.id,
        competitionId: comp.id,
        phase,
        track,
        isShuffled: Boolean(activeSession.is_shuffled)
      });
      const syncState = syncUnpausedSessionTimeout(activeSession, user.id, nowMs, preQuestions);
      if (syncState.expired) {
        return error(response, 400, "Phiên thi của bạn đã hết thời gian và đã kết thúc.");
      }
      activeSession = syncState.session;
      const remaining = syncState.remaining;
      const sessionOnTimeEligible = isPhaseOnTimeWindow(comp, activeSession.phase, vnNow);
      const newIsOnTime = (activeSession.is_on_time && sessionOnTimeEligible) ? 1 : 0;
      db.prepare("UPDATE competition_sessions SET server_start_timestamp_ms = ?, remaining_seconds = ?, accumulated_penalty_seconds = 0, is_paused = 0, is_on_time = ? WHERE id = ?").run(nowMs, remaining, newIsOnTime, activeSession.id);
      activeSession.remaining_seconds = remaining;
      activeSession.server_start_timestamp_ms = nowMs;
      activeSession.is_paused = 0;
      activeSession.is_on_time = newIsOnTime;
    }

    if (!activeSession) {
      const sessionToken = randomToken();
      const attemptNumber = completedCountForPhase + 1;
      const isOnTime = isPhaseOnTimeWindow(comp, phase, vnNow) ? 1 : 0;

      const loadoutItems = {};
      const eyeRow = eyeInvId > 0
        ? db.prepare("SELECT * FROM user_inventory WHERE id = ? AND user_id = ? AND item_key = 'arena_eye' AND quantity > 0").get(eyeInvId, user.id)
        : null;
      const cloakRow = cloakInvId > 0
        ? db.prepare("SELECT * FROM user_inventory WHERE id = ? AND user_id = ? AND item_key = 'arena_cloak' AND quantity > 0").get(cloakInvId, user.id)
        : null;
      if (eyeInvId > 0 && !eyeRow) return error(response, 400, "Mắt thần đã thay đổi hoặc không còn trong kho vật phẩm. Vui lòng mở lại xác nhận lượt thi.");
      if (cloakInvId > 0 && !cloakRow) return error(response, 400, "Áo choàng tiên tri đã thay đổi hoặc không còn trong kho vật phẩm. Vui lòng mở lại xác nhận lượt thi.");

      if (eyeInvId > 0) {
        if (eyeRow.quantity > 1) db.prepare("UPDATE user_inventory SET quantity = quantity - 1 WHERE id = ?").run(eyeRow.id);
        else db.prepare("DELETE FROM user_inventory WHERE id = ?").run(eyeRow.id);
        try { handbook.recordSpecialQuestProgress(db, user.id, "arena_item", 1, `arena-loadout:${sessionToken}:eye`); } catch (_) { }
        const charges = eyeRow.level === 3 ? 5 : (eyeRow.level === 2 ? 3 : 1);
        loadoutItems.eyeRemaining = charges;
        loadoutItems.eyeTotal = charges;
        loadoutItems.eyeLevel = eyeRow.level;
      }
      if (cloakInvId > 0) {
        if (cloakRow.quantity > 1) db.prepare("UPDATE user_inventory SET quantity = quantity - 1 WHERE id = ?").run(cloakRow.id);
        else db.prepare("DELETE FROM user_inventory WHERE id = ?").run(cloakRow.id);
        try { handbook.recordSpecialQuestProgress(db, user.id, "arena_item", 1, `arena-loadout:${sessionToken}:cloak`); } catch (_) { }
        const fixLimit = cloakRow.level === 3 ? 3 : (cloakRow.level === 2 ? 2 : 1);
        loadoutItems.cloakLimit = fixLimit;
        loadoutItems.cloakLevel = cloakRow.level;
        loadoutItems.cloakUsed = false;
      }

      db.prepare(`
        INSERT INTO competition_sessions (
          session_token, user_id, competition_id, phase, attempt_number, server_start_timestamp_ms, initial_seconds, remaining_seconds, is_paused, exit_count, is_on_time, on_time_bonus, status, is_shuffled, active_items_json, item_effects_json, items_tracked
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, 'in_progress', 1, ?, '{}', 1)
      `).run(sessionToken, user.id, comp.id, phase, attemptNumber, nowMs + 5000, ARENA_QUESTION_SECONDS, ARENA_QUESTION_SECONDS, isOnTime, JSON.stringify(loadoutItems));

      activeSession = db.prepare("SELECT * FROM competition_sessions WHERE session_token = ?").get(sessionToken);
      if (progress.enabled) handbook.recordDailyTaskProgress(db,user.id,"arena_play",activeSession.id);
    }

    const questions = getCompetitionQuestionsForUser(rawQuestions, {
      userId: user.id,
      competitionId: comp.id,
      phase,
      track,
      isShuffled: Boolean(activeSession.is_shuffled)
    });

    const currentQIndex = Math.min(questions.length, Math.max(1, Number(activeSession.current_question_index) || 1));
    const currentQ = questions[currentQIndex - 1] || questions[0];

    const formattedQuestions = questions.map(q => ({
      id: q.id,
      questionIndex: q.questionIndex,
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD || null
    }));

    let activeItemsObj = {};
    let itemEffectsObj = {};
    try { activeItemsObj = JSON.parse(activeSession.active_items_json || "{}"); } catch { activeItemsObj = {}; }
    try { itemEffectsObj = JSON.parse(activeSession.item_effects_json || "{}"); } catch { itemEffectsObj = {}; }
    const curQEffects = itemEffectsObj[`q_${currentQ.questionIndex}`] || {};
    const curAnsRow = db.prepare("SELECT history_json FROM competition_answers WHERE session_id = ? AND question_index = ?").get(activeSession.id, currentQ.questionIndex);
    let curDisabledOpts = Array.isArray(curQEffects.disabledOptions) ? [...curQEffects.disabledOptions] : [];
    if (curAnsRow && curAnsRow.history_json) {
      try {
        for (const h of JSON.parse(curAnsRow.history_json)) {
          if (["A", "B", "C", "D"].includes(h) && !curDisabledOpts.includes(h)) curDisabledOpts.push(h);
        }
      } catch { }
    }
    const allowArenaItems = true;
    const arenaInventory = handbook.getFormattedUserInventory(db, user.id).filter(it => it.category === "dau_truong");

    const phaseTopic = (track === "free")
      ? ((phase === 1 ? comp.free_phase1_topic : phase === 2 ? comp.free_phase2_topic : comp.free_phase3_topic) || comp.free_topic_name || comp.topic_name)
      : (phase === 1 ? comp.phase1_topic : (phase === 2 ? comp.phase2_topic : comp.phase3_topic));
    const phaseDays = phase === 1 ? "Thứ Hai – Thứ Ba" : (phase === 2 ? "Thứ Tư – Thứ Năm" : "Thứ Sáu – Thứ Bảy");
    const phaseName = `Chặng ${phase} (${phaseDays})`;

    const isSessionOnTime = Boolean(activeSession.is_on_time && isPhaseOnTimeWindow(comp, phase, vnNow));
    const questionRemainingSec = Math.min(ARENA_QUESTION_SECONDS, Math.max(0, Number(activeSession.remaining_seconds) || ARENA_QUESTION_SECONDS));
    const nowMsStart = getVietnamTimestampMs();
    const freezeRemainingSeconds = activeSession.server_start_timestamp_ms > nowMsStart
      ? Math.max(0, Math.ceil((activeSession.server_start_timestamp_ms - nowMsStart) / 1000))
      : 0;

    return json(response, 200, {
      ok: true,
      blindMode: true,
      isResumed: isResumed && Boolean(activeSession),
      sessionToken: activeSession.session_token,
      phase,
      phaseName,
      phaseTopic,
      isOnTime: isSessionOnTime,
      potentialOnTimeBonus: isSessionOnTime ? 50 : 0,
      isCatchUp: phase <= 2 && !isSessionOnTime,
      attemptNumber: activeSession.attempt_number,
      totalQuestions: questions.length,
      currentQuestionIndex: currentQ.questionIndex,
      remainingSeconds: questionRemainingSec,
      durationSeconds: questionRemainingSec,
      initialSeconds: ARENA_QUESTION_SECONDS,
      freezeRemainingSeconds,
      exitCount: activeSession.exit_count || 0,
      exitsLeft: Math.max(0, 2 - (activeSession.exit_count || 0)),
      isPaused: false,
      allowArenaItems,
      activeItems: activeItemsObj,
      review: activeItemsObj.cloakPending ? arenaReview(activeSession,questions,activeItemsObj) : null,
      savedOption: curQEffects.savedOption || null,
      selectionSequence: curQEffects.sequence || 0,
      currentQuestionEffects: {
        disabledOptions: curDisabledOpts,
        hammerActive: Boolean(curQEffects.hammerActive),
        hintText: curQEffects.hintText || null
      },
      arenaInventory,
      question: {
        id: currentQ.id,
        index: currentQ.questionIndex,
        text: currentQ.questionText,
        optionA: currentQ.optionA,
        optionB: currentQ.optionB,
        optionC: currentQ.optionC,
        optionD: currentQ.optionD || null
      }
    });
  }

  if (method === "POST" && pathName === "/api/competition/session/use-item") {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request).catch(() => ({}));
    const { sessionToken, inventoryId } = body;
    if (!sessionToken || !inventoryId) return error(response, 400, "Thiếu thông tin vật phẩm.");

    const session = db.prepare("SELECT * FROM competition_sessions WHERE session_token = ? AND user_id = ? AND status = 'in_progress'").get(sessionToken, user.id);
    if (!session) return error(response, 404, "Không tìm thấy phiên thi đấu đang hoạt động.");

    const invRow = db.prepare("SELECT * FROM user_inventory WHERE id = ? AND user_id = ? AND category = 'dau_truong' AND quantity > 0").get(Number(inventoryId), user.id);
    if (!invRow) return error(response, 404, "Bạn không có vật phẩm này trong kho vật phẩm.");

    const qIdx = session.current_question_index || 1;
    let itemEffects = {};
    try { itemEffects = JSON.parse(session.item_effects_json || "{}"); } catch { itemEffects = {}; }
    const qKey = `q_${qIdx}`;
    const qEffect = itemEffects[qKey] || {};

    const studentClass = getUserArenaClass(user);
    const track = (studentClass === "TD") ? "free" : "main";
    const rawQuestions = getCompetitionPhaseRawQuestions(session.competition_id, session.phase, track);
    const shuffledQuestions = getCompetitionQuestionsForUser(rawQuestions, {
      userId: user.id,
      competitionId: session.competition_id,
      phase: session.phase,
      track,
      isShuffled: Boolean(session.is_shuffled)
    });
    const question = shuffledQuestions[qIdx - 1];
    if (!question) return error(response, 404, "Không tìm thấy câu hỏi hiện tại.");

    let effectResult = {};
    if (invRow.item_key === "arena_loupe_1" || invRow.item_key === "arena_loupe_2") {
      if (qEffect.loupeUsed) return error(response, 400, "Bạn đã dùng Kính lúp ở câu này rồi.");
      const allOpts = question.optionD ? ["A", "B", "C", "D"] : ["A", "B", "C"];
      const existingDisabled = Array.isArray(qEffect.disabledOptions) ? qEffect.disabledOptions : [];
      const wrongPool = allOpts.filter(o => o !== question.correctOption && !existingDisabled.includes(o));
      const removeCount = invRow.item_key === "arena_loupe_2" ? Math.min(2, wrongPool.length) : Math.min(1, wrongPool.length);
      if (removeCount === 0) return error(response, 400, "Không còn đáp án sai để loại bỏ.");

      const shuffledWrong = [...wrongPool].sort(() => Math.random() - 0.5).slice(0, removeCount);
      qEffect.loupeUsed = true;
      qEffect.disabledOptions = [...existingDisabled, ...shuffledWrong];
      effectResult = { itemKey: invRow.item_key, removedOptions: shuffledWrong, disabledOptions: qEffect.disabledOptions };
    } else if (invRow.item_key === "arena_hourglass") {
      if (qEffect.hourglassUsed) return error(response, 400, "Bạn đã dùng Đồng hồ cát ở câu này rồi.");
      let meta = {};
      try { meta = JSON.parse(invRow.meta_json || "{}"); } catch { meta = {}; }
      const freezeSec = Number(meta.freezeSeconds || invRow.level * 5 || 5);
      const newStartMs = (session.server_start_timestamp_ms || getVietnamTimestampMs()) + freezeSec * 1000;
      db.prepare("UPDATE competition_sessions SET server_start_timestamp_ms = ? WHERE id = ?").run(newStartMs, session.id);
      qEffect.hourglassUsed = true;
      effectResult = { itemKey: "arena_hourglass", freezeSeconds: freezeSec };
    } else if (invRow.item_key === "arena_lamp") {
      if (qEffect.hintText) return error(response, 400, "Bạn đã mở gợi ý ở câu này rồi.");
      const hintText = (question.hint && question.hint.trim()) ? question.hint.trim() : ((question.explanation && question.explanation.trim()) ? question.explanation.trim() : "Hãy đọc kỹ từ khóa trọng tâm trong câu hỏi.");
      qEffect.hintText = hintText;
      effectResult = { itemKey: "arena_lamp", hintText };
    } else if (invRow.item_key === "arena_hammer") {
      if (qEffect.hammerActive) return error(response, 400, "Búa thần đã được kích hoạt ở câu này.");
      qEffect.hammerActive = true;
      effectResult = { itemKey: "arena_hammer", hammerActive: true };
    } else {
      return error(response, 400, "Vật phẩm không hỗ trợ kích hoạt trong trận.");
    }

    if (invRow.quantity > 1) db.prepare("UPDATE user_inventory SET quantity = quantity - 1 WHERE id = ?").run(invRow.id);
    else db.prepare("DELETE FROM user_inventory WHERE id = ?").run(invRow.id);

    try { handbook.recordSpecialQuestProgress(db, user.id, "arena_item", 1, `arena:${session.id}:q${qIdx}:${invRow.id}`); } catch (_) { }

    itemEffects[qKey] = qEffect;
    db.prepare("UPDATE competition_sessions SET item_effects_json = ? WHERE id = ?").run(JSON.stringify(itemEffects), session.id);

    const updatedInv = handbook.getFormattedUserInventory(db, user.id).filter(it => it.category === "dau_truong");
    return json(response, 200, { ok: true, ...effectResult, arenaInventory: updatedInv });
  }

  if (method === "POST" && ["/api/competition/session/answer", "/api/competition/session/selection"].includes(pathName)) {
    const saveSelection = pathName.endsWith("/selection");
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request);
    const { sessionToken, selectedOption } = body;
    let questionIndex = body.questionIndex;

    if (!sessionToken || !selectedOption) {
      return error(response, 400, "Thông tin câu trả lời không hợp lệ.");
    }

    const session = db.prepare("SELECT * FROM competition_sessions WHERE session_token = ? AND user_id = ?").get(sessionToken, user.id);
    if (!session) return error(response, 404, "Không tìm thấy phiên thi đấu.");

    if (session.status==="in_progress" && !saveSelection && Number(questionIndex) < session.current_question_index) {
      return json(response,200,{currentQuestionIndex:session.current_question_index,remainingSeconds:Math.max(0,session.remaining_seconds-Math.floor((getVietnamTimestampMs()-session.server_start_timestamp_ms)/1000)),questionTimeExpired:true});
    }
    const currentExpectedIndex = session.current_question_index || 1;
    if (questionIndex !== undefined && questionIndex !== null && Number(questionIndex) !== currentExpectedIndex) {
      return error(response, 400, `Thứ tự câu hỏi không khớp. Phiên thi đang ở câu ${currentExpectedIndex}.`);
    }
    questionIndex = currentExpectedIndex;

    if (session.status !== "in_progress") {
      const resData = getArenaResultPayload(user.id, session.competition_id, session.phase, session.id);
      return json(response, 200, {
        sessionCompleted: true,
        isQuizCompleted: true,
        message: "Phiên thi đấu đã kết thúc.",
        result: resData,
        finalResult: resData
      });
    }

    const nowMs = getVietnamTimestampMs();
    let activeItems = {};
    let itemEffects = {};
    try { activeItems = JSON.parse(session.active_items_json || "{}"); } catch { activeItems = {}; }
    try { itemEffects = JSON.parse(session.item_effects_json || "{}"); } catch { itemEffects = {}; }
    const qEffect = itemEffects[`q_${questionIndex}`] || {};
    const hammerActive = Boolean(qEffect.hammerActive);

    const baseRemaining = Math.min(ARENA_QUESTION_SECONDS, Math.max(0, Number(session.remaining_seconds ?? ARENA_QUESTION_SECONDS)));
    const elapsed = session.is_paused ? 0 : Math.max(0, Math.floor((nowMs - session.server_start_timestamp_ms) / 1000));
    const effectiveRemaining = hammerActive
      ? ARENA_QUESTION_SECONDS
      : Math.min(ARENA_QUESTION_SECONDS, Math.max(0, baseRemaining - elapsed));
    const isWithinNetworkGrace = hammerActive || (elapsed <= (baseRemaining + 2));

    const isTimeoutRequest = (selectedOption === "TIMEOUT");
    let normalizedOption = isTimeoutRequest ? "TIMEOUT" : String(selectedOption).toUpperCase().trim();
    if (!isTimeoutRequest && !["A", "B", "C", "D"].includes(normalizedOption)) {
      return error(response, 400, "Đáp án không hợp lệ.");
    }

    const studentClass = getUserArenaClass(user);
    const track = (studentClass === "TD") ? "free" : "main";
    const rawQuestions = getCompetitionPhaseRawQuestions(session.competition_id, session.phase, track);
    const shuffledQuestions = getCompetitionQuestionsForUser(rawQuestions, {
      userId: user.id,
      competitionId: session.competition_id,
      phase: session.phase,
      track,
      isShuffled: Boolean(session.is_shuffled)
    });
    const question = shuffledQuestions[questionIndex - 1] || null;

    if (!question) return error(response, 404, "Không tìm thấy câu hỏi.");
    if (body.questionId && Number(body.questionId) !== question.id) {
      return error(response, 400, "Mã câu hỏi không khớp với câu hỏi hiện tại.");
    }

    if (activeItems.cloakPending) return json(response,200,arenaReview(session,shuffledQuestions,activeItems));
    if (saveSelection) {
      if (isTimeoutRequest || !question["option"+normalizedOption] || session.is_paused || !effectiveRemaining) return json(response,200,{saved:false});
      const sequence = Number(body.sequence);
      if (!Number.isSafeInteger(sequence) || sequence <= (qEffect.sequence || 0)) return json(response,200,{saved:false});
      itemEffects["q_"+questionIndex] = {...qEffect,savedOption:normalizedOption,sequence};
      db.prepare("UPDATE competition_sessions SET item_effects_json=? WHERE id=?").run(JSON.stringify(itemEffects),session.id);
      return json(response,200,{saved:true});
    }
    const expired = isTimeoutRequest || (!isWithinNetworkGrace && effectiveRemaining<=0);
    if (expired) normalizedOption = qEffect.savedOption || "TIMEOUT";

    let answerRow = db.prepare(
      "SELECT * FROM competition_answers WHERE session_id = ? AND question_index = ?"
    ).get(session.id, questionIndex);

    if (!answerRow) {
      db.prepare(`
        INSERT INTO competition_answers (session_id, question_id, question_index, tries_count, is_correct, history_json)
        VALUES (?, ?, ?, 0, 0, '[]')
      `).run(session.id, question.id, questionIndex);
      answerRow = db.prepare("SELECT * FROM competition_answers WHERE session_id = ? AND question_index = ?").get(session.id, questionIndex);
    }

    if (answerRow.is_finalized) {
      return error(response, 400, "Câu hỏi này đã được chốt đáp án.");
    }

    const isQuestionExpired = normalizedOption === "TIMEOUT";
    const isCorrect = !isQuestionExpired && (normalizedOption === question.correctOption);

    let eyeRevealUsed = false;
    let eyeRemainingNow = Number(activeItems.eyeRemaining || 0);
    const useEye = !expired && body.useEye === true;
    if (!isQuestionExpired && useEye && eyeRemainingNow <= 0) {
      return error(response, 400, "Mắt thần đã hết lượt sử dụng.");
    }
    if (!isQuestionExpired && useEye && eyeRemainingNow > 0) {
      eyeRevealUsed = true;
      eyeRemainingNow -= 1;
      activeItems.eyeRemaining = eyeRemainingNow;
      db.prepare("UPDATE competition_sessions SET active_items_json = ? WHERE id = ?").run(JSON.stringify(activeItems), session.id);

      if (!isCorrect) {
        delete qEffect.savedOption;
        itemEffects["q_"+questionIndex] = qEffect;
        db.prepare("UPDATE competition_sessions SET item_effects_json=? WHERE id=?").run(JSON.stringify(itemEffects),session.id);
        let hist = [];
        try { hist = JSON.parse(answerRow.history_json || "[]"); } catch { hist = []; }
        if (!hist.includes(normalizedOption)) hist.push(normalizedOption);
        const triesNow = (answerRow.tries_count || 0) + 1;
        db.prepare("UPDATE competition_answers SET tries_count = ?, history_json = ? WHERE id = ?")
          .run(triesNow, JSON.stringify(hist), answerRow.id);

        return json(response, 200, {
          eyeReveal: true,
          isCorrect: false,
          eyeRemaining: eyeRemainingNow,
          eyeExhausted: eyeRemainingNow <= 0,
          allowRetry: true,
          disabledOptions: hist,
          remainingSeconds: effectiveRemaining,
          sessionCompleted: false,
          isQuizCompleted: false
        });
      }
    }

    const isPhase3 = Number(session.phase) === 3;
    const rawTimePts = Math.max(0, Math.min(60, Math.round(Number(effectiveRemaining) || 0)));
    const addCorrectPts = isCorrect ? (isPhase3 ? 90 : 60) : 0;
    const addBonusPts = 0;
    // Wrong answers earn at most half of remaining time points (rounded).
    const addTimePts = isCorrect ? rawTimePts : Math.round(rawTimePts / 2);

    const newCorrectPoints = (session.correct_points || 0) + addCorrectPts;
    const newFirstTryBonus = (session.first_try_bonus || 0) + addBonusPts;
    const newTimePoints = (session.time_points || 0) + addTimePts;
    const newCorrectCount = (session.correct_count || 0) + (isCorrect ? 1 : 0);
    const newFirstTryCount = (session.first_try_correct_count || 0) + (isCorrect ? 1 : 0);

    let prevHist = [];
    try { prevHist = JSON.parse(answerRow.history_json || "[]"); } catch { prevHist = []; }
    if (!prevHist.includes(normalizedOption)) prevHist.push(normalizedOption);

    db.prepare(`
      UPDATE competition_answers
      SET tries_count = ?,
          is_correct = ?,
          is_first_try = ?,
          history_json = ?,
          raw_time_seconds = ?,
          time_points_awarded = ?,
          is_finalized = 1
      WHERE id = ?
    `).run((answerRow.tries_count || 0) + 1, isCorrect ? 1 : 0, isCorrect ? 1 : 0, JSON.stringify(prevHist), rawTimePts, addTimePts, answerRow.id);

    const nextQIndex = questionIndex + 1;
    if (nextQIndex > shuffledQuestions.length) {
      if (Number(activeItems.cloakLimit || 0) > 0 && !activeItems.cloakUsed) {
        const review = arenaReview(session,shuffledQuestions,activeItems);
        if (review) {
          activeItems.cloakPending = true;
          db.prepare("UPDATE competition_sessions SET current_question_index=?, correct_count=?, first_try_correct_count=?, correct_points=?, first_try_bonus=?, time_points=?, active_items_json=? WHERE id=?")
            .run(shuffledQuestions.length,newCorrectCount,newFirstTryCount,newCorrectPoints,newFirstTryBonus,newTimePoints,JSON.stringify(activeItems),session.id);
          return json(response,200,review);
        }
      }

      const vnNow = getVietnamNow();
      const comp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(session.competition_id);
      const isSessionOnTime = isPhaseOnTimeWindow(comp, session.phase, vnNow);
      const onTimeBonus = (session.is_on_time === 1 && isSessionOnTime && Number(session.phase) !== 3) ? 50 : 0;
      const totalScore = newCorrectPoints + newFirstTryBonus + newTimePoints + onTimeBonus;

      db.prepare(`
        UPDATE competition_sessions
        SET current_question_index = ?,
            correct_count = ?,
            first_try_correct_count = ?,
            correct_points = ?,
            first_try_bonus = ?,
            time_points = ?,
            is_on_time = ?,
            on_time_bonus = ?,
            total_score = ?,
            remaining_seconds = 0,
            status = 'completed',
            finished_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(shuffledQuestions.length, newCorrectCount, newFirstTryCount, newCorrectPoints, newFirstTryBonus, newTimePoints, onTimeBonus > 0 ? 1 : 0, onTimeBonus, totalScore, session.id);

      updateUserPhaseBestScore(user.id, session.competition_id, session.phase, totalScore, session.id, onTimeBonus);
      try { handbook.recordSpecialQuestProgress(db, user.id, "arena_points", totalScore, `arena-session:${session.id}`); } catch (_) { }

      const resData = getArenaResultPayload(user.id, session.competition_id, session.phase, session.id);

      return json(response, 200, {
        blindMode: !eyeRevealUsed,
        eyeReveal: eyeRevealUsed,
        isCorrect: eyeRevealUsed ? isCorrect : undefined,
        eyeRemaining: eyeRevealUsed ? eyeRemainingNow : undefined,
        questionTimeExpired: isQuestionExpired,
        sessionCompleted: true,
        isQuizCompleted: true,
        remainingSeconds: 0,
        remainingTime: 0,
        result: resData,
        finalResult: resData
      });
    }

    db.prepare(`
      UPDATE competition_sessions
      SET current_question_index = ?,
          correct_count = ?,
          first_try_correct_count = ?,
          correct_points = ?,
          first_try_bonus = ?,
          time_points = ?,
          remaining_seconds = ?,
          server_start_timestamp_ms = ?,
          accumulated_penalty_seconds = 0
      WHERE id = ?
    `).run(nextQIndex, newCorrectCount, newFirstTryCount, newCorrectPoints, newFirstTryBonus, newTimePoints, ARENA_QUESTION_SECONDS, nowMs, session.id);

    const nextQ = shuffledQuestions[nextQIndex - 1] || null;

    return json(response, 200, {
      blindMode: !eyeRevealUsed,
      eyeReveal: eyeRevealUsed,
      isCorrect: eyeRevealUsed ? isCorrect : undefined,
      eyeRemaining: eyeRevealUsed ? eyeRemainingNow : undefined,
      questionTimeExpired: isQuestionExpired,
      sessionCompleted: false,
      isQuizCompleted: false,
      currentQuestionIndex: nextQIndex,
      remainingSeconds: ARENA_QUESTION_SECONDS,
      remainingTime: ARENA_QUESTION_SECONDS,
      nextQuestion: formatNextQuestionPayload(nextQ)
    });
  }

  if (method === "POST" && pathName === "/api/competition/session/cloak-submit") {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request).catch(() => ({}));
    const { sessionToken, corrections } = body;
    const session = db.prepare("SELECT * FROM competition_sessions WHERE session_token = ? AND user_id = ?").get(sessionToken, user.id);
    if (!session) return error(response, 404, "Không tìm thấy phiên thi đấu.");
    if (session.status !== "in_progress") return error(response, 400, "Phiên thi đã kết thúc.");

    let activeItems = {};
    try { activeItems = JSON.parse(session.active_items_json || "{}"); } catch { activeItems = {}; }
    const cloakLimit = Number(activeItems.cloakLimit || 0);
    if (cloakLimit <= 0 || activeItems.cloakUsed) return error(response, 400, "Không có Áo choàng tiên tri khả dụng.");

    const studentClass = getUserArenaClass(user);
    const track = (studentClass === "TD") ? "free" : "main";
    const rawQuestions = getCompetitionPhaseRawQuestions(session.competition_id, session.phase, track);
    const shuffledQuestions = getCompetitionQuestionsForUser(rawQuestions, {
      userId: user.id,
      competitionId: session.competition_id,
      phase: session.phase,
      track,
      isShuffled: Boolean(session.is_shuffled)
    });

    if (!shuffledQuestions.length || !shuffledQuestions.every(q=>db.prepare("SELECT 1 FROM competition_answers WHERE session_id=? AND question_index=? AND is_finalized=1").get(session.id,q.questionIndex))) {
      return error(response,400,"Hãy hoàn thành tất cả câu hỏi trước khi sửa bài.");
    }
    const list = Array.isArray(corrections) ? corrections.slice(0, cloakLimit) : [];
    let addCorrect = 0;
    let addCorrectPts = 0;
    let addBonusPts = 0;
    let addTimePts = 0;

    const isPhase3Cloak = Number(session.phase) === 3;
    const cloakBasePts = isPhase3Cloak ? 90 : 60;
    for (const corr of list) {
      const qIdx = Number(corr?.questionIndex);
      const opt = String(corr?.selectedOption || "").toUpperCase().trim();
      if (!qIdx || !["A", "B", "C", "D"].includes(opt)) continue;
      const ans = db.prepare("SELECT * FROM competition_answers WHERE session_id = ? AND question_index = ?").get(session.id, qIdx);
      const q = shuffledQuestions[qIdx - 1];
      if (!ans || !q || ans.is_correct === 1) continue;
      if (opt === q.correctOption) {
        const rawTime = Math.max(0, Math.min(60, Number(ans.raw_time_seconds || 0)));
        const prevTimePts = Math.max(0, Number(ans.time_points_awarded || 0));
        // Cloak corrections earn up to 3/4 of original remaining time points (rounded, delta only).
        const targetCloakTimePts = Math.round((rawTime * 3) / 4);
        const deltaTimePts = Math.max(0, targetCloakTimePts - prevTimePts);
        let hist = [];
        try { hist = JSON.parse(ans.history_json || "[]"); } catch { hist = []; }
        hist.push(opt);
        addCorrect++;
        addCorrectPts += cloakBasePts;
        addTimePts += deltaTimePts;
        db.prepare("UPDATE competition_answers SET is_correct = 1, tries_count = tries_count + 1, time_points_awarded = ?, history_json = ? WHERE id = ?")
          .run(prevTimePts + deltaTimePts, JSON.stringify(hist), ans.id);
      }
    }

    activeItems.cloakUsed = true;
    activeItems.cloakPending = false;
    const newCorrectCount = (session.correct_count || 0) + addCorrect;
    const newCorrectPoints = (session.correct_points || 0) + addCorrectPts;
    const newFirstTryBonus = (session.first_try_bonus || 0) + addBonusPts;
    const newTimePoints = (session.time_points || 0) + addTimePts;

    const vnNow = getVietnamNow();
    const comp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(session.competition_id);
    const isSessionOnTime = isPhaseOnTimeWindow(comp, session.phase, vnNow);
    const onTimeBonus = (session.is_on_time === 1 && isSessionOnTime && Number(session.phase) !== 3) ? 50 : 0;
    const totalScore = newCorrectPoints + newFirstTryBonus + newTimePoints + onTimeBonus;

    db.prepare(`
      UPDATE competition_sessions
      SET correct_count = ?,
          correct_points = ?,
          first_try_bonus = ?,
          time_points = ?,
          is_on_time = ?,
          on_time_bonus = ?,
          total_score = ?,
          active_items_json = ?,
          status = 'completed',
          finished_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newCorrectCount, newCorrectPoints, newFirstTryBonus, newTimePoints, onTimeBonus > 0 ? 1 : 0, onTimeBonus, totalScore, JSON.stringify(activeItems), session.id);

    updateUserPhaseBestScore(user.id, session.competition_id, session.phase, totalScore, session.id, onTimeBonus);
    try { handbook.recordSpecialQuestProgress(db, user.id, "arena_points", totalScore, `arena-session:${session.id}`); } catch (_) { }
    const resData = getArenaResultPayload(user.id, session.competition_id, session.phase, session.id);

    return json(response, 200, { ok: true, sessionCompleted: true, isQuizCompleted: true, result: resData, finalResult: resData });
  }

  if (method === "POST" && pathName === "/api/competition/session/heartbeat") {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;
    const { sessionToken } = await readJSON(request);
    const session = db.prepare("SELECT * FROM competition_sessions WHERE session_token = ? AND user_id = ?").get(sessionToken, user.id);
    if (!session) return error(response, 404, "Không tìm thấy phiên.");

    const nowMs = getVietnamTimestampMs();
    const syncState = syncUnpausedSessionTimeout(session, user.id, nowMs);
    const curIdx = syncState.session.current_question_index || 1;
    let nextQuestion = null;
    if (syncState.session.status === "in_progress" && curIdx !== session.current_question_index) {
      const studentClass = getUserArenaClass(user);
      const track = (studentClass === "TD") ? "free" : "main";
      const rawQs = getCompetitionPhaseRawQuestions(syncState.session.competition_id, syncState.session.phase, track);
      const qs = getCompetitionQuestionsForUser(rawQs, {
        userId: user.id,
        competitionId: syncState.session.competition_id,
        phase: syncState.session.phase,
        track,
        isShuffled: Boolean(syncState.session.is_shuffled)
      });
      nextQuestion = formatNextQuestionPayload(qs[curIdx - 1] || null);
    }
    const freezeRemainingSeconds = syncState.session.server_start_timestamp_ms > nowMs
      ? Math.max(0, Math.ceil((syncState.session.server_start_timestamp_ms - nowMs) / 1000))
      : 0;
    return json(response, 200, {
      ok: true,
      remainingSeconds: syncState.remaining,
      freezeRemainingSeconds,
      currentQuestionIndex: curIdx,
      status: syncState.session.status,
      sessionCompleted: syncState.session.status === "completed",
      isPaused: Boolean(syncState.session.is_paused),
      exitCount: syncState.session.exit_count || 0,
      ...(nextQuestion ? { nextQuestion } : {})
    });
  }

  if (method === "POST" && pathName === "/api/competition/session/pause") {
    const user = requireUser(request, response);
    if (!user) return;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request);
    const { sessionToken } = body;
    if (!sessionToken) return error(response, 400, "Thiếu sessionToken.");

    const session = db.prepare("SELECT * FROM competition_sessions WHERE session_token = ? AND user_id = ?").get(sessionToken, user.id);
    if (!session) return error(response, 404, "Không tìm thấy phiên thi đấu.");

    if (session.status !== "in_progress") {
      return json(response, 200, { ok: true, status: session.status, isPaused: false, message: "Phiên thi đấu đã kết thúc." });
    }

    const nowMs = getVietnamTimestampMs();
    const syncState = syncUnpausedSessionTimeout(session, user.id, nowMs);
    if (syncState.review) return json(response,200,{ok:true,review:true});
    const syncedSession = syncState.session;
    const serverRemaining = syncState.remaining;

    const currentExits = syncedSession.exit_count || 0;
    const newExitCount = currentExits + 1;

    if (syncState.expired) {
      return json(response, 200, {
        ok: true,
        completed: true,
        timeExpired: true,
        result: getArenaResultPayload(user.id, session.competition_id, session.phase, session.id),
        exitCount: newExitCount,
        remainingSeconds: 0,
        message: "Bài thi đã hết thời gian làm bài."
      });
    }

    if (newExitCount >= 3) {
      const vnNow = getVietnamNow();
      const comp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(syncedSession.competition_id);
      const isSessionOnTime = isPhaseOnTimeWindow(comp, syncedSession.phase, vnNow);
      const onTimeBonus = (syncedSession.is_on_time === 1 && isSessionOnTime) ? 50 : 0;
      const totalScore = (syncedSession.correct_points || 0) + (syncedSession.first_try_bonus || 0) + (syncedSession.time_points || 0) + onTimeBonus;
      db.prepare(`
        UPDATE competition_sessions 
        SET status = 'completed',
            remaining_seconds = 0,
            is_paused = 0,
            exit_count = ?,
            is_on_time = ?,
            on_time_bonus = ?,
            total_score = ?,
            finished_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(newExitCount, onTimeBonus > 0 ? 1 : 0, onTimeBonus, totalScore, syncedSession.id);

      updateUserPhaseBestScore(user.id, syncedSession.competition_id, syncedSession.phase, totalScore, syncedSession.id, onTimeBonus);
      try { handbook.recordSpecialQuestProgress(db, user.id, "arena_points", totalScore, `arena-session:${syncedSession.id}`); } catch (_) { }

      const resData = getArenaResultPayload(user.id, syncedSession.competition_id, syncedSession.phase, syncedSession.id);

      return json(response, 200, {
        ok: true,
        completed: true,
        forcedSubmit: true,
        exitCount: newExitCount,
        message: "Bạn đã thoát lần thứ 3. Hệ thống đã dừng và tính điểm bài thi của bạn!",
        result: resData
      });
    }

    db.prepare(`
      UPDATE competition_sessions 
      SET remaining_seconds = ?,
          server_start_timestamp_ms = ?,
          accumulated_penalty_seconds = 0,
          is_paused = 1,
          exit_count = ?
      WHERE id = ?
    `).run(serverRemaining, nowMs, newExitCount, syncedSession.id);

    return json(response, 200, {
      ok: true,
      completed: false,
      isPaused: true,
      remainingSeconds: serverRemaining,
      currentQuestionIndex: syncedSession.current_question_index,
      exitCount: newExitCount,
      exitsLeft: 2 - newExitCount,
      message: `Đã lưu tiến trình câu hỏi và tạm dừng thời gian. Bạn còn ${2 - newExitCount} lần thoát.`
    });
  }

  if (method === "GET" && pathName === "/api/admin/competition/overview") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;

    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const nextWeekDate = new Date(vnNow.getTime() + 7 * 24 * 3600 * 1000);
    const nextComp = getOrCreateCurrentCompetition(nextWeekDate);
    const inTwoWeeksDate = new Date(vnNow.getTime() + 14 * 24 * 3600 * 1000);
    const inTwoWeeksComp = getOrCreateCurrentCompetition(inTwoWeeksDate);

    const targetCompId = Number(url.searchParams.get("competitionId")) || comp.id;
    const targetComp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(targetCompId) || comp;
    const timeState = getCompetitionTimeState(vnNow, comp);

    const qCounts = {
      main: {
        phase1: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 1 AND track = 'main'").get(targetComp.id)?.c || 0,
        phase2: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 2 AND track = 'main'").get(targetComp.id)?.c || 0,
        phase3: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 3 AND track = 'main'").get(targetComp.id)?.c || 0
      },
      free: {
        phase1: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 1 AND track = 'free'").get(targetComp.id)?.c || 0,
        phase2: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 2 AND track = 'free'").get(targetComp.id)?.c || 0,
        phase3: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 3 AND track = 'free'").get(targetComp.id)?.c || 0
      },
      phase1: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 1 AND track = 'main'").get(targetComp.id)?.c || 0,
      phase2: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 2 AND track = 'main'").get(targetComp.id)?.c || 0,
      phase3: db.prepare("SELECT count(*) as c FROM competition_questions WHERE competition_id = ? AND phase = 3 AND track = 'main'").get(targetComp.id)?.c || 0
    };

    const participantsCount = db.prepare(
      "SELECT count(DISTINCT user_id) as c FROM competition_phase_results WHERE competition_id = ?"
    ).get(targetComp.id)?.c || 0;

    const totalSessions = db.prepare(
      "SELECT count(*) as c FROM competition_sessions WHERE competition_id = ?"
    ).get(targetComp.id)?.c || 0;

    const allWeeksRaw = db.prepare("SELECT * FROM weekly_competitions ORDER BY start_date DESC LIMIT 15").all();
    const availableWeeks = allWeeksRaw.map(w => {
      const sFormatted = formatDMY(w.start_date);
      const eFormatted = formatDMY(w.end_date);
      const isCurrent = (w.id === comp.id);
      const isNext = (w.id === nextComp.id);
      const isTwoWeeks = (w.id === inTwoWeeksComp.id);
      const mainPausedTag = w.is_paused ? " (⏸️ Chính đóng)" : "";
      const freePausedTag = w.free_is_paused ? " (⏸️ Tự do đóng)" : "";
      const weekRelation = isCurrent ? " - [Tuần hiện tại]" : (isNext ? " - [Tuần sau]" : (isTwoWeeks ? " - [2 tuần sau]" : ""));
      return {
        ...w,
        startDateFormatted: sFormatted,
        endDateFormatted: eFormatted,
        dateRangeText: `từ ngày ${sFormatted} đến ngày ${eFormatted}`,
        label: `Tuần ${w.week_number} [Tự do: Tuần ${w.free_week_number || 1}] (${sFormatted} - ${eFormatted})${weekRelation}${mainPausedTag}${freePausedTag}`,
        isCurrent,
        isNext,
        is_paused: Boolean(w.is_paused),
        free_is_paused: Boolean(w.free_is_paused)
      };
    });

    const selectedFormatted = {
      ...targetComp,
      is_paused: Boolean(targetComp.is_paused),
      free_is_paused: Boolean(targetComp.free_is_paused),
      free_week_number: targetComp.free_week_number || 1,
      free_topic_name: targetComp.free_topic_name || "",
      free_phase1_topic: targetComp.free_phase1_topic || "",
      free_phase2_topic: targetComp.free_phase2_topic || "",
      free_phase3_topic: targetComp.free_phase3_topic || "",
      startDateFormatted: formatDMY(targetComp.start_date),
      endDateFormatted: formatDMY(targetComp.end_date),
      dateRangeText: `từ ngày ${formatDMY(targetComp.start_date)} đến ngày ${formatDMY(targetComp.end_date)}`
    };

    return json(response, 200, {
      ok: true,
      currentCompetition: comp,
      selectedCompetition: selectedFormatted,
      availableWeeks,
      timeState,
      qCounts,
      participantsCount,
      totalSessions,
      isArenaPaused: Boolean(comp && comp.is_paused),
      isArenaFreePaused: Boolean(comp && comp.free_is_paused),
      simulatedTimeOffsetMs,
      serverTime: vnNow.toISOString(),
      allWeeks: availableWeeks
    });
  }

  if (method === "POST" && pathName === "/api/admin/competition/toggle-status") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;
    let body = {};
    try {
      body = (await readJSON(request)) || {};
    } catch (e) { }
    const targetCompId = Number(body?.competitionId || url.searchParams.get("competitionId"));
    if (!targetCompId) return error(response, 400, "Thiếu competitionId.");
    const paused = body?.paused !== undefined ? Boolean(body.paused) : (url.searchParams.get("paused") === "true" || url.searchParams.get("paused") === "1");
    const track = (body?.track === "free" || url.searchParams.get("track") === "free") ? "free" : "main";

    if (track === "free") {
      db.prepare("UPDATE weekly_competitions SET free_is_paused = ? WHERE id = ?").run(paused ? 1 : 0, targetCompId);
    } else {
      db.prepare("UPDATE weekly_competitions SET is_paused = ? WHERE id = ?").run(paused ? 1 : 0, targetCompId);
    }
    notifyCompetitionResultsChanged();
    return json(response, 200, { ok: true, competitionId: targetCompId, is_paused: paused, track });
  }

  if (method === "GET" && pathName === "/api/admin/competition/questions") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;

    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const compId = Number(url.searchParams.get("competitionId")) || comp.id;
    const phase = Math.min(3, Math.max(1, Number(url.searchParams.get("phase")) || 1));
    const track = url.searchParams.get("track") === "free" ? "free" : "main";

    let questions = db.prepare(
      "SELECT id, question_index, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, hint, track FROM competition_questions WHERE competition_id = ? AND phase = ? AND track = ? ORDER BY question_index ASC"
    ).all(compId, phase, track);

    if (questions.length === 0 && track === "free") {
      seedSampleCompetitionQuestions(compId, "free");
      questions = db.prepare(
        "SELECT id, question_index, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, hint, track FROM competition_questions WHERE competition_id = ? AND phase = ? AND track = ? ORDER BY question_index ASC"
      ).all(compId, phase, track);
    }

    const formatted = questions.map(q => ({
      id: q.id,
      question_index: q.question_index,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d || null,
      correct_option: q.correct_option,
      explanation: q.explanation || "",
      hint: q.hint || "",
      track: q.track || track,
      questionNumber: q.question_index,
      questionText: q.question_text,
      optionA: q.option_a,
      optionB: q.option_b,
      optionC: q.option_c,
      optionD: q.option_d || null,
      correctOption: q.correct_option
    }));

    return json(response, 200, {
      ok: true,
      competitionId: compId,
      phase,
      track,
      questions: formatted
    });
  }

  if (method === "POST" && pathName === "/api/admin/competition/questions") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request);
    const { phase, questions } = body;
    const track = (body.track === "free" || url.searchParams.get("track") === "free") ? "free" : "main";
    const vnNow = getVietnamNow();
    const currentComp = getOrCreateCurrentCompetition(vnNow);
    const competitionId = body.competitionId || currentComp.id;

    if (!competitionId || !phase || !Array.isArray(questions)) {
      return error(response, 400, "Dữ liệu câu hỏi không hợp lệ.");
    }

    console.log(`[Admin Save Questions] Comp: ${competitionId}, Phase: ${phase}, Track: ${track}, Questions: ${questions.length}`);

    db.exec("BEGIN");
    try {
      const findExisting = db.prepare(`
        SELECT id FROM competition_questions
        WHERE competition_id = ? AND phase = ? AND question_index = ? AND track = ?
      `);
      const updateQ = db.prepare(`
        UPDATE competition_questions
        SET question_text = ?, option_a = ?, option_b = ?, option_c = ?, option_d = ?,
            correct_option = ?, explanation = ?, hint = ?
        WHERE id = ?
      `);
      const insertQ = db.prepare(`
        INSERT INTO competition_questions (
          competition_id, phase, question_index, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, hint, track
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const idx = i + 1;
        const qText = q.question_text || q.questionText || q.text || `Câu hỏi ${idx}`;
        const optA = q.option_a || q.optionA || "Đáp án A";
        const optB = q.option_b || q.optionB || "Đáp án B";
        const optC = q.option_c || q.optionC || "Đáp án C";
        const optD = q.option_d || q.optionD || null;
        const correct = q.correct_option || q.correctOption || q.correct || "A";
        const explanation = String(q.explanation || q.hint || "").trim();
        const hint = String(q.hint || q.explanation || "").trim();
        const existing = findExisting.get(competitionId, phase, idx, track);
        if (existing) {
          updateQ.run(qText, optA, optB, optC, optD, correct, explanation, hint, existing.id);
        } else {
          insertQ.run(competitionId, phase, idx, qText, optA, optB, optC, optD, correct, explanation, hint, track);
        }
      }
      // Remove trailing questions beyond new length only if they have no recorded student answers.
      db.prepare(`
        DELETE FROM competition_questions
        WHERE competition_id = ? AND phase = ? AND track = ? AND question_index > ?
          AND id NOT IN (SELECT DISTINCT question_id FROM competition_answers)
      `).run(competitionId, phase, track, questions.length);

      notifyCompetitionResultsChanged();
      db.exec("COMMIT");
      return json(response, 200, { ok: true, count: questions.length, track });
    } catch (e) {
      db.exec("ROLLBACK");
      console.error("Save questions error:", e);
      return error(response, 500, "Không thể lưu câu hỏi.");
    }
  }

  if (method === "POST" && pathName === "/api/admin/competition/update-topics") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request);
    const vnNow = getVietnamNow();
    const currentComp = getOrCreateCurrentCompetition(vnNow);
    const competitionId = body.competitionId || currentComp.id;
    const topicName = body.topicName || body.weekTopic || null;
    const weekNumber = (body.weekNumber !== undefined && body.weekNumber !== null && !isNaN(parseInt(body.weekNumber, 10)))
      ? parseInt(body.weekNumber, 10)
      : null;
    const { phase1Topic = null, phase2Topic = null, phase3Topic = null } = body;
    const track = body.track === "free" ? "free" : "main";
    if (!competitionId) return error(response, 400, "Thiếu competitionId.");

    if (track === "free") {
      db.prepare(`
        UPDATE weekly_competitions 
        SET free_week_number = coalesce(?, free_week_number),
            free_topic_name = coalesce(?, free_topic_name),
            free_phase1_topic = coalesce(?, free_phase1_topic),
            free_phase2_topic = coalesce(?, free_phase2_topic),
            free_phase3_topic = coalesce(?, free_phase3_topic)
        WHERE id = ?
      `).run(weekNumber, topicName, phase1Topic, phase2Topic, phase3Topic, competitionId);
    } else {
      db.prepare(`
        UPDATE weekly_competitions 
        SET week_number = coalesce(?, week_number),
            topic_name = coalesce(?, topic_name),
            phase1_topic = coalesce(?, phase1_topic),
            phase2_topic = coalesce(?, phase2_topic),
            phase3_topic = coalesce(?, phase3_topic)
        WHERE id = ?
      `).run(weekNumber, topicName, phase1Topic, phase2Topic, phase3Topic, competitionId);
    }

    notifyCompetitionResultsChanged();
    return json(response, 200, { ok: true, weekNumber, track });
  }

  if (method === "POST" && pathName === "/api/admin/competition/seed-samples") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request).catch(() => ({}));
    const track = (body?.track === "free" || url.searchParams.get("track") === "free") ? "free" : "main";
    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const compId = Number(body?.competitionId) || comp.id;

    db.prepare(`
      DELETE FROM competition_answers 
      WHERE question_id IN (
        SELECT id FROM competition_questions WHERE competition_id = ? AND track = ?
      )
    `).run(compId, track);
    db.prepare("DELETE FROM competition_questions WHERE competition_id = ? AND track = ?").run(compId, track);

    seedSampleCompetitionQuestions(compId, track);
    notifyCompetitionResultsChanged();
    return json(response, 200, { ok: true, message: `Đã nạp 30 câu hỏi mẫu cho ${track === "free" ? "Bảng Tự do" : "Bảng chính"}.` });
  }

  if (method === "POST" && pathName === "/api/admin/competition/simulate-time") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;

    const { preset, customIso } = await readJSON(request);
    const realVnNow = getVietnamRealNow();

    if (preset === "real" || preset === "reset") {
      simulatedTimeOffsetMs = 0;
    } else if (preset === "upcoming" || preset === "16:30" || preset === "15:30") {
      const target = new Date(realVnNow);
      if (target.getDay() === 0) target.setDate(target.getDate() + 1);
      target.setHours(16, 0, 0, 0);
      simulatedTimeOffsetMs = target.getTime() - realVnNow.getTime();
    } else if (preset === "open" || preset === "19:30") {
      const target = new Date(realVnNow);
      if (target.getDay() === 0) target.setDate(target.getDate() + 1);
      target.setHours(19, 30, 0, 0);
      simulatedTimeOffsetMs = target.getTime() - realVnNow.getTime();
    } else if (preset === "saturday_open" || preset === "sat_open" || preset === "sat_10:00") {
      const { monday } = getWeekRange(realVnNow);
      const target = new Date(monday);
      target.setDate(target.getDate() + 5);
      target.setHours(10, 0, 0, 0);
      simulatedTimeOffsetMs = target.getTime() - realVnNow.getTime();
    } else if (preset === "saturday_upcoming" || preset === "sat_upcoming" || preset === "sat_07:00") {
      const { monday } = getWeekRange(realVnNow);
      const target = new Date(monday);
      target.setDate(target.getDate() + 5);
      target.setHours(7, 0, 0, 0);
      simulatedTimeOffsetMs = target.getTime() - realVnNow.getTime();
    } else if (customIso) {
      const target = new Date(customIso);
      simulatedTimeOffsetMs = target.getTime() - realVnNow.getTime();
    }

    notifyCompetitionResultsChanged();

    const currentSimVnNow = getVietnamNow();
    return json(response, 200, {
      ok: true,
      simulatedTimeOffsetMs,
      serverTime: currentSimVnNow.toISOString(),
      displayTime: currentSimVnNow.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    });
  }

  if (method === "POST" && pathName === "/api/admin/competition/conclude-week") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;

    const vnNow = getVietnamNow();
    const comp = getOrCreateCurrentCompetition(vnNow);
    const result = awardCompetitionSundayRewards(comp.id);
    return json(response, 200, { ok: true, result });
  }

  if (method === "POST" && pathName === "/api/admin/arena/award-season") {
    const user = requireUser(request, response);
    if (!user || !isSuperAdmin(user)) return user ? error(response, 403, "Chỉ TA/Admin mới có quyền này.") : undefined;
    if (!requireCsrf(request, response, user)) return;

    const body = await readJSON(request).catch(() => ({}));
    const code = String(body.seasonCode || "AS1").trim().toUpperCase();
    const force = Boolean(body.force);
    const season = ARENA_SEASONS.find((s) => s.code === code) || ARENA_SEASONS[0];
    const result = awardArenaSeasonRewards(season, Date.now(), force);
    return json(response, result.ok ? 200 : 400, result);
  }


  if (method === "GET" && pathName === "/api/notifications") {
    const user = sessionFrom(request);
    if (!user) {
      return json(response, 200, {
        notifications: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
        unreadCount: 0,
        streamUnread: { activity: 0, announcement: 0 }
      });
    }

    const stream = url.searchParams.get("stream") || "activity";
    const category = url.searchParams.get("category") || "all";
    const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "10", 10)));
    const offset = (page - 1) * limit;

    try {
      const managedComms = db.prepare(`
        SELECT c.id, c.name, c.slug 
        FROM communities c
        WHERE c.creator_id = ? OR EXISTS (
          SELECT 1 FROM community_members cm 
          WHERE cm.community_id = c.id AND cm.user_id = ? AND cm.role = 'admin'
        )
      `).all(user.id, user.id);

      for (const mc of managedComms) {
        const joinedCount = db.prepare(`
          SELECT count(*) as count 
          FROM community_members 
          WHERE community_id = ? 
            AND user_id != ? 
            AND (status IS NULL OR status = 'active')
            AND created_at >= datetime('now', '-7 days')
        `).get(mc.id, user.id)?.count || 0;

        if (joinedCount >= 2) {
          const hasWeeklyJoinNotif = db.prepare(`
            SELECT id FROM notifications 
            WHERE user_id = ? 
              AND category = 'community' 
              AND link = ?
              AND title LIKE 'Cộng đồng % phát triển'
              AND created_at >= datetime('now', '-7 days')
          `).get(user.id, `/re/${mc.slug}`);

          if (!hasWeeklyJoinNotif) {
            createNotification(
              user.id,
              "activity",
              "community",
              `Cộng đồng ${mc.name} phát triển`,
              `Tuần qua đã có ${joinedCount} thành viên mới tham gia cộng đồng "${mc.name}". Hãy tiếp tục xây dựng và tương tác cùng các thành viên nhé!`,
              `/re/${mc.slug}`
            );
          }
        }
      }
    } catch (e) {
      console.error("[Auto Notif Check]", e.message);
    }

    let whereClause = "WHERE n.user_id = ? AND n.link NOT LIKE '#gift-claim/%'";
    const params = [user.id];
    const countParams = [user.id];

    if (stream === "announcement") {
      whereClause += " AND n.stream = 'announcement'";
    } else {
      whereClause += " AND n.stream = 'activity'";
      if (category === "unread") {
        whereClause += " AND n.is_read = 0";
      } else if (category && category !== "all") {
        whereClause += " AND n.category = ?";
        params.push(category);
        countParams.push(category);
      }
    }

    params.push(limit, offset);

    const rows = db.prepare(`
      SELECT n.*, u.display_name as actor_name, u.avatar as actor_avatar
      FROM notifications n
      LEFT JOIN users u ON u.id = n.actor_id
      ${whereClause}
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT ? OFFSET ?
    `).all(...params);

    const total = db.prepare(`
      SELECT count(*) as count 
      FROM notifications n
      ${whereClause}
    `).get(...countParams).count;

    const unreadTotal = db.prepare(`
      SELECT count(*) as count FROM notifications 
      WHERE user_id = ? AND is_read = 0 AND link NOT LIKE '#gift-claim/%'
    `).get(user.id).count;

    const activityUnread = db.prepare(`
      SELECT count(*) as count FROM notifications 
      WHERE user_id = ? AND stream = 'activity' AND is_read = 0 AND link NOT LIKE '#gift-claim/%'
    `).get(user.id).count;

    const announcementUnread = db.prepare(`
      SELECT count(*) as count FROM notifications 
      WHERE user_id = ? AND stream = 'announcement' AND is_read = 0 AND link NOT LIKE '#gift-claim/%'
    `).get(user.id).count;

    return json(response, 200, {
      notifications: rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      unreadCount: unreadTotal,
      streamUnread: {
        activity: activityUnread,
        announcement: announcementUnread
      }
    });
  }

  if (method === "GET" && pathName === "/api/notifications/unread-count") {
    const user = sessionFrom(request);
    if (!user) return json(response, 200, { unreadCount: 0, activityUnread: 0, announcementUnread: 0 });

    const unreadTotal = db.prepare("SELECT count(*) as count FROM notifications WHERE user_id = ? AND is_read = 0 AND link NOT LIKE '#gift-claim/%'").get(user.id).count;
    const activityUnread = db.prepare("SELECT count(*) as count FROM notifications WHERE user_id = ? AND stream = 'activity' AND is_read = 0 AND link NOT LIKE '#gift-claim/%'").get(user.id).count;
    const announcementUnread = db.prepare("SELECT count(*) as count FROM notifications WHERE user_id = ? AND stream = 'announcement' AND is_read = 0 AND link NOT LIKE '#gift-claim/%'").get(user.id).count;

    return json(response, 200, { unreadCount: unreadTotal, activityUnread, announcementUnread });
  }

  const notifReadMatch = pathName.match(/^\/api\/notifications\/(\d+)\/read$/);
  if (method === "PATCH" && notifReadMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const notifId = Number(notifReadMatch[1]);
    db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").run(notifId, user.id);
    return json(response, 200, { ok: true });
  }

  if (method === "POST" && pathName === "/api/notifications/mark-read") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const { ids, all, stream, category } = await readJSON(request);
    if (all) {
      let sql = "UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0 AND link NOT LIKE '#gift-claim/%'";
      const qParams = [user.id];
      if (stream) {
        sql += " AND stream = ?";
        qParams.push(stream);
      }
      if (stream !== "announcement" && category && category !== "all" && category !== "unread") {
        sql += " AND category = ?";
        qParams.push(category);
      }
      db.prepare(sql).run(...qParams);
    } else if (Array.isArray(ids) && ids.length > 0) {
      const placeholders = ids.map(() => "?").join(",");
      db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id IN (${placeholders})`).run(user.id, ...ids);
    }
    return json(response, 200, { ok: true });
  }

  const notifDeleteMatch = pathName.match(/^\/api\/notifications\/(\d+)$/);
  if (method === "DELETE" && notifDeleteMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const notifId = Number(notifDeleteMatch[1]);
    db.prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?").run(notifId, user.id);
    return json(response, 200, { ok: true });
  }

  if (method === "POST" && pathName === "/api/notifications/delete-batch") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const { ids, all, stream, category } = await readJSON(request);
    if (all) {
      if (stream !== "announcement" && stream && category === "unread") {
        db.prepare("DELETE FROM notifications WHERE user_id = ? AND stream = ? AND is_read = 0 AND link NOT LIKE '#gift-claim/%'").run(user.id, stream);
      } else if (stream !== "announcement" && stream && category && category !== "all") {
        db.prepare("DELETE FROM notifications WHERE user_id = ? AND stream = ? AND category = ? AND link NOT LIKE '#gift-claim/%'").run(user.id, stream, category);
      } else if (stream) {
        db.prepare("DELETE FROM notifications WHERE user_id = ? AND stream = ? AND link NOT LIKE '#gift-claim/%'").run(user.id, stream);
      } else {
        db.prepare("DELETE FROM notifications WHERE user_id = ? AND link NOT LIKE '#gift-claim/%'").run(user.id);
      }
    } else if (Array.isArray(ids) && ids.length > 0) {
      const placeholders = ids.map(() => "?").join(",");
      db.prepare(`DELETE FROM notifications WHERE user_id = ? AND id IN (${placeholders})`).run(user.id, ...ids);
    }
    return json(response, 200, { ok: true });
  }

  if (method === "POST" && pathName === "/api/notifications/broadcast") {
    const user = requireUser(request, response);
    if (!user || !isAdmin(user)) return user ? error(response, 403, "Chỉ quản trị viên mới có quyền phát thông báo.") : undefined;
    if (!requireCsrf(request, response, user)) return;
    const { title, content, link } = await readJSON(request);
    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return error(response, 400, "Tiêu đề không được để trống.");
    }
    if (!content || typeof content !== "string" || content.trim().length === 0) {
      return error(response, 400, "Nội dung thông báo không được để trống.");
    }
    broadcastNotification(title.trim(), content.trim(), (link || "").trim(), user.id);
    return json(response, 200, { ok: true, message: "Đã gửi thông báo đến toàn bộ thành viên." });
  }

  // ==================== HÒM THƯ VẬT PHẨM (/api/mailbox) ====================
  if (method === "GET" && pathName === "/api/mailbox/unread-count") {
    const user = sessionFrom(request);
    if (!user) return json(response, 200, { unclaimedCount: 0 });
    const unclaimedCount = Number(
      db.prepare("SELECT COUNT(*) AS count FROM admin_gift_claims WHERE user_id = ? AND claimed_at IS NULL AND COALESCE(is_deleted, 0) = 0").get(user.id)?.count || 0
    );
    return json(response, 200, { unclaimedCount });
  }

  if (method === "GET" && pathName === "/api/mailbox") {
    const user = sessionFrom(request);
    if (!user) return json(response, 200, { items: [], unclaimedCount: 0, total: 0 });
    const rows = db.prepare(`
      SELECT m.*, u.display_name AS actor_name, u.avatar AS actor_avatar
      FROM admin_gift_claims m
      LEFT JOIN users u ON u.id = m.actor_id
      WHERE m.user_id = ? AND COALESCE(m.is_deleted, 0) = 0
      ORDER BY CASE WHEN m.claimed_at IS NULL THEN 0 ELSE 1 END ASC, m.id DESC
      LIMIT 80
    `).all(user.id);

    const unclaimedCount = Number(
      db.prepare("SELECT COUNT(*) AS count FROM admin_gift_claims WHERE user_id = ? AND claimed_at IS NULL AND COALESCE(is_deleted, 0) = 0").get(user.id)?.count || 0
    );

    const items = rows.map(r => {
      const isRpCoin = r.item_key === "rp_coin" || Number(r.rp_amount) > 0;
      const rpAmount = isRpCoin ? Math.max(1, Number(r.rp_amount) || Number(r.quantity) || 1) : 0;
      return {
        id: r.id,
        title: r.mail_title || "Quà tặng từ RE:SEARCH",
        body: r.mail_body || "Phần thưởng đã được chuyển tới hòm thư của bạn.",
        source: r.mail_source || "system",
        rewardKind: isRpCoin ? "rp" : r.reward_kind,
        itemKey: r.item_key,
        level: r.level || 1,
        quantity: isRpCoin ? rpAmount : (r.quantity || 1),
        rpAmount,
        itemName: r.item_name,
        ctaLabel: r.cta_label,
        isClaimed: Boolean(r.claimed_at),
        claimedAt: r.claimed_at || null,
        createdAt: r.created_at,
        actorId: r.actor_id || null,
        actorName: r.actor_name || null,
        actorAvatar: r.actor_avatar || null
      };
    });

    return json(response, 200, { items, unclaimedCount, total: items.length });
  }

  const mailClaimMatch = pathName.match(/^\/api\/mailbox\/(\d+)\/claim$/);
  if (method === "POST" && mailClaimMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const mailId = Number(mailClaimMatch[1]);
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = handbook.claimHandbookGift(db, user, mailId, calculateUserStreak);
      db.exec("COMMIT");
      if (result.notFound) return error(response, 404, "Không tìm thấy thư thưởng.");
      const unclaimedCount = Number(
        db.prepare("SELECT COUNT(*) AS count FROM admin_gift_claims WHERE user_id = ? AND claimed_at IS NULL AND COALESCE(is_deleted, 0) = 0").get(user.id)?.count || 0
      );
      return json(response, 200, { ...result, unclaimedCount });
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (_) { }
      console.error("[Mailbox Claim Error]", err);
      return error(response, 500, "Không thể nhận vật phẩm lúc này.");
    }
  }

  if (method === "POST" && pathName === "/api/mailbox/claim-all") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = handbook.claimAllHandbookGifts(db, user, calculateUserStreak);
      db.exec("COMMIT");
      return json(response, 200, { ...result, unclaimedCount: 0 });
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (_) { }
      console.error("[Mailbox Claim All Error]", err);
      return error(response, 500, "Không thể nhận tất cả vật phẩm lúc này.");
    }
  }

  if (method === "POST" && pathName === "/api/mailbox/delete-claimed") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const body = await readJSON(request).catch(() => ({}));
    if (body && body.id) {
      const target = db.prepare("SELECT claimed_at FROM admin_gift_claims WHERE id = ? AND user_id = ?").get(Number(body.id), user.id);
      if (!target) return error(response, 404, "Không tìm thấy thư.");
      if (!target.claimed_at) return error(response, 400, "Hãy nhận vật phẩm trước khi xoá thư.");
      db.prepare("UPDATE admin_gift_claims SET is_deleted = 1 WHERE id = ? AND user_id = ?").run(Number(body.id), user.id);
      return json(response, 200, { ok: true, message: "Đã xoá thư." });
    }
    const info = db.prepare("UPDATE admin_gift_claims SET is_deleted = 1 WHERE user_id = ? AND claimed_at IS NOT NULL AND COALESCE(is_deleted, 0) = 0").run(user.id);
    return json(response, 200, { ok: true, deletedCount: info.changes, message: "Đã dọn các thư đã nhận." });
  }

  // ==================== HỆ THỐNG THEO DÕI & CỘNG SỰ (/api/partners) ====================
  if (method === "GET" && pathName === "/api/partners/resolve") {
    const q = url.searchParams.get("q") || "";
    const target = resolvePartnerTargetUser(q);
    if (!target) return error(response, 404, "Không tìm thấy người dùng với mã hoặc ID này.");
    return json(response, 200, {
      ok: true,
      user: {
        id: target.id,
        userCode: String(target.id).padStart(5, "0"),
        inviteCode: ensureUserInviteCode(target.id),
        displayName: target.display_name,
        avatar: target.avatar || getAvatarEmoji(target.display_name)
      }
    });
  }

  if (method === "GET" && pathName === "/api/partners") {
    const user = requireUser(request, response);
    if (!user) return;
    const todayKey = progress.day();
    const myInviteCode = ensureUserInviteCode(user.id);

    const followingRows = db.prepare(`
      SELECT u.id, u.display_name, u.avatar, u.role, u.bio, u.cover_image, u.namecard_frame, u.avatar_frame, u.namecard_layout,
             uf.notify_posts, uf.nickname, uf.created_at AS followed_at,
             EXISTS(SELECT 1 FROM user_follows rev WHERE rev.follower_id = u.id AND rev.followee_id = ?) AS follows_viewer
      FROM user_follows uf
      JOIN users u ON u.id = uf.followee_id
      WHERE uf.follower_id = ?
      ORDER BY follows_viewer DESC, uf.created_at DESC
    `).all(user.id, user.id);

    const followerRows = db.prepare(`
      SELECT u.id, u.display_name, u.avatar, u.role, u.bio, u.cover_image, u.namecard_frame, u.avatar_frame, u.namecard_layout,
             uf.created_at AS followed_at,
             (SELECT cur.notify_posts FROM user_follows cur WHERE cur.follower_id = ? AND cur.followee_id = u.id) AS my_notify_posts
      FROM user_follows uf
      JOIN users u ON u.id = uf.follower_id
      WHERE uf.followee_id = ?
      ORDER BY (my_notify_posts IS NOT NULL) DESC, uf.created_at DESC
    `).all(user.id, user.id);

    const giftedTodayRows = db.prepare("SELECT receiver_id FROM partner_daily_coins WHERE sender_id = ? AND day_key = ?").all(user.id, todayKey);
    const giftedSet = new Set(giftedTodayRows.map(r => r.receiver_id));
    const todayCoinsSent = giftedSet.size;

    const buildRow = (r, isFollowing, followsViewer, notifyPostsVal) => {
      checkAndRevertExpiredUserDecorations(r.id);
      const streakInfo = calculateUserStreak(r.id);
      const currentStreak = streakInfo.streak || 0;
      const maxStreak = getUserMaxStreak(r.id);
      const streakTier = streakInfo.streakTier || 0;
      const streakTitle = streakInfo.streakTitle || getStreakTitle(currentStreak, streakTier);
      const titles = [...getNamecardTitles(Math.max(currentStreak, maxStreak)), ...achievements.owned(db, r.id)];
      const layout = normalizeNamecardLayout(r.namecard_layout, titles);
      const selectedTitle = titles.find(t => t.id === layout.title);
      const displayTitle = layout.title === "auto" ? streakTitle : layout.title === "none" ? "" : (selectedTitle?.label || "");
      const displayTitleTier = layout.title === "auto" ? streakTier : (selectedTitle?.tier ?? null);
      const level = progress.enabled ? progress.totals(db, r.id).level : null;
      const cleanBio = (r.bio || "Hỏi, trao đổi, cùng tiến bộ 🌱").replace(/\s+/g, " ").trim();
      return {
        userId: r.id,
        userCode: String(r.id).padStart(5, "0"),
        inviteCode: ensureUserInviteCode(r.id),
        displayName: r.display_name,
        avatar: r.avatar || getAvatarEmoji(r.display_name),
        role: r.role,
        avatarFrame: (r.avatar_frame && r.avatar_frame !== "default") ? r.avatar_frame : "default",
        namecardFrame: (r.namecard_frame && r.namecard_frame !== "default") ? r.namecard_frame : "none",
        coverImage: r.cover_image || "default",
        streakTier,
        level,
        displayTitle,
        displayTitleTier,
        badge: selectedTitle?.level ? selectedTitle : null,
        bio: cleanBio,
        isFollowing: Boolean(isFollowing),
        followsViewer: Boolean(followsViewer),
        isPartner: Boolean(isFollowing && followsViewer),
        notifyPosts: Boolean(notifyPostsVal),
        giftedCoinToday: giftedSet.has(r.id),
        nickname: r.nickname || "",
        canGiftCoinToday: Boolean(isFollowing && followsViewer) && !giftedSet.has(r.id)
      };
    };

    const following = followingRows
      .filter(r => r.display_name !== "Vô danh")
      .map(r => buildRow(r, true, Boolean(r.follows_viewer), r.notify_posts !== 0));

    const nicknames = new Map(followingRows.map(r => [r.id, r.nickname]));
    const followers = followerRows
      .filter(r => r.display_name !== "Vô danh")
      .map(r => buildRow({...r, nickname: nicknames.get(r.id)}, r.my_notify_posts !== null && r.my_notify_posts !== undefined, true, r.my_notify_posts !== 0));

    const partnersCount = following.filter(x => x.isPartner).length;
    const totalReferrals = Number(db.prepare("SELECT COUNT(*) AS count FROM user_referrals WHERE inviter_id = ?").get(user.id)?.count || 0);
    const boundInviter = db.prepare(`
      SELECT ur.inviter_id, u.display_name
      FROM user_referrals ur
      JOIN users u ON u.id = ur.inviter_id
      WHERE ur.invitee_id = ?
    `).get(user.id);

    let accountAgeDays = 999;
    const meRow = db.prepare("SELECT created_at, bio, cover_image, namecard_frame, avatar_frame, namecard_layout FROM users WHERE id = ?").get(user.id);
    if (meRow?.created_at) {
      const createdStr = meRow.created_at.endsWith("Z") ? meRow.created_at : meRow.created_at.replace(" ", "T") + "Z";
      const createdMs = Date.parse(createdStr);
      if (Number.isFinite(createdMs)) {
        accountAgeDays = (Date.now() - createdMs) / (24 * 60 * 60 * 1000);
      }
    }

    const myStreak = calculateUserStreak(user.id);
    const myTitles = [...getNamecardTitles(Math.max(myStreak.streak || 0, getUserMaxStreak(user.id))), ...achievements.owned(db, user.id)];
    const myLayout = normalizeNamecardLayout(meRow?.namecard_layout, myTitles);
    const mySelTitle = myTitles.find(t => t.id === myLayout.title);
    const myDisplayTitle = myLayout.title === "auto" ? (myStreak.streakTitle || getStreakTitle(myStreak.streak, myStreak.streakTier)) : myLayout.title === "none" ? "" : (mySelTitle?.label || "");

    return json(response, 200, {
      me: {
        id: user.id,
        userCode: String(user.id).padStart(5, "0"),
        inviteCode: myInviteCode,
        displayName: user.display_name,
        avatar: user.avatar || getAvatarEmoji(user.display_name),
        role: user.role,
        streakTier: myStreak.streakTier || 0,
        level: progress.enabled ? progress.totals(db, user.id).level : null,
        displayTitle: myDisplayTitle,
        bio: meRow?.bio || "Hỏi, trao đổi, cùng tiến bộ 🌱",
        coverImage: meRow?.cover_image || "default",
        namecardFrame: (meRow?.namecard_frame && meRow.namecard_frame !== "default") ? meRow.namecard_frame : "none",
        avatarFrame: (meRow?.avatar_frame && meRow.avatar_frame !== "default") ? meRow.avatar_frame : "default"
      },
      following,
      followers,
      counts: {
        followingCount: following.length,
        followersCount: followers.length,
        partnersCount,
        todayCoinsSent,
        coinGiftAmount: PARTNER_DAILY_COIN_AMOUNT
      },
      invite: {
        count: Math.min(5, totalReferrals),
        totalReferrals,
        maxSlots: 5,
        hasBoundInviter: Boolean(boundInviter),
        boundInviterName: boundInviter?.display_name || null,
        canRedeemInvite: Boolean(!boundInviter && accountAgeDays <= 7),
        milestones: PARTNER_INVITE_MILESTONES.map(m => ({
          ...m,
          unlocked: totalReferrals >= m.slot
        }))
      }
    });
  }

  if (method === "POST" && pathName === "/api/partners/follow") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`follow:${user.id}`, 60, 15 * 60 * 1000)) {
      return error(response, 429, "Bạn thao tác quá nhanh, vui lòng thử lại sau.");
    }
    const body = await readJSON(request).catch(() => ({}));
    const target = body.targetUserId
      ? resolvePartnerTargetUser(String(body.targetUserId))
      : resolvePartnerTargetUser(body.query || body.code || "");
    if (!target) return error(response, 404, "Không tìm thấy người dùng phù hợp.");
    if (target.id === user.id) return error(response, 400, "Bạn không thể tự theo dõi chính mình.");

    const existing = db.prepare("SELECT notify_posts FROM user_follows WHERE follower_id = ? AND followee_id = ?").get(user.id, target.id);
    const reverse = Boolean(db.prepare("SELECT 1 FROM user_follows WHERE follower_id = ? AND followee_id = ?").get(target.id, user.id));
    const followerCount = () => db.prepare("SELECT count(*) AS n FROM user_follows WHERE followee_id=?").get(target.id).n;
    const desiredAction = body.action === "follow" ? "follow" : body.action === "unfollow" ? "unfollow" : (existing ? "unfollow" : "follow");

    if (desiredAction === "unfollow") {
      db.prepare("DELETE FROM user_follows WHERE follower_id = ? AND followee_id = ?").run(user.id, target.id);
      return json(response, 200, {
        ok: true,
        targetUserId: target.id,
        targetDisplayName: target.display_name, followersCount: followerCount(),
        isFollowing: false,
        followsViewer: reverse,
        isPartner: false,
        notifyPosts: false,
        message: `Đã bỏ theo dõi ${target.display_name}.`
      });
    }

    if (!existing) {
      db.prepare("INSERT OR IGNORE INTO user_follows (follower_id, followee_id, notify_posts) VALUES (?, ?, 1)").run(user.id, target.id);
      if (reverse) {
        createNotification(
          target.id,
          "activity",
          "community",
          "Cộng sự mới",
          `${user.display_name} đã theo dõi lại bạn. Hai bạn hiện là cộng sự trên RE:SEARCH!`,
          `#namecard/${user.id}`,
          user.id
        );
      } else {
        createNotification(
          target.id,
          "activity",
          "community",
          "Người theo dõi mới",
          `${user.display_name} đã bắt đầu theo dõi bạn.`,
          `#namecard/${user.id}`,
          user.id
        );
      }
    }

    const isPartner = Boolean(reverse);
    return json(response, 200, {
      ok: true,
      targetUserId: target.id,
      targetDisplayName: target.display_name, followersCount: followerCount(),
      isFollowing: true,
      followsViewer: reverse,
      isPartner,
      notifyPosts: existing ? existing.notify_posts !== 0 : true,
      message: isPartner
        ? `Bạn và ${target.display_name} đã trở thành cộng sự!`
        : `Đã theo dõi ${target.display_name}.`
    });
  }

  if (method === "PATCH" && pathName === "/api/partners/nickname") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const { targetUserId, nickname } = await readJSON(request).catch(() => ({}));
    if (!Number.isSafeInteger(targetUserId) || typeof nickname !== "string" || nickname.length > 40) {
      return error(response, 400, "Tên gợi nhớ tối đa 40 ký tự.");
    }
    const name = nickname.trim().replace(/\s+/g, " ");
    const result = db.prepare("UPDATE user_follows SET nickname=? WHERE follower_id=? AND followee_id=?").run(name, user.id, targetUserId);
    if (!result.changes) return error(response, 403, "Bạn chưa theo dõi người này.");
    return json(response, 200, {ok:true, nickname:name});
  }

  if (method === "PATCH" && pathName === "/api/partners/notify") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const body = await readJSON(request).catch(() => ({}));
    const targetUserId = Number(body.targetUserId);
    if (!targetUserId) return error(response, 400, "Thiếu thông tin người dùng.");
    const existing = db.prepare("SELECT notify_posts FROM user_follows WHERE follower_id = ? AND followee_id = ?").get(user.id, targetUserId);
    if (!existing) return error(response, 400, "Bạn cần theo dõi người này trước khi cài đặt thông báo.");
    const nextVal = body.notifyPosts === undefined ? (existing.notify_posts ? 0 : 1) : (body.notifyPosts ? 1 : 0);
    db.prepare("UPDATE user_follows SET notify_posts = ? WHERE follower_id = ? AND followee_id = ?").run(nextVal, user.id, targetUserId);
    return json(response, 200, {
      ok: true,
      targetUserId,
      notifyPosts: Boolean(nextVal),
      message: nextVal ? "Đã bật thông báo khi người này đăng bài." : "Đã tắt thông báo bài đăng của người này."
    });
  }

  if (method === "POST" && pathName === "/api/partners/gift-coin") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const body = await readJSON(request).catch(() => ({}));
    const targetUserId = Number(body.targetUserId);
    if (!targetUserId || targetUserId === user.id) {
      return error(response, 400, "Người nhận không hợp lệ.");
    }
    const target = resolvePartnerTargetUser(String(targetUserId));
    if (!target) return error(response, 404, "Không tìm thấy người nhận.");

    const mutual = db.prepare(`
      SELECT 1 FROM user_follows a JOIN user_follows b
        ON a.follower_id=b.followee_id AND a.followee_id=b.follower_id
      WHERE a.follower_id=? AND a.followee_id=?
    `).get(user.id, target.id);
    if (!mutual) return error(response, 403, "Chỉ có thể tặng RP cho cộng sự.");

    const dayKey = progress.day();
    const alreadySent = db.prepare("SELECT 1 FROM partner_daily_coins WHERE sender_id = ? AND receiver_id = ? AND day_key = ?").get(user.id, target.id, dayKey);
    if (alreadySent) {
      return error(response, 400, "Hôm nay bạn đã tặng xu cho người này rồi.");
    }
    const sentTodayCount = Number(db.prepare("SELECT COUNT(*) AS count FROM partner_daily_coins WHERE sender_id = ? AND day_key = ?").get(user.id, dayKey)?.count || 0);

    db.exec("BEGIN IMMEDIATE");
    try {
      const claim = handbook.createHandbookGiftClaim(db, {
        targetUserId: target.id,
        actorId: user.id,
        rewardKind: "rp",
        rpAmount: PARTNER_DAILY_COIN_AMOUNT,
        mailTitle: "Quà xu từ cộng sự",
        mailBody: `${user.display_name} gửi tặng bạn ${PARTNER_DAILY_COIN_AMOUNT} RP vàng trong ngày hôm nay.`,
        mailSource: "partner_coin"
      });
      db.prepare("INSERT INTO partner_daily_coins (sender_id, receiver_id, day_key, mail_id) VALUES (?, ?, ?, ?)").run(
        user.id,
        target.id,
        dayKey,
        claim.id
      );
      db.exec("COMMIT");
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (_) { }
      if (err && String(err.message || "").includes("UNIQUE")) {
        return error(response, 400, "Hôm nay bạn đã tặng xu cho người này rồi.");
      }
      throw err;
    }

    return json(response, 200, {
      ok: true,
      targetUserId: target.id,
      giftedCoinToday: true,
      todayCoinsSent: sentTodayCount + 1,
      message: `Đã gửi ${PARTNER_DAILY_COIN_AMOUNT} RP vàng tới hòm thư của ${target.display_name}!`
    });
  }

  if (method === "POST" && pathName === "/api/partners/redeem-invite") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    if (!rateLimit(`redeem-invite:${user.id}`, 10, 15 * 60 * 1000)) {
      return error(response, 429, "Bạn thử quá nhiều lần, vui lòng đợi ít phút.");
    }
    const body = await readJSON(request).catch(() => ({}));
    const rawCode = String(body.code || "").trim();
    if (!rawCode) return error(response, 400, "Vui lòng nhập mã mời cộng sự.");
    try {
      const result = applyPartnerInviteCode(user.id, rawCode);
      return json(response, 200, {
        ok: true,
        inviter: result.inviter,
        message: `Đã kết nối cộng sự với ${result.inviter.displayName}! Kiểm tra hòm thư để nhận 50 RP vàng chào mừng.`
      });
    } catch (err) {
      return error(response, 400, err.message || "Không thể áp dụng mã mời này.");
    }
  }

  // ==================== TRÒ CHƠI LUYỆN NÃO (/api/brain-games) ====================
  if (await gamesRealtime.handleGamesHttp(request, response, pathName, method, { db, sessionFrom, requireUser, requireCsrf, readJSON, getAvatarEmoji, calculateUserStreak })) {
    return;
  }
  if (method === "GET" && pathName === "/api/brain-games/state") {
    const user = sessionFrom(request);
    return json(response, 200, {
      ok: true,
      authenticated: Boolean(user),
      ...buildBrainGamesUserState(user ? user.id : null)
    });
  }

  if (method === "POST" && pathName === "/api/brain-games/record") {
    const user = requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return;
    const {key,n,seed,moves} = await readJSON(request);
    if (!Object.hasOwn(arcadeCore.sizes,key) || !arcadeCore.sizes[key].includes(n) ||
        !Number.isInteger(seed) || seed<1 || seed>4294967295 || !Array.isArray(moves) || moves.length>30000)
      return error(response,400,"Dữ liệu ván chơi không hợp lệ.");
    const game = arcadeCore.create(key,n,seed);
    for (const action of moves) if (!arcadeCore.move(game,action)) return error(response,400,"Nước đi không hợp lệ.");
    if (game.score>0) db.prepare(`INSERT INTO user_arcade_records(user_id,game_key,size,score) VALUES(?,?,?,?)
      ON CONFLICT(user_id,game_key,size) DO UPDATE SET score=MAX(score,excluded.score)`).run(user.id,key,n,game.score);
    return json(response,200,{ok:true, score:game.score});
  }
  if (method === "POST" && pathName === "/api/brain-games/complete") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return;
    const body = await readJSON(request).catch(() => ({}));
    const gameKey = String(body.gameKey || "").trim().toLowerCase();
    if (!BRAIN_GAME_KEYS.includes(gameKey)) {
      return error(response, 400, "Trò chơi không hợp lệ.");
    }
    const solveSeconds = Math.min(86400, Math.max(1, parseInt(body.solveSeconds, 10) || 1));
    const hintsUsed = Math.min(99, Math.max(0, parseInt(body.hintsUsed, 10) || 0));
    const todayKey = progress.day();

    if (body.dayKey !== todayKey) return error(response, 409, "Đã sang ngày mới. Hãy mở lại trò chơi.");
    if (brainBoards.get(gameKey)?.day !== todayKey) {
      brainBoards.set(gameKey, {day:todayKey, puzzle:brainCore.dailyPuzzle(todayKey, gameKey)});
    }
    if (!brainCore.validAnswer(gameKey, brainBoards.get(gameKey).puzzle, body.answer)) {
      return error(response, 400, "Lời giải chưa khớp với đề hôm nay.");
    }
    let rpAwarded = 0;
    let firstDailySolve = false;

    db.exec("BEGIN IMMEDIATE");
    try {
      const existingDaily = db.prepare(`
        SELECT id FROM user_brain_game_runs
        WHERE user_id = ? AND game_key = ? AND day_key = ? AND is_daily = 1
      `).get(user.id, gameKey, todayKey);

      if (!existingDaily) {
        firstDailySolve = true;
        db.prepare(`
          INSERT INTO user_brain_game_runs (user_id, game_key, day_key, is_daily, solve_seconds, hints_used)
          VALUES (?, ?, ?, 1, ?, ?)
        `).run(user.id, gameKey, todayKey, solveSeconds, hintsUsed);

        if (progress.enabled) {
          progress.credit(
            db,
            user.id,
            `brain:${todayKey}:${gameKey}`,
            `Hoàn thành ${BRAIN_GAME_LABELS[gameKey]} hằng ngày`,
            0,
            BRAIN_DAILY_SINGLE_RP
          );
          rpAwarded = db.prepare("SELECT rp FROM reward_log WHERE user_id=? AND source=?")
            .get(user.id, `brain:${todayKey}:${gameKey}`)?.rp || 0;
        }
      }
      db.exec("COMMIT");
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (_) { }
      console.error("[Brain Games Complete Error]", err);
      return error(response, 500, "Không thể lưu kết quả trò chơi.");
    }

    return json(response, 200, {
      ok: true,
      firstDailySolve,
      alreadySolvedToday: !firstDailySolve,
      rpAwarded,
      ...buildBrainGamesUserState(user.id)
    });
  }

  return error(response, 404, "Không tìm thấy API này.");
}

function serveStatic(request, response, url) {
  let relative =
    url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  if (relative.includes("\0"))
    return error(response, 400, "Đường dẫn không hợp lệ.");

  if ((url.pathname === "/submit" || url.pathname === "/shop" || url.pathname === "/limited" || url.pathname.startsWith("/re/") || url.pathname === "/re") && !path.extname(url.pathname)) {
    relative = "/index.html";
  }

  const lowerRel = relative.toLowerCase();
  if (request.headers["sec-fetch-dest"] === "document" && /^\/(covers|public\/assets\/wallpapers)\//.test(lowerRel)) {
    return error(response,403,"Hãy xem ảnh trong RE:SEARCH.");
  }

  if (
    lowerRel.includes("admin-preview") ||
    lowerRel.startsWith("/data") ||
    lowerRel.includes("/data/") ||
    lowerRel.startsWith("/.") ||
    lowerRel.includes("/.") ||
    lowerRel === "/server.js" ||
    lowerRel.startsWith("/server.js") ||
    lowerRel.startsWith("/package") ||
    lowerRel.startsWith("/fly.toml") ||
    lowerRel.startsWith("/dockerfile") ||
    lowerRel.endsWith(".db") ||
    lowerRel.endsWith(".sqlite") ||
    lowerRel.endsWith(".db-wal") ||
    lowerRel.endsWith(".db-shm") ||
    lowerRel.endsWith(".sql") ||
    lowerRel.endsWith(".env") ||
    lowerRel.endsWith(".toml") ||
    (lowerRel.endsWith(".json") && lowerRel !== "/manifest.json") ||
    lowerRel.endsWith(".log") ||
    lowerRel.endsWith(".sh") ||
    lowerRel.endsWith(".md")
  ) {
    return error(response, 404, "Không tìm thấy trang.");
  }

  let file = path.resolve(ROOT, `.${relative}`);
  if (relative === "/games") {
    const qs = url.search || "";
    response.writeHead(302, { Location: `/games/${qs}` });
    response.end();
    return;
  }
  if (relative === "/games/") {
    file = path.resolve(ROOT, "games-app", "index.html");
    relative = "/games/index.html";
  } else if (relative.startsWith("/games/")) {
    const sub = relative.slice("/games/".length);
    file = path.resolve(ROOT, "games-app", sub);
  }
  const acceptHeader = String(request.headers.accept || "");
  if (
    file.startsWith(ROOT + path.sep) &&
    !file.startsWith(DATABASE_DIR + path.sep) &&
    file !== DATABASE_PATH &&
    file !== path.resolve(ROOT, "server.js") &&
    !fs.existsSync(file) &&
    /\.(png|jpe?g)$/i.test(file) &&
    acceptHeader.includes("image/webp")
  ) {
    const webpCandidate = file.replace(/\.(png|jpe?g)$/i, ".webp");
    if (fs.existsSync(webpCandidate)) {
      file = webpCandidate;
    }
  }

  if (
    !file.startsWith(ROOT + path.sep) ||
    file.startsWith(DATABASE_DIR + path.sep) ||
    file === DATABASE_PATH ||
    file === path.resolve(ROOT, "server.js") ||
    !fs.existsSync(file) ||
    fs.statSync(file).isDirectory()
  )
    return error(response, 404, "Không tìm thấy trang.");

  const extension = path.extname(file).toLowerCase();
  const allowedExtensions = [
    ".html", ".css", ".js", ".png", ".jpg", ".jpeg", ".webp",
    ".gif", ".svg", ".ico", ".mp3", ".m4a", ".wav", ".ogg",
    ".webm", ".woff2", ".ttf", ".txt", ".xml", ".json", ".pdf"
  ];

  if (extension === ".mesh" && relative.startsWith("/public/assets/bookshelf/studio/")) allowedExtensions.push(".mesh");
  if (!allowedExtensions.includes(extension)) {
    return error(response, 404, "Không tìm thấy trang.");
  }

  if (extension === ".pdf" && !relative.startsWith("/public/assets/bookshelf/")) {
    return error(response, 404, "Không tìm thấy trang.");
  }

  if (extension === ".js" && relative !== "/app.js" && relative !== "/book-reader.js" && relative !== "/handbook_ui.js" && relative !== "/namecard-grid.js" && relative !== "/sw.js" && !relative.startsWith("/public/") && !relative.startsWith("/games/")) {
    return error(response, 404, "Không tìm thấy trang.");
  }

  const stat = fs.statSync(file);
  const fileSize = stat.size;
  const etag = `W/"${fileSize.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const headers = {
    "Content-Type": MIME[extension] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-App-Build": APP_BUILD_ID,
    "X-App-Version": APP_VERSION,
  };
  if (progress.trial) {
    headers["Cache-Control"]="no-store";
  } else if (relative === "/sw.js") {
    headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
    headers["Service-Worker-Allowed"] = "/";
  } else if (extension === ".html") {
    headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
    headers["Pragma"] = "no-cache";
    headers["Expires"] = "0";
  } else if (relative.startsWith("/frames/")) {
    headers["Cache-Control"] = "public, max-age=3600, stale-while-revalidate=86400";
    headers["ETag"] = etag;
  } else if (relative.startsWith("/public/") || [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".mp3", ".wav", ".woff2", ".ttf"].includes(extension)) {
    headers["Cache-Control"] = "public, max-age=604800, stale-while-revalidate=2592000";
    headers["ETag"] = etag;
  } else if ([".css", ".js"].includes(extension)) {
    headers["Cache-Control"] = "public, max-age=3600, must-revalidate";
    headers["ETag"] = etag;
  }
  if (extension === ".webp" && /\.(png|jpe?g)$/i.test(relative)) {
    headers["Vary"] = "Accept";
  }

  if (progress.enabled && relative === "/index.html") {
    const html = fs.readFileSync(file,"utf8").replace("</head>",'<link rel="stylesheet" href="/public/assets/points/journey.css?v='+APP_BUILD_ID+'"><script src="/public/assets/points/journey.js?v='+APP_BUILD_ID+'" defer></script></head>');
    response.writeHead(200,headers);
    response.end(request.method==="HEAD" ? undefined : html);
    return;
  }
  if (headers["ETag"] && request.headers["if-none-match"] === etag) {
    response.writeHead(304, headers);
    response.end();
    return;
  }

  const isRangeMedia = [".mp3", ".m4a", ".wav", ".ogg", ".webm"].includes(extension);
  if (isRangeMedia) {
    headers["Accept-Ranges"] = "bytes";
  }
  const rangeHeader = request.headers.range;
  if (isRangeMedia && rangeHeader && typeof rangeHeader === "string" && rangeHeader.startsWith("bytes=")) {
    const parts = rangeHeader.replace(/bytes=/, "").split("-");
    const start = parts[0] ? parseInt(parts[0], 10) : 0;
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= fileSize || end >= fileSize || start > end) {
      response.writeHead(416, { "Content-Range": `bytes */${fileSize}` });
      response.end();
      return;
    }
    const chunkSize = (end - start) + 1;
    headers["Content-Range"] = `bytes ${start}-${end}/${fileSize}`;
    headers["Content-Length"] = chunkSize;
    response.writeHead(206, headers);
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    fs.createReadStream(file, { start, end }).pipe(response);
    return;
  }

  const compressibleExt = [".html", ".css", ".js", ".svg", ".json", ".xml", ".txt"].includes(extension);
  const acceptEncoding = String(request.headers["accept-encoding"] || "");
  if (compressibleExt && fileSize >= 1024 && /\bgzip\b/i.test(acceptEncoding) && request.method !== "HEAD") {
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = headers["Vary"] ? `${headers["Vary"]}, Accept-Encoding` : "Accept-Encoding";
    response.writeHead(200, headers);
    fs.createReadStream(file).pipe(zlib.createGzip({ level: 6 })).pipe(response);
    return;
  }

  headers["Content-Length"] = fileSize;
  response.writeHead(200, headers);
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  fs.createReadStream(file).pipe(response);
}
const server = http.createServer(async (request, response) => {
  try {
    if (progress.trial && !["127.0.0.1","localhost","127.0.0.1:"+PORT,"localhost:"+PORT].includes(request.headers.host)) return error(response,403,"Chỉ dùng bản thử nghiệm trên máy cục bộ.");
    const url = new URL(
      request.url,
      `http://${request.headers.host || "localhost"}`,
    );

    if (url.hostname.toLowerCase() === "www.research.id.vn") {
      response.writeHead(308, {
        Location: `https://research.id.vn${url.pathname}${url.search}`,
        "Cache-Control": "public, max-age=3600",
      });
      response.end();
      return;
    }

    if (url.hostname.toLowerCase() === "re-search.fly.dev" && !url.pathname.startsWith("/api/") && url.pathname !== "/ws/games") {
      response.writeHead(308, {
        Location: `https://research.id.vn${url.pathname}${url.search}`,
        "Cache-Control": "public, max-age=3600",
      });
      response.end();
      return;
    }

    if (isMaintenanceMode()) {
      const viewer = sessionFrom(request);
      const isAdminSession = Boolean(viewer && viewer.role === "admin");
      const isAuthGateRoute =
        url.pathname === "/__admin" ||
        (request.method === "POST" && (
          url.pathname === "/api/auth/login" ||
          url.pathname === "/api/auth/google" ||
          url.pathname === "/api/handbook/membership/webhook" ||
          url.pathname === "/api/handbook/membership/webhook/sepay"
        ));

      if (!isAdminSession && !isAuthGateRoute) {
        const maintHeaders = {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0",
          "Retry-After": "300"
        };
        if (url.pathname.startsWith("/api/")) {
          const payload = JSON.stringify({
            error: "RE:SEARCH đang tiến hành bảo trì",
            remaining: formatMaintenanceRemaining(MAINTENANCE_TARGET_MS - Date.now())
          });
          response.writeHead(503, { ...maintHeaders, "Content-Type": "application/json; charset=utf-8" });
          response.end(request.method === "HEAD" ? undefined : payload);
          return;
        }
        const html = renderMaintenanceHtml();
        response.writeHead(503, { ...maintHeaders, "Content-Type": "text/html; charset=utf-8" });
        response.end(request.method === "HEAD" ? undefined : html);
        return;
      }

      if (url.pathname === "/__admin" && ["GET", "HEAD"].includes(request.method)) {
        if (isAdminSession) {
          response.writeHead(302, { Location: "/" });
          response.end();
          return;
        }
        const loginHtml = renderAdminMaintenanceLoginHtml();
        response.writeHead(200, {
          "Cache-Control": "no-store",
          "Content-Type": "text/html; charset=utf-8"
        });
        response.end(request.method === "HEAD" ? undefined : loginHtml);
        return;
      }
    }

    if (url.pathname.startsWith("/api/"))
      return await api(request, response, url);
    if (["GET", "HEAD"].includes(request.method))
      return serveStatic(request, response, url);
    return error(response, 405, "Phương thức không được hỗ trợ.");
  } catch (e) {
    console.error(e);
    if (!response.headersSent)
      error(
        response,
        e.message === "PAYLOAD_TOO_LARGE" ? 413 : 400,
        e.message === "INVALID_JSON"
          ? "Dữ liệu gửi lên không hợp lệ."
          : "Không thể xử lý yêu cầu.",
      );
  }
});

function checkAndAwardWeeklyRewards() {
  try {
    progress.awardWeeklyActivity(db);
  } catch (e) {
    console.error("Cronjob thưởng tuần lỗi:", e);
  }
}

function checkAndAwardSundayCompetitionRewards() {
  try {
    const vnNow = getVietnamNow();
    const formatYMD = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    const todayStr = formatYMD(vnNow);

    const pastUnconcluded = db.prepare("SELECT id FROM weekly_competitions WHERE end_date < ? AND status != 'concluded'").all(todayStr);
    for (const p of pastUnconcluded) {
      awardCompetitionSundayRewards(p.id);
    }

    const comp = getOrCreateCurrentCompetition(vnNow);
    if (comp && comp.status !== 'concluded') {
      const day = vnNow.getDay();
      const h = vnNow.getHours();
      if (day === 0 && h >= 12) {
        awardCompetitionSundayRewards(comp.id);
      }
    }
  } catch (e) {
    console.error("Cronjob thi đua tuần lỗi:", e);
  }
}

function broadcastScheduledSystemNotif(stream, category, title, content, link = "") {
  const users = db.prepare("SELECT id FROM users").all();
  if (!users.length) return 0;
  const insertStmt = db.prepare(`
    INSERT INTO notifications (user_id, stream, category, title, content, link, actor_id, is_read)
    VALUES (?, ?, ?, ?, ?, ?, NULL, 0)
  `);
  db.exec("BEGIN TRANSACTION;");
  try {
    for (const u of users) {
      insertStmt.run(u.id, stream, category, title, content, link);
    }
    db.exec("COMMIT;");
    return users.length;
  } catch (err) {
    try { db.exec("ROLLBACK;"); } catch { }
    throw err;
  }
}

function checkAndSendScheduledNotifications() {
  try {
    const vnNow = getVietnamNow();
    const y = vnNow.getFullYear();
    const m = String(vnNow.getMonth() + 1).padStart(2, "0");
    const d = String(vnNow.getDate()).padStart(2, "0");
    const todayStr = `${y}-${m}-${d}`;

    const handbookKey = `cron_notif_handbook_${todayStr}`;
    if (!db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(handbookKey)) {
      broadcastScheduledSystemNotif(
        "activity",
        "handbook",
        "Sổ tay khám phá đã được làm mới",
        "Ngày mới đến rồi! Tiến bộ hơn mỗi ngày, dù ít hay nhiều, đều sẽ tạo nên thành tựu lớn.",
        "#handbook"
      );
      db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, '1')").run(handbookKey);
    }

    const ARENA_NOTIFS_PAUSED_UNTIL_AS2 = true;
    const comp = getOrCreateCurrentCompetition(vnNow);
    if (!ARENA_NOTIFS_PAUSED_UNTIL_AS2 && comp && !comp.is_paused) {
      const timeState = getCompetitionTimeState(vnNow, comp, "main");
      const day = vnNow.getDay();
      const h = vnNow.getHours();
      if (timeState.state === "open" && day >= 1 && day <= 6 && h >= 18) {
        const turnKey = `cron_notif_arena_open_${comp.week_key}_p${timeState.phase}_d${day}`;
        if (!db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(turnKey)) {
          broadcastScheduledSystemNotif(
            "activity",
            "arena",
            `Đấu trường Arena Chặng ${timeState.phase} đã mở cổng`,
            `${timeState.phaseName} (${timeState.openScheduleText}) đã chính thức mở cổng. Tham gia ngay để ghi điểm!`,
            "#arena"
          );
          db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, '1')").run(turnKey);
        }
      }
    }
  } catch (e) {
    console.error("Cronjob thông báo tự động lỗi:", e);
  }
}

function grantLimitedDecorWithExpiry(userId, itemType, itemId, expiresAtIso) {
  const existing = db.prepare("SELECT expires_at FROM user_limited_items WHERE user_id = ? AND item_type = ? AND item_id = ?").get(userId, itemType, itemId);
  if (!existing) {
    db.prepare("INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?)").run(userId, itemType, itemId, expiresAtIso);
    return true;
  }
  const curExp = existing.expires_at;
  if (!curExp || String(curExp).startsWith("2099-")) return false;
  if (expiresAtIso.startsWith("2099-") || Date.parse(expiresAtIso) > Date.parse(curExp)) {
    db.prepare("UPDATE user_limited_items SET expires_at = ? WHERE user_id = ? AND item_type = ? AND item_id = ?").run(expiresAtIso, userId, itemType, itemId);
    return true;
  }
  return false;
}

function grantStudyBackgroundWithExpiry(userId, bgKey, expiresAtIso) {
  const existing = db.prepare("SELECT expires_at FROM user_study_backgrounds WHERE user_id = ? AND bg_key = ?").get(userId, bgKey);
  if (!existing) {
    db.prepare("INSERT INTO user_study_backgrounds (user_id, bg_key, expires_at) VALUES (?, ?, ?)").run(userId, bgKey, expiresAtIso);
    return true;
  }
  const curExp = existing.expires_at;
  if (!curExp || String(curExp).startsWith("2099-")) return false;
  if (expiresAtIso.startsWith("2099-") || Date.parse(expiresAtIso) > Date.parse(curExp)) {
    db.prepare("UPDATE user_study_backgrounds SET expires_at = ? WHERE user_id = ? AND bg_key = ?").run(expiresAtIso, userId, bgKey);
    return true;
  }
  return false;
}

function arenaSeasonRows(startUtc, endUtc, includeMembers = true) {
  const roleFilter = includeMembers ? "u.role NOT IN ('admin', 'lecturer')" : "u.role NOT IN ('admin', 'lecturer', 'member')";
  return db.prepare(`
    SELECT u.id as userId, u.display_name AS name,u.avatar,u.role,u.cover_image coverImage,u.namecard_frame namecardFrame,
           sum(r.best_score) as periodScore,
           min(r.updated_at) as firstCompletedAt
    FROM users u
    JOIN competition_phase_results r ON u.id = r.user_id AND r.updated_at >= ? AND r.updated_at < ?
    WHERE ${roleFilter} AND u.id != 89
    GROUP BY u.id
    HAVING periodScore > 0
    ORDER BY periodScore DESC, firstCompletedAt ASC, u.id ASC
  `).all(startUtc, endUtc);

}

function readSeasonReceipt(uid) {
  const row=db.prepare("SELECT value FROM kv_store WHERE key=?").get("as1_receipt_"+uid);
  return row ? JSON.parse(row.value) : [];
}
function as1Reward(user, rank, season) {
  if (!user) return "guest";
  if (db.prepare("SELECT 1 FROM kv_store WHERE key IN (?,?)").get("as1_receipt_"+user.id,"season_reward_awarded_AS1")) return "settled";
  if (user.id===89 || ["admin","lecturer","member"].includes(user.role)) return "ineligible";
  const plays=db.prepare("SELECT count(*) n FROM competition_sessions WHERE user_id=? AND status IN ('completed','expired') AND coalesce(finished_at,created_at)>=? AND coalesce(finished_at,created_at)<?")
    .get(user.id,toSqlUtcDateTime(season.startMs),toSqlUtcDateTime(season.endExclusiveMs)).n;
  return rank>=1 && rank<=20 || plays>=2 ? "available" : "ineligible";
}

function awardArenaSeasonRewards(season, nowMs = Date.now(), force = false) {
  if (season?.code==="AS1") return {ok:false,error:"Thành viên nhận thưởng AS1 tại trang tổng kết."};
  if (!season) return { ok: false, error: "Không tìm thấy thông tin mùa giải." };
  if (!force && nowMs < season.endExclusiveMs) {
    return { ok: false, error: `${season.label} chưa kết thúc.` };
  }
  const doneKey = `season_reward_awarded_${season.code}`;
  if (!force && db.prepare("SELECT 1 FROM kv_store WHERE key = ?").get(doneKey)) {
    return { ok: true, alreadyAwarded: true, seasonCode: season.code, rankedCount: 0, participantsCount: 0 };
  }

  const startUtc = toSqlUtcDateTime(season.startMs);
  const endUtc = toSqlUtcDateTime(season.endExclusiveMs);
  const permIso = "2099-12-31T23:59:59.000Z";
  const exp30Iso = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();

  const rankedRows = arenaSeasonRows(startUtc, endUtc);

  const participantRows = db.prepare(`
    SELECT cs.user_id as userId, count(*) as completedCount
    FROM competition_sessions cs
    JOIN users u ON u.id = cs.user_id
    WHERE cs.status IN ('completed', 'expired')
      AND COALESCE(cs.finished_at, cs.created_at) >= ? AND COALESCE(cs.finished_at, cs.created_at) < ?
      AND u.role NOT IN ('admin', 'lecturer') AND u.id != 89
    GROUP BY cs.user_id
    HAVING completedCount >= 2
  `).all(startUtc, endUtc);

  const notifiedUsers = new Set();
  let rankedCount = 0;
  let participantsCount = 0;

  db.exec("BEGIN TRANSACTION;");
  try {
    for (let i = 0; i < rankedRows.length && i < 20; i++) {
      const rank = i + 1;
      const uid = rankedRows[i].userId;
      grantStudyBackgroundWithExpiry(uid, season.studyBgKey, permIso);
      if (rank <= 10) grantLimitedDecorWithExpiry(uid, "cover", season.coverId, permIso);
      if (rank <= 3) grantLimitedDecorWithExpiry(uid, "frame", season.frameId, permIso);

      const tierDesc = rank <= 3
        ? `Hạng ${rank} toàn ${season.label}: Hình nền, Ảnh bìa & Khung Namecard "${season.title}" (vĩnh viễn)`
        : (rank <= 10
          ? `Top 10 (${rank}) toàn ${season.label}: Hình nền & Ảnh bìa "${season.title}" (vĩnh viễn)`
          : `Top 20 (${rank}) toàn ${season.label}: Hình nền Phòng tự học "${season.title}" (vĩnh viễn)`);

      createNotification(
        uid,
        "activity",
        "arena",
        `Tổng kết ${season.label} · Chúc mừng bạn đạt ${rank <= 3 ? `Hạng ${rank}` : (rank <= 10 ? "Top 10" : "Top 20")}!`,
        `${tierDesc}.`,
        "#account",
        null
      );
      notifiedUsers.add(uid);
      rankedCount++;
    }

    for (const p of participantRows) {
      const uid = p.userId;
      grantLimitedDecorWithExpiry(uid, "cover", season.coverId, exp30Iso);
      grantStudyBackgroundWithExpiry(uid, season.studyBgKey, exp30Iso);
      if (!notifiedUsers.has(uid)) {
        createNotification(
          uid,
          "activity",
          "arena",
          `Phần thưởng tham gia ${season.label}`,
          `Bạn đã hoàn thành từ 2 lượt thi trong ${season.label} và nhận Ảnh bìa + Hình nền Phòng tự học "${season.title}" (30 ngày).`,
          "#account",
          null
        );
        notifiedUsers.add(uid);
      }
      participantsCount++;
    }

    db.prepare("INSERT OR IGNORE INTO kv_store (key, value) VALUES (?, ?)").run(doneKey, new Date(nowMs).toISOString());
    db.exec("COMMIT;");
  } catch (err) {
    try { db.exec("ROLLBACK;"); } catch { }
    throw err;
  }

  return { ok: true, seasonCode: season.code, rankedCount, participantsCount };
}

function checkAndAwardSeasonRewards() {
  try {
    const realNowMs = Date.now();
    for (const season of ARENA_SEASONS) {
      if (season.code!=="AS1" && realNowMs >= season.endExclusiveMs) {
        const res = awardArenaSeasonRewards(season, realNowMs, false);
        if (res.ok && !res.alreadyAwarded) {
          console.log(`[Season Award] ${season.code}: ranked=${res.rankedCount}, participants=${res.participantsCount}`);
        }
      }
    }
  } catch (e) {
    console.error("Cronjob thưởng mùa giải lỗi:", e);
  }
}

checkAndAwardWeeklyRewards();
checkAndAwardSundayCompetitionRewards();
// Retire the original claims once, preserving items unlocked independently.
db.exec("BEGIN IMMEDIATE");
try {
  for(const row of db.prepare("SELECT key,value FROM kv_store WHERE key GLOB 'as1_claim_[0-9]*'").all()){
    const uid=Number(row.key.slice(10));
    db.prepare("DELETE FROM user_limited_items WHERE user_id=? AND item_id='chinh_phuc_bau_troi' AND item_type IN ('cover','frame') AND unlocked_at=?").run(uid,row.value);
    db.prepare("DELETE FROM user_study_backgrounds WHERE user_id=? AND bg_key='sky_observatory' AND unlocked_at=?").run(uid,row.value);
    db.prepare("DELETE FROM notifications WHERE user_id=? AND category='arena' AND title='Đã nhận thưởng mùa AS1' AND content=?").run(uid,"Phần thưởng Chinh phục bầu trời đã được thêm vào bộ sưu tập.");
    db.prepare("UPDATE kv_store SET key=? WHERE key=?").run("as1_revoked_"+uid,row.key);
  }
  db.exec("COMMIT");
} catch(err){db.exec("ROLLBACK");throw err;}

// Restore season entitlements from their receipts, using the original expiry.
db.exec("BEGIN IMMEDIATE");
try {
  for(const row of db.prepare("SELECT key,value FROM kv_store WHERE key GLOB 'as1_receipt_[0-9]*'").all()){
    const uid=Number(row.key.slice("as1_receipt_".length));
    for(const item of JSON.parse(row.value)){
      const expires=item.expiresAt || "2099-12-31T23:59:59.000Z";
      if(Date.parse(expires)<=Date.now()) continue;
      if(item.name.startsWith("Ảnh bìa Namecard")) grantLimitedDecorWithExpiry(uid,"cover","chinh_phuc_bau_troi",expires);
      if(item.name.startsWith("Khung Namecard")) grantLimitedDecorWithExpiry(uid,"frame","chinh_phuc_bau_troi",expires);
      if(item.name.startsWith("Hình nền Phòng tự học")) grantStudyBackgroundWithExpiry(uid,"sky_observatory",expires);
    }
  }
  db.exec("COMMIT");
} catch(err){db.exec("ROLLBACK");throw err;}

checkAndAwardSeasonRewards();
checkAndSendScheduledNotifications();
cleanupExpiredTrash();
sweepExpiredUserDecorations();
setInterval(checkAndAwardWeeklyRewards, 60000);
setInterval(checkAndAwardSundayCompetitionRewards, 60000);
setInterval(checkAndAwardSeasonRewards, 60000);
setInterval(checkAndSendScheduledNotifications, 60000);
setInterval(sweepExpiredUserDecorations, 60000);
setInterval(cleanupExpiredTrash, 60 * 60 * 1000);

const HOST = progress.trial ? "127.0.0.1" : process.env.HOST || "0.0.0.0";
const achievements = require("./achievements.cjs");
achievements.install(db);
gamesRealtime.attachGamesWebSocket(server, { db, sessionFrom, getAvatarEmoji, calculateUserStreak });
server.listen(PORT, HOST, () =>
  console.log(`RE:SEARCH đang chạy tại http://${HOST}:${PORT}`),
);
