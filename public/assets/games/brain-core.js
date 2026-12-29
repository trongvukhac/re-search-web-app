(function () {
  "use strict";
  const DIFF_LABELS = ["Dễ", "Vừa", "Khó", "Thử thách"];
  const COMPANION_SPRITES = [
    "/public/assets/bookshelf/companions/may-0.webp",
    "/public/assets/bookshelf/companions/may-15.webp",
    "/public/assets/bookshelf/companions/may-30.webp",
    "/public/assets/bookshelf/companions/may-45.webp",
    "/public/assets/bookshelf/companions/may-4.webp",
    "/public/assets/bookshelf/companions/may-19.webp",
    "/public/assets/bookshelf/companions/may-36.webp",
    "/public/assets/bookshelf/companions/may-52.webp"
  ];
  function hashSeedString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seedInt) {
    let a = (seedInt >>> 0) || 123456789;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function getDailyGameSeedAndDifficulty(todayKey, gameKey) {
    const seed = hashSeedString(`RS_BRAIN_V3:${todayKey}:${gameKey}`);
    const rng = createRng(seed ^ 0x9e3779b9);
    const roll = rng();
    // Phân bổ ngẫu nhiên đa dạng từ Dễ đến Thử thách mỗi ngày cho từng trò độc lập
    const diffLevel = roll < 0.24 ? 0 : roll < 0.56 ? 1 : roll < 0.82 ? 2 : 3;
    const petSprite = COMPANION_SPRITES[seed % COMPANION_SPRITES.length];
    return {
      seed,
      diffLevel,
      diffLabel: DIFF_LABELS[diffLevel],
      petSprite
    };
  }

  function sudokuBoxIdx(r, c) {
    return Math.floor(r / 2) * 2 + Math.floor(c / 3);
  }

  function sudokuCandidatesMask(board, r, c) {
    let used = 0;
    const bRow = Math.floor(r / 2) * 2;
    const bCol = Math.floor(c / 3) * 3;
    for (let i = 0; i < 6; i++) {
      if (board[r * 6 + i]) used |= 1 << board[r * 6 + i];
      if (board[i * 6 + c]) used |= 1 << board[i * 6 + c];
    }
    for (let dr = 0; dr < 2; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        const v = board[(bRow + dr) * 6 + (bCol + dc)];
        if (v) used |= 1 << v;
      }
    }
    return (~used) & 0b1111110;
  }

  function countSudoku6Solutions(board, limit = 2) {
    let bestIdx = -1;
    let bestCount = 99;
    let bestMask = 0;
    for (let idx = 0; idx < 36; idx++) {
      if (board[idx] !== 0) continue;
      const r = Math.floor(idx / 6), c = idx % 6;
      const mask = sudokuCandidatesMask(board, r, c);
      let cnt = 0;
      for (let v = 1; v <= 6; v++) if (mask & (1 << v)) cnt++;
      if (cnt === 0) return 0;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = idx;
        bestMask = mask;
        if (cnt === 1) break;
      }
    }
    if (bestIdx === -1) return 1;
    let total = 0;
    for (let v = 1; v <= 6; v++) {
      if (!(bestMask & (1 << v))) continue;
      board[bestIdx] = v;
      total += countSudoku6Solutions(board, limit - total);
      board[bestIdx] = 0;
      if (total >= limit) return total;
    }
    return total;
  }

  function generateMiniSudoku(seed, diffLevel) {
    const rng = createRng(seed);
    const solution = new Array(36).fill(0);

    function fill(idx) {
      if (idx === 36) return true;
      const r = Math.floor(idx / 6), c = idx % 6;
      const mask = sudokuCandidatesMask(solution, r, c);
      const digits = shuffleInPlace([1, 2, 3, 4, 5, 6], rng);
      for (const d of digits) {
        if (mask & (1 << d)) {
          solution[idx] = d;
          if (fill(idx + 1)) return true;
          solution[idx] = 0;
        }
      }
      return false;
    }
    fill(0);

    // Số lượng số cho sẵn theo cấp độ: Dễ (17-19), Vừa (14-16), Khó (11-13), Thử thách (9-10)
    const targetRanges = [
      [17, 19],
      [14, 16],
      [11, 13],
      [9, 10]
    ];
    const [minG, maxG] = targetRanges[diffLevel] || targetRanges[1];
    const targetGivens = minG + Math.floor(rng() * (maxG - minG + 1));

    const givens = solution.slice();
    let givenCount = 36;
    const archetype = Math.floor(rng() * 5);

    if (archetype === 0 && diffLevel <= 2) {
      // Đối xứng tâm
      const pairs = [];
      for (let i = 0; i < 18; i++) pairs.push([i, 35 - i]);
      shuffleInPlace(pairs, rng);
      for (const [a, b] of pairs) {
        if (givenCount - 2 < targetGivens) continue;
        const va = givens[a], vb = givens[b];
        givens[a] = 0; givens[b] = 0;
        if (countSudoku6Solutions(givens.slice(), 2) === 1) givenCount -= 2;
        else { givens[a] = va; givens[b] = vb; }
      }
    } else if (archetype === 1 && diffLevel <= 2) {
      // Đối xứng trục dọc
      const pairs = [];
      for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) pairs.push([r * 6 + c, r * 6 + (5 - c)]);
      shuffleInPlace(pairs, rng);
      for (const [a, b] of pairs) {
        if (givenCount - 2 < targetGivens) continue;
        const va = givens[a], vb = givens[b];
        givens[a] = 0; givens[b] = 0;
        if (countSudoku6Solutions(givens.slice(), 2) === 1) givenCount -= 2;
        else { givens[a] = va; givens[b] = vb; }
      }
    }

    // Tinh chỉnh đơn lẻ để đạt đúng độ sâu targetGivens (kể cả mốc 9-10 ô ở Thử thách)
    const singleOrder = shuffleInPlace(Array.from({ length: 36 }, (_, i) => i), rng);
    if (archetype === 2) {
      // Ưu tiên bóc lõi trung tâm trước
      singleOrder.sort((a, b) => {
        const ra = Math.floor(a / 6), ca = a % 6;
        const rb = Math.floor(b / 6), cb = b % 6;
        const da = Math.abs(ra - 2.5) + Math.abs(ca - 2.5);
        const db = Math.abs(rb - 2.5) + Math.abs(cb - 2.5);
        return da - db;
      });
    } else if (archetype === 3) {
      // Ưu tiên giữ đường chéo
      singleOrder.sort((a, b) => {
        const diagA = (Math.floor(a / 6) === a % 6 || Math.floor(a / 6) + (a % 6) === 5) ? 1 : 0;
        const diagB = (Math.floor(b / 6) === b % 6 || Math.floor(b / 6) + (b % 6) === 5) ? 1 : 0;
        return diagA - diagB;
      });
    }

    for (const idx of singleOrder) {
      if (givenCount <= targetGivens) break;
      if (givens[idx] === 0) continue;
      const prev = givens[idx];
      givens[idx] = 0;
      if (countSudoku6Solutions(givens.slice(), 2) === 1) {
        givenCount -= 1;
      } else {
        givens[idx] = prev;
      }
    }

    return { givens, solution, givenCount };
  }

  // ==========================================================================
  // 2. GENERATOR: CÂN BẰNG XU (6×6 Xu vàng=1, Xu đỏ=2, đa cấp độ = & ×)
  // ==========================================================================
  const VALID_TANGO_LINES = (function buildValidLines() {
    const res = [];
    for (let m = 0; m < 64; m++) {
      const row = [];
      let ones = 0;
      for (let i = 0; i < 6; i++) {
        const bit = (m >> i) & 1;
        if (bit) ones++;
        row.push(bit ? 1 : 2);
      }
      if (ones !== 3) continue;
      let triple = false;
      for (let i = 0; i < 4; i++) {
        if (row[i] === row[i + 1] && row[i] === row[i + 2]) triple = true;
      }
      if (!triple) res.push(row);
    }
    return res;
  })();

  function solveTangoByDeduction(initialGrid, hClues, vClues) {
    const g = initialGrid.slice();
    let progress = true;
    while (progress) {
      progress = false;

      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 5; c++) {
          const sign = hClues[r * 5 + c];
          if (!sign) continue;
          const a = r * 6 + c, b = r * 6 + c + 1;
          if (g[a] && !g[b]) { g[b] = sign === "=" ? g[a] : (3 - g[a]); progress = true; }
          else if (!g[a] && g[b]) { g[a] = sign === "=" ? g[b] : (3 - g[b]); progress = true; }
        }
      }
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          const sign = vClues[r * 6 + c];
          if (!sign) continue;
          const a = r * 6 + c, b = (r + 1) * 6 + c;
          if (g[a] && !g[b]) { g[b] = sign === "=" ? g[a] : (3 - g[a]); progress = true; }
          else if (!g[a] && g[b]) { g[a] = sign === "=" ? g[b] : (3 - g[b]); progress = true; }
        }
      }

      for (let r = 0; r < 6; r++) {
        const valid = VALID_TANGO_LINES.filter(cand => {
          for (let c = 0; c < 6; c++) {
            if (g[r * 6 + c] && g[r * 6 + c] !== cand[c]) return false;
          }
          for (let c = 0; c < 5; c++) {
            const sign = hClues[r * 5 + c];
            if (sign === "=" && cand[c] !== cand[c + 1]) return false;
            if (sign === "x" && cand[c] === cand[c + 1]) return false;
          }
          return true;
        });
        if (valid.length === 0) return { solved: false, invalid: true, grid: g };
        for (let c = 0; c < 6; c++) {
          if (g[r * 6 + c]) continue;
          const v0 = valid[0][c];
          if (valid.every(cand => cand[c] === v0)) {
            g[r * 6 + c] = v0;
            progress = true;
          }
        }
      }

      for (let c = 0; c < 6; c++) {
        const valid = VALID_TANGO_LINES.filter(cand => {
          for (let r = 0; r < 6; r++) {
            if (g[r * 6 + c] && g[r * 6 + c] !== cand[r]) return false;
          }
          for (let r = 0; r < 5; r++) {
            const sign = vClues[r * 6 + c];
            if (sign === "=" && cand[r] !== cand[r + 1]) return false;
            if (sign === "x" && cand[r] === cand[r + 1]) return false;
          }
          return true;
        });
        if (valid.length === 0) return { solved: false, invalid: true, grid: g };
        for (let r = 0; r < 6; r++) {
          if (g[r * 6 + c]) continue;
          const v0 = valid[0][r];
          if (valid.every(cand => cand[r] === v0)) {
            g[r * 6 + c] = v0;
            progress = true;
          }
        }
      }
    }

    return { solved: g.every(v => v === 1 || v === 2), invalid: false, grid: g };
  }

  function generateTango(seed, diffLevel) {
    const rng = createRng(seed);
    const rows = [];

    function pickRow(r) {
      if (r === 6) {
        for (let c = 0; c < 6; c++) {
          let ones = 0;
          for (let rr = 0; rr < 6; rr++) {
            if (rows[rr][c] === 1) ones++;
            if (rr >= 2 && rows[rr][c] === rows[rr - 1][c] && rows[rr][c] === rows[rr - 2][c]) return false;
          }
          if (ones !== 3) return false;
        }
        return true;
      }
      const candidates = shuffleInPlace(VALID_TANGO_LINES.slice(), rng);
      for (const cand of candidates) {
        let ok = true;
        for (let c = 0; c < 6; c++) {
          if (r >= 2 && cand[c] === rows[r - 1][c] && cand[c] === rows[r - 2][c]) { ok = false; break; }
          let ones = cand[c] === 1 ? 1 : 0;
          let twos = cand[c] === 2 ? 1 : 0;
          for (let rr = 0; rr < r; rr++) {
            if (rows[rr][c] === 1) ones++; else twos++;
          }
          if (ones > 3 || twos > 3) { ok = false; break; }
        }
        if (!ok) continue;
        rows.push(cand);
        if (pickRow(r + 1)) return true;
        rows.pop();
      }
      return false;
    }
    pickRow(0);

    const solution = [];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) solution.push(rows[r][c]);

    // Độ khó cao: đặt nhiều ràng buộc = & × liên hoàn và rút thật sâu số xu cho sẵn!
    const seedEdgeCounts = [6, 10, 15, 22];
    const minGivenFloor = [11, 8, 5, 2][diffLevel] ?? 8;

    const hClues = new Array(30).fill("");
    const vClues = new Array(30).fill("");
    const allEdges = [];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) allEdges.push(["h", r * 5 + c, r * 6 + c, r * 6 + c + 1]);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) allEdges.push(["v", r * 6 + c, r * 6 + c, (r + 1) * 6 + c]);
    shuffleInPlace(allEdges, rng);

    const initialEdges = seedEdgeCounts[diffLevel] || 10;
    for (let i = 0; i < initialEdges; i++) {
      const [kind, idx, a, b] = allEdges[i];
      const sign = solution[a] === solution[b] ? "=" : "x";
      if (kind === "h") hClues[idx] = sign; else vClues[idx] = sign;
    }

    const givens = solution.slice();
    let givenCount = 36;
    const cellOrder = shuffleInPlace(Array.from({ length: 36 }, (_, i) => i), rng);
    for (const idx of cellOrder) {
      if (givenCount <= minGivenFloor) break;
      const prev = givens[idx];
      givens[idx] = 0;
      if (solveTangoByDeduction(givens, hClues, vClues).solved) {
        givenCount -= 1;
      } else {
        givens[idx] = prev;
      }
    }

    // Lược bớt các dấu = / × dư thừa nhưng giữ độ phức tạp chuỗi ở mức Khó / Thử thách
    const maxCluesKeep = [5, 8, 11, 14][diffLevel] || 8;
    let activeClues = hClues.filter(Boolean).length + vClues.filter(Boolean).length;
    for (const [kind, idx] of allEdges) {
      const arr = kind === "h" ? hClues : vClues;
      if (!arr[idx]) continue;
      if (diffLevel >= 2 && activeClues <= maxCluesKeep && rng() < 0.45) continue;
      const prev = arr[idx];
      arr[idx] = "";
      if (solveTangoByDeduction(givens, hClues, vClues).solved) {
        activeClues -= 1;
      } else {
        arr[idx] = prev;
      }
    }

    return { givens, hClues, vClues, solution };
  }

  // ==========================================================================
  // 3. GENERATOR: VÙNG LINH THÚ (6×6 -> 10×10, duyệt MRV vùng nhỏ nhất <0.2ms)
  // ==========================================================================
  function countQueensSolutionsFast(regions, N, limit = 2) {
    const regCells = Array.from({ length: N }, () => []);
    for (let idx = 0; idx < N * N; idx++) {
      regCells[regions[idx]].push(idx);
    }
    for (let r = 0; r < N; r++) {
      if (regCells[r].length === 0) return 0;
    }
    // Duyệt theo vùng màu có ít ô nhất trước (MRV) giúp bàn 10×10 kiểm tra chỉ trong vài chục phép thử!
    const regOrder = Array.from({ length: N }, (_, i) => i).sort((a, b) => regCells[a].length - regCells[b].length);
    const colAtRow = new Int8Array(N).fill(-9);
    let count = 0;

    function dfs(step, rowMask, colMask) {
      if (step === N) {
        count += 1;
        return;
      }
      const reg = regOrder[step];
      const cells = regCells[reg];
      for (let i = 0; i < cells.length; i++) {
        const idx = cells[i];
        const r = Math.floor(idx / N), c = idx % N;
        if (rowMask & (1 << r)) continue;
        if (colMask & (1 << c)) continue;
        if (r > 0 && Math.abs(colAtRow[r - 1] - c) <= 1) continue;
        if (r + 1 < N && Math.abs(colAtRow[r + 1] - c) <= 1) continue;
        colAtRow[r] = c;
        dfs(step + 1, rowMask | (1 << r), colMask | (1 << c));
        colAtRow[r] = -9;
        if (count >= limit) return;
      }
    }

    dfs(0, 0, 0);
    return count;
  }

  function generateQueens(seed, diffLevel, petSprite) {
    const rng = createRng(seed);
    // Kích thước bàn & số lượng Linh thú theo độ khó (tối đa 10×10):
    // Dễ: 6×6, Vừa: 7×7 hoặc 8×8, Khó: 9×9, Thử thách: 10×10
    const sizeByDiff = [
      6,
      rng() < 0.5 ? 7 : 8,
      9,
      10
    ];
    const N = sizeByDiff[diffLevel] || 7;

    // Start with one fixed pet per region. Grow into a connected background
    // only while the intended placement remains the unique solution.
    const indices = Array.from({length:N*N}, (_,i)=>i);
    const neighbors = indices.map(i=>[i-N,i+N,i%N ? i-1 : -1,i%N<N-1 ? i+1 : -1]
      .filter(j=>j>=0 && j<N*N));
    let best, bestScore = Infinity;
    for (let attempt=0; attempt<4; attempt++) {
      const qCols = new Array(N).fill(-1);
      function placeQ(r, usedMask) {
        if (r === N) return true;
        const cols = shuffleInPlace(Array.from({ length: N }, (_, i) => i), rng);
        for (const c of cols) {
          if (usedMask & (1 << c)) continue;
          if (r > 0 && Math.abs(c - qCols[r - 1]) <= 1) continue;
          qCols[r] = c;
          if (placeQ(r + 1, usedMask | (1 << c))) return true;
        }
        return false;
      }
      if (!placeQ(0, 0)) continue;

      const background = Math.floor(rng()*N);
      const anchor = background*N+qCols[background];
      const regions = indices.map(i=>qCols[Math.floor(i/N)]===i%N ? Math.floor(i/N) : background);
      const caps = shuffleInPlace(Array.from({length:N},(_,i)=>
        1 + Math.floor((i+diffLevel)*1.3)),rng);
      let remaining = N*N-N+1;
      function connected() {
        const seen = new Uint8Array(N*N), queue = [anchor];
        seen[anchor]=1;
        for(let k=0;k<queue.length;k++) for(const j of neighbors[queue[k]]) {
          if(!seen[j] && regions[j]===background) { seen[j]=1; queue.push(j); }
        }
        return queue.length===remaining;
      }
      if (!connected()) continue;
      const sizes = Array(N).fill(1);
      for(let phase=0;phase<2;phase++) {
        let changed=true;
        while(changed) {
          changed=false;
          const order=shuffleInPlace(Array.from({length:N},(_,i)=>i),rng).sort((a,b)=>sizes[a]-sizes[b]);
          for(const color of order) {
            if(color===background || (!phase && sizes[color]>=caps[color]) || remaining<=N) continue;
            const frontier=indices.filter(i=>i!==anchor && regions[i]===background && neighbors[i].some(j=>regions[j]===color));
            for(const cell of shuffleInPlace(frontier,rng)) {
              regions[cell]=color;
              remaining--;
              if(connected() && countQueensSolutionsFast(regions,N)===1) {
                sizes[color]++;
                changed=true;
                break;
              }
              remaining++;
              regions[cell]=background;
            }
          }
        }
      }
      const score=remaining+sizes.filter(x=>x===1).length*N;
      if(score<bestScore) {
        bestScore=score;
        best={size:N,regions,solutionCols:qCols,petSprite};
      }
      if(score<=2*N) break;
    }
    return best;
  }

  function edgeKey(idxA, idxB) {
    return idxA < idxB ? `${idxA}-${idxB}` : `${idxB}-${idxA}`;
  }

  function generateLines(seed, diffLevel) {
    const rng = createRng(seed);
    // Cấp độ: Dễ (5×5), Vừa (6×6), Khó (6×6 ít mốc + nhiều tường), Thử thách (7×7 mê cung 49 ô)
    const N = diffLevel === 0 ? 5 : diffLevel === 3 ? 7 : 6;
    const total = N * N;

    function neighborsOf(idx) {
      const r = Math.floor(idx / N), c = idx % N;
      const out = [];
      if (r > 0) out.push((r - 1) * N + c);
      if (r < N - 1) out.push((r + 1) * N + c);
      if (c > 0) out.push(r * N + (c - 1));
      if (c < N - 1) out.push(r * N + (c + 1));
      return out;
    }

    let path = null;
    for (let attempt = 0; attempt < 60 && !path; attempt++) {
      const start = Math.floor(rng() * total);
      const visited = new Uint8Array(total);
      const cur = [start];
      visited[start] = 1;
      let steps = 0;

      function dfs() {
        if (cur.length === total) return true;
        if (++steps > 6500) return false;
        const head = cur[cur.length - 1];
        const cands = shuffleInPlace(neighborsOf(head).filter(n => !visited[n]), rng);
        cands.sort((a, b) => {
          const da = neighborsOf(a).filter(x => !visited[x]).length;
          const db = neighborsOf(b).filter(x => !visited[x]).length;
          return da - db;
        });
        for (const nxt of cands) {
          visited[nxt] = 1;
          cur.push(nxt);
          if (dfs()) return true;
          cur.pop();
          visited[nxt] = 0;
        }
        return false;
      }

      if (dfs()) path = cur.slice();
    }

    if (!path) {
      path = [];
      const flipR = rng() < 0.5;
      const transpose = rng() < 0.5;
      for (let r = 0; r < N; r++) {
        for (let k = 0; k < N; k++) {
          const c = r % 2 === 0 ? k : (N - 1 - k);
          const rr = flipR ? (N - 1 - r) : r;
          path.push(transpose ? (c * N + rr) : (rr * N + c));
        }
      }
    }

    // Số lượng mốc số và số lượng vách chắn theo độ khó
    const numCountByDiff = [
      6 + Math.floor(rng() * 2), // Dễ (5×5): 6-7 mốc
      8 + Math.floor(rng() * 2), // Vừa (6×6): 8-9 mốc
      5 + Math.floor(rng() * 2), // Khó (6×6): 5-6 mốc thưa!
      8 + Math.floor(rng() * 3)  // Thử thách (7×7): 8-10 mốc trên 49 ô
    ];
    const wallTargetByDiff = [4, 8, 12, 17];

    const numCount = numCountByDiff[diffLevel] || 8;
    const nodeNumbers = new Array(total).fill(0);
    nodeNumbers[path[0]] = 1;
    nodeNumbers[path[total - 1]] = numCount;

    const chosenSteps = [0];
    for (let k = 2; k < numCount; k++) {
      const ideal = Math.round(((k - 1) / (numCount - 1)) * (total - 1));
      const jitter = Math.floor(rng() * 5) - 2;
      const pos = Math.max(
        chosenSteps[chosenSteps.length - 1] + 2,
        Math.min(total - (numCount - k) * 2 - 1, ideal + jitter)
      );
      chosenSteps.push(pos);
      nodeNumbers[path[pos]] = k;
    }

    const pathEdges = new Set();
    for (let i = 0; i < path.length - 1; i++) {
      pathEdges.add(edgeKey(path[i], path[i + 1]));
    }

    const nonPathEdges = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const idx = r * N + c;
        if (c + 1 < N && !pathEdges.has(edgeKey(idx, idx + 1))) nonPathEdges.push([idx, idx + 1]);
        if (r + 1 < N && !pathEdges.has(edgeKey(idx, idx + N))) nonPathEdges.push([idx, idx + N]);
      }
    }
    shuffleInPlace(nonPathEdges, rng);
    const wallCount = Math.min(wallTargetByDiff[diffLevel] || 8, nonPathEdges.length);
    const wallsArr = [];
    for (let i = 0; i < wallCount; i++) {
      wallsArr.push(edgeKey(nonPathEdges[i][0], nonPathEdges[i][1]));
    }

    return {
      size: N,
      maxNum: numCount,
      nodeNumbers,
      walls: new Set(wallsArr),
      wallsArr,
      solutionPath: path
    };
  }

  function dailyPuzzle(day, key) {
    const {seed,diffLevel,petSprite} = getDailyGameSeedAndDifficulty(day,key);
    return ({sudoku:generateMiniSudoku,tango:generateTango,queens:generateQueens,lines:generateLines})[key](seed,diffLevel,petSprite);
  }

  function validAnswer(key, puzzle, answer) {
    if (!Array.isArray(answer) || !answer.every(Number.isInteger)) return false;
    if (key==="queens") return answer.length===puzzle.size && answer.every((v,i)=>v===puzzle.solutionCols[i]);
    if (key!=="lines") return answer.length===36 && answer.every((v,i)=>v===puzzle.solution[i]);
    const {size, walls, nodeNumbers, maxNum}=puzzle;
    if(answer.length!==size*size || new Set(answer).size!==answer.length || nodeNumbers[answer[0]]!==1 || nodeNumbers[answer.at(-1)]!==maxNum) return false;
    let next=1;
    for(let i=0;i<answer.length;i++) {
      const cell=answer[i], last=answer[i-1];
      if(cell<0 || cell>=answer.length || (nodeNumbers[cell] && nodeNumbers[cell]!==next++)) return false;
      if(i && (walls.has(edgeKey(cell,last)) || Math.abs(cell%size-last%size)+Math.abs(Math.floor(cell/size)-Math.floor(last/size))!==1)) return false;
    }
    return next===maxNum+1;
  }
  const api = { COMPANION_SPRITES, getDailyGameSeedAndDifficulty, sudokuBoxIdx, edgeKey, generateMiniSudoku, generateTango, generateQueens, generateLines, dailyPuzzle, validAnswer, countQueensSolutionsFast, countSudoku6Solutions, solveTangoByDeduction };
  if (typeof module !== "undefined" && module.exports) module.exports=api;
  else window.rsBrainCore=api;
})();
