const { randomInt, randomUUID, timingSafeEqual } = require("node:crypto");
const progression = require("./progression.cjs");
const ARENA_ROSTER = require("./arena_roster.json");
const CLASS_06_STUDENT_IDS = new Set((ARENA_ROSTER["06"]?.studentIds || []).map(x => String(x).trim()));
const CLASS_07_STUDENT_IDS = new Set((ARENA_ROSTER["07"]?.studentIds || []).map(x => String(x).trim()));

const VN_TZ = "Asia/Ho_Chi_Minh";

function getVNDateKey(dateObj = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: VN_TZ }).format(dateObj);
}

function membershipActive(row) {
  return Boolean(row && (row.expires_at ? row.expires_at > getVNDateKey() : row.days_remaining > 0));
}

function getVNDateParts(dateObj = new Date()) {
  const key = getVNDateKey(dateObj);
  const [y, m, d] = key.split("-").map(Number);
  return { year: y, month: m, day: d, dateKey: key, yearMonth: `${y}-${String(m).padStart(2, "0")}` };
}

function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getVNMSTimestamp() {
  return Date.now();
}

const DAILY_TASKS_CONFIG = [
  { key: "login", label: "Đăng nhập", energy: 5, points: 1, maxEnergyPerDay: 5, space: "chung" },
  { key: "light_streak", label: "Thắp sáng chuỗi", energy: 10, points: 1, maxEnergyPerDay: 10, space: "chung" },
  { key: "read_post", label: "Đọc bài đăng (1 phút)", energy: 10, points: 1, maxEnergyPerDay: 10, space: "dien_dan" },
  { key: "read_doc", label: "Đọc tài liệu (1 phút)", energy: 10, points: 1, maxEnergyPerDay: 10, space: "dien_dan" },
  { key: "create_post", label: "Đăng bài thảo luận", energy: 35, points: 3, maxEnergyPerDay: 35, contribEventType: "post_created", space: "dien_dan" },
  { key: "reply_post", label: "Phản hồi bài đăng", energy: 30, points: 2, maxEnergyPerDay: 30, contribEventType: "response_created", space: "dien_dan" },
  { key: "study_25m", label: "Tự học 25 phút", energy: 35, points: 2, maxEnergyPerDay: 35, contribEventType: "study_session", space: "tu_hoc" },
  { key: "arena_play", label: "Tham gia 1 lượt thi đấu trường", energy: 20, points: 2, maxEnergyPerDay: 20, space: "chung" },
  { key: "active_60m", label: "Hoạt động 60 phút", energy: 65, points: 4, maxEnergyPerDay: 65, space: "chung" }
];

const onceDaily = new Set(["login","light_streak","read_post","read_doc"]);
const timedTasks = new Set(["study_25m","active_60m"]);
const DAILY_TASK_MAP = new Map(DAILY_TASKS_CONFIG.map(t => [t.key, t]));

const SPECIAL_QUEST_TIER_REWARDS = [
  { tier: 1, rp: 15, itemKey: "keys", qty: 1, rarity: "common" },
  { tier: 2, rp: 25, itemKey: "keys", qty: 2, rarity: "rare" },
  { tier: 3, rp: 35, itemKey: "blind_ticket", qty: 1, rarity: "rare" },
  { tier: 4, rp: 50, itemKey: "limited_ticket", qty: 1, rarity: "epic" },
  { tier: 5, rp: 75, itemKey: "limited_ticket", qty: 2, rarity: "epic" }
];

const SPECIAL_QUESTS = [
  { key: "study_minutes", label: "Tự học tổng cộng {target} phút", targets: [60, 90, 120, 150, 180], group: "study" },
  { key: "handbook_energy", label: "Đạt {target} năng lượng Sổ tay", targets: [200, 250, 300, 350, 400], group: "energy" },
  { key: "handbook_tasks", label: "Hoàn thành {target} nhiệm vụ Sổ tay", targets: [10, 15, 20], group: "tasks" },
  { key: "library_minutes", label: "Tự học {target} phút tại Thư viện 24/7", targets: [60, 90, 120, 150, 180], group: "library" },
  { key: "read_docs", label: "Đọc {target} tài liệu, mỗi tài liệu ít nhất 5 phút", targets: [3, 4, 5, 6, 7], group: "documents" },
  { key: "helpful_votes", label: "Thả Hữu ích cho {target} bài viết/phản hồi", targets: [3, 4, 5, 6, 7], group: "votes" },
  { key: "streak_lights", label: "Thắp sáng chuỗi {target} lần", targets: [2, 3], group: "streak" },
  { key: "helpful_received", label: "Nhận {target} lượt Hữu ích", targets: [1, 2, 3], group: "received" },
  { key: "arena_points", label: "Đạt {target} điểm Đấu trường", targets: [1500, 1750, 2000, 2250, 2500], group: "arena", noSunday: true },
  { key: "arena_items", label: "Dùng {target} vật phẩm hỗ trợ Đấu trường", targets: [6, 7, 8, 9, 10], group: "items", noSunday: true },
  { key: "chest_opens", label: "Mở Rương may mắn {target} lần", targets: [10], group: "chests" },
  { key: "activity_points", label: "Đạt tổng cộng {target} điểm hoạt động", targets: [10, 12, 15, 18, 20], group: "points" },
  { key: "submit_reference", label: "Đề xuất một tài liệu tham khảo", targets: [1], group: "reference" },
  { key: "namecard_likes", label: "Yêu thích {target} thẻ tên", targets: [3, 4, 5, 6], group: "namecard" },
  { key: "special_chest_item", label: "Nhận vật phẩm xanh lam hoặc tím từ rương", targets: [1], group: "rare_chest" },
  { key: "meeting_room", label: "Tạo hoặc tham gia một phòng học nhóm", targets: [1], group: "meeting" },
  { key: "profile_decor", label: "Thay đổi ảnh bìa hoặc khung thẻ tên", targets: [1], group: "profile" },
  { key: "shelf_books", label: "Tải {target} sách lên Kệ sách của tôi", targets: [3], group: "shelf" }
];

function getSpecialQuestCycle(db, now = new Date(), excludeQuestKey = "") {
  const localDate = getVNDateKey(now);
  const [year, month, day] = localDate.split("-").map(Number);
  const utcDay = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  const cycleIndex = Math.floor(utcDay / 3);
  const startDay = cycleIndex * 3;
  const startDate = new Date(startDay * 86400000);
  const startsAt = `${startDate.toISOString().slice(0, 10)}T00:00:00+07:00`;
  const endsAt = new Date((startDay + 3) * 86400000 - 7 * 3600000).toISOString();
  const cycleKey = `sq-${cycleIndex}`;
  let cycle = db.prepare("SELECT * FROM special_quest_cycles WHERE cycle_key = ?").get(cycleKey);
  if (!cycle) {
    const includesSunday = [0, 1, 2].some(offset => new Date((startDay + offset) * 86400000 + 7 * 3600000).getUTCDay() === 0);
    const previous = db.prepare("SELECT quest_key FROM special_quest_cycles WHERE cycle_key = ?").get(`sq-${cycleIndex - 1}`);
    const eligible = SPECIAL_QUESTS.filter(q => !(q.noSunday && includesSunday) && q.key !== previous?.quest_key && q.key !== excludeQuestKey);
    const quest = eligible[Math.floor(Math.random() * eligible.length)] || SPECIAL_QUESTS.find(q => !q.noSunday) || SPECIAL_QUESTS[0];
    const target = quest.targets[Math.floor(Math.random() * quest.targets.length)];
    const rarityRank = quest.targets.indexOf(target);
    const roll = Math.random() * 100;
    let reward;
    let questData = {};
    if (quest.key === "special_chest_item") {
      const itemPool = GACHA_TABLE.filter(x => (x.rarity === "rare" || x.rarity === "epic") && ITEM_METADATA[x.itemKey]?.category !== "diem" && x.itemKey !== "trial_decor");
      const picked = itemPool[Math.floor(Math.random() * itemPool.length)];
      questData = { itemKey: picked.itemKey, level: picked.level || 1, rarity: picked.rarity };
      reward = { type: "keys", amount: picked.rarity === "epic" ? 6 : 3 };
    } else if (quest.key === "meeting_room") reward = { type: "keys", amount: 1 };
    else if (quest.key === "profile_decor") reward = { type: "points", amount: 2 };
    else if (roll < Math.max(8, 40 - rarityRank * 7)) reward = { type: "keys", amount: 1 + Math.floor(Math.random() * 3) };
    else if (roll < 78) reward = { type: "points", amount: 1 + Math.floor(Math.random() * Math.min(5, 2 + rarityRank)) };
    else {
      const pool = GACHA_TABLE.filter(x => (x.rarity === "rare" || x.rarity === "epic") && !["trial_decor", "study_bg", "pts_3", "pts_5"].includes(x.itemKey));
      const picked = pool[Math.floor(Math.random() * pool.length)];
      reward = { type: "item", itemKey: picked.itemKey, level: picked.level || 1, rarity: picked.rarity };
    }
    db.prepare("INSERT OR IGNORE INTO special_quest_cycles(cycle_key, starts_at, ends_at, quest_key, target, quest_data_json, reward_json) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(cycleKey, startsAt, endsAt, quest.key, target, JSON.stringify(questData), JSON.stringify(reward));
    cycle = db.prepare("SELECT * FROM special_quest_cycles WHERE cycle_key = ?").get(cycleKey);
  }
  const quest = SPECIAL_QUESTS.find(q => q.key === cycle.quest_key) || SPECIAL_QUESTS[0];
  let questData = {};
  try { questData = JSON.parse(cycle.quest_data_json || "{}"); } catch (_) { }
  let reward = JSON.parse(cycle.reward_json);
  if (quest.key === "special_chest_item" && !questData.itemKey) {
    const itemPool = GACHA_TABLE.filter(x => (x.rarity === "rare" || x.rarity === "epic") && ITEM_METADATA[x.itemKey]?.category !== "diem" && x.itemKey !== "trial_decor");
    const picked = itemPool[Math.floor(Math.random() * itemPool.length)];
    questData = { itemKey: picked.itemKey, level: picked.level || 1, rarity: picked.rarity };
    reward = { type: "keys", amount: picked.rarity === "epic" ? 6 : 3 };
    db.prepare("UPDATE special_quest_cycles SET quest_data_json=?,reward_json=? WHERE cycle_key=?").run(JSON.stringify(questData), JSON.stringify(reward), cycleKey);
  }
  if (progression.enabled && (!reward.tier || !["keys", "blind_ticket", "limited_ticket"].includes(reward.itemKey) || !reward.qty)) {
    const single = { special_chest_item: questData.rarity === "epic" ? 5 : 3, chest_opens: 4, meeting_room: 2, shelf_books: 2, submit_reference: 2 };
    const tier = Math.max(1, Math.min(5, single[quest.key] || (quest.targets.length === 1 ? 1 : 1 + Math.round(4 * Math.max(0, quest.targets.indexOf(cycle.target)) / Math.max(1, quest.targets.length - 1)))));
    reward = { type: "tier_bundle", ...SPECIAL_QUEST_TIER_REWARDS[tier - 1] };
    db.prepare("UPDATE special_quest_cycles SET reward_json=? WHERE cycle_key=?").run(JSON.stringify(reward), cycleKey);
  }
  const label = quest.key === "special_chest_item"
    ? `Nhận ${ITEM_METADATA[questData.itemKey]?.name || questData.itemKey} (${questData.rarity === "epic" ? "tím" : "xanh lam"}) từ Rương may mắn`
    : quest.label.replace("{target}", String(cycle.target));
  return { ...cycle, quest_data_json: JSON.stringify(questData), label, group: quest.group, questData, reward };
}

function rerollSpecialQuestCycle(db, now = new Date()) {
  const localDate = getVNDateKey(now);
  const [year, month, day] = localDate.split("-").map(Number);
  const utcDay = Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  const cycleKey = `sq-${Math.floor(utcDay / 3)}`;
  const oldCycle = db.prepare("SELECT quest_key FROM special_quest_cycles WHERE cycle_key=?").get(cycleKey);
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM user_special_quest_progress WHERE cycle_key=?").run(cycleKey);
    db.prepare("DELETE FROM special_quest_events WHERE event_key LIKE ?").run(`${cycleKey}:%`);
    db.prepare("DELETE FROM special_quest_cycles WHERE cycle_key=?").run(cycleKey);
    const cycle = getSpecialQuestCycle(db, now, oldCycle?.quest_key || "");
    db.exec("COMMIT");
    return cycle;
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch (_) { }
    throw error;
  }
}

function recordSpecialQuestProgress(db, userId, eventKey, amount = 1, referenceKey = "", eventDetails = null) {
  if(progression.enabled && (!progression.handbookOpen(db,userId) || !progression.hasPerk(db,userId,15,0))) return {ok:false};
  db.exec("SAVEPOINT special_quest_progress_event");
  try {
    const result = recordSpecialQuestProgressInSavepoint(db, userId, eventKey, amount, referenceKey, eventDetails);
    db.exec("RELEASE SAVEPOINT special_quest_progress_event");
    return result;
  } catch (error) {
    try { db.exec("ROLLBACK TO SAVEPOINT special_quest_progress_event"); } catch (_) { }
    try { db.exec("RELEASE SAVEPOINT special_quest_progress_event"); } catch (_) { }
    console.error("[Special quest progress] Event transaction rolled back", { userId, eventKey, referenceKey, error: error?.message || error });
    throw error;
  }
}

function recordSpecialQuestProgressInSavepoint(db, userId, eventKey, amount = 1, referenceKey = "", eventDetails = null) {
  const quest = getSpecialQuestCycle(db);
  const eligibleEvents = {
    study_minutes: ["study_minutes", "library_minutes"], handbook_energy: ["energy"], handbook_tasks: ["task_done"],
    library_minutes: ["library_minutes"], read_docs: ["document_read"], helpful_votes: ["helpful_vote"], streak_lights: ["streak"], helpful_received: ["helpful_received"],
    arena_points: ["arena_points"], arena_items: ["arena_item"], chest_opens: ["chest_open"], activity_points: ["activity_points"],
    submit_reference: ["reference"], namecard_likes: ["namecard_like"], special_chest_item: ["rare_chest"], meeting_room: ["meeting"], profile_decor: ["profile"],
    shelf_books: ["shelf_upload"]
  };
  if (!eligibleEvents[quest.quest_key]?.includes(eventKey)) return { ok: true, progress: null };
  if (quest.quest_key === "special_chest_item" && eventKey === "rare_chest" && (eventDetails?.itemKey !== quest.questData.itemKey || eventDetails?.rarity !== quest.questData.rarity)) return { ok: true, progress: null };
  const inserted = db.prepare("INSERT OR IGNORE INTO special_quest_events(user_id,event_key,reference_key) VALUES(?,?,?)").run(userId, `${quest.cycle_key}:${eventKey}`, String(referenceKey || ""));
  if (!inserted.changes) return { ok: true, duplicate: true };
  db.prepare("INSERT OR IGNORE INTO user_special_quest_progress(user_id,cycle_key) VALUES(?,?)").run(userId, quest.cycle_key);
  const progressRow = db.prepare("SELECT * FROM user_special_quest_progress WHERE user_id=? AND cycle_key=?").get(userId, quest.cycle_key);
  if (progressRow.reward_claimed_at) return { ok: true, completed: true };
  const progress = Math.min(quest.target, Number(progressRow.progress || 0) + Math.max(0, Math.floor(Number(amount) || 0)));
  const completedAt = progress >= quest.target ? new Date().toISOString() : null;
  db.prepare("UPDATE user_special_quest_progress SET progress=?,completed_at=COALESCE(completed_at,?),updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND cycle_key=?")
    .run(progress, completedAt, userId, quest.cycle_key);
  if (completedAt) {
    const reward = quest.reward;
    if (progression.enabled) {
      if (progression.credit(db, userId, "special:" + quest.cycle_key, "Nhiệm vụ đặc biệt mức " + reward.tier, 0, reward.rp)) {
        const qty = Math.max(1, Number(reward.qty || 1));
        const tools = trialTools(db, userId);
        if (reward.itemKey === "keys") tools.keys(qty);
        else addInventoryStackItem(db, userId, reward.itemKey, 1, qty, { rarity: ITEM_METADATA[reward.itemKey]?.rarity || reward.rarity || "rare" });
      }
    } else if (reward.type === "keys") {
      getOrCreateChestWallet(db, userId);
      db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").run(reward.amount, userId);
    } else if (reward.type === "points") {
      grantActivityPointsWithDouble(db, userId, "special_quest_reward", reward.amount, "special_quest", quest.cycle_key, `Nhiệm vụ đặc biệt: +${reward.amount} điểm hoạt động`);
    } else {
      const meta = ITEM_METADATA[reward.itemKey] || {};
      const lv = Math.max(1, Number(reward.level) || 1);
      if (reward.itemKey && reward.itemKey.startsWith("shield_")) {
        const shieldRow = db.prepare("SELECT custom_streak FROM user_streak_shields WHERE user_id = ?").get(userId);
        const maxShields = getMaxShieldsForStreak(shieldRow?.custom_streak || 0);
        grantShieldWithCapacity(
          db,
          userId,
          reward.itemKey,
          lv,
          meta.durationDays || null,
          reward.rarity || meta.rarity || "common",
          maxShields,
          1
        );
      } else if (reward.itemKey && reward.itemKey.startsWith("pts_")) {
        const unitPts = parseInt(reward.itemKey.split("_")[1], 10) || 1;
        grantActivityPointsWithDouble(db, userId, "special_quest_reward", unitPts, "special_quest", quest.cycle_key, `Nhiệm vụ đặc biệt: +${unitPts} điểm hoạt động`);
      } else {
        const extra = { rarity: reward.rarity || meta.rarity || "common", meta: {} };
        if (reward.itemKey === "arena_hourglass") extra.meta.freezeSeconds = lv * 5;
        else if (reward.itemKey === "arena_eye") extra.meta.charges = lv === 3 ? 5 : (lv === 2 ? 3 : 1);
        else if (reward.itemKey === "arena_cloak") extra.meta.fixLimit = lv;
        else if (reward.itemKey && reward.itemKey.startsWith("double_pts_")) extra.bonusCap = meta.bonusCap || (lv * 5);
        addInventoryStackItem(db, userId, reward.itemKey, lv, 1, extra);
      }
      reward.itemName = meta.name || reward.itemKey;
    }
    db.prepare("UPDATE user_special_quest_progress SET reward_claimed_at=CURRENT_TIMESTAMP WHERE user_id=? AND cycle_key=?").run(userId, quest.cycle_key);
  }
  return { ok: true, progress, target: quest.target, completed: Boolean(completedAt), reward: completedAt ? quest.reward : null };
}

const STUDY_WALLPAPER_CATALOG = [
  { key: "luu_thuy_lap_lanh", name: "Lưu thuỷ lấp lánh", cssBg: "linear-gradient(135deg, #0c4a6e 0%, #06b6d4 50%, #a5f3fc 100%)", imageUrl: "/public/assets/wallpapers/luu-thuy-lap-lanh.webp", isExchangeEvent: true },
  { key: "thao_nguyen_ky_bi", name: "Thảo nguyên kỳ bí", cssBg: "linear-gradient(135deg, #14532d 0%, #22c55e 50%, #86efac 100%)", imageUrl: "/public/assets/wallpapers/thao-nguyen-ky-bi.webp", isExchangeEvent: true },
  { key: "sky_observatory", name: "Chinh phục bầu trời", tagId: "as1", cssBg: "linear-gradient(135deg, #0369a1 0%, #0284c7 50%, #38bdf8 100%)", imageUrl: "/covers/chinh-phuc-bau-troi.webp", isSeasonReward: true }
];

const DECOR_TRIAL_POOL = [
  { decorType: "frame", itemId: "ton_vinh_phai_dep", name: "Khung Tôn vinh phái đẹp" },
  { decorType: "frame", itemId: "bua_tiec_ma_mi", name: "Khung Bữa tiệc ma mị" },
  { decorType: "frame", itemId: "phep_mau_mua_dong", name: "Khung Phép màu mùa đông" },
  { decorType: "cover", itemId: "ton_vinh_phai_dep", name: "Ảnh bìa Tôn vinh phái đẹp" },
  { decorType: "cover", itemId: "bua_tiec_ma_mi", name: "Ảnh bìa Bữa tiệc ma mị" },
  { decorType: "cover", itemId: "phep_mau_mua_dong", name: "Ảnh bìa Phép màu mùa đông" }
];

const BANNER_CYCLE_EPOCH_MS = Date.parse("2026-12-01T00:00:00+07:00");
const BANNER_CYCLE_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

const EXCHANGE_BANNER_CATALOG = [
  {
    cycleCode: "cycle_1",
    name: "Thảo nguyên kỳ bí",
    tokenItemKey: "mythic_mushroom",
    tokenName: "Nấm thần kỳ",
    bannerImageUrl: "/public/assets/banners/thao-nguyen-ky-bi.webp",
    chestBgUrl: "/public/assets/banners/thao-nguyen-chest-bg.jpg",
    themeKey: "meadow",
    rewards: [
      { rewardKey: "frame", name: "Thảo nguyên kỳ bí", subLabel: "Khung thẻ tên", decorType: "frame", decorId: "thao_nguyen_ky_bi", imageUrl: "/frames/v2/thao_nguyen_ky_bi.webp", cost: 1 },
      { rewardKey: "cover", name: "Thảo nguyên kỳ bí", subLabel: "Ảnh bìa thẻ tên", decorType: "cover", decorId: "thao_nguyen_ky_bi", imageUrl: "/covers/thao-nguyen-ky-bi.webp", cost: 1 },
      { rewardKey: "study_bg", name: "Thảo nguyên kỳ bí", subLabel: "Hình nền phòng tự học", bgKey: "thao_nguyen_ky_bi", imageUrl: "/public/assets/wallpapers/thao-nguyen-ky-bi.webp", cssBg: "linear-gradient(135deg, #14532d 0%, #22c55e 50%, #86efac 100%)", cost: 1 }
    ]
  }
];

function getActiveExchangeBanner(nowMs = Date.now()) {
  const startMs = BANNER_CYCLE_EPOCH_MS;
  const endMs = startMs + BANNER_CYCLE_DURATION_MS;
  const tpl = EXCHANGE_BANNER_CATALOG[0];
  const isOpen = nowMs >= startMs && nowMs < endMs;
  const status = nowMs < startMs ? "upcoming" : (nowMs < endMs ? "open" : "ended");
  return {
    pool: "classic",
    cycleIndex: 0,
    cycleDays: 30,
    bannerKey: `${tpl.cycleCode}_0`,
    name: tpl.name,
    themeKey: tpl.themeKey || "meadow",
    imageUrl: tpl.bannerImageUrl || "/public/assets/banners/thao-nguyen-ky-bi.webp",
    chestBgUrl: tpl.chestBgUrl || "/public/assets/banners/thao-nguyen-chest-bg.jpg",
    tokenItemKey: tpl.tokenItemKey || "mythic_mushroom",
    tokenName: tpl.tokenName || "Nấm thần kỳ",
    mythicPityLimit: 50,
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    isOpen,
    status,
    startsInMs: Math.max(0, startMs - nowMs),
    remainingMs: Math.max(0, endMs - nowMs),
    rewards: tpl.rewards
  };
}

const ROTATING_CHEST_EPOCH_MS = Date.parse("2026-12-31T00:00:00+07:00");
const ROTATING_CHEST_DURATION_MS = 40 * 24 * 60 * 60 * 1000;
const ROTATING_CHEST_FORCE_OPEN_LOCAL = !process.env.FLY_APP_NAME && process.env.NODE_ENV !== "production";
const ROTATING_CHEST_PITY_LIMIT = 90;

const ROTATING_CHEST_CATALOG = [
  {
    cycleCode: "luu_thuy_lap_lanh",
    name: "Lưu thuỷ lấp lánh",
    tokenItemKey: "ngoc_luu_thuy",
    tokenName: "Ngọc lưu thuỷ",
    bannerImageUrl: "/public/assets/banners/luu-thuy-lap-lanh.webp",
    chestBgUrl: "/public/assets/banners/luu-thuy-chest-bg.webp",
    themeKey: "water",
    rewards: [
      { rewardKey: "avatar", name: "Lưu thuỷ lấp lánh", subLabel: "Viền avatar", decorType: "frame", decorId: "avatar_luu_thuy", imageUrl: "/public/assets/items/luu-thuy-avatar.webp?v=5", cost: 1 },
      { rewardKey: "frame", name: "Lưu thuỷ lấp lánh", subLabel: "Khung thẻ tên", decorType: "frame", decorId: "luu_thuy_lap_lanh", imageUrl: "/frames/v2/luu_thuy_lap_lanh.webp", cost: 1 },
      { rewardKey: "cover", name: "Lưu thuỷ lấp lánh", subLabel: "Ảnh bìa thẻ tên", decorType: "cover", decorId: "luu_thuy_lap_lanh", imageUrl: "/covers/luu-thuy-lap-lanh.webp", cost: 1 },
      { rewardKey: "study_bg", name: "Lưu thuỷ lấp lánh", subLabel: "Hình nền phòng tự học", bgKey: "luu_thuy_lap_lanh", imageUrl: "/public/assets/wallpapers/luu-thuy-lap-lanh.webp", cssBg: "linear-gradient(135deg, #0c4a6e 0%, #06b6d4 50%, #a5f3fc 100%)", cost: 1 }
    ]
  },
  {
    cycleCode: "thao_nguyen_ky_bi",
    name: "Thảo nguyên kỳ bí",
    tokenItemKey: "mythic_mushroom",
    tokenName: "Nấm thần kỳ",
    bannerImageUrl: "/public/assets/banners/thao-nguyen-ky-bi.webp",
    chestBgUrl: "/public/assets/banners/thao-nguyen-chest-bg.jpg",
    themeKey: "meadow",
    rewards: [
      { rewardKey: "frame", name: "Thảo nguyên kỳ bí", subLabel: "Khung thẻ tên", decorType: "frame", decorId: "thao_nguyen_ky_bi", imageUrl: "/frames/v2/thao_nguyen_ky_bi.webp", cost: 1 },
      { rewardKey: "cover", name: "Thảo nguyên kỳ bí", subLabel: "Ảnh bìa thẻ tên", decorType: "cover", decorId: "thao_nguyen_ky_bi", imageUrl: "/covers/thao-nguyen-ky-bi.webp", cost: 1 },
      { rewardKey: "study_bg", name: "Thảo nguyên kỳ bí", subLabel: "Hình nền phòng tự học", bgKey: "thao_nguyen_ky_bi", imageUrl: "/public/assets/wallpapers/thao-nguyen-ky-bi.webp", cssBg: "linear-gradient(135deg, #14532d 0%, #22c55e 50%, #86efac 100%)", cost: 1 }
    ]
  }
];

