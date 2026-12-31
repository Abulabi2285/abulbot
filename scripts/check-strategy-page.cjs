const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync("strategy.html", "utf8");
const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)].map(m => m[1]).filter(s => s.trim());
if (!scripts.length) throw new Error("No inline strategy scripts found");
for (const [i, source] of scripts.entries()) new vm.Script(source, { filename: "strategy.html:inline-script-" + (i + 1) });
console.log("Checked " + scripts.length + " inline strategy script(s).");
