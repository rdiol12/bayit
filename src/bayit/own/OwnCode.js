/**
 * "הקוד של בית", from בית's settings: בית itself, treated like the apps
 * inside it. Share its code, load it from a file or from GitHub, change any
 * file, run it, and go back. How it works is in core.js.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Modal, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { t, appName } from "../../shared/i18n";
import { darkTheme as T, themedStyles } from "../../shared/theme.js";
import { MONO } from "../../shared/monoFont.js";
import CodeWorkspace from "../engine/editor/CodeWorkspace.js";
import { exportIndex, importProblems, lineCol, projectSuggestions } from "../engine/editor/codeNav.js";
import { CODE_COLORS } from "../engine/editor/codeTokens.js";
import { useScriptHost } from "../engine/scripts/ScriptHost.js";
import { isHidden, isModule, isSource, resolveFile, workletIn } from "./core.js";
import {
  cleanFile, compileSteps, dropEdits, editsAfterBuild, forgetFailure, hasPackage, inBuild, installEdits, ownEdits, ownSources, ownSourcesSteps, ownStatus, readEdits,
  restartBayit, runBuiltInCode, runPreviousCode, saveEdits,
} from "./store.js";
import { pickProjectFile, shareProject } from "./files.js";
import { bringUpdate, OWN_KEY, takeBrought } from "./bringUpdate.js";
import { inPieces } from "../jobs/pace.js";
import { isLive } from "../jobs/queue.js";
import { jobs, useJob } from "../jobs/jobs.js";
import { JobLine } from "../jobs/JobsScreen.js";

const SHOWN = 6;
const list = (names) => names.slice(0, SHOWN).join("\n") + (names.length > SHOWN ? `\n${t("ועוד {0}", names.length - SHOWN)}` : "");
const isMadeByScript = (p) => /\.generated\.js$/.test(p);
const canOpen = (p) => isModule(p) && !isMadeByScript(p) && !isHidden(p);

/** What is wrong with a changed file, in words. */
export function problemText(e) {
  const at = e.line ? `${e.path}:${e.line}` : e.path;
  if (e.kind === "worklet") return t("{0}: משתמש ב-{1}, ואת זה רק בנייה יכולה להכין", at, e.detail);
  if (e.kind === "loop") return t("{0}: לולאה שהטלפון לא יכול להכין. אפשר להוציא את מה שבתוכה לפונקציה", at);
  if (e.kind === "package") return t("{0}: החבילה {1} לא נמצאת בבנייה הזו", at, e.detail);
  if (e.kind === "file") return t("{0}: הקובץ {1} לא נמצא", at, e.detail);
  return `${at}: ${e.detail}`;
}

const Row = ({ icon, label, sub, onPress, color, last, testID }) => (
  <TouchableOpacity style={[styles.row, !last && styles.rowBorder]} onPress={onPress} disabled={!onPress} testID={testID}>
    <Ionicons name={icon} size={22} color={color || T.accent} />
    <View style={{ flex: 1 }}>
      <Text style={[styles.rowLabel, color ? { color } : null]}>{label}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  </TouchableOpacity>
);

// Names the code can use without making or importing them.
const GLOBALS = (
  "Array ArrayBuffer Atomics BigInt Boolean DataView Date Error EvalError Float32Array Float64Array Function Infinity Int16Array Int32Array Int8Array Intl JSON Map Math NaN Number Object " +
  "Promise Proxy RangeError ReferenceError Reflect RegExp Set SharedArrayBuffer String Symbol SyntaxError TypeError URIError Uint16Array Uint32Array Uint8Array Uint8ClampedArray WeakMap WeakRef WeakSet " +
  "decodeURI decodeURIComponent encodeURI encodeURIComponent escape eval isFinite isNaN parseFloat parseInt undefined unescape arguments globalThis global self window " +
  "console setTimeout clearTimeout setInterval clearInterval setImmediate clearImmediate requestAnimationFrame cancelAnimationFrame queueMicrotask performance " +
  "fetch Headers Request Response FormData Blob File FileReader URL URLSearchParams XMLHttpRequest WebSocket AbortController AbortSignal TextEncoder TextDecoder Event EventTarget " +
  "atob btoa structuredClone crypto navigator document location alert HermesInternal ErrorUtils process require module exports __DEV__ __dirname __filename"
).split(" ");

