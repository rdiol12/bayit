/**
 * One QR code that brings a whole app: its screens, code and packages.
 *
 * The code is a link, salarypro://add?..., so בית's own scanner reads it and
 * the phone's camera can open בית with it. There are two kinds:
 *   d=<the app, zipped>            a small app is inside the code. No network.
 *   at=<addresses>:<port> &s=<name> &k=<key> &h=<hash>
 *                                  a bigger app stays on the phone that shows
 *                                  the code, and comes straight from it
 *                                  (nearby.js, modules/bayit-near).
 * The second kind holds a new key each time. The app travels locked with that
 * key, and the hash says exactly what has to arrive, so whoever has not seen
 * the code can't read the app or put another one in its place.
 *
 * What is shared is the app's design and code, never what it saved, its
 * sign-ins or its permissions (buildMiniAppFile).
 * Everything in this file is pure.
 */
import { deflateSync, Inflate, strToU8, strFromU8 } from "fflate";
import { buildMiniAppFile, parseMiniAppFile, MiniAppFileError } from "./miniApps.js";
import { MAX_PACKAGE_BYTES, PARTS_FROM_NPM, PROVIDED } from "./packages.js";
import { toBase64, fromBase64, QR_MAX_CHARS } from "./qr.js";
import { finish } from "../jobs/pace.js";

export const ADD_LINK = "salarypro://add?";
/** A code up to here is easy to scan off a phone's screen. */
export const EASY_CODE_CHARS = 1200;
/** The biggest app that is sent, zipped (modules/bayit-near checks it too) and open. */
export const MAX_SENT_BYTES = 16 * 1024 * 1024;
export const MAX_OPEN_BYTES = 40 * 1024 * 1024;
const STEP = 8 * 1024;
const MAX_HOSTS = 4;

export const toUrl64 = (bytes) => toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromUrl64 = (text) => fromBase64(String(text).replace(/-/g, "+").replace(/_/g, "/"));

// ---- the app -----------------------------------------------------------------

/** The app zipped, with the npm packages it has installed (appPackages.js). */
export function packApp(app, installed = null) {
  const file = buildMiniAppFile(app);
  const whole = installed && Object.keys(installed).length ? { ...file, installed } : file;
  return deflateSync(strToU8(JSON.stringify(whole)), { level: 9 });
}

/** Unzips, and stops at the limit: a few bytes can hide a file that fills the phone. */
function* unzipText(bytes) {
  const parts = [];
  let size = 0;
  const inflate = new Inflate((chunk) => {
    size += chunk.length;
    if (size > MAX_OPEN_BYTES) throw new MiniAppFileError("האפליקציה גדולה מדי");
    parts.push(chunk);
  });
  for (let at = 0; at < bytes.length; at += STEP) {
    inflate.push(bytes.subarray(at, at + STEP), at + STEP >= bytes.length);
    yield;
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return strFromU8(all);
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
// "name", or "name@1.2.3" for a second version of it.
const PKG_NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@[\w.+-]+)?$/;
/** { a: text } with only texts (and false, where it is allowed). */
const texts = (o, no = false) => Object.fromEntries(Object.entries(isObject(o) ? o : {}).filter(([k, v]) => k !== "__proto__" && (typeof v === "string" || (no && v === false))));
const kept = (key, o) => (Object.keys(o).length ? { [key]: o } : {});

/** Installed packages from another phone, only in the shape packages.js makes. */
export function cleanInstalled(installed) {
  const out = {};
  if (!isObject(installed)) return out;
  let size = 0;
  for (const [name, p] of Object.entries(installed)) {
    if (!PKG_NAME.test(name) || name.length > 280 || (PROVIDED.includes(name) && !PARTS_FROM_NPM.includes(name))) continue;
    if (!isObject(p) || !isObject(p.files)) continue;
    const files = {};
    for (const [path, code] of Object.entries(p.files)) {
      if (typeof code !== "string" || path === "__proto__") continue;
      files[path] = code;
      size += code.length;
    }
    out[name] = {
      version: String(p.version || "0.0.0").slice(0, 60),
      main: typeof p.main === "string" ? p.main : null,
      files,
      deps: (Array.isArray(p.deps) ? p.deps : []).filter((d) => typeof d === "string"),
      user: p.user === true,
      // Which file each import opens (packages.js), and the signature it was installed with.
      ...(isObject(p.entries) ? { entries: texts(p.entries) } : {}),
      ...kept("use", texts(p.use)),
      ...kept("links", Object.fromEntries(Object.entries(isObject(p.links) ? p.links : {}).filter(([k]) => k !== "__proto__").map(([k, v]) => [k, texts(v, true)]))),
      ...(/^sha512-[A-Za-z0-9+/=]{80,100}$/.test(p.integrity) ? { integrity: p.integrity } : {}),
    };
  }
  if (size > MAX_PACKAGE_BYTES) throw new MiniAppFileError("האפליקציה גדולה מדי");
  return out;
}

/**
 * { app, installed } from what packApp made. The app gets a new id and no
 * permissions, like one from a file. Throws MiniAppFileError.
 */
export const openPacked = (bytes, isKnownType, now) => finish(openPackedSteps(bytes, isKnownType, now));
export function* openPackedSteps(bytes, isKnownType, now = Date.now()) {
  let text;
  try {
    text = yield* unzipText(bytes);
  } catch (e) {
    throw e instanceof MiniAppFileError ? e : new MiniAppFileError("הקובץ לא נקרא");
  }
  yield;
  return openAppText(text, isKnownType, now);
}

/** The same from the app file's text (codes shown one after another, qr.js). */
export function openAppText(text, isKnownType, now = Date.now()) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new MiniAppFileError("הקובץ לא נקרא");
  }
  const { app } = parseMiniAppFile(file, isKnownType, now);
  return { app, installed: cleanInstalled(file.installed) };
}

