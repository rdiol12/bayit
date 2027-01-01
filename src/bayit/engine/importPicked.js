/** Files that the user picked, as apps. Pure. */
import { appsFromFiles, cleanModuleName, langFromFileName } from "./miniApps.js";
import { isKnownBlockType } from "./registry.js";
import { t } from "../../shared/i18n/index.js";

/**
 * Picked or opened files (see readOutsideFile) into new apps. With
 * intoApp, loose code files are returned as modules for the open app.
 */
export function importPicked(picked, { intoApp = false, now = Date.now() } = {}) {
  const apps = [];
  const modules = [];
  const problems = [];
  const loose = [];
  for (const f of picked) {
    if (f.zip) {
      const r = appsFromFiles(f.files, { name: f.name.replace(/\.zip$/i, ""), isKnownType: isKnownBlockType, now: now + apps.length });
      apps.push(...r.apps);
      problems.push(...r.problems.map((p) => `${p.file}: ${t(p.message)}`));
      if (!r.apps.length) modules.push(...r.modules);
      if (!r.apps.length && !r.modules.length && !r.problems.length) problems.push(t("{0}: אין בו אפליקציה", f.name));
    } else loose.push(f);
  }
  if (loose.length) {
    if (intoApp) {
      // Code goes into the open app; app files still become apps.
      for (const f of loose) {
        const lang = langFromFileName(f.name);
        if (lang) modules.push({ name: cleanModuleName(f.name), lang, code: f.text });
      }
      const r = appsFromFiles(loose.filter((f) => !langFromFileName(f.name)), { isKnownType: isKnownBlockType, now: now + apps.length });
      apps.push(...r.apps);
      problems.push(...r.problems.map((p) => `${p.file}: ${t(p.message)}`));
    } else {
      const r = appsFromFiles(loose, { isKnownType: isKnownBlockType, now: now + apps.length });
      apps.push(...r.apps);
      modules.push(...r.modules);
      problems.push(...r.problems.map((p) => `${p.file}: ${t(p.message)}`));
    }
  }
  for (const a of apps) {
    if (a.name === "אפליקציה חדשה") a.name = t(a.name);
  }
  return { apps, modules, problems };
}

/** What in the picked files stayed out, in words, or null. */
export function leftOut(picked) {
  const names = picked.flatMap((f) => f.left || []).map((n) => n.split("/").pop());
  if (!names.length) return null;
  return t("קבצים שלא נכנסו, כי הם גדולים מדי או מסוג שבית לא לוקחת: {0}", names.length > 8 ? `${names.slice(0, 8).join(", ")} (+${names.length - 8})` : names.join(", "));
}
