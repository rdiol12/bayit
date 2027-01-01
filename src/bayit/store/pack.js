/**
 * Between an app in Bayit and an app in the store. Pure.
 *
 * What goes up is the file Bayit makes for sharing an app: its screens and
 * code, never what it saved, its sign-ins or what it was allowed. On top of
 * that, addresses of pictures on this phone are taken out, and code that
 * looks like it holds a password or a key is pointed at before it is sent.
 */
import { buildMiniAppFile, parseMiniAppFile, planAppUpdate } from "../engine/miniApps.js";
import { listAppFiles } from "../engine/appFiles.js";
import { hashSteps } from "../own/core.js";
import { finish } from "../jobs/pace.js";

const LOCAL = /^(file|content|ph|assets-library|blob):/i;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** A copy without addresses that only this phone knows; `found` counts them. */
function withoutLocal(v, found) {
  if (typeof v === "string") {
    if (!LOCAL.test(v)) return v;
    found.n += 1;
    return "";
  }
  if (Array.isArray(v)) return v.map((x) => withoutLocal(x, found));
  if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withoutLocal(x, found)]));
  return v;
}

const codeOf = (app) => listAppFiles(app).filter((f) => f.kind !== "manifest");
const allCode = (app) => codeOf(app).map((f) => f.code).join("\n");

/** The names of a project's public .env values, which stay here unless its maker sends them too. */
export const envOf = (app) => Object.keys(app.paths?.env || {});

/** { file, pictures }: what is sent, and how many pictures of this phone were left out. env: also the .env values. */
export function packApp(app, { env = false } = {}) {
  const found = { n: 0 };
  const file = buildMiniAppFile(app);
  const src = { ...file.miniApp };
  const code = allCode(app);
  // An app that sets its widget or actions from its code may have put saved
  // values in them. It sets them again by itself on the other phone.
  if (/\bwidget\s*\.\s*set\b/.test(code)) delete src.widget;
  if (/\bactions\s*\.\s*set\b/.test(code)) delete src.actions;
  src.modules = (src.modules || []).map((m) => ({ name: m.name, lang: m.lang || "js", code: m.code || "" }));
  if (src.paths?.env && !env) src.paths = { ...src.paths, env: undefined };
  const { modules, paths, ...rest } = src;
  const miniApp = { ...withoutLocal(rest, found), ...(paths ? { paths } : {}), modules };
  return { file: { app: file.app, kind: file.kind, version: file.version, miniApp }, pictures: found.n };
}

const SECRETS = [
  /\b(ghp|gho|ghs|github_pat|glpat|xox[abpr]|sk|pk|rk)[-_][A-Za-z0-9_-]{16,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}/,
  /https?:\/\/[^\s/"'`:@]+:[^\s/"'`@]+@/,
  /(password|passwd|secret|api[-_]?key|access[-_]?token|auth[-_]?token|סיסמה)["'`]?\s*[:=]\s*["'`][^"'`\s$]{6,}["'`]/i,
];
// One file of the "pictures" part: letters by chance, and a lot of them.
const PICTURE = /^\s*"[^"]{1,300}": "data:/;
/** Lines that look like they hold a password or a key: [{ file, line }]. */
export function secretsIn(app) {
  const out = [];
  for (const f of codeOf(app)) {
    f.code.split("\n").forEach((text, i) => {
      if (out.length < 20 && !PICTURE.test(text) && SECRETS.some((re) => re.test(text))) out.push({ file: f.name, line: i + 1 });
    });
  }
  return out;
}

