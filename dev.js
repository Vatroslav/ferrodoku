/* Dev console - loaded only on a local server (see index.html), never on the published site.
   Usable from the browser console and by an agent through the browser tools.

   FDDev.level(n)        jump straight to level n, empty board
   FDDev.state()         current state { level, marks, history } (JSON-safe)
   FDDev.load(state)     restore a state from FDDev.state()
   FDDev.save(name)      keep the current state under a name (localStorage)
   FDDev.restore(name)   load a state kept with save()
   FDDev.saved()         names of kept states
   FDDev.solve(leave)    place the solution, leaving `leave` Ferros out (default 0 = win)
   FDDev.print()         the board as text: region letters, * = Ferro, x = cross
   FDDev.reset()         forget all progress and start over at level 1 */
(function () {
  "use strict";

  const PREFIX = "fd:dev:";

  function level(n) {
    FDApp.load({ level: n });
    return print();
  }

  function state() {
    return FDApp.state();
  }

  function load(s) {
    FDApp.load(s);
    return print();
  }

  function save(name) {
    localStorage.setItem(PREFIX + name, JSON.stringify(FDApp.state()));
    return name;
  }

  function restore(name) {
    const s = JSON.parse(localStorage.getItem(PREFIX + name));
    if (!s) throw new Error("no saved state named " + name);
    return load(s);
  }

  function saved() {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .map((k) => k.slice(PREFIX.length));
  }

  function solve(leave) {
    const p = FDApp.puzzle();
    const n = p.size;
    const rows = [];
    for (let r = 0; r < n; r++) rows.push(r);
    const keep = rows.slice(0, n - (leave || 0));
    FDApp.place(keep.map((r) => [r * n + p.solution[r], FDGame.FERRO]));
    return print();
  }

  function print() {
    const p = FDApp.puzzle();
    const s = FDApp.state();
    const n = p.size;
    const lines = ["level " + s.level + " (" + n + "x" + n + ")"];
    for (let r = 0; r < n; r++) {
      let line = "";
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        const m = s.marks[i];
        line += m === FDGame.FERRO ? "*" : m === FDGame.CROSS ? "x" : "ABCDEFGHIJK"[p.regions[i]];
        line += " ";
      }
      lines.push(line);
    }
    return lines.join("\n");
  }

  function reset() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith("fd:") && !k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k));
    location.reload();
  }

  window.FDDev = {
    level: level,
    state: state,
    load: load,
    save: save,
    restore: restore,
    saved: saved,
    solve: solve,
    print: print,
    reset: reset,
  };
})();
