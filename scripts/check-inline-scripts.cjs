const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const blocks = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
let checked = 0;

for (let i = 0; i < blocks.length; i++) {
  const attrs = blocks[i][1] || "";
  if (/\\bsrc\\s*=/.test(attrs)) continue;
  const type = /\\btype\\s*=\\s*["']([^"']+)["']/i.exec(attrs)?.[1]?.toLowerCase();
  if (type && !["text/javascript", "application/javascript", "module"].includes(type)) continue;
  const code = blocks[i][2];
  if (!code.trim()) continue;
  new vm.Script(code, { filename: "index.html:inline-script-" + (i + 1) });
  checked++;
}
if (!checked) throw new Error("No executable inline scripts were checked.");
console.log("Validated " + checked + " executable inline script blocks.");
