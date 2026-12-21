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
  dialog.setAttribute("aria-label", "Nhiệm vụ Tân binh");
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
  function showAward() {
    const award = data?.awards?.find(a => !confirmed.has(data.uid+":"+a.level));
    if (!award || celebration.open) return;
    displayed = award;
    const tile = (art, qty, label) => `<div><div class="rs-prize">${art}<b>×${qty}</b></div><small>${safe(label)}</small></div>`;
    const cover = award.cover;
    const same = data.level === award.level;
    celebration.innerHTML = `<h2>Chúc mừng lên cấp</h2>${badge(award.level)}${xpTrack(data.current,data.needed,!same,award.level)}<h3>Phần thưởng lên cấp</h3><div class="rs-prizes">${tile(icon("rp",38),award.rp,"Điểm RE:SEARCH")}${tile(icon("keys",38),award.keys,"Chìa khóa")}${cover?tile('<img src="/covers/'+cover[0].replaceAll("_","-")+'.webp" alt="">',1,"Ảnh bìa "+cover[1]):""}</div>${award.benefits.length?"<h3>Mở khoá quyền lợi mới</h3><p>"+award.benefits.map(safe).join(" · ")+"</p>":""}<button>Xác nhận</button>`;
    celebration.showModal();
  }
  celebration.addEventListener("cancel",e=>e.preventDefault());
  celebration.addEventListener("click",async e=>{
    if (!e.target.closest("button")) return;
    const button=e.target, level=displayed.level, uid=data.uid;
    button.disabled=true;
    try {
      if (!preview) await window.requestAPI("/api/trial/level-seen",{method:"POST",body:JSON.stringify({level})});
      confirmed.add(uid+":"+level);
      celebration.close();
      showAward();
    } catch (err) {button.disabled=false; window.toast?.(err.message);}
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
  const labels = { rp: "RP", ap: "AP", xp: "XP", shield: "Khiên", keys: "Chìa khóa" };
  let kind = "rp",
    flow = "all",
    ticket = 0;
  function balances() {
    return `<div class="rs-balances">${[
      ["rp", "Điểm RE:SEARCH"],
      ["ap", "Điểm hoạt động"],
    ]
      .map(
        ([key, title]) =>
          `<button data-op="ledger" data-key="${key}">${icon(key, 34)}<span>${title}<strong>${fmt(data[key])}</strong></span></button>`,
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
  function summary() {
    const count = data.steps.filter((s) => s.done).length;
    const hint = !data.graduated
      ? `Nhiệm vụ Tân binh · ${count}/${data.steps.length}`
      : data.days < data.gifts.length
        ? `Quà tặng Tân binh · ${data.days}/7`
        : "";
    return `<button type="button" class="rs-strip ${data.graduated ? "rs-compact" : ""}" data-op="open">${meter()}<span class="rs-wallet">${["rp", "ap"].map((k) => `<span>${icon(k)}<b>${fmt(data[k])}</b></span>`).join("")}</span>${hint ? `<span class="rs-link">${hint} <b>→</b></span>` : ""}</button>`;
  }
  function update(response) {
    const next = response.progression;
    if (next && window.session && Number(window.session.id) !== next.uid) return;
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
          ? `<button class="rs-strip" data-op="start"><span class="rs-group"><span class="rs-emblem"></span><strong>Nhiệm vụ Tân binh</strong></span><span>Bản thử nghiệm · Dữ liệu riêng</span><span class="rs-link">Dùng thử ngay →</span></button>`
          : "";
    }
    profile.hidden = !data;
    document.querySelector("#account")?.classList.toggle("rs-enabled", Boolean(data));
    if (data && changed) {
      profile.innerHTML = `<button type="button" data-op="open" class="rs-account-level" title="${data.graduated ? "Thể lệ và lịch sử" : "Nhiệm vụ Tân binh"}" aria-label="Cấp ${data.level} · ${xpText(data.current,data.needed)} · Xem ${data.graduated ? "thể lệ và lịch sử" : "nhiệm vụ Tân binh"}">${meter()}</button>`;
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
    const n = data.steps.filter((s) => s.done).length;
    const multi = data.steps.find(step=>step.key===quizKey && !step.done)?.questions;
    const quiz = data.steps.find((s) => s.key === quizKey && !s.done)?.question;
    const rows =
      tab !== "steps"
        ? ""
        : data.steps
            .map(
              (step, i) => `<div class="rs-row ${step.done ? "rs-done" : ""}">
      <span class="rs-num">${step.done ? "✓" : String(i + 1).padStart(2, "0")}</span>
      <div><b>${safe(step.label)}</b><small>${step.xp ? "+"+step.xp+" "+icon("xp",16) : "Quà tốt nghiệp"}</small></div>
      ${step.done ? "" : data.steps.slice(0,i).some(s=>!s.done) ? "<small>Chưa mở</small>" : `<button data-op="go" data-key="${step.key}">${preview ? "Xem mốc" : step.key === "doc" ? "Hướng dẫn" : "Đi đến"}</button>${step.key !== "doc" && (step.question || step.questions) ? `<button data-op="quiz" data-key="${step.key}">Trả lời</button>` : ""}`}
    </div>`,
            )
            .join("");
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
      intro ? "Nhiệm vụ Tân binh" : tab === "rules" ? "Thể lệ cấp độ" : tab === "week" ? "Quà tặng Tân binh" : "Số dư và lịch sử",
    );
    const tabs = (!data.graduated ? [["steps", "Nhiệm vụ Tân binh"]] : []).concat(
      !data.graduated && data.days < data.gifts.length
        ? [["week", "Quà tặng Tân binh" + (data.graduated ? " · " + data.days + "/7" : "")]]
        : [],
      [["rules","Thể lệ"],["history", "Lịch sử"]],
    );
    const switcher =
      tabs.length > 1
        ? `<div class="rs-switch">${tabs.map(([key, label]) => `<button data-op="tab" data-key="${key}" aria-pressed="${key === tab}">${label}</button>`).join("")}</div>`
        : "";
    const award = `<div class="rs-award"><div>${icon("rp", 43)}</div><div><b>Quà cấp 10 · ${n}/9 bước</b>
<p>500 ${icon("rp", 17)} · 10 ${icon("keys", 18)} · 2 ${icon("shield_milestone", 18)} · 2 × ${icon("double_xp", 26)} và 2 × ${icon("double_rp", 26)} cấp III</p>
<p>Huy hiệu tốt nghiệp, khung và bìa Khu rừng tri thức vĩnh viễn.</p>
<small>Đạt cấp 10 và hoàn thành 9 bước để nhận quà.</small></div></div>`;
    const quizPanel = multi ? `<form class="rs-question"><button type="button" data-op="back">← Quay lại</button>${multi.map(([title,choices],i)=>`<fieldset><legend>${safe(title)}</legend>${choices.map((choice,j)=>`<label><input type="radio" name="q${i}" value="${j}"> ${safe(choice)}</label>`).join("")}</fieldset>`).join("")}<button type="button" data-op="answer">Kiểm tra đáp án</button><p aria-live="polite"></p></form>` : quiz
      ? `<div class="rs-question"><button data-op="back">← Quay lại</button><h3>${quizKey==="chest"?"Thể lệ rương · Mở một lần dùng 1 chìa khóa, mở 10 lần dùng 9 chìa khóa.</h3><h3>":""}${safe(quiz[0])}</h3>${quiz[1].map((a, i) => `<button data-op="answer" data-key="${i}">${withIcons(a)}</button>`).join("")}<p aria-live="polite"></p></div>`
      : rows;
    const content =
      tab === "history"
        ? historyPanel()
        : tab === "week"
          ? `<p>Nhận quà trong 7 ngày đăng nhập, bắt đầu từ ngày tốt nghiệp. Nghỉ một ngày vẫn giữ tiến độ.</p>${week}`
          : tab === "rules" ? "" : quizPanel;
    dialog.innerHTML = `${intro ? `<div class="rs-top">${close}<div class="rs-eyebrow">RE:SEARCH &nbsp; / &nbsp; TÂN BINH</div><h2>Nhiệm vụ Tân binh</h2>${meter()}</div>` : `<div class="rs-heading"><h2>${tab === "week" ? "Quà tặng Tân binh" : tab === "rules" ? "Thể lệ cấp độ" : "Số dư và lịch sử"}</h2>${close}</div>`}<div class="rs-body">${intro && tab === "steps" ? award : ""}${switcher}${tab==="rules" ? `${levelDial()}<section class="rs-rules"><p>Cấp độ là hệ thống thể hiện hành trình khám phá của bạn trên RE:SEARCH.</p><p><strong>Tích lũy XP để lên cấp. Hoàn thành lần lượt 9 nhiệm vụ Tân binh để mở khoá toàn bộ các tính năng của RE:SEARCH.</strong></p><p><strong>Sau cấp 10, lượng XP cần để lên cấp tăng dần. Cấp tối đa hiện tại là 100.</strong></p><p>${icon("xp", 16)} đã nhận tuần này: <strong>${fmt(data.weekXP || 0)} / ${fmt(data.weekXPCap || 1000)}</strong> <small>(Giới hạn 1.000/tuần, tối đa 1.500/tuần khi bật thẻ x2 ${icon("xp", 14)})</small></p><p>${icon("rp", 16)} đã nhận tuần này: <strong>${fmt(data.weekRP || 0)} / ${fmt(data.weekRPCap || 850)}</strong> <small>(Giới hạn 850/tuần, tối đa 1.000/tuần khi bật thẻ x2 ${icon("rp", 14)})</small></p><p>Các đặc quyền sẽ được mở khoá dần theo từng cấp độ.</p><div>${ranks.map(level=>badge(level)).join("")}</div></section>` : ""}${content}</div>`;
    const body = dialog.querySelector(".rs-body");
    body.scrollTop = 0;
    if (quiz) body.scrollTop = body.scrollHeight;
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
        if (key==="doc") {
          const guide = document.getElementById("guideModal");
          // Keep the journey dialog below the guide so dismissing the guide reveals the quiz.
          guide.addEventListener("close", () => {
            if (!dialog.open || !data) return;
            quizKey = key;
            render();
          }, {once:true});
          guide.showModal();
          return;
        }
        if (key==="explore") {quizKey=key;render();return;}
        dialog.close();
        go(step.route);
        if (key === "style") window.openEditNamecardModal("cover");
        if (key === "profile") await window.openMyNamecard();
        if (key === "shelf") document.querySelector('[data-doc-filter="shelf"]')?.click();
        if (key === "chest") {open("steps");quizKey="chest";render();return;}
        if ((key === "post" || key === "save") && data.guideId) await window.openDetail(data.guideId);
        if (step.question) window.toast?.("Quay lại Nhiệm vụ Tân binh và chọn Trả lời để nhận XP.");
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
  window.rsJourney = {
    update, locked,
    icon,
    withIcons,
    badge,
    ranks,
    attachLevel,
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
