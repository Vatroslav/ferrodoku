/* Release check: no dev tool may reach the published site. A push to main is a deploy
   (GitHub Pages), so this runs before every push (.claude/hooks/guard-push.js) and fails the
   push if anything is wrong.

   - index.html loads dev.js only through the localhost gate, nowhere else
   - the service worker does not cache dev.js
   - game code does not call the dev console

   Run (Git Bash, repo root ~/github/ferrodoku):
       node scripts/check-release.js
*/
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const GATE =
  "if (/^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname)) {\n" +
  '        const dev = document.createElement("script");\n' +
  '        dev.src = "dev.js";\n' +
  "        document.body.appendChild(dev);\n" +
  "      }";

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
}

function check() {
  const errors = [];

  const html = read("index.html");
  if (!html.includes(GATE)) errors.push("index.html: the localhost gate around dev.js is missing or changed");
  if (/["'`]dev\.js["'`]/.test(html.split(GATE).join("")))
    errors.push("index.html: dev.js is loaded outside the localhost gate");

  const sw = read("sw.js");
  const assets = sw.slice(sw.indexOf("const ASSETS = ["), sw.indexOf("];", sw.indexOf("const ASSETS = [")));
  if (assets.includes("dev.js")) errors.push("sw.js: dev.js is in the offline cache list");

  for (const file of ["app.js", "game.js", "levels.js", "i18n.js"]) {
    const src = read(file);
    if (src.includes("FDDev")) errors.push(file + ": calls the dev console (FDDev)");
    if (/["'`]dev\.js["'`]/.test(src)) errors.push(file + ": loads dev.js");
  }

  return errors;
}

if (require.main === module) {
  const errors = check();
  if (errors.length) {
    console.error("Release check failed:\n- " + errors.join("\n- "));
    process.exit(1);
  }
  console.log("Release check passed.");
}

module.exports = { check };
