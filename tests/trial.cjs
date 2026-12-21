const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { Readable, Writable } = require("node:stream");
const { DatabaseSync } = require("node:sqlite");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "rs-check-"));
fs.mkdirSync(path.join(dir, "scripts"));
for (const file of [
  "server.js",
  "app-version.cjs",
  "auth-secrets.cjs",
  "upload-storage.cjs",
  "scripts/app-build.cjs",
  "handbook_system.js",
  "progression.cjs",
  "namecard-grid.js",
  "arena_roster.json",
  "package.json",
  "index.html",
  "app.js",
  "styles.css",
])
  fs.copyFileSync(path.join(__dirname, "..", file), path.join(dir, file));
fs.cpSync(path.join(__dirname, "../public/assets/points"), path.join(dir, "public/assets/points"), {
  recursive: true,
});
if (!process.argv.includes("--control")) process.argv.push("--trial");
process.env.RESEARCH_DB_DIR = path.join(dir, "control");
process.env.RESEARCH_DB_PATH = path.join(dir, "control", "control.db");
let server;
http.Server.prototype.listen = function () {
  server = this;
};
require(path.join(dir, "server.js"));
const progress = require(path.join(dir, "progression.cjs"));
const handbook = require(path.join(dir, "handbook_system.js"));
const db = new DatabaseSync(
  progress.trial
    ? path.join(dir, "scratch", "progression-trial", "trial.db")
    : process.env.RESEARCH_DB_PATH,
);
let cookie = "",
  csrf = "";