/** What code can reach, by the words in it. The order is the order shown. */
const REACH = [
  ["native", /\bobjc\b|\b(java|kotlin)\s*\.|\bswift\s*\.\s*(fn|auto|find)\b|\bapi\s*\.\s*(plugin|native)\b|<NativeView\b/],
  ["internet", /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bWebView\b|\buseVideoPlayer\b|\bnotifications\s*\.\s*watch\b|\b(openUrl|open_url)\b|\b(axios|socket\.io-client|firebase)\b/],
  ["salaryWrite", /\b(saveShift|deleteShift|setSettings?|startShift|endShift|setJob)\b/],
  ["salaryRead", /\buseData\b|\bapi\s*\.\s*(salary|data)\b|\bsalary\s*\.\s*(month|jobs)\b|\bdata\s*\.\s*(net|gross|hours|shifts|month|goal|live)\b/],
  ["location", /\bdevice\s*\.\s*location\b|\bMapView\b|\bexpo-location\b|\bgeolocation\b/],
  ["camera", /\b(takePhoto|take_photo|scanCode|scan_code|pickImage|pick_image)\b|\bexpo-(camera|image-picker)\b/],
  ["contacts", /\b(pickContact|pick_contact)\b|\bexpo-contacts\b/],
  ["calendar", /\b(addToCalendar|add_to_calendar)\b|\bexpo-calendar\b/],
  ["microphone", /\b(useAudioRecorder|AudioRecorder|(request|get)RecordingPermissionsAsync|getUserMedia)\b|\bAudio\s*\.\s*Recording\b/],
  ["clipboard", /\bclipboard\s*\.\s*get\b|\b(getStringAsync|get_string_async)\b/],
  ["files", /\bfiles\s*\.\s*pick\b|\bexpo-document-picker\b/],
  ["notifications", /\bnotifications\s*\.\s*(send|schedule)\b|\breminders\s*\.\s*add\b|\bnotify\s*\(|\bexpo-notifications\b/],
  ["apps", /\bapps\s*\.\s*(send|open|list)\b/],
];
const PIECE = 48 * 1024; // letters looked through at once
const OVERLAP = 400; // a call that is written over a few lines
export function* reachSteps(app) {
  const code = allCode(app);
  const found = new Set();
  for (let at = 0; at < code.length; at += PIECE) {
    const part = code.slice(Math.max(0, at - OVERLAP), at + PIECE);
    for (const [key, re] of REACH) if (!found.has(key) && re.test(part)) found.add(key);
    yield;
  }
  // A package that runs its own iPhone code reaches the phone as code with objc does.
  const own = Object.values(app.packageLock?.npm || {}).some((v) => v?.[2] === "objc") || !!app.paths?.native;
  return REACH.filter(([key]) => found.has(key) || (own && key === "native")).map(([key]) => key);
}
export const reachOf = (app) => finish(reachSteps(app));

/** A short print of an app's screens and code: tells whether the user changed it. */
export const printSteps = (app) => hashSteps(JSON.stringify([app.layout, (app.modules || []).map((m) => [m.name, m.lang, m.code])]));
export const printOf = (app) => finish(printSteps(app));
/** Did the user change the code of this app since it came from the store? */
export function* changedSteps(app) {
  return !!app.store?.print && app.store.print !== (yield* printSteps(app));
}

/**
 * The app in a file from the store, checked like any shared file:
 * { app, missing }, where missing counts parts that this Bayit doesn't have
 * and left out. Throws an Error for a file that isn't an app.
 */
export function* appFromStoreSteps(text, isKnownType, now = Date.now()) {
  let file = text;
  try {
    file = JSON.parse(text);
  } catch {} // parseMiniAppFile says what is wrong
  yield;
  const { app, problems } = parseMiniAppFile(file, isKnownType, now);
  return { app, missing: problems.length };
}
export const appFromStore = (text, isKnownType, now) => finish(appFromStoreSteps(text, isKnownType, now));

/** Ready to be saved in Bayit: a new app that knows where it came from. */
export function* addedSteps(app, { id, version, by }) {
  return { ...app, store: { id, version, by, print: yield* printSteps(app) } };
}
export const addedApp = (app, from) => finish(addedSteps(app, from));

/**
 * An app from the store in its next version: { app, changed (the user changed
 * its code here) } or { problem }. What it saved, its sign-ins and its look
 * stay. "Direct access to the phone" is asked again: it was given to the code
 * that was there before.
 */
export function* updatedSteps(app, text, version, isKnownType) {
  const plan = planAppUpdate(app, [{ name: "app.json", text }], { isKnownType });
  if (plan.problem) return { problem: plan.problem };
  const { native, ...permissions } = plan.app.permissions || {};
  const next = { ...plan.app, permissions };
  yield;
  const print = yield* printSteps(next);
  return { app: { ...next, store: { ...app.store, version, print } }, changed: yield* changedSteps(app) };
}
export const updatedApp = (app, text, version, isKnownType) => finish(updatedSteps(app, text, version, isKnownType));
