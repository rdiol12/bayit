/**
 * Updates of בית: asking the store's server for the newest one, bringing it,
 * installing it and going back. The rules are in updateCore.js, and the code
 * runs the way every change to בית's code does (core.js, loader.js): when it
 * doesn't reach the first screen, the next launch has the code before it.
 *
 * The server is not trusted. An update counts only with a signature of one of
 * the keys in updateKeys.js, only when it is newer than this בית, and only
 * when the file that came is the one that was signed.
 *
 * Bringing it is a job in the line of downloads (jobs/): it goes on while the
 * person is anywhere in בית, and changes nothing. Installing is a step of its
 * own, because it opens בית again.
 *
 *   before.json   for going back: { from, to, at, edits, done, failed }
 *   aside.json    the person's changes that didn't fit: { version, files }
 */
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { strToU8, zipSync } from "fflate";
import { base64ToBytes } from "../engine/miniAppFiles.js";
import { checkHash } from "../engine/hash.js";
import { bytesOfFile, toFile } from "../jobs/download.js";
import { appsHost, jobs, needRoom } from "../jobs/jobs.js";
import { inPieces, Offline, spread, stopsAll } from "../jobs/pace.js";
import { telling } from "./bringUpdate.js";
import { ask, loadSession, StoreError } from "../store/client.js";
import { appName, getLanguage, t } from "../../shared/i18n";
import { bytesToBase64, dropFile, readProjectZipSteps } from "./files.js";
import { hashOf, nativePrint } from "./core.js";
import { NATIVE_PACKAGES } from "../engine/native/nativePackages.generated.js";
import { buildParts, compareVersions, planBack, planUpdateSteps, printsOf, readManifest, signedText } from "./updateCore.js";
import { signatureSteps } from "./signature.js";
import { UPDATE_KEYS } from "./updateKeys.js";
import { RELEASE } from "./version.js";
import { OWN_TABLE } from "./table.generated.js";
import {
  bulkyPrints, canChangeOwnCode, compileSteps, dropEdits, installEdits, nativeParts, ownSources, ownSourcesSteps, readEdits, readJson, removeFile, runBuiltInCode, runningChange, saveEdits, writeJson,
} from "./store.js";

const SAVED = "bayit.update"; // { at, manifest, signature }: what the server said last
const EVERY = 20 * 3600 * 1000; // asked by itself at most this often

/** Can this בית be updated this way at all? */
export const hasUpdates = () => UPDATE_KEYS.length > 0 && canChangeOwnCode();

class UpdateError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind;
  }
}
const failed = {
  signature: () => new UpdateError("signature", t("העדכון לא חתום במפתח של בית, אז הוא לא הותקן. שום דבר לא השתנה.")),
  file: () => new UpdateError("file", t("קובץ העדכון הגיע חלקי או פגום, אז הוא לא הותקן. שום דבר לא השתנה, ואפשר לנסות שוב.")),
  code: (detail) => new UpdateError("code", t("העדכון לא מתאים לבנייה שמותקנת, אז הוא לא הותקן: {0}", detail)),
};

const partsIn = (theirs) => buildParts(nativeParts(), theirs, Object.keys(NATIVE_PACKAGES || {}).length > 0);

let lastGood = ""; // checked a moment ago: בית asks each time it comes back to the screen

/** What the server sent, as { version, notes, ... , needsBuild }; throws when its signature doesn't fit. */
export async function readAnswer({ manifest, signature }) {
  const text = typeof manifest === "string" && manifest.length < 100000 ? manifest : "";
  let sig = new Uint8Array(0);
  try {
    sig = base64ToBytes(String(signature || "").slice(0, 200));
  } catch {}
  const message = strToU8(signedText(text));
  const both = `${signature}\n${text}`;
  let good = !!text && both === lastGood;
  for (const key of text && !good ? UPDATE_KEYS : []) good = good || (await inPieces(signatureSteps(sig, message, base64ToBytes(key))));
  if (!good) throw failed.signature();
  lastGood = both;
  const m = readManifest(text);
  if (!m) throw new UpdateError("newer", t("העדכון נכתב בצורה שבית הזו עוד לא מכירה. אפשר לעדכן מ-GitHub."));
  return { ...m, needsBuild: !m.withoutBuild && partsIn(m.native).length > 0 };
}

