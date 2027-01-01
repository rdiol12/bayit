#!/usr/bin/env node
/**
 * Puts בית's own sources in the build, so its code can be changed from
 * inside בית (src/bayit/own/core.js says how). metro.config.js calls this
 * when a release is bundled. It writes, in src/bayit/own/:
 *   table.generated.js    file or package -> its number in the bundle
 *   sources.generated.js  the sources themselves, zipped
 *   loader.generated.js   loader.js with this build's stamp
 *   package-*.generated.js  for a package that comes in two forms (see twoForms)
 * The first two are in git as empty stand-ins; a build rewrites them.
 *
 *   node scripts/own-code.js           # write them
 *   node scripts/own-code.js --check   # only say what would be in them
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const core = require("../src/bayit/own/core.js");

const ROOT = path.join(__dirname, "..");
const OWN = "src/bayit/own";
const RUNTIMES = "src/bayit/engine/scripts/langs/runtimes.generated.js";
// Too big to carry twice: the app already holds what is in them, so only the
// way they start is kept and the file is put together again when it is shared.
const BULKY = { [RUNTIMES]: "LANG_RUNTIMES" };

function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "__tests__" || e.name.startsWith(".")) continue;
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const readText = (p) => core.cleanText(fs.readFileSync(path.join(ROOT, p), "utf8"));

/** "export const NAME = <JSON>;" split into its first part and its value; null when it is something else. */
function splitBulky(text, name) {
  const at = text.indexOf(`export const ${name} = `);
  if (at < 0) return null;
  const head = text.slice(0, at);
  try {
    const value = JSON.parse(text.slice(at + `export const ${name} = `.length).replace(/;\s*$/, ""));
    return joinBulky(head, name, value) === text ? { head, name, value } : null;
  } catch {
    return null;
  }
}
const joinBulky = (head, name, value) => `${head}export const ${name} = ${JSON.stringify(value)};\n`;

function sucrase() {
  const scope = {};
  const text = readText(RUNTIMES);
  const runtimes = splitBulky(text, "LANG_RUNTIMES");
  if (!runtimes) throw new Error(`${RUNTIMES} has another shape`);
  vm.runInNewContext(runtimes.value.ts, { self: scope, console });
  return scope.__sucrase.transform;
}

