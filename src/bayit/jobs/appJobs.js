/**
 * The jobs for apps: adding one from the store, updating it, and the packages
 * an app needs. Each brings everything first and changes the app in one step
 * at the end, so an app is never half there and the version before keeps
 * working until that moment.
 */
import { t } from "../../shared/i18n/index.js";
import { addNpm, addPython, installNeeded, installOffer, neededBy } from "../engine/appInstall.js";
import { stagedPackages } from "../engine/appPackages.js";
import { holdAppFolder } from "../engine/miniAppFiles.js";
import { isKnownBlockType } from "../engine/registry.js";
import { ask, loadSession, saveSession } from "../store/client.js";
import { addedSteps, appFromStoreSteps, printSteps, updatedSteps } from "../store/pack.js";
import { jobFetch } from "./download.js";
import { appsHost, jobs, keepFiles, needRoom } from "./jobs.js";
import { inPieces, screenPace, spread, stopsAll } from "./pace.js";

/** One app, one job: whatever asks for it, and wherever. */
export const appKey = (id) => `app:${id}`;
export const storeKey = (id) => `store:${id}`;

// The app's file, when the store's page read it a moment ago: not downloaded twice.
let read = null;
export const rememberStoreFile = (id, version, text) => void (read = { id, version, text });

/** What the installing functions need from a job (appInstall.js). */
function tools(ctx, id) {
  const fetchFn = jobFetch({ signal: ctx.signal, pace: ctx.pace, onBytes: ctx.file });
  const packs = stagedPackages(id);
  const onStep = (name, done, total) => {
    if (total > 1) {
      ctx.stage("מתקין חבילות: {0}", name);
      ctx.progress(done, total, "count");
    } else ctx.stage("מתקין: {0}", name);
  };
  return { fetchFn, packs, onStep, pace: ctx.pace };
}
// An app's id is made of the time: two that come in the same moment need two.
let lastTime = 0;
const aTime = () => (lastTime = Math.max(Date.now(), lastTime + 1));

/** Runs the install; files that came broken are forgotten, so the next try brings them again. */
async function install(tool, fn) {
  try {
    const r = await fn();
    if (r?.failed?.length) await tool.fetchFn.drop();
    return r;
  } catch (e) {
    if (!stopsAll(e)) await tool.fetchFn.drop();
    throw e;
  }
}

async function storeFile(ctx, { address, id, version }) {
  if (read && read.id === id && read.version === version) return read.text;
  ctx.stage("מוריד את האפליקציה");
  const session = await loadSession(address);
  if (!session) throw new Error(t("צריך להתחבר לחנות."));
  const r = await ask(address, `/v1/apps/${id}/file?version=${version}`, { token: session.token, seconds: 120, signal: ctx.signal, onBytes: (done, total) => ctx.progress(done, total, "bytes") }).catch((e) => {
    // The sign-in ended: the store asks for it again.
    if (e.code === "sign_in") saveSession(null).catch(() => {});
    throw e;
  });
  return r.file;
}
/** The app with its packages ready beside it: { app, note, packs }. */
async function withPackages(ctx, app) {
  const tool = tools(ctx, app.id);
  if (!(await neededBy(app, undefined, { pace: ctx.pace })).length) return { app, note: null, packs: tool.packs };
  const { patch, failed } = await install(tool, () => installNeeded(app, tool));
  const missing = [...failed, ...Object.keys(patch.nativePackages || {}).filter((n) => !app.nativePackages?.[n])];
  return {
    app: { ...app, ...patch },
    note: missing.length ? t("החבילות האלה לא הותקנו: {0}. אפשר לנסות שוב בעמוד האפליקציה.", missing.join(", ")) : null,
    packs: tool.packs,
  };
}

jobs.handle("store.add", {
  again: true, // the files are written first and the app changes last
  async run(ctx) {
    const { address, id, version, by } = ctx.args;
    const text = await storeFile(ctx, ctx.args);
    await needRoom();
    ctx.stage("בודק את האפליקציה");
    const { app } = await spread(appFromStoreSteps(text, isKnownBlockType, aTime()), ctx.pace);
    const ready = await withPackages(ctx, app);
    const next = await spread(addedSteps(ready.app, { id, version, by }), ctx.pace);
    const letGo = holdAppFolder(next.id);
    try {
      await ctx.commit(async () => {
        ctx.stage("שומר");
        await keepFiles(() => ready.packs.keep(screenPace));
        appsHost().add(next);
      });
    } finally {
      letGo();
    }
    read = null;
    loadSession(address).then((s) => s && ask(address, `/v1/apps/${id}/added`, { token: s.token, body: {} })).catch(() => {});
    return { note: ready.note, warn: !!ready.note, appId: next.id, value: next };
  },
});

const gone = () => new Error(t("האפליקציה כבר לא נמצאת בבית."));

