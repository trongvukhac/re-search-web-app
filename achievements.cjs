const catalog = require('./achievements.json')
const progress = require('./progression.cjs')
const handbook = require('./handbook_system.js')
const byId = new Map(catalog.map(t=>[t.id,t]))

const closedBoards=new WeakMap()
const xpByGrade={'Thông thường':25,'Đặc biệt':50,'Hiếm':100,'Cao cấp':200,'Cực phẩm':500}
function grant(db,uid,t,k,backfill=false){
 const xp=xpByGrade[t.rarities[k-1]]
 const source='achievement:'+t.id+':'+k
 if(!progress.credit(db,uid,source,t.name+' · Cấp '+k,xp,0))return false
 db.prepare('INSERT INTO achievement_notices(user_id,title,level,xp,backfill) VALUES(?,?,?,?,?)')
   .run(uid,t.id,k,xp,Number(backfill))
 return true
}
function install(db){
 // Earlier matches did not record hourglass use. Only classify fully tracked rounds.
 if(!db.prepare("PRAGMA table_info(competition_sessions)").all().some(c=>c.name==='items_tracked'))
   db.exec("ALTER TABLE competition_sessions ADD COLUMN items_tracked INTEGER NOT NULL DEFAULT 0")
 if(!db.prepare("PRAGMA table_info(chest_open_logs)").all().some(c=>c.name==='early_mythic'))
   db.exec("ALTER TABLE chest_open_logs ADD COLUMN early_mythic INTEGER")

 db.exec(`
 CREATE TABLE IF NOT EXISTS achievement_levels(
 user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, title TEXT, level INTEGER, PRIMARY KEY(user_id,title));
 CREATE TABLE IF NOT EXISTS achievement_notices(
 id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL,level INTEGER NOT NULL,xp INTEGER NOT NULL,backfill INTEGER NOT NULL,UNIQUE(user_id,title,level));
 CREATE TABLE IF NOT EXISTS achievement_reads(
 user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, day TEXT, n INTEGER, PRIMARY KEY(user_id,day));
 CREATE TABLE IF NOT EXISTS achievement_rooms(
 user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, room TEXT, PRIMARY KEY(user_id,room));
 INSERT OR IGNORE INTO achievement_rooms SELECT created_by,id FROM study_rooms WHERE created_by IS NOT NULL;
 CREATE TRIGGER IF NOT EXISTS ach_room AFTER INSERT ON study_rooms WHEN NEW.created_by IS NOT NULL BEGIN
 INSERT OR IGNORE INTO achievement_rooms VALUES(NEW.created_by,NEW.id); END;
 CREATE TRIGGER IF NOT EXISTS ach_read AFTER UPDATE OF read_count ON posts WHEN NEW.read_count>OLD.read_count BEGIN
 INSERT INTO achievement_reads VALUES(NEW.author_id,date('now','+7 hours'),NEW.read_count-OLD.read_count)
 ON CONFLICT(user_id,day) DO UPDATE SET n=n+excluded.n; END;
 CREATE TABLE IF NOT EXISTS reading_ticks(
 user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, book TEXT, pages INTEGER, page INTEGER, seconds INTEGER, last INTEGER,
 PRIMARY KEY(user_id,book,page));
 CREATE INDEX IF NOT EXISTS ach_ticks ON reading_ticks(user_id,last DESC);
 CREATE INDEX IF NOT EXISTS ach_votes ON votes(target_type,target_id,vote_value);
 CREATE INDEX IF NOT EXISTS ach_responses ON responses(post_id,status,author_id);
 CREATE INDEX IF NOT EXISTS ach_comments ON document_comments(document_id,user_id);
 CREATE INDEX IF NOT EXISTS ach_saves ON saved_documents(document_id,user_id);
 `)
 // One migration across all accounts, including users who have not signed in again.
 progress.atomic(db,()=>{
  const key='achievement_xp_backfill_v1'
  if(db.prepare('SELECT 1 FROM kv_store WHERE key=?').get(key))return
  for(const row of db.prepare('SELECT user_id,title,level FROM achievement_levels ORDER BY user_id,title').all()){
   const t=byId.get(row.title)
   if(t)for(let k=1;k<=Math.min(row.level,t.levels.length);k++)grant(db,row.user_id,t,k,true)
  }
  db.prepare('INSERT INTO kv_store(key,value) VALUES(?,CURRENT_TIMESTAMP)').run(key)
 })
}
function reading(db,uid,{book,page,pages,spread},now=Date.now()){
 if(typeof book!=='string'||!/^[\w-]{1,100}$/.test(book)||!Number.isInteger(page)||!Number.isInteger(pages)||page<1||(book!=='doc'&&(page>pages||pages>10000)))return false
 if(page>Number.MAX_SAFE_INTEGER)return false
 if(book==='doc'){
  if(!db.prepare("SELECT 1 FROM documents WHERE id=? AND status='approved'").get(page))return false
  book='doc:'+page;page=pages=1
 }else if(!book.startsWith('book_'))return false
 const first=db.prepare('SELECT pages FROM reading_ticks WHERE user_id=? AND book=? LIMIT 1').get(uid,book)
 if(first&&first.pages!==pages)return false
 const prev=db.prepare('SELECT * FROM reading_ticks WHERE user_id=? ORDER BY last DESC,page LIMIT 1').get(uid)
 if(prev&&now-prev.last<14000)return true
 const seconds=prev&&prev.book===book&&prev.page===page&&now-prev.last<=40000?Math.floor((now-prev.last)/1000):0
 const tick=db.prepare(`INSERT INTO reading_ticks VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,book,page)
 DO UPDATE SET last=excluded.last,seconds=seconds+excluded.seconds WHERE pages=excluded.pages`)
 const both=spread===true&&page<pages
 tick.run(uid,book,pages,page,both?Math.floor(seconds/2):seconds,now)
 if(both)tick.run(uid,book,pages,page+1,Math.ceil(seconds/2),now)
 return true
}
function owned(db,uid){
 return db.prepare("SELECT title,level FROM achievement_levels WHERE user_id=?").all(uid)
 .filter(x=>byId.has(x.title)).map(({title:id,level})=>({id,level,label:byId.get(id).name}))
}
function snapshot(db,uid,layout,track='main'){
 const m=Array(catalog.length+1).fill(0)
 const all=sql=>db.prepare(sql).all({u:uid})
 const one=sql=>Object.values(all(sql)[0]||{})[0]||0
 const count=(table,where='1',what='*')=>one('SELECT count('+what+') FROM '+table+' WHERE user_id=:u AND '+where)
 const posts=all(`SELECT p.*,
 (SELECT count(*) FROM votes WHERE target_type='post' AND target_id=p.id AND vote_value>0) n,
 (SELECT count(DISTINCT author_id) FROM responses WHERE post_id=p.id AND status='visible' AND author_id!=:u) replies
 FROM (SELECT id,is_anonymous,community_id FROM posts WHERE author_id=:u AND status='visible') p`)
 const answers=all(`SELECT r.id,r.post_id,p.author_id,p.community_id,
 (SELECT count(*) FROM votes WHERE target_type='response' AND target_id=r.id AND vote_value>0) n,
 EXISTS(SELECT 1 FROM votes WHERE target_type='response' AND target_id=r.id AND user_id=p.author_id AND vote_value>0) helpful,
 r.id=(SELECT min(id) FROM responses WHERE post_id=p.id AND status='visible') first
 FROM responses r JOIN posts p ON p.id=r.post_id WHERE r.author_id=:u AND r.status='visible' AND p.status='visible'`)
 const other=answers.filter(a=>a.author_id!==uid)
 const distinct=(rows,key)=>new Set(rows.map(x=>x[key]).filter(Boolean)).size
 m[1]=posts.length
 for(const p of posts){
  if(p.n>=3){m[2]++;m[43]+=p.is_anonymous}
  m[3]=Math.max(m[3],p.n);m[4]+=Number(p.replies>=5);m[5]+=p.n
 }
 m[6]=distinct(other,'post_id');m[7]=other.filter(a=>a.helpful).length;m[8]=distinct(other,'author_id')
 m[9]=posts.concat(answers).filter(p=>p.n>=5).length;m[10]=other.filter(a=>a.first&&a.helpful).length
 for(const b of all("SELECT book,pages,sum(seconds) sec,sum(seconds>0) seen FROM reading_ticks WHERE user_id=:u GROUP BY book,pages")){
  if(b.book.startsWith('doc:'))m[13]+=b.sec
  else {if(b.seen*2>=b.pages && b.sec>=1800)m[11]++;if(b.seen===b.pages)m[12]++}
 }
 m[13]=Math.floor(m[13]/60)
 m[14]=count('saved_documents JOIN documents ON id=document_id',"status='approved'",'distinct category')
 m[16]=count('saved_posts');m[17]=count('document_comments','1','distinct document_id')
 m[18]=one(`SELECT count(*) FROM posts p WHERE author_id=:u AND status='visible' AND EXISTS(
 SELECT 1 FROM documents d WHERE d.status='approved' AND (d.id=p.document_id OR d.id IN (SELECT document_id FROM post_documents WHERE post_id=p.id)))`)
 const docs=all(`SELECT status,(SELECT count(distinct user_id) FROM document_comments WHERE document_id=d.id AND user_id!=:u) comments,
 (SELECT count(*) FROM saved_documents WHERE document_id=d.id AND user_id!=:u) saves FROM documents d WHERE submitted_by=:u`)
 m[19]=docs.filter(d=>d.comments>=3).length
 m[20]=one('SELECT count(distinct user_id) FROM saved_documents JOIN documents ON document_id=id WHERE submitted_by=:u AND user_id!=:u')
 m[21]=docs.filter(d=>d.status==='approved').length;m[22]=docs.filter(d=>d.saves>=5).length
 m[23]=count('saved_documents')
 m[24]=count('community_members a JOIN communities c ON c.id=a.community_id',"a.status='active' AND c.status='active'")
 for(const c of all("SELECT (SELECT count(*) FROM community_members WHERE community_id=c.id AND user_id!=:u AND status='active') n FROM communities c WHERE creator_id=:u AND c.status='active'")){
  m[25]++;m[26]=Math.max(m[26],c.n)
 }
 m[35]=count('reward_log',"source='graduate'")
 m[36]=layout.tiles.some(t=>t?.key==='pinned-posts')?posts.filter(p=>layout.postIds.includes(p.id)).length:0
 m[37]=one('SELECT count(*) FROM namecard_likes WHERE from_user_id=:u AND to_user_id!=:u')
 m[38]=one('SELECT count(*) FROM namecard_likes WHERE to_user_id=:u AND from_user_id!=:u')
 const permanent="(expires_at IS NULL OR expires_at>='2099')"
 m[39]=count('user_limited_items',"item_type='frame' AND "+permanent)
 m[40]=progress.totals(db,uid).level
 m[41]=one("SELECT sum(points) FROM contribution_events WHERE user_id=:u")
 m[45]=count('christmas_tree_ornaments');m[46]=count('christmas_tree_ornaments',"slot_kind='card'");m[47]=count('christmas_tree_ornaments',"slot_kind='polaroid'")
 m[48]=one('SELECT count(distinct from_user_id) FROM christmas_tree_likes l JOIN christmas_tree_ornaments o ON ornament_id=o.id WHERE o.user_id=:u AND from_user_id!=:u')
 m[91]=one(`SELECT COUNT(*) FROM (
   SELECT reward_key FROM user_banner_redemptions WHERE user_id=:u AND banner_key GLOB 'rot_luu_thuy_lap_lanh_*' AND reward_key IN ('avatar','frame','cover','study_bg')
   UNION SELECT CASE WHEN item_id='avatar_luu_thuy' THEN 'avatar' ELSE item_type END FROM user_limited_items
    WHERE user_id=:u AND ((item_id='luu_thuy_lap_lanh' AND item_type IN ('frame','cover')) OR (item_id='avatar_luu_thuy' AND item_type='frame'))
    AND (expires_at IS NULL OR expires_at LIKE '2099-%')
   UNION SELECT 'study_bg' FROM user_study_backgrounds WHERE user_id=:u AND bg_key='luu_thuy_lap_lanh' AND (expires_at IS NULL OR expires_at LIKE '2099-%')
 )`)
 m[49]=count('user_banner_redemptions',"banner_key GLOB 'cycle_1_*'",'distinct reward_key')
 m[50]=count('user_limited_items',"item_id='chinh_phuc_bau_troi' AND "+permanent)+count('user_study_backgrounds',"bg_key='sky_observatory' AND "+permanent)
 const days=new Map(),night=new Set(),morning=new Set()
 for(const s of all("SELECT duration_minutes n, date(completed_at,'+7 hours') d,strftime('%H',completed_at,'+7 hours') h,date(completed_at,'+2 hours') night FROM study_logs WHERE user_id=:u")){
  days.set(s.d,(days.get(s.d)||0)+s.n);m[52]+=s.n
  if(s.n>=25){m[51]++;if(+s.h>=20||+s.h<5)night.add(s.night);else if(+s.h<8)morning.add(s.d)}
 }
 m[44]=night.size;m[52]=Math.floor(m[52]/60);m[53]=[...days.values()].filter(x=>x>=60).length;m[54]=morning.size
 m[55]=one('SELECT custom_study_bg_last_changed>0 FROM users WHERE id=:u')
 m[56]=count('user_study_backgrounds',permanent,'distinct bg_key');m[57]=count('achievement_rooms')
 const months={}
 for(const d of all('SELECT * FROM daily_energy_logs WHERE user_id=:u')){
  let t={}
  try{t=JSON.parse(d.tasks_json)||{}}catch{}
  if(t.read_doc?.energyEarned)m[15]++
  if(d.total_energy>150)m[42]++
  if(d.total_energy>=100)m[58]++
  if(t.read_post?.energyEarned)m[59]++
  if(d.active_seconds>=3600)m[60]++
  if(handbook.DAILY_TASKS_CONFIG.every(c=>t[c.key]?.energyEarned>=c.maxEnergyPerDay))m[61]++
  const month=d.date_key.slice(0,7)
  if(d.total_energy>0)months[month]=(months[month]||0)+1
 }
 for(const [month,n] of Object.entries(months))if(n===new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate())m[84]++
 m[62]=count('user_special_quest_progress','completed_at IS NOT NULL')
 m[63]=count('user_special_quest_progress JOIN special_quest_cycles USING(cycle_key)','completed_at IS NOT NULL','distinct quest_key')
 m[64]=count('chest_open_logs');m[65]=Math.floor(count('chest_open_logs',"open_mode='x10'")/10)
 m[67]=count('chest_open_logs',"rarity='legendary'");m[68]=count('chest_open_logs',"item_key GLOB 'arena_*'",'distinct item_key')
 m[69]=one("SELECT sum(quantity) FROM user_inventory WHERE user_id=:u AND category='khien' AND quantity>0 AND (expires_at IS NULL OR datetime(expires_at)>datetime('now'))");m[70]=count('streak_restores')
 m[75]=Number(layout.tiles.some(t=>t?.key==='reading')&&!!layout.reading.title)
 m[76]=one('SELECT count(*) FROM namecard_likes a JOIN namecard_likes b ON a.to_user_id=b.from_user_id AND a.from_user_id=b.to_user_id WHERE a.from_user_id=:u AND a.to_user_id!=:u')
 m[78]=count('site_reviews');m[79]=distinct(posts,'community_id');m[80]=distinct(other,'community_id')
 m[81]=count('saved_documents s','EXISTS(SELECT 1 FROM document_comments c WHERE c.user_id=:u AND c.document_id=s.document_id)')
 m[82]=count('user_event_login_days',"event_id='phep_mau_mua_dong'")
 m[85]=count('reward_log','bonus_xp>0','distinct day')
 m[86]=one('SELECT max(n) FROM (SELECT sum(n) OVER (ORDER BY julianday(day) RANGE BETWEEN 6 PRECEDING AND CURRENT ROW) n FROM achievement_reads WHERE user_id=:u)')
 m[87]=one(`SELECT count(distinct author_id) FROM (SELECT author_id FROM posts JOIN votes ON target_type='post' AND target_id=id WHERE user_id=:u AND vote_value>0 UNION SELECT author_id FROM responses JOIN votes ON target_type='response' AND target_id=id WHERE user_id=:u AND vote_value>0) WHERE author_id!=:u`)
 let pity=0
 for(const row of all('SELECT rarity,early_mythic FROM chest_open_logs WHERE user_id=:u ORDER BY id')){
  pity++
  if(row.rarity==='mythic'){if(row.early_mythic??(pity<50))m[66]++;pity=0}
 }
 const rounds=db.prepare(`SELECT s.*,w.start_date,w.week_key,r.best_score,
 (SELECT count(*) FROM competition_answers WHERE session_id=s.id AND is_correct AND tries_count>1) retry,
 (SELECT count(*) FROM competition_questions WHERE competition_id=s.competition_id AND phase=s.phase AND track=:track) total
 FROM competition_phase_results r JOIN competition_sessions s ON s.id=r.best_session_id
 JOIN weekly_competitions w ON r.competition_id=w.id JOIN users u ON u.id=r.user_id
 WHERE r.user_id=:u AND s.status IN ('completed','expired') ORDER BY w.start_date`).all({u:uid,track})
 const weeks=new Map(),last={}
 for(const s of rounds){
  const active=JSON.parse(s.active_items_json||'{}'),effects=Object.values(JSON.parse(s.item_effects_json||'{}'))
  weeks.set(s.competition_id,(weeks.get(s.competition_id)||0)+1)
  m[28]+=s.correct_count
  if(s.items_tracked&&!Object.keys(active).length&&!effects.some(q=>q.loupeUsed||q.hintText||q.hammerActive||q.freezeSeconds||q.hourglassUsed)){
   if(s.correct_count>=5)m[29]++
   if(s.total&&s.correct_count===s.total)m[30]++
  }
  const prev=last[s.phase]
  if(prev&&Date.parse(s.start_date)-Date.parse(prev.start_date)===604800000&&s.best_score>prev.best_score)m[31]++
  last[s.phase]=s
  if(s.on_time_bonus>0)m[72]++
  m[88]+=effects.filter(q=>q.loupeUsed).length;m[89]+=effects.filter(q=>q.hintText).length;m[90]+=s.retry
 }
 m[27]=weeks.size;m[71]=[...weeks.values()].filter(n=>n>=3).length
 m[73]=count('competition_phase_rewards','rank=1')
 let lastWin,run=0
 for(const w of all(`SELECT start_date,EXISTS(SELECT 1 FROM competition_phase_rewards p WHERE p.competition_id=w.id AND p.user_id=:u AND p.rank=1) won
 FROM competition_weekly_rewards r JOIN weekly_competitions w ON r.competition_id=w.id WHERE r.user_id=:u AND r.rank=1 ORDER BY start_date`)){
  const date=Date.parse(w.start_date);run=date-lastWin===604800000?run+1:1;lastWin=date
  m[33]=Math.max(m[33],run);m[34]+=w.won
 }
 m[83]=one(`SELECT (EXISTS(SELECT 1 FROM kv_store WHERE key='season_reward_awarded_AS1') OR EXISTS(SELECT 1 FROM kv_store WHERE key='as1_receipt_' || :u)) AND :u IN (
  SELECT r.user_id FROM competition_phase_results r JOIN users u ON u.id=r.user_id
  WHERE r.updated_at>='2026-10-04 17:00:00' AND r.updated_at<'2026-12-20 17:00:00'
  AND u.role NOT IN ('admin','lecturer','member') AND u.id!=89
  GROUP BY r.user_id HAVING sum(best_score)>0 ORDER BY sum(best_score) DESC,min(r.updated_at),r.user_id LIMIT 20)`)
 // Share the expensive closed-week standings across users during background checks.
 let boards=closedBoards.get(db)
 if(!boards||boards.until<=Date.now()){
  boards={until:Date.now()+60000,counts:new Map()}

 for(const [id,table,date,value,order] of [
  [32,'competition_phase_results','updated_at','best_score','min(updated_at),user_id'],
  [74,'study_logs','completed_at','duration_minutes','max(completed_at),user_id'],
  [77,'contribution_events','created_at','points',"(SELECT count(*) FROM posts p WHERE p.author_id=a.user_id AND p.status='visible') DESC,max(created_at),user_id"]
 ]){
  const rows=db.prepare(`WITH weekly AS (SELECT a.user_id,date(a.${date},'+7 hours','-6 days','weekday 1') week,
   row_number() OVER(PARTITION BY date(a.${date},'+7 hours','-6 days','weekday 1') ORDER BY sum(a.${value}) DESC,${order.replace(/\((\w+_at)\)/,'(a.$1)')}) place
   FROM ${table} a JOIN users u ON u.id=a.user_id WHERE u.role NOT IN ('admin','lecturer'${(id===32||id===74)?'':",'member'"}) AND u.id!=89
   GROUP BY week,a.user_id HAVING sum(a.${value})>0)
   SELECT user_id,count(*) n FROM weekly WHERE place<=3 AND week<date('now','+7 hours','-6 days','weekday 1') GROUP BY user_id`).all()
  boards.counts.set(id,new Map(rows.map(r=>[r.user_id,r.n])))
 }
 closedBoards.set(db,boards)
 }
 for(const [id,counts] of boards.counts)m[id]=counts.get(uid)||0
 return progress.atomic(db,()=>{
  const levels=new Map(owned(db,uid).map(x=>[x.id,x.level]))
  const save=db.prepare('INSERT INTO achievement_levels VALUES(?,?,?) ON CONFLICT(user_id,title) DO UPDATE SET level=max(level,excluded.level)')
  function unlock(t,value){
   const old=levels.get(t.id)||0
   const level=Math.max(old,t.levels.filter(n=>value>=n).length)
   if(level>old){
    for(let k=old+1;k<=level;k++)grant(db,uid,t,k)
    save.run(uid,t.id,level)
    levels.set(t.id,level)
   }
   return {id:t.id,value,level}
  }
  const items=catalog.map(t=>unlock(t,Math.max(0,m[Number(t.id.slice(2))]||0)))
  // Award XP can itself advance the account-level title.
  const index=items.findIndex(t=>t.id==='DH40')
  while(true){
   const level=progress.totals(db,uid).level
   if(level===items[index].value)break
   items[index]=unlock(byId.get('DH40'),level)
  }
  const stones=Object.fromEntries(Object.keys(xpByGrade).map(key=>[key,0]))
  for(const x of items)for(const grade of byId.get(x.id).rarities.slice(0,x.level))stones[grade]++
  const awards=db.prepare('SELECT id notice,title id,level,xp,backfill FROM achievement_notices WHERE user_id=? ORDER BY notice').all(uid)
  return {items,awards,stones,xpByGrade}
 })
}
module.exports={snapshot,install,owned,reading}
