/**
 * Apps as files on the phone, each in its own folder inside בית's
 * folder (see the layout in miniApps.js):
 *   <documents>/apps/<id>/app.json
 *   <documents>/apps/<id>/modules/<name>.<ext>
 * (Older versions kept them in <documents>/miniapps/: moved on first use.)
 * Saving writes each app's folder; loading reads every folder, so files
 * copied in from outside (the Files app on iPhone) are picked up too.
 * Opening a shared file (.salaryapp.json) goes through the document picker.
 * Web has no files: these do nothing there.
 */
import { fromBase64Steps, toBase64Steps } from "./hash.js";
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { strFromU8 } from "fflate";
import { finish, screenPace, spread } from "../jobs/pace.js";
import { unzipSteps } from "../jobs/unzip.js";
import { appFileOf, moduleFileName, langFromFileName, cleanModuleName, buildMiniAppFile, miniAppFileName } from "./miniApps.js";
import { t } from "../../shared/i18n";

const native = Platform.OS === "ios" || Platform.OS === "android";
export const MINI_APPS_DIR = native ? `${FileSystem.documentDirectory}apps/` : null;
const OLD_APPS_DIR = native ? `${FileSystem.documentDirectory}miniapps/` : null;

let movingOld = null;
/** Moves the apps from the old "miniapps" folder once; await before touching app files. */
export function appsDirReady() {
  if (!native) return Promise.resolve();
  movingOld =
    movingOld ||
    (async () => {
      try {
        if (!(await FileSystem.getInfoAsync(OLD_APPS_DIR)).exists) return;
        if (!(await FileSystem.getInfoAsync(MINI_APPS_DIR)).exists) {
          await FileSystem.moveAsync({ from: OLD_APPS_DIR, to: MINI_APPS_DIR });
          return;
        }
        // Both exist: move over each app folder the new one doesn't have.
        for (const id of await FileSystem.readDirectoryAsync(OLD_APPS_DIR)) {
          const to = `${MINI_APPS_DIR}${id}`;
          if (!(await FileSystem.getInfoAsync(to)).exists) await FileSystem.moveAsync({ from: `${OLD_APPS_DIR}${id}`, to });
        }
        await FileSystem.deleteAsync(OLD_APPS_DIR, { idempotent: true });
      } catch (e) {
        console.warn("[apps] could not move the old folder", e?.message || e);
      }
    })();
  return movingOld;
}

const ensureDir = async (dir) => {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
};

const lastWritten = new Map(); // id -> JSON written, so unchanged apps aren't rewritten
const lastSeen = new Map(); // id -> the app object that was written: the same one needs no comparing

// Folders of apps that are on their way in (jobs/appJobs.js): their files come a moment before the app itself.
const held = new Map();
/** Keeps this folder from being tidied away. Returns the function that lets go. */
export function holdAppFolder(id) {
  held.set(id, (held.get(id) || 0) + 1);
  return () => {
    const n = held.get(id) - 1;
    if (n > 0) held.set(id, n);
    else held.delete(id);
  };
}

async function writeOneApp(app) {
  const dir = `${MINI_APPS_DIR}${app.id}/`;
  await ensureDir(`${dir}modules/`);
  await FileSystem.writeAsStringAsync(`${dir}app.json`, JSON.stringify(appFileOf(app), null, 2));
  const keep = new Set();
  for (const m of app.modules || []) {
    const name = moduleFileName(m);
    keep.add(name);
    await FileSystem.writeAsStringAsync(`${dir}modules/${name}`, m.code || "");
  }
  for (const f of await FileSystem.readDirectoryAsync(`${dir}modules/`)) {
    if (!keep.has(f) && langFromFileName(f)) await FileSystem.deleteAsync(`${dir}modules/${f}`, { idempotent: true });
  }
}

async function readModulesIn(dir) {
  const modules = [];
  let modulesMtime = 0;
  const modDir = await FileSystem.getInfoAsync(`${dir}modules/`);
  if (modDir.exists) {
    for (const f of await FileSystem.readDirectoryAsync(`${dir}modules/`)) {
      const lang = langFromFileName(f);
      if (!lang) continue;
      const fi = await FileSystem.getInfoAsync(`${dir}modules/${f}`);
      if (fi.isDirectory) continue;
      modulesMtime = Math.max(modulesMtime, fi.modificationTime || 0);
      modules.push({ name: cleanModuleName(f), lang, code: await FileSystem.readAsStringAsync(`${dir}modules/${f}`) });
    }
  }
  modules.sort((a, b) => a.name.localeCompare(b.name));
  return { modules, modulesMtime };
}

