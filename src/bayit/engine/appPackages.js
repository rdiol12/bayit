/**
 * Where each app's npm packages are kept (see packages.js for the shape):
 * documentDirectory/apps/<id>/packages.json, or localStorage on the web.
 * Deleting the app's folder deletes them too.
 */
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { MINI_APPS_DIR, appsDirReady } from "./miniAppFiles.js";
import { spread } from "../jobs/pace.js";

const native = Platform.OS === "ios" || Platform.OS === "android";
const WEB_KEY = "miniapp_pkgs_";
const cache = new Map();
const safeId = (id) => typeof id === "string" && /^[\w-]+$/.test(id);
const fileOf = (id) => `${MINI_APPS_DIR}${id}/packages.json`;

/** The app's packages: { name: { version, main, files, deps, user } } ({} when none). */
export async function loadAppPackages(id) {
  if (!safeId(id)) return {};
  if (cache.has(id)) return cache.get(id);
  let text = null;
  try {
    if (!native) text = globalThis.localStorage?.getItem(WEB_KEY + id) || null;
    else if ((await appsDirReady(), await FileSystem.getInfoAsync(fileOf(id))).exists) text = await FileSystem.readAsStringAsync(fileOf(id));
  } catch (e) {
    text = null;
  }
  let pkgs = {};
  try {
    pkgs = text ? JSON.parse(text) || {} : {};
  } catch (e) {}
  cache.set(id, pkgs);
  return pkgs;
}

/** JSON.stringify of packages, a few files at a time (jobs/pace.js). */
function* textSteps(pkgs) {
  const out = [];
  let size = 0;
  for (const [name, { files, ...rest }] of Object.entries(pkgs)) {
    const head = JSON.stringify(rest);
    out.push(`${out.length ? "," : "{"}${JSON.stringify(name)}:${head.slice(0, -1)}${head === "{}" ? "" : ","}"files":{`);
    let first = true;
    for (const [path, code] of Object.entries(files || {})) {
      const text = JSON.stringify(code);
      if (text === undefined) continue;
      out.push(`${first ? "" : ","}${JSON.stringify(path)}:${text}`);
      first = false;
      size += text.length;
      if (size > 64 * 1024) {
        size = 0;
        yield;
      }
    }
    out.push("}}");
  }
  return out.length ? `${out.join("")}}` : "{}";
}

export async function saveAppPackages(id, pkgs, pace = null) {
  if (!safeId(id)) return;
  const text = await spread(textSteps(pkgs || {}), pace);
  if (!native) {
    if (Object.keys(pkgs || {}).length) globalThis.localStorage?.setItem(WEB_KEY + id, text);
    else globalThis.localStorage?.removeItem(WEB_KEY + id);
    cache.set(id, pkgs || {});
    return;
  }
  await appsDirReady();
  await FileSystem.makeDirectoryAsync(`${MINI_APPS_DIR}${id}`, { intermediates: true }).catch(() => {});
  // (iPhone writes a file whole or not at all, also when there is no room.)
  await FileSystem.writeAsStringAsync(fileOf(id), text);
  cache.set(id, pkgs || {});
}

/**
 * An app's packages while they are being changed: load() and save() as above,
 * but nothing is kept until keep(), after all of it arrived.
 */
export function stagedPackages(id) {
  let now = null;
  return {
    load: async () => now || loadAppPackages(id),
    save: async (_, pkgs) => void (now = pkgs || {}),
    keep: async (pace = null) => {
      if (now) await saveAppPackages(id, now, pace);
    },
  };
}

/** Forgets them (the app was deleted). The folder itself goes with the app. */
export function forgetAppPackages(id) {
  cache.delete(id);
  if (!native) {
    try {
      globalThis.localStorage?.removeItem(WEB_KEY + id);
    } catch (e) {}
  }
}

/** Short list for the app's page: [{ name, version, user }]. */
export const packageList = (pkgs) =>
  Object.entries(pkgs || {})
    .map(([name, p]) => ({ name, version: p.version, user: !!p.user }))
    .sort((a, b) => (a.user === b.user ? a.name.localeCompare(b.name) : a.user ? -1 : 1));
