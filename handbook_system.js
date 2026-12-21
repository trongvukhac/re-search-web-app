const progression = require("./progression.cjs");

const VN_TZ = "Asia/Ho_Chi_Minh";

function getVNDateKey(dateObj = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: VN_TZ }).format(dateObj);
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

const DAILY_TASKS_CONFIG = progression.enabled ? [
  { key: "login", label: "Đăng nhập", energy: 5, points: 1, maxEnergyPerDay: 5, space: "chung" },
  { key: "light_streak", label: "Thắp sáng chuỗi", energy: 10, points: 1, maxEnergyPerDay: 10, space: "chung" },
  { key: "read_post", label: "Đọc bài đăng (1 phút)", energy: 10, points: 1, maxEnergyPerDay: 10, space: "dien_dan" },
  { key: "read_doc", label: "Đọc tài liệu (1 phút)", energy: 10, points: 1, maxEnergyPerDay: 10, space: "dien_dan" },
  { key: "create_post", label: "Đăng bài thảo luận", energy: 35, points: 3, maxEnergyPerDay: 35, contribEventType: "post_created", space: "dien_dan" },
  { key: "reply_post", label: "Phản hồi bài đăng", energy: 30, points: 2, maxEnergyPerDay: 30, contribEventType: "response_created", space: "dien_dan" },
  { key: "study_25m", label: "Tự học 25 phút", energy: 35, points: 2, maxEnergyPerDay: 35, contribEventType: "study_session", space: "tu_hoc" },
  { key: "arena_play", label: "Tham gia 1 lượt thi đấu trường", energy: 20, points: 2, maxEnergyPerDay: 20, space: "chung" },
  { key: "active_60m", label: "Hoạt động 60 phút", energy: 65, points: 4, maxEnergyPerDay: 65, space: "chung" }
] : [
  { key: "login", label: "Đăng nhập", energy: 5, points: 0, maxEnergyPerDay: 5, maxPointsPerDay: 0, space: "chung" },
  { key: "light_streak", label: "Thắp sáng chuỗi", energy: 10, points: 0, maxEnergyPerDay: 10, maxPointsPerDay: 0, space: "chung" },
  { key: "read_post", label: "Đọc bài đăng (1 phút)", energy: 10, points: 0, maxEnergyPerDay: 10, maxPointsPerDay: 0, space: "dien_dan" },
  { key: "read_doc", label: "Đọc tài liệu (1 phút)", energy: 10, points: 0, maxEnergyPerDay: 10, maxPointsPerDay: 0, space: "dien_dan" },
  { key: "create_post", label: "Đăng bài thảo luận", energy: 35, points: 3, maxEnergyPerDay: 35, maxPointsPerDay: 6, contribEventType: "post_created", space: "dien_dan" },
  { key: "reply_post", label: "Phản hồi bài đăng", energy: 30, points: 2, maxEnergyPerDay: 30, maxPointsPerDay: 4, contribEventType: "response_created", space: "dien_dan" },
  { key: "study_25m", label: "Tự học 25 phút", energy: 35, points: 2, maxEnergyPerDay: 35, maxPointsPerDay: 2, contribEventType: "study_session", space: "tu_hoc" },
  { key: "arena_play", label: "Tham gia 1 lượt thi đấu trường", energy: 20, points: 0, maxEnergyPerDay: 20, maxPointsPerDay: 0, space: "chung" },
  { key: "active_60m", label: "Hoạt động 60 phút", energy: 65, points: 0, maxEnergyPerDay: 65, maxPointsPerDay: 0, space: "chung" }
];

