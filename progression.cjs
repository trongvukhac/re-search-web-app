const trial = process.argv.includes("--trial");
const enabled = true;
function existingMember(db, uid) {
  return Boolean(db.prepare("SELECT 1 FROM progression_existing_users WHERE user_id=? UNION ALL SELECT 1 FROM users WHERE id=? AND role='admin'").get(uid,uid));
}
function handbookOpen(db, uid) {
  return existingMember(db, uid) || has(db, uid, "intro:explore");
}
const day = (now = Date.now()) => new Date(now + 25200000).toISOString().slice(0, 10);
const rate = 5;
const cap = 15;
const tasks = {
  login: [5, 5],
  light_streak: [10, 10],
  read_post: [10, 5],
  read_doc: [15, 10],
  create_post: [25, 0],
  reply_post: [15, 0],
  study_25m: [25, 0],
  arena_play: [20, 5],
  active_60m: [45, 20],
};
const apSources = {
  post_created: "Đăng bài",
  response_created: "Phản hồi",
  study_session: "Tự học",
  document_approved: "Tài liệu được duyệt",
  document_discussion: "Thảo luận tài liệu",
  community_created: "Sáng lập cộng đồng",
  review_platform: "Đánh giá nền tảng",
};
const steps = [
  ["profile", "Xem thẻ tên của bạn", "account"],
  ["style", "Thay ảnh đại diện hoặc ảnh bìa", "account"],
  ["post", "Đọc một bài viết trong 1 phút", "forum"],
  ["save", "Lưu một bài viết để đọc lại", "forum"],
  ["doc", "Tạo bài đăng sao cho chuẩn mực", "forum"],
  ["shelf", "Khám phá Kệ sách của tôi", "documents"],
  ["study", "Tìm hiểu phiên tự học", "study"],
  ["arena", "Khám phá vật phẩm hỗ trợ Đấu trường", "arena"],
  ["explore", "Mở khóa Sổ tay khám phá", "handbook"],
].map(([key, label, route], i) => ({ key, label, route, xp: key==="arena"?85:key==="explore"?0:(i+1)*5 }));
const gifts = [
  "50 RP",
  "2 chìa khóa, 1 vé hộp thường",
  "Thẻ x2 XP II",
  "100 RP",
  "Thẻ x2 RP II",
  "3 chìa khóa, 2 vé hộp thường",
  "200 RP, 5 chìa khóa, 3 vé hộp thường, 1 vật phẩm Tím",
];
const explorationQuiz = [
  ["Bạn có thể nhận thưởng hằng ngày khi đạt bao nhiêu năng lượng?", ["50", "100", "200"], 1],
  ["Bạn có thể nhận tối đa bao nhiêu điểm hoạt động trong một ngày?", ["5", "10", "15"], 2],
  ["Bạn có thể nhận điểm hoạt động bằng những cách nào?", ["Đăng bài thảo luận và phản hồi bài đăng", "Tham gia Đấu trường", "Học ở Phòng tự học", "Nhận lượt Hữu ích", "Tất cả các cách trên"], 4],
];
const questions = {
  study: ["Bạn có thể làm gì trong Phòng tự học?", ["Mở rương", "Bắt đầu phiên học tập trung"], 1],
  shelf: ["Kệ sách giữ tệp PDF cá nhân ở đâu?", ["Trên máy chủ chung", "Trong trình duyệt của bạn"], 1],
  arena: [
    "Bạn có thể sử dụng vật phẩm hỗ trợ Đấu trường bằng cách nào?",
    ["Trang bị trước khi thi", "Dùng trong lượt thi", "Cả hai cách trên"],
    2,
  ],
  doc: [
    "Nội dung bài đăng cần tối thiểu bao nhiêu ký tự?",
    ["25", "50", "100", "500"],
    0,
  ],
};
const benefits = {
  10: ["Sổ tay khám phá và nhiệm vụ hằng ngày"],
  12: ["Tương tác trong Phòng tự học"],
  14: ["Đồng hồ tối giản (Phòng tự học)"],
  15: ["Nhiệm vụ đặc biệt"],
  16: ["Mở khóa Tầng kệ 2 miễn phí"],
  18: ["Âm thanh môi trường"],
  19: ["Âm thanh phối âm"],
  20: ["Âm nhạc trong Phòng tự học", "Tạo cộng đồng"],
  22: ["Hình nền, toàn bộ phối màu và màu đồng hồ"],
  23: ["Đồng hồ lá lật (Phòng tự học)"],
  25: ["Gắn nhãn công việc trong Phòng tự học"],
  28: ["Mở khóa Tầng kệ 3 miễn phí"],
  30: ["Tải ảnh bìa cá nhân"],
  32: ["Đồng hồ cơ học (Phòng tự học)"],
  35: ["Tải âm thanh cá nhân"],
  38: ["Đồng hồ kỹ thuật số (Phòng tự học)"],
  40: ["Sức chứa 4 khiên"],
  45: ["Mở khóa Tầng kệ 4 miễn phí"],
  48: ["Đồng hồ cát (Phòng tự học)"],
  50: ["Sức chứa 5 khiên"],
  60: ["Sức chứa 6 khiên"],
  65: ["Mở khóa Tầng kệ 5 miễn phí"],
  80: ["Sức chứa 7 khiên"],
  100: ["Sức chứa 8 khiên"]
};
const covers = {
  20: ["mua_anh_dao_no", "Mùa anh đào nở"], 30: ["vuong_quoc_mua_dong", "Vương quốc mùa đông"],
  40: ["tinh_tu_sao_troi", "Tinh tú sao trời"], 50: ["ky_nguyen_hoang_kim", "Kỷ nguyên hoàng kim"],
  60: ["thung_lung_suong_thu", "Thung lũng sương thu"], 80: ["thien_ha_huyen_ao", "Thiên hà huyền ảo"],
  100: ["pha_le_hoang_gia", "Pha lê hoàng gia"]
};
function shieldCapacity(level) {
  return 3 + [40,50,60,80,100].filter(n => level >= n).length;
}
function levelReward(level) {
  const rp = level <= 10 ? 25 + 5 * Math.floor(level / 5)
    : level <= 50 ? 45 + 5 * (level - 11)
    : 245 + 5 * Math.floor((level - 51) / 10);
  return {level, rp, keys: level >= 30 && level % 10 === 0 ? 2 : 1, cover: covers[level], benefits: benefits[level] || []};
}
function legacyLevelCost(level) {
  return level < 10 ? level * 5 : level < 30 ? 102 + (level - 10) * 4 : level < 50 ? 182 + (level - 30) * 3 : 242 + (level - 50) * 12;
}
function levelCost(level) {
  // Round each step independently so rounding never compounds.
  const raw = level < 40 ? legacyLevelCost(level) : 220 * 1.05 ** (level - 40);
  return 5 * Math.ceil(raw / 5);
}
function levelOf(xp) {
  return resolveLevel(xp, levelCost);
}
function resolveLevel(xp, cost) {
  let level = 1,
    start = 0;
  while (level < 100) {
    const needed = cost(level);
    if (start + needed > xp) return { level, xp, current: xp - start, needed };
    start += needed;
    level++;
  }
  return { level, xp, current: xp - start, needed: 0 };
}
const adminStartXP = Array.from({length:89}, (_, i) => levelCost(i+1)).reduce((sum, cost) => sum + cost, 0);
function atomic(db, fn) {
  db.exec("SAVEPOINT rs_progress");
  try {
    const result = fn();
    db.exec("RELEASE rs_progress");
    return result;
  } catch (e) {
    db.exec("ROLLBACK TO rs_progress; RELEASE rs_progress");
    throw e;
  }
}
function rolloutAccess(db, uid) {
  return db.prepare("SELECT streak, expires_at AS until FROM progression_grace WHERE user_id=? AND expires_at>?").get(uid, Date.now());
}
function hasPerk(db, uid, level, oldDays) {
  return totals(db,uid).level >= level || rolloutAccess(db,uid)?.streak >= oldDays;
}
function captureAccess(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS progression_grace(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      streak INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
  `);
  if (db.prepare("SELECT 1 FROM kv_store WHERE key='progression_grace_v1'").get()) return;
  const until = Date.now() + 30 * 86400000;
  db.prepare(`
    INSERT OR IGNORE INTO user_limited_items(user_id,item_type,item_id,expires_at)
    SELECT id,'frame','leaves',? FROM users WHERE namecard_frame='leaves'
    UNION ALL SELECT id,'cover',cover_image,? FROM users WHERE cover_image IN (SELECT value FROM json_each(?))
    UNION ALL SELECT id,'custom_cover','custom_upload',? FROM users
      WHERE cover_image LIKE 'data:image/%' OR cover_image LIKE '/api/namecard-cover/%' OR cover_image LIKE 'http%'
  `).run(new Date(until).toISOString(),new Date(until).toISOString(),
    JSON.stringify(["khu_rung_tri_thuc",...Object.values(covers).map(([id]) => id)]),new Date(until).toISOString());
  const today = day();
  const rows = db.prepare(`
    WITH days AS (
      SELECT user_id,activity_date AS d FROM activity_days WHERE activity_date<=?
      UNION SELECT user_id,restored_date FROM streak_restores WHERE restored_date<=?
    ), ranked AS (
      SELECT user_id, julianday(max(d) OVER (PARTITION BY user_id))-julianday(d) AS gap,
        row_number() OVER (PARTITION BY user_id ORDER BY d DESC)-1 AS pos,
        max(d) OVER (PARTITION BY user_id) AS last_day FROM days
    ), counts AS (
      SELECT user_id,count(*) AS streak FROM ranked WHERE gap=pos AND last_day>=date(?,'-1 day') GROUP BY user_id
    )
    SELECT u.user_id,coalesce(s.custom_streak,c.streak,0) AS streak
    FROM progression_existing_users u LEFT JOIN counts c USING(user_id)
    LEFT JOIN user_streak_shields s USING(user_id)
  `).all(today,today,today);
  const insert = db.prepare("INSERT INTO progression_grace VALUES(?,?,?)");
  for (const row of rows) insert.run(row.user_id,row.streak,until);
  db.prepare("INSERT INTO kv_store(key,value) VALUES('progression_grace_v1',?)").run(String(until));
}
// Replay neither awards nor multipliers when carrying existing progress forward.
function migrateLevelCurve(db) {
  const key = "progression_curve_v2";
  if (db.prepare("SELECT 1 FROM kv_store WHERE key=?").get(key)) return;
  const adjust = db.prepare(`INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp)
    VALUES(?,'curve:v2','Quy đổi XP giữ cấp',?,?,0,0,0)`);
  const today = day();
  for (const {uid,xp} of db.prepare("SELECT user_id uid,sum(xp) xp FROM reward_log WHERE user_id IN (SELECT id FROM users WHERE role='admin') GROUP BY user_id HAVING sum(xp)>225").all()) {
    const {level,current,needed} = resolveLevel(xp,legacyLevelCost);
    let target = needed ? Math.round(current * levelCost(level) / needed) : current;
    for (let n=1; n<level; n++) target += levelCost(n);
    if (target > xp) adjust.run(uid,today,target-xp);
  }
  db.prepare("INSERT INTO kv_store(key,value) VALUES(?,CURRENT_TIMESTAMP)").run(key);
}
// Runs inside init's savepoint. Keep an audit copy outside the active XP ledger.
function removeNonAdminCurveXP(db) {
  const key = "non_admin_curve_removed_v1";
  if (db.prepare("SELECT 1 FROM kv_store WHERE key=?").get(key)) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS removed_curve_xp(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      reward_id INTEGER NOT NULL, xp INTEGER NOT NULL, previous_total INTEGER NOT NULL,
      day TEXT NOT NULL, created_at TEXT NOT NULL
    );
    INSERT INTO removed_curve_xp(user_id,reward_id,xp,previous_total,day,created_at)
      SELECT r.user_id,r.id,r.xp,(SELECT sum(xp) FROM reward_log WHERE user_id=r.user_id),r.day,r.created_at
      FROM reward_log r JOIN users u ON u.id=r.user_id
      WHERE r.source='curve:v2' AND u.role IS NOT 'admin' AND r.xp>0
        AND r.rp=0 AND r.bonus_xp=0 AND r.bonus_rp=0;
    DELETE FROM reward_log WHERE source='curve:v2' AND id IN (SELECT reward_id FROM removed_curve_xp)
      AND user_id IN (SELECT id FROM users WHERE role IS NOT 'admin');
  `);
  db.prepare("INSERT INTO kv_store(key,value) VALUES(?,CURRENT_TIMESTAMP)").run(key);
}
function init(db) {
  return atomic(db, () => {
    const old = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='reward_log'").get();
    const migrate = old?.sql.includes("CHECK(xp>=0)");
    if (migrate) db.exec("ALTER TABLE reward_log RENAME TO trial_unsigned_rewards");
    if (
      !db
        .prepare("PRAGMA table_info(streak_shield_logs)")
        .all()
        .some((c) => c.name === "item_key")
    )
      db.exec("ALTER TABLE streak_shield_logs ADD COLUMN item_key TEXT");
    db.exec(`
    CREATE TABLE IF NOT EXISTS progression_existing_users(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
    );
    INSERT OR IGNORE INTO progression_existing_users(user_id)
      SELECT id FROM users WHERE NOT EXISTS (
        SELECT 1 FROM kv_store WHERE key='progression_rollout_v1'
      );
    INSERT OR IGNORE INTO kv_store(key,value) VALUES('progression_rollout_v1',CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS reward_log(
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source TEXT NOT NULL, label TEXT NOT NULL, day TEXT NOT NULL, xp INTEGER NOT NULL,
      rp INTEGER NOT NULL, bonus_xp INTEGER NOT NULL, bonus_rp INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,source)
    );
    ${migrate ? "INSERT INTO reward_log SELECT * FROM trial_unsigned_rewards; DROP TABLE trial_unsigned_rewards;" : ""}
    DROP TRIGGER IF EXISTS admin_xp_insert;
    DROP TRIGGER IF EXISTS admin_xp_promote;
    DROP TRIGGER IF EXISTS admin_level_insert;
    DROP TRIGGER IF EXISTS admin_level_promote;
    ${db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='admin_level_offsets'").get() ? `
      INSERT OR IGNORE INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp)
      SELECT a.user_id,'admin:level90','XP khởi điểm cấp 90',date('now','+7 hours'),a.xp,0,0,0
      FROM admin_level_offsets a JOIN users u ON u.id=a.user_id WHERE u.role='admin' AND a.xp>0;
    ` : ""}
    `);
    migrateLevelCurve(db);
    removeNonAdminCurveXP(db);
    db.exec(`
    INSERT OR IGNORE INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp)
      SELECT u.id,'admin:level90','XP khởi điểm cấp 90',date('now','+7 hours'),${adminStartXP}-coalesce(sum(r.xp),0),0,0,0
      FROM users u LEFT JOIN reward_log r ON r.user_id=u.id WHERE u.role='admin'
      GROUP BY u.id HAVING coalesce(sum(r.xp),0)<${adminStartXP};
    CREATE TRIGGER IF NOT EXISTS admin_xp_insert AFTER INSERT ON users WHEN NEW.role='admin' BEGIN
      INSERT OR IGNORE INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp)
      VALUES(NEW.id,'admin:level90','XP khởi điểm cấp 90',date('now','+7 hours'),${adminStartXP},0,0,0);
    END;
    CREATE TRIGGER IF NOT EXISTS admin_xp_promote AFTER UPDATE OF role ON users WHEN NEW.role='admin' AND OLD.role!='admin' BEGIN
      INSERT OR IGNORE INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp)
      SELECT NEW.id,'admin:level90','XP khởi điểm cấp 90',date('now','+7 hours'),${adminStartXP}-coalesce(sum(xp),0),0,0,0
      FROM reward_log WHERE user_id=NEW.id HAVING coalesce(sum(xp),0)<${adminStartXP}
      AND NOT EXISTS(SELECT 1 FROM reward_log WHERE user_id=NEW.id AND source='admin:level90');
    END;
    CREATE TABLE IF NOT EXISTS trial_key_log(
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL, label TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_trial_keys ON trial_key_log(user_id,id);
    INSERT INTO trial_key_log(user_id,amount,label)
      SELECT user_id,keys_count,'Số dư đầu kỳ' FROM user_chest_wallet w WHERE keys_count>0
      AND NOT EXISTS(SELECT 1 FROM trial_key_log WHERE user_id=w.user_id);
    CREATE TRIGGER IF NOT EXISTS trial_first_keys AFTER INSERT ON user_chest_wallet WHEN NEW.keys_count>0 BEGIN
      INSERT INTO trial_key_log(user_id,amount,label) VALUES(NEW.user_id,NEW.keys_count,'Nhận thưởng');
    END;
    CREATE TRIGGER IF NOT EXISTS trial_keys_changed AFTER UPDATE OF keys_count ON user_chest_wallet
      WHEN NEW.keys_count<>OLD.keys_count BEGIN
      INSERT INTO trial_key_log(user_id,amount,label) VALUES(NEW.user_id,NEW.keys_count-OLD.keys_count,
        CASE WHEN NEW.total_opened>OLD.total_opened THEN 'Mở rương ×' || (NEW.total_opened-OLD.total_opened)
             WHEN NEW.keys_count>OLD.keys_count THEN 'Nhận thưởng' ELSE 'Điều chỉnh số dư' END);
    END;
    CREATE TABLE IF NOT EXISTS trial_handbook_unlock(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, study_id INTEGER NOT NULL, contribution_id INTEGER NOT NULL);
    INSERT OR IGNORE INTO trial_handbook_unlock SELECT user_id,0,0 FROM reward_log GROUP BY user_id HAVING sum(xp)>=225;
    CREATE TABLE IF NOT EXISTS trial_level_awards(user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, level INTEGER NOT NULL, seen INTEGER DEFAULT 0, PRIMARY KEY(user_id,level));
    CREATE TABLE IF NOT EXISTS trial_time(
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL,
      started INTEGER NOT NULL, accumulated INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,kind)
    );
    UPDATE reward_log SET source='intro:explore' WHERE source='intro:chest' AND EXISTS(SELECT 1 FROM reward_log g WHERE g.user_id=reward_log.user_id AND g.source='graduate');
    UPDATE reward_log SET source='legacy:intro:chest' WHERE source='intro:chest';
    CREATE INDEX IF NOT EXISTS idx_reward_history ON reward_log(user_id,id);
    INSERT INTO streak_shield_logs(user_id,change_type,amount,balance_after,reason,created_at)
      SELECT user_id,'add',1,1+cast(substr(source,8) AS INTEGER),label,created_at
      FROM reward_log AS r WHERE source IN ('shield:1','shield:2')
      AND NOT EXISTS(SELECT 1 FROM streak_shield_logs WHERE user_id=r.user_id AND reason='Khiên tốt nghiệp');
    UPDATE streak_shield_logs SET item_key=CASE
      WHEN reason LIKE '%Khiên Bền Bỉ%' OR reason='Khiên tốt nghiệp' OR reason LIKE 'Thưởng đạt mốc chuỗi%' THEN 'shield_milestone'
      WHEN reason LIKE '%Khiên Long Lanh%' THEN 'shield_radiant'
      WHEN reason LIKE '%Khiên Lấp Lánh%' THEN 'shield_sparkle'
      WHEN reason LIKE '%Khiên Thường%' OR reason LIKE '%khiên khởi đầu%' OR reason LIKE 'Khôi phục khiên sau lỗi%' THEN 'shield_normal'
      END WHERE item_key IS NULL;
    CREATE INDEX IF NOT EXISTS idx_trial_ap ON contribution_events(user_id,event_type,created_at);
    UPDATE user_inventory SET item_key = replace(item_key,'double_pts_', 'double_rp_'),
      remaining_bonus = remaining_bonus * 5 WHERE item_key GLOB 'double_pts_[123]';
    UPDATE admin_gift_claims SET item_key = replace(item_key,'double_pts_', 'double_rp_')
      WHERE item_key GLOB 'double_pts_[123]' AND claimed_at IS NULL;
  `);
    captureAccess(db);
  });
}
function shieldEvent(db, uid, key, change, balance, reason) {
  if (!enabled || !change) return;
  db.prepare(
    "INSERT INTO streak_shield_logs(user_id,item_key,change_type,amount,balance_after,reason) VALUES(?,?,?,?,?,?)",
  ).run(uid, key, change > 0 ? "add" : "use", Math.abs(change), balance, reason);
}
function debit(db, uid, source, label, xp, rp) {
  if (![xp, rp].every(Number.isSafeInteger) || xp < 0 || rp < 0 || !(xp || rp))
    throw Error("Giá trị tiêu hao không hợp lệ");
  return atomic(db, () => {
    if (has(db, uid, source)) return false;
    const balance = totals(db, uid);
    if (xp > balance.xp || rp > balance.rp) throw Error("Không đủ số dư");
    db.prepare(
      "INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,?,?,?,?,?,0,0)",
    ).run(uid, source, label, day(), -xp, -rp);
    return true;
  });
}
function has(db, uid, source) {
  return !!db.prepare("SELECT 1 FROM reward_log WHERE user_id=? AND source=?").get(uid, source);
}
function bonus(db, uid, kind, amount) {
  if (!amount) return 0;
  const card = db
    .prepare(
      "SELECT id,remaining_bonus FROM user_inventory WHERE user_id=? AND item_key GLOB ? AND activated_at IS NOT NULL AND remaining_bonus>0 AND (expires_at IS NULL OR datetime(expires_at)>CURRENT_TIMESTAMP) ORDER BY id LIMIT 1",
    )
    .get(uid, "double_" + kind + "_[123]");
  if (!card) return 0;
  const extra = Math.min(amount, card.remaining_bonus);
  if (extra === card.remaining_bonus) db.prepare("DELETE FROM user_inventory WHERE id=?").run(card.id);
  else
    db.prepare("UPDATE user_inventory SET remaining_bonus=remaining_bonus-? WHERE id=?").run(extra, card.id);
  return extra;
}
const maxLevelXP = Array.from({length:99}, (_, i) => levelCost(i+1)).reduce((total,cost) => total+cost,0);
function hasActiveDoubleCard(db, uid, kind) {
  return Boolean(
    db.prepare(
      "SELECT 1 FROM user_inventory WHERE user_id=? AND item_key GLOB ? AND activated_at IS NOT NULL AND remaining_bonus>0 AND (expires_at IS NULL OR datetime(expires_at)>CURRENT_TIMESTAMP) LIMIT 1",
    ).get(uid, "double_" + kind + "_[123]"),
  );
}
function weekEarned(db, uid, kind, today = day()) {
  const offset = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
  // Spending changes the wallet only. It never restores weekly RP allowance.
  const earned = kind === "rp" ? "CASE WHEN rp > 0 AND source NOT GLOB 'adjust:*' THEN rp ELSE 0 END" : "xp";
  return db.prepare(`SELECT coalesce(sum(${earned}),0) n FROM reward_log
    WHERE user_id=? AND day BETWEEN date(?,?) AND ? AND source NOT IN ('admin:level90','curve:v2') AND source NOT GLOB 'intro:*' AND source NOT GLOB 'achievement:*' AND source NOT GLOB 'level:*' AND source NOT GLOB 'welcome:*' AND source NOT GLOB 'membership_daily:*' AND source NOT GLOB 'red_rp_convert:*' AND source NOT GLOB 'shelf:*' AND source NOT GLOB 'energy:*'`)
    .get(uid, today, "-" + offset + " days", today).n;
}
function xpAvailable(db, uid, today = day()) {
  if (db.prepare("SELECT sum(xp) AS total FROM reward_log WHERE user_id=?").get(uid).total >= maxLevelXP) return Infinity;
  const capLimit = hasActiveDoubleCard(db, uid, "xp") ? 1500 : 1000;
  return Math.max(0, capLimit - weekEarned(db, uid, "xp", today));
}
function rpAvailable(db, uid, today = day()) {
  const capLimit = hasActiveDoubleCard(db, uid, "rp") ? 1000 : 850;
  return Math.max(0, capLimit - weekEarned(db, uid, "rp", today));
}
function credit(db, uid, source, label, xp, rp, double = false) {
  if (![xp, rp].every(Number.isSafeInteger) || xp < 0 || rp < 0) throw Error("Giá trị thưởng không hợp lệ");
  return atomic(db, () => {
    if (has(db, uid, source)) return false;
    const isExempt = source.startsWith("membership_daily:") || source.startsWith("red_rp_convert:") || source.startsWith("intro:") || source.startsWith("achievement:") || source.startsWith("level:") || source.startsWith("onboard:");
    const available = xp && !isExempt ? xpAvailable(db, uid) : xp * 2;
    const availRP = rp && !isExempt && !source.startsWith("adjust:") ? rpAvailable(db, uid) : rp * 2;
    xp = Math.min(xp, available);
    rp = Math.min(rp, availRP);
    const bx = double ? bonus(db, uid, "xp", Math.min(xp, available - xp)) : 0;
    const br = double ? bonus(db, uid, "rp", Math.min(rp, availRP - rp)) : 0;
    db.prepare(
      "INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,?,?,?,?,?,?,?)",
    ).run(uid, source, label, day(), xp + bx, rp + br, bx, br);
    if (xp) {
      const balance = totals(db, uid);
      const before = levelOf(balance.xp - xp - bx).level;
      for (let level = before + 1; level <= balance.level; level++) {
        if (!db.prepare("INSERT OR IGNORE INTO trial_level_awards(user_id,level) VALUES(?,?)").run(uid,level).changes) continue;
        const reward = levelReward(level);
        credit(db,uid,"level:"+level,"Thưởng cấp "+level,0,reward.rp);
        db.prepare("INSERT INTO user_chest_wallet(user_id,keys_count) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET keys_count=keys_count+excluded.keys_count").run(uid,reward.keys);
      }
    }
    if (xp && !existingMember(db,uid) && totals(db,uid).level>=10) {
      db.prepare("INSERT OR IGNORE INTO trial_handbook_unlock SELECT ?, coalesce((SELECT max(id) FROM study_logs WHERE user_id=?),0), coalesce((SELECT max(id) FROM contribution_events WHERE user_id=?),0)").run(uid,uid,uid);
    }
    return true;
  });
}
function totals(db, uid) {
  const row = db
    .prepare("SELECT coalesce(sum(xp),0) xp, coalesce(sum(rp),0) rp FROM reward_log WHERE user_id=?")
    .get(uid);
  return { ...levelOf(row.xp), rp: row.rp };
}
const taskTypes = new Set(["login","read_post","read_doc","light_streak","arena_play","active_60m"].map(key => "handbook_" + key));
const types = [...Object.keys(apSources), ...taskTypes];
function todayAP(db, uid) {
  return db
    .prepare(
      "SELECT coalesce(sum(points),0) n FROM contribution_events WHERE user_id=? AND points>0 AND event_type IN (" +
        types.map(() => "?").join(",") +
        ") AND created_at >= datetime(?, '-7 hours') AND created_at < datetime(?, '+17 hours')",
    )
    .get(uid, ...types, day(), day()).n;
}
function contribution(db, uid, type, amount, refType, refId, reason, phase) {
  return atomic(db, () => {
    const normal = Object.hasOwn(apSources, type);
    const arena = type === "arena_phase_reward";
    if (arena && ![1, 2, 3].includes(phase)) throw Error("Thiếu chặng Arena");
    const source =
      type === "study_session"
        ? "study:" + day() + ":" + refId
        : arena
          ? "arena:" + refId + ":" + phase
          : type + ":" + refType + ":" + refId;
    if ((arena || normal) && has(db, uid, source)) return { points: 0 };
    let points = amount;
    if ((normal || taskTypes.has(type)) && points > 0) {
      points = Math.min(amount, Math.max(0, cap - todayAP(db, uid)));
      if (points < amount) reason = (reason || apSources[type]) + " (Trần 15 AP/ngày)";
    }
    const id = db
      .prepare(
        "INSERT INTO contribution_events(user_id,event_type,points,reference_type,reference_id,reason) VALUES(?,?,?,?,?,?)",
      )
      .run(uid, type, points, refType, refId, reason).lastInsertRowid;
    if (points > 0 && (normal || arena)) {
      credit(db, uid, source, arena ? "Arena · Chặng " + phase : apSources[type], 0, points * rate, true);
    }
    if (points && /^(post|response|document_comment)_(hidden|deleted|unhidden|restored)$/.test(type)) {
      const original = refType === "document_comment" ? "document_discussion" : refType + "_created";
      const key = original + ":" + refType + ":" + refId;
      const row = db.prepare("SELECT rp FROM reward_log WHERE user_id=? AND source=?").get(uid, key);
      if (row) {
        const adjustment = "adjust:" + id + ":" + key;
        const net = db
          .prepare("SELECT coalesce(sum(rp),0) amount FROM reward_log WHERE user_id=? AND source GLOB ?")
          .get(uid, "adjust:*:" + key).amount;
        if (points > 0 && net < 0)
          credit(db, uid, adjustment, "Khôi phục đóng góp", 0, Math.min(-net, row.rp));
        if (points < 0 && row.rp + net > 0) {
          const revoke = Math.min(totals(db, uid).rp, row.rp + net);
          if (revoke > 0) debit(db, uid, adjustment, "Thu hồi đóng góp", 0, revoke);
        }
      }
    }
    return { points, id };
  });
}
function awardWeeklyActivity(db, today = day()) {
  const date = new Date(today + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() || 7));
  const sunday = date.toISOString().slice(0,10);
  date.setUTCDate(date.getUTCDate() - 6);
  const monday = date.toISOString().slice(0,10);
  const key = "weekly_active_reward_" + sunday;
  return atomic(db, () => {
    if (!db.prepare("INSERT OR IGNORE INTO kv_store(key,value) VALUES(?, '1')").run(key).changes) return 0;
    const users = db.prepare(`SELECT user_id, count(DISTINCT activity_date) days FROM activity_days
      WHERE activity_date BETWEEN ? AND ? GROUP BY user_id HAVING count(DISTINCT activity_date)>=3`).all(monday,sunday);
    let awarded = 0;
    for (const user of users) {
      const rp = user.days >= 7 ? 50 : user.days >= 5 ? 40 : 30;
      if (credit(db,user.user_id,"weekly:"+sunday,`Năng động tuần · Thắp sáng ${user.days}/7 ngày (${monday} – ${sunday})`,0,rp)) awarded++;
    }
    return awarded;
  });
}
function daily(db, uid, key, label, source, points) {
  const reward = tasks[key];
  if (!reward) return;
  if (!credit(db, uid, source, label, reward[0], key === "active_60m" ? points * rate : reward[1], true)) return false;
  if (key === "read_post") discover(db, uid, "post");
  return true;
}
function discover(db, uid, key) {
  const step = steps.find((s) => s.key === key);
  if (!step) throw Error("Bước khám phá không hợp lệ");
  if (steps.slice(0,steps.indexOf(step)).some(previous => !has(db, uid, "intro:" + previous.key))) return false;
  return credit(db, uid, "intro:" + key, step.label, step.xp, 0);
}
function quiz(db, uid, key, answer) {
  if(key==="explore"){
    if(totals(db,uid).level<10 || !Array.isArray(answer) || answer.length!==explorationQuiz.length || !explorationQuiz.every((q,i)=>q[2]===answer[i]))return false;
    return has(db,uid,"intro:explore") || discover(db,uid,key);
  }
  if (!Object.hasOwn(questions, key) || questions[key][2] !== answer) return false;
  return has(db, uid, "intro:"+key) || discover(db, uid, key);
}
function dailyGifts(db, uid, tools) {
  const { keys, item } = tools;
  const n = db
    .prepare("SELECT count(*) n FROM reward_log WHERE user_id=? AND source GLOB 'welcome:*'")
    .get(uid).n;
  if (n >= gifts.length || has(db, uid, "welcome:" + day())) return;
  const epic =
    n === 6
      ? ["arena_eye", "arena_cloak", "double_rp_2", "double_xp_2"][require("node:crypto").randomInt(4)]
      : null;
  const label = n === 6 ? gifts[n].replace("1 vật phẩm Tím", tools.name(epic)) : gifts[n];
  if (
    !credit(db, uid, "welcome:" + day(), "Ngày " + (n + 1) + " · " + label, 0, [50, 0, 0, 100, 0, 0, 200][n])
  )
    return;
  if (n === 1 || n === 5 || n === 6) {
    keys(n === 1 ? 2 : n === 5 ? 3 : 5);
    tools.tickets?.(n === 1 ? 1 : n === 5 ? 2 : 3);
  }
  if (n === 2 || n === 4) item(n === 2 ? "double_xp_2" : "double_rp_2");
  if (epic) item(epic);
}
function settle(db, uid, tools) {
  return atomic(db, () => {
    const user = db.prepare("SELECT avatar_changed,cover_image FROM users WHERE id=?").get(uid);
    if (user.avatar_changed || (user.cover_image && user.cover_image !== "default"))
      discover(db, uid, "style");
    if (db.prepare("SELECT 1 FROM saved_posts WHERE user_id=? LIMIT 1").get(uid)) discover(db, uid, "save");
    const count = db
      .prepare("SELECT count(*) n FROM reward_log WHERE user_id=? AND source GLOB 'intro:*'")
      .get(uid).n;
    if (count !== steps.length || totals(db, uid).level < 10) return;
    const usesNewRookieChest = has(db, uid, "onboard:choice:rookie") || has(db, uid, "onboard:stage:1") || has(db, uid, "onboard:stage10:keys");
    if (usesNewRookieChest) {
      if (has(db, uid, "graduate")) dailyGifts(db, uid, tools);
      return;
    }
    if (credit(db, uid, "graduate", "Quà tốt nghiệp Tân binh", 0, 500)) {
      tools.keys(10);
      for (const key of ["double_xp_3", "double_rp_3"]) {
        tools.item(key);
        tools.item(key);
      }
    }
    for (let i = 1; i <= 2; i++) {
      const key = "shield:" + i;
      if (!has(db, uid, key) && tools.shield()) credit(db, uid, key, "Khiên tốt nghiệp", 0, 0);
    }
    dailyGifts(db, uid, tools);
  });
}
function history(db, uid, kind, before = 0, flow = "all") {
  if (
    !["all", "in", "out"].includes(flow) ||
    !["xp", "rp", "red_rp", "ap", "shield", "keys"].includes(kind) ||
    !Number.isSafeInteger(before) ||
    before < 0
  )
    return null;
  const time = "strftime('%d/%m/%Y · %H:%M',created_at,'+7 hours') time";
  const limit = 20;
  let select;
  if (kind === "red_rp") {
    const hasTable = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='red_rp_log'").get();
    if (!hasTable) return { rows: [], before: null };
    select = `SELECT id, ${time}, label, amount FROM red_rp_log WHERE amount<>0`;
  } else if (kind === "ap") {
    select = `SELECT id, ${time}, event_type, reason label, points amount,
      CASE reference_type
        WHEN 'post' THEN (SELECT title FROM posts WHERE id=reference_id)
        WHEN 'response' THEN (SELECT content FROM responses WHERE id=reference_id)
        WHEN 'document' THEN (SELECT title FROM documents WHERE id=reference_id)
      END detail
      FROM contribution_events WHERE points<>0`;
  } else if (kind === "keys") {
    select = `SELECT id, ${time}, label, amount FROM trial_key_log WHERE amount<>0`;
  } else if (kind === "shield") {
    select = `SELECT id, ${time}, item_key itemKey, reason label, CASE WHEN change_type='add' THEN abs(amount) ELSE -abs(amount) END amount
      FROM streak_shield_logs WHERE amount<>0`;
  } else {
    select = `SELECT id, ${time}, label, ${kind} amount, bonus_${kind} bonus
      FROM reward_log WHERE ${kind}<>0`;
  }
  const filter = flow === "in" ? "WHERE amount>0" : flow === "out" ? "WHERE amount<0" : "";
  const rows = db
    .prepare(`SELECT * FROM (${select} AND user_id=? AND id<?) ${filter} ORDER BY id DESC LIMIT ?`)
    .all(uid, before || Number.MAX_SAFE_INTEGER, limit + 1);
  const more = rows.length > limit;
  if (more) rows.pop();
  for (const row of rows) {
    if (kind !== "ap") continue;
    const label =
      row.label && row.label !== row.event_type
        ? row.label
        : apSources[row.event_type] ||
          {
            helpful_received: "Nhận lượt Hữu ích",
            helpful_removed: "Thu hồi lượt Hữu ích",
            weekly_active_reward: "Thưởng hoạt động tuần",
            arena_phase_reward: "Thưởng chặng Arena",
            admin_adjustment: "Điều chỉnh điểm",
          }[row.event_type] ||
          "Điểm hoạt động";
    const detail = String(row.detail || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);
    row.label = label + (detail && !label.includes(detail) ? " · " + detail : "");
    delete row.detail;
    delete row.event_type;
  }
  return { rows, before: more ? rows.at(-1).id : null };
}
function xpForLevel(targetLevel) {
  let sum = 0;
  for (let i = 1; i < Math.max(1, Math.min(100, targetLevel)); i++) sum += levelCost(i);
  return sum;
}
function onboardingState(db, uid) {
  const rows = new Set(
    db
      .prepare("SELECT source FROM reward_log WHERE user_id=? AND source GLOB 'onboard:*'")
      .all(uid)
      .map((r) => r.source),
  );
  const done = rows.has("onboard:done") || rows.has("onboard:choice:skip");
  const choice = rows.has("onboard:choice:skip") ? "skip" : rows.has("onboard:choice:rookie") ? "rookie" : null;
  let stage = 1;
  for (let s = 1; s <= 10; s++) {
    if (rows.has("onboard:stage:" + s)) stage = Math.min(10, s + 1);
    else break;
  }
  return {
    choice,
    stage,
    done,
    keysGranted: rows.has("onboard:stage10:keys"),
    chestOpened: rows.has("onboard:stage10:chest"),
  };
}
function unlockIntroKeys(db, uid, keys) {
  for (const key of keys) {
    const step = steps.find((s) => s.key === key);
    if (step) credit(db, uid, "intro:" + key, step.label, 0, 0);
  }
}
function chooseOnboardingRookie(db, uid) {
  return atomic(db, () => {
    credit(db, uid, "onboard:choice:rookie", "Chọn hướng dẫn Tân binh", 0, 0);
    return onboardingState(db, uid);
  });
}
function skipOnboarding(db, uid) {
  return atomic(db, () => {
    credit(db, uid, "onboard:choice:skip", "Tự khám phá RE:SEARCH", 0, 0);
    const cur = totals(db, uid);
    const targetXP = xpForLevel(10);
    const diff = Math.max(0, targetXP - cur.xp);
    if (diff > 0) credit(db, uid, "onboard:skip:xp", "Lên cấp 10 (Tự khám phá)", diff, 0);
    db.prepare("UPDATE trial_level_awards SET seen=1 WHERE user_id=? AND level<=10").run(uid);
    unlockIntroKeys(db, uid, steps.map((s) => s.key));
    credit(db, uid, "onboard:done", "Hoàn tất khởi đầu Tân binh", 0, 0);
    return onboardingState(db, uid);
  });
}
const STAGE_UNLOCKS = {
  1: { feature: null, intros: ["profile"] },
  2: { feature: null, intros: ["post", "save"] },
  3: { feature: null, intros: ["style"] },
  4: { feature: "Thư viện", intros: ["doc", "shelf"] },
  5: { feature: null, intros: ["shelf"] },
  6: { feature: "Cộng đồng", intros: [] },
  7: { feature: "Phòng tự học", intros: ["study"] },
  8: { feature: "Đấu trường", intros: ["arena"] },
  9: { feature: "Sổ tay khám phá", intros: ["explore"] },
};
function completeOnboardingStage(db, uid, stageNum) {
  const s = Number(stageNum);
  if (!Number.isInteger(s) || s < 1 || s > 9) throw Error("Chặng không hợp lệ");
  return atomic(db, () => {
    const marker = "onboard:stage:" + s;
    const targetLevel = s + 1;
    const cur = totals(db, uid);
    const targetXP = xpForLevel(targetLevel);
    const diff = Math.max(0, targetXP - cur.xp);
    credit(db, uid, marker, "Hoàn thành chặng Tân binh " + s, diff, 0);
    db.prepare("UPDATE trial_level_awards SET seen=1 WHERE user_id=? AND level<=?").run(uid, targetLevel);
    const meta = STAGE_UNLOCKS[s];
    if (meta?.intros?.length) unlockIntroKeys(db, uid, meta.intros);
    return {
      stage: s,
      level: totals(db, uid).level,
      unlocked: meta?.feature || null,
      onboarding: onboardingState(db, uid),
    };
  });
}
function grantOnboardingKeys(db, uid, tools) {
  return atomic(db, () => {
    if (credit(db, uid, "onboard:stage10:keys", "10 chìa khóa và 2 vé hộp thường Tân binh", 0, 0)) {
      tools.keys(10);
      tools.tickets?.(2);
    }
    return onboardingState(db, uid);
  });
}
function openOnboardingChest(db, uid, tools) {
  return atomic(db, () => {
    if (has(db, uid, "onboard:stage10:chest")) {
      return { alreadyOpened: true, rewards: [], onboarding: onboardingState(db, uid) };
    }
    const wallet = db.prepare("SELECT keys_count FROM user_chest_wallet WHERE user_id=?").get(uid);
    const currentKeys = Number(wallet?.keys_count || 0);
    if (currentKeys < 10) {
      // Ensure keys are granted if user jumped straight to opening chest
      if (credit(db, uid, "onboard:stage10:keys", "10 chìa khóa khám phá Tân binh", 0, 0)) {
        tools.keys(10);
      }
    }
    db.prepare("UPDATE user_chest_wallet SET keys_count=max(0, keys_count-10), updated_at=CURRENT_TIMESTAMP WHERE user_id=?").run(uid);
    credit(db, uid, "onboard:stage10:chest", "Rương ×10 Tân binh", 0, 0);
    credit(db, uid, "onboard:stage10:rp1", "Rương Tân binh · 150 RP", 0, 150);
    credit(db, uid, "onboard:stage10:rp2", "Rương Tân binh · 150 RP", 0, 150);
    credit(db, uid, "onboard:stage:10", "Hoàn thành chặng Tân binh 10", 0, 0);
    credit(db, uid, "onboard:done", "Hoàn tất hành trình Tân binh", 0, 0);
    credit(db, uid, "graduate", "Quà tốt nghiệp Tân binh", 0, 0);
    tools.item("double_rp_3");
    tools.item("double_rp_3");
    tools.item("double_xp_3");
    tools.item("double_xp_3");
    for (let i = 1; i <= 2; i++) {
      const sk = "shield:" + i;
      if (!has(db, uid, sk) && tools.shield()) credit(db, uid, sk, "Khiên tốt nghiệp", 0, 0);
    }
    const permanentIso = "2099-12-31T23:59:59.000Z";
    const nowIso = new Date().toISOString();
    db.prepare(
      "INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at) VALUES (?, 'frame', 'leaves', ?, ?) ON CONFLICT(user_id, item_type, item_id) DO UPDATE SET expires_at=excluded.expires_at",
    ).run(uid, nowIso, permanentIso);
    db.prepare(
      "INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at) VALUES (?, 'cover', 'khu_rung_tri_thuc', ?, ?) ON CONFLICT(user_id, item_type, item_id) DO UPDATE SET expires_at=excluded.expires_at",
    ).run(uid, nowIso, permanentIso);
    const rewards = [
      { itemKey: "pts_150", name: "150 RP", rarity: "rare", quantity: 1, awardedRP: 150 },
      { itemKey: "pts_150", name: "150 RP", rarity: "rare", quantity: 1, awardedRP: 150 },
      { itemKey: "shield_milestone", name: "Khiên Bền Bỉ (Vĩnh viễn)", rarity: "mythic", quantity: 1 },
      { itemKey: "shield_milestone", name: "Khiên Bền Bỉ (Vĩnh viễn)", rarity: "mythic", quantity: 1 },
      { itemKey: "double_rp_3", name: "Thẻ x2 RP", rarity: "epic", level: 3, quantity: 1 },
      { itemKey: "double_rp_3", name: "Thẻ x2 RP", rarity: "epic", level: 3, quantity: 1 },
      { itemKey: "double_xp_3", name: "Thẻ x2 XP", rarity: "epic", level: 3, quantity: 1 },
      { itemKey: "double_xp_3", name: "Thẻ x2 XP", rarity: "epic", level: 3, quantity: 1 },
      { itemKey: "mythic_frame", name: "Khung namecard Khu rừng tri thức (Vĩnh viễn)", rarity: "mythic", quantity: 1 },
      { itemKey: "mythic_cover", name: "Ảnh bìa Khu rừng tri thức (Vĩnh viễn)", rarity: "mythic", quantity: 1 },
    ];
    return { alreadyOpened: false, rewards, onboarding: onboardingState(db, uid) };
  });
}
function snapshot(db, uid) {
  const ids = new Set(
    db
      .prepare(
        "SELECT source FROM reward_log WHERE user_id=? AND (source GLOB 'intro:*' OR source GLOB 'welcome:*' OR source GLOB 'shield:*' OR source='graduate')",
      )
      .all(uid)
      .map((x) => x.source),
  );
  const balance = totals(db, uid);
  return {
    documentId: db
      .prepare(
        "SELECT id FROM documents WHERE status='approved' ORDER BY (source_url='/public/assets/points/guide.html') DESC,id LIMIT 1",
      )
      .get()?.id,
    guideId: db
      .prepare(
        "SELECT posts.id FROM posts JOIN users ON users.id=posts.author_id WHERE users.email='guide@research.invalid' AND posts.status='visible' LIMIT 1",
      )
      .get()?.id,
    uid,
    awards: db.prepare("SELECT a.level, r.rp FROM trial_level_awards a JOIN reward_log r ON r.user_id=a.user_id AND r.source='level:'||a.level WHERE a.user_id=? AND a.seen=0 AND a.level<=? ORDER BY a.level").all(uid,balance.level).map(row => ({...levelReward(row.level),rp:row.rp})),
    existingMember: existingMember(db, uid),
    grace: rolloutAccess(db, uid),
    historyVersion: 2,
    ...balance,
    redRp: (() => {
      try {
        return Number(db.prepare("SELECT red_rp FROM user_memberships WHERE user_id=?").get(uid)?.red_rp || 0);
      } catch {
        return 0;
      }
    })(),
    ap: db.prepare("SELECT coalesce(sum(points),0) n FROM contribution_events WHERE user_id=?").get(uid).n,
    today: todayAP(db, uid),
    todayXP: db.prepare("SELECT coalesce(sum(xp),0) n FROM reward_log WHERE user_id=? AND day=? AND xp>0 AND source NOT IN ('admin:level90','curve:v2')").get(uid,day()).n,
    weekXP: weekEarned(db, uid, "xp"),
    weekXPCap: hasActiveDoubleCard(db, uid, "xp") ? 1500 : 1000,
    weekRP: weekEarned(db, uid, "rp"),
    weekRPCap: hasActiveDoubleCard(db, uid, "rp") ? 1000 : 850,
    cap,
    rate,
    graduated: ids.has("graduate"),
    pending: ids.has("graduate") ? 2 - Number(ids.has("shield:1")) - Number(ids.has("shield:2")) : 0,
    steps: steps.map((s) => ({
      ...s,
      done: ids.has("intro:" + s.key),
      questions:s.key==="explore"?explorationQuiz.map(q=>q.slice(0,2)):undefined,
      question: questions[s.key]?.slice(0, 2),
    })),
    gifts,
    days: [...ids].filter((k) => k.startsWith("welcome:")).length,
    onboarding: onboardingState(db, uid),
  };
}
function elapsed(db, uid, kind, now = Date.now()) {
  const r = db
    .prepare("SELECT started,accumulated FROM trial_time WHERE user_id=? AND kind=?")
    .get(uid, kind);
  return r ? r.accumulated + (r.started ? Math.max(0, now - r.started) : 0) : 0;
}
function clock(db, uid, kind, running, reset = false) {
  const now = Date.now();
  const saved = reset ? 0 : elapsed(db, uid, kind, now);
  db.prepare("INSERT OR REPLACE INTO trial_time(user_id,kind,started,accumulated) VALUES(?,?,?,?)").run(
    uid,
    kind,
    running ? now : 0,
    saved,
  );
  return saved;
}
module.exports = {
  trial, existingMember, handbookOpen, rolloutAccess, hasPerk,
  enabled,
  day,
  cap,
  rate,
  tasks,
  steps,
  levelOf, shieldCapacity, covers, levelReward,
  atomic,
  init,
  credit,
  debit,
  shieldEvent,
  has,
  totals,
  contribution,
  todayAP, xpAvailable, awardWeeklyActivity,
  daily,
  discover,
  quiz,
  settle,
  snapshot,
  xpForLevel,
  onboardingState,
  chooseOnboardingRookie,
  skipOnboarding,
  completeOnboardingStage,
  grantOnboardingKeys,
  openOnboardingChest,
  history,
  elapsed,
  clock,
};
