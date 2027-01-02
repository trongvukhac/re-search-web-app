
(function () {
  "use strict";

  const hbState = {
    data: null,
    rewardSnapshot: null,
    suppressNextRewardNotice: false,
    rewardNoticeTimer: null,
    selectedSpace: "all",
    loading: false,
    visibleSecondsAcc: 0,
    lastTickAt: Date.now(),
    postReadTrack: { id: null, ms: 0, sentIds: new Set() },
    docReadTrack: { id: null, ms: 0, sentIds: new Set(), specialSentIds: new Set() },
    loadout: { eyeInvId: null, cloakInvId: null },
    freezeUntilMs: 0,
    hammerActive: false,
    cloakState: null
  };

  function squircleIcon(size, bgHex, rimHex, tintHex, innerMarkup) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false">
      <rect x="2" y="2" width="60" height="60" rx="18" fill="${bgHex}"/>
      <path d="M20 4h24c9 0 16 7 16 16v3C57 12 51 7.5 44 7.5H20C13 7.5 7 12 4 23v-3C4 11 11 4 20 4z" fill="#FFFFFF" opacity="0.24"/>
      <path d="M4 42c0 10.5 7 18 16 18h24c9 0 16-7.5 16-18v2c0 10-7 17.5-16 17.5H20C11 61.5 4 54 4 44v-2z" fill="${rimHex}" opacity="0.5"/>
      <path d="M10 49.5c8.5-4.5 15.5 2.8 22.5 0s13.5-3.8 21.5 0c-7 4.5-14.5 4.8-21.5 2.2s-14-2.8-22.5-2.2z" fill="${tintHex}" opacity="0.72"/>
      ${innerMarkup}
    </svg>`;
  }

  // Instance-specific paint servers keep icons independent across dialogs and toolbars.
  let lootArtId = 0;
  // Shared rim corners, in SVG units. The lid seats on the very same
  // parallelogram as the body and pivots on its rear edge.
  const chestRim = {
    frontLeft: [11,100], frontRight: [152,133], rearRight: [241,94]
  };
  function lidPose(angle) {
    const [x,y] = chestRim.frontLeft;
    const [fx,fy] = chestRim.frontRight;
    const [rx,ry] = chestRim.rearRight;
    const width = fx-x, rise = fy-y;
    const hx = rx-width, hy = ry-rise;
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = (fx-rx)*c, dy = (fy-ry)*c - 111*s;
    const zx = (rx-fx)*s, zy = (ry-fy)*s - 111*c;
    const matrix = (...values) => "matrix(" + values.map(v=>+v.toFixed(4)).join(" ") + ")";
    const point = (u,d,z) => [hx+width*u+dx*d+zx*z,hy+rise*u+dy*d+zy*z];
    const xy = args => point(...args).map(v=>+v.toFixed(2)).join(" ");
    const path = points => "M"+points.map(xy).join("L")+"Z";
    // The visible part of the curved roof ends at its tangent to the camera.
    const a = dy - dx*rise/width, b = zy - zx*rise/width;
    const end = Math.atan2(-b, -a);
    const arc = Array.from({length:19},(_,i)=>{
      const t = end*i/18;
      return [(1+Math.cos(t))/2,.14+.5*Math.sin(t)];
    });
    const band = (lo,hi) => path([...arc.map(p=>[lo,...p]),...arc.map(p=>[hi,...p]).reverse()]);
    return {
      rim: `M${x} ${y}L${hx} ${hy}L${rx} ${ry}L${fx} ${fy}Z`,
      roof: band(.035,.965), left: band(0,.175), right: band(.825,1),
      side: matrix(dx,dy,zx,zy,rx,ry),
      front: matrix(width/152,rise/152,-zx/111,-zy/111,...point(0,1,.14)),
      lip: path([[1,0,0],[1,1,0],[1,1,.14],[1,0,.14]]),
      lining: matrix(width/152,rise/152,dx/111,dy/111,hx,hy),
      inside: a < 0
    };
  }

  async function swingLid(button) {
    const lid = button.querySelector(".rs-lid");
    const parts = Array.from(lid.querySelectorAll("[data-part]"));
    // Keep the opening angle and rebound independent of rim width.
    const stop = Math.acos(37 / 76);
    const rebound = 3 * Math.PI / 180;
    const start = performance.now();
    await new Promise(resolve => {
      function frame(now) {
        if (!lid.isConnected) return resolve();
        const t = Math.min(1, Math.max(0,(now-start)/670));
        const angle = t < .76
          ? (stop + rebound) * (.5 - .5 * Math.cos(Math.PI * t / .76))
          : stop + rebound * (.5 + .5 * Math.cos(Math.PI * (t - .76) / .24));
        const pose = lidPose(angle);
        for (const part of parts) {
          const key = part.dataset.part;
          part.setAttribute(part.tagName.toLowerCase()==="path" ? "d" : "transform", pose[key]);
          if (key==="lining") part.setAttribute("visibility",pose.inside ? "visible" : "hidden");
        }
        if (t < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }


  function lootIcon(size, key = false) {
    const id = "hbLoot" + (++lootArtId);
    const paint = name => "url(#" + id + name + ")";
    const gold = paint("metal"), rim = paint("rim"), jade = paint("jade");
    const seal = (x,y,r) => `<g transform="translate(${x} ${y}) scale(${r/32})">
      <circle cy="3" r="32" fill="#703822"/>
      <circle r="32" fill="${gold}"/><circle r="25" fill="${jade}" stroke="#fffad1" stroke-width="2"/>
      <g transform="translate(-24 -23) scale(.092)" fill="#fffbe0">
        <path d="M107 281V82Q107 79 110 79H280C349 79 401 127 401 193Q401 260 335 288L310 257C367 203 326 120 256 120C211 120 175 155 175 199S209 284 267 277Q298 273 317 300L417 432H306Q296 432 291 424L227 333Q213 312 182 303Z"/>
    <path d="M107 287Q190 314 190 371V430Q190 432 188 432H134Q107 430 107 404ZM195 338Q225 359 225 392V432H207V382Q207 358 195 338Z"/>
    <path d="M214 231V212Q214 205 221 205H227Q234 205 234 212V231ZM244 231V191Q244 184 251 184H257Q264 184 264 191V231ZM273 231V169Q273 162 280 162H286Q293 162 293 169V231Z"/>
      </g></g>`;
    const defs = `<defs>
      <linearGradient id="${id}metal" x1="0" y1="0" x2=".15" y2="1">
        <stop stop-color="var(--lit,#fff6ac)"/><stop offset=".21" stop-color="#fffde7"/>
        <stop offset=".52" stop-color="var(--mid,#ffca54)"/><stop offset=".88" stop-color="var(--shade,#cf7420)"/><stop offset="1" stop-color="var(--mid,#ffca54)"/>
      </linearGradient>
      <linearGradient id="${id}rim">
        <stop stop-color="var(--shade,#cf7420)"/><stop offset=".06" stop-color="var(--lit,#fff6ac)"/>
        <stop offset=".38" stop-color="var(--mid,#ffca54)"/><stop offset=".57" stop-color="var(--lit,#fff6ac)"/>
        <stop offset=".65" stop-color="var(--mid,#ffca54)"/><stop offset=".72" stop-color="var(--shade,#cf7420)"/>
        <stop offset="1" stop-color="var(--mid,#ffca54)"/>
      </linearGradient>
      <radialGradient id="${id}jade" cx=".28" cy=".15" r=".88">
        <stop stop-color="#40d6b2"/><stop offset=".55" stop-color="#04795f"/><stop offset="1" stop-color="#073c36"/>
      </radialGradient>
      <radialGradient id="${id}shell" cx=".3" cy=".22" r=".82">
        <stop stop-color="var(--shine,#6ef7cd)"/><stop offset=".55" stop-color="var(--shell,#0ab091)"/>
        <stop offset="1" stop-color="var(--shadow,#005548)"/>
      </radialGradient>
      <linearGradient id="${id}side" x1="0" y1="0" x2=".95" y2=".48">
        <stop stop-color="var(--shell,#0ab091)"/><stop offset="1" stop-color="var(--shadow,#005548)"/>
      </linearGradient>
      <pattern id="${id}stitch" patternUnits="userSpaceOnUse" width="38" height="38" patternTransform="skewY(10)">
        <path d="M0 0 38 38M38 0 0 38" stroke="#181133" opacity=".13" stroke-width="3"/>
        <path d="M0 2 38 40M38 2 0 40" stroke="white" opacity=".14" stroke-width="2"/>
        <circle cx="19" cy="19" r="2.8" fill="#170829" opacity=".2"/>
      </pattern>
    </defs>`;
    if (key) return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 104 109" style="vertical-align:middle" aria-hidden="true">
      ${defs}
      <g transform="rotate(44 50 50)" stroke-linejoin="round">
        <path d="M41 28H59V63H71V76H59V84H74V99H54Q41 99 41 90Z" fill="#a15318" stroke="#99501e" stroke-width="5"/>
        <path d="M41 28H59V60H71V73H59V81H74V96H54Q41 96 41 87Z" fill="${rim}"/>
        <path d="M45 40V86Q45 92 52 92M59 62H69M59 83H72" fill="none" stroke="#fff6ac" stroke-width="4" stroke-linecap="round"/>
        <rect x="36" y="35" width="28" height="10" rx="5" fill="${gold}"/>
      </g>${seal(69,30,29)}
    </svg>`;
    const body = "M21 105 230 86V166Q230 177 220 182L165 208Q154 214 139 210L33 184Q21 181 21 170Z";
    const pose = lidPose(0);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 260 232" style="vertical-align:middle;overflow:visible" aria-hidden="true">
      ${defs}
      <path d="${body}" fill="${paint('shell')}"/>
      ${size>48 ? `<path d="${body}" fill="${paint('stitch')}"/>` : ""}
      <path d="M150 122 230 91V170L150 209Z" fill="#15104c" opacity=".22"/>
      <path d="M16 161Q16 154 25 156L145 184Q152 186 160 182L228 152Q236 149 236 158V174Q236 179 229 182L220 186V192Q220 197 207 201L197 198 172 210V216Q152 229 132 219V211L49 191V197Q23 196 21 183L16 177Z" fill="${rim}"/>
      <path d="M20 160 145 190Q153 192 162 188L231 157" stroke="#fff" stroke-width="4" opacity=".58" fill="none"/>
      <path d="M24 123 152 154 230 122V106L22 108Z" opacity=".3" fill="#191332"/>
      <path d="M187 140Q178 167 199 163L229 150Q249 139 226 119" fill="none" stroke="#40223c" stroke-opacity=".45" stroke-width="14" stroke-linecap="round"/>
      <path d="M185 136Q178 162 199 158L229 145Q249 134 226 115" fill="none" stroke="${gold}" stroke-width="11" stroke-linecap="round"/>
      <path d="M${chestRim.frontLeft} L${chestRim.frontRight} L${chestRim.rearRight} V110Q241 116 232 120L163 149Q154 153 143 150L21 122Q11 120 11 111Z" fill="${rim}"/>
      <path d="${pose.rim}" fill="${gold}"/>
      <path d="M34 98 101 70 218 97 151 124Z" fill="var(--shadow,#005548)"/>
      <path class="rs-light" style="opacity:0" fill="#fffde4" d="M34 98 101 70 218 97 151 124Z"/>
      <g class="rs-lid">
        <path data-part="roof" d="${pose.roof}" fill="${paint('shell')}"/>
        ${size>48 ? `<path data-part="roof" d="${pose.roof}" fill="${paint('stitch')}"/>` : ""}
        <path data-part="left" d="${pose.left}" fill="${gold}"/>
        <path data-part="right" d="${pose.right}" fill="${gold}"/>
        <g data-part="side" transform="${pose.side}">
          <path d="M0 .14A.5 .5 0 0 0 1 .14Z" fill="${rim}"/>
          <path d="M.12 .14A.38 .38 0 0 0 .88 .14Z" fill="${paint('side')}"/>
        </g>
        <path data-part="lip" d="${pose.lip}" fill="${rim}"/>
        <g data-part="lining" transform="${pose.lining}" visibility="hidden">
          <rect width="152" height="111" rx="9" fill="${gold}"/>
          <rect x="12" y="12" width="128" height="87" rx="8" fill="${paint('shell')}" stroke="var(--shadow,#005548)" stroke-width="5"/>
          <path d="M20 6H50M102 6H132" stroke="${rim}" stroke-width="12" stroke-linecap="round"/>
        </g>
        <g data-part="front" transform="${pose.front}">
          <rect width="152" height="15.54" fill="${rim}"/>
          <path d="M5 3H147" stroke="#fff" stroke-width="3" opacity=".65" stroke-linecap="round"/>
          ${seal(76,14,size>48 ? 28 : 36)}
        </g>
      </g>
    </svg>`;
  }

  const SVG_ICONS = {
    book: (size = 18) => squircleIcon(size, "#22C55E", "#15803D", "#BBF7D0", `
      <rect x="17" y="13" width="30" height="34" rx="6" fill="#15803D" opacity="0.28" transform="translate(1.5,2.5)"/>
      <rect x="17" y="13" width="30" height="34" rx="6" fill="#FFFFFF"/>
      <rect x="22" y="19" width="20" height="4" rx="2" fill="#86EFAC"/>
      <rect x="22" y="27" width="16" height="3.5" rx="1.75" fill="#BBF7D0"/>
      <rect x="22" y="34" width="12" height="3.5" rx="1.75" fill="#BBF7D0"/>
      <circle cx="44" cy="41" r="6.5" fill="#FBBF24" stroke="#FFFFFF" stroke-width="2"/>
    `),
    energy: (size = 18) => `
      <svg width="${size}" height="${size}" viewBox="0 0 48 56" aria-hidden="true" class="hb-bolt">
        <path fill="#087749" d="M26 2h16L29 21h14L10 55l6-23H4z"/>
        <path fill="#14ce71" d="M26 2h16L26 24h15L10 55l10-26H4z"/>
        <path fill="#8ef847" d="M26 2h16L22 22 4 29z"/>
        <path fill="#50ee81" d="M20 29l21-5-31 31z"/>
        <path fill="#caff91" d="M26 2h16L25 7 4 29z"/>
        <path fill="#08a258" d="M20 29l8 1-18 25z"/>
      </svg>`,
    key: (size = 18) => lootIcon(size, true),
    chest: (size = 24) => lootIcon(size),
    chestBig: (size = 122) => SVG_ICONS.chest(size),
    calendar: (size = 18) => squircleIcon(size, "#22C55E", "#15803D", "#BBF7D0", `
      <rect x="14" y="16" width="36" height="31" rx="7" fill="#15803D" opacity="0.26" transform="translate(1.5,2.5)"/>
      <rect x="14" y="16" width="36" height="31" rx="7" fill="#FFFFFF"/>
      <path d="M14 23c0-3.8 3-7 7-7h22c4 0 7 3.2 7 7v4H14v-4z" fill="#DCFCE7"/>
      <rect x="21" y="12" width="4" height="8" rx="2" fill="#FFFFFF"/>
      <rect x="39" y="12" width="4" height="8" rx="2" fill="#FFFFFF"/>
      <rect x="20" y="31" width="6" height="5" rx="1.5" fill="#4ADE80"/>
      <rect x="29" y="31" width="6" height="5" rx="1.5" fill="#22C55E"/>
      <rect x="38" y="31" width="6" height="5" rx="1.5" fill="#86EFAC"/>
      <rect x="20" y="38.5" width="6" height="5" rx="1.5" fill="#22C55E"/>
      <rect x="29" y="38.5" width="6" height="5" rx="1.5" fill="#16A34A"/>
    `),
    flame: (size = 24) => squircleIcon(size, "#FF7A38", "#D9480F", "#FFD0B5", `
      <path d="M33 11c-5 7-13 13-13 23a12 12 0 0 0 24 0c0-6-3-11-6-14-1 3-3 5-5 6 .5-4.5-.2-10 0-15z" fill="#9A3412" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M33 11c-5 7-13 13-13 23a12 12 0 0 0 24 0c0-6-3-11-6-14-1 3-3 5-5 6 .5-4.5-.2-10 0-15z" fill="#FFFFFF"/>
      <path d="M32 27c-3 3-4.5 5.5-4.5 8.5a4.5 4.5 0 0 0 9 0c0-3-1.5-5.5-4.5-8.5z" fill="#FED7AA"/>
    `),
    bag: (size = 18) => squircleIcon(size, "#F59E0B", "#B45309", "#FDE68A", `
      <path d="M18 22h28l2.5 23a4 4 0 0 1-4 4.5h-25a4 4 0 0 1-4-4.5L18 22z" fill="#92400E" opacity="0.25" transform="translate(1.5,2.5)"/>
      <path d="M18 22h28l2.5 23a4 4 0 0 1-4 4.5h-25a4 4 0 0 1-4-4.5L18 22z" fill="#FFFFFF"/>
      <path d="M25 22v-3a7 7 0 0 1 14 0v3" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
      <rect x="24" y="29" width="16" height="4" rx="2" fill="#FDE68A"/>
    `),
    check: (size = 13) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    sparkle: (size = 18) => squircleIcon(size, "#FFAE19", "#C27803", "#FFE7AD", `
      <path d="M32 13l4.5 13.5L50 31l-13.5 4.5L32 49l-4.5-13.5L14 31l13.5-4.5z" fill="#92400E" opacity="0.26" transform="translate(1.5,2.5)"/>
      <path d="M32 13l4.5 13.5L50 31l-13.5 4.5L32 49l-4.5-13.5L14 31l13.5-4.5z" fill="#FFFFFF"/>
    `),
    christmasTree: (size = 18) => squircleIcon(size, "#16A34A", "#15803D", "#BBF7D0", `
      <path d="M32 12l-9 12h5l-10 12h8l-6 9h24l-6-9h8L36 24h5L32 12z" fill="#14532D" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M32 11l-9 12h5L18 35h8l-6 9h24l-6-9h8L36 23h5l-9-12z" fill="#FFFFFF"/>
      <path d="M29 44h6v5h-6z" fill="#A16207"/>
      <circle cx="27" cy="27" r="2.3" fill="#FBBF24"/><circle cx="37" cy="34" r="2.3" fill="#FB7185"/><circle cx="27" cy="39" r="2.3" fill="#38BDF8"/>
      <path d="M32 7l2 3.5 4 .5-3 2.8.8 4-3.8-2-3.8 2 .8-4-3-2.8 4-.5L32 7z" fill="#FEF08A"/>
    `),
    info: (size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.5" fill="#FEF3C7" stroke="#B45309" stroke-width="1.8"/><path d="M12 10.5v6" stroke="#B45309" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="7.5" r="1.2" fill="#B45309"/></svg>`,
    points: (size = 24) => squircleIcon(size, "#FF9F1C", "#C86E00", "#FFE2A6", `
      <circle cx="32" cy="31" r="16" fill="#92400E" opacity="0.26" transform="translate(1.5,2.5)"/>
      <circle cx="32" cy="31" r="16" fill="#FFFFFF"/>
      <path d="M32 20l3.2 6.8 7.5 1-5.5 5.2 1.4 7.4L32 36.8l-6.6 3.6 1.4-7.4-5.5-5.2 7.5-1z" fill="#FFB84D"/>
    `),
    shield: (size = 24) => squircleIcon(size, "#4B8BFF", "#2563EB", "#BED7FF", `
      <path d="M32 13l-15 6v12c0 9.5 6.4 16 15 19 8.6-3 15-9.5 15-19V19l-15-6z" fill="#1D4ED8" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M32 13l-15 6v12c0 9.5 6.4 16 15 19 8.6-3 15-9.5 15-19V19l-15-6z" fill="#FFFFFF"/>
      <path d="M32 18v26c5.8-2.3 10-7.2 10-14v-8.5L32 18z" fill="#DBEAFE"/>
    `),
    shieldSparkle: (size = 24) => squircleIcon(size, "#9B6BFF", "#6D28D9", "#DDD0FF", `
      <path d="M32 13l-15 6v12c0 9.5 6.4 16 15 19 8.6-3 15-9.5 15-19V19l-15-6z" fill="#5B21B6" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M32 13l-15 6v12c0 9.5 6.4 16 15 19 8.6-3 15-9.5 15-19V19l-15-6z" fill="#FFFFFF"/>
      <path d="M32 22l2.4 5.5 5.6 2.2-5.6 2.2L32 37.5l-2.4-5.6L24 29.7l5.6-2.2z" fill="#C4B5FD"/>
    `),
    shieldRadiant: (size = 24) => squircleIcon(size, "#FFB020", "#B45309", "#FEF08A", `
      <path d="M32 12l-16 6.2v12.5c0 9.8 6.8 16.5 16 19.5 9.2-3 16-9.7 16-19.5V18.2L32 12z" fill="#92400E" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M32 12l-16 6.2v12.5c0 9.8 6.8 16.5 16 19.5 9.2-3 16-9.7 16-19.5V18.2L32 12z" fill="#FFFFFF"/>
      <path d="M32 18.5l3 7.5 8 .8-6 5.2 1.8 7.8-6.8-4.1-6.8 4.1 1.8-7.8-6-5.2 8-.8z" fill="#FBBF24"/>
      <path d="M49 11l1.5 3.3 3.3 1.5-3.3 1.5L49 20.6l-1.5-3.3-3.3-1.5 3.3-1.5z" fill="#FFFFFF"/>
    `),
    shieldMilestone: (size = 24) => squircleIcon(size, "#10B981", "#047857", "#A7F3D0", `
      <path d="M32 13l-15 6v12c0 9.5 6.4 16 15 19 8.6-3 15-9.5 15-19V19l-15-6z" fill="#065F46" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M32 13l-15 6v12c0 9.5 6.4 16 15 19 8.6-3 15-9.5 15-19V19l-15-6z" fill="#FFFFFF"/>
      <path d="M26 31l4.2 4.2 8.2-8.2" stroke="#10B981" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    `),
    magnifier1: (size = 24) => squircleIcon(size, "#4B8BFF", "#1D4ED8", "#C4DBFF", `
      <g fill="#1E40AF" opacity="0.28" transform="translate(1.5,2.5)">
        <circle cx="27" cy="27" r="12.5"/>
        <path d="M35.5 35.5l11 11" stroke="#1E40AF" stroke-width="6.5" stroke-linecap="round"/>
      </g>
      <path d="M35.5 35.5l10.5 10.5" stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="27" cy="27" r="12.5" fill="#FFFFFF"/>
      <circle cx="27" cy="27" r="7.5" fill="#93C5FD"/>
      <rect x="22" y="25.5" width="10" height="3" rx="1.5" fill="#FFFFFF"/>
    `),
    magnifier2: (size = 24) => squircleIcon(size, "#9B6BFF", "#6D28D9", "#DFD3FF", `
      <g fill="#5B21B6" opacity="0.28" transform="translate(1.5,2.5)">
        <circle cx="27" cy="27" r="12.5"/>
        <path d="M35.5 35.5l11 11" stroke="#5B21B6" stroke-width="6.5" stroke-linecap="round"/>
      </g>
      <path d="M35.5 35.5l10.5 10.5" stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="27" cy="27" r="12.5" fill="#FFFFFF"/>
      <circle cx="27" cy="27" r="7.5" fill="#C4B5FD"/>
      <path d="M27 21.5l1.4 3.5 3.6 1.5-3.6 1.5L27 31.5l-1.4-3.5L22 26.5l3.6-1.5z" fill="#FFFFFF"/>
    `),
    hourglass: (size = 24) => squircleIcon(size, "#14B8A6", "#0F766E", "#A7F3D0", `
      <g fill="#115E59" opacity="0.26" transform="translate(1.5,2.5)">
        <rect x="19" y="13" width="26" height="4.5" rx="2"/>
        <rect x="19" y="45" width="26" height="4.5" rx="2"/>
        <path d="M22 17.5c0 8.5 8 10 8 13.8s-8 5.2-8 13.7h20c0-8.5-8-10-8-13.7s8-5.3 8-13.8H22z"/>
      </g>
      <path d="M22 17.5c0 8.5 8 10 8 13.8s-8 5.2-8 13.7h20c0-8.5-8-10-8-13.7s8-5.3 8-13.8H22z" fill="#FFFFFF"/>
      <path d="M25 39.5c2-2.2 4.5-3.5 7-3.5s5 1.3 7 3.5H25z" fill="#5EEAD4"/>
      <rect x="19" y="13" width="26" height="4.5" rx="2.2" fill="#FFFFFF"/>
      <rect x="19" y="45" width="26" height="4.5" rx="2.2" fill="#FFFFFF"/>
    `),
    hourglass2: (size = 24) => squircleIcon(size, "#3B82F6", "#1D4ED8", "#BAE6FD", `
      <g fill="#1E3A8A" opacity="0.28" transform="translate(1.5,2.5)">
        <rect x="18" y="12.5" width="28" height="4.8" rx="2.2"/>
        <rect x="18" y="45.5" width="28" height="4.8" rx="2.2"/>
        <path d="M21 17.3c0 8.7 8.5 10.2 8.5 14s-8.5 5.3-8.5 14.2h22c0-8.9-8.5-10.4-8.5-14.2s8.5-5.3 8.5-14H21z"/>
      </g>
      <path d="M21 17.3c0 8.7 8.5 10.2 8.5 14s-8.5 5.3-8.5 14.2h22c0-8.9-8.5-10.4-8.5-14.2s8.5-5.3 8.5-14H21z" fill="#DBEAFE" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M24.5 44.5h15c-1-4.2-3.8-6.8-7.5-6.8s-6.5 2.6-7.5 6.8z" fill="#2563EB"/>
      <path d="M26 21.5h12c-.7 3-2.6 4.8-6 4.8s-5.3-1.8-6-4.8z" fill="#93C5FD"/>
      <rect x="18" y="12.5" width="28" height="4.8" rx="2.2" fill="#FFFFFF"/>
      <rect x="18" y="45.5" width="28" height="4.8" rx="2.2" fill="#FFFFFF"/>
      <circle cx="48" cy="18" r="2.4" fill="#93C5FD"/>
    `),
    hourglass3: (size = 24) => squircleIcon(size, "#F59E0B", "#B45309", "#FDE68A", `
      <g fill="#78350F" opacity="0.28" transform="translate(1.5,2.5)">
        <rect x="17.5" y="12" width="29" height="5" rx="2.5"/>
        <rect x="17.5" y="46" width="29" height="5" rx="2.5"/>
        <path d="M20.5 17c0 9 9 10.5 9 14.5s-9 5.5-9 14.5h23c0-9-9-10.5-9-14.5s9-5.5 9-14.5h-23z"/>
      </g>
      <path d="M20.5 17c0 9 9 10.5 9 14.5s-9 5.5-9 14.5h23c0-9-9-10.5-9-14.5s9-5.5 9-14.5h-23z" fill="#FEF3C7" stroke="#FFFFFF" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M23.5 45h17c-1.2-5-4.3-8-8.5-8s-7.3 3-8.5 8z" fill="#D97706"/>
      <path d="M25.5 21h13c-.8 3.5-2.8 5.6-6.5 5.6s-5.7-2.1-6.5-5.6z" fill="#FBBF24"/>
      <rect x="17.5" y="12" width="29" height="5" rx="2.5" fill="#FFFFFF"/>
      <rect x="17.5" y="46" width="29" height="5" rx="2.5" fill="#FFFFFF"/>
      <path d="M47 16l1.3 2.7 2.7 1.3-2.7 1.3L47 24l-1.3-2.7L43 20l2.7-1.3z" fill="#FEF08A"/>
    `),
    lamp: (size = 24) => squircleIcon(size, "#F59E0B", "#B45309", "#FDE68A", `
      <g fill="#92400E" opacity="0.28" transform="translate(1.5,2.5)">
        <path d="M14 34h26l8-8c2-2-.5-4.5-3-3l-5 2.5H19L12 31c-1.5 1.5-.5 3 2 3z"/>
        <path d="M19 34c2.5 7 7 10 11.5 10S39 41 41 34H19z"/>
        <rect x="22" y="45" width="16" height="4" rx="2"/>
      </g>
      <path d="M14 34h26l8-8c2-2-.5-4.5-3-3l-5 2.5H19L12 31c-1.5 1.5-.5 3 2 3z" fill="#FFFFFF"/>
      <path d="M19 34c2.5 7 7 10 11.5 10S39 41 41 34H19z" fill="#FEF3C7"/>
      <rect x="22" y="45" width="16" height="4" rx="2" fill="#FFFFFF"/>
      <path d="M31 12c2.5 3-2 5 0 8.5" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>
      <circle cx="36" cy="14" r="2.2" fill="#FFFFFF"/>
    `),
    hammer: (size = 24) => squircleIcon(size, "#FF7A3D", "#C2410C", "#FED7AA", `
      <g fill="#9A3412" opacity="0.28" transform="translate(1.5,2.5)">
        <rect x="14" y="14" width="24" height="13" rx="4" transform="rotate(-18 26 20.5)"/>
        <path d="M27 25l16 20" stroke="#9A3412" stroke-width="6.5" stroke-linecap="round"/>
      </g>
      <path d="M27 25l16 20" stroke="#FFF7ED" stroke-width="6.5" stroke-linecap="round"/>
      <rect x="14" y="14" width="24" height="13" rx="4.5" transform="rotate(-18 26 20.5)" fill="#FFFFFF"/>
      <path d="M44 13l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#FED7AA"/>
    `),
    eye: (size = 24) => squircleIcon(size, "#F59E0B", "#B45309", "#FDE68A", `
      <path d="M11 31s8-13 21-13 21 13 21 13-8 13-21 13-21-13-21-13z" fill="#92400E" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M11 31s8-13 21-13 21 13 21 13-8 13-21 13-21-13-21-13z" fill="#FFFFFF"/>
      <circle cx="32" cy="31" r="7.5" fill="#F59E0B"/>
      <circle cx="32" cy="31" r="3.5" fill="#FFFFFF"/>
    `),
    cloak: (size = 24) => squircleIcon(size, "#8B5CF6", "#5B21B6", "#DDD6FE", `
      <path d="M32 12L17 22l-3.5 24h37L47 22 32 12z" fill="#4C1D95" opacity="0.28" transform="translate(1.5,2.5)"/>
      <path d="M32 12L17 22l-3.5 24h37L47 22 32 12z" fill="#FFFFFF"/>
      <path d="M25 21l7 8 7-8" stroke="#A78BFA" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="32" cy="32" r="3" fill="#C4B5FD"/>
    `),
    doublePts: (size = 24) => squircleIcon(size, "#22C55E", "#15803D", "#BBF7D0", `
      <rect x="13" y="17" width="38" height="28" rx="7" fill="#15803D" opacity="0.26" transform="translate(1.5,2.5)"/>
      <rect x="13" y="17" width="38" height="28" rx="7" fill="#FFFFFF"/>
      <text x="32" y="36" text-anchor="middle" font-size="18" font-weight="900" fill="#16A34A" font-family="system-ui, sans-serif">x2</text>
    `),
    decor: (size = 24) => squircleIcon(size, "#EC4899", "#BE185D", "#FBCFE8", `
      <rect x="14" y="14" width="36" height="34" rx="8" fill="#9D174D" opacity="0.26" transform="translate(1.5,2.5)"/>
      <rect x="14" y="14" width="36" height="34" rx="8" fill="#FFFFFF"/>
      <circle cx="24" cy="24" r="3.8" fill="#F472B6"/>
      <path d="M18 41l9-9 6 6 5-4.5 8 7.5H18z" fill="#F9A8D4"/>
    `),
    studyBg: (size = 24) => squircleIcon(size, "#4B8BFF", "#2563EB", "#BFDBFE", `
      <rect x="13" y="15" width="38" height="32" rx="7" fill="#1E40AF" opacity="0.26" transform="translate(1.5,2.5)"/>
      <rect x="13" y="15" width="38" height="32" rx="7" fill="#FFFFFF"/>
      <path d="M17 41l9-10 6.5 6.5L40 28l7 13H17z" fill="#93C5FD"/>
    `),
    mythicBg: (size = 24) => squircleIcon(size, "#FE5C4D", "#C82315", "#FFB3B0", `
      <rect x="13" y="15" width="38" height="32" rx="7" fill="#991B1B" opacity="0.28" transform="translate(1.5,2.5)"/>
      <rect x="13" y="15" width="38" height="32" rx="7" fill="#FFFFFF"/>
      <path d="M17 41l9-10 6.5 6.5L40 28l7 13H17z" fill="#FFB3B0"/>
      <circle cx="41.5" cy="22.5" r="3" fill="#FE5C4D"/>
    `),
    mythicCover: (size = 24) => squircleIcon(size, "#FE5C4D", "#C82315", "#FFB3B0", `
      <rect x="13" y="16" width="38" height="30" rx="7" fill="#991B1B" opacity="0.28" transform="translate(1.5,2.5)"/>
      <rect x="13" y="16" width="38" height="30" rx="7" fill="#FFFFFF"/>
      <path d="M18 40l8-9.5 6 6 7-8.5 7 12H18z" fill="#FFB3B0"/>
      <path d="M32 9l2 4.2 4.5.7-3.2 3.2.8 4.5-4.1-2.1-4.1 2.1.8-4.5-3.2-3.2 4.5-.7z" fill="#FFFFFF"/>
    `),
    waterOrbSprite: (size = 20) => `<img src="/public/assets/items/ngoc-luu-thuy.webp?v=5" alt="Ngọc lưu thuỷ" width="${size}" height="${size}" style="width:${size}px;height:${size}px;object-fit:contain;display:inline-block;vertical-align:middle;filter:drop-shadow(0 0 4px rgba(102,212,193,0.38));" />`,
    waterOrb: (size = 24) => SVG_ICONS.waterOrbSprite(size),
    pixelMushroomSprite: (size = 20) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="5" y="1" width="6" height="1" fill="#450A0A"/>
      <rect x="3" y="2" width="2" height="1" fill="#450A0A"/><rect x="11" y="2" width="2" height="1" fill="#450A0A"/>
      <rect x="2" y="3" width="1" height="2" fill="#450A0A"/><rect x="13" y="3" width="1" height="2" fill="#450A0A"/>
      <rect x="1" y="5" width="1" height="4" fill="#450A0A"/><rect x="14" y="5" width="1" height="4" fill="#450A0A"/>
      <rect x="5" y="2" width="6" height="1" fill="#EF4444"/>
      <rect x="3" y="3" width="10" height="2" fill="#EF4444"/>
      <rect x="2" y="5" width="12" height="4" fill="#DC2626"/>
      <rect x="5" y="2" width="2" height="2" fill="#FFFFFF"/>
      <rect x="10" y="3" width="2" height="2" fill="#FFFFFF"/>
      <rect x="3" y="6" width="2" height="2" fill="#FFFFFF"/>
      <rect x="7" y="5" width="2" height="2" fill="#FFFFFF"/>
      <rect x="11" y="6" width="2" height="2" fill="#FFFFFF"/>
      <rect x="2" y="9" width="12" height="1" fill="#450A0A"/>
      <rect x="3" y="10" width="1" height="4" fill="#450A0A"/><rect x="12" y="10" width="1" height="4" fill="#450A0A"/>
      <rect x="4" y="14" width="8" height="1" fill="#450A0A"/>
      <rect x="4" y="10" width="8" height="4" fill="#FEF3C7"/>
      <rect x="6" y="11" width="1" height="2" fill="#1F2937"/>
      <rect x="9" y="11" width="1" height="2" fill="#1F2937"/>
      <rect x="4" y="13" width="8" height="1" fill="#FDE68A"/>
    </svg>`,
    pixelMushroom: (size = 24) => squircleIcon(size, "#FE5C4D", "#C82315", "#FFB3B0", `
      <g transform="translate(14,12) scale(2.25)" shape-rendering="crispEdges">
        <rect x="5" y="1" width="6" height="1" fill="#450A0A"/>
        <rect x="3" y="2" width="2" height="1" fill="#450A0A"/><rect x="11" y="2" width="2" height="1" fill="#450A0A"/>
        <rect x="2" y="3" width="1" height="2" fill="#450A0A"/><rect x="13" y="3" width="1" height="2" fill="#450A0A"/>
        <rect x="1" y="5" width="1" height="4" fill="#450A0A"/><rect x="14" y="5" width="1" height="4" fill="#450A0A"/>
        <rect x="5" y="2" width="6" height="1" fill="#EF4444"/>
        <rect x="3" y="3" width="10" height="2" fill="#EF4444"/>
        <rect x="2" y="5" width="12" height="4" fill="#DC2626"/>
        <rect x="5" y="2" width="2" height="2" fill="#FFFFFF"/>
        <rect x="10" y="3" width="2" height="2" fill="#FFFFFF"/>
        <rect x="3" y="6" width="2" height="2" fill="#FFFFFF"/>
        <rect x="7" y="5" width="2" height="2" fill="#FFFFFF"/>
        <rect x="11" y="6" width="2" height="2" fill="#FFFFFF"/>
        <rect x="2" y="9" width="12" height="1" fill="#450A0A"/>
        <rect x="3" y="10" width="1" height="4" fill="#450A0A"/><rect x="12" y="10" width="1" height="4" fill="#450A0A"/>
        <rect x="4" y="14" width="8" height="1" fill="#450A0A"/>
        <rect x="4" y="10" width="8" height="4" fill="#FEF3C7"/>
        <rect x="6" y="11" width="1" height="2" fill="#1F2937"/>
        <rect x="9" y="11" width="1" height="2" fill="#1F2937"/>
        <rect x="4" y="13" width="8" height="1" fill="#FDE68A"/>
      </g>
    `),
    mythicFrame: (size = 24) => squircleIcon(size, "#FE5C4D", "#C82315", "#FFB3B0", `
      <rect x="14" y="14" width="36" height="36" rx="9" fill="#991B1B" opacity="0.28" transform="translate(1.5,2.5)"/>
      <rect x="14" y="14" width="36" height="36" rx="9" fill="#FFFFFF"/>
      <path d="M21 25l5.5 6L32 22l5.5 9L43 25l-2.5 14h-17L21 25z" fill="#FE5C4D"/>
      <circle cx="32" cy="22" r="2.2" fill="#FFB3B0"/>
    `),
    taskLogin: (size = 18) => squircleIcon(size, "#4B8BFF", "#1D4ED8", "#BFDBFE", `
      <rect x="14" y="14" width="36" height="36" rx="9" fill="#FFFFFF"/>
      <path d="M24 32h16M33 25l7 7-7 7" stroke="#3B82F6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    `),
    taskPost: (size = 18) => squircleIcon(size, "#FFB020", "#C76B00", "#FDE68A", `
      <rect x="14" y="14" width="36" height="36" rx="9" fill="#FFFFFF"/>
      <path d="M23 36l13-13 5 5-13 13H23v-5z" fill="#F59E0B"/>
    `),
    taskStudy: (size = 18) => squircleIcon(size, "#9B6BFF", "#6D28D9", "#DDD6FE", `
      <circle cx="32" cy="32" r="17" fill="#FFFFFF"/>
      <path d="M32 22v10l6.5 4" stroke="#8B5CF6" stroke-width="4" stroke-linecap="round"/>
    `),
    taskArena: (size = 18) => squircleIcon(size, "#F43F5E", "#BE123C", "#FECDD3", `
      <path d="M21 44l22-22 3 3-22 22zM43 44L21 22l3-3 22 22z" fill="#9F1239" opacity="0.28" transform="translate(1.2,2.2)"/>
      <path d="M20 43l21-21 3 3-21 21z" fill="#FFFFFF"/>
      <path d="M44 43L23 22l-3 3 21 21z" fill="#FFFFFF"/>
      <path d="M16 40l8 8-3 3-8-8zM48 40l-8 8 3 3 8-8z" fill="#FFE4E6"/>
      <circle cx="32" cy="17" r="4" fill="#FDE047"/>
    `)
  };

  function rewardText(value) {
    return window.rsJourney ? window.rsJourney.withIcons(value) : escapeHtml(value);
  }

  function getItemIconSVG(itemKey, size = 26, level = 1) {
    const voucher = /^voucher_(20|50|100|500)$/.exec(itemKey);
    if (voucher) return `<img class="rp-voucher" src="/public/assets/items/voucher-${voucher[1]}.svg?v=7" width="${size}" height="${size}" alt="Phiếu giảm giá ${voucher[1]} RP" draggable="false">`;
    if(window.rsJourney && itemKey?.startsWith("shield_"))return window.rsJourney.icon(itemKey,size);
    if (window.rsJourney && /^(pts_|double_rp_|double_xp_)/.test(itemKey)) {
      const kind = itemKey.startsWith("double_xp_") ? "xp" : "rp";
      return window.rsJourney.icon(itemKey.startsWith("double_") ? "double_"+kind : kind, size);
    }
    if (!itemKey) return SVG_ICONS.points(size);
    if (itemKey.startsWith("pts_") || itemKey.startsWith("points")) return SVG_ICONS.points(size);
    if (itemKey === "shield_radiant") return SVG_ICONS.shieldRadiant(size);
    if (itemKey === "shield_milestone") return SVG_ICONS.shieldMilestone(size);
    if (itemKey === "shield_sparkle") return SVG_ICONS.shieldSparkle(size);
    if (itemKey.startsWith("shield")) return SVG_ICONS.shield(size);
    if (itemKey === "arena_loupe_1" || itemKey === "arena_magnifier_1") return SVG_ICONS.magnifier1(size);
    if (itemKey === "arena_loupe_2" || itemKey === "arena_magnifier_2") return SVG_ICONS.magnifier2(size);
    if (itemKey.startsWith("arena_hourglass")) {
      const lv = Number(level) || (itemKey.endsWith("_3") ? 3 : (itemKey.endsWith("_2") ? 2 : 1));
      if (lv >= 3) return SVG_ICONS.hourglass3(size);
      if (lv === 2) return SVG_ICONS.hourglass2(size);
      return SVG_ICONS.hourglass(size);
    }
    if (itemKey === "arena_lamp") return SVG_ICONS.lamp(size);
    if (itemKey === "arena_hammer") return SVG_ICONS.hammer(size);
    if (itemKey.startsWith("arena_eye")) return SVG_ICONS.eye(size);
    if (itemKey.startsWith("arena_cloak")) return SVG_ICONS.cloak(size);
    if (itemKey.startsWith("double_pts")) return SVG_ICONS.doublePts(size);
    if (itemKey === "ngoc_luu_thuy") return SVG_ICONS.waterOrb(size);
    if (itemKey === "mythic_mushroom") return SVG_ICONS.pixelMushroom(size);
    if (itemKey === "blind_ticket" || itemKey === "blind_ticket_virtual") {
      return `<img src="/public/assets/bookshelf/companions/normal.png" alt="" style="width:${size}px;height:${size}px;object-fit:contain;display:inline-block;vertical-align:middle;" />`;
    }
    if (itemKey === "limited_ticket") {
      return `<img src="/public/assets/bookshelf/companions/limited.png" alt="" style="width:${size}px;height:${size}px;object-fit:contain;display:inline-block;vertical-align:middle;" />`;
    }
    if (itemKey === "shelf_plant") {
      return `<img src="/public/assets/bookshelf/studio/potted_succulent.webp" alt="" style="width:${size}px;height:${size}px;object-fit:contain;display:inline-block;vertical-align:middle;" />`;
    }
    if (itemKey === "shelf_bookmark") {
      return `<img src="/public/assets/bookshelf/bookmarks/bm-botanical.png" alt="" style="width:${size}px;height:${size}px;object-fit:contain;display:inline-block;vertical-align:middle;" />`;
    }
    if (itemKey === "mythic_study_bg") return SVG_ICONS.mythicBg(size);
    if (itemKey === "mythic_cover") return SVG_ICONS.mythicCover(size);
    if (itemKey === "mythic_frame") return SVG_ICONS.mythicFrame(size);
    if (itemKey.startsWith("study_bg")) return SVG_ICONS.studyBg(size);
    if (itemKey.startsWith("trial_decor") || itemKey.startsWith("decor")) return SVG_ICONS.decor(size);
    return SVG_ICONS.sparkle(size);
  }

  window.hbGetKeyIconSVG = (size = 18) => SVG_ICONS.key(size);
  window.hbKeyIcon = size => SVG_ICONS.key(size);
  window.hbGetShieldIconSVG = (itemKey, size = 24) => getItemIconSVG(itemKey || "shield_normal", size);
  window.hbGetItemIconSVG = (itemKey, size = 24, level = 1) => getItemIconSVG(itemKey, size, level);

  function getTaskIconSVG(taskKey) {
    if (taskKey === "login" || taskKey === "active_60m") return SVG_ICONS.taskLogin(16);
    if (taskKey === "light_streak" || taskKey === "streak") return SVG_ICONS.flame(16);
    if (taskKey === "study_25m") return SVG_ICONS.taskStudy(16);
    if (taskKey === "create_post" || taskKey === "reply_post") return SVG_ICONS.taskPost(16);
    if (taskKey === "arena_play") return SVG_ICONS.taskArena(16);
    return SVG_ICONS.book(16);
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDurationRemaining(expiresAt) {
    if (!expiresAt) return "";
    const diff = new Date(expiresAt).getTime() - Date.now();
    if (!Number.isFinite(diff) || diff <= 0) return "Hết hạn";
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (days >= 1) return `Còn ${days}n ${hours}g`;
    if (hours >= 1) return `Còn ${hours}g ${mins}p`;
    return `Còn ${Math.max(1, mins)}p`;
  }

  function rarityLabel(rarity) {
    if (rarity === "mythic") return "Cực phẩm";
    if (rarity === "legendary") return "Cao cấp";
    if (rarity === "epic") return "Hiếm";
    if (rarity === "rare") return "Đặc biệt";
    return "Thông thường";
  }

  function rarityOrder() {
    return ["mythic", "legendary", "epic", "rare", "common"];
  }

  function buildInventoryCountsMap(inv) {
    const map = new Map();
    (Array.isArray(inv) ? inv : []).forEach((it) => {
      if (!it || !it.itemKey) return;
      const prev = map.get(it.itemKey) || { qty: 0, name: it.name || it.itemKey, rarity: it.rarity || "common" };
      prev.qty += Number(it.quantity || 0);
      map.set(it.itemKey, prev);
    });
    return map;
  }

  async function loadHandbookState(quiet = false) {
    if (hbState.loading && quiet) return hbState.data;
    hbState.loading = true;
    try {
      const res = await window.requestAPI("/api/handbook/state");
      if (res) {
        const curUserId = window.session?.id || null;
        if(window.rsJourney && curUserId && res.progression && Number(curUserId)!==res.progression.uid)return;
        const nextSnapshot = {
          userId: curUserId,
          xp:res.progression?.xp || 0, rp:res.progression?.rp || 0,
          energy: Number(res.totalEnergy || 0),
          keys: Number(res.keysCount || 0),
          points: (res.tasks || []).reduce((sum, task) => sum + Number(task.pointsEarned || 0), 0),
          specialQuestDoneKey: res.specialQuest?.completed ? String(res.specialQuest.cycle_key || "") : "",
          specialEventDone: Boolean(res.specialEvent?.completed),
          items: buildInventoryCountsMap(res.inventory)
        };
        const prev = hbState.rewardSnapshot;
        if (prev && res.authenticated && prev.userId === curUserId && !hbState.suppressNextRewardNotice) {
          const itemDeltas = [];
          nextSnapshot.items.forEach((info, itemKey) => {
            const prevQty = prev.items?.get(itemKey)?.qty || 0;
            const diff = info.qty - prevQty;
            if (diff > 0) {
              itemDeltas.push({ itemKey, name: info.name, rarity: info.rarity, qty: diff });
            }
          });
          let extraPoints = 0;
          let questTitle = "";
          if (nextSnapshot.specialQuestDoneKey && nextSnapshot.specialQuestDoneKey !== prev.specialQuestDoneKey) {
            questTitle = "Hoàn thành Nhiệm vụ đặc biệt!";
            if (res.specialQuest?.reward?.type === "points") {
              extraPoints += Number(res.specialQuest.reward.amount || 0);
            }
          }
          if (!prev.specialEventDone && nextSnapshot.specialEventDone) {
            questTitle = questTitle || "Hoàn thành Nhiệm vụ sự kiện!";
          }
          const delta = {
            xp:Math.max(0,nextSnapshot.xp-prev.xp), rp:Math.max(0,nextSnapshot.rp-prev.rp),
            energy: Math.max(0, nextSnapshot.energy - prev.energy),
            keys: Math.max(0, nextSnapshot.keys - prev.keys),
            points: Math.max(0, nextSnapshot.points - prev.points) + extraPoints,
            items: itemDeltas,
            questTitle
          };
          showRewardNotice(delta);
        }
        hbState.suppressNextRewardNotice = false;
        hbState.rewardSnapshot = res.authenticated ? nextSnapshot : null;
        hbState.data = res;
        showMemberGift(res.membership);
        syncRestoreReminder(res, curUserId);
        window.hbSyncActivity?.();
        window.rsJourney?.update(res);
        window.handbookUnlockedStudyBackgrounds = res.unlockedStudyBackgrounds || [];
        window.handbookStudyWallpaperCatalog = res.studyBackgroundsCatalog || [];
        if(window.rsJourney && (!res.authenticated || res.locked)){
          document.getElementById("hbFloatingTracker")?.remove();
          hbState.visibleSecondsAcc=0;
          if (!res.authenticated) renderGuestHandbookBento();
          return res;
        }
        renderFloatingHandbook(res);
        renderHandbookPage(res);
        if (typeof window.renderWallpaperPresets === "function") {
          window.renderWallpaperPresets();
        }
      }
      return res;
    } catch (e) {
      if (!quiet) console.warn("[Handbook] Lỗi tải dữ liệu:", e);
      return null;
    } finally {
      hbState.loading = false;
    }
  }
  window.loadHandbookState = loadHandbookState;

  window.hbRerollSpecialQuestForTest = async function () {
    if (window.session?.role !== "admin") return;
    const ok = window.confirm("Đổi nhiệm vụ sẽ tạo nhiệm vụ mới cho TẤT CẢ người dùng và xóa tiến độ của chu kỳ hiện tại. Phần thưởng đã nhận trước đó không bị thu hồi. Bạn muốn tiếp tục?");
    if (!ok) return;
    try {
      const res = await window.requestAPI("/api/admin/handbook/special-quest/reroll", { method: "POST", body: JSON.stringify({}) });
      if (!res?.success) throw new Error(res?.error || "Không thể đổi nhiệm vụ.");
      window.toast?.(`Đã đổi nhiệm vụ kiểm thử: ${res.quest?.label || "nhiệm vụ mới"}`);
      await loadHandbookState(true);
    } catch (error) {
      window.toast?.(error.message || "Không thể đổi nhiệm vụ kiểm thử.");
    }
  };

  function renderFloatingHandbook(data) {
    let panel = document.getElementById("hbFloatingTracker");
    if (!panel) {
      panel = document.createElement("aside");
      panel.id = "hbFloatingTracker";
      panel.className = "hb-floating-tracker";
      document.body.appendChild(panel);
      try { panel.classList.toggle("is-open", localStorage.getItem("hbTrackerOpen") === "1"); } catch (_) { }
      try {
        const saved = JSON.parse(localStorage.getItem("hbTrackerPosition") || "null");
        if (saved && (saved.side === "left" || saved.side === "right")) {
          panel.dataset.side = saved.side;
          panel.style.setProperty("--hb-tracker-y", `${Math.max(8, Math.min(92, Number(saved.y) || 50))}%`);
        }
      } catch (_) { }
    }
    if (isGuestHandbookState(data)) { panel.hidden = true; return; }
    panel.hidden = false;
    const prevScrollEl = panel.querySelector(".hb-tracker-panel");
    const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
    const tasks = Array.isArray(data.tasks) ? data.tasks : [];
    const doneCount = tasks.filter((task) => task.isFullyDone).length;
    const energyTarget = Number(data.energyTarget || 100);
    const totalEnergy = Number(data.totalEnergy || 0);
    const pct = Math.min(100, Math.round((totalEnergy / Math.max(1, energyTarget)) * 100));
    const taskRows = tasks.map((task) => {
      const done = Boolean(task.isFullyDone);
      const prog = task.key !== "active_60m" && task.progressText ? `<span class="hb-tracker-task-prog">${escapeHtml(task.progressText)}</span>` : "";
      return `<div class="hb-tracker-task ${done ? "is-complete" : ""}"><span>${getTaskIconSVG(task.key)}</span><span class="hb-tracker-task-label">${escapeHtml(task.label)}</span>${prog}<span class="hb-task-status" aria-label="${done ? "Đã hoàn thành" : "Chưa hoàn thành"}">${done ? SVG_ICONS.check(11) : ""}</span></div>`;
    }).join("");
    const sq = data.specialQuest;
    const se = data.specialEvent;
    const miniSpecialHtml = (sq || se) ? `
      <div class="hb-tracker-mini-quests">
        ${sq ? `<div class="hb-tracker-mini-quest ${sq.completed ? "is-complete" : ""}">
          <span>${SVG_ICONS.sparkle(16)}</span>
          <span class="hb-tracker-mini-qlabel" title="${escapeHtml(sq.label)}">${escapeHtml(sq.label)}</span>
          ${sq.completed ? `<span class="hb-task-status">${SVG_ICONS.check(11)}</span>` : `<b>${Number(sq.progress || 0)}/${Number(sq.target || 0)}</b>`}
        </div>` : ""}
        ${se ? `<div class="hb-tracker-mini-quest is-event ${se.completed ? "is-complete" : ""}">
          <span>${SVG_ICONS.christmasTree(16)}</span>
          <span class="hb-tracker-mini-qlabel" title="${escapeHtml(se.label)}">${escapeHtml(se.label)}</span>
          ${se.completed ? `<span class="hb-task-status">${SVG_ICONS.check(11)}</span>` : `<b>Mở</b>`}
        </div>` : ""}
      </div>
    ` : "";
    const opensInwardArrow = panel.dataset.side === "left" ? "›" : "‹";
    const closeArrow = panel.dataset.side === "left" ? "‹" : "›";
    panel.innerHTML = `<button type="button" class="hb-tracker-handle" title="Sổ tay năng động" aria-label="Mở bảng theo dõi Sổ tay">${SVG_ICONS.energy(25)}<span class="hb-tracker-arrow">${opensInwardArrow}</span></button><div class="hb-tracker-panel"><div class="hb-tracker-head"><span>${SVG_ICONS.energy(22)}<b>Sổ tay năng động</b></span><button type="button" class="hb-tracker-close" title="Đóng bảng" aria-label="Đóng bảng">${closeArrow}</button></div><div class="hb-tracker-content">
      <nav class="hb-mobile-tools" aria-label="Lối tắt khám phá">
        <button type="button" data-tool="partners"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 5a3.5 3.5 0 0 1 0 7m2 2q4 1 4 6"/></svg>Cộng sự</button>
        <button type="button" data-tool="brain"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>Luyện não</button>
        <button type="button" data-tool="shop"><svg viewBox="0 0 24 24"><path d="M4 11v10h16V11M2 9l3-6h14l3 6a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 9ZM10 21v-6h4v6"/></svg>Cửa hàng</button>
        <button type="button" data-tool="bag">${SVG_ICONS.bag(21)}Kho vật phẩm</button>
      </nav>
      <div class="hb-tracker-stats"><span>${SVG_ICONS.energy(17)} ${totalEnergy}/${energyTarget}</span><span>${SVG_ICONS.key(17)} ${data.keysCount || 0}</span></div><div class="hb-tracker-bar"><i style="width:${pct}%"></i></div><div class="hb-tracker-count">${doneCount}/${tasks.length} nhiệm vụ hàng ngày hoàn tất</div>${miniSpecialHtml}<div class="hb-tracker-tasks">${taskRows}</div><button type="button" class="hb-tracker-open-btn" onclick="document.getElementById('hbFloatingTracker')?.classList.remove('is-open');if(typeof go==='function')go('handbook');">Mở Sổ tay khám phá →</button></div></div>`;
    panel.querySelector(".hb-mobile-tools").onclick = event => {
      const tool = event.target.closest("button")?.dataset.tool;
      if (!tool) return;
      panel.querySelector(".hb-tracker-close").click();
      if (tool === "partners") window.focusInlinePartnersPanel("partners");
      if (tool === "brain") window.rsBrainOpenModal?.();
      if (tool === "shop") window.hbOpenShopModal();
      if (tool === "bag") window.hbOpenBackpackModal();
    };
    const newScrollEl = panel.querySelector(".hb-tracker-panel");
    if (newScrollEl && prevScrollTop > 0) newScrollEl.scrollTop = prevScrollTop;
    const syncSideArrows = () => {
      const onLeft = panel.dataset.side === "left";
      const handleArrow = panel.querySelector(".hb-tracker-arrow");
      const closeArrowEl = panel.querySelector(".hb-tracker-close");
      if (handleArrow) handleArrow.textContent = onLeft ? "›" : "‹";
      if (closeArrowEl) closeArrowEl.textContent = onLeft ? "‹" : "›";
    };
    panel.querySelector(".hb-tracker-handle").onclick = () => {
      if (panel.dataset.justDragged === "1") { panel.dataset.justDragged = "0"; return; }
      panel.classList.add("is-open");
      try { localStorage.setItem("hbTrackerOpen", "1"); } catch (_) { }
    };
    panel.querySelector(".hb-tracker-close").onclick = () => {
      panel.classList.remove("is-open");
      try { localStorage.setItem("hbTrackerOpen", "0"); } catch (_) { }
    };
    const handle = panel.querySelector(".hb-tracker-handle");
    if (!handle.dataset.dragBound) {
      handle.dataset.dragBound = "1";
      let drag = null;
      handle.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener("pointermove", (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        if (Math.abs(event.clientX - drag.startX) + Math.abs(event.clientY - drag.startY) > 8) drag.moved = true;
        if (!drag.moved) return;
        const margin = 24;
        const y = Math.max(margin, Math.min(window.innerHeight - margin, event.clientY));
        const side = event.clientX < window.innerWidth / 2 ? "left" : "right";
        panel.dataset.side = side;
        syncSideArrows();
        panel.style.setProperty("--hb-tracker-y", `${(y / window.innerHeight) * 100}%`);
        panel.dataset.justDragged = "1";
      });
      const finishDrag = (event) => {
        if (!drag || drag.id !== event.pointerId) return;
        if (drag.moved) {
          const rect = handle.getBoundingClientRect();
          const side = event.clientX < window.innerWidth / 2 ? "left" : "right";
          const y = Math.max(24, Math.min(window.innerHeight - 24, rect.top + rect.height / 2));
          panel.dataset.side = side;
          syncSideArrows();
          panel.style.setProperty("--hb-tracker-y", `${(y / window.innerHeight) * 100}%`);
          try { localStorage.setItem("hbTrackerPosition", JSON.stringify({ side, y: (y / window.innerHeight) * 100 })); } catch (_) { }
        }
        drag = null;
      };
      handle.addEventListener("pointerup", finishDrag);
      handle.addEventListener("pointercancel", finishDrag);
    }
  }

  function showRewardNotice(delta) {
    const items = Array.isArray(delta.items) ? delta.items : [];
    if (!delta.xp && !delta.rp && !delta.energy && !delta.keys && !delta.points && items.length === 0) return;
    let notice = document.getElementById("hbRewardNotice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "hbRewardNotice";
      notice.className = "hb-reward-notice";
      notice.setAttribute("role", "status");
      document.body.appendChild(notice);
    }
    const parts = [];
    for (const kind of ["xp","rp"]) {
      if (delta[kind]) parts.push(`<div class="hb-reward-card-row">${window.rsJourney.icon(kind,27)}<b>+${delta[kind]}</b></div>`);
    }
    if (delta.keys) {
      parts.push(`<div class="hb-reward-card-row"><span class="hb-reward-icon-wrap">${SVG_ICONS.key(30)}</span><div class="hb-reward-card-meta"><b>+${delta.keys}</b><small>Dùng để mở Rương may mắn</small></div></div>`);
    }
    if (delta.points) {
      parts.push(`<div class="hb-reward-card-row"><span class="hb-reward-icon-wrap">${window.rsJourney?.icon("ap",30) || SVG_ICONS.points(30)}</span><div class="hb-reward-card-meta"><b>+${delta.points} ${window.rsJourney ? "" : "Điểm hoạt động"}</b><small>Cộng vào bảng xếp hạng tuần</small></div></div>`);
    }
    if (delta.energy) {
      parts.push(`<div class="hb-reward-card-row"><span class="hb-reward-icon-wrap">${SVG_ICONS.energy(30)}</span><div class="hb-reward-card-meta"><b>+${delta.energy} Năng lượng</b><small>Tích lũy năng lượng Sổ tay</small></div></div>`);
    }
    items.forEach((it) => {
      const rar = it.rarity || "common";
      parts.push(`<div class="hb-reward-card-row hb-reward-item-row rarity-${escapeHtml(rar)}"><span class="hb-reward-icon-wrap">${getItemIconSVG(it.itemKey, 30, it.level || 1)}</span><div class="hb-reward-card-meta"><b>+${it.qty} ${escapeHtml(it.name)}</b><small>${escapeHtml(rarityLabel(rar))}</small></div></div>`);
    });
    const heading = delta.questTitle || "Chúc mừng! Bạn đã nhận được";
    const closeSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
    notice.innerHTML = `
      <div class="hb-reward-aura" aria-hidden="true"></div>
      <button type="button" class="hb-reward-close" aria-label="Đóng thông báo">${closeSvg}</button>
      <div class="hb-reward-head">
        <span class="hb-reward-badge">${SVG_ICONS.sparkle(14)} PHẦN THƯỞNG</span>
        <strong>${escapeHtml(heading)}</strong>
      </div>
      <div class="hb-reward-list">${parts.join("")}</div>
      <div class="hb-reward-timer-bar" aria-hidden="true"><i></i></div>
    `;
    notice.querySelector(".hb-reward-close").onclick = () => notice.classList.remove("is-visible");
    notice.classList.remove("is-visible");
    void notice.offsetWidth;
    requestAnimationFrame(() => notice.classList.add("is-visible"));
    clearTimeout(hbState.rewardNoticeTimer);
    hbState.rewardNoticeTimer = setTimeout(() => notice.classList.remove("is-visible"), 5200);
  }

  function getVNTodayKey() {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function hbPlayEntranceAnimations(forceCheck = true) {
    const todayKey = getVNTodayKey();
    let alreadyPlayedToday = false;
    try {
      alreadyPlayedToday = localStorage.getItem("hb_intro_anim_date") === todayKey;
    } catch (_) { }

    const shell = document.querySelector(".handbook-bento-shell");
    const bars = document.querySelectorAll(".hb-energy-bar-fill[data-target-width]");

    if (!alreadyPlayedToday && forceCheck) {
      try { localStorage.setItem("hb_intro_anim_date", todayKey); } catch (_) { }
      if (shell) {
        shell.classList.remove("is-animating");
        void shell.offsetWidth;
        shell.classList.add("is-animating");
      }
      bars.forEach((bar) => { bar.style.width = "0%"; });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        bars.forEach((bar) => {
          bar.style.width = bar.getAttribute("data-target-width") || "0%";
        });
      }));
    } else {
      if (shell) shell.classList.remove("is-animating");
      bars.forEach((bar) => {
        bar.style.width = bar.getAttribute("data-target-width") || "0%";
      });
    }
  }
  window.hbPlayEntranceAnimations = hbPlayEntranceAnimations;

  function isGuestHandbookState(data) {
    if (data && data.authenticated === true) return false;
    return !window.session || !data || data.authenticated === false;
  }

  function renderGuestHandbookBento() {
    const shell = document.querySelector("#handbook .handbook-bento-shell");
    if (!shell) return;
    shell.classList.add("is-guest-mode");
    shell.innerHTML = `
      <div class="hb-guest-gate is-full-tab">
        <img class="hb-guest-gate-cat" src="/public/assets/points/mascot-cat.png" alt="Mèo đen đang ngủ" />
        <div class="hb-guest-gate-text">Bạn cần đăng nhập để sử dụng tính năng này</div>
        <button type="button" class="button button-primary button-sm" onclick="if (typeof openAuth === 'function') openAuth(); else if (typeof go === 'function') go('account');">Đăng nhập</button>
      </div>
    `;
  }

  function renderHandbookPage(data) {
    if (!data) return;
    if (isGuestHandbookState(data)) {
      renderGuestHandbookBento();
      return;
    }
    const shell = document.querySelector("#handbook .handbook-bento-shell");
    if (shell?.classList.contains("is-guest-mode")) {
      window.location.reload();
      return;
    }
    renderExchangeBannerCard(data);
    renderCharacterAndEvent(data);
    renderStreakAndCalendar(data);
    renderTasksCard(data);
    renderChestAndInventory(data);
    hbPlayEntranceAnimations(true);
  }

  function calendarStamp(mark) {
    return `<svg class="hb-cal-stamp" width="22" height="18" viewBox="0 0 32 26" fill="none" aria-hidden="true">
      <path d="M3.1 8.5C5.4 3.7 12.1 1.5 18 2.1c6 .5 10.8 3.4 12 8.4m-.3 3.2c-.6 5.6-6.5 9.7-13.6 10.1C9.2 24.2 3.4 21 2.1 16.5c-.6-1.9-.5-3.9.2-5.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="16" cy="13" rx="11.3" ry="8.2" stroke="currentColor" stroke-width=".8" stroke-dasharray="12 1 6 1.5 3 1"/>
      <path d="M7.5 13h1.6m13.8 0h1.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      <g transform="translate(8 4) scale(.67)">${mark}</g>
    </svg>`;
  }

  const streakStamp = calendarStamp(`<path fill="currentColor" d="M13.5 2c.6 4-1.7 5.7-3.1 7.5-1.1 1.4-1.4 2.7-.9 4-1.5-.6-2.4-2-2.4-4-2.3 2-3.1 4.1-3.1 6.2a8 8 0 0 0 16 0C20 10 16.2 6 13.5 2Z"/>`);
  const shieldStamp = calendarStamp(`<path stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>`);
  let restoringStreak = false;

  let lastRestoreReminder = "";
  function syncRestoreReminder(data, uid) {
    const notice = document.getElementById("hbRestoreReminder");
    if (!uid || !data.authenticated || !data.restoreShieldsCost || data.locked) {
      notice?.remove();
      lastRestoreReminder = "";
      return;
    }
    const key = uid + ":" + data.todayKey;
    if (key === lastRestoreReminder) return;
    lastRestoreReminder = key;
    notice?.remove();
    const reminder = document.createElement("aside");
    reminder.id = "hbRestoreReminder";
    reminder.setAttribute("role","status");
    reminder.innerHTML = `${getItemIconSVG("shield_milestone",32)}
      <div>Hãy sử dụng khiên để khôi phục chuỗi.<button type="button">Chọn khiên khôi phục</button></div>
      <button type="button" aria-label="Đóng thông báo">×</button>`;
    reminder.querySelector("div button").onclick = () => {
      if (String(window.session?.id) === String(uid)) restoreCalendarStreak();
      reminder.remove();
    };
    reminder.lastElementChild.onclick = () => reminder.remove();
    document.body.append(reminder);
  }

  function restoreCalendarStreak() {
    if (restoringStreak || document.querySelector(".hb-shield-picker")) return;
    const cost = Number(hbState.data?.restoreShieldsCost);
    if (!cost) return;
    const rows = hbState.data.inventory.filter(item => item.category === "khien")
      .flatMap(item => item.batches || [item]).filter(item => item.quantity > 0)
      .sort((a,b) => (a.remainingSeconds ?? Infinity) - (b.remainingSeconds ?? Infinity));
    const picker = document.createElement("dialog");
    picker.className = "hb-dialog hb-shield-picker";
    picker.setAttribute("aria-labelledby","hbPickerTitle");
    picker.innerHTML = `<form>
      <h3 id="hbPickerTitle">Khôi phục chuỗi</h3>
      <p>Chọn ${cost} khiên cho ${cost} ngày đã bỏ lỡ.</p>
      <div class="hb-shield-options">${rows.map((item,i) => {
        const expiry = item.expiresAt ? "Hết hạn " + new Date(item.expiresAt).toLocaleString("vi-VN",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Ho_Chi_Minh"}) : "Vĩnh viễn";
        return `<label>${getItemIconSVG(item.itemKey,32)}<span><b>${escapeHtml(item.name)} ×${item.quantity}</b><small>${expiry}</small></span>
          <select aria-label="Số ${escapeHtml(item.name)}" data-index="${i}">${Array.from({length:1+Math.min(cost,item.quantity)},(_,n)=>`<option value="${n}">${n}</option>`).join("")}</select></label>`;
      }).join("")}</div>
      <div class="hb-picker-actions"><button type="button" class="button secondary">Hủy</button><button type="submit" class="button" disabled>Xác nhận (0/${cost})</button></div></form>`;
    document.body.appendChild(picker);
    const submit = picker.querySelector('[type="submit"]');
    const selects = [...picker.querySelectorAll("select")];
    const selection = () => selects.flatMap((select,i) => Array(Number(select.value)).fill(rows[i].id));
    picker.onchange = () => {
      const total = selection().length;
      for (const select of selects) for (const option of select.options) option.disabled = total - Number(select.value) + Number(option.value) > cost;
      submit.disabled = total !== cost;
      submit.textContent = `Xác nhận (${total}/${cost})`;
    };
    picker.querySelector('[type="button"]').onclick = () => picker.close();
    picker.onclose = () => picker.remove();
    picker.onsubmit = async event => {
      event.preventDefault();
      const shieldIds = selection();
      if (restoringStreak || shieldIds.length !== cost) return;
      restoringStreak = true;
      submit.disabled = true;
      picker.close();
      try {
        await window.requestAPI("/api/auth/restore-streak",{method:"POST",body:JSON.stringify({shieldIds})});
        window.toast("Đã khôi phục chuỗi thành công!");
        await window.hydrateServer?.(true);
      } catch (error) {
        window.toast(error?.message || "Không thể khôi phục chuỗi.");
      } finally {
        restoringStreak = false;
        await loadHandbookState();
      }
    };
    document.getElementById("hbRestoreReminder")?.remove();
    picker.showModal();
  }

  function renderStreakAndCalendar(data) {
    const el = document.getElementById("hbStreakCalendarBody");
    if (!el) return;

    const cal = data.calendar || { monthLabel: "Tháng này", days: [], year: 2026, month: 1 };
    const firstDate = new Date(cal.year, (cal.month || 1) - 1, 1);
    const firstWeekday = (firstDate.getDay() + 6) % 7;

    const emptyCells = Array.from({ length: firstWeekday }, () => `<div class="hb-cal-cell is-empty"></div>`).join("");
    const dayCells = (cal.days || []).map((d) => {
      const classes = ["hb-cal-cell", `level-${d.level || 0}`];
      if (d.isToday) classes.push("is-today");
      let description = `${d.isToday ? "Hôm nay, ngày" : "Ngày"} ${d.day}: ${d.energy || 0} năng lượng`;
      let stamp = "";
      if (d.streakLit) {
        stamp = streakStamp;
        description += " · Đã thắp chuỗi";
      } else if (d.streakProtected) {
        stamp = shieldStamp;
        description += " · Được khiên bảo vệ";
      }
      if (stamp) classes.push("has-stamp");
      return `<div class="${classes.join(" ")}" title="${description}">
        <span aria-hidden="true">${d.day}</span>
        <span class="sr-only">${description}</span>
        ${stamp}
      </div>`;
    }).join("");

    const streak = Number(data.streak || 0);
    const streakTier = Number(data.streakTier || 0);
    const shields = Number(data.shields || 0);
    const maxShields = Number(data.maxShields || 3);
    const restoreCost = Number(data.restoreShieldsCost || 0);
    const streakTitle = window.getStreakTitle?.(streak, streakTier) || "Chuỗi học tập";
    const flameIconHtml = typeof window.getFlameSVG === "function"
      ? window.getFlameSVG(streakTier, 32)
      : SVG_ICONS.flame(26);

    el.dataset.streakTier = streakTier;
    el.innerHTML = `
      <div class="hb-card-head">
        <div class="hb-card-title">${SVG_ICONS.calendar(18)} <span>Lịch năng động</span></div>
        <span class="hb-card-pill">${escapeHtml(cal.monthLabel)}</span>
      </div>

      <div class="hb-streak-compact-row">
        <div class="hb-streak-left">
          <button type="button" class="hb-streak-flame-btn" onclick="if (window.openStreakJourneyModal) window.openStreakJourneyModal()" title="Bấm để xem Đặc quyền &amp; Hành trình giữ chuỗi" aria-label="Xem đặc quyền chuỗi">
            ${flameIconHtml}
          </button>
          <div>
            <div class="hb-streak-num">${streak} ngày</div>
            <div class="hb-streak-sub">${escapeHtml(streakTitle)}</div>
          </div>
        </div>
        <button type="button" class="hb-shield-pill-btn" onclick="if (window.openStreakShieldModal) window.openStreakShieldModal()" title="Bấm để xem danh sách &amp; chi tiết khiên (${shields}/${maxShields})">
          ${SVG_ICONS.shield(15)}
          <span><span id="streakShieldsCount">${shields}/${maxShields}</span> khiên</span>
        </button>
      </div>

      <div class="hb-calendar-header">
        <span>Mật độ năng lượng</span>
        <div class="hb-calendar-legend" role="img" aria-label="Các mức năng lượng: 0, 1–49, 50–99, 100–149 và từ 150" title="Từ 0 đến 150 năng lượng trở lên">
          <span class="hb-legend-dot" style="background: var(--hb-cal-0)"></span>
          <span class="hb-legend-dot" style="background: var(--hb-cal-1)"></span>
          <span class="hb-legend-dot" style="background: var(--hb-cal-2)"></span>
          <span class="hb-legend-dot" style="background: var(--hb-cal-3)"></span>
          <span class="hb-legend-dot" style="background: var(--hb-cal-4)"></span>
        </div>
      </div>

      <div class="hb-calendar-weekdays">
        <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
      </div>

      <div class="hb-calendar-grid">
        ${emptyCells}${dayCells}
      </div>
      <div class="hb-calendar-key">
        <span>${streakStamp} Đã thắp chuỗi</span>
        <span>${shieldStamp} Được khiên bảo vệ</span>
      </div>
      ${restoreCost ? `<button type="button" class="hb-streak-restore" ${restoringStreak ? "disabled" : ""}>Khôi phục chuỗi (${restoreCost} khiên)</button>` : ""}
    `;
    el.querySelector(".hb-streak-restore")?.addEventListener("click", restoreCalendarStreak);
  }

  function renderTasksCard(data) {
    const el = document.getElementById("hbTasksBody");
    if (!el) return;

    const tasks = Array.isArray(data.tasks) ? data.tasks : (Array.isArray(data.tasksConfig) ? data.tasksConfig : []);
    const filtered = hbState.selectedSpace === "all" || hbState.selectedSpace === "daily" ? tasks : [];

    const energy = Number(data.totalEnergy || 0);
    const pct = Math.min(100, Math.round((energy / 100) * 100));

    const tabsHtml = [
      { id: "all", label: "Tất cả" },
      { id: "daily", label: "Hàng ngày" },
      { id: "special", label: "Đặc biệt" },
      { id: "limited", label: "Giới hạn" }
    ].map((tab) => `
      <button type="button" class="hb-space-tab ${hbState.selectedSpace === tab.id ? "active" : ""}" onclick="hbSetSpaceFilter('${tab.id}')">
        ${tab.label}
      </button>
    `).join("");

    const tasksHtml = filtered.map((t) => {
      const done = Boolean(t.isEnergyDone);
      const ptsLabel = t.points != null
        ? `<span class="hb-metric-inline hb-badge-pt">+${t.points} ${window.rsJourney?.icon("ap",16) || SVG_ICONS.points(13)}</span>`
        : "";
      const ptsCapNote = !window.rsJourney && t.points > 0 && t.maxPointsPerDay > t.points
        ? `<span>(${t.pointsEarned}/${t.maxPointsPerDay})</span>`
        : "";
      const progBadge = t.key !== "active_60m" && t.progressText
        ? `<span class="hb-task-prog-pill ${done ? "is-done" : ""}">${escapeHtml(t.progressText)}</span>`
        : "";
      return `
        <div class="hb-task-item ${done ? "is-done" : ""}" title="${escapeHtml(t.label)}">
          <span class="hb-task-icon-wrap">${getTaskIconSVG(t.key)}</span>
          <div class="hb-task-info">
            <div class="hb-task-heading"><div class="hb-task-name">${escapeHtml(t.label)}</div>${progBadge}</div>
            <div class="hb-task-rewards">
              ${done ? "" : `<span class="hb-metric-inline hb-badge-nl">+${t.energy} ${SVG_ICONS.energy(13)}</span>`}
              ${t.xp != null ? `<span class="hb-metric-inline">+${t.xp} ${window.rsJourney.icon("xp",16)}</span>` : ""}
              ${t.hasRP || t.rp ? `<span class="hb-metric-inline">+${t.rp} ${window.rsJourney.icon("rp",16)}</span>` : ""}
              ${ptsLabel}
              ${ptsCapNote}
            </div>
          </div>
          <span class="hb-task-status">${done ? SVG_ICONS.check(11) : ""}</span>
        </div>
      `;
    }).join("");
    const special = data.specialQuest;
    const specialPct = special ? Math.min(100, Math.round((Number(special.progress || 0) / Math.max(1, Number(special.target || 1))) * 100)) : 0;
    const prize = special?.reward;
    const prizeQty = Math.max(1, Number(prize?.qty || 1));
    const prizeIconHtml = prize?.itemKey === "keys"
      ? SVG_ICONS.key(16)
      : prize?.itemKey === "blind_ticket"
        ? `<img src="/public/assets/bookshelf/companions/normal.png" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;" />`
        : prize?.itemKey === "limited_ticket"
          ? `<img src="/public/assets/bookshelf/companions/limited.png" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;" />`
          : getItemIconSVG(prize?.itemKey, 18, prize?.level);
    const rewardIcons = prize?.tier && window.rsJourney
      ? `<span class="hb-metric-inline">+${prize.rp} ${window.rsJourney.icon("rp",16)}</span><span class="hb-metric-inline">+${prizeQty} ${prizeIconHtml}</span>`
      : rewardText(special?.rewardLabel || "Phần thưởng ngẫu nhiên");
    const specialHtml = `${(hbState.selectedSpace === "all" || hbState.selectedSpace === "special") && special ? `<article class="hb-special-quest ${special.completed ? "is-complete" : ""}"><div class="hb-special-quest-head"><span class="hb-special-quest-icon">${SVG_ICONS.sparkle(20)}</span><div><b>NHIỆM VỤ ĐẶC BIỆT${prize?.tier ? " · MỨC "+prize.tier : ""}</b><small>Đổi mới sau <span data-special-quest-countdown="${escapeHtml(special.endsAt)}">--:--:--</span></small></div><strong class="hb-special-rewards" title="${escapeHtml(special.rewardLabel)}" aria-label="${escapeHtml(special.rewardLabel)}">${rewardIcons}</strong></div><div class="hb-special-quest-name">${escapeHtml(special.label)}</div><div class="hb-special-quest-progress"><span>${Number(special.progress || 0)} / ${Number(special.target || 0)}</span><div><i style="width:${specialPct}%"></i></div><span>${special.completed ? "✓ Hoàn tất" : "Đang thực hiện"}</span></div>${window.session?.role === "admin" ? `<button type="button" class="hb-special-reroll" onclick="hbRerollSpecialQuestForTest()" title="Đổi nhiệm vụ kiểm thử">Đổi để thử</button>` : ""}</article>` : ""}${(hbState.selectedSpace === "all" || hbState.selectedSpace === "limited") && data.specialEvent ? `<article class="hb-special-quest hb-special-event ${data.specialEvent.completed ? "is-complete" : ""}"><div class="hb-special-quest-head"><span class="hb-special-quest-icon">${SVG_ICONS.christmasTree(20)}</span><div><b>NHIỆM VỤ SỰ KIỆN</b><small>Hết hạn sau <span data-special-quest-countdown="${escapeHtml(data.specialEvent.endsAt)}">--:--:--</span></small></div><strong>${rewardText(data.specialEvent.rewardLabel)}</strong></div><div class="hb-special-quest-name">${escapeHtml(data.specialEvent.label)}</div><div class="hb-special-event-status"><span>${data.specialEvent.completed ? "✓ Đã nhận thưởng" : "Treo trang trí lần đầu lên cây thông chung"}</span>${!data.specialEvent.completed ? `<button type="button" class="hb-special-event-cta" onclick="if(typeof go==='function')go('christmas-tree')">Trang trí ngay →</button>` : ""}</div></article>` : ""}`;

    el.innerHTML = `
      <div class="hb-card-head">
        <div class="hb-card-title">${SVG_ICONS.energy(17)} <span>Sổ tay khám phá</span></div>
        <div class="hb-space-tabs">${tabsHtml}</div>
      </div>

      <div class="hb-energy-milestones" aria-label="Thưởng năng lượng hôm nay">
        <div class="hb-energy-current" title="Năng lượng hôm nay">${SVG_ICONS.energy(34)}<b>${energy}</b></div>
        <div class="hb-energy-rail">
          <div class="hb-energy-bar-track" role="progressbar" aria-label="Năng lượng" aria-valuenow="${pct}" aria-valuetext="${energy} năng lượng">
            <div class="hb-energy-bar-fill" data-target-width="${pct}%" style="width:${pct}%"></div>
          </div>
          ${(data.energyMilestones || [
            { threshold: 15, type: "keys", qty: 1, label: "1 chìa khóa", earned: energy >= 15 },
            { threshold: 25, type: "blind_ticket", qty: 1, label: "1 Vé hộp thường", earned: energy >= 25 },
            { threshold: 50, type: "keys", qty: 2, label: "2 chìa khóa", earned: energy >= 50 },
            { threshold: 75, type: "limited_ticket", qty: 1, label: "1 Vé hộp độc bản", earned: energy >= 75 },
            { threshold: 100, type: "rp", qty: 50, label: "50 RP vàng", earned: energy >= 100 }
          ]).map(({ threshold, type, qty, label, earned }) => {
            const rewardType = type || "keys";
            const rewardQty = Number(qty || 1);
            const rewardLabel = label || `${rewardQty} chìa khóa`;
            const iconHtml = rewardType === "blind_ticket"
              ? `<img class="hb-milestone-img" src="${ticketArt(false)}" alt="" />`
              : rewardType === "limited_ticket"
                ? `<img class="hb-milestone-img" src="${ticketArt(true)}" alt="" />`
                : rewardType === "rp"
                  ? `<img class="hb-milestone-img" src="/public/assets/points/rp.svg?v=3d1" alt="" />`
                  : SVG_ICONS.key(24);
            return `
            <div class="hb-energy-stop is-${escapeHtml(rewardType)} ${earned ? "earned" : ""}" style="left:${threshold}%"
              aria-label="${threshold} năng lượng: ${earned ? "Đã nhận" : "Chưa nhận"} ${escapeHtml(rewardLabel)}" role="img"
              title="${threshold} năng lượng: ${earned ? "Đã nhận" : "Chưa nhận"} ${escapeHtml(rewardLabel)}">
              <span class="hb-key-tile">${iconHtml}<b>${rewardQty}</b>${earned ? '<i>✓</i>' : ''}</span>
              <span class="hb-energy-tick"></span><strong>${threshold}</strong>
            </div>`;
          }).join("")}
        </div>
      </div>

      ${data.progression ? `<div class="rs-limit">${window.rsJourney.icon("ap",18)}<b>${data.progression.today} / ${data.progression.cap}</b> điểm hoạt động hôm nay</div>` : ""}
      <div class="hb-tasks-grid">
        ${specialHtml}${tasksHtml}${!tasksHtml && !specialHtml ? `<div class="hb-inv-empty" style="grid-column:1/-1;">Chưa có mục nào</div>` : ""}
      </div>
    `;
    const grid = el.querySelector(".hb-tasks-grid");
    if (grid) [...grid.children]
      .sort((a, b) => Number(a.matches(".is-done, .is-complete")) - Number(b.matches(".is-done, .is-complete")))
      .forEach(item => grid.append(item));
    updateSpecialQuestCountdowns();
  }

  function updateSpecialQuestCountdowns() {
    document.querySelectorAll("[data-special-quest-countdown]").forEach((el) => {
      const remaining = Math.max(0, new Date(el.dataset.specialQuestCountdown).getTime() - Date.now());
      const totalSec = Math.floor(remaining / 1000);
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      const mins = Math.floor((totalSec % 3600) / 60);
      const secs = totalSec % 60;
      el.textContent = days ? `${days}n ${hours}g ${mins}p` : `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    });
  }
  setInterval(updateSpecialQuestCountdowns, 1000);

  function formatCountdownDH(ms) {
    const safe = Math.max(0, Number(ms) || 0);
    const totalHours = Math.floor(safe / 3600000);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return `${days} ngày ${hours} giờ`;
  }

  function tokenSprite(itemKey, size = 18) {
    if (itemKey === "ngoc_luu_thuy") return SVG_ICONS.waterOrbSprite(size);
    return SVG_ICONS.pixelMushroomSprite(size);
  }

  function getExchangeClosedMessage(banner) {
    if (banner?.pool === "rotating") {
      const bName = banner?.name || "Lưu thuỷ lấp lánh";
      return banner?.status === "ended"
        ? `Đổi thưởng ${bName} đã kết thúc.`
        : `Đổi thưởng ${bName} chưa mở (bắt đầu từ 31/12/2026, luân phiên mỗi 40 ngày).`;
    }
    return banner?.status === "ended"
      ? "Đổi thưởng Thảo nguyên kỳ bí đã kết thúc (chỉ mở từ 01/12 đến 30/12)."
      : "Đổi thưởng Thảo nguyên kỳ bí chỉ mở từ 01/12 đến 30/12.";
  }

  function parseBannerEndMs(endInput) {
    if (!endInput) return NaN;
    const raw = String(endInput);
    return /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? Date.parse(`${raw}T00:00:00+07:00`)
      : Date.parse(raw);
  }

  function isBannerTimeExpired(endInput) {
    const endMs = parseBannerEndMs(endInput);
    return Number.isFinite(endMs) && Date.now() >= endMs;
  }

  function isRotatingBannerVisible(data) {
    const banner = data?.rotatingChest?.banner;
    return Boolean(
      data?.rotatingChest?.isVisible &&
      banner?.isOpen !== false &&
      banner?.status !== "ended" &&
      !isBannerTimeExpired(banner?.endAt)
    );
  }

  function isClassicBannerVisible(data) {
    const banner = data?.exchangeBanner;
    return Boolean(
      banner?.isOpen === true &&
      banner?.isVisible !== false &&
      banner?.status !== "ended" &&
      !isBannerTimeExpired(banner?.endAt)
    );
  }

  function isTetBannerVisible(data) {
    const series = Array.isArray(data?.collection?.series) ? data.collection.series : [];
    const season = data?.collection?.season;
    return Boolean(
      series.length > 3 &&
      season?.isVisible === true &&
      season?.isOpen !== false &&
      !isBannerTimeExpired(season?.reset)
    );
  }

  function isEventBannerVisible(data) {
    const ev = data?.specialEvent;
    return Boolean(
      ev?.title &&
      ev.isOpen !== false &&
      ev.status !== "ended" &&
      !isBannerTimeExpired(ev.endAt || ev.endsAt)
    );
  }

  function getDefaultLimitedTab(data) {
    if (isRotatingBannerVisible(data)) return "chest_rot";
    if (isClassicBannerVisible(data)) return "chest";
    return "blind";
  }

  window.hbGetDefaultChestTab = () => getDefaultLimitedTab(hbState.data);

  function renderExchangeBannerCard(data) {
    const el = document.getElementById("hbExchangeBannerCard");
    if (!el) return;
    const banner = data?.exchangeBanner || {};
    const isOpen = isClassicBannerVisible(data);
    el.hidden = !isOpen;
    el.style.display = isOpen ? "" : "none";
    if (!isOpen) return;
    const bgUrl = banner.imageUrl || "/public/assets/banners/thao-nguyen-ky-bi.webp";
    el.style.backgroundImage = `url('${bgUrl}')`;
    el.classList.toggle("is-locked", !isOpen);
    el.setAttribute("aria-disabled", isOpen ? "false" : "true");
    el.title = isOpen
      ? "Mở Đổi thưởng Thảo nguyên kỳ bí"
      : getExchangeClosedMessage(banner);
    el.innerHTML = `
      <span class="hb-ex-eyebrow-pill">Đổi thưởng giới hạn</span>
    `;
  }

  function renderCharacterAndEvent() {
    const charEl = document.getElementById("hbCharacterEventBody");
    if (charEl) charEl.innerHTML = "";
  }

  function getCurrentRP(data) {
    return Number(data?.progression?.rp ?? window.session?.rp ?? 0);
  }

  function getCurrentRedRP(data) {
    return Number(data?.membership?.redRp ?? 0);
  }

  function classifyBackpackItem(item) {
    const key = String(item?.itemKey || "").toLowerCase();
    const cat = String(item?.category || "").toLowerCase();
    if (cat === "arena" || key.startsWith("arena_") || key.includes("loupe") || key.includes("lamp") || key.includes("hourglass") || key.includes("cloak") || key.includes("shield_arena")) {
      return "arena";
    }
    if (key === "pet_claim" || key === "shelf_claim" || cat === "shelf" || cat === "bookshelf" || key.startsWith("shelf_") || key.startsWith("decor_") || key.startsWith("acc_")) {
      return "shelf";
    }
    if (cat==="namecard" || cat==="trang_tri" || cat==="studio" || cat==="wallpaper" || key==="trial_decor" || key==="shop_decor" || key==="mythic_frame" || key==="mythic_cover" || key.startsWith("study_bg") || key==="mythic_study_bg" || key.startsWith("wallpaper_") || key.startsWith("studio_")) {
      return "namecard";
    }
    return "utility";
  }

  const saleDeadlines = new WeakMap();
  let saleRetryAt = 0;
  function saleCountdown(sale) {
    if (!sale) return "";
    if (!saleDeadlines.has(sale)) saleDeadlines.set(sale, Date.now() + sale.resetsAt - sale.serverNow);
    const left = Math.max(0, Math.ceil((saleDeadlines.get(sale) - Date.now()) / 1000));
    return [Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,"0")).join(":");
  }
  function saleLabelPercent({originalPrice, price}) {
    return Math.round((originalPrice - price) * 100 / originalPrice);
  }

  function updateSaleClock() {
    const sale = hbState.data?.collection?.dailySale;
    if (!sale || document.hidden) return;
    const time = saleCountdown(sale);
    document.querySelectorAll("[data-sale-clock]").forEach(el => el.textContent = time);
    if (time === "00:00:00" && Date.now() >= saleRetryAt && !hbState.loading && !collecting &&
        document.querySelector("#handbook.active-page,#shopPage.active-page")) {
      saleRetryAt = Date.now() + 10000;
      loadHandbookState(true);
    }
  }
  setInterval(updateSaleClock,1000);
  document.addEventListener("visibilitychange",updateSaleClock);

  function saleTray(sale, mini = false) {
    if (!sale) return "";
    return `<span class="deal-tray ${mini ? "deal-mini" : "deal-large"}">
      <span class="deal-head"><strong>${mini ? "Cửa hàng" : "Giảm giá"}</strong>
        <span class="deal-timer">${mini ? "" : "Làm mới sau "}<time data-sale-clock>${saleCountdown(sale)}</time></span>
      </span>
      <span class="deal-grid">${sale.items.map(o => {
        const info = shelfInfo(o);
        const name = escapeHtml(o.name || info.name);
        const added = hbState.shopCart?.[o.saleKey];
        const art = info.isClock ? `<span class="deal-clock">${window.buildStudyClockSvg?.(info.clockId, (mini?"tray":"sale")+o.key)||""}</span>`
          : `<img src="${info.img}" alt="${name}" draggable="false">`;
        return `<span class="deal-item ${o.sold?"sold":""}" title="${name}">
          <span class="deal-art">${art}<b class="deal-tag">Giảm ${saleLabelPercent(o)}%</b>${o.sold?'<strong class="deal-sold">Đã bán hết</strong>':""}</span>
          ${mini?"":`<strong class="deal-name">${name}</strong>`}
          <span class="deal-price"><del>${o.originalPrice}</del><img src="/public/assets/points/rp.svg" alt="RP"><b>${o.price}</b></span>
          ${mini?"":`<button type="button" ${o.sold?"disabled":""} onclick="${added?"hbSelectShopTab('cart')":`hbCartAdd('${o.saleKey}')`}">${o.sold?"Hết hàng":added?"Xem giỏ hàng":"Thêm vào giỏ"}</button>`}
        </span>`;
      }).join("")}</span></span>`;
  }

  function renderChestAndInventory(data) {
    const keys = Number(data.keysCount || 0);
    const rp = getCurrentRP(data);
    const inv = Array.isArray(data.inventory) ? data.inventory : [];
    const badgeEl = document.getElementById("hbBackpackCountBadge");
    if (badgeEl) badgeEl.textContent = String(inv.length);
    if (typeof window.syncPartnersHubBadge === "function") window.syncPartnersHubBadge();
    if (typeof window.refreshResearchBrainGames === "function") window.refreshResearchBrainGames();

    const shopBanner = document.getElementById("hbShopBannerCard");
    const sale = data.collection?.dailySale;
    if (shopBanner && sale) {
      shopBanner.innerHTML = saleTray(sale,true);
      shopBanner.classList.add("has-deals");
      shopBanner.onclick = () => window.hbOpenShopModal("sale");
      for (const key of Object.keys(hbState.shopCart || {})) {
        if (key.startsWith("sale_") && !sale.items.some(o=>o.saleKey===key && !o.sold)) {
          delete hbState.shopCart[key];
          window.toast?.("Món giảm giá không còn khả dụng đã được bỏ khỏi giỏ.");
        }
      }
    }
    const shopMeta = document.getElementById("hbShopBannerMeta");
    const redRp = getCurrentRedRP(data);
    if (shopMeta) shopMeta.textContent = redRp > 0 ? `${redRp.toLocaleString("vi-VN")} RP đỏ · ${rp.toLocaleString("vi-VN")} RP` : `${rp.toLocaleString("vi-VN")} RP · Thẻ hội viên`;

    const limChips = document.getElementById("hbLimitedBannerChips");
    if (limChips) {
      const mushrooms = Number(data?.exchangeBanner?.mushroomCount || 0);
      const rotTokenKey = data?.rotatingChest?.banner?.tokenItemKey || "ngoc_luu_thuy";
      const rotTokens = rotTokenKey !== "mythic_mushroom" ? Number(data?.rotatingChest?.banner?.tokenCount || 0) : 0;
      limChips.innerHTML = `
        <span class="hb-hub-chip">${SVG_ICONS.key(15)} ${keys}</span>
        ${mushrooms > 0 ? `<span class="hb-hub-chip is-mythic" title="Nấm thần kỳ">${getItemIconSVG("mythic_mushroom", 15, 1)} ${mushrooms}</span>` : ""}
        ${rotTokens > 0 ? `<span class="hb-hub-chip is-mythic" title="${escapeHtml(data?.rotatingChest?.banner?.tokenName || "Ngọc lưu thuỷ")}">${tokenSprite(rotTokenKey, 16)} ${rotTokens}</span>` : ""}
      `;
    }

    const limMeta = document.getElementById("hbLimitedBannerMeta");
    if (limMeta) {
      const evName = isEventBannerVisible(data) ? ` · ${data.specialEvent.title}` : "";
      limMeta.textContent = `Rương báu · Hộp mù · Đổi thưởng${evName}`;
    }
    renderRewardBannerCarousel(data);

    const shopActive = document.getElementById("shopPage")?.classList.contains("active-page");
    const limActive = document.getElementById("limitedPage")?.classList.contains("active-page");
    if (limActive) renderLimitedModalContent(hbState.limitedTab);

    const bpDlg = document.getElementById("handbookBackpackModal");
    if (bpDlg && bpDlg.open) renderBackpackModalContent();

    if (shopActive) renderShopModalContent(hbState.shopTab || "support");

    // Back-compat if legacy containers exist
    const chestEl = document.getElementById("hbChestBody");
    if (chestEl) chestEl.innerHTML = "";
    const invEl = document.getElementById("hbInventoryBody");
    if (invEl) invEl.innerHTML = "";
  }

  window.hbOpenExchangeModal = async function (pool) {
    if (!window.session && !hbState.data?.authenticated) {
      if (typeof window.toast === "function") window.toast("Bạn cần đăng nhập để sử dụng tính năng này");
      return;
    }
    if (!hbState.data) await loadHandbookState(true);
    const resolvedPool = pool || ((hbState.limitedTab === "chest_rot" || hbState.limitedTab === "exchange_rot") ? "rotating" : "classic");
    const rotVisible = isRotatingBannerVisible(hbState.data);
    const classicVisible = isClassicBannerVisible(hbState.data);
    let targetTab = "";
    if (resolvedPool === "rotating" && rotVisible) targetTab = "exchange_rot";
    else if (resolvedPool === "classic" && classicVisible) targetTab = "exchange";
    else if (rotVisible) targetTab = "exchange_rot";
    else if (classicVisible) targetTab = "exchange";
    if (!targetTab) {
      const closedBanner = resolvedPool === "rotating"
        ? hbState.data?.rotatingChest?.banner
        : hbState.data?.exchangeBanner;
      if (typeof window.toast === "function") window.toast(getExchangeClosedMessage(closedBanner));
      return;
    }
    return window.hbOpenLimitedModal(targetTab);
  };

  function exchangeStage(pool = "classic"){
    const isRot = pool === "rotating";
    const banner = isRot
      ? (hbState.data?.rotatingChest?.banner || { pool: "rotating", name: "Lưu thuỷ lấp lánh", themeKey: "water", tokenItemKey: "ngoc_luu_thuy", tokenName: "Ngọc lưu thuỷ", isOpen: false, status: "upcoming", remainingMs: 0, tokenCount: 0, rewards: [] })
      : (hbState.data?.exchangeBanner || { pool: "classic", name: "Thảo nguyên kỳ bí", themeKey: "meadow", tokenItemKey: "mythic_mushroom", tokenName: "Nấm thần kỳ", isOpen: false, status: "upcoming", remainingMs: 0, mushroomCount: 0, rewards: [] });
    const isWater = banner.themeKey === "water";
    if (banner.isOpen !== true) {
      return `<div class="hb-inline-exchange ${isWater ? "is-water" : ""}">${escapeHtml(getExchangeClosedMessage(banner))}</div>`;
    }
    const tokenKey = banner.tokenItemKey || (isRot ? "ngoc_luu_thuy" : "mythic_mushroom");
    const tokens = Number(banner.tokenCount ?? banner.mushroomCount ?? 0);
    const rewards = Array.isArray(banner.rewards) ? banner.rewards : [];
    const frameRw = rewards.find(r => r.rewardKey === "frame") || {};
    const coverRw = rewards.find(r => r.rewardKey === "cover") || {};
    const bgRw = rewards.find(r => r.rewardKey === "study_bg") || {};

    const u = window.session || {};
    const displayName = escapeHtml(u.displayName || "Sinh viên RE:SEARCH");
    const roleLabel = u.role === "admin" ? "Quản trị viên" : (u.role === "ta" ? "Trợ giảng" : "Thành viên");
    const roleClass = `role-${u.role || "student"}`;
    const idText = u.studentId ? `ID ${escapeHtml(u.studentId)}` : `ID ${escapeHtml(u.userCode || String(u.id || 1).padStart(5, "0"))}`;
    const bioText = escapeHtml(u.bio || "Hỏi, trao đổi, cùng tiến bộ 🌱\nTìm hiểu sâu hơn, mỗi ngày một chút.");
    const avatarVal = escapeHtml(u.avatar || "🌱");
    const studyHours = u.hours ?? Math.floor((u.totalMinutes || u.studyStats?.totalMinutes || 0) / 60);
    const frameKey = escapeHtml(frameRw.decorId || (isRot ? "luu_thuy_lap_lanh" : "thao_nguyen_ky_bi"));
    const coverSrc = coverRw.imageUrl || (isRot ? "/covers/luu-thuy-lap-lanh.webp" : "/covers/thao-nguyen-ky-bi.webp");
    const bgSrc = bgRw.imageUrl || (isRot ? "/public/assets/wallpapers/luu-thuy-lap-lanh.webp" : "/public/assets/wallpapers/thao-nguyen-ky-bi.webp");
    const chestBgUrl = banner.chestBgUrl || (isRot ? "/public/assets/banners/luu-thuy-chest-bg.webp" : "/public/assets/banners/thao-nguyen-chest-bg.jpg");
    const chestTab = isRot ? "chest_rot" : "chest";
    const exTab = isRot ? "exchange_rot" : "exchange";
    const tokIco = tokenSprite(tokenKey, tokenKey === "ngoc_luu_thuy" ? 18 : 16);

    return `
      <div class="hb-lim-stage is-chest is-exchange-view ${isWater ? "is-water" : ""}">
        <img class="hb-lim-stage-bg" src="${escapeHtml(chestBgUrl)}" alt="" aria-hidden="true" />
        <div class="hb-lim-stage-scrim"></div>
        <div class="hb-exchange-merged-shell">
          <div class="hb-ex-subnav">
            <button type="button" class="hb-ex-switch" onclick="hbSwitchLimitedTab('${chestTab}')">Rương báu</button>
            <button type="button" class="hb-ex-switch is-active" onclick="hbSwitchLimitedTab('${exTab}')">Đổi thưởng</button>
            <span class="hb-ex-timer">Còn ${formatCountdownDH(banner.remainingMs || 0)}</span>
            <span class="hb-exchange-token-pill" title="${escapeHtml(banner.tokenName || "")}">${tokIco} <b>${tokens}</b></span>
          </div>
          <div class="hb-exchange-wrap">
            <div class="hb-exchange-grid">
          <div class="hb-exchange-col-left">
            <div class="hb-exchange-preview-card">
              <div class="studio-stage-scaler">
                <div class="namecard-stage">
                  <div class="namecard-canvas">
                    <div class="namecard-cover" style="background: url('${coverSrc}') center / cover no-repeat;"></div>
                    <div class="namecard-card">
                      <div class="namecard-cover-spacer"></div>
                      <div class="namecard-content-wrap">
                        <div class="namecard-header">
                          <div class="namecard-profile-row">
                            <div class="namecard-avatar-wrap">
                              <div class="namecard-avatar-circle avatar" data-frame-ring="${frameKey}">
                                <span>${avatarVal}</span>
                              </div>
                            </div>
                            <div class="namecard-identity">
                              <h2 class="namecard-display-name">${displayName}</h2>
                              <div class="namecard-badges">
                                <span class="namecard-role-badge ${roleClass}">${roleLabel}</span>
                                <span class="namecard-id-badge">${idText}</span>
                              </div>
                            </div>
                          </div>
                          <p class="namecard-bio">${bioText}</p>
                        </div>
                        <div class="namecard-body">
                          <div class="namecard-block">
                            <div class="namecard-block-header">
                              <div class="namecard-block-title">
                                <h3>Thống kê tự học &amp; Đấu trường</h3>
                              </div>
                            </div>
                            <div class="namecard-tiles namecard-tiles-2">
                              <div class="namecard-tile">
                                <div class="nc-tile-icon">🔥</div>
                                <span class="nc-tile-value">${hbState.data?.streak || 0} ngày</span>
                                <span class="nc-tile-label">Chuỗi học tập</span>
                              </div>
                              <div class="namecard-tile">
                                <div class="nc-tile-icon">⏱️</div>
                                <span class="nc-tile-value">${studyHours} giờ</span>
                                <span class="nc-tile-label">Tổng giờ tự học</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="namecard-frame-layer" data-frame="${frameKey}"></div>
                </div>
              </div>
            </div>
            <div class="hb-exchange-footer">
              <div class="hb-exchange-item-label">
                <b>${escapeHtml(frameRw.name || "Khung thẻ tên")}</b>
                <span>${escapeHtml(frameRw.subLabel || "Khung thẻ tên")}</span>
              </div>
              <button type="button" class="hb-exchange-redeem-btn" onclick="hbRedeemExchangeReward('frame','${pool}')" ${frameRw.redeemed || tokens < (frameRw.cost || 1) ? "disabled" : ""}>
                ${frameRw.redeemed ? "Đã đổi" : `Đổi ${frameRw.cost || 1} ${tokIco}`}
              </button>
            </div>
          </div>

          <div class="hb-exchange-col-right">
            <div class="hb-exchange-land-card">
              <img src="${coverSrc}" alt="${escapeHtml(coverRw.name || "Ảnh bìa")}" />
            </div>
            <div class="hb-exchange-footer">
              <div class="hb-exchange-item-label">
                <b>${escapeHtml(coverRw.name || "Ảnh bìa thẻ tên")}</b>
                <span>${escapeHtml(coverRw.subLabel || "Ảnh bìa thẻ tên")}</span>
              </div>
              <button type="button" class="hb-exchange-redeem-btn" onclick="hbRedeemExchangeReward('cover','${pool}')" ${coverRw.redeemed || tokens < (coverRw.cost || 1) ? "disabled" : ""}>
                ${coverRw.redeemed ? "Đã đổi" : `Đổi ${coverRw.cost || 1} ${tokIco}`}
              </button>
            </div>

            <div class="hb-exchange-land-card">
              <img src="${bgSrc}" alt="${escapeHtml(bgRw.name || "Hình nền phòng tự học")}" />
            </div>
            <div class="hb-exchange-footer">
              <div class="hb-exchange-item-label">
                <b>${escapeHtml(bgRw.name || "Hình nền phòng tự học")}</b>
                <span>${escapeHtml(bgRw.subLabel || "Hình nền phòng tự học")}</span>
              </div>
              <button type="button" class="hb-exchange-redeem-btn" onclick="hbRedeemExchangeReward('study_bg','${pool}')" ${bgRw.redeemed || tokens < (bgRw.cost || 1) ? "disabled" : ""}>
                ${bgRw.redeemed ? "Đã đổi" : `Đổi ${bgRw.cost || 1} ${tokIco}`}
              </button>
            </div>
          </div>
        </div>
      </div>
      </div>`;
  };

  window.hbPreviewArtwork = function (button) {
    const image = button.parentElement.querySelector(".tide-art img").cloneNode();
    const dialog = document.createElement("dialog");
    dialog.className = "tide-preview";
    dialog.setAttribute("aria-label", button.getAttribute("aria-label"));
    const close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Đóng");
    close.textContent = "×";
    dialog.append(image, close);
    dialog.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  };

  window.hbEquipWaterRing = async function (button) {
    button.disabled = true;
    try {
      await window.equipWaterRing();
      button.querySelector("b").textContent = "Đang đeo";
    } catch (error) {
      button.disabled = false;
      window.toast(error.message);
    }
  };

  let _hbRedeeming = false;
  window.hbRedeemExchangeReward = async function (rewardKey, pool = "classic") {
    if (_hbRedeeming) return;
    const isRot = pool === "rotating";
    const banner = isRot ? hbState.data?.rotatingChest?.banner : hbState.data?.exchangeBanner;
    if (!banner || banner.isOpen !== true) {
      if (typeof window.toast === "function") window.toast(getExchangeClosedMessage(banner));
      return;
    }
    const reward = (banner.rewards || []).find(r => r.rewardKey === rewardKey);
    const cost = Number(reward?.cost || 1);
    const tokenName = banner.tokenName || (isRot ? "Ngọc lưu thuỷ" : "Nấm thần kỳ");
    const rewardLabel = reward
      ? `${reward.subLabel ? reward.subLabel + " " : ""}${reward.name || rewardKey}`
      : rewardKey;
    const ok = await (window.rsConfirmAction
      ? window.rsConfirmAction({
          title: "Xác nhận đổi thưởng",
          message: `Bạn muốn dùng ${cost} ${tokenName} để đổi ${rewardLabel}?`,
          confirmText: "Đổi thưởng"
        })
      : Promise.resolve(true));
    if (!ok) return;
    _hbRedeeming = true;
    try {
      const res = await window.requestAPI("/api/handbook/exchange/redeem", {
        method: "POST",
        body: JSON.stringify({ rewardKey, pool })
      });
      if (typeof window.toast === "function") window.toast(res?.message || "Đã đổi thưởng thành công!");
      await loadHandbookState(true);
      if (typeof window.hydrateServer === "function") await window.hydrateServer(true);
      await hbOpenExchangeModal(pool);
    } catch (e) {
      if (typeof window.toast === "function") window.toast(e.message || "Không thể đổi phần thưởng.");
    } finally {
      _hbRedeeming = false;
    }
  };

  function attachHorizontalDragScroll(el) {
    if (!el) return;
    let isDown = false;
    let startX = 0;
    let scrollLeft = 0;
    el.addEventListener("mousedown", (e) => {
      isDown = true;
      startX = e.pageX - el.offsetLeft;
      scrollLeft = el.scrollLeft;
    });
    el.addEventListener("mouseleave", () => { isDown = false; });
    el.addEventListener("mouseup", () => { isDown = false; });
    el.addEventListener("mousemove", (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      el.scrollLeft = scrollLeft - (x - startX) * 1.4;
    });
  }

  window.hbSetSpaceFilter = function (space) {
    hbState.selectedSpace = space || "all";
    if (hbState.data) renderTasksCard(hbState.data);
  };

  window.hbFilterInventoryCategory = function () {
    const strip = document.getElementById("hbInvStrip");
    if (strip) strip.scrollTo({ left: 0, behavior: "smooth" });
  };

  window.hbOpenChestRates = async function (pool) {
    if (!hbState.data) await loadHandbookState(true);
    const dlg = document.getElementById("handbookChestRatesModal");
    const body = document.getElementById("hbChestRatesBody");
    if (!dlg || !body) return;

    const resolvedPool = pool || ((hbState.limitedTab === "chest_rot" || hbState.limitedTab === "exchange_rot") ? "rotating" : "classic");
    const isRot = resolvedPool === "rotating";
    const banner = isRot
      ? (hbState.data?.rotatingChest?.banner || {})
      : (hbState.data?.exchangeBanner || {});
    const tokenName = escapeHtml(banner.tokenName || (isRot ? "Ngọc lưu thuỷ" : "Nấm thần kỳ"));
    const bannerName = escapeHtml(banner.name || (isRot ? "Lưu thuỷ lấp lánh" : "Thảo nguyên kỳ bí"));
    const mythicLimit = Number(banner.mythicPityLimit || (isRot ? hbState.data?.rotatingChest?.guaranteeStatus?.mythicPityLimit || 90 : 50));
    let periodRangeText = isRot ? "31/12/2026 – 08/02/2027" : "01/12/2026 – 30/12/2026";
    if (banner.startAt && banner.endAt) {
      try {
        const fmtVN = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" });
        const startStr = fmtVN.format(new Date(banner.startAt));
        const endStr = fmtVN.format(new Date(new Date(banner.endAt).getTime() - 1000));
        periodRangeText = `${startStr} – ${endStr}`;
      } catch (_) { }
    }

    const catalog = (isRot ? hbState.data?.rotatingChest?.chestCatalog : hbState.data?.chestCatalog) || hbState.data?.chestCatalog || [];
    const groupsHtml = rarityOrder().map((rar) => {
      const items = catalog.filter((c) => c.rarity === rar);
      if (!items.length) return "";
      const sumPct = items.reduce((s, it) => s + Number(it.ratePercent || 0), 0).toFixed(1);
      return `
        <div class="hb-rates-group">
          <div class="hb-rates-group-head">
            <span class="hb-card-pill hb-rarity-pill-${rar}">${rarityLabel(rar)}</span>
            <span style="color:var(--muted);">${sumPct}%</span>
          </div>
          <div class="hb-rates-items">
            ${items.map((it) => `
              <div class="hb-rate-row" title="${escapeHtml(it.desc || it.name)}">
                ${getItemIconSVG(it.itemKey, 22, it.level || 1)}
                <span class="hb-rate-name">${escapeHtml(it.name)}</span>
                <span class="hb-rate-pct">${it.ratePercent}%</span>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }).join("");

    body.innerHTML = `
      <div class="hb-item-detail-wrap">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;">
            ${SVG_ICONS.chest(24)}
            <span>RƯƠNG BÁU: ${bannerName.toUpperCase()}</span>
          </div>
          <button type="button" class="button button-outline button-sm" onclick="document.getElementById('handbookChestRatesModal').close()">Đóng</button>
        </div>
        <div class="hb-rates-scroll">
          <div class="hb-rates-rules-box">
            <div class="hb-rules-heading">QUY TẮC KHAI MỞ RƯƠNG MAY MẮN</div>
            <p class="hb-rules-intro">Mỗi lượt khai mở là một cơ hội nhận về những vật phẩm giá trị. Tích lũy tài nguyên để không bỏ lỡ những phần thưởng đặc biệt!</p>

            <h4>1. Phẩm chất vật phẩm</h4>
            <p>Vật phẩm trong Rương được phân thành 05 bậc phẩm chất:</p>
            <ul>
              <li><span class="hb-rar-common">Thông thường</span></li>
              <li><span class="hb-rar-rare">Đặc biệt</span></li>
              <li><span class="hb-rar-epic">Hiếm</span></li>
              <li><span class="hb-rar-legendary">Cao cấp</span></li>
              <li><span class="hb-rar-mythic">Cực phẩm</span></li>
            </ul>
            <p>Phẩm chất càng cao, vật phẩm càng quý hiếm.</p>

            <h4>2. Cơ chế bảo chứng</h4>
            <p><span class="hb-rar-epic">Bảo chứng Hiếm</span></p>
            <p>Sau tối đa 10 lượt khai mở liên tiếp tại banner này, chắc chắn nhận được ít nhất 01 vật phẩm phẩm chất <span class="hb-rar-epic">Hiếm</span> trở lên.</p>
            <p>Nếu nhận được vật phẩm <span class="hb-rar-epic">Hiếm</span>, <span class="hb-rar-legendary">Cao cấp</span> hoặc <span class="hb-rar-mythic">Cực phẩm</span> trước khi đạt mốc 10 lượt, bộ đếm bảo chứng sẽ được đặt lại.</p>

            <p><span class="hb-rar-mythic">Bảo chứng Cực phẩm</span></p>
            <p>Sau tối đa ${mythicLimit} lượt khai mở liên tiếp tại banner này, chắc chắn nhận được 01 <span class="hb-rar-mythic">${tokenName}</span> thuộc phẩm chất <span class="hb-rar-mythic">Cực phẩm</span>.</p>
            <p>Nếu nhận được <span class="hb-rar-mythic">${tokenName}</span> trước khi đạt mốc ${mythicLimit} lượt, bộ đếm bảo chứng <span class="hb-rar-mythic">Cực phẩm</span> sẽ được đặt lại và bắt đầu chu kỳ mới.</p>
            <p>Bộ đếm bảo chứng của banner này hoạt động tách biệt hoàn toàn với các banner Rương khác. Khi nhận được <span class="hb-rar-mythic">${tokenName}</span>, cả hai bộ đếm 10 lượt và ${mythicLimit} lượt của banner này đều đặt lại.</p>

            <h4>3. Hình thức khai mở</h4>
            <p>Bạn có thể lựa chọn một trong hai hình thức:</p>
            <ul>
              <li><b>Khai mở x1:</b> Tiêu hao 1 ${SVG_ICONS.key(16)}.</li>
              <li><b>Khai mở x10:</b> Tiêu hao 9 ${SVG_ICONS.key(16)}.</li>
            </ul>
            <p>Mỗi lượt khai mở trong <b>Khai mở x10</b> vẫn được tính riêng vào bộ đếm bảo chứng.</p>

            <h4>4. Quy đổi vật phẩm trùng (Quy đổi điểm)</h4>
            ${window.rsJourney ? "<p>Trang trí trùng thời hạn 1, 3 hoặc 7 ngày được đổi thành 5, 10 hoặc 15 RP. Nền tự học trùng nhận 10 RP. Thẻ x2 không áp dụng cho rương.</p>" : `
            <p>Khi khai mở Rương trúng vật phẩm trang trí thuộc nhóm sử dụng lâu dài mà bạn đã sở hữu, hệ thống sẽ tự động quy đổi thành Điểm hoạt động:</p>
            <ul>
              <li><b>Thẻ trang trí hạn giờ (Khung / Ảnh bìa):</b> Nếu tài khoản đã sở hữu vĩnh viễn món trang trí được rút ra, thẻ tự động quy đổi thành <b>+1đ</b> (gói 1 ngày), <b>+2đ</b> (gói 3 ngày) hoặc <b>+3đ</b> (gói 7 ngày).</li>
              <li><b>Ảnh nền Phòng tự học:</b> Nếu đã sở hữu ảnh nền đó (hoặc kho ảnh nền trong Rương đã đầy), hệ thống tự động quy đổi thành <b>+2 Điểm hoạt động</b>.</li>
              <li>Điểm quy đổi được cộng trực tiếp vào Điểm hoạt động &amp; Bảng xếp hạng (có áp dụng nhân đôi nếu bạn đang kích hoạt <b>Thẻ x2 Điểm</b>).</li>
            </ul>

            `}
            <h4>5. Kỳ hạn đổi thưởng</h4>
            <p><span class="hb-rar-mythic">${tokenName}</span> là vật phẩm Cực phẩm riêng của kỳ <b>${bannerName}</b>, không có thời hạn sử dụng và được bảo lưu vĩnh viễn trong Kho vật phẩm.</p>
            <p><b style="color:${isRot ? "#0284c7" : "#16a34a"};">${tokenName} được dùng để đổi phần thưởng giới hạn của kỳ "${bannerName}".</b></p>
            <p>${isRot
              ? "Rương kỳ mới hoạt động theo cơ chế xoay tua mỗi 40 ngày một kỳ (bắt đầu từ ngày 31/12/2026). Mỗi kỳ xoay tua sở hữu vật phẩm Cực phẩm và bộ phần thưởng riêng biệt."
              : "Danh mục đổi thưởng giới hạn cung cấp Khung thẻ tên, Ảnh bìa và Hình nền phòng tự học độc quyền của kỳ Thảo nguyên kỳ bí."}</p>
            <ul>
              <li><b>Thời gian kỳ ${bannerName}:</b> ${periodRangeText}.</li>
              <li>Mỗi kỳ có vật phẩm Cực phẩm tách biệt; vật phẩm Cực phẩm của kỳ nào vẫn nằm nguyên trong Kho vật phẩm để tích trữ cho các đợt xoay tua quay lại của kỳ đó.</li>
              <li><b>Tiến trình bảo chứng được bảo toàn.</b> Số lượt khai mở đã tích lũy không bị đặt lại khi chuyển sang kỳ mới.</li>
            </ul>

            <h4>6. Lưu trữ tài nguyên</h4>
            <ul>
              <li>Chìa Khóa chưa sử dụng được bảo lưu khi chuyển sang tháng mới.</li>
              <li><span class="hb-rar-mythic">${tokenName}</span> đã tích lũy không bị thu hồi khi kết thúc tháng hoặc kỳ đổi thưởng.</li>
              <li>Các vật phẩm đã sở hữu được lưu trữ xuyên suốt, trừ những vật phẩm có thời hạn sử dụng riêng.</li>
            </ul>
            <p class="hb-rules-outro"><b>Chúc bạn may mắn và sớm sở hữu những vật phẩm mong muốn!</b></p>
          </div>
          ${groupsHtml}
        </div>
      </div>
    `;

    try {
      if (dlg.open) dlg.close();
      dlg.showModal();
    } catch (_) { }
  };

  window.hbOpenItemDetail = function (invId) {
    const invList = hbState.data?.inventory || [];
    const item = invList.find((x) => x.id === Number(invId) || (Array.isArray(x.batches) && x.batches.some((b) => b.id === Number(invId))));
    const dlg = document.getElementById("handbookItemModal");
    const body = document.getElementById("hbItemDetailBody");
    if (!item || !dlg || !body) return;

    const batches = Array.isArray(item.batches) && item.batches.length ? item.batches : [item];
    const canActivateManual = item.itemKey.startsWith("double_") || item.itemKey.startsWith("study_bg") || item.itemKey === "mythic_study_bg";
    const firstUsableBatch = batches.find((b) => !b.activated) || (item.category==="the_diem" ? null : batches[0]);

    const batchesHtml = batches.length > 1 || item.expiresAt || item.itemKey.startsWith("double_")
      ? `
        <div class="hb-inv-batches-list">
          ${batches.map((b, idx) => {
        const bExp = b.expiresAt ? formatDurationRemaining(b.expiresAt) : "Không giới hạn";
        const statusText = b.activated
          ? (b.remainingBonus > 0 ? `Đang kích hoạt (còn +${b.remainingBonus}đ)` : "Đã kích hoạt")
          : "Chưa kích hoạt";
        const statusColor = b.activated ? "#d97706" : "#16a34a";
        return `
              <div class="hb-inv-batch-row">
                <div>
                  <div style="font-weight:800;">Nhóm #${idx + 1} · x${b.quantity}</div>
                  <div style="font-size:11px;color:var(--muted);">Hạn: ${escapeHtml(bExp)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="font-size:11px;font-weight:800;color:${statusColor};">${escapeHtml(statusText)}</span>
                  ${canActivateManual && !b.activated ? `<button type="button" class="button button-primary button-sm" onclick="hbUseInventoryItem(${b.id})">Dùng</button>` : ""}
                </div>
              </div>
            `;
      }).join("")}
        </div>
      `
      : "";

    const remTime = item.expiresAt ? formatDurationRemaining(item.expiresAt) : "";

    body.innerHTML = `
      <div class="hb-item-detail-wrap">
        <div class="hb-item-detail-top">
          <div class="hb-item-detail-icon-box">${getItemIconSVG(item.itemKey, 42, item.level || 1)}</div>
          <div class="hb-item-detail-meta">
            <h3>${escapeHtml(item.name)}</h3>
            <div class="hb-item-detail-badges">
              <span class="hb-card-pill hb-rarity-pill-${item.rarity || "common"}">${rarityLabel(item.rarity)}</span>
              <span class="hb-card-pill">Tổng số lượng: ${item.quantity}</span>
              ${item.level > 1 ? `<span class="hb-card-pill">Cấp ${item.level}</span>` : ""}
              ${remTime && batches.length === 1 ? `<span class="hb-card-pill" style="color:#16a34a;">${remTime}</span>` : ""}
              ${item.activatedCount > 0 ? `<span class="hb-card-pill" style="color:#d97706;">Đang kích hoạt: ${item.activatedCount}</span>` : ""}
            </div>
          </div>
        </div>

        <div class="hb-item-detail-box">
          ${escapeHtml(item.desc || "Vật phẩm phần thưởng trong Sổ tay khám phá.")}
          ${item.remainingBonus > 0 && batches.length === 1 ? `<div style="margin-top:6px;font-weight:700;color:#16a34a;">Hạn mức còn lại: +${item.remainingBonus} điểm</div>` : ""}
        </div>

        ${batchesHtml}

        <div class="hb-item-detail-where">
          Nơi dùng: ${escapeHtml(item.whereUsed || "RE:SEARCH")}
        </div>

        <div class="hb-item-detail-actions">
          <button type="button" class="button button-outline" onclick="document.getElementById('handbookItemModal').close()">Đóng</button>
          ${canActivateManual && firstUsableBatch ? `<button type="button" class="button button-primary" onclick="hbUseInventoryItem(${firstUsableBatch.id})">${(item.itemKey.startsWith("study_bg") || item.itemKey === "mythic_study_bg") ? "Áp dụng nền tự học" : "Kích hoạt ngay"}</button>` : ""}
          ${item.itemKey === "ngoc_luu_thuy" ? `<button type="button" class="button button-primary" onclick="document.getElementById('handbookItemModal').close();hbOpenExchangeModal('rotating');">Mở Đổi thưởng</button>` : ""}
          ${item.itemKey === "mythic_mushroom" ? `<button type="button" class="button button-primary" onclick="document.getElementById('handbookItemModal').close();hbOpenExchangeModal('classic');">Mở Đổi thưởng</button>` : ""}
        </div>
      </div>
    `;

    try {
      if (dlg.open) dlg.close();
      dlg.showModal();
    } catch (_) { }
  };

  let _hbUsingItem = false;
  window.hbUseInventoryItem = async function (invId) {
    if (_hbUsingItem) return;
    _hbUsingItem = true;
    try {
      const res = await window.requestAPI("/api/handbook/inventory/use", {
        method: "POST",
        body: JSON.stringify({ inventoryId: invId })
      });
      const dlg = document.getElementById("handbookItemModal");
      if (dlg && dlg.open) dlg.close();
      if (res?.message && typeof window.toast === "function") window.toast(res.message);
      if (res?.applyStudyBg && typeof window.applyStudyWallpaperPreset === "function") {
        await loadHandbookState(true);
        window.applyStudyWallpaperPreset(res.applyStudyBg);
      } else {
        await loadHandbookState(true);
      }
      if (document.getElementById("handbookBackpackModal")?.open) {
        renderBackpackModalContent(true);
      }
    } catch (e) {
      if (typeof window.toast === "function") window.toast(e.message || "Không thể sử dụng vật phẩm này.");
    } finally {
      _hbUsingItem = false;
    }
  };

  const chestTiers = rarityOrder().reverse();

  function chestPrize(r, size) {
    const isShelfDrop = Boolean(r.sku && (r.itemKey === "shelf_plant" || r.itemKey === "shelf_bookmark"));
    const shelfMeta = isShelfDrop ? shelfInfo({ key: r.sku }) : null;
    const displayName = shelfMeta?.name || r.name;
    const artHtml = shelfMeta?.img
      ? `<img src="${escapeHtml(shelfMeta.img)}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;display:block;" />`
      : (r.itemKey === "blind_ticket" || r.itemKey === "limited_ticket")
        ? `<img src="${ticketArt(r.itemKey === "limited_ticket")}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;display:block;" />`
        : getItemIconSVG(r.itemKey, size, r.level || 1);
    const detail = r.awardedRP ? "Đã cộng vào ví" : r.convertedRP ? `Vật phẩm trùng · +${r.convertedRP} RP`
      : r.isConverted ? `Trùng · +${r.convertedPoints} điểm`
      : r.awardedPoints > 0 ? `+${r.awardedPoints} điểm hoạt động`
      : r.autoActivated ? `Tự kích hoạt ${r.durationDays} ngày` : `×${r.quantity || 1}`;
    return `<span class="loot-art">${artHtml}</span>
      <strong>${r.awardedRP ? rewardText(displayName) : escapeHtml(displayName)}</strong>
      <span>${rewardText(detail)}</span>`;
  }

  window.hbOpenChest = async function (mode, pool = "classic") {
    const dlg = document.getElementById("handbookChestModal");
    const stage = document.getElementById("hbChestStage");
    if (!stage || !dlg || dlg.open) return;
    const isRot = pool === "rotating";
    const count = mode === "x10" ? 10 : 1;
    const isRookieX10 = count === 10 && Boolean(
      hbState.data?.progression?.onboarding?.keysGranted && !hbState.data?.progression?.onboarding?.chestOpened
    );
    const keyCostNeeded = count === 10 ? (isRookieX10 ? 10 : 9) : 1;
    const curKeys = Number(hbState.data?.keysCount || 0);
    if (curKeys < keyCostNeeded) {
      const missing = keyCostNeeded - curKeys;
      const unitKeyPrice = Number(hbState.data?.collection?.keyRpPrice) || 50;
      const rpNeeded = missing * unitKeyPrice;
      const curRp = getCurrentRP(hbState.data || {});
      if (curRp < rpNeeded) {
        window.toast?.(`Không đủ chìa khóa và RP vàng (cần thêm ${rpNeeded.toLocaleString("vi-VN")} RP vàng để bù ${missing} chìa khóa).`);
        return;
      }
      const ok = await (window.rsConfirmAction
        ? window.rsConfirmAction({
            title: "Dùng RP vàng thay thế",
            message: `Bạn đang thiếu ${missing} chìa khóa. Dùng ${rpNeeded.toLocaleString("vi-VN")} RP vàng để quy đổi ${missing} chìa khóa và mở rương ngay?`,
            confirmText: "Đồng ý"
          })
        : Promise.resolve(false));
      if (!ok) return;
      const bought = await window.hbCollect("buy_keys", missing, null, { skipConfirm: true });
      if (!bought) return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pause = ms => new Promise(resolve => setTimeout(resolve, reduced ? 0 : ms));
    let rewards, rank = 0, index = 0, busy = false;
    dlg.oncancel = e => {
      if (busy || (rewards && stage.querySelector(".loot-tap"))) e.preventDefault();
      else if (rewards && count > 1 && !stage.querySelector(".loot-grid")) {
        e.preventDefault();
        summary();
      }
    };
    dlg.onclose = () => {
      const openedRewards = rewards;
      stage.onclick = null;
      stage.replaceChildren();
      dlg.oncancel = null;
      window.dispatchEvent(new CustomEvent("rs:chest-modal-closed", { detail: { mode, count, opened: Boolean(openedRewards) } }));
    };
    dlg.setAttribute("aria-label","Mở rương may mắn");
    dlg.showModal();

    function render(body, action, handler) {
      stage.onclick = null;
      stage.innerHTML = `
        <div class="loot-head">${rewards && count > 1 ? `<b>${index+1} / ${count}</b>` : ""}</div>
        ${body}
        <button class="loot-action" type="button">${action}</button>`;
      stage.querySelector(".loot-action").onclick = handler;
      const title = stage.querySelector(".loot-tap") && stage.querySelector(".loot-title");
      if (title) title.tabIndex = -1;
      (title || stage.querySelector("button")).focus({preventScroll:true});
      stage.scrollTop = 0;
    }

    function summary() {
      stage.dataset.tier = chestTiers[rank];
      index = count - 1;
      render(`<h2>Phần thưởng của bạn</h2><div class="loot-grid">${rewards.map((r,i) =>
        `<div data-tier="${r.rarity}" style="animation-delay:${i*45}ms"><small>${rarityLabel(r.rarity)}</small>${chestPrize(r,44)}</div>`
      ).join("")}</div>`, "Hoàn tất", () => dlg.close());
    }

    function showPrize() {
      const reward = rewards[index];
      stage.dataset.tier = reward.rarity;
      const last = index === count - 1;
      const special = reward.rarity === "legendary" || reward.rarity === "mythic";
      const advance = () => {
        if (count === 1) dlg.close();
        else if (last) summary();
        else { index++; showPrize(); }
      };
      const halo = special ? `<div class="loot-halo" aria-hidden="true">
        <i></i><i></i>${Array.from({length:12},(_,i) => `<b style="--a:${i*30}deg;--delay:${-i*.23}s"></b>`).join("")}
      </div>` : "";
      render(`<div class="loot-title">${rarityLabel(reward.rarity)}</div>
        <div class="loot-prize" role="status">${halo}${chestPrize(reward,144)}</div>
        <div class="loot-burst" aria-hidden="true">${Array.from({length:24},(_,i)=>`<i style="--angle:${15*i}deg;--reach:${15+i%4*4}vmin"></i>`).join("")}</div>
        ${count > 1 ? '<span class="loot-sr">Chạm để tiếp tục</span>' : ""}`,
        count === 1 ? "Hoàn tất" : last ? "Xem 10 phần thưởng" : "Bỏ qua",
        count === 1 ? advance : summary);
      if (count > 1) {
        // Keep the skip button separate from the single-item advance gesture.
        stage.onclick = event => {
          if (!event.target.closest("button") && !window.getSelection?.()?.toString()) advance();
        };
      }
    }

    function start() {
      let taps = 0, extraTap = false;
      stage.dataset.tier = "common";
      const isRookiePending = Boolean(
        hbState.data?.progression?.onboarding?.keysGranted && !hbState.data?.progression?.onboarding?.chestOpened
      );
      const displayCost = count === 10 ? (isRookiePending ? 10 : 9) : 1;
      render(`<div class="loot-title" aria-live="polite">Thông thường</div>
        <button class="loot-tap arriving" type="button" aria-label="Chạm để mở rương">
          ${lootIcon(250)}
          <span class="loot-steps" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="loot-hint">×${count} · ${displayCost} ${lootIcon(24,true)}<span class="loot-sr">chìa khóa</span></span>
        </button>`, "Đóng", () => dlg.close());
      const btn = stage.querySelector(".loot-tap");
      // Reserve space above and to the right for the lid at maximum rebound.
      btn.querySelector("svg").setAttribute("viewBox","-24 -82 328 322");
      const hint = btn.querySelector(".loot-hint");
      const action = stage.querySelector(".loot-action");
      btn.onclick = async () => {
        if (busy || taps >= (extraTap ? 4 : 3)) return;
        busy = true;
        action.disabled = true;
        btn.classList.remove("arriving", "bounce", "bonus-ready");
        void btn.offsetWidth;
        btn.classList.add("bounce");
        btn.querySelectorAll("i")[taps++].classList.add("lit");
        if (!rewards) {
          hint.textContent = "Đang mở rương…";
          try {
            const res = await window.requestAPI("/api/handbook/chest/open", {
              method:"POST", body:JSON.stringify({mode, pool})
            });
            if (res?.results?.length !== count) throw Error("Hãy kiểm tra lịch sử mở rương.");
            rewards = res.results;
            rank = Math.max(0, ...rewards.map(r => chestTiers.indexOf(r.rarity)));
          } catch (error) {
            busy = false;
            dlg.close();
            window.toast?.(error.message || "Không thể mở rương lúc này.");
            return;
          }
          hbState.suppressNextRewardNotice = true;
          loadHandbookState(true).then(() => window.hydrateServer?.()).catch(console.error);
          action.style.visibility = "hidden";
        }
        const upgrade = tier => {
          if (stage.dataset.tier === tier) return;
          stage.dataset.tier = tier;
          stage.querySelector(".loot-title").textContent = rarityLabel(tier);
          const wave = document.createElement("div");
          wave.className = "loot-wave";
          stage.prepend(wave);
          setTimeout(() => wave.remove(), 500);
        };
        upgrade(chestTiers[Math.min(rank,taps)]);
        hint.textContent = "";
        await pause(360);
        if (taps === 3 && rank === 4) {
          // Reveal the fourth step only after the gold chest has shaken.
          btn.classList.add("bonus-shake");
          await pause(820);
          btn.classList.remove("bonus-shake");
          btn.querySelector(".loot-steps").insertAdjacentHTML("beforeend", '<i class="bonus-step"></i>');
          btn.classList.add("bonus-ready");
          hint.textContent = "Chạm thêm một lần";
          btn.setAttribute("aria-label", hint.textContent);
          extraTap = true;
        } else if (taps >= 3) {
          await pause(taps === 4 ? 490 : 210);
          btn.classList.add("unseal");
          if (!reduced) {
            await swingLid(btn);
            await pause(230);
          }
          showPrize();
        }
        action.disabled = false;
        busy = false;
      };
    }
    start();
  };

  window.hbGrantTestKeys = async function () {
    try {
      const res = await window.requestAPI("/api/handbook/test/grant-keys", {
        method: "POST",
        body: JSON.stringify({ keys: 10 })
      });
      if (typeof window.toast === "function") window.toast(res?.message || "Đã cấp 10 chìa rương thử nghiệm.");
      await loadHandbookState(true);
    } catch (e) {
      if (typeof window.toast === "function") window.toast(e.message || "Không thể cấp chìa.");
    }
  };

  window.hbResetTestMythics = async function (pool = "classic") {
    try {
      const res = await window.requestAPI("/api/handbook/test/reset-mythics", {
        method: "POST",
        body: JSON.stringify({ pool })
      });
      if (typeof window.toast === "function") window.toast(res?.message || "Đã reset vật phẩm Cực phẩm.");
      await loadHandbookState(true);
    } catch (e) {
      if (typeof window.toast === "function") window.toast(e.message || "Không thể reset Cực phẩm.");
    }
  };

  function startSilentActivityObservers() {
    setInterval(() => {
      if (!window.session || document.visibilityState !== "visible") return;
      const hbOpen =
        document.getElementById("handbook")?.classList.contains("active-page") ||
        document.getElementById("handbookItemModal")?.open ||
        document.getElementById("handbookChestModal")?.open ||
        document.getElementById("handbookBackpackModal")?.open ||
        document.getElementById("handbookChestHistoryModal")?.open ||
        document.getElementById("handbookChestRatesModal")?.open;
      if (hbOpen) loadHandbookState(true);
    }, 180000);

    let owner = null;
    let sending = false;
    let visible = !document.hidden;
    function tickActivity(flush = false) {
      const now = Date.now();
      const uid = window.session?.id;
      const elapsed = Math.max(0, now - hbState.lastTickAt);
      hbState.lastTickAt = now;
      const ready = uid && hbState.data?.authenticated && !hbState.data.locked;
      if (!ready || owner !== uid) {
        owner = ready ? uid : null;
        hbState.visibleSecondsAcc = 0;
      } else if (visible) {
        hbState.visibleSecondsAcc = Math.min(90, hbState.visibleSecondsAcc + Math.min(90, elapsed / 1000));
      }
      visible = !document.hidden;
      if (!ready || sending || hbState.visibleSecondsAcc < (flush ? 1 : 60)) return;
      const seconds = Math.floor(hbState.visibleSecondsAcc);
      hbState.visibleSecondsAcc -= seconds;
      sending = true;
      window.requestAPI("/api/handbook/heartbeat", {
        method:"POST", keepalive:flush, body:JSON.stringify({visibleSeconds:seconds})
      }).then(res => {
        if (owner !== uid) return;
        if (res.updates?.some(update => update.actionKey === "light_streak")) {
          window.toast?.("Bạn đã thắp sáng chuỗi hôm nay!");
          window.hydrateServer?.();
        }
        if (res.updates?.length || Math.floor(res.activeSecondsToday / 60) !== Math.floor((hbState.data?.activeSecondsToday || 0) / 60)) loadHandbookState(true);
      }).catch(() => {
        if (owner === uid) hbState.visibleSecondsAcc = Math.min(90,hbState.visibleSecondsAcc + seconds);
      }).finally(() => { sending = false; });
    }
    window.hbTracksActivity = () => Boolean(window.session && hbState.data?.authenticated && !hbState.data.locked);
    window.hbSyncActivity = tickActivity;
    document.addEventListener("visibilitychange", () => tickActivity(true));
    window.addEventListener("pagehide", () => { tickActivity(true); visible = false; });
    window.addEventListener("pageshow", () => tickActivity(true));
    setInterval(tickActivity,1000);

    const resetReadClock = () => {
      hbState.postReadTrack.last = 0;
      hbState.docReadTrack.last = 0;
    };
    document.addEventListener("visibilitychange",resetReadClock);
    const countReading = (track, now) => {
      if (document.hidden || (track.last && now < track.last)) return;
      if (track.last) track.ms += now - track.last;
      track.last = now;
    };
    setInterval(async () => {
      if (!window.session || document.visibilityState !== "visible") return;

      const now = Date.now();
      const postPage = document.getElementById("postDetail");
      const detailModal = document.getElementById("detailModal");
      const activePostId = window.postReadActivePostId || null;
      const viewingPost = !document.getElementById("documentViewerModal")?.open && Boolean((postPage && postPage.classList.contains("active-page")) || (detailModal && detailModal.open));
      if (viewingPost && activePostId) {
        if (hbState.postReadTrack.id !== activePostId) {
          hbState.postReadTrack.id = activePostId;
          hbState.postReadTrack.ms = 0;
          hbState.postReadTrack.last = now;
          if (window.rsJourney) {
            hbState.postReadTrack.sentIds.delete(activePostId);
            try {
              await window.requestAPI("/api/handbook/heartbeat",{method:"POST",body:JSON.stringify({action:"start_post",refId:activePostId})});
            } catch { hbState.postReadTrack.id=null; return; }
          }
        }
        countReading(hbState.postReadTrack,now);
        if (hbState.postReadTrack.ms >= 60000 && !hbState.postReadTrack.sentIds.has(activePostId)) {
          hbState.postReadTrack.sentIds.add(activePostId);
          try {
            await window.requestAPI("/api/handbook/heartbeat", {
              method: "POST",
              body: JSON.stringify({ visibleSeconds: 0, action: "read_post", refId: activePostId })
            });
            loadHandbookState(true);
          } catch (_) { hbState.postReadTrack.sentIds.delete(activePostId); }
        }
      } else {
        hbState.postReadTrack.id = null;
        hbState.postReadTrack.ms = 0;
      }

      const docModal = document.getElementById("documentViewerModal");
      const activeDocId = window.currentViewingDocId || (typeof currentViewingDocId !== "undefined" ? currentViewingDocId : null);
      if (docModal && docModal.open && activeDocId) {
        if (hbState.docReadTrack.id !== activeDocId) {
          hbState.docReadTrack.id = activeDocId;
          hbState.docReadTrack.ms = 0;
          hbState.docReadTrack.last = now;
          if (window.rsJourney) {
            hbState.docReadTrack.sentIds.delete(activeDocId);
            try {
              await window.requestAPI("/api/handbook/heartbeat",{method:"POST",body:JSON.stringify({action:"start_doc",refId:activeDocId})});
            } catch { hbState.docReadTrack.id=null; return; }
          }
        }
        countReading(hbState.docReadTrack,now);
        if (hbState.docReadTrack.ms >= 60000 && !hbState.docReadTrack.sentIds.has(activeDocId)) {
          hbState.docReadTrack.sentIds.add(activeDocId);
          try {
            await window.requestAPI("/api/handbook/heartbeat", {
              method: "POST",
              body: JSON.stringify({ visibleSeconds: 0, action: "read_doc", refId: activeDocId })
            });
            loadHandbookState(true);
          } catch (_) { hbState.docReadTrack.sentIds.delete(activeDocId); }
        }
        if (hbState.docReadTrack.ms >= 300000 && !hbState.docReadTrack.specialSentIds.has(activeDocId)) {
          hbState.docReadTrack.specialSentIds.add(activeDocId);
          try {
            await window.requestAPI("/api/handbook/heartbeat", {
              method: "POST",
              body: JSON.stringify({ visibleSeconds: 0, action: "special_read_doc", refId: activeDocId })
            });
            await loadHandbookState(true);
          } catch (_) { hbState.docReadTrack.specialSentIds.delete(activeDocId); }
        }
      } else {
        hbState.docReadTrack.id = null;
        hbState.docReadTrack.ms = 0;
      }
    }, 1000);
  }

  window.hbResetArenaLoadout = function () {
    hbState.loadout.eyeInvId = null;
    hbState.loadout.cloakInvId = null;
  };

  function summarizeMatchItem(it) {
    const k = String(it?.itemKey || "");
    const lv = Number(it?.level || 1);
    const meta = typeof it?.metaJson === "string" ? (() => { try { return JSON.parse(it.metaJson); } catch { return {}; } })() : (it?.meta || {});
    if (k.startsWith("arena_eye")) {
      const charges = Number(meta.charges || (lv === 3 ? 5 : (lv === 2 ? 3 : 1)));
      return { effect: `Bật mắt trước khi xác nhận để kiểm tra đáp án (${charges} lượt/trận)`, baseTitle: "Mắt thần", limitText: `Cấp ${lv} · ${charges} lượt` };
    }
    if (k.startsWith("arena_cloak")) {
      const fixLimit = Number(meta.fixLimit || lv);
      return { effect: `Soát & sửa tối đa ${fixLimit} câu sai`, baseTitle: "Áo choàng tiên tri", limitText: `Cấp ${lv} · Tối đa ${fixLimit} câu` };
    }
    if (k === "arena_loupe_1") return { effect: "Loại 1 đáp án sai", limitText: "1/câu" };
    if (k === "arena_loupe_2") return { effect: "Loại 2 đáp án sai", limitText: "1/câu" };
    if (k.startsWith("arena_hourglass")) {
      const sec = Number(meta.freezeSeconds || (lv === 3 ? 15 : (lv === 2 ? 10 : 5)));
      return { effect: `Ngưng đọng ${sec}s`, limitText: `Cấp ${lv}` };
    }
    if (k === "arena_lamp") return { effect: "Mở gợi ý câu hỏi", limitText: "1/câu" };
    if (k === "arena_hammer") return { effect: "Bỏ giới hạn 60s · giữ 60⭐", limitText: "1/câu" };
    return { effect: it?.desc || "", limitText: `Cấp ${lv}` };
  }

  window.hbRenderArenaStartLoadout = async function (skipFetch = false, attemptsUsed = 0) {
    const container = document.getElementById("quizStartLoadoutContainer");
    if (!container) return;

    if (!skipFetch || !hbState.data) {
      await loadHandbookState(true);
    }

    const inv = hbState.data?.inventory || [];
    const eyes = inv.filter((x) => x.itemKey.startsWith("arena_eye") && x.quantity > 0);
    const cloaks = inv.filter((x) => x.itemKey.startsWith("arena_cloak") && x.quantity > 0);
    const inMatchItems = inv.filter((x) =>
      ["arena_loupe_1", "arena_loupe_2", "arena_hourglass", "arena_lamp", "arena_hammer"].includes(x.itemKey) &&
      x.quantity > 0
    );

    const pickedEye = eyes.find((x) => x.id === hbState.loadout.eyeInvId) || null;
    const pickedCloak = cloaks.find((x) => x.id === hbState.loadout.cloakInvId) || null;
    if (!pickedEye && hbState.loadout.eyeInvId) hbState.loadout.eyeInvId = null;
    if (!pickedCloak && hbState.loadout.cloakInvId) hbState.loadout.cloakInvId = null;

    const bestEye = pickedEye || eyes[0] || null;
    const bestCloak = pickedCloak || cloaks[0] || null;
    const totalEyes = eyes.reduce((s, x) => s + Number(x.quantity || 0), 0);
    const totalCloaks = cloaks.reduce((s, x) => s + Number(x.quantity || 0), 0);

    const renderPreMatchCard = (slot, item, totalQty, iconHtml, fallbackName) => {
      const isSelected = slot === "eye" ? Boolean(hbState.loadout.eyeInvId) : Boolean(hbState.loadout.cloakInvId);
      const rar = item?.rarity || "epic";
      const sum = item ? summarizeMatchItem(item) : null;
      const tip = item ? `${item.name} (${rarityLabel(rar)}) — ${item.desc || sum?.effect || ""}` : "Mở Rương may mắn để nhận vật phẩm này";
      return `
        <button type="button" class="arena-loadout-card ${isSelected ? "is-equipped" : ""} ${!item ? "is-empty" : ""}"
          title="${escapeHtml(tip)}"
          ${!item ? "disabled" : `onclick="hbToggleArenaLoadout('${slot}', ${item.id})"`}>
          ${iconHtml}
          <div class="arena-loadout-info">
            <div class="arena-loadout-head">
              <span class="arena-loadout-name">${item ? escapeHtml(item.name) : escapeHtml(fallbackName)}</span>
              ${item ? `<span class="hb-card-pill hb-rarity-pill-${rar}">${rarityLabel(rar)}</span>` : ""}
            </div>
            <div class="arena-loadout-sub">${item ? `${escapeHtml(sum.effect)} · Còn <b>${totalQty}</b>` : "Chưa sở hữu"}</div>
          </div>
        </button>
      `;
    };

    const inMatchHtml = inMatchItems.length
      ? inMatchItems.map((it) => {
        const rar = it.rarity || "common";
        const sum = summarizeMatchItem(it);
        const tip = `${it.name} (${rarityLabel(rar)} · ${sum.limitText}) — ${it.desc || sum.effect}`;
        return `
            <div class="arena-inmatch-chip rarity-${rar}" title="${escapeHtml(tip)}">
              ${getItemIconSVG(it.itemKey, 16, it.level || 1)}
              <div class="arena-inmatch-chip-body">
                <div class="arena-inmatch-chip-top">
                  <span class="arena-inmatch-chip-name">${escapeHtml(it.name)}</span>
                  <span class="hb-card-pill hb-rarity-pill-${rar}">${rarityLabel(rar)}</span>
                  <span class="arena-inmatch-chip-qty">x${it.quantity}</span>
                </div>
                <div class="arena-inmatch-chip-effect">${escapeHtml(sum.effect)} · ${escapeHtml(sum.limitText)}</div>
              </div>
            </div>
          `;
      }).join("")
      : `<div class="arena-inmatch-chip-empty">Chưa có vật phẩm hỗ trợ trong trận.</div>`;

    container.innerHTML = `
      <div class="arena-loadout-box">
        <div class="arena-loadout-title">${SVG_ICONS.sparkle(14)} <span>Trang bị trước khi thi</span></div>
        <div class="arena-loadout-grid">
          ${renderPreMatchCard("eye", bestEye, totalEyes, SVG_ICONS.eye(20), "Mắt thần")}
          ${renderPreMatchCard("cloak", bestCloak, totalCloaks, SVG_ICONS.cloak(20), "Áo choàng tiên tri")}
        </div>
        <div class="arena-loadout-title" style="margin-top:6px;">${SVG_ICONS.bag(14)} <span>Vật phẩm sử dụng trong trận</span></div>
        <div class="arena-inmatch-preview-grid">${inMatchHtml}</div>
      </div>
    `;
  };

  window.hbToggleArenaLoadout = function (slot, invId) {
    if (slot === "eye") {
      hbState.loadout.eyeInvId = hbState.loadout.eyeInvId === invId ? null : invId;
    } else if (slot === "cloak") {
      hbState.loadout.cloakInvId = hbState.loadout.cloakInvId === invId ? null : invId;
    }
    window.hbRenderArenaStartLoadout(true);
  };

  window.hbGetArenaStartLoadout = function () {
    return {
      eyeInvId: hbState.loadout.eyeInvId || undefined,
      cloakInvId: hbState.loadout.cloakInvId || undefined
    };
  };

  window.hbSyncArenaSessionState = function (res) {
    if (!res) return;
    if (window.compState) {
      window.compState.attemptNumber = Number(res.attemptNumber || 1);
      window.compState.allowArenaItems = res.allowArenaItems !== false;
      window.compState.activeItems = res.activeItems || {};
      window.compState.arenaInventory = res.arenaInventory || [];
      window.compState.currentQuestionEffects = res.currentQuestionEffects || { disabledOptions: [], hammerActive: false, hintText: null };
    }
    hbState.freezeUntilMs = 0;
    hbState.hammerActive = Boolean(res.currentQuestionEffects?.hammerActive);
    renderArenaInMatchBar();
  };

  window.hbOnArenaQuestionRendered = function () {
    const q = window.compState?.activeQuestions?.[window.compState.currentQIndex];
    const optBtnD = document.getElementById("quizOptBtnD");
    const optD = document.getElementById("quizOptD");
    if (optBtnD && optD) {
      if (q && q.optionD) {
        optBtnD.style.display = "flex";
        optD.textContent = q.optionD;
      } else {
        optBtnD.style.display = "none";
        optD.textContent = "";
      }
    }

    const eff = window.compState?.currentQuestionEffects || {};
    hbState.hammerActive = Boolean(eff.hammerActive);
    hbState.freezeUntilMs = 0;
    if (window.compState) window.compState.eyeEnabledForAnswer = false;
    window.hbSyncArenaEyeToggle();

    if (Array.isArray(eff.disabledOptions) && eff.disabledOptions.length > 0) {
      eff.disabledOptions.forEach((opt) => hbDisableQuizOption(opt));
    }
    if (eff.hintText) {
      hbShowArenaHint(eff.hintText);
    }

    const cloakBox = document.getElementById("arenaCloakReviewPanel");
    if (cloakBox) cloakBox.style.display = "none";

    renderArenaInMatchBar();
  };

  function hbDisableQuizOption(opt, animate = false) {
    const btn = document.querySelector(`.quiz-option-btn[data-option="${opt}"]`);
    if (btn) {
      btn.disabled = true;
      btn.classList.remove("opt-selected");
      btn.classList.add("opt-eliminated");
      if (animate) {
        btn.classList.remove("opt-eliminated-anim");
        void btn.offsetWidth;
        btn.classList.add("opt-eliminated-anim");
      }
      btn.style.pointerEvents = "none";
    }
    if (window.compState && window.compState.selectedOption === opt) {
      window.compState.selectedOption = null;
      const confirmBtn = document.getElementById("quizConfirmNextBtn");
      if (confirmBtn) confirmBtn.disabled = true;
    }
  }

  function hbShowArenaHint(text) {
    const hintBox = document.getElementById("quizHintBox");
    const hintContent = document.getElementById("quizHintContent");
    if (hintBox && hintContent) {
      hintContent.textContent = text || "Chưa có gợi ý cho câu hỏi này.";
      hintBox.style.display = "block";
    }
  }

  function syncArenaItemsDivider() {
    const equippedGroup = document.getElementById("arenaEquippedItemsGroup");
    const eyeBtn = document.getElementById("arenaEyeToggleBtn");
    const cloakEl = document.getElementById("arenaCloakIndicator");
    const inMatchBar = document.getElementById("arenaInMatchItemBar");
    const divider = document.getElementById("arenaItemsDivider");
    const isPractice = Boolean(window.compState?.practice?.active);
    const hasEye = !isPractice && eyeBtn && eyeBtn.style.display !== "none";
    const hasCloak = !isPractice && cloakEl && cloakEl.style.display !== "none";
    const hasEquipped = Boolean(hasEye || hasCloak);
    const hasInMatch = !isPractice && inMatchBar && inMatchBar.style.display !== "none";
    if (equippedGroup) equippedGroup.style.display = hasEquipped ? "flex" : "none";
    if (divider) divider.style.display = (hasEquipped && hasInMatch) ? "inline-flex" : "none";
  }

  window.hbSyncArenaEyeToggle = function () {
    const button = document.getElementById("arenaEyeToggleBtn");
    const badge = document.getElementById("arenaEyeBadge");
    const comp = window.compState;
    if (!button || !comp) return;
    const remaining = Number(comp.activeItems?.eyeRemaining || 0);
    const available = remaining > 0 && !(comp.practice && comp.practice.active);
    const enabled = available && Boolean(comp.eyeEnabledForAnswer);
    button.style.display = available ? "inline-flex" : "none";
    if (badge) badge.textContent = available ? String(remaining) : "";
    button.classList.toggle("active", enabled);
    button.setAttribute("aria-pressed", enabled ? "true" : "false");
    button.setAttribute("aria-label", enabled ? "Tắt Mắt thần cho lần xác nhận này" : "Bật Mắt thần cho lần xác nhận này");
    button.title = enabled
      ? `Mắt thần đang bật · xác nhận sẽ tiêu hao 1 lượt (${remaining} lượt còn lại)`
      : `Mắt thần đang tắt · bấm để kiểm tra đáp án (${remaining} lượt còn lại)`;
    syncArenaItemsDivider();
  };

  window.hbToggleArenaEye = function () {
    const comp = window.compState;
    if (!comp || Number(comp.activeItems?.eyeRemaining || 0) <= 0) {
      if (typeof window.toast === "function") window.toast("Mắt thần không còn lượt sử dụng.");
      return;
    }
    comp.eyeEnabledForAnswer = !comp.eyeEnabledForAnswer;
    window.hbSyncArenaEyeToggle();
  };

  function renderArenaInMatchBar() {
    const bar = document.getElementById("arenaInMatchItemBar");
    const cloakEl = document.getElementById("arenaCloakIndicator");
    if (!bar || !window.compState || (window.compState.practice && window.compState.practice.active)) {
      if (bar) bar.style.display = "none";
      if (cloakEl) cloakEl.style.display = "none";
      syncArenaItemsDivider();
      return;
    }

    const inv = (window.compState.arenaInventory || []).filter((x) => !x.itemKey.startsWith("arena_eye") && !x.itemKey.startsWith("arena_cloak") && x.quantity > 0);
    const active = window.compState.activeItems || {};

    const cloakCap = Number(active.cloakLimit || active.cloakRemaining || 0);
    if (cloakEl) {
      if (cloakCap > 0 && !active.cloakUsed) {
        cloakEl.style.display = "inline-flex";
        cloakEl.innerHTML = `<span class="arena-buff-pill" title="Áo choàng tiên tri: sửa tối đa ${cloakCap} câu">${SVG_ICONS.cloak(20)}<span class="arena-item-badge">${cloakCap}</span></span>`;
      } else {
        cloakEl.innerHTML = "";
        cloakEl.style.display = "none";
      }
    }

    const pills = [];
    if (hbState.hammerActive) {
      pills.push(`<span class="arena-buff-pill" title="Búa thần đang bật">${SVG_ICONS.hammer(20)}</span>`);
    }

    const btnsHtml = inv.map((item) => `
      <button type="button" class="arena-use-item-btn" onclick="hbUseArenaMatchItem(${item.id})" title="${escapeHtml(item.name)}" aria-label="${escapeHtml(item.name)}">
        ${getItemIconSVG(item.itemKey, 20, item.level || 1)}
        <span class="arena-item-badge">x${item.quantity}</span>
      </button>
    `).join("");

    if (!pills.length && !btnsHtml) {
      bar.innerHTML = "";
      bar.style.display = "none";
    } else {
      bar.style.display = "flex";
      bar.innerHTML = pills.join("") + btnsHtml;
    }
    syncArenaItemsDivider();
  }
  window.hbRenderArenaInMatchBar = renderArenaInMatchBar;

  window.hbUseArenaMatchItem = async function (invId) {
    if (!window.compState?.sessionToken) return;
    try {
      const res = await window.requestAPI("/api/competition/session/use-item", {
        method: "POST",
        body: JSON.stringify({
          sessionToken: window.compState.sessionToken,
          inventoryId: invId
        })
      });

      if (res.arenaInventory) window.compState.arenaInventory = res.arenaInventory;
      if (Array.isArray(res.removedOptions) && res.removedOptions.length > 0) {
        res.removedOptions.forEach((opt) => hbDisableQuizOption(opt, true));
        if (typeof window.toast === "function") {
          window.toast(`Đã phát hiện và loại ${res.removedOptions.length} đáp án sai!`);
        }
      }
      if (res.freezeSeconds > 0) {
        hbState.freezeUntilMs = Date.now() + res.freezeSeconds * 1000;
        if (typeof window.updateQuizTimerUI === "function") window.updateQuizTimerUI();
        if (typeof window.toast === "function") window.toast(`Đóng băng thời gian ${res.freezeSeconds} giây!`);
      }
      if (res.hintText) {
        hbShowArenaHint(res.hintText);
      }
      if (res.hammerActive) {
        hbState.hammerActive = true;
        const digits = document.getElementById("quizTimerDigits");
        if (digits) digits.textContent = "∞";
      }

      window.compState.currentQuestionEffects = {
        disabledOptions: res.disabledOptions || [],
        hammerActive: hbState.hammerActive,
        hintText: res.hintText || null
      };
      renderArenaInMatchBar();
      loadHandbookState(true);
    } catch (e) {
      if (typeof window.toast === "function") window.toast(e.message || "Không thể dùng vật phẩm.");
    }
  };

  window.hbGetFreezeRemainingSeconds = function () {
    const left = (hbState.freezeUntilMs || 0) - Date.now();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  };
  window.hbSetFreezeSeconds = function (sec) {
    const n = Number(sec) || 0;
    hbState.freezeUntilMs = n > 0 ? Date.now() + n * 1000 : 0;
  };

  window.hbIsTimerPausedByItem = function () {
    if (hbState.hammerActive) {
      const digits = document.getElementById("quizTimerDigits");
      if (digits) digits.textContent = "∞";
      return true;
    }
    if (hbState.freezeUntilMs > Date.now()) {
      return true;
    }
    return false;
  };

  window.hbHandleArenaAnswerSpecial = function (res, chosenOption) {
    if (!res) return false;

    if (res.eyeReveal) {
      window.compState.isSubmittingAnswer = false;
      if (window.compState.activeItems) {
        window.compState.activeItems.eyeRemaining = res.eyeRemaining;
      }
      renderArenaInMatchBar();

      if (res.isCorrect) {
        if (typeof window.toast === "function") window.toast("Mắt thần xác nhận: Đáp án chính xác!");
        return false;
      }

      hbDisableQuizOption(chosenOption);
      window.compState.selectedOption = null;
      const confirmBtn = document.getElementById("quizConfirmNextBtn");
      if (confirmBtn) confirmBtn.disabled = true;

      if (typeof window.toast === "function") {
        window.toast(res.allowRetry
          ? `Mắt thần: Đáp án chưa đúng! Hãy chọn lại (còn ${res.eyeRemaining} lượt).`
          : "Mắt thần đã hết lượt dùng ở chặng này.");
      }
      if (typeof window.startQuizTimer === "function") window.startQuizTimer();
      return true;
    }

    if (res.cloakReview) {
      hbOpenCloakReviewPanel(res);
      return true;
    }

    return false;
  };

  function hbOpenCloakReviewPanel(res) {
    const playView = document.getElementById("quizPlayView");
    const panel = document.getElementById("arenaCloakReviewPanel");
    if (!panel || !playView) return;

    hbState.cloakState = {
      limit: Number(res.cloakLimit || 1),
      wrongIndices: res.wrongQuestionIndices || [],
      questions: res.questionsSummary || [],
      picks: {}
    };

    const qGrid = document.getElementById("quizQuestionCard");
    const optsGrid = document.getElementById("quizOptionsGrid");
    const itemBar = document.getElementById("arenaInMatchItemBar");
    const actionBar = document.getElementById("quizExamActionBar");
    if (qGrid) qGrid.style.display = "none";
    if (optsGrid) optsGrid.style.display = "none";
    if (itemBar) itemBar.style.display = "none";
    if (actionBar) actionBar.style.display = "none";

    panel.style.display = "block";
    renderCloakReviewContent();
  }

  function renderCloakReviewContent() {
    const panel = document.getElementById("arenaCloakReviewPanel");
    const st = hbState.cloakState;
    if (!panel || !st) return;

    const pickedCount = Object.keys(st.picks).length;
    const wrongItems = (st.questions || []).filter((q) => st.wrongIndices.includes(q.index));

    panel.innerHTML = `
      <div class="arena-cloak-review-box">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:15px;font-weight:800;">
            ${SVG_ICONS.cloak(22)}
            <span>Áo choàng tiên tri — Phát hiện ${wrongItems.length} câu chưa đúng</span>
          </div>
          <span class="arena-buff-pill">Đã chọn sửa: ${pickedCount} / ${st.limit}</span>
        </div>

        <div style="display:flex;flex-direction:column;gap:9px;max-height:52vh;overflow-y:auto;">
          ${wrongItems.map((q) => {
      const opts = ["A", "B", "C", q.optionD ? "D" : null].filter(Boolean);
      return `
              <div class="arena-cloak-q-card">
                <div style="font-size:13px;font-weight:700;">Câu ${q.index}: ${escapeHtml(q.questionText)}</div>
                <div style="font-size:11.5px;color:#fca5a5;">Đã chọn trước đó: ${escapeHtml(q.selectedOption || "Hết giờ")}</div>
                <div class="arena-cloak-opts">
                  ${opts.map((opt) => {
        const txt = q[`option${opt}`];
        const isPicked = st.picks[q.index] === opt;
        const disabled = opt === q.selectedOption;
        return `
                      <button type="button" class="arena-cloak-opt-btn ${isPicked ? "is-picked" : ""}"
                        ${disabled ? "disabled style='opacity:0.4;text-decoration:line-through;'" : `onclick="hbPickCloakCorrection(${q.index}, '${opt}')"`}>
                        <strong>${opt}.</strong> ${escapeHtml(txt)}
                      </button>
                    `;
      }).join("")}
                </div>
              </div>
            `;
    }).join("")}
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="button button-primary" onclick="hbSubmitCloakCorrections()">
            Xác nhận &amp; Hoàn tất bài thi
          </button>
        </div>
      </div>
    `;
  }

  window.hbPickCloakCorrection = function (qIndex, opt) {
    const st = hbState.cloakState;
    if (!st) return;
    if (st.picks[qIndex] === opt) {
      delete st.picks[qIndex];
    } else {
      if (!st.picks[qIndex] && Object.keys(st.picks).length >= st.limit) {
        if (typeof window.toast === "function") window.toast(`Chỉ được chọn sửa tối đa ${st.limit} câu!`);
        return;
      }
      st.picks[qIndex] = opt;
    }
    renderCloakReviewContent();
  };

  window.hbSubmitCloakCorrections = async function () {
    const st = hbState.cloakState;
    if (!st || !window.compState?.sessionToken) return;
    const corrections = Object.entries(st.picks).map(([qIdx, opt]) => ({
      questionIndex: Number(qIdx),
      selectedOption: opt
    }));

    try {
      const res = await window.requestAPI("/api/competition/session/cloak-submit", {
        method: "POST",
        body: JSON.stringify({
          sessionToken: window.compState.sessionToken,
          corrections
        })
      });
      const panel = document.getElementById("arenaCloakReviewPanel");
      const qGrid = document.getElementById("quizQuestionCard");
      const optsGrid = document.getElementById("quizOptionsGrid");
      const actionBar = document.getElementById("quizExamActionBar");
      const itemBar = document.getElementById("arenaInMatchItemBar");
      if (panel) panel.style.display = "none";
      if (qGrid) qGrid.style.display = "";
      if (optsGrid) optsGrid.style.display = "";
      if (actionBar) actionBar.style.display = "";
      if (itemBar) itemBar.style.display = "";
      if (typeof window.showQuizFinalResult === "function") {
        window.showQuizFinalResult(res.finalResult);
      }
    } catch (e) {
      if (typeof window.toast === "function") window.toast(e.message || "Lỗi khi hoàn tất sửa bài.");
    }
  };

  window.hbHydrateRuleItemIcons = function () {
    document.querySelectorAll("[data-arena-rule-icon]").forEach((el) => {
      const key = el.getAttribute("data-arena-rule-icon");
      const size = Number(el.getAttribute("data-icon-size") || 22);
      if (key === "key") {
        el.innerHTML = SVG_ICONS.key(size);
      } else {
        el.innerHTML = getItemIconSVG(key, size, Number(el.dataset.itemLevel || 1));
      }
    });
  };

  const mayImage = id => `/public/assets/bookshelf/companions/may-${id}.webp?v=11`;
  function maySheet(html) {
    const d=document.createElement("dialog");
    d.className="may-sheet";
    d.innerHTML=html;
    document.body.append(d);
    d.onclose=()=>d.remove();
    d.showModal();
    return d;
  }
  let _lastShownMemberGiftKey = "";
  function showMemberGift(ms) {
    const gift = ms?.lastAutoClaim;
    if (!gift) return;
    if (document.body.classList.contains("is-game-fullscreen")) return;
    const dedupKey = `${ms.lastClaimDate || ""}:${gift.days}:${gift.redRp}:${gift.xp}`;
    if (dedupKey === _lastShownMemberGiftKey) return;
    _lastShownMemberGiftKey = dedupKey;
    const redRpText = `+${Number(gift.redRp || 0).toLocaleString("vi-VN")}`;
    const xpText = `+${Number(gift.xp || 0).toLocaleString("vi-VN")}`;
    const daysLeft = Math.max(0, Number(ms.daysRemaining || 0));
    const remainNote = daysLeft > 0 ? `Còn ${daysLeft} ngày hiệu lực` : "Đã nhận đủ quyền lợi kỳ này";
    window.toast?.(`Bạn vừa nhận +${Number(gift.redRp || 0).toLocaleString("vi-VN")} RP đỏ từ Thẻ thành viên!`);
    try {
      window.loadNotifications?.();
      window.updateUnreadNotifBadge?.();
    } catch (_) {}
    maySheet(`
      <div class="member-gift-sheet">
        <div class="mg-crest">
          <img src="/public/assets/banners/rose-brooch.webp" alt="Thẻ thành viên" />
        </div>
        <h2 class="mg-title">Quà Thẻ thành viên</h2>
        <span class="mg-badge">${Number(gift.days || 1)} ngày</span>
        <div class="mg-rewards-grid">
          <div class="mg-reward-tile is-red-rp">
            <img src="/public/assets/points/rp-red.svg" alt="RP đỏ" />
            <strong>${redRpText}</strong>
            <span>RP đỏ</span>
          </div>
          <div class="mg-reward-tile is-xp">
            <img src="/public/assets/points/xp.svg" alt="XP" />
            <strong>${xpText}</strong>
            <span>XP</span>
          </div>
        </div>
        <p class="mg-remaining">${remainNote}</p>
        <form method="dialog" class="mg-actions">
          <button type="submit" class="mg-claim-btn">Đã nhận</button>
        </form>
      </div>
    `);
  }
  function showInstantRedRpPopup(amount, days = 30, orderId = 0) {
    const cleanAmt = Number(amount || 0);
    if (cleanAmt <= 0) return;
    const dedupKey = `instant:${orderId}:${cleanAmt}:${days}`;
    if (dedupKey === _lastShownMemberGiftKey) return;
    _lastShownMemberGiftKey = dedupKey;
    const redRpText = `+${cleanAmt.toLocaleString("vi-VN")}`;
    window.toast?.(`Bạn vừa nhận ${redRpText} RP đỏ từ Thẻ hội viên!`);
    try {
      window.loadNotifications?.();
      window.updateUnreadNotifBadge?.();
    } catch (_) {}
    maySheet(`
      <div class="member-gift-sheet">
        <div class="mg-crest">
          <img src="/public/assets/banners/rose-brooch.webp" alt="Thẻ thành viên" />
        </div>
        <h2 class="mg-title">Nhận RP đỏ</h2>
        <span class="mg-badge">Kích hoạt ${days} ngày</span>
        <div class="mg-rewards-grid">
          <div class="mg-reward-tile is-red-rp">
            <img src="/public/assets/points/rp-red.svg" alt="RP đỏ" />
            <strong>${redRpText}</strong>
            <span>RP đỏ</span>
          </div>
        </div>
        <p class="mg-remaining">Thẻ hội viên RE:SEARCH đã được kích hoạt</p>
        <form method="dialog" class="mg-actions">
          <button type="submit" class="mg-claim-btn">Đã nhận</button>
        </form>
      </div>
    `);
  }
  const BOOKMARK_ART = window.RSCozyArt.BOOKMARK_ART;
  const CLOCK_SHOP_ART = {
    clock_orbit: { name: "Vũ trụ huyền ảo", clockId: "orbit", cls: "orbit" },
    clock_wave: { name: "Thủy triều", clockId: "wave", cls: "wave" },
    clock_bars: { name: "Nhịp điệu", clockId: "bars", cls: "bars" }
  };
  function shelfInfo(o) {
    if (o.category === "wallpaper") return {name:o.name,img:"/public/assets/wallpapers/"+o.theme+".webp"};
    if (o.category === "studio") return {name:o.name,img:(o.kind==="ring"?"/public/assets/items/":"/covers/")+o.theme+".webp"};
    const a = window.RSCozyArt;
    if (BOOKMARK_ART[o.key]) return { name: BOOKMARK_ART[o.key].name, img: BOOKMARK_ART[o.key].img, isBookmark: true, bmCutout: !!BOOKMARK_ART[o.key].cutout };
    if (CLOCK_SHOP_ART[o.key]) return { name: CLOCK_SHOP_ART[o.key].name, img: "", isClock: true, clockId: CLOCK_SHOP_ART[o.key].clockId, clockCls: CLOCK_SHOP_ART[o.key].cls };
    const wood = a?.WOOD_FINISHES.find(w => w.id === o.key);
    const trim = a?.SHELF_TRIMS.find(t => t.id === o.key);
    const item = a?.ACCESSORY_CATALOG.find(i => i.type === o.key);
    const tier = o.key.startsWith("tier");
    return {
      name: tier ? (o.key === "tier5" ? "Từ tầng 5 trở lên" : "Tầng " + o.key.slice(4)) : (wood?.name || trim?.name || item?.label || o.key),
      img: a?.studioAsset(tier ? "oak-brass-bay" : wood ? o.key + "-bay" : o.key)
    };
  }
  window.hbCollectionState = () => {
    const c = hbState.data?.collection;
    return c && c.uid === Number(window.session?.id) ? c : null;
  };
  window.hbShelfOffer = key => {
    const c = window.hbCollectionState();
    return c ? c.offers.find(o => o.key === key) : undefined;
  };
  function isSecretHidden(p) {
    return p?.rarity==="mythic" && Number(p?.count || 0) === 0;
  }
  function petCard(p, c) {
    const chosen = p.id === c.active;
    const hidden = isSecretHidden(p);
    const displayName = hidden ? "???" : p.variant;
    const displayRarity = hidden ? "Bí mật" : rarityLabel(p.rarity);
    return `<button type="button" class="may-vitrine-tower ${hidden ? "is-secret-locked" : p.rarity} ${p.count ? "is-owned" : "is-unowned"}" disabled>
      <div class="mvt-cornice" aria-hidden="true">
        <span class="mvt-crest"></span>
        <span class="mvt-ceiling-lamp"></span>
      </div>
      <div class="mvt-chamber">
        <span class="mvt-beam" aria-hidden="true"></span>
        <span class="mvt-glass-sheen" aria-hidden="true"></span>
        ${p.count ? `<img class="${hidden ? "is-silhouette" : ""}" src="${mayImage(p.id)}" alt="">` : hidden ? `<img class="is-silhouette" src="${mayImage(p.id)}" alt="">` : `<div class="mvt-empty-slot"><img src="${mayImage(p.id)}" alt=""><span>Chưa sở hữu</span></div>`}
        ${p.count ? `<span class="may-pet-qty">×${p.count}</span>` : ""}
        <div class="mvt-podium" aria-hidden="true">
          <span class="mvt-podium-pad"></span>
          <span class="mvt-podium-gem"></span>
        </div>
      </div>
      <div class="mvt-plinth">
        <b>${escapeHtml(displayName)}</b>
        <small>${escapeHtml(displayRarity)}</small>
      </div>
    </button>`;
  }
  window.hbMayInfo = mode => {
    const c = hbState.data?.collection;
    if (!c) return;
    const group=c.pets.filter(p=>p.series===boxSeries);
    const ownedUnique=group.filter(p=>p.count).length;
    const pct = Math.round((ownedUnique / group.length) * 100);
    let content = "";
    if (mode === "rules") {
      content = `<div class="may-rules-box">
        <h2>Thể lệ hộp mù</h2>
        <ol class="may-rules-list">
          <li>Trong Hộp mù có các dòng Hộp mù khác nhau, có thể nhấn chọn dòng Hộp mù muốn mở.</li>
          <li>Mỗi lượt mở tốn <b>1 Vé hộp thường</b> (dòng thường) hoặc <b>1 Vé hộp độc bản</b> (dòng giới hạn). Vé có thể đổi trong Cửa hàng hoặc nhận tại các mốc năng lượng hằng ngày (không nhận vé miễn phí khi lên cấp).</li>
          <li>Dòng Hộp mù giới hạn có thời gian mở theo kỳ (40 ngày); khi hết thời gian sẽ chuyển sang dòng mới.</li>
          <li>Mỗi dòng Hộp mù có thể mở ra bạn đồng hành thuộc nhiều phẩm chất. Không có cơ chế bảo chứng trong Hộp mù; toàn bộ kết quả dựa trên xác suất ngẫu nhiên.</li>
          <li>Vé chưa dùng và bạn đồng hành đã sở hữu được lưu giữ vĩnh viễn.</li>
        </ol>
        <div class="may-odds-row">${c.odds.map((v, i) => `<span class="may-odd-pill ${c.pets[i * 3].rarity}"><i>${rarityLabel(c.pets[i * 3].rarity)}</i><b>${v}%</b></span>`).join("")}</div>
      </div>`;
    } else if (mode === "history") {
      content = `<div class="may-rules-box">
        <h2>Lịch sử mở hộp (${c.history.length})</h2>
        <div class="may-hist-list">${c.history.map(h => {
          const pet = c.pets[h.pet];
          const rCls = pet?.rarity || "common";
          return `<div class="may-hist-row">
            <img class="may-hist-thumb" src="${mayImage(h.pet)}" alt="">
            <div class="may-hist-meta">
              <b>#${h.turn} · ${escapeHtml(pet?.name || "")}</b>
              <small>${escapeHtml(h.day || "")}</small>
            </div>
            <span class="may-odd-pill is-sm ${rCls}">${rarityLabel(rCls)}</span>
          </div>`;
        }).join("") || "<p class=\"may-rules-lead\">Chưa mở hộp nào.</p>"}</div>
      </div>`;
    } else {
      const tiers = ["common", "rare", "epic", "legendary", "mythic"];
      content = `<div class="may-cabinet-sheet is-vitrine-hall">
        <div class="may-cabinet-head">
          <div>
            <h2>${c.series[boxSeries]}</h2>
            <small>Đã sưu tầm <b>${ownedUnique}/15</b> mô hình (${pct}%)</small>
          </div>
          <div class="may-progress-bar"><i style="width:${pct}%"></i></div>
        </div>
        <div class="may-vitrine-grid">${group.map(p => petCard(p, c)).join("")}</div>
        <div class="may-vitrine-bar">
          ${tiers.map(r => {
            const grp = group.filter(p => p.rarity === r);
            const got = grp.filter(p => p.count > 0).length;
            return `<div class="mvt-tier-cell ${r}"><span>${rarityLabel(r)}</span><strong>${got}/${grp.length}</strong></div>`;
          }).join("")}
        </div>
      </div>`;
    }
    maySheet(`<div class="may-sheet-top"><form method="dialog"><button class="may-close-btn" aria-label="Đóng">✕</button></form></div>${content}`);
  };
  let collecting = false;
  window.hbCollect = async (action, value, button, opts = {}) => {
    if (collecting || switching) return;
    const c = hbState.data?.collection;
    if (!c) return window.toast?.("Đang tải dữ liệu bộ sưu tập...");
    if (!opts?.skipConfirm) {
      if (action === "buy_keys" || action === "buy_tickets" || action === "buy_limited") {
        const unitPrice = action === "buy_keys" ? 50 : Number(c.blindTicketRpPrice || 120);
        const totalRp = unitPrice * Number(value || 0);
        const itemName = action === "buy_keys" ? "chìa khóa" : (action === "buy_limited" ? "vé hộp độc bản" : "vé hộp thường");
        const ok = await (window.rsConfirmAction
          ? window.rsConfirmAction({
              title: "Xác nhận thanh toán",
              message: `Dùng ${totalRp.toLocaleString("vi-VN")} RP vàng để đổi ${value} ${itemName}?`,
              confirmText: "Thanh toán"
            })
          : Promise.resolve(true));
        if (!ok) return;
      } else if (action === "buy_extra_tier") {
        const ok = await (window.rsConfirmAction
          ? window.rsConfirmAction({
              title: "Xác nhận thanh toán",
              message: "Dùng 500 RP vàng để mở thêm 1 tầng kệ mới?",
              confirmText: "Thanh toán"
            })
          : Promise.resolve(true));
        if (!ok) return;
      } else if (action === "draw") {
        const limited = boxSeries === 3;
        const curTickets = limited ? Number(c.limitedTickets || 0) : Number(c.tickets || 0);
        const needed = Number(value || 1);
        if (curTickets < needed) {
          const missing = needed - curTickets;
          const unitPrice = Number(c.blindTicketRpPrice || 120);
          const rpNeeded = missing * unitPrice;
          const curRp = getCurrentRP(hbState.data || {});
          if (curRp < rpNeeded) {
            window.toast?.(`Không đủ vé và RP vàng (cần thêm ${rpNeeded.toLocaleString("vi-VN")} RP vàng để bù ${missing} vé).`);
            return;
          }
          const ok = await (window.rsConfirmAction
            ? window.rsConfirmAction({
                title: "Dùng RP vàng thay thế",
                message: `Bạn đang thiếu ${missing} vé ${limited ? "hộp độc bản" : "hộp thường"}. Dùng ${rpNeeded.toLocaleString("vi-VN")} RP vàng để quy đổi ${missing} vé và mở hộp ngay?`,
                confirmText: "Đồng ý"
              })
            : Promise.resolve(false));
          if (!ok) return;
          collecting = true;
          try {
            const topupRes = await window.requestAPI("/api/handbook/collection", {
              method: "POST",
              body: JSON.stringify({ action: limited ? "buy_limited" : "buy_tickets", qty: missing })
            });
            Object.assign(hbState.data, { collection: topupRes.collection, progression: topupRes.progression });
            if (typeof topupRes.keysCount === "number") hbState.data.keysCount = topupRes.keysCount;
            window.rsJourney?.update(hbState.data);
            renderChestAndInventory(hbState.data);
          } catch (topupErr) {
            collecting = false;
            window.toast?.(topupErr.message || "Không thể quy đổi vé.");
            return;
          }
          collecting = false;
        }
      }
    }
    collecting = true;
    const gacha = action === "draw" && document.querySelector(".bb-machine");
    const spin = gacha && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (spin) gacha.classList.add("is-spinning");
    try {
      const payload = action === "draw" ? { count: value, turn: c.turn, series:boxSeries, season:c.season.start } : action === "buy" ? { key: value } : action === "buy_cart" ? { items: value, voucher: hbState.voucher || undefined } : action === "buy_extra_tier" ? {} : (action === "buy_keys" || ["buy_tickets","buy_limited"].includes(action)) ? { qty: value } : { pet: value };
      const res = await window.requestAPI("/api/handbook/collection", { method: "POST", body: JSON.stringify({ action, ...payload }) });
      if (spin) await new Promise(done=>setTimeout(done,260));
      if (c && c.uid !== Number(window.session?.id)) return;
      Object.assign(hbState.data, { collection: res.collection, progression: res.progression });
      if (typeof res.keysCount === "number") hbState.data.keysCount = res.keysCount;
      window.rsJourney?.update(hbState.data);
      if (res.inventory) hbState.data.inventory = res.inventory;
      if (action === "buy_cart") {
        hbState.shopCart = {};
        hbState.voucher = "";
        if (value.some(item=>/^(studio|wallpaper)_/.test(item.key))) await window.hydrateServer?.(true);
        window.toast?.("Đã thanh toán giỏ hàng thành công!");
      } else if (action === "buy_extra_tier") {
        window.toast?.("Đã mở thêm 1 tầng kệ mới!");
      } else if (action === "buy_keys") {
        window.toast?.(`Đã đổi +${value} chìa khóa!`);
      } else if (["buy_tickets","buy_limited"].includes(action)) {
        window.toast?.(`Đã đổi +${value} vé ${action==="buy_limited"?"giới hạn":"thường"}!`);
      } else if (action !== "draw") {
        button?.closest(".may-sheet")?.close();
      }
      renderChestAndInventory(hbState.data);
      if (document.getElementById("shopPage")?.classList.contains("active-page")) renderShopModalContent(hbState.shopTab || "support");
      if (action === "draw") revealMay(res.collection, res.results);
      return true;
    } catch (e) {
      if (action === "buy_cart" && value.some(i=>i.key.startsWith("sale_"))) await loadHandbookState(true);
      window.toast?.(e.message || "Không thể thực hiện.");
    } finally {
      if (gacha) gacha.classList.remove("is-spinning", "is-dropping");
      collecting = false;
    }
  };
  window.hbAdminGrantBlindTickets = async (count = 10) => {
    try {
      const res = await window.requestAPI("/api/handbook/collection/admin/grant-tickets", {
        method: "POST",
        body: JSON.stringify({ count, limited:boxSeries===3 })
      });
      if (res?.collection) hbState.data.collection = res.collection;
      window.toast?.(res?.message || `Đã cộng +${count} vé hộp mù.`);
      renderChestAndInventory(hbState.data);
      if (document.getElementById("shopPage")?.classList.contains("active-page")) renderShopModalContent(hbState.shopTab || "tickets");
    } catch (e) {
      window.toast?.(e.message || "Không thể cộng vé.");
    }
  };
  function getCartMaxCap(key) {
    if (key.startsWith("sale_")) return hbState.data?.collection?.dailySale?.items.some(o=>o.saleKey===key && !o.sold) ? 1 : 0;
    if (key === "__ex_rp_gold") return Math.max(99999, getCurrentRedRP(hbState.data || {}));
    const offer = (hbState.data?.collection?.offers || []).find((o) => o.key === key);
    if (["clock","studio","wallpaper"].includes(offer?.category)) return Number(offer.qty || 0) > 0 ? 0 : 1;
    return 99;
  }
  window.hbCartAdd = (key, step = 1) => {
    hbState.shopCart = hbState.shopCart || {};
    const maxCap = getCartMaxCap(key);
    if (maxCap <= 0) return window.toast?.("Bạn đã sở hữu vĩnh viễn đồng hồ này.");
    hbState.shopCart[key] = Math.min(maxCap, (Number(hbState.shopCart[key]) || 0) + step);
    hbState.voucherManual = false;
    renderShopModalContent(hbState.shopTab || "plant");
  };
  window.hbCartDelta = (key, delta) => {
    hbState.shopCart = hbState.shopCart || {};
    const maxCap = getCartMaxCap(key);
    const next = Math.max(0, Math.min(maxCap, (Number(hbState.shopCart[key]) || 0) + delta));
    if (next <= 0) delete hbState.shopCart[key];
    else hbState.shopCart[key] = next;
    hbState.voucherManual = false;
    renderShopModalContent(hbState.shopTab || "plant");
  };
  window.hbCartSet = (key, rawVal) => {
    hbState.shopCart = hbState.shopCart || {};
    const maxCap = getCartMaxCap(key);
    const next = Math.max(0, Math.min(maxCap, Math.floor(Number(rawVal) || 0)));
    if (next <= 0) delete hbState.shopCart[key];
    else hbState.shopCart[key] = next;
    hbState.voucherManual = false;
    renderShopModalContent(hbState.shopTab || "plant");
  };
  window.hbChooseVoucher = key => {
    hbState.voucher = hbState.voucher === key ? "" : key;
    hbState.voucherManual = true;
    renderShopModalContent(hbState.shopTab);
  };
  window.hbPickBestVoucher = key => {
    hbState.voucher = key || "";
    hbState.voucherManual = false;
    renderShopModalContent(hbState.shopTab);
  };
  window.hbCartClear = () => {
    hbState.voucher = "";
    hbState.voucherManual = false;
    hbState.shopCart = {};
    renderShopModalContent(hbState.shopTab || "plant");
  };
  window.hbCartCheckout = async () => {
    const entries = Object.entries(hbState.shopCart || {}).filter(([, q]) => q > 0);
    if (!entries.length) return;
    if (entries.some(([key])=>key.startsWith("sale_")) && saleCountdown(hbState.data?.collection?.dailySale)==="00:00:00") {
      await loadHandbookState(true);
      return window.toast?.("Kệ giảm giá đã làm mới. Hãy kiểm tra lại giỏ hàng.");
    }
    const data = hbState.data || {};
    const keys = Number(data.keysCount || 0), rp = getCurrentRP(data);
    const tickets = Number(data.collection?.tickets || 0);
    const exchangeOffers = [
      { key: "__ex_ticket", price: data.collection?.blindTicketRpPrice || 120, currency: "gold" },
      { key: "__ex_limited", price: data.collection?.blindTicketRpPrice || 120, currency: "gold" },
      { key: "__ex_key", price: 50, currency: "gold" },
      { key: "__ex_rp_gold", price: 1, currency: "red" }
    ];
    const allShopPool = [...(data.collection?.offers || []), ...exchangeOffers, ...(data.collection?.dailySale?.items || [])];
    const cartEntries = entries.map(([k, q]) => {
      const offer = allShopPool.find(o => (o.saleKey || o.key) === k);
      return offer ? { offer, qty: q } : null;
    }).filter(Boolean);
    const subtotal = cartEntries.filter(x => x.offer.currency !== "red").reduce((s, x) => s + x.offer.price * x.qty, 0);
    const eligibleRp = cartEntries.reduce((sum, { offer, qty }) =>
      offer.key.startsWith("__ex_") ? sum : sum + offer.price * qty, 0);
    const selectedVoucher = hbState.voucher
      ? (data.inventory || []).find(v => v.itemKey === hbState.voucher && v.discount && v.quantity > 0 && Date.parse(v.expiresAt) > Date.now() && eligibleRp >= v.minimum)
      : null;
    const goldTotal = Math.max(0, subtotal - (selectedVoucher?.discount || 0));
    const redTotal = cartEntries.filter(x => x.offer.currency === "red").reduce((s, x) => s + x.offer.price * x.qty, 0);
    const totalCount = cartEntries.reduce((s, x) => s + x.qty, 0);
    const costParts = [];
    if (goldTotal > 0) costParts.push(`${goldTotal.toLocaleString("vi-VN")} RP vàng`);
    if (redTotal > 0) costParts.push(`${redTotal.toLocaleString("vi-VN")} RP đỏ`);
    const ok = await (window.rsConfirmAction
      ? window.rsConfirmAction({
          title: "Xác nhận thanh toán",
          message: `Thanh toán ${totalCount} vật phẩm với tổng chi phí ${costParts.join(" và ") || "0 RP"}?`,
          confirmText: "Thanh toán"
        })
      : Promise.resolve(true));
    if (!ok) return;
    const decorItems = [];
    let convertRedQty = 0;
    for (const [key, qty] of entries) {
      if (key === "__ex_rp_gold") convertRedQty += qty;
      else decorItems.push({ key, qty });
    }
    try {
      if (convertRedQty > 0) {
        const res = await window.requestAPI("/api/handbook/membership/convert", {
          method: "POST",
          body: JSON.stringify({ amount: convertRedQty })
        });
        if (hbState.data) {
          if (res?.membership) hbState.data.membership = res.membership;
          if (res?.progression) hbState.data.progression = res.progression;
        }
        delete hbState.shopCart.__ex_rp_gold;
        window.toast?.(res?.message || `Đã đổi +${convertRedQty.toLocaleString("vi-VN")} RP vàng!`);
      }
      if (decorItems.length > 0) {
        await window.hbCollect("buy_cart", decorItems, null, { skipConfirm: true });
      } else {
        renderChestAndInventory(hbState.data);
        if (document.getElementById("shopPage")?.classList.contains("active-page")) {
          renderShopModalContent(hbState.shopTab || "tickets");
        }
      }
    } catch (e) {
      window.toast?.(e.message || "Không thể thanh toán.");
    }
  };
  const boxRoot="/public/assets/bookshelf/companions/";
  const ticketArt=limited=>boxRoot+(limited?"limited":"normal")+".png";
  const poster=i=>boxRoot+"poster-"+i+".webp?v="+(i===3?"tet27-city":"art");
  let boxSeries=0,regularSeries=0;
  let rewardSlideIdx = 0, rewardSlideTimer = null, rewardBannerList = [];

  function buildActiveRewardBanners(data) {
    const slides = [];
    if (isRotatingBannerVisible(data)) {
      const rotBanner = data.rotatingChest.banner || {};
      const rotRemaining = Number(rotBanner.remainingMs || 0) || (rotBanner.endAt ? Math.max(0, parseBannerEndMs(rotBanner.endAt) - Date.now()) : 0);
      slides.push({
        id: "chest-rot",
        pill: "Mở thưởng",
        bg: rotBanner.imageUrl || rotBanner.bannerImageUrl || "/public/assets/banners/luu-thuy-lap-lanh.webp",
        tab: "chest_rot",
        label: rotBanner.name || "Lưu thuỷ lấp lánh",
        endAt: rotBanner.endAt || null,
        remainingMs: rotRemaining > 0 ? rotRemaining : 0
      });
    }
    if (isClassicBannerVisible(data)) {
      const classicBanner = data?.exchangeBanner || {};
      const classicRemaining = Number(classicBanner.remainingMs || 0) || (classicBanner.endAt ? Math.max(0, parseBannerEndMs(classicBanner.endAt) - Date.now()) : 0);
      slides.push({
        id: "chest",
        pill: "Mở thưởng",
        bg: classicBanner.imageUrl || "/public/assets/banners/thao-nguyen-chest-bg.jpg",
        tab: "chest",
        label: classicBanner.name || "Thảo nguyên kỳ bí",
        endAt: classicBanner.endAt || null,
        remainingMs: classicRemaining > 0 ? classicRemaining : 0
      });
    }
    const series = Array.isArray(data?.collection?.series) ? data.collection.series : [];
    // Merge all 3 permanent blindbox series into 1 banner
    if (series.length > 0) {
      slides.push({
        id: "blind-regular",
        pill: "Mở thưởng",
        bg: "/public/assets/banners/blindbox-regular-banner.jpg",
        tab: "blind",
        series: 0,
        label: "Hộp mù",
        endAt: null,
        remainingMs: 0
      });
    }
    // Limited seasonal blindbox (series index 3)
    if (isTetBannerVisible(data)) {
      const resetIso = data?.collection?.season?.reset;
      const tetEndMs = parseBannerEndMs(resetIso);
      const tetRemaining = Number.isFinite(tetEndMs) ? Math.max(0, tetEndMs - Date.now()) : 0;
      slides.push({
        id: "tet-3",
        pill: "Mở thưởng",
        bg: "/public/assets/banners/blindbox-limited-banner.jpg",
        tab: "tet",
        series: 3,
        label: series[3],
        endAt: resetIso || null,
        remainingMs: tetRemaining
      });
    }
    if (isEventBannerVisible(data)) {
      const evEndInput = data.specialEvent.endAt || data.specialEvent.endsAt || null;
      const evEnd = parseBannerEndMs(evEndInput);
      const evRem = Number(data.specialEvent.remainingMs || 0) || (Number.isFinite(evEnd) ? Math.max(0, evEnd - Date.now()) : 0);
      slides.push({
        id: "event",
        pill: "Mở thưởng",
        bg: data.specialEvent.bannerUrl || "/public/assets/banners/thao-nguyen-chest-bg.jpg",
        tab: "event",
        label: data.specialEvent.title,
        endAt: evEndInput,
        remainingMs: evRem
      });
    }
    return slides;
  }

  function applyRewardBannerSlide(idx) {
    if (!rewardBannerList.length) return;
    if (rewardBannerList.some((s) => s.endAt && isBannerTimeExpired(s.endAt))) {
      renderRewardBannerCarousel(hbState.data);
      return;
    }
    rewardSlideIdx = ((idx % rewardBannerList.length) + rewardBannerList.length) % rewardBannerList.length;
    const cur = rewardBannerList[rewardSlideIdx];
    const track = document.getElementById("hbLimitedBannerTrack");
    const pill = document.getElementById("hbLimitedBannerPill");
    const timer = document.getElementById("hbLimitedBannerTimer");
    const dots = document.getElementById("hbLimitedBannerDots");
    if (track) {
      track.querySelectorAll(".hb-lim-slide").forEach((el, i) => el.classList.toggle("is-active", i === rewardSlideIdx));
    }
    if (pill) pill.textContent = cur.pill;
    if (timer) {
      const liveRem = cur.endAt
        ? Math.max(0, parseBannerEndMs(cur.endAt) - Date.now())
        : Number(cur.remainingMs || 0);
      if (liveRem > 0) {
        timer.textContent = formatCountdownDH(liveRem);
        timer.style.display = "inline-flex";
      } else {
        timer.textContent = "";
        timer.style.display = "none";
      }
    }
    if (dots) {
      dots.querySelectorAll("button").forEach((b, i) => {
        b.classList.toggle("is-active", i === rewardSlideIdx);
        b.setAttribute("aria-selected", i === rewardSlideIdx ? "true" : "false");
      });
    }
  }

  function renderRewardBannerCarousel(data) {
    const card = document.getElementById("hbLimitedBannerCard");
    const track = document.getElementById("hbLimitedBannerTrack");
    const dots = document.getElementById("hbLimitedBannerDots");
    if (!card || !track || !dots) return;

    const nextSlides = buildActiveRewardBanners(data);
    if (rewardSlideTimer) {
      clearInterval(rewardSlideTimer);
      rewardSlideTimer = null;
    }
    if (nextSlides.length === 0) {
      rewardBannerList = [];
      rewardSlideIdx = 0;
      card.dataset.slidesSig = "";
      track.innerHTML = "";
      dots.innerHTML = "";
      card.hidden = true;
      card.style.display = "none";
      return;
    }
    card.hidden = false;
    card.style.display = "";
    if (rewardSlideIdx >= nextSlides.length || rewardSlideIdx < 0) {
      rewardSlideIdx = 0;
    }
    const sig = nextSlides.map(s => `${s.id}:${s.bg}`).join("|");
    if (card.dataset.slidesSig !== sig) {
      card.dataset.slidesSig = sig;
      rewardBannerList = nextSlides;
      track.innerHTML = nextSlides
        .map((s, i) => `<div class="hb-lim-slide ${i === rewardSlideIdx ? "is-active" : ""}" style="background-image:url('${escapeHtml(s.bg)}')"></div>`)
        .join("");
      dots.innerHTML = nextSlides.length > 1
        ? nextSlides.map((s, i) => `<button type="button" class="${i === rewardSlideIdx ? "is-active" : ""}" aria-label="${escapeHtml(s.label || s.pill)}" onclick="hbGoRewardBannerSlide(${i})"></button>`).join("")
        : "";
    } else {
      rewardBannerList = nextSlides;
    }
    applyRewardBannerSlide(rewardSlideIdx);

    if (!card.dataset.hoverBound) {
      card.dataset.hoverBound = "1";
      card.addEventListener("mouseenter", () => { card.dataset.paused = "1"; });
      card.addEventListener("mouseleave", () => { delete card.dataset.paused; });
    }
    if (rewardBannerList.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      rewardSlideTimer = setInterval(() => {
        if (card.dataset.paused === "1") return;
        if (!card.offsetParent) return;
        if (rewardBannerList.some((s) => s.endAt && isBannerTimeExpired(s.endAt))) {
          renderRewardBannerCarousel(hbState.data);
          return;
        }
        applyRewardBannerSlide(rewardSlideIdx + 1);
      }, 4500);
    }
  }

  window.hbGoRewardBannerSlide = (idx) => {
    applyRewardBannerSlide(idx);
  };

  window.hbOpenCurrentRewardBanner = () => {
    const fallbackTab = getDefaultLimitedTab(hbState.data);
    const cur = rewardBannerList[rewardSlideIdx] || { tab: fallbackTab };
    if (cur.tab === "blind" && typeof cur.series === "number") {
      regularSeries = cur.series;
    }
    if (typeof window.hbOpenLimitedModal === "function") {
      window.hbOpenLimitedModal(cur.tab || fallbackTab);
    }
  };
  let switching=false;
  window.hbChooseSeries=i=>{
    if(!collecting&&!switching&&i!==regularSeries)window.hbSwitchLimitedTab("blind",i);
  };
  async function swapCabinet(tab,series){
    const machine=document.querySelector("#limitedPage.active-page .bb-machine");
    const change=()=>{
      regularSeries=series;
      renderLimitedModalContent(tab);
    };
    if(!machine||matchMedia("(prefers-reduced-motion: reduce)").matches)return change();
    switching=true;
    const shutter=async(node,opening)=>{
      const glass=node.querySelector(".bb-shutter");
      await glass.animate([{clipPath:"inset(0 0 100% 0)"},{clipPath:"inset(0)"}],
        {duration:450,easing:"ease-in-out",direction:opening?"reverse":"normal",fill:"forwards"}).finished;
    };
    try{
      await shutter(machine,false);
      if(!machine.isConnected)return;
      change();
      const fresh=document.querySelector("#limitedPage.active-page .bb-machine");
      if(!fresh)return;
      const glass=fresh.querySelector(".bb-shutter");
      glass.style.clipPath="inset(0)";
      await Promise.race([
        Promise.allSettled([...fresh.querySelectorAll("img")].map(img=>img.decode())),
        new Promise(resolve=>setTimeout(resolve,450))
      ]);
      await shutter(fresh,true);
      glass.style.clipPath="";
    }finally{switching=false}
  }
  function runBoxBelt(dialog,slots,ready){
    const port=document.querySelector("#limitedPage.active-page .bb-port");
    if(!port||matchMedia("(prefers-reduced-motion: reduce)").matches)return ready();
    const tray=dialog.querySelector(".bb-tray");
    const duration=850, step=238;
    let stopped=false;
    const animations=[];
    const play=(node,frames,options)=>{
      const animation=node.animate(frames,options);
      animations.push(animation);
      return animation.finished.catch(()=>{});
    };
    const pause=ms=>play(dialog,[{},{}],ms);
    function clean(){
      stopped=true;
      animations.forEach(a=>a.cancel());
      dialog.querySelectorAll(".bb-parcel").forEach(el=>el.remove());
      port.classList.remove("running");
      dialog.classList.remove("dispensing","packing");
    }
    async function run(){
      dialog.classList.add("dispensing");
      port.classList.add("running");
      // Clip each parcel at the feed on the left. Once clear of the lip,
      // keep the same parcel in the dialog so it can fall below the machine.
      const r=port.getBoundingClientRect();
      const h=r.height*.96,w=h*.75;
      const travel=r.width-w;
      const fall=innerHeight-r.top+h;
      const ms=duration+Math.sqrt(2*fall/1800)*1000;
      const dispatch=slots.map((slot,i)=>{
        const pack=slot.querySelector(".bb-back img").cloneNode();
        pack.className="bb-parcel";
        Object.assign(pack.style,{left:r.left+"px",top:r.bottom-h+"px",width:w+"px",height:h+"px"});
        dialog.append(pack);
        const frame=(t,x,y,angle,scale,clip=0)=>({
          offset:t/ms,transform:`translate(${x}px,${y}px) rotate(${angle}deg) scale(${scale})`,
          clipPath:`inset(0 0 0 ${clip}%)`
        });
        const path=[
          frame(0,-w,0,0,1,100),
          frame(duration*w/r.width,0,0,0,1),
          frame(duration,travel,0,0,1)
        ];
        for(let n=1;n<=16;n++){
          const t=n/16;
          path.push(frame(duration+t*(ms-duration),travel+w*.84*t,fall*t*t,34*t,1+.32*Math.min(1,t*4)));
        }
        return play(pack,path,{duration:ms,delay:i*step,fill:"both"});
      });

      await Promise.all(dispatch);
      if(stopped)return;
      dialog.querySelectorAll(".bb-parcel").forEach(el=>el.remove());
      port.classList.remove("running");
      dialog.classList.replace("dispensing","packing");
      const drops=slots.map((slot,i)=>play(slot,[
        {transform:"translateY(-110vh) rotate(-6deg)",easing:"ease-in"},
        {transform:"translateY(2%) scale(1.02,.96)",offset:.58,easing:"ease-out"},
        {transform:"translateY(-16%) rotate(2deg)",offset:.75,easing:"ease-in"},
        {transform:"translateY(0)",offset:.9},
        {transform:"translateY(-3%)",offset:.96},
        {transform:"none"}
      ],{duration:680,delay:200+i*104,fill:"backwards"}));
      await Promise.all(drops);
      if(stopped)return;
      await pause(820);
      if(stopped)return;
      const source=slots.map(slot=>slot.getBoundingClientRect());
      dialog.classList.remove("packing");
      const destinations=slots.map(slot=>slot.getBoundingClientRect());
      await Promise.all(slots.map((slot,i)=>{
        const a=source[i],b=destinations[i];
        const dx=a.left-b.left+(a.width-b.width)/2,dy=a.top-b.top+(a.height-b.height)/2;
        return play(slot,[{transform:`translate(${dx}px,${dy}px) scale(${a.width/b.width})`},{transform:"none"}],
          {duration:540,easing:"cubic-bezier(.2,.7,.22,1)",fill:"backwards"});
      }));
      if(!stopped)ready();
    }
    run().catch(()=>{if(!stopped){clean();ready()}});
    return clean;
  }

  function revealMay(c,ids){
    const d=document.createElement("dialog");
    const pets=ids.map(id=>c.pets[id]);
    const special=p=>["epic","legendary","mythic"].includes(p.rarity);
    const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    d.className="bb-result";
    const series=pets[0].series;
    d.style.setProperty("--art",`url("${poster(series)}")`);
    d.style.setProperty("--carton",["#2859ab","#276e46","#bc4926","#ae1930"][series]);
    d.setAttribute("aria-label","Kết quả hộp mù");
    d.innerHTML=`<h2>${c.series[pets[0].series]}</h2>
      <div class="bb-tray ${ids.length===1?"single":""}">
        <div class="bb-header" aria-hidden="true">
          <div class="bb-display-pets">${[3,[7,8,6,10][series],5].map(n=>`<img src="${mayImage(series*15+n)}" alt="">`).join("")}</div>
          <span>${c.series[series]}</span></div>
        <div class="bb-floor"></div><div class="bb-lip">RE:SEARCH</div>
        ${pets.map((p,i)=>`
        <div class="bb-slot ${p.rarity}" style="--index:${i}">
          <div class="bb-pack">
            <div class="bb-back"><img src="${poster(p.series)}" alt="${c.series[p.series]}"></div>
            <div class="bb-inlay"></div>
            <div class="bb-glass left"></div><div class="bb-glass right"></div>
            <div class="bb-glass top"></div><div class="bb-glass bottom"></div>
            <img class="bb-figure" src="${mayImage(p.id)}" alt="">
            <div class="bb-window"><b>${p.variant}</b><small>${rarityLabel(p.rarity)}</small></div>
          </div>
        </div>`).join("")}</div>
      <div class="bb-focus" hidden></div>
      <button class="bb-forward">Mở tiếp</button><button class="bb-skip">Bỏ qua</button>`;
    document.body.append(d);
    const slots=[...d.querySelectorAll(".bb-slot")], focus=d.querySelector(".bb-focus");
    const next=d.querySelector(".bb-forward"),skip=d.querySelector(".bb-skip");
    let index=0,timer,finished=false,dispensing=true,stopBelt;
    function finish(){
      stopBelt?.();
      clearTimeout(timer);
      slots.forEach(slot=>slot.classList.add("open"));
      d.classList.add("complete");
      finished=true;
      focus.hidden=skip.hidden=true;
      next.disabled=false;
      next.textContent="Xác nhận";
      next.focus({preventScroll:true});
    }
    function advance(){
      clearTimeout(timer);
      if(finished)return d.close();
      focus.hidden=true;
      if(index===ids.length)return finish();
      const slot=slots[index],p=pets[index++];
      slot.classList.add("open");
      if(special(p)){
        timer=setTimeout(()=>{
          focus.className="bb-focus "+p.rarity;
          focus.innerHTML=`<strong>${c.series[p.series]}</strong><div class="bb-rays"></div><img src="${mayImage(p.id)}" alt=""><b>${p.variant}</b><small>${rarityLabel(p.rarity)} · ${index}/${ids.length}</small>`;
          focus.hidden=false;
        },reduced?0:870);
      }else timer=setTimeout(advance,reduced?150:690);
    }
    d.onclick=e=>{
      if(e.target===skip)return finish();
      if((!dispensing&&!finished)||e.target===next)advance();
    };
    d.onclose=()=>{stopBelt?.();clearTimeout(timer);d.remove()};
    next.disabled=true;
    d.showModal();
    stopBelt=runBoxBelt(d,slots,()=>{
      dispensing=false;
      next.disabled=false;
      timer=setTimeout(advance,reduced?0:340);
    });
  }
  function formatBannerDateRange(startInput, endInput, inclusiveEnd = false) {
    if (!startInput || !endInput) return "";
    try {
      const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
      const startMs = /^\d{4}-\d{2}-\d{2}$/.test(String(startInput))
        ? Date.parse(`${startInput}T00:00:00+07:00`)
        : Date.parse(startInput);
      const rawEndMs = /^\d{4}-\d{2}-\d{2}$/.test(String(endInput))
        ? Date.parse(`${endInput}T00:00:00+07:00`)
        : Date.parse(endInput);
      const endMs = inclusiveEnd ? rawEndMs : rawEndMs - 1000;
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) return "";
      return `${fmt.format(new Date(startMs))} - ${fmt.format(new Date(endMs))}`;
    } catch (_) {
      return "";
    }
  }

  function mayStage(c){
    if(!c?.series)return `<section class="bb-stage"><button onclick="loadHandbookState(false)">Tải lại bộ sưu tập</button></section>`;
    const limited=boxSeries===3;
    const tickets=limited?c.limitedTickets:c.tickets;
    const group=c.pets.filter(p=>p.series===boxSeries);
    const limitedPeriod = limited && c.season
      ? formatBannerDateRange(c.season.start, c.season.reset, false)
      : "";
    return `<section class="bb-stage ${limited?"tet":""}">
      <div class="bb-content">
        <h2>${c.series[boxSeries]}</h2>
        ${limited && limitedPeriod ? `<div class="bb-sub">Khả dụng: ${escapeHtml(limitedPeriod)}</div>` : ""}
        <div class="bb-frame">
          <div class="bb-machine">
            <strong>${limited?"XUÂN ĐINH MÙI":"HỘP BÍ ẨN"}</strong>
            ${[0,3,6,9,12,2,5,8,11,14].map((n,i)=>`<img class="bb-toy ${isSecretHidden(group[n])?"mystery":""}" src="${mayImage(group[n].id)}" style="left:${16+i%5*17}%;bottom:${i<5?57:31}%" alt="">`).join("")}
            <div class="bb-shutter" aria-hidden="true"></div>
            <div class="bb-controls">${[1,10].map(n=>`<button onclick="hbCollect('draw',${n})"><img src="${ticketArt(limited)}" alt="">Mở ×${n}</button>`).join("")}</div>
            <div class="bb-port" aria-hidden="true"></div>
          </div>
          ${limited?`<div class="bb-limited-poster"><img src="${poster(3)}" alt="Mùi may mắn"></div>`:`<div class="bb-select">${c.series.slice(0,3).map((name,i)=>`<button aria-pressed="${boxSeries===i}" onclick="hbChooseSeries(${i})"><img src="${poster(i)}" alt=""><span>${name}</span></button>`).join("")}</div>`}
        </div>
        <div class="bb-menu"><button onclick="hbMayInfo()">Sưu tập · ${group.filter(p=>p.count).length}/15</button><button onclick="hbMayInfo('rules')">Thể lệ</button><button onclick="hbMayInfo('history')">Lịch sử</button>
        ${window.session?.role==="admin"?`<button onclick="hbAdminGrantBlindTickets(10)">+10 vé</button>`:""}</div>
      </div></section>`;
  }


  function renderLimitedModalContent(tab) {
    const body = document.getElementById("hbLimitedBody");
    const data = hbState.data || {};
    if (!body) return;

    const keys = Number(data.keysCount || 0);
    const rp = getCurrentRP(data);
    const rotVisible = isRotatingBannerVisible(data);
    const classicVisible = isClassicBannerVisible(data);
    const tetVisible = isTetBannerVisible(data);
    const eventVisible = isEventBannerVisible(data);
    const rotState = data?.rotatingChest || {};
    const rotBannerObj = rotState.banner || { name: "Lưu thuỷ lấp lánh", themeKey: "water", tokenItemKey: "ngoc_luu_thuy", tokenName: "Ngọc lưu thuỷ", bannerImageUrl: "/public/assets/banners/luu-thuy-lap-lanh.webp", chestBgUrl: "/public/assets/banners/luu-thuy-chest-bg.webp", rewards: [] };
    const classicBannerObj = data.exchangeBanner || { name: "Thảo nguyên kỳ bí", themeKey: "meadow", tokenItemKey: "mythic_mushroom", tokenName: "Nấm thần kỳ", chestBgUrl: "/public/assets/banners/thao-nguyen-chest-bg.jpg", isOpen: false, mushroomCount: 0, rewards: [] };

    const defaultTab = getDefaultLimitedTab(data);
    const activeTab = (tab === "chest_rot" || tab === "exchange_rot") && rotVisible
      ? tab
      : (tab === "chest" || tab === "exchange") && classicVisible
        ? tab
        : tab === "blind"
          ? "blind"
          : tab === "tet" && tetVisible
            ? "tet"
            : tab === "event" && eventVisible
              ? "event"
              : defaultTab;
    hbState.limitedTab = activeTab;
    if(activeTab==="tet"||activeTab==="blind")boxSeries=activeTab==="tet"?3:regularSeries;

    const isRotView = activeTab === "chest_rot" || activeTab === "exchange_rot";
    const activePool = isRotView ? "rotating" : "classic";
    const banner = isRotView ? rotBannerObj : classicBannerObj;
    const g = isRotView ? (rotState.guaranteeStatus || {}) : (data.guaranteeStatus || {});
    const rareLeft = Number(g.rareIn10Remaining || 10);
    const mythicLimit = Number(g.mythicPityLimit || (isRotView ? 90 : 50));
    const mythicLeft = Number(isRotView ? (g.mythicRemaining || 90) : (g.mythicIn50Remaining || 50));
    const trackTokenName = escapeHtml(banner.tokenName || (isRotView ? "Ngọc lưu thuỷ" : "Nấm thần kỳ"));
    const trackTokenKey = banner.tokenItemKey || (isRotView ? "ngoc_luu_thuy" : "mythic_mushroom");
    const bannerDisplayName = escapeHtml(banner.name || (isRotView ? "Lưu thuỷ lấp lánh" : "Thảo nguyên kỳ bí"));
    const chestBgUrl = banner.chestBgUrl || (isRotView ? "/public/assets/banners/luu-thuy-chest-bg.webp" : "/public/assets/banners/thao-nguyen-chest-bg.jpg");
    const isWater = banner.themeKey === "water";
    const isRookieChestPending = Boolean(
      data?.progression?.onboarding?.keysGranted && !data?.progression?.onboarding?.chestOpened
    );
    const x10KeyCost = isRookieChestPending ? 10 : 9;
    const isAdmin = Boolean(window.session && window.session.role === "admin");

    const rewards = banner.rewards || [];
    const player = window.session || {};
    const playerName = escapeHtml(player.displayName || player.fullName || player.username || "RE:SEARCH");
    const face = escapeHtml(player.avatar || player.initials || "🌱");
    const count = rewards.filter(r => r.redeemed).length;
    const total = isWater ? 4 : 3;
    const chestSubTab = isRotView ? "chest_rot" : "chest";
    const exSubTab = isRotView ? "exchange_rot" : "exchange";
    const rotPeriodText = isRotView
      ? (formatBannerDateRange(banner.startAt, banner.endAt, false) || "31/12/2026 - 08/02/2027")
      : "";
    const rotPeriodHtml = rotPeriodText
      ? `<div class="hb-lim-period">Khả dụng: ${escapeHtml(rotPeriodText)}</div>`
      : "";
    const exchanging = activeTab === exSubTab;
    const balance = Number(banner.tokenCount ?? banner.mushroomCount ?? 0);
    const rewardTile = (key,label,art) => {
      const reward = rewards.find(r=>r.rewardKey===key);
      const cost = Number(reward?.cost||1);
      const owned = !!reward?.redeemed;
      const equip = exchanging && owned && key === "avatar";
      const wearing = equip && player.avatarFrame === "avatar_luu_thuy";
      const action = equip ? "hbEquipWaterRing(this)" : exchanging ? `hbRedeemExchangeReward('${key}','${activePool}')` : `hbSwitchLimitedTab('${exSubTab}')`;
      const disabled = equip ? wearing : exchanging && (owned || !reward || balance<cost || !banner.isOpen);
      const tile = `<button type="button" class="tide-tile tide-${key}" onclick="${action}" ${disabled?"disabled":""}>
        <span class="tide-art">${art}</span>
        <span class="tide-label">${label}<b>${equip ? (wearing ? "Đang đeo" : "Đeo viền") : owned ? "✓ Đã đổi" : `${exchanging?"Đổi ":""}${tokenSprite(trackTokenKey,16)} ${cost}`}</b></span>
      </button>`;
      if (key !== "cover" && key !== "study_bg") return tile;
      return `<div class="tide-media tide-${key}">${tile}
        <button type="button" class="tide-zoom" aria-label="Xem toàn bộ ${label}" onclick="hbPreviewArtwork(this)">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg>
        </button></div>`;
    };
    const source = (key,fallback) => escapeHtml(rewards.find(r=>r.rewardKey===key)?.imageUrl || fallback);
    const cover = source("cover",isWater?"/covers/luu-thuy-lap-lanh.webp":"/covers/thao-nguyen-ky-bi.webp");
    const frame = source("frame",isWater?"/frames/v2/luu_thuy_lap_lanh.webp":"/frames/v2/thao_nguyen_ky_bi.webp");
    const landscape = source("study_bg",isWater?"/public/assets/wallpapers/luu-thuy-lap-lanh.webp":"/public/assets/wallpapers/thao-nguyen-ky-bi.webp");
    const rewardGallery = `
      <section class="tide-grid ${isWater?"tide-water":"tide-grass"}" aria-label="Bộ sưu tập ${bannerDisplayName}">
        ${isWater ? rewardTile("avatar","Viền avatar",`<span class="tide-face">${face}</span><img src="/public/assets/items/luu-thuy-avatar.webp?v=5" alt="">`):""}
        ${rewardTile("frame","Khung thẻ tên",`<span class="tide-card"><img src="${cover}" alt=""><span>${face}</span><strong>${playerName}</strong><small>RE:SEARCH</small><img src="${frame}" alt=""></span>`)}
        ${rewardTile("cover","Ảnh bìa",`<img src="${cover}" alt="">`)}
        ${rewardTile("study_bg","Nền tự học",`<img src="${landscape}" alt=""><strong>25:00</strong>`)}
        <div class="tide-tile tide-title">
          <span class="tide-art"><span class="tide-badge"><img src="/public/assets/titles/frames/${isWater?"DH91":"DH49"}.webp?v=11" alt="">
            ${isWater ? `<tide-crest aria-hidden="true"></tide-crest>` : ""}<b>${bannerDisplayName}</b></span></span>
          <span class="tide-label">Danh hiệu đủ bộ · Cực phẩm<b>${count>=total?"✓ Đã mở khóa":count+"/"+total}</b></span>
        </div>
      </section>`;
    const fxSporesHtml = `<div class="hb-fx-spores" aria-hidden="true">${Array.from({ length: 12 }, (_, idx) => `<i style="--sx:${(idx * 8.3 + 4) % 96}%;--sd:${(idx * 0.7).toFixed(1)}s;--st:${(5.5 + (idx % 4) * 1.4).toFixed(1)}s;"></i>`).join("")}</div>`;

    const chestHeaderHtml = `
      <div class="hb-chest-pinned-head">
        <div class="hb-ex-subnav is-inline">
          <button type="button" class="hb-ex-switch ${!exchanging ? "is-active" : ""}" onclick="hbSwitchLimitedTab('${chestSubTab}')">Rương báu</button>
          <button type="button" class="hb-ex-switch ${exchanging ? "is-active" : ""}" onclick="hbSwitchLimitedTab('${exSubTab}')">Đổi thưởng</button>
        </div>
        <div class="hb-chest-title-row">
          <h2 class="hb-lim-title">${bannerDisplayName}</h2>
          ${rotPeriodHtml}
        </div>
      </div>
    `;

    let stageHtml = "";
    if(activeTab==="exchange")stageHtml=exchangeStage("classic");
    else if(activeTab==="exchange_rot" && isWater && banner.isOpen)stageHtml=`
      <div class="hb-lim-stage is-chest is-water tide-exchange">
        <img class="hb-lim-stage-bg" src="${escapeHtml(chestBgUrl)}" alt="">
        <div class="hb-lim-stage-scrim"></div>
        ${chestHeaderHtml}
        <div class="tide-shop">
          <div class="tide-stock">${tokenSprite(trackTokenKey,28)} ${balance} Ngọc lưu thuỷ <span>Còn ${formatCountdownDH(banner.remainingMs || 0)}</span></div>
          ${rewardGallery}
        </div>
      </div>`;
    else if(activeTab==="exchange_rot")stageHtml=exchangeStage("rotating");
    else if(activeTab==="blind"||activeTab==="tet")stageHtml=mayStage(data.collection);
    else if (activeTab === "chest" || activeTab === "chest_rot") {
      stageHtml = `
        <div class="hb-lim-stage is-chest ${isWater ? "is-water" : ""}">
          <img class="hb-lim-stage-bg" src="${escapeHtml(chestBgUrl)}" alt="" aria-hidden="true" />
          <div class="hb-fx-rays" aria-hidden="true"></div>
          ${fxSporesHtml}
          <div class="hb-lim-stage-scrim"></div>
          ${chestHeaderHtml}
          <div class="hb-lim-stage-content">
            <div class="hb-lim-info-col">
              <div class="hb-lim-pity-box">
                <div>Mỗi <b>10</b> lượt chắc chắn nhận <span class="hb-rar-epic">Hiếm</span> trở lên (còn <b>${rareLeft}</b>)</div>
                <div>Mỗi <b>${mythicLimit}</b> lượt chắc chắn nhận <span class="hb-rar-mythic">${trackTokenName}</span> (còn <b>${mythicLeft}</b>)</div>
              </div>
              ${rewardGallery}
            </div>
            <div class="hb-lim-art-col" aria-hidden="true">
              <div class="hb-lim-rune-ring"></div>
              <div class="hb-lim-rune-ring is-outer"></div>
              <div class="hb-lim-chest-glow"></div>
              <div class="hb-lim-chest-hero">${SVG_ICONS.chest(178)}</div>
              <div class="hb-lim-pedestal"></div>
            </div>
          </div>
          <div class="hb-lim-stage-footer">
            <div class="convene-round-utils">
              <button type="button" class="convene-round-btn" onclick="hbOpenExchangeModal('${activePool}')" title="Đổi thưởng ${bannerDisplayName}" aria-label="Đổi thưởng">
                ${tokenSprite(trackTokenKey, 19)}
              </button>
              <button type="button" class="convene-round-btn" onclick="hbOpenShopModal('tickets')" title="Đổi chìa khóa & vé" aria-label="Đổi vé">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
              </button>
              <button type="button" class="convene-round-btn" onclick="hbOpenChestRates('${activePool}')" title="Thể lệ" aria-label="Thể lệ">
                ${SVG_ICONS.info(18)}
              </button>
              <button type="button" class="convene-round-btn" onclick="hbOpenChestHistory()" title="Lịch sử quay thưởng" aria-label="Lịch sử">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </button>
              ${isAdmin ? `<button type="button" class="convene-admin-chip" onclick="hbGrantTestKeys()">+10 chìa</button>` : ""}
              ${isAdmin ? `<button type="button" class="convene-admin-chip" onclick="hbResetTestMythics('${activePool}')">Reset đỏ</button>` : ""}
            </div>
            <div class="convene-pull-row">
              <button type="button" class="convene-pull-btn" onclick="hbOpenChest('x1','${activePool}')">
                ${SVG_ICONS.key(20)}
                <span>×1</span>
                <strong>Mở ×1</strong>
              </button>
              <button type="button" class="convene-pull-btn is-multi" id="hbOpenChestX10Btn" onclick="hbOpenChest('x10','${activePool}')">
                ${SVG_ICONS.key(20)}
                <span>×${x10KeyCost}</span>
                <strong>Mở ×10</strong>
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (data.specialEvent) {
      const ev = data.specialEvent;
      stageHtml = `
        <div class="hb-lim-stage is-event">
          <img class="hb-lim-stage-bg" src="/public/assets/banners/thao-nguyen-chest-bg.jpg" alt="" aria-hidden="true" />
          <div class="hb-lim-stage-scrim"></div>
          <div class="hb-lim-stage-content is-col">
            <h2 class="hb-lim-title">${escapeHtml(ev.title || "Sự kiện giới hạn")}</h2>
            <div class="hb-lim-pity-box">${escapeHtml(ev.subtitle || ev.description || "")}</div>
          </div>
        </div>
      `;
    }

    const classicMushrooms = Number(classicBannerObj.mushroomCount || 0);
    const rotTokens = Number(rotBannerObj.tokenCount || 0);
    const isChestClassic = activeTab === "chest" || activeTab === "exchange";
    const isChestRot = activeTab === "chest_rot" || activeTab === "exchange_rot";
    const isBlindRegular = activeTab === "blind";
    const isBlindLimited = activeTab === "tet";
    const showKeysChip = isChestClassic || isChestRot || activeTab === "event";
    const showRegularTicketChip = isBlindRegular;
    const showLimitedTicketChip = isBlindLimited;
    const showMushroomChip = isChestClassic;
    const showRotTokenChip = isChestRot && rotVisible;

    body.innerHTML = `
      <div class="hb-lim-shell is-fullscreen-game is-convene-bleed is-tab-${activeTab}">
        <header class="convene-hud-bar">
          <div class="convene-hud-left">
            <button type="button" class="convene-back-orb" onclick="window.go?.('handbook')" aria-label="Quay lại Sổ tay">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
            </button>
            <span class="convene-hud-title">✦ Mở thưởng</span>
          </div>
          <div class="convene-hud-right">
            <button type="button" class="convene-curr-chip is-bag" onclick="hbOpenBackpackModal()" title="Kho vật phẩm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
              <b>Kho vật phẩm</b>
            </button>
            ${showLimitedTicketChip ? `<div class="convene-curr-chip" title="Vé hộp độc bản"><img class="mb3d-ticket-mini" src="${ticketArt(true)}" alt="Vé hộp độc bản"><b>${data.collection?.limitedTickets||0}</b><button onclick="hbOpenShopModal('tickets')" aria-label="Đổi Vé hộp độc bản">+</button></div>` : ""}
            ${showRegularTicketChip ? `<div class="convene-curr-chip" title="Vé hộp thường">
              <img class="mb3d-ticket-mini" src="${ticketArt(false)}" alt="Vé hộp thường" />
              <b>${Number(data.collection?.tickets || 0)}</b>
              <button type="button" onclick="hbOpenShopModal('tickets')" aria-label="Đổi thêm vé">+</button>
            </div>` : ""}
            ${showKeysChip ? `<div class="convene-curr-chip">
              ${SVG_ICONS.key(17)}
              <b>${keys}</b>
              <button type="button" onclick="hbOpenShopModal('tickets')" aria-label="Đổi thêm chìa">+</button>
            </div>` : ""}
            <div class="convene-curr-chip">
              <span class="hb-rp-dot">RP</span>
              <b>${rp.toLocaleString("vi-VN")}</b>
            </div>
            ${showMushroomChip ? `<div class="convene-curr-chip" title="Nấm thần kỳ">
              ${SVG_ICONS.pixelMushroomSprite(16)}
              <b>${classicMushrooms}</b>
            </div>` : ""}
            ${showRotTokenChip ? `<div class="convene-curr-chip" title="${escapeHtml(rotBannerObj.tokenName || "Ngọc lưu thuỷ")}">
              ${tokenSprite(rotBannerObj.tokenItemKey || "ngoc_luu_thuy", 18)}
              <b>${rotTokens}</b>
            </div>` : ""}
          </div>
        </header>
        <nav class="convene-banner-rail" aria-label="Danh sách sự kiện giới hạn">
          ${rotVisible ? `<button type="button" class="convene-banner-card ${activeTab === "chest_rot" || activeTab === "exchange_rot" ? "is-active" : ""}" onclick="hbSwitchLimitedTab('chest_rot')">
            <img src="${escapeHtml(rotBannerObj.imageUrl || rotBannerObj.bannerImageUrl || "/public/assets/banners/luu-thuy-lap-lanh.webp")}" alt="" />
            <span class="convene-banner-tag">RƯƠNG</span>
            <span class="convene-banner-name">${escapeHtml(rotBannerObj.name || "Lưu thuỷ lấp lánh")}</span>
          </button>` : ""}
          ${classicVisible ? `<button type="button" class="convene-banner-card ${activeTab === "chest" || activeTab === "exchange" ? "is-active" : ""}" onclick="hbSwitchLimitedTab('chest')">
            <img src="${escapeHtml(classicBannerObj.imageUrl || "/public/assets/banners/thao-nguyen-chest-bg.jpg")}" alt="" />
            <span class="convene-banner-tag">RƯƠNG</span>
            <span class="convene-banner-name">${escapeHtml(classicBannerObj.name || "Thảo nguyên kỳ bí")}</span>
          </button>` : ""}
          <button type="button" class="convene-banner-card is-may ${activeTab === "blind" ? "is-active" : ""}" onclick="hbSwitchLimitedTab('blind')">
            <img src="/public/assets/banners/blindbox-regular-banner.jpg" alt="Hộp mù thường" />
            <span class="convene-banner-tag is-pink">HỘP MÙ</span>
            <span class="convene-banner-name">Thường</span>
          </button>
          ${tetVisible ? `<button type="button" class="convene-banner-card is-may is-tet ${activeTab==="tet"?"is-active":""}" onclick="hbSwitchLimitedTab('tet')">
            <img src="/public/assets/banners/blindbox-limited-banner.jpg" alt="Hộp mù giới hạn" />
            <span class="convene-banner-tag">GIỚI HẠN</span>
            <span class="convene-banner-name">Tết 2027</span>
          </button>` : ""}
          ${eventVisible ? `<button type="button" class="convene-banner-card ${activeTab === "event" ? "is-active" : ""}" onclick="hbSwitchLimitedTab('event')">
            <img src="${escapeHtml(data.specialEvent.bannerUrl || "/public/assets/banners/thao-nguyen-chest-bg.jpg")}" alt="" />
            <span class="convene-banner-tag is-pink">SỰ KIỆN</span>
            <span class="convene-banner-name">${escapeHtml(data.specialEvent.title || "Sự kiện")}</span>
          </button>` : ""}
        </nav>
        <div class="convene-stage-host">
          ${stageHtml}
        </div>
      </div>
    `;
  }

  window.initLimitedPage = async function (tab) {
    if (!hbState.data || hbState.data.collection?.uid !== Number(window.session?.id)) {
      await loadHandbookState(true);
    }
    const isAdmin = window.session?.role === "admin";
    if (!isAdmin && (!hbState.data?.authenticated || hbState.data?.locked)) {
      window.toast?.("Cần mở Sổ tay khám phá ở cấp 10 để vào Mở thưởng giới hạn.");
      return window.go?.("handbook");
    }
    const defaultChestTab = getDefaultLimitedTab(hbState.data);
    window.hbSwitchLimitedTab(tab || hbState.limitedTab || defaultChestTab);
  };

  window.hbOpenLimitedModal = async function (tab) {
    if (tab) hbState.limitedTab = tab;
    if (document.getElementById("limitedPage")?.classList.contains("active-page")) {
      return window.initLimitedPage(tab);
    }
    window.go?.("limited");
  };

  window.hbSwitchLimitedTab = function (tab,series=regularSeries) {
    if(collecting||switching)return;
    if(["blind","tet"].includes(tab)&&document.querySelector("#limitedPage.active-page .bb-machine")&&
       (hbState.limitedTab!==tab||series!==regularSeries))return swapCabinet(tab,series);
    renderLimitedModalContent(tab);
    if(["blind","tet"].includes(tab)&&!hbState.data?.collection)loadHandbookState(false);
  };

  window.hbOpenChestHistory = async function () {
    const dlg = document.getElementById("handbookChestHistoryModal");
    const body = document.getElementById("hbChestHistoryBody");
    if (!dlg || !body) return;
    body.innerHTML = `<div class="hb-hist-wrap"><div class="hb-hist-head"><span>Lịch sử quay thưởng</span><button type="button" class="button button-outline button-sm" onclick="document.getElementById('handbookChestHistoryModal').close()">Đóng</button></div><div class="hb-hist-empty">Đang tải...</div></div>`;
    try { if (!dlg.open) dlg.showModal(); } catch (_) { }
    try {
      const res = await window.requestAPI("/api/handbook/chest/history");
      const items = Array.isArray(res?.items) ? res.items : [];
      body.innerHTML = `
        <div class="hb-hist-wrap">
          <div class="hb-hist-head">
            <span>Lịch sử quay thưởng (${items.length})</span>
            <button type="button" class="button button-outline button-sm" onclick="document.getElementById('handbookChestHistoryModal').close()">Đóng</button>
          </div>
          ${items.length ? `
            <div class="hb-hist-list">
              ${items.map((it) => {
                const rawTs = String(it.createdAt || "").trim();
                const isoTs = rawTs ? (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(rawTs) ? rawTs : rawTs.replace(" ", "T") + "Z") : "";
                const timeStr = isoTs ? new Date(isoTs).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "";
                return `
                  <div class="hb-hist-row">
                    <div class="hb-hist-item">
                      ${getItemIconSVG(it.itemKey, 22, 1)}
                      <div>
                        <div class="hb-hist-name hb-rar-${escapeHtml(it.rarity || "common")}">${escapeHtml(it.itemName)} ×${it.quantity || 1}</div>
                        <div class="hb-hist-time">${escapeHtml(timeStr)} · ${it.openMode === "x10" ? "Mở ×10" : "Mở ×1"}</div>
                      </div>
                    </div>
                    <span class="hb-card-pill hb-rarity-pill-${escapeHtml(it.rarity || "common")}">${rarityLabel(it.rarity)}</span>
                  </div>
                `;
              }).join("")}
            </div>
          ` : `<div class="hb-hist-empty">Chưa có lịch sử mở rương.</div>`}
        </div>
      `;
    } catch (e) {
      body.innerHTML = `<div class="hb-hist-wrap"><div class="hb-hist-head"><span>Lịch sử quay thưởng</span><button type="button" class="button button-outline button-sm" onclick="document.getElementById('handbookChestHistoryModal').close()">Đóng</button></div><div class="hb-hist-empty">Không thể tải lịch sử.</div></div>`;
    }
  };

  function getBackpackItemsForTab(tab) {
    const data = hbState.data || {};
    const inv = Array.isArray(data.inventory) ? data.inventory : [];
    const list = inv
      .filter((it) => classifyBackpackItem(it) === tab)
      .map((it) => ({ ...it, _virtual: false }));

    if (tab === "utility") {
      const keys = Number(data.keysCount || 0);
      const rp = getCurrentRP(data);
      list.unshift(
        {id:-106,itemKey:"limited_ticket",name:"Vé hộp độc bản",quantity:data.collection?.limitedTickets||0,rarity:"legendary",desc:"Dùng cho hộp mù giới hạn. Vé còn lại được giữ qua kỳ mới.",_virtual:true},
        { id: -105, itemKey: "blind_ticket_virtual", name: "Vé hộp thường", quantity: Number(data.collection?.tickets || 0), rarity: "epic", desc: "Dùng cho Mây, Cà Rốt và Quýt.", _virtual: true },
        { id: -101, itemKey: "key_virtual", name: "Chìa khóa", quantity: keys, rarity: "rare", desc: "Dùng để mở Rương báu tại banner Giới hạn.", _virtual: true },
        { id: -103, itemKey: "rp_coin", name: "RP vàng", quantity: rp, rarity: "legendary", desc: "Dùng để mua đồ trang trí, vé hộp mù và chìa khóa tại Cửa hàng.", _virtual: true },
        { id: -104, itemKey: "red_rp_coin", name: "RP đỏ", quantity: getCurrentRedRP(data), rarity: "mythic", desc: "Đơn vị tri ân từ Thẻ thành viên RE:SEARCH. Có thể đổi sang RP vàng với tỷ lệ 1:1 tại Cửa hàng → Quy đổi.", _virtual: true }
      );
    }
    for (const item of list) {
      if (item.itemKey === "pet_claim") item.img = mayImage(item.meta.pet);
      if (item.itemKey === "shelf_claim") Object.assign(item,shelfInfo({key:item.meta.offerKey}));
    }
    return list;
  }

  function renderBackpackModalContent(preserveScroll = false) {
    const body = document.getElementById("hbBackpackBody");
    if (!body) return;
    const savedScrolls = preserveScroll ? {
      body: body.scrollTop,
      scene: body.querySelector(".fg-bag-scene")?.scrollTop || 0,
      left: body.querySelector(".fg-page.is-left")?.scrollTop || 0,
      grid: body.querySelector(".fg-slot-grid")?.scrollTop || 0
    } : null;
    const data = hbState.data || {};
    const keys = Number(data.keysCount || 0);
    const rp = getCurrentRP(data);
    const tab = hbState.backpackTab || "utility";
    const items = getBackpackItemsForTab(tab);

    let selectedId = hbState.backpackSelectedId;
    let selected = items.find((x) => x.id === selectedId);
    if (!selected && items.length) {
      selected = items[0];
      hbState.backpackSelectedId = selected.id;
    }

    const tabs = [
      { id: "utility", label: "Đa dụng", icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>` },
      { id: "arena", label: "Đấu trường", icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 17.5-11-11V3h3.5l11 11"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/></svg>` },
      { id: "shelf", label: "Kệ sách", icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>` },
      {id:"namecard",label:"Trang trí",icon:'<svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="3"/><circle cx="8" cy="12" r="2"/><path d="M13 10h6M13 14h5"/></svg>'}
    ];
    function icon(it){
      if(it.itemKey==="key_virtual")return SVG_ICONS.key(32);
      if(it.itemKey==="streak_shield")return SVG_ICONS.shield(32);
      if(["blind_ticket_virtual","limited_ticket"].includes(it.itemKey))return `<img class="may-icon" src="${ticketArt(it.itemKey==="limited_ticket")}" alt="">`;
      let img=it.img;
      if(["red_rp_coin","rp_coin"].includes(it.itemKey))img=it.itemKey==="red_rp_coin"?"/public/assets/points/rp-red.svg":"/public/assets/points/rp.svg?v=3d1";
      if(it.itemKey==="shop_decor"&&it.meta?.offerKey){
        img=shelfInfo({key:it.meta.offerKey,category:it.meta.category,kind:it.meta.kind,theme:it.meta.theme,name:it.meta.name}).img;
      }
      if((it.itemKey==="study_bg"||it.itemKey==="mythic_study_bg")&&it.meta?.imageUrl){
        img=it.meta.imageUrl;
      }
      if(it.itemKey==="trial_decor"&&it.meta?.itemId){
        const id=it.meta.itemId;
        img=it.meta.decorType==="frame"?"/frames/v2/"+id+".webp":"/covers/"+(id==="phep_mau_mua_dong"?"phepmaumuadong":id.replaceAll("_","-"))+".webp";
      }
      return img?`<img class="may-icon ${it.itemKey==="red_rp_coin"?"red":""}" src="${escapeHtml(img)}" alt="">`:getItemIconSVG(it.itemKey,32,it.level||1);
    }
    const usable=selected&&!selected._virtual&&/^(pet_claim|shelf_claim|double_|study_bg|mythic_study_bg|trial_decor|shop_decor)/.test(selected.itemKey)
      &&(selected.batches?.find(b=>!b.activated)||(!selected.activated&&selected));

    const activeTabObj = tabs.find(t => t.id === tab) || tabs[0];
    const binderHoles = Array.from({ length: 7 }, () => "<i></i>").join("");
    body.innerHTML = `<div class="fg-bag-scene">
      <header class="fg-bag-hud">
        <button type="button" class="fg-parchment-back" onclick="this.closest('dialog').close()" aria-label="Đóng kho vật phẩm">
          <span class="fg-back-arrow">◀</span>
          <strong>Kho vật phẩm</strong>
        </button>
        <div class="fg-hud-wallets"><span class="fg-wallet-pill"><img class="mb3d-ticket-mini" src="${ticketArt(true)}" alt="Vé hộp độc bản"><b>${data.collection?.limitedTickets||0}</b></span>
          <span class="fg-wallet-pill"><img class="mb3d-ticket-mini" src="${ticketArt(false)}" alt="Vé hộp thường" /> <b>${Number(data.collection?.tickets || 0)}</b></span>
          <span class="fg-wallet-pill">${SVG_ICONS.key(16)} <b>${keys}</b></span>
          <span class="fg-wallet-pill"><span class="hb-rp-dot">RP</span> <b>${rp.toLocaleString("vi-VN")}</b></span>
        </div>
      </header>
      <div class="fg-binder-wrap">
        <nav class="fg-index-tabs" aria-label="Phân loại kho vật phẩm">
          ${tabs.map(t => `<button type="button" class="fg-index-tab ${tab === t.id ? "is-active" : ""}" onclick="hbSelectBag('${t.id}')" aria-label="${t.label}">
            <span class="fg-tab-ico">${t.icon}</span>
          </button>`).join("")}
        </nav>
        <div class="fg-binder-cover">
          <div class="fg-fanned-pages" aria-hidden="true"></div>
          <div class="fg-page is-left">
            <div class="fg-page-topline">
              <span class="fg-cat-badge" aria-hidden="true">${activeTabObj.icon}</span>
              <span class="fg-star-rule" aria-hidden="true">★ ┄ ┄ ┄ ┄ ┄ ┄ ┄ ┄ ★</span>
            </div>
            <div class="fg-slot-grid">
              ${items.map(it => `<button type="button" class="fg-item-tile rarity-${escapeHtml(it.rarity || "common")} ${it === selected ? "is-selected" : ""}" title="${escapeHtml(it.name)}" onclick="hbSelectBag('${tab}',${Number(it.id)})">
                <div class="fg-tile-art">${icon(it)}</div>
                <span class="fg-tile-qty">${Number(it.quantity || 0).toLocaleString("vi-VN")}</span>
              </button>`).join("")}
            </div>
            ${items.length ? "" : `<div class="hb-book-empty">Chưa có vật phẩm trong ngăn này</div>`}
            <div class="fg-page-foot">
              <span class="fg-count-ribbon">✦ ${items.length} loại vật phẩm</span>
            </div>
            <span class="fg-dog-ear" aria-hidden="true"></span>
            <div class="fg-punch-holes is-right-edge" aria-hidden="true">${binderHoles}</div>
          </div>
          <div class="fg-page is-right">
            <div class="fg-punch-holes is-left-edge" aria-hidden="true">${binderHoles}</div>
            ${selected ? `<div class="fg-detail-card">
              <div class="fg-detail-top">
                <div class="fg-specimen-box rarity-${escapeHtml(selected.rarity || "common")}">
                  <div class="fg-specimen-art">${icon(selected)}</div>
                  <span class="fg-specimen-qty">${Number(selected.quantity || 0).toLocaleString("vi-VN")}</span>
                </div>
                <div class="fg-specimen-copy">
                  <span class="fg-rar-tag rarity-${escapeHtml(selected.rarity || "common")}">${rarityLabel(selected.rarity)}</span>
                  <h3 class="fg-specimen-name">${escapeHtml(selected.name)}</h3>
                  <p class="fg-specimen-desc">${escapeHtml(selected.desc || "Vật phẩm sưu tầm trong hành trình RE:SEARCH.")}</p>
                </div>
              </div>
              <div class="fg-meta-strip">
                <span>Số lượng: <b>${Number(selected.quantity || 0).toLocaleString("vi-VN")}</b>${selected.expiresAt ? ` · ${selected.discount && selected.batches?.length>1?"Hạn gần nhất":"Hạn"}: <b>${escapeHtml(formatDurationRemaining(selected.expiresAt))}</b>` : ""}</span>
              </div>
              <div class="fg-detail-cta">
                ${usable ? `<button type="button" class="fg-action-pill" onclick="hbUseInventoryItem(${usable.id})">Kích hoạt</button>` : ""}
                ${selected.itemKey === "ngoc_luu_thuy" ? `<button type="button" class="fg-action-pill" onclick="document.getElementById('handbookBackpackModal').close();hbOpenExchangeModal('rotating');">Đổi thưởng</button>` : ""}
                ${selected.itemKey === "mythic_mushroom" ? `<button type="button" class="fg-action-pill" onclick="document.getElementById('handbookBackpackModal').close();hbOpenExchangeModal('classic');">Đổi thưởng</button>` : ""}
                ${selected.itemKey === "red_rp_coin" ? `<button type="button" class="fg-action-pill" onclick="document.getElementById('handbookBackpackModal').close();hbOpenShopModal('tickets')">Đổi sang RP vàng</button>` : ""}
              </div>
            </div>` : `<div class="hb-book-empty">Chọn một vật phẩm ở trang trái để xem chi tiết</div>`}
          </div>
        </div>
      </div>
    </div>`;
    if (savedScrolls) {
      body.scrollTop = savedScrolls.body;
      const sceneEl = body.querySelector(".fg-bag-scene");
      const leftEl = body.querySelector(".fg-page.is-left");
      const gridEl = body.querySelector(".fg-slot-grid");
      if (sceneEl) sceneEl.scrollTop = savedScrolls.scene;
      if (leftEl) leftEl.scrollTop = savedScrolls.left;
      if (gridEl) gridEl.scrollTop = savedScrolls.grid;
    }
  }
  window.hbSelectBag=(tab,id)=>{
    const sameTab = hbState.backpackTab === tab;
    hbState.backpackTab=tab;
    hbState.backpackSelectedId=id;
    renderBackpackModalContent(sameTab);
  };
  window.hbOpenBackpackModal=async function(tab="utility"){
    if(!hbState.data)await loadHandbookState(true);
    window.hbSelectBag(tab);
    document.getElementById("handbookBackpackModal").showModal();
  };

  function renderShopModalContent(tab){
    const body=document.getElementById("hbShopBody");
    if (!body) return;
    const data=hbState.data||{};
    const keys=Number(data.keysCount||0),rp=getCurrentRP(data),redRp=getCurrentRedRP(data);
    const ms=data.membership||{},cfg=ms.config||{},isAdmin=window.session?.role==="admin";
    const validShopTabs = ["sale", "study", "library", "studio", "support", "tickets", "cart"];
    const cart = hbState.shopCart || {};
    const tickets = Number(data.collection?.tickets || 0);
    const exchangeOffers = [
      { key: "__ex_ticket", name: "Vé hộp thường", price: data.collection?.blindTicketRpPrice || 120, currency: "gold", rarity: "epic", qty: tickets, isExchangeTicket: true },
      { key: "__ex_limited", name: "Vé hộp độc bản", price: data.collection?.blindTicketRpPrice || 120, currency: "gold", rarity: "legendary", qty: data.collection?.limitedTickets || 0, isExchangeTicket: true },
      { key: "__ex_key", name: "Chìa khóa", price: 50, currency: "gold", rarity: "rare", qty: keys, isExchangeKey: true },
      { key: "__ex_rp_gold", name: "RP vàng", price: 1, currency: "red", rarity: "legendary", qty: rp, isExchangeRpGold: true }
    ];
    const allShopPool = [...(data.collection?.offers || []), ...exchangeOffers, ...(data.collection?.dailySale?.items || [])];
    const cartEntries = Object.entries(cart).filter(([, q]) => q > 0).map(([k, q]) => {
      const offer = allShopPool.find(o => (o.saleKey || o.key) === k);
      return offer ? { offer, qty: q } : null;
    }).filter(Boolean);
    const subtotal = cartEntries.filter(x => x.offer.currency !== "red").reduce((s, x) => s + x.offer.price * x.qty, 0);
    const eligibleRp = cartEntries.reduce((sum, { offer, qty }) =>
      offer.key.startsWith("__ex_") ? sum : sum + offer.price * qty, 0);
    const vouchers = (data.inventory || [])
      .filter(v => v.discount && v.quantity > 0 && Date.parse(v.expiresAt) > Date.now())
      .sort((a, b) => {
        const aOk = eligibleRp >= a.minimum ? 1 : 0;
        const bOk = eligibleRp >= b.minimum ? 1 : 0;
        if (aOk !== bOk) return bOk - aOk;
        return aOk ? (b.discount - a.discount) : (a.minimum - b.minimum);
      });
    const bestVoucher = vouchers.find(v => eligibleRp >= v.minimum) || null;
    let selected = null;
    if (hbState.voucherManual) {
      selected = vouchers.find(v => v.itemKey === hbState.voucher && eligibleRp >= v.minimum) || null;
      if (!selected) hbState.voucher = "";
    } else {
      selected = bestVoucher;
      hbState.voucher = selected ? selected.itemKey : "";
    }
    const cartGoldTotal = Math.max(0, subtotal - (selected?.discount || 0));
    const cartRedTotal = cartEntries.filter(x => x.offer.currency === "red").reduce((s, x) => s + x.offer.price * x.qty, 0);
    const cartCount = cartEntries.reduce((s, x) => s + x.qty, 0);
    const canAffordCart = rp >= cartGoldTotal && redRp >= cartRedTotal;
    const libSubTabs = [
      { id: "plant", label: "Chậu cây" },
      { id: "decor", label: "Vật để bàn" },
      { id: "pet", label: "Thú cưng" },
      { id: "wood", label: "Gỗ" },
      { id: "trim", label: "Dải trang trí" },
      { id: "bookmark", label: "Bookmark" },
      { id: "tiers", label: "Tầng kệ" }
    ];
    const studioTabs = [{id:"ring",label:"Viền avatar"},{id:"cover",label:"Ảnh bìa thẻ tên"}];
    const studySubTabs = [{ id: "clock", label: "Đồng hồ" }, {id:"wallpaper",label:"Hình nền Phòng học"}];
    // Map legacy tab names gracefully
    let resolvedMain = tab;
    let resolvedSub = null;
    if (["plant", "lamp", "decor", "pet", "wood", "trim", "bookmark", "tiers", "shelf"].includes(tab)) {
      resolvedMain = "library";
      resolvedSub = tab === "lamp" ? "decor" : tab === "shelf" ? "plant" : tab;
    } else if (tab === "clock" || tab === "wallpaper") {
      resolvedMain = "study";
      resolvedSub = tab;
    }
    const activeMain = hbState.shopTab = validShopTabs.includes(resolvedMain) ? resolvedMain : "library";
    if (activeMain === "library") {
      hbState.shopLibSub = resolvedSub || (libSubTabs.some(x => x.id === hbState.shopLibSub) ? hbState.shopLibSub : "plant");
    } else if (activeMain === "study") {
      hbState.shopStudySub = resolvedSub || hbState.shopStudySub || "clock";
    }
    const activeTab = activeMain === "studio" ? (hbState.shopStudioSub || "ring") : activeMain === "library" ? hbState.shopLibSub : activeMain === "study" ? hbState.shopStudySub : activeMain;
    const preserveShopScroll = hbState.lastRenderedShopTab === activeTab;
    hbState.lastRenderedShopTab = activeTab;
    const savedTabsScroll = {
      top: body.querySelector(".anime-shop-tabs")?.scrollTop || 0,
      left: body.querySelector(".anime-shop-tabs")?.scrollLeft || 0,
      subLeft: body.querySelector(".anime-mobile-subtabs")?.scrollLeft || 0
    };
    const savedStageScrolls = preserveShopScroll ? {
      body: body.scrollTop,
      stage: body.querySelector(".anime-shop-stage")?.scrollTop || 0,
      frame: body.querySelector(".swc-frame")?.scrollTop || 0,
      catalog: body.querySelector(".shop-fullwidth-catalog")?.scrollTop || 0,
      cartList: body.querySelector(".shop-cart-items-list")?.scrollTop || 0,
      voucherGrid: body.querySelector(".shop-voucher-grid")?.scrollTop || 0
    } : null;

    const topSideTabs = [
      { id: "sale", label: "Giảm giá" },
      { id: "studio", label: "Trang trí Thẻ tên" },
      { id: "study", label: "Trang trí Phòng học" },
      { id: "library", label: "Trang trí Thư viện" }
    ];
    const bottomSideTabs = [
      { id: "cart", label: "Giỏ hàng", badge: cartCount },
      { id: "support", label: "Thẻ thành viên" },
      { id: "tickets", label: "Quy đổi" }
    ];
    const subNavHtml = "";
    const renderNestedSub = (parentId, list) => activeMain === parentId
      ? `<div class="anime-subtabs-list">${list.map(s => `<button type="button" class="anime-subtab-item ${activeTab === s.id ? "is-active" : ""}" onclick="hbSelectShopSub('${s.id}')">${s.label}</button>`).join("")}</div>`
      : "";
    const activeSubList = activeMain === "studio" ? studioTabs : activeMain === "library" ? libSubTabs : activeMain === "study" ? studySubTabs : null;
    const mobileSubNavHtml = activeSubList
      ? `<div class="anime-mobile-subtabs" role="tablist" aria-label="Danh mục con">${activeSubList.map(s => `<button type="button" class="anime-subtab-item ${activeTab === s.id ? "is-active" : ""}" onclick="hbSelectShopSub('${s.id}')">${s.label}</button>`).join("")}</div>`
      : "";

    let stageHtml = "";
    if (activeTab === "sale") {
      stageHtml = saleTray(data.collection?.dailySale);
    } else if (activeTab === "support") {
      const pending = ms.pendingOrder;
      const viewMode = hbState.shopSupportView || "card";
      if (viewMode === "qr" && pending) {
        const isReported = pending.status === "paid_reported";
        stageHtml = `
          <div class="hb-ms-panel">
            <div class="hb-ms-qr-layout">
              <div class="hb-ms-qr-box">
                ${pending.qrUrl?`<img src="${escapeHtml(pending.qrUrl)}" alt="Mã VietQR chuyển khoản" />`:"Đơn thử nghiệm · Không chuyển tiền"}
              </div>
              <div class="hb-ms-qr-info">
                <span class="hb-ms-badge">${isReported ? "Đã gửi yêu cầu hỗ trợ" : (cfg.autoApproveEnabled ? "Tự động kích hoạt sau chuyển khoản" : "Chuyển khoản VietQR")}</span>
                <h3>${escapeHtml(cfg.name || "Thẻ hội viên RE:SEARCH")}</h3>
                <div class="hb-ms-bank-rows">
                  <div><span>Ngân hàng</span><b>${escapeHtml(cfg.bankName || "MB Bank")}</b></div>
                  <div><span>Số tài khoản</span><b>${escapeHtml(cfg.accountNo || "")}</b></div>
                  <div><span>Chủ tài khoản</span><b>${escapeHtml(cfg.accountName || "")}</b></div>
                  <div><span>Số tiền</span><b>${Number(pending.amountVnd || cfg.amountVnd || 59000).toLocaleString("vi-VN")}đ</b></div>
                  <div><span>Nội dung</span><b class="hb-ms-code">${escapeHtml(pending.transferCode)}</b></div>
                </div>
                <p class="hb-ms-note">Khoản chuyển là đóng góp tự nguyện nhằm duy trì RE:SEARCH, không nhằm mục đích thương mại vật phẩm ảo.</p>
                <div class="hb-ms-qr-actions">
                  <button type="button" class="hb-ms-btn is-secondary" onclick="hbReportUnreceivedSupportOrder(${pending.id})">Chưa nhận được</button>
                  <button type="button" class="hb-ms-btn is-ghost" onclick="hbCancelSupportOrder(${pending.id})">Hủy</button>
                  <button type="button" class="hb-ms-btn is-ghost" onclick="hbSetShopSupportView('card')">Quay lại</button>
                </div>
              </div>
            </div>
          </div>
        `;
      } else if (viewMode === "convert") {
        stageHtml = `
          <div class="hb-ms-panel">
            <div class="hb-ms-subcard">
              <h3>Đổi RP đỏ sang RP vàng</h3>
              <div class="hb-ms-rate-line">Tỷ lệ cố định: <b>1 RP đỏ = 1 RP vàng</b></div>
              <div class="hb-ms-balance-row">
                <span><span class="hb-rp-dot is-red">RP</span> RP đỏ hiện có: <b>${redRp.toLocaleString("vi-VN")}</b></span>
                <span><span class="hb-rp-dot">RP</span> RP vàng hiện có: <b>${rp.toLocaleString("vi-VN")}</b></span>
              </div>
              <div class="hb-ms-convert-form">
                <input type="number" id="hbConvertRedRpInput" min="1" max="${Math.max(1, redRp)}" value="${redRp > 0 ? Math.min(55, redRp) : ""}" placeholder="Nhập số RP đỏ" ${redRp <= 0 ? "disabled" : ""} />
                <button type="button" class="hb-ms-btn is-primary" onclick="hbConvertRedRp()" ${redRp <= 0 ? "disabled" : ""}>Đổi ngay</button>
                <button type="button" class="hb-ms-btn is-ghost" onclick="hbSetShopSupportView('card')">Quay lại</button>
              </div>
            </div>
          </div>
        `;
      } else if (viewMode === "policy") {
        stageHtml = `
          <div class="hb-ms-panel">
            <div class="hb-ms-subcard">
              <h3>Cam kết minh bạch</h3>
              <ul class="hb-ms-policy-list">
                <li>Khoản đóng góp cho <b>Thẻ hội viên RE:SEARCH</b> là hành động tự nguyện ủng hộ chi phí máy chủ và phát triển cộng đồng học thuật RE:SEARCH.</li>
                <li><b>RP đỏ</b> và <b>XP</b> đi kèm là quà tri ân kỹ thuật số, <b>không nhằm mục đích thương mại vật phẩm ảo</b>.</li>
                <li>RP đỏ chỉ có thể quy đổi 1 chiều sang RP vàng (1:1), không quy đổi ngược ra tiền mặt và không chuyển nhượng giữa các tài khoản.</li>
                <li>Ngày kích hoạt được tính là ngày đầu tiên. Khi bạn quay lại, hệ thống cộng bù các ngày vắng, kể cả khi thẻ đã hết hạn. Mỗi thẻ cộng đủ 2.000 RP đỏ và 3.000 XP.</li>
              </ul>
              <button type="button" class="hb-ms-btn is-ghost" onclick="hbSetShopSupportView('card')">Quay lại</button>
            </div>
          </div>
        `;
      } else if (viewMode === "admin" && isAdmin) {
        const rows = Array.isArray(hbState.adminSupportOrders) ? hbState.adminSupportOrders : [];
        stageHtml = `
          <div class="hb-ms-panel">
            <div class="hb-ms-subcard is-wide">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <h3>Duyệt đơn ủng hộ (${rows.length})</h3>
                <button type="button" class="hb-ms-btn is-ghost" onclick="hbSetShopSupportView('card')">Quay lại</button>
              </div>
              <div class="hb-ms-admin-list">
                ${rows.length ? rows.map((o) => `
                  <div class="hb-ms-admin-row">
                    <div>
                      <b>${escapeHtml(o.transferCode)}</b> · ${escapeHtml(o.displayName || "")} (${Number(o.amountVnd || 0).toLocaleString("vi-VN")}đ)
                      <div class="hb-ms-admin-sub">${escapeHtml(o.email || "")} · Trạng thái: <b>${escapeHtml(o.status)}</b></div>
                    </div>
                    ${["pending", "paid_reported"].includes(o.status) ? `
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="hb-ms-btn is-primary" onclick="hbAdminReviewSupportOrder(${o.id}, 'approve')">Duyệt</button>
                        <button type="button" class="hb-ms-btn is-ghost" onclick="hbAdminReviewSupportOrder(${o.id}, 'reject')">Từ chối</button>
                      </div>
                    ` : ""}
                  </div>
                `).join("") : `<div class="hb-hist-empty">Chưa có đơn nào.</div>`}
              </div>
            </div>
          </div>
        `;
      } else {
        stageHtml = `
          <div class="anime-pass-wrap">
            <div class="anime-pass-board">
              <header class="apb-header">
                <span class="apb-days-tag">${ms.isActive ? `Đang hiệu lực · Còn <b>${ms.daysRemaining} ngày</b>` : `Thời hạn hiệu lực · <b>30 ngày</b>`}</span>
                <h2 class="apb-title">✦ ${escapeHtml(cfg.name || "Thẻ hội viên RE:SEARCH")} ✦</h2>
              </header>
              <div class="apb-body">
                <div class="apb-visual-collage">
                  <span class="apb-sparkle is-s1" aria-hidden="true">✦</span>
                  <span class="apb-sparkle is-s2" aria-hidden="true">✦</span>
                  <div class="apb-gift-box rose-pass" role="img" aria-label="Thẻ hội viên RE:SEARCH Hồng ngọc">
                    <img class="pass-logo" src="/public/assets/logodark.webp" alt="">
                    <strong>RE:SEARCH</strong>
                    <img class="pass-gem" src="/public/assets/banners/rose-brooch.webp" alt="">
                    <span>HỘI VIÊN</span>
                  </div>
                  <div class="apb-price-sticker">${Number(cfg.amountVnd || 59000).toLocaleString("vi-VN")}đ</div>
                  <div class="apb-info-links">
                    <button type="button" class="apb-info-btn" onclick="hbSetShopSupportView('policy')">ⓘ Minh bạch</button>
                    ${isAdmin ? `<button type="button" class="apb-info-btn" onclick="hbLoadAdminSupportOrders()">Duyệt đơn</button>` : ""}
                  </div>
                </div>
                <div class="apb-perks-col">
                  <div class="apb-perk-block">
                    <span class="apb-perk-label">Nhận ngay khi kích hoạt</span>
                    <div class="apb-perk-val"><span class="hb-rp-dot is-red">RP</span> <strong>×${Number(cfg.instantRedRp || 350).toLocaleString("vi-VN")}</strong></div>
                  </div>
                  <div class="apb-perk-block">
                    <span class="apb-perk-label">Nhận mỗi ngày (tự động cộng bù)</span>
                    <div class="apb-perk-val"><span class="hb-rp-dot is-red">RP</span> <strong>×${Number(cfg.dailyRedRp || 55)}</strong> <small>+</small> <img class="apb-xp-ico" src="/public/assets/points/xp.svg" alt="XP" /> <strong>×${Number(cfg.dailyXp || 100)}</strong></div>
                  </div>
                  <span class="apb-perk-label">Khung thẻ Hồng ngọc trong thời hạn hội viên</span>
                  <p class="apb-total-note">※ Hiệu lực 30 ngày · Tổng cộng nhận tối đa <b>2.000 RP đỏ</b> &amp; <b>3.000</b> <img class="apb-xp-ico is-inline" src="/public/assets/points/xp.svg" alt="XP" /></p>
                  <button type="button" class="apb-buy-cta" onclick="hbStartSupportOrder()">${pending ? "Xem mã QR" : "Tham gia"}</button>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    } else if (activeTab === "tiers") {
      const col = data.collection || {};
      const lv = Number(col.level || data.progression?.level || 1);
      const freeLevels = col.freeShelfLevels || [16, 28, 45, 65];
      const maxAllowed = Number(col.maxShelvesAllowed || 1);
      const canBuyExtra = Number(col.freeTierCount || 1) >= 5;
      const tierCards = [
        { num: 1, label: "Tầng kệ 1", state: "Có sẵn", unlocked: true },
        ...freeLevels.map((req, idx) => ({
          num: idx + 2,
          label: `Tầng kệ ${idx + 2}`,
          state: lv >= req ? "Đã mở" : `Miễn phí · Cấp ${req}`,
          unlocked: lv >= req
        }))
      ];
      stageHtml = `<div class="shop-wood-cabinet">
        <div class="swc-hanging-sign"><span>TẦNG KỆ</span></div>
        <div class="swc-frame">
          <div class="shop-shelf-row">
            <div class="shop-tiers-grid">
              ${tierCards.map(t => `<div class="shop-tier-card ${t.unlocked ? "is-unlocked" : ""}">
                <div class="shop-tier-num">${t.num}</div>
                <b>${t.label}</b>
                <small>${t.state}</small>
              </div>`).join("")}
            </div>
            <div class="shop-shelf-plank" aria-hidden="true"></div>
          </div>
          <div class="shop-extra-tier-box">
            <div>
              <h3>Mở thêm tầng kệ (${maxAllowed} tầng hiện có)</h3>
              <small>Sau khi mở đủ 5 tầng miễn phí ở cấp 65, mỗi tầng thêm có giá <b>500 RP vàng</b>.</small>
            </div>
            <button type="button" class="swc-buy-plank" onclick="hbCollect('buy_extra_tier')" ${canBuyExtra && rp >= 500 ? "" : "disabled"}>
              <span class="hb-rp-dot">RP</span> <b>500 · Mở thêm</b>
            </button>
          </div>
        </div>
      </div>`;
    } else if (activeTab === "cart") {
      const renderCartThumb = (o) => {
        const info = o.isExchangeKey
          ? { isExKey: true }
          : o.isExchangeTicket
          ? { isExTicket: true }
          : o.isExchangeRpGold
          ? { isExRpGold: true }
          : shelfInfo(o);
        if (o.category === "studio" || o.category === "wallpaper") {
          return `<img class="shop-cart-thumb is-studio" src="${info.img}" alt="${escapeHtml(o.name)}" />`;
        }
        if (info.isExKey) return `<div class="shop-cart-thumb-art">${SVG_ICONS.key(42)}</div>`;
        if (info.isExTicket) return `<img class="shop-cart-thumb" src="${ticketArt(o.key === "__ex_limited")}" alt="${escapeHtml(o.name)}" />`;
        if (info.isExRpGold) return `<img class="shop-cart-thumb" src="/public/assets/points/rp.svg?v=3d1" alt="RP vàng" />`;
        if (info.isClock) return `<div class="shop-cart-thumb-art">${window.buildStudyClockSvg ? window.buildStudyClockSvg(info.clockId, "cartClk_" + o.key) : ""}</div>`;
        return `<img class="shop-cart-thumb" src="${info.img}" alt="${escapeHtml(o.name || info.name)}" />`;
      };
      stageHtml = `<div class="shop-wood-cabinet is-cart-cabinet">
        <div class="swc-hanging-sign"><span>GIỎ HÀNG</span></div>
        <div class="swc-frame">
          ${cartEntries.length === 0 ? `<div class="shop-cart-empty">
            <div class="shop-cart-empty-ico" aria-hidden="true">
              <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
            </div>
            <h3>Giỏ hàng đang trống</h3>
            <p>Thêm vật phẩm trang trí hoặc vé hộp mù để thanh toán cùng lúc.</p>
            <button type="button" class="swc-buy-plank" onclick="hbSelectShopTab('library')"><b>Mua sắm ngay</b></button>
          </div>` : `<div class="shop-cart-page">
            <div class="shop-cart-items-col">
              <div class="shop-cart-sec-head">
                <h3>Vật phẩm đã chọn (${cartCount})</h3>
                <button type="button" class="shop-cart-clear-btn" onclick="hbCartClear()">Xóa tất cả</button>
              </div>
              <div class="shop-cart-items-list">
                ${cartEntries.map(({ offer, qty }) => {
                  const label = offer.name || shelfInfo(offer).name;
                  const isRed = offer.currency === "red";
                  const isSingle = !!offer.saleKey || ["clock", "studio", "wallpaper"].includes(offer.category);
                  const isExcluded = offer.key.startsWith("__ex_");
                  const lineTotal = offer.price * qty;
                  return `<div class="shop-cart-row">
                    <div class="shop-cart-row-thumb">${renderCartThumb(offer)}</div>
                    <div class="shop-cart-row-info">
                      <b>${escapeHtml(label)}</b>
                      ${offer.saleKey ? `<small>Giảm ${saleLabelPercent(offer)}% <del>${offer.originalPrice} RP</del></small>` : ""}
                      <div class="shop-cart-row-meta">
                        <span class="shop-cart-unit"><span class="hb-rp-dot ${isRed ? "is-red" : ""}">RP</span> ${Number(offer.price).toLocaleString("vi-VN")}</span>
                        ${isExcluded ? `<span class="shop-cart-no-voucher">Không áp dụng phiếu giảm giá</span>` : ""}
                      </div>
                    </div>
                    <div class="shop-cart-row-ctrl">
                      <button type="button" class="shop-qty-btn" onclick="hbCartDelta('${offer.saleKey || offer.key}', -1)" aria-label="Giảm">−</button>
                      <input type="number" min="1" ${isSingle ? 'max="1" readonly' : ""} value="${qty}" onchange="hbCartSet('${offer.saleKey || offer.key}', this.value)" aria-label="Số lượng" />
                      ${isSingle ? "" : `<button type="button" class="shop-qty-btn" onclick="hbCartDelta('${offer.saleKey || offer.key}', 1)" aria-label="Tăng">+</button>
                      <button type="button" class="shop-qty-btn is-step" onclick="hbCartAdd('${offer.saleKey || offer.key}', 10)">+10</button>`}
                      ${isRed && redRp > 0 ? `<button type="button" class="shop-qty-btn is-step" onclick="hbCartSet('${offer.saleKey || offer.key}', ${redRp})">Tất cả</button>` : ""}
                    </div>
                    <div class="shop-cart-row-total">
                      <span class="hb-rp-dot ${isRed ? "is-red" : ""}">RP</span>
                      <b>${lineTotal.toLocaleString("vi-VN")}</b>
                    </div>
                    <button type="button" class="shop-cart-row-del" onclick="hbCartSet('${offer.saleKey || offer.key}', 0)" aria-label="Xóa vật phẩm">×</button>
                  </div>`;
                }).join("")}
              </div>
            </div>
            <div class="shop-cart-summary-col">
              <div class="shop-voucher-box">
                <div class="shop-cart-sec-head">
                  <h3>Phiếu giảm giá</h3>
                  ${bestVoucher && selected !== bestVoucher ? `<button type="button" class="shop-voucher-auto-btn" onclick="hbPickBestVoucher('${escapeHtml(bestVoucher.itemKey)}')">Chọn tối ưu</button>` : ""}
                </div>
                ${eligibleRp > 0 && eligibleRp < subtotal ? `<div class="shop-voucher-scope">Áp dụng trên ${eligibleRp.toLocaleString("vi-VN")} RP đủ điều kiện</div>` : ""}
                ${eligibleRp === 0
                  ? `<div class="shop-voucher-empty">Phiếu giảm giá không áp dụng cho mục Quy đổi.</div>`
                  : vouchers.length === 0
                  ? `<div class="shop-voucher-empty">Bạn chưa có phiếu giảm giá khả dụng.</div>`
                  : `<div class="shop-voucher-grid">
                      ${vouchers.map(v => {
                        const isEligible = eligibleRp >= v.minimum;
                        const isSelected = selected === v;
                        const isBest = bestVoucher === v;
                        const missing = Math.max(0, v.minimum - eligibleRp);
                        return `<button type="button" class="shop-voucher-card rarity-${escapeHtml(v.rarity || "common")} ${isSelected ? "is-selected" : ""} ${isEligible ? "" : "is-locked"}" ${isEligible ? `onclick="hbChooseVoucher('${escapeHtml(v.itemKey)}')"` : "disabled"}>
                          <div class="sv-art">${getItemIconSVG(v.itemKey, 46)}</div>
                          <div class="sv-body">
                            <div class="sv-top">
                              <b>Giảm ${v.discount.toLocaleString("vi-VN")} RP</b>
                              ${isBest ? `<span class="sv-badge is-best">Tốt nhất</span>` : `<span class="sv-qty">×${v.quantity}</span>`}
                            </div>
                            <span class="sv-cond">Đơn từ ${v.minimum.toLocaleString("vi-VN")} RP</span>
                            ${isEligible
                              ? `<span class="sv-exp">Còn ${escapeHtml(formatDurationRemaining(v.expiresAt))}</span>`
                              : `<span class="sv-shortfall">Thiếu ${missing.toLocaleString("vi-VN")} RP</span>`}
                          </div>
                        </button>`;
                      }).join("")}
                    </div>`}
              </div>
              <div class="shop-checkout-box">
                <div class="shop-checkout-line">
                  <span>Tạm tính</span>
                  <div class="shop-checkout-vals">
                    ${subtotal > 0 ? `<span class="shop-cart-sum"><span class="hb-rp-dot">RP</span> <b>${subtotal.toLocaleString("vi-VN")}</b></span>` : ""}
                    ${cartRedTotal > 0 ? `<span class="shop-cart-sum"><span class="hb-rp-dot is-red">RP</span> <b>${cartRedTotal.toLocaleString("vi-VN")}</b></span>` : ""}
                  </div>
                </div>
                ${selected ? `<div class="shop-checkout-line is-discount">
                  <span>Phiếu giảm giá</span>
                  <b>−${selected.discount.toLocaleString("vi-VN")} RP</b>
                </div>` : ""}
                <div class="shop-checkout-line is-total">
                  <span>Tổng thanh toán</span>
                  <div class="shop-checkout-vals">
                    ${(cartGoldTotal > 0 || cartRedTotal === 0) ? `<span class="shop-cart-sum"><span class="hb-rp-dot">RP</span> <b>${cartGoldTotal.toLocaleString("vi-VN")}</b></span>` : ""}
                    ${cartRedTotal > 0 ? `<span class="shop-cart-sum"><span class="hb-rp-dot is-red">RP</span> <b>${cartRedTotal.toLocaleString("vi-VN")}</b></span>` : ""}
                  </div>
                </div>
                <button type="button" class="swc-buy-plank shop-checkout-cta" onclick="hbCartCheckout()" ${canAffordCart ? "" : "disabled"}><b>Thanh toán</b></button>
                ${canAffordCart ? "" : `<div class="shop-cart-warn">Số dư RP chưa đủ để thanh toán.</div>`}
              </div>
            </div>
          </div>`}
        </div>
      </div>`;
    } else {
      const catMap = { wallpaper: ["wallpaper"], plant: ["plant"], decor: ["decor", "lamp"], pet: ["pet"], wood: ["wood"], trim: ["trim"], bookmark: ["bookmark"], clock: ["clock"] };
      const offers = activeTab === "tickets"
        ? exchangeOffers
        : (data.collection?.offers || []).filter(o => !o.starter && (activeMain === "studio" ? o.category === "studio" && o.kind === activeTab : (catMap[activeTab] || ["decor"]).includes(o.category)));
      const allLabels = { wallpaper: "HÌNH NỀN PHÒNG HỌC", ring: "VIỀN AVATAR", cover: "ẢNH BÌA THẺ TÊN", plant: "CHẬU CÂY", decor: "VẬT ĐỂ BÀN", pet: "THÚ CƯNG", wood: "GỖ", trim: "DẢI TRANG TRÍ", bookmark: "BOOKMARK", clock: "ĐỒNG HỒ", tiers: "TẦNG KỆ", tickets: "QUY ĐỔI" };
      const activeTabLabel = allLabels[activeTab] || "CỬA HÀNG";

      const isWoodTab = activeTab === "wood" || activeTab === "trim";
      const rows = [];
      for (let i = 0; i < offers.length; i += 3) rows.push(offers.slice(i, i + 3));

      const renderOfferVisual = (o, idPrefix = "shopClk_") => {
        const info = o.isExchangeKey
          ? { name: o.name, isExKey: true }
          : o.isExchangeTicket
          ? { name: o.name, isExTicket: true }
          : o.isExchangeRpGold
          ? { name: o.name, isExRpGold: true }
          : shelfInfo(o);
        const visualHtml = o.category === "studio" || o.category === "wallpaper"
          ? `<img class="studio-product is-${o.kind || "cover"}" src="${info.img}" alt="${escapeHtml(o.name)}">`
          : info.isExKey
          ? `<div class="shop-ticket-art">${SVG_ICONS.key(84)}</div>`
          : info.isExTicket
          ? `<div class="shop-ticket-art"><img src="${ticketArt(o.key==="__ex_limited")}" alt="${escapeHtml(o.name)}" class="shop-ticket-img" /></div>`
          : info.isExRpGold
          ? `<div class="shop-ticket-art"><img src="/public/assets/points/rp.svg?v=3d1" alt="RP vàng" class="shop-gold-rp-model" /></div>`
          : info.isClock
          ? `<div class="shop-clock-model is-${info.clockCls}">${window.buildStudyClockSvg ? window.buildStudyClockSvg(info.clockId, idPrefix + o.key) : ""}<span class="shop-clock-time">25:00</span></div>`
          : info.isBookmark
          ? (info.bmCutout
              ? `<img class="shop-bm-cutout" src="${info.img}" alt="${escapeHtml(info.name)}" />`
              : `<div class="shop-bm-model"><img src="${info.img}" alt="${escapeHtml(info.name)}" /><span class="shop-bm-tassel" aria-hidden="true"></span></div>`)
          : `<img class="shop-prod-model" src="${info.img}" alt="${escapeHtml(info.name)}" />`;
        return { info, visualHtml };
      };

      const renderOfferBuyBtn = (o) => {
        const inCart = Number(cart[o.key] || 0);
        const isRed = o.currency === "red";
        const isPermanentOwned = ["clock","studio","wallpaper"].includes(o.category) && (Number(o.qty || 0) > 0 || Boolean(o.inBag));
        if (isPermanentOwned) {
          return `<button type="button" class="swc-buy-plank" disabled><b>${o.inBag && Number(o.qty || 0) <= 0 ? "Trong kho" : "Đã sở hữu"}</b></button>`;
        }
        return `<button type="button" class="swc-buy-plank ${isRed ? "is-red-price" : ""}" onclick="hbCartAdd('${o.key}')" ${["clock","studio","wallpaper"].includes(o.category) && inCart >= 1 ? "disabled" : ""}>
          <span class="hb-rp-dot ${isRed ? "is-red" : ""}">RP</span>
          <b>${Number(o.price).toLocaleString("vi-VN")}${inCart > 0 ? ` (+${inCart})` : ""}</b>
        </button>`;
      };

      const woodListHtml = `<div class="shop-fullwidth-catalog">
        ${offers.map(o => {
          const info = shelfInfo(o);
          const inCart = Number(cart[o.key] || 0);
          const isWoodItem = o.category === "wood";
          const isBookTree = o.key === "book_tree";
          return `<div class="shop-fw-row rarity-${escapeHtml(o.rarity || "common")}">
            <div class="shop-fw-head">
              <div class="shop-fw-title">
                <span class="shop-rar-dot ${escapeHtml(o.rarity || "common")}">${rarityLabel(o.rarity || "common")}</span>
                <b>${escapeHtml(info.name)}</b>
                ${o.qty > 0 ? `<span class="shop-owned-tag">Đang có: ${Number(o.qty).toLocaleString("vi-VN")}</span>` : ""}
              </div>
              <button type="button" class="swc-buy-plank" onclick="hbCartAdd('${o.key}')">
                <span class="hb-rp-dot">RP</span>
                <b>${Number(o.price).toLocaleString("vi-VN")}${inCart > 0 ? ` (+${inCart})` : ""}</b>
              </button>
            </div>
            <div class="shop-fw-preview ${isWoodItem ? "is-wood-bay" : isBookTree ? "is-vertical-decor" : "is-trim-strip"}">
              <img src="${info.img}" alt="${escapeHtml(info.name)}" />
            </div>
          </div>`;
        }).join("")}
      </div>`;

      const isWideMobileTab = activeTab === "cover" || activeTab === "wallpaper";
      const mobileGridHtml = `<div class="shop-mobile-grid ${isWideMobileTab ? "is-wide-cards" : ""}">
        ${offers.map(o => {
          const { info, visualHtml } = renderOfferVisual(o, "shopClkM_");
          const prodName = o.name || info.name;
          const ownedTag = o.qty > 0
            ? (["clock","studio","wallpaper"].includes(o.category) ? "Vĩnh viễn" : `Có: ${Number(o.qty).toLocaleString("vi-VN")}`)
            : (o.inBag ? "Trong kho" : "");
          return `<div class="shop-m-card rarity-${escapeHtml(o.rarity || "common")}">
            <div class="shop-m-head">
              <span class="shop-rar-dot ${escapeHtml(o.rarity || "common")}">${rarityLabel(o.rarity || "common")}</span>
              ${ownedTag ? `<span class="shop-owned-tag">${escapeHtml(ownedTag)}</span>` : ""}
            </div>
            <div class="shop-m-stage">
              <div class="shop-m-visual">${visualHtml}</div>
              <div class="shop-m-plank" aria-hidden="true"></div>
            </div>
            <div class="shop-m-foot">
              <b class="shop-prod-name">${escapeHtml(prodName)}</b>
              ${renderOfferBuyBtn(o)}
            </div>
          </div>`;
        }).join("")}
      </div>`;

      stageHtml = `<div class="shop-wood-cabinet">
        <div class="swc-hanging-sign"><span>${escapeHtml(activeTabLabel)}</span></div>
        <div class="swc-frame">
          ${isWoodTab ? woodListHtml : `<div class="shop-shelves-desktop">${rows.map(row => `<div class="shop-shelf-row">
            <div class="shop-shelf-objects">
              ${row.map(o => {
                const { visualHtml } = renderOfferVisual(o, "shopClk_");
                return `<div class="shop-model-slot rarity-${escapeHtml(o.rarity || "common")}">
                  <span class="shop-rar-dot ${escapeHtml(o.rarity || "common")}">${rarityLabel(o.rarity || "common")}</span>
                  ${o.qty > 0 ? `<span class="shop-owned-tag">${["clock","studio","wallpaper"].includes(o.category) ? "Vĩnh viễn" : `Đang có: ${Number(o.qty).toLocaleString("vi-VN")}`}</span>` : ""}
                  <div class="shop-model-pedestal">${visualHtml}</div>
                </div>`;
              }).join("")}
            </div>
            <div class="shop-shelf-plank" aria-hidden="true"></div>
            <div class="shop-shelf-labels">
              ${row.map(o => {
                const info = o.name ? { name: o.name } : shelfInfo(o);
                return `<div class="shop-label-cell">
                  <b class="shop-prod-name">${escapeHtml(info.name)}</b>
                  ${renderOfferBuyBtn(o)}
                </div>`;
              }).join("")}
            </div>
          </div>`).join("")}</div>${mobileGridHtml}`}
        </div>
      </div>`;
    }
    body.innerHTML = `
      <div class="hb-shop-shell is-fullscreen-game is-anime-shop">
        <img class="hb-shop-bg-img" src="/public/assets/banners/shop-modern-bg.jpg" alt="" aria-hidden="true" />
        <div class="hb-shop-bg-scrim" aria-hidden="true"></div>
        <header class="anime-shop-hud">
          <div class="ash-nav-group">
            <button type="button" class="ash-back-circle" onclick="window.go?.('handbook')" aria-label="Quay lại Sổ tay">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>
            </button>
            <div class="ash-title-banner"><span>✦ Cửa hàng</span></div>
            <button type="button" class="ash-bag-pill ash-cart-pill ${activeMain === "cart" ? "is-active" : ""}" onclick="hbSelectShopTab('cart')" title="Giỏ hàng" aria-label="Giỏ hàng">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
              <span>Giỏ hàng</span>
              ${cartCount > 0 ? `<b class="ash-cart-count">${cartCount}</b>` : ""}
            </button>
            <button type="button" class="ash-bag-pill" onclick="hbOpenBackpackModal()" title="Kho vật phẩm" aria-label="Kho vật phẩm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
              <span>Kho vật phẩm</span>
            </button>
            <button type="button" class="ash-home-tab" onclick="window.go?.('home')" title="Bảng tin" aria-label="Bảng tin">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3 3 10v11h6v-6h6v6h6V10z"/></svg>
            </button>
          </div>
          <div class="ash-wallet-row">
            <div class="ash-skew-pill" onclick="hbSelectShopTab('tickets')" title="Vé hộp độc bản"><span><img class="mb3d-ticket-mini" src="${ticketArt(true)}" alt="Vé hộp độc bản"> <b>${data.collection?.limitedTickets||0}</b> <i>+</i></span></div>
            <div class="ash-skew-pill" onclick="hbSelectShopTab('tickets')" title="Vé hộp thường">
              <span><img class="mb3d-ticket-mini" src="${ticketArt(false)}" alt="" /> <b>${Number(data.collection?.tickets || 0)}</b> <i>+</i></span>
            </div>
            <div class="ash-skew-pill" onclick="hbSelectShopTab('tickets')" title="Chìa khóa">
              <span>${SVG_ICONS.key(16)} <b>${keys}</b> <i>+</i></span>
            </div>
            <div class="ash-skew-pill" onclick="hbSelectShopTab('tickets')" title="RP vàng">
              <span><i class="hb-rp-dot">RP</i> <b>${rp.toLocaleString("vi-VN")}</b> <i>+</i></span>
            </div>
            <div class="ash-skew-pill" onclick="hbSelectShopTab('support')" title="RP đỏ">
              <span><i class="hb-rp-dot is-red">RP</i> <b>${redRp.toLocaleString("vi-VN")}</b> <i>+</i></span>
            </div>
          </div>
        </header>
        <div class="anime-shop-layout">
          <nav class="anime-shop-tabs" aria-label="Danh mục cửa hàng">
            <div class="anime-tabs-group">
              ${topSideTabs.map((t) => `
                <div class="anime-tab-branch">
                  <button type="button" class="anime-tab-pill ${activeMain === t.id ? "is-active" : ""}" onclick="hbSelectShopTab('${t.id}')">
                    <span>${t.label}</span>
                  </button>
                  ${t.id === "studio" ? renderNestedSub("studio", studioTabs) : t.id === "library" ? renderNestedSub("library", libSubTabs) : t.id === "study" ? renderNestedSub("study", studySubTabs) : ""}
                </div>
              `).join("")}
            </div>
            <div class="anime-tabs-group is-bottom">
              ${bottomSideTabs.map((t) => `
                <button type="button" class="anime-tab-pill ${activeMain === t.id ? "is-active" : ""}" onclick="hbSelectShopTab('${t.id}')">
                  <span>${t.label}</span>
                  ${t.badge > 0 ? `<b class="anime-tab-badge">${t.badge}</b>` : ""}
                </button>
              `).join("")}
            </div>
          </nav>
          ${mobileSubNavHtml}
          <div class="anime-shop-stage ${activeTab === "cart" ? "is-cart-stage" : ""}">
            ${stageHtml}
          </div>
        </div>
      </div>
    `;
    const tabsEl = body.querySelector(".anime-shop-tabs");
    if (tabsEl) {
      tabsEl.scrollTop = savedTabsScroll.top;
      tabsEl.scrollLeft = savedTabsScroll.left;
    }
    const subTabsEl = body.querySelector(".anime-mobile-subtabs");
    if (subTabsEl && preserveShopScroll) {
      subTabsEl.scrollLeft = savedTabsScroll.subLeft;
    }
    if (savedStageScrolls) {
      body.scrollTop = savedStageScrolls.body;
      const stageEl = body.querySelector(".anime-shop-stage");
      const frameEl = body.querySelector(".swc-frame");
      const catEl = body.querySelector(".shop-fullwidth-catalog");
      const cartListEl = body.querySelector(".shop-cart-items-list");
      const vGridEl = body.querySelector(".shop-voucher-grid");
      if (stageEl) stageEl.scrollTop = savedStageScrolls.stage;
      if (frameEl) frameEl.scrollTop = savedStageScrolls.frame;
      if (catEl) catEl.scrollTop = savedStageScrolls.catalog;
      if (cartListEl) cartListEl.scrollTop = savedStageScrolls.cartList;
      if (vGridEl) vGridEl.scrollTop = savedStageScrolls.voucherGrid;
    }
  }

  window.initShopPage = async function (tab) {
    if (!hbState.data || hbState.data.collection?.uid !== Number(window.session?.id)) {
      await loadHandbookState(true);
    }
    const isAdmin = window.session?.role === "admin";
    if (!isAdmin && (!hbState.data?.authenticated || hbState.data?.locked)) {
      window.toast?.("Cần mở Sổ tay khám phá ở cấp 10 để vào cửa hàng.");
      return window.go?.("handbook");
    }
    hbState.shopSupportView = "card";
    renderShopModalContent(tab || hbState.shopTab || "support");
  };

  window.hbOpenShopModal = async function (tab = "support") {
    hbState.shopTab = tab;
    hbState.shopSupportView = "card";
    if (document.getElementById("shopPage")?.classList.contains("active-page")) {
      return window.initShopPage(tab);
    }
    window.go?.("shop");
  };

  window.hbSelectShopTab = function (tab) {
    hbState.shopSupportView = "card";
    renderShopModalContent(tab);
  };
  window.hbSelectShopSub = function (sub) {
    hbState.shopSupportView = "card";
    if (sub === "ring" || sub === "cover") {
      hbState.shopStudioSub = sub;
      renderShopModalContent("studio");
    } else if (sub === "clock" || sub === "wallpaper") {
      hbState.shopStudySub = sub;
      renderShopModalContent(sub);
    } else {
      hbState.shopLibSub = sub;
      renderShopModalContent(sub);
    }
  };

  let _supportPollBusy = false;
  let _supportFocusHandler = null;
  function stopSupportPolling() {
    if (hbState.supportPollTimer) {
      clearInterval(hbState.supportPollTimer);
      hbState.supportPollTimer = null;
    }
    if (_supportFocusHandler) {
      document.removeEventListener("visibilitychange", _supportFocusHandler);
      window.removeEventListener("focus", _supportFocusHandler);
      _supportFocusHandler = null;
    }
  }

  async function pollSupportOrderStatus(manual = false, syncBank = false) {
    if (_supportPollBusy) return;
    const shopOn = document.getElementById("shopPage")?.classList.contains("active-page");
    if (!manual && (!shopOn || hbState.shopTab !== "support" || hbState.shopSupportView !== "qr")) {
      stopSupportPolling();
      return;
    }
    if (!manual && document.hidden) return;
    _supportPollBusy = true;
    try {
      const res = (manual || syncBank)
        ? await window.requestAPI("/api/handbook/membership/check-payment", { method: "POST", body: JSON.stringify({}) })
        : await window.requestAPI("/api/handbook/membership");
      const prevPendingId = hbState.data?.membership?.pendingOrder?.id;
      const nextMs = res?.membership;
      if (!nextMs) return;
      showMemberGift(nextMs);
      if (hbState.data) {
        hbState.data.membership = nextMs;
        if (res.progression) hbState.data.progression = res.progression;
      }
      if (prevPendingId && !nextMs.pendingOrder && nextMs.recentOrders.some(o => o.id === prevPendingId && o.status === "approved")) {
        stopSupportPolling();
        hbState.shopSupportView = "card";
        showInstantRedRpPopup(nextMs.config?.instantRedRp || 350, nextMs.config?.durationDays || 30, prevPendingId);
        renderChestAndInventory(hbState.data);
        renderShopModalContent("support");
      } else if (manual) {
        window.toast?.(nextMs.pendingOrder ? "Đơn vẫn đang chờ xác nhận giao dịch." : "Đã cập nhật trạng thái Thẻ thành viên.");
        renderShopModalContent("support");
      }
    } catch (_) {
      if (manual) window.toast?.("Chưa thể kiểm tra trạng thái lúc này.");
    } finally {
      _supportPollBusy = false;
    }
  }
  window.hbCheckSupportOrderStatus = () => pollSupportOrderStatus(true, true);

  window.hbReportUnreceivedSupportOrder = async function (orderId) {
    try {
      const checkRes = await window.requestAPI("/api/handbook/membership/check-payment", { method: "POST", body: JSON.stringify({}) });
      const prevPendingId = hbState.data?.membership?.pendingOrder?.id || orderId;
      const nextMs = checkRes?.membership;
      if (nextMs) {
        showMemberGift(nextMs);
        if (hbState.data) {
          hbState.data.membership = nextMs;
          if (checkRes.progression) hbState.data.progression = checkRes.progression;
        }
        if (!nextMs.pendingOrder && (nextMs.recentOrders || []).some(o => o.id === prevPendingId && o.status === "approved")) {
          stopSupportPolling();
          hbState.shopSupportView = "card";
          showInstantRedRpPopup(nextMs.config?.instantRedRp || 350, nextMs.config?.durationDays || 30, prevPendingId);
          renderChestAndInventory(hbState.data);
          renderShopModalContent("support");
          return;
        }
        if (nextMs.pendingOrder?.status === "paid_reported") {
          window.toast?.("Đã kiểm tra lại giao dịch, yêu cầu hỗ trợ của bạn đang được xử lý.");
          renderShopModalContent("support");
          return;
        }
      }
      const res = await window.requestAPI(`/api/handbook/membership/order/${orderId}/mark-paid`, { method: "POST", body: JSON.stringify({}) });
      showMemberGift(res?.membership);
      if (hbState.data && res?.membership) hbState.data.membership = res.membership;
      window.toast?.("Chưa thấy giao dịch mới. Đã gửi yêu cầu kiểm tra đến quản trị viên.");
      renderShopModalContent("support");
    } catch (e) {
      window.toast?.(e.message || "Không thể gửi yêu cầu kiểm tra lúc này.");
    }
  };

  function startSupportPolling() {
    stopSupportPolling();
    _supportFocusHandler = () => {
      if (!document.hidden) pollSupportOrderStatus(false, true);
    };
    document.addEventListener("visibilitychange", _supportFocusHandler);
    window.addEventListener("focus", _supportFocusHandler);
    hbState.supportPollTimer = setInterval(() => pollSupportOrderStatus(false, false), 5000);
  }

  window.hbSetShopSupportView = function (view) {
    hbState.shopSupportView = view;
    if (view === "qr") startSupportPolling();
    else stopSupportPolling();
    renderShopModalContent("support");
  };

  window.hbStartSupportOrder = async function () {
    try {
      const res = await window.requestAPI("/api/handbook/membership/order", { method: "POST", body: JSON.stringify({}) });
      showMemberGift(res?.membership);
      if (hbState.data && res?.membership) hbState.data.membership = res.membership;
      hbState.shopSupportView = "qr";
      startSupportPolling();
      renderShopModalContent("support");
    } catch (e) {
      window.toast?.(e.message || "Không thể tạo mã chuyển khoản.");
    }
  };

  window.hbMarkSupportOrderPaid = async function (orderId) {
    try {
      const res = await window.requestAPI(`/api/handbook/membership/order/${orderId}/mark-paid`, { method: "POST", body: JSON.stringify({}) });
      showMemberGift(res?.membership);
      if (hbState.data && res?.membership) hbState.data.membership = res.membership;
      window.toast?.(res?.message || "Đã ghi nhận chuyển khoản.");
      renderShopModalContent("support");
    } catch (e) {
      window.toast?.(e.message || "Không thể cập nhật đơn.");
    }
  };

  window.hbCancelSupportOrder = async function (orderId) {
    try {
      const res = await window.requestAPI(`/api/handbook/membership/order/${orderId}/cancel`, { method: "POST", body: JSON.stringify({}) });
      if (typeof stopSupportPolling === "function") stopSupportPolling();
      showMemberGift(res?.membership);
      if (hbState.data && res?.membership) hbState.data.membership = res.membership;
      hbState.shopSupportView = "card";
      renderShopModalContent("support");
    } catch (e) {
      window.toast?.(e.message || "Không thể hủy đơn.");
    }
  };

  let _hbConvertingRedRp = false;
  window.hbConvertRedRp = async function () {
    if (_hbConvertingRedRp) return;
    const input = document.getElementById("hbConvertRedRpInput");
    const amount = Math.floor(Number(input?.value || 0));
    if (!amount || amount <= 0) return window.toast?.("Nhập số RP đỏ hợp lệ.");
    _hbConvertingRedRp = true;
    try {
      const res = await window.requestAPI("/api/handbook/membership/convert", { method: "POST", body: JSON.stringify({ amount }) });
      if (hbState.data) {
        if (res?.membership) hbState.data.membership = res.membership;
        if (res?.progression) hbState.data.progression = res.progression;
      }
      if (res?.progression && typeof window.rsJourney?.update === "function") {
        window.rsJourney.update(res.progression);
      }
      window.toast?.(res?.message || "Đã đổi RP đỏ sang RP vàng.");
      hbState.shopSupportView = "card";
      renderChestAndInventory(hbState.data);
      renderShopModalContent("tickets");
    } catch (e) {
      window.toast?.(e.message || "Không thể đổi RP đỏ.");
    } finally {
      _hbConvertingRedRp = false;
    }
  };

  window.hbLoadAdminSupportOrders = async function () {
    try {
      const res = await window.requestAPI("/api/handbook/membership/admin/orders");
      hbState.adminSupportOrders = Array.isArray(res?.orders) ? res.orders : [];
      hbState.shopSupportView = "admin";
      renderShopModalContent("support");
    } catch (e) {
      window.toast?.(e.message || "Không thể tải danh sách đơn.");
    }
  };

  window.hbAdminReviewSupportOrder = async function (orderId, decision) {
    try {
      const res = await window.requestAPI(`/api/handbook/membership/admin/orders/${orderId}/review`, {
        method: "POST",
        body: JSON.stringify({ decision })
      });
      showMemberGift(res?.membership);
      window.toast?.(res?.message || "Đã xử lý đơn.");
      await loadHandbookState(true);
      await window.hbLoadAdminSupportOrders();
    } catch (e) {
      window.toast?.(e.message || "Không thể duyệt đơn.");
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    window.hbHydrateRuleItemIcons();
    startSilentActivityObservers();
    setTimeout(() => {
      loadHandbookState(true);
    }, 40);
  });
})();