/** The file a package.json "exports" entry gives for these conditions. */
function pickExport(target, conditions) {
  if (Array.isArray(target)) return pickExport(target[0], conditions);
  if (!target || typeof target !== "object") return target;
  for (const key of Object.keys(target)) {
    if (key !== "default" && !conditions.includes(key)) continue;
    const found = pickExport(target[key], conditions);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * Does this package give one file to import and another to require()? The
 * table's numbers are asked for in the require way, so a package that בית
 * imports needs a small file that imports it, or the phone would get a second copy.
 */
function twoForms(name) {
  try {
    const own = name.split("/").slice(0, name.startsWith("@") ? 2 : 1).join("/");
    const all = JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules", own, "package.json"), "utf8")).exports;
    if (!all) return false;
    const paths = typeof all === "string" || !Object.keys(all).some((k) => k.startsWith(".")) ? { ".": all } : all;
    const entry = paths[`.${name.slice(own.length)}`];
    return pickExport(entry, ["react-native", "import"]) !== pickExport(entry, ["react-native", "require"]);
  } catch {
    return false;
  }
}
const imports = (source, name) => new RegExp(`^\\s*(import|export)\\b[^;"'\`]*["']${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`, "m").test(source);
const wrapperName = (name) => `package-${name.replace(/[^\w]+/g, "-").replace(/^-/, "")}.generated.js`;

/** Everything a build puts in the app, as { table, base, stamp, problems }. */
function collect() {
  const all = walk("src").concat("App.js");
  const files = Object.fromEntries(all.filter((p) => core.isSource(p)).map((p) => [p, readText(p)]));
  const transform = sucrase();
  const exists = (p) => fs.existsSync(path.join(ROOT, p)) && fs.statSync(path.join(ROOT, p)).isFile();
  // Follows the imports from App.js, like the bundler: a file that nothing
  // uses is not in the bundle, so it has no number there.
  const inBundle = {};
  const packages = {};
  const problems = [];
  const queue = ["App.js"];
  const seen = new Set(queue);
  while (queue.length) {
    const p = queue.shift();
    inBundle[p] = true;
    if (!core.isModule(p)) continue;
    let needs;
    try {
      needs = core.compileFile(p, readText(p), transform).needs;
    } catch (e) {
      if (e.kind !== "worklet") throw e;
      problems.push(e);
      needs = core.requiresIn(transform(readText(p), { transforms: ["jsx", "imports"], jsxRuntime: "automatic", production: true, disableESTransforms: true }).code);
    }
    for (const name of needs) {
      if (!name.startsWith(".")) {
        packages[name] = packages[name] || (twoForms(name) && imports(readText(p), name));
        continue;
      }
      const file = core.resolveFile(p, name, exists);
      if (!file) throw new Error(`${p} imports ${name}, which was not found`);
      if (!seen.has(file)) {
        seen.add(file);
        queue.push(file);
      }
    }
  }
  const bulky = {};
  const closed = {};
  const base = {};
  for (const [p, text] of Object.entries(files)) {
    if (core.isClosed(p)) {
      closed[p] = core.hashOf(text);
      continue;
    }
    const parts = BULKY[p] ? splitBulky(text, BULKY[p]) : null;
    if (parts) bulky[p] = { print: core.hashOf(text), head: parts.head, name: parts.name };
    else base[p] = text;
  }
  const nativeFiles = {};
  for (const p of ["modules", "targets", "plugins", "native-plugins", "locales"].flatMap((d) => (fs.existsSync(path.join(ROOT, d)) ? walk(d) : [])).concat("app.json", "package.json", "native-packages.json")) {
    // Text only, as a loaded file is read: pictures and frameworks are not compared.
    if (exists(p) && core.isNative(p) && core.isComparable(p)) nativeFiles[p] = readText(p);
  }
  const native = core.nativePrint(nativeFiles);
  // Numbers belong to one build, so the stamp does too: the same sources
  // built again get another one.
  const app = JSON.parse(readText("app.json")).expo;
  const stamp = core.hashOf(JSON.stringify([base, bulky, closed, native, readText(`${OWN}/loader.js`), app.ios.buildNumber, app.android.versionCode, process.env.GITHUB_RUN_ID || ""]));
  return { files: Object.keys(inBundle).sort(), packages: Object.keys(packages).sort(), wrapped: Object.keys(packages).filter((n) => packages[n]).sort(), base, bulky, closed, native, stamp, problems };
}

/** The text of the three generated files. */
function generate(c = collect()) {
  const { zipSync, strToU8 } = require("fflate");
  const zip = zipSync(Object.fromEntries(Object.keys(c.base).sort().map((p) => [p, strToU8(c.base[p])])), { level: 9, mtime: new Date(2026, 0, 1) });
  const rel = (p) => path.posix.relative(OWN, p).replace(/^(?!\.)/, "./");
  const row = (key, target) => `    ${JSON.stringify(key)}: require.resolveWeak(${JSON.stringify(target)}),`;
  const target = (n) => (c.wrapped.includes(n) ? `./${wrapperName(n)}` : n);
  const note = "// Made by scripts/own-code.js during a build. Do not edit: a build rewrites it.\n";
  return {
    "table.generated.js": `${note}export const OWN_TABLE = {
  stamp: ${JSON.stringify(c.stamp)},
  // The number the bundler gave each file and package.
  files: {
${c.files.map((p) => row(p, rel(p))).join("\n")}
  },
  packages: {
${c.packages.map((n) => row(n, target(n))).join("\n")}
  },
  // Never called: a number needs its file in the bundle, whatever else changes.
  keep: () => [
${[...c.files.map(rel), ...c.packages.map(target)].map((p) => `    require(${JSON.stringify(p)}),`).join("\n")}
  ],
  bulky: ${JSON.stringify(c.bulky)},
  // Files that come ready-made: only their fingerprint is kept (CLOSED in core.js).
  closed: ${JSON.stringify(c.closed)},
  native: ${JSON.stringify(c.native)},
};
`,
    "sources.generated.js": `${note}export const OWN_SOURCES = ${JSON.stringify(Buffer.from(zip).toString("base64"))};\n`,
    ...Object.fromEntries(c.wrapped.map((n) => [wrapperName(n), `${note}export * from ${JSON.stringify(n)};\nexport { default } from ${JSON.stringify(n)};\n`])),
    "loader.generated.js": note + readText(`${OWN}/loader.js`).replace('"__STAMP__"', JSON.stringify(c.stamp)),
  };
}

/** Writes them; returns the loader's path for metro.config.js. */
function prepare() {
  const out = generate();
  for (const [name, text] of Object.entries(out)) {
    const to = path.join(ROOT, OWN, name);
    // Written only when it changed: bundling two platforms can load the config twice at once.
    if (!fs.existsSync(to) || fs.readFileSync(to, "utf8") !== text) {
      fs.writeFileSync(`${to}.tmp`, text);
      fs.renameSync(`${to}.tmp`, to);
    }
  }
  return path.join(ROOT, OWN, "loader.generated.js");
}

if (require.main === module) {
  const c = collect();
  const out = process.argv.includes("--check") ? generate(c) : (prepare(), generate(c));
  console.log(`${c.files.length} files and ${c.packages.length} packages in the bundle, ${Object.keys(c.base).length} sources, stamp ${c.stamp}`);
  for (const [name, text] of Object.entries(out)) console.log(`  ${name}: ${Math.round(text.length / 1024)} KB`);
  for (const p of c.problems) console.log(`  only a build can change ${p.path} (${p.detail})`);
}

module.exports = { collect, generate, prepare, splitBulky, joinBulky, pickExport, imports };
