/* Builds levels and checks the invariants every level must keep:
   - every region is non-empty and in one piece,
   - the intended solution follows the rules,
   - the puzzle has exactly one solution (reported, not fatal: the game still works without it),
   - easy levels: solveBySingles gets all the way through (a region down to one cell is always
     there); other levels: no one-cell region (a free Ferro), except `forced` levels, where a
     one-cell region is the only way in (no move up to tier 2 exists on an empty board),
   - levels with a planned tier (levelPlan in levels.js) grade to that tier,
   - the logic solver, when it gets through, lands on the intended solution (its moves are sound).
   Prints the time per board size, the tier of every level and how many levels the beginner's
   move alone can solve.

   Run (Git Bash, repo root ~/github/ferrodoku):
       node scripts/check-levels.js [from] [to]
*/
"use strict";
const path = require("path");
require(path.join(__dirname, "..", "game.js"));
require(path.join(__dirname, "..", "levels.js"));

const from = parseInt(process.argv[2] || "1", 10);
const to = parseInt(process.argv[3] || "60", 10);

let failed = 0;
let notUnique = 0;
let bySingles = 0;
const tiers = [];
const timeBySize = {};

for (let level = from; level <= to; level++) {
  const t0 = process.hrtime.bigint();
  const p = FDLevels.makeLevel(level);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const n = p.size;
  const errors = [];

  const sizes = new Array(n).fill(0);
  p.regions.forEach((g) => sizes[g]++);
  if (sizes.some((s) => s === 0)) errors.push("empty region");
  const cfg = FDLevels.levelConfig(level);
  const singles = FDLevels.solveBySingles(n, p.regions);
  if (singles) bySingles++;
  if (cfg.easy && !singles) errors.push("easy level without a clear move at some point");
  if (!cfg.easy && !cfg.forced && sizes.some((s) => s === 1)) errors.push("one-cell region (a free Ferro)");
  const tier = FDLevels.grade(n, p.regions);
  tiers.push(tier);
  // the logic moves must be sound: when they get through, they find the intended solution
  const logic = FDLevels.logicSolve(n, p.regions, FDLevels.MAX_TIER);
  if (logic.tier && logic.order.some((cell) => p.solution[Math.floor(cell / n)] !== cell % n))
    errors.push("logic solver placed a Ferro off the solution");
  if (cfg.tier && !FDLevels.fitsPlan(cfg, tier))
    errors.push(`tier ${tier}, planned ${cfg.atMost ? "at most " : ""}${cfg.tier}`);
  for (let g = 0; g < n; g++) {
    const start = p.regions.indexOf(g);
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const i = stack.pop();
      const r = Math.floor(i / n);
      const c = i % n;
      const next = [];
      if (r > 0) next.push(i - n);
      if (r < n - 1) next.push(i + n);
      if (c > 0) next.push(i - 1);
      if (c < n - 1) next.push(i + 1);
      for (const j of next) if (p.regions[j] === g && !seen.has(j)) seen.add(j), stack.push(j);
    }
    if (seen.size !== sizes[g]) errors.push(`region ${g} is split`);
  }

  const marks = new Array(n * n).fill(FDGame.EMPTY);
  p.solution.forEach((c, r) => (marks[r * n + c] = FDGame.FERRO));
  if (!FDGame.isSolved(n, p.regions, marks)) errors.push("intended solution breaks the rules");

  const sols = FDLevels.solve(n, p.regions, 2, 5000000);
  if (sols === undefined) errors.push("solver hit its node limit");
  else if (sols.length !== 1) notUnique++;

  if (errors.length) {
    failed++;
    console.log(`level ${level} (${n}x${n}): ${errors.join(", ")}`);
  }
  (timeBySize[n] = timeBySize[n] || []).push(ms);
  if (!p.unique) console.log(`level ${level} (${n}x${n}): not unique (fallback used)`);
  const smallest = Math.min(...sizes);
  const largest = Math.max(...sizes);
  if (process.env.VERBOSE) console.log(`level ${level}: ${n}x${n} ${ms.toFixed(1)} ms, regions ${smallest}-${largest}`);
}

console.log(`levels ${from}-${to}: ${failed} broken, ${notUnique} with more than one solution`);
console.log(`  solvable by "region down to one cell" alone: ${bySingles} of ${to - from + 1}`);
console.log(`  tier per level from ${from} (${FDLevels.MAX_TIER + 1} = needs more than the listed moves):`);
for (let k = 0; k < tiers.length; k += 20) console.log("    " + tiers.slice(k, k + 20).join(" "));
for (const n of Object.keys(timeBySize).sort((a, b) => a - b)) {
  const t = timeBySize[n];
  const avg = t.reduce((a, b) => a + b, 0) / t.length;
  console.log(`  ${n}x${n}: ${t.length} levels, avg ${avg.toFixed(1)} ms, max ${Math.max(...t).toFixed(1)} ms`);
}
process.exit(failed || notUnique ? 1 : 0);
