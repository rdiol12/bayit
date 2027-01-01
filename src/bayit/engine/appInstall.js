/**
 * Everything an app needs from outside, in one place: npm packages, Python
 * packages, and the languages that are downloaded once (langPacks.js). Used
 * by the packages card on the app's page, and by the app itself when it asks
 * for something that isn't there. Nothing here downloads by itself: each
 * install function runs after a tap, in the line of downloads (jobs/appJobs.js),
 * which gives it
 *   fetchFn   how to download       pace   the screen's turn (jobs/pace.js)
 *   packs     where the files wait until all of them are here (stagedPackages)
 *   onStep(what, how many are done, of how many)
 *
 * What the app keeps (and what goes with it when it is shared):
 *   packages       { name: range }  npm
 *   pyPackages     { name: range }  Python
 *   pyFull         true when it runs in the whole Python
 *   packageLock    { npm: { key: [version, integrity] }, py: { name: { version, file, url, sha256, ... } } }
 * So an app from a friend installs exactly the files it was made with, and a
 * file with another hash is refused. The files themselves aren't in it.
 */
import { t } from "../../shared/i18n/index.js";
import { listAppFiles } from "./appFiles.js";
import { APP_LANGS } from "./miniApps.js";
import { loadAppPackages, saveAppPackages } from "./appPackages.js";
import { reachable } from "./projectFiles.js";
import { spread, stopsAll } from "../jobs/pace.js";
import { hexToBase64, checkHash } from "./hash.js";
import { LANG_PACKS, langPackReady, installLangPack, loadLangPack, hasWheel, saveWheel, loadWheel, phoneHash } from "./langPacks.js";
import { installPackage, installManifest, removePackage, parsePatches, missingFrom, npmGetter, lockedGetter, lockOf, parseSpec, importsOf, importsIn, readImportsSteps, packageNameOf, updatesFor, bytesOf, NeedsBuildError } from "./packages.js";
import { pypiReader, resolvePy, prunePy, parsePySpec, pyName, pyPackageFor, parsePyVersion, comparePy, PyPackageError } from "./pyPackages.js";

/** Packages with Swift / Kotlin the app asks for that this build doesn't have. */
export const awayFrom = (app) => {
  const native = nativeOf();
  return Object.keys(app.nativePackages || {}).filter((n) => !native[n]);
};

export const PACKAGE_FIELDS = ["packages", "nativePackages", "patches", "pyPackages", "pyFull", "packageLock", "packagesAt"];

const web = (u, o) => fetch(u, o);
const nativeOf = () => {
  try {
    return require("./native/nativeBridge.js").nativeVersions();
  } catch (e) {
    return {};
  }
};
/** Can a package's own Objective-C run here (scripts/langs/objcRuntime.js)? On an iPhone, in a build with that bridge. */
const objcHere = () => {
  try {
    return require("./native/runtime.js").canRunObjc();
  } catch (e) {
    return false;
  }
};
/** Straight to the phone's files, for changes that need no download. */
const disk = { load: loadAppPackages, save: saveAppPackages };
const patchesOf = (app) => parsePatches((app.patches || []).map((p) => p.text));
const getterOf = (app, fetchFn, pinned = true, pace = null) => {
  const get = npmGetter(fetchFn, { hash: phoneHash, pace });
  return pinned ? lockedGetter(get, app.packageLock?.npm) : get;
};
const withLock = (app, part) => ({ packageLock: { ...(app.packageLock || {}), ...part }, packagesAt: Date.now() });

/** The app's code files, as { name, lang, code }. */
export const codeOf = (app) => listAppFiles(app).filter((f) => f.kind !== "manifest").map((f) => ({ name: f.module || f.name, module: f.module, lang: f.lang, code: f.code }));

/** Only the files that run: what they import is what the app needs. */
const SKIP_IMPORT = /^(@expo\/material-symbols$|@types\/|@expo\/metro|react-dom$|react-native-web$|typescript$)/;
const WIND = /^(nativewind|uniwind|react-native-css|react-native-css-interop|tailwindcss)$/; // windKit.js
const importsInUse = (app) => {
  const all = importsOf(codeInUse(app));
  Object.keys(all).forEach((n) => (SKIP_IMPORT.test(n) || (app.paths?.wind && WIND.test(n))) && delete all[n]);
  return all;
};
const codeInUse = (app) => (app.paths ? reachable(app, codeOf(app), importsIn) : codeOf(app));

