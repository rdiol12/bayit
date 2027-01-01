/**
 * Updates of בית: what an update says about itself, and what it does to the
 * changes a person made to בית's code. Pure, and CommonJS like core.js,
 * because the script that packs an update uses it too.
 *
 * An update is two things:
 *   manifest   a short text (JSON): version, size, hash, what changed
 *   package    a zip of the whole code, like the one "sharing בית" makes
 * The signature is on the manifest's exact text, and the manifest holds the
 * package's hash, so one signature covers both.
 */
const { carryOver, hashOf, isClosed, nativeDiff, planSteps } = require("./core.js");

const KIND = "bayit-update";
const MAX_PACKAGE = 12 * 1024 * 1024;
const VERSION = /^\d{1,6}\.\d{1,6}(\.\d{1,6})?$/;

/** What is signed: the words in front keep a signature made for something else from fitting. */
const signedText = (manifest) => `${KIND} 1\n${manifest}`;

/** 1 when a is newer than b, -1 when older, 0 when the same. */
function compareVersions(a, b) {
  const x = String(a).split(".").map(Number);
  const y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
  return 0;
}

const lines = (v) => (Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && x.trim()).slice(0, 30).map((x) => x.trim().slice(0, 300));

/** The manifest as an object, or null when it isn't one. Read only after its signature fits. */
function readManifest(text) {
  let m;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || m.kind !== KIND || m.v !== 1 || !VERSION.test(m.version)) return null;
  if (!Number.isSafeInteger(m.size) || m.size < 1 || m.size > MAX_PACKAGE || !/^sha256-[A-Za-z0-9+/]{43}=$/.test(m.hash)) return null;
  return {
    version: m.version,
    at: typeof m.at === "string" && Number.isFinite(Date.parse(m.at)) ? m.at : null,
    size: m.size,
    hash: m.hash,
    notes: { he: lines(m.notes?.he), en: lines(m.notes?.en) },
    native: m.native && typeof m.native === "object" && !Array.isArray(m.native) ? m.native : {},
    withoutBuild: m.withoutBuild === true,
  };
}

/** The manifest's text. native: the fingerprints of the native files (core.js nativePrint). */
const writeManifest = ({ version, at, size, hash, notes, native, withoutBuild }) =>
  JSON.stringify({ kind: KIND, v: 1, version, at, size, hash, notes, native, ...(withoutBuild ? { withoutBuild: true } : {}) });

/**
 * The native files in which an update differs from the installed build, which
 * only a new build can bring. mine, theirs: core.js nativePrint. extras: packages
 * added to this build alone; adding them also writes in its app.json.
 */
const buildParts = (mine, theirs, extras = false) => nativeDiff(mine, theirs).filter((p) => !(extras && p === "app.json"));

// ---------- the person's own changes ----------
//
// After an update, בית's changed files are mostly the update's and not the
// person's. So with an update the changes keep a note of it:
//   release: { version, prints: { path: fingerprint } }   the files it changed
// A file whose text isn't the one in the note (or, when it isn't in the note,
// the one in the build) is the person's.

const printAt = (path, { prints = {}, base, bulky = {} }) => (path in prints ? prints[path] : path in bulky ? bulky[path] : path in base ? hashOf(base[path]) : null);

/** The files that the person changed: { path: text }, null for a file they removed or put back to the build's. The closed part is never theirs. */
function ownChanges({ files, release, base, bulky }) {
  const from = { prints: release?.prints, base, bulky };
  const mine = {};
  for (const p of Object.keys(files)) if (!isClosed(p) && hashOf(files[p]) !== printAt(p, from)) mine[p] = files[p];
  for (const p of Object.keys(release?.prints || {})) if (!isClosed(p) && !(p in files) && printAt(p, { base, bulky }) !== release.prints[p]) mine[p] = base[p] ?? null;
  return mine;
}

