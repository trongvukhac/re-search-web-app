(function () {
  "use strict";

  const VALID_SIZES = {
    merge: [4, 5, 6],
    blocks: [8, 9, 10],
  };

  const BLOCK_SHAPES = [
    [[0, 0]],
    [[0, 0], [1, 0]],
    [[0, 0], [1, 0], [2, 0]],
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [0, 1], [1, 0], [1, 1]],
    [[0, 0], [1, 0], [0, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 2]],
    [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
  ];

  const SKILL_DEFS = {
    undo: {
      id: "undo",
      kind: "support",
      cost: 30,
      cooldownSec: 4,
      games: ["merge"],
      name: "Quay lại",
      desc: "Lùi lại 1 nước đi vừa trượt trong 2048.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skUndo" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#67e8f9"/><stop offset="1" stop-color="#0284c7"/></linearGradient></defs><path d="M17 9 6 19l11 10v-6c8 0 12 3 15 9 0-11-6-17-15-17V9z" fill="url(#skUndo)" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M15 13.5 9.5 19" stroke="#e0f2fe" stroke-width="2" stroke-linecap="round"/></svg>`,
    },
    reroll: {
      id: "reroll",
      kind: "support",
      cost: 30,
      cooldownSec: 4,
      games: ["blocks"],
      name: "Đổi gạch",
      desc: "Đổi 3 khối gạch mới và ưu tiên có khối đặt được.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skR1" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fde047"/><stop offset="1" stop-color="#f97316"/></linearGradient><linearGradient id="skR2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c084fc"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><path d="M8 18A12 12 0 0 1 28 11l-3 4h10V5l-3.5 3.5A16 16 0 0 0 4 18h4z" fill="url(#skR1)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M32 22A12 12 0 0 1 12 29l3-4H5v10l3.5-3.5A16 16 0 0 0 36 22h-4z" fill="url(#skR2)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
    },
    hammer: {
      id: "hammer",
      kind: "support",
      cost: 50,
      cooldownSec: 6,
      games: ["merge", "blocks"],
      name: "Búa phá",
      desc: "Phá 1 ô trong 2048 hoặc vùng 3x3 trong Xếp gạch, hoàn 10 năng lượng mỗi ô đá phá được.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skHm" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fef08a"/><stop offset=".5" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient></defs><path d="M12 33 23 22" stroke="#f59e0b" stroke-width="5" stroke-linecap="round"/><path d="M12 33 23 22" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/><rect x="17" y="7" width="17" height="11" rx="4" transform="rotate(42 25 12)" fill="url(#skHm)" stroke="#fff" stroke-width="2"/><circle cx="31" cy="9" r="2.2" fill="#fff"/></svg>`,
    },
    shield: {
      id: "shield",
      kind: "support",
      cost: 40,
      cooldownSec: 8,
      games: ["merge", "blocks"],
      name: "Khiên chắn",
      desc: "Chặn 1 đòn kế tiếp trong 5 giây. Chặn trong 2,5 giây đầu hoàn lại 20 năng lượng.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skSh" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#6ee7b7"/><stop offset=".55" stop-color="#10b981"/><stop offset="1" stop-color="#047857"/></linearGradient></defs><path d="M20 4 6 9v10c0 9 6 15 14 17 8-2 14-8 14-17V9L20 4z" fill="url(#skSh)" stroke="#fef08a" stroke-width="2.6" stroke-linejoin="round"/><path d="M20 9v22" stroke="#ffffff55" stroke-width="2"/><path d="M14 19l4 4 8-9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    },
    freeze: {
      id: "freeze",
      kind: "attack",
      cost: 45,
      cooldownSec: 9,
      games: ["merge", "blocks"],
      name: "Khóa ô",
      desc: "Chọn 1 ô trên bàn đối thủ để khóa ô đó và 1 ô kề trong 3 lượt.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skLock" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><path d="M13 18v-5a7 7 0 0 1 14 0v5" fill="none" stroke="#e0f2fe" stroke-width="3.6" stroke-linecap="round"/><rect x="8" y="17" width="24" height="17" rx="5" fill="url(#skLock)" stroke="#fff" stroke-width="2"/><circle cx="20" cy="24.5" r="2.6" fill="#451a03"/><path d="M20 26.5v3.5" stroke="#451a03" stroke-width="2.6" stroke-linecap="round"/></svg>`,
    },
    fog: {
      id: "fog",
      kind: "attack",
      cost: 75,
      cooldownSec: 14,
      games: ["merge", "blocks"],
      name: "Đóng băng",
      desc: "Đóng băng toàn bộ bàn đối thủ trong 3 giây, ngăn mọi thao tác.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skFr" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e0f2fe"/><stop offset="1" stop-color="#0ea5e9"/></linearGradient></defs><polygon points="20,3 34,11 34,29 20,37 6,29 6,11" fill="url(#skFr)" stroke="#fff" stroke-width="2.2"/><g stroke="#fff" stroke-width="2.5" stroke-linecap="round"><line x1="20" y1="8.5" x2="20" y2="31.5"/><line x1="9.5" y1="14.5" x2="30.5" y2="25.5"/><line x1="30.5" y1="14.5" x2="9.5" y2="25.5"/></g><circle cx="20" cy="20" r="3.2" fill="#fff"/></svg>`,
    },
    hazard: {
      id: "hazard",
      kind: "attack",
      cost: 60,
      cooldownSec: 12,
      games: ["merge", "blocks"],
      name: "Phá bàn",
      desc: "Chọn 1 ô đối thủ để thả 2 khối đá trong Xếp gạch hoặc đảo góc ô số trong 2048.",
      icon: `<svg viewBox="0 0 40 40" width="28" height="28"><defs><linearGradient id="skHz" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fef08a"/><stop offset=".5" stop-color="#fb923c"/><stop offset="1" stop-color="#e11d48"/></linearGradient></defs><path d="M23 3 7 22h11l-3 15 18-21H21l2-13z" fill="url(#skHz)" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`,
    },
  };

  function makeRng(seed) {
    let s = (Number(seed) || Date.now()) >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function createHand(rng) {
    return Array.from({ length: 3 }, () => {
      let pts = BLOCK_SHAPES[Math.floor(rng() * BLOCK_SHAPES.length)].map(([x, y]) => [x, y]);
      const rot = Math.floor(rng() * 4);
      for (let r = 0; r < rot; r++) pts = pts.map(([x, y]) => [-y, x]);
      const minX = Math.min(...pts.map((p) => p[0]));
      const minY = Math.min(...pts.map((p) => p[1]));
      return {
        color: Math.floor(rng() * 6) + 1,
        points: pts.map(([x, y]) => [x - minX, y - minY]),
      };
    });
  }

  function addEnergy(g, delta) {
    const base = typeof g.energyFloat === "number" ? g.energyFloat : (Number(g.energy) || 0);
    g.energyFloat = Math.max(0, Math.min(100, base + delta));
    g.energy = Math.floor(g.energyFloat);
    return g.energy;
  }

  function tickPassiveEnergy(g, deltaSec) {
    if (!g || g.over) return false;
    const dt = Math.max(0, Math.min(1, Number(deltaSec) || 0));
    if (dt <= 0) return false;
    const prevInt = Math.floor(typeof g.energyFloat === "number" ? g.energyFloat : (Number(g.energy) || 0));
    const nextInt = addEnergy(g, 1.5 * dt);
    return nextInt !== prevInt;
  }

  function createGame(gameKey, n, seed) {
    const rng = makeRng(seed);
    const state = {
      gameKey,
      n,
      rng,
      cells: Array(n * n).fill(0),
      frozen: {}, // cellIdx -> remainingTurns
      hand: gameKey === "blocks" ? createHand(rng) : [],
      score: 0,
      combo: 0,
      energy: 15,
      energyFloat: 15,
      fever: 0,
      feverUntil: 0,
      shieldUntil: 0,
      shieldActivatedAt: 0,
      fogUntil: 0,
      stealthUntil: 0,
      history: [],
      noMoves: false,
      over: false,
      moves: 0,
    };
    if (gameKey === "merge") {
      spawn2048(state);
      spawn2048(state);
    }
    return state;
  }

  function spawn2048(g) {
    const empty = [];
    for (let i = 0; i < g.cells.length; i++) if (g.cells[i] === 0) empty.push(i);
    if (!empty.length) return -1;
    const idx = empty[Math.floor(g.rng() * empty.length)];
    g.cells[idx] = g.rng() < 0.9 ? 2 : 4;
    return idx;
  }

  function tickFrozen(g) {
    for (const k of Object.keys(g.frozen)) {
      g.frozen[k] -= 1;
      if (g.frozen[k] <= 0) delete g.frozen[k];
    }
  }

  function check2048Over(g) {
    const { n, cells } = g;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === 0) return false;
      const r = Math.floor(i / n);
      const c = i % n;
      if (c + 1 < n && cells[i] === cells[i + 1] && !g.frozen[i] && !g.frozen[i + 1]) return false;
      if (r + 1 < n && cells[i] === cells[i + n] && !g.frozen[i] && !g.frozen[i + n]) return false;
    }
    return true;
  }

  function slide2048(g, dir) {
    if (g.over) return { moved: false };
    const { n, cells } = g;
    const prevCells = cells.slice();
    const prevScore = g.score;
    const prevFrozen = { ...g.frozen };
    let changed = false;
    let gained = 0;
    let mergedCount = 0;
    const mergedCells = [];

    // dir: 0=left, 1=up, 2=right, 3=down
    for (let lineIdx = 0; lineIdx < n; lineIdx++) {
      const idxs = Array.from({ length: n }, (_, j) => (dir % 2 === 1 ? j * n + lineIdx : lineIdx * n + j));
      if (dir >= 2) idxs.reverse();

      // Split segments around frozen cells so frozen tiles stay pinned
      const segs = [];
      let cur = [];
      for (const id of idxs) {
        if (g.frozen[id]) {
          if (cur.length) segs.push(cur);
          cur = [];
        } else {
          cur.push(id);
        }
      }
      if (cur.length) segs.push(cur);

      for (const seg of segs) {
        const vals = seg.map((k) => cells[k]).filter((v) => v > 0);
        const out = [];
        const mergedPos = [];
        for (let i = 0; i < vals.length; i++) {
          if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
            const mv = vals[i] * 2;
            mergedPos.push(out.length);
            out.push(mv);
            gained += mv;
            mergedCount++;
            i++;
          } else {
            out.push(vals[i]);
          }
        }
        seg.forEach((k, pos) => {
          const nv = out[pos] || 0;
          if (cells[k] !== nv) changed = true;
          cells[k] = nv;
          if (mergedPos.includes(pos)) mergedCells.push(k);
        });
      }
    }

    if (!changed) return { moved: false };

    g.history.push({ cells: prevCells, score: prevScore, frozen: prevFrozen });
    if (g.history.length > 5) g.history.shift();

    const now = Date.now();
    const mult = now < g.feverUntil ? 2 : 1;
    g.score += gained * mult;
    g.moves++;

    if (mergedCount > 0) {
      g.combo++;
      addEnergy(g, 3 + Math.min(4, mergedCount) * 2);
      g.fever = Math.min(100, g.fever + 12 + mergedCount * 6);
      if (g.fever >= 100 && now >= g.feverUntil) {
        g.fever = 0;
        g.feverUntil = now + 8000;
      }
    } else {
      g.combo = 0;
      addEnergy(g, 0.8);
    }

    tickFrozen(g);
    const spawnedIdx = spawn2048(g);
    g.noMoves = check2048Over(g);
    return {
      moved: true,
      gained: gained * mult,
      mergedCount,
      mergedCells,
      spawnedIdx,
      combo: g.combo,
      feverActive: now < g.feverUntil,
    };
  }

  function fitsBlock(g, piece, anchorIdx) {
    if (!piece || anchorIdx < 0 || anchorIdx >= g.cells.length) return false;
    const ar = Math.floor(anchorIdx / g.n);
    const ac = anchorIdx % g.n;
    return piece.points.every(([dx, dy]) => {
      const r = ar + dy;
      const c = ac + dx;
      if (r < 0 || r >= g.n || c < 0 || c >= g.n) return false;
      const id = r * g.n + c;
      return g.cells[id] === 0 && !g.frozen[id];
    });
  }

  function checkBlocksOver(g) {
    for (const piece of g.hand) {
      if (!piece) continue;
      for (let i = 0; i < g.cells.length; i++) {
        if (fitsBlock(g, piece, i)) return false;
      }
    }
    return true;
  }

  function checkNoMoves(g) {
    if (!g) return false;
    return g.gameKey === "merge" ? check2048Over(g) : checkBlocksOver(g);
  }

  function placeBlock(g, slot, anchorIdx) {
    if (g.over) return { placed: false };
    const piece = g.hand[slot];
    if (!fitsBlock(g, piece, anchorIdx)) return { placed: false };
    const ar = Math.floor(anchorIdx / g.n);
    const ac = anchorIdx % g.n;
    const placedCells = [];
    for (const [dx, dy] of piece.points) {
      const id = (ar + dy) * g.n + (ac + dx);
      g.cells[id] = piece.color;
      placedCells.push(id);
    }
    g.hand[slot] = null;

    const toClear = new Set();
    const clearRows = [];
    const clearCols = [];
    let lines = 0;
    for (let r = 0; r < g.n; r++) {
      let fullR = true;
      let fullC = true;
      for (let j = 0; j < g.n; j++) {
        if (g.cells[r * g.n + j] === 0) fullR = false;
        if (g.cells[j * g.n + r] === 0) fullC = false;
      }
      if (fullR) {
        lines++;
        clearRows.push(r);
        for (let j = 0; j < g.n; j++) toClear.add(r * g.n + j);
      }
      if (fullC) {
        lines++;
        clearCols.push(r);
        for (let j = 0; j < g.n; j++) toClear.add(j * g.n + r);
      }
    }
    for (const idx of toClear) {
      g.cells[idx] = 0;
      delete g.frozen[idx];
    }

    const now = Date.now();
    const mult = now < g.feverUntil ? 2 : 1;
    const basePts = piece.points.length + 12 * lines * lines;
    g.score += basePts * mult;
    g.moves++;

    if (lines > 0) {
      g.combo++;
      addEnergy(g, 5 + lines * 5);
      g.fever = Math.min(100, g.fever + 20 + lines * 16);
      if (g.fever >= 100 && now >= g.feverUntil) {
        g.fever = 0;
        g.feverUntil = now + 8000;
      }
    } else {
      g.combo = 0;
      addEnergy(g, 1.5);
    }

    tickFrozen(g);
    if (g.hand.every((p) => p === null)) g.hand = createHand(g.rng);
    g.noMoves = checkBlocksOver(g);
    return {
      placed: true,
      lines,
      gained: basePts * mult,
      cleared: toClear.size,
      clearedCells: [...toClear],
      clearRows,
      clearCols,
      placedCells,
      combo: g.combo,
      color: piece.color,
      feverActive: now < g.feverUntil,
    };
  }

  function getOrthogonalNeighbors(n, idx) {
    const r = Math.floor(idx / n);
    const c = idx % n;
    const out = [];
    if (r > 0) out.push((r - 1) * n + c);
    if (r + 1 < n) out.push((r + 1) * n + c);
    if (c > 0) out.push(r * n + (c - 1));
    if (c + 1 < n) out.push(r * n + (c + 1));
    return out;
  }

  function createSmartHand(g) {
    let last = createHand(g.rng);
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = attempt === 0 ? last : createHand(g.rng);
      last = candidate;
      const fits = candidate.some((piece) => {
        for (let i = 0; i < g.cells.length; i++) {
          if (fitsBlock(g, piece, i)) return true;
        }
        return false;
      });
      if (fits) return candidate;
    }
    // Guarantee at least one playable rescue piece if any empty unlocked cell exists
    const single = { color: Math.floor(g.rng() * 6) + 1, points: [[0, 0]] };
    const hasSingleFit = g.cells.some((_, i) => fitsBlock(g, single, i));
    if (hasSingleFit) {
      last[0] = single;
    }
    return last;
  }

  function applyHammer(g, targetIdx) {
    if (g.gameKey === "merge") {
      if (g.cells[targetIdx] === 0 && !g.frozen[targetIdx]) return { ok: false, stonesBroken: 0, affected: [] };
      g.cells[targetIdx] = 0;
      delete g.frozen[targetIdx];
      g.noMoves = check2048Over(g);
      return { ok: true, stonesBroken: 0, affected: [targetIdx] };
    }
    const r0 = Math.floor(targetIdx / g.n);
    const c0 = targetIdx % g.n;
    let cleared = 0;
    let stonesBroken = 0;
    const affected = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r >= 0 && r < g.n && c >= 0 && c < g.n) {
          const id = r * g.n + c;
          if (g.cells[id] === 9) stonesBroken++;
          if (g.cells[id] !== 0 || g.frozen[id]) {
            g.cells[id] = 0;
            delete g.frozen[id];
            affected.push(id);
            cleared++;
          }
        }
      }
    }
    if (stonesBroken > 0) addEnergy(g, stonesBroken * 10);
    g.noMoves = checkBlocksOver(g);
    return { ok: cleared > 0, stonesBroken, affected };
  }

  function applyIncomingAttack(g, skill, targetIdx = -1) {
    const now = Date.now();
    if (now < g.shieldUntil) {
      const perfectParry = now - (g.shieldActivatedAt || 0) <= 2500;
      g.shieldUntil = 0;
      g.shieldActivatedAt = 0;
      if (perfectParry) addEnergy(g, 20);
      return { blocked: true, perfectParry };
    }
    const hasTarget = Number.isInteger(targetIdx) && targetIdx >= 0 && targetIdx < g.cells.length;
    if (skill === "freeze") {
      const affected = [];
      if (hasTarget && !g.frozen[targetIdx]) {
        g.frozen[targetIdx] = 3;
        affected.push(targetIdx);
        const neigh = getOrthogonalNeighbors(g.n, targetIdx).filter((i) => !g.frozen[i]);
        const preferred = neigh.filter((i) => (g.gameKey === "blocks" ? g.cells[i] === 0 : g.cells[i] > 0));
        const pool = preferred.length ? preferred : neigh;
        if (pool.length) {
          const pick = pool[Math.floor(Math.random() * pool.length)];
          g.frozen[pick] = 3;
          affected.push(pick);
        }
      }
      if (affected.length < 2) {
        const candidates = [];
        for (let i = 0; i < g.cells.length; i++) {
          if (!g.frozen[i] && (g.gameKey === "blocks" ? g.cells[i] === 0 : g.cells[i] > 0)) {
            candidates.push(i);
          }
        }
        while (affected.length < 2 && candidates.length) {
          const pick = Math.floor(Math.random() * candidates.length);
          const [idx] = candidates.splice(pick, 1);
          g.frozen[idx] = 3;
          affected.push(idx);
        }
      }
      g.noMoves = checkNoMoves(g);
      return { blocked: false, affected };
    }
    if (skill === "fog") {
      g.fogUntil = now + 3000;
      return { blocked: false };
    }
    if (skill === "hazard") {
      if (g.gameKey === "blocks") {
        const placed = [];
        if (hasTarget) {
          const near = [targetIdx, ...getOrthogonalNeighbors(g.n, targetIdx)].filter(
            (i) => g.cells[i] === 0 && !g.frozen[i]
          );
          for (const i of near) {
            if (placed.length >= 2) break;
            g.cells[i] = 9;
            placed.push(i);
          }
        }
        if (placed.length < 2) {
          const empties = [];
          for (let i = 0; i < g.cells.length; i++) if (g.cells[i] === 0 && !g.frozen[i]) empties.push(i);
          while (placed.length < 2 && empties.length) {
            const pick = Math.floor(Math.random() * empties.length);
            const [idx] = empties.splice(pick, 1);
            g.cells[idx] = 9;
            placed.push(idx);
          }
        }
        g.noMoves = checkBlocksOver(g);
        return { blocked: false, affected: placed };
      } else if (hasTarget && g.cells[targetIdx] > 0) {
        const r = Math.floor(targetIdx / g.n);
        const c = targetIdx % g.n;
        let oppIdx = (g.n - 1 - r) * g.n + (g.n - 1 - c);
        if (oppIdx === targetIdx || g.cells[oppIdx] === g.cells[targetIdx]) {
          let bestDist = -1;
          for (let i = 0; i < g.cells.length; i++) {
            if (i === targetIdx || g.cells[i] === g.cells[targetIdx]) continue;
            const ir = Math.floor(i / g.n), ic = i % g.n;
            const dist = Math.abs(ir - r) + Math.abs(ic - c);
            if (dist > bestDist) { bestDist = dist; oppIdx = i; }
          }
        }
        if (oppIdx !== targetIdx) {
          const tmp = g.cells[targetIdx];
          g.cells[targetIdx] = g.cells[oppIdx];
          g.cells[oppIdx] = tmp;
          const fa = g.frozen[targetIdx];
          const fb = g.frozen[oppIdx];
          if (fb) g.frozen[targetIdx] = fb; else delete g.frozen[targetIdx];
          if (fa) g.frozen[oppIdx] = fa; else delete g.frozen[oppIdx];
        }
        g.noMoves = check2048Over(g);
        return { blocked: false, affected: [targetIdx, oppIdx] };
      } else {
        slide2048(g, Math.floor(Math.random() * 4));
      }
      g.noMoves = checkNoMoves(g);
      return { blocked: false };
    }
    return { blocked: false };
  }

  function pickSmartTargetIdx(oppCells, oppFrozen, n, gameKey, skill) {
    if (!Array.isArray(oppCells) || oppCells.length < n * n) return -1;
    const frozenSet = new Set(Array.isArray(oppFrozen) ? oppFrozen : []);
    if (gameKey === "merge") {
      let bestIdx = -1, bestVal = 0;
      for (let i = 0; i < n * n; i++) {
        if (!frozenSet.has(i) && (oppCells[i] || 0) > bestVal) {
          bestVal = oppCells[i];
          bestIdx = i;
        }
      }
      return bestIdx;
    }
    let bestIdx = -1, bestScore = -1;
    const center = (n - 1) / 2;
    for (let i = 0; i < n * n; i++) {
      if ((oppCells[i] || 0) !== 0 || frozenSet.has(i)) continue;
      const r = Math.floor(i / n), c = i % n;
      let fill = 0;
      for (let j = 0; j < n; j++) {
        if ((oppCells[r * n + j] || 0) > 0) fill++;
        if ((oppCells[j * n + c] || 0) > 0) fill++;
      }
      const centerBonus = n - (Math.abs(r - center) + Math.abs(c - center));
      const sc = skill === "hazard" ? centerBonus * 2 + fill : fill * 2 + centerBonus;
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    }
    return bestIdx;
  }

  function pickBotTargetIdx(playerGame, skill, difficulty) {
    if (!playerGame || difficulty === "easy") return -1;
    if (difficulty === "medium" && Math.random() < 0.5) return -1;
    const { n, cells } = playerGame;
    if (playerGame.gameKey === "merge") {
      let bestIdx = -1, bestVal = -1;
      for (let i = 0; i < cells.length; i++) {
        if (cells[i] > bestVal && !playerGame.frozen[i]) {
          bestVal = cells[i];
          bestIdx = i;
        }
      }
      return bestIdx;
    }
    // Blocks: target empty cell in densest row/col or nearest center (insane also prioritizes blocking near-full lines)
    let bestIdx = -1, bestScore = -1;
    const center = (n - 1) / 2;
    const isInsane = difficulty === "insane";
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== 0 || playerGame.frozen[i]) continue;
      const r = Math.floor(i / n), c = i % n;
      let fillR = 0, fillC = 0;
      for (let j = 0; j < n; j++) {
        if (cells[r * n + j] > 0) fillR++;
        if (cells[j * n + c] > 0) fillC++;
      }
      const fill = fillR + fillC;
      const nearFullBonus = isInsane ? ((fillR >= n - 2 ? 10 : 0) + (fillC >= n - 2 ? 10 : 0)) : 0;
      const centerBonus = n - (Math.abs(r - center) + Math.abs(c - center));
      const sc = (skill === "hazard" ? centerBonus * 2 + fill : fill * 2 + centerBonus) + nearFullBonus;
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    }
    return bestIdx;
  }

  function eval2048Board(cells, n) {
    let empty = 0;
    let maxTile = 0;
    let snake = 0;
    let smooth = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const idx = r * n + c;
        const v = cells[idx] || 0;
        if (v === 0) {
          empty++;
          continue;
        }
        if (v > maxTile) maxTile = v;
        // Snake weights anchored at bottom-left (n-1, 0)
        const rowFromBottom = n - 1 - r;
        const colInSnake = rowFromBottom % 2 === 0 ? c : n - 1 - c;
        const rank = rowFromBottom * n + (n - 1 - colInSnake);
        snake += v * Math.pow(0.55, n * n - 1 - rank);
        const lv = Math.log2(v);
        if (c + 1 < n && cells[idx + 1] > 0) {
          smooth -= Math.abs(lv - Math.log2(cells[idx + 1]));
        }
        if (r + 1 < n && cells[idx + n] > 0) {
          smooth -= Math.abs(lv - Math.log2(cells[idx + n]));
        }
      }
    }
    const cornerIdx = (n - 1) * n;
    const cornerBonus = cells[cornerIdx] === maxTile ? maxTile * 6 : -maxTile * 1.5;
    return empty * 140 + snake * 8 + smooth * 18 + cornerBonus;
  }

  function simulate2048Slide(botState, dir) {
    const n = botState.n;
    const cells = botState.cells.slice();
    const frozen = { ...botState.frozen };
    let moved = false;
    let scoreGain = 0;
    let mergedCount = 0;
    const horizontal = dir === 0 || dir === 2;
    const reverse = dir === 2 || dir === 3;

    for (let line = 0; line < n; line++) {
      const idxs = [];
      for (let k = 0; k < n; k++) {
        const p = reverse ? n - 1 - k : k;
        idxs.push(horizontal ? line * n + p : p * n + line);
      }
      let seg = [];
      const flushSeg = () => {
        if (!seg.length) return;
        const vals = seg.map((i) => cells[i]).filter((v) => v > 0);
        const merged = [];
        for (let i = 0; i < vals.length; i++) {
          if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
            const nv = vals[i] * 2;
            merged.push(nv);
            scoreGain += nv;
            mergedCount++;
            i++;
          } else {
            merged.push(vals[i]);
          }
        }
        while (merged.length < seg.length) merged.push(0);
        for (let i = 0; i < seg.length; i++) {
          if (cells[seg[i]] !== merged[i]) moved = true;
          cells[seg[i]] = merged[i];
        }
        seg = [];
      };
      for (const idx of idxs) {
        if (frozen[idx]) flushSeg();
        else seg.push(idx);
      }
      flushSeg();
    }
    return { moved, scoreGain, mergedCount, evalScore: moved ? eval2048Board(cells, n) : -1e9 };
  }

  function countLinesIfPlaced(botState, piece, anchorIdx) {
    const n = botState.n;
    const ar = Math.floor(anchorIdx / n);
    const ac = anchorIdx % n;
    const placed = new Set();
    for (const [dx, dy] of piece.points) placed.add((ar + dy) * n + (ac + dx));
    let lines = 0;
    for (let r = 0; r < n; r++) {
      let fullR = true, fullC = true;
      for (let c = 0; c < n; c++) {
        if (!botState.cells[r * n + c] && !placed.has(r * n + c)) fullR = false;
        if (!botState.cells[c * n + r] && !placed.has(c * n + r)) fullC = false;
      }
      if (fullR) lines++;
      if (fullC) lines++;
    }
    return lines;
  }

  function evalBlocksPlacement(botState, piece, anchorIdx) {
    const n = botState.n;
    const cells = botState.cells.slice();
    const ar = Math.floor(anchorIdx / n);
    const ac = anchorIdx % n;
    let touching = 0;
    for (const [dx, dy] of piece.points) {
      const r = ar + dy;
      const c = ac + dx;
      const idx = r * n + c;
      cells[idx] = piece.color;
      if (r === 0 || r === n - 1 || c === 0 || c === n - 1) touching++;
      for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && botState.cells[nr * n + nc] > 0) touching++;
      }
    }
    const clearRows = [];
    const clearCols = [];
    for (let r = 0; r < n; r++) {
      let fullR = true, fullC = true;
      for (let c = 0; c < n; c++) {
        if (!cells[r * n + c]) fullR = false;
        if (!cells[c * n + r]) fullC = false;
      }
      if (fullR) clearRows.push(r);
      if (fullC) clearCols.push(r);
    }
    const toClear = new Set();
    for (const r of clearRows) for (let c = 0; c < n; c++) toClear.add(r * n + c);
    for (const c of clearCols) for (let r = 0; r < n; r++) toClear.add(r * n + c);
    let stonesCleared = 0;
    for (const idx of toClear) {
      if (cells[idx] === 9) stonesCleared++;
      cells[idx] = 0;
    }
    let occupied = 0;
    let isolatedHoles = 0;
    let nearComplete = 0;
    for (let r = 0; r < n; r++) {
      let rFill = 0, cFill = 0;
      for (let c = 0; c < n; c++) {
        const idx = r * n + c;
        if (cells[idx] > 0) {
          occupied++;
          rFill++;
        } else {
          let blockedSides = 0;
          if (r === 0 || cells[(r - 1) * n + c] > 0) blockedSides++;
          if (r === n - 1 || cells[(r + 1) * n + c] > 0) blockedSides++;
          if (c === 0 || cells[r * n + (c - 1)] > 0) blockedSides++;
          if (c === n - 1 || cells[r * n + (c + 1)] > 0) blockedSides++;
          if (blockedSides === 4) isolatedHoles++;
        }
        if (cells[c * n + r] > 0) cFill++;
      }
      if (rFill === n - 1) nearComplete++;
      if (cFill === n - 1) nearComplete++;
    }
    let has3x3Open = 0;
    for (let r = 0; r <= n - 3 && !has3x3Open; r++) {
      for (let c = 0; c <= n - 3; c++) {
        let open = true;
        for (let dy = 0; dy < 3 && open; dy++) {
          for (let dx = 0; dx < 3; dx++) {
            if (cells[(r + dy) * n + (c + dx)] > 0) { open = false; break; }
          }
        }
        if (open) { has3x3Open = 1; break; }
      }
    }
    const lines = clearRows.length + clearCols.length;
    return (
      lines * 160 +
      lines * lines * 70 +
      stonesCleared * 45 +
      touching * 6 +
      nearComplete * 9 +
      has3x3Open * 30 -
      isolatedHoles * 24 -
      occupied * 1.5
    );
  }

  function tryInsaneHammerRescue(botState) {
    if (botState.energy < 50) return false;
    const { n, cells } = botState;
    let bestIdx = -1, bestVal = -1, totalStones = 0;
    for (let i = 0; i < cells.length; i++) if (cells[i] === 9) totalStones++;
    if (totalStones < 2) return false;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let val = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr, nc = c + dc;
            if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
            const v = cells[nr * n + nc];
            if (v === 9) val += 10;
            else if (v > 0) val += 1;
          }
        }
        if (val > bestVal) { bestVal = val; bestIdx = r * n + c; }
      }
    }
    if (bestIdx >= 0 && bestVal >= 12) {
      const prevEnergy = botState.energy;
      const hRes = applyHammer(botState, bestIdx);
      if (hRes?.ok) {
        botState.energyFloat = Math.min(100, Math.max(0, prevEnergy - 50 + (hRes.stonesBroken || 0) * 10));
        botState.energy = Math.floor(botState.energyFloat);
        return true;
      }
    }
    return false;
  }

  function findBestBlocksMove(botState, difficulty) {
    let bestPick = null;
    for (let slot = 0; slot < botState.hand.length; slot++) {
      const p = botState.hand[slot];
      if (!p) continue;
      for (let i = 0; i < botState.cells.length; i++) {
        if (!fitsBlock(botState, p, i)) continue;
        let rank;
        if (difficulty === "insane") {
          rank = evalBlocksPlacement(botState, p, i);
        } else if (difficulty === "hard") {
          rank = countLinesIfPlaced(botState, p, i) * 60 + p.points.length + Math.random() * 6;
        } else {
          rank = Math.random() * 2;
        }
        if (!bestPick || rank > bestPick.rank) bestPick = { slot, i, rank };
      }
    }
    return bestPick;
  }

  function stepBot(botState, difficulty) {
    if (botState.over) return { action: "over" };
    if (botState.gameKey === "merge") {
      const dirs = [0, 1, 2, 3];
      if (difficulty === "insane") {
        let bestDir = -1, bestRank = -1e12;
        for (const d of dirs) {
          const sim = simulate2048Slide(botState, d);
          if (!sim.moved) continue;
          const rank = sim.evalScore + sim.scoreGain * 2.5 + sim.mergedCount * 45;
          if (rank > bestRank) { bestRank = rank; bestDir = d; }
        }
        if (bestDir >= 0) {
          const r = slide2048(botState, bestDir);
          if (r.moved) return { action: "move", score: botState.score };
        }
      } else if (difficulty === "hard" && Math.random() < 0.7) {
        let bestDir = -1, bestRank = -1e12;
        for (const d of dirs) {
          const sim = simulate2048Slide(botState, d);
          if (!sim.moved) continue;
          const rank = sim.scoreGain * 1.5 + sim.mergedCount * 35 + Math.random() * 40;
          if (rank > bestRank) { bestRank = rank; bestDir = d; }
        }
        if (bestDir >= 0) {
          const r = slide2048(botState, bestDir);
          if (r.moved) return { action: "move", score: botState.score };
        }
      }
      const preferred = difficulty === "hard" || difficulty === "insane" ? [0, 3, 2, 1] : dirs;
      for (const d of preferred) {
        const order = difficulty === "easy" ? dirs[Math.floor(Math.random() * 4)] : d;
        const r = slide2048(botState, order);
        if (r.moved) return { action: "move", score: botState.score };
      }
      for (const d of dirs) {
        const r = slide2048(botState, d);
        if (r.moved) return { action: "move", score: botState.score };
      }
      botState.over = true;
      return { action: "over" };
    }
    // Block Blast bot
    if (difficulty === "insane") {
      let filled = 0;
      for (let i = 0; i < botState.cells.length; i++) if (botState.cells[i] > 0) filled++;
      if (filled / botState.cells.length >= 0.72) {
        if (tryInsaneHammerRescue(botState)) {
          return { action: "move", score: botState.score };
        }
      }
    }
    let bestPick = findBestBlocksMove(botState, difficulty);
    if (!bestPick && difficulty === "insane") {
      if (tryInsaneHammerRescue(botState)) {
        bestPick = findBestBlocksMove(botState, difficulty);
      }
      if (!bestPick && botState.energy >= 30) {
        addEnergy(botState, -30);
        botState.hand = createSmartHand(botState);
        bestPick = findBestBlocksMove(botState, difficulty);
      }
    }
    if (!bestPick) {
      botState.noMoves = true;
      botState.over = true;
      return { action: "over" };
    }
    placeBlock(botState, bestPick.slot, bestPick.i);
    botState.noMoves = checkBlocksOver(botState);
    return { action: "move", score: botState.score };
  }

  window.RSGamesEngine = {
    VALID_SIZES,
    SKILL_DEFS,
    createGame,
    createHand,
    createSmartHand,
    addEnergy,
    tickPassiveEnergy,
    checkNoMoves,
    slide2048,
    fitsBlock,
    placeBlock,
    applyHammer,
    applyIncomingAttack,
    pickBotTargetIdx,
    pickSmartTargetIdx,
    stepBot,
  };
})();