/** What is wrong with an import, in words. */
const importText = (p) =>
  p.kind === "file"
    ? t("הקובץ {0} לא נמצא", p.name)
    : p.kind === "package"
      ? t("החבילה {0} לא נמצאת בבנייה הזו", p.name)
      : p.kind === "default"
        ? t("ב-{0} אין export default", p.from)
        : t("{0} לא נמצא ב-{1}", p.name, p.from);
/** The place an error message names inside a changed file: { line, col }. */
const lineOfError = (error) => {
  const m = new RegExp(`${error.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:(\\d+):(\\d+)`).exec(`${error.message}\n${error.stack || ""}`);
  return m ? { line: Number(m[1]), col: Number(m[2]) } : { line: 1, col: 1 };
};

/** בית's own files in the code editor. What is typed goes into the changes by itself; `onRun` runs them. */
function Editor({ edits, start, onSave, onRun, canRun, onClose, work }) {
  const base = ownSources();
  const host = useScriptHost();
  const now = useRef(edits);
  now.current = edits;
  const texts = useMemo(() => {
    const out = {};
    for (const p of Object.keys({ ...base, ...edits }).sort()) if (canOpen(p)) out[p] = edits[p] ?? base[p];
    return out;
  }, [edits]);
  const names = Object.keys(texts).length;
  // After an update, "changed" is what the person changed, and not what the update brought.
  const saved = readEdits();
  const files = useMemo(() => {
    const mine = ownEdits({ ...saved, files: edits });
    return Object.keys(texts).map((path) => ({ path, lang: "jsx", changed: path in mine, canDelete: !(path in base) && !(path in (saved.release?.prints || {})) }));
  }, [edits, names]);
  const project = {
    read: (p) => texts[p] ?? null,
    resolve: (from, name) => resolveFile(from, name, (p) => p in texts || p in base || p in edits || inBuild(p)),
    hasPackage,
  };
  // What other files give, for suggestions: read once, a little after the editor opened.
  const index = useRef(null);
  useEffect(() => {
    const timer = setTimeout(() => (index.current = exportIndex(texts)), 900);
    return () => clearTimeout(timer);
  }, []);

  const save = (changes) => {
    const next = { ...now.current };
    for (const [path, text] of Object.entries(changes)) {
      if (base[path] === text) delete next[path];
      else next[path] = text;
    }
    now.current = next;
    onSave(next);
  };
  const check = (path, text) => {
    const out = importProblems(path, text, project).map((p) => ({ line: p.line, col: p.col, message: importText(p), severity: p.kind === "name" || p.kind === "default" ? "warning" : "error" }));
    const w = workletIn(text);
    if (w) out.push({ ...lineCol(text, w.index), message: t("{0}: רק בנייה יכולה להכין את זה", w.name), severity: "error" });
    return out;
  };
  const add = (name, dir) => {
    if (!name) return null;
    const file = /\.\w+$/.test(name) ? name : `${name}.js`;
    const path = file.startsWith("src/") ? file : `${dir || "src/bayit"}/${file.replace(/^\/+/, "")}`;
    if (!isSource(path) || !isModule(path) || isMadeByScript(path) || path.includes("..")) return { error: t("קובץ חדש של בית הוא קובץ .js בתוך src") };
    if (path in texts || path in base || isHidden(path) || inBuild(path)) return { error: t("כבר יש קובץ בשם הזה") };
    save({ [path]: "" });
    return { path };
  };

  return (
    <CodeWorkspace
      ref={work}
      title={t("הקבצים של בית")}
      files={files}
      read={(path) => texts[path] ?? null}
      original={(path) => cleanFile(saved, path)}
      all={() => texts}
      onWrite={save}
      check={check}
      pageCheck={{ check: true, names: true, globals: GLOBALS }}
      resolve={project.resolve}
      suggest={(path, text, pos) => projectSuggestions(path, text, pos, { index: index.current, resolve: project.resolve })}
      format={host ? async (text) => {
        const a = await host.run(text, { format: true, lang: "jsx" });
        return a.ok ? { text: a.formatted } : { error: a.error, line: a.line };
      } : null}
      onAdd={add}
      onDelete={(path) => {
        const { [path]: _gone, ...rest } = now.current;
        now.current = rest;
        onSave(rest);
      }}
      run={{ label: t("הרצה"), onPress: () => onRun(now.current), disabled: !canRun }}
      storeKey="code_workspace_bayit"
      start={start}
      onClose={onClose}
    />
  );
}