/** The language the app's main screen is written in. */
export function appLang(app) {
  const f = listAppFiles(app).find((x) => x.kind === "block" && x.key === "code" && APP_LANGS.includes(x.lang));
  return f?.lang || "jsx";
}

/** Python packages the code imports: [name], without Python's own and the app's. */
export function pyImportsOf(files) {
  const own = new Set(["ui", "api", ...files.map((f) => f.name)]);
  const out = new Set();
  for (const f of files.filter((x) => x.lang === "python")) {
    for (const m of String(f.code || "").matchAll(/^[ \t]*(?:from[ \t]+([A-Za-z_]\w*)[\w.]*[ \t]+import\b|import[ \t]+([^\n#]+))/gm)) {
      const names = m[1] ? [m[1]] : m[2].split(",").map((x) => x.trim().split(/[\s.]/)[0]);
      for (const n of names) if (/^[A-Za-z_]\w*$/.test(n) && !own.has(n) && pyPackageFor(n)) out.add(pyPackageFor(n));
    }
  }
  return [...out];
}

const usesFullPython = (app) => app.pyFull === true || Object.keys(app.pyPackages || {}).length > 0;

/**
 * What the app still needs before it can run: [{ kind: "lang" | "py" | "npm", id/name, label, mb? }].
 * An app that was shared has a list and no files; so does one restored from a backup.
 * used: only the npm packages its code imports (a package.json may list others).
 * pace: reads the code in pieces (jobs/pace.js).
 */
export async function neededBy(app, lang = appLang(app), { used = false, pace = null } = {}) {
  const out = [];
  if (pace) await spread(readImportsSteps(codeOf(app)), pace);
  if (lang === "ruby" && !(await langPackReady("ruby"))) out.push({ kind: "lang", id: "ruby", label: LANG_PACKS.ruby.label, mb: LANG_PACKS.ruby.mb });
  if (lang === "python" && usesFullPython(app)) {
    if (!(await langPackReady("python"))) out.push({ kind: "lang", id: "python", label: LANG_PACKS.python.label, mb: LANG_PACKS.python.mb });
    const lock = app.packageLock?.py || {};
    for (const [name, p] of Object.entries(lock)) if (!(await hasWheel(p.sha256))) out.push({ kind: "py", name, label: `${name} ${p.version}`, mb: p.size ? p.size / 1048576 : null });
    for (const name of Object.keys(app.pyPackages || {})) if (!lock[pyName(name)]) out.push({ kind: "py", name: pyName(name), label: name });
  }
  const names = Object.keys(app.packages || {});
  const imports = names.length && used ? importsInUse(app) : null;
  if (names.length) for (const name of missingFrom(app.packages, await loadAppPackages(app.id), nativeOf())) if (!app.nativePackages?.[name] && (!imports || imports[name])) out.push({ kind: "npm", name, label: name, version: app.packages[name] });
  // What the code imports and no list has: the same button brings it.
  for (const o of unlisted(app)) out.push(o);
  return out;
}

/** Packages that the app uses and that have no exact version in its list: names. */
export function notExact(app) {
  const lock = app.packageLock || {};
  const have = new Set(Object.keys(lock.npm || {}).map((k) => k.replace(/(.)@[\w.+-]+$/, "$1")));
  const wanted = Object.keys(app.packages || {});
  const imports = app.paths && wanted.length ? importsInUse(app) : null;
  const npm = wanted.filter((n) => !have.has(n) && !app.nativePackages?.[n] && (!imports || imports[n]) && !nativeOf()[n]);
  const py = Object.keys(app.pyPackages || {}).map(pyName).filter((n) => !lock.py?.[n]);
  return [...npm, ...py, ...unlisted(app).map((o) => o.name || o.id)];
}

/** Downloads one file of a Python package and checks it. */
async function getWheel(name, p, fetchFn, pace) {
  if (await hasWheel(p.sha256)) return;
  const res = await fetchFn(p.url);
  if (!res.ok) throw new PyPackageError(`${name}: ${t("ההורדה נכשלה ({0})", res.status)}`);
  const bytes = await bytesOf(res);
  if (!(await checkHash(bytes, `sha256-${hexToBase64(p.sha256)}`, phoneHash, pace))) throw new PyPackageError(t("{0} ירדה פגומה או שונתה בדרך (החתימה לא מתאימה), אז היא לא הותקנה", `${name} ${p.version}`));
  await saveWheel(p.sha256, bytes, pace);
}
async function getWheels(all, fetchFn, onStep, pace) {
  const list = Object.entries(all);
  const count = list.length;
  let done = 0;
  // Four at a time: some packages need a dozen small ones.
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let next = list.shift(); next; next = list.shift()) {
      await pace?.();
      onStep?.(next[0], done, count);
      await getWheel(next[0], next[1], fetchFn, pace);
      onStep?.(next[0], ++done, count);
    }
  }));
}