function getActiveRotatingChestBanner(nowMs = Date.now()) {
  const isBeforeEpoch = nowMs < ROTATING_CHEST_EPOCH_MS;
  const cycleIndex = isBeforeEpoch
    ? 0
    : Math.floor((nowMs - ROTATING_CHEST_EPOCH_MS) / ROTATING_CHEST_DURATION_MS);
  const startMs = ROTATING_CHEST_EPOCH_MS + cycleIndex * ROTATING_CHEST_DURATION_MS;
  const endMs = startMs + ROTATING_CHEST_DURATION_MS;
  const tpl = ROTATING_CHEST_CATALOG[cycleIndex % ROTATING_CHEST_CATALOG.length];
  const isOpen = ROTATING_CHEST_FORCE_OPEN_LOCAL ? true : (nowMs >= startMs && nowMs < endMs);
  const status = isOpen ? "open" : (isBeforeEpoch ? "upcoming" : "ended");
  return {
    pool: "rotating",
    cycleIndex,
    cycleDays: 40,
    bannerKey: `rot_${tpl.cycleCode}_${cycleIndex}`,
    name: tpl.name,
    themeKey: tpl.themeKey || "water",
    imageUrl: tpl.bannerImageUrl || "/public/assets/banners/luu-thuy-lap-lanh.webp",
    chestBgUrl: tpl.chestBgUrl || tpl.bannerImageUrl || "/public/assets/banners/luu-thuy-chest-bg.webp",
    tokenItemKey: tpl.tokenItemKey || "ngoc_luu_thuy",
    tokenName: tpl.tokenName || "Ngọc lưu thuỷ",
    mythicPityLimit: ROTATING_CHEST_PITY_LIMIT,
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    isOpen,
    status,
    startsInMs: isOpen ? 0 : Math.max(0, startMs - nowMs),
    remainingMs: Math.max(0, endMs - nowMs),
    rewards: tpl.rewards
  };
}

const VOUCHERS = [
  {discount:20,minimum:50,rarity:"common",weight:30},
  {discount:50,minimum:150,rarity:"rare",weight:15},
  {discount:100,minimum:300,rarity:"epic",weight:6},
  {discount:500,minimum:2000,rarity:"legendary",weight:1}
].map(v=>({...v,itemKey:"voucher_"+v.discount}));

const ITEM_METADATA = {
  ...Object.fromEntries(VOUCHERS.map(({itemKey,discount,minimum,rarity})=>[itemKey,{
    name:"Phiếu giảm giá "+discount+" RP", category:"tien_ich",rarity,discount,minimum,
    desc:"Giảm "+discount+" RP cho đơn từ "+minimum.toLocaleString("vi-VN")+" RP vàng. Hạn 14 ngày từ lúc nhận. Mỗi đơn dùng một phiếu. Không áp dụng cho chìa khoá và vé.",
    whereUsed:"Giỏ hàng"
  }])) ,
  pts_1: { name: "1 Điểm hoạt động", category: "diem", rarity: "common", desc: "Cộng trực tiếp 1 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },
  pts_2: { name: "2 Điểm hoạt động", category: "diem", rarity: "common", desc: "Cộng trực tiếp 2 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },
  pts_3: { name: "3 Điểm hoạt động", category: "diem", rarity: "rare", desc: "Cộng trực tiếp 3 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },
  pts_5: { name: "5 Điểm hoạt động", category: "diem", rarity: "epic", desc: "Cộng trực tiếp 5 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },

  shield_normal: { name: "Khiên Thường", category: "khien", rarity: "common", durationDays: 7, desc: "Kích hoạt ngay khi nhận. Dùng để khôi phục một ngày bị lỡ. Hạn dùng 7 ngày.", whereUsed: "Chuỗi học tập" },
  shield_sparkle: { name: "Khiên Lấp Lánh", category: "khien", rarity: "rare", durationDays: 14, desc: "Kích hoạt ngay khi nhận. Khiên cao cấp bảo vệ chuỗi (Hạn 14 ngày).", whereUsed: "Chuỗi học tập" },
  shield_radiant: { name: "Khiên Long Lanh", category: "khien", rarity: "legendary", durationDays: 30, desc: "Kích hoạt ngay khi nhận. Bảo vệ chuỗi bền bỉ suốt 30 ngày.", whereUsed: "Chuỗi học tập" },
  shield_milestone: { name: "Khiên Bền Bỉ", category: "khien", rarity: "mythic", durationDays: null, desc: "Khiên vĩnh viễn không hết hạn nhận từ quà khởi đầu hoặc đạt mốc chuỗi.", whereUsed: "Chuỗi học tập" },

  arena_loupe_1: { name: "Kính lúp thường", category: "dau_truong", rarity: "common", desc: "Loại bỏ ngẫu nhiên 1 đáp án sai ở câu hỏi hiện tại.", whereUsed: "Đấu trường (Trong trận)" },
  arena_loupe_2: { name: "Kính lúp vạn năng", category: "dau_truong", rarity: "rare", desc: "Loại bỏ ngẫu nhiên 2 đáp án sai ở câu hỏi hiện tại.", whereUsed: "Đấu trường (Trong trận)" },
  arena_hourglass: { name: "Đồng hồ cát", category: "dau_truong", rarity: "common", desc: "Ngưng đọng đồng hồ đếm ngược câu hỏi trong 5s / 10s / 15s theo cấp.", whereUsed: "Đấu trường (Trong trận)" },
  arena_lamp: { name: "Đèn thần", category: "dau_truong", rarity: "common", desc: "Mở 1 gợi ý tư duy cho bất kỳ câu hỏi nào trong lúc thi.", whereUsed: "Đấu trường (Trong trận)" },
  arena_hammer: { name: "Búa thần", category: "dau_truong", rarity: "rare", desc: "Phá bỏ giới hạn 60s ở câu hiện tại và giữ trọn vẹn 60 sao nếu trả lời đúng.", whereUsed: "Đấu trường (Trong trận)" },
  arena_eye: { name: "Mắt thần", category: "dau_truong_hiem", rarity: "epic", desc: "Áp dụng cả chặng: cho biết đáp án vừa chọn đúng hay sai và được chọn lại khi sai (tổng tiêu hao 1 / 3 / 5 lần).", whereUsed: "Đấu trường (Chuẩn bị vào trận)" },
  arena_cloak: { name: "Áo choàng tiên tri", category: "dau_truong_hiem", rarity: "epic", desc: "Áp dụng cả chặng: sau khi xong 10 câu sẽ báo các câu đang chọn sai để sửa lại tối đa 1 / 2 / 3 câu.", whereUsed: "Đấu trường (Chuẩn bị vào trận)" },

  double_pts_1: { name: "Thẻ x2 Điểm (Cấp I)", category: "the_diem", rarity: "rare", bonusCap: 5, desc: "Nhân đôi điểm hoạt động nhận được (tối đa cộng thêm 5 điểm).", whereUsed: "Kích hoạt trong Kho vật phẩm" },
  double_pts_2: { name: "Thẻ x2 Điểm (Cấp II)", category: "the_diem", rarity: "epic", bonusCap: 10, desc: "Nhân đôi điểm hoạt động nhận được (tối đa cộng thêm 10 điểm).", whereUsed: "Kích hoạt trong Kho vật phẩm" },
  double_pts_3: { name: "Thẻ x2 Điểm (Cấp III)", category: "the_diem", rarity: "legendary", bonusCap: 15, desc: "Nhân đôi điểm hoạt động nhận được (tối đa cộng thêm 15 điểm).", whereUsed: "Kích hoạt trong Kho vật phẩm" },

  pet_claim: { name:"Thú cưng", category:"trang_tri", rarity:"common", desc:"Kích hoạt để thêm vào bộ sưu tập thú cưng." },
  shelf_claim: { name:"Trang trí kệ sách", category:"trang_tri", rarity:"rare", desc:"Kích hoạt để sử dụng trong thư viện." },
  trial_decor: { name: "Thẻ trang trí namecard", category: "trang_tri", rarity: "epic", desc: "Bấm dùng trong kho vật phẩm để kích hoạt khung hoặc ảnh bìa. Nếu đã sở hữu vĩnh viễn món đồ đó, hệ thống tự động quy đổi thành RP.", whereUsed: "Thẻ tên cá nhân" },
  shop_decor: { name: "Trang trí thẻ tên", category: "trang_tri", rarity: "rare", desc: "Vật phẩm trang trí thẻ tên mua từ Cửa hàng. Bấm Sử dụng trong Kho vật phẩm để kích hoạt vĩnh viễn.", whereUsed: "Thẻ tên" },

  mythic_mushroom: { name: "Nấm thần kỳ", category: "cuc_pham", rarity: "mythic", desc: "Vật phẩm Cực phẩm vĩnh viễn không hạn dùng. Dùng để đổi Khung thẻ tên, Ảnh bìa hoặc Hình nền phòng tự học tại kỳ Thảo nguyên kỳ bí. Được bảo lưu trong Kho vật phẩm để tích trữ cho các đợt mở của kỳ này.", whereUsed: "Đổi thưởng Thảo nguyên kỳ bí" },
  ngoc_luu_thuy: { name: "Ngọc lưu thuỷ", category: "cuc_pham", rarity: "mythic", desc: "Vật phẩm Cực phẩm vĩnh viễn không hạn dùng. Dùng để đổi Viền avatar, Khung thẻ tên, Ảnh bìa hoặc Hình nền phòng tự học tại kỳ Lưu thuỷ lấp lánh. Được bảo lưu trong Kho vật phẩm để tích trữ cho các đợt xoay tua của kỳ này.", whereUsed: "Đổi thưởng Lưu thuỷ lấp lánh" },

  shelf_plant: { name: "Chậu cây kệ sách", category: "ke_sach", rarity: "rare", desc: "Chậu cây trang trí ngẫu nhiên để bày trên kệ sách cá nhân.", whereUsed: "Thư viện cá nhân" },
  shelf_bookmark: { name: "Bookmark minh họa", category: "ke_sach", rarity: "rare", desc: "Một mẫu bookmark ngẫu nhiên số lượng hữu hạn dùng khi đọc sách.", whereUsed: "Trình đọc sách" },
  blind_ticket: { name: "Vé hộp thường", category: "tien_ich", rarity: "rare", desc: "Dùng để mở các bộ hộp mù vĩnh viễn tại mục Mở thưởng.", whereUsed: "Hộp mù" },
  limited_ticket: { name: "Vé hộp độc bản", category: "tien_ich", rarity: "epic", desc: "Dùng để mở hộp mù giới hạn theo mùa tại mục Mở thưởng.", whereUsed: "Hộp mù" }
};

const GACHA_TABLE = [
  { itemKey: "pts_1", level: 1, qty: 1, weight: 130, rarity: "common" },
  { itemKey: "pts_2", level: 1, qty: 2, weight: 70, rarity: "common" },
  { itemKey: "pts_3", level: 1, qty: 3, weight: 20, rarity: "rare" },
  { itemKey: "pts_5", level: 1, qty: 5, weight: 12, rarity: "epic" },

  { itemKey: "shield_normal", level: 1, qty: 1, durationDays: 7, weight: 125, rarity: "common" },
  { itemKey: "shield_sparkle", level: 2, qty: 1, durationDays: 14, weight: 32, rarity: "rare" },
  { itemKey: "shield_radiant", level: 3, qty: 1, durationDays: 30, weight: 6, rarity: "legendary" },

  { itemKey: "arena_loupe_1", level: 1, qty: 1, weight: 120, rarity: "common" },
  { itemKey: "arena_loupe_1", level: 1, qty: 2, weight: 55, rarity: "common" },
  { itemKey: "arena_loupe_1", level: 1, qty: 3, weight: 14, rarity: "rare" },

  { itemKey: "arena_loupe_2", level: 1, qty: 1, weight: 32, rarity: "rare" },
  { itemKey: "arena_loupe_2", level: 1, qty: 2, weight: 14, rarity: "rare" },
  { itemKey: "arena_loupe_2", level: 1, qty: 3, weight: 5, rarity: "epic" },

  { itemKey: "arena_hourglass", level: 1, qty: 1, freezeSeconds: 5, weight: 95, rarity: "common" },
  { itemKey: "arena_hourglass", level: 2, qty: 1, freezeSeconds: 10, weight: 24, rarity: "rare" },
  { itemKey: "arena_hourglass", level: 3, qty: 1, freezeSeconds: 15, weight: 10, rarity: "epic" },

  { itemKey: "arena_lamp", level: 1, qty: 1, weight: 120, rarity: "common" },
  { itemKey: "arena_lamp", level: 1, qty: 2, weight: 48, rarity: "common" },
  { itemKey: "arena_lamp", level: 1, qty: 3, weight: 18, rarity: "rare" },

  { itemKey: "arena_hammer", level: 1, qty: 1, weight: 24, rarity: "rare" },
  { itemKey: "arena_hammer", level: 1, qty: 2, weight: 10, rarity: "epic" },
  { itemKey: "arena_hammer", level: 1, qty: 3, weight: 6, rarity: "legendary" },

  { itemKey: "arena_eye", level: 1, qty: 1, charges: 1, weight: 15, rarity: "epic" },
  { itemKey: "arena_eye", level: 2, qty: 1, charges: 3, weight: 8, rarity: "epic" },
  { itemKey: "arena_eye", level: 3, qty: 1, charges: 5, weight: 6, rarity: "legendary" },

  { itemKey: "arena_cloak", level: 1, qty: 1, fixLimit: 1, weight: 15, rarity: "epic" },
  { itemKey: "arena_cloak", level: 2, qty: 1, fixLimit: 2, weight: 8, rarity: "epic" },
  { itemKey: "arena_cloak", level: 3, qty: 1, fixLimit: 3, weight: 6, rarity: "legendary" },

  { itemKey: "double_pts_1", level: 1, qty: 1, bonusCap: 5, weight: 26, rarity: "rare" },
  { itemKey: "double_pts_2", level: 2, qty: 1, bonusCap: 10, weight: 14, rarity: "epic" },
  { itemKey: "double_pts_3", level: 3, qty: 1, bonusCap: 15, weight: 8, rarity: "legendary" },

  { itemKey: "trial_decor", level: 1, qty: 1, durationDays: 1, convertPts: 1, weight: 12, rarity: "rare" },
  { itemKey: "trial_decor", level: 2, qty: 1, durationDays: 3, convertPts: 2, weight: 7, rarity: "epic" },
  { itemKey: "trial_decor", level: 3, qty: 1, durationDays: 7, convertPts: 3, weight: 4, rarity: "legendary" },
  { itemKey: "trial_decor", level: 4, qty: 1, permanent: true, convertPts: 3, weight: 1, rarity: "legendary" },

  { itemKey: "shelf_plant", level: 1, qty: 1, weight: 22, rarity: "rare" },
  { itemKey: "shelf_bookmark", level: 1, qty: 1, weight: 28, rarity: "rare" },
  { itemKey: "blind_ticket", level: 1, qty: 1, weight: 26, rarity: "rare" },
  { itemKey: "limited_ticket", level: 1, qty: 1, weight: 16, rarity: "epic" },

  { itemKey: "mythic_mushroom", level: 1, qty: 1, weight: 2, rarity: "mythic" }
];

if (progression.enabled) {
  for (const pts of [1,2,3,5]) {
    Object.assign(ITEM_METADATA["pts_"+pts], {name: pts*progression.rate+" RP", desc:"Cộng thẳng vào ví RP. Không nhân đôi.", whereUsed:"Ví RP"});
  }
  for (const entry of GACHA_TABLE.filter(e=>e.itemKey.startsWith("double_pts_"))) {
    const original = {...entry};
    const key = entry.itemKey;
    for (const kind of ["rp","xp"]) {
      const itemKey = "double_"+kind+"_"+entry.level;
      const bonusCap = entry.level*25;
      const name = "Thẻ x2 "+kind.toUpperCase()+" "+["","I","II","III"][entry.level];
      ITEM_METADATA[itemKey] = {...ITEM_METADATA[key],name,bonusCap,desc:"Cộng thêm tối đa "+bonusCap+" "+kind.toUpperCase()+" từ nhiệm vụ ngày"+(kind==="rp" ? " và AP hợp lệ." : ".")};
      const updated = {...original,itemKey,weight:original.weight/2,bonusCap};
      if (kind==="rp") Object.assign(entry,updated);
      else GACHA_TABLE.push(updated);
    }
    delete ITEM_METADATA[key];
  }
}
function trialTools(db,uid,maxShields=3) {
  return {
    keys(n) {
      getOrCreateChestWallet(db,uid);
      db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+? WHERE user_id=?").run(n,uid);
    },
    tickets(n) {
      const qty = Math.floor(Number(n || 0));
      if (!Number.isFinite(qty) || qty <= 0) return;
      db.prepare(`
        INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, 'blind_tickets_bonus', ?)
        ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
      `).run(uid, qty);
    },
    name(key) {return ITEM_METADATA[key].name;},
    item(key) {
      const entry = getGachaTableForToken().find(e=>e.itemKey===key);
      if (!entry) throw Error("Thiếu vật phẩm "+key);
      addInventoryStackItem(db,uid,key,entry.level,1,{rarity:entry.rarity,bonusCap:entry.bonusCap,meta:{charges:entry.charges,fixLimit:entry.fixLimit}});
    },
    shield() {
      if (getInventoryShieldsCount(db,uid)>=maxShields) return false;
      grantShieldWithCapacity(db,uid,"shield_milestone",1,null,"mythic",maxShields,1,"Khiên tốt nghiệp");
      return true;
    }
  };
}

function initHandbookTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS personal_shop_sales (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      day TEXT NOT NULL, deals TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS daily_energy_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date_key TEXT NOT NULL,
      total_energy INTEGER NOT NULL DEFAULT 0,
      tasks_json TEXT NOT NULL DEFAULT '{}',
      active_seconds INTEGER NOT NULL DEFAULT 0,
      key_awarded INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, date_key)
    );

    CREATE TABLE IF NOT EXISTS daily_energy_keys (
      log_id INTEGER NOT NULL REFERENCES daily_energy_logs(id) ON DELETE CASCADE,
      threshold INTEGER NOT NULL,
      PRIMARY KEY(log_id, threshold)
    );

    CREATE TABLE IF NOT EXISTS special_quest_cycles (
      cycle_key TEXT PRIMARY KEY,
      starts_at TEXT NOT NULL,
      ends_at TEXT NOT NULL,
      quest_key TEXT NOT NULL,
      target INTEGER NOT NULL,
      quest_data_json TEXT NOT NULL DEFAULT '{}',
      reward_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS user_special_quest_progress (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cycle_key TEXT NOT NULL REFERENCES special_quest_cycles(cycle_key) ON DELETE CASCADE,
      progress INTEGER NOT NULL DEFAULT 0,
      detail_json TEXT NOT NULL DEFAULT '{}',
      completed_at TEXT,
      reward_claimed_at TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(user_id, cycle_key)
    );
    CREATE TABLE IF NOT EXISTS special_quest_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      event_key TEXT NOT NULL,
      reference_key TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, event_key, reference_key)
    );

    CREATE TABLE IF NOT EXISTS user_chest_wallet (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      keys_count INTEGER NOT NULL DEFAULT 0,
      pity_counter INTEGER NOT NULL DEFAULT 0,
      total_opened INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_key TEXT NOT NULL,
      category TEXT NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'common',
      level INTEGER NOT NULL DEFAULT 1,
      quantity INTEGER NOT NULL DEFAULT 1,
      remaining_bonus INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT DEFAULT NULL,
      activated_at TEXT DEFAULT NULL,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_user_inventory_user ON user_inventory(user_id, item_key);

    CREATE TABLE IF NOT EXISTS chest_open_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      open_mode TEXT NOT NULL DEFAULT 'x1',
      item_key TEXT NOT NULL,
      item_name TEXT NOT NULL,
      rarity TEXT NOT NULL DEFAULT 'common',
      quantity INTEGER NOT NULL DEFAULT 1,
      is_converted INTEGER NOT NULL DEFAULT 0,
      converted_points INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_study_backgrounds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      bg_key TEXT NOT NULL,
      expires_at TEXT,
      unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, bg_key)
    );

    CREATE TABLE IF NOT EXISTS competition_phase_rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      competition_id INTEGER NOT NULL REFERENCES weekly_competitions(id) ON DELETE CASCADE,
      phase INTEGER NOT NULL CHECK(phase IN (1, 2, 3)),
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_code TEXT NOT NULL,
      rank INTEGER NOT NULL,
      points_awarded INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(competition_id, phase, user_id)
    );
  `);

  const specialCycleCols = db.prepare("PRAGMA table_info(special_quest_cycles)").all().map(c => c.name);
  if (!specialCycleCols.includes("quest_data_json")) {
    try { db.exec("ALTER TABLE special_quest_cycles ADD COLUMN quest_data_json TEXT NOT NULL DEFAULT '{}'"); } catch (e) { }
  }

  try { db.exec("ALTER TABLE user_study_backgrounds ADD COLUMN expires_at TEXT;"); } catch (e) { }

  const qCols = db.prepare("PRAGMA table_info(competition_questions)").all().map(c => c.name);
  if (!qCols.includes("hint")) {
    try { db.exec("ALTER TABLE competition_questions ADD COLUMN hint TEXT"); } catch (e) { }
  }
  if (!qCols.includes("option_d")) {
    try { db.exec("ALTER TABLE competition_questions ADD COLUMN option_d TEXT"); } catch (e) { }
  }

  const sessCols = db.prepare("PRAGMA table_info(competition_sessions)").all().map(c => c.name);
  if (!sessCols.includes("active_items_json")) {
    try { db.exec("ALTER TABLE competition_sessions ADD COLUMN active_items_json TEXT NOT NULL DEFAULT '{}'"); } catch (e) { }
  }
  if (!sessCols.includes("item_effects_json")) {
    try { db.exec("ALTER TABLE competition_sessions ADD COLUMN item_effects_json TEXT NOT NULL DEFAULT '{}'"); } catch (e) { }
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS user_mythic_unlocks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      month_key TEXT NOT NULL,
      item_key TEXT NOT NULL,
      unlocked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, month_key, item_key)
    );

    CREATE TABLE IF NOT EXISTS user_banner_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      banner_key TEXT NOT NULL,
      reward_key TEXT NOT NULL,
      redeemed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, banner_key, reward_key)
    );

    CREATE TABLE IF NOT EXISTS admin_gift_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reward_kind TEXT NOT NULL CHECK(reward_kind IN ('keys', 'item')),
      item_key TEXT,
      level INTEGER NOT NULL DEFAULT 1,
      quantity INTEGER NOT NULL DEFAULT 1,
      item_name TEXT NOT NULL,
      cta_label TEXT NOT NULL,
      claimed_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shelf_purchases (
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, sku TEXT NOT NULL, PRIMARY KEY(user_id,sku));
    CREATE TABLE IF NOT EXISTS companion_draws (
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, turn INTEGER NOT NULL, pet INTEGER NOT NULL,
      day TEXT NOT NULL, ticket TEXT NOT NULL, PRIMARY KEY(user_id,turn));
    CREATE UNIQUE INDEX IF NOT EXISTS companion_daily ON companion_draws(user_id,day) WHERE ticket='daily';
    CREATE TABLE IF NOT EXISTS companion_equipped (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, pet INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS user_memberships (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      red_rp INTEGER NOT NULL DEFAULT 0,
      days_remaining INTEGER NOT NULL DEFAULT 0,
      last_claim_date TEXT,
      total_days_granted INTEGER NOT NULL DEFAULT 0,
      total_days_claimed INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS support_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      transfer_code TEXT NOT NULL UNIQUE,
      amount_vnd INTEGER NOT NULL DEFAULT 59000,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid_reported', 'approved', 'rejected', 'cancelled')),
      note TEXT,
      user_marked_paid_at TEXT,
      reviewed_at TEXT,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shelf_purchases (
      user_id INTEGER NOT NULL,
      sku TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY(user_id, sku)
    );

    CREATE TABLE IF NOT EXISTS support_webhook_events (
      event_key TEXT PRIMARY KEY,
      order_id INTEGER REFERENCES support_orders(id) ON DELETE SET NULL,
      amount_vnd INTEGER NOT NULL DEFAULT 0,
      raw_json TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS red_rp_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      label TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_red_rp_log_user ON red_rp_log(user_id, id DESC);
  `);

  if (!db.prepare("PRAGMA table_info(user_memberships)").all().some(c=>c.name==="expires_at")) {
    db.exec("ALTER TABLE user_memberships ADD COLUMN expires_at TEXT");
  }
  if (!db.prepare("PRAGMA table_info(companion_draws)").all().some(c=>c.name==="activated")) {
    db.exec("ALTER TABLE companion_draws ADD COLUMN activated INTEGER NOT NULL DEFAULT 1");
  }
  try { db.exec("ALTER TABLE shelf_purchases ADD COLUMN qty INTEGER NOT NULL DEFAULT 1;"); } catch (e) { }
  const walletCols = db.prepare("PRAGMA table_info(user_chest_wallet)").all().map(c => c.name);
  const walletAdditions = [
    ["month_key", "TEXT NOT NULL DEFAULT ''"],
    ["month_opened", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_10", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_50", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_60_claimed", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_70_claimed", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_80_claimed", "INTEGER NOT NULL DEFAULT 0"],
    ["rot_pity_10", "INTEGER NOT NULL DEFAULT 0"],
    ["rot_pity_90", "INTEGER NOT NULL DEFAULT 0"],
    ["rot_total_opened", "INTEGER NOT NULL DEFAULT 0"]
  ];
  for (const [colName, colDef] of walletAdditions) {
    if (!walletCols.includes(colName)) {
      try { db.exec(`ALTER TABLE user_chest_wallet ADD COLUMN ${colName} ${colDef}`); } catch (e) { }
    }
  }

  try {
    const shieldCols = db.prepare("PRAGMA table_info(user_streak_shields)").all().map(c => c.name);
    if (!shieldCols.includes("shields_migrated")) {
      db.exec("ALTER TABLE user_streak_shields ADD COLUMN shields_migrated INTEGER NOT NULL DEFAULT 0");
    }
  } catch (e) { }

  try {
    const mailCols = db.prepare("PRAGMA table_info(admin_gift_claims)").all().map(c => c.name);
    const mailAlterSpecs = [
      ["mail_title", "TEXT"],
      ["mail_body", "TEXT"],
      ["mail_source", "TEXT NOT NULL DEFAULT 'system'"],
      ["rp_amount", "INTEGER NOT NULL DEFAULT 0"],
      ["is_deleted", "INTEGER NOT NULL DEFAULT 0"]
    ];
    for (const [colName, colDef] of mailAlterSpecs) {
      if (!mailCols.includes(colName)) {
        try { db.exec(`ALTER TABLE admin_gift_claims ADD COLUMN ${colName} ${colDef}`); } catch (_) { }
      }
    }
    db.exec("CREATE INDEX IF NOT EXISTS idx_admin_gift_claims_user ON admin_gift_claims(user_id, is_deleted, claimed_at, id)");

    const legacyGiftNotifs = db.prepare("SELECT id, user_id, title, content, link FROM notifications WHERE link LIKE '#gift-claim/%'").all();
    if (legacyGiftNotifs.length > 0) {
      const updMail = db.prepare(`
        UPDATE admin_gift_claims
        SET mail_title = COALESCE(mail_title, ?),
            mail_body = COALESCE(mail_body, ?),
            mail_source = CASE WHEN mail_source = 'system' THEN 'admin' ELSE mail_source END
        WHERE id = ? AND user_id = ?
      `);
      const delNotif = db.prepare("DELETE FROM notifications WHERE id = ?");
      for (const n of legacyGiftNotifs) {
        const raw = String(n.link || "").replace("#gift-claim/", "").split("?")[0];
        const claimId = Number(raw);
        if (claimId > 0) {
          updMail.run(n.title, n.content, claimId, n.user_id);
        }
        delNotif.run(n.id);
      }
    }
  } catch (e) { }

  try {
    const nowIso = new Date().toISOString();
    const legacyExpiresIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(`
      UPDATE user_inventory
      SET activated_at = COALESCE(activated_at, created_at, ?)
      WHERE category = 'khien' AND activated_at IS NULL
    `).run(nowIso);
    db.prepare(`
      UPDATE user_inventory
      SET item_key = 'shield_normal',
          rarity = 'common',
          level = 1,
          expires_at = COALESCE(expires_at, ?),
          activated_at = COALESCE(activated_at, ?),
          meta_json = '{"source":"legacy_migrated","durationDays":7}'
      WHERE item_key = 'shield_milestone' AND meta_json LIKE '%milestone_migrated%'
    `).run(legacyExpiresIso, nowIso);
    db.prepare("UPDATE user_inventory SET rarity='mythic' WHERE item_key='shield_milestone' AND rarity!='mythic'").run();
  } catch (e) { }

  // Auto-activate legacy unactivated pets, library/bookshelf decor, and non-studio shop decor (e.g. wallpapers).
  // Only Namecard decor (studio / trial_decor / mythic_frame / mythic_cover) requires manual activation.
  try {
    db.prepare("UPDATE companion_draws SET activated = 1 WHERE COALESCE(activated, 0) = 0").run();
    db.prepare("DELETE FROM user_inventory WHERE item_key = 'pet_claim'").run();

    const upsertShelf = db.prepare(`
      INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
      ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
    `);
    const delInv = db.prepare("DELETE FROM user_inventory WHERE id = ?");

    const legacyShelfRows = db.prepare("SELECT id, user_id, quantity, meta_json FROM user_inventory WHERE item_key = 'shelf_claim' AND quantity > 0").all();
    for (const row of legacyShelfRows) {
      let meta = {};
      try { meta = JSON.parse(row.meta_json || "{}"); } catch { meta = {}; }
      const offerKey = String(meta.offerKey || "").trim();
      if (offerKey) {
        upsertShelf.run(row.user_id, offerKey, Math.max(1, Number(row.quantity || 1)));
      }
      delInv.run(row.id);
    }

    const legacyShopDecorRows = db.prepare("SELECT id, user_id, quantity, meta_json FROM user_inventory WHERE item_key = 'shop_decor' AND quantity > 0 AND activated_at IS NULL").all();
    for (const row of legacyShopDecorRows) {
      let meta = {};
      try { meta = JSON.parse(row.meta_json || "{}"); } catch { meta = {}; }
      const offerKey = String(meta.offerKey || "").trim();
      if (meta.category !== "studio" && offerKey && !offerKey.startsWith("studio_")) {
        upsertShelf.run(row.user_id, offerKey, Math.max(1, Number(row.quantity || 1)));
        delInv.run(row.id);
      }
    }
  } catch (e) { }
}

