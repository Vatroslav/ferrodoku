/* PreToolUse hook (Bash): a push to main is a deploy, so `git push` is blocked while
   scripts/check-release.js finds a dev tool on its way to the published site. */
"use strict";
const path = require("path");

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  let cmd = "";
  try {
    cmd = (JSON.parse(input).tool_input || {}).command || "";
  } catch (e) {
    process.exit(0);
  }
  if (!/\bgit\s+push\b/.test(cmd)) process.exit(0);
  const { check } = require(path.join(__dirname, "..", "..", "scripts", "check-release.js"));
  const errors = check();
  if (errors.length) {
    console.error("Push blocked - release check failed:\n- " + errors.join("\n- "));
    process.exit(2);
  }
  process.exit(0);
});
