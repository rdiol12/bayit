/**
 * Talking to the store, and keeping the sign-in.
 *
 * The password is sent once, when signing in, and never kept. What is kept is
 * a token, in the phone's encrypted storage (Keychain / Keystore), together
 * with the address it belongs to: it is never sent anywhere else.
 */
import { Platform } from "react-native";
import { t } from "../../shared/i18n";

const KEY = "bayit.store.session";
const MAX_ANSWER = 20 * 1024 * 1024;
export const MAX_SENT = 8 * 1024 * 1024; // the store takes no more

/** Is this text over the limit once it is sent (UTF-8)? */
const tooMuch = (s) => {
  if (s.length > MAX_SENT) return true;
  if (s.length * 3 <= MAX_SENT) return false;
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 || (c >= 0xd800 && c < 0xe000) ? 2 : 3;
  }
  return n > MAX_SENT;
};

const store = () => {
  try {
    return Platform.OS === "web" ? null : require("expo-secure-store");
  } catch {
    return null;
  }
};

/** { address, name, token }, or null. Only for this address. */
export async function loadSession(address) {
  try {
    const SS = store();
    const s = JSON.parse((await SS.getItemAsync(KEY, { keychainAccessible: SS.WHEN_UNLOCKED_THIS_DEVICE_ONLY })) || "null");
    return s && s.address === address && typeof s.token === "string" ? s : null;
  } catch {
    return null;
  }
}
export async function saveSession(session) {
  const SS = store();
  if (!SS) return;
  const options = { keychainAccessible: SS.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  if (session) await SS.setItemAsync(KEY, JSON.stringify(session), options);
  else await SS.deleteItemAsync(KEY, options);
}

export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.offline = code === "offline" || code === "busy"; // worth another try as it is (jobs/pace.js)
  }
}

/** Why a letter didn't go out, mostly for whoever connects the mailbox. */
const mailWords = {
  service: () => t("המייל לא נשלח. אפשר לנסות שוב עוד מעט."),
  settings: () => t("חסר פרט, או שמשהו לא כתוב נכון."),
  host: () => t("אין שרת מייל בשם הזה."),
  connection: () => t("שרת המייל לא עונה. בודקים את השם שלו ואת הפורט."),
  certificate: () => t("שרת המייל לא הוכיח שהוא מי שהוא אומר, ולכן לא התחברנו אליו."),
  no_encryption: () => t("שרת המייל לא מציע חיבור מוצפן, ולכן לא התחברנו אליו."),
  sign_in: () => t("שרת המייל לא קיבל את שם המשתמש או הסיסמה של התיבה."),
  sender: () => t("התיבה לא מורשית לשלוח מהכתובת הזו."),
  recipient: () => t("שרת המייל לא מקבל את הכתובת הזו."),
  limit: () => t("החנות שלחה היום את כל המיילים שמותר לה. אפשר לנסות מחר."),
};

