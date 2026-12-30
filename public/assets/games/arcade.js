(function () {
  "use strict";

  const core = window.rsArcadeCore;
  const NAMES = { merge: "2048", blocks: "Xếp gạch" };

  // Thang độ khó trực quan theo từng cỡ bàn cho 2048 & Xếp gạch
  const DIFF_LABELS = {
    merge: {
      3: "Siêu khó",
      4: "Cổ điển",
      5: "Vừa",
      6: "Thoáng",
      7: "Dễ",
      8: "Thư giãn"
    },
    blocks: {
      5: "Siêu khó",
      6: "Khó",
      7: "Thử thách",
      8: "Cổ điển",
      9: "Thoáng",
      10: "Thư giãn"
    }
  };

  // 6 sắc ngọc 3D cho Xếp gạch (Block Blast Jewel Style)
  const BLOCK_ACCENTS = [
    "",
    "#f43f5e", // 1: Ruby Rose
    "#8b5cf6", // 2: Amethyst Violet
    "#f59e0b", // 3: Sunburst Gold
    "#0ea5e9", // 4: Sapphire Cyan
    "#10b981", // 5: Emerald Mint
    "#f97316"  // 6: Tangerine Coral
  ];

  function fmt(num) {
    return Math.max(0, Math.floor(Number(num) || 0)).toLocaleString("vi-VN");
  }

  function sfx() {
    return window.rsBrainSfx || null;
  }

  let dispose = () => {};
  window.rsArcadeClose = () => dispose();

  window.rsArcadeOpen = (key) => {
    dispose();
    const root = document.getElementById("bgModalBody");
    const modal = document.getElementById("brainGamesModal");
    if (!root) return;

    const titleEl = document.getElementById("bgModalHeaderTitle");
    const leftEl = document.getElementById("bgModalHeaderLeft");
    if (titleEl) titleEl.textContent = NAMES[key] || "2048";
    if (leftEl) {
      leftEl.innerHTML = `<button type="button" class="bg-pill-btn" onclick="rsBrainBackToHub()">← Chọn trò</button>`;
    }

    const isBlocks = key === "blocks";
    const owner = window.session?.id || "guest";
    const prefix = `rs-arcade:${owner}:${key}`;
    const sizes = core.sizes[key];

    let n = Number(localStorage.getItem(prefix));
    if (!sizes.includes(n)) n = isBlocks ? 8 : 4;

    let g = null;
    let seed = 1;
    let moves = [];
    let best = 0;
    let initialBest = 0;
    let announcedNewRecord = false;
    let hit2048 = false;
    let streak = 0;
    let nonClearCount = 0;
    let slot = 0;
    let saveTimer = null;
    let confirmResetTimer = null;
    let awaitingResetConfirm = false;

    // Drag & hover preview state
    let activeDrag = null; // { pointerId, slotIdx, startX, startY, moved, snapIdx, floatingEl, cellPx }
    let hoverPreviewIdx = -1;

    const controller = new AbortController();
    const listenerOpts = { signal: controller.signal };

    root.dataset.view = "arcade";
    root.scrollTop = 0;

    root.innerHTML = `
      <section class="arc-stage ${isBlocks ? "is-blocks" : "is-merge"}" aria-label="${NAMES[key]}">
        <div class="arc-diff-bar" role="radiogroup" aria-label="Chọn độ khó và cỡ bàn">
          ${sizes.map(sz => `
            <button type="button" class="arc-diff-pill" role="radio" data-size="${sz}" aria-checked="${sz === n}">
              <b>${sz}×${sz}</b>
              <small>${DIFF_LABELS[key][sz] || "Chuẩn"}</small>
            </button>
          `).join("")}
        </div>

        <div class="arc-hud">
          <div class="arc-stat-card is-score">
            <span class="arc-stat-label">Điểm số</span>
            <strong class="arc-stat-val" id="arcScoreVal">0</strong>
          </div>
          <div class="arc-stat-card is-best" id="arcBestCard">
            <span class="arc-stat-label" id="arcBestLabel">Kỷ lục ${n}×${n}</span>
            <strong class="arc-stat-val" id="arcBestVal">0</strong>
          </div>
          <div class="arc-stat-card is-extra" id="arcExtraCard">
            <span class="arc-stat-label">${isBlocks ? "Chuỗi phá" : "Ô cao nhất"}</span>
            <strong class="arc-stat-val" id="arcExtraVal">${isBlocks ? "Sẵn sàng" : "2"}</strong>
          </div>
        </div>

        <div class="arc-board-frame" id="arcBoardFrame">
          <div class="arc-board" id="arcBoard" style="--n:${n}"></div>
          <div class="arc-fx-layer" id="arcFxLayer" aria-hidden="true"></div>
          <div class="arc-gameover-overlay" id="arcGameOver" hidden>
            <div class="arc-gameover-card">
              <span class="arc-gameover-kicker" id="arcOverKicker">Kết thúc ván</span>
              <h3 class="arc-gameover-title">Hết nước đi</h3>
              <div class="arc-gameover-score" id="arcOverScore">0</div>
              <span class="arc-gameover-sub" id="arcOverSub">Kỷ lục bàn: 0</span>
              <div class="arc-gameover-actions">
                <button type="button" class="arc-gameover-btn is-share" id="arcOverShareBtn">Chia sẻ kết quả</button>
                <button type="button" class="arc-gameover-btn" id="arcOverRestartBtn">Chơi ván mới</button>
              </div>
            </div>
          </div>
        </div>

        <div class="arc-controls-zone" id="arcControlsZone"></div>
      </section>
    `;

    const boardFrame = root.querySelector("#arcBoardFrame");
    const board = root.querySelector("#arcBoard");
    const fxLayer = root.querySelector("#arcFxLayer");
    const controlsZone = root.querySelector("#arcControlsZone");
    const scoreEl = root.querySelector("#arcScoreVal");
    const bestCardEl = root.querySelector("#arcBestCard");
    const bestLabelEl = root.querySelector("#arcBestLabel");
    const bestEl = root.querySelector("#arcBestVal");
    const extraCardEl = root.querySelector("#arcExtraCard");
    const extraEl = root.querySelector("#arcExtraVal");
    const overOverlay = root.querySelector("#arcGameOver");
    const overKicker = root.querySelector("#arcOverKicker");
    const overScore = root.querySelector("#arcOverScore");
    const overSub = root.querySelector("#arcOverSub");
    const overShareBtn = root.querySelector("#arcOverShareBtn");
    const overRestartBtn = root.querySelector("#arcOverRestartBtn");
    let loseDelayTimer = 0;
    let showingLoseWave = false;
    overShareBtn?.addEventListener("click", () => {
      const gameLabel = isBlocks ? "Xếp gạch" : "2048";
      const maxTile = !isBlocks && g.cells?.length ? Math.max(...g.cells) : 0;
      const resultText = isBlocks
        ? `ghi ${fmt(g.score)} điểm`
        : `đạt ${fmt(g.score)} điểm (ô cao nhất ${maxTile})`;
      const recNote = g.score >= best && g.score > 0
        ? `, phá kỷ lục mới`
        : best > 0 ? `, kỷ lục hiện tại ${fmt(best)} điểm` : "";
      const text = `Mình đã ${resultText} từ trò chơi ${gameLabel}${recNote}, mau chơi cùng mình tại https://research.id.vn/#games/${key}`;
      if (typeof window.copyRawText === "function") window.copyRawText(text, "Đã sao chép kết quả!");
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => window.toast?.("Đã sao chép kết quả!"));
    });
    const headerRestartBtn = document.getElementById("bgArcadeHeaderRestartBtn");

    function resetHeaderConfirmState() {
      awaitingResetConfirm = false;
      clearTimeout(confirmResetTimer);
      if (headerRestartBtn) {
        headerRestartBtn.textContent = "Ván mới";
        headerRestartBtn.classList.remove("is-confirming");
      }
    }

    function removeFloatingPiece() {
      if (activeDrag?.floatingEl) {
        activeDrag.floatingEl.remove();
        activeDrag.floatingEl = null;
      }
      document.querySelectorAll(".arc-floating-piece").forEach(el => el.remove());
      controlsZone.querySelectorAll(".is-dragging").forEach(el => el.classList.remove("is-dragging"));
    }

    function save() {
      try {
        localStorage.setItem(`${prefix}:${n}`, JSON.stringify({
          seed,
          moves,
          best,
          lastScore: g.score,
          over: g.over,
          streak,
          nonClearCount,
          hit2048
        }));
      } catch (_) {}
    }

    function sync() {
      clearTimeout(saveTimer);
      if (!g || !g.score || owner === "guest" || window.session?.id !== owner) return;
      const serverBest = window.rsBrainGetServerArcadeBest?.(key, n) || 0;
      if (g.score < best && g.score <= serverBest) return;
      window.rsBrainNotifyArcadeRecord?.(key, n, Math.max(best, g.score));
      window.requestAPI?.("/api/brain-games/record", {
        method: "POST",
        body: JSON.stringify({ key, n, seed, moves })
      }).catch(() => {});
    }

    function updateDiffPillsUI() {
      root.querySelectorAll(".arc-diff-pill").forEach(btn => {
        const active = Number(btn.dataset.size) === n;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-checked", active ? "true" : "false");
      });
      if (bestLabelEl) bestLabelEl.textContent = `Kỷ lục ${n}×${n}`;
    }

    function load(forceReset = false) {
      resetHeaderConfirmState();
      removeFloatingPiece();
      activeDrag = null;
      hoverPreviewIdx = -1;
      fxLayer.replaceChildren();

      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(`${prefix}:${n}`)); } catch (_) {}

      const serverBest = window.rsBrainGetServerArcadeBest?.(key, n) || 0;
      const storedBest = Math.max(Number(saved?.best || 0), serverBest);

      seed = (!forceReset && saved?.seed) || (crypto.getRandomValues(new Uint32Array(1))[0] >>> 0) || 1;
      g = core.create(key, n, seed);
      moves = forceReset ? [] : (Array.isArray(saved?.moves) ? saved.moves.slice() : []);

      // Replay saved moves deterministically; if any invalid move is encountered, truncate safely
      const validMoves = [];
      let replayStreak = 0;
      let replayNonClear = 0;
      for (const act of moves) {
        const stepFx = isBlocks ? { placed: [], cleared: [] } : null;
        if (!core.move(g, act, stepFx)) break;
        validMoves.push(act);
        if (isBlocks) {
          if (stepFx.linesCount > 0) {
            replayStreak += 1;
            replayNonClear = 0;
          } else {
            replayNonClear += 1;
            if (replayNonClear >= 3) replayStreak = 0;
          }
        }
      }
      moves = validMoves;

      best = Math.max(g.score, storedBest);
      initialBest = best;
      announcedNewRecord = false;
      streak = isBlocks ? replayStreak : 0;
      nonClearCount = isBlocks ? replayNonClear : 0;
      hit2048 = !isBlocks && g.cells.some(v => v >= 2048);
      slot = isBlocks ? Math.max(0, g.hand.findIndex(Boolean)) : 0;

      try { localStorage.setItem(prefix, String(n)); } catch (_) {}
      board.style.setProperty("--n", String(n));
      updateDiffPillsUI();
      bestCardEl.classList.remove("is-new-record");
      draw();
      save();
      if (best > serverBest) window.rsBrainNotifyArcadeRecord?.(key, n, best);
    }

    function getMergeTileTierAttr(val) {
      if (!val) return "";
      if (val <= 4096) return `data-val="${val}"`;
      return `data-val="super"`;
    }

    function draw() {
      scoreEl.textContent = fmt(g.score);
      bestEl.textContent = fmt(best);

      if (isBlocks) {
        extraEl.textContent = streak >= 2 ? `Combo ×${streak}` : (streak === 1 ? "Chuỗi ×1" : "Sẵn sàng");
        extraCardEl.classList.toggle("is-hot-combo", streak >= 2);
      } else {
        const maxTile = Math.max(2, ...g.cells);
        extraEl.textContent = fmt(maxTile);
        extraCardEl.classList.toggle("is-hot-combo", maxTile >= 512);
      }

      if (isBlocks) {
        board.innerHTML = g.cells.map((v, idx) =>
          `<span class="arc-cell ${v ? "is-filled" : ""}" data-cell="${idx}" ${v ? `data-c="${v}"` : ""}></span>`
        ).join("");

        // Pick a valid slot if current slot is empty or unplaceable while another fits
        if (!g.hand[slot]) {
          const nextAvail = g.hand.findIndex(Boolean);
          if (nextAvail >= 0) slot = nextAvail;
        }

        controlsZone.innerHTML = `
          <div class="arc-dock" role="group" aria-label="Khay khối gạch">
            ${g.hand.map((piece, k) => {
              if (!piece) {
                return `<div class="arc-dock-slot is-empty" aria-hidden="true"></div>`;
              }
              const cols = 1 + Math.max(...piece.points.map(p => p[0]));
              const rows = 1 + Math.max(...piece.points.map(p => p[1]));
              const canFit = core.canPieceFitAnywhere(g, piece);
              const selected = slot === k;
              return `
                <button type="button"
                  class="arc-dock-slot ${selected ? "is-selected" : ""} ${canFit ? "" : "is-unfit"}"
                  aria-label="Khối gạch ${k + 1}"
                  aria-pressed="${selected}"
                  data-slot="${k}">
                  <span class="arc-mini-piece" style="--pcols:${cols};--prows:${rows};grid-template-columns:repeat(${cols},var(--mini-unit));grid-template-rows:repeat(${rows},var(--mini-unit));">
                    ${piece.points.map(([x, y]) =>
                      `<i class="arc-mini-cube" data-c="${piece.color}" style="grid-area:${y + 1}/${x + 1}"></i>`
                    ).join("")}
                  </span>
                </button>
              `;
            }).join("")}
          </div>
        `;
      } else {
        board.innerHTML = g.cells.map((v, idx) => {
          const digits = String(v || "").length;
          return `<span class="arc-cell ${v ? "is-tile" : ""}" data-cell="${idx}" ${getMergeTileTierAttr(v)} style="--digits:${digits}">${v ? `<b>${v}</b>` : ""}</span>`;
        }).join("");

        controlsZone.innerHTML = `
          <div class="arc-dpad-row" role="group" aria-label="Phím điều hướng trượt ô">
            <button type="button" class="arc-dpad-btn" data-dir="0" aria-label="Trượt sang trái">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <button type="button" class="arc-dpad-btn" data-dir="1" aria-label="Trượt lên trên">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>
            </button>
            <button type="button" class="arc-dpad-btn" data-dir="3" aria-label="Trượt xuống dưới">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <button type="button" class="arc-dpad-btn" data-dir="2" aria-label="Trượt sang phải">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
            </button>
          </div>
        `;
      }

      if (g.over) {
        overKicker.textContent = g.score >= best && g.score > 0 ? "Kỷ lục bàn " + n + "×" + n : `Bàn ${n}×${n}`;
        overScore.textContent = `${fmt(g.score)} điểm`;
        overSub.textContent = `Kỷ lục cao nhất: ${fmt(best)} điểm`;
        if (!showingLoseWave) {
          overOverlay.hidden = false;
        }
      } else {
        clearTimeout(loseDelayTimer);
        showingLoseWave = false;
        board.classList.remove("is-board-lose-wave");
        overOverlay.hidden = true;
      }
    }

    // ---------- HIỆU ỨNG NỔ HẠT, TIA QUÉT, BANNER COMBO & TRƯỢT Ô ----------
    function spawnFloatingText(text, xPct, yPct, variant = "score") {
      const el = document.createElement("div");
      el.className = `arc-float-badge is-${variant}`;
      el.textContent = text;
      el.style.left = `${xPct}%`;
      el.style.top = `${yPct}%`;
      fxLayer.appendChild(el);
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (el.animate && !reduced) {
        el.animate([
          { opacity: 0, transform: "translate(-50%, -20%) scale(0.7)" },
          { opacity: 1, transform: "translate(-50%, -65%) scale(1.08)", offset: 0.25 },
          { opacity: 1, transform: "translate(-50%, -95%) scale(1)", offset: 0.72 },
          { opacity: 0, transform: "translate(-50%, -135%) scale(0.92)" }
        ], { duration: variant === "callout" ? 980 : 760, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }).onfinish = () => el.remove();
      } else {
        setTimeout(() => el.remove(), 650);
      }
    }

    function spawnShardsAtCell(cellIdx, colorId, count = 2) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const r = Math.floor(cellIdx / n);
      const c = cellIdx % n;
      const cx = ((c + 0.5) / n) * 100;
      const cy = ((r + 0.5) / n) * 100;
      const color = BLOCK_ACCENTS[colorId] || "#38bdf8";

      for (let m = 0; m < count; m++) {
        const shard = document.createElement("i");
        shard.className = "arc-shard";
        shard.style.left = `${cx}%`;
        shard.style.top = `${cy}%`;
        shard.style.background = color;
        fxLayer.appendChild(shard);
        const angle = (Math.PI * 2 * (m + Math.random() * 0.8)) / count;
        const dist = 26 + Math.random() * 34;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist;
        const rot = (Math.random() - 0.5) * 190;
        if (shard.animate) {
          shard.animate([
            { opacity: 1, transform: "translate(-50%, -50%) scale(1) rotate(0deg)" },
            { opacity: 0, transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.2) rotate(${rot}deg)` }
          ], { duration: 420 + Math.random() * 140, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => shard.remove();
        } else {
          shard.remove();
        }
      }
    }

    function spawnLaserBeam(isCol, lineIdx, colorId) {
      const beam = document.createElement("div");
      beam.className = `arc-laser-beam ${isCol ? "is-col" : "is-row"}`;
      const accent = BLOCK_ACCENTS[colorId] || "#38bdf8";
      beam.style.setProperty("--beam-color", accent);
      if (isCol) {
        beam.style.left = `${(lineIdx / n) * 100}%`;
        beam.style.width = `${100 / n}%`;
      } else {
        beam.style.top = `${(lineIdx / n) * 100}%`;
        beam.style.height = `${100 / n}%`;
      }
      fxLayer.appendChild(beam);
      if (beam.animate) {
        beam.animate([
          { opacity: 0.95, transform: isCol ? "scaleX(1.25)" : "scaleY(1.25)" },
          { opacity: 0, transform: isCol ? "scaleX(0.3)" : "scaleY(0.3)" }
        ], { duration: 380, easing: "ease-out" }).onfinish = () => beam.remove();
      } else {
        setTimeout(() => beam.remove(), 320);
      }
    }

    function spawnMilestoneBurst(label) {
      spawnFloatingText(label, 50, 44, "milestone");
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const burstColors = ["#facc15", "#f97316", "#34d399", "#38bdf8", "#f43f5e", "#a78bfa"];
      for (let i = 0; i < 16; i++) {
        const sp = document.createElement("i");
        sp.className = "arc-shard is-star";
        sp.style.left = "50%";
        sp.style.top = "48%";
        sp.style.background = burstColors[i % burstColors.length];
        fxLayer.appendChild(sp);
        const ang = (Math.PI * 2 * i) / 16;
        const dist = 58 + (i % 3) * 26;
        const dx = Math.cos(ang) * dist;
        const dy = Math.sin(ang) * dist;
        if (sp.animate) {
          sp.animate([
            { opacity: 1, transform: "translate(-50%, -50%) scale(1.2) rotate(0deg)" },
            { opacity: 0, transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.25) rotate(160deg)` }
          ], { duration: 680, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => sp.remove();
        } else {
          sp.remove();
        }
      }
    }

    function animateScoreDelta(gain) {
      if (gain <= 0) return;
      const badge = document.createElement("i");
      badge.className = "arc-score-delta";
      badge.textContent = `+${fmt(gain)}`;
      scoreEl.appendChild(badge);
      if (badge.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        badge.animate([
          { opacity: 0, transform: "translateY(6px) scale(0.8)" },
          { opacity: 1, transform: "translateY(-4px) scale(1.05)", offset: 0.28 },
          { opacity: 0, transform: "translateY(-20px) scale(0.95)" }
        ], { duration: 640, easing: "ease-out" }).onfinish = () => badge.remove();
      } else {
        setTimeout(() => badge.remove(), 500);
      }
    }

    function animateMove(fx) {
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const cells = Array.from(board.children);
      const gain = g.score - fx.score;
      animateScoreDelta(gain);

      const springPop = (el, delay = 0, peak = 1.15) => {
        if (!el || !el.animate || reduced) return;
        el.animate([
          { opacity: 0.35, transform: "scale(0.58)" },
          { opacity: 1, transform: `scale(${peak})`, offset: 0.56 },
          { opacity: 1, transform: "scale(1)" }
        ], { duration: 210, delay, fill: "backwards", easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      };

      if (isBlocks) {
        if (!reduced) {
          fx.placed.forEach((cellIdx, j) => {
            if (g.cells[cellIdx]) springPop(cells[cellIdx], j * 16, 1.12);
          });
        }

        if (fx.linesCount > 0) {
          fx.clearedRows.forEach(r => spawnLaserBeam(false, r, fx.placedColor));
          fx.clearedCols.forEach(c => spawnLaserBeam(true, c, fx.placedColor));

          let sumX = 0, sumY = 0;
          for (const [k, color] of fx.cleared) {
            sumX += (k % n) + 0.5;
            sumY += Math.floor(k / n) + 0.5;
            spawnShardsAtCell(k, color, fx.linesCount >= 2 ? 3 : 2);
            const tile = cells[k];
            if (tile?.animate && !reduced) {
              const accent = BLOCK_ACCENTS[color] || "#38bdf8";
              tile.animate([
                { background: accent, transform: "scale(1.08)", boxShadow: `0 0 18px ${accent}` },
                { background: "#ffffff", transform: "scale(0.18) rotate(18deg)", opacity: 0.1 }
              ], { duration: 280, delay: 24 + 16 * ((k % n) + Math.floor(k / n)), fill: "backwards", easing: "ease-out" });
            }
          }

          const cxPct = Math.min(82, Math.max(18, ((sumX / Math.max(1, fx.cleared.length)) / n) * 100));
          const cyPct = Math.min(80, Math.max(22, ((sumY / Math.max(1, fx.cleared.length)) / n) * 100));
          spawnFloatingText(`+${fmt(gain)}`, cxPct, cyPct, "score");

          if (fx.boardCleared) {
            spawnMilestoneBurst("Sạch bàn!");
          } else if (fx.linesCount >= 3) {
            spawnFloatingText(`Bùng nổ ×${fx.linesCount}!`, 50, Math.max(26, cyPct - 10), "callout");
          } else if (fx.linesCount === 2) {
            spawnFloatingText("Phá đúp!", 50, Math.max(26, cyPct - 10), "callout");
          } else if (streak >= 2) {
            spawnFloatingText(`Combo ×${streak}!`, 50, Math.max(26, cyPct - 10), "callout");
          }

          if (!reduced && (fx.linesCount >= 2 || streak >= 2) && boardFrame.animate) {
            boardFrame.animate([
              { transform: "translate3d(0, 0, 0)" },
              { transform: "translate3d(-3px, 2px, 0)" },
              { transform: "translate3d(3px, -2px, 0)" },
              { transform: "translate3d(-2px, 1px, 0)" },
              { transform: "translate3d(0, 0, 0)" }
            ], { duration: 240, easing: "ease-out" });
          }
        }

        if (fx.refill && !reduced) {
          controlsZone.querySelectorAll(".arc-dock-slot").forEach((el, idx) => springPop(el, idx * 55, 1.08));
        }
      } else {
        // 2048 Slide + Merge animations
        if (!reduced && fx.previous) {
          const arrivals = new Set(fx.slides.map(pair => pair[1]));
          const offsets = cells.map(el => [el.offsetLeft, el.offsetTop]);
          for (const [from, to] of fx.slides) {
            const ghostTile = fx.previous[from];
            if (!ghostTile) continue;
            const [x, y] = offsets[from];
            const [u, v] = offsets[to];
            ghostTile.removeAttribute("data-cell");
            ghostTile.setAttribute("aria-hidden", "true");
            ghostTile.style.cssText += `;position:absolute;z-index:3;pointer-events:none;left:${x}px;top:${y}px;width:${cells[from].offsetWidth}px;height:${cells[from].offsetHeight}px;margin:0;`;
            board.appendChild(ghostTile);
            ghostTile.animate([
              { transform: "translate3d(0,0,0)" },
              { transform: `translate3d(${u - x}px, ${v - y}px, 0)` }
            ], { duration: 125, easing: "cubic-bezier(0.2, 0.8, 0.25, 1)" }).onfinish = () => ghostTile.remove();
          }

          for (const k of arrivals) {
            if (!fx.merged.includes(k) && cells[k]?.animate) {
              cells[k].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 20, delay: 112, fill: "backwards" });
            }
          }
        }

        if (fx.mergedValues?.length) {
          for (const [destIdx, val] of fx.mergedValues) {
            springPop(cells[destIdx], reduced ? 0 : 110, val >= 128 ? 1.22 : 1.16);
            const r = Math.floor(destIdx / n), c = destIdx % n;
            const xPct = ((c + 0.5) / n) * 100;
            const yPct = ((r + 0.5) / n) * 100;
            spawnFloatingText(`+${val}`, xPct, yPct, "score");

            if (!reduced) {
              const ring = document.createElement("span");
              ring.className = "arc-merge-ring";
              ring.style.left = `${xPct}%`;
              ring.style.top = `${yPct}%`;
              ring.style.width = `${100 / n}%`;
              ring.style.height = `${100 / n}%`;
              fxLayer.appendChild(ring);
              if (ring.animate) {
                ring.animate([
                  { opacity: 0.85, transform: "translate(-50%, -50%) scale(0.75)" },
                  { opacity: 0, transform: "translate(-50%, -50%) scale(1.48)" }
                ], { duration: 360, delay: 105, easing: "ease-out" }).onfinish = () => ring.remove();
              } else {
                ring.remove();
              }
            }
          }
          if (fx.mergedValues.length >= 2) {
            spawnFloatingText(fx.mergedValues.length >= 3 ? `Liên hoàn ×${fx.mergedValues.length}!` : "Ghép đôi!", 50, 38, "callout");
          }
        }

        if (fx.fresh != null) {
          springPop(cells[fx.fresh], reduced ? 0 : 128, 1.08);
        }

        if (!hit2048 && (fx.maxTile || 0) >= 2048) {
          hit2048 = true;
          sfx()?.fanfare();
          spawnMilestoneBurst("Chạm mốc 2048!");
        }
      }
    }

    function play(action) {
      resetHeaderConfirmState();
      clearHoverPreview();
      const canAnimate = Boolean(board.animate);
      const fx = {
        score: g.score,
        previous: (!isBlocks && canAnimate) ? Array.from(board.children).map(el => el.cloneNode(true)) : null,
        slides: [],
        merged: [],
        mergedValues: []
      };
      const wasOver = g.over;
      if (!core.move(g, action, fx)) return false;

      moves.push(action);

      // Update combo & play sound cues
      if (isBlocks) {
        if (fx.linesCount > 0) {
          streak += 1;
          nonClearCount = 0;
          sfx()?.clearLines(fx.linesCount, streak, fx.boardCleared);
        } else {
          nonClearCount += 1;
          if (nonClearCount >= 3) streak = 0;
          sfx()?.place(fx.placed?.length || 1);
        }
        slot = Math.max(0, g.hand.findIndex(Boolean));
      } else {
        if (fx.mergedValues.length > 0) {
          const maxMerged = Math.max(...fx.mergedValues.map(pair => pair[1]));
          sfx()?.merge(maxMerged, fx.mergedValues.length);
        } else {
          sfx()?.slide();
        }
      }

      if (g.score > best) {
        best = g.score;
        window.rsBrainNotifyArcadeRecord?.(key, n, best);
        if (initialBest > 0 && !announcedNewRecord) {
          announcedNewRecord = true;
          bestCardEl.classList.add("is-new-record");
          sfx()?.fanfare();
          spawnFloatingText("Kỷ lục mới!", 50, 24, "milestone");
        }
      }

      draw();
      save();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(sync, 950);
      animateMove(fx);

      if (!wasOver && g.over) {
        showingLoseWave = true;
        overOverlay.hidden = true;
        board.querySelectorAll("[data-cell]").forEach((el, idx) => el.style.setProperty("--cell-i", String(idx % 36)));
        board.classList.add("is-board-lose-wave");
        setTimeout(() => sfx()?.gameOver(), 180);
        clearTimeout(loseDelayTimer);
        loseDelayTimer = setTimeout(() => {
          showingLoseWave = false;
          board.classList.remove("is-board-lose-wave");
          if (g.over) overOverlay.hidden = false;
        }, 780);
      }
      return true;
    }

    // ---------- BLOCK BLAST HOVER PREVIEW & FLOATING DRAG ----------
    function clearHoverPreview() {
      hoverPreviewIdx = -1;
      board.querySelectorAll(".is-ghost, .is-will-clear").forEach(el => {
        el.classList.remove("is-ghost", "is-will-clear");
        if (!g.cells[Number(el.dataset.cell)]) el.removeAttribute("data-c");
        el.style.removeProperty("--clear-accent");
      });
    }

    function showHoverPreview(piece, anchorIdx, playTick = false) {
      if (!piece || anchorIdx < 0) {
        clearHoverPreview();
        return;
      }
      if (anchorIdx === hoverPreviewIdx) return;
      const preview = core.previewBlocks(g, piece, anchorIdx);
      clearHoverPreview();
      if (!preview) return;

      hoverPreviewIdx = anchorIdx;
      const accent = BLOCK_ACCENTS[piece.color] || "#38bdf8";
      for (const idx of preview.placed) {
        const cell = board.children[idx];
        if (!cell) continue;
        cell.classList.add("is-ghost");
        cell.setAttribute("data-c", String(piece.color));
      }
      for (const idx of preview.willClearCells) {
        const cell = board.children[idx];
        if (!cell) continue;
        cell.classList.add("is-will-clear");
        cell.style.setProperty("--clear-accent", accent);
      }
      if (playTick) sfx()?.hoverSnap(preview.linesCount);
    }

    function getBoardMetrics() {
      const c0 = board.children[0];
      if (!c0) return null;
      const r0 = c0.getBoundingClientRect();
      if (!r0.width || !r0.height) return null;
      const r1 = n > 1 && board.children[1] ? board.children[1].getBoundingClientRect() : null;
      const rRow1 = n > 1 && board.children[n] ? board.children[n].getBoundingClientRect() : null;
      const pitchX = r1 ? (r1.left - r0.left) : r0.width;
      const pitchY = rRow1 ? (rRow1.top - r0.top) : r0.height;
      const gapPx = r1 ? Math.max(2, Math.round(r1.left - r0.right)) : 3;
      return {
        firstCenterX: r0.left + r0.width / 2,
        firstCenterY: r0.top + r0.height / 2,
        cellSize: r0.width,
        pitchX: pitchX || r0.width,
        pitchY: pitchY || r0.height,
        gapPx
      };
    }

    function resolveSnapAnchorForPiece(piece, originCenterX, originCenterY) {
      if (!piece) return -1;
      const m = getBoardMetrics();
      if (!m) return -1;

      const exactCol = (originCenterX - m.firstCenterX) / m.pitchX;
      const exactRow = (originCenterY - m.firstCenterY) / m.pitchY;

      if (exactCol < -0.85 || exactRow < -0.85 || exactCol > n - 0.15 || exactRow > n - 0.15) {
        return -1;
      }

      const baseCol = Math.round(exactCol);
      const baseRow = Math.round(exactRow);
      if (baseCol >= 0 && baseCol < n && baseRow >= 0 && baseRow < n) {
        const directIdx = baseRow * n + baseCol;
        if (core.fits(g, piece, directIdx)) return directIdx;
      }

      // Magnetic snap within 0.55 cell radius to nearest valid anchor
      let bestIdx = -1;
      let bestDist = 0.56;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const c = baseCol + dc;
          const r = baseRow + dr;
          if (c < 0 || c >= n || r < 0 || r >= n) continue;
          const dist = Math.hypot(c - exactCol, r - exactRow);
          if (dist < bestDist && core.fits(g, piece, r * n + c)) {
            bestDist = dist;
            bestIdx = r * n + c;
          }
        }
      }
      return bestIdx;
    }

    function createFloatingPieceEl(piece) {
      removeFloatingPiece();
      const cols = 1 + Math.max(...piece.points.map(p => p[0]));
      const rows = 1 + Math.max(...piece.points.map(p => p[1]));
      const m = getBoardMetrics();
      const unit = Math.max(18, Math.round(m ? m.cellSize : 40));
      const gap = m ? m.gapPx : 3;
      const el = document.createElement("div");
      el.className = "arc-floating-piece";
      el.setAttribute("aria-hidden", "true");
      el.style.cssText = `grid-template-columns:repeat(${cols},${unit}px);grid-template-rows:repeat(${rows},${unit}px);gap:${gap}px;`;
      el.innerHTML = piece.points.map(([x, y]) =>
        `<i class="arc-float-cube" data-c="${piece.color}" style="grid-area:${y + 1}/${x + 1}"></i>`
      ).join("");
      (modal || document.body).appendChild(el);
      return { el, cols, rows, unit, gap };
    }

    function updateFloatingDragPosition(e) {
      if (!activeDrag || !activeDrag.floatingEl) return;
      const { floatingEl, cols, rows, unit, gap, liftY } = activeDrag;
      const totalW = cols * unit + (cols - 1) * gap;
      const totalH = rows * unit + (rows - 1) * gap;
      const left = e.clientX - totalW / 2;
      const top = e.clientY - totalH / 2 - liftY;
      floatingEl.style.transform = `translate3d(${left}px, ${top}px, 0)`;

      // Origin cell (0,0) center in viewport coordinates
      const originCenterX = left + unit / 2;
      const originCenterY = top + unit / 2;
      const piece = g.hand[activeDrag.slotIdx];
      const snapIdx = resolveSnapAnchorForPiece(piece, originCenterX, originCenterY);
      activeDrag.snapIdx = snapIdx;
      showHoverPreview(piece, snapIdx, true);
    }

    // ---------- EVENT BINDINGS ----------
    // Difficulty pills
    root.querySelector(".arc-diff-bar").addEventListener("click", (e) => {
      const pill = e.target.closest("[data-size]");
      if (!pill) return;
      const nextSize = Number(pill.dataset.size);
      if (!sizes.includes(nextSize) || nextSize === n) return;
      sfx()?.tap();
      sync();
      n = nextSize;
      load(false);
    }, listenerOpts);

    // Restart handlers (non-blocking 2-tap confirm when a game is mid-progress)
    function triggerRestart(immediate = false) {
      if (immediate || g.over || moves.length === 0 || awaitingResetConfirm) {
        sfx()?.tap();
        sync();
        load(true);
        return;
      }
      awaitingResetConfirm = true;
      sfx()?.tap();
      if (headerRestartBtn) {
        headerRestartBtn.textContent = "Xác nhận?";
        headerRestartBtn.classList.add("is-confirming");
      }
      clearTimeout(confirmResetTimer);
      confirmResetTimer = setTimeout(resetHeaderConfirmState, 2600);
    }

    if (headerRestartBtn) {
      headerRestartBtn.addEventListener("click", () => triggerRestart(false), listenerOpts);
    }
    overRestartBtn.addEventListener("click", () => triggerRestart(true), listenerOpts);

    // Keyboard controls for 2048 (Arrow keys + WASD)
    document.addEventListener("keydown", (e) => {
      if (isBlocks || g.over) return;
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      const keyMap = {
        ArrowLeft: 0, a: 0, A: 0,
        ArrowUp: 1, w: 1, W: 1,
        ArrowRight: 2, d: 2, D: 2,
        ArrowDown: 3, s: 3, S: 3
      };
      const dir = keyMap[e.key];
      if (dir !== undefined) {
        e.preventDefault();
        play(dir);
      }
    }, listenerOpts);

    // Controls zone click (2048 D-pad)
    controlsZone.addEventListener("click", (e) => {
      if (isBlocks) return;
      const btn = e.target.closest("[data-dir]");
      if (!btn) return;
      play(Number(btn.dataset.dir));
    }, listenerOpts);

    // Desktop board hover & tap-to-place when a dock piece is selected in Block Blast
    board.addEventListener("pointermove", (e) => {
      if (!isBlocks || activeDrag || g.over) return;
      if (e.pointerType === "touch") return;
      const piece = g.hand[slot];
      if (!piece) return;
      const cols = 1 + Math.max(...piece.points.map(p => p[0]));
      const rows = 1 + Math.max(...piece.points.map(p => p[1]));
      const rect = board.getBoundingClientRect();
      const cellW = rect.width / n;
      const cellH = rect.height / n;
      const originX = e.clientX - ((cols - 1) * cellW) / 2;
      const originY = e.clientY - ((rows - 1) * cellH) / 2;
      const snapIdx = resolveSnapAnchorForPiece(piece, originX, originY);
      showHoverPreview(piece, snapIdx, false);
    }, listenerOpts);

    board.addEventListener("pointerleave", () => {
      if (!activeDrag) clearHoverPreview();
    }, listenerOpts);

    // Unified Pointer Drag (Block Blast Floating Piece + Tap-to-Place + 2048 Swipe)
    root.addEventListener("pointerdown", (e) => {
      if (g.over) return;
      if (isBlocks) {
        const dockBtn = e.target.closest("[data-slot]");
        if (dockBtn) {
          e.preventDefault();
          const k = Number(dockBtn.dataset.slot);
          const piece = g.hand[k];
          if (!piece) return;
          slot = k;
          const created = createFloatingPieceEl(piece);
          const liftY = e.pointerType === "touch" ? Math.max(58, created.rows * created.unit * 0.65 + 34) : 0;
          dockBtn.classList.add("is-dragging");
          sfx()?.pickup();
          activeDrag = {
            fromDock: true,
            pointerId: e.pointerId,
            slotIdx: k,
            startX: e.clientX,
            startY: e.clientY,
            moved: false,
            snapIdx: -1,
            floatingEl: created.el,
            cols: created.cols,
            rows: created.rows,
            unit: created.unit,
            gap: created.gap,
            liftY
          };
          try { root.setPointerCapture(e.pointerId); } catch (_) {}
          updateFloatingDragPosition(e);
          return;
        }

        // Tapping directly on the board places the currently selected dock piece
        if (board.contains(e.target)) {
          const piece = g.hand[slot];
          if (!piece) return;
          e.preventDefault();
          const cols = 1 + Math.max(...piece.points.map(p => p[0]));
          const rows = 1 + Math.max(...piece.points.map(p => p[1]));
          const rect = board.getBoundingClientRect();
          const cellW = rect.width / n;
          const cellH = rect.height / n;
          const cellEl = e.target.closest("[data-cell]");
          const directCell = cellEl ? Number(cellEl.dataset.cell) : -1;
          let targetIdx = hoverPreviewIdx >= 0 && core.fits(g, piece, hoverPreviewIdx)
            ? hoverPreviewIdx
            : (directCell >= 0 && core.fits(g, piece, directCell) ? directCell : -1);
          if (targetIdx < 0) {
            const originX = e.clientX - ((cols - 1) * cellW) / 2;
            const originY = e.clientY - ((rows - 1) * cellH) / 2;
            targetIdx = resolveSnapAnchorForPiece(piece, originX, originY);
          }
          if (targetIdx >= 0) {
            play(slot * n * n + targetIdx);
          } else {
            sfx()?.invalid();
          }
        }
        return;
      }

      // 2048 Swipe gesture start
      if (boardFrame.contains(e.target)) {
        activeDrag = {
          fromDock: false,
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY
        };
        try { root.setPointerCapture(e.pointerId); } catch (_) {}
      }
    }, listenerOpts);

    root.addEventListener("pointermove", (e) => {
      if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
      if (isBlocks && activeDrag.fromDock) {
        if (Math.hypot(e.clientX - activeDrag.startX, e.clientY - activeDrag.startY) > 7) {
          activeDrag.moved = true;
        }
        updateFloatingDragPosition(e);
      }
    }, listenerOpts);

    function finishPointer(e, canceled = false) {
      if (!activeDrag || (e && e.pointerId !== activeDrag.pointerId)) return;
      const dragInfo = activeDrag;
      if (isBlocks) removeFloatingPiece();
      activeDrag = null;

      if (isBlocks) {
        clearHoverPreview();
        if (canceled) {
          draw();
          return;
        }
        if (dragInfo.snapIdx >= 0 && core.fits(g, g.hand[dragInfo.slotIdx], dragInfo.snapIdx)) {
          play(dragInfo.slotIdx * n * n + dragInfo.snapIdx);
        } else {
          if (dragInfo.moved) sfx()?.invalid();
          slot = dragInfo.slotIdx;
          draw();
        }
        return;
      }

      if (!canceled && e) {
        const dx = e.clientX - dragInfo.startX;
        const dy = e.clientY - dragInfo.startY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 18) {
          const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 2 : 0) : (dy > 0 ? 3 : 1);
          play(dir);
        }
      }
    }

    root.addEventListener("pointerup", (e) => finishPointer(e, false), listenerOpts);
    root.addEventListener("pointercancel", (e) => finishPointer(e, true), listenerOpts);

    load(false);

    dispose = () => {
      resetHeaderConfirmState();
      removeFloatingPiece();
      sync();
      controller.abort();
      dispose = () => {};
    };
  };
})();
