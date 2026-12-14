const fs = require("node:fs");
const path = require("node:path");
const assets = path.resolve(__dirname, "../public/assets/points");
const read = (file) => fs.readFileSync(path.join(assets, file), "utf8");
const svg = (name) => "data:image/svg+xml;base64," + Buffer.from(read(name + ".svg")).toString("base64");
const graphics = Object.fromEntries(
  ["rp", "xp", "ap", "graduate", "origin", "frame", "double_rp", "double_xp","shield_milestone","shield_normal","shield_sparkle","shield_radiant"].map((name) => [
    name,
    svg(name),
  ]),
);
const css = read("journey.css").replace(/url\(\.\/(\w+)\.svg\)/g, (_, name) => "url(" + graphics[name] + ")");
const script = read("journey.js");
module.exports = (samples, out) => {
  const levelRewards = Array.from({length:101},(_,i)=>require("../progression.cjs").levelReward(i));
  const visible = samples.map((s) => ({ ...s, steps: s.steps.map((t) => ({ ...t, question: t.key==="arena" ? t.question : null })) }));
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RE:SEARCH · Nhiệm vụ Tân binh</title><style>
${css}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(circle at top left,#d4eee6,transparent 59%),#f2f5ef;color:#183b32;font:500 15px/1.5 system-ui,sans-serif}
body.dark{background:#0c171e;color:#ebf4ee;--hb-cal-text:#e9f8f4;--hb-card-bg:#17272b;--hb-card-border:#ffffff22;--hb-accent:#62e1b4;--hb-surface-soft:#223639;color-scheme:dark}
main{display:grid;grid-template-columns:minmax(270px,375px) minmax(0,580px);align-items:center;justify-content:center;gap:clamp(20px,6vw,100px);max-width:1200px;margin:auto;min-height:100dvh;padding:30px}
aside h1{font-size:clamp(32px,4vw,54px);line-height:1.13;letter-spacing:-.045em;margin:26px 0 18px}
aside p{font-size:15px;line-height:1.6;max-width:360px}
aside header{display:flex;align-items:center;justify-content:space-between;letter-spacing:1px}
aside button,#decor button{padding:10px 14px;border:1px solid #81999072;background:transparent;color:inherit;cursor:pointer;border-radius:13px;font:650 14px system-ui}
#advance{background:#0c6752;color:white;flex:1}
aside button[aria-pressed=true]{background:#164f42;color:white}
aside button:disabled{opacity:.45}
.controls{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
#status{min-height:62px;font-weight:650}
#track{display:flex;gap:3px;margin:28px 0 14px}
#track i{height:6px;background:#8da99e50;border-radius:4px;flex:1}
#track i.on{background:#19ae84}
aside small{opacity:.8}
#tutorial .rs-dialog{position:relative;inset:auto;width:100%;max-height:90dvh;box-shadow:0 16px 66px #0b3d3924;margin:0 auto}
#tutorial .rs-close{display:none}
#tutorial{min-width:0}
#ranks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:12px 0}
#ranks button{padding:8px 5px}
#ranks .rs-badge{font-size:16px}
#previewName{display:flex;gap:8px;align-items:center;font-size:18px;letter-spacing:-.03em}
#previewName .rs-badge{font-size:14px}
#previewCards{display:flex;align-items:center;gap:9px;margin:14px 0}
#previewCards button{margin-left:auto}
#tutorial .rs-simple{min-height:325px}

#home,#account,#handbook{display:none}
#decor{padding:16px;width:min(92vw,400px);border:none;border-radius:24px;color:#fff;background:#103732;text-align:center}
#decor::backdrop{background:#052325bb}
#decor article{position:relative;overflow:hidden;width:80%;margin:22px auto;aspect-ratio:17/19;background:#f5fff8;border-radius:12%;color:#05463a}
#decor article:after{content:"";position:absolute;inset:0;background:url("/frames/v2/leaves.webp") center/100% 100%}
#decor .cover{height:48%;background:url("/covers/khu-rung-tri-thuc.webp") 80% center/cover}
#decor img{margin-top:-34px}
#decor h3{margin:3px}
@media(max-width:780px){main{grid-template-columns:minmax(0,570px);padding:15px;gap:12px}aside h1{font-size:28px;margin:8px 0}aside p{margin:6px 0;font-size:13px;max-width:none}#status{min-height:0}#track{margin:12px 0}.controls{margin:8px 0}aside button{font-size:12px;padding:9px}#tutorial .rs-dialog{max-height:none}#tutorial .rs-body{overflow:visible}#tutorial nav{top:0}#tutorial .rs-dialog{overflow:visible}#tutorial .rs-top{border-radius:24px 24px 0 0}}
</style></head><body>
<main><aside><header><strong>RE:SEARCH</strong><button id="theme">Nền tối</button></header>
<h1>Nhiệm vụ<br>Tân binh</h1>
<p>Bản xem thử dùng dữ liệu mô phỏng. Chọn mốc để xem số dư, quà và lịch sử giao dịch thay đổi thế nào.</p>
<div class="controls"><button data-stage="0">Bắt đầu</button><button data-stage="8">Cấp 10</button><button data-stage="15">Quà tặng Tân binh · Ngày 7</button></div>
<div id="track"></div><div id="status" aria-live="polite"></div>
<div class="controls"><button id="prev">← Trước</button><button id="advance"></button></div>
<div id="previewName">KT.ELIO</div>
<div id="ranks"></div><div id="previewCards"><img width="46" src="${graphics.double_rp}" alt="Thẻ x2 RP"><img width="46" src="${graphics.double_xp}" alt="Thẻ x2 XP"><button onclick="document.querySelector('#decor').showModal()">Bộ trang trí</button></div>
<small>Chọn bậc để xem đá quý và phần thưởng lên cấp. Không lưu thay đổi.</small>
</aside><section id="tutorial"></section></main>
<div id="home"></div><div id="handbook"></div><div id="account"><div class="account-stats"></div></div>
<dialog id="decor"><article><div class="cover"></div><img src="${graphics.graduate}" width="72" alt="Huy hiệu"><h3>Khu rừng tri thức</h3>Cấp 10 · Tốt nghiệp</article><button onclick="this.closest('dialog').close()">Đóng</button></dialog>
<script>
const graphics=${JSON.stringify(graphics)};
const snapshots=${JSON.stringify(visible).replaceAll("<", "\\u003c")};
window.rsTrialPreview={graphics,play,equip:()=>document.querySelector("#decor").showModal()};
${script}
document.querySelector("#tutorial").append(document.querySelector(".rs-dialog"))
let index=0
const pick=id=>document.getElementById(id)
function play(next){
  index=next
  const sample=snapshots[index]
  window.rsTrialPreview.render(sample)
  showcase(sample.level)
  pick("track").innerHTML=snapshots.map((_,i)=>'<i class="'+(i<=index?"on":"")+'"></i>').join("")
  pick("status").textContent=index===0?"Cấp 1 · Hoàn thành Nhiệm vụ Tân binh để mở Sổ tay ở cấp 10.":index===8?"Hoàn thành Đấu trường · Đạt cấp 10":index<9?index+"/9 · "+sample.steps[index-1].label:index===9?"Tốt nghiệp · 500 RP và 50 RP ngày đầu. Chọn Bộ trang trí để xem khung và bìa.":"Ngày "+sample.days+" · "+sample.gifts[sample.days-1]
  pick("prev").disabled=index===0
  pick("advance").textContent=index===15?"Bắt đầu lại":index<8?"Làm nhiệm vụ "+(index+1)+" →":index===8?"Làm nhiệm vụ 9 →":"Xem ngày "+(sample.days+1)+" →"
  document.querySelectorAll("[data-stage]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.stage)===index))
}
pick("theme").onclick=()=>{pick("theme").textContent=document.body.classList.toggle("dark")?"Nền sáng":"Nền tối"}
pick("prev").onclick=()=>play(Math.max(0,index-1))
pick("advance").onclick=()=>[7,8].includes(index)?document.querySelector('[data-op="quiz"][data-key="'+(index===7?"arena":"explore")+'"]')?.click():play((index+1)%snapshots.length)
document.querySelectorAll("[data-stage]").forEach(b=>b.onclick=()=>play(Number(b.dataset.stage)))
function showcase(level){
 pick("previewName").innerHTML="KT.ELIO "+window.rsJourney.badge(level)
 document.querySelectorAll("[data-level]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.level)===level))
}
pick("ranks").innerHTML=window.rsJourney.ranks.map(level=>'<button data-level="'+level+'">'+window.rsJourney.badge(level)+'</button>').join("")
pick("ranks").onclick=e=>{const button=e.target.closest("[data-level]");if(button){const level=Number(button.dataset.level);showcase(level);if(level>1)window.rsTrialPreview.inspect(${JSON.stringify(levelRewards)}[level])}}
play(0)
</script></body></html>`;
  new Function(html.split("<script>")[1].split("</script>")[0]);
  fs.writeFileSync(out, html);
};