/** The folder of one app (a file:// path ending in /), or null on web. */
export const appFolderOf = (id) => (native ? `${MINI_APPS_DIR}${id}/` : null);

/**
 * Writes one app's folder now, as it is in the editor (not yet saved), so the
 * terminal sees the same files. The next save writes it again.
 */
export async function writeAppFolder(app) {
  if (!native) return;
  await appsDirReady();
  await writeOneApp(app);
  lastWritten.delete(app.id);
  lastSeen.delete(app.id);
}

/** The modules in one app's folder, as the terminal left them: [{ name, lang, code }]. */
export async function readAppModules(id) {
  if (!native) return null;
  try {
    return (await readModulesIn(appFolderOf(id))).modules;
  } catch {
    return null;
  }
}

/** Writes the apps that changed since the last write, and removes folders of deleted ones. */
export function writeMiniAppFiles(apps) {
  if (!native) return Promise.resolve();
  // One pass at a time; of the lists that came meanwhile only the last is written.
  nextApps = apps;
  writing =
    writing ||
    (async () => {
      while (nextApps) {
        const list = nextApps;
        nextApps = null;
        await writeApps(list);
      }
      writing = null;
    })();
  return writing;
}
let writing = null;
let nextApps = null;
async function writeApps(apps) {
  try {
    await appsDirReady();
    await ensureDir(MINI_APPS_DIR);
    const ids = new Set(apps.map((a) => a.id));
    for (const app of apps) {
      if (lastSeen.get(app.id) === app) continue;
      const json = JSON.stringify(app);
      if (lastWritten.get(app.id) !== json) {
        await writeOneApp(app);
        lastWritten.set(app.id, json);
      }
      lastSeen.set(app.id, app);
    }
    for (const f of await FileSystem.readDirectoryAsync(MINI_APPS_DIR)) {
      if (!ids.has(f) && !held.has(f) && /^m[0-9a-z]+$/.test(f)) {
        await FileSystem.deleteAsync(`${MINI_APPS_DIR}${f}`, { idempotent: true });
        lastWritten.delete(f);
        lastSeen.delete(f);
      }
    }
  } catch (e) {
    console.warn("[miniapps] could not save files", e?.message || e);
  }
}

/** Reads every mini app folder: [{ id, file, modules, mtime, modulesMtime }]. */
export async function readMiniAppFiles() {
  if (!native) return [];
  const out = [];
  try {
    await appsDirReady();
    await ensureDir(MINI_APPS_DIR);
    for (const id of await FileSystem.readDirectoryAsync(MINI_APPS_DIR)) {
      const dir = `${MINI_APPS_DIR}${id}/`;
      const info = await FileSystem.getInfoAsync(`${dir}app.json`);
      if (!info.exists) continue;
      let file;
      try {
        file = JSON.parse(await FileSystem.readAsStringAsync(`${dir}app.json`));
      } catch {
        continue;
      }
      const { modules, modulesMtime } = await readModulesIn(dir);
      out.push({ id, file, modules, mtime: info.modificationTime || 0, modulesMtime });
    }
  } catch (e) {
    console.warn("[miniapps] could not read files", e?.message || e);
  }
  return out;
}

/** Shares one mini app as a single file (design + modules, no data). */
export async function shareMiniAppFile(app) {
  const file = buildMiniAppFile(app);
  const name = miniAppFileName(app);
  const json = JSON.stringify(file, null, 2);
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  const path = `${FileSystem.cacheDirectory}${name}`;
  await FileSystem.writeAsStringAsync(path, json);
  if (!(await Sharing.isAvailableAsync())) throw new Error(t("אין אפשרות לשתף במכשיר הזה"));
  await Sharing.shareAsync(path, { mimeType: "application/json", UTI: "public.json", dialogTitle: t("שיתוף האפליקציה") });
  return true;
}

