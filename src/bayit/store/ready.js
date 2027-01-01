/**
 * What an app needs on another phone, made ready before it goes up, so that
 * whoever adds it has nothing left to do:
 *   - its packages in exact versions. The store keeps the list (version and
 *     hash of each) and not their files: npm and PyPI never change a version
 *     that is out, and a file with another hash is refused when it is added.
 *   - pictures and sounds that are files in the app's own folder on this
 *     phone: they go inside the app.
 */
import * as FileSystem from "expo-file-system/legacy";
import { appFolderOf, deleteMiniAppFolder, MAX_MEDIA, mediaTypeOf } from "../engine/miniAppFiles.js";
import { forgetAppPackages } from "../engine/appPackages.js";
import { installNeeded, notExact } from "../engine/appInstall.js";
import { SPLASH_FILE } from "../engine/appSplash.js";
import { jobFetch } from "../jobs/download.js";
import { screenPace } from "../jobs/pace.js";

/** Installs without holding the screen, and leaves no downloaded files behind. */
async function install(app) {
  const fetchFn = jobFetch({ pace: screenPace });
  try {
    return await installNeeded(app, { fetchFn, pace: screenPace });
  } finally {
    fetchFn.drop();
  }
}

/**
 * The app with every package it uses in an exact version: { app, failed, native }.
 * failed: packages that aren't there; native: ones that wait for a build of בית.
 * With nothing to find out, nothing is downloaded.
 */
export async function withExactPackages(app, bring = install) {
  let next = app;
  let failed = [];
  if (notExact(app).length) {
    const r = await bring(app);
    next = { ...app, ...r.patch };
    failed = r.failed;
  }
  return { app: next, failed, native: Object.keys(next.nativePackages || {}) };
}

/** An app that came from a file and isn't kept in בית: what was downloaded for it goes. */
export async function dropDownloads(app) {
  forgetAppPackages(app.id);
  await deleteMiniAppFolder(app.id).catch(() => {});
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** The file a saved address means, when it is in this app's own folder: "images/x.jpg" or null. */
export function ownFileOf(id, address) {
  const m = /^file:\/\/.*\/apps\/([\w-]+)\/((?:images\/)?[\w.-]+)$/.exec(String(address));
  return m && m[1] === id && mediaTypeOf(m[2]) && !m[2].includes("..") ? m[2] : null;
}

/** The app with the pictures and sounds of its own folder inside it. */
export async function withOwnFiles(app, { folder = appFolderOf(app.id), fs = FileSystem } = {}) {
  if (!folder) return app;
  const read = async (name) => {
    try {
      const info = await fs.getInfoAsync(folder + name);
      if (!info.exists || info.isDirectory || !(info.size <= MAX_MEDIA)) return null;
      return `data:${mediaTypeOf(name)};base64,${await fs.readAsStringAsync(folder + name, { encoding: "base64" })}`;
    } catch {
      return null;
    }
  };
  const walk = async (v) => {
    if (typeof v === "string") {
      const name = ownFileOf(app.id, v);
      return (name && (await read(name))) || v;
    }
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (isObject(v)) return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await walk(x)])));
    return v;
  };
  const next = { ...app };
  for (const part of ["layout", "widget", "theme", "behavior"]) if (app[part]) next[part] = await walk(app[part]);
  // Its opening picture is a name of a file in the folder, and splash.png counts without being named.
  const image = app.splash?.image || SPLASH_FILE;
  if (!image.startsWith("data:") && /^[\w.-]+$/.test(image)) {
    const inside = await read(image);
    if (inside) next.splash = { ...(app.splash || {}), image: inside };
  }
  return next;
}