function getMaxShieldsForStreak(streak) {
  const s = Number(streak) || 0;
  if (s >= 365) return 8;
  if (s >= 200) return 6;
  if (s >= 100) return 5;
  if (s >= 50) return 4;
  return 3;
}

function purgeExpiredInventory(db, userId) {
  const hasExpired = db.prepare(`
    SELECT 1 FROM user_inventory
    WHERE user_id = ? AND (quantity <= 0 OR (expires_at IS NOT NULL AND julianday(expires_at) <= julianday('now')))
    LIMIT 1
  `).get(userId);
  if (!hasExpired) return;
  progression.atomic(db, () => {
    const expired = db.prepare(`
      DELETE FROM user_inventory
      WHERE user_id = ? AND (quantity <= 0 OR (expires_at IS NOT NULL AND julianday(expires_at) <= julianday('now')))
      RETURNING item_key, category, quantity
    `).all(userId).filter(row => row.category === "khien" && row.quantity > 0);
    if (!progression.enabled || !expired.length) return;
    let left = getInventoryShieldsCount(db,userId,true) + expired.reduce((n,row)=>n+row.quantity,0);
    for (const row of expired) {
      left -= row.quantity;
      progression.shieldEvent(db,userId,row.item_key,-row.quantity,left,"Khiên hết hạn");
    }
    syncStreakShieldsTableCount(db,userId,left);
  });
}

function getInventoryShieldsCount(db, userId, skipPurge = false) {
  if (!skipPurge) purgeExpiredInventory(db, userId);
  const row = db.prepare(`
    SELECT coalesce(sum(quantity), 0) as total
    FROM user_inventory
    WHERE user_id = ? AND category = 'khien' AND quantity > 0
  `).get(userId);
  return Number(row?.total || 0);
}

function getLowestPriorityShieldRow(db, userId, { requiredItemKey = null, excludedItemKey = null } = {}) {
  return db.prepare(`
    SELECT id, item_key, rarity, quantity, expires_at
    FROM user_inventory
    WHERE user_id = ? AND category = 'khien' AND quantity > 0
      AND (? IS NULL OR item_key = ?)
      AND (? IS NULL OR item_key != ?)
    ORDER BY
      CASE rarity
        WHEN 'common' THEN 1
        WHEN 'rare' THEN 2
        WHEN 'epic' THEN 3
        WHEN 'legendary' THEN 4
        ELSE 5
      END ASC,
      CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END ASC,
      CASE WHEN expires_at IS NULL THEN 999999999.0 ELSE julianday(expires_at) END ASC,
      id ASC
    LIMIT 1
  `).get(userId, requiredItemKey, requiredItemKey, excludedItemKey, excludedItemKey);
}

function decrementInventoryRow(db, row) {
  if (!row) return;
  if (Number(row.quantity) > 1) {
    db.prepare("UPDATE user_inventory SET quantity = quantity - 1 WHERE id = ?").run(row.id);
  } else {
    db.prepare("DELETE FROM user_inventory WHERE id = ?").run(row.id);
  }
}

function syncStreakShieldsTableCount(db, userId, total) {
  try {
    db.prepare("UPDATE user_streak_shields SET shields = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?").run(total, userId);
  } catch (e) { }
}

function reconcileUserShields(db, userId, maxShields = 3) {
  if (!userId) return 0;
  const nowIso = new Date().toISOString();
  const cap = Math.max(1, Number(maxShields) || 3);
  let legacyShieldCount = null;

  try {
    const legacyRow = db.prepare("SELECT shields, shields_migrated FROM user_streak_shields WHERE user_id = ?").get(userId);
    if (legacyRow) {
      legacyShieldCount = Number(legacyRow.shields);
      if (!legacyRow.shields_migrated) {
        const legacyCount = Math.max(0, legacyShieldCount || 0);
        if (legacyCount > 0) {
          for (let i = 0; i < legacyCount; i++) {
            addInventoryStackItem(db, userId, "shield_normal", 1, 1, {
              rarity: "common",
              durationDays: 7,
              activatedAt: nowIso,
              meta: { source: "legacy_migrated", durationDays: 7 }
            });
          }
        }
        db.prepare("UPDATE user_streak_shields SET shields_migrated = 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?").run(userId);
      }
    }
  } catch (e) { }

  const needsActivation = db.prepare(`
    SELECT 1 FROM user_inventory
    WHERE user_id = ? AND category = 'khien' AND activated_at IS NULL
    LIMIT 1
  `).get(userId);
  if (needsActivation) {
    db.prepare(`
      UPDATE user_inventory
      SET activated_at = COALESCE(activated_at, created_at, ?)
      WHERE user_id = ? AND category = 'khien' AND activated_at IS NULL
    `).run(nowIso, userId);
  }

  purgeExpiredInventory(db, userId);
  let total = getInventoryShieldsCount(db, userId, true);

  while (total > cap) {
    const dropRow = getLowestPriorityShieldRow(db, userId);
    if (!dropRow) break;
    decrementInventoryRow(db, dropRow);
    total -= 1;
    progression.shieldEvent(db,userId,dropRow.item_key,-1,total,"Điều chỉnh sức chứa kho khiên");
  }

  if (legacyShieldCount === null || legacyShieldCount !== total) {
    syncStreakShieldsTableCount(db, userId, total);
  }
  return total;
}

function getShieldPriorityTuple(durationDays, expiresAt, rarity) {
  const isPerm = (!durationDays && !expiresAt) ? 1 : 0;
  const expMs = isPerm
    ? Number.MAX_SAFE_INTEGER
    : (durationDays ? Date.now() + durationDays * 24 * 60 * 60 * 1000 : (expiresAt ? Date.parse(expiresAt) : 0));
  const rarMap = { common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  return { isPerm, expMs: Number.isFinite(expMs) ? expMs : 0, rarRank: rarMap[rarity] || 1 };
}

function isShieldStrictlyStronger(incoming, existingRow) {
  if (!existingRow) return true;
  const a = getShieldPriorityTuple(incoming.durationDays, incoming.expiresAt, incoming.rarity);
  const b = getShieldPriorityTuple(null, existingRow.expires_at, existingRow.rarity);
  if (a.isPerm !== b.isPerm) return a.isPerm > b.isPerm;
  if (!a.isPerm && Math.abs(a.expMs - b.expMs) > 60000) return a.expMs > b.expMs;
  return a.rarRank > b.rarRank;
}

function grantShieldWithCapacity(db, userId, itemKey, level, durationDays, rarity, maxShields = 3, qty = 1, origin = "") {
  return progression.atomic(db, () => {
    if (!userId) return 0;
    const cap = Math.max(1, Number(maxShields) || 3);
    const amount = Math.max(1, Number(qty) || 1);
    const nowIso = new Date().toISOString();
    const resolvedRarity = itemKey === "shield_milestone" ? "mythic" : rarity || ITEM_METADATA[itemKey]?.rarity || "common";

    for (let i = 0; i < amount; i++) {
      let total = reconcileUserShields(db, userId, cap);
      if (total >= cap) {
        const dropRow = getLowestPriorityShieldRow(db, userId);
        if (dropRow && !isShieldStrictlyStronger({ durationDays, expiresAt: null, rarity: resolvedRarity }, dropRow)) {
          continue;
        }
        if (dropRow) {
          decrementInventoryRow(db, dropRow);
          total -= 1;
          progression.shieldEvent(db,userId,dropRow.item_key,-1,total,"Thay bằng "+ITEM_METADATA[itemKey].name);
        }
      }
      addInventoryStackItem(db, userId, itemKey, level || 1, 1, {
        durationDays: durationDays || null,
        expiresAt: null,
        activatedAt: nowIso,
        rarity: resolvedRarity,
        meta: durationDays ? { durationDays } : { permanent: true }
      });
      progression.shieldEvent(db,userId,itemKey,1,total+1,origin || "Nhận khiên");
    }
    return reconcileUserShields(db, userId, cap);
  });
}

function consumeSoonestInventoryShield(db, userId, options = {}) {
  return progression.atomic(db, () => {
    purgeExpiredInventory(db, userId);
    const shieldRow = options.inventoryId == null ? getLowestPriorityShieldRow(db, userId, options)
      : db.prepare("SELECT * FROM user_inventory WHERE id=? AND user_id=? AND category='khien' AND quantity>0 AND (expires_at IS NULL OR datetime(expires_at)>CURRENT_TIMESTAMP)").get(options.inventoryId,userId);
    if (!shieldRow) return false;
    decrementInventoryRow(db, shieldRow);
    const left = getInventoryShieldsCount(db, userId);
    syncStreakShieldsTableCount(db, userId, left);
    progression.shieldEvent(db,userId,shieldRow.item_key,-1,left,options.reason || "Dùng khiên bảo vệ chuỗi");
    return shieldRow;
  });
}

function applyActiveDoubleBonus(db, userId, basePoints, sourceLabel) {
  if (progression.enabled) return 0;
  const pts = Math.max(0, Math.floor(Number(basePoints) || 0));
  if (pts <= 0) return 0;

  const activeCard = db.prepare(`
    SELECT id, item_key, level, remaining_bonus
    FROM user_inventory
    WHERE user_id = ? AND category = 'the_diem' AND activated_at IS NOT NULL AND remaining_bonus > 0
    ORDER BY activated_at ASC, id ASC
    LIMIT 1
  `).get(userId);

  if (!activeCard) return 0;
  const bonus = Math.min(pts, Number(activeCard.remaining_bonus || 0));
  if (bonus <= 0) return 0;

  const left = Number(activeCard.remaining_bonus) - bonus;
  if (left <= 0) {
    db.prepare("DELETE FROM user_inventory WHERE id = ?").run(activeCard.id);
  } else {
    db.prepare("UPDATE user_inventory SET remaining_bonus = ? WHERE id = ?").run(left, activeCard.id);
  }

  db.prepare(`
    INSERT INTO contribution_events (user_id, event_type, points, reference_type, reference_id, reason)
    VALUES (?, 'double_card_bonus', ?, 'inventory', ?, ?)
  `).run(userId, bonus, activeCard.id, `Thẻ x2 điểm (${sourceLabel || "Hoạt động"}): +${bonus}đ`);

  return bonus;
}

function grantStudyBlocks(db, userId, minutes) {
  return progression.atomic(db, () => {
    const earned = db.prepare(`SELECT count(*) n FROM contribution_events
      WHERE user_id=? AND event_type IN ('study_session','handbook_study_25m') AND points>0
      AND date(created_at,'+7 hours')=?`).get(userId,progression.day()).n;
    let points = 0;
    for (let block = earned + 1; block <= Math.floor(minutes / 25); block++) {
      if (progression.todayAP(db,userId) >= progression.cap) break;
      points += grantActivityPointsWithDouble(db,userId,"study_session",2,"study",block,`Tự học 25 phút · Lượt ${block}`);
    }
    return points;
  });
}

function grantActivityPointsWithDouble(db, userId, eventType, points, refType, refId, reason, phase) {
  if (progression.enabled) {
    const result = progression.contribution(db,userId,eventType,points,refType,refId,reason,phase);
    if (result.points>0) recordSpecialQuestProgress(db,userId,"activity_points",result.points,"grant:"+result.id);
    return result.points;
  }
  const cleanPts = Math.floor(Number(points) || 0);
  if (cleanPts <= 0) return 0;

  const inserted = db.prepare(`
    INSERT INTO contribution_events (user_id, event_type, points, reference_type, reference_id, reason)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(userId, eventType, cleanPts, refType || null, refId || null, reason || eventType);

  const extra = applyActiveDoubleBonus(db, userId, cleanPts, reason || eventType);
  const awarded = cleanPts + extra;
  if (eventType !== "special_quest_reward") {
    try { recordSpecialQuestProgress(db, userId, "activity_points", awarded, `grant:${inserted.lastInsertRowid}`); } catch (_) { }
  }
  return awarded;
}

function getOrCreateDailyLog(db, userId, dateKey = getVNDateKey()) {
  let row = db.prepare("SELECT * FROM daily_energy_logs WHERE user_id = ? AND date_key = ?").get(userId, dateKey);
  if (!row) {
    db.prepare(`
      INSERT OR IGNORE INTO daily_energy_logs (user_id, date_key, total_energy, tasks_json, active_seconds, key_awarded)
      VALUES (?, ?, 0, '{}', 0, 0)
    `).run(userId, dateKey);
    row = db.prepare("SELECT * FROM daily_energy_logs WHERE user_id = ? AND date_key = ?").get(userId, dateKey);
  }
  return row;
}

function getOrCreateChestWallet(db, userId) {
  const currentMonthKey = getVNDateParts().yearMonth;
  let w = db.prepare("SELECT * FROM user_chest_wallet WHERE user_id = ?").get(userId);
  if (!w) {
    db.prepare(`
      INSERT OR IGNORE INTO user_chest_wallet (user_id, keys_count, pity_counter, total_opened, month_key, month_opened, pity_10, pity_50, pity_60_claimed, pity_70_claimed, pity_80_claimed)
      VALUES (?, 0, 0, 0, ?, 0, 0, 0, 0, 0, 0)
    `).run(userId, currentMonthKey);
    w = db.prepare("SELECT * FROM user_chest_wallet WHERE user_id = ?").get(userId);
  } else if (w.month_key !== currentMonthKey) {
    db.prepare(`
      UPDATE user_chest_wallet
      SET month_key = ?, month_opened = 0, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).run(currentMonthKey, userId);
    w = db.prepare("SELECT * FROM user_chest_wallet WHERE user_id = ?").get(userId);
  }
  return w;
}

function getUserItemCount(db, userId, itemKey) {
  if (!userId || !itemKey) return 0;
  const row = db.prepare("SELECT coalesce(sum(quantity), 0) as total FROM user_inventory WHERE user_id = ? AND item_key = ? AND quantity > 0").get(userId, itemKey);
  return Number(row?.total || 0);
}

function getUserMushroomCount(db, userId) {
  return getUserItemCount(db, userId, "mythic_mushroom");
}

function isBannerRewardAlreadyOwned(db, userId, r, redeemedSet) {
  if (redeemedSet.has(r.rewardKey)) return true;
  if (!userId) return false;
  if (r.decorType && r.decorId) {
    const row = db.prepare("SELECT expires_at FROM user_limited_items WHERE user_id = ? AND item_type = ? AND item_id = ?").get(userId, r.decorType, r.decorId);
    if (row && (!row.expires_at || String(row.expires_at).startsWith("2099-"))) return true;
  } else if (r.bgKey) {
    const row = db.prepare("SELECT expires_at FROM user_study_backgrounds WHERE user_id = ? AND bg_key = ?").get(userId, r.bgKey);
    if (row && (!row.expires_at || String(row.expires_at).startsWith("2099-"))) return true;
  }
  return false;
}

function getExchangeBannerForUser(db, userId) {
  const banner = getActiveExchangeBanner();
  const redeemedRows = userId
    ? db.prepare("SELECT reward_key FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").all(userId, banner.bannerKey)
    : [];
  const redeemedSet = new Set(redeemedRows.map(r => r.reward_key));
  const tokenCount = getUserItemCount(db, userId, banner.tokenItemKey);
  return {
    ...banner,
    isVisible: Boolean(banner.isOpen),
    mushroomCount: tokenCount,
    tokenCount,
    rewards: banner.rewards.map(r => ({
      ...r,
      redeemed: isBannerRewardAlreadyOwned(db, userId, r, redeemedSet)
    }))
  };
}

function getGuaranteeStatus(db, userId, wallet = null) {
  const w = wallet || getOrCreateChestWallet(db, userId);
  const pity10 = Number(w.pity_10 || 0);
  const pity50 = Number(w.pity_50 || 0);
  return {
    monthKey: w.month_key || getVNDateParts().yearMonth,
    totalOpened: Number(w.total_opened || 0),
    pity10Count: pity10,
    rareIn10Remaining: Math.max(1, 10 - pity10),
    pity50Count: pity50,
    mythicPityLimit: 50,
    mythicIn50Remaining: Math.max(1, 50 - pity50),
    mushroomCount: getUserMushroomCount(db, userId)
  };
}

function getGachaTableForToken(mythicItemKey = "mythic_mushroom") {
  return GACHA_TABLE.concat(VOUCHERS.map(v=>({...v,level:1,qty:1,durationDays:14}))).map(e => (e.rarity === "mythic" ? { ...e, itemKey: mythicItemKey } : e));
}

function getRotatingChestStateForUser(db, userId, wallet = null) {
  const w = wallet || (userId ? getOrCreateChestWallet(db, userId) : {});
  const banner = getActiveRotatingChestBanner();
  const redeemedRows = userId
    ? db.prepare("SELECT reward_key FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").all(userId, banner.bannerKey)
    : [];
  const redeemedSet = new Set(redeemedRows.map(r => r.reward_key));
  const tokenCount = getUserItemCount(db, userId, banner.tokenItemKey);
  const rotPity10 = Number(w.rot_pity_10 || 0);
  const rotPity90 = Number(w.rot_pity_90 || 0);
  return {
    isVisible: Boolean(banner.isOpen),
    banner: {
      ...banner,
      tokenCount,
      mushroomCount: tokenCount,
      rewards: banner.rewards.map(r => ({
        ...r,
        redeemed: isBannerRewardAlreadyOwned(db, userId, r, redeemedSet)
      }))
    },
    guaranteeStatus: {
      totalOpened: Number(w.rot_total_opened || 0),
      pity10Count: rotPity10,
      rareIn10Remaining: Math.max(1, 10 - rotPity10),
      pity90Count: rotPity90,
      mythicPityLimit: ROTATING_CHEST_PITY_LIMIT,
      mythicRemaining: Math.max(1, ROTATING_CHEST_PITY_LIMIT - rotPity90),
      tokenCount
    },
    chestCatalog: getChestCatalogWithRates(banner.tokenItemKey)
  };
}

const ENERGY_MILESTONES = [
  { threshold: 15, type: "keys", qty: 1, label: "1 chìa khóa" },
  { threshold: 25, type: "blind_ticket", qty: 1, label: "1 Vé hộp thường" },
  { threshold: 50, type: "keys", qty: 2, label: "2 chìa khóa" },
  { threshold: 75, type: "limited_ticket", qty: 1, label: "1 Vé hộp độc bản" },
  { threshold: 100, type: "rp", qty: 50, label: "50 RP vàng" }
];
const ENERGY_KEY_MILESTONES = ENERGY_MILESTONES.map((m) => m.threshold);

// Called inside the daily task savepoint. Legacy key_awarded means all milestones were paid.
function awardEnergyKeys(db, row, energy) {
  if (row.key_awarded || energy < ENERGY_MILESTONES[0].threshold) return 0;
  const grant = db.prepare("INSERT OR IGNORE INTO daily_energy_keys(log_id, threshold) VALUES (?, ?)");
  const upsertPurchase = db.prepare(`
    INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
    ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
  `);
  let keysEarned = 0;
  let awardedCount = 0;
  for (const m of ENERGY_MILESTONES) {
    if (energy >= m.threshold && grant.run(row.id, m.threshold).changes > 0) {
      awardedCount += 1;
      if (m.type === "keys") {
        keysEarned += m.qty;
      } else if (m.type === "blind_ticket") {
        upsertPurchase.run(row.user_id, "blind_tickets_bonus", m.qty);
      } else if (m.type === "limited_ticket") {
        upsertPurchase.run(row.user_id, "blind_limited", m.qty);
      } else if (m.type === "rp" && progression.enabled) {
        progression.credit(db, row.user_id, `energy:${row.date_key}:${m.threshold}`, `Mốc ${m.threshold} năng lượng`, 0, m.qty);
      }
    }
  }
  if (keysEarned > 0) {
    getOrCreateChestWallet(db, row.user_id);
    db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+?, updated_at=CURRENT_TIMESTAMP WHERE user_id=?")
      .run(keysEarned, row.user_id);
  }
  return awardedCount;
}

function recordDailyTaskProgress(db, userId, actionKey, refId = null) {
  if(progression.enabled && !progression.handbookOpen(db,userId)) return {ok:false,addedEnergy:0,addedPoints:0};
  return progression.atomic(db, () => recordTask(db, userId, actionKey, refId));
}

