/**
 * The packages of one app, on its page: npm for JavaScript and React, PyPI
 * for Python. Finding one by name, choosing a version, updates, installing
 * what the code already imports, files (.tgz, .patch), and what waits for a
 * build. All of the installing is in appInstall.js; onChange saves the list.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { darkTheme as T, themedStyles, flip } from "../../shared/theme.js";
import { t } from "../../shared/i18n";
import { pickPackageFiles } from "./miniAppFiles.js";
import { cleanPatches } from "./miniApps.js";
import { installPackage, parsePatches, npmGetter, sizeOf, buildListText, searchNpm, lockOf } from "./packages.js";
import { loadAppPackages, saveAppPackages, packageList } from "./appPackages.js";
import { nativeVersions } from "./native/nativeBridge.js";
import { appLang, neededBy, removeNpm, removePython, unlisted, updatesOf, versionsOf } from "./appInstall.js";
import { screenPace } from "../jobs/pace.js";
import { isLive, needsUser } from "../jobs/queue.js";
import { useJob, useJobEnd } from "../jobs/jobs.js";
import { appKey, installPackages, said } from "../jobs/appJobs.js";
import { JobLine } from "../jobs/JobsScreen.js";

const compact = (n) => (n >= 1e6 ? `${Math.round(n / 1e5) / 10}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
const safePatches = (text) => {
  try {
    return parsePatches([text]);
  } catch (e) {
    return {};
  }
};

const Row = ({ icon, label, sub, onPress, color, right, last }) => (
  <TouchableOpacity style={[styles.row, !last && styles.rowBorder]} onPress={onPress} disabled={!onPress}>
    {icon ? <Ionicons name={icon} size={20} color={color || T.accent} /> : null}
    <View style={{ flex: 1 }}>
      <Text style={[styles.rowLabel, color ? { color } : null]} numberOfLines={1}>{label}</Text>
      {sub ? <Text style={styles.sub} numberOfLines={3}>{sub}</Text> : null}
    </View>
    {right || null}
  </TouchableOpacity>
);
const Cross = ({ label, onPress }) => (
  <TouchableOpacity onPress={onPress} hitSlop={8} accessibilityLabel={label}>
    <Ionicons name="close-circle" size={20} color={T.textMuted} />
  </TouchableOpacity>
);

export default function PackagesCard({ app, onChange }) {
  const lang = appLang(app);
  const python = lang === "python";
  const [kind, setKind] = useState(python ? "py" : "npm");
  const [pkgs, setPkgs] = useState(null);
  const [needs, setNeeds] = useState([]);
  const [imports, setImports] = useState([]);
  const [spec, setSpec] = useState("");
  const [found, setFound] = useState(null); // search results
  const [choosing, setChoosing] = useState(null); // { kind, name, list }
  const [updates, setUpdates] = useState(null);
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null);
  useEffect(() => {
    let live = true;
    loadAppPackages(app.id).then((p) => live && setPkgs({ ...p }));
    // It reads the code in pieces, and after it unlisted() answers at once.
    neededBy(app, appLang(app), { pace: screenPace })
      .then((n) => live && (setNeeds(n), setImports(unlisted(app))))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [app.id, app.packagesAt, app.packages, app.pyPackages, app.modules, app.layout]);

  const manifest = app.packages || {};
  const py = app.pyPackages || {};
  const pyLock = app.packageLock?.py || {};
  const patches = app.patches || [];
  const native = useMemo(() => nativeVersions(), []);
  const nativeWanted = app.nativePackages || {};
  const waiting = Object.fromEntries(Object.entries(nativeWanted).filter(([n]) => !native[n]));

  const run = async (label, fn) => {
    if (busy || working) return;
    setBusy(label);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setNote({ error: String(e?.message || e) });
    } finally {
      setBusy(null);
    }
  };
  // Installing is a download (jobs/): it goes on when this page closes.
  const job = useJob(appKey(app.id));
  const working = isLive(job);
  const asked = useRef(null); // what was pressed here: { which } for one package
  useJobEnd(appKey(app.id), ({ value: r }) => {
    const one = asked.current;
    asked.current = null;
    if (!r?.patch) return; // stopped, or failed: its line says why
    onChange(r.patch);
    if (one) {
      setSpec("");
      setFound(null);
      setChoosing(null);
      setUpdates((u) => (u ? Object.fromEntries(Object.entries(u).filter(([k]) => k !== `${one.which}:${r.name}`)) : u));
    }
    setNote(r.failed?.length ? { error: r.failed.join("\n") } : { ok: said(r) || t("כל החבילות הותקנו") });
  });
  const install = (args, one = null) => {
    if (busy || working) return;
    asked.current = one;
    setNote(null);
    installPackages(app, args);
  };
  const add = (which, spec) => install({ op: which, spec }, { which });
  const all = () => install({ op: "needed" });
  const addImports = () => install({ op: "offers", offers: imports });
  const search = () =>
    run(t("מחפש…"), async () => {
      const list = await searchNpm((u, o) => fetch(u, o), spec);
      setFound(list);
      if (!list.length) setNote({ error: t("לא נמצאו חבילות") });
    });
  const choose = (which, name) =>
    run(t("מחפש…"), async () => {
      if (choosing?.name === name) return setChoosing(null);
      setChoosing({ kind: which, name, list: await versionsOf(which, name) });
    });
  const look = () =>
    run(t("מחפש…"), async () => {
      const u = await updatesOf(app);
      setUpdates(u);
      if (!Object.keys(u).length) setNote({ ok: t("כל החבילות מעודכנות") });
    });
  const remove = (which, name) => run(name, async () => onChange(which === "py" ? removePython(app, name) : await removeNpm(app, name)));
  const copyBuildList = async () => {
    const text = buildListText(waiting);
    try {
      await require("expo-clipboard").setStringAsync(text);
      setNote({ ok: t("הועתק: {0}. מדביקים בתיבה native_packages כשמתחילים בנייה.", text) });
    } catch (e) {
      setNote({ ok: text });
    }
  };
  const fromFiles = () =>
    run(t("מתקין…"), async () => {
      const files = await pickPackageFiles();
      let next = pkgs || {};
      let nextManifest = manifest;
      let nextPatches = patches;
      const done = [];
      for (const f of files.filter((x) => x.text !== undefined)) {
        parsePatches([f.text]); // says now if it isn't a patch for a package
        nextPatches = cleanPatches([...nextPatches.filter((p) => p.name !== f.name), { name: f.name, text: f.text }]);
        done.push(f.name);
      }
      for (const f of files.filter((x) => x.bytes)) {
        const r = await installPackage(null, next, npmGetter((u, o) => fetch(u, o)), { bytes: f.bytes }, { pace: screenPace, patches: parsePatches(nextPatches.map((p) => p.text)) });
        next = r.packages;
        nextManifest = { ...nextManifest, [r.name]: r.packages[r.name].version };
        done.push(`${r.name} ${r.packages[r.name].version}`);
      }
      if (!done.length) throw new Error(t("בוחרים קובץ ‎.tgz (חבילה) או ‎.patch (תיקון)"));
      await saveAppPackages(app.id, next, screenPace);
      onChange({ packages: nextManifest, patches: nextPatches, packageLock: { ...(app.packageLock || {}), npm: lockOf(next) }, packagesAt: Date.now() });
      setNote({ ok: t("נוסף: {0}", done.join(", ")) });
    });

  const users = packageList(pkgs || {}).filter((p) => p.user);
  const deps = Object.keys(pkgs || {}).length - users.length;
  const missing = new Set(needs.map((n) => n.name));
  const versions = (which, name) =>
    choosing && choosing.kind === which && choosing.name === name ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.versions}>
        {choosing.list.map((v) => (
          <TouchableOpacity key={v} style={styles.version} onPress={() => add(which, which === "py" ? `${name}==${v}` : `${name}@${v}`)}>
            <Text style={styles.versionText}>{v}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    ) : null;
  const packageRow = (which, name, range, have) => {
    const newer = updates?.[`${which}:${name}`];
    return (
      <View key={`${which}:${name}`}>
        <Row
          icon={which === "py" ? "logo-python" : "cube-outline"}
          label={name}
          sub={have ? (newer ? t("{0} מותקנת, יש {1}", have, newer) : t("{0} מותקנת (ביקשה {1})", have, range)) : t("לא מותקנת (ביקשה {0})", range)}
          color={have ? undefined : T.red}
          onPress={() => choose(which, name)}
          right={
            <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
              {newer ? (
                <TouchableOpacity onPress={() => add(which, which === "py" ? `${name}==${newer}` : `${name}@^${newer}`)} hitSlop={8}>
                  <Text style={styles.link}>{t("עדכון")}</Text>
                </TouchableOpacity>
              ) : null}
              <Cross label={t("הסרת {0}", name)} onPress={() => remove(which, name)} />
            </View>
          }
        />
        {versions(which, name)}
      </View>
    );
  };

  return (
    <>
      <Text style={styles.groupTitle}>{t("חבילות")}</Text>
      <Text style={styles.hint}>
        {t("חבילות מ-npm (JavaScript, React) ומ-PyPI (Python). בית מוריד רק כשלוחצים, בודק את החתימה של כל קובץ, ואחר כך הכל עובד בלי אינטרנט ובלי בנייה. לוחצים על חבילה כדי לבחור גרסה.")}
      </Text>
      <View style={styles.card}>
        {Object.entries(manifest).map(([name, range]) => packageRow("npm", name, range, missing.has(name) ? null : pkgs?.[name]?.version))}
        {Object.entries(py).map(([name, range]) => packageRow("py", name, range, missing.has(name) ? null : pyLock[name]?.version))}
        {app.pyFull && !Object.keys(py).length ? <Row icon="logo-python" label={t("Python המלאה")} sub={t("האפליקציה רצה ב-Python 3.14 ולא בקטנה שבתוך בית")} right={<Cross label={t("הסרת {0}", "Python")} onPress={() => onChange({ pyFull: false, packagesAt: Date.now() })} />} /> : null}
        {Object.entries(nativeWanted).map(([name, range]) => (
          <Row
            key={`n-${name}`}
            icon="hardware-chip-outline"
            label={name}
            sub={native[name] ? t("Swift/Kotlin: בגרסה הזו ({0})", native[name]) : t("Swift/Kotlin: מחכה לבנייה הבאה (ביקשה {0})", range)}
            color={native[name] ? undefined : T.orange || T.red}
            right={
              <Cross
                label={t("הסרת {0}", name)}
                onPress={() => {
                  const n = { ...nativeWanted };
                  delete n[name];
                  onChange({ nativePackages: n });
                }}
              />
            }
          />
        ))}
        {Object.keys(waiting).length ? <Row icon="copy-outline" color={T.accent} label={t("העתקת הרשימה לבנייה ({0})", Object.keys(waiting).length)} onPress={copyBuildList} /> : null}
        {deps > 0 ? <Row icon="git-branch-outline" label={t("ועוד {0} חבילות שהן צריכות", deps)} sub={t("{0} KB בסך הכל", Math.round(sizeOf(pkgs) / 1024))} /> : null}
        {needs.length ? <Row icon="cloud-download-outline" color={T.accent} label={t("התקנת מה שחסר ({0})", needs.length)} sub={needs.map((n) => n.label).slice(0, 6).join(", ")} onPress={all} /> : null}
        {imports.length ? <Row icon="sparkles-outline" color={T.accent} label={t("התקנת מה שהקוד מייבא ({0})", imports.length)} sub={imports.map((n) => n.label).slice(0, 6).join(", ")} onPress={addImports} /> : null}
        {users.length || Object.keys(py).length ? <Row icon="refresh-outline" label={t("בדיקת עדכונים")} onPress={look} /> : null}
        <View style={{ padding: 12, gap: 8 }}>
          {python ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {[["py", "PyPI (Python)"], ["npm", "npm"]].map(([k, label]) => (
                <TouchableOpacity key={k} onPress={() => (setKind(k), setFound(null))} style={[styles.version, kind === k && { backgroundColor: T.accent }]}>
                  <Text style={[styles.versionText, kind === k && { color: "#fff" }]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          <View style={flip({ flexDirection: "row-reverse", alignItems: "center", gap: 8 })}>
            <TextInput
              style={styles.input}
              value={spec}
              onChangeText={setSpec}
              placeholder={kind === "py" ? "numpy" : "date-fns@^4"}
              placeholderTextColor={T.textPlaceholder}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => spec.trim() && add(kind, spec)}
              accessibilityLabel={t("שם החבילה")}
            />
            {kind === "npm" ? (
              <TouchableOpacity style={[styles.smallBtn, styles.smallBtnAlt, (!spec.trim() || busy || working) && { opacity: 0.5 }]} onPress={() => spec.trim() && search()} accessibilityLabel={t("חיפוש")}>
                <Ionicons name="search" size={16} color={T.accent} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={[styles.smallBtn, (!spec.trim() || busy || working) && { opacity: 0.5 }]} onPress={() => spec.trim() && add(kind, spec)}>
              <Text style={styles.smallBtnText}>{t("התקנה")}</Text>
            </TouchableOpacity>
          </View>
          {working || needsUser(job) ? <JobLine jobKey={appKey(app.id)} /> : null}
          {working ? <Text style={styles.sub}>{t("אפשר לצאת מכאן, וזה ימשיך.")}</Text> : null}
          {busy ? (
            <View style={flip({ flexDirection: "row-reverse", gap: 8, alignItems: "center" })}>
              <ActivityIndicator size="small" />
              <Text style={styles.sub}>{busy}</Text>
            </View>
          ) : null}
        </View>
        {(found || []).map((r) => (
          <View key={`f-${r.name}`}>
            <Row
              icon="cube-outline"
              label={`${r.name} ${r.version}`}
              sub={[r.about, r.weekly ? t("{0} הורדות בשבוע", compact(r.weekly)) : null].filter(Boolean).join("\n")}
              onPress={() => choose("npm", r.name)}
              right={
                <TouchableOpacity onPress={() => add("npm", r.name)} hitSlop={8}>
                  <Text style={styles.link}>{t("התקנה")}</Text>
                </TouchableOpacity>
              }
            />
            {manifest[r.name] ? null : versions("npm", r.name)}
          </View>
        ))}
        {patches.map((p) => (
          <Row
            key={p.name}
            icon="bandage-outline"
            label={p.name}
            sub={t("תיקון לחבילות: {0}", Object.keys(safePatches(p.text)).join(", ") || "?")}
            right={<Cross label={t("הסרת {0}", p.name)} onPress={() => onChange({ patches: patches.filter((x) => x.name !== p.name), packagesAt: Date.now() })} />}
          />
        ))}
        <Row icon="folder-open-outline" label={t("מקובץ: חבילה (.tgz) או תיקון (.patch)")} onPress={fromFiles} last />
      </View>
      {note ? <Text style={[styles.hint, { color: note.error ? T.red : T.green, marginTop: 6 }]} selectable>{note.error || note.ok}</Text> : null}
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    groupTitle: { fontSize: 13, fontWeight: "700", color: T.textSecondary, textAlign: "right", marginTop: 8 },
    hint: { fontSize: 12, color: T.textSecondary, textAlign: "right", lineHeight: 17 },
    card: { backgroundColor: T.cardBg, borderRadius: T.radiusMd, borderWidth: 1, borderColor: T.border, overflow: "hidden" },
    row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 11, minHeight: 48 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    rowLabel: { fontSize: 15, color: T.text, textAlign: "right" },
    sub: { fontSize: 12, color: T.textSecondary, textAlign: "right" },
    input: { flex: 1, minWidth: 0, backgroundColor: T.inputBg, borderRadius: 10, padding: 10, color: T.text, fontSize: 15, textAlign: "left" },
    smallBtn: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: T.accent, flexShrink: 0 },
    smallBtnAlt: { backgroundColor: T.accentLight },
    smallBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
    link: { color: T.accent, fontWeight: "700", fontSize: 14 },
    versions: { gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
    version: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: T.inputBg },
    versionText: { color: T.text, fontSize: 13 },
  }),
);