/** What the store's answers mean, in words. */
const words = {
  offline: () => t("אין תשובה מהחנות. בודקים שיש אינטרנט ומנסים שוב."),
  not_a_store: () => t("בכתובת הזו אין חנות של בית."),
  sign_in: () => t("צריך להתחבר לחנות."),
  wrong_sign_in: () => t("השם או הסיסמה לא נכונים."),
  wrong_password: () => t("הסיסמה לא נכונה."),
  wrong_code: () => t("הקוד לא נכון, או שכבר השתמשו בו."),
  too_many_tries: () => t("יותר מדי ניסיונות. אפשר לנסות שוב עוד רבע שעה."),
  too_many: () => t("יותר מדי בקשות. אפשר לנסות שוב עוד מעט."),
  too_many_signups: () => t("נפתחו יותר מדי חשבונות. אפשר לנסות שוב מאוחר יותר."),
  too_many_uploads: () => t("העלית הרבה היום. אפשר להמשיך מחר."),
  too_many_apps: () => t("הגעת למספר האפליקציות שאפשר להעלות מחשבון אחד."),
  wait_for_owner: () => t("שלוש אפליקציות שלך כבר מחכות לאישור. אפשר להעלות עוד אחרי שיאשרו אותן."),
  your_space: () => t("נגמר המקום שלך בחנות. אפשר להסיר אפליקציה ישנה."),
  signups_closed: () => t("כרגע החנות לא פותחת חשבונות חדשים."),
  blocked: () => t("החשבון הזה נחסם בחנות."),
  bad_name: () => t("שם משתמש: 3 עד 20 אותיות באנגלית, ספרות או קו תחתון, ומתחיל באות."),
  name_taken: () => t("השם הזה כבר תפוס."),
  bad_password: () => t("סיסמה צריכה להיות באורך 10 תווים לפחות."),
  weak_password: () => t("הסיסמה הזו קלה מדי לניחוש. כדאי כמה מילים, בלי שם המשתמש."),
  no_app: () => t("האפליקציה הזו לא נמצאת בחנות."),
  no_app_name: () => t("לאפליקציה אין שם."),
  own_app: () => t("אי אפשר לסמן לייק לאפליקציה שלך."),
  not_yours: () => t("רק מי שהעלה את האפליקציה יכול לשנות אותה."),
  removed: () => t("האפליקציה הוסרה מהחנות על ידי מנהל החנות."),
  app_too_big: (mb) => t("האפליקציה גדולה מדי לחנות (עד {0} MB, עם התמונות והצלילים).", /^\d+$/.test(mb) ? mb : String(MAX_SENT / 1048576)),
  bad_app: () => t("החנות לא מקבלת את הקובץ של האפליקציה הזו."),
  unknown_part: () => t("יש באפליקציה חלק שהחנות עוד לא מכירה."),
  store_full: () => t("אין כרגע מקום בחנות."),
  no_room: () => t("המשחק הזה כבר נגמר, או שהקוד לא נכון."),
  room_full: () => t("כל המקומות במשחק הזה תפוסים."),
  wrong_game: () => t("הקוד הזה שייך למשחק אחר."),
  rooms_busy: () => t("יותר מדי משחקים פתוחים עכשיו. אפשר לנסות שוב עוד מעט."),
  too_many_rooms: () => t("כבר יש לך שלושה משחקים פתוחים."),
  rooms_off: () => t("המשחקים בין טלפונים כבויים בחנות הזו."),
  too_fast: () => t("המשחק שולח יותר מדי הודעות."),
  too_big: () => t("ההודעה של המשחק גדולה מדי."),
  elsewhere: () => t("המשחק נפתח בטלפון אחר עם אותו חשבון."),
  left: () => t("יצאת מהמשחק."),
  ended: () => t("המשחק נגמר."),
  busy: () => t("החנות עמוסה. אפשר לנסות שוב עוד רגע."),
  bad_email: () => t("המייל לא נראה תקין."),
  too_many_mails: () => t("נשלחו יותר מדי מיילים. אפשר לנסות שוב מאוחר יותר."),
  email_full: () => t("המייל הזה כבר מחובר לכמה חשבונות."),
  mail_off: () => t("החנות לא שולחת מיילים כרגע."),
  mail_failed: (why) => (mailWords[why] || mailWords.service)(),
  wrong_invite: () => t("ההזמנה לא נכונה, נגמרה או שכבר השתמשו בה."),
  upload_not_you: () => t("מנהל החנות כיבה העלאות לחשבון הזה."),
  rooms_not_you: () => t("מנהל החנות כיבה משחקים לחשבון הזה."),
  owner_stays: () => t("החשבון הזה מנהל את החנות, ולכן אי אפשר למחוק אותו."),
  not_allowed: () => t("רק מנהל החנות יכול לעשות את זה."),
};
const errorOf = (code, detail) => new StoreError(code, `${(words[code] || (() => t("משהו השתבש בחנות. אפשר לנסות שוב.")))(String(detail || ""))}${detail && (code === "unknown_part" || code === "bad_app") ? ` (${String(detail).slice(0, 60)})` : ""}`);

/** An answer that says how much of it came: onBytes(done, total), total null when the store doesn't say. */
const readWithProgress = (url, { method, headers, body, signal }, onBytes) =>
  new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    const stop = () => x.abort();
    const end = (fn, v) => {
      signal.removeEventListener?.("abort", stop);
      fn(v);
    };
    x.open(method, url);
    x.withCredentials = false;
    Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.onprogress = (e) => onBytes(e.loaded, e.lengthComputable && e.total > 0 ? e.total : null);
    x.onload = () => end(resolve, { res: { url: x.responseURL, status: x.status, ok: x.status >= 200 && x.status < 300 }, text: x.responseText });
    x.onerror = x.ontimeout = x.onabort = () => end(reject, new Error("network"));
    signal.addEventListener?.("abort", stop);
    x.send(body);
  });

/**
 * One request. path starts with "/v1/". With a body it is a POST. Resolves
 * with the answer; rejects with a StoreError whose message can be shown.
 */
export async function ask(address, path, { body, token, seconds = 20, signal, onBytes = null } = {}) {
  if (!address) throw errorOf("not_a_store");
  const base = `https://${address}`;
  const sent = body === undefined ? undefined : JSON.stringify(body);
  if (sent && tooMuch(sent)) throw errorOf("app_too_big");
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  signal?.addEventListener?.("abort", stop);
  const timer = setTimeout(stop, seconds * 1000);
  let res;
  let text;
  try {
    const request = {
      method: body === undefined ? "GET" : "POST",
      headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: sent,
      credentials: "omit",
      signal: ctrl.signal,
    };
    if (onBytes && typeof XMLHttpRequest === "function") ({ res, text } = await readWithProgress(base + path, request, onBytes));
    else {
      res = await fetch(base + path, request);
      text = await res.text();
    }
  } catch {
    throw errorOf("offline");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", stop);
  }
  // Sent on to another address: not the store the user chose.
  if (res.url && !res.url.startsWith(`${base}/`)) throw errorOf("not_a_store");
  let data = null;
  try {
    data = text.length <= MAX_ANSWER ? JSON.parse(text) : null;
  } catch {}
  if (!data || typeof data !== "object") throw errorOf(res.status >= 500 ? "offline" : "not_a_store");
  if (!res.ok) throw errorOf(String(data.error || ""), data.detail);
  return data;
}
