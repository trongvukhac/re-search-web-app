(() => {
  const preview = window.rsTrialPreview;
  const resource = (name) => preview?.graphics[name] || "/public/assets/points/" + name + ".svg";
  const safe = (value) =>
    String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const titles = {
    xp: "XP · Điểm kinh nghiệm",
    rp: "RP · Điểm RE:SEARCH",
    red_rp: "RP đỏ",
    ap: "AP · Điểm hoạt động",
    double_xp: "Thẻ x2 XP",
    double_rp: "Thẻ x2 RP",
    keys: "Chìa khóa",
    shield: "Khiên bảo vệ chuỗi",
    shield_normal: "Khiên Thường",
    shield_sparkle: "Khiên Lấp Lánh",
    shield_radiant: "Khiên Long Lanh",
    shield_milestone: "Khiên Bền Bỉ",
    shield_unknown: "Khiên · Chưa rõ loại",
  };
  function icon(name, size = 25) {
    const label = titles[name];
    if (!label) return "";
    if(name.startsWith("shield_") && name!=="shield_unknown") return `<img class="rs-token" src="${resource(name)}" width="${size}" height="${size}" alt="${label}" title="${label}">`;
    if (name === "keys" || name.startsWith("shield")) {
      const color =
        {
          keys: "#f0a716",
          shield_normal: "#3675e6",
          shield_sparkle: "#8d54e6",
          shield_radiant: "#e89a12",
          shield_milestone: "#08a478",
        }[name] || "#738596";
      const art =
        name === "keys"
          ? window.hbGetKeyIconSVG?.(size)
          : name === "shield_unknown"
            ? null
            : window.hbGetShieldIconSVG?.(name === "shield" ? "shield_normal" : name, size);
      const glyph =
        name === "keys"
          ? '<g fill="none" stroke="white" stroke-width="2.5"><circle cx="8" cy="16" r="3.5"/><path d="m10 14 9-9m-2 2 3 3m-6 0 2 2"/></g>'
          : '<path fill="white" d="M12 3 20 6v5q0 6-8 10-8-4-8-10V6Z"/><path fill="' +
            color +
            '" d="m12 7 1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z"/>';
      return `<span class="rs-shield" role="img" aria-label="${label}" title="${label}">${art || `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="6" fill="${color}"/>${glyph}</svg>`}</span>`;
    }
    if (name === "red_rp") return `<img class="rs-token" src="${resource("rp-red")}" width="${size}" height="${size}" title="${label}" alt="${label}">`;
    return `<img class="rs-token" src="${resource(name)}" width="${size}" height="${size}" title="${label}" alt="${label}">`;
  }
  function withIcons(value) {
    return safe(value ?? "").replace(
      /(?<![\p{L}\d])(\d+)\s+(AP|RP|XP|chìa(?:\s+kh[óo][aá])?)(?![\p{L}\d])/giu,
      (match, num, unit) =>
        num + " " + icon(unit.toLowerCase().startsWith("chìa") ? "keys" : unit.toLowerCase(), 17),
    );
  }
  const fmt = (value) => value.toLocaleString("vi-VN");
  const mount = (id, selector, position) => {
    const el = document.createElement("div");
    el.id = id;
    el.className = "rs-journey";
    el.hidden = true;
    document.querySelector(selector)?.insertAdjacentElement(position, el);
    return el;
  };
  const home = mount("journeyHome", "#home", "afterbegin");
  const handbook = mount("journeyHandbook", "#handbook", "afterbegin");
  const profile = mount("journeyAccount", "#account .profile-large .role-label", "afterend");
  document.querySelector("#tabContributionsBtn")?.remove();
  document.querySelector("#recentContributionsContainer")?.remove();
  document.querySelector("#viewAllContributionsBtn")?.remove();
  document.querySelector("#tabMyPostsBtn")?.classList.add("active");
  const myPosts = document.querySelector("#myPostsContainer");
  if (myPosts) myPosts.style.display = "grid";
  const activity = document.querySelector("#profilePoints")?.parentElement;
  if (activity) {
    activity.querySelector("p").innerHTML = icon("ap", 19) + " Điểm hoạt động";
    activity.setAttribute("role", "button");
    activity.setAttribute("aria-label", "Xem lịch sử điểm hoạt động");
    activity.tabIndex = 0;
    activity.addEventListener("click", () => {
      if (data) open("history", "ap");
    });
    activity.addEventListener("keydown", (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        activity.click();
      }
    });
  }
  const dialog = document.createElement("dialog");
  dialog.className = "rs-journey rs-dialog";
  dialog.setAttribute("aria-label", "Hướng dẫn Tân binh");
  document.body.append(dialog);
  let data,
    tab = "steps",
    quizKey,
    previous,
    timer;

  const stones = [
    [1,3,"#64ec99","#087550"], [10,3,"#54dafa","#175aba"], [15,3,"#ffe782","#ba740c"], [20,3,"#d49aff","#7130bb"],
    [25,4,"#fff083","#dc871b"], [30,4,"#ffa2ba","#bd2452"], [35,4,"#cf9cff","#5f31cf"],
    [40,5,"#6bffdf","#1662aa"], [50,5,"#ffb0c5","#941aa5"], [60,6,"#79ffee","#7031e8"],
    [80,6,"#ffc57d","#b02bbd"], [100,6,"#fff49e","#3dbde4"]
  ];
  const ranks = stones.map(stone => stone[0]);
  let serial = 0;
  function badge(level) {
    const index = ranks.findLastIndex(n => level >= n);
    if (index < 0) return "";
    const [, sides, light, deep] = stones[index];
    const id = "rs-gem-" + ++serial;
    const ring = (radius, cy) => Array.from({length:sides}, (_,i) => {
      const angle = i * 2 * Math.PI / sides - Math.PI / 2;
      return [32 + radius*Math.cos(angle), cy + radius*Math.sin(angle)].map(n=>n.toFixed(2)).join(",");
    });
    const outer = ring(26,sides===3?38:32), inner = ring(14,sides===3?36:30);
    const facets = outer.map((point,i) => {
      const j=(i+1)%sides;
      return `<polygon points="${point} ${outer[j]} ${inner[j]}" fill="${i%2?"#fff":"#102449"}" opacity=".36"/><polygon points="${point} ${inner[j]} ${inner[i]}" fill="white" opacity="${i===0?.7:.13}"/>`;
    }).join("");
    const outline = sides < 5 ? outer.join(" ") : outer.map((tip,i)=>{
      const angle=(i+.5)*2*Math.PI/sides-Math.PI/2;
      return tip+" "+[32+Math.cos(angle)*20,32+Math.sin(angle)*20].join(",");
    }).join(" ");
    const core = sides === 6 ? `<stop offset=".53" stop-color="${level>=100?"#ff8fb9":level>=80?"#fe599b":"#538cff"}"/>` : "";
    const luminous = level >= 40;
    const glow = luminous ? `
      <radialGradient id="${id}-halo">
        <stop offset=".4" stop-color="${deep}"/>
        <stop offset=".7" stop-color="${light}" stop-opacity=".65"/>
        <stop offset="1" stop-color="${light}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${id}-beam">
        <stop stop-color="white"/>
        <stop offset=".28" stop-color="white" stop-opacity=".83"/>
        <stop offset=".62" stop-color="${light}" stop-opacity=".5"/>
        <stop offset="1" stop-color="${light}" stop-opacity="0"/>
      </radialGradient>` : "";
    const reflection = luminous ? `
      <g class="rs-gem-orbit" fill="url(#${id}-beam)">
        <g transform="rotate(-42 22 22)"><ellipse class="rs-gem-pulse" cx="22" cy="22" rx="17" ry="12"/></g>
        <g transform="rotate(-42 46 46)" opacity=".65"><ellipse class="rs-gem-pulse" cx="46" cy="46" rx="12" ry="6"/></g>
      </g>` : "";
    const rim = level >= 60 ? `
      <g mask="url(#${id}-rim)">
        <g class="rs-gem-rim" style="animation-delay:-${(level*17%91)/10}s">
          <circle cx="32" cy="8" r="16" fill="url(#${id}-beam)"/>
          <circle cx="32" cy="56" r="9" fill="url(#${id}-beam)" opacity=".65"/>
        </g>
      </g>` : "";
    return `<span class="rs-badge rs-stone" data-level="${level}" title="Cấp ${level}">
      <svg class="rs-gem" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id="${id}" x2="85%" y2="100%">
            <stop stop-color="white"/><stop offset=".3" stop-color="${light}"/>${core}
            <stop offset=".72" stop-color="${deep}"/><stop offset="1" stop-color="${sides===6?"#ffcae7":light}"/>
          </linearGradient>
          ${rim ? `<mask id="${id}-rim" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><polygon points="${outline}" fill="none" stroke="white" stroke-width="3" stroke-linejoin="round"/></mask>` : ""}
          <clipPath id="${id}-cut"><polygon points="${outline}"/></clipPath>${glow}
        </defs>
        ${luminous ? `<circle class="rs-gem-halo" cx="32" cy="32" r="${26+level*.035}" fill="url(#${id}-halo)"/>` : ""}
        <polygon points="${outline}" fill="${deep}" stroke="${deep}" stroke-width="3" stroke-linejoin="round"/>
        <g clip-path="url(#${id}-cut)" fill="url(#${id})">
          <polygon points="${outline}" stroke="${light}" stroke-width="2"/>
          ${facets}
          <polygon points="${inner.join(" ")}" stroke="white" stroke-opacity=".55" stroke-width=".65"/>
          ${luminous ? `<g opacity="${.59+level*.0038}">${reflection}</g>` : ""}
        </g>${rim}
      </svg><b>${level}</b></span>`;
  }
  const celebration = document.createElement("dialog");
  celebration.className = "rs-celebration";
  celebration.setAttribute("aria-label","Chúc mừng lên cấp");
  document.body.append(celebration);
  const confirmed = new Set();
  let displayed;
  let celebrationOpenedAt = 0;
  let celebrationRetryTimer = 0;
  function isUserBusyForLevelUp() {
    if (document.body.classList.contains("is-game-fullscreen")) return true;
    if (document.body.classList.contains("is-gacha-animating")) return true;
    return Boolean(document.querySelector(
      "#brainGamesModal[open], #chestOpeningModal[open], #blindBoxModal[open], #handbookChestModal[open], #gachaRevealModal[open], .may-sheet[open]"
    ));
  }
  function scheduleAwardRetry() {
    if (celebrationRetryTimer) return;
    celebrationRetryTimer = setTimeout(() => {
      celebrationRetryTimer = 0;
      showAward();
    }, 800);
  }
  function showAward() {
    const award = data?.awards?.find(a => !confirmed.has(data.uid+":"+a.level));
    if (!award || celebration.open) return;
    if (!preview && isUserBusyForLevelUp()) {
      scheduleAwardRetry();
      return;
    }
    displayed = award;
    const tile = (art, qty, label) => `<div><div class="rs-prize">${art}<b>×${qty}</b></div><small>${safe(label)}</small></div>`;
    const cover = award.cover;
    const same = data.level === award.level;
    const benefitsHtml = award.benefits.length
      ? `<div class="rs-celeb-benefits">${award.benefits.map(b => `<span>${safe(b)}</span>`).join("")}</div>`
      : "";
    celebration.innerHTML = `<div class="rs-celeb-stage">
      <div class="rs-celeb-beams" aria-hidden="true"></div>
      <div class="rs-celeb-ribbon" aria-hidden="true"></div>
      <div class="rs-celeb-ribbon is-two" aria-hidden="true"></div>
      <h2>Chúc mừng lên cấp</h2>
      ${badge(award.level)}
      ${xpTrack(data.current,data.needed,!same,award.level)}
      <div class="rs-celeb-reward-panel">
        <h3>Phần thưởng</h3>
        <div class="rs-prizes">
          ${tile(icon("rp",38),award.rp,"Điểm RE:SEARCH")}
          ${tile(icon("keys",38),award.keys,"Chìa khóa")}
          ${cover?tile('<img src="/covers/'+cover[0].replaceAll("_","-")+'.webp" alt="">',1,"Ảnh bìa "+cover[1]):""}
        </div>
        ${benefitsHtml}
      </div>
      <span class="rs-celeb-tap-hint">Chạm bất kỳ đâu để tiếp tục</span>
      <button type="button" class="rs-celeb-confirm-btn">Xác nhận</button>
    </div>`;
    celebrationOpenedAt = Date.now();
    celebration.showModal();
  }
  celebration.addEventListener("cancel",e=>e.preventDefault());
  let _celebConfirmBusy = false;
  celebration.addEventListener("click",async e=>{
    if (!displayed || _celebConfirmBusy) return;
    if (!e.target.closest("button") && Date.now() - celebrationOpenedAt < 600) return;
    const level=displayed.level, uid=data.uid;
    _celebConfirmBusy = true;
    try {
      if (!preview) await window.requestAPI("/api/trial/level-seen",{method:"POST",body:JSON.stringify({level})});
      confirmed.add(uid+":"+level);
      celebration.close();
      showAward();
    } catch (err) { window.toast?.(err.message); }
    finally { _celebConfirmBusy = false; }
  });
  function attachLevel(name, level) {
    if (!name) return;
    if (name.id === "demoNamecardDisplayName" && !name.parentElement.classList.contains("rs-name")) {
      const wrap = document.createElement("div");
      name.before(wrap);
      wrap.append(name);
    }
    const holder = name.parentElement;
    holder.classList.add("rs-name");
    const currentBadge = holder.querySelector(".rs-badge");
    if (level && currentBadge?.dataset.level === String(level)) return;
    currentBadge?.remove();
    if (level) {
      name.insertAdjacentHTML("afterend", badge(level));
      if (["namecardDisplayName","demoNamecardDisplayName"].includes(name.id)) {
        const stone = stones[ranks.findLastIndex(n=>level>=n)];
        if (!stone) return;
        const number = name.nextElementSibling.querySelector("b");
        number.classList.add("rs-card-number");
        number.style.setProperty("--level-light",stone[2]);
        number.style.setProperty("--level-deep",stone[3]);
      }
    }
  }
  function xpText(current, needed) {
    return (needed ? fmt(current) + " / " + fmt(needed) : fmt(data.xp)) + " XP";
  }
  function xpLabel(current, needed) {
    return (needed ? fmt(current) + " / " + fmt(needed) : fmt(data.xp)) + " " + icon("xp", 15);
  }
  function xpTrack(current, needed, completed = false, level = data.level) {
    const [, , light, deep] = stones[ranks.findLastIndex(n => level >= n)];
    const colors = `--gem-base:${deep};--gem-light:${light}`;
    if (!needed && !completed) return `<span class="rs-track rs-total-xp" style="${colors}"><i style="width:100%"></i><span class="rs-track-text">${xpLabel(current,needed)}</span></span>`;
    const width = completed || !needed ? 100 : Math.min(100, Math.max(0,100 * current / needed));
    const htmlLabel = completed ? "Đã hoàn thành" : xpLabel(current,needed);
    const plainText = completed ? "Đã hoàn thành" : xpText(current,needed);
    const total = "Tổng XP tích lũy · " + fmt(data.xp);
    return `<span class="rs-track" style="${colors}" role="progressbar" aria-label="Kinh nghiệm" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(width)}" aria-valuetext="${plainText}" title="${total}"><i style="width:${width}%"${width ? "" : " hidden"}></i><span class="rs-track-text">${htmlLabel}</span></span>`;
  }
  function todayXP() {
    return data.todayXP == null ? "" : `<span class="rs-earned">Hôm nay <strong>+${fmt(data.todayXP)} ${icon("xp", 15)}</strong></span>`;
  }
  function levelDial() {
    const {level,current,needed} = data;
    const [rank,sides,light,deep] = stones[ranks.findLastIndex(n => level >= n)];
    const value = needed ? Math.min(100,Math.max(0,current*100/needed)) : 100;
    const earned = Math.min(value, Math.max(0, data.todayXP || 0) * 100 / (needed || data.xp || 1));
    const id = "rs-arc-" + ++serial;
    const arc = "M 36.36 163.64 A 90 90 0 1 1 163.64 163.64";
    const darkInk = [15,25,40,100].includes(rank);
    return `<div class="rs-dial" aria-label="Cấp ${level}">
      <div class="rs-dial-face" style="--dial-light:${light};--dial-deep:${deep}">
        <svg viewBox="0 0 200 200" aria-hidden="true" fill="none" stroke-linecap="round">
          <defs><linearGradient id="${id}" x1="0%" x2="100%"><stop stop-color="${deep}"/><stop offset="1" stop-color="${light}"/></linearGradient></defs>
          <path d="${arc}" stroke="currentColor" opacity=".11" stroke-width="19"/>
          ${value ? `<path d="${arc}" pathLength="100" stroke="url(#${id})" stroke-dasharray="${value} 100" stroke-width="19"/>` : ""}
          <path d="${arc}" stroke="white" opacity=".6" stroke-width=".9"/>
          ${Array.from({length:7},(_,i)=>`<path transform="rotate(${45*i-135} 100 100)" d="M100 6v8" stroke="white" stroke-width="1.8" opacity=".92"/>`).join("")}
          ${earned > 0 ? `<g stroke-dasharray="${earned} 100" stroke-dashoffset="${earned-value}">
            <path d="${arc}" pathLength="100" stroke="${deep}" stroke-width="19"/>
            <path d="${arc}" pathLength="100" stroke="${light}" stroke-width="13"/>
            <path d="${arc}" pathLength="100" stroke="white" stroke-opacity=".56" stroke-width="13"/>
          </g>` : ""}
        </svg>
        <span class="rs-dial-stone ${darkInk?"rs-ink":""}" data-sides="${sides}">${badge(level)}</span>
      </div>
      <strong class="rs-dial-xp">${xpLabel(current,needed)}</strong>${todayXP()}
    </div>`;
  }
  function meter() {
    const { current, needed, level } = data;
    const tier = ranks.findLastIndex(l => level >= l);
    return `<span class="rs-meter rs-tier-${tier}">${badge(level)}${xpTrack(current,needed)}</span>`;
  }
  const labels = { rp: "RP", red_rp: "RP đỏ", ap: "AP", xp: "XP", shield: "Khiên", keys: "Chìa khóa" };
  let kind = "rp",
    flow = "all",
    ticket = 0;
  function balances() {
    return `<div class="rs-balances">${[
      ["rp", "Điểm RE:SEARCH"],
      ["red_rp", "RP đỏ"],
      ["ap", "Điểm hoạt động"],
    ]
      .map(
        ([key, title]) =>
          `<button data-op="ledger" data-key="${key}">${icon(key, 34)}<span>${title}<strong>${fmt(key === "red_rp" ? (data.redRp || 0) : data[key])}</strong></span></button>`,
      )
      .join("")}</div>`;
  }
  function historyPanel() {
    return `${balances()}<h3>Lịch sử biến động</h3>${kind === "xp" ? `<p class="rs-xp-total">Tổng XP tích lũy · <strong>${fmt(data.xp)} ${icon("xp", 15)}</strong></p>` : ""}<nav aria-label="Loại giao dịch">${Object.entries(labels)
      .filter(([k]) => k !== "keys" || data.historyVersion >= 2)
      .map(
        ([key, label]) =>
          `<button data-op="ledger" data-key="${key}" aria-label="${titles[key]}" title="${titles[key]}" aria-pressed="${key === kind}">${icon(key, 24)}</button>`,
      )
      .join("")}</nav><div class="rs-flow" role="group" aria-label="Chiều biến động">${[
      ["all", "Tất cả"],
      ["in", "Cộng"],
      ["out", "Tiêu hao"],
    ]
      .map(
        ([k, title]) =>
          `<button data-op="flow" data-key="${k}" aria-pressed="${flow === k}">${title}</button>`,
      )
      .join("")}</div><div class="rs-lines" aria-live="polite"></div>`;
  }
  function historyRow(row) {
    const signed = (row.amount > 0 ? "+" : "") + fmt(row.amount);
    let token = kind;
    let label = withIcons(row.label);
    if (kind === "shield") {
      const inferred = Object.keys(titles).find(
        (k) => k.startsWith("shield_") && row.label.includes(titles[k]),
      );
      token =
        row.itemKey?.startsWith("shield_") && Object.hasOwn(titles, row.itemKey)
          ? row.itemKey
          : inferred ||
            (row.label === "Khiên tốt nghiệp" || row.label.startsWith("Thưởng đạt mốc chuỗi")
              ? "shield_milestone"
              : row.label.includes("khiên khởi đầu")
                ? "shield_normal"
                : "shield_unknown");
      label = `${titles[token]}<span class="rs-reason">${safe(row.label)}</span>`;
    }
    return `<div class="rs-row"><div><b>${label}</b><small>${safe(row.time)}${row.bonus ? " · Gồm +" + fmt(row.bonus) + " từ thẻ x2" : ""}</small></div><strong class="${row.amount < 0 ? "rs-negative" : ""}">${signed} ${icon(token, kind === "shield" ? 23 : 18)}</strong></div>`;
  }
  async function historyPage(key, before) {
    if (preview) return data.ledger[key];
    if (!Array.isArray(data.history))
      return window.requestAPI("/api/me/points-history?kind=" + key + "&before=" + before + "&flow=" + flow);
    const date = (value) =>
      new Date(value).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "short",
        timeStyle: "short",
      });
    if (key === "ap") {
      const { history } = await window.requestAPI("/api/me/history");
      return {
        rows: history
          .filter((r) => r.points)
          .map((r) => ({
            label: r.reason || r.referenceContent || "Điểm hoạt động",
            amount: r.points,
            time: date(r.date),
          })),
      };
    }
    if (key === "shield") {
      const earned = data.history
        .filter((r) => r.label === "Khiên tốt nghiệp")
        .map((r) => ({ label: r.label, time: r.day.split("-").reverse().join("/"), amount: 1 }));
      const { logs } = await window.requestAPI("/api/me/shields");
      const rows = logs.map((r) => ({
        label: r.reason,
        itemKey: r.itemKey,
        amount: r.changeType === "add" ? r.amount : -r.amount,
        time: date(r.createdAt.replace(" ", "T") + "Z"),
      }));
      return { rows: rows.some((r) => r.label === "Khiên tốt nghiệp") ? rows : [...earned, ...rows] };
    }
    return {
      rows: data.history
        .filter((r) => r[key])
        .map((r) => ({
          label: r.label,
          time: r.day.split("-").reverse().join("/"),
          amount: r[key],
          bonus: r["bonus_" + key],
        })),
    };
  }
  async function loadHistory(before = 0) {
    const lines = dialog.querySelector(".rs-lines");
    if (!lines) return;
    const request = ++ticket;
    lines.querySelector("button")?.remove();
    const wait = document.createElement("p");
    wait.textContent = "Đang tải…";
    lines.append(wait);
    try {
      const page = await historyPage(kind, before);
      if (request !== ticket || !lines.isConnected) return;
      wait.remove();
      lines.insertAdjacentHTML(
        "beforeend",
        page.rows
          .filter((row) => flow === "all" || (flow === "in" ? row.amount > 0 : row.amount < 0))
          .map(historyRow)
          .join("") +
          (page.before ? `<button data-op="more" data-key="${page.before}">Xem thêm</button>` : ""),
      );
      if (!lines.childElementCount)
        lines.innerHTML = `<p>${flow === "out" ? "Chưa có lượt tiêu hao" : flow === "in" ? "Chưa có lượt cộng" : "Chưa có biến động"} ${icon(kind, 17)}.</p>`;
    } catch (err) {
      if (request !== ticket || !lines.isConnected) return;
      wait.textContent = "Chưa tải được lịch sử.";
      lines.insertAdjacentHTML("beforeend", `<button data-op="more" data-key="${before}">Thử lại</button>`);
    }
  }
  const NEW_ONBOARD_STAGES = [
    "Khám phá Bảng tin",
    "Bài đăng",
    "Trang cá nhân",
    "Tạo bài đăng",
    "Thư viện",
    "Nhật ký hoạt động",
    "Cộng đồng",
    "Phòng tự học",
    "Đấu trường",
    "Sổ tay khám phá",
  ];
  function isNewOnboardingActive() {
    return Boolean(data && !data.existingMember && !data.graduated && !data.onboarding?.done);
  }
  function summary() {
    const doneCount = Math.max(0, (data.onboarding?.stage || 1) - 1);
    const hint = !data.graduated
      ? `Hướng dẫn Tân binh ${doneCount}/10`
      : data.days < data.gifts.length
        ? `Quà tặng Tân binh ${data.days}/7`
        : "";
    return `<button type="button" class="rs-strip ${data.graduated ? "rs-compact" : ""}" data-op="open">${meter()}<span class="rs-wallet">${["rp", "ap"].map((k) => `<span>${icon(k)}<b>${fmt(data[k])}</b></span>`).join("")}</span>${hint ? `<span class="rs-link">${hint} <b>→</b></span>` : ""}</button>`;
  }
  function update(response) {
    const next = response.progression;
    if (next && window.session && Number(window.session.id) !== next.uid) return;
    if (next?.onboarding) window.rsOnboardingTour?.setState?.(next.onboarding);
    const changed = JSON.stringify(previous) !== JSON.stringify(next);
    const surprise = next?.graduated && previous?.uid === next.uid && !previous.graduated;
    data = next;
    if(!preview && locked(location.hash.slice(1).split(/[?&/]/)[0])) window.go?.("account");
    if (!data || previous?.uid !== data.uid) {
      ticket++;
      quizKey = null;
      kind = "rp";
      tab = data?.graduated ? "history" : "steps";
      dialog.close();
    }
    if (surprise) {
      tab = "history";
      quizKey = null;
      window.toast?.("Bạn đã tốt nghiệp và nhận quà cấp 10 cùng quà ngày đầu!");
    }
    if (data?.graduated && (tab === "steps" || (tab === "week" && data.days >= data.gifts.length)))
      tab = "history";
    const guest = !data && response.trial;
    const hideHomeBanner = Boolean(data && data.graduated && data.days >= data.gifts.length);
    for (const el of [home, handbook]) {
      el.hidden = (!data && !guest) || (el === home && hideHomeBanner);
      if (el.hidden) { el.replaceChildren(); continue; }
      if (!changed && data && el.childElementCount) continue;
      el.innerHTML = data
        ? summary()
        : guest
          ? `<button class="rs-strip" data-op="start"><span class="rs-group"><span class="rs-emblem"></span><strong>Hướng dẫn Tân binh</strong></span><span>Bản thử nghiệm</span><span class="rs-link">Dùng thử ngay →</span></button>`
          : "";
    }
    profile.hidden = !data;
    document.querySelector("#account")?.classList.toggle("rs-enabled", Boolean(data));
    if (data && changed) {
      profile.innerHTML = `<button type="button" data-op="open" class="rs-account-level" title="${data.graduated ? "Thể lệ và lịch sử" : "Hướng dẫn Tân binh"}" aria-label="Cấp ${data.level} ${xpText(data.current,data.needed)}">${meter()}</button>`;
      attachLevel(document.querySelector("#demoNamecardDisplayName"), data.level);
    }
    if (!data) profile.replaceChildren();
    if (changed && dialog.open) render();
    if (data && previous?.level !== data.level && location.hash === "#study") window.updateStudyStreakPerks?.();
    if (!data || data.uid !== previous?.uid) celebration.close();
    previous = data;
    showAward();
  }
  function open(section = data.graduated ? "rules" : "steps", selected = "rp") {
    tab = section;
    kind = selected;
    flow = "all";
    quizKey = null;
    render();
    if (!dialog.open) dialog.showModal();
    window.loadHandbookState?.(false);
  }
  function locked(route) {
    if (route==="arena" && document.querySelector('#arena[data-recap="AS1"]')) return false;
    if (!data || data.existingMember) return false;
    if(route==="handbook")return data.level<10;
    const key={documents:"doc",study:"study",arena:"arena"}[route];
    const index=data.steps.findIndex(step=>step.key===key);
    return index>=0 && !data.steps[index].done && data.steps.slice(0,index).some(step=>!step.done);
  }
  function render() {
    const obStage = data.onboarding?.stage || 1;
    const n = Math.max(0, obStage - 1);
    const rows =
      tab !== "steps"
        ? ""
        : NEW_ONBOARD_STAGES.map((label, i) => {
            const stageNum = i + 1;
            const isDone = stageNum < obStage;
            const isCurrent = stageNum === obStage;
            return `<div class="rs-row ${isDone ? "rs-done" : ""}">
      <span class="rs-num">${isDone ? "✓" : String(stageNum).padStart(2, "0")}</span>
      <div><b>${safe(label)}</b><small>${isDone ? "Đã hoàn thành" : isCurrent ? "Đang thực hiện" : "Chặng tiếp theo"}</small></div>
      ${isDone ? "" : isCurrent ? `<button data-op="onboard-stage" data-key="${stageNum}">Hướng dẫn</button>` : "<small>Chưa mở</small>"}
    </div>`;
          }).join("");
    const week =
      tab !== "week"
        ? ""
        : data.gifts
            .map(
              (gift, i) =>
                `<div class="rs-row ${data.days > i ? "rs-done" : ""}"><span class="rs-num">${data.days > i ? "✓" : i + 1}</span><div><b>${withIcons(gift)}</b><small>Ngày ${i + 1} · ${data.days > i ? "Đã nhận" : data.days === i && data.graduated ? "Lần đăng nhập ngày tiếp theo" : "Chưa mở"}</small></div></div>`,
            )
            .join("");

    const close = '<button class="rs-close" data-op="close" aria-label="Đóng">×</button>';
    const intro = !data.graduated && tab === "steps";
    dialog.classList.toggle("rs-simple", !intro);
    dialog.setAttribute(
      "aria-label",
      intro ? "Hướng dẫn Tân binh" : tab === "rules" ? "Thể lệ cấp độ" : tab === "week" ? "Quà tặng Tân binh" : "Số dư và lịch sử",
    );
    const tabs = (!data.graduated ? [["steps", "Hướng dẫn Tân binh"]] : []).concat(
      !data.graduated && data.days < data.gifts.length
        ? [["week", "Quà tặng Tân binh"]]
        : [],
      [["rules","Thể lệ"],["history", "Lịch sử"]],
    );
    const switcher =
      tabs.length > 1
        ? `<div class="rs-switch">${tabs.map(([key, label]) => `<button data-op="tab" data-key="${key}" aria-pressed="${key === tab}">${label}</button>`).join("")}</div>`
        : "";
    const award = `<div class="rs-award"><div>${icon("keys", 43)}</div><div><b>Hành trình Tân binh ${n}/10</b>
<p>Hoàn thành từng chặng để lên cấp và mở khóa toàn bộ tính năng RE:SEARCH.</p>
<small>Đạt cấp 10 nhận 10 chìa khóa mở rương ×10 và 2 vé hộp thường.</small>
<button type="button" class="rs-tour-launch-btn" data-op="onboard-stage" data-key="${obStage}">Hướng dẫn chặng ${obStage}</button></div></div>`;
    const content =
      tab === "history"
        ? historyPanel()
        : tab === "week"
          ? `<p>Nhận quà trong 7 ngày đăng nhập, bắt đầu từ ngày tốt nghiệp. Nghỉ một ngày vẫn giữ tiến độ.</p>${week}`
          : tab === "rules" ? "" : rows;
    dialog.innerHTML = `${intro ? `<div class="rs-top">${close}<div class="rs-eyebrow">RE:SEARCH</div><h2>Hướng dẫn Tân binh</h2>${meter()}</div>` : `<div class="rs-heading"><h2>${tab === "week" ? "Quà tặng Tân binh" : tab === "rules" ? "Thể lệ cấp độ" : "Số dư và lịch sử"}</h2>${close}</div>`}<div class="rs-body">${intro && tab === "steps" ? award : ""}${switcher}${tab==="rules" ? `${levelDial()}<section class="rs-rules"><p>Cấp độ là hệ thống thể hiện hành trình khám phá của bạn trên RE:SEARCH.</p><p><strong>Tích lũy XP để lên cấp. Hoàn thành 10 chặng hướng dẫn Tân binh để mở khoá toàn bộ các tính năng của RE:SEARCH.</strong></p><p><strong>Sau cấp 10, lượng XP cần để lên cấp tăng dần. Cấp tối đa hiện tại là 100.</strong></p><p>${icon("xp", 16)} đã nhận tuần này: <strong>${fmt(data.weekXP || 0)} / ${fmt(data.weekXPCap || 1000)}</strong> <small>(Giới hạn 1.000/tuần, tối đa 1.500/tuần khi bật thẻ x2 ${icon("xp", 14)})</small></p><p>${icon("rp", 16)} đã nhận tuần này: <strong>${fmt(data.weekRP || 0)} / ${fmt(data.weekRPCap || 850)}</strong> <small>(Giới hạn 850/tuần, tối đa 1.000/tuần khi bật thẻ x2 ${icon("rp", 14)})</small></p><p>Các đặc quyền sẽ được mở khoá dần theo từng cấp độ.</p><div>${ranks.map(level=>badge(level)).join("")}</div></section>` : ""}${content}</div>`;
    const body = dialog.querySelector(".rs-body");
    body.scrollTop = 0;
    if (tab === "history") loadHistory();
  }
  async function click(e) {
    const btn = e.target.closest("button[data-op]");
    if (!btn) return;
    e.stopPropagation();
    const { op, key } = btn.dataset;
    try {
      if (op === "start") {
        btn.disabled = true;
        await window.requestAPI("/api/trial/start", {
          method: "POST",
          headers: { "X-Research-Trial": "start" },
        });
        location.hash = "account";
        location.reload();
        return;
      }
      if (op === "close") return dialog.close();
      if (op === "onboard-stage") {
        dialog.close();
        return window.rsOnboardingTour?.startStage?.(Number(key) || data?.onboarding?.stage || 1);
      }
      if (op === "platform-tour") {
        dialog.close();
        return startPlatformTour();
      }
      if (!data) return;
      if (op === "open") {
        if (e.target.closest(".rs-link") && data.graduated && data.days < data.gifts.length)
          return open("week");
        return open();
      }
      if (op === "flow") {
        flow = key;
        return render();
      }
      if (op === "ledger") {
        kind = key;
        tab = "history";
        return render();
      }
      if (op === "more") return loadHistory(Number(key));
      if(preview && op==="go" && ["arena","explore"].includes(key)){quizKey=key;return render()}
      if (preview && op === "go") return preview.play(data.steps.findIndex((s) => s.key === key) + 1);
      if (op === "go") {
        const step = data.steps.find((s) => s.key === key);
        if (key === "explore") { quizKey = key; render(); return; }
        dialog.close();
        await startInteractiveStep(step);
        return;
      }
      if (op === "tab") {
        tab = key;
        quizKey = null;
      }
      if (op === "quiz") quizKey = key;
      if (op === "back") quizKey = null;
      if (op === "answer") {
        if(preview && quizKey==="arena"){
          if(Number(key)===2)return preview.play(8);
          dialog.querySelector(".rs-question p").textContent="Chưa đúng, hãy thử lại.";
          return;
        }
        const answer=quizKey==="explore"?Array.from(dialog.querySelectorAll("fieldset"),field=>Number(field.querySelector("input:checked")?.value??-1)):Number(key);
        if(preview && quizKey==="explore"){
          if(String(answer)==="1,2,4")return preview.play(9);
          dialog.querySelector(".rs-question p").textContent="Hãy kiểm tra lại cả ba đáp án.";
          return;
        }
        btn.disabled = true;
        await window.requestAPI("/api/handbook/discover", {
          method: "POST",
          body: JSON.stringify({ key: quizKey, answer }),
        });
        quizKey = null;
        await window.loadHandbookState(false);
      }
      render();
    } catch (err) {
      btn.disabled = false;
      const hint = dialog.querySelector(".rs-question p");
      if (hint) hint.textContent = err.message;
      else window.toast?.(err.message);
    }
  }
  for (const el of [dialog, handbook, home, profile]) el.addEventListener("click", click);
  dialog.addEventListener("click", (e) => {
    if (!preview && e.target === dialog) dialog.close();
  });
  if (preview) {
    preview.inspect = award => {
      confirmed.delete(data.uid+":"+award.level);
      data = {...data,level:award.level,current:0,needed:award.level===100?0:1,awards:[award]};
      celebration.close();
      showAward();
    };
    preview.render = (sample) => {
      flow = "all";
      kind = "rp";
      update({ progression: sample });
      tab = sample.graduated ? "history" : "steps";
      quizKey = null;
      render();
      dialog.open = true;
      dialog.querySelector(".rs-body").scrollTop = 0;
    };
  }
  /* ==================== INTERACTIVE SPOTLIGHT COACHMARK ENGINE ==================== */
  let guideState = null; // { key, steps, index, cleanupFns: [] }
  let guideRoot = null;

  function ensureGuideRoot() {
    if (guideRoot) return guideRoot;
    const el = document.createElement("div");
    el.id = "rsGuideTour";
    el.className = "rs-guide-tour";
    el.hidden = true;
    el.innerHTML = `
      <div class="rs-guide-mask rs-mask-top"></div>
      <div class="rs-guide-mask rs-mask-bottom"></div>
      <div class="rs-guide-mask rs-mask-left"></div>
      <div class="rs-guide-mask rs-mask-right"></div>
      <div class="rs-guide-spot" aria-hidden="true"></div>
      <div class="rs-guide-bubble" role="dialog" aria-live="polite" aria-labelledby="rsGuideTitle">
        <span class="rs-guide-arrow" aria-hidden="true"></span>
        <img class="rs-guide-mascot" id="rsGuideMascot" src="/public/assets/points/mascot-guide.png" alt="Nhân vật hướng dẫn" />
        <div class="rs-guide-head">
          <span class="rs-guide-badge" id="rsGuideBadge">1 / 1</span>
          <button type="button" class="rs-guide-close" id="rsGuideCloseBtn" aria-label="Đóng hướng dẫn">Đóng</button>
        </div>
        <h3 class="rs-guide-title" id="rsGuideTitle"></h3>
        <p class="rs-guide-desc" id="rsGuideDesc"></p>
        <div class="rs-guide-quiz" id="rsGuideQuiz" hidden></div>
        <div class="rs-guide-actions">
          <button type="button" class="rs-guide-btn is-ghost" id="rsGuidePrevBtn">Quay lại</button>
          <button type="button" class="rs-guide-btn is-next" id="rsGuideNextBtn">Tiếp theo</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    guideRoot = el;

    el.querySelector("#rsGuideCloseBtn")?.addEventListener("click", stopInteractiveGuide);
    el.querySelector("#rsGuidePrevBtn")?.addEventListener("click", () => {
      if (!guideState || guideState.index <= 0) return;
      renderGuideStep(guideState.index - 1);
    });
    el.querySelector("#rsGuideNextBtn")?.addEventListener("click", () => {
      if (!guideState) return;
      const cur = guideState.steps[guideState.index];
      if (guideState.index < guideState.steps.length - 1) {
        renderGuideStep(guideState.index + 1);
      } else if (!cur.quiz) {
        stopInteractiveGuide();
        window.loadHandbookState?.(false);
      }
    });
    window.addEventListener("resize", positionGuideStep);
    window.addEventListener("scroll", positionGuideStep, { passive: true });
    document.addEventListener("keydown", (e) => {
      if (guideState && e.key === "Escape") stopInteractiveGuide();
    });
    return el;
  }

  function clearGuideTargetListeners() {
    if (!guideState) return;
    for (const fn of guideState.cleanupFns) {
      try { fn(); } catch (e) {}
    }
    guideState.cleanupFns = [];
  }

  function stopInteractiveGuide() {
    clearGuideTargetListeners();
    guideState = null;
    if (guideRoot) guideRoot.hidden = true;
  }

  function findFirstVisible(selectors) {
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const n of nodes) {
        const r = n.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== "hidden") {
          return n;
        }
      }
    }
    return null;
  }

  function positionGuideStep() {
    if (!guideState || !guideRoot || guideRoot.hidden) return;
    const step = guideState.steps[guideState.index];
    const target = step ? findFirstVisible(step.selectors) : null;
    const spot = guideRoot.querySelector(".rs-guide-spot");
    const bubble = guideRoot.querySelector(".rs-guide-bubble");
    const arrow = guideRoot.querySelector(".rs-guide-arrow");
    const [mTop, mBot, mLeft, mRight] = guideRoot.querySelectorAll(".rs-guide-mask");

    if (!target) {
      spot.style.width = "0px";
      spot.style.height = "0px";
      mTop.style.cssText = "inset:0;";
      mBot.style.cssText = "display:none;";
      mLeft.style.cssText = "display:none;";
      mRight.style.cssText = "display:none;";
      bubble.style.left = "50%";
      bubble.style.top = "50%";
      bubble.style.transform = "translate(-50%, -50%)";
      arrow.style.display = "none";
      return;
    }

    const r = target.getBoundingClientRect();
    const pad = 6;
    const sx = Math.max(0, r.left - pad);
    const sy = Math.max(0, r.top - pad);
    const sw = Math.min(window.innerWidth - sx, r.width + pad * 2);
    const sh = Math.min(window.innerHeight - sy, r.height + pad * 2);

    // 4 edge masks leave the target area genuinely clickable!
    mTop.style.cssText = `display:block;top:0;left:0;right:0;height:${sy}px;`;
    mBot.style.cssText = `display:block;top:${sy + sh}px;left:0;right:0;bottom:0;`;
    mLeft.style.cssText = `display:block;top:${sy}px;left:0;width:${sx}px;height:${sh}px;`;
    mRight.style.cssText = `display:block;top:${sy}px;left:${sx + sw}px;right:0;height:${sh}px;`;

    spot.style.left = `${sx}px`;
    spot.style.top = `${sy}px`;
    spot.style.width = `${sw}px`;
    spot.style.height = `${sh}px`;

    const bw = bubble.offsetWidth || 310;
    const bh = bubble.offsetHeight || 160;
    const gap = 14;
    const placeBelow = r.bottom + gap + bh < window.innerHeight - 12 || r.top < bh + gap + 12;
    const top = placeBelow
      ? Math.min(window.innerHeight - bh - 12, sy + sh + gap)
      : Math.max(12, sy - bh - gap);
    const left = Math.max(12, Math.min(window.innerWidth - bw - 12, sx + sw / 2 - bw / 2));

    bubble.style.transform = "none";
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;

    const arrowX = Math.max(20, Math.min(bw - 20, sx + sw / 2 - left));
    arrow.style.display = "block";
    arrow.style.left = `${arrowX}px`;
    arrow.classList.toggle("is-top", placeBelow);
    arrow.classList.toggle("is-bottom", !placeBelow);
  }

  function renderGuideStep(idx) {
    if (!guideState) return;
    clearGuideTargetListeners();
    const clamped = Math.max(0, Math.min(guideState.steps.length - 1, idx));
    guideState.index = clamped;
    const el = ensureGuideRoot();
    const cur = guideState.steps[clamped];

    if (typeof cur.beforeShow === "function") {
      try { cur.beforeShow(); } catch (e) {}
    }

    el.hidden = false;
    const mascotEl = el.querySelector("#rsGuideMascot");
    if (mascotEl) {
      mascotEl.src = cur.mascot || "/public/assets/points/mascot-guide.png";
      mascotEl.classList.toggle("is-cat", cur.mascot?.includes("mascot-cat"));
    }
    el.querySelector("#rsGuideBadge").textContent = `${clamped + 1} / ${guideState.steps.length}`;
    el.querySelector("#rsGuideTitle").textContent = cur.title;
    el.querySelector("#rsGuideDesc").textContent = cur.desc;

    const prevBtn = el.querySelector("#rsGuidePrevBtn");
    const nextBtn = el.querySelector("#rsGuideNextBtn");
    const quizBox = el.querySelector("#rsGuideQuiz");

    prevBtn.disabled = clamped === 0;
    if (cur.quiz) {
      const serverStep = data?.steps?.find((s) => s.key === guideState.key);
      const qData = serverStep?.question;
      quizBox.hidden = false;
      nextBtn.hidden = true;
      if (qData) {
        quizBox.innerHTML = `<div class="rs-guide-q">${safe(qData[0])}</div>${qData[1]
          .map(
            (choice, ci) =>
              `<button type="button" class="rs-guide-choice" data-guide-answer="${ci}">${withIcons(choice)}</button>`
          )
          .join("")}<div class="rs-guide-feedback" aria-live="polite"></div>`;
        quizBox.querySelectorAll("[data-guide-answer]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            const fb = quizBox.querySelector(".rs-guide-feedback");
            try {
              await window.requestAPI("/api/handbook/discover", {
                method: "POST",
                body: JSON.stringify({ key: guideState.key, answer: Number(btn.dataset.guideAnswer) }),
              });
              stopInteractiveGuide();
              window.toast?.("Hoàn thành nhiệm vụ!");
              await window.loadHandbookState?.(false);
            } catch (err) {
              btn.disabled = false;
              if (fb) fb.textContent = err.message || "Chưa đúng, hãy thử lại.";
            }
          });
        });
      } else {
        quizBox.hidden = true;
        nextBtn.hidden = false;
        nextBtn.textContent = "Hoàn tất";
      }
    } else {
      quizBox.hidden = true;
      quizBox.innerHTML = "";
      nextBtn.hidden = false;
      nextBtn.textContent = clamped >= guideState.steps.length - 1 ? "Hoàn tất" : "Tiếp theo";
    }

    const target = findFirstVisible(cur.selectors);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      if (cur.advanceOnClick) {
        const onTargetClick = () => {
          setTimeout(() => {
            if (!guideState) return;
            if (guideState.index < guideState.steps.length - 1) renderGuideStep(guideState.index + 1);
            else {
              stopInteractiveGuide();
              window.loadHandbookState?.(false);
            }
          }, 260);
        };
        target.addEventListener("click", onTargetClick, { once: true });
        guideState.cleanupFns.push(() => target.removeEventListener("click", onTargetClick));
      }
    }
    requestAnimationFrame(positionGuideStep);
    setTimeout(positionGuideStep, 260);
  }

  function buildWalkthroughForStep(step) {
    switch (step.key) {
      case "profile":
        return [
          {
            selectors: ["#viewMyNamecardBtn", '#account .profile-large [onclick*="openMyNamecard"]'],
            title: "Xem thẻ tên",
            desc: "Chạm trực tiếp vào nút thẻ tên đang sáng để mở danh thiếp của bạn.",
            advanceOnClick: true
          }
        ];
      case "style":
        return [
          {
            selectors: ["#editNamecardBtn", '#account .profile-large [onclick*="openEditNamecardModal"]'],
            title: "Tùy chỉnh thẻ tên",
            desc: "Chạm vào nút này để thay ảnh đại diện hoặc ảnh bìa.",
            advanceOnClick: true
          }
        ];
      case "post":
        return [
          {
            selectors: ["#detailDialog .detail-body", "#detailDialog", "#forum"],
            title: "Đọc bài viết",
            desc: "Đọc bài viết này khoảng 1 phút để hệ thống tự ghi nhận hoàn thành."
          }
        ];
      case "save":
        return [
          {
            selectors: ["#detailDialog [data-save]", '#detailDialog button[id*="save" i]', '#detailDialog button[onclick*="save" i]', "#detailDialog"],
            title: "Lưu bài viết",
            desc: "Bấm nút lưu trên bài viết để cất vào mục đã lưu.",
            advanceOnClick: true
          }
        ];
      case "doc":
        return [
          {
            selectors: ["#askQuestion", '#forum [onclick*="openQuestion"]', "#forum"],
            title: "Tạo bài đăng",
            desc: "Nút này mở khung soạn bài thảo luận mới trên diễn đàn."
          },
          {
            selectors: ["#guideModal", "#forum"],
            title: "Xác nhận nhanh",
            desc: "Chọn đáp án đúng để nhận XP ngay.",
            quiz: true
          }
        ];
      case "shelf":
        return [
          {
            selectors: ["#cozyLibraryApp .cozy-book-item"],
            title: "Chạm vào sách",
            desc: "Chạm vào một cuốn sách trên kệ để mở vòng tròn chức năng.",
            advanceOnClick: true
          },
          {
            selectors: ['#cozyLibraryApp [data-cozy-action="open-add-book"]'],
            title: "Thêm sách",
            desc: "Tải tệp PDF lưu riêng ngay trong trình duyệt của bạn.",
            quiz: true
          }
        ];
      case "study":
        return [
          {
            selectors: ["#studyStartBtn", "#study"],
            title: "Bắt đầu phiên tự học",
            desc: "Chạm vào nút Bắt đầu để chạy đồng hồ học tập trung.",
            quiz: true
          }
        ];
      case "arena":
        return [
          {
            selectors: ["#arena .arena-items-bar", "#arena .arena-lobby", "#arena"],
            title: "Vật phẩm Đấu trường",
            desc: "Chọn vật phẩm hỗ trợ trước khi thi hoặc dùng trực tiếp trong lượt thi.",
            quiz: true
          }
        ];
      default:
        return [
          {
            selectors: ["#home"],
            title: safe(step.label),
            desc: "Thực hiện thao tác trên màn hình để hoàn thành."
          }
        ];
    }
  }

  async function startInteractiveStep(step) {
    if (!step) return;
    go(step.route);
    if (step.key === "shelf") {
      document.querySelector("#libraryPillarShelfBtn, [data-doc-filter='shelf']")?.click();
      await new Promise((r) => setTimeout(r, 380));
    } else if ((step.key === "post" || step.key === "save") && data?.guideId) {
      await window.openDetail?.(data.guideId);
      await new Promise((r) => setTimeout(r, 280));
    } else {
      await new Promise((r) => setTimeout(r, 260));
    }

    guideState = {
      key: step.key,
      steps: buildWalkthroughForStep(step),
      index: 0,
      cleanupFns: []
    };
    renderGuideStep(0);
  }

  const MASCOT_GUIDE = "/public/assets/points/mascot-guide.png";
  const MASCOT_CAT = "/public/assets/points/mascot-cat.png";

  /**
   * End-to-end interactive platform tour with cute mascot companions:
   * Bảng tin -> /submit (Đăng bài & Đề xuất tài liệu) -> Khám phá -> Cộng đồng
   * -> Thư viện (Kho tài liệu & Thư viện của tôi) -> Phòng tự học -> Đấu trường -> Tài khoản
   */
  function buildFullPlatformSteps() {
    return [
      {
        beforeShow: () => go("home"),
        selectors: ['.nav-link[data-route="home"]', '.mobile-link[data-route="home"]'],
        title: "Bảng tin",
        desc: "Nơi xem bài viết nổi bật, hỏi đáp và trao đổi học thuật.",
        mascot: MASCOT_GUIDE,
        advanceOnClick: true
      },
      {
        beforeShow: () => {
          go("submit");
          window.switchSubmitTab?.("post");
        },
        selectors: ["#submitTabPost", "#submitPostForm", "#submit"],
        title: "Đăng bài",
        desc: "Soạn câu hỏi hoặc bài thảo luận ngay trên trang /submit.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => {
          go("submit");
          window.switchSubmitTab?.("document");
        },
        selectors: ["#submitTabDoc", "#documentForm", "#submit"],
        title: "Đề xuất tài liệu",
        desc: "Tab này gộp sẵn biểu mẫu đề xuất tài liệu từ Drive cho cả lớp.",
        mascot: MASCOT_CAT
      },
      {
        beforeShow: () => go("home"),
        selectors: ['.nav-link[data-route="handbook"]', '.mobile-link[data-route="handbook"]'],
        title: "Khám phá",
        desc: "Sổ tay khám phá, nhiệm vụ hằng ngày và chuỗi học tập.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => go("communities"),
        selectors: ['.nav-link[data-route="communities"]', '.mobile-link[data-route="communities"]'],
        title: "Cộng đồng",
        desc: "Tham gia các nhóm học thuật theo chuyên ngành yêu thích.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => {
          go("documents");
          document.querySelector("#libraryPillarRepoBtn")?.click();
        },
        selectors: ["#libraryPillarRepoBtn", '.nav-link[data-route="documents"]'],
        title: "Kho tài liệu",
        desc: "Nguồn học liệu và tài liệu tham khảo chung của cộng đồng.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => {
          go("documents");
          document.querySelector("#libraryPillarShelfBtn")?.click();
        },
        selectors: ["#libraryPillarShelfBtn"],
        title: "Thư viện của tôi",
        desc: "Kệ sách cá nhân 2D lưu tệp PDF riêng tư ngay trên trình duyệt.",
        mascot: MASCOT_CAT
      },
      {
        beforeShow: () => {
          go("documents");
          document.querySelector("#libraryPillarShelfBtn")?.click();
        },
        selectors: ["#cozyLibraryApp .cozy-book-item", "#cozyLibraryApp"],
        title: "Tương tác với sách",
        desc: "Chạm vào sách để mở vòng tròn chức năng hoặc kéo để sắp xếp.",
        mascot: MASCOT_CAT
      },
      {
        beforeShow: () => {
          go("documents");
          document.querySelector("#libraryPillarShelfBtn")?.click();
        },
        selectors: ['#cozyLibraryApp [data-cozy-action="open-add-book"]', "#cozyLibraryApp"],
        title: "Thêm sách",
        desc: "Tải PDF để đọc lật trang, ghi chú và kẹp bookmark tùy thích.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => go("study"),
        selectors: ["#studyStartBtn", "#navStudyDesktop", "#study"],
        title: "Phòng tự học",
        desc: "Chạm Bắt đầu để chạy đồng hồ tập trung và giữ chuỗi ngày học.",
        mascot: MASCOT_CAT
      },
      {
        beforeShow: () => go("arena"),
        selectors: ["#navArenaDesktop", "#arena"],
        title: "Đấu trường",
        desc: "Thi đấu kiến thức NCKH, dùng vật phẩm hỗ trợ và leo hạng.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => go("account"),
        selectors: ["#navProfileChip", "#viewMyNamecardBtn", "#account"],
        title: "Tài khoản",
        desc: "Xem cấp độ, XP, danh hiệu, thành tựu và lịch sử điểm.",
        mascot: MASCOT_GUIDE
      },
      {
        beforeShow: () => go("account"),
        selectors: ["#editNamecardBtn", "#account .profile-large", "#account"],
        title: "Tùy chỉnh thẻ tên",
        desc: "Thay ảnh đại diện, ảnh bìa và khung danh thiếp của bạn.",
        mascot: MASCOT_GUIDE
      }
    ];
  }

  function showWelcome(user) {
    if (window.rsOnboardingTour?.showWelcome) {
      return window.rsOnboardingTour.showWelcome(user, data?.onboarding);
    }
  }

  function startPlatformTour() {
    if (window.rsOnboardingTour?.startStage) {
      return window.rsOnboardingTour.startStage(data?.onboarding?.stage || 1);
    }
    // Fallback if script not loaded yet
    document.querySelectorAll("dialog[open]").forEach((d) => {
      try { d.close(); } catch (e) {}
    });
    guideState = {
      key: "platform",
      steps: buildFullPlatformSteps(),
      index: 0,
      cleanupFns: []
    };
    renderGuideStep(0);
  }

  window.rsJourney = {
    update, locked,
    icon,
    withIcons,
    badge,
    ranks,
    attachLevel,
    startInteractiveStep,
    startPlatformTour,
    showWelcome,
    stopInteractiveGuide,
    get graceStreak() {
      return data?.grace?.until > Date.now() ? data.grace.streak : 0;
    },
    get level() {
      return data?.level;
    },
    refresh() {
      if (!data) return;
      clearTimeout(timer);
      timer = setTimeout(() => window.loadHandbookState?.(false), 200);
    },
  };
})();
