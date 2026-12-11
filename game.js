/* Ferrodoku rules - pure logic, no DOM, testable in Node.
   Board is n x n, cell index i = row * n + col. regions[i] = region id 0..n-1.
   marks[i]: EMPTY, CROSS (the player's note, never checked) or FERRO. */
(function (global) {
  "use strict";

  const EMPTY = 0;
  const CROSS = 1;
  const FERRO = 2;

  /* Do Ferros on cells i and j break a rule (same row, column or region, or touching)? */
  function clash(n, regions, i, j) {
    const ri = Math.floor(i / n);
    const ci = i % n;
    const rj = Math.floor(j / n);
    const cj = j % n;
    return (
      ri === rj ||
      ci === cj ||
      regions[i] === regions[j] ||
      (Math.abs(ri - rj) <= 1 && Math.abs(ci - cj) <= 1)
    );
  }

  function ferroCells(marks) {
    const out = [];
    for (let i = 0; i < marks.length; i++) if (marks[i] === FERRO) out.push(i);
    return out;
  }

  /* Cells holding a Ferro that clashes with another Ferro. */
  function conflicts(n, regions, marks) {
    const cells = ferroCells(marks);
    const bad = new Set();
    for (let a = 0; a < cells.length; a++) {
      for (let b = a + 1; b < cells.length; b++) {
        if (clash(n, regions, cells[a], cells[b])) {
          bad.add(cells[a]);
          bad.add(cells[b]);
        }
      }
    }
    return bad;
  }

  /* n Ferros with no clash = exactly one per row, column and region. */
  function isSolved(n, regions, marks) {
    return ferroCells(marks).length === n && conflicts(n, regions, marks).size === 0;
  }

  global.FDGame = {
    EMPTY: EMPTY,
    CROSS: CROSS,
    FERRO: FERRO,
    clash: clash,
    conflicts: conflicts,
    isSolved: isSolved,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