/** What changed, in the language בית is in. */
export const notesOf = (m) => (getLanguage() === "en" ? [m.notes.en, m.notes.he] : [m.notes.he, m.notes.en]).find((x) => x.length) || [];

const isNewer = (m) => compareVersions(m.version, RELEASE.version) > 0;
/** The version that was installed here and didn't open. */
const failedVersion = () => readJson("before.json")?.failed || null;
const withState = (m) => (m && isNewer(m) ? { ...m, failedHere: failedVersion() === m.version } : null);

async function saved() {
  try {
    return JSON.parse((await AsyncStorage.getItem(SAVED)) || "null");
  } catch {
    return null;
  }
}

/** The newest update found so far, without asking anyone. Null when there is none. */
export async function knownUpdate() {
  if (!hasUpdates()) return null;
  const s = await saved();
  try {
    // The signature is the slow part, so only for one that is newer.
    const m = s?.manifest ? readManifest(s.manifest) : null;
    return m && isNewer(m) ? withState(await readAnswer(s)) : null;
  } catch {
    return null;
  }
}

/**
 * Asks the server. Returns { update } (null = nothing newer), or
 * { signedOut: true }. `quiet`: the check בית makes by itself, once a day.
 */
export async function checkForUpdate(address, { quiet } = {}) {
  if (!hasUpdates() || !address) return { update: null };
  const s = await saved();
  if (quiet && s?.at && Math.abs(Date.now() - s.at) < EVERY) return { update: await knownUpdate() };
  const session = await loadSession(address);
  if (!session) return { update: null, signedOut: true };
  let answer;
  try {
    answer = await ask(address, "/v1/bayit/latest", { token: session.token });
  } catch (e) {
    if (e instanceof StoreError && e.code === "sign_in") return { update: null, signedOut: true };
    // A store that gives no updates.
    if (!(e instanceof StoreError && e.code === "not_found")) throw e;
    answer = {};
  }
  const now = { at: Date.now() };
  let update = null;
  if (answer.manifest) {
    update = withState(await readAnswer(answer));
    Object.assign(now, { manifest: answer.manifest, signature: answer.signature });
  }
  await AsyncStorage.setItem(SAVED, JSON.stringify(now));
  return { update };
}

export const signInText = () => t("צריך להתחבר לחנות כדי לקבל את העדכון.");
/** Brings the package and checks it: { path: text }. Nothing of בית changes here. */
async function bring(address, update, ctx) {
  const session = await loadSession(address);
  const signIn = () => new UpdateError("sign_in", signInText());
  if (!session) throw signIn();
  const url = `https://${address}/v1/bayit/package?version=${encodeURIComponent(update.version)}`;
  // More than what was signed is not the update, so the rest isn't waited for.
  const much = new AbortController();
  const stop = () => much.abort();
  ctx.signal.addEventListener("abort", stop);
  let file = null;
  let bytes;
  try {
    const r = await toFile(url, {
      signal: much.signal,
      headers: { Authorization: `Bearer ${session.token}` },
      onBytes: (done) => (done > update.size ? stop() : ctx.progress(done, update.size, "bytes")),
      keep: false,
    });
    if (r.status === 401) throw signIn();
    if (!r.uri) throw new Error(t("השרת לא נתן את העדכון ({0}). אפשר לנסות שוב עוד מעט.", String(r.status)));
    file = r.uri;
    ctx.stage("בודק את הקובץ");
    bytes = await bytesOfFile(file, ctx.pace);
  } catch (e) {
    if (e?.cancelled && !ctx.signal.aborted) throw failed.file();
    if (e?.offline && !e.status) throw new Offline(t("ההורדה נקטעה. שום דבר לא השתנה, ואפשר לנסות שוב."));
    throw e;
  } finally {
    ctx.signal.removeEventListener("abort", stop);
    if (file) dropFile(file);
  }
  if (bytes.length !== update.size || !(await checkHash(bytes, update.hash, null, ctx.pace))) throw failed.file();
  try {
    return await spread(readProjectZipSteps(bytes), ctx.pace);
  } catch (e) {
    throw stopsAll(e) ? e : failed.file();
  }
}