const onceDaily = new Set(["login","light_streak","read_post","read_doc"]);
const timedTasks = new Set(["study_25m","active_60m"]);
const DAILY_TASK_MAP = new Map(DAILY_TASKS_CONFIG.map(t => [t.key, t]));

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
  if (progression.enabled && !reward.tier) {
    const single = { special_chest_item: questData.rarity === "epic" ? 5 : 3, chest_opens: 4, meeting_room: 2, shelf_books: 2, submit_reference: 2 };
    const tier = single[quest.key] || (quest.targets.length === 1 ? 1 : 1 + Math.round(4 * quest.targets.indexOf(cycle.target) / (quest.targets.length - 1)));
    const pools = [["arena_lamp","arena_loupe_1"], ["arena_lamp","arena_hammer"], ["arena_hammer","double_xp_1","double_rp_1","keys"], ["arena_hammer","arena_eye","arena_cloak"], ["double_xp_2","double_rp_2","arena_eye","arena_cloak"]];
    const pool = pools[tier-1];
    const itemKey = pool[Math.floor(Math.random()*pool.length)];
    reward = { type:"item", tier, rp:[10,20,30,50,75][tier-1], itemKey, level: itemKey.endsWith("_2") && itemKey.startsWith("double_") ? 2 : 1, rarity: ITEM_METADATA[itemKey]?.rarity || "rare" };
    db.prepare("UPDATE special_quest_cycles SET reward_json=? WHERE cycle_key=?").run(JSON.stringify(reward),cycleKey);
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
  if(progression.enabled && (!progression.has(db,userId,"intro:explore") || progression.totals(db,userId).level < 15)) return {ok:false};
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
      if (progression.credit(db,userId,"special:"+quest.cycle_key,"Nhiệm vụ đặc biệt · Mức "+reward.tier,0,reward.rp)) {
        const tools = trialTools(db,userId);
        if (reward.itemKey==="keys") tools.keys(3);
        else tools.item(reward.itemKey);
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
    bannerImageUrl: "/public/assets/banners/thao-nguyen-ky-bi.webp",
    rewards: [
      { rewardKey: "frame", name: "Thảo nguyên kỳ bí", subLabel: "Khung thẻ tên", decorType: "frame", decorId: "thao_nguyen_ky_bi", cost: 1 },
      { rewardKey: "cover", name: "Thảo nguyên kỳ bí", subLabel: "Ảnh bìa thẻ tên", decorType: "cover", decorId: "thao_nguyen_ky_bi", imageUrl: "/covers/thao-nguyen-ky-bi.webp", cost: 1 },
      { rewardKey: "study_bg", name: "Thảo nguyên kỳ bí", subLabel: "Hình nền Phòng tự học", bgKey: "thao_nguyen_ky_bi", imageUrl: "/public/assets/wallpapers/thao-nguyen-ky-bi.webp", cssBg: "linear-gradient(135deg, #14532d 0%, #22c55e 50%, #86efac 100%)", cost: 1 }
    ]
  },
  {
    cycleCode: "cycle_2",
    name: "Phép màu mùa đông",
    rewards: [
      { rewardKey: "frame", name: "Khung Phép màu mùa đông", subLabel: "Khung thẻ tên", decorType: "frame", decorId: "phep_mau_mua_dong", cost: 1 },
      { rewardKey: "cover", name: "Ảnh bìa Phép màu mùa đông", subLabel: "Ảnh bìa thẻ tên", decorType: "cover", decorId: "phep_mau_mua_dong", imageUrl: "/covers/phepmaumuadong.webp", cost: 1 },
      { rewardKey: "study_bg", name: "Nhà gỗ Mùa đông", subLabel: "Ảnh nền Phòng tự học", bgKey: "winter_cabin", imageUrl: "/covers/vuong-quoc-mua-dong.webp", cssBg: "linear-gradient(135deg, #164e63 0%, #0e7490 50%, #67e8f9 100%)", cost: 1 }
    ]
  },
  {
    cycleCode: "cycle_3",
    name: "Kỷ nguyên hoàng kim",
    rewards: [
      { rewardKey: "frame", name: "Khung Kỷ nguyên hoàng kim", subLabel: "Khung thẻ tên", decorType: "frame", decorId: "gold", cost: 1 },
      { rewardKey: "cover", name: "Ảnh bìa Kỷ nguyên hoàng kim", subLabel: "Ảnh bìa thẻ tên", decorType: "cover", decorId: "ky_nguyen_hoang_kim", imageUrl: "/covers/ky-nguyen-hoang-kim.webp", cost: 1 },
      { rewardKey: "study_bg", name: "Đại sảnh Hoàng kim", subLabel: "Ảnh nền Phòng tự học", bgKey: "golden_hall", imageUrl: "/covers/ky-nguyen-hoang-kim.webp", cssBg: "linear-gradient(135deg, #78350f 0%, #b45309 50%, #fbbf24 100%)", cost: 1 }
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
    cycleIndex: 0,
    bannerKey: `${tpl.cycleCode}_0`,
    name: tpl.name,
    imageUrl: tpl.bannerImageUrl || "/public/assets/banners/thao-nguyen-ky-bi.webp",
    tokenItemKey: "mythic_mushroom",
    tokenName: "Nấm thần kỳ",
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    isOpen,
    status,
    startsInMs: Math.max(0, startMs - nowMs),
    remainingMs: Math.max(0, endMs - nowMs),
    rewards: tpl.rewards
  };
}

const ITEM_METADATA = {
  pts_1: { name: "1 Điểm hoạt động", category: "diem", rarity: "common", desc: "Cộng trực tiếp 1 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },
  pts_2: { name: "2 Điểm hoạt động", category: "diem", rarity: "common", desc: "Cộng trực tiếp 2 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },
  pts_3: { name: "3 Điểm hoạt động", category: "diem", rarity: "rare", desc: "Cộng trực tiếp 3 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },
  pts_5: { name: "5 Điểm hoạt động", category: "diem", rarity: "epic", desc: "Cộng trực tiếp 5 điểm hoạt động vào bảng xếp hạng tuần.", whereUsed: "Hệ thống điểm" },

  shield_normal: { name: "Khiên Thường", category: "khien", rarity: "common", durationDays: 7, desc: "Kích hoạt ngay khi nhận. Dùng để khôi phục một ngày bị lỡ. Hạn dùng 7 ngày.", whereUsed: "Chuỗi học tập" },
  shield_sparkle: { name: "Khiên Lấp Lánh", category: "khien", rarity: "rare", durationDays: 14, desc: "Kích hoạt ngay khi nhận. Khiên cao cấp bảo vệ chuỗi (Hạn 14 ngày).", whereUsed: "Chuỗi học tập" },
  shield_radiant: { name: "Khiên Long Lanh", category: "khien", rarity: "legendary", durationDays: 30, desc: "Kích hoạt ngay khi nhận. Siêu hiếm bảo vệ chuỗi bền bỉ suốt 30 ngày.", whereUsed: "Chuỗi học tập" },
  shield_milestone: { name: "Khiên Bền Bỉ", category: "khien", rarity: "mythic", durationDays: null, desc: "Khiên vĩnh viễn không hết hạn nhận từ quà khởi đầu hoặc đạt mốc chuỗi.", whereUsed: "Chuỗi học tập" },

  arena_loupe_1: { name: "Kính lúp thường", category: "dau_truong", rarity: "common", desc: "Loại bỏ ngẫu nhiên 1 đáp án sai ở câu hỏi hiện tại.", whereUsed: "Đấu trường (Trong trận)" },
  arena_loupe_2: { name: "Kính lúp vạn năng", category: "dau_truong", rarity: "rare", desc: "Loại bỏ ngẫu nhiên 2 đáp án sai ở câu hỏi hiện tại.", whereUsed: "Đấu trường (Trong trận)" },
  arena_hourglass: { name: "Đồng hồ cát", category: "dau_truong", rarity: "common", desc: "Ngưng đọng đồng hồ đếm ngược câu hỏi trong 5s / 10s / 15s theo cấp.", whereUsed: "Đấu trường (Trong trận)" },
  arena_lamp: { name: "Đèn thần", category: "dau_truong", rarity: "common", desc: "Mở 1 gợi ý tư duy cho bất kỳ câu hỏi nào trong lúc thi.", whereUsed: "Đấu trường (Trong trận)" },
  arena_hammer: { name: "Búa thần", category: "dau_truong", rarity: "rare", desc: "Phá bỏ giới hạn 60s ở câu hiện tại và giữ trọn vẹn 60 sao nếu trả lời đúng.", whereUsed: "Đấu trường (Trong trận)" },
  arena_eye: { name: "Mắt thần", category: "dau_truong_hiem", rarity: "epic", desc: "Áp dụng cả chặng: cho biết đáp án vừa chọn đúng hay sai và được chọn lại khi sai (tổng tiêu hao 1 / 3 / 5 lần).", whereUsed: "Đấu trường (Chuẩn bị vào trận)" },
  arena_cloak: { name: "Áo choàng tiên tri", category: "dau_truong_hiem", rarity: "epic", desc: "Áp dụng cả chặng: sau khi xong 10 câu sẽ báo các câu đang chọn sai để sửa lại tối đa 1 / 2 / 3 câu.", whereUsed: "Đấu trường (Chuẩn bị vào trận)" },

  double_pts_1: { name: "Thẻ x2 Điểm (Cấp I)", category: "the_diem", rarity: "rare", bonusCap: 5, desc: "Nhân đôi điểm hoạt động nhận được (tối đa cộng thêm 5 điểm).", whereUsed: "Kích hoạt trong Túi đồ" },
  double_pts_2: { name: "Thẻ x2 Điểm (Cấp II)", category: "the_diem", rarity: "epic", bonusCap: 10, desc: "Nhân đôi điểm hoạt động nhận được (tối đa cộng thêm 10 điểm).", whereUsed: "Kích hoạt trong Túi đồ" },
  double_pts_3: { name: "Thẻ x2 Điểm (Cấp III)", category: "the_diem", rarity: "legendary", bonusCap: 15, desc: "Nhân đôi điểm hoạt động nhận được (tối đa cộng thêm 15 điểm).", whereUsed: "Kích hoạt trong Túi đồ" },

  trial_decor: { name: "Thẻ trang trí hạn giờ", category: "trang_tri", rarity: "epic", desc: "Tự động mở dùng thử Khung hoặc Ảnh bìa giới hạn trong 1 / 3 / 7 ngày. Nếu đã sở hữu vĩnh viễn món đồ đó, hệ thống tự động quy đổi thành +1 / +2 / +3 Điểm hoạt động (cơ chế Quy đổi trùng).", whereUsed: "Thẻ tên cá nhân" },

  mythic_mushroom: { name: "Nấm thần kỳ", category: "cuc_pham", rarity: "mythic", desc: "Vật phẩm Cực phẩm vĩnh viễn không hạn dùng. Dùng để đổi Khung thẻ tên, Ảnh bìa hoặc Ảnh nền Phòng tự học tại mục Đổi thưởng giới hạn (làm mới danh mục theo từng kỳ). Có thể tích trữ chờ các kỳ sau.", whereUsed: "Đổi thưởng giới hạn" }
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
  { itemKey: "trial_decor", level: 3, qty: 1, durationDays: 7, convertPts: 3, weight: 5, rarity: "legendary" },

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
    name(key) {return ITEM_METADATA[key].name;},
    item(key) {
      const entry = GACHA_TABLE.find(e=>e.itemKey===key);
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
  `);

  const walletCols = db.prepare("PRAGMA table_info(user_chest_wallet)").all().map(c => c.name);
  const walletAdditions = [
    ["month_key", "TEXT NOT NULL DEFAULT ''"],
    ["month_opened", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_10", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_50", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_60_claimed", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_70_claimed", "INTEGER NOT NULL DEFAULT 0"],
    ["pity_80_claimed", "INTEGER NOT NULL DEFAULT 0"]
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

function getUserMushroomCount(db, userId) {
  if (!userId) return 0;
  const row = db.prepare("SELECT coalesce(sum(quantity), 0) as total FROM user_inventory WHERE user_id = ? AND item_key = 'mythic_mushroom' AND quantity > 0").get(userId);
  return Number(row?.total || 0);
}

function getExchangeBannerForUser(db, userId) {
  const banner = getActiveExchangeBanner();
  const redeemedRows = userId
    ? db.prepare("SELECT reward_key FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").all(userId, banner.bannerKey)
    : [];
  const redeemedSet = new Set(redeemedRows.map(r => r.reward_key));
  return {
    ...banner,
    mushroomCount: getUserMushroomCount(db, userId),
    rewards: banner.rewards.map(r => ({
      ...r,
      redeemed: redeemedSet.has(r.rewardKey)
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
    mythicIn50Remaining: Math.max(1, 50 - pity50),
    mushroomCount: getUserMushroomCount(db, userId)
  };
}

function recordDailyTaskProgress(db, userId, actionKey, refId = null) {
  if(progression.enabled && !progression.has(db,userId,"intro:explore")) return {ok:false,addedEnergy:0,addedPoints:0};
  if (progression.enabled) return progression.atomic(db,()=>recordTask(db,userId,actionKey,refId));
  return recordTask(db,userId,actionKey,refId);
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
  if (!progression.enabled && previous) return complete;
  if (progression.enabled) for (let n = previous + 1; n <= target; n++) {
    const source = timed ? prefix + (n === 1 ? "" : ":" + n)
      : onceDaily.has(actionKey) ? prefix : prefix + ":ref:" + (refId || 0);
    const amount = cfg.contribEventType ? 0 : Math.min(cfg.points, Math.max(0, progression.cap - progression.todayAP(db,userId)));
    if (!progression.daily(db,userId,actionKey,cfg.label,source,amount)) return complete;
    if (!cfg.contribEventType) {
      if (amount) addedPoints += grantActivityPointsWithDouble(db,userId,"handbook_"+actionKey,amount,"handbook",refId || 0,cfg.label);
    }
    cur.count = n;
  }
  if (!progression.enabled) cur.count = 1;
  const addedEnergy = previous ? 0 : cfg.energy;
  cur.energyEarned = (cur.energyEarned || 0) + addedEnergy;
  cur.pointsEarned = (cur.pointsEarned || 0) + addedPoints;
  tasks[actionKey] = cur;

  const newTotalEnergy = (row.total_energy || 0) + addedEnergy;
  let keyAwardedNow = false;
  let newKeyAwardedFlag = row.key_awarded ? 1 : 0;

  if (newTotalEnergy >= 100 && !newKeyAwardedFlag) {
    newKeyAwardedFlag = 1;
    keyAwardedNow = true;
    getOrCreateChestWallet(db, userId);
    db.prepare("UPDATE user_chest_wallet SET keys_count = keys_count + 3, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?").run(userId);
  }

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
    keyAwardedNow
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
  const { minRarity = null, excludedKeys = new Set(), exactItemKey = null, suppressEarlyEpic = false } = typeof options === "boolean"
    ? { minRarity: options ? "epic" : null }
    : options;

  if (exactItemKey) {
    const exact = GACHA_TABLE.find(e => e.itemKey === exactItemKey);
    if (exact) return exact;
  }

  const rarityRank = { common: 1, rare: 2, epic: 3, legendary: 4, mythic: 5 };
  const minRank = minRarity ? (rarityRank[minRarity] || 1) : 1;

  let pool = GACHA_TABLE.filter(e => {
    if (excludedKeys && excludedKeys.has(e.itemKey)) return false;
    return (rarityRank[e.rarity] || 1) >= minRank;
  });
  if (!pool.length) {
    pool = GACHA_TABLE.filter(e => !(excludedKeys && excludedKeys.has(e.itemKey)));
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
  if (entry.itemKey === "trial_decor") return `${extraMeta.decorName || base} (${entry.durationDays} ngày)`;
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
      db.prepare("SELECT 1 FROM user_limited_items WHERE user_id = ? AND item_type = ? AND item_id = ? AND expires_at IS NULL").get(userId, pick.decorType, pick.itemId)
    );

    if (permOwned) {
      const convPts = entry.convertPts || 3;
      if (progression.enabled) progression.credit(db,userId,ctxOpts.source,"Vật phẩm trùng",0,convPts*progression.rate);
      else grantActivityPointsWithDouble(db, userId, "gacha_convert", convPts, "chest", 0, `Quy đổi thẻ trang trí trùng (${pick.name}): +${convPts}đ`);
      return {
        itemKey: entry.itemKey,
        name: formatRolledDisplayName(entry, { decorName: pick.name }),
        rarity: entry.rarity,
        category: "trang_tri",
        quantity: 1,
        isConverted: true,
        convertedPoints: progression.enabled ? 0 : convPts,
        convertedRP: progression.enabled ? convPts*progression.rate : undefined,
        autoActivated: false
      };
    }

    const expIso = new Date(Date.now() + entry.durationDays * 24 * 60 * 60 * 1000).toISOString();
    const existingLim = db.prepare("SELECT expires_at FROM user_limited_items WHERE user_id = ? AND item_type = ? AND item_id = ?").get(userId, pick.decorType, pick.itemId);
    let finalExpiresIso = expIso;
    if (existingLim) {
      const baseMs = Math.max(Date.now(), existingLim.expires_at ? new Date(existingLim.expires_at).getTime() : Date.now());
      finalExpiresIso = new Date(baseMs + entry.durationDays * 24 * 60 * 60 * 1000).toISOString();
      db.prepare("UPDATE user_limited_items SET expires_at = ? WHERE user_id = ? AND item_type = ? AND item_id = ?").run(finalExpiresIso, userId, pick.decorType, pick.itemId);
    } else {
      db.prepare("INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at) VALUES (?, ?, ?, ?, ?)").run(userId, pick.decorType, pick.itemId, nowIso, finalExpiresIso);
    }

    if (pick.decorType === "frame") {
      db.prepare("UPDATE users SET namecard_frame = ? WHERE id = ?").run(pick.itemId, userId);
    } else {
      db.prepare("UPDATE users SET cover_image = ? WHERE id = ?").run(pick.itemId, userId);
    }

    const existingInvTrial = db.prepare(`
      SELECT id FROM user_inventory
      WHERE user_id = ? AND item_key = 'trial_decor' AND json_extract(meta_json, '$.itemId') = ? AND json_extract(meta_json, '$.decorType') = ?
      LIMIT 1
    `).get(userId, pick.itemId, pick.decorType);

    if (existingInvTrial) {
      db.prepare("UPDATE user_inventory SET expires_at = ?, activated_at = ?, level = ? WHERE id = ?")
        .run(finalExpiresIso, nowIso, entry.level, existingInvTrial.id);
    } else {
      addInventoryStackItem(db, userId, "trial_decor", entry.level, 1, {
        expiresAt: finalExpiresIso,
        activatedAt: nowIso,
        rarity: entry.rarity,
        meta: { decorType: pick.decorType, itemId: pick.itemId, decorName: pick.name, durationDays: entry.durationDays }
      });
    }

    return {
      itemKey: entry.itemKey,
      name: formatRolledDisplayName(entry, { decorName: pick.name }),
      rarity: entry.rarity,
      category: "trang_tri",
      quantity: 1,
      durationDays: entry.durationDays,
      expiresAt: finalExpiresIso,
      decorType: pick.decorType,
      decorId: pick.itemId,
      isConverted: false,
      convertedPoints: 0,
      autoActivated: true
    };
  }

  if (entry.itemKey === "study_bg") {
    const eligibleBgs = STUDY_WALLPAPER_CATALOG.filter((b) => !b.isExchangeEvent && !b.isSeasonReward);
    const bgPick = eligibleBgs.length ? eligibleBgs[Math.floor(Math.random() * eligibleBgs.length)] : null;
    if (!bgPick) {
      const convPts = 2;
      if (progression.enabled) progression.credit(db,userId,ctxOpts.source,"Vật phẩm trùng",0,convPts*progression.rate);
      else grantActivityPointsWithDouble(db, userId, "gacha_convert", convPts, "chest", 0, `Quy đổi ảnh nền tự học: +2đ`);
      return {
        itemKey: entry.itemKey,
        name: "Ảnh nền Phòng tự học",
        rarity: entry.rarity,
        category: "trang_tri",
        quantity: 1,
        isConverted: true,
        convertedPoints: progression.enabled ? 0 : convPts,
        convertedRP: progression.enabled ? convPts*progression.rate : undefined,
        autoActivated: false
      };
    }
    const owned = db.prepare("SELECT 1 FROM user_study_backgrounds WHERE user_id = ? AND bg_key = ?").get(userId, bgPick.key);
    if (owned) {
      const convPts = 2;
      if (progression.enabled) progression.credit(db,userId,ctxOpts.source,"Vật phẩm trùng",0,convPts*progression.rate);
      else grantActivityPointsWithDouble(db, userId, "gacha_convert", convPts, "chest", 0, `Quy đổi ảnh nền tự học trùng (${bgPick.name}): +2đ`);
      return {
        itemKey: entry.itemKey,
        name: formatRolledDisplayName(entry, { bgName: bgPick.name }),
        rarity: entry.rarity,
        category: "trang_tri",
        quantity: 1,
        isConverted: true,
        convertedPoints: progression.enabled ? 0 : convPts,
        convertedRP: progression.enabled ? convPts*progression.rate : undefined,
        autoActivated: false
      };
    }

    db.prepare("INSERT OR IGNORE INTO user_study_backgrounds (user_id, bg_key) VALUES (?, ?)").run(userId, bgPick.key);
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

  if (entry.itemKey === "mythic_mushroom") {
    addInventoryStackItem(db, userId, "mythic_mushroom", 1, 1, {
      rarity: "mythic",
      meta: { pixelArt: true }
    });
    return {
      itemKey: "mythic_mushroom",
      name: ITEM_METADATA.mythic_mushroom.name,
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
    } else if (r.item_key === "trial_decor") {
      displayName = meta.decorName || base.name;
    } else if (r.item_key === "study_bg" || r.item_key === "mythic_study_bg") {
      displayName = meta.bgName || base.name;
    } else if (r.item_key === "mythic_cover" || r.item_key === "mythic_frame") {
      displayName = meta.decorName || base.name;
    }

    const remainingMs = r.expires_at ? Math.max(0, new Date(r.expires_at).getTime() - nowMs) : null;
    return {
      id: r.id,
      itemKey: r.item_key,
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
      : item.itemKey === "trial_decor"
        ? `trial_decor::${item.meta?.decorType || ""}::${item.meta?.decorId || item.name}`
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
    SELECT r.user_id as userId, r.best_score as score, u.student_id as studentId, u.class_name as className,
           coalesce(s.remaining_seconds, 0) as remSec
    FROM competition_phase_results r
    JOIN users u ON u.id = r.user_id
    LEFT JOIN competition_sessions s ON s.id = r.best_session_id
    WHERE r.competition_id = ? AND r.phase = ? AND r.best_score > 0
      AND u.role NOT IN ('admin', 'ta', 'lecturer', 'member')
    ORDER BY r.best_score DESC, remSec DESC, r.user_id ASC
  `).all(competitionId, phase);

  const classes = ["06", "07", "TD"];
  let awarded = 0;

  for (const cls of classes) {
    const classRows = rows.filter(p => {
      const sId = String(p.studentId || "").trim();
      const cName = String(p.className || "").trim();
      if (cls === "06") return cName === "261_71RESE30312_06" || (!cName && sId);
      if (cls === "07") return cName === "261_71RESE30312_07";
      return cName !== "261_71RESE30312_06" && cName !== "261_71RESE30312_07";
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

      db.prepare(`
        INSERT OR IGNORE INTO competition_phase_rewards (competition_id, phase, user_id, class_code, rank, points_awarded)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(competitionId, phase, p.userId, cls, rank, pts);

      grantActivityPointsWithDouble(
        db,
        p.userId,
        "arena_phase_reward",
        pts,
        "competition",
        competitionId,
        `Thưởng Hạng ${rank} Chặng ${phase} Đấu trường (${comp.week_key} - Bảng ${cls}): +${pts}đ`, phase
      );
      awarded++;
    }
  }
  return { awarded };
}

function getChestCatalogWithRates() {
  const totalWeight = GACHA_TABLE.reduce((sum, entry) => sum + (Number(entry.weight) || 0), 0) || 1;
  return GACHA_TABLE.map((entry) => {
    const meta = ITEM_METADATA[entry.itemKey] || {};
    const pct = Number(((entry.weight / totalWeight) * 100).toFixed(2));
    let detailLabel = meta.name || entry.itemKey;
    if (entry.itemKey === "arena_hourglass" && entry.freezeSeconds) detailLabel += ` (${entry.freezeSeconds}s)`;
    else if (entry.itemKey === "arena_eye" && entry.charges) detailLabel += ` (${entry.charges} lần)`;
    else if (entry.itemKey === "arena_cloak" && entry.fixLimit) detailLabel += ` (${entry.fixLimit} câu)`;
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

function handleHandbookApi(ctx) {
  const { method, pathName, request, response, db, requireUser, requireCsrf, readJSON, json, error, sessionFrom, calculateUserStreak, isAdmin } = ctx;

  if (progression.enabled && method === "POST" && pathName === "/api/handbook/discover") {
    const user = requireUser(request,response);
    if (!user || !requireCsrf(request,response,user)) return true;
    return readJSON(request).then(body=>{
      if (!progression.quiz(db,user.id,body.key,body.answer)) return error(response,400,"Chưa đúng rồi, bạn thử lại nhé.");
      return json(response,200,{ok:true});
    });
  }

  if (method === "GET" && pathName === "/api/handbook/state") {
    const user = sessionFrom(request);
    if (!user) {
      if(progression.enabled)return json(response,200,{authenticated:false,trial:true,locked:true});
      return json(response, 200, {
        authenticated: false,
        trial: progression.enabled || undefined,
        tasksConfig: DAILY_TASKS_CONFIG,
        totalEnergy: 0,
        energyTarget: 100,
        keysCount: 0,
        calendar: getMonthlyEnergyCalendar(db, 0),
        inventory: [],
        recentWins: [],
        studyBackgrounds: STUDY_WALLPAPER_CATALOG,
        exchangeBanner: getExchangeBannerForUser(db, 0),
        chestCatalog: getChestCatalogWithRates()
      });
    }

    if(progression.enabled && !progression.has(db,user.id,"intro:explore")){
      progression.settle(db,user.id,trialTools(db,user.id));
      if(!progression.has(db,user.id,"intro:explore")) return json(response,200,{authenticated:true,trial:true,locked:true,keysCount:getOrCreateChestWallet(db,user.id).keys_count,inventory:getFormattedUserInventory(db,user.id),progression:progression.snapshot(db,user.id)});
    }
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
    const apLeft = !progression.enabled ? 0 : Math.max(0, progression.cap - progression.todayAP(db,user.id));
    const xpLeft = !progression.enabled ? 0 : progression.xpAvailable(db,user.id);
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
        ...(progression.enabled ? {
        points: isEnergyDone && onceDaily.has(cfg.key) ? 0 : Math.min(cfg.points, apLeft),
        xp: isEnergyDone && onceDaily.has(cfg.key) ? 0 : Math.min(progression.tasks[cfg.key][0], xpLeft),
        rp: hourly ? Math.min(cfg.points,apLeft) * progression.rate : isEnergyDone && onceDaily.has(cfg.key) ? 0 : progression.tasks[cfg.key][1],
        hasRP: progression.tasks[cfg.key][1] > 0,
        maxPointsPerDay:null} : {}),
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
    if (!progression.enabled || progression.totals(db,user.id).level >= 15) {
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
    specialQuest.rewardLabel = progression.enabled ? "Mức "+specialQuest.reward.tier+" · "+specialQuest.reward.rp+" RP + "+(specialQuest.reward.itemKey==="keys" ? "3 chìa khóa" : ITEM_METADATA[specialQuest.reward.itemKey].name) : specialQuest.reward.type === "keys" ? `${specialQuest.reward.amount} chìa khóa`
      : specialQuest.reward.type === "points" ? `${specialQuest.reward.amount} điểm hoạt động`
        : (ITEM_METADATA[specialQuest.reward.itemKey]?.name || specialQuest.reward.itemKey);
    specialQuest.rewardItemName = specialQuest.reward?.type === "item"
      ? (ITEM_METADATA[specialQuest.reward.itemKey]?.name || specialQuest.reward.itemKey)
      : null;
    }
    const christmasCutoff = "2026-12-24";
    const christmasClaimed = Boolean(db.prepare("SELECT 1 FROM special_quest_events WHERE user_id=? AND event_key='special_event:christmas_tree_2026' AND reference_key='first-decoration'").get(user.id));
    const specialEvent = getVNDateKey() <= christmasCutoff ? {
      key: "christmas_tree_2026",
      label: "Trang trí cây thông Giáng sinh",
      rewardLabel: "+9 chìa khóa",
      endsAt: "2026-12-25T00:00:00+07:00",
      remainingMs: Math.max(0, new Date("2026-12-25T00:00:00+07:00").getTime() - Date.now()),
      completed: christmasClaimed
    } : null;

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
      keyAwardedToday: Boolean(todayLog.key_awarded),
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
      if(progression.enabled && !progression.has(db,user.id,"intro:explore")){
        const key=eventAction.split("_")[1];
        if(!["start_post","read_post","start_doc","read_doc"].includes(eventAction))return error(response,403,"Sổ tay mở ở cấp 10.");
        const clockKey=key+":"+refId;
        if(eventAction.startsWith("start_")){
          const valid=db.prepare(key==="doc" ? "SELECT id FROM documents WHERE id=? AND status='approved'" : "SELECT id FROM posts WHERE id=? AND status='visible'").get(refId);
          if(!valid)return error(response,400,"Nội dung không hợp lệ.");
          progression.clock(db,user.id,clockKey,true,true);
        }else{
          if(progression.elapsed(db,user.id,clockKey)<60000)return error(response,400,"Bạn cần đọc đủ một phút.");
          progression.discover(db,user.id,key);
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

  if (method === "POST" && pathName === "/api/handbook/chest/open") {
    const user = requireUser(request, response);
    if (!user) return true;
    if (!requireCsrf(request, response, user)) return true;

    return (async () => {
      const body = await readJSON(request).catch(() => ({}));
      const execute = () => {
        const mode = body.mode === "x10" ? "x10" : "x1";
        const keyCost = mode === "x10" ? 9 : 1;
        const rollCount = mode === "x10" ? 10 : 1;

        const wallet = getOrCreateChestWallet(db, user.id);
        if ((wallet.keys_count || 0) < keyCost) {
          return error(response, 400, `Bạn cần ${keyCost} chìa khóa để mở (hiện có ${wallet.keys_count || 0} chìa).`);
        }

        const deductRes = db.prepare("UPDATE user_chest_wallet SET keys_count = keys_count - ?, total_opened = total_opened + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND keys_count >= ?")
          .run(keyCost, rollCount, user.id, keyCost);
        if (!deductRes || deductRes.changes === 0) {
          return error(response, 400, "Không đủ chìa khóa để mở rương.");
        }

        const userRow = db.prepare("SELECT id, role FROM users WHERE id = ?").get(user.id);
        const streakNow = calculateUserStreak(user.id);
        const maxShields = streakNow.maxShields || getMaxShieldsForStreak(streakNow.streak || 0);
        const results = [];
        let monthOpened = Number(wallet.month_opened || 0);
        let pity10 = Number(wallet.pity_10 || 0);
        let pity50 = Number(wallet.pity_50 || 0);

        for (let i = 0; i < rollCount; i++) {
          monthOpened += 1;
          pity10 += 1;
          pity50 += 1;

          const rollOptions = {};
          if (pity50 >= 50) {
            rollOptions.exactItemKey = "mythic_mushroom";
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
            pity50 = 0;
          }

          db.prepare(`
            INSERT INTO chest_open_logs (user_id, open_mode, item_key, item_name, rarity, quantity, is_converted, converted_points)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(user.id, mode, reward.itemKey, reward.name, reward.rarity, reward.quantity || 1, reward.isConverted ? 1 : 0, reward.convertedPoints || 0);

          results.push(reward);
        }

        db.prepare(`
          UPDATE user_chest_wallet
          SET pity_counter = ?, month_opened = ?, pity_10 = ?, pity_50 = ?, updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `).run(pity10, monthOpened, pity10, pity50, user.id);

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
          mode,
          keyCost,
          keysCount: updatedWallet.keys_count || 0,
          shields: syncedShields,
          maxShields,
          guaranteeStatus: getGuaranteeStatus(db, user.id, updatedWallet),
          exchangeBanner: getExchangeBannerForUser(db, user.id),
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
      if (!item) return error(response, 404, "Không tìm thấy vật phẩm trong túi đồ hoặc đã hết hạn.");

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

      if (item.item_key === "study_bg" || item.item_key === "mythic_study_bg") {
        let meta = {};
        try { meta = JSON.parse(item.meta_json || "{}"); } catch { meta = {}; }
        return json(response, 200, {
          ok: true,
          applyStudyBg: meta,
          message: `Đã chọn ảnh nền phòng tự học: ${meta.bgName || "Mới"}.`,
          inventory: getFormattedUserInventory(db, user.id)
        });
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
      const banner = getActiveExchangeBanner();
      if (!banner.isOpen) {
        return error(
          response,
          403,
          banner.status === "ended"
            ? "Sự kiện Đổi thưởng Thảo nguyên kỳ bí đã kết thúc (chỉ mở từ 01/12/2026 đến 30/12/2026)."
            : "Sự kiện Đổi thưởng Thảo nguyên kỳ bí chỉ mở từ 01/12/2026 đến 30/12/2026."
        );
      }
      const targetReward = banner.rewards.find(r => r.rewardKey === rewardKey);
      if (!targetReward) return error(response, 400, "Phần thưởng không hợp lệ trong kỳ banner hiện tại.");

      const alreadyRedeemed = db.prepare("SELECT 1 FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ? AND reward_key = ?")
        .get(user.id, banner.bannerKey, rewardKey);
      if (alreadyRedeemed) {
        return error(response, 400, "Bạn đã đổi phần thưởng này trong kỳ hiện tại rồi.");
      }

      const cost = Number(targetReward.cost || 1);
      const mushroomCount = getUserMushroomCount(db, user.id);
      if (mushroomCount < cost) {
        return error(response, 400, `Bạn cần ${cost} Nấm thần kỳ để đổi phần thưởng này (hiện có ${mushroomCount}).`);
      }

      let toDeduct = cost;
      const mushRows = db.prepare("SELECT id, quantity FROM user_inventory WHERE user_id = ? AND item_key = 'mythic_mushroom' AND quantity > 0 ORDER BY id ASC").all(user.id);
      for (const r of mushRows) {
        if (toDeduct <= 0) break;
        const take = Math.min(toDeduct, r.quantity);
        if (r.quantity - take <= 0) {
          db.prepare("DELETE FROM user_inventory WHERE id = ?").run(r.id);
        } else {
          db.prepare("UPDATE user_inventory SET quantity = quantity - ? WHERE id = ?").run(take, r.id);
        }
        toDeduct -= take;
      }

      db.prepare("INSERT INTO user_banner_redemptions (user_id, banner_key, reward_key) VALUES (?, ?, ?)")
        .run(user.id, banner.bannerKey, rewardKey);

      if (targetReward.decorType && targetReward.decorId) {
        db.prepare(`
          INSERT INTO user_limited_items (user_id, item_type, item_id, unlocked_at, expires_at)
          VALUES (?, ?, ?, CURRENT_TIMESTAMP, '2099-12-31T23:59:59.000Z')
          ON CONFLICT(user_id, item_type, item_id) DO UPDATE SET expires_at = '2099-12-31T23:59:59.000Z'
        `).run(user.id, targetReward.decorType, targetReward.decorId);
      } else if (targetReward.bgKey) {
        db.prepare("INSERT OR IGNORE INTO user_study_backgrounds (user_id, bg_key) VALUES (?, ?)")
          .run(user.id, targetReward.bgKey);
      }

      return json(response, 200, {
        ok: true,
        message: `Đã đổi thành công: ${targetReward.name}!`,
        exchangeBanner: getExchangeBannerForUser(db, user.id),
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
      const banner = getActiveExchangeBanner();
      db.prepare("DELETE FROM user_banner_redemptions WHERE user_id = ? AND banner_key = ?").run(user.id, banner.bannerKey);
      getOrCreateChestWallet(db, user.id);
      db.prepare(`
        UPDATE user_chest_wallet
        SET month_opened = 0, pity_10 = 0, pity_50 = 0, updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `).run(user.id);
      return json(response, 200, { ok: true, message: "Đã reset mốc quay Cực phẩm (50 lượt), mốc 10 lượt và trạng thái đổi thưởng banner!" });
    })();
  }

  return false;
}

function resolveGiftItemDisplay(rewardKind, itemKey, level = 1) {
  if (rewardKind === "keys") {
    return { itemKey: "keys", level: 1, itemName: "Chìa khoá" };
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
  return { itemKey, level: leveledKeys.has(itemKey) ? lv : (itemKey.startsWith("double_") ? Number(itemKey.slice(-1)) : 1), itemName };
}

function createHandbookGiftClaim(db, { targetUserId, actorId = null, rewardKind = "keys", itemKey = null, level = 1, quantity = 1 }) {
  const qty = Math.min(999, Math.max(1, parseInt(quantity, 10) || 1));
  const resolved = resolveGiftItemDisplay(rewardKind, itemKey, level);
  if (!resolved) {
    throw new Error("Vật phẩm tặng không hợp lệ.");
  }
  const ctaLabel = `Nhận x${qty} ${resolved.itemName}`;
  const info = db.prepare(`
    INSERT INTO admin_gift_claims (user_id, actor_id, reward_kind, item_key, level, quantity, item_name, cta_label)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(targetUserId, actorId || null, rewardKind, resolved.itemKey, resolved.level, qty, resolved.itemName, ctaLabel);

  return {
    id: Number(info.lastInsertRowid),
    userId: targetUserId,
    rewardKind,
    itemKey: resolved.itemKey,
    level: resolved.level,
    quantity: qty,
    itemName: resolved.itemName,
    ctaLabel
  };
}

function claimHandbookGift(db, user, giftId, calculateUserStreakFn) {
  const claim = db.prepare("SELECT * FROM admin_gift_claims WHERE id = ? AND user_id = ?").get(giftId, user.id);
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

  if (claim.reward_kind === "keys") {
    getOrCreateChestWallet(db, user.id);
    db.prepare("UPDATE user_chest_wallet SET keys_count = keys_count + ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?")
      .run(qty, user.id);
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
      "Quà tặng từ RE:SEARCH"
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
    message: `Đã nhận thành công x${qty} ${claim.item_name}!`,
    claim: { ...claim, claimed_at: new Date().toISOString() },
    keysCount: wallet.keys_count || 0,
    inventory: getFormattedUserInventory(db, user.id)
  };
}

module.exports = {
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
  awardArenaPhasePoints,
  createHandbookGiftClaim,
  claimHandbookGift,
  handleHandbookApi
};
