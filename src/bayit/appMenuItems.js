/**
 * What is in the menu that a long press on an app opens (AppMenu.js). Pure.
 *
 * Every app gets it from בית itself: one made here, one from a file, from the
 * store or from a QR code, old or new. A row shows only when the place that
 * opened the menu can do it (`act` has it), so the same menu works on בית's
 * home screen and in "my apps".
 *
 * A menu is { title, note, groups }, and a row in a group is one of:
 *   { key, icon, label, onPress, on?, danger? }   on: a check mark beside it
 *   { key, icon, label, rows }                    opens more rows in its place
 *   { key, icon, label, rename: { value, hint, onSave } }
 */
import { t, appName } from "../shared/i18n";

/** The longest name an app can have (the same as in its page). */
export const NAME_LIMIT = 40;

/** A typed name, ready to be saved, or null when there is nothing to change. */
export function cleanAppName(typed, now) {
  const name = String(typed || "").replace(/\s+/g, " ").trim().slice(0, NAME_LIMIT).trim();
  return name && name !== now ? name : null;
}

// Keeps the rows that can be done, and the groups that have any.
const tidy = (groups) => groups.map((g) => g.filter((r) => r && (r.onPress || r.rows?.length || r.rename?.onSave))).filter((g) => g.length);

/** The rows that lead out of בית or in from outside it: the same for every kind of app. */
const outside = (act, isStart) => [
  { key: "home", icon: "phone-portrait-outline", label: t("הוספה למסך הבית"), onPress: act.home },
  { key: "widget", icon: "grid-outline", label: t("הוספת ווידג׳ט"), onPress: act.widget },
  { key: "start", icon: "flash-outline", label: t("לפתוח ישר כש{0} נפתח", appName()), onPress: act.start, on: !!isStart },
];

/** An app the user made, loaded or added. */
export function appMenu(app, { isStart, onHome, storeOn } = {}, act = {}) {
  const fromStore = app.store?.id;
  return {
    title: app.name || t("אפליקציה"),
    note: fromStore && !app.store.mine && app.store.by ? t("מהחנות, מאת {0}", app.store.by) : null,
    groups: tidy([
      [{ key: "open", icon: "play-outline", label: t("פתיחה"), onPress: act.open }],
      outside(act, isStart),
      [
        { key: "edit", icon: "create-outline", label: t("עריכה"), onPress: act.edit },
        {
          key: "rename",
          icon: "text-outline",
          label: t("שינוי שם"),
          rename: {
            value: app.name || "",
            hint: onHome ? t("השם שמתחת לאייקון במסך הבית של הטלפון לא ישתנה.") : null,
            onSave: act.rename,
          },
        },
        { key: "update", icon: "cloud-download-outline", label: t("עדכון מקובץ"), onPress: act.update },
        {
          key: "share",
          icon: "share-outline",
          label: t("שיתוף"),
          rows: [
            { key: "file", icon: "document-outline", label: t("שיתוף האפליקציה בקובץ"), onPress: act.file },
            { key: "qr", icon: "qr-code-outline", label: t("שיתוף בקוד QR"), onPress: act.qr },
          ].filter((r) => r.onPress),
        },
        storeOn
          ? { key: "store", icon: fromStore ? "storefront-outline" : "cloud-upload-outline", label: fromStore ? t("העמוד בחנות") : t("העלאה לחנות"), onPress: act.store }
          : null,
      ],
      [{ key: "remove", icon: "trash-outline", label: t("מחיקה"), danger: true, onPress: act.remove }],
    ]),
  };
}

/** The salary app: part of בית, so it can't be renamed, shared or deleted. */
export const salaryMenu = ({ isStart } = {}, act = {}) => ({
  title: t("שכר"),
  note: t("חלק מ{0}", appName()),
  groups: tidy([
    [{ key: "open", icon: "play-outline", label: t("פתיחה"), onPress: act.open }],
    outside(act, isStart),
    [{ key: "settings", icon: "settings-outline", label: t("הגדרות"), onPress: act.settings }],
  ]),
});

/** An iPhone app from an .ipa file. */
export function ipaMenu(app, act = {}, note = null) {
  const back = app.backButton !== false;
  return {
    title: app.name || t("אפליקציה"),
    note: note || t("אפליקציית iPhone"),
    groups: tidy([
      [{ key: "open", icon: "play-outline", label: t("פתיחה"), onPress: act.open }],
      [{ key: "home", icon: "phone-portrait-outline", label: t("הוספה למסך הבית"), onPress: act.home }],
      [
        { key: "details", icon: "create-outline", label: t("פרטים ואייקון"), onPress: act.details },
        { key: "files", icon: "folder-open-outline", label: t("קבצים"), onPress: act.files },
        { key: "data", icon: "server-outline", label: t("המידע של האפליקציה"), onPress: act.data },
        { key: "export", icon: "share-outline", label: t("ייצוא כ-.ipa"), onPress: act.export },
        app.kind === "web"
          ? null
          : { key: "back", icon: "arrow-undo-outline", label: back ? t("הסתרת כפתור החזרה") : t("הצגת כפתור החזרה"), onPress: act.back },
      ],
      [{ key: "remove", icon: "trash-outline", label: t("מחיקה"), danger: true, onPress: act.remove }],
    ]),
  };
}