async function api(url, body, status = 200, method = body ? "POST" : "GET") {
  const req = Readable.from(body ? [JSON.stringify(body)] : []);
  req.headers = { host: "127.0.0.1:3100", "x-csrf-token": csrf, cookie, "x-research-trial": "start" };
  req.url = url;
  req.method = method;
  req.socket = { remoteAddress: "127.0.0.1" };
  let text = "";
  const res = new Writable({
    write(chunk, enc, next) {
      text += chunk;
      next();
    },
  });
  res.req = req;
  res.writeHead = (n) => {
    res.statusCode = n;
  };
  res.setHeader = (name, v) => {
    if (name === "Set-Cookie") cookie = v.split(";")[0];
  };
  const done = new Promise((resolve) => res.once("finish", resolve));
  server.emit("request", req, res);
  await done;
  assert.equal(res.statusCode, status, url + " " + text.slice(0, 300));
  return url.startsWith("/api/") ? JSON.parse(text) : text;
}
const state = () => api("/api/handbook/state");
async function main() {
  await api("/api/health");
  const html = await api("/");
  assert.equal(html.includes("journey.js"), progress.enabled);
  if (progress.enabled) {
    assert.ok((await api("/public/assets/points/journey.js")).includes("window.rsJourney"));
    assert.equal((await state()).trial, progress.trial);
    await api("/api/handbook/discover", { key: "shelf", answer: 1 }, 401);
    await api("/api/me/points-history?kind=rp", null, 401);
  }
  if (!progress.trial) {
    await api("/api/auth/register", {email:"test@testing.invalid", password:"local-research-123", displayName:"Học viên"},201);
    const profile = await api("/api/session");
    const id = profile.user.id;
    assert.equal((await state()).locked,true);
    db.exec("DELETE FROM kv_store WHERE key IN ('progression_rollout_v1','progression_grace_v1')");
    db.prepare("INSERT OR IGNORE INTO user_streak_shields(user_id,shields) VALUES(?,0)").run(id);
    db.prepare("UPDATE user_streak_shields SET custom_streak=7 WHERE user_id=?").run(id);
    progress.init(db);
    const existing = await state();
    assert.equal(existing.progression.existingMember,true);
    assert.equal(existing.progression.steps.length,9);
    assert.ok(!existing.locked);
    assert.ok(progress.hasPerk(db,id,18,3));
    assert.ok(!progress.hasPerk(db,id,20,50));
    const decor = async () => (await api("/api/users/" + id + "/namecard")).user.limitedItems;
    const items = await decor();
    assert.equal(items.covers.mua_anh_dao_no.remainingDays,30);
    assert.ok(!items.covers.vuong_quoc_mua_dong.isUnlocked);
    assert.equal(items.frames.leaves.remainingDays,30);
    const until = progress.rolloutAccess(db,id).until;
    progress.init(db);
    assert.equal(progress.rolloutAccess(db,id).until,until);
    db.prepare("UPDATE progression_grace SET expires_at=0 WHERE user_id=?").run(id);
    assert.ok(!progress.hasPerk(db,id,18,3));
    assert.ok(progress.handbookOpen(db,id));
    assert.ok(!(await decor()).covers.mua_anh_dao_no.isUnlocked);
    progress.credit(db,id,"test:level","Kiểm tra",1600,0);
    assert.equal(progress.xpAvailable(db,id),0);
    db.prepare("UPDATE reward_log SET day=date(day,'-7 days') WHERE user_id=? AND source='test:level'").run(id);
    progress.credit(db,id,"test:level-next","Tuần tiếp theo",605,0);
    assert.ok((await decor()).covers.mua_anh_dao_no.isPermanent);
    return;
  }
  await api("/api/trial/start", {}, 201);
  const session = await api("/api/session");
  csrf = session.csrfToken;
  let uid = session.user.id;
  const s = await state();
  assert.ok(s.locked);
  assert.equal(s.progression.level,1);
  assert.equal(s.tasks,undefined);
  await api("/api/handbook/heartbeat",{visibleSeconds:60},403);
  assert.equal(s.progression.xp, 0);
  assert.equal((await state()).progression.rp, 0);
  await api("/api/users/" + uid + "/namecard");
  assert.equal((await state()).progression.xp, 5);
  const context = {
    window: {},
    document: {
      body: { append() {} },
      querySelector() {
        return null;
      },
      createElement() {
        return { addEventListener() {}, setAttribute() {} };
      },
    },
  };
  require("node:vm").runInNewContext(
    fs.readFileSync(path.join(dir, "public/assets/points/journey.js"), "utf8"),
    context,
  );
  const ui = context.window.rsJourney;
  for (let level = 1; level <= 100; level++) {
    const stone = ui.badge(level);
    assert.doesNotMatch(stone, /rs-glint|<path /);
    assert.equal((stone.match(/animation-delay:/g) || []).length,level >= 60 ? 1 : 0);
    assert.equal((stone.match(/class="rs-gem-rim"/g) || []).length,level >= 60 ? 1 : 0);
    assert.equal((stone.match(/class="rs-gem-orbit"/g) || []).length,level >= 40 ? 1 : 0);
    assert.equal((stone.match(/class="rs-gem-pulse"/g) || []).length,level >= 40 ? 2 : 0);
    assert.equal((stone.match(/class="rs-gem-halo"/g) || []).length,level >= 40 ? 1 : 0);
    assert.ok(stone.includes(`<b>${level}</b>`));
  }
  const countAwards = () => db.prepare("SELECT count(*) n FROM trial_level_awards WHERE user_id=?").get(uid).n;
  const priorAwards = countAwards();
  db.exec("SAVEPOINT admin_test");
  try {
    const availableBeforeAdmin = progress.xpAvailable(db,uid);
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
    assert.equal(progress.xpAvailable(db,uid),availableBeforeAdmin);
    const admin = progress.totals(db,uid);
    assert.equal(admin.xp,26275);
    assert.equal(admin.needed,722);
    assert.equal(progress.snapshot(db,uid).todayXP,5);
    assert.equal(progress.history(db,uid,"xp").rows[0].amount,26270);
    assert.equal(admin.level,90);
    assert.equal(admin.current,0);
    progress.credit(db,uid,"test:admin","Kiểm tra",10,0);
    assert.equal(progress.totals(db,uid).current,10);
    assert.equal(progress.snapshot(db,uid).todayXP,15);
    assert.equal(progress.totals(db,uid).rp,admin.rp);
    assert.equal(countAwards(),priorAwards);
    db.prepare("UPDATE users SET role='student' WHERE id=?").run(uid);
    assert.equal(progress.totals(db,uid).xp,26285);
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
    assert.equal(progress.totals(db,uid).xp,26285);
    db.exec("CREATE TABLE IF NOT EXISTS admin_level_offsets(user_id INTEGER PRIMARY KEY,xp INTEGER NOT NULL)");
    db.prepare("INSERT OR REPLACE INTO admin_level_offsets VALUES(?,?)").run(uid,26270);
    db.prepare("DELETE FROM reward_log WHERE user_id=? AND source='admin:level90'").run(uid);
    progress.init(db);
    progress.init(db);
    assert.equal(progress.totals(db,uid).xp,26285);
    assert.equal(progress.totals(db,uid).current,10);
    assert.equal(countAwards(),priorAwards);
    progress.credit(db,uid,"test:next","Lên cấp",712,0);
    assert.equal(progress.totals(db,uid).level,91);
    assert.equal(countAwards(),priorAwards+1);
    progress.credit(db,uid,"intro:level-test","Kiểm tra",34035-progress.totals(db,uid).xp,0);
    const maximum = progress.totals(db,uid);
    assert.equal(maximum.level,100);
    assert.equal(maximum.needed,0);
    const earnedAwards = countAwards();
    progress.credit(db,uid,"test:after100","Kiểm tra",2500,0);
    assert.equal(progress.totals(db,uid).xp,36535);
    assert.equal(progress.totals(db,uid).level,100);
    assert.equal(countAwards(),earnedAwards);
    assert.equal(progress.totals(db,uid).rp,maximum.rp);
  } finally {
    db.exec("ROLLBACK TO admin_test; RELEASE admin_test");
  }
  assert.equal(ui.withIcons("Thẻ x2 RP III"), "Thẻ x2 RP III");
  assert.equal(ui.withIcons("Thẻ x2 XP II"), "Thẻ x2 XP II");
  assert.ok(ui.withIcons("20 RP + Thẻ x2 RP III").endsWith(" + Thẻ x2 RP III"));
  assert.ok(ui.withIcons("9 chìa khoá").includes('aria-label="Chìa khóa"'));
  assert.ok(ui.withIcons("10 chìa khóa").includes('aria-label="Chìa khóa"'));
  const captured = (snapshot) => ({
    ...snapshot,
    ledger: Object.fromEntries(
      ["rp", "xp", "ap", "shield", "keys"].map((k) => [k, progress.history(db, uid, k)]),
    ),
  });
  const samples = [captured(s.progression)];
  const before = s.progression;
  assert.equal(before.xp, 0);
  assert.equal(before.today, 0);
  for (const [xp, level] of [
    [0, 1],
    [4, 1],
    [5, 2],
    [224, 9],
    [225, 10],
    [326, 10],
    [327, 11],
    [3025, 30],
    [7235, 50],
    [1e7, 100],
  ])
    assert.equal(progress.levelOf(xp).level, level);

  const p = () => progress.snapshot(db, uid);
  const collect = async () => {
    const x = (await state()).progression;
    samples.push(captured(x));
    return x;
  };
  const quest = handbook.getSpecialQuestCycle(db);
  db.prepare(
    "UPDATE special_quest_cycles SET quest_key='activity_points',target=15,reward_json=? WHERE cycle_key=?",
  ).run("{}", quest.cycle_key);
  await collect();
  await api("/api/me/avatar", { avatar: "🌿" }, 200, "PATCH");
  await collect();
  await api("/api/me/profile", { coverImage: "khu_rung_tri_thuc", namecardFrame: "leaves" }, 403, "PATCH");
  const post = before.guideId;
  assert.ok(post);
  await api("/api/posts/" + post);
  const heartbeat = (action, status = 200) => api("/api/handbook/heartbeat", { action, refId: post }, status);
  await heartbeat("read_post", 400);
  await heartbeat("start_post");
  await heartbeat("read_post", 400);
  db.prepare("UPDATE trial_time SET started=started-61000 WHERE user_id=? AND kind=?").run(
    uid,
    "post:" + post,
  );
  await heartbeat("read_post");
  await heartbeat("read_post");
  assert.equal((await collect()).xp, 30);
  await api("/api/posts/" + post + "/save", {});
  await collect();
  const answer = (key, answer, status) => api("/api/handbook/discover", { key, answer }, status);
  await answer("arena",2,400);
  await answer("profile", 0, 400);
  await api("/api/documents");
  await answer("doc",1,400);
  await answer("doc",0);
  await collect();
  await answer("shelf", 0, 400);
  await answer("shelf", 1);
  await answer("shelf", 1);
  await collect();
  await api("/api/study/sync", { mode: "focus", isRunning: true });
  await answer("study",1);
  await collect();

  await api("/api/competition/status");
  await answer("arena", 1, 400);
  await answer("arena", 2);
  assert.equal(p().xp,225);
  assert.equal((await collect()).level,10);
  assert.deepEqual(p().awards.map(a=>a.level), [2,3,4,5,6,7,8,9,10]);
  const beforeAck = p().rp;
  await api("/api/trial/level-seen",{level:2});
  await api("/api/trial/level-seen",{level:2});
  assert.equal(p().awards[0].level,3);
  assert.equal(p().rp,beforeAck);
  assert.equal(p().graduated,false);
  assert.equal((await state()).locked,true);
  await answer("explore",[1,2],400);
  await answer("explore",[1,2,0],400);
  await answer("explore",[1,2,4]);
  const graduate = await state();
  await api("/api/documents");
  await api("/api/study/sync",{mode:"focus",isRunning:true});
  samples.push(captured(graduate.progression));
  db.exec("SAVEPOINT simulate_days");
  const initial = p().rp;
  const real = Date.now;
  for (let i = 1; i <= 6; i++) {
    Date.now = () => real() + i * 86400000 * 2;
    progress.settle(db, uid, handbook.trialTools(db, uid));
    progress.settle(db, uid, handbook.trialTools(db, uid));
    assert.equal(p().days, i + 1);
    samples.push(captured(p()));
  }
  Date.now = real;
  assert.equal(p().rp, initial + 300);
  assert.equal(
    db.prepare("SELECT keys_count FROM user_chest_wallet WHERE user_id=?").get(uid).keys_count,
    29,
  );
  db.exec("ROLLBACK TO simulate_days;RELEASE simulate_days");
  assert.equal(graduate.progression.rp, 815);
  assert.equal(graduate.progression.days, 1);
  assert.equal(graduate.progression.graduated, true);
  assert.equal(graduate.keysCount, 19);
  assert.equal(graduate.shields, 3);
  assert.equal((await state()).keysCount, 19);
  const nc = await api("/api/users/" + uid + "/namecard");
  assert.equal(nc.user.level, 10);
  assert.ok(nc.user.limitedItems.frames.leaves.isPermanent);
  assert.ok(nc.user.limitedItems.covers.khu_rung_tri_thuc.isPermanent);
  assert.equal(nc.user.rp, undefined);
  assert.equal(nc.user.graduated, true);
  await api("/api/me/profile", { coverImage: "khu_rung_tri_thuc", namecardFrame: "leaves" }, 200, "PATCH");
  const equipped = await api("/api/users/" + uid + "/namecard");
  assert.equal(equipped.user.coverImage, "khu_rung_tri_thuc");
  assert.equal(equipped.user.namecardFrame, "leaves");
  const ledger = (kind, before = 0) => api("/api/me/points-history?kind=" + kind + "&before=" + before);
  await api("/api/me/points-history?kind=other", null, 400);
  await api("/api/me/points-history?kind=xp&before=-1", null, 400);
  assert.equal((await ledger("shield")).rows.filter((r) => r.label === "Khiên tốt nghiệp").length, 2);
  assert.equal(
    (await ledger("xp")).rows.reduce((n, r) => n + r.amount, 0),
    p().xp,
  );
  assert.equal(
    (await ledger("rp")).rows.reduce((n, r) => n + r.amount, 0),
    p().rp,
  );
  const cards = graduate.inventory.filter((i) => i.category === "the_diem");
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((c) => c.name).sort(), ["Thẻ x2 RP III", "Thẻ x2 XP III"]);
  const filtered = async (kind, flow) =>
    (await api("/api/me/points-history?kind=" + kind + "&flow=" + flow)).rows;
  await api("/api/me/points-history?kind=ap&flow=invalid", null, 400);
  assert.deepEqual(
    (await filtered("shield", "in")).map((r) => r.itemKey),
    ["shield_milestone", "shield_milestone", "shield_normal"],
  );
  assert.deepEqual(await filtered("shield", "out"), []);
  for (const card of cards) {
    assert.equal(card.quantity, 2);
    assert.equal(card.remainingBonus, 75);
    await api("/api/handbook/inventory/use", { inventoryId: card.id });
    await api("/api/handbook/inventory/use", { inventoryId: card.batches[1].id }, 400);
  }
  assert.equal((await state()).specialQuest,null);
  db.exec("SAVEPOINT daily_limits");
  assert.equal(progress.xpAvailable(db,uid),995);
  progress.credit(db,uid,"test:near","Gần trần",977,0);
  const remaining = () => db.prepare("SELECT remaining_bonus n FROM user_inventory WHERE user_id=? AND item_key='double_xp_3' AND activated_at IS NOT NULL").get(uid).n;
  const runTask = (key, ref) => handbook.recordDailyTaskProgress(db,uid,key,ref);
  const xpBefore = p().xp;
  assert.equal(runTask("light_streak",0).addedPoints,1);
  assert.equal(p().xp,xpBefore+18);
  assert.equal(remaining(),67);
  assert.equal(runTask("active_60m",1).addedPoints,4);
  assert.equal(runTask("active_60m",1).addedPoints,0);
  assert.equal(runTask("active_60m",2).addedPoints,4);
  assert.equal(runTask("arena_play",11).addedPoints,2);
  assert.equal(runTask("arena_play",11).addedPoints,0);
  assert.equal(runTask("arena_play",12).addedPoints,2);
  assert.equal(p().today,14);
  assert.equal(runTask("read_post",12).addedPoints,1);
  assert.equal(runTask("read_doc",14).addedPoints,0);
  for (const key of ["login","read_post","read_doc","light_streak"]) assert.ok(runTask(key,55).alreadyCompleted);
  const counts = JSON.parse(db.prepare("SELECT tasks_json FROM daily_energy_logs WHERE user_id=? ORDER BY id DESC LIMIT 1").get(uid).tasks_json);
  assert.equal(counts.arena_play.energyEarned,20);
  assert.equal(counts.active_60m.count,2);
  assert.equal(remaining(),67);
  assert.equal(p().today,15);
  progress.credit(db,uid,"intro:test","Tân binh",5,0);
  assert.equal(p().xp,xpBefore+23);
  db.exec("ROLLBACK TO daily_limits; RELEASE daily_limits");
  progress.credit(db,uid,"test:special","Mở nhiệm vụ đặc biệt",720,0);
  assert.equal(progress.levelReward(51).rp,245);
  assert.equal(progress.levelReward(100).rp,265);
  for (let level=2; level<=100; level++) assert.equal(progress.levelReward(level).rp % 5,0);
  const savedRP = p().rp;
  const postBody = {
    title: "Bài kiểm tra tích luỹ kinh nghiệm",
    content: "Chia sẻ kinh nghiệm tìm kiếm tài liệu học thuật trên diễn đàn.",
    topic: "Thảo luận chung",
  };
  await api("/api/posts", postBody, 201);
  await api("/api/posts", { ...postBody, title: "Bài kiểm tra tích luỹ thứ hai" }, 201);
  await api("/api/posts", { ...postBody, title: "Bài kiểm tra vượt trần bài viết" }, 201);
  assert.equal(p().today, 10);
  assert.equal(p().rp, savedRP + 165);
  assert.equal(p().xp, 1100);
  const earn = (type, amount, id) =>
    progress.contribution(db, uid, type, amount, "test", id, "Thử nghiệm").points;
  assert.equal(earn("helpful_received", 2, 1), 2);
  assert.equal(earn("weekly_active_reward", 5, 2), 5);
  assert.equal(p().today, 10);
  assert.equal(p().rp, savedRP + 165);
  assert.equal(earn("response_created", 2, 3), 2);
  assert.equal(earn("response_created", 2, 4), 2);
  assert.equal(earn("document_discussion", 1, 5), 1);
  assert.equal(p().today, 15);
  assert.equal(earn("document_approved", 5, 7), 0);
  assert.equal(earn("community_created", 15, 8), 0);
  assert.equal(p().today, 15);
  assert.equal(p().rp, savedRP + 215);
  const comp = db.prepare("SELECT id FROM weekly_competitions LIMIT 1").get().id;
  for (const phase of [1, 2, 3]) {
    db.prepare(
      "INSERT INTO competition_phase_results(competition_id,user_id,phase,best_score) VALUES(?,?,?,?)",
    ).run(comp, uid, phase, 1000);
    assert.equal(handbook.awardArenaPhasePoints(db, comp, phase).awarded, 1);
    assert.equal(handbook.awardArenaPhasePoints(db, comp, phase).awarded, 0);
  }
  assert.equal(p().today, 15);
  assert.equal(p().ap, 42);
  assert.equal(p().rp, savedRP + 320 + 30);
  assert.equal((await state()).specialQuest.rewardClaimed, true);
  handbook.recordSpecialQuestProgress(db, uid, "activity_points", 15, "repeat");
  assert.equal(p().rp, savedRP + 350);
  const beforeChest = p();
  const keysBefore = (await state()).keysCount;
  const result = await api("/api/handbook/chest/open", { mode: "x10" });
  assert.equal(result.results.length, 10);
  assert.equal((await filtered("keys", "out"))[0].amount, -9);
  assert.ok((await filtered("keys", "in")).every((r) => r.amount > 0));
  assert.equal(
    (await ledger("keys")).rows.reduce((n, r) => n + r.amount, 0),
    result.keysCount,
  );
  assert.equal(result.keysCount, keysBefore - 9);
  assert.equal(p().ap, beforeChest.ap);
  assert.equal(p().xp, beforeChest.xp);
  assert.equal(
    p().rp,
    beforeChest.rp + result.results.reduce((n, r) => n + (r.awardedRP || r.convertedRP || 0), 0),
  );
  db.prepare("UPDATE user_chest_wallet SET keys_count=8 WHERE user_id=?").run(uid);
  await api("/api/handbook/chest/open", { mode: "x10" }, 400);
  db.prepare("UPDATE trial_time SET started=started-1500000 WHERE user_id=? AND kind='focus'").run(uid);
  const study = await api("/api/study/complete", { durationMinutes: 25 });
  assert.equal(study.pointsAwarded, 0);
  for (const key of ["light_streak", "active_60m", "reply_post", "arena_play"]) {
    handbook.recordDailyTaskProgress(db, uid, key);
    handbook.recordDailyTaskProgress(db, uid, key);
  }
  const daily = db
    .prepare(
      "SELECT SUM(xp-bonus_xp) xp, SUM(rp-bonus_rp) rp, SUM(bonus_xp) bx FROM reward_log WHERE user_id=? AND source GLOB 'daily:*'",
    )
    .get(uid);
  assert.equal(daily.xp, 195);
  assert.equal(daily.rp, 20);
  assert.equal(daily.bx, 75);
  assert.equal((await state()).progression.today, 15);
  assert.equal(progress.day(Date.parse("2026-12-13T16:59:59Z")), "2026-12-13");
  assert.equal(progress.day(Date.parse("2026-12-13T17:00:00Z")), "2026-12-14");
  const postRef = db
    .prepare(
      "SELECT reference_id FROM contribution_events WHERE user_id=? AND event_type='post_created' AND points>0 LIMIT 1",
    )
    .get(uid).reference_id;
  const balance = p().rp;
  progress.contribution(db, uid, "post_hidden", -3, "post", postRef, "Ẩn");
  assert.equal(p().rp, balance - 30);
  assert.equal(p().today, 15);
  progress.contribution(db, uid, "post_restored", 3, "post", postRef, "Hoàn");
  assert.equal(p().rp, balance);
  assert.equal(p().today, 15);
  const apLog = await ledger("ap");
  assert.ok(apLog.rows.some((r) => r.amount === -3));
  assert.equal(
    apLog.rows.reduce((n, r) => n + r.amount, 0),
    p().ap,
  );

  for (let i = 0; i < 26; i++) progress.credit(db, uid, "entry" + i, "Page", 0, 1);
  const page = await ledger("rp");
  assert.equal(page.rows.length, 20);
  assert.ok(page.before > 0);
  const nextPage = await ledger("rp", page.before);
  assert.ok(nextPage.rows.length > 0 && nextPage.rows.every((r) => r.id < page.before));

  const saved = p().rp;
  assert.throws(() =>
    progress.atomic(db, () => {
      progress.credit(db, uid, "failed", "Rollback", 1, 100);
      throw Error("rollback");
    }),
  );
  assert.equal(p().rp, saved);
  assert.equal(progress.has(db, uid, "failed"), false);
  cookie = "";
  csrf = "";
  await api("/api/trial/start", {}, 201);
  const student = await api("/api/session");
  uid = student.user.id;
  csrf = student.csrfToken;
  const gift=handbook.createHandbookGiftClaim(db,{targetUserId:uid,rewardKind:"item",itemKey:"double_rp_1"});
  await api("/api/handbook/gifts/"+gift.id+"/claim",{});
  const lockedState=await state();
  assert.equal(lockedState.locked,true);
  assert.ok(lockedState.inventory.some(item=>item.itemKey==="double_rp_1"));
  assert.equal(lockedState.tasks,undefined);
  assert.notEqual(uid, session.user.id);
  assert.deepEqual((await ledger("ap")).rows, []);
  await api("/api/study/sync",{mode:"focus",isRunning:true},403);
  await api("/api/documents",null,403);
  await api("/api/competition/status",null,403);
  await api("/api/handbook/chest/open",{mode:"x1"},403);
  for(const step of progress.steps.slice(0,6)) assert.ok(progress.discover(db,uid,step.key));
  progress.credit(db,uid,"test:unlock","Cấp 10",225,0);
  progress.credit(db,uid,"intro:explore","Sổ tay khám phá",0,0);
  const focus = async (minutes) => {
    await api("/api/study/sync", { mode: "focus", isRunning: true });
    db.prepare("UPDATE trial_time SET started=started-? WHERE user_id=? AND kind='focus'").run(
      minutes * 60000,
      uid,
    );
    return (await api("/api/study/complete", { durationMinutes: minutes })).pointsAwarded;
  };
  assert.equal(await focus(25), 2);
  assert.equal(await focus(50), 4);
  for (let i = 0; i < 2; i++) {
    const studyState = await state();
    assert.equal(studyState.progression.today, 7);
    assert.equal(studyState.tasks.find((t) => t.key === "study_25m").pointsEarned, 6);
  }
  assert.equal(await focus(125), 8);
  assert.equal((await state()).progression.today, 15);
  assert.equal((await ledger("ap")).rows.length, 8);
  assert.equal((await ledger("rp")).rows.filter((r) => r.label === "Tự học").length, 7);
  cookie = "";
  csrf = "";
  await api("/api/trial/start", {}, 201);
  const writer = await api("/api/session");
  uid = writer.user.id;
  csrf = writer.csrfToken;
  progress.credit(db,uid,"test:unlock","Cấp 10",225,0);
  progress.credit(db,uid,"intro:explore","Sổ tay khám phá",0,0);
  await state();
  for (let i = 1; i <= 8; i++) {
    await api("/api/posts/" + post + "/responses", { content: "Phản hồi thử nghiệm thứ " + i }, 201);
  }
  const replyState = await state();
  const replyTask = replyState.tasks.find((t) => t.key === "reply_post");
  assert.equal(replyTask.count, 8);
  assert.equal(replyTask.energyEarned, 30);
  assert.equal(replyTask.points, 0);
  assert.equal(replyTask.xp, 15);
  assert.equal(replyTask.pointsEarned, 14);
  assert.equal(replyTask.maxPointsPerDay, null);
  assert.equal(replyState.progression.today, 15);
  assert.equal(replyState.specialQuest, null);
  assert.equal(replyState.progression.rp, 5 + 14 * 5 + 260 + 45);
  assert.equal(
    (await ledger("rp")).rows
      .filter((row) => row.label === "Phản hồi")
      .reduce((sum, row) => sum + row.amount, 0),
    70,
  );
  assert.equal((await ledger("ap")).rows.length, 8);
  assert.equal((await ledger("xp")).rows.filter((row) => row.label === replyTask.label).length, 8);
  const shieldBalance = (await ledger("shield")).rows.length;
  db.prepare(
    "UPDATE user_inventory SET expires_at=datetime('now','-1 hour') WHERE user_id=? AND category='khien'",
  ).run(uid);
  handbook.getInventoryShieldsCount(db, uid);
  handbook.getInventoryShieldsCount(db, uid);
  const expired = (await ledger("shield")).rows;
  assert.equal(expired.length, shieldBalance + 1);
  assert.equal(expired[0].amount, -1);
  assert.equal(expired[0].itemKey, "shield_normal");
  const grant = (key, days, rarity) =>
    handbook.grantShieldWithCapacity(db, uid, key, 1, days, rarity, 1, 1, "Quà tặng");
  grant("shield_normal", 7, "common");
  grant("shield_sparkle", 14, "rare");
  grant("shield_radiant", 30, "legendary");
  grant("shield_normal", 7, "common");
  assert.equal(handbook.getInventoryShieldsCount(db, uid), 1);
  const movements = (await ledger("shield")).rows.slice(0, 5).map((r) => [r.itemKey, r.amount]);
  assert.deepEqual(movements, [
    ["shield_radiant", 1],
    ["shield_sparkle", -1],
    ["shield_sparkle", 1],
    ["shield_normal", -1],
    ["shield_normal", 1],
  ]);
  handbook.consumeSoonestInventoryShield(db, uid);
  assert.equal((await filtered("shield", "out"))[0].itemKey, "shield_radiant");
  assert.equal(
    (await ledger("shield")).rows.reduce((n, r) => n + r.amount, 0),
    0,
  );
  const original = p();
  assert.ok(progress.debit(db, uid, "test:debit", "Điều chỉnh thử nghiệm", 1, 2));
  assert.equal(progress.debit(db, uid, "test:debit", "Điều chỉnh thử nghiệm", 1, 2), false);
  assert.equal((await filtered("xp", "out"))[0].amount, -1);
  assert.equal((await filtered("rp", "out"))[0].amount, -2);
  assert.equal(p().xp, original.xp - 1);
  assert.equal(p().rp, original.rp - 2);
  assert.throws(() => progress.debit(db, uid, "test:excess", "Vượt số dư", original.xp, 0));
  const prior = await ledger("shield");
  progress.init(db);
  assert.deepEqual(await ledger("shield"), prior);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  progress.credit(db,uid,"test:cap","Đủ điểm",1000,0);
  assert.ok((await state()).tasks.every(t=>t.xp===0 && t.points===0));
  cookie = "";
  csrf = "";
  await api("/api/trial/start", {}, 201);
  const timerSession = await api("/api/session");
  uid = timerSession.user.id;
  csrf = timerSession.csrfToken;
  progress.credit(db,uid,"intro:explore","Sổ tay khám phá",0,0);
  const getTask = (data,key) => data.tasks.find(t=>t.key===key);
  const checkTimer = async (before, seconds) => {
    db.prepare("UPDATE daily_energy_logs SET active_seconds=? WHERE user_id=? AND date_key=?").run(before,uid,progress.day());
    db.prepare("UPDATE trial_time SET started=? WHERE user_id=? AND kind='active'").run(Date.now()-seconds*1000,uid);
    return api("/api/handbook/heartbeat",{visibleSeconds:seconds});
  };
  const first = await state();
  assert.equal(getTask(first,"active_60m").label,"Hoạt động 0/60 phút");
  assert.equal(getTask(first,"light_streak").progressText,"0/1 phút");
  assert.equal(getTask(first,"read_doc").progressText,"0/1 phút");
  assert.equal(getTask(first,"read_post").progressText,"0/1 phút");
  for (const key of ["arena_play","study_25m","create_post","reply_post"]) assert.equal(getTask(first,key).progressText,"");
  assert.equal((await checkTimer(44,15)).activeSecondsToday,59);
  assert.equal((await checkTimer(59,1)).updates[0].actionKey,"light_streak");
  assert.equal(getTask(await state(),"light_streak").progressText,"1/1 phút");
  const hour = await checkTimer(3585,15);
  assert.equal(hour.activeSecondsToday,3600);
  assert.equal(hour.updates[0].addedEnergy,65);
  assert.equal(hour.updates[0].addedPoints,4);
  const duplicate = await api("/api/handbook/heartbeat",{visibleSeconds:15});
  assert.equal(duplicate.activeSecondsToday,3600);
  assert.equal(getTask(await state(),"active_60m").label,"Hoạt động 60/120 phút");
  assert.equal((await checkTimer(7185,15)).updates[0].addedEnergy,0);
  const secondHour = getTask(await state(),"active_60m");
  assert.equal(secondHour.label,"Hoạt động 120/180 phút");
  assert.equal(secondHour.count,2);
  assert.equal(secondHour.energyEarned,65);
  assert.equal(secondHour.pointsEarned,8);
  const amounts = db.prepare("SELECT xp,rp FROM reward_log WHERE user_id=? AND source GLOB 'daily:*:active_60m*'").all(uid);
  assert.equal(amounts.length,2);
  assert.ok(amounts.every(r=>r.xp===45 && r.rp===20));
  await checkTimer(10785,15);
  const partial = getTask(await state(),"active_60m");
  assert.equal(partial.points,1);
  assert.equal(partial.rp,5);
  assert.equal((await checkTimer(14385,15)).updates[0].addedPoints,1);
  const limitTask = getTask(await state(),"active_60m");
  assert.equal(limitTask.points,0);
  assert.equal(limitTask.rp,0);
  assert.equal((await checkTimer(17985,15)).updates[0].addedPoints,0);
  const hourlyRows = db.prepare("SELECT xp,rp FROM reward_log WHERE user_id=? AND source GLOB 'daily:*:active_60m*' ORDER BY id").all(uid);
  assert.deepEqual(hourlyRows.map(row=>row.rp),[20,20,20,5,0]);
  assert.ok(hourlyRows.every(row=>row.xp===45));
  db.exec("SAVEPOINT weekly");
  for (const [count,expected] of [[2,0],[3,30],[4,30],[5,40],[6,40],[7,50]]) {
    db.exec("SAVEPOINT tier");
    const start = p();
    for(let i=0;i<count;i++) db.prepare("INSERT OR IGNORE INTO activity_days(user_id,activity_date) VALUES(?,date('2026-01-05',?))").run(uid,"+"+i+" days");
    progress.awardWeeklyActivity(db,"2026-01-11");
    assert.equal(p().rp,start.rp);
    progress.awardWeeklyActivity(db,"2026-01-12");
    progress.awardWeeklyActivity(db,"2026-01-13");
    assert.equal(p().rp,start.rp+expected);
    assert.equal(p().ap,start.ap);
    db.exec("ROLLBACK TO tier; RELEASE tier");
  }
  db.exec("ROLLBACK TO weekly; RELEASE weekly");
  const board = await api("/api/leaderboard");
  assert.equal(board.levelCurrentUser.level,p().level);
  assert.ok(board.levelLeaderboard.some(u=>u.id===uid));
  assert.ok(board.levelLeaderboard.every((u,i,all)=>u.rank===i+1 && !("xp" in u) && (!i || u.level<=all[i-1].level)));
  db.prepare("DELETE FROM activity_days WHERE user_id=?").run(uid);
  db.prepare("INSERT INTO activity_days(user_id,activity_date) VALUES(?,date(?,'-3 days'))").run(uid,progress.day());
  handbook.grantShieldWithCapacity(db,uid,"shield_milestone",1,null,"rare",3,1,"Mốc chuỗi");
  handbook.grantShieldWithCapacity(db,uid,"shield_sparkle",1,14,"rare",3,1,"Thử khiên");
  const bag = await state();
  assert.equal(bag.restoreShieldsCost,2);
  assert.equal(bag.shields,3);
  const lasting = bag.inventory.find(x=>x.itemKey==="shield_milestone");
  const sparkle = bag.inventory.find(x=>x.itemKey==="shield_sparkle");
  assert.equal(lasting.rarity,"mythic");
  const restore = (shieldIds,status) => api("/api/auth/restore-streak",{shieldIds},status);
  await restore([],400);
  await restore([lasting.id],400);
  await restore([lasting.id,lasting.id],409);
  await restore([lasting.id,9999999],409);
  assert.equal((await state()).shields,3);
  assert.equal((await restore([sparkle.id,lasting.id],200)).shields,1);
  const restored = await state();
  assert.equal(restored.restoreShieldsCost,0);
  assert.equal(restored.inventory.find(x=>x.category==="khien").itemKey,"shield_normal");
  await restore([lasting.id,sparkle.id],400);
  progress.credit(db,uid,"intro:arena","Đấu trường",0,0);
  const arena = "/api/competition/session/";
  for (const track of ["main","free"]) {
    db.prepare("DELETE FROM competition_questions WHERE competition_id=? AND phase=2 AND track=?").run(comp,track);
    for (let i=1;i<=10;i++) db.prepare("INSERT INTO competition_questions(competition_id,phase,question_index,question_text,option_a,option_b,option_c,option_d,correct_option,track) VALUES(?,2,?,'Câu hỏi','1','2','3','4','A',?)").run(comp,i,track);
  }
  for (const attempt of [1,2]) {
    const sessionToken = "timer-test-"+attempt;
    const sid = db.prepare("INSERT INTO competition_sessions(session_token,user_id,competition_id,phase,attempt_number,server_start_timestamp_ms,remaining_seconds,is_shuffled,active_items_json) VALUES(?,?,?,2,?,?,60,0,?)").run(sessionToken,uid,comp,attempt,Date.now(),JSON.stringify({cloakLimit:1})).lastInsertRowid;
    const answer = (questionIndex,selectedOption,sequence=0) => api(arena+(sequence ? "selection" : "answer"),{sessionToken,questionIndex,selectedOption,sequence});
    const expire = () => db.prepare("UPDATE competition_sessions SET server_start_timestamp_ms=? WHERE id=?").run(Date.now()-66000,sid);
    await api(arena+"cloak-submit",{sessionToken,corrections:[]},400);
    for(let i=1;i<=9;i++) await answer(i,i===2?"B":"A");
    assert.deepEqual(await answer(10,"A",2),{saved:true});
    assert.deepEqual(await answer(10,"B",1),{saved:false});
    expire();
    if (attempt===2) await api(arena+"heartbeat",{sessionToken});
    const review = await answer(10,"A");
    assert.deepEqual(review.wrongQuestionIndices,[2]);
    assert.equal(review.questionsSummary[1].selectedOption,"B");
    assert.ok(review.questionsSummary.every(q=>!q.correctOption));
    assert.equal((await api(arena+"heartbeat",{sessionToken})).status,"in_progress");
    const result = await api(arena+"cloak-submit",{sessionToken,corrections:[{questionIndex:2,selectedOption:"A"}]});
    assert.equal(result.finalResult.correctCount,10);
    assert.equal(result.finalResult.correctPoints,580);
    await api(arena+"cloak-submit",{sessionToken,corrections:[]},400);
  }
  if (process.argv.includes("--preview")) {
    const out = path.join(__dirname, "..", "scratch", "RESEARCH-Trial.html");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    require("../scripts/trial-preview.cjs")(samples, out);
    console.log(out);
  }
  console.log("9 steps, graduation, 7 days, caps, Arena, chest, cards, rollback passed");
}
process.on("exit", () => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
setTimeout(() => {
  console.error("Timeout");
  process.exit(2);
}, 12000);
main()
  .then(() => {
    console.log("OK");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
