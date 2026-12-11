# Ferrodoku - instructions for Claude Code

Crown grid logic puzzle (genre of LinkedIn Queens / Meowdoku): one piece per row, column and
colored region, and no two pieces may touch, not even diagonally. The piece is the face of
**Ferro**, Vatra's dog (female - Croatian possessive "Ferrin/Ferrina/Ferrine", never "Ferrov").

Vanilla JS PWA without a build step. Built by the `nova-igra` playbook
(`~/github/game-development/.claude/skills/nova-igra/SKILL.md`); when something is not covered
here, the model repo is `~/github/water-sort`.

## Principles

- **No ads, no tracking, no accounts, no network calls.** Telemetry only by explicit agreement.
- No dependencies, no build, no framework - files are served as they are. Classic scripts with
  globals (`FDText`, `FDGame`, `FDLevels`, `FDApp`, `FDDev`), not ES modules.
- **Public repo:** code, comments, docs and commit messages in English. The UI is localized:
  Croatian (with diacritics) when the device language is Croatian, English otherwise (`i18n.js`).
- **Art:** Ferro's photos are Vatra's own. No AI-generated art or audio (Vatra's rule).
  Raw photos go to `photos/` (gitignored, never published); only the cropped pieces are committed.
- Mobile-only portrait PWA; on desktop the game is a centered column, no widescreen layout.

## Where things live

| File | Content |
| --- | --- |
| `game.js` | rules only, no DOM: clash, conflicts, isSolved. Testable in Node. |
| `levels.js` | region palette, board size per level, solver, generator |
| `app.js` | board rendering, input, layout, saving (`localStorage`, key `fd:save`) |
| `i18n.js` | UI text HR/EN |
| `dev.js` | dev console, local server only (see below) |
| `sw.js` | service worker: network-first, cache as offline fallback |
| `scripts/check-levels.js` | level invariants (run after every generator change) |
| `scripts/check-release.js` | no dev tool may reach the published site |
| `scripts/palette-optimize.py` | one-off palette optimizer, result pasted into `levels.js` |
| `scripts/make-icons.py` | PWA icons (placeholder paw until the photos are in) |

## Mechanics (decided 11.12.2026.)

- Tap cycles empty -> X -> Ferro -> empty. Dragging from an empty cell paints X, from an X erases
  X; Ferros are never touched by a drag. One drag = one undo step. The line between two move
  events is filled in (`cellsBetween`), or a fast swipe skips cells.
- Ferros that break a rule turn red right away. X is the player's note and is never checked.
- Solved = n Ferros with no clash. No lives / hearts and no game over (water-sort precedent:
  Vatra chose blocking dead ends over a game-over screen).
- Undo is unlimited and also undoes "Clear". Progress (level, marks, undo stack) survives reload;
  a solved board reloads straight into the "Solved" screen.
- Rules screen on the first start only (`fd:rules-seen`).
- Board size per level: ramp 6x6 (levels 1-5), 7x7, 8x8, 9x9 (16-20), then a cycle of 8-11.
- **Easy start (Vatra, 11.12.2026.):** levels 1-10 (`EASY_LEVELS`) always have at least one clear
  move - a region ("polje" in Vatra's words) with only one cell left. The first move is a
  one-cell region; every Ferro placed then leaves another region down to one cell.

## Generator

- Level N is seeded with N (`mulberry32(level * 2654435761 + 12345)`), so level N is always the
  same puzzle. **Changing the generator, the solver or `levelConfig` changes every level and
  breaks saved progress - tell Vatra.**
- Steps: random valid Ferro placement -> regions grown from each Ferro (region picked first, then
  a random edge cell, which keeps sizes from running away) -> `makeUnique`: while a second solution
  exists, hand one of its Ferro cells (plus the shortest strip to the region edge) to a
  neighbouring region, which kills that solution and keeps the intended one.
- Easy levels use `growChain` instead: regions get a random order and a cell may join region k
  only if a Ferro of an earlier region already rules it out. So the first region stays one cell
  and after Ferros 0..k-1 region k has a single cell left. Every Ferro is forced, which also
  makes the solution unique. Easy levels skip the RNG-consuming path of the others, so levels
  11+ did not change when the easy start was added (checked against a snapshot of levels 1-200).
- Rules: every region connected, exactly one solution; outside easy levels at least 2 cells per
  region (a one-cell region is a free Ferro). After 200 failed attempts the last one is used as
  is (still solvable, the win check only looks at the rules), so the UI never blocks;
  `check-levels.js` reports it.
- `solve` returns an array of solutions (empty = proven unsolvable) or `undefined` (node limit
  hit). `solveBySingles` solves with the beginner's move only (region down to one cell) and
  returns the placement order or `null` when stuck - the base for difficulty grading and hints.
- Measured 11.12.2026. (`node scripts/check-levels.js 1 200`): 0 broken, 0 with more than one
  solution; easy levels 10 of 10 solvable by the beginner's move, levels 11-200 none (old levels
  1-10 also none); time per level avg 0.8 ms (6x6) to 57 ms (11x11), worst 324 ms (11x11).
- **Open:** from level 11 on a unique solution does not mean it can be solved without guessing,
  and the beginner's move alone never gets through - the step from level 10 to 11 is steep.
  Difficulty grading by needed deductions is still to build.

## Palette

`scripts/palette-optimize.py` maximizes the smallest OKLab distance between 11 light colors (light
enough for a dark X and the piece on top), then orders them so every prefix stays spread out (a
board of size n uses the first n). Result: 0.144 for all 11, 0.145 for the first 6. Rerun and
paste the output into `levels.js` when the palette changes.

## Dev console

Loaded only on `localhost` / `127.0.0.1` by a gate in `index.html`. Callable from the browser
console and by the agent (browser tools, `javascript_tool`). Commands are listed at the top of
`dev.js`: `level(n)`, `state()`, `load(s)`, `save(name)`, `restore(name)`, `saved()`,
`solve(leave)`, `print()`, `reset()`. `FDApp` in `app.js` is the only door the console uses.

## Release check (a push to main is a deploy)

`scripts/check-release.js` fails if `dev.js` is loaded outside the localhost gate, cached by the
service worker, or called from game code. `.claude/hooks/guard-push.js` runs it before every
`git push` from Claude and blocks the push on failure. Do not work around the hook.

## Bug report from the game (to build)

Required from day one by the game-development brief (6.12.2026.), not built yet: in the dev build a
key freezes the game and saves a report - the last ~30 s of moves, state, version and Vatra's
comment tied to the spot he clicks - under an ID. Vatra sends only the ID; the agent first
reproduces the bug from the report, then fixes it. The game is deterministic (seeded level +
move list), so the move log plus the starting state replay the bug exactly. Dev tool, so the
release check must keep it off the published site.

## Bug fixes come with a test

A fix comes with a test that reproduces the bug, fails on the old code and passes on the new one.
If the old code does not fail, the bug was not found.

## Traps and lessons

- A drag sends few `pointermove` events: without filling the line between cells, a fast swipe
  across a row marked only 3 of 6 cells. Fixed with `cellsBetween`.
- Screenshots from a hidden Browser pane can catch a CSS animation half-way (the rules overlay
  looked see-through behind the board). Check `getComputedStyle(...).opacity` before calling it a
  bug.
- The Browser pane cannot register a service worker on `vatroslav.github.io` ("unknown error
  when fetching the script" - water-sort, which works offline on Vatra's phone, fails the same
  way; checked 11.12.2026.). On localhost it registers. Offline play is checked on the phone,
  not in the pane.

## Run locally

Git Bash, in the repo root `~/github/ferrodoku`:

```bash
python -m http.server 8124
```

then open `http://localhost:8124`. From a personal-os session the Browser pane preview is named
`ferrodoku` (`~/github/personal-os/.claude/launch.json`); this repo has its own
`.claude/launch.json` with the same server.

## Deploy

GitHub Pages from `main`, root (enabled 11.12.2026.): every push to `main` is live at
`https://vatroslav.github.io/ferrodoku/` before Vatra has played it. Bump `package.json` version
with each release; the version is shown at the top of the screen.

Install on the phone: open the link in Chrome, menu (⋮) -> **Add to Home screen**.

The game is listed in `~/github/game-development` (README, `igre-i-ideje-za-igre.md` and
`igre-i-ideje-za-igre/ferrodoku.md`). Findings from play and their outcome go to "Feedback i
bugovi" on that page (in Croatian - that repo is private and Croatian).