jobs.handle("store.update", {
  again: true,
  async run(ctx) {
    const { version, appId, print } = ctx.args;
    const before = appsHost()?.get(appId);
    if (!before) throw gone();
    const text = await storeFile(ctx, ctx.args);
    await needRoom();
    ctx.stage("בודק את האפליקציה");
    const was = print ?? (await spread(printSteps(before), ctx.pace));
    const plan = await spread(updatedSteps(before, text, version, isKnownBlockType), ctx.pace);
    if (plan.problem) throw new Error(t(plan.problem));
    const ready = await withPackages(ctx, plan.app);
    const now = appsHost().get(appId);
    if (!now) throw gone();
    // Its code was changed here while the new version came: that is never replaced unasked.
    const is = await spread(printSteps(now), ctx.pace);
    await ctx.commit(async () => {
      if (is !== was) throw new Error(t("הקוד של האפליקציה השתנה בזמן העדכון, אז היא לא עודכנה."));
      ctx.stage("שומר");
      await keepFiles(() => ready.packs.keep(screenPace));
      const made = ready.app;
      // What changed meanwhile and isn't the code (its look, a badge, permissions) stays as it is now.
      appsHost().change(appId, (a) => ({ ...a, ...newParts(made, before), store: made.store, permissions: withoutNative(a.permissions) }));
    });
    read = null;
    return { warn: !!ready.note, note: ready.note || t("הנתונים שלה וההתחברויות נשארו."), appId, value: appId };
  },
});
/** The fields that the update changed. */
const newParts = (made, before) => {
  const out = {};
  for (const k of new Set([...Object.keys(made), ...Object.keys(before)])) if (made[k] !== before[k]) out[k] = made[k];
  return out;
};
const withoutNative = ({ native, ...rest } = {}) => rest;

/**
 * Packages of an app that is here. args: { appId, op, spec | offer | lang }
 *   needed  all that it lists or imports       npm / py   one by name
 *   offer   what an error said is missing       offers     several of these
 * live.app: the app as its screen has it now, with changes that were not saved yet.
 */
jobs.handle("packages", {
  again: true,
  async run(ctx) {
    const { appId, op, spec, offer, offers, lang } = ctx.args;
    const now = appsHost()?.get(appId);
    const app = (ctx.retried && now) || ctx.live?.app || now;
    if (!app) throw gone();
    await needRoom();
    const tool = tools(ctx, appId);
    const r = await install(tool, async () => {
      if (op === "npm") return addNpm(app, spec, tool);
      if (op === "py") return addPython(app, spec, tool);
      if (op === "offer") return installOffer(app, offer, tool);
      if (op !== "offers") return installNeeded(app, { ...tool, ...(lang ? { lang } : {}) });
      let patch = {};
      const failed = [];
      let done = 0;
      for (const o of offers) {
        tool.onStep(o.label, done++, offers.length);
        try {
          patch = { ...patch, ...(await installOffer({ ...app, ...patch }, o, { ...tool, onStep: null })).patch };
        } catch (e) {
          if (stopsAll(e)) throw e;
          failed.push(`${o.label}: ${e?.message || e}`);
        }
      }
      return { patch, failed };
    });
    await ctx.commit(async () => {
      ctx.stage("שומר");
      await keepFiles(() => tool.packs.keep(screenPace));
      appsHost()?.change(appId, (a) => ({ ...a, ...r.patch }));
    });
    return { warn: !!r.failed?.length, note: r.failed?.length ? r.failed.join("\n") : said(r), appId, value: r };
  },
});
/** What to say about one package that was added. */
export const said = (r) =>
  r.needsBuild
    ? t("ל-{0} יש קוד Swift/Kotlin, אז היא נוספה לרשימה של הבנייה הבאה.", r.needsBuild)
    : r.native
      ? t("{0} כבר בגרסה הזו של בית ({1})", r.name, r.native)
      : r.version
        ? t("{0} {1} הותקנה. מעכשיו עובד גם בלי אינטרנט.", r.name, r.version)
        : null;

const look = ({ name, emoji, color }) => ({ title: name, emoji, color });

/** Adds an app from the store. info: what its page shows. */
export const addFromStore = (address, info) =>
  jobs.add({ key: storeKey(info.id), kind: "store.add", what: "add", ...look(info), args: { address, id: info.id, version: info.version || info.versions[0].n, by: info.by } });
/** Updates one. local: the one that is here. */
export const updateFromStore = async (address, { id, version, local }) =>
  jobs.add({ key: appKey(local.id), kind: "store.update", what: "update", ...look(local), args: { address, id, version, appId: local.id, print: await inPieces(printSteps(local)) } });
/** Packages for an app. */
export const installPackages = (app, args) =>
  jobs.add({ key: appKey(app.id), kind: "packages", what: "packages", ...look(app), args: { ...args, appId: app.id }, live: { app } });