/** Adds (or changes the version of) a Python package. Returns { patch, name, version }. */
export async function addPython(app, spec, { fetchFn = web, onStep, pace = null } = {}) {
  const want = parsePySpec(spec);
  onStep?.(LANG_PACKS.python.label);
  await installLangPack("python", { fetchFn, pace });
  onStep?.(want.name);
  const wanted = { ...(app.pyPackages || {}), [want.name]: want.range || "latest" };
  const have = { ...(app.packageLock?.py || {}) };
  delete have[want.name]; // the newest that fits, not the one it had
  const lock = JSON.parse((await loadLangPack("python"))["pyodide-lock.json"]);
  const all = await resolvePy(wanted, pypiReader(fetchFn), { have, lock });
  await getWheels(all, fetchFn, onStep, pace);
  const version = all[want.name].version;
  return { name: want.name, version, patch: { pyPackages: { ...wanted, [want.name]: want.range || `>=${version}` }, pyFull: true, ...withLock(app, { py: all }) } };
}
export function removePython(app, name) {
  const pyPackages = { ...(app.pyPackages || {}) };
  delete pyPackages[name];
  return { pyPackages, ...withLock(app, { py: prunePy(app.packageLock?.py || {}, Object.keys(pyPackages)) }) };
}

/** Adds (or changes the version of) an npm package. Returns { patch, name, version } or { needsBuild } / { native }. */
export async function addNpm(app, spec, { fetchFn = web, onStep, pace = null, packs = disk } = {}) {
  const { name, range, sub } = parseSpec(spec);
  onStep?.(name);
  const have = await packs.load(app.id);
  const native = nativeOf();
  const asked = importsInUse(app)[name] || [];
  let r;
  try {
    r = await installPackage(`${name}@${range}`, have, getterOf(app, fetchFn, false, pace), null, { patches: patchesOf(app), native, pace, objc: objcHere(), paths: [...new Set([...asked, ...(sub ? [sub] : [])])] });
  } catch (e) {
    if (!(e instanceof NeedsBuildError)) throw e;
    const pkg = e.pkg || name;
    return { name, needsBuild: pkg, patch: { nativePackages: { ...(app.nativePackages || {}), [pkg]: pkg === name ? range : e.range || "latest" } } };
  }
  if (r.native) return { name, native: r.native, patch: { nativePackages: { ...(app.nativePackages || {}), [name]: range } } };
  await packs.save(app.id, r.packages);
  const version = r.packages[r.name].version;
  return { name, version, patch: { packages: { ...(app.packages || {}), [name]: range === "latest" ? `^${version}` : range }, ...withLock(app, { npm: lockOf(r.packages) }) } };
}
export async function removeNpm(app, name) {
  const next = removePackage(await loadAppPackages(app.id), name);
  await saveAppPackages(app.id, next);
  const packages = { ...(app.packages || {}) };
  delete packages[name];
  return { packages, ...withLock(app, { npm: lockOf(next) }) };
}