const Header = ({ left, onLeft, title, right, onRight }) => (
  <View style={styles.header}>
    <TouchableOpacity onPress={onLeft} hitSlop={10} style={styles.headerSide}>
      <Text style={styles.done}>{left}</Text>
    </TouchableOpacity>
    <Text style={styles.title} numberOfLines={1}>{title}</Text>
    <TouchableOpacity onPress={onRight} hitSlop={10} style={styles.headerSide} disabled={!onRight}>
      {right ? <Text style={[styles.done, { textAlign: "left" }]}>{right}</Text> : null}
    </TouchableOpacity>
  </View>
);

export default function OwnCode({ visible, onClose, importUri, onImported }) {
  const insets = useSafeAreaInsets();
  const [version, refresh] = useState(0);
  const [busy, setBusy] = useState(null);
  const [editor, setEditor] = useState(null); // open: { path?, line?, col? }
  const workspace = useRef(null);
  // The built-in code is opened once, in pieces, before anything here needs it.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (visible && !opened) inPieces(ownSourcesSteps()).then(() => setOpened(true));
  }, [visible, opened]);
  // Reading and comparing every change takes a moment: only after something changed.
  const status = useMemo(() => (visible && opened ? ownStatus() : null), [visible, opened, version]);
  const job = useJob(OWN_KEY);
  const again = () => refresh((n) => n + 1);

  /** Long work after the page had a moment to say what it does. */
  const work = async (label, fn) => {
    setBusy(label);
    await new Promise((r) => setTimeout(r, 60));
    try {
      return await fn();
    } catch (e) {
      Alert.alert(t("שגיאה"), String(e?.message || e));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const restart = async () => {
    await restartBayit();
  };

  /** Compiles, saves and opens בית again with these changes. */
  const run = (files, label, release) =>
    work(t("מכין את הקוד…"), async () => {
      const { modules, problems } = await inPieces(compileSteps(files));
      if (problems.length) {
        const first = problems[0];
        const there = canOpen(first.path);
        return Alert.alert(t("הקוד לא הופעל"), list(problems.map(problemText)), [
          { text: t("סגירה"), style: "cancel" },
          ...(there ? [{ text: t("לתקן"), onPress: () => showPlace(first.path, first.line ? { line: first.line } : undefined) }] : []),
        ]);
      }
      installEdits(saveEdits(files, label, release), modules);
      return restart();
    });

  const fromFile = async () => {
    try {
      const file = await pickProjectFile();
      if (file) bringUpdate(file);
    } catch (e) {
      Alert.alert(t("שגיאה"), String(e?.message || e));
    }
  };
  /** A version that came (bringUpdate.js): what is in it, and whether to run it. */
  const askAbout = ({ name, plan, ready, release }) => {
    // A few files go on top of the changes made so far, so those come to this build first.
    if (!plan.whole && ownStatus().stale) return putOnNewBuild();
    const names = Object.keys(plan.edits);
    if (!names.length) {
      return Alert.alert(t("אין מה לעדכן"), t("זה הקוד שבית נבנתה איתו."), [
        { text: t("סגירה"), style: "cancel" },
        ...(ownStatus().running ? [{ text: t("חזרה לקוד המובנה"), onPress: goBuiltIn }] : []),
      ]);
    }
    // Code that can't run on the parts this build has is not loaded at all.
    if (ready.problems.length) {
      return Alert.alert(t("הקוד לא נטען"), [t("הוא לא מתאים לבנייה שמותקנת. צריך להתקין בנייה חדשה, או לתקן את הקובץ:"), list(ready.problems.map(problemText))].join("\n"));
    }
    const mine = ownEdits();
    const dropped = !plan.whole ? [] : status?.edits.release ? Object.keys(mine).filter((p) => plan.edits[p] !== mine[p]) : plan.dropped;
    const lines = [
      plan.changed.length ? t("קבצים שיוחלפו: {0}", plan.changed.length) : null,
      plan.added.length ? t("קבצים חדשים: {0}", plan.added.length) : null,
      dropped.length ? t("שינויים שלך שלא נמצאים בקובץ ויימחקו: {0}", dropped.map((p) => p.split("/").pop()).join(", ")) : null,
      plan.kept.length ? t("הקבצים שמכינים את הקוד לריצה ישנים יותר בקובץ הזה, אז הם נשארים של הבנייה: {0}", plan.kept.map((p) => p.split("/").pop()).join(", ")) : null,
      plan.native.length ? t("הקובץ נכתב לבנייה עם חלקים אחרים של הטלפון ({0} קבצים), אז משהו בו יכול לא לעבוד עד שמתקינים בנייה חדשה.", plan.native.length) : null,
      "",
      t("הקוד ירוץ עם גישה לכל מה שיש בבית, כולל ההתחברויות השמורות."),
      t("אם הוא לא יגיע למסך הראשון, בית תחזור לבד לקוד הקודם בפתיחה הבאה."),
      jobs.list().some((j) => isLive(j)) ? t("בית תיפתח מחדש, אז הורדות שרצות עכשיו ייעצרו. אפשר להמשיך אותן אחר כך במסך ההורדות.") : null,
    ].filter((x) => x !== null);
    Alert.alert(t("לטעון את הקוד מ-{0}?", name || t("הקובץ")), lines.join("\n"), [
      { text: t("ביטול"), style: "cancel" },
      {
        text: t("טעינה והפעלה"),
        onPress: () =>
          work(t("מכין את הקוד…"), async () => {
            installEdits(saveEdits(plan.edits, name || null, release), ready.modules);
            return restart();
          }),
      },
    ]);
  };

  // A file opened with בית from another app.
  useEffect(() => {
    if (!visible || !importUri) return;
    onImported?.();
    bringUpdate({ uri: importUri, name: decodeURIComponent(String(importUri).split("?")[0].split("/").pop() || "") });
  }, [visible, importUri]);

  // What came while this page was open, or before it was opened from the list of downloads.
  useEffect(() => {
    if (!visible || !status || job?.state !== "done") return;
    const came = takeBrought();
    jobs.clear(job.id);
    if (came) askAbout(came);
  }, [visible, !!status, job?.state, job?.id]);

  const goBuiltIn = () =>
    work(t("חוזר לקוד המובנה…"), async () => {
      runBuiltInCode();
      return restart();
    });

  /** One file as it was before the person changed it: as the update brought it, or as it was built in. */
  const withClean = (files, p) => {
    const { [p]: _gone, ...rest } = files;
    return p in (status.edits.release?.prints || {}) && cleanFile(status.edits, p) !== null ? { ...rest, [p]: cleanFile(status.edits, p) } : rest;
  };
  const askDrop = () => {
    const release = status.edits.release;
    if (release && !status.stale) {
      const clean = Object.keys(status.mine).reduce(withClean, status.edits.files);
      return Alert.alert(t("מחיקת כל השינויים"), t("השינויים שלך בקוד של בית יימחקו, ובית תיפתח שוב עם גרסה {0} כמו שהגיעה. האפליקציות והמידע שלך נשארים.", release.version), [
        { text: t("ביטול"), style: "cancel" },
        { text: t("מחיקה"), style: "destructive", onPress: () => run(clean) },
      ]);
    }
    return Alert.alert(t("מחיקת כל השינויים"), t("השינויים בקוד של בית יימחקו, ובית תיפתח שוב עם הקוד המובנה. האפליקציות והמידע שלך נשארים."), [
      { text: t("ביטול"), style: "cancel" },
      {
        text: t("מחיקה"),
        style: "destructive",
        onPress: () => {
          dropEdits();
          if (status.running) goBuiltIn();
          else {
            runBuiltInCode();
            again();
          }
        },
      },
    ]);
  };

  // After a new build: the changes go on top of it, except in files that it changed too.
  const putOnNewBuild = () => {
    const { fits, clash } = editsAfterBuild();
    const count = Object.keys(fits).length;
    if (!count && !clash.length) {
      dropEdits();
      runBuiltInCode();
      again();
      return Alert.alert(t("השינויים שלך כבר בבנייה הזו"));
    }
    Alert.alert(
      t("להעביר את השינויים לבנייה החדשה?"),
      [
        count ? t("קבצים שיעברו: {0}", count) : null,
        clash.length ? t("הבנייה החדשה שינתה גם את הקבצים האלה, אז השינוי שלך בהם יימחק. אפשר קודם לשתף את בית ולשמור עותק:") : null,
        clash.length ? list(clash) : null,
      ].filter(Boolean).join("\n"),
      [
        { text: t("ביטול"), style: "cancel" },
        {
          text: t("העברה"),
          onPress: () => {
            if (count) return run(fits, undefined, null);
            dropEdits();
            runBuiltInCode();
            return again();
          },
        },
      ],
    );
  };

  /** The editor at a place in a file. */
  const showPlace = (path, at) => {
    if (workspace.current) return workspace.current.open(path, at);
    return setEditor({ path, ...at });
  };
  const saveAll = (files) => {
    try {
      saveEdits(files);
    } catch (e) {
      Alert.alert(t("השינויים לא נשמרו"), String(e?.message || e));
    }
    again();
  };

  const page = () => {
    const { running, failed, edits } = status;
    const names = Object.keys(status.mine).sort();
    const changed = Object.keys(edits.files).length > 0;
    return (
      <>
        <Header left={t("סגירה")} onLeft={onClose} title={t("הקוד של בית")} />
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.card, { padding: 14, gap: 6 }]}>
            <Text style={styles.big}>{!running ? t("פועל הקוד המובנה") : names.length || !edits.release ? t("פועל קוד ששונה") : t("בית, גרסה {0}", edits.release.version)}</Text>
            <Text style={styles.sub}>
              {status.off
                ? t("השינויים כבויים בהגדרות האייפון, בעמוד של בית. הפעלה מכאן מדליקה אותם שוב.")
                : running
                  ? edits.release
                    ? names.length ? t("גרסה {0}, ועליה {1} קבצים ששינית.", edits.release.version, names.length) : t("העדכון הגיע בלי התקנה מחדש.")
                    : t("{0} קבצים שונו מאז הבנייה.", running.count)
                  : t("הקוד של בית פתוח: אפשר לשתף אותו, לטעון גרסה מקובץ ולשנות כל קובץ. רק החיבור לחנות סגור.")}
            </Text>
          </View>

          {failed ? (
            <View style={[styles.card, { padding: 14, gap: 8, marginTop: 12 }]} testID="own-code-went-back">
              <Text style={[styles.big, { color: T.red }]}>{t("הקוד ששונה לא נפתח, ובית חזרה לקוד הקודם")}</Text>
              {failed.error ? <Text style={styles.error} selectable>{`${failed.error.path}: ${failed.error.message}`}</Text> : <Text style={styles.sub}>{t("בית נסגרה לפני המסך הראשון, בלי הודעת שגיאה.")}</Text>}
              <Text style={styles.sub}>{t("השינויים נשמרו, ואפשר לתקן אותם ולהפעיל שוב.")}</Text>
              {failed.error && canOpen(failed.error.path) && (failed.error.path in ownSources() || failed.error.path in edits.files) ? (
                <TouchableOpacity onPress={() => (status.stale ? putOnNewBuild() : showPlace(failed.error.path, lineOfError(failed.error)))} testID="own-code-fix">
                  <Text style={styles.done}>{t("לפתוח את הקובץ במקום של השגיאה")}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={() => { forgetFailure(); again(); }}>
                <Text style={styles.done}>{t("הבנתי")}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {status.stale ? (
            <TouchableOpacity style={styles.primary} onPress={putOnNewBuild} testID="own-code-carry">
              <Text style={styles.primaryText}>{t("העברת השינויים לבנייה החדשה")}</Text>
            </TouchableOpacity>
          ) : status.waiting ? (
            <TouchableOpacity style={styles.primary} onPress={() => run(edits.files)} testID="own-code-run">
              <Text style={styles.primaryText}>{t("הפעלת השינויים")}</Text>
            </TouchableOpacity>
          ) : null}

          <View style={[styles.card, { marginTop: 16 }]}>
            <Row icon="share-outline" label={t("שיתוף בית")} sub={t("הקוד של בית בקובץ אחד, עם השינויים. בלי החיבור לחנות, המידע, ההתחברויות והאפליקציות שלך.")} onPress={() => work(t("מכין קובץ לשיתוף…"), () => shareProject(edits.files))} testID="own-code-share" />
            <Row icon="document-attach-outline" label={t("עדכון בית מקובץ")} sub={t("קובץ שמישהו שיתף, או zip של הפרויקט")} onPress={isLive(job) ? undefined : fromFile} testID="own-code-file" />
            <Row icon="logo-github" label={t("עדכון בית מ-GitHub")} sub={t("הקוד האחרון מעמוד הפרויקט, בלי להתקין מחדש")} onPress={isLive(job) ? undefined : () => bringUpdate()} testID="own-code-github" />
            {job && job.state !== "done" ? <JobLine jobKey={OWN_KEY} style={{ paddingHorizontal: 14, paddingVertical: 10 }} /> : null}
            <Row icon="code-slash-outline" label={t("עריכת הקוד של בית")} sub={t("כל המסכים והקבצים, בעורך הקוד")} onPress={() => (status.stale ? putOnNewBuild() : setEditor({}))} last testID="own-code-edit" />
          </View>

          {names.length ? (
            <>
              <Text style={styles.group}>{t("קבצים ששונו")}</Text>
              <View style={styles.card}>
                {names.slice(0, 40).map((p, i, arr) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.row, i < arr.length - 1 && styles.rowBorder, { flexDirection: "row" }]}
                    onPress={isModule(p) && !isMadeByScript(p) && !status.stale ? () => setEditor({ path: p }) : undefined}
                    onLongPress={() =>
                      Alert.alert(p, edits.release ? t("להחזיר את הקובץ למה שהיה לפני השינוי שלך?") : t("להחזיר את הקובץ לקוד המובנה?"), [
                        { text: t("ביטול"), style: "cancel" },
                        {
                          text: t("החזרה"),
                          style: "destructive",
                          onPress: () => {
                            saveEdits(withClean(edits.files, p));
                            again();
                          },
                        },
                      ])
                    }
                  >
                    <Text style={[styles.file, { flex: 1 }]} numberOfLines={1}>{p}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.hint}>{edits.release ? t("לחיצה ארוכה מחזירה קובץ אחד למה שהיה לפני השינוי שלך.") : t("לחיצה ארוכה מחזירה קובץ אחד לקוד המובנה.")}</Text>
            </>
          ) : null}

          {running || changed ? (
            <View style={[styles.card, { marginTop: 16 }]}>
              {status.canGoBack ? (
                <Row icon="arrow-undo-outline" label={t("חזרה לגרסה הקודמת")} onPress={() => work(t("חוזר לגרסה הקודמת…"), async () => { runPreviousCode(); return restart(); })} />
              ) : null}
              {running ? <Row icon="home-outline" label={t("חזרה לקוד המובנה")} sub={t("השינויים נשמרים ואפשר להפעיל אותם שוב")} onPress={goBuiltIn} testID="own-code-builtin" /> : null}
              {names.length || !edits.release ? <Row icon="trash-outline" color={T.red} label={t("מחיקת כל השינויים")} onPress={askDrop} last /> : null}
            </View>
          ) : null}
          <Text style={styles.hint}>
            {Platform.OS === "ios"
              ? t("אם {0} לא נפתחת: הגדרות האייפון, {0}, \"להפעיל את הקוד המובנה\".", appName())
              : t("אם הקוד ששונה לא מגיע למסך הראשון, {0} חוזרת לבד לקוד הקודם.", appName())}
          </Text>
        </ScrollView>
      </>
    );
  };

  const codeColors = T.isDark ? CODE_COLORS.dark : CODE_COLORS.light;
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => { workspace.current?.flush(); editor ? setEditor(null) : onClose(); }}>
      <SafeAreaView style={[styles.sheet, { paddingBottom: insets.bottom ? 0 : 8 }, editor && { backgroundColor: codeColors.bg }]} testID="own-code">
        {!visible ? null : !status ? (
          <>
            <Header left={t("סגירה")} onLeft={onClose} title={t("הקוד של בית")} />
            <ActivityIndicator color={T.accent} style={{ marginTop: 40 }} />
          </>
        ) : editor ? (
          <Editor work={workspace} edits={status.edits.files} start={editor.path ? editor : undefined} onSave={saveAll} onRun={(files) => run(files)} canRun={status.waiting} onClose={() => setEditor(null)} />
        ) : (
          page()
        )}
        {busy ? (
          <View style={styles.busy} testID="own-code-busy">
            <View style={styles.busyBox}>
              <ActivityIndicator color={T.accent} />
              <Text style={styles.rowLabel}>{busy}</Text>
            </View>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sheet: { flex: 1, backgroundColor: T.bg },
    header: { flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    headerSide: { width: 64 },
    title: { flex: 1, color: T.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
    done: { color: T.accent, fontSize: 16, fontWeight: "600", textAlign: "right" },
    body: { padding: 16, paddingBottom: 40 },
    card: { backgroundColor: T.cardBg, borderRadius: 14, overflow: "hidden" },
    big: { color: T.text, fontSize: 16, fontWeight: "700", textAlign: "right" },
    row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    rowLabel: { color: T.text, fontSize: 15, textAlign: "right" },
    sub: { color: T.textSecondary, fontSize: 12.5, marginTop: 1, textAlign: "right" },
    hint: { color: T.textSecondary, fontSize: 12, marginTop: 8, textAlign: "right" },
    group: { color: T.textSecondary, fontSize: 13, fontWeight: "600", marginTop: 18, marginBottom: 8, textAlign: "right" },
    // File names and errors are English, left to right in both languages.
    file: { color: T.text, fontSize: 13, fontFamily: MONO, textAlign: "left", writingDirection: "ltr" },
    error: { color: T.text, fontSize: 12, fontFamily: MONO, textAlign: "left", writingDirection: "ltr" },
    primary: { backgroundColor: T.accent, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginTop: 14 },
    primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
    busy: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
    busyBox: { backgroundColor: T.cardBg, borderRadius: 14, padding: 20, gap: 12, alignItems: "center", minWidth: 180 },
  }),
);
