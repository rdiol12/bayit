/**
 * Languages too big to come inside Bayit: the whole Python (Pyodide, which is
 * CPython for a browser) and Ruby (Opal). Each is downloaded once, when the
 * user agrees to it for the first app that needs it, and then every app on the
 * phone uses the same copy, with no internet. Their versions and signatures
 * are written here: a file that differs from them is not kept.
 *
 * documentDirectory/langs/<id>-<version>/<file>, wheels/<sha256>.whl for the
 * Python packages apps installed. On the web they are kept while the page is open.
 */
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { t } from "../../shared/i18n/index.js";
import { bytesOf, textSteps, untgzSteps } from "./packages.js";
import { base64Of, checkHash } from "./hash.js";
import { spread } from "../jobs/pace.js";

const npm = (name, version, integrity) => ({ name, version, integrity, url: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz` });

export const LANG_PACKS = {
  python: {
    label: "Python 3.14",
    mb: 6.5,
    version: "314.0.8",
    from: [npm("pyodide", "314.0.8", "sha512-74Wq1kXOC+CCEzAfxuRAO701nAcCMLjf8NrwvWpu8S41dVMXwXmLQ05dYB+F4e46AdnGo0oq7YHSVUpHsoarLQ==")],
    // [name kept, path in the package, base64 for files that aren't text]
    files: [["pyodide.js", "pyodide.js"], ["pyodide.asm.mjs", "pyodide.asm.mjs"], ["pyodide-lock.json", "pyodide-lock.json"], ["pyodide.asm.wasm", "pyodide.asm.wasm", true], ["python_stdlib.zip", "python_stdlib.zip", true]],
  },
  ruby: {
    label: "Ruby (Opal)",
    mb: 0.8,
    version: "3.0.0",
    from: [
      npm("opal-runtime", "3.0.0", "sha512-wOxH2C/u/6OLHAH7saIut4HLNZmKvOsgFWgJqtfArY7JMyeFVjooaVF4smJqAELgBUCqe1k5rKqrPMeQ/pENJw=="),
      npm("opal-compiler", "3.0.0", "sha512-6P6P9R+GitWPejowOi26dvEGf4iStmbb8GwMsZG0odfP4zExFHwKP6ScOPgY4sSlGievOhhkUQvbvISRDSYyxg=="),
    ],
    files: [["opal.js", "src/opal.js"], ["opal-builder.js", "src/opal-builder.js"], ...["set", "stringio", "strscan"].map((n) => [`stdlib/${n}.rb`, `src/stdlib/${n}.rb`])],
  },
};

const native = Platform.OS === "ios" || Platform.OS === "android";
const ROOT = () => `${FileSystem.documentDirectory}langs/`;
const memory = new Map(); // the web, and what was just read
const flat = (name) => name.replace(/\//g, "__");
const pathOf = (id, name) => `${ROOT()}${id}-${LANG_PACKS[id].version}/${flat(name)}`;

async function write(path, data, b64) {
  if (!native) return void memory.set(path, data);
  await FileSystem.makeDirectoryAsync(path.slice(0, path.lastIndexOf("/")), { intermediates: true }).catch(() => {});
  await FileSystem.writeAsStringAsync(path, data, b64 ? { encoding: "base64" } : undefined);
}
async function has(path) {
  return native ? (await FileSystem.getInfoAsync(path)).exists : memory.has(path);
}
async function read(path, b64) {
  return native ? FileSystem.readAsStringAsync(path, b64 ? { encoding: "base64" } : undefined) : memory.get(path);
}

/** The phone's own hash (iPhone, compiled code: a big file takes no time), or null. */
export async function phoneHash(alg, bytes, pace = null) {
  if (Platform.OS !== "ios" || (alg !== "sha512" && alg !== "sha256")) return null;
  const { runSwift } = require("./native/swiftKit.js");
  const r = await runSwift({ name: `crypto.${alg}`, args: { data: { base64: await base64Of(bytes, pace) } } });
  return typeof r === "string" ? r : null;
}

/** Is the language on this phone? (The last file written says so.) */
export const langPackReady = async (id) => !!LANG_PACKS[id] && has(pathOf(id, ".ready"));

const coming = new Map(); // id -> the download that runs now
/** Downloads a language: only after the user said yes. Two that ask together share one download. */
export async function installLangPack(id, options = {}) {
  if (!LANG_PACKS[id]) throw new Error(t("השפה {0} לא זמינה בגרסה הזו", id));
  // The other one may fail or be cancelled; then this one does it.
  while (coming.has(id)) {
    await coming.get(id).catch(() => {});
    await options.pace?.();
  }
  if (await langPackReady(id)) return;
  if (coming.has(id)) return installLangPack(id, options);
  const work = bringLangPack(id, options);
  coming.set(id, work);
  try {
    await work;
  } finally {
    coming.delete(id);
  }
}
async function bringLangPack(id, { fetchFn = (u, o) => fetch(u, o), hash = phoneHash, pace = null } = {}) {
  const pack = LANG_PACKS[id];
  const all = {};
  for (const p of pack.from) {
    const res = await fetchFn(p.url);
    if (!res.ok) throw new Error(t("ההורדה נכשלה ({0})", res.status));
    const bytes = await bytesOf(res);
    if (!(await checkHash(bytes, p.integrity, hash, pace))) throw new Error(t("{0} ירדה פגומה או שונתה בדרך (החתימה לא מתאימה), אז היא לא הותקנה", pack.label));
    Object.assign(all, await spread(untgzSteps(bytes), pace));
  }
  for (const [name, path, b64] of pack.files) {
    if (!all[path]) throw new Error(t("ההורדה של {0} לא שלמה", pack.label));
    await write(pathOf(id, name), b64 ? await base64Of(all[path], pace) : await spread(textSteps(all[path]), pace), b64);
  }
  await write(pathOf(id, ".ready"), pack.version);
}

/** { name: text or base64 } of a language that is on the phone, or null. */
export async function loadLangPack(id) {
  if (!(await langPackReady(id))) return null;
  const out = {};
  await Promise.all(LANG_PACKS[id].files.map(async ([name, , b64]) => {
    out[name] = await read(pathOf(id, name), b64);
  }));
  return out;
}

// ---- Python packages (wheels), by the hash of the file ----
const wheelPath = (sha256) => `${ROOT()}wheels/${String(sha256).replace(/[^0-9a-f]/g, "")}.whl`;
export const hasWheel = (sha256) => has(wheelPath(sha256));
export const saveWheel = async (sha256, bytes, pace = null) => write(wheelPath(sha256), await base64Of(bytes, pace), true);
export const loadWheel = (sha256) => read(wheelPath(sha256), true);