/** Lets the user pick files. Resolves with [{ name, text }], or [] if canceled. onPicked: before they are read. */
export async function pickTextFiles(onPicked) {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/json", "public.json", "text/plain", "application/zip", "*/*"],
    copyToCacheDirectory: true,
    multiple: true,
  });
  if (result.canceled) return [];
  onPicked?.();
  const assets = result.assets || [result];
  const out = [];
  for (const asset of assets) {
    out.push(await readOutsideFile(asset.uri, asset.name || "", asset.file));
  }
  return out;
}

// A project's own iPhone modules (modules/x/ios/*.swift, ios/*.m), which can run as they are (packages.js).
const IOS_FILE = /(^|\/)ios\/(?!(.*\/)?(Pods|build|\w*Tests)\/).*\.(swift|mm?|h|podspec)$/;
const TEXT_FILE = /\.(json|jsx|tsx|js|ts|py|lua|rb|html?|css|mjs|txt|md|patch|diff)$/i;
const MAX_FILE = 2 * 1024 * 1024;
// Small pictures and sounds, for web apps (index.html in the .zip).
const MEDIA = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf" };
// A project's public settings (EXPO_PUBLIC_...); the rest of the file, which may hold secrets, is not read.
const ENV_FILE = /(^|\/)\.env(\.(local|production|development))?$/;
const publicOnly = (text) => text.split(/\r?\n/).filter((l) => /^\s*(export\s+)?(EXPO|NEXT)_PUBLIC_\w+\s*=/.test(l)).join("\n");
export const MAX_MEDIA = 2 * 1024 * 1024;
const MAX_ALL = 24 * 1024 * 1024; // what one .zip may open to
const MAX_ZIP = 80 * 1024 * 1024;
// What an app may hold and Bayit doesn't take: named, so nobody finds out on another phone.
const OTHER_FILE = /\.(mp4|mov|m4v|webm|aac|flac|caf|aiff?|heic|avif|bmp|tiff?|pdf|sqlite|db|bin|wasm|glb|gltf|obj|riv|lottie|woff|eot|csv|xml)$/i;
const extOf = (name) => String(name).split(".").pop().toLowerCase();
/** "image/png" for a picture, a sound or a font that an app can hold, or undefined. */
export const mediaTypeOf = (name) => (Object.hasOwn(MEDIA, extOf(name)) ? MEDIA[extOf(name)] : undefined);

export const base64ToBytes = (b64) => {
  const bin = globalThis.atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
};

// Folders of a project that are its tools and what they made, not its app.
const ASIDE = /(^|\/)(__MACOSX|\.|(node_modules|Pods|build|dist|coverage|android)\/)/;

/**
 * The text files inside a .zip: [{ name: path, text }], and pictures, sounds and fonts as { name, dataUri } (folders and Mac extras skipped).
 * left gets the names of files of the app that were too big or of a kind that isn't taken.
 */
export const textFilesInZip = (bytes, left = []) => finish(textFilesSteps(bytes, left));
function* textFilesSteps(bytes, left) {
  let all = 0;
  const entries = yield* unzipSteps(bytes, (f) => {
    const name = f.name;
    if (name.endsWith("/") || /(^|\/)(__MACOSX|node_modules\/)/.test(name)) return false;
    const text = ENV_FILE.test(name) || ((TEXT_FILE.test(name) || IOS_FILE.test(name)) && !/(^|\/)\./.test(name));
    const media = !text && mediaTypeOf(name) && !/(^|\/)\./.test(name);
    if ((text && f.originalSize <= MAX_FILE) || (media && f.originalSize <= MAX_MEDIA)) {
      // The sizes are the file's own word for it; nothing opens to more than it said.
      all += f.originalSize;
      if (all > MAX_ALL) throw new Error(t("הקובץ גדול מדי: בתוכו יותר מ-{0} MB", String(MAX_ALL / 1048576)));
      return true;
    }
    if ((text || media || OTHER_FILE.test(name)) && !ASIDE.test(name) && !ENV_FILE.test(name)) left.push(name);
    return false;
  });
  const out = [];
  for (const name of Object.keys(entries).sort()) {
    if (ENV_FILE.test(name)) out.push({ name, text: publicOnly(strFromU8(entries[name])) });
    else if (TEXT_FILE.test(name) || IOS_FILE.test(name)) out.push({ name, text: strFromU8(entries[name]) });
    else out.push({ name, dataUri: `data:${MEDIA[extOf(name)]};base64,${yield* toBase64Steps(entries[name])}` });
    yield;
  }
  return out;
}

/**
 * Reads a file from outside the app (the picker, or "Open with SalaryApp").
 * A .zip gives { name, zip: true, files: [{ name, text }] }; others { name, text }.
 */
export async function readOutsideFile(uri, name = "", webFile = null) {
  const fileName = name || decodeURIComponent(String(uri).split("?")[0].split("/").pop() || "");
  if (/\.zip$/i.test(fileName)) {
    let bytes;
    const size = webFile?.size ?? (native ? (await FileSystem.getInfoAsync(uri)).size : 0);
    if (size > MAX_ZIP) throw new Error(t("הקובץ גדול מדי. כדאי להוציא ממנו תיקיות כמו node_modules ו-build."));
    if (Platform.OS === "web") {
      const buf = webFile?.arrayBuffer ? await webFile.arrayBuffer() : await (await fetch(uri)).arrayBuffer();
      bytes = new Uint8Array(buf);
    } else {
      bytes = await spread(fromBase64Steps(await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })), screenPace);
    }
    const left = [];
    const files = await spread(textFilesSteps(bytes, left), screenPace);
    return { name: fileName, zip: true, files, ...(left.length ? { left } : {}) };
  }
  let text;
  if (Platform.OS === "web") text = webFile?.text ? await webFile.text() : await (await fetch(uri)).text();
  else text = await FileSystem.readAsStringAsync(uri);
  return { name: fileName, text };
}

