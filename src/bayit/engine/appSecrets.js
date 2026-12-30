/**
 * api.secrets: what an app must not keep in its store, like a sign-in it got
 * from a server. Kept in the phone's own secure storage (Keychain on the
 * iPhone, Keystore on Android), one entry per app, so it is not in backups,
 * not in the app's folder and not in an app that is shared. Other apps can't
 * ask for it, and deleting the app deletes it.
 *
 * Readable after the first unlock since the phone started, and on this phone
 * only: watched addresses (appWatches.js) need it with the screen locked.
 */
import { Platform } from "react-native";
import { t } from "../../shared/i18n";

/** All of one app's secrets together. */
export const MAX_SECRETS = 2000;
const NAME = /^[\w-]{1,40}$/;

/** Where an app's secrets are kept. The app's id is part of the name. Pure. */
export function secretsKey(appId) {
  const id = String(appId ?? "");
  if (!/^[\w.-]{1,60}$/.test(id)) throw new Error(t("רק אפליקציה שמורה יכולה לעשות את זה"));
  return `bayit.app-secrets.${id}`;
}

function secureStore() {
  try {
    const SS = Platform.OS === "web" ? null : require("expo-secure-store");
    if (SS?.getItemAsync) return SS;
  } catch {}
  throw new Error(t("אין כאן שמירה מוצפנת"));
}
const options = (SS) => ({ keychainAccessible: SS.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });

/** Every secret of one app: { name: text }. */
export async function readSecrets(appId) {
  const SS = secureStore();
  const raw = await SS.getItemAsync(secretsKey(appId), options(SS));
  try {
    const all = JSON.parse(raw || "{}");
    return all && typeof all === "object" && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

/** Forgets every secret of an app (when it is deleted). */
export async function removeAppSecrets(appId) {
  const SS = secureStore();
  await SS.deleteItemAsync(secretsKey(appId), options(SS));
}

/** Fills {{secret:name}} in a text. A name that isn't there throws. Pure. */
export function fillSecrets(text, secrets) {
  return String(text).replace(/\{\{\s*secret:([\w-]{1,40})\s*\}\}/g, (_, name) => {
    if (!Object.prototype.hasOwnProperty.call(secrets, name)) throw new Error(t("אין סוד בשם {0}", name));
    return secrets[name];
  });
}
export const usesSecrets = (text) => /\{\{\s*secret:[\w-]{1,40}\s*\}\}/.test(String(text));

// Two changes at once would lose one of them: each waits for the one before.
let turn = Promise.resolve();

/** api.secrets.get / set / remove, from an app. */
export function secretsRequest(args, ctx) {
  const run = async () => {
    const op = String(args.op || "get");
    const name = String(args.name ?? "");
    if (!NAME.test(name)) throw new Error(t("שם לא תקין: {0}", name.slice(0, 40)));
    const all = await readSecrets(ctx.appId);
    const has = Object.prototype.hasOwnProperty.call(all, name);
    if (op === "get") return has ? all[name] : null;
    if (op === "set") all[name] = String(args.value ?? "");
    else if (op === "remove") delete all[name];
    else throw new Error(t("פעולה לא מוכרת: {0}", op));
    if (!Object.keys(all).length) {
      await removeAppSecrets(ctx.appId);
      return true;
    }
    const text = JSON.stringify(all);
    if (text.length > MAX_SECRETS) throw new Error(t("יותר מדי מידע לשמירה מוצפנת"));
    const SS = secureStore();
    await SS.setItemAsync(secretsKey(ctx.appId), text, options(SS));
    return true;
  };
  const next = turn.then(run, run);
  turn = next.catch(() => {});
  return next;
}
