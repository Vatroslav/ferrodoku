/* UI text. Croatian when the device language is Croatian, English otherwise. */
(function (global) {
  "use strict";

  const STRINGS = {
    hr: {
      level: "Razina",
      undo: "Vrati",
      clear: "Očisti",
      solved: "Riješeno!",
      next: "Sljedeća razina",
      rulesTitle: "Kako se igra",
      rules: "Postavi Ferrina lica tako da svaki red, stupac i obojeno područje ima točno jedno.",
      touch: "Dva lica se ne smiju dodirivati, ni ukoso. U polja oko lica ne ide drugo lice.",
      help: "Pravila",
      menu: "Izbornik",
      play: "Igraj",
      levels: "Razine",
      back: "Natrag",
      controls: "Dodir stavlja šapicu, drugi dodir lice, treći briše. Povlačenjem prsta stavljaš šapice na više polja.",
      ok: "Idemo",
    },
    en: {
      level: "Level",
      undo: "Undo",
      clear: "Clear",
      solved: "Solved!",
      next: "Next level",
      rulesTitle: "How to play",
      rules: "Place Ferro's faces so every row, column and colored area has exactly one.",
      touch: "Two faces may not touch, not even diagonally. No other face goes in the cells around a face.",
      help: "Rules",
      menu: "Menu",
      play: "Play",
      levels: "Levels",
      back: "Back",
      controls: "Tap once for a paw, twice for a face, three times to clear. Drag to put paws on several cells.",
      ok: "Let's go",
    },
  };

  const langs = (global.navigator && (navigator.languages || [navigator.language])) || [];
  const lang = langs.some((l) => /^hr\b/i.test(l || "")) ? "hr" : "en";

  global.FDText = {
    lang: lang,
    t: function (key) {
      return STRINGS[lang][key];
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
