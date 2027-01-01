/**
 * Which בית this is, and what is new in it. To release an update, raise
 * `version` and write what changed: the rest happens by itself (updates.js).
 *
 * Plain data only, because the script that packs an update reads it too.
 *   withoutBuild: true   the update works on phones whose build has other
 *                        native parts. Without it they are told to install.
 */
export const RELEASE = {
  version: "2.1.1",
  notes: {
    he: ["עדכון של בית בלחיצה אחת, עם מה שהשתנה ועם חזרה לגרסה הקודמת"],
    en: ["Update Bayit with one tap, see what changed, and go back to the version before"],
  },
  withoutBuild: false,
};
