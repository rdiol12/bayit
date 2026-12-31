/**
 * בית's code as a file: picking one, fetching the newest from GitHub, and
 * sharing this one. What is inside is decided in core.js.
 */
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { base64ToBytes } from "../engine/miniAppFiles.js";
import { isComparable, isNative, isSource, projectRoot, shareFiles } from "./core.js";
import { bulkyFiles, nativeParts, ownSources } from "./store.js";
import { t } from "../../shared/i18n";

/** The project this app is built from. A copy of the project puts its own address here. */
export const REPO_ZIP = "https://github.com/rdiol12/bayit/archive/refs/heads/main.zip";

const MAX_FILE = 8 * 1024 * 1024;
const MAX_FILES = 3000;

/** The files of a zip that matter here: { path: text }, without the folder they are in. */
export function readProjectZip(bytes) {
  const names = [];
  unzipSync(bytes, { filter: (f) => (names.push(f.name), false) });
  const root = projectRoot(names.filter((n) => !/(^|\/)(__MACOSX|node_modules)\//.test(n)));
  if (root === null) return {};
  let count = 0;
  const wanted = (name) => {
    if (!name.startsWith(root)) return false;
    const p = name.slice(root.length);
    return p === "bayit.json" || isSource(p) || (isNative(p) && isComparable(p));
  };
  const out = unzipSync(bytes, { filter: (f) => wanted(f.name) && f.originalSize <= MAX_FILE && ++count <= MAX_FILES });
  return Object.fromEntries(Object.keys(out).map((n) => [n.slice(root.length), strFromU8(out[n])]));
}

const bytesOf = async (uri) => base64ToBytes(await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 }));

export const readProjectFile = async (uri) => readProjectZip(await bytesOf(uri));

/** Lets the user pick a file: { name, files }, or null when canceled. */
export async function pickProjectFile() {
  const result = await DocumentPicker.getDocumentAsync({ type: ["application/zip", "public.zip-archive", "*/*"], copyToCacheDirectory: true });
  if (result.canceled) return null;
  const a = (result.assets || [result])[0];
  let files;
  try {
    files = await readProjectFile(a.uri);
  } catch {
    throw new Error(t("הקובץ לא נקרא: צריך קובץ zip של הקוד של בית"));
  }
  return { name: a.name || "", files };
}

/** The newest code from the project's page: { name, files }. */
export async function fetchProject() {
  const to = `${FileSystem.cacheDirectory}bayit-main.zip`;
  try {
    const res = await FileSystem.downloadAsync(REPO_ZIP, to);
    if (res.status !== 200) throw new Error(String(res.status));
    return { name: "GitHub", files: await readProjectFile(to) };
  } catch (e) {
    throw new Error(t("ההורדה מ-GitHub לא הצליחה ({0})", String(e?.message || e)));
  } finally {
    FileSystem.deleteAsync(to, { idempotent: true }).catch(() => {});
  }
}

const bytesToBase64 = (bytes) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return globalThis.btoa(bin);
};

/** בית as a zip: its code with these changes, and nothing else (shareFiles). */
export function projectZip(edits, now = new Date()) {
  const files = shareFiles({ base: ownSources(), bulky: bulkyFiles(), edits, native: nativeParts(), now });
  return zipSync(Object.fromEntries(Object.entries(files).map(([p, text]) => [`bayit/${p}`, strToU8(text)])), { level: 6 });
}

export async function shareProject(edits, now = new Date()) {
  if (!(await Sharing.isAvailableAsync())) throw new Error(t("אין אפשרות לשתף במכשיר הזה"));
  const path = `${FileSystem.cacheDirectory}bayit-${now.toISOString().slice(0, 10)}.zip`;
  await FileSystem.writeAsStringAsync(path, bytesToBase64(projectZip(edits, now)), { encoding: FileSystem.EncodingType.Base64 });
  await Sharing.shareAsync(path, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: t("שיתוף בית") });
}
