const fs = require("node:fs");
const vm = require("node:vm");
const files = [
  "public/index.html",
  "public/interview.html",
  "public/review.html",
  "public/track_status.html",
  "public/owner.html",
  "public/lab_review.html"
];
let checked = 0;
for (const file of files) {
  const html = fs.readFileSync(file, "utf8");
  const blocks = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  for (let i = 0; i < blocks.length; i++) {
    const source = blocks[i][1].trim();
    if (!source) continue;
    new vm.Script(source, { filename: file + "#script-" + (i + 1) });
    checked++;
  }
}
console.log("Validated " + checked + " inline JavaScript blocks.");
