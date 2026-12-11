# Ferrodoku

A crown grid logic puzzle where every piece is Ferro's face.

**No ads, no accounts, no internet needed.** Installs on a phone as an app and works offline.

**Play:** https://vatroslav.github.io/ferrodoku/ - on a phone, open it in Chrome, then menu (⋮)
→ **Add to Home screen**.

## Rules

- Place one Ferro in every row, every column and every colored area.
- Two Ferros may not touch, not even diagonally.
- Every puzzle has exactly one solution.

## Controls

- Tap a cell once for X (your note), twice for Ferro, three times to clear it.
- Drag across cells to mark them all with X; drag from an X to erase X marks.
- **Undo** steps back (also after **Clear**).

## Run locally

PWA features need HTTPS or `localhost`. Git Bash, in the repo root `~/github/ferrodoku`:

```bash
python -m http.server 8124
```

then open `http://localhost:8124`.

## Structure

| File | Content |
| --- | --- |
| `game.js` | rules - clashes, conflicts, solved check |
| `levels.js` | region palette, board size per level, generator and solver |
| `app.js` | UI, input, layout, saving |
| `i18n.js` | Croatian and English text |
| `dev.js` | developer console (local server only) |
| `sw.js` | service worker (network-first, cache as offline fallback) |
| `scripts/` | level check, release check, palette optimizer, icon generator |
