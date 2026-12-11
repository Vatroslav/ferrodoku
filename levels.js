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

  /* A one-cell region is a Ferro handed out for free (allowed only in easy levels, where it is
     the way in). */
  const MIN_REGION = 2;

  /* Board size per level: a ramp, then a repeating cycle. */
  const RAMP = [6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 9, 9, 9, 9, 9];
  const CYCLE = [8, 9, 10, 9, 10, 11, 9, 10];

  /* Levels 1..EASY_LEVELS always have a clear move: a region with only one cell left (see
     solveBySingles). */
  const EASY_LEVELS = 10;

  function levelConfig(level) {
    const size =
      level <= RAMP.length ? RAMP[level - 1] : CYCLE[(level - RAMP.length - 1) % CYCLE.length];
    return { size: size, easy: level <= EASY_LEVELS };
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

  /* Solves the way a beginner does, with one move only: a region with a single cell left takes
     the Ferro, and the Ferro rules out its row, column, region and the cells around it.
     Returns the cells in the order they were placed, or null if at some point no region is down
     to one cell (stuck) or a region has no cell left (no solution). */
  function solveBySingles(n, regions) {
    const open = new Array(n * n).fill(true);
    const placed = [];
    const done = new Array(n).fill(false);
    for (let step = 0; step < n; step++) {
      const left = new Array(n).fill(0);
      const last = new Array(n).fill(-1);
      for (let i = 0; i < n * n; i++) {
        if (!open[i]) continue;
        left[regions[i]]++;
        last[regions[i]] = i;
      }
      let cell = -1;
      for (let g = 0; g < n; g++) {
        if (done[g]) continue;
        if (left[g] === 0) return null;
        if (left[g] === 1 && cell < 0) cell = last[g];
      }
      if (cell < 0) return null;
      done[regions[cell]] = true;
      placed.push(cell);
      for (let i = 0; i < n * n; i++) {
        if (open[i] && (i === cell || regions[i] === regions[cell] || sees(n, i, cell))) open[i] = false;
      }
    }
    return placed;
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
     Returns null if growing gets stuck (a cell no allowed region can reach). */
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

  /* Builds level `level`: { level, size, regions, solution, unique }.
     Easy levels: up to 200 tries of growChain. Other levels (and an easy level where every try
     got stuck): up to 200 placements made unique. If none can be made unique, the last attempt
     is used as is: it is still solvable (the intended solution is valid) and the win check only
     looks at the rules, so the UI never blocks. scripts/check-levels.js reports such levels. */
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
    levelConfig: levelConfig,
    makeLevel: makeLevel,
    solve: solve,
    solveBySingles: solveBySingles,
    mulberry32: mulberry32,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