/** Installs all that neededBy() lists, in the versions the app was made with. Returns { patch, failed: [text] }. */
export async function installNeeded(app, { lang = appLang(app), fetchFn = web, onStep, pace = null, packs = disk } = {}) {
  let patch = {};
  const failed = [];
  if (pace) await spread(readImportsSteps(codeOf(app)), pace);
  if (lang === "ruby") {
    onStep?.(LANG_PACKS.ruby.label);
    await installLangPack("ruby", { fetchFn, pace });
  }
  if (lang === "python" && usesFullPython(app)) {
    onStep?.(LANG_PACKS.python.label);
    await installLangPack("python", { fetchFn, pace });
    const lock = app.packageLock?.py || {};
    await getWheels(lock, fetchFn, onStep, pace);
    for (const [name, range] of Object.entries(app.pyPackages || {})) {
      if (lock[pyName(name)]) continue;
      try {
        const r = await addPython({ ...app, ...patch }, range && range !== "latest" ? `${name}${/^[<>=!~]/.test(range) ? range : `==${range}`}` : name, { fetchFn, onStep, pace });
        patch = { ...patch, ...r.patch };
      } catch (e) {
        if (stopsAll(e)) throw e;
        failed.push(`${name}: ${e?.message || e}`);
      }
    }
  }
  if (Object.keys(app.packages || {}).length) {
    const paths = importsInUse(app);
    // A project's package.json lists its tools and its server too.
    const wanted = app.paths ? Object.fromEntries(Object.entries(app.packages).filter(([n]) => paths[n])) : app.packages;
    const r = await installManifest(wanted, await packs.load(app.id), getterOf(app, fetchFn, true, pace), { pace, onStep, patches: patchesOf(app), native: nativeOf(), objc: objcHere(), paths });
    await packs.save(app.id, r.packages);
    failed.push(...r.failed.map((f) => `${f.name}: ${f.error}`));
    patch = { ...patch, ...withLock({ ...app, ...patch }, { npm: { ...(app.packageLock?.npm || {}), ...lockOf(r.packages) } }) };
    if (Object.keys(r.needsBuild).length) patch.nativePackages = { ...(app.nativePackages || {}), ...r.needsBuild };
  }
  for (const o of unlisted({ ...app, ...patch })) {
    onStep?.(o.label);
    try {
      const r = await installOffer({ ...app, ...patch }, o, { fetchFn, onStep, pace, packs });
      patch = { ...patch, ...r.patch };
    } catch (e) {
      if (stopsAll(e)) throw e;
      failed.push(`${o.label}: ${e?.message || e}`);
    }
  }
  return { patch: { ...patch, packagesAt: Date.now() }, failed };
}

/**
 * What an error of the app says is missing ("dayjs/plugin/utc", "python:yaml",
 * "ruby:") as { kind, name, label, mb }, or null when nothing can bring it.
 */
export function offerFor(missing) {
  const s = String(missing || "");
  if (s === "ruby:") return { kind: "lang", name: "ruby", label: LANG_PACKS.ruby.label, mb: LANG_PACKS.ruby.mb };
  if (s.startsWith("lua:")) return null;
  if (s.startsWith("python:")) {
    const module = s.slice(7);
    const name = pyPackageFor(module);
    return name ? { kind: "py", name, label: name } : { kind: "lang", name: "python", label: LANG_PACKS.python.label, mb: LANG_PACKS.python.mb };
  }
  try {
    parseSpec(s);
    return { kind: "npm", name: packageNameOf(s), spec: s, label: packageNameOf(s) };
  } catch (e) {
    return null;
  }
}
/** Installs what offerFor() offered. Returns the change for the app, with a message when it needs a build. */
export async function installOffer(app, offer, o = {}) {
  if (offer.kind === "lang") {
    o.onStep?.(offer.label);
    await installLangPack(offer.name, { fetchFn: o.fetchFn || web, pace: o.pace || null });
    return { patch: { ...(offer.name === "python" ? { pyFull: true } : {}), packagesAt: Date.now() } };
  }
  return offer.kind === "py" ? addPython(app, offer.name, o) : addNpm(app, offer.spec, o);
}

