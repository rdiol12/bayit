/**
 * Where the changes to בית's own code are kept, and which of them run.
 *
 * modules/bayit-own keeps small files that no app and no other program sees:
 *   state.json   { cur, prev, failed }  read by loader.js at every launch
 *   a.json, b.json   compiled code, two places so the version before stays
 *   edits.json   the changed sources, as the person left them
 * cur and prev: { slot, stamp, proven, tries, label, at, count }.
 *
 * @own-code 2 (see COMPILER in core.js)
 */
import { AppState, Platform } from "react-native";
import { requireOptionalNativeModule, reloadAppAsync } from "expo";
import { strFromU8 } from "fflate";
import { fromBase64Steps } from "../engine/hash.js";
import { finish } from "../jobs/pace.js";
import { unzipSteps } from "../jobs/unzip.js";
import { LANG_RUNTIMES } from "../engine/scripts/langs/runtimes.generated.js";
import { OWN_TABLE } from "./table.generated.js";
import { OWN_SOURCES } from "./sources.generated.js";
import { buildSteps, carryOver, countChanges, hashOf } from "./core.js";
import { freshLoops } from "./loops.js";

/** How long a launch must stay in the background to be one with no screen. */
const BACKGROUND_MS = 3000;

const Native = Platform.OS === "ios" || Platform.OS === "android" ? requireOptionalNativeModule("BayitOwn") : null;
const launch = () => globalThis.__bayitOwn || null;

/** Can this build change its own code? */
export const canChangeOwnCode = () => !!(Native && OWN_TABLE && OWN_SOURCES && launch());

const readJson = (name) => {
  try {
    return JSON.parse(Native.read(name) || "null");
  } catch {
    return null;
  }
};
const writeJson = (name, value) => {
  if (!Native.write(name, JSON.stringify(value))) throw new Error("could not save");
};
const readState = () => readJson("state.json") || { cur: null, prev: null, failed: null };

let baseCache = null;
/** The built-in sources: { path: text }. */
export const ownSources = () => baseCache || finish(ownSourcesSteps());
/** The same in pieces (jobs/pace.js); after it ownSources() answers at once. */
export function* ownSourcesSteps() {
  if (!baseCache) {
    const files = yield* unzipSteps(yield* fromBase64Steps(OWN_SOURCES));
    baseCache = Object.fromEntries(Object.keys(files).map((p) => [p, strFromU8(files[p])]));
  }
  return baseCache;
}
export const bulkyPrints = () => Object.fromEntries(Object.entries(OWN_TABLE.bulky).map(([p, b]) => [p, b.print]));
/** The big files, put together again from what the app already holds. */
export const bulkyFiles = () =>
  Object.fromEntries(Object.entries(OWN_TABLE.bulky).map(([p, b]) => [p, `${b.head}export const ${b.name} = ${JSON.stringify(LANG_RUNTIMES)};\n`]));
export const nativeParts = () => OWN_TABLE.native;
/** Is this file, or this package, in the build? (Some files are made by the build and have no source here.) */
export const inBuild = (path) => path in OWN_TABLE.files;
export const hasPackage = (name) => name in OWN_TABLE.packages;

let transform = null;
/** The compiler the script sandbox already carries, run here: by Hermes, so its loops need the same care as the code it compiles (loops.js). */
function* compilerSteps() {
  if (!transform) {
    const code = freshLoops(LANG_RUNTIMES.ts);
    yield;
    const scope = {};
    // eslint-disable-next-line no-new-func
    new Function("self", code)(scope);
    transform = scope.__sucrase.transform;
  }
  return transform;
}

/** { modules, problems } for these changes, on this build. `only`: just these files. */
export const compileEdits = (edits, only) => finish(compileSteps(edits, only));
/** The same, one file at a time: yields { done, left }. */
export function* compileSteps(edits, only) {
  yield* ownSourcesSteps();
  yield* compilerSteps();
  yield;
  return yield* buildSteps({
    edits,
    only,
    base: ownSources(),
    table: OWN_TABLE,
    transform,
    // The phone's engine reads it too, before it is allowed to run.
    // eslint-disable-next-line no-new-func
    check: (path, code) => void new Function("global", "require", "module", "exports", code),
  });
}

/** What the person changed so far: { files, was, label, from }. */
export function readEdits() {
  const e = readJson("edits.json");
  return e && e.files ? e : { files: {}, was: {}, label: null, stamp: OWN_TABLE.stamp };
}