// ---- the link ----------------------------------------------------------------

/** Only addresses inside a home, office or hotspot network: a code never sends a phone out to the internet. */
export function isLocalAddress(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(host));
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
}

/** The link with the app itself in it. */
export const insideLink = (packed) => `${ADD_LINK}v=1&d=${toUrl64(packed)}`;

/** The link to an app that waits on this phone: what nearby.js offerApp gave. Null when no phone could get here. */
export function nearLink({ hosts = [], port, service = "", key, hash }) {
  const at = hosts.filter(isLocalAddress).slice(0, MAX_HOSTS);
  if (!at.length && !service) return null;
  return `${ADD_LINK}v=1${at.length ? `&at=${at.join(",")}:${port}` : ""}${service ? `&s=${service}` : ""}&k=${key}&h=${hash}`;
}

export const isAddLink = (text) => typeof text === "string" && text.toLowerCase().startsWith(ADD_LINK);

/**
 * What a scanned code or an opened link holds:
 *   { packed }   the app, zipped
 *   { near: { hosts, port, service, key, hash } }
 *   { newer: true }   made by a later version of בית
 *   { bad: true }     cut or changed
 * or null when it isn't one of these links.
 */
export function readAddLink(text) {
  if (!isAddLink(text)) return null;
  const q = {};
  for (const pair of text.slice(ADD_LINK.length).split("&")) {
    const i = pair.indexOf("=");
    if (i > 0) q[pair.slice(0, i)] = pair.slice(i + 1);
  }
  if (q.v !== "1") return /^\d+$/.test(q.v || "") ? { newer: true } : { bad: true };
  if (q.d) return /^[\w-]+$/.test(q.d) && text.length <= QR_MAX_CHARS ? { packed: fromUrl64(q.d) } : { bad: true };
  const secret = /^[\w-]{43}$/;
  if (!secret.test(q.k || "") || !secret.test(q.h || "")) return { bad: true };
  if (q.s && !/^[a-z0-9]{4,16}$/.test(q.s)) return { bad: true };
  let hosts = [];
  let port = 0;
  if (q.at) {
    const m = /^([\d.,]+):(\d{1,5})$/.exec(q.at);
    if (!m) return { bad: true };
    hosts = m[1].split(",");
    port = Number(m[2]);
    if (!hosts.length || hosts.length > MAX_HOSTS || !hosts.every(isLocalAddress) || port < 1024 || port > 65535) return { bad: true };
  }
  if (!hosts.length && !q.s) return { bad: true };
  return { near: { hosts, port, service: q.s || "", key: q.k, hash: q.h } };
}

/**
 * How to show an app: "inside" (one code that holds it), "near" (one code
 * that leads to it) or "parts" (codes one after another, for a phone that
 * can't be reached). canSend: this build can send to a phone nearby.
 */
export function howToShow(packed, canSend) {
  const link = insideLink(packed);
  if (link.length <= EASY_CODE_CHARS) return { kind: "inside", link };
  if (canSend && packed.length <= MAX_SENT_BYTES) return { kind: "near" };
  if (link.length <= QR_MAX_CHARS) return { kind: "inside", link };
  return { kind: "parts" };
}
