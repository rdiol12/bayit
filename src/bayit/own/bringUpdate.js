/**
 * A version of בית's own code, from GitHub or from a file, as a job in the
 * line of downloads: bringing it, reading it and preparing it. Nothing
 * changes before the user says yes to what is in it, on בית's code page
 * (OwnCode.js), which takes the answer with takeBrought().
 */
import { t, appName } from "../../shared/i18n/index.js";
import { appsHost, jobs } from "../jobs/jobs.js";
import { spread, stopsAll } from "../jobs/pace.js";
import { planSteps } from "./core.js";
import { printSteps, VERSION } from "./updateCore.js";
import { bulkyPrints, compileSteps, nativeParts, ownSourcesSteps, readEdits } from "./store.js";
import { downloadProject, dropFile, readProjectFile } from "./files.js";

export const OWN_KEY = "bayit";
let brought = null;
/** { name, plan, ready, release } once, when one waits for a yes. */
export const takeBrought = () => {
  const b = brought;
  brought = null;
  return b;
};

/** Work that says how far it got. */
export function* telling(work, tell) {
  let r = work.next();
  while (!r.done) {
    if (r.value) tell(r.value);
    yield;
    r = work.next();
  }
  return r.value;
}

/** from: { uri, name } of a file, or nothing for the newest on GitHub. Returns the job's id. */
export function bringUpdate({ uri = null, name = "GitHub" } = {}) {
  return jobs.add({
    key: OWN_KEY,
    title: t("הקוד של {0}", appName()),
    icon: "home",
    what: "bayit",
    async run(ctx) {
      brought = null;
      let files;
      let file = uri;
      try {
        if (!file) {
          ctx.stage("מוריד מ-GitHub");
          file = await downloadProject({ signal: ctx.signal, onBytes: (done, total) => ctx.progress(done, total, "bytes") });
        }
        ctx.stage("קורא את הקובץ");
        files = await readProjectFile(file, ctx.pace);
      } catch (e) {
        if (stopsAll(e) || !uri) throw e;
        throw new Error(t("הקובץ לא נקרא: צריך קובץ zip של הקוד של בית"));
      } finally {
        if (file && !uri) dropFile(file);
      }
      const base = await spread(ownSourcesSteps(), ctx.pace);
      const plan = await spread(planSteps({ files, base, bulky: bulkyPrints(), edits: readEdits().files, native: nativeParts(), release: !uri }), ctx.pace);
      if (plan.problem) throw new Error(t("אין בקובץ קוד של בית."));
      let ready = null;
      if (Object.keys(plan.edits).length) {
        ctx.stage("בודק את הקוד");
        ready = await spread(telling(compileSteps(plan.edits), ({ done, left }) => ctx.progress(done, done + left, "count")), ctx.pace);
      }
      // Code from the project's own page is a version of בית, like an update; a file somebody shared is their changes.
      const version = /version: "([\d.]+)"/.exec(files["src/bayit/own/version.js"] || "")?.[1];
      const release = !plan.whole ? undefined : !uri && VERSION.test(version) ? { version, prints: await spread(printSteps(plan.edits), ctx.pace) } : null;
      brought = { name, plan, ready, release };
      return { note: t("מוכן. שום דבר לא הוחלף עדיין."), open: { label: t("המשך"), run: () => appsHost()?.openOwnCode() } };
    },
  });
}
