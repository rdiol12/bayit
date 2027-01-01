/**
 * What the store's answers mean, in words. Talking to it is in api.js, a part
 * that comes ready-made.
 */
import { t } from "../../shared/i18n";

export const MAX_SENT = 8 * 1024 * 1024; // the store takes no more

export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.offline = code === "offline" || code === "busy"; // worth another try as it is (jobs/pace.js)
  }
}

/** Why a letter didn't go out. */
const mailWords = {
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
  mail_failed: (why) => (mailWords[why] || (() => t("המייל לא נשלח. אפשר לנסות שוב עוד מעט.")))(),
  wrong_invite: () => t("ההזמנה לא נכונה, נגמרה או שכבר השתמשו בה."),
  upload_not_you: () => t("מנהל החנות כיבה העלאות לחשבון הזה."),
  account_stays: () => t("אי אפשר למחוק את החשבון הזה."),
  rooms_not_you: () => t("מנהל החנות כיבה משחקים לחשבון הזה."),
};
export const errorOf = (code, detail) => new StoreError(code, `${(words[code] || (() => t("משהו השתבש בחנות. אפשר לנסות שוב.")))(String(detail || ""))}${detail && (code === "unknown_part" || code === "bad_app") ? ` (${String(detail).slice(0, 60)})` : ""}`);