/** What the code imports and the app doesn't list: [{ kind, name, label, spec }]. */
export function unlisted(app) {
  const files = codeInUse(app);
  // "components/x" of a project is its own folder, not a package.
  const own = new Set(Object.values(app.paths?.files || {}).map((p) => p.split("/")[0].replace(/\.[a-z]+$/i, "")));
  (app.paths?.aliases || []).forEach(([k]) => k && own.add(k.split("/")[0]));
  if (app.paths?.router) own.add("expo-router");
  const npm = Object.keys(importsInUse(app)).filter((n) => !own.has(n.split("/")[0])).filter((n) => !app.packages?.[n] && !app.nativePackages?.[n] && !nativeOf()[n]);
  const py = appLang(app) === "python" ? pyImportsOf(files).filter((n) => !app.packageLock?.py?.[n]) : [];
  return [...npm.map((name) => ({ kind: "npm", name, spec: name, label: name })), ...py.map((name) => ({ kind: "py", name, label: name }))];
}

/** { "npm:name" | "py:name": newer version }. */
export async function updatesOf(app, { fetchFn = web } = {}) {
  const out = {};
  const npm = await updatesFor(fetchFn, await loadAppPackages(app.id));
  Object.entries(npm).forEach(([n, v]) => (out[`npm:${n}`] = v));
  const reader = pypiReader(fetchFn);
  await Promise.all(Object.keys(app.pyPackages || {}).map(async (n) => {
    const now = app.packageLock?.py?.[n];
    if (!now || now.lock) return;
    const top = (await reader.index(n).catch(() => [])).find((x) => parsePyVersion(x.version).pre === null);
    if (top && comparePy(parsePyVersion(top.version), parsePyVersion(now.version)) > 0) out[`py:${n}`] = top.version;
  }));
  return out;
}

/** Versions to choose from, newest first. */
export async function versionsOf(kind, name, { fetchFn = web } = {}) {
  if (kind === "npm") return (await npmGetter(fetchFn).versions(name)).slice(0, 40);
  return (await pypiReader(fetchFn).index(name)).map((x) => x.version).slice(0, 40);
}

/** What the sandbox needs to start an app in this language, or null. */
export async function extrasFor(app, lang) {
  if (lang === "ruby") {
    const files = await loadLangPack("ruby");
    return files ? { ruby: { files } } : null;
  }
  if (lang !== "python" || !usesFullPython(app)) return null;
  const files = await loadLangPack("python");
  if (!files) return null;
  const mine = app.packageLock?.py || {};
  const wheels = await Promise.all(Object.entries(mine).map(async ([name, p]) => ({ name, file: p.file, lock: !!p.lock, base64: await loadWheel(p.sha256) })));
  const lock = JSON.parse(files["pyodide-lock.json"]);
  delete files["pyodide-lock.json"];
  lock.packages = Object.fromEntries(Object.entries(lock.packages).filter(([n]) => mine[pyName(n)]?.lock));
  return { python: { files, lock, wheels: wheels.filter((w) => w.base64) } };
}

/** npm and pip of the code workspace's terminal (shell.js), on the app as it is now. */
export function packageTools(getApp, save) {
  const did = (r) => {
    save(r.patch);
    if (r.needsBuild) return t("ל-{0} יש קוד Swift/Kotlin, אז היא נוספה לרשימה של הבנייה הבאה.", r.needsBuild);
    return r.native ? t("{0} כבר בגרסה הזו של בית ({1})", r.name, r.native) : `+ ${r.name}@${r.version}`;
  };
  return {
    npm: {
      install: async (spec) => did(await addNpm(getApp(), spec)),
      uninstall: async (name) => {
        save(await removeNpm(getApp(), name));
        return `- ${name}`;
      },
      list: async () => Object.entries(await loadAppPackages(getApp().id)).map(([name, p]) => ({ name, version: p.version, user: !!p.user })),
    },
    pip: {
      install: async (spec) => did(await addPython(getApp(), spec)),
      uninstall: async (name) => {
        save(removePython(getApp(), pyName(name)));
        return `- ${name}`;
      },
      list: async () => Object.entries(getApp().packageLock?.py || {}).map(([name, p]) => ({ name, version: p.version, user: !!p.user })),
    },
  };
}