/**
 * Puts the person's changes on other code.
 *   mine: from ownChanges;  was(path), now(path): the fingerprint each file has
 *   without them, before and after
 * A change stays when the file under it is the same in both. Otherwise it is
 * put aside: half of one and half of the other would fit neither.
 */
function carryChanges({ mine, was, now }) {
  const kept = {};
  const aside = {};
  for (const [p, text] of Object.entries(mine)) {
    if (text !== null && hashOf(text) === now(p)) continue; // it is in there already
    if (was(p) === now(p)) kept[p] = text;
    else if (text !== null) aside[p] = text;
  }
  return { kept, aside };
}

/** The fingerprint of each file, one at a time (src/bayit/jobs/pace.js). */
function* printSteps(files) {
  const out = {};
  for (const p of Object.keys(files)) {
    out[p] = hashOf(files[p]);
    yield;
  }
  return out;
}
/** Long work at once, where there is nobody to wait for. */
function finish(work) {
  let r = work.next();
  while (!r.done) r = work.next();
  return r.value;
}
const printsOf = (files) => finish(printSteps(files));

/** `files` (changes of the build) with the person's kept ones on top. */
function withKept(files, kept, base) {
  const out = { ...files };
  for (const [p, text] of Object.entries(kept)) {
    if (text === null || base[p] === text) delete out[p];
    else out[p] = text;
  }
  return out;
}

/**
 * What installing an update does.
 *   files:  the package, { path: text };  have: the changes now, { files, release }
 * Returns { files, release, kept, aside }, or { problem }.
 */
function planUpdate(what) {
  return finish(planUpdateSteps(what));
}
function* planUpdateSteps({ files, version, base, bulky = {}, have }) {
  const plan = yield* planSteps({ files, base, bulky });
  if (plan.problem || !plan.whole) return { problem: "none" };
  const release = { version, prints: yield* printSteps(plan.edits) };
  const before = { prints: have.release?.prints, base, bulky };
  const mine = ownChanges({ files: have.files, release: have.release, base, bulky });
  const was = (p) => printAt(p, before);
  // A file that the new version no longer has counts as changed by it; one that the person added doesn't.
  const now = (p) => (p in files ? printAt(p, { prints: release.prints, base, bulky }) : was(p) === null ? null : "gone");
  const { kept, aside } = carryChanges({ mine, was, now });
  return { files: withKept(plan.edits, kept, base), clean: plan.edits, release, kept, aside };
}

/** What going back to the changes that were there before an update does (the same rule, the other way). */
function planBack({ have, before, base, bulky = {} }) {
  const mine = ownChanges({ files: have.files, release: have.release, base, bulky });
  const from = { prints: have.release?.prints, base, bulky };
  const theirs = ownChanges({ files: before.files, release: before.release, base, bulky });
  const clean = { ...before.files };
  const to = { prints: before.release?.prints, base, bulky };
  // What they had before the update comes back as it was; only what they changed since is new.
  const since = Object.fromEntries(Object.entries(mine).filter(([p, text]) => !(p in theirs && theirs[p] === text)));
  const { kept, aside } = carryChanges({ mine: since, was: (p) => printAt(p, from), now: (p) => (p in theirs ? "theirs" : printAt(p, to)) });
  return { files: withKept(clean, kept, base), release: before.release || null, kept, aside };
}

/** After a new build was installed: only the person's own changes go on it, never an older update's files. */
function planNewBuild({ have, was = {}, base, bulky = {} }) {
  // What the file was, without the person's change, on the build before.
  const prints = have.release?.prints || {};
  const mine = {};
  for (const p of Object.keys(have.files)) if (!isClosed(p) && (!(p in prints) || hashOf(have.files[p]) !== prints[p])) mine[p] = have.files[p];
  return carryOver({ edits: mine, was: { ...was, ...prints }, base, bulky });
}

module.exports = {
  KIND, MAX_PACKAGE, VERSION, signedText, compareVersions, readManifest, writeManifest, buildParts,
  ownChanges, carryChanges, planUpdate, planUpdateSteps, planBack, planNewBuild, printsOf, printSteps,
};