const inBuild = () => ({ base: ownSources(), bulky: bulkyPrints() });

/** Compiles; the person's own files that no longer fit are put aside instead of stopping it. */
async function prepare(plan, { problemText, pace = null, tell = () => {} }) {
  const compile = (files) => (pace ? spread(telling(compileSteps(files), tell), pace) : inPieces(compileSteps(files)));
  const first = await compile(plan.files);
  if (!first.problems.length) return { ...plan, modules: first.modules };
  const bad = first.problems.map((e) => e.path).filter((p) => plan.kept[p]);
  if (bad.length === first.problems.length && plan.clean) {
    const kept = { ...plan.kept };
    const aside = { ...plan.aside };
    const files = { ...plan.files };
    for (const p of bad) {
      aside[p] = kept[p];
      delete kept[p];
      if (p in plan.clean) files[p] = plan.clean[p];
      else delete files[p];
    }
    const again = await compile(files);
    if (!again.problems.length) return { ...plan, files, kept, aside, modules: again.modules };
  }
  throw failed.code(problemText(first.problems[0]));
}

const changesNow = () => hashOf(JSON.stringify(readEdits()));
let ready = null; // { version, changes, plan }: brought, checked and compiled, and not installed yet

/** What waits to be installed of this version: { files, release, kept, aside, modules }, or null. */
export const readyUpdate = (version) => (ready && ready.version === version && ready.changes === changesNow() ? ready.plan : null);

export const updateKey = (version) => `bayit-update:${version}`;
/** Everything up to the change itself, as a job. When it is done, readyUpdate() has the plan. */
export function bringRelease(address, update, problemText) {
  return jobs.add({
    key: updateKey(update.version),
    title: t("{0}, גרסה {1}", appName(), update.version),
    icon: "home",
    what: "bayit",
    async run(ctx) {
      ready = null;
      await needRoom();
      ctx.stage("מוריד את העדכון");
      const files = await bring(address, update, ctx);
      await spread(ownSourcesSteps(), ctx.pace);
      const have = readEdits();
      const changes = changesNow();
      const plan = await spread(planUpdateSteps({ files, version: update.version, ...inBuild(), have }), ctx.pace);
      if (plan.problem) throw failed.file();
      // The signed mark said that it fits; the files must say the same.
      if (!update.withoutBuild && partsIn(nativePrint(files)).length) throw failed.code(t("צריך להתקין בנייה חדשה"));
      ctx.stage("בודק את הקוד");
      const done = await prepare(plan, { problemText, pace: ctx.pace, tell: (s) => ctx.progress(s.done, s.done + s.left, "count") });
      ready = { version: update.version, changes, plan: done };
      return { note: t("שום דבר לא הוחלף עדיין."), open: { label: t("התקנה"), run: () => appsHost()?.openUpdate() } };
    },
  });
}

const putAside = (version, files) => {
  if (!Object.keys(files).length) return;
  const old = readJson("aside.json");
  writeJson("aside.json", { version, files: { ...(old?.files || {}), ...files } });
};

/** The change. What was there before is written first, so a stop in the middle loses nothing. */
export function installUpdate(update, plan) {
  const have = readEdits();
  writeJson("before.json", { from: RELEASE.version, to: update.version, at: Date.now(), edits: Object.keys(have.files).length ? have : null, ran: !!runningChange(), done: false });
  putAside(update.version, plan.aside);
  installEdits(saveEdits(plan.files, update.version, plan.release), plan.modules);
  writeJson("before.json", { ...readJson("before.json"), ready: true });
}

