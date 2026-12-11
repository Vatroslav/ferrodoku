/* Ferrodoku levels - palette, board size per level, solver and generator. No DOM.
   Level N is always the same puzzle: the generator is seeded with the level number, so
   changing the generator or the solver changes every level. */
(function (global) {
  "use strict";

  /* Region colors from scripts/palette-optimize.py: 11 light colors with the largest smallest
     OKLab distance it found (0.144 across all 11, 0.145 for the first 6). A board of size n uses
     the first n, so the order is part of the result. Light enough for a dark X and the Ferro
     piece on top. */
  const PALETTE = [
    "#f89660", // orange
    "#a8f8ff", // cyan
    "#fdb9fd", // lilac
    "#47cefe", // blue
    "#c3fd88", // lime
    "#ad9ef3", // violet
    "#ffd3ab", // peach
    "#27e7b5", // mint
    "#f67eb8", // pink
    "#97b499", // sage
    "#d2c429", // mustard
  ];

  /* A one-cell region is a Ferro handed out for free (allowed only in levels built by growChain,
     where it is the way in). */
  const MIN_REGION = 2;

  /* Board size per level: a ramp, then a repeating cycle. */
  const RAMP = [4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9];
  const CYCLE = [8, 9, 10, 9, 10, 11, 9, 10];

  /* Levels 1..EASY_LEVELS always have a clear move: a region with only one cell left (see
     solveBySingles). */
  const EASY_LEVELS = 10;

  /* Bump whenever a change to the generator, the solver or the board sizes changes any level:
     a saved game from another version starts over at level 1 (app.js), so nobody keeps playing
     marks left from a puzzle that is gone. Saves before v0.9.0 carry no version. */
  const LEVELS_VERSION = 2;

  /* Difficulty per level, as the tier of the hardest move needed (see logicSolve):
       1-10    tier 1   region singles only (growChain)
       11-15   tier 2   a row or column single is needed too
       16-19   tier 3   confined regions/lines
       21-29   tier 4   one-step lookahead
       20, 30, 40, ... a breather: tier 2 at most (Vatra, 11.12.2026.)
       the rest        tier 5 at most: solvable with the listed moves, no guessing (Vatra,
                       11.12.2026.)
     `forced` = makeForced reshapes the regions until moves up to that tier solve it;
     `atMost` = tier is a ceiling, not an exact target. */
  function levelPlan(level) {
    if (level <= EASY_LEVELS) return { tier: 1 };
    if (level % 10 === 0) return { tier: 2, forced: 2, atMost: true };
    if (level <= 15) return { tier: 2, forced: 2 };
    if (level <= 19) return { tier: 3 };
    if (level <= 29) return { tier: 4 };
    return { tier: MAX_TIER, atMost: true };
  }

  function levelConfig(level) {
    const size =
      level <= RAMP.length ? RAMP[level - 1] : CYCLE[(level - RAMP.length - 1) % CYCLE.length];
    const plan = levelPlan(level);
    return {
      size: size,
      easy: level <= EASY_LEVELS,
      tier: plan.tier,
      forced: plan.forced,
      atMost: !!plan.atMost,
    };
  }

  /* Does a puzzle of tier t fit the level's plan? */
  function fitsPlan(cfg, t) {
    return cfg.atMost ? t <= cfg.tier : t === cfg.tier;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function range(n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(i);
    return out;
  }

  /* Solver. A solution is an array: solution[row] = column of that row's Ferro.
     Returns:
       - an array of up to `maxSolutions` solutions (empty array = proven unsolvable),
       - undefined if it ran out of `nodeLimit` before it could finish.
     `fixed` (optional): fixed[row] = column the Ferro must be in, or -1 for free. */
  function solve(n, regions, maxSolutions, nodeLimit, fixed) {
    maxSolutions = maxSolutions || 1;
    nodeLimit = nodeLimit || 2000000;
    const colUsed = new Array(n).fill(false);
    const regUsed = new Array(n).fill(false);
    // lowest row each region reaches: a region still unused once we are past it is a dead end
    const regLastRow = new Array(n).fill(-1);
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n);
      if (r > regLastRow[regions[i]]) regLastRow[regions[i]] = r;
    }
    const cur = new Array(n);
    const found = [];
    let nodes = 0;
    let aborted = false;

    function rec(r) {
      if (r === n) {
        found.push(cur.slice());
        return found.length >= maxSolutions;
      }
      for (let g = 0; g < n; g++) if (!regUsed[g] && regLastRow[g] < r) return false;
      if (++nodes > nodeLimit) {
        aborted = true;
        return true;
      }
      const only = fixed && fixed[r] >= 0 ? fixed[r] : -1;
      for (let c = 0; c < n; c++) {
        if (only >= 0 && c !== only) continue;
        if (colUsed[c]) continue;
        if (r > 0 && Math.abs(c - cur[r - 1]) <= 1) continue;
        const g = regions[r * n + c];
        if (regUsed[g]) continue;
        colUsed[c] = regUsed[g] = true;
        cur[r] = c;
        const stop = rec(r + 1);
        colUsed[c] = regUsed[g] = false;
        if (stop) return true;
      }
      return false;
    }

    rec(0);
    return aborted ? undefined : found;
  }

  /* Do cells a and b see each other: same row or column, or touching (also diagonally)? */
  function sees(n, a, b) {
    const ra = Math.floor(a / n);
    const ca = a % n;
    const rb = Math.floor(b / n);
    const cb = b % n;
    return ra === rb || ca === cb || (Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1);
  }

  /* Moves a human uses, from easiest to hardest. A puzzle's tier is the hardest move it needs
     when the easiest available move is always taken first. Every placed Ferro rules out its
     row, column, region and the 8 cells around it; "open" = not ruled out yet.
       1 REGION_SINGLE  a region has one open cell left -> Ferro there
       2 LINE_SINGLE    a row or column has one open cell left -> Ferro there
       3 CONFINED       a region's open cells all lie in one row (column) -> the rest of that row
                        (column) is ruled out; and the other way round: a row's (column's) open
                        cells all lie in one region -> the rest of that region is ruled out
       4 LOOKAHEAD      a Ferro on this cell would leave some region, row or column with no open
                        cell -> the cell is ruled out
       5 GROUPS         k regions whose open cells all lie in k rows (columns) -> other regions
                        are ruled out of those rows (columns); and k rows (columns) inside k
                        regions -> the rest of those regions is ruled out (CONFINED is k = 1)
     Anything beyond needs deeper trial and error. */
  const TIER_NAMES = ["", "region single", "line single", "confined", "lookahead", "groups"];
  const MAX_TIER = 5;

  /* Solves with moves up to maxTier. Returns { tier, order }: tier = hardest move used (0 if
     stuck before the end - the puzzle needs more than maxTier), order = cells of the Ferros in
     the order they were placed. */
  function logicSolve(n, regions, maxTier) {
    const N = n * n;
    const open = new Array(N).fill(true);
    const units = []; // rows 0..n-1, columns n..2n-1, regions 2n..3n-1
    for (let u = 0; u < 3 * n; u++) units.push([]);
    for (let i = 0; i < N; i++) {
      units[Math.floor(i / n)].push(i);
      units[n + (i % n)].push(i);
      units[2 * n + regions[i]].push(i);
    }
    const unitsOf = (i) => [Math.floor(i / n), n + (i % n), 2 * n + regions[i]];
    const done = new Array(3 * n).fill(false);
    const order = [];
    let tier = 0;

    const openIn = (u) => units[u].filter((i) => open[i]);
    function ruledOutBy(cell) {
      const out = [];
      for (let i = 0; i < N; i++) {
        if (open[i] && (i === cell || regions[i] === regions[cell] || sees(n, i, cell))) out.push(i);
      }
      return out;
    }
    function place(cell) {
      for (const i of ruledOutBy(cell)) open[i] = false;
      for (const u of unitsOf(cell)) done[u] = true;
      order.push(cell);
    }
    function close(cells) {
      let changed = false;
      for (const i of cells) {
        if (open[i]) {
          open[i] = false;
          changed = true;
        }
      }
      return changed;
    }
    function single(from, to) {
      for (let u = from; u < to; u++) {
        if (done[u]) continue;
        const cells = openIn(u);
        if (cells.length === 1) {
          place(cells[0]);
          return true;
        }
      }
      return false;
    }
    // k units of kind A (first index a0) whose open cells cover exactly k units of kind B
    // (index of a cell in kind B: keyB) -> rule out the rest of those B units
    function groups(a0, keyB, b0, maxK) {
      const live = [];
      for (let u = a0; u < a0 + n; u++) if (!done[u]) live.push(u);
      const cover = live.map((u) => new Set(openIn(u).map(keyB)));
      const pick = [];
      function rec(start, union) {
        if (pick.length && union.size === pick.length) {
          const inside = new Set(pick.flatMap((u) => units[u]));
          const rest = [];
          for (const b of union) for (const i of units[b0 + b]) if (!inside.has(i)) rest.push(i);
          if (close(rest)) return true;
        }
        if (pick.length === maxK) return false;
        for (let k = start; k < live.length; k++) {
          const next = new Set(union);
          for (const b of cover[k]) next.add(b);
          if (next.size > maxK) continue;
          pick.push(live[k]);
          const hit = rec(k + 1, next);
          pick.pop();
          if (hit) return true;
        }
        return false;
      }
      return rec(0, new Set());
    }
    const row = (i) => Math.floor(i / n);
    const col = (i) => i % n;
    const reg = (i) => regions[i];
    function confinedOrGroups(maxK) {
      return (
        groups(2 * n, row, 0, maxK) || // regions inside rows
        groups(2 * n, col, n, maxK) || // regions inside columns
        groups(0, reg, 2 * n, maxK) || // rows inside regions
        groups(n, reg, 2 * n, maxK) // columns inside regions
      );
    }
    function lookahead() {
      for (let c = 0; c < N; c++) {
        if (!open[c]) continue;
        const gone = new Set(ruledOutBy(c));
        const own = new Set(unitsOf(c));
        for (let u = 0; u < 3 * n; u++) {
          if (done[u] || own.has(u)) continue;
          if (!units[u].some((i) => open[i] && !gone.has(i))) {
            open[c] = false;
            return true;
          }
        }
      }
      return false;
    }
    const moves = [
      null,
      () => single(2 * n, 3 * n),
      () => single(0, 2 * n),
      () => confinedOrGroups(1),
      lookahead,
      () => confinedOrGroups(n - 1),
    ];

    const stop = (t) => ({ tier: t, order: order, open: open, done: done });
    while (order.length < n) {
      for (let u = 0; u < 3 * n; u++) if (!done[u] && !units[u].some((i) => open[i])) return stop(0);
      let used = 0;
      for (let t = 1; t <= maxTier && !used; t++) if (moves[t]()) used = t;
      if (!used) return stop(0);
      if (used > tier) tier = used;
    }
    return stop(tier);
  }

  /* Reshapes regions until logicSolve with moves up to maxTier gets all the way through. Each
     time it gets stuck, one unfinished region is cut down to its intended Ferro plus cells
     already ruled out: its other open cells go to neighbouring unfinished regions. That region
     is then a region single, so every pass gets at least one Ferro further (each pass solves
     from scratch, so a moved cell that spoils an earlier deduction is caught too). Nothing
     moves into a finished region. The intended solution stays valid
     (no Ferro cell moves), and a solve made of forced moves only proves it is unique.
     Region ids here are still the rows of their intended Ferro. Returns true on success. */
  function makeForced(n, solution, regions, rnd, maxTier) {
    for (let guard = 0; guard < n * 3; guard++) {
      const s = logicSolve(n, regions, maxTier);
      if (s.tier) return true;
      const live = shuffle(
        range(n).filter((g) => !s.done[2 * n + g]),
        rnd
      );
      const extra = (g) => regions.map((x, i) => i).filter((i) => regions[i] === g && s.open[i] && i !== g * n + solution[g]);
      live.sort((a, b) => extra(a).length - extra(b).length);
      let cut = false;
      for (const g of live) {
        const cells = extra(g);
        const moved = [];
        let ok = true;
        // hand cells over from the outside in: a cell with a neighbour in another live region
        let pending = cells.slice();
        while (pending.length && ok) {
          const next = [];
          let progress = false;
          for (const i of shuffle(pending, rnd)) {
            const targets = neighbors(n, i)
              .map((j) => regions[j])
              .filter((h) => h !== g && !s.done[2 * n + h]);
            if (!targets.length) {
              next.push(i);
              continue;
            }
            moved.push([i, g]);
            regions[i] = targets[Math.floor(rnd() * targets.length)];
            progress = true;
          }
          pending = next;
          if (!progress) ok = false;
        }
        if (ok && isConnected(n, regions, g)) {
          cut = true;
          break;
        }
        for (let k = moved.length - 1; k >= 0; k--) regions[moved[k][0]] = moved[k][1];
      }
      if (!cut) return false;
    }
    return false;
  }

  /* Tier of a puzzle (1..MAX_TIER), or MAX_TIER + 1 if the listed moves are not enough. */
  function grade(n, regions) {
    return logicSolve(n, regions, MAX_TIER).tier || MAX_TIER + 1;
  }

  /* The beginner's solve: region singles only. Returns the placement order, or null if it gets
     stuck (or a region runs out of cells). */
  function solveBySingles(n, regions) {
    const r = logicSolve(n, regions, 1);
    return r.tier ? r.order : null;
  }

  /* Random placement of n Ferros: one per row and column, no two touching. */
  function placeFerros(n, rnd) {
    const cols = new Array(n);
    const used = new Array(n).fill(false);
    function rec(r) {
      if (r === n) return true;
      for (const c of shuffle(range(n), rnd)) {
        if (used[c] || (r > 0 && Math.abs(c - cols[r - 1]) <= 1)) continue;
        used[c] = true;
        cols[r] = c;
        if (rec(r + 1)) return true;
        used[c] = false;
      }
      return false;
    }
    rec(0);
    return cols;
  }

  function neighbors(n, i) {
    const r = Math.floor(i / n);
    const c = i % n;
    const out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  /* Region g = the area grown from the Ferro in row g. Each step picks a random region that
     can still grow, then a random empty cell next to it. Picking the region first keeps the
     sizes from running away (picking a random edge cell let one region take half the board
     and left one-cell regions, which hand the player a Ferro for free). */
  function growRegions(n, solution, rnd) {
    const regions = new Array(n * n).fill(-1);
    for (let r = 0; r < n; r++) regions[r * n + solution[r]] = r;
    let left = n * n - n;
    while (left > 0) {
      const edge = [];
      for (let g = 0; g < n; g++) edge.push([]);
      for (let i = 0; i < n * n; i++) {
        if (regions[i] !== -1) continue;
        for (const j of neighbors(n, i)) if (regions[j] !== -1) edge[regions[j]].push(i);
      }
      const growing = range(n).filter((g) => edge[g].length > 0);
      const g = growing[Math.floor(rnd() * growing.length)];
      regions[edge[g][Math.floor(rnd() * edge[g].length)]] = g;
      left--;
    }
    return regions;
  }

  /* Regions for an easy level, built so solveBySingles always finds a move. The regions get a
     random order; a cell may join region k only if a Ferro of an earlier region already rules it
     out. The first region therefore stays one cell, and once the Ferros of regions 0..k-1 are
     placed, region k has only its own Ferro cell left - and so on to the end. The order also
     proves the solution is unique: every Ferro is forced.
     Returns null if growing gets stuck (a cell no allowed region can reach). Works on small
     boards; from 8x8 up it gets stuck in roughly 9 of 10 tries or more (measured 11.12.2026.),
     which is why bigger boards use makeForced instead. */
  function growChain(n, solution, rnd) {
    const rank = new Array(n);
    shuffle(range(n), rnd).forEach((g, k) => (rank[g] = k));
    const ferro = range(n).map((r) => r * n + solution[r]);
    // the earliest rank whose Ferro rules the cell out
    const firstOut = new Array(n * n).fill(n);
    for (let i = 0; i < n * n; i++) {
      for (let g = 0; g < n; g++) {
        if (ferro[g] !== i && sees(n, i, ferro[g]) && rank[g] < firstOut[i]) firstOut[i] = rank[g];
      }
    }
    const regions = new Array(n * n).fill(-1);
    for (let g = 0; g < n; g++) regions[ferro[g]] = g;
    let left = n * n - n;
    while (left > 0) {
      const edge = [];
      for (let g = 0; g < n; g++) edge.push([]);
      for (let i = 0; i < n * n; i++) {
        if (regions[i] !== -1) continue;
        for (const j of neighbors(n, i)) {
          const g = regions[j];
          if (g !== -1 && firstOut[i] < rank[g]) edge[g].push(i);
        }
      }
      const growing = range(n).filter((g) => edge[g].length > 0);
      if (!growing.length) return null;
      const g = growing[Math.floor(rnd() * growing.length)];
      regions[edge[g][Math.floor(rnd() * edge[g].length)]] = g;
      left--;
    }
    return regions;
  }

  function regionSize(regions, g) {
    let size = 0;
    for (const x of regions) if (x === g) size++;
    return size;
  }

  function isConnected(n, regions, g) {
    let start = -1;
    let total = 0;
    for (let i = 0; i < n * n; i++) {
      if (regions[i] !== g) continue;
      total++;
      if (start < 0) start = i;
    }
    if (start < 0) return false;
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const i = stack.pop();
      for (const j of neighbors(n, i)) {
        if (regions[j] === g && !seen.has(j)) {
          seen.add(j);
          stack.push(j);
        }
      }
    }
    return seen.size === total;
  }

  /* Hands cell i to a neighbouring region. If i lies inside its region, the shortest strip of
     cells from i to the region's edge goes along with it. Never touches `keep` (the intended
     Ferro of i's region); the move is undone unless i's region stays in one piece and keeps at
     least MIN_REGION cells. Returns true if a move was made. */
  function moveCell(n, regions, i, keep, rnd) {
    const from = regions[i];
    const parent = new Map([[i, -1]]);
    const queue = [i];
    for (let q = 0; q < queue.length; q++) {
      const end = queue[q];
      const targets = shuffle(
        Array.from(new Set(neighbors(n, end).map((j) => regions[j]))).filter((g) => g !== from),
        rnd
      );
      if (targets.length) {
        const strip = [];
        for (let x = end; x !== -1; x = parent.get(x)) strip.push(x);
        if (regionSize(regions, from) - strip.length < MIN_REGION) return false;
        for (const to of targets) {
          for (const x of strip) regions[x] = to;
          if (isConnected(n, regions, from)) return true;
          for (const x of strip) regions[x] = from;
        }
      }
      for (const j of shuffle(neighbors(n, end), rnd)) {
        if (regions[j] === from && j !== keep && !parent.has(j)) {
          parent.set(j, end);
          queue.push(j);
        }
      }
    }
    return false;
  }

  /* Reshapes regions until the intended solution is the only one. While another solution
     exists, take a cell where it puts a Ferro (never a cell of the intended solution) and hand
     that cell to a neighbouring region. The other solution then has two Ferros in that
     neighbour and stops being valid, while the intended one stays valid.
     Region ids here are still the rows of their intended Ferro. */
  function makeUnique(n, solution, regions, rnd, maxSteps) {
    for (let step = 0; step < maxSteps; step++) {
      const sols = solve(n, regions, 2, 200000);
      if (sols === undefined) return false;
      if (sols.length === 1) return true;
      const other = sols.find((s) => s.some((c, r) => c !== solution[r]));
      const cells = [];
      for (let r = 0; r < n; r++) if (other[r] !== solution[r]) cells.push(r * n + other[r]);
      shuffle(cells, rnd);
      let moved = false;
      for (const i of cells) {
        const g = regions[i];
        if (moveCell(n, regions, i, g * n + solution[g], rnd)) {
          moved = true;
          break;
        }
      }
      if (!moved) return false;
    }
    return false;
  }

  /* Normal generator, graded until the puzzle fits the level's tier: up to 300 unique puzzles;
     if none fits, the closest one (lower tier wins a tie). Regions are made unique by
     makeForced on `forced` levels, by makeUnique on the others. Returns null if not even one
     could be made unique. */
  function makeGraded(n, cfg, rnd) {
    let best = null;
    for (let attempt = 0; attempt < 300; attempt++) {
      const solution = placeFerros(n, rnd);
      const regions = growRegions(n, solution, rnd);
      if (range(n).some((g) => regionSize(regions, g) < MIN_REGION)) continue;
      const ok = cfg.forced
        ? makeForced(n, solution, regions, rnd, cfg.forced)
        : makeUnique(n, solution, regions, rnd, n * n * 2);
      if (!ok) continue;
      const t = grade(n, regions);
      if (fitsPlan(cfg, t)) return { solution: solution, regions: regions };
      const miss = Math.abs(t - cfg.tier) * 2 + (t > cfg.tier ? 1 : 0);
      if (!best || miss < best.miss) best = { solution: solution, regions: regions, miss: miss };
    }
    return best;
  }

  /* Builds level `level`: { level, size, regions, solution, unique }.
     - easy levels: up to 200 tries of growChain (tier 1 by construction),
     - other levels with a planned tier: makeGraded,
     - the rest, and any level where the above found nothing: up to 200 placements made unique.
       If none can be made unique, the last attempt is used as is: it is still solvable (the
       intended solution is valid) and the win check only looks at the rules, so the UI never
       blocks. scripts/check-levels.js reports such levels and levels off their plan. */
  function makeLevel(level) {
    const cfg = levelConfig(level);
    const n = cfg.size;
    const rnd = mulberry32(level * 2654435761 + 12345);
    let solution;
    let regions;
    let unique = false;
    for (let attempt = 0; cfg.easy && attempt < 200 && !unique; attempt++) {
      solution = placeFerros(n, rnd);
      regions = growChain(n, solution, rnd);
      unique = regions !== null;
    }
    if (!cfg.easy && cfg.tier) {
      const found = makeGraded(n, cfg, rnd);
      if (found) {
        solution = found.solution;
        regions = found.regions;
        unique = true;
      }
    }
    for (let attempt = 0; attempt < 200 && !unique; attempt++) {
      solution = placeFerros(n, rnd);
      regions = growRegions(n, solution, rnd);
      // a region can get boxed in while growing; such a start is dropped, not repaired
      if (range(n).some((g) => regionSize(regions, g) < MIN_REGION)) continue;
      unique = makeUnique(n, solution, regions, rnd, n * n * 2);
    }
    // region ids follow the row of their Ferro - shuffle them so the color says nothing
    const relabel = shuffle(range(n), rnd);
    regions = regions.map((g) => relabel[g]);
    return { level: level, size: n, regions: regions, solution: solution, unique: unique };
  }

  global.FDLevels = {
    PALETTE: PALETTE,
    LEVELS_VERSION: LEVELS_VERSION,
    levelConfig: levelConfig,
    fitsPlan: fitsPlan,
    makeLevel: makeLevel,
    solve: solve,
    solveBySingles: solveBySingles,
    logicSolve: logicSolve,
    grade: grade,
    TIER_NAMES: TIER_NAMES,
    MAX_TIER: MAX_TIER,
    mulberry32: mulberry32,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
