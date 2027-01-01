/**
 * How a job downloads (ctx.fetch). Looks like fetch.
 *
 * Package files go straight to a file on the phone: the phone's own code does
 * it beside Bayit's thread, says how much came, and can be stopped in the
 * middle. They wait in the cache folder until the line of downloads is empty,
 * so a second try goes on with what already arrived. Everything that is run
 * is checked against its signature after this (packages.js, appInstall.js).
 *
 * The network's own faults come as Offline, and a stop as Cancelled (pace.js).
 */
import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { t } from "../../shared/i18n/index.js";
import { fromBase64Steps, rememberBase64 } from "../engine/hash.js";
import { Cancelled, Offline, spread } from "./pace.js";

const native = Platform.OS === "ios" || Platform.OS === "android";
const PACKAGE_FILE = /^https:\/\/[^?#]+\.(tgz|whl)$/;
const DIR = () => `${FileSystem.cacheDirectory}bayit-jobs/`;
const canKeep = () => native && typeof FileSystem.createDownloadResumable === "function" && !!FileSystem.cacheDirectory;

const offline = () => new Offline(t("אין חיבור לאינטרנט, או שהוא נקטע."));
/** An answer that says "not now": worth another try. */
const notNow = (status) => status === 408 || status === 429 || status >= 500;
const busy = (status) => new Offline(t("השרת לא זמין כרגע ({0}). אפשר לנסות שוב עוד מעט.", status), status);

const nameOf = (url) => {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}-${url.split("/").pop().replace(/[^\w.-]/g, "_").slice(-80)}`;
};
let parts = 0;

/** The file of this address on the phone, downloaded when it isn't there yet: { uri } or { status }. */
export async function toFile(url, { signal, onBytes, headers, keep = true } = {}) {
  const to = `${DIR()}${nameOf(url)}`;
  if (keep && (await FileSystem.getInfoAsync(to)).exists) return { uri: to, status: 200 };
  await FileSystem.makeDirectoryAsync(DIR(), { intermediates: true }).catch(() => {});
  const part = `${to}.${++parts}.part`;
  const job = FileSystem.createDownloadResumable(url, part, { headers, sessionType: FileSystem.FileSystemSessionType?.FOREGROUND ?? 1 }, (p) =>
    onBytes?.(p.totalBytesWritten, p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : null),
  );
  const stop = () => job.cancelAsync().catch(() => {});
  if (signal?.aborted) throw new Cancelled();
  signal?.addEventListener?.("abort", stop);
  let res = null;
  try {
    res = await job.downloadAsync();
  } catch {
    if (!signal?.aborted) res = { failed: true };
  } finally {
    signal?.removeEventListener?.("abort", stop);
  }
  if (signal?.aborted || !res || res.failed || res.status !== 200) {
    FileSystem.deleteAsync(part, { idempotent: true }).catch(() => {});
    if (signal?.aborted) throw new Cancelled();
    if (!res || res.failed) {
      // No room looks like a broken connection from here.
      if (await phoneIsFull()) throw new Error(noRoomText());
      throw offline();
    }
    if (notNow(res.status)) throw busy(res.status);
    return { status: res.status };
  }
  await FileSystem.moveAsync({ from: part, to });
  return { uri: to, status: 200 };
}

/** The bytes of a file on the phone, without holding the screen. */
export async function bytesOfFile(uri, pace = null) {
  const text = await FileSystem.readAsStringAsync(uri, { encoding: "base64" });
  return rememberBase64(await spread(fromBase64Steps(text), pace), text);
}

/** fetch for one job. fetch.drop() forgets its files: one that came broken must not be used again. */
export function jobFetch({ signal, pace, onBytes }) {
  const mine = [];
  const drop = () => Promise.all(mine.splice(0).map((uri) => FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {})));
  return Object.assign(async (url, options = {}) => {
    if (signal?.aborted) throw new Cancelled();
    if (canKeep() && PACKAGE_FILE.test(url) && !options.method) {
      const r = await toFile(url, { signal, onBytes });
      if (!r.uri) return { ok: false, status: r.status };
      mine.push(r.uri);
      return { ok: true, status: 200, bytes: () => bytesOfFile(r.uri, pace) };
    }
    let res;
    try {
      res = await fetch(url, { ...options, signal });
    } catch {
      throw signal?.aborted ? new Cancelled() : offline();
    }
    if (notNow(res.status)) throw busy(res.status);
    // The rest of an answer can be cut too.
    const read = (how) => async () => {
      try {
        return await res[how]();
      } catch (e) {
        if (signal?.aborted) throw new Cancelled();
        if (how === "json" && e instanceof SyntaxError) throw e;
        throw offline();
      }
    };
    return { ok: res.ok, status: res.status, url: res.url, headers: res.headers, json: read("json"), text: read("text"), arrayBuffer: read("arrayBuffer") };
  }, { drop });
}

/** Forgets what was downloaded: nothing is waiting for it. */
export const forgetFiles = () => (canKeep() ? FileSystem.deleteAsync(DIR(), { idempotent: true }).catch(() => {}) : undefined);

// ---- room on the phone ----
const LITTLE = 25 * 1024 * 1024;
export const noRoomText = () => t("אין מספיק מקום פנוי בטלפון. מפנים קצת מקום ומנסים שוב.");
export async function phoneIsFull() {
  try {
    return native && typeof FileSystem.getFreeDiskStorageAsync === "function" && (await FileSystem.getFreeDiskStorageAsync()) < LITTLE;
  } catch {
    return false;
  }
}