/**
 * Picks package files for an app: .tgz (an npm package) as bytes, and
 * .patch / .diff (fixes for packages) as text. [{ name, bytes } | { name, text }].
 */
export async function pickPackageFiles() {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  if (result.canceled) return [];
  const out = [];
  for (const a of result.assets || [result]) {
    const name = a.name || decodeURIComponent(String(a.uri).split("?")[0].split("/").pop() || "");
    if (/\.(tgz|tar\.gz)$/i.test(name)) {
      let bytes;
      if (Platform.OS === "web") bytes = new Uint8Array(a.file?.arrayBuffer ? await a.file.arrayBuffer() : await (await fetch(a.uri)).arrayBuffer());
      else bytes = base64ToBytes(await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 }));
      out.push({ name, bytes });
    } else if (/\.(patch|diff)$/i.test(name)) {
      const text = Platform.OS === "web" ? (a.file?.text ? await a.file.text() : await (await fetch(a.uri)).text()) : await FileSystem.readAsStringAsync(a.uri);
      out.push({ name, text });
    } else out.push({ name, skipped: true });
  }
  return out;
}

/** Picks plugin files (.salaryplugin, or the .zip GitHub gives for one): [{ name, bytes }]. */
export async function pickPluginFiles() {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  if (result.canceled) return [];
  const out = [];
  for (const a of result.assets || [result]) {
    const name = a.name || "";
    let bytes;
    if (Platform.OS === "web") bytes = new Uint8Array(a.file?.arrayBuffer ? await a.file.arrayBuffer() : await (await fetch(a.uri)).arrayBuffer());
    else bytes = base64ToBytes(await FileSystem.readAsStringAsync(a.uri, { encoding: FileSystem.EncodingType.Base64 }));
    out.push({ name, bytes });
  }
  return out;
}

/** Deletes the app's whole folder: app.json, code, database and pictures. */
export async function deleteMiniAppFolder(id) {
  if (!native || typeof id !== "string" || !/^[\w-]+$/.test(id)) return;
  lastWritten.delete(id);
  lastSeen.delete(id);
  await appsDirReady();
  await FileSystem.deleteAsync(`${MINI_APPS_DIR}${id}`, { idempotent: true });
}

/** Copies a picked photo into the mini app's folder, so it stays. Returns its uri. */
export async function keepImage(appId, uri) {
  if (!native || !uri) return uri;
  const dir = `${MINI_APPS_DIR}${appId}/images/`;
  await ensureDir(dir);
  const ext = (uri.split("?")[0].split(".").pop() || "jpg").slice(0, 5);
  const to = `${dir}${Date.now().toString(36)}.${ext}`;
  await FileSystem.copyAsync({ from: uri, to });
  return to;
}