/** { from } when the version before the last update can come back. */
export function canGoBack() {
  const b = readJson("before.json");
  const now = readEdits();
  return b && b.done && b.to === RELEASE.version && now.release?.version === b.to && now.stamp === OWN_TABLE.stamp ? { from: b.from } : null;
}
export async function prepareBack(problemText) {
  await inPieces(ownSourcesSteps());
  const b = readJson("before.json");
  const before = b.edits || { files: {}, release: null };
  const plan = planBack({ have: readEdits(), before, ...inBuild() });
  // Changes that waited and did not run before the update come back, and wait again.
  const runs = Object.keys(plan.files).length > 0 && (b.ran || Object.keys(plan.kept).length > 0);
  return { ...(runs ? await prepare(plan, { problemText }) : plan), runs };
}
export function goBack(plan) {
  const b = readJson("before.json");
  putAside(b.from, plan.aside);
  if (b.edits) writeJson("edits.json", b.edits);
  else dropEdits();
  const next = Object.keys(plan.files).length ? saveEdits(plan.files) : null;
  if (plan.runs) installEdits(next, plan.modules);
  else runBuiltInCode();
  // Offered again only when the person asks, or when a newer one comes.
  writeJson("before.json", { left: b.to });
}

/** The version the person went back from: no notice about it. */
export const leftVersion = () => readJson("before.json")?.left || null;

/**
 * Code that an older בית brought from GitHub has no note of what it changed
 * (release). Written down when it first runs, before anything in it can be
 * changed by hand: otherwise all of it would count as the person's changes.
 */
function adoptVersion() {
  const e = readEdits();
  const running = runningChange();
  if (e.release || e.label !== "GitHub" || e.stamp !== OWN_TABLE.stamp || running?.print !== hashOf(JSON.stringify(e.files))) return;
  saveEdits(e.files, null, { version: RELEASE.version, prints: printsOf(e.files) });
}

/**
 * At every launch. After an update: "updated" when it runs ("wait" = ask again
 * in a moment), "failed" when it didn't open and the code before it runs; then
 * the files are put back too, as they were.
 */
export function settleUpdate() {
  if (!canChangeOwnCode()) return null;
  adoptVersion();
  const b = readJson("before.json");
  if (!b || b.done !== false) return null;
  const running = runningChange();
  const state = readJson("state.json");
  if (RELEASE.version === b.to && running) {
    // Not before the first screen held (Guard.js): until then it can still go back by itself.
    if (!state?.cur?.proven) return { kind: "wait" };
    writeJson("before.json", { ...b, done: true });
    return { kind: "updated", version: b.to };
  }
  const tried = !!b.ready || state?.failed?.label === b.to;
  if (b.edits) writeJson("edits.json", b.edits);
  else dropEdits();
  if (readJson("aside.json")?.version === b.to) removeFile("aside.json");
  if (state?.failed) writeJson("state.json", { ...state, failed: null });
  // Stopped in the middle, before anything ran: as if it never began.
  if (!tried) {
    removeFile("before.json");
    return null;
  }
  writeJson("before.json", { failed: b.to });
  return { kind: "failed", version: b.to, error: state?.failed?.error || null };
}

// ---------- changes that were put aside ----------

export const asideFiles = () => {
  const a = readJson("aside.json");
  return a?.files && Object.keys(a.files).length ? a : null;
};
/** As a file that "updating בית from a file" loads back, or any editor opens. */
export async function shareAside() {
  const a = asideFiles();
  const zip = zipSync(Object.fromEntries(Object.entries(a.files).map(([p, text]) => [`bayit/${p}`, strToU8(text)])), { level: 6 });
  const path = `${FileSystem.cacheDirectory}bayit-my-changes.zip`;
  await FileSystem.writeAsStringAsync(path, bytesToBase64(zip), { encoding: FileSystem.EncodingType.Base64 });
  await Sharing.shareAsync(path, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: t("השינויים שלי") });
}
export const dropAside = () => removeFile("aside.json");
