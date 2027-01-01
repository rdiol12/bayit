/**
 * An app that comes from a code: from another phone, or inside the code
 * itself (appLink.js, nearby.js). receiveApp() is a job in the line of
 * downloads, so the scanner can be closed while it comes.
 */
import { t, appName } from "../../../shared/i18n/index.js";
import { isKnownBlockType } from "../registry.js";
import { MiniAppFileError } from "../miniApps.js";
import { saveAppPackages } from "../appPackages.js";
import { holdAppFolder } from "../miniAppFiles.js";
import { openPackedSteps, openAppText } from "../appLink.js";
import { canSendNearby, getNearby, stopGetting, onNearby } from "../nearby.js";
import { appsHost, jobs, keepFiles, needRoom } from "../../jobs/jobs.js";
import { screenPace, spread } from "../../jobs/pace.js";

export const QR_KEY = "qr";
export const problem = (code) => Object.assign(new Error(code), { code });

/** { app, installed } from what readAddLink gave, or from the text of codes scanned one after another. */
export async function fetchApp(link, pace = screenPace) {
  if (link.text) return openAppText(link.text, isKnownBlockType);
  if (link.packed) return spread(openPackedSteps(link.packed, isKnownBlockType), pace);
  if (!link.near) throw problem(link.newer ? "newer" : "bad");
  if (!canSendNearby()) throw problem("old");
  return spread(openPackedSteps(await getNearby(link.near), isKnownBlockType), pace);
}

/** Why it didn't come, and what to do. */
export const reasonText = (e) => {
  if (e instanceof MiniAppFileError) return t(e.message);
  switch (e?.code) {
    case "closed":
      return t("הקוד כבר לא פתוח בטלפון השני. פותחים אותו שם שוב, וסורקים.");
    case "changed":
      return t("מה שהגיע הוא לא האפליקציה של הקוד הזה, ולכן היא לא נוספה. פותחים קוד חדש בטלפון השני וסורקים שוב.");
    case "cut":
      return t("החיבור נקטע באמצע. מקרבים את הטלפונים ומנסים שוב.");
    case "newer":
      return t("הקוד נעשה בגרסה חדשה יותר של {0}. צריך לעדכן את {0} כאן.", appName());
    case "bad":
      return t("הקוד לא נקרא. פותחים קוד חדש בטלפון השני וסורקים שוב.");
    case "unreachable":
      return t("הטלפונים לא רואים זה את זה. מחברים את שניהם לאותו Wi-Fi, או את אחד לנקודה החמה של השני. ברשת שחוסמת את זה, בטלפון השני בוחרים \"כמה קודים\".");
    case "old":
      return t("בגרסה הזו של {0} אי אפשר לקבל אפליקציה גדולה בקוד אחד. בטלפון השני בוחרים \"כמה קודים\", או מתקינים כאן גרסה חדשה.", appName());
    default:
      return t(String(e?.message || e));
  }
};

/** Brings the app of a scanned code and adds it. Returns the job's id; result() gives the app. */
export function receiveApp(link) {
  return jobs.add({
    key: QR_KEY,
    title: t("אפליקציה מקוד QR"),
    icon: "qr-code",
    what: "add",
    again: true,
    async run(ctx) {
      ctx.stage(link.near ? "מביא את האפליקציה מהטלפון השני" : "בודק את האפליקציה");
      const off = onNearby((e) => {
        if (e.what === "permission") ctx.stage("מחכה לאישור למצוא מכשירים ברשת המקומית");
        if (e.what === "getting") {
          ctx.stage("מביא את האפליקציה מהטלפון השני");
          ctx.progress(e.share, 1, "share");
        }
      });
      const stop = () => stopGetting();
      ctx.signal.addEventListener?.("abort", stop);
      let got;
      try {
        await needRoom();
        got = await fetchApp(link, ctx.pace);
      } catch (e) {
        ctx.check(); // stopped by the user
        throw new Error(reasonText(e));
      } finally {
        off();
        ctx.signal.removeEventListener?.("abort", stop);
      }
      const { app, installed } = got;
      ctx.look({ title: app.name, emoji: app.emoji || null, color: app.color || null, icon: null });
      const letGo = holdAppFolder(app.id);
      try {
        await ctx.commit(async () => {
          ctx.stage("שומר");
          if (Object.keys(installed || {}).length) await keepFiles(() => saveAppPackages(app.id, installed, screenPace));
          appsHost().add(app);
        });
      } finally {
        letGo();
      }
      return { note: t("היא מחכה במסך הבית של {0}.", appName()), appId: app.id, value: app };
    },
  });
}