function recordTask(db,userId,actionKey,refId) {
  if (!userId) return { ok: false };
  const cfg = DAILY_TASK_MAP.get(actionKey);
  if (!cfg) return { ok: false };

  const dateKey = getVNDateKey();
  const row = getOrCreateDailyLog(db, userId, dateKey);
  let tasks = {};
  try { tasks = JSON.parse(row.tasks_json || "{}"); } catch { tasks = {}; }

  const cur = tasks[actionKey] || { energyEarned: 0, pointsEarned: 0, count: 0 };
  const previous = cur.count || (cur.energyEarned ? 1 : 0);
  const timed = timedTasks.has(actionKey);
  const target = timed ? Math.max(1, Number(refId) || 1) : previous + 1;
  const complete = {ok:true, alreadyCompleted:true, addedEnergy:0, addedPoints:0, totalEnergy:row.total_energy, keyAwardedNow:false};
  if ((onceDaily.has(actionKey) && previous) || target <= previous || !Number.isSafeInteger(target)) return complete;
  const prefix = "daily:" + dateKey + ":" + actionKey;
  let addedPoints = 0;
  for (let n = previous + 1; n <= target; n++) {
    const source = timed ? prefix + (n === 1 ? "" : ":" + n)
      : onceDaily.has(actionKey) ? prefix : prefix + ":ref:" + (refId || 0);
    const amount = cfg.contribEventType ? 0 : Math.min(cfg.points, Math.max(0, progression.cap - progression.todayAP(db,userId)));
    if (!progression.daily(db,userId,actionKey,cfg.label,source,amount)) return complete;
    if (!cfg.contribEventType) {
      if (amount) addedPoints += grantActivityPointsWithDouble(db,userId,"handbook_"+actionKey,amount,"handbook",refId || 0,cfg.label);
    }
    cur.count = n;
  }
  const addedEnergy = previous ? 0 : cfg.energy;
  cur.energyEarned = (cur.energyEarned || 0) + addedEnergy;
  cur.pointsEarned = (cur.pointsEarned || 0) + addedPoints;
  tasks[actionKey] = cur;

  const newTotalEnergy = (row.total_energy || 0) + addedEnergy;
  const keysAwardedNow = awardEnergyKeys(db, row, newTotalEnergy);
  const newKeyAwardedFlag = Number(row.key_awarded || newTotalEnergy >= 100);

  db.prepare(`
    UPDATE daily_energy_logs
    SET total_energy = ?, tasks_json = ?, key_awarded = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(newTotalEnergy, JSON.stringify(tasks), newKeyAwardedFlag, row.id);

  try {
    if (addedEnergy > 0) recordSpecialQuestProgress(db, userId, "energy", addedEnergy, `${dateKey}:${actionKey}`);
    for (let n=previous+1; n<=target; n++) recordSpecialQuestProgress(db,userId,"task_done",1,`${dateKey}:${actionKey}` + (n===1 ? "" : ":"+n));
    if (actionKey === "light_streak" && addedEnergy > 0) recordSpecialQuestProgress(db, userId, "streak", 1, `streak:${dateKey}`);
  } catch (_) { }

  if (actionKey === "light_streak" || actionKey === "create_post" || actionKey === "reply_post" || actionKey === "study_25m") {
    db.prepare("INSERT OR IGNORE INTO activity_days (user_id, activity_date) VALUES (?, ?)").run(userId, dateKey);
  }

  return {
    ok: true,
    actionKey,
    label: cfg.label,
    addedEnergy,
    addedPoints,
    totalEnergy: newTotalEnergy,
    keyAwardedNow: keysAwardedNow > 0,
    keysAwardedNow
  };
}

function getStreakRestoreGap(db, userId, todayKey = getVNDateKey()) {
  const recent = db.prepare(`
    SELECT activity_date AS date_key FROM activity_days
    WHERE user_id = ? AND activity_date BETWEEN date(?, '-3 days') AND date(?, '-1 day')
    UNION
    SELECT restored_date AS date_key FROM streak_restores
    WHERE user_id = ? AND restored_date BETWEEN date(?, '-3 days') AND date(?, '-1 day')
  `).all(userId, todayKey, todayKey, userId, todayKey, todayKey);
  const countedDays = new Set(recent.map((row) => row.date_key));
  const date = new Date(`${todayKey}T00:00:00Z`);
  const missingDays = [];
  for (let offset = 1; offset <= 3; offset++) {
    date.setUTCDate(date.getUTCDate() - 1);
    const dateKey = date.toISOString().slice(0, 10);
    if (countedDays.has(dateKey)) return { missingDays, hasPriorStreak: true };
    if (offset <= 2) missingDays.push(dateKey);
  }
  return { missingDays, hasPriorStreak: false };
}

function getMonthlyEnergyCalendar(db, userId, dateObj = new Date()) {
  const { year, month, day: todayDay, dateKey: todayKey } = getVNDateParts(dateObj);
  const daysInMonth = getDaysInMonth(year, month);
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;

  const rows = db.prepare(`
    SELECT date_key, total_energy
    FROM daily_energy_logs
    WHERE user_id = ? AND date_key LIKE ?
  `).all(userId, `${prefix}%`);

  const energyByDate = new Map();
  for (const r of rows) {
    energyByDate.set(r.date_key, Number(r.total_energy || 0));
  }
  const fromDate = `${prefix}01`;
  const activeDays = new Set(db.prepare(`
    SELECT activity_date FROM activity_days WHERE user_id = ? AND activity_date BETWEEN ? AND ?
  `).all(userId, fromDate, todayKey).map((row) => row.activity_date));
  const protectedDays = new Set(db.prepare(`
    SELECT restored_date FROM streak_restores WHERE user_id = ? AND restored_date BETWEEN ? AND ?
  `).all(userId, fromDate, todayKey).map((row) => row.restored_date));

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dk = `${prefix}${String(d).padStart(2, "0")}`;
    const energy = energyByDate.get(dk) || 0;
    let level = 0;
    if (energy >= 150) level = 4;
    else if (energy >= 100) level = 3;
    else if (energy >= 50) level = 2;
    else if (energy > 0) level = 1;

    days.push({
      day: d,
      dateKey: dk,
      energy,
      level,
      streakLit: activeDays.has(dk),
      streakProtected: !activeDays.has(dk) && protectedDays.has(dk),
      isToday: d === todayDay
    });
  }

  return { year, month, daysInMonth, monthLabel: `Tháng ${month}/${year}`, days };
}

function addInventoryStackItem(db, userId, itemKey, level, qty, extra = {}) {
  const meta = ITEM_METADATA[itemKey] || { name: itemKey, category: "khac", rarity: "common" };
  if (meta.discount) extra = {...extra,durationDays:14};
  const expiresAt = extra.durationDays
    ? new Date(Date.now() + extra.durationDays * 24 * 60 * 60 * 1000).toISOString()
    : (extra.expiresAt || null);

  if (!expiresAt && meta.category !== "the_diem" && meta.category !== "trang_tri") {
    const existing = db.prepare(`
      SELECT id, quantity FROM user_inventory
      WHERE user_id = ? AND item_key = ? AND level = ? AND expires_at IS NULL
      LIMIT 1
    `).get(userId, itemKey, level || 1);
    if (existing) {
      db.prepare("UPDATE user_inventory SET quantity = quantity + ? WHERE id = ?").run(qty, existing.id);
      return existing.id;
    }
  }

  const info = db.prepare(`
    INSERT INTO user_inventory (user_id, item_key, category, rarity, level, quantity, remaining_bonus, expires_at, activated_at, meta_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    itemKey,
    meta.category,
    extra.rarity || meta.rarity || "common",
    level || 1,
    qty || 1,
    extra.bonusCap || 0,
    expiresAt,
    extra.activatedAt || null,
    JSON.stringify(extra.meta || {})
  );
  return info.lastInsertRowid;
}

function rollWeightedReward(options = {}) {
  const { minRarity = null, excludedKeys = new Set(), exactItemKey = null, suppressEarlyEpic = false, mythicItemKey = "mythic_mushroom" } = typeof options === "boolean"
    ? { minRarity: options ? "epic" : null }
    : options;

  const sourceTable = getGachaTableForToken(mythicItemKey);

  if (exactItemKey) {
    const exact = sourceTable.find(e => e.itemKey === exactItemKey);
    if (exact) return exact;
  }

  const rarityRank = { common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  const minRank = minRarity ? (rarityRank[minRarity] || 1) : 1;

  let pool = sourceTable.filter(e => {
    if (excludedKeys && excludedKeys.has(e.itemKey)) return false;
    return (rarityRank[e.rarity] || 1) >= minRank;
  });
  if (!pool.length) {
    pool = sourceTable.filter(e => !(excludedKeys && excludedKeys.has(e.itemKey)));
  }

  const weightedPool = pool.map(e => {
    let w = Number(e.weight) || 1;
    if (suppressEarlyEpic && minRank < 3) {
      if (e.rarity === "mythic") {
        w = Math.max(0.05, w * 0.04);
      } else if (e.rarity === "epic" || e.rarity === "legendary") {
        w = Math.max(0.2, w * 0.08);
      }
    }
    return { entry: e, w };
  });

  const totalWeight = weightedPool.reduce((sum, x) => sum + x.w, 0);
  let r = Math.random() * totalWeight;
  for (const x of weightedPool) {
    r -= x.w;
    if (r <= 0) return x.entry;
  }
  return weightedPool[0].entry;
}

function formatRolledDisplayName(entry, extraMeta = {}) {
  const base = ITEM_METADATA[entry.itemKey]?.name || entry.itemKey;
  if (entry.itemKey === "arena_hourglass") return `${base} (${entry.freezeSeconds}s)`;
  if (entry.itemKey === "arena_eye") return `${base} Cấp ${entry.level === 1 ? "I" : entry.level === 2 ? "II" : "III"} (${entry.charges} lượt)`;
  if (entry.itemKey === "arena_cloak") return `${base} Cấp ${entry.level === 1 ? "I" : entry.level === 2 ? "II" : "III"} (${entry.fixLimit} câu)`;
  if (entry.itemKey === "shield_normal") return `${base} (7 ngày)`;
  if (entry.itemKey === "shield_sparkle") return `${base} (14 ngày)`;
  if (entry.itemKey === "shield_radiant") return `${base} (30 ngày)`;
  if (entry.itemKey === "shield_milestone") return `${base} (Vĩnh viễn)`;
  if (entry.itemKey === "trial_decor") return `${extraMeta.decorName || base} (${entry.permanent ? "vĩnh viễn" : entry.durationDays+" ngày"})`;
  if (entry.itemKey === "study_bg") return `Nền tự học: ${extraMeta.bgName || base}`;
  if (entry.itemKey.startsWith("pts_") || entry.itemKey.startsWith("mythic_")) return base;
  return entry.qty > 1 ? `${base} x${entry.qty}` : base;
}

function processChestRollForUser(db, userId, entry, userRow, ctxOpts = {}) {
  const nowIso = new Date().toISOString();
  const isPrivileged = userRow && (userRow.role === "admin" || userRow.role === "ta");

  if (entry.itemKey.startsWith("pts_")) {
    if (progression.enabled) {
      const rp = entry.qty*progression.rate;
      progression.credit(db,userId,ctxOpts.source,"Rương may mắn",0,rp);
      return {itemKey:entry.itemKey,name:formatRolledDisplayName(entry),rarity:entry.rarity,category:"diem",quantity:rp,awardedRP:rp,isConverted:false,autoActivated:true};
    }
    const awarded = grantActivityPointsWithDouble(db, userId, "gacha_points", entry.qty, "chest", 0, `Điểm hoạt động nhận từ Rương may mắn (+${entry.qty}đ)`);
    return {
      itemKey: entry.itemKey,
      name: formatRolledDisplayName(entry),
      rarity: entry.rarity,
      category: "diem",
      quantity: entry.qty,
      awardedPoints: awarded,
      isConverted: false,
      convertedPoints: 0,
      autoActivated: true
    };
  }

  if (entry.itemKey.startsWith("shield_")) {
    const cap = Math.max(3, Number(ctxOpts.maxShields) || 3);
    const totalAfter = grantShieldWithCapacity(
      db,
      userId,
      entry.itemKey,
      entry.level,
      entry.durationDays,
      entry.rarity,
      cap,
      1,
      "Nhận khiên từ rương"
    );
    return {
      itemKey: entry.itemKey,
      name: formatRolledDisplayName(entry),
      rarity: entry.rarity,
      category: "khien",
      quantity: 1,
      durationDays: entry.durationDays,
      totalShieldsAfter: totalAfter,
      maxShields: cap,
      isConverted: false,
      convertedPoints: 0,
      autoActivated: true
    };
  }

  if (entry.itemKey === "trial_decor") {
    const pick = DECOR_TRIAL_POOL[Math.floor(Math.random() * DECOR_TRIAL_POOL.length)];
    const permOwned = isPrivileged || Boolean(
      db.prepare("SELECT 1 FROM user_limited_items WHERE user_id = ? AND item_type = ? AND item_id = ? AND (expires_at IS NULL OR expires_at LIKE '2099-%')").get(userId, pick.decorType, pick.itemId)
    );

    if (permOwned) {
      const convPts = entry.convertPts || 3;
      const convRp = convPts * progression.rate;
      progression.credit(db, userId, ctxOpts.source, "Vật phẩm trùng", 0, convRp);
      return {
        itemKey: entry.itemKey,
        name: formatRolledDisplayName(entry, { decorName: pick.name }),
        rarity: entry.rarity,
        category: "trang_tri",
        quantity: 1,
        isConverted: true,
        convertedPoints: 0,
        convertedRP: convRp,
        autoActivated: false
      };
    }

    const meta = { decorType: pick.decorType, itemId: pick.itemId, decorName: pick.name,
      durationDays: entry.durationDays || 0, permanent: !!entry.permanent };
    addInventoryStackItem(db,userId,"trial_decor",entry.level,1,{rarity: entry.rarity,meta});
    return {
      itemKey: entry.itemKey, name: formatRolledDisplayName(entry, meta), rarity: entry.rarity,
      category: "trang_tri", quantity: 1, durationDays: meta.durationDays, permanent: meta.permanent,
      decorType: pick.decorType, decorId: pick.itemId, isConverted: false, autoActivated: false
    };
  }

  if (entry.itemKey === "study_bg") {
    const eligibleBgs = STUDY_WALLPAPER_CATALOG.filter((b) => !b.isExchangeEvent && !b.isSeasonReward);
    const bgPick = eligibleBgs.length ? eligibleBgs[Math.floor(Math.random() * eligibleBgs.length)] : null;
    if (!bgPick) {
      const convPts = 2;
      const convRp = convPts * progression.rate;
      progression.credit(db, userId, ctxOpts.source, "Vật phẩm trùng", 0, convRp);
      return {
        itemKey: entry.itemKey,
        name: "Ảnh nền Phòng tự học",
        rarity: entry.rarity,
        category: "trang_tri",
        quantity: 1,
        isConverted: true,
        convertedPoints: 0,
        convertedRP: convRp,
        autoActivated: false
      };
    }
    const ownedInBg = db.prepare("SELECT 1 FROM user_study_backgrounds WHERE user_id = ? AND bg_key = ?").get(userId, bgPick.key);
    const ownedInBag = db.prepare("SELECT meta_json FROM user_inventory WHERE user_id = ? AND item_key IN ('study_bg', 'mythic_study_bg') AND quantity > 0 AND activated_at IS NULL").all(userId)
      .some((r) => { try { return JSON.parse(r.meta_json || "{}").bgKey === bgPick.key; } catch { return false; } });
    if (ownedInBg || ownedInBag) {
      const convPts = 2;
      const convRp = convPts * progression.rate;
      progression.credit(db, userId, ctxOpts.source, "Vật phẩm trùng", 0, convRp);
      return {
        itemKey: entry.itemKey,
        name: formatRolledDisplayName(entry, { bgName: bgPick.name }),
        rarity: entry.rarity,
        category: "trang_tri",
        quantity: 1,
        isConverted: true,
        convertedPoints: 0,
        convertedRP: convRp,
        autoActivated: false
      };
    }

    addInventoryStackItem(db, userId, "study_bg", 1, 1, {
      rarity: entry.rarity,
      meta: { bgKey: bgPick.key, bgName: bgPick.name, imageUrl: bgPick.imageUrl, cssBg: bgPick.cssBg }
    });
    return {
      itemKey: entry.itemKey,
      name: formatRolledDisplayName(entry, { bgName: bgPick.name }),
      rarity: entry.rarity,
      category: "trang_tri",
      quantity: 1,
      bgKey: bgPick.key,
      bgName: bgPick.name,
      isConverted: false,
      convertedPoints: 0,
      autoActivated: false
    };
  }

  if (entry.itemKey === "shelf_plant" || entry.itemKey === "shelf_bookmark") {
    const targetCat = entry.itemKey === "shelf_plant" ? "plant" : "bookmark";
    const pool = shelfOffers.filter((o) => o.category === targetCat);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) {
      db.prepare(`
        INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, 1)
        ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + 1
      `).run(userId, pick.key);
      return {
        itemKey: entry.itemKey,
        sku: pick.key,
        name: pick.name || ITEM_METADATA[entry.itemKey]?.name || (targetCat === "plant" ? "Chậu cây" : "Bookmark"),
        rarity: pick.rarity || "rare",
        category: "ke_sach",
        quantity: 1,
        isConverted: false,
        convertedPoints: 0,
        autoActivated: true
      };
    }
  }

  if (entry.itemKey === "blind_ticket" || entry.itemKey === "limited_ticket") {
    const isLimited = entry.itemKey === "limited_ticket";
    const sku = isLimited ? "blind_limited" : "blind_tickets_bonus";
    db.prepare(`
      INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, 1)
      ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + 1
    `).run(userId, sku);
    return {
      itemKey: entry.itemKey,
      name: ITEM_METADATA[entry.itemKey].name,
      rarity: isLimited ? "epic" : "rare",
      category: "tien_ich",
      quantity: 1,
      isConverted: false,
      convertedPoints: 0,
      autoActivated: false
    };
  }

  if (entry.itemKey === "ngoc_luu_thuy" || entry.itemKey === "mythic_mushroom") {
    const key = entry.itemKey;
    addInventoryStackItem(db, userId, key, 1, 1, {
      rarity: "mythic",
      meta: key === "mythic_mushroom" ? { pixelArt: true } : { waterOrb: true }
    });
    return {
      itemKey: key,
      name: ITEM_METADATA[key].name,
      rarity: "mythic",
      category: "cuc_pham",
      quantity: 1,
      isConverted: false,
      convertedPoints: 0,
      autoActivated: false
    };
  }

  const extraMeta = {};
  if (entry.freezeSeconds) extraMeta.freezeSeconds = entry.freezeSeconds;
  if (entry.charges) extraMeta.charges = entry.charges;
  if (entry.fixLimit) extraMeta.fixLimit = entry.fixLimit;
  if (entry.bonusCap) extraMeta.bonusCap = entry.bonusCap;

  addInventoryStackItem(db, userId, entry.itemKey, entry.level, entry.qty, {
    rarity: entry.rarity,
    bonusCap: entry.bonusCap || 0,
    meta: extraMeta
  });

  return {
    itemKey: entry.itemKey,
    name: formatRolledDisplayName(entry),
    rarity: entry.rarity,
    category: ITEM_METADATA[entry.itemKey]?.category || "dau_truong",
    level: entry.level,
    quantity: entry.qty,
    isConverted: false,
    convertedPoints: 0,
    autoActivated: false,
    ...extraMeta
  };
}

function getFormattedUserInventory(db, userId) {
  purgeExpiredInventory(db, userId);
  const rows = db.prepare(`
    SELECT * FROM user_inventory
    WHERE user_id = ? AND quantity > 0
    ORDER BY
      CASE rarity
        WHEN 'mythic' THEN 1
        WHEN 'legendary' THEN 2
        WHEN 'epic' THEN 3
        WHEN 'rare' THEN 4
        ELSE 5
      END,
      level DESC,
      id DESC
  `).all(userId);

  const nowMs = Date.now();
  const rarityRank = { mythic: 5, legendary: 4, epic: 3, rare: 2, common: 1 };
  const mapped = rows.map(r => {
    let meta = {};
    try { meta = JSON.parse(r.meta_json || "{}"); } catch { meta = {}; }
    const base = ITEM_METADATA[r.item_key] || { name: r.item_key, desc: "", whereUsed: "" };
    let displayName = base.name;
    let levelRoman = r.level === 3 ? "III" : (r.level === 2 ? "II" : "I");

    if (r.item_key === "arena_hourglass") {
      displayName = `${base.name} (${meta.freezeSeconds || r.level * 5}s)`;
    } else if (r.item_key === "arena_eye") {
      displayName = `${base.name} Cấp ${levelRoman}`;
    } else if (r.item_key === "arena_cloak") {
      displayName = `${base.name} Cấp ${levelRoman}`;
    } else if (["shelf_claim","pet_claim"].includes(r.item_key)) {
      displayName = meta.name || base.name;
    } else if (r.item_key === "trial_decor") {
      displayName = (meta.decorName || base.name) + (meta.permanent ? " · Vĩnh viễn" : " · " + meta.durationDays + " ngày");
    } else if (r.item_key === "shop_decor") {
      const kindLabel = meta.category === "wallpaper" ? "Hình nền Phòng học" : meta.kind === "ring" ? "Viền avatar" : "Ảnh bìa thẻ tên";
      displayName = `${kindLabel}: ${meta.name || base.name}`;
    } else if (r.item_key === "study_bg" || r.item_key === "mythic_study_bg") {
      displayName = meta.bgName || base.name;
    } else if (r.item_key === "mythic_cover" || r.item_key === "mythic_frame") {
      displayName = meta.decorName || base.name;
    }

    const remainingMs = r.expires_at ? Math.max(0, new Date(r.expires_at).getTime() - nowMs) : null;
    return {
      id: r.id,
      itemKey: r.item_key,
      ...(base.discount ? {discount:base.discount,minimum:base.minimum} : {}),
      name: displayName,
      category: r.category,
      rarity: r.rarity,
      level: r.level,
      quantity: r.quantity,
      remainingBonus: r.remaining_bonus || 0,
      expiresAt: r.expires_at,
      remainingSeconds: remainingMs !== null ? Math.ceil(remainingMs / 1000) : null,
      activated: Boolean(r.activated_at),
      desc: base.desc,
      whereUsed: base.whereUsed,
      meta
    };
  });

  const groupedMap = new Map();
  for (const item of mapped) {
    const subKey = progression.enabled && item.category==="the_diem" ? item.itemKey+"-"+item.activated : item.itemKey === "study_bg"
      ? `study_bg::${item.meta?.bgKey || item.name}`
      : item.itemKey === "pet_claim" ? "pet:"+item.meta.pet
      : item.itemKey === "shelf_claim" ? "shelf:"+item.meta.offerKey
      : item.itemKey === "shop_decor"
        ? `shop_decor::${item.meta?.offerKey || item.name}`
        : item.itemKey === "trial_decor"
        ? `trial_decor::${item.meta?.decorType || ""}::${item.meta?.itemId || item.name}::${item.level}::${item.activated}`
        : `${item.itemKey}::${item.level}`;

    if (!groupedMap.has(subKey)) {
      groupedMap.set(subKey, {
        ...item,
        batches: [item],
        activatedCount: item.activated ? item.quantity : 0,
        unactivatedCount: item.activated ? 0 : item.quantity
      });
    } else {
      const grp = groupedMap.get(subKey);
      grp.quantity += item.quantity;
      grp.batches.push(item);
      if (item.discount && item.expiresAt < grp.expiresAt) {
        grp.expiresAt=item.expiresAt;
        grp.remainingSeconds=item.remainingSeconds;
      }
      if (item.activated) grp.activatedCount += item.quantity;
      else grp.unactivatedCount += item.quantity;
      if ((rarityRank[item.rarity] || 1) > (rarityRank[grp.rarity] || 1)) {
        grp.rarity = item.rarity;
      }
      if (!grp.activated && item.activated) {
        grp.activated = true;
      }
      if (item.remainingBonus > grp.remainingBonus) {
        grp.remainingBonus = item.remainingBonus;
      }
    }
  }

  return Array.from(groupedMap.values()).sort((a, b) => {
    const rDiff = (rarityRank[b.rarity] || 1) - (rarityRank[a.rarity] || 1);
    if (rDiff !== 0) return rDiff;
    return (b.level || 1) - (a.level || 1);
  });
}

function awardArenaPhasePoints(db, competitionId, phase) {
  const comp = db.prepare("SELECT * FROM weekly_competitions WHERE id = ?").get(competitionId);
  if (!comp) return { awarded: 0 };

  const phasePtsMap = {
    1: [5, 4, 3, 2, 1],
    2: [6, 5, 4, 3, 2],
    3: [9, 7, 5, 3, 2]
  };
  const tierPts = phasePtsMap[phase] || phasePtsMap[1];

  const rows = db.prepare(`
    SELECT r.user_id as userId, r.best_score as score, u.role as role, u.student_id as studentId, u.class_name as className,
           coalesce(s.time_points, 0) as timePts, r.updated_at as updatedAt
    FROM competition_phase_results r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN competition_sessions s ON s.id = r.best_session_id
    WHERE r.competition_id = ? AND r.phase = ? AND r.best_score > 0
      AND u.role NOT IN ('admin', 'ta', 'lecturer')
    ORDER BY r.best_score DESC, timePts DESC, updatedAt ASC, r.user_id ASC
  `).all(competitionId, phase);

  const classes = ["06", "07", "TD"];
  let awarded = 0;

  for (const cls of classes) {
    const classRows = rows.filter(p => {
      if (p.role === "member") return cls === "TD";
      const sId = String(p.studentId || "").trim();
      if (cls === "06") return CLASS_06_STUDENT_IDS.has(sId);
      if (cls === "07") return CLASS_07_STUDENT_IDS.has(sId);
      return !CLASS_06_STUDENT_IDS.has(sId) && !CLASS_07_STUDENT_IDS.has(sId);
    });

    for (let i = 0; i < classRows.length; i++) {
      const p = classRows[i];
      const rank = i + 1;
      const existing = db.prepare("SELECT 1 FROM competition_phase_rewards WHERE competition_id = ? AND phase = ? AND user_id = ?").get(competitionId, phase, p.userId);
      if (existing) continue;

      let pts = tierPts[4];
      if (rank === 1) pts = tierPts[0];
      else if (rank === 2) pts = tierPts[1];
      else if (rank === 3) pts = tierPts[2];
      else if (rank <= 10) pts = tierPts[3];
      const rpAward = pts * progression.rate;

      db.prepare(`
        INSERT OR IGNORE INTO competition_phase_rewards (competition_id, phase, user_id, class_code, rank, points_awarded)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(competitionId, phase, p.userId, cls, rank, rpAward);

      progression.credit(
        db,
        p.userId,
        `arena_phase:${competitionId}:${phase}`,
        `Thưởng Hạng ${rank} Chặng ${phase} Đấu trường (${comp.week_key})`,
        0,
        rpAward
      );
      awarded++;
    }
  }
  return { awarded };
}

function getChestCatalogWithRates(mythicItemKey = "mythic_mushroom") {
  const table = getGachaTableForToken(mythicItemKey);
  const totalWeight = table.reduce((sum, entry) => sum + (Number(entry.weight) || 0), 0) || 1;
  return table.map((entry) => {
    const meta = ITEM_METADATA[entry.itemKey] || {};
    const pct = Number(((entry.weight / totalWeight) * 100).toFixed(2));
    let detailLabel = meta.name || entry.itemKey;
    if (entry.itemKey === "arena_hourglass" && entry.freezeSeconds) detailLabel += ` (${entry.freezeSeconds}s)`;
    else if (entry.itemKey === "arena_eye" && entry.charges) detailLabel += ` (${entry.charges} lần)`;
    else if (entry.itemKey === "arena_cloak" && entry.fixLimit) detailLabel += ` (${entry.fixLimit} câu)`;
    else if (entry.itemKey === "trial_decor" && entry.permanent) detailLabel += " (vĩnh viễn)";
    else if (entry.itemKey === "trial_decor" && entry.durationDays) detailLabel += ` (${entry.durationDays} ngày)`;
    else if (entry.itemKey.startsWith("shield_") && entry.durationDays) detailLabel += ` (${entry.durationDays} ngày)`;
    else if (entry.qty > 1 && !entry.itemKey.startsWith("pts_")) detailLabel += ` (x${entry.qty})`;

    return {
      itemKey: entry.itemKey,
      name: detailLabel,
      rarity: entry.rarity || meta.rarity || "common",
      level: entry.level || 1,
      qty: entry.qty || 1,
      ratePercent: pct,
      desc: meta.desc || "",
      whereUsed: meta.whereUsed || ""
    };
  });
}

// Mây has a separate ticket ledger. No keys, RP, or chest pity are involved.
const PET_TIERS = ["common","rare","epic","legendary","mythic"];
const PET_ODDS = [48,30,15,6,1];
const PET_NAMES = ["Bánh mật","Ca cao","Mây bạc","Bạc hà","Biển biếc","Đào hồng","Oải hương","Ngọc bích","Chàm đêm","Hồng ngọc","Nắng mật","Dạ tinh","Cầu vồng","Cực quang","Tinh vân"];
const PET_SERIES = ["Mây thơ ngây","Cà Rốt nhanh nhảu","Quýt lém lỉnh","Mùi may mắn"];
const PET_VARIANTS = [
  PET_NAMES,
  ["Bông gạo","Bánh quế","Sương mai","Cỏ non","Suối xanh","Kẹo đào","Họa sĩ vườn hồng","Đầu bếp tí hon","Thủy thủ nhí","Công tước trà chiều","Tiểu thư hoa lê","Hoàng tử trăng non","Sứ giả bình minh","Vũ khúc ngân hà","Đôi cánh sao băng"],
  ["Mứt cam","Hạt dẻ","Kem sữa","Nắng thu","Quế ngọt","Hồng giòn","Thám tử lá phong","Ảo thuật gia","Nhạc trưởng nhí","Bá tước nhung đỏ","Nữ hoàng rừng sâu","Vương tử tuyết","Hồ ly mộng mơ","Ngọn lửa cầu vồng","Vệ thần tinh tú"],
  ["Lộc non","Mai vàng","Bánh tét","Cành đào","Khai bút","Hái lộc","Gấm xuân","Hội hoa","Du xuân","Phúc tinh","Đón giao thừa","Vua phố hội","Thiên lộc","Kim ngọc","Vạn sự như ý"]
];
const PETS = PET_VARIANTS.flatMap((names,series)=>names.map((variant,i)=>({
  id:series*15+i,series,variant,name:PET_SERIES[series]+" · "+variant,rarity:PET_TIERS[Math.floor(i/3)]
})));
function petSeason(day){
  const cycleMs=40*86400000;
  const epoch=Date.parse("2027-01-07");
  const dayMs=Date.parse(day);
  const start=dayMs<epoch
    ? epoch
    : epoch+Math.floor((dayMs-epoch)/cycleMs)*cycleMs;
  const date=ms=>new Date(ms).toISOString().slice(0,10);
  const isOpen=ROTATING_CHEST_FORCE_OPEN_LOCAL ? true : (dayMs>=epoch);
  return {start:date(start),reset:date(start+cycleMs),isOpen,isVisible:isOpen};
}


const FREE_SHELF_LEVELS = [16, 28, 45, 65]; // +1 starting shelf = 5 free shelves total
const EXTRA_SHELF_PRICE = 500;
const KEY_RP_PRICE = 50;
const BLIND_TICKET_RP_PRICE = 120;
const FREE_CLOCK_LEVELS = {
  dial: 1,
  minimal: 14,
  flip: 23,
  kitchen: 32,
  digital: 38,
  hourglass: 48
};

const studioSets = [
  { key: "studio_fern", name: "Cúc ven rừng" },
  { key: "studio_moon", name: "Trăng bên hồ" },
  { key: "studio_latte", name: "Cà phê sáng" }
];
const shelfOffers = [
  ...Object.entries({
    library: "Thư viện cổ Oxford", cafe: "Góc Cafe ấm áp", mountain: "Sương mù trên núi",
    sunset: "Hoàng hôn giảng đường", lofi: "Góc học Lo-fi Chill", zen: "Không gian Thiền (Zen)", space: "Vũ trụ & Ngàn sao"
  }).map(([theme,name]) => ({key:"wallpaper_"+theme,theme,name,category:"wallpaper",rarity:"common",price:499})),
  ...studioSets.flatMap(set => ["ring","cover"].map(kind => ({
    key: set.key + "_" + kind, theme: set.key, name: set.name, kind,
    category: "studio", rarity: "common", price: kind === "ring" ? 450 : 699
  }))),
  // Starter free items (always owned qty >= 1)
  { key: "oak-brass", category: "wood", rarity: "rare", price: 0, starter: true },
  { key: "none", category: "trim", rarity: "rare", price: 0, starter: true },
  { key: "noel_2026_globe", category: "decor", rarity: "mythic", price: 0, starter: true },
  { key: "vintage_globe", category: "decor", rarity: "common", price: 0, starter: true },

  // Economy basis: ~45 RP/day free (+50/week chest ≈ 52 RP/day ≈ 1,560 RP/month)
  //                ~100 RP/day member (+50/week chest ≈ 107 RP/day ≈ 3,210 RP/month)

  // Plants (Cây cối) — Thông thường: ~2.7d | Đặc biệt: ~4–6d
  { key: "potted_succulent", category: "plant", rarity: "common", price: 140 },
  { key: "dried_flowers", category: "plant", rarity: "rare", price: 220 },
  { key: "potted_palm", category: "plant", rarity: "rare", price: 320 },
  { key: "flower_camellia", category: "plant", rarity: "rare", price: 320 },
  { key: "flower_narcissus", category: "plant", rarity: "rare", price: 220 },
  { key: "flower_african", category: "plant", rarity: "common", price: 180 },
  { key: "flower_callared", category: "plant", rarity: "rare", price: 260 },
  { key: "flower_bell", category: "plant", rarity: "rare", price: 240 },
  { key: "flower_callagold", category: "plant", rarity: "rare", price: 260 },
  { key: "flower_dandelion", category: "plant", rarity: "common", price: 140 },
  { key: "flower_callapurple", category: "plant", rarity: "rare", price: 260 },
  { key: "flower_hyacinth", category: "plant", rarity: "rare", price: 320 },
  { key: "flower_pompink", category: "plant", rarity: "rare", price: 240 },
  { key: "flower_pomgold", category: "plant", rarity: "rare", price: 240 },
  { key: "flower_pomwhite", category: "plant", rarity: "rare", price: 240 },
  { key: "flower_anthurium", category: "plant", rarity: "rare", price: 240 },
  { key: "flower_jasmine", category: "plant", rarity: "rare", price: 320 },
  { key: "flower_astilbe", category: "plant", rarity: "rare", price: 280 },
  { key: "flower_balloon", category: "plant", rarity: "rare", price: 220 },
  { key: "flower_daisy", category: "plant", rarity: "common", price: 160 },
  { key: "flower_blue", category: "plant", rarity: "common", price: 180 },
  { key: "flower_holly", category: "plant", rarity: "rare", price: 320 },
  { key: "flower_hibiscus", category: "plant", rarity: "rare", price: 280 },
  { key: "flower_petunia", category: "plant", rarity: "rare", price: 200 },
  { key: "flower_petunialemon", category: "plant", rarity: "rare", price: 200 },
  { key: "flower_anthuriumwhite", category: "plant", rarity: "rare", price: 240 },
  { key: "flower_clematis", category: "plant", rarity: "rare", price: 260 },
  { key: "flower_lily", category: "plant", rarity: "rare", price: 280 },
  { key: "flower_guzmania", category: "plant", rarity: "rare", price: 260 },
  { key: "flower_hollyhock", category: "plant", rarity: "rare", price: 240 },

  // Lamps & Candles (Đèn & Nến) — Đặc biệt: ~4.6d | Hiếm: ~15d
  { key: "ghost_candle", category: "lamp", rarity: "rare", price: 240 },
  { key: "brass_lamp", category: "lamp", rarity: "epic", price: 780 },

  // Decor & Collectibles (Đồ bày) — Thông thường: ~2–2.5d | Đặc biệt: ~5d | Hiếm: ~14–16d | Cao cấp: ~29–32d
  { key: "tea_mug", category: "decor", rarity: "common", price: 100 },
  { key: "iced_coffee", category: "decor", rarity: "common", price: 130 },
  { key: "hourglass", category: "decor", rarity: "rare", price: 260 },
  { key: "vintage_phone", category: "decor", rarity: "epic", price: 720 },
  { key: "weather_clock", category: "decor", rarity: "epic", price: 850 },
  { key: "vintage_typewriter", category: "decor", rarity: "legendary", price: 1500 },
  { key: "book_tree", category: "decor", rarity: "legendary", price: 1650 },

  // Pets (Thú cưng) — Hiếm: ~18d | Cao cấp: ~35–40d
  { key: "plush_bunny", category: "pet", rarity: "epic", price: 950 },
  { key: "sleeping_cat", category: "pet", rarity: "legendary", price: 1800 },
  { key: "scholar_owl", category: "pet", rarity: "legendary", price: 2100 },

  // Woods (Khung gỗ) — always above regular decor & lamps: ~17–46d
  { key: "light-pine", category: "wood", rarity: "rare", price: 900 },
  { key: "white-birch", category: "wood", rarity: "rare", price: 1200 },
  { key: "walnut", category: "wood", rarity: "rare", price: 1550 },
  { key: "warm-cedar", category: "wood", rarity: "rare", price: 1900 },
  { key: "mahogany-rose", category: "wood", rarity: "rare", price: 2400 },

  // Trims (Dải trang trí kệ) — ~7–15d
  { key: "lace-trim", category: "trim", rarity: "rare", price: 380 },
  { key: "bunting-flags", category: "trim", rarity: "rare", price: 420 },
  { key: "fairy-lights", category: "trim", rarity: "rare", price: 480 },
  { key: "ivy-vines", category: "trim", rarity: "rare", price: 560 },
  { key: "brass-rail", category: "trim", rarity: "rare", price: 650 },
  { key: "star-garland", category: "trim", rarity: "rare", price: 780 },

  // Illustrated Bookmarks (finite quantity, 30 - 100 RP / 1 bookmark)
  { key: "bm_classic", category: "bookmark", rarity: "common", price: 30, starterQty: 1 },
  { key: "bm_botanical", category: "bookmark", rarity: "rare", price: 35 },
  { key: "bm_grove", category: "bookmark", rarity: "rare", price: 35 },
  { key: "bm_blossom", category: "bookmark", rarity: "rare", price: 35 },
  { key: "bm_kitten", category: "bookmark", rarity: "rare", price: 35 },
  { key: "bm_fox", category: "bookmark", rarity: "rare", price: 35 },
  { key: "bm_maple", category: "bookmark", rarity: "rare", price: 45 },
  { key: "bm_vintage_gold", category: "bookmark", rarity: "rare", price: 50 },
  { key: "bm_koi", category: "bookmark", rarity: "rare", price: 55 },
  { key: "bm_starlight", category: "bookmark", rarity: "epic", price: 70 },
  { key: "bm_moon", category: "bookmark", rarity: "epic", price: 75 },
  { key: "bm_wave", category: "bookmark", rarity: "epic", price: 80 },
  { key: "bm_bunny", category: "bookmark", rarity: "epic", price: 80 },
  { key: "bm_cetus", category: "bookmark", rarity: "epic", price: 85 },
  { key: "bm_whale", category: "bookmark", rarity: "epic", price: 90 },
  { key: "bm_sakura", category: "bookmark", rarity: "epic", price: 95 },
  { key: "bm_aurora", category: "bookmark", rarity: "epic", price: 100 },

  // Study Room Shop Clocks — ~16 / 24 / 30d
  { key: "clock_bars", category: "clock", rarity: "rare", price: 850 },
  { key: "clock_wave", category: "clock", rarity: "epic", price: 1250 },
  { key: "clock_orbit", category: "clock", rarity: "epic", price: 1550 }
];

function saleCap(price) {
  return Math.min(80, Math.max(15, Math.ceil(80 - (price - 30) * 65 / 970)));
}

// Nearest price ending in 9, bounded by the original price and the discount ceiling.
function salePrice(original, rate) {
  const lowest = Math.ceil((original * (100 - saleCap(original)) + 100) / 1000) * 10 - 1;
  const highest = Math.floor(original / 10) * 10 - 1;
  const nearest = Math.round((original * (100 - rate) + 100) / 1000) * 10 - 1;
  return Math.max(lowest, Math.min(highest, nearest));
}

// A single persisted rotation per account. Never accept prices or rates from checkout.
function dailyShopSale(db, uid, offers) {
  const day = getVNDateKey();
  const select = db.prepare("SELECT day,deals FROM personal_shop_sales WHERE user_id=?");
  let row = select.get(uid);
  const permanent = o => ["clock","studio","wallpaper"].includes(o.category);
  const owned = o => permanent(o) && (o.qty > 0 || o.inBag);
  if (row?.day !== day) {
    const pool = offers.filter(o => !o.starter && o.price > 0 && !owned(o));
    const deals = [];
    while (deals.length < 3 && pool.length) {
      const [offer] = pool.splice(randomInt(pool.length), 1);
      const cap = saleCap(offer.price);
      const minimum = Math.ceil(100 / offer.price);
      // Truncated exponential distribution with a decreasing weight per percentage point.
      const u = randomInt(1000000) / 1000000;
      const percent = minimum + Math.floor(-16 * Math.log(1 - u * (1 - Math.exp(-(cap - minimum + 1) / 16))));
      deals.push({key:offer.key, saleKey:"sale_"+randomUUID(), percent, sold:false});
    }
    db.prepare(`INSERT INTO personal_shop_sales(user_id,day,deals) VALUES(?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET day=excluded.day,deals=excluded.deals
      WHERE personal_shop_sales.day<>excluded.day`).run(uid,day,JSON.stringify(deals));
    row = select.get(uid);
  }
  const items = JSON.parse(row.deals).flatMap(deal => {
    const o = offers.find(offer => offer.key === deal.key);
    if (!o) return [];
    const price = salePrice(o.price, deal.percent);
    const percent = Math.round((o.price - price) * 1000 / o.price) / 10;
    return [{...o,...deal, sold:deal.sold || owned(o), originalPrice:o.price, price, percent}];
  });
  return {items, resetsAt:Date.parse(day+"T00:00:00+07:00")+86400000, serverNow:Date.now()};
}

function takeShopOffer(db, uid, state, key, qty) {
  if (!key.startsWith("sale_")) return state.offers.find(o => o.key === key && !o.starter);
  const item = state.dailySale.items.find(o => o.saleKey === key);
  if (!item) throw Error("Kệ giảm giá đã làm mới. Hãy kiểm tra lại giỏ hàng.");
  if (qty !== 1) throw Error("Mỗi món giảm giá chỉ được mua một lần.");
  // Same savepoint as the debit and delivery. A failed purchase restores stock.
  const row = db.prepare("SELECT deals FROM personal_shop_sales WHERE user_id=? AND day=?").get(uid,getVNDateKey());
  const deals = JSON.parse(row?.deals || "[]");
  const deal = deals.find(o => o.saleKey === key);
  if (!deal || item.sold || deal.sold) throw Error("Vật phẩm giảm giá đã bán hết.");
  deal.sold = true;
  db.prepare("UPDATE personal_shop_sales SET deals=? WHERE user_id=?").run(JSON.stringify(deals),uid);
  return item;
}

function collectionState(db, uid) {
  const { level } = progression.totals(db, uid);
  const purchaseRows = db.prepare("SELECT sku, coalesce(qty, 1) as qty FROM shelf_purchases WHERE user_id=?").all(uid);
  const ownedQty = {};
  let extraShelvesPurchased = 0;
  let bonusTicketsGranted = 0;
  for (const r of purchaseRows) {
    const q = Math.max(0, Number(r.qty || 0));
    ownedQty[r.sku] = q;
    if (String(r.sku).startsWith("extra_tier_")) extraShelvesPurchased += q;
    if (r.sku === "blind_tickets_bonus") bonusTicketsGranted += q;
  }
  const freeTierCount = 1 + FREE_SHELF_LEVELS.filter((lv) => level >= lv).length;
  const maxShelvesAllowed = freeTierCount + extraShelvesPurchased;

  const inBagOfferKeys = new Set(
    db.prepare("SELECT meta_json FROM user_inventory WHERE user_id=? AND item_key='shop_decor' AND quantity>0 AND activated_at IS NULL").all(uid)
      .map((r) => { try { return JSON.parse(r.meta_json || "{}").offerKey; } catch { return ""; } })
      .filter(Boolean)
  );
  const offers = shelfOffers.map((o) => {
    const qty = o.starter
      ? Math.max(1, ownedQty[o.key] || 0)
      : Math.max(0, (o.starterQty || 0) + (ownedQty[o.key] || 0));
    return {
      ...o,
      qty,
      inBag: inBagOfferKeys.has(o.key),
      unlocked: qty > 0
    };
  });

  const unlockedClocks = {};
  for (const [clockId, reqLv] of Object.entries(FREE_CLOCK_LEVELS)) {
    unlockedClocks[clockId] = level >= reqLv;
  }
  unlockedClocks.orbit = (ownedQty.clock_orbit || 0) > 0;
  unlockedClocks.wave = (ownedQty.clock_wave || 0) > 0;
  unlockedClocks.bars = (ownedQty.clock_bars || 0) > 0;

  const summary = db.prepare(`SELECT count(*) n,
    coalesce(sum(ticket='level'),0) spentLevel,
    coalesce(sum(ticket='bonus'),0) spentBonus,
    coalesce(sum(ticket='limited'),0) spentLimited,
    coalesce(sum(day=? AND ticket='daily'),0) daily,
    max(CASE WHEN pet<45 AND pet%15>=12 THEN turn ELSE 0 END) normalLast,
    max(CASE WHEN pet>=45 AND pet%15>=12 THEN turn ELSE 0 END) seasonalLast
    FROM companion_draws WHERE user_id=?`).get(getVNDateKey(), uid);
  const season=petSeason(getVNDateKey());
  const counters=db.prepare(`SELECT
    count(CASE WHEN pet<45 AND turn>? THEN 1 END) normal,
    count(CASE WHEN pet>=45 AND turn>? AND day>=? THEN 1 END) limited
    FROM companion_draws WHERE user_id=?`).get(summary.normalLast||0,summary.seasonalLast||0,season.start,uid);
  const counts = db.prepare("SELECT pet,count(*) n FROM companion_draws WHERE user_id=? AND activated=1 GROUP BY pet").all(uid);
  const history = db.prepare("SELECT pet,day,turn FROM companion_draws WHERE user_id=? ORDER BY turn DESC LIMIT 40").all(uid);
  const active = db.prepare("SELECT pet FROM companion_equipped WHERE user_id=?").get(uid)?.pet ?? null;
  const daily = 0; // No free daily blindbox draw
  const levelTicketsAvail = 0; // No free blindbox tickets on level up
  const bonusTicketsAvail = Math.max(0, bonusTicketsGranted - Number(summary.spentBonus || 0));
  return {
    offers,
    dailySale: dailyShopSale(db,uid,offers),
    ownedQty,
    freeShelfLevels: FREE_SHELF_LEVELS,
    extraShelfPrice: EXTRA_SHELF_PRICE,
    keyRpPrice: KEY_RP_PRICE,
    blindTicketRpPrice: BLIND_TICKET_RP_PRICE,
    freeClockLevels: FREE_CLOCK_LEVELS,
    unlockedClocks,
    freeTierCount,
    extraShelvesPurchased,
    maxShelvesAllowed,
    level,
    uid,
    active,
    history,
    daily,
    turn: summary.n,
    pity: counters.normal,
    season:{...season,pity:counters.limited},
    series:PET_SERIES,
    odds: PET_ODDS,
    limitedTickets: Math.max(0,(ownedQty.blind_limited||0)-summary.spentLimited),
    bonusTickets: bonusTicketsAvail,
    tickets: daily + levelTicketsAvail + bonusTicketsAvail,
    pets: PETS.map((p) => ({ ...p, count: counts.find((c) => c.pet === p.id)?.n || 0 }))
  };
}

function collectionAction(db, uid, body) {
  return progression.atomic(db, () => {
    const state = collectionState(db, uid);
    const results = [];
    if (body.action === "buy_keys") {
      const qty = Math.floor(Number(body.qty || 0));
      if (!Number.isFinite(qty) || qty <= 0 || qty > 99) throw Error("Số lượng chìa khóa không hợp lệ.");
      const totalRp = qty * KEY_RP_PRICE;
      if (!progression.debit(db, uid, `buy_keys:${randomUUID()}`, `Đổi ${qty} chìa khóa`, 0, totalRp)) {
        throw Error(`Không đủ RP vàng (cần ${totalRp} RP).`);
      }
      getOrCreateChestWallet(db, uid);
      db.prepare("UPDATE user_chest_wallet SET keys_count = keys_count + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?").run(qty, uid);
    } else if (["buy_tickets","buy_limited"].includes(body.action)) {
      const limited=body.action==="buy_limited";
      const qty = Math.floor(Number(body.qty || 0));
      if (!Number.isFinite(qty) || qty <= 0 || qty > 99) throw Error("Số lượng vé không hợp lệ.");
      const totalRp = qty * BLIND_TICKET_RP_PRICE;
      if (!progression.debit(db, uid, `buy_tickets:${randomUUID()}`, `Đổi ${qty} vé ${limited?"giới hạn":"thường"}`, 0, totalRp)) {
        throw Error(`Không đủ RP vàng (cần ${totalRp} RP).`);
      }
      db.prepare(`
        INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
        ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
      `).run(uid, limited?"blind_limited":"blind_tickets_bonus",qty);
    } else if (body.action === "buy_cart") {
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) throw Error("Giỏ hàng đang trống.");
      let totalRp = 0;
      const normalized = [];
      const permanentSeen = new Set();
      const exchanges = [
        {key:"__ex_key",price:KEY_RP_PRICE},
        {key:"__ex_ticket",price:BLIND_TICKET_RP_PRICE,sku:"blind_tickets_bonus"},
        {key:"__ex_limited",price:BLIND_TICKET_RP_PRICE,sku:"blind_limited"}
      ];
      for (const it of items) {
        const key = String(it?.key || "");
        const qty = Math.floor(Number(it?.qty || 0));
        if (!Number.isFinite(qty) || qty <= 0 || qty > 99) throw Error("Số lượng mua không hợp lệ.");
        const offer = exchanges.find(o=>o.key===key) || takeShopOffer(db,uid,state,key,qty);
        if (!offer) throw Error("Vật phẩm không tồn tại trong cửa hàng.");
        if (["clock","studio","wallpaper"].includes(offer.category)) {
          const stOffer = state.offers.find((o) => o.key === offer.key);
          const owned = Number(stOffer?.qty || 0);
          if (owned > 0) throw Error("Bạn đã sở hữu vật phẩm này vĩnh viễn.");
          if (stOffer?.inBag) throw Error("Hãy kích hoạt món này trong Kho vật phẩm.");
          if (qty > 1 || permanentSeen.has(offer.key)) throw Error("Vật phẩm vĩnh viễn chỉ mua được một lần.");
          permanentSeen.add(offer.key);
        }
        totalRp += offer.price * qty;
        normalized.push({ offer, qty });
      }
      let voucherRow;
      if (body.voucher != null) {
        const voucher = VOUCHERS.find(v=>v.itemKey===body.voucher);
        if (!voucher) throw Error("Phiếu giảm giá không hợp lệ.");
        const eligibleRp = normalized.reduce((sum,{offer,qty}) =>
          exchanges.includes(offer) ? sum : sum + offer.price * qty, 0);
        if (eligibleRp < voucher.minimum) throw Error("Vật phẩm đủ điều kiện chưa đạt "+voucher.minimum+" RP.");
        voucherRow = db.prepare(`SELECT id,quantity FROM user_inventory
          WHERE user_id=? AND item_key=? AND quantity>0 AND activated_at IS NULL
          AND expires_at>? ORDER BY expires_at,id LIMIT 1`)
          .get(uid,voucher.itemKey,new Date().toISOString());
        if (!voucherRow) throw Error("Bạn không còn phiếu giảm giá này.");
        totalRp -= voucher.discount;
      }
      if (!progression.debit(db, uid, `shelf_cart:${randomUUID()}`, `Mua ${normalized.reduce((s, x) => s + x.qty, 0)} vật phẩm`, 0, totalRp)) {
        throw Error("Không đủ RP vàng.");
      }
      if (voucherRow) decrementInventoryRow(db,voucherRow);
      const upsert = db.prepare(`
        INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
        ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
      `);
      for (const n of normalized) {
        if (n.offer.key === "__ex_key") {
          getOrCreateChestWallet(db,uid);
          db.prepare("UPDATE user_chest_wallet SET keys_count=keys_count+?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").run(n.qty,uid);
        } else if (n.offer.category === "studio") {
          addInventoryStackItem(db, uid, "shop_decor", 1, 1, {
            rarity: n.offer.rarity || "common",
            meta: {
              offerKey: n.offer.key,
              category: n.offer.category,
              kind: n.offer.kind || "",
              theme: n.offer.theme || "",
              name: n.offer.name || n.offer.key
            }
          });
        } else upsert.run(uid, n.offer.sku || n.offer.key, n.qty);
      }
    } else if (body.action === "buy_extra_tier") {
      if (state.freeTierCount < 5) {
        throw Error("Cần đạt cấp 65 để mở đủ 5 tầng kệ miễn phí trước khi mua thêm.");
      }
      const nextNum = state.maxShelvesAllowed + 1;
      const sku = `extra_tier_${nextNum}`;
      if (!progression.debit(db, uid, `shelf:${sku}`, `Mở thêm Tầng kệ ${nextNum}`, 0, EXTRA_SHELF_PRICE)) {
        throw Error("Không đủ RP vàng (cần 500 RP).");
      }
      db.prepare("INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, 1) ON CONFLICT(user_id, sku) DO UPDATE SET qty = 1").run(uid, sku);
    } else if (body.action === "buy") {
      const qty = Math.max(1, Math.min(99, Math.floor(Number(body.qty || 1))));
      const offer = takeShopOffer(db,uid,state,String(body.key),qty);
      if (!offer) throw Error("Món này không có trong cửa hàng.");
      if (["clock","studio","wallpaper"].includes(offer.category)) {
        const stOffer = state.offers.find((o) => o.key === offer.key);
        const owned = Number(stOffer?.qty || 0);
        if (owned > 0) throw Error("Bạn đã sở hữu vật phẩm này vĩnh viễn.");
        if (stOffer?.inBag) throw Error("Hãy kích hoạt món này trong Kho vật phẩm.");
        if (qty > 1) throw Error("Vật phẩm vĩnh viễn chỉ mua được một lần.");
      }
      const totalRp = offer.price * qty;
      if (!progression.debit(db, uid, `shelf:${offer.key}:${randomUUID()}`, `Mua ${qty} vật phẩm kệ sách`, 0, totalRp)) {
        throw Error("Không đủ RP vàng.");
      }
      if (offer.category === "studio") {
        addInventoryStackItem(db, uid, "shop_decor", 1, 1, {
          rarity: offer.rarity || "common",
          meta: {
            offerKey: offer.key,
            category: offer.category,
            kind: offer.kind || "",
            theme: offer.theme || "",
            name: offer.name || offer.key
          }
        });
      } else {
        db.prepare(`
          INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
          ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
        `).run(uid, offer.key, qty);
      }
    } else if (body.action === "equip") {
      if (body.pet === null) db.prepare("DELETE FROM companion_equipped WHERE user_id=?").run(uid);
      else {
        if (!state.pets.some((p) => p.id === body.pet && p.count > 0)) throw Error("Chưa sở hữu phiên bản này.");
        db.prepare("INSERT INTO companion_equipped(user_id,pet) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET pet=excluded.pet").run(uid, body.pet);
      }
    } else if (body.action === "draw") {
      const series=body.series===undefined?0:body.series;
      if(!Number.isInteger(series)||series<0||series>=PET_SERIES.length)throw Error("Bộ hộp không hợp lệ.");
      const drawDay=getVNDateKey();
      if(series===3){
        if(!state.season.isOpen)throw Error("Hộp mù giới hạn hiện chưa mở (bắt đầu từ 07/01/2027).");
        if(body.season!==state.season.start||petSeason(drawDay).start!==body.season)throw Error("Đã sang kỳ mới. Hãy tải lại trước khi mở.");
        state.pity=state.season.pity;
      }
      if (body.turn !== state.turn || ![1, 10].includes(body.count) || (series===3?state.limitedTickets:state.tickets) < body.count) throw Error("Vé không đủ hoặc lượt này đã được mở.");
      const insert = db.prepare("INSERT INTO companion_draws(user_id,turn,pet,day,ticket,activated) VALUES(?,?,?,?,?,1)");
      let remDaily = state.daily;
      let remBonus = state.bonusTickets;
      for (let i = 0; i < body.count; i++) {
        let roll = randomInt(100);
        const tier = PET_ODDS.findIndex((weight) => (roll -= weight) < 0);
        const pet = series*15 + tier * 3 + randomInt(3);
        let tType = "bonus";
        if(series===3)tType="limited";
        else if (remDaily > 0) { tType = "daily"; remDaily--; }
        else if (remBonus > 0) { tType = "bonus"; remBonus--; }
        insert.run(uid, ++state.turn, pet, drawDay, tType);
        results.push(pet);
      }
    } else throw Error("Thao tác không hợp lệ.");
    return { ...((body.action==="draw" || body.action==="buy_cart" || body.action==="buy")?{inventory:getFormattedUserInventory(db,uid)}:{}), collection: collectionState(db, uid), results, progression: progression.snapshot(db, uid), keysCount: getOrCreateChestWallet(db, uid).keys_count };
  });
}

let lastSepaySyncMs = 0;
function handleHandbookApi(ctx) {
  const { method, pathName, request, response, db, requireUser, requireCsrf, readJSON, json, error, sessionFrom, calculateUserStreak, isAdmin } = ctx;

  if (progression.enabled && method === "POST" && pathName === "/api/handbook/onboarding") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    return readJSON(request).then((body) => {
      const action = String(body?.action || "");
      const tools = trialTools(db, user.id, 10);
      if (action === "choose_rookie") {
        const onboarding = progression.chooseOnboardingRookie(db, user.id);
        return json(response, 200, { ok: true, onboarding, progression: progression.snapshot(db, user.id) });
      }
      if (action === "skip") {
        const onboarding = progression.skipOnboarding(db, user.id);
        return json(response, 200, { ok: true, onboarding, progression: progression.snapshot(db, user.id) });
      }
      if (action === "stage_done") {
        const result = progression.completeOnboardingStage(db, user.id, Number(body?.stage));
        return json(response, 200, { ok: true, ...result, progression: progression.snapshot(db, user.id) });
      }
      if (action === "grant_keys") {
        const onboarding = progression.grantOnboardingKeys(db, user.id, tools);
        const wallet = getOrCreateChestWallet(db, user.id);
        return json(response, 200, { ok: true, keysCount: wallet.keys_count, onboarding, progression: progression.snapshot(db, user.id) });
      }
      if (action === "open_rookie_chest") {
        const result = progression.openOnboardingChest(db, user.id, tools);
        const wallet = getOrCreateChestWallet(db, user.id);
        return json(response, 200, { ok: true, ...result, keysCount: wallet.keys_count, progression: progression.snapshot(db, user.id) });
      }
      return error(response, 400, "Hành động hướng dẫn không hợp lệ.");
    }).catch((err) => error(response, 400, err.message || "Không thể cập nhật tiến trình."));
  }

  if (progression.enabled && method === "POST" && pathName === "/api/handbook/discover") {
    const user = requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return true;
    return readJSON(request).then(body=>{
      if (!progression.quiz(db,user.id,body.key,body.answer)) return error(response,400,"Chưa đúng rồi, bạn thử lại nhé.");
      return json(response,200,{ok:true});
    });
  }

  if (method === "POST" && pathName === "/api/handbook/collection") {
    const user=requireUser(request,response);
    if(!user || !requireCsrf(request,response,user)) return true;
    if(!progression.handbookOpen(db,user.id)) return error(response,403,"Chưa mở Sổ tay.");
    return readJSON(request).then(body=>json(response,200,collectionAction(db,user.id,body)))
      .catch(e=>error(response,400,e.message));
  }

  if (method === "POST" && pathName === "/api/handbook/collection/admin/grant-tickets") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    if (user.role !== "admin") return error(response, 403, "Chỉ tài khoản quản trị mới có quyền cộng vé hộp mù.");
    return readJSON(request).then((body) => {
      const count = Math.max(1, Math.min(999, Math.floor(Number(body?.count || 10))));
      db.prepare(`
        INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
        ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
      `).run(user.id, body.limited?"blind_limited":"blind_tickets_bonus",count);
      return json(response, 200, {
        ok: true,
        message: `Đã cộng +${count} vé ${body.limited?"giới hạn":"thường"}.`,
        collection: collectionState(db, user.id)
      });
    }).catch((e) => error(response, 400, e.message));
  }

  const MEMBERSHIP_CONFIG = {
    name: "Thẻ hội viên RE:SEARCH",
    amountVnd: 59000,
    durationDays: 30,
    maxDays: 180,
    instantRedRp: 350,
    dailyRedRp: 55,
    dailyXp: 100,
    totalRedRp: 2000,
    totalXp: 3000,
    bankBin: process.env.SUPPORT_BANK_BIN || "970422",
    bankName: process.env.SUPPORT_BANK_NAME || "MB Bank",
    accountNo: process.env.SUPPORT_ACCOUNT_NO || "",
    accountName: process.env.SUPPORT_ACCOUNT_NAME || "RE:SEARCH COMMUNITY"
  };

  if (method === "GET" && pathName === "/api/handbook/state") {
    const user = sessionFrom(request);
    if (!user) {
      if(progression.enabled)return json(response,200,{authenticated:false,trial:progression.trial,locked:true});
      return json(response, 200, {
        authenticated: false,
        trial: progression.trial || undefined,
        tasksConfig: DAILY_TASKS_CONFIG,
        totalEnergy: 0,
        energyTarget: 100,
        keysCount: 0,
        calendar: getMonthlyEnergyCalendar(db, 0),
        inventory: [],
        recentWins: [],
        studyBackgrounds: STUDY_WALLPAPER_CATALOG,
        exchangeBanner: getExchangeBannerForUser(db, 0),
        rotatingChest: getRotatingChestStateForUser(db, 0),
        chestCatalog: getChestCatalogWithRates()
      });
    }

    if(progression.enabled && !progression.handbookOpen(db,user.id)){
      progression.settle(db,user.id,trialTools(db,user.id));
      if(!progression.handbookOpen(db,user.id)) return json(response,200,{authenticated:true,trial:progression.trial,locked:true,collection:collectionState(db,user.id),keysCount:getOrCreateChestWallet(db,user.id).keys_count,inventory:getFormattedUserInventory(db,user.id),progression:progression.snapshot(db,user.id)});
    }
    const membership = getMembershipSnapshot(db, user.id);
    recordDailyTaskProgress(db, user.id, "login", 0);

    let totalStudyMinsToday = 0;
    try {
      const todayStudyCheck = getVNDateKey();
      const studySum = db.prepare(`
        SELECT coalesce(sum(duration_minutes), 0) AS totalMins
        FROM study_logs
        WHERE user_id = ? ${progression.enabled?"AND id>coalesce((SELECT study_id FROM trial_handbook_unlock WHERE user_id=study_logs.user_id),0)":""} AND date(datetime(completed_at, '+7 hours')) = ?
      `).get(user.id, todayStudyCheck);
      totalStudyMinsToday = Number(studySum?.totalMins || 0);
      if (totalStudyMinsToday >= 25) {
        recordDailyTaskProgress(db, user.id, "study_25m", Math.floor(totalStudyMinsToday/25));

        if (progression.enabled) grantStudyBlocks(db, user.id, totalStudyMinsToday);
        else {
        const rewardAlreadyGranted = db.prepare(`
          SELECT count(*) AS count
          FROM contribution_events
          WHERE user_id = ?
            AND event_type IN ('study_session', 'handbook_study_25m')
            AND points > 0
            AND date(datetime(created_at, '+7 hours')) = ?
        `).get(user.id, todayStudyCheck);
        if (!Number(rewardAlreadyGranted?.count || 0)) db.prepare(`
            INSERT INTO contribution_events(user_id, event_type, points, reference_type, reference_id, reason)
            VALUES (?, 'study_session', 2, 'study', 0, ?)
          `).run(user.id, `Hoàn thành tổng ${Number(studySum.totalMins)} phút tự học trong ngày (+2đ)`);
        }
      }
    } catch (_) { }

    let todayLog = getOrCreateDailyLog(db, user.id);
    // Include milestones reached earlier today before the split was enabled.
    if (!todayLog.key_awarded && todayLog.total_energy >= ENERGY_KEY_MILESTONES[0]) {
      progression.atomic(db, () => awardEnergyKeys(db, todayLog, todayLog.total_energy));
    }
    if (todayLog.active_seconds >= 60) {
      let recorded = {};
      try { recorded = JSON.parse(todayLog.tasks_json || "{}"); } catch {}
      const hours = Math.floor(todayLog.active_seconds / 3600);
      if (!recorded.light_streak?.count || hours > (recorded.active_60m?.count || 0)) {
        recordDailyTaskProgress(db,user.id,"light_streak",0);
        if (hours) recordDailyTaskProgress(db,user.id,"active_60m",hours);
        todayLog = getOrCreateDailyLog(db,user.id);
      }
    }
    let tasksState = {};
    try { tasksState = JSON.parse(todayLog.tasks_json || "{}"); } catch { tasksState = {}; }

    const todayKey = getVNDateKey();
    const dailyContribRows = db.prepare(`
      SELECT event_type, coalesce(sum(CASE WHEN points > 0 THEN points ELSE 0 END), 0) as pts
      FROM contribution_events
      WHERE user_id = ? AND date(datetime(created_at, '+7 hours')) = ?
        ${progression.enabled?"AND id>coalesce((SELECT contribution_id FROM trial_handbook_unlock WHERE user_id=contribution_events.user_id),0)":""}
      AND event_type IN ('post_created', 'response_created', 'study_session', 'handbook_create_post', 'handbook_reply_post', 'handbook_study_25m')
      GROUP BY event_type
    `).all(user.id, todayKey);
    const contribMap = new Map(dailyContribRows.map(r => [r.event_type, Number(r.pts || 0)]));

    const activeMinsToday = Math.floor(Number(todayLog.active_seconds || 0) / 60);
    const apLeft = Math.max(0, progression.cap - progression.todayAP(db,user.id));
    const xpLeft = progression.xpAvailable(db,user.id);
    const tasks = DAILY_TASKS_CONFIG.map(cfg => {
      const t = tasksState[cfg.key] || { energyEarned: 0, pointsEarned: 0, count: 0 };
      const syncedPts = cfg.contribEventType
        ? Math.min(progression.enabled ? progression.cap : cfg.maxPointsPerDay, (contribMap.get(cfg.contribEventType) || 0) + (contribMap.get(`handbook_${cfg.key}`) || 0))
        : (t.pointsEarned || 0);
      const isEnergyDone = (t.energyEarned || 0) >= cfg.maxEnergyPerDay;
      const hourly = cfg.key === "active_60m";
      const timed = hourly || ["light_streak","read_post","read_doc"].includes(cfg.key);
      const progressCurrent = hourly ? activeMinsToday : Number(isEnergyDone);
      const progressTarget = hourly ? 60 * (1 + Math.floor(activeMinsToday / 60)) : 1;
      const progressUnit = timed ? "phút" : "";
      const progressText = onceDaily.has(cfg.key) || hourly
        ? `${progressCurrent}/${progressTarget}${timed ? " phút" : ""}` : "";
      return {
        ...cfg,
        label: hourly ? "Hoạt động " + progressText : cfg.label.replace(" (1 phút)", ""),
        points: isEnergyDone && onceDaily.has(cfg.key) ? 0 : Math.min(cfg.points, apLeft),
        xp: isEnergyDone && onceDaily.has(cfg.key) ? 0 : Math.min(progression.tasks[cfg.key][0], xpLeft),
        rp: hourly ? Math.min(cfg.points,apLeft) * progression.rate : isEnergyDone && onceDaily.has(cfg.key) ? 0 : progression.tasks[cfg.key][1],
        hasRP: progression.tasks[cfg.key][1] > 0,
        maxPointsPerDay:null,
        energyEarned: t.energyEarned || 0,
        pointsEarned: syncedPts,
        count: t.count || 0,
        progressCurrent,
        progressTarget,
        progressUnit,
        progressText,
        isEnergyDone,
        isFullyDone: isEnergyDone
      };
    });

    let specialQuest = null;
    if (!progression.enabled || progression.hasPerk(db,user.id,15,0)) {
    specialQuest = getSpecialQuestCycle(db);
    db.prepare("INSERT OR IGNORE INTO user_special_quest_progress(user_id,cycle_key) VALUES(?,?)").run(user.id, specialQuest.cycle_key);
    let specialProgress = db.prepare("SELECT progress,completed_at,reward_claimed_at FROM user_special_quest_progress WHERE user_id=? AND cycle_key=?").get(user.id, specialQuest.cycle_key);
    if (specialQuest.quest_key === "meeting_room" && !specialProgress?.completed_at && !specialProgress?.reward_claimed_at) {
      const createdRoom = db.prepare(`
        SELECT id FROM study_rooms
        WHERE created_by=? AND type='meeting'
          AND datetime(created_at) >= datetime(?) AND datetime(created_at) <= datetime(?)
        ORDER BY created_at ASC LIMIT 1
      `).get(user.id, specialQuest.starts_at, specialQuest.ends_at);
      if (createdRoom) {
        const ref = `meeting:create:${createdRoom.id}`;
        recordSpecialQuestProgress(db, user.id, "meeting", 1, ref);
        specialProgress = db.prepare("SELECT progress,completed_at,reward_claimed_at FROM user_special_quest_progress WHERE user_id=? AND cycle_key=?").get(user.id, specialQuest.cycle_key);
      }
    }
    specialQuest.progress = Number(specialProgress?.progress || 0);
    specialQuest.completed = Boolean(specialProgress?.completed_at);
    specialQuest.rewardClaimed = Boolean(specialProgress?.reward_claimed_at);
    specialQuest.endsAt = new Date(specialQuest.ends_at).toISOString();
    specialQuest.remainingMs = Math.max(0, new Date(specialQuest.endsAt).getTime() - Date.now());
    const sqQty = Math.max(1, Number(specialQuest.reward?.qty || 1));
    const sqItemLabel = specialQuest.reward?.itemKey === "keys"
      ? `${sqQty} chìa khóa`
      : `${sqQty} ${ITEM_METADATA[specialQuest.reward?.itemKey]?.name || specialQuest.reward?.itemKey}`;
    specialQuest.rewardLabel = progression.enabled
      ? `Mức ${specialQuest.reward.tier}: ${specialQuest.reward.rp} RP + ${sqItemLabel}`
      : specialQuest.reward.type === "keys" ? `${specialQuest.reward.amount} chìa khóa`
        : specialQuest.reward.type === "points" ? `${specialQuest.reward.amount} điểm hoạt động`
          : (ITEM_METADATA[specialQuest.reward.itemKey]?.name || specialQuest.reward.itemKey);
    specialQuest.rewardItemName = specialQuest.reward?.type === "item"
      ? (ITEM_METADATA[specialQuest.reward.itemKey]?.name || specialQuest.reward.itemKey)
      : null;
    }
    // Sự kiện Giáng sinh 2026 đã chuyển sang nhánh lưu trữ event/christmas-2026
    const specialEvent = null;

    const streakInfo = calculateUserStreak(user.id);
    const maxShields = streakInfo.maxShields || getMaxShieldsForStreak(streakInfo.streak || 0);
    if (progression.enabled) {
      progression.settle(db,user.id,trialTools(db,user.id,maxShields));
      if (!progression.elapsed(db,user.id,"active")) db.prepare("INSERT OR IGNORE INTO trial_time(user_id,kind,started) VALUES(?,?,?)").run(user.id,"active",Date.now());
    }
    const wallet = getOrCreateChestWallet(db, user.id);
    const totalShields = reconcileUserShields(db, user.id, maxShields);
    const inventory = getFormattedUserInventory(db, user.id);
    const calendar = getMonthlyEnergyCalendar(db, user.id);
    const restoreGap = getStreakRestoreGap(db, user.id, todayLog.date_key);
    const restoreShieldsCost = restoreGap.hasPriorStreak && restoreGap.missingDays.length <= totalShields
      ? restoreGap.missingDays.length
      : 0;
    const guaranteeStatus = getGuaranteeStatus(db, user.id, wallet);

    const rawBgs = db.prepare("SELECT bg_key, expires_at FROM user_study_backgrounds WHERE user_id = ?").all(user.id);
    const nowBgMs = Date.now();
    const isPrivBg = user.role === "admin" || user.role === "ta";
    const unlockedBgs = rawBgs
      .filter((r) => {
        if (isPrivBg || !r.expires_at || String(r.expires_at).startsWith("2099-")) return true;
        const t = Date.parse(r.expires_at);
        return !Number.isNaN(t) && t > nowBgMs;
      })
      .map((r) => r.bg_key);
    const recentWins = db.prepare(`
      SELECT l.item_name as itemName, l.rarity, l.created_at as createdAt, u.display_name as displayName
      FROM chest_open_logs l
      JOIN users u ON u.id = l.user_id
      WHERE l.rarity IN ('epic', 'legendary', 'mythic')
      ORDER BY l.id DESC
      LIMIT 8
    `).all();

    return json(response, 200, {
      authenticated: true,
      todayKey: todayLog.date_key,
      progression: progression.enabled ? progression.snapshot(db,user.id) : undefined,
      totalEnergy: todayLog.total_energy || 0,
      energyTarget: 100,
      maxEnergy: 200,
      activeSecondsToday: todayLog.active_seconds || 0,
      keyAwardedToday: Boolean(todayLog.key_awarded || todayLog.total_energy >= 100),
      energyMilestones: ENERGY_MILESTONES.map((m) => ({
        threshold: m.threshold,
        type: m.type,
        qty: m.qty,
        label: m.label,
        earned: Boolean(todayLog.key_awarded || todayLog.total_energy >= m.threshold)
      })),
      keysCount: wallet.keys_count || 0,
      totalOpened: wallet.total_opened || 0,
      guaranteeStatus,
      tasks,
      specialQuest,
      specialEvent,
      calendar,
      inventory,
      streak: streakInfo.streak || 0,
      streakTier: streakInfo.streakTier || 0,
      restoreShieldsCost,
      shields: totalShields,
      maxShields,
      unlockedStudyBackgrounds: unlockedBgs,
      studyBackgroundsCatalog: STUDY_WALLPAPER_CATALOG,
      exchangeBanner: getExchangeBannerForUser(db, user.id),
      rotatingChest: getRotatingChestStateForUser(db, user.id, wallet),
      membership,
      collection: collectionState(db, user.id),
      chestCatalog: getChestCatalogWithRates(),
      recentWins
    });
  }

  if (method === "POST" && pathName === "/api/handbook/heartbeat") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      let addSeconds = Math.min(90, Math.max(0, Math.floor(Number(body.visibleSeconds) || 0)));
      const eventAction = typeof body.action === "string" ? body.action.trim() : "";
      const refId = Number(body.refId) || 0;

      const dateKey = getVNDateKey();
      if(progression.enabled && !progression.handbookOpen(db,user.id)){
        const key=eventAction.split("_")[1];
        if(!["start_post","read_post","start_doc","read_doc"].includes(eventAction))return error(response,403,"Sổ tay mở ở cấp 10.");
        const clockKey=key+":"+refId;
        if(eventAction.startsWith("start_")){
          const valid=db.prepare(key==="doc" ? "SELECT id FROM documents WHERE id=? AND status='approved'" : "SELECT id FROM posts WHERE id=? AND status='visible'").get(refId);
          if(!valid)return error(response,400,"Nội dung không hợp lệ.");
          progression.clock(db,user.id,clockKey,true,true);
        }else{
          if(progression.elapsed(db,user.id,clockKey)<60000)return error(response,400,"Bạn cần đọc đủ một phút.");
          if (key === "post") progression.discover(db,user.id,key);
        }
        return json(response,200,{ok:true});
      }
      const row = getOrCreateDailyLog(db, user.id, dateKey);
      const updates = [];

      if (progression.enabled && addSeconds>0) {
        const now = Date.now();
        const midnight = Date.parse(dateKey + "T00:00:00+07:00");
        const timer = db.prepare("SELECT started FROM trial_time WHERE user_id=? AND kind='active'").get(user.id);
        const start = Math.max(midnight, timer?.started || now);
        const elapsed = Math.max(0, now - start);
        addSeconds = Math.min(addSeconds, Math.round(elapsed / 1000));
        const next = Math.max(start + addSeconds * 1000, now - 500);
        db.prepare("INSERT OR REPLACE INTO trial_time(user_id,kind,started,accumulated) VALUES(?,'active',?,0)").run(user.id,next);
      }
      if (progression.enabled && ["start_post","start_doc"].includes(eventAction) && Number.isSafeInteger(refId) && refId>0) {
        const valid = db.prepare(eventAction==="start_post" ? "SELECT 1 FROM posts WHERE id=? AND status='visible'" : "SELECT 1 FROM documents WHERE id=? AND status='approved'").get(refId);
        if (valid) progression.clock(db,user.id,eventAction.slice(6)+":"+refId,true,true);
      }
      if (addSeconds > 0) progression.atomic(db, () => {
        const newSec = Math.min(86400, (row.active_seconds || 0) + addSeconds);
        db.prepare("UPDATE daily_energy_logs SET active_seconds = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(newSec, row.id);
        if (newSec >= 60) {
          const ls = recordDailyTaskProgress(db, user.id, "light_streak", 0);
          if (ls.addedEnergy > 0) updates.push(ls);
        }
        if (newSec >= 3600) {
          const a60 = recordDailyTaskProgress(db, user.id, "active_60m", Math.floor(newSec/3600));
          if (a60.ok && !a60.alreadyCompleted) updates.push(a60);
        }
      });

      if (eventAction === "read_post" || eventAction === "read_doc") {
        if (progression.enabled && progression.elapsed(db,user.id,eventAction.slice(5)+":"+refId) < 60000) return error(response,400,"Bạn cần đọc đủ một phút.");
        if (progression.enabled && eventAction === "read_post") progression.discover(db, user.id, "post");
        const resTask = recordDailyTaskProgress(db, user.id, eventAction, refId);
        if (resTask.addedEnergy > 0) updates.push(resTask);
      }
      if (eventAction === "special_read_doc" && refId > 0 && (!progression.enabled || progression.elapsed(db,user.id,"doc:"+refId)>=300000)) {
        const validDoc = db.prepare("SELECT id FROM documents WHERE id=? AND status='approved'").get(refId);
        if (validDoc) recordSpecialQuestProgress(db, user.id, "document_read", 1, `document:${refId}`);
      }
      if (eventAction === "special_shelf_upload") {
        const refKey = String(body.refKey || refId || Date.now()).trim().slice(0, 120);
        if (refKey) {
          recordSpecialQuestProgress(db, user.id, "shelf_upload", 1, `shelf:${refKey}`);
        }
      }

      const freshRow = getOrCreateDailyLog(db, user.id, dateKey);
      const wallet = getOrCreateChestWallet(db, user.id);
      return json(response, 200, {
        ok: true,
        totalEnergy: freshRow.total_energy || 0,
        activeSecondsToday: freshRow.active_seconds || 0,
        keysCount: wallet.keys_count || 0,
        updates
      });
    })();
  }

  // ========================================================================
  // THẺ HỘI VIÊN RE:SEARCH (30 ngày · VietQR Ủng hộ · RP đỏ 1:1 RP vàng)
  // ========================================================================

  function getOrCreateMembershipRow(dbConn, uid) {
    dbConn.prepare("INSERT OR IGNORE INTO user_memberships (user_id, red_rp, days_remaining, total_days_granted, total_days_claimed) VALUES (?, 0, 0, 0, 0)").run(uid);
    return dbConn.prepare("SELECT * FROM user_memberships WHERE user_id = ?").get(uid);
  }

  function addDaysVN(dateKey, offsetDays) {
    const [y, m, d] = String(dateKey).split("-").map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
    return dt.toISOString().slice(0, 10);
  }

  function diffDaysVN(fromKey, toKey) {
    const [y1, m1, d1] = String(fromKey).split("-").map(Number);
    const [y2, m2, d2] = String(toKey).split("-").map(Number);
    return Math.round((Date.UTC(y2, (m2 || 1) - 1, d2 || 1) - Date.UTC(y1, (m1 || 1) - 1, d1 || 1)) / 86400000);
  }

  function settleMembership(dbConn, uid) {
    return progression.atomic(dbConn, () => settleDays(dbConn, uid));
  }

  function logRedRp(dbConn, uid, amount, label, source = "") {
    const n = Math.trunc(Number(amount || 0));
    if (!n) return;
    dbConn.prepare(`
      INSERT INTO red_rp_log (user_id, amount, label, source)
      VALUES (?, ?, ?, ?)
    `).run(uid, n, String(label || "RP đỏ"), String(source || ""));
  }

  function settleDays(dbConn, uid) {
    const row = getOrCreateMembershipRow(dbConn, uid);
    if (!row || Number(row.days_remaining) <= 0) {
      return { row, grantedDays: 0, grantedRedRp: 0, grantedXp: 0 };
    }
    const todayKey = getVNDateKey();
    if (!row.last_claim_date) {
      dbConn.prepare("UPDATE user_memberships SET last_claim_date = ? WHERE user_id = ?").run(addDaysVN(todayKey, -1), uid);
      row.last_claim_date = addDaysVN(todayKey, -1);
    }
    const missedDays = diffDaysVN(row.last_claim_date, todayKey);
    if (missedDays <= 0) {
      return { row, grantedDays: 0, grantedRedRp: 0, grantedXp: 0 };
    }
    const grantDays = Math.min(missedDays, Number(row.days_remaining));
    const grantedRedRp = grantDays * MEMBERSHIP_CONFIG.dailyRedRp;
    const grantedXp = grantDays * MEMBERSHIP_CONFIG.dailyXp;
    const newDaysRemaining = Math.max(0, Number(row.days_remaining) - grantDays);
    dbConn.prepare(`
      UPDATE user_memberships
      SET red_rp = red_rp + ?,
          days_remaining = ?,
          last_claim_date = ?,
          total_days_claimed = total_days_claimed + ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `).run(grantedRedRp, newDaysRemaining, addDaysVN(row.last_claim_date, grantDays), grantDays, uid);

    const serial = Number(row.total_days_claimed) + grantDays;
    if (!progression.credit(dbConn, uid, `membership_daily:${serial}`, `Hội viên · ${grantDays} ngày`, grantedXp, 0))
      throw Error("Không thể ghi nhận XP hội viên.");
    logRedRp(dbConn, uid, grantedRedRp, `Quà Thẻ thành viên (${grantDays} ngày)`, `membership_daily:${serial}`);
    try {
      dbConn.prepare(`
        INSERT INTO notifications (user_id, stream, category, title, content, link)
        VALUES (?, 'activity', 'handbook', ?, ?, '#handbook')
      `).run(
        uid,
        "Nhận RP đỏ từ Thẻ thành viên",
        `Bạn vừa nhận +${grantedRedRp.toLocaleString("vi-VN")} RP đỏ và +${grantedXp.toLocaleString("vi-VN")} XP (${grantDays} ngày).`
      );
    } catch (_) {}
    dbConn.prepare("UPDATE user_memberships SET expires_at=? WHERE user_id=?").run(addDaysVN(row.last_claim_date, grantDays+newDaysRemaining+1),uid);
    const fresh = dbConn.prepare("SELECT * FROM user_memberships WHERE user_id = ?").get(uid);
    return { row: fresh, grantedDays: grantDays, grantedRedRp, grantedXp };
  }

  function buildVietQrUrl(order) {
    if (!MEMBERSHIP_CONFIG.accountNo || progression.trial) return "";
    const acc = encodeURIComponent(MEMBERSHIP_CONFIG.accountNo);
    const amt = Number(order?.amount_vnd || MEMBERSHIP_CONFIG.amountVnd);
    const info = encodeURIComponent(String(order?.transfer_code || ""));
    const sepayBank = String(process.env.SUPPORT_SEPAY_BANK || (MEMBERSHIP_CONFIG.bankBin === "970422" ? "MBBank" : "")).trim();
    if (sepayBank && (process.env.SUPPORT_SEPAY_BANK || /[A-Z]/i.test(MEMBERSHIP_CONFIG.accountNo))) {
      return `https://qr.sepay.vn/img?acc=${acc}&bank=${encodeURIComponent(sepayBank)}&amount=${amt}&des=${info}`;
    }
    const bin = encodeURIComponent(MEMBERSHIP_CONFIG.bankBin);
    const name = encodeURIComponent(MEMBERSHIP_CONFIG.accountName);
    return `https://img.vietqr.io/image/${bin}-${acc}-compact2.png?amount=${amt}&addInfo=${info}&accountName=${name}`;
  }

  function formatSupportOrder(o) {
    if (!o) return null;
    return {
      id: o.id,
      userId: o.user_id,
      transferCode: o.transfer_code,
      amountVnd: o.amount_vnd,
      status: o.status,
      note: o.note || "",
      createdAt: o.created_at,
      userMarkedPaidAt: o.user_marked_paid_at,
      reviewedAt: o.reviewed_at,
      qrUrl: buildVietQrUrl(o)
    };
  }

  function getMembershipSnapshot(dbConn, uid) {
    const settled = settleMembership(dbConn, uid);
    const row = settled.row;
    const pendingRaw = dbConn.prepare(`
      SELECT * FROM support_orders
      WHERE user_id = ? AND status IN ('pending', 'paid_reported')
      ORDER BY id DESC LIMIT 1
    `).get(uid);
    const recentRaw = dbConn.prepare(`
      SELECT * FROM support_orders
      WHERE user_id = ?
      ORDER BY id DESC LIMIT 10
    `).all(uid);
    return {
      config: {
        name: MEMBERSHIP_CONFIG.name,
        amountVnd: MEMBERSHIP_CONFIG.amountVnd,
        durationDays: MEMBERSHIP_CONFIG.durationDays,
        maxDays: MEMBERSHIP_CONFIG.maxDays,
        instantRedRp: MEMBERSHIP_CONFIG.instantRedRp,
        dailyRedRp: MEMBERSHIP_CONFIG.dailyRedRp,
        dailyXp: MEMBERSHIP_CONFIG.dailyXp,
        totalRedRp: MEMBERSHIP_CONFIG.totalRedRp,
        totalXp: MEMBERSHIP_CONFIG.totalXp,
        bankName: MEMBERSHIP_CONFIG.bankName,
        accountNo: MEMBERSHIP_CONFIG.accountNo,
        accountName: MEMBERSHIP_CONFIG.accountName,
        autoApproveEnabled: process.env.SUPPORT_AUTO_APPROVE === "1" && Boolean(String(process.env.SUPPORT_WEBHOOK_SECRET || "").trim())
      },
      redRp: Number(row?.red_rp || 0),
      daysRemaining: Math.max(0, row.expires_at ? diffDaysVN(getVNDateKey(),row.expires_at) : row.days_remaining),
      expiresAt: row.expires_at,
      isActive: membershipActive(row),
      lastClaimDate: row?.last_claim_date || null,
      totalDaysGranted: Number(row?.total_days_granted || 0),
      totalDaysClaimed: Number(row?.total_days_claimed || 0),
      lastAutoClaim: settled.grantedDays > 0 ? {
        days: settled.grantedDays,
        redRp: settled.grantedRedRp,
        xp: settled.grantedXp
      } : null,
      pendingOrder: formatSupportOrder(pendingRaw),
      recentOrders: recentRaw.map(formatSupportOrder)
    };
  }

  // Shared helper: approve a support order atomically (used by both Webhook & Admin)
  function approveSupportOrderAtomic(dbConn, orderId, reviewerId, autoNote) {
    const todayKey = getVNDateKey();
    const order = dbConn.prepare("SELECT * FROM support_orders WHERE id = ?").get(orderId);
    if (!order) return { ok: false, reason: "not_found" };
    if (!["pending", "paid_reported"].includes(order.status)) return { ok: false, reason: "already_processed" };

    dbConn.exec("BEGIN IMMEDIATE");
    try {
      const changed = dbConn.prepare(`
        UPDATE support_orders
        SET status = 'approved',
            reviewed_at = CURRENT_TIMESTAMP,
            reviewed_by = ?,
            note = COALESCE(NULLIF(?, ''), note)
        WHERE id = ? AND status IN ('pending', 'paid_reported')
      `).run(reviewerId || null, autoNote || "", orderId);
      if (!changed.changes) {
        dbConn.exec("ROLLBACK");
        return { ok: false, reason: "already_processed" };
      }
      const m = settleMembership(dbConn,order.user_id).row;
      if (m.days_remaining + Number(m.last_claim_date === todayKey) + MEMBERSHIP_CONFIG.durationDays > MEMBERSHIP_CONFIG.maxDays)
        throw Error("Thời hạn tối đa là 180 ngày.");
      const nextDays = Math.min(MEMBERSHIP_CONFIG.maxDays, Number(m.days_remaining || 0) + MEMBERSHIP_CONFIG.durationDays);
      const lastClaim = m.last_claim_date === todayKey ? todayKey : addDaysVN(todayKey, -1);
      dbConn.prepare(`
        UPDATE user_memberships
        SET red_rp = red_rp + ?,
            days_remaining = ?,
            last_claim_date = ?,
            total_days_granted = total_days_granted + ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `).run(MEMBERSHIP_CONFIG.instantRedRp, nextDays, lastClaim, MEMBERSHIP_CONFIG.durationDays, order.user_id);
      dbConn.prepare("UPDATE user_memberships SET expires_at=? WHERE user_id=?").run(addDaysVN(lastClaim,nextDays+1),order.user_id);
      logRedRp(dbConn, order.user_id, MEMBERSHIP_CONFIG.instantRedRp, "Kích hoạt Thẻ hội viên RE:SEARCH", `membership_order:${orderId}`);
      dbConn.exec("COMMIT");
    } catch (e) {
      try { dbConn.exec("ROLLBACK"); } catch (_) {}
      throw e;
    }
    try {
      dbConn.prepare(`
        INSERT INTO notifications (user_id, stream, category, title, content, link)
        VALUES (?, 'activity', 'handbook', ?, ?, '#handbook')
      `).run(
        order.user_id,
        "Thẻ hội viên RE:SEARCH đã kích hoạt",
        `Đã nhận ${MEMBERSHIP_CONFIG.instantRedRp.toLocaleString("vi-VN")} RP đỏ và ${MEMBERSHIP_CONFIG.durationDays} ngày hiệu lực.`
      );
    } catch (_) {}
    return { ok: true, order };
  }

  function safeSecretEqual(a, b) {
    const ba = Buffer.from(String(a || ""), "utf8");
    const bb = Buffer.from(String(b || ""), "utf8");
    if (!ba.length || ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  }

  function normalizeTransferText(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function parseWebhookAmount(raw) {
    if (typeof raw === "number" && Number.isFinite(raw)) return Math.floor(raw);
    const cleaned = String(raw ?? "").replace(/,/g, "").replace(/[^0-9.]/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.floor(n) : 0;
  }

  function processBankTransactions(dbConn, txList) {
    const openOrders = dbConn.prepare(`
      SELECT * FROM support_orders
      WHERE status IN ('pending', 'paid_reported')
      ORDER BY id DESC
    `).all();
    let approvedCount = 0;
    let duplicateCount = 0;
    let ignoredCount = 0;
    let failedCount = 0;

    for (const tx of txList) {
      if (!tx || typeof tx !== "object") { ignoredCount++; continue; }
      const rawAmountIn = tx.amount_in !== undefined ? Number(tx.amount_in) : null;
      const direction = String(tx.transferType || tx.type || (rawAmountIn != null ? (rawAmountIn > 0 ? "in" : "out") : "in")).toLowerCase();
      if (direction && direction !== "in" && direction !== "credit") { ignoredCount++; continue; }

      const amount = parseWebhookAmount(tx.transferAmount ?? tx.amount_in ?? tx.amount ?? tx.value ?? 0);
      const rawCombined = [tx.code, tx.content, tx.transaction_content, tx.description, tx.addInfo].filter(Boolean).join(" ");
      const normText = normalizeTransferText(rawCombined);
      const ref = String(tx.referenceCode || tx.reference_number || tx.id || tx.tid || "").trim() || `${Date.now()}_${randomUUID().slice(0, 8)}`;
      const eventKey = `bank:${ref}`;

      const dup = dbConn.prepare("SELECT 1 FROM support_webhook_events WHERE event_key = ?").get(eventKey);
      if (dup) { duplicateCount++; continue; }

      const recordEvent = (orderId, status, extra = {}) => {
        dbConn.prepare(`
          INSERT OR IGNORE INTO support_webhook_events (event_key, order_id, amount_vnd, raw_json)
          VALUES (?, ?, ?, ?)
        `).run(eventKey, orderId || null, amount, JSON.stringify({ ref, amount, status, snippet: rawCombined.slice(0, 120), ...extra }));
      };

      if (!normText) {
        recordEvent(null, "no_content");
        ignoredCount++;
        continue;
      }
      if (!openOrders.length) {
        // Do not permanently ignore early transfers before the order row exists.
        ignoredCount++;
        continue;
      }
      let matchedIdx = -1;
      let transferCode = "";
      for (let i = 0; i < openOrders.length; i++) {
        const candidate = normalizeTransferText(openOrders[i].transfer_code);
        if (candidate && normText.includes(candidate)) {
          matchedIdx = i;
          transferCode = openOrders[i].transfer_code;
          break;
        }
      }
      if (matchedIdx < 0) {
        // Keep eligible for future polls if the matching order arrives slightly later.
        ignoredCount++;
        continue;
      }
      const order = openOrders[matchedIdx];
      if (amount < Number(order.amount_vnd || MEMBERSHIP_CONFIG.amountVnd)) {
        recordEvent(order.id, "amount_too_low", { transferCode, required: Number(order.amount_vnd || MEMBERSHIP_CONFIG.amountVnd) });
        ignoredCount++;
        continue;
      }

      try {
        const result = approveSupportOrderAtomic(dbConn, order.id, null, `Tự động đối soát (${ref})`);
        recordEvent(order.id, result.ok ? "approved" : result.reason, { transferCode });
        if (result.ok) {
          approvedCount++;
          openOrders.splice(matchedIdx, 1);
        } else {
          ignoredCount++;
        }
      } catch (err) {
        failedCount++;
        recordEvent(order.id, "error", { transferCode, error: String(err?.message || err) });
      }
    }
    return { approvedCount, duplicateCount, ignoredCount, failedCount };
  }

  async function syncSepayTransactionsIfConfigured(dbConn, force = false) {
    const apiToken = String(process.env.SUPPORT_SEPAY_API_TOKEN || "").trim();
    if (!apiToken || progression.trial || process.env.SUPPORT_AUTO_APPROVE !== "1") return null;
    const now = Date.now();
    if (!force && now - lastSepaySyncMs < 6000) return null;
    lastSepaySyncMs = now;
    try {
      const res = await fetch("https://my.sepay.vn/userapi/transactions/list?limit=20", {
        headers: { Authorization: `Bearer ${apiToken}`, Accept: "application/json" }
      });
      if (!res.ok) return null;
      const body = await res.json();
      const txs = Array.isArray(body?.transactions) ? body.transactions : (Array.isArray(body?.data) ? body.data : []);
      if (!txs.length) return { approvedCount: 0, duplicateCount: 0, ignoredCount: 0, failedCount: 0 };
      return processBankTransactions(dbConn, txs);
    } catch (_) {
      return null;
    }
  }

  // Automatic bank-transfer webhook (compatible with SePay / Casso / generic JSON)
  if (method === "POST" && (pathName === "/api/handbook/membership/webhook/sepay" || pathName === "/api/handbook/membership/webhook")) {
    if (process.env.SUPPORT_AUTO_APPROVE !== "1" || progression.trial) return error(response,403,"Chỉ duyệt thủ công.");
    const secret = String(process.env.SUPPORT_WEBHOOK_SECRET || "").trim();
    if (!secret) {
      return error(response, 503, "Chưa cấu hình SUPPORT_WEBHOOK_SECRET trên máy chủ.");
    }
    const authHeader = String(request.headers["authorization"] || "").trim();
    const xSecret = String(request.headers["x-webhook-secret"] || request.headers["secure-token"] || request.headers["x-api-key"] || "").trim();
    let querySecret = "";
    try {
      const parsedUrl = new URL(request.url, "http://localhost");
      querySecret = String(parsedUrl.searchParams.get("secret") || parsedUrl.searchParams.get("token") || "").trim();
    } catch (_) {}
    const tokenProvided = authHeader.replace(/^(Apikey|Bearer)\s+/i, "").trim() || xSecret || querySecret;
    if (!safeSecretEqual(tokenProvided, secret)) {
      return error(response, 401, "Webhook secret không hợp lệ.");
    }

    return readJSON(request).then((payload) => {
      const txList = Array.isArray(payload?.data) ? payload.data : [payload];
      const stats = processBankTransactions(db, txList);
      return json(response, 200, { ok: true, ...stats });
    }).catch((err) => error(response, 400, err.message || "Lỗi xử lý webhook."));
  }

  if (method === "POST" && pathName === "/api/handbook/membership/check-payment") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    return (async () => {
      const syncResult = await syncSepayTransactionsIfConfigured(db, true);
      const membership = getMembershipSnapshot(db, user.id);
      return json(response, 200, {
        ok: true,
        syncResult,
        membership,
        progression: progression.enabled ? progression.snapshot(db, user.id) : undefined
      });
    })();
  }

  if (method === "POST" && pathName === "/api/handbook/membership/claim") {
    const user = requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return true;
    return json(response,200,{membership:getMembershipSnapshot(db,user.id),progression:progression.snapshot(db,user.id)});
  }

  if (method === "GET" && pathName === "/api/handbook/membership") {
    const user = requireUser(request, response);
    if (!user) return true;
    const hasOpen = Boolean(db.prepare("SELECT 1 FROM support_orders WHERE user_id = ? AND status IN ('pending', 'paid_reported') LIMIT 1").get(user.id));
    if (hasOpen && process.env.SUPPORT_SEPAY_API_TOKEN) {
      return syncSepayTransactionsIfConfigured(db, false).then(() => {
        const membership = getMembershipSnapshot(db, user.id);
        return json(response, 200, {
          ok: true,
          membership,
          progression: progression.enabled ? progression.snapshot(db, user.id) : undefined
        });
      });
    }
    const membership = getMembershipSnapshot(db, user.id);
    return json(response, 200, {
      ok: true,
      membership,
      progression: progression.enabled ? progression.snapshot(db, user.id) : undefined
    });
  }

  if (method === "POST" && pathName === "/api/handbook/membership/order") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    if (!progression.trial && (!/^\d{6}$/.test(MEMBERSHIP_CONFIG.bankBin) || !/^[A-Z0-9]{5,28}$/i.test(MEMBERSHIP_CONFIG.accountNo) || /^0+$/.test(MEMBERSHIP_CONFIG.accountNo) || !process.env.SUPPORT_ACCOUNT_NAME))
      return error(response,503,"Cửa hàng chưa cấu hình tài khoản nhận ủng hộ.");
    const row = settleMembership(db,user.id).row;
    if (Number(row.days_remaining) + Number(row.last_claim_date === getVNDateKey()) + MEMBERSHIP_CONFIG.durationDays > MEMBERSHIP_CONFIG.maxDays) {
      return error(response, 400, `Thời hạn hội viên tối đa là ${MEMBERSHIP_CONFIG.maxDays} ngày.`);
    }
    const existing = db.prepare(`
      SELECT * FROM support_orders
      WHERE user_id = ? AND status IN ('pending', 'paid_reported')
      ORDER BY id DESC LIMIT 1
    `).get(user.id);
    if (existing) {
      return json(response, 200, { ok: true, order: formatSupportOrder(existing), membership: getMembershipSnapshot(db, user.id) });
    }
    const rnd = randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase();
    const code = `RS${String(user.id).padStart(3, "0")}${rnd}`;
    const info = db.prepare(`
      INSERT INTO support_orders (user_id, transfer_code, amount_vnd, status)
      VALUES (?, ?, ?, 'pending')
    `).run(user.id, code, MEMBERSHIP_CONFIG.amountVnd);
    const created = db.prepare("SELECT * FROM support_orders WHERE id = ?").get(info.lastInsertRowid);
    return json(response, 201, { ok: true, order: formatSupportOrder(created), membership: getMembershipSnapshot(db, user.id) });
  }

  const markPaidMatch = pathName.match(/^\/api\/handbook\/membership\/order\/(\d+)\/mark-paid$/);
  if (method === "POST" && markPaidMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    const orderId = Number(markPaidMatch[1]);
    return readJSON(request).then((body) => {
      const order = db.prepare("SELECT * FROM support_orders WHERE id = ? AND user_id = ?").get(orderId, user.id);
      if (!order) return error(response, 404, "Không tìm thấy yêu cầu ủng hộ.");
      if (order.status !== "pending") return error(response, 400, "Yêu cầu này không ở trạng thái chờ chuyển khoản.");
      const note = String(body?.note || "").trim().slice(0, 200);
      const upd = db.prepare(`
        UPDATE support_orders
        SET status = 'paid_reported', note = ?, user_marked_paid_at = CURRENT_TIMESTAMP
        WHERE id = ? AND status = 'pending'
      `).run(note, orderId);
      if (!upd.changes) return error(response, 409, "Yêu cầu đã được cập nhật trước đó.");
      const autoOn = process.env.SUPPORT_AUTO_APPROVE === "1" && Boolean(String(process.env.SUPPORT_WEBHOOK_SECRET || "").trim());
      return json(response, 200, {
        ok: true,
        membership: getMembershipSnapshot(db, user.id),
        message: autoOn
          ? "Đã ghi nhận thông báo chuyển khoản. Hệ thống sẽ tự động kích hoạt ngay khi nhận được giao dịch."
          : "Đã ghi nhận thông báo chuyển khoản. Quản trị viên sẽ đối soát sớm."
      });
    });
  }

  const cancelOrderMatch = pathName.match(/^\/api\/handbook\/membership\/order\/(\d+)\/cancel$/);
  if (method === "POST" && cancelOrderMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    const orderId = Number(cancelOrderMatch[1]);
    const order = db.prepare("SELECT * FROM support_orders WHERE id = ? AND user_id = ?").get(orderId, user.id);
    if (!order) return error(response, 404, "Không tìm thấy yêu cầu ủng hộ.");
    if (!["pending", "paid_reported"].includes(order.status)) return error(response, 400, "Không thể hủy yêu cầu đã xử lý.");
    const upd = db.prepare("UPDATE support_orders SET status = 'cancelled', reviewed_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN ('pending', 'paid_reported')").run(orderId);
    if (!upd.changes) return error(response, 409, "Không thể hủy yêu cầu đã xử lý.");
    return json(response, 200, { ok: true, membership: getMembershipSnapshot(db, user.id) });
  }

  if (method === "POST" && pathName === "/api/handbook/membership/convert") {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    return readJSON(request).then((body) => {
      const amount = Number(body?.amount);
      if (!Number.isSafeInteger(amount) || amount <= 0) {
        return error(response, 400, "Vui lòng nhập số RP đỏ hợp lệ cần đổi.");
      }
      const row = getOrCreateMembershipRow(db, user.id);
      if (Number(row.red_rp) < amount) {
        return error(response, 400, "Số dư RP đỏ không đủ.");
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        const res = db.prepare("UPDATE user_memberships SET red_rp = red_rp - ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND red_rp >= ?").run(amount, user.id, amount);
        if (!res.changes) throw new Error("Số dư RP đỏ không đủ.");
        logRedRp(db, user.id, -amount, "Đổi sang RP vàng", "red_rp_convert");
        if (progression.enabled && typeof progression.credit === "function") {
          if (!progression.credit(db, user.id, `red_rp_convert:${randomUUID()}`, `Đổi ${amount} RP đỏ sang RP vàng`, 0, amount)) throw Error("Không thể ghi RP vàng.");
        }
        db.exec("COMMIT");
      } catch (e) {
        try { db.exec("ROLLBACK"); } catch (_) {}
        return error(response, 400, e.message || "Không thể đổi RP đỏ.");
      }
      return json(response, 200, {
        ok: true,
        message: `Đã đổi ${amount} RP đỏ sang ${amount} RP vàng.`,
        membership: getMembershipSnapshot(db, user.id),
        progression: progression.enabled ? progression.snapshot(db, user.id) : undefined
      });
    });
  }

  if (method === "GET" && pathName === "/api/handbook/membership/admin/orders") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (user.role !== "admin") return error(response, 403, "Chỉ quản trị viên mới có quyền.");
    const rows = db.prepare(`
      SELECT o.*, u.display_name as displayName, u.email
      FROM support_orders o
      JOIN users u ON u.id = o.user_id
      ORDER BY CASE o.status WHEN 'paid_reported' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END, o.id DESC
      LIMIT 80
    `).all();
    const webhookEvents = db.prepare(`
      SELECT event_key, order_id, amount_vnd, raw_json, created_at
      FROM support_webhook_events
      ORDER BY created_at DESC
      LIMIT 15
    `).all();
    return json(response, 200, {
      ok: true,
      orders: rows.map((r) => ({ ...formatSupportOrder(r), displayName: r.displayName, email: r.email })),
      webhookEvents
    });
  }

  const adminReviewMatch = pathName.match(/^\/api\/handbook\/membership\/admin\/orders\/(\d+)\/review$/);
  if (method === "POST" && adminReviewMatch) {
    const user = requireUser(request, response);
    if (!user || !requireCsrf(request, response, user)) return true;
    if (user.role !== "admin") return error(response, 403, "Chỉ quản trị viên mới có quyền.");
    const orderId = Number(adminReviewMatch[1]);
    return readJSON(request).then((body) => {
      const decision = String(body?.decision || "");
      if (!["approve", "reject"].includes(decision)) return error(response, 400, "Hành động không hợp lệ.");
      const order = db.prepare("SELECT * FROM support_orders WHERE id = ?").get(orderId);
      if (!order) return error(response, 404, "Không tìm thấy đơn.");
      if (!["pending", "paid_reported"].includes(order.status)) return error(response, 400, "Đơn này đã được xử lý trước đó.");

      if (decision === "reject") {
        const upd = db.prepare("UPDATE support_orders SET status = 'rejected', reviewed_at = CURRENT_TIMESTAMP, reviewed_by = ? WHERE id = ? AND status IN ('pending', 'paid_reported')").run(user.id, orderId);
        if (!upd.changes) return error(response, 409, "Đơn này đã được xử lý trước đó.");
        return json(response, 200, { ok: true, message: "Đã từ chối đơn ủng hộ." });
      }

      let approveRes;
      try {
        approveRes = approveSupportOrderAtomic(db, orderId, user.id, "");
      } catch (e) {
        return error(response, 400, e.message || "Không thể duyệt đơn.");
      }
      if (!approveRes.ok) {
        return error(response, 400, "Đơn này đã được duyệt.");
      }
      return json(response, 200, {
        ok: true,
        message: `Đã duyệt đơn ${order.transfer_code}: +${MEMBERSHIP_CONFIG.instantRedRp} RP đỏ và +${MEMBERSHIP_CONFIG.durationDays} ngày hội viên.`,
        membership: user.id === order.user_id ? getMembershipSnapshot(db, user.id) : undefined
      });
    });
  }

  if (method === "GET" && pathName === "/api/handbook/chest/history") {
    const user = requireUser(request, response);
    if (!user) return true;
    const rows = db.prepare(`
      SELECT id, open_mode as openMode, item_key as itemKey, item_name as itemName,
             rarity, quantity, is_converted as isConverted, converted_points as convertedPoints,
             early_mythic as earlyMythic, created_at as createdAt
      FROM chest_open_logs
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 60
    `).all(user.id);
    return json(response, 200, { ok: true, items: rows });
  }

  if (method === "POST" && pathName === "/api/handbook/chest/open") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      const execute = () => {
        const mode = body.mode === "x10" ? "x10" : "x1";
        const rotBanner = getActiveRotatingChestBanner();
        const classicBanner = getActiveExchangeBanner();
        let isRotating = false;
        if (body.pool === "rotating") {
          if (!rotBanner || !rotBanner.isOpen) {
            return error(response, 403, "Rương báu kỳ mới hiện chưa mở (bắt đầu từ 31/12/2026, luân phiên mỗi 40 ngày).");
          }
          isRotating = true;
        } else if (body.pool === "classic") {
          if (!classicBanner || !classicBanner.isOpen) {
            return error(response, 403, "Banner Rương báu này đã kết thúc.");
          }
          isRotating = false;
        } else if (rotBanner && rotBanner.isOpen) {
          isRotating = true;
        } else if (classicBanner && classicBanner.isOpen) {
          isRotating = false;
        } else {
          return error(response, 403, "Hiện không có banner Rương báu nào đang mở.");
        }
        if (
          mode === "x10" &&
          progression.enabled &&
          (progression.has(db, user.id, "onboard:stage10:keys") || progression.has(db, user.id, "onboard:choice:rookie")) &&
          !progression.has(db, user.id, "onboard:stage10:chest")
        ) {
          const streakNow = calculateUserStreak(user.id);
          const maxShields = Math.max(10, streakNow.maxShields || getMaxShieldsForStreak(streakNow.streak || 0));
          const rookieRes = progression.openOnboardingChest(db, user.id, trialTools(db, user.id, maxShields));
          const updatedWallet = getOrCreateChestWallet(db, user.id);
          const syncedShields = reconcileUserShields(db, user.id, maxShields);
          return json(response, 200, {
            ok: true,
            pool: isRotating ? "rotating" : "classic",
            mode: "x10",
            keyCost: 10,
            rookieSpecialChest: true,
            keysCount: updatedWallet.keys_count || 0,
            shields: syncedShields,
            maxShields,
            guaranteeStatus: getGuaranteeStatus(db, user.id, updatedWallet),
            exchangeBanner: getExchangeBannerForUser(db, user.id),
            rotatingChest: getRotatingChestStateForUser(db, user.id, updatedWallet),
            results: rookieRes.rewards,
            inventory: getFormattedUserInventory(db, user.id)
          });
        }
        const keyCost = mode === "x10" ? 9 : 1;
        const rollCount = mode === "x10" ? 10 : 1;

        const wallet = getOrCreateChestWallet(db, user.id);
        if ((wallet.keys_count || 0) < keyCost) {
          return error(response, 400, `Bạn cần ${keyCost} chìa khóa để mở (hiện có ${wallet.keys_count || 0} chìa).`);
        }

        const deductRes = db.prepare(`
          UPDATE user_chest_wallet
          SET keys_count = keys_count - ?,
              total_opened = total_opened + ?,
              rot_total_opened = rot_total_opened + ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ? AND keys_count >= ?
        `).run(keyCost, rollCount, isRotating ? rollCount : 0, user.id, keyCost);
        if (!deductRes || deductRes.changes === 0) {
          return error(response, 400, "Không đủ chìa khóa để mở rương.");
        }

        const userRow = db.prepare("SELECT id, role FROM users WHERE id = ?").get(user.id);
        const streakNow = calculateUserStreak(user.id);
        const maxShields = streakNow.maxShields || getMaxShieldsForStreak(streakNow.streak || 0);
        const results = [];
        let monthOpened = Number(wallet.month_opened || 0);
        let pity10 = Number(isRotating ? (wallet.rot_pity_10 || 0) : (wallet.pity_10 || 0));
        let pityMythic = Number(isRotating ? (wallet.rot_pity_90 || 0) : (wallet.pity_50 || 0));
        const mythicLimit = isRotating ? ROTATING_CHEST_PITY_LIMIT : 50;
        const mythicTokenKey = isRotating ? rotBanner.tokenItemKey : "mythic_mushroom";

        for (let i = 0; i < rollCount; i++) {
          monthOpened += 1;
          pity10 += 1;
          pityMythic += 1;

          const rollOptions = { mythicItemKey: mythicTokenKey };
          if (pityMythic >= mythicLimit) {
            rollOptions.exactItemKey = mythicTokenKey;
          } else if (pity10 >= 10) {
            rollOptions.minRarity = "epic";
          } else if (pity10 < 7) {
            rollOptions.suppressEarlyEpic = true;
          }

          const picked = rollWeightedReward(rollOptions);
          const reward = processChestRollForUser(db, user.id, picked, userRow, { maxShields, source:"chest:"+(wallet.total_opened+i+1) });

          if (reward.rarity === "epic" || reward.rarity === "legendary" || reward.rarity === "mythic") {
            pity10 = 0;
          }
          if (reward.rarity === "mythic") {
            pityMythic = 0;
          }

          db.prepare(`
            INSERT INTO chest_open_logs (user_id, open_mode, item_key, item_name, rarity, quantity, is_converted, converted_points, early_mythic)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(user.id, mode, reward.itemKey, reward.name, reward.rarity, reward.quantity || 1, reward.isConverted ? 1 : 0, reward.convertedPoints || 0, Number(reward.rarity === "mythic" && !rollOptions.exactItemKey));

          results.push(reward);
        }

        if (isRotating) {
          db.prepare(`
            UPDATE user_chest_wallet
            SET month_opened = ?, rot_pity_10 = ?, rot_pity_90 = ?, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
          `).run(monthOpened, pity10, pityMythic, user.id);
        } else {
          db.prepare(`
            UPDATE user_chest_wallet
            SET pity_counter = ?, month_opened = ?, pity_10 = ?, pity_50 = ?, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
          `).run(pity10, monthOpened, pity10, pityMythic, user.id);
        }

        const updatedWallet = getOrCreateChestWallet(db, user.id);
        recordSpecialQuestProgress(db, user.id, "chest_open", rollCount, `${updatedWallet.total_opened}`);
        for (const result of results) {
          if (!result.isConverted && (result.rarity === "rare" || result.rarity === "epic") && result.itemKey !== "trial_decor" && result.itemKey !== "study_bg") {
            recordSpecialQuestProgress(db, user.id, "rare_chest", 1, `${updatedWallet.total_opened}:${result.itemKey}:${results.indexOf(result)}`, { itemKey: result.itemKey, rarity: result.rarity });
          }
        }
        const syncedShields = reconcileUserShields(db, user.id, maxShields);

        return json(response, 200, {
          ok: true,
          pool: isRotating ? "rotating" : "classic",
          mode,
          keyCost,
          keysCount: updatedWallet.keys_count || 0,
          shields: syncedShields,
          maxShields,
          guaranteeStatus: getGuaranteeStatus(db, user.id, updatedWallet),
          exchangeBanner: getExchangeBannerForUser(db, user.id),
          rotatingChest: getRotatingChestStateForUser(db, user.id, updatedWallet),
          results,
          inventory: getFormattedUserInventory(db, user.id)
        });
      };
      return progression.enabled ? progression.atomic(db,execute) : execute();
    })();
  }

  if (method === "POST" && pathName === "/api/handbook/inventory/use") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      const invId = Number(body.inventoryId);
      if (!invId) return error(response, 400, "Vật phẩm không hợp lệ.");

      purgeExpiredInventory(db, user.id);
      const item = db.prepare("SELECT * FROM user_inventory WHERE id = ? AND user_id = ?").get(invId, user.id);
      if (!item) return error(response, 404, "Không tìm thấy vật phẩm trong kho vật phẩm hoặc đã hết hạn.");

      if (item.category === "the_diem") {
        const alreadyActive = progression.enabled ? db.prepare("SELECT id FROM user_inventory WHERE user_id=? AND item_key GLOB ? AND activated_at IS NOT NULL AND remaining_bonus>0").get(user.id,item.item_key.slice(0,-1)+"*") : db.prepare(`
          SELECT id FROM user_inventory
          WHERE user_id = ? AND category = 'the_diem' AND activated_at IS NOT NULL AND remaining_bonus > 0
        `).get(user.id);
        if (alreadyActive && alreadyActive.id !== item.id) {
          return error(response, 400, "Bạn đang kích hoạt một Thẻ nhân đôi khác. Hãy dùng hết trước khi bật thẻ mới.");
        }
        const nowIso = new Date().toISOString();
        db.prepare("UPDATE user_inventory SET activated_at = ? WHERE id = ?").run(nowIso, item.id);
        return json(response, 200, { ok: true, message: `Đã kích hoạt ${ITEM_METADATA[item.item_key]?.name || "Thẻ nhân đôi điểm"}!`, inventory: getFormattedUserInventory(db, user.id) });
      }

      if (["pet_claim","shelf_claim"].includes(item.item_key)) {
        const meta = JSON.parse(item.meta_json);
        progression.atomic(db, () => {
          if (item.item_key === "pet_claim") {
            const result = db.prepare("UPDATE companion_draws SET activated=1 WHERE user_id=? AND turn=? AND pet=? AND activated=0")
              .run(user.id,meta.turn,meta.pet);
            if (!result.changes) throw Error("Thú cưng đã được kích hoạt.");
          } else {
            const offer = shelfOffers.find(o=>o.key===meta.offerKey && ["plant","bookmark"].includes(o.category));
            if (!offer) throw Error("Vật phẩm không hợp lệ.");
            db.prepare("INSERT INTO shelf_purchases(user_id,sku,qty) VALUES(?,?,1) ON CONFLICT(user_id,sku) DO UPDATE SET qty=qty+1").run(user.id,offer.key);
          }
          if (!db.prepare("DELETE FROM user_inventory WHERE id=? AND user_id=?").run(item.id,user.id).changes) throw Error("Đã sử dụng.");
        });
        return json(response,200,{ok:true,message:"Đã kích hoạt vật phẩm.",inventory:getFormattedUserInventory(db,user.id)});
      }

      if (item.item_key === "study_bg" || item.item_key === "mythic_study_bg") {
        let meta = {};
        try { meta = JSON.parse(item.meta_json || "{}"); } catch { meta = {}; }
        const bgKey = String(meta.bgKey || "").trim();
        if (bgKey) {
          progression.atomic(db, () => {
            db.prepare("INSERT OR IGNORE INTO user_study_backgrounds (user_id, bg_key) VALUES (?, ?)").run(user.id, bgKey);
            const sql = item.quantity > 1 ? "UPDATE user_inventory SET quantity=quantity-1" : "DELETE FROM user_inventory";
            if (!db.prepare(sql + " WHERE id=? AND user_id=? AND activated_at IS NULL").run(item.id, user.id).changes) {
              throw Error("Vật phẩm đã được sử dụng.");
            }
          });
        }
        const unlockedBgs = db.prepare("SELECT bg_key FROM user_study_backgrounds WHERE user_id = ?").all(user.id).map(r => r.bg_key);
        return json(response, 200, {
          ok: true,
          consumed: true,
          applyStudyBg: meta,
          unlockedStudyBackgrounds: unlockedBgs,
          message: `Đã kích hoạt ảnh nền phòng tự học: ${meta.bgName || "Mới"}.`,
          inventory: getFormattedUserInventory(db, user.id)
        });
      }

      if (item.item_key === "shop_decor" && !item.activated_at) {
        let meta = {};
        try { meta = JSON.parse(item.meta_json || "{}"); } catch { meta = {}; }
        const offer = shelfOffers.find(o => o.key === meta.offerKey && ["studio", "wallpaper"].includes(o.category));
        if (!offer) return error(response, 400, "Vật phẩm trang trí không hợp lệ.");
        progression.atomic(db, () => {
          db.prepare("INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, 1) ON CONFLICT(user_id, sku) DO UPDATE SET qty = 1").run(user.id, offer.key);
          const sql = item.quantity > 1 ? "UPDATE user_inventory SET quantity=quantity-1" : "DELETE FROM user_inventory";
          if (!db.prepare(sql + " WHERE id=? AND user_id=? AND activated_at IS NULL").run(item.id, user.id).changes) {
            throw Error("Vật phẩm đã được sử dụng.");
          }
        });
        return json(response, 200, {
          ok: true,
          consumed: true,
          message: `Đã kích hoạt vĩnh viễn: ${meta.name || offer.name}!`,
          collection: collectionState(db, user.id),
          inventory: getFormattedUserInventory(db, user.id)
        });
      }

      if (item.item_key === "trial_decor" && !item.activated_at) {
        const meta = JSON.parse(item.meta_json);
        const {decorType, itemId, durationDays, permanent} = meta;
        const allBannerRewards = [...EXCHANGE_BANNER_CATALOG, ...ROTATING_CHEST_CATALOG].flatMap(b => b.rewards || []);
        const validDecor = DECOR_TRIAL_POOL.some(d=>d.decorType===decorType && d.itemId===itemId)
          || allBannerRewards.some(r => r.decorType === decorType && r.decorId === itemId);
        if (!validDecor || (!permanent && ![1,3,7].includes(durationDays))) return error(response,400,"Thẻ không hợp lệ.");
        const current = db.prepare("SELECT expires_at FROM user_limited_items WHERE user_id=? AND item_type=? AND item_id=?").get(user.id,decorType,itemId);
        if(current && (!current.expires_at || current.expires_at.startsWith("2099-")))
          return error(response,400,"Bạn đã có món này vĩnh viễn. Thẻ vẫn còn trong Kho vật phẩm.");
        const until = permanent ? "2099-12-31T23:59:59.000Z" :
          new Date(Math.max(Date.now(), Date.parse(current?.expires_at)||0)+durationDays*86400000).toISOString();
        progression.atomic(db,()=>{
          db.prepare(`INSERT INTO user_limited_items(user_id,item_type,item_id,unlocked_at,expires_at)
            VALUES(?,?,?,CURRENT_TIMESTAMP,?) ON CONFLICT(user_id,item_type,item_id)
            DO UPDATE SET expires_at=excluded.expires_at`).run(user.id,decorType,itemId,until);
          const sql = item.quantity>1 ? "UPDATE user_inventory SET quantity=quantity-1" : "DELETE FROM user_inventory";
          if(!db.prepare(sql+" WHERE id=? AND user_id=? AND activated_at IS NULL").run(item.id,user.id).changes) throw Error("Thẻ đã dùng.");
        });
        return json(response,200,{ok:true, consumed:true, message:"Đã mở khóa "+meta.decorName,
          inventory:getFormattedUserInventory(db,user.id)});
      }

      return error(response, 400, "Vật phẩm này được tự động dùng hoặc kích hoạt trong Đấu trường / Chuỗi.");
    })();
  }

  if (method === "POST" && pathName === "/api/handbook/test/grant-keys") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!isAdmin(user)) return error(response, 403, "Chỉ Quản trị viên mới có quyền cấp chìa khóa thử nghiệm.");
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      const count = Math.min(50, Math.max(1, Number(body.keys) || 10));
      getOrCreateChestWallet(db, user.id);
      db.prepare("UPDATE user_chest_wallet SET keys_count = keys_count + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?").run(count, user.id);
      const w = getOrCreateChestWallet(db, user.id);
      return json(response, 200, { ok: true, keysCount: w.keys_count, message: `Đã cộng +${count} chìa khóa thử nghiệm.` });
    })();
  }

  if (method === "POST" && pathName === "/api/handbook/exchange/redeem") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      const rewardKey = String(body.rewardKey || "").trim();
      const isRotating = body.pool === "rotating";
      const banner = isRotating ? getActiveRotatingChestBanner() : getActiveExchangeBanner();
      if (!banner.isOpen) {
        return error(
          response,
          403,
          isRotating
            ? `Sự kiện đổi thưởng ${banner.name} hiện chưa mở (bắt đầu từ 31/12/2026, luân phiên mỗi 40 ngày).`
            : (banner.status === "ended"
              ? "Sự kiện Đổi thưởng Thảo nguyên kỳ bí đã kết thúc (chỉ mở từ 01/12/2026 đến 30/12/2026)."
              : "Sự kiện Đổi thưởng Thảo nguyên kỳ bí chỉ mở từ 01/12/2026 đến 30/12/2026.")
        );
      }
      const targetReward = banner.rewards.find(r => r.rewardKey === rewardKey);
      if (!targetReward) return error(response, 400, "Phần thưởng không hợp lệ trong kỳ banner hiện tại.");

      const redeemedRows = db.prepare("SELECT reward_key FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").all(user.id, banner.bannerKey);
      const redeemedSet = new Set(redeemedRows.map(r => r.reward_key));
      if (isBannerRewardAlreadyOwned(db, user.id, targetReward, redeemedSet)) {
        return error(response, 400, "Bạn đã sở hữu hoặc đã đổi phần thưởng này rồi.");
      }

      const cost = Number(targetReward.cost || 1);
      const reqTokenKey = banner.tokenItemKey || "mythic_mushroom";
      const reqTokenName = banner.tokenName || "Nấm thần kỳ";
      let atomicErr = "";
      try {
        progression.atomic(db, () => {
          const ins = db.prepare("INSERT OR IGNORE INTO user_banner_redemptions (user_id, banner_key, reward_key) VALUES (?, ?, ?)")
            .run(user.id, banner.bannerKey, rewardKey);
          if (!ins.changes) {
            throw new Error("Bạn đã sở hữu hoặc đã đổi phần thưởng này rồi.");
          }
          const tokenCount = getUserItemCount(db, user.id, reqTokenKey);
          if (tokenCount < cost) {
            throw new Error(`Bạn cần ${cost} ${reqTokenName} để đổi phần thưởng này (hiện có ${tokenCount}).`);
          }
          let toDeduct = cost;
          const tokenRows = db.prepare("SELECT id, quantity FROM user_inventory WHERE user_id = ? AND item_key = ? AND quantity > 0 ORDER BY id ASC").all(user.id, reqTokenKey);
          for (const r of tokenRows) {
            if (toDeduct <= 0) break;
            const take = Math.min(toDeduct, r.quantity);
            if (r.quantity - take <= 0) {
              db.prepare("DELETE FROM user_inventory WHERE id = ?").run(r.id);
            } else {
              db.prepare("UPDATE user_inventory SET quantity = quantity - ? WHERE id = ?").run(take, r.id);
            }
            toDeduct -= take;
          }
          if (targetReward.decorType && targetReward.decorId) {
            addInventoryStackItem(db, user.id, "trial_decor", 4, 1, {
              rarity: "mythic",
              meta: {
                decorType: targetReward.decorType,
                itemId: targetReward.decorId,
                decorName: targetReward.name,
                durationDays: 0,
                permanent: true
              }
            });
          } else if (targetReward.bgKey) {
            addInventoryStackItem(db, user.id, "study_bg", 1, 1, {
              rarity: "mythic",
              meta: {
                bgKey: targetReward.bgKey,
                bgName: targetReward.name,
                imageUrl: targetReward.imageUrl || "",
                cssBg: targetReward.cssBg || "",
                permanent: true
              }
            });
          }
        });
      } catch (e) {
        atomicErr = e.message || "Không thể đổi phần thưởng.";
      }
      if (atomicErr) return error(response, 400, atomicErr);

      return json(response, 200, {
        ok: true,
        message: `Đã đổi thành công: ${targetReward.name}. Hãy vào Kho vật phẩm → Trang trí để kích hoạt!`,
        exchangeBanner: getExchangeBannerForUser(db, user.id),
        rotatingChest: getRotatingChestStateForUser(db, user.id),
        inventory: getFormattedUserInventory(db, user.id)
      });
    })();
  }

  const giftClaimMatch = pathName.match(/^\/api\/handbook\/gifts\/(\d+)\/claim$/);
  if (method === "POST" && giftClaimMatch) {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!requireCsrf(request, response, user)) return true;
    const giftId = Number(giftClaimMatch[1]);

    db.exec("BEGIN IMMEDIATE");
    try {
      const result = claimHandbookGift(db, user, giftId, calculateUserStreak);
      db.exec("COMMIT");
      if (result.notFound) return error(response, 404, "Không tìm thấy phần quà dành cho bạn.");
      return json(response, 200, result);
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (_) { }
      console.error("[Handbook Gift Claim Error]", err);
      return error(response, 500, "Không thể nhận quà lúc này. Vui lòng thử lại.");
    }
  }

  if (method === "POST" && pathName === "/api/handbook/test/reset-mythics") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!isAdmin(user)) return error(response, 403, "Chỉ Quản trị viên mới có quyền reset Cực phẩm.");
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      const isRotating = body.pool === "rotating";
      getOrCreateChestWallet(db, user.id);
      if (isRotating) {
        const rotBanner = getActiveRotatingChestBanner();
        db.prepare("DELETE FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").run(user.id, rotBanner.bannerKey);
        db.prepare(`
          UPDATE user_chest_wallet
          SET rot_pity_10 = 0, rot_pity_90 = 0, updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).run(user.id);
        return json(response, 200, { ok: true, message: `Đã reset bảo chứng 90 lượt, mốc 10 lượt và đổi thưởng kỳ ${rotBanner.name}!` });
      }
      const banner = getActiveExchangeBanner();
      db.prepare("DELETE FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").run(user.id, banner.bannerKey);
      db.prepare(`
        UPDATE user_chest_wallet
        SET month_opened = 0, pity_10 = 0, pity_50 = 0, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `).run(user.id);
      return json(response, 200, { ok: true, message: "Đã reset mốc quay Cực phẩm (50 lượt), mốc 10 lượt và đổi thưởng Thảo nguyên kỳ bí!" });
    })();
  }

  return false;
}

function resolveGiftItemDisplay(rewardKind, itemKey, level = 1, rpAmount = 0) {
  if (rewardKind === "keys") {
    return { dbRewardKind: "keys", itemKey: "keys", level: 1, itemName: "Chìa khoá", isRpCoin: false, rpAmount: 0 };
  }
  if (rewardKind === "rp" || itemKey === "rp_coin") {
    const amt = Math.min(99999, Math.max(1, parseInt(rpAmount, 10) || 1));
    return { dbRewardKind: "item", itemKey: "rp_coin", level: 1, itemName: "RP vàng", isRpCoin: true, rpAmount: amt };
  }
  const meta = ITEM_METADATA[itemKey];
  if (!meta) return null;
  const lv = Math.min(3, Math.max(1, parseInt(level, 10) || 1));
  const leveledKeys = new Set(["arena_hourglass", "arena_eye", "arena_cloak"]);
  let itemName = meta.name;
  if (leveledKeys.has(itemKey) && lv > 1) {
    const roman = lv === 3 ? "III" : "II";
    itemName = `${meta.name} (Cấp ${roman})`;
  }
  return {
    dbRewardKind: "item",
    itemKey,
    level: leveledKeys.has(itemKey) ? lv : (itemKey.startsWith("double_") ? Number(itemKey.slice(-1)) : 1),
    itemName,
    isRpCoin: false,
    rpAmount: 0
  };
}

function createHandbookGiftClaim(db, {
  targetUserId,
  actorId = null,
  rewardKind = "keys",
  itemKey = null,
  level = 1,
  quantity = 1,
  rpAmount = 0,
  mailTitle = null,
  mailBody = null,
  mailSource = "system"
}) {
  const effectiveRp = rewardKind === "rp" || itemKey === "rp_coin"
    ? Math.min(99999, Math.max(1, parseInt(rpAmount || quantity, 10) || 1))
    : 0;
  const qty = effectiveRp > 0
    ? effectiveRp
    : Math.min(999, Math.max(1, parseInt(quantity, 10) || 1));
  const resolved = resolveGiftItemDisplay(rewardKind, itemKey, level, effectiveRp);
  if (!resolved) {
    throw new Error("Vật phẩm tặng không hợp lệ.");
  }
  const ctaLabel = resolved.isRpCoin
    ? `Nhận ${resolved.rpAmount} RP vàng`
    : `Nhận x${qty} ${resolved.itemName}`;
  const cleanTitle = (typeof mailTitle === "string" && mailTitle.trim())
    ? mailTitle.trim().slice(0, 160)
    : "Quà tặng từ RE:SEARCH";
  const cleanBody = (typeof mailBody === "string" && mailBody.trim())
    ? mailBody.trim().slice(0, 600)
    : "Phần thưởng đã được chuyển tới hòm thư của bạn.";
  const cleanSource = typeof mailSource === "string" && mailSource.trim() ? mailSource.trim() : "system";

  const info = db.prepare(`
    INSERT INTO admin_gift_claims (
      user_id, actor_id, reward_kind, item_key, level, quantity, item_name, cta_label,
      mail_title, mail_body, mail_source, rp_amount
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    targetUserId,
    actorId || null,
    resolved.dbRewardKind,
    resolved.itemKey,
    resolved.level,
    qty,
    resolved.itemName,
    ctaLabel,
    cleanTitle,
    cleanBody,
    cleanSource,
    resolved.rpAmount
  );

  return {
    id: Number(info.lastInsertRowid),
    userId: targetUserId,
    rewardKind: resolved.dbRewardKind,
    itemKey: resolved.itemKey,
    level: resolved.level,
    quantity: qty,
    rpAmount: resolved.rpAmount,
    itemName: resolved.itemName,
    ctaLabel,
    mailTitle: cleanTitle,
    mailBody: cleanBody,
    mailSource: cleanSource
  };
}

function claimHandbookGift(db, user, giftId, calculateUserStreakFn) {
  const claim = db.prepare("SELECT * FROM admin_gift_claims WHERE id = ? AND user_id = ? AND COALESCE(is_deleted, 0) = 0").get(giftId, user.id);
  if (!claim) return { notFound: true };
  if (claim.claimed_at) {
    const wallet = getOrCreateChestWallet(db, user.id);
    return {
      ok: true,
      alreadyClaimed: true,
      message: `Bạn đã ${claim.cta_label.toLowerCase()} trước đó rồi.`,
      claim,
      keysCount: wallet.keys_count || 0,
      inventory: getFormattedUserInventory(db, user.id)
    };
  }

  const qty = Math.max(1, Number(claim.quantity) || 1);
  const lv = Math.max(1, Number(claim.level) || 1);
  const meta = ITEM_METADATA[claim.item_key] || {};
  const isRpCoin = claim.item_key === "rp_coin" || Number(claim.rp_amount) > 0;
  const rpVal = isRpCoin ? Math.max(1, Number(claim.rp_amount) || qty) : 0;

  if (claim.reward_kind === "keys") {
    getOrCreateChestWallet(db, user.id);
    db.prepare("UPDATE user_chest_wallet SET keys_count = keys_count + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?")
      .run(qty, user.id);
  } else if (isRpCoin) {
    if (progression.enabled) {
      progression.credit(db, user.id, "mail:" + claim.id, claim.mail_title || "Quà từ hòm thư", 0, rpVal);
    } else {
      grantActivityPointsWithDouble(db, user.id, "admin_gift_points", Math.max(1, Math.round(rpVal / 5)), "handbook", claim.id, `${claim.mail_title || "Quà từ hòm thư"}: +${rpVal} RP`);
    }
  } else if (claim.item_key === "blind_ticket" || claim.item_key === "limited_ticket") {
    const sku = claim.item_key === "limited_ticket" ? "blind_limited" : "blind_tickets_bonus";
    db.prepare(`
      INSERT INTO shelf_purchases(user_id, sku, qty) VALUES(?, ?, ?)
      ON CONFLICT(user_id, sku) DO UPDATE SET qty = coalesce(qty, 0) + excluded.qty
    `).run(user.id, sku, qty);
  } else if (claim.item_key && claim.item_key.startsWith("pts_")) {
    const unitPts = parseInt(claim.item_key.split("_")[1], 10) || 1;
    const totalPts = unitPts * qty;
    if (progression.enabled) progression.credit(db,user.id,"gift:"+claim.id,"Quà tặng từ RE:SEARCH",0,totalPts*progression.rate);
    else grantActivityPointsWithDouble(db, user.id, "admin_gift_points", totalPts, "handbook", claim.id, `Quà tặng từ RE:SEARCH: +${totalPts}đ`);
  } else if (claim.item_key && claim.item_key.startsWith("shield_")) {
    const streakInfo = typeof calculateUserStreakFn === "function" ? calculateUserStreakFn(user.id) : { streak: 0 };
    const maxShields = streakInfo.maxShields || getMaxShieldsForStreak(streakInfo.streak || 0);
    grantShieldWithCapacity(
      db,
      user.id,
      claim.item_key,
      lv,
      meta.durationDays || null,
      meta.rarity || "common",
      maxShields,
      qty,
      claim.mail_title || "Quà tặng từ RE:SEARCH"
    );
  } else if (claim.item_key) {
    const extra = { rarity: meta.rarity || "common", meta: {} };
    if (claim.item_key === "arena_hourglass") extra.meta.freezeSeconds = lv * 5;
    else if (claim.item_key === "arena_eye") extra.meta.charges = lv === 3 ? 5 : (lv === 2 ? 3 : 1);
    else if (claim.item_key === "arena_cloak") extra.meta.fixLimit = lv;
    else if (claim.item_key.startsWith("double_")) extra.bonusCap = meta.bonusCap || (lv * 5);

    if (meta.category === "the_diem") {
      for (let i = 0; i < qty; i++) {
        addInventoryStackItem(db, user.id, claim.item_key, lv, 1, extra);
      }
    } else {
      addInventoryStackItem(db, user.id, claim.item_key, lv, qty, extra);
    }
  }

  db.prepare("UPDATE admin_gift_claims SET claimed_at = CURRENT_TIMESTAMP WHERE id = ?").run(claim.id);
  const wallet = getOrCreateChestWallet(db, user.id);
  return {
    ok: true,
    alreadyClaimed: false,
    message: isRpCoin ? `Đã nhận ${rpVal} RP vàng!` : `Đã nhận thành công x${qty} ${claim.item_name}!`,
    claim: { ...claim, claimed_at: new Date().toISOString() },
    keysCount: wallet.keys_count || 0,
    inventory: getFormattedUserInventory(db, user.id)
  };
}

function claimAllHandbookGifts(db, user, calculateUserStreakFn) {
  const pending = db.prepare(`
    SELECT id FROM admin_gift_claims
    WHERE user_id = ? AND claimed_at IS NULL AND COALESCE(is_deleted, 0) = 0
    ORDER BY id ASC
  `).all(user.id);
  const claimedIds = [];
  for (const row of pending) {
    const res = claimHandbookGift(db, user, row.id, calculateUserStreakFn);
    if (res && res.ok && !res.alreadyClaimed) {
      claimedIds.push(row.id);
    }
  }
  const wallet = getOrCreateChestWallet(db, user.id);
  return {
    ok: true,
    claimedCount: claimedIds.length,
    claimedIds,
    message: claimedIds.length > 0
      ? `Đã nhận tất cả ${claimedIds.length} thư thưởng!`
      : "Không có vật phẩm nào chưa nhận trong hòm thư.",
    keysCount: wallet.keys_count || 0,
    inventory: getFormattedUserInventory(db, user.id)
  };
}

function ownedNamecardPets(db, uid) {
  return db.prepare("SELECT DISTINCT pet FROM companion_draws WHERE user_id=? AND activated=1 ORDER BY pet")
    .all(uid).map(({pet}) => PETS[pet]).filter(Boolean);
}

module.exports = {
  membershipActive,
  ownedNamecardPets,
  studioSets,
  trialTools,
  DAILY_TASKS_CONFIG,
  STUDY_WALLPAPER_CATALOG,
  ITEM_METADATA,
  initHandbookTables,
  recordSpecialQuestProgress,
  getMaxShieldsForStreak,
  reconcileUserShields,
  grantShieldWithCapacity,
  grantStudyBlocks,
  recordDailyTaskProgress,
  applyActiveDoubleBonus,
  grantActivityPointsWithDouble,
  getMonthlyEnergyCalendar,
  getStreakRestoreGap,
  getInventoryShieldsCount,
  consumeSoonestInventoryShield,
  getFormattedUserInventory,
  getSpecialQuestCycle,
  rerollSpecialQuestCycle,
  getActiveExchangeBanner,
  getActiveRotatingChestBanner,
  awardArenaPhasePoints,
  createHandbookGiftClaim,
  claimHandbookGift,
  claimAllHandbookGifts,
  handleHandbookApi
};
