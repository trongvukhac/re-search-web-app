const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { Readable, Writable } = require("node:stream");
const { DatabaseSync } = require("node:sqlite");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "rs-check-"));
fs.mkdirSync(path.join(dir, "scripts"));
fs.cpSync(path.join(__dirname,"../admin-preview"),path.join(dir,"admin-preview"),{recursive:true});
for (const file of [
  "server.js",
  "games_realtime.cjs",
  "achievements.cjs","achievements.json",
  "app-version.cjs",
  "auth-secrets.cjs",
  "upload-storage.cjs",
  "cover-guard.cjs",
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
fs.cpSync(path.join(__dirname, "../events"), path.join(dir, "events"), { recursive: true });
fs.cpSync(path.join(__dirname, "../public/assets/events"), path.join(dir, "public/assets/events"), { recursive: true });
fs.cpSync(path.join(__dirname, "../public/assets/points"), path.join(dir, "public/assets/points"), {
  recursive: true,
});
fs.cpSync(path.join(__dirname,"../public/assets/games"),path.join(dir,"public/assets/games"),{recursive:true});
fs.mkdirSync(path.join(dir,"public/assets/titles"),{recursive:true});
for(const file of ["art.js","ui.js"]) fs.copyFileSync(path.join(__dirname,"../public/assets/titles",file),path.join(dir,"public/assets/titles",file));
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
  assert.equal((await api("/api/competition/as1-recap")).me,null);
  await api("/api/me/achievements",null,401);
  assert.deepEqual((await api("/api/posts?mine=1")).posts, []);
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
    await api("/api/competition/as1-recap");
    const endpoint = '/api/me/achievements';
    const ach = () => api(endpoint);
    assert.equal((await ach()).items.length,91);
    assert.equal((await ach()).items.find(t=>t.id==='DH91').level,0);
    await api(endpoint,{title:'DH01'},403,'PATCH');
    csrf=profile.csrfToken;
    await api(endpoint,{title:'DH01'},403,'PATCH');
    await api(endpoint,{title:'DH99'},403,'PATCH');
    const post=db.prepare("INSERT INTO posts(author_id,title,content,topic) VALUES(?,'Demo','Test','Test')").run(id).lastInsertRowid;
    db.prepare('UPDATE posts SET read_count=read_count+50 WHERE id=?').run(post);
    const first=await ach();
    const entries=first.items;
    assert.equal(first.awards.find(a=>a.id==='DH01').xp,25);
    assert.equal(first.awards.find(a=>a.id==='DH01').level,1);
    const balance=progress.totals(db,id).xp;
    await api(endpoint,{ack:first.awards.at(-1).notice});
    assert.deepEqual((await ach()).awards,[]);
    assert.equal(progress.totals(db,id).xp,balance);
    assert.equal(entries.find(x=>x.id==='DH01').level,1);
    assert.equal(entries.find(x=>x.id==='DH86').value,50);
    await api(endpoint,{title:'DH01'},200,'PATCH');
    const card=await api('/api/users/'+id+'/namecard');
    assert.equal(card.showcase.badge.id,'DH01');
    db.prepare('DELETE FROM posts WHERE id=?').run(post);
    assert.equal((await ach()).items[0].level,1);
    await api(endpoint,{title:'auto'},200,'PATCH');
    assert.equal((await api('/api/users/'+id+'/namecard')).showcase.badge,null);
    const tracker=require(path.join(dir,'achievements.cjs'));
    const page={book:'book_test',pages:2,page:1,spread:true};
    for(let i=0;i<=89;i++)tracker.reading(db,id,page,100000+i*20000);
    assert.equal((await ach()).items[10].value,0);
    tracker.reading(db,id,page,1900000);
    const addPage=db.prepare("INSERT INTO reading_ticks VALUES(?,?,?,?,?,?)");
    addPage.run(id,"book_odd",5,1,900,1);
    addPage.run(id,"book_odd",5,2,900,1);
    addPage.run(id,"book_half",4,1,900,1);
    addPage.run(id,"book_half",4,2,899,1);
    assert.equal((await ach()).items[10].value,1);
    db.prepare("UPDATE reading_ticks SET seconds=900 WHERE user_id=? AND book='book_half' AND page=2").run(id);
    assert.equal((await ach()).items[10].value,2);
    addPage.run(id,"book_odd",5,3,1,1);
    const books=(await ach()).items;
    assert.equal(books[10].value,3);
    assert.equal(books[11].value,1);
    for(const table of ['reading_ticks','achievement_levels','achievement_reads'])db.prepare('DELETE FROM '+table+' WHERE user_id=?').run(id);
    console.log('91 titles, thresholds, unlocks, permissions, Namecard, spread reading OK');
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
    // Simulate a previous installation with all five DH52 milestones but no XP.
    const capped=progress.xpAvailable(db,id);
    progress.credit(db,id,'test:cap','Giới hạn tuần',capped,0);
    assert.equal(progress.xpAvailable(db,id),0);
    const beforeRewards=progress.totals(db,id).xp;
    db.prepare("INSERT INTO achievement_levels VALUES(?,'DH52',5)").run(id);
    db.exec("DELETE FROM kv_store WHERE key='achievement_xp_backfill_v1'");
    tracker.install(db);
    assert.equal(progress.totals(db,id).xp-beforeRewards,875);
    assert.equal(progress.xpAvailable(db,id),0);
    tracker.install(db);
    db.exec("DELETE FROM kv_store WHERE key='achievement_xp_backfill_v1'");
    tracker.install(db);
    assert.equal(progress.totals(db,id).xp-beforeRewards,875);
    const migrated=await ach();
    assert.deepEqual(migrated.awards.filter(a=>a.id==='DH52'&&a.backfill).map(a=>a.xp),[25,50,100,200,500]);
    assert.equal(Object.values(migrated.stones).reduce((a,b)=>a+b),migrated.items.reduce((sum,x)=>sum+x.level,0));
    await api(endpoint,{ack:migrated.awards.at(-1).notice});
    assert.deepEqual((await ach()).awards,[]);
    db.prepare("INSERT INTO posts(author_id,title,content,topic) VALUES(?,'A','Demo','Demo'),(?,'B','Demo','Demo'),(?,'C','Demo','Demo')").run(id,id,id);
    const jumped=await ach();
    assert.deepEqual(jumped.awards.filter(a=>a.id==='DH01').map(a=>a.level),[2,3]);
    assert.equal(db.prepare("SELECT count(*) n FROM reward_log WHERE user_id=? AND source LIKE 'achievement:DH01:%'").get(id).n,3);
    console.log("XP, migration rerun, stone totals, weekly cap, multiple milestones and banner acknowledgment OK");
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
  let threshold = 0;
  for (let n = 1; n < 100; n++) {
    const {level,needed} = progress.levelOf(threshold);
    assert.equal(level,n);
    assert.equal(needed % 5,0);
    if (n >= 40) assert.equal(needed,5*Math.ceil(220*1.05**(n-40)/5));
    threshold += needed;
    assert.equal(progress.levelOf(threshold-1).level,n);
  }
  assert.equal(threshold,82975);
  const priorAwards = countAwards();
  db.exec("SAVEPOINT curve_test");
  try {
    db.prepare("DELETE FROM kv_store WHERE key IN ('progression_curve_v2','non_admin_curve_removed_v1')").run();
    const before = progress.totals(db,uid);
    const available = progress.xpAvailable(db,uid);
    db.prepare("INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,'intro:curve','Test','2020-01-01',?,0,0,0)").run(uid,8225-before.xp);
    const addCurve = db.prepare("INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,'curve:v2','Test','2020-01-01',1085,0,0,0)");
    addCurve.run(uid);
    assert.equal(progress.totals(db,uid).level,53);
    progress.init(db);
    progress.init(db);
    const migrated = progress.totals(db,uid);
    assert.equal(migrated.level,51);
    assert.equal(migrated.xp,8225);
    assert.equal(db.prepare("SELECT xp FROM removed_curve_xp WHERE user_id=?").get(uid).xp,1085);
    assert.equal(progress.history(db,uid,"xp").rows.some(r=>r.amount===1085),false);
    assert.equal(progress.xpAvailable(db,uid),available);
    assert.equal(progress.snapshot(db,uid).todayXP,5);
    assert.equal(countAwards(),priorAwards);
    assert.equal(migrated.rp,before.rp);
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
    addCurve.run(uid);
    const adminBefore = progress.totals(db,uid);
    db.exec("DELETE FROM kv_store WHERE key='non_admin_curve_removed_v1'; DELETE FROM removed_curve_xp");
    progress.init(db);
    assert.deepEqual(progress.totals(db,uid),adminBefore);
  } finally {
    db.exec("ROLLBACK TO curve_test; RELEASE curve_test");
  }
  db.exec("SAVEPOINT admin_test");
  try {
    const availableBeforeAdmin = progress.xpAvailable(db,uid);
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
    assert.equal(progress.xpAvailable(db,uid),availableBeforeAdmin);
    const admin = progress.totals(db,uid);
    assert.equal(admin.xp,51220);
    assert.equal(admin.needed,2525);
    assert.equal(progress.snapshot(db,uid).todayXP,5);
    assert.equal(progress.history(db,uid,"xp").rows[0].amount,51215);
    assert.equal(admin.level,90);
    assert.equal(admin.current,0);
    progress.credit(db,uid,"test:admin","Kiểm tra",10,0);
    assert.equal(progress.totals(db,uid).current,10);
    assert.equal(progress.snapshot(db,uid).todayXP,15);
    assert.equal(progress.totals(db,uid).rp,admin.rp);
    assert.equal(countAwards(),priorAwards);
    db.prepare("UPDATE users SET role='student' WHERE id=?").run(uid);
    assert.equal(progress.totals(db,uid).xp,51230);
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
    assert.equal(progress.totals(db,uid).xp,51230);
    db.exec("CREATE TABLE IF NOT EXISTS admin_level_offsets(user_id INTEGER PRIMARY KEY,xp INTEGER NOT NULL)");
    db.prepare("INSERT OR REPLACE INTO admin_level_offsets VALUES(?,?)").run(uid,51215);
    db.prepare("DELETE FROM reward_log WHERE user_id=? AND source='admin:level90'").run(uid);
    progress.init(db);
    progress.init(db);
    assert.equal(progress.totals(db,uid).xp,51230);
    assert.equal(progress.totals(db,uid).current,10);
    assert.equal(countAwards(),priorAwards);
    progress.credit(db,uid,"intro:test:next","Lên cấp",2515,0);
    assert.equal(progress.totals(db,uid).level,91);
    assert.equal(countAwards(),priorAwards+1);
    progress.credit(db,uid,"intro:level-test","Kiểm tra",82975-progress.totals(db,uid).xp,0);
    const maximum = progress.totals(db,uid);
    assert.equal(maximum.level,100);
    assert.equal(maximum.needed,0);
    const earnedAwards = countAwards();
    progress.credit(db,uid,"test:after100","Kiểm tra",2500,0);
    assert.equal(progress.totals(db,uid).xp,85475);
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
    [329, 10],
    [330, 11],
    [3065, 30],
    [7830, 50],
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
  const postGuide = (await state()).progression.steps.find(step=>step.key==="doc");
  assert.equal(postGuide.label,"Tạo bài đăng sao cho chuẩn mực");
  assert.deepEqual(postGuide.question,["Nội dung bài đăng cần tối thiểu bao nhiêu ký tự?",["25","50","100","500"]]);
  for (const wrong of [1,2,3]) await answer("doc",wrong,400);
  await answer("doc",0);
  await answer("doc",0);
  assert.equal(db.prepare("SELECT sum(xp) n FROM reward_log WHERE user_id=? AND source='intro:doc'").get(uid).n,25);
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
  assert.equal(progress.xpAvailable(db,uid),1495);
  progress.credit(db,uid,"test:near","Gần trần",1477,0);
  const remaining = () => db.prepare("SELECT remaining_bonus n FROM user_inventory WHERE user_id=? AND item_key='double_xp_3' AND activated_at IS NOT NULL").get(uid).n;
  const runTask = (key, ref) => handbook.recordDailyTaskProgress(db,uid,key,ref);
  db.exec("SAVEPOINT energy_milestones");
  try {
    const wallet = () => db.prepare("SELECT keys_count n FROM user_chest_wallet WHERE user_id=?").get(uid).n;
    const initial = wallet();
    const setEnergy = db.prepare("UPDATE daily_energy_logs SET total_energy=? WHERE user_id=? AND date_key=?");
    setEnergy.run(15,uid,progress.day());
    assert.equal(runTask("light_streak",0).keysAwardedNow,2);
    assert.equal(wallet(),initial+1);
    assert.equal(runTask("light_streak",0).alreadyCompleted,true);
    setEnergy.run(35,uid,progress.day());
    assert.equal(runTask("active_60m",1).keysAwardedNow,3);
    assert.equal(wallet(),initial+3);
    runTask("arena_play",11);
    assert.equal(wallet(),initial+3);
  } finally {
    db.exec("ROLLBACK TO energy_milestones; RELEASE energy_milestones");
  }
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
  const ownPosts = (await api("/api/posts?mine=1")).posts;
  assert.ok(ownPosts.length >= 3 && ownPosts.every(post => post.isAuthor));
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
  const originalUser=db.prepare("SELECT email,role FROM users WHERE id=?").get(uid);
  try {
    db.prepare("UPDATE users SET email='recap@vanlanguni.vn',role='student' WHERE id=?").run(uid);
    const recap=()=>api("/api/competition/as1-recap");
    for (const route of ["/api/admin/preview","/api/admin/preview/app.js","/api/admin/preview/styles.css"]) await api(route,null,403);
    assert.ok(Array.isArray((await api("/api/feed")).posts));
    await api("/api/me/feed-activity");
    db.prepare("UPDATE users SET role='admin' WHERE id=?").run(uid);
    assert.ok(Array.isArray((await api("/api/feed")).posts));
    await api("/api/me/feed-activity");
    assert.equal((await recap()).me,null);
    const player=db.prepare("INSERT INTO users(email,password_hash,display_name,role) VALUES('player@vanlanguni.vn','x','Player','student')").run().lastInsertRowid;
    const add=db.prepare("INSERT INTO competition_phase_results(competition_id,user_id,phase,best_score,updated_at) VALUES(?,?,?,?,?)");
    add.run(comp,player,1,150,"2026-10-04 17:00:00");
    add.run(comp,player,2,50,"2026-12-20 16:59:59");
    add.run(comp,player,3,400,"2026-12-20 17:00:00");
    const result=await recap();
    assert.equal(result.top[0].score,200);
    assert.equal(result.top[0].rank,1);
    db.prepare("UPDATE users SET role='student' WHERE id=?").run(uid);
    await api("/api/competition/as1-claim",{},403);
    db.prepare("UPDATE competition_phase_results SET user_id=? WHERE user_id=?").run(uid,player);
    assert.equal((await recap()).reward,"available");
    assert.equal((await api("/api/competition/as1-claim",{})).claimed,true);
    assert.equal((await api("/api/competition/as1-claim",{})).claimed,true);
    assert.equal((await recap()).reward,"settled");
    assert.equal(db.prepare("SELECT count(*) n FROM notifications WHERE user_id=? AND title='Đã nhận thưởng mùa AS1'").get(uid).n,1);
    db.prepare("UPDATE competition_phase_results SET user_id=? WHERE user_id=? AND competition_id=?").run(player,uid,comp);
    db.prepare("DELETE FROM users WHERE id=?").run(player);
  } finally {
    db.exec("DELETE FROM reward_log WHERE source='admin:level90' AND user_id="+uid);
    db.prepare("UPDATE users SET email=?,role=? WHERE id=?").run(originalUser.email,originalUser.role,uid);
  }
  for (const phase of [1, 2, 3]) {
    db.prepare(
      "INSERT INTO competition_phase_results(competition_id,user_id,phase,best_score) VALUES(?,?,?,?)",
    ).run(comp, uid, phase, 1000);
    assert.equal(handbook.awardArenaPhasePoints(db, comp, phase).awarded, 1);
    assert.equal(handbook.awardArenaPhasePoints(db, comp, phase).awarded, 0);
  }
  assert.equal(p().today, 15);
  assert.equal(p().ap, 22);
  assert.equal(p().rp, savedRP + 315);
  handbook.recordSpecialQuestProgress(db, uid, "activity_points", 15, "repeat");
  assert.equal((await state()).specialQuest.rewardClaimed, true);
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
  const weekBeforeReversal = p().weekRP;
  progress.contribution(db, uid, "post_hidden", -3, "post", postRef, "Ẩn");
  assert.equal(p().rp, balance - 30);
  assert.equal(p().today, 15);
  progress.contribution(db, uid, "post_restored", 3, "post", postRef, "Hoàn");
  assert.equal(p().rp, balance);
  assert.equal(p().today, 15);
  assert.equal(p().weekRP,weekBeforeReversal);
  const apLog = await ledger("ap");
  assert.ok(apLog.rows.some((r) => r.amount === -3));
  assert.equal(
    apLog.rows.reduce((n, r) => n + r.amount, 0),
    p().ap,
  );

  for (let i = 0; i < 26; i++) progress.credit(db, uid, "entry" + i, "Page", 0, 1);
  db.exec("SAVEPOINT weekly_rp");
  try {
    const before = p();
    progress.credit(db, uid, "test:weekly-full", "Đạt giới hạn tuần", 0, before.weekRPCap);
    const full = p();
    assert.equal(full.weekRP, before.weekRPCap);
    progress.debit(db, uid, "shop:weekly-spend", "Mua vật phẩm", 0, 20);
    assert.equal(p().weekRP, full.weekRP);
    assert.equal(p().rp, full.rp - 20);
    progress.credit(db, uid, "test:weekly-extra", "Thưởng sau khi mua", 0, 20);
    assert.equal(p().weekRP, full.weekRP);
    assert.equal(p().rp, full.rp - 20);
  } finally {
    db.exec("ROLLBACK TO weekly_rp; RELEASE weekly_rp");
  }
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
  const priorLayout = db.prepare("SELECT namecard_layout FROM users WHERE id=?").get(uid).namecard_layout;
  try {
    [0, 17, 58, 33].forEach((pet,i) => db.prepare(
      "INSERT INTO companion_draws(user_id,turn,pet,day,ticket) VALUES(?,?,?,?,?)"
    ).run(uid, -100-i, pet, progress.day(), "test:pet-tray"));
    const saveTray = (petIds, status, slot = 4) => {
      const tiles = Array(12).fill(null);
      tiles[slot] = {key:"pets"};
      return api("/api/me/profile",{namecardLayout:{title:"auto",tiles,petIds}},status,"PATCH");
    };
    await saveTray([],400);
    await saveTray([0,0],400);
    await saveTray([0,17,58,33],400);
    await saveTray([59],403);
    await saveTray([0],400,3);
    await saveTray([58,0,17],200);
    const tray = (await api("/api/users/"+uid+"/namecard")).showcase;
    assert.deepEqual(tray.pets.map(p=>p.id),[58,0,17]);
    assert.equal(tray.tiles[4].key,"pets");
    assert.equal(tray.tiles[5],null);
  } finally {
    db.prepare("DELETE FROM companion_draws WHERE user_id=? AND ticket='test:pet-tray'").run(uid);
    db.prepare("UPDATE users SET namecard_layout=? WHERE id=?").run(priorLayout,uid);
  }
  // Water ring has its own entitlement; the namecard frame cannot grant it.
  if (handbook.getActiveRotatingChestBanner().themeKey === "water") {
    const equipRing = status => api("/api/me/profile",{avatarFrame:"avatar_luu_thuy"},status,"PATCH");
    const redeem = (rewardKey,status=200) => api("/api/handbook/exchange/redeem",{pool:"rotating",rewardKey},status);
    const title = async () => (await api("/api/me/achievements")).items.find(t=>t.id==="DH91");
    db.prepare("INSERT INTO user_inventory(user_id,item_key,category,rarity,quantity) VALUES(?,'ngoc_luu_thuy','cuc_pham','mythic',4)").run(uid);
    for(const key of ["frame","cover","study_bg"])await redeem(key);
    await equipRing(403);
    assert.equal((await title()).level,0);
    const water=await redeem("avatar");
    assert.equal(water.rotatingChest.banner.tokenCount,0);
    await redeem("avatar",400);
    await equipRing(403);
    const waterInv = water.inventory.find(it => it.itemKey === "trial_decor" && it.meta?.itemId === "avatar_luu_thuy");
    assert.ok(waterInv);
    await api("/api/handbook/inventory/use", { inventoryId: waterInv.id });
    await equipRing(200);
    assert.equal((await api("/api/session")).user.avatarFrame,"avatar_luu_thuy");
    assert.equal((await title()).level,1);
    await api("/api/me/achievements",{title:"DH91"},200,"PATCH");
  }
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
    assert.equal(result.finalResult.correctPoints,600);
    await api(arena+"cloak-submit",{sessionToken,corrections:[]},400);
  }
  if (process.argv.includes("--preview")) {
    const out = path.join(__dirname, "..", "scratch", "RESEARCH-Trial.html");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    require("../scripts/trial-preview.cjs")(samples, out);
    console.log(out);
  }
  {
    const shop="/api/handbook/membership";
    const equipRose = status => api("/api/me/profile",{namecardFrame:"rose_member"},status,"PATCH");
    await equipRose(403);
    const open=async()=> (await api(shop+"/order",{},201)).order;
    const approve=async order=>(await api(shop+"/admin/orders/"+order.id+"/review",{decision:"approve"})).membership;
    const role=db.prepare("select role from users where id=?").get(uid).role;
    db.prepare("update users set role='admin' where id=?").run(uid);
    const before=p();
    const first=await open();
    assert.equal(first.amountVnd,59000);
    const day1=await approve(first);
    assert.equal(day1.redRp,405);
    assert.equal(day1.daysRemaining,30);
    await equipRose(200);
    assert.equal((await api("/api/session")).user.namecardFrame,"rose_member");
    assert.equal((await api(shop)).membership.lastAutoClaim,null);
    db.prepare("update user_memberships set last_claim_date=date(last_claim_date,'-42 days') where user_id=?").run(uid);
    const expired=(await api(shop)).membership;
    assert.equal(expired.redRp,2000);
    assert.equal(expired.lastAutoClaim.days,29);
    assert.equal(expired.daysRemaining,0);
    await equipRose(403);
    assert.equal((await api("/api/session")).user.namecardFrame,"none");
    assert.equal(p().xp-before.xp,3000);
    const gold=p().rp;
    await api(shop+"/convert",{amount:2000});
    assert.equal(p().rp-gold,2000);
    await api(shop+"/convert",{amount:1},400);
    for(let i=1;i<=6;i++){
      const m=await approve(await open());
      assert.equal(m.daysRemaining,30*i);
      assert.equal(m.redRp,i*350+55);
    }
    await api(shop+"/order",{},400);
    const collection="/api/handbook/collection";
    await api(collection+"/admin/grant-tickets",{count:15,limited:false});
    const c=(await state()).collection;
    assert.equal(c.offers.filter(o=>o.category==="studio").length,6);
    const equipStudio=(body,status=200)=>api("/api/me/profile",body,status,"PATCH");
    const ring={key:"studio_fern_ring",qty:1};
    const balance=p().rp;
    await equipStudio({avatarFrame:"studio_fern"},403);
    await api(collection,{action:"buy_cart",items:[ring,ring]},400);
    const activateShopDecor = async (res, offerKey) => {
      const invItem = (res.inventory || []).find(it => it.itemKey === "shop_decor" && it.meta?.offerKey === offerKey);
      assert.ok(invItem);
      await api("/api/handbook/inventory/use", { inventoryId: invItem.id });
    };
    const ringBuy = await api(collection,{action:"buy_cart",items:[ring]});
    await api(collection,{action:"buy",key:ring.key},400);
    await equipStudio({avatarFrame:"studio_fern"},403);
    await activateShopDecor(ringBuy, ring.key);
    await equipStudio({avatarFrame:"studio_fern"});
    await equipStudio({coverImage:"studio_fern"},403);
    const coverBuy = await api(collection,{action:"buy",key:"studio_moon_cover"});
    await activateShopDecor(coverBuy, "studio_moon_cover");
    await equipStudio({avatarFrame:"studio_moon"},403);
    const studioUser=(await equipStudio({coverImage:"studio_moon"})).user;
    assert.equal(studioUser.coverImage,"studio_moon");
    assert.equal(studioUser.avatarFrame,"studio_fern");
    assert.equal(balance-p().rp,450+699);
    assert.equal(c.offers.filter(o=>o.category==="wallpaper" && o.price===499).length,7);
    const wpBuy = await api(collection,{action:"buy_cart",items:[{key:"wallpaper_zen",qty:1}]});
    await api(collection,{action:"buy",key:"wallpaper_zen"},400);
    assert.ok(!(wpBuy.inventory || []).some(it => it.itemKey === "shop_decor" && it.meta?.offerKey === "wallpaper_zen"));
    assert.equal(balance-p().rp,450+699+499);
    assert.ok((await api("/api/session")).user.limitedItems.shopWallpapers.includes("zen"));
    await equipStudio({avatarFrame:"thao_nguyen_ky_bi"},400);
    await equipStudio({coverImage:"khoi_nguyen"},400);
    // Purchases use savings from earlier weeks, not artificially replenished weekly allowance.
    const earnedThisWeek = p().weekRP;
    for (let weeks = 1; weeks <= 5; weeks++) {
      db.prepare("INSERT INTO reward_log(user_id,source,label,day,xp,rp,bonus_xp,bonus_rp) VALUES(?,?,?,date(?,?),0,800,0,0)")
        .run(uid,"test:voucher:"+weeks,"RP tích lũy",progress.day(),"-"+(weeks*7)+" days");
    }
    assert.equal(p().weekRP, earnedThisWeek);
    const buyDiscount=(discount,qty,status=200)=>api(collection,{action:"buy_cart",items:[{key:"bm_vintage_gold",qty}],voucher:"voucher_"+discount},status);
    await buyDiscount(999,1,400);
    for (const [discount,qty] of [[20,1],[50,3],[100,6],[500,40]]) {
      const key="voucher_"+discount;
      const tools=handbook.trialTools(db,uid);
      tools.item(key);
      const nearest=db.prepare("SELECT id,expires_at FROM user_inventory WHERE user_id=? AND item_key=? ORDER BY id DESC LIMIT 1").get(uid,key);
      assert.ok(Math.abs(Date.parse(nearest.expires_at)-Date.now()-14*86400000)<5000);
      db.prepare("UPDATE user_inventory SET expires_at=? WHERE id=?").run(new Date(Date.now()-1000).toISOString(),nearest.id);
      await buyDiscount(discount,qty,400);
      tools.item(key);
      const start=p().rp;
      for (const key of ["__ex_key","__ex_ticket","__ex_limited"]) {
        await api(collection,{action:"buy_cart",items:[{key,qty:40},{key:"bm_classic",qty:1}],voucher:"voucher_"+discount},400);
      }
      if(qty>1)await buyDiscount(discount,qty-1,400);
      await buyDiscount(discount,qty);
      assert.equal(start-p().rp,qty*50-discount);
      await buyDiscount(discount,qty,400);
    }
    const tools=handbook.trialTools(db,uid);
    tools.item("voucher_20");
    tools.item("voucher_20");
    const soon = new Date(Date.now()+3600000).toISOString();
    db.prepare("UPDATE user_inventory SET expires_at=? WHERE id=(SELECT max(id) FROM user_inventory WHERE user_id=? AND item_key='voucher_20')").run(soon,uid);
    const mixedStart=p().rp;
    const mixed=await api(collection,{action:"buy_cart",items:[{key:"bm_vintage_gold",qty:1},{key:"__ex_key",qty:1}],voucher:"voucher_20"});
    assert.equal(mixedStart-p().rp,80);
    assert.equal(p().weekRP, earnedThisWeek);
    const left=mixed.inventory.find(i=>i.itemKey==="voucher_20");
    assert.equal(left.quantity,1);
    assert.ok(left.expiresAt>soon);
    const sale = c.dailySale;
    assert.equal(new Set(sale.items.map(o=>o.key)).size, 3);
    assert.equal(new Date(sale.resetsAt).toISOString().slice(11), "17:00:00.000Z");
    for (const offer of sale.items) {
      assert.ok(offer.percent > 0 && offer.percent <= (offer.originalPrice >= 1000 ? 15 : 80));
      assert.equal(offer.price % 10, 9);
      assert.equal(offer.percent, Math.round(1000*(offer.originalPrice-offer.price)/offer.originalPrice)/10);
      assert.ok(offer.price >= offer.originalPrice * (offer.originalPrice >= 1000 ? .85 : .2));
      assert.ok(offer.price < offer.originalPrice);
    }
    assert.deepEqual((await state()).collection.dailySale.items.map(o=>o.saleKey), sale.items.map(o=>o.saleKey));
    // A controlled shelf exercises the same SKU at both prices and the savepoint on rejection.
    const deals = ["bm_classic","bm_wave","bm_moon"].map((key,i)=>({key,percent:[70,10,5][i],saleKey:"sale_test"+i,sold:false}));
    db.prepare("UPDATE personal_shop_sales SET deals=? WHERE user_id=?").run(JSON.stringify(deals),uid);
    const discounted = {key:deals[0].saleKey,qty:1};
    await api(collection,{action:"buy_cart",items:[discounted,discounted]},400);
    await api(collection,{action:"buy_cart",items:[{...discounted,qty:2}]},400);
    await api(collection,{action:"buy_cart",items:[discounted],voucher:"voucher_20"},400);
    const beforeDeals=p().rp;
    const paid=await api(collection,{action:"buy_cart",items:[discounted,{key:"bm_classic",qty:1}]});
    assert.equal(beforeDeals-p().rp,39);
    assert.equal(paid.collection.dailySale.items[0].sold,true);
    assert.equal(paid.collection.offers.find(o=>o.key==="bm_classic").price,30);
    await api(collection,{action:"buy",key:discounted.key},400);
    await api(collection,{action:"buy",key:"bm_classic"});
    assert.equal(beforeDeals-p().rp,69);
    db.prepare("UPDATE personal_shop_sales SET day='2000-01-01' WHERE user_id=?").run(uid);
    const fresh=(await state()).collection.dailySale;
    assert.equal(fresh.items.filter(o=>!o.sold).length,3);
    await api(collection,{action:"buy",key:deals[1].saleKey},400);
    const draw={action:"draw",count:1,turn:c.turn};
    const result=await api(collection,draw);
    assert.equal(result.collection.tickets,c.tickets-1);
    await api(collection,draw,400);
    const pet=result.results[0];
    assert.equal((await api(collection,{action:"equip",pet})).collection.active,pet);
    await api(collection,{action:"equip",pet:(pet+1)%15},400);
    if(result.collection.tickets>=10){
      const ten=await api(collection,{action:"draw",turn:c.turn+1,count:10});
      assert.equal(ten.results.length,10);
      assert.equal(ten.collection.tickets,c.tickets-11);
    }
    let current=(await state()).collection;
    const hadInitialLimited=current.limitedTickets>0;
    if(hadInitialLimited){
      await api(collection,{action:"draw",series:3,season:current.season.start,count:1,turn:current.turn});
      current=(await state()).collection;
    }
    assert.equal(current.pets.length,60);
    const seasonal={action:"draw",series:3,season:current.season.start,count:1,turn:current.turn};
    await api(collection,seasonal,400);
    await api(collection,{...seasonal,series:4},400);
    const wallet=p().rp;
    const bought=(await api(collection,{action:"buy_limited",qty:1})).collection;
    assert.equal(wallet-p().rp,bought.blindTicketRpPrice);
    assert.equal(bought.limitedTickets,1);
    assert.equal(bought.tickets,current.tickets);
    await api(collection,{...seasonal,season:"2000-01-01"},400);
    const goat=await api(collection,seasonal);
    assert.equal(goat.collection.limitedTickets,0);
    assert.equal(goat.collection.pity,current.pity);
    assert.equal(goat.collection.tickets,current.tickets);
    assert.ok(goat.results[0]>=45&&goat.results[0]<60);
    const more=await api(collection+"/admin/grant-tickets",{count:10,limited:true});
    const batch=await api(collection,{...seasonal,count:10,turn:more.collection.turn});
    assert.equal(batch.collection.limitedTickets,0);
    assert.equal(batch.collection.tickets,current.tickets);
    assert.ok(batch.results.every(id=>id>=45&&id<60));
    const regular=(await api(collection,{action:"buy_tickets",qty:2})).collection;
    assert.equal(regular.limitedTickets,0);
    assert.equal(regular.tickets,current.tickets+2);
    for(const series of [1,2]){
      const draw=await api(collection,{action:"draw",series,count:1,turn:regular.turn+series-1});
      assert.equal(Math.floor(draw.results[0]/15),series);
      assert.equal(draw.collection.season.pity,batch.collection.season.pity);
    }
    assert.equal((Date.parse(current.season.reset)-Date.parse(current.season.start))/86400000,40);
    db.prepare("UPDATE companion_draws SET day=date(?,'-1 day') WHERE user_id=? AND ticket='limited'").run(current.season.start,uid);
    const reset=(await state()).collection;
    assert.equal(reset.season.pity,0);
    assert.equal(reset.limitedTickets,0);
    assert.equal(reset.pets.slice(45).reduce((n,pet)=>n+pet.count,0),hadInitialLimited?12:11);
    assert.equal(db.prepare("SELECT count(*) n FROM companion_draws WHERE user_id=? AND pet>=45 AND activated=1").get(uid).n,hadInitialLimited?12:11);
    const meta={decorType:"frame",itemId:"ton_vinh_phai_dep",decorName:"Khung"};
    db.prepare("DELETE FROM user_limited_items WHERE user_id=? AND item_type='frame' AND item_id=?").run(uid,meta.itemId);
    for(const permanent of [false,true]){
      const card=db.prepare("INSERT INTO user_inventory (user_id,item_key,category,meta_json) VALUES (?,'trial_decor','trang_tri',?)").run(uid,JSON.stringify({...meta,durationDays:3,permanent}));
      const inventoryId=Number(card.lastInsertRowid);
      await api("/api/handbook/inventory/use",{inventoryId});
      await api("/api/handbook/inventory/use",{inventoryId},404);
      const expiry=db.prepare("SELECT expires_at FROM user_limited_items WHERE user_id=? AND item_type='frame' AND item_id=?").get(uid,meta.itemId);
      assert.equal(expiry.expires_at.startsWith("2099"),permanent);
    }
    db.prepare("update users set role=? where id=?").run(role,uid);
  }

  // Private nicknames and gifts are scoped to the signed-in sender.
  {
    const targetUserId = writer.user.id;
    const gift = () => db.prepare("SELECT COUNT(*) n FROM admin_gift_claims WHERE actor_id=? AND user_id=? AND rp_amount=5").get(uid, targetUserId).n;
    const before = gift();
    await api("/api/partners/follow", { targetUserId, action: "follow" });
    await api("/api/partners/gift-coin", { targetUserId }, 403);
    await api("/api/partners/nickname", { targetUserId, nickname: "Bạn học" }, 200, "PATCH");
    db.prepare("INSERT INTO user_follows(follower_id,followee_id) VALUES(?,?)").run(targetUserId,uid);
    const member = (await api("/api/partners")).following.find(row => row.userId === targetUserId);
    assert.equal(member.nickname, "Bạn học");
    assert.equal(member.isPartner, true);
    assert.equal(db.prepare("SELECT nickname FROM user_follows WHERE follower_id=? AND followee_id=?").get(targetUserId,uid).nickname, "");
    await api("/api/partners/notify", { targetUserId, notifyPosts:false }, 200, "PATCH");
    await api("/api/partners/gift-coin", { targetUserId });
    await api("/api/partners/gift-coin", { targetUserId }, 400);
    await api("/api/partners/follow", { targetUserId, action: "unfollow" });
    await api("/api/partners/gift-coin", { targetUserId }, 403);
    assert.equal(gift(), before + 1);
  }

  {
    db.prepare("UPDATE users SET role='student',class_name=NULL WHERE id=?").run(uid);
    const emptyClass = await api("/api/leaderboard?scope=class");
    assert.ok(emptyClass.scopeNotice);
    assert.deepEqual(emptyClass.levelLeaderboard, []);
    db.prepare("UPDATE users SET class_name='trial-group' WHERE id=?").run(uid);
    const group = await api("/api/leaderboard?scope=class");
    assert.deepEqual(group.levelLeaderboard.map(r=>r.id), [uid]);
    const brain = require("../public/assets/games/brain-core.js");
    const dayKey = (await api("/api/brain-games/state")).todayKey;
    const complete = "/api/brain-games/complete";
    for (const gameKey of ["sudoku","tango","queens","lines"]) {
      const board = brain.dailyPuzzle(dayKey,gameKey);
      const payload = { dayKey, gameKey, solveSeconds:27, answer:board.solution || board.solutionPath || board.solutionCols };
      await api(complete, {...payload,dayKey:"2020-01-01"},409);
      await api(complete, {...payload,answer:[]},400);
      const first = await api(complete,payload);
      assert.equal(first.firstDailySolve,true);
      assert.equal(first.games[gameKey].todaySeconds,27);
      const repeat = await api(complete,{...payload,solveSeconds:1});
      assert.equal(repeat.rpAwarded,0);
      assert.equal(repeat.games[gameKey].todaySeconds,27);
    }
    assert.equal((await api("/api/brain-games/state")).dailySolvedCount,4);
    const arcade=require("../public/assets/games/arcade-core.js");
    const games=["merge","blocks"];
    const beforeArcade=progress.totals(db,uid).rp;
    for (const key of games) {
      const n=arcade.sizes[key][0], seed=235;
      const game=arcade.create(key,n,seed),moves=[];
      for (let i=0;i<15;i++) {
        const a=Array.from({length:key==="merge"?4:n*n*3},(_,i)=>i).find(x=>arcade.move(game,x));
        if (a===undefined) break;
        moves.push(a);
      }
      assert.ok(game.score>0);
      const payload={key,n,seed,moves,score:99999999};
      const saved=await api("/api/brain-games/record",payload);
      assert.equal(saved.score,game.score);
      await api("/api/brain-games/record",{...payload,n:2},400);
      await api("/api/brain-games/record",{...payload,moves:[-1]},400);
    }
    assert.equal(progress.totals(db,uid).rp,beforeArcade);
    const gameTiles=["sudoku","tango","queens","lines","merge","blocks"].map(k=>({key:"game-"+k}));
    await api("/api/me/profile",{namecardLayout:{title:"auto",tiles:gameTiles.concat(Array(6).fill(null))}},200,"PATCH");
    const showcase=(await api("/api/users/"+uid+"/namecard")).showcase;
    assert.equal(showcase.tiles[5].key,"game-blocks");
    assert.equal(showcase.gameRecords.merge.size,3);
    assert.equal(showcase.gameRecords.blocks.size,5);
    assert.deepEqual(showcase.gameRecords.sudoku,{seconds:27,wins:1});
    const inactive = days => db.prepare("UPDATE users SET last_active_at=? WHERE id=?").run(Date.now()-days*86400000,uid);
    inactive(180);
    assert.equal((await api("/api/session")).user.inactivityWarning.daysRemaining,90);
    inactive(269);
    assert.equal((await api("/api/session")).user.inactivityWarning.daysRemaining,1);
    await api("/api/auth/confirm-maintain-account",{});
    assert.ok(!(await api("/api/session")).user.inactivityWarning);
    inactive(270);
    assert.equal((await api("/api/session")).authenticated,false);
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
