/**
 * What an app must not keep in its store, like a sign-in it got from a
 * server: api.secrets, and expo-secure-store for a React app.
 *
 * Each secret is an entry of its own in the phone's secure storage (Keychain
 * on the iPhone, Keystore on Android), under the app's id. So it is not in
 * backups, not in the app's folder and not in an app that is shared. The id
 * comes from בית and not from the app's request, so an app reaches only its
 * own secrets, and deleting the app deletes them.
 *
 * (An app the user gave "direct access to the phone" calls the phone itself:
 * no rule kept here can stand between it and the phone's own storage.)
 */
import { Platform } from "react-native";
import { t } from "../../shared/i18n";

export const MAX_SECRETS = 50;
/** Of one secret, in UTF-8: what expo-secure-store promises to keep. */
export const MAX_SECRET_BYTES = 2048;
const NAME = /^[\w.-]{1,100}$/;

/**
 * An app's id has no dot in it, so what comes before the first dot is always
 * the app: "a" with the name "b.c" can't meet "a.b" with the name "c". Pure.
 */
function cleanAppId(appId) {
  const id = String(appId ?? "");
  if (!/^[\w-]{1,60}$/.test(id)) throw new Error(t("רק אפליקציה שמורה יכולה לעשות את זה"));
  return id;
}
/** Where one secret is kept, and where the list of an app's names is. Pure. */
export const secretKey = (appId, name) => `bayit.app-secret.${cleanAppId(appId)}.${name}`;
export const secretNamesKey = (appId) => `bayit.app-secret-names.${cleanAppId(appId)}`;

const byteLength = (text) => unescape(encodeURIComponent(text)).length;

function secureStore() {
  try {
    const SS = Platform.OS === "web" ? null : require("expo-secure-store");
    if (SS?.getItemAsync) return SS;
  } catch {}
  return null;
}
function needStore() {
  const SS = secureStore();
  if (!SS) throw new Error(t("אין כאן שמירה מוצפנת"));
  return SS;
}
// Never leaves this phone, not even in the phone's own backup.
const options = (SS) => ({ keychainAccessible: SS.WHEN_UNLOCKED_THIS_DEVICE_ONLY });

async function readNames(SS, appId) {
  try {
    const list = JSON.parse((await SS.getItemAsync(secretNamesKey(appId), options(SS))) || "[]");
    return Array.isArray(list) ? list.filter((n) => typeof n === "string" && NAME.test(n)) : [];
  } catch {
    return [];
  }
}
async function writeNames(SS, appId, names) {
  if (names.length) await SS.setItemAsync(secretNamesKey(appId), JSON.stringify(names), options(SS));
  else await SS.deleteItemAsync(secretNamesKey(appId), options(SS));
}

// Two changes at once could lose a name from the list: each waits for the one before.
let turn = Promise.resolve();
function inTurn(run) {
  const next = turn.then(run, run);
  turn = next.catch(() => {});
  return next;
}

/** Forgets every secret of an app (when it is deleted). */
export function removeAppSecrets(appId) {
  return inTurn(async () => {
    const SS = secureStore();
    if (!SS) return;
    for (const name of await readNames(SS, appId)) await SS.deleteItemAsync(secretKey(appId, name), options(SS));
    await writeNames(SS, appId, []);
  });
}

/** api.secrets.get / set / remove / available, from an app. ctx.appId is the app that asks. */
export async function secretsRequest(args, ctx) {
  const op = String(args.op || "get");
  if (op === "available") return !!secureStore();
  const appId = cleanAppId(ctx.appId);
  const name = String(args.name ?? "");
  if (!NAME.test(name)) throw new Error(t("שם לא תקין: {0}", name.slice(0, 40)));
  return inTurn(async () => {
    const SS = needStore();
    const key = secretKey(appId, name);
    if (op === "get") return SS.getItemAsync(key, options(SS));
    const names = await readNames(SS, appId);
    if (op === "set") {
      const value = String(args.value ?? "");
      if (byteLength(value) > MAX_SECRET_BYTES) throw new Error(t("יותר מדי מידע לשמירה מוצפנת (עד {0} תווים)", MAX_SECRET_BYTES));
      if (!names.includes(name)) {
        if (names.length >= MAX_SECRETS) throw new Error(t("יותר מדי סודות לאפליקציה אחת ({0})", MAX_SECRETS));
        // The name first: a secret whose name isn't in the list would outlive its app.
        await writeNames(SS, appId, [...names, name]);
      }
      await SS.setItemAsync(key, value, options(SS));
      return true;
    }
    if (op === "remove") {
      await SS.deleteItemAsync(key, options(SS));
      await writeNames(SS, appId, names.filter((n) => n !== name));
      return true;
    }
    throw new Error(t("פעולה לא מוכרת: {0}", op));
  });
}
