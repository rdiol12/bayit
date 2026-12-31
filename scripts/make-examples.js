// Builds the example apps shown in "האפליקציות שלי" ← "דוגמאות" from
// docs/examples/<id>/ (App.jsx, main.py, index.html... or a whole project) and docs/examples/examples.json,
// into src/bayit/engine/examples.generated.js, and zips each one to
// docs/examples/<id>.zip (to try "Open with SalaryPro"). Run after editing them:
//   node scripts/make-examples.js
const fs = require("fs");
const path = require("path");
const { zipSync, strFromU8 } = require("fflate");

const dir = path.join(__dirname, "..", "docs", "examples");
const meta = JSON.parse(fs.readFileSync(path.join(dir, "examples.json"), "utf8"));
const out = meta.map((m) => {
  const first = (f) => /^(App\.jsx|main\.(py|lua|rb)|index\.html)$/.test(f);
  const files = fs
    .readdirSync(path.join(dir, m.id), { recursive: true })
    .map((f) => f.split(path.sep).join("/"))
    .filter((f) => /\.(jsx|tsx|js|ts|py|lua|rb|html|css|json|png)$/.test(f))
    .sort((a, b) => first(b) - first(a) || a.localeCompare(b))
    .map((f) => ({ name: f, bytes: new Uint8Array(fs.readFileSync(path.join(dir, m.id, f))) }))
    .map((f) => (/\.png$/.test(f.name) ? { ...f, dataUri: `data:image/png;base64,${Buffer.from(f.bytes).toString("base64")}` } : { ...f, text: strFromU8(f.bytes) }));
  const zip = zipSync(Object.fromEntries(files.map((f) => [`${m.id}/${f.name}`, f.bytes])), { mtime: new Date(2026, 0, 1) });
  fs.writeFileSync(path.join(dir, `${m.id}.zip`), zip);
  return { ...m, files: files.map(({ bytes, ...f }) => f) };
});
fs.writeFileSync(
  path.join(__dirname, "..", "src", "bayit", "engine", "examples.generated.js"),
  `// Made by scripts/make-examples.js from docs/examples. Do not edit.\nexport const EXAMPLE_APPS = ${JSON.stringify(out, null, 1)};\n`,
);
console.log(out.map((m) => `${m.id}: ${m.files.map((f) => f.name).join(", ")}`).join("\n"));
