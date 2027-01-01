/**
 * Which בית this is, and what is new in it. To release an update, raise
 * `version` and write what changed: the rest happens by itself (updates.js).
 *
 * Plain data only, because the script that packs an update reads it too.
 *   withoutBuild: true   the update works on phones whose build has other
 *                        native parts. Without it they are told to install.
 */
export const RELEASE = {
  version: "2.1.3",
  notes: {
    he: ["לחיצה ארוכה על אפליקציה פותחת תפריט: הוספה למסך הבית, שינוי שם, עדכון מקובץ, שיתוף, מחיקה ועוד", "החיבור לחנות הוא חלק סגור: הוא לא מופיע בעורך הקוד, בחיפוש ובשיתוף של בית. כל שאר הקוד נשאר פתוח לשינוי", "לא צריך להתחבר שוב לחנות"],
    en: ["Hold an app for a menu: add to the home screen, rename, update from a file, share, delete and more", "The connection to the store is a closed part: it isn't in the code editor, its search or a shared copy of Bayit. All the rest stays open to change", "No need to sign in to the store again"],
  },
  withoutBuild: false,
};