/** Keeps the changes, with the fingerprint each file had, for the day a new build is installed. */
export function saveEdits(files, label = null) {
  const old = readEdits();
  const base = ownSources();
  const bulky = bulkyPrints();
  const was = {};
  for (const p of Object.keys(files)) was[p] = p in base ? hashOf(base[p]) : (bulky[p] ?? null);
  const next = { files, was, label: label ?? old.label ?? null, stamp: OWN_TABLE.stamp };
  writeJson("edits.json", next);
  return next;
}

/** Everything the page shows. */
export function ownStatus() {
  const l = launch() || {};
  const s = readState();
  const edits = readEdits();
  const names = Object.keys(edits.files);
  const running = l.running;
  return {
    running, // the changed code that runs now, or null for the built-in code
    off: l.off,
    failed: s.failed || null,
    stale: names.length > 0 && edits.stamp !== OWN_TABLE.stamp,
    edits,
    ...countChanges(edits.files, ownSources(), bulkyPrints()),
    waiting: names.length > 0 && (!running || running.print !== hashOf(JSON.stringify(edits.files))),
    canGoBack: !!(s.prev && s.prev.stamp === OWN_TABLE.stamp && running),
  };
}

/** Prepares the changes to run at the next launch. The version that works now is kept beside them. */
export function installEdits(edits, modules) {
  const s = readState();
  const mine = s.cur && s.cur.stamp === OWN_TABLE.stamp ? s.cur : null;
  const keep = mine && mine.proven ? mine : null;
  const prev = keep || (s.prev && s.prev.stamp === OWN_TABLE.stamp && s.prev.proven ? s.prev : null);
  const slot = prev?.slot === "a" ? "b" : "a";
  writeJson(`${slot}.json`, { modules });
  writeJson("state.json", {
    cur: { slot, stamp: OWN_TABLE.stamp, proven: false, tries: 0, label: edits.label, at: Date.now(), count: Object.keys(edits.files).length, print: hashOf(JSON.stringify(edits.files)) },
    prev,
    failed: null,
  });
  if (Native.off()) Native.setOff(false);
}

/** Back to the code the app was built with (the changes stay in edits.json until they are dropped). */
export function runBuiltInCode() {
  writeJson("state.json", { cur: null, prev: null, failed: null });
}
/** Back to the version before this one. */
export function runPreviousCode() {
  const s = readState();
  if (s.prev) writeJson("state.json", { cur: { ...s.prev, tries: 0 }, prev: null, failed: null });
}
export function dropEdits() {
  Native.remove("edits.json");
}
export function forgetFailure() {
  writeJson("state.json", { ...readState(), failed: null });
}

/**
 * Something to tell at launch, once: "failed" (the changed code did not start
 * and the code before it runs) or "stale" (a new build was installed, so the
 * changes wait to be put on it).
 */
export function ownNews() {
  const l = launch();
  if (!canChangeOwnCode()) return null;
  if (l.failedNow) return "failed";
  if (!l.stale) return null;
  const s = readState();
  if (s.told === OWN_TABLE.stamp) return null;
  writeJson("state.json", { ...s, told: OWN_TABLE.stamp });
  return "stale";
}

/** After a new build: { fits, clash } of the changes made on the one before. */
export const editsAfterBuild = () => {
  const e = readEdits();
  return carryOver({ edits: e.files, was: e.was || {}, base: ownSources(), bulky: bulkyPrints() });
};

/** Opens בית again, with the code chosen last. */
export const restartBayit = () => reloadAppAsync("own code");

/** The changed code reached the first screen, so it stays. */
export function markWorking() {
  const l = launch();
  if (!Native || !l?.running) return;
  const s = readState();
  if (s.cur && s.cur.slot === l.running.slot && s.cur.at === l.running.at) writeJson("state.json", { ...s, cur: { ...s.cur, proven: true, tries: 0 } });
}

/**
 * The phone can start בית in the background, with no screen: running for a
 * moment there is enough for the launch not to count as a failed one. Asked
 * only after a while, because an ordinary launch also begins in the background.
 */
export function watchBackgroundLaunch() {
  const l = launch();
  if (!Native || !l?.running) return;
  setTimeout(() => {
    if (AppState.currentState !== "background") return;
    const s = readState();
    if (s.cur && s.cur.at === l.running.at) writeJson("state.json", { ...s, cur: { ...s.cur, tries: 0 } });
  }, BACKGROUND_MS);
}

export const ownCodeRunning = () => !!launch()?.running;
export const noteFailure = (where, error) => launch()?.note?.(where, error);
