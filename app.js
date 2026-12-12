/* Ferrodoku UI - board rendering, input, saving. Rules live in game.js, levels in levels.js. */
(function () {
  "use strict";

  const T = FDText.t;
  const G = FDGame;
  const SAVE_KEY = "fd:save";
  const RULES_KEY = "fd:rules-seen";

  /* Ferro photos (pieces.js, cut by scripts/make-pieces.py). */
  const PIECES = self.FD_PIECES;
  /* The player's note mark: a paw print (Vatra, 12.12.2026.; an X before). Code still calls the
     mark "cross" (G.CROSS, .cross, is-cross). Four toes and a pad, drawn from plain shapes. */
  const PAW_SVG =
    '<svg viewBox="0 0 100 100" aria-hidden="true">' +
    '<ellipse cx="22" cy="44" rx="8.5" ry="11" transform="rotate(-25 22 44)"/>' +
    '<ellipse cx="39" cy="27" rx="9" ry="12" transform="rotate(-8 39 27)"/>' +
    '<ellipse cx="61" cy="27" rx="9" ry="12" transform="rotate(8 61 27)"/>' +
    '<ellipse cx="78" cy="44" rx="8.5" ry="11" transform="rotate(25 78 44)"/>' +
    '<path d="M50 49C62 49 75 61 75 72C75 81 67 84 59 81C54 79 46 79 41 81C33 84 25 81 25 72C25 61 38 49 50 49Z"/>' +
    "</svg>";

  const el = {
    app: document.getElementById("app"),
    topbar: document.getElementById("topbar"),
    controls: document.getElementById("controls"),
    stage: document.getElementById("stage"),
    board: document.getElementById("board"),
    levelTitle: document.getElementById("level-title"),
    undo: document.getElementById("undo-btn"),
    clear: document.getElementById("clear-btn"),
    win: document.getElementById("win"),
    next: document.getElementById("next-btn"),
    rules: document.getElementById("rules"),
    rulesOk: document.getElementById("rules-ok"),
    help: document.getElementById("help-btn"),
    menuBtn: document.getElementById("menu-btn"),
    menu: document.getElementById("menu"),
    menuMain: document.getElementById("menu-main"),
    menuLevels: document.getElementById("menu-levels"),
    levelGrid: document.getElementById("level-grid"),
  };

  let level = 1;
  let top = 1; // highest unlocked level: every level below it is solved
  let puzzle = null; // { level, size, regions, solution, unique }
  let marks = null; // Uint8Array, one entry per cell
  let history = []; // undo stack: each entry is a list of [cell, previous mark]
  let solved = false;
  let cells = []; // cell elements

  /* ---------- saving ---------- */

  function readJSON(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch (e) {
      return null;
    }
  }

  function save() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          v: FDLevels.LEVELS_VERSION,
          level: level,
          top: top,
          marks: Array.from(marks),
          history: history,
        })
      );
    } catch (e) {
      // storage full or blocked - the game keeps going without saving
    }
  }

  /* ---------- level ---------- */

  function startLevel(n, saved) {
    level = n;
    puzzle = FDLevels.makeLevel(level);
    const count = puzzle.size * puzzle.size;
    const ok = saved && Array.isArray(saved.marks) && saved.marks.length === count;
    marks = ok ? Uint8Array.from(saved.marks) : new Uint8Array(count);
    history = ok && Array.isArray(saved.history) ? saved.history : [];
    solved = false;
    el.win.classList.add("hidden");
    el.board.classList.remove("solved");
    el.levelTitle.textContent = T("level") + " " + level;
    buildBoard();
    layout();
    refresh();
    save();
    if (G.isSolved(puzzle.size, puzzle.regions, marks)) win(true);
  }

  /* ---------- board ---------- */

  function buildBoard() {
    const n = puzzle.size;
    const reg = puzzle.regions;
    el.board.innerHTML = "";
    el.board.style.setProperty("--n", n);
    cells = [];
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n);
      const c = i % n;
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.i = i;
      cell.style.background = FDLevels.PALETTE[reg[i]];
      // thick line where the region changes; each side draws half of it
      if (r === 0 || reg[i - n] !== reg[i]) cell.classList.add("et");
      if (r === n - 1 || reg[i + n] !== reg[i]) cell.classList.add("eb");
      if (c === 0 || reg[i - 1] !== reg[i]) cell.classList.add("el");
      if (c === n - 1 || reg[i + 1] !== reg[i]) cell.classList.add("er");
      cell.innerHTML = '<span class="cross">' + PAW_SVG + '</span><span class="piece"></span>';
      el.board.appendChild(cell);
      cells.push(cell);
    }
  }

  /* Which photo a cell shows: random-looking but fixed per level and cell, so a Ferro keeps
     its face through undo, re-placing and reload, and nothing extra goes into the save. */
  function pieceFor(i) {
    let h = Math.imul(level, 0x9e3779b1) ^ Math.imul(i + 1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h ^= h >>> 13;
    return PIECES[(h >>> 0) % PIECES.length];
  }

  function refresh() {
    const bad = G.conflicts(puzzle.size, puzzle.regions, marks);
    for (let i = 0; i < cells.length; i++) {
      const cl = cells[i].classList;
      if (marks[i] === G.FERRO && !cells[i].lastChild.firstChild) {
        // photo loads only once the cell first holds a Ferro
        const img = document.createElement("img");
        img.src = pieceFor(i);
        img.alt = "";
        img.draggable = false;
        cells[i].lastChild.appendChild(img);
      }
      cl.toggle("is-cross", marks[i] === G.CROSS);
      cl.toggle("is-ferro", marks[i] === G.FERRO);
      cl.toggle("is-bad", bad.has(i));
    }
    el.undo.disabled = solved || history.length === 0;
    el.clear.disabled = solved || !marks.some((m) => m !== G.EMPTY);
  }

  /* Biggest square board that fits between the top bar and the buttons. */
  function layout() {
    if (!puzzle) return;
    const style = getComputedStyle(el.stage);
    const w = el.stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const h = el.stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const n = puzzle.size;
    const cell = Math.max(16, Math.floor(Math.min(w, h, 560) / n));
    el.board.style.setProperty("--cell", cell + "px");
  }

  /* ---------- moves ---------- */

  function apply(changes) {
    // changes: list of [cell, new mark]; stored in history as [cell, previous mark]
    const undo = [];
    for (const [i, m] of changes) {
      if (marks[i] === m) continue;
      undo.push([i, marks[i]]);
      marks[i] = m;
    }
    if (!undo.length) return;
    history.push(undo);
    afterMove();
  }

  function afterMove() {
    refresh();
    save();
    if (G.isSolved(puzzle.size, puzzle.regions, marks)) win(false);
  }

  function undo() {
    if (solved || !history.length) return;
    const step = history.pop();
    for (let k = step.length - 1; k >= 0; k--) marks[step[k][0]] = step[k][1];
    refresh();
    save();
  }

  function clearBoard() {
    if (solved) return;
    const changes = [];
    for (let i = 0; i < marks.length; i++) if (marks[i] !== G.EMPTY) changes.push([i, G.EMPTY]);
    apply(changes);
  }

  function win(instant) {
    solved = true;
    if (level + 1 > top) {
      top = level + 1;
      save();
    }
    refresh();
    el.board.classList.add("solved");
    // a random Ferro on the win panel, a new one every time (Vatra, 12.12.2026.)
    document.getElementById("win-face").src = PIECES[Math.floor(Math.random() * PIECES.length)];
    setTimeout(() => el.win.classList.remove("hidden"), instant ? 0 : 450);
  }

  /* ---------- input: tap cycles empty -> X -> Ferro -> empty, drag paints or erases X ---------- */

  let drag = null; // { start, last, mode: null | "paint" | "erase", done: Set, changes: [] }

  function cellAt(x, y) {
    const t = document.elementFromPoint(x, y);
    const cell = t && t.closest ? t.closest(".cell") : null;
    return cell && el.board.contains(cell) ? +cell.dataset.i : -1;
  }

  function dragTouch(i) {
    if (drag.done.has(i)) return;
    drag.done.add(i);
    if (drag.mode === "paint" && marks[i] === G.EMPTY) {
      drag.changes.push([i, G.EMPTY]);
      marks[i] = G.CROSS;
    } else if (drag.mode === "erase" && marks[i] === G.CROSS) {
      drag.changes.push([i, G.CROSS]);
      marks[i] = G.EMPTY;
    }
    refresh();
  }

  el.board.addEventListener("pointerdown", (e) => {
    if (solved || e.button > 0) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    el.board.setPointerCapture(e.pointerId);
    drag = { start: i, last: i, mode: null, done: new Set(), changes: [] };
  });

  /* Cells on the straight line from a to b (both included). A fast swipe sends few move
     events, so without filling the line in it skips cells. */
  function cellsBetween(a, b) {
    const n = puzzle.size;
    let r = Math.floor(a / n);
    let c = a % n;
    const r1 = Math.floor(b / n);
    const c1 = b % n;
    const dr = Math.abs(r1 - r);
    const dc = Math.abs(c1 - c);
    const sr = r < r1 ? 1 : -1;
    const sc = c < c1 ? 1 : -1;
    let err = dc - dr;
    const out = [r * n + c];
    while (r !== r1 || c !== c1) {
      const e2 = 2 * err;
      if (e2 > -dr) {
        err -= dr;
        c += sc;
      }
      if (e2 < dc) {
        err += dc;
        r += sr;
      }
      out.push(r * n + c);
    }
    return out;
  }

  el.board.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === drag.last) return;
    if (drag.mode === null) drag.mode = marks[drag.start] === G.CROSS ? "erase" : "paint";
    for (const j of cellsBetween(drag.last, i)) dragTouch(j);
    drag.last = i;
  });

  function endDrag(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mode === null) {
      if (e.type === "pointerup") apply([[d.start, (marks[d.start] + 1) % 3]]);
      return;
    }
    if (d.changes.length) {
      history.push(d.changes);
      afterMove();
    }
  }
  el.board.addEventListener("pointerup", endDrag);
  el.board.addEventListener("pointercancel", endDrag);

  el.undo.addEventListener("click", undo);
  el.clear.addEventListener("click", clearBoard);
  el.next.addEventListener("click", () => startLevel(level + 1));

  /* ---------- rules: on first start and from the "?" button ---------- */

  /* 3x3 picture of the touching rule: a Ferro in the middle, the 8 cells around it ruled out.
     Cyan background: the red mark stands out on it (on orange it did not - Vatra, 11.12.2026.). */
  function buildRulesDemo() {
    const demo = document.getElementById("rules-demo");
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement("div");
      cell.className = "demo-cell";
      cell.style.background = FDLevels.PALETTE[1]; // cyan: red mark contrast 4.0 (orange was 2.2)
      if (i === 4) {
        cell.innerHTML = '<span class="piece"><img alt="" draggable="false"></span>';
        cell.querySelector("img").src = self.FD_ICON_PIECE || PIECES[0];
      } else {
        cell.innerHTML = '<span class="cross">' + PAW_SVG + "</span>";
      }
      demo.appendChild(cell);
    }
  }

  function showRules() {
    el.rules.classList.remove("hidden");
  }
  el.help.addEventListener("click", showRules);
  el.rulesOk.addEventListener("click", () => {
    el.rules.classList.add("hidden");
    try {
      localStorage.setItem(RULES_KEY, "1");
    } catch (e) {}
  });

  /* ---------- main menu and level overview (after water-sort, without ratings) ---------- */

  function showCard(card) {
    el.menuMain.hidden = card !== el.menuMain;
    el.menuLevels.hidden = card !== el.menuLevels;
    if (card !== el.menuMain) guard();
  }

  function openMenu() {
    el.rules.classList.add("hidden");
    document.getElementById("menu-level").textContent = T("level") + " " + level;
    showCard(el.menuMain);
    el.menu.hidden = false;
    unguard();
  }

  /* Every unlocked level: solved ones (below `top`) get a rim, the current one is filled. */
  function openLevels() {
    el.levelGrid.innerHTML = "";
    let current = null;
    for (let n = 1; n <= top; n++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "lvl";
      b.dataset.n = n;
      b.textContent = n;
      if (n < top) b.classList.add("solved");
      if (n === level) {
        b.classList.add("current");
        current = b;
      }
      el.levelGrid.appendChild(b);
    }
    showCard(el.menuLevels);
    if (current) current.scrollIntoView({ block: "center" });
  }

  function play() {
    el.menu.hidden = true;
    guard();
    layout();
    if (!readJSON(RULES_KEY)) showRules();
  }

  function backToMain() {
    showCard(el.menuMain);
    unguard();
  }

  el.levelGrid.addEventListener("click", (e) => {
    const b = e.target.closest ? e.target.closest(".lvl") : null;
    if (!b) return;
    const n = +b.dataset.n;
    // the current level goes on where it stopped, any other starts fresh
    if (n !== level) startLevel(n);
    play();
  });
  el.menuBtn.addEventListener("click", openMenu);
  document.getElementById("play-btn").addEventListener("click", play);
  document.getElementById("levels-btn").addEventListener("click", openLevels);
  document.getElementById("levels-back").addEventListener("click", backToMain);

  /* Android back button: outside the main menu (in the game or the level overview) one extra
     history entry stands, so Back returns to the main menu instead of closing the app; on the
     main menu Back closes it as usual. Same as water-sort. */
  const nav = window.history; // the browser history (`history` here is the undo stack)
  let popping = false; // history.back() called by the code, not by the key

  function onMainMenu() {
    return !el.menu.hidden && !el.menuMain.hidden;
  }

  function guard() {
    if (!popping && !(nav.state && nav.state.fd)) nav.pushState({ fd: 1 }, "");
  }

  function unguard() {
    if (!popping && nav.state && nav.state.fd) {
      popping = true;
      nav.back();
    }
  }

  window.addEventListener("popstate", () => {
    if (popping) {
      popping = false;
      // left the main menu in the meantime - the entry has to come back
      if (!onMainMenu()) nav.pushState({ fd: 1 }, "");
      return;
    }
    if (el.menu.hidden) openMenu();
    else if (el.menuMain.hidden) showCard(el.menuMain);
  });

  /* ---------- start ---------- */

  document.documentElement.lang = FDText.lang;
  // the buttons hold an icon and a <span> for the text
  el.undo.querySelector("span").textContent = T("undo");
  el.clear.querySelector("span").textContent = T("clear");
  el.next.textContent = T("next");
  document.getElementById("win-title").textContent = T("solved");
  document.getElementById("rules-title").textContent = T("rulesTitle");
  document.getElementById("rules-text").textContent = T("rules");
  document.getElementById("rules-touch").textContent = T("touch");
  document.getElementById("rules-controls").textContent = T("controls");
  el.rulesOk.textContent = T("ok");
  el.help.setAttribute("aria-label", T("help"));
  el.help.title = T("help");
  el.menuBtn.setAttribute("aria-label", T("menu"));
  el.menuBtn.title = T("menu");
  document.getElementById("menu-face").src = self.FD_ICON_PIECE || PIECES[0];
  document.getElementById("play-btn").textContent = T("play");
  document.getElementById("levels-btn").textContent = T("levels");
  document.getElementById("levels-head").textContent = T("levels");
  document.getElementById("levels-back").textContent = T("back");
  buildRulesDemo();

  fetch("package.json", { cache: "no-cache" })
    .then((r) => r.json())
    .then((p) => {
      document.getElementById("menu-version").textContent = "v" + p.version;
    })
    .catch(() => {});

  window.addEventListener("resize", layout);

  // a save made before the levels last changed (other LEVELS_VERSION) starts over at level 1
  const stored = readJSON(SAVE_KEY);
  const saved = stored && stored.v === FDLevels.LEVELS_VERSION ? stored : null;
  const startAt = saved && saved.level >= 1 ? saved.level : 1;
  top = saved ? Math.max(saved.top || 1, startAt) : 1; // saves before the menu carry no `top`
  startLevel(startAt, saved);
  openMenu(); // the rules come with the first "Play"

  /* Hooks for the dev console (dev.js, local server only). Read-only access plus the same
     entry point the game itself uses. */
  window.FDApp = {
    state: () => ({ level: level, marks: Array.from(marks), history: history.slice() }),
    puzzle: () => puzzle,
    load: (s) => startLevel(s.level, s),
    place: (changes) => {
      if (!solved) apply(changes);
    },
  };
})();
