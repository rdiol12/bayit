/**
 * "הקוד של בית", from בית's settings: בית itself, treated like the apps
 * inside it. Share its code, load it from a file or from GitHub, change any
 * file, run it, and go back. How it works is in core.js.
 */
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { t, appName } from "../../shared/i18n";
import { darkTheme as T, themedStyles } from "../../shared/theme.js";
import { MONO } from "../../shared/monoFont.js";
import CodeEditor from "../engine/editor/CodeEditor.js";
import { isModule, planOwnUpdate } from "./core.js";
import {
  bulkyPrints, compileEdits, dropEdits, editsAfterBuild, forgetFailure, installEdits, nativeParts, ownSources, ownStatus, readEdits,
  restartBayit, runBuiltInCode, runPreviousCode, saveEdits,
} from "./store.js";
import { fetchProject, pickProjectFile, readProjectFile, shareProject } from "./files.js";

const SHOWN = 6;
const list = (names) => names.slice(0, SHOWN).join("\n") + (names.length > SHOWN ? `\n${t("ועוד {0}", names.length - SHOWN)}` : "");
const isMadeByScript = (p) => /\.generated\.js$/.test(p);

/** What is wrong with a changed file, in words. */
export function problemText(e) {
  const at = e.line ? `${e.path}:${e.line}` : e.path;
  if (e.kind === "worklet") return t("{0}: משתמש ב-{1}, ואת זה רק בנייה יכולה להכין", at, e.detail);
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

/** Every file that can be changed, with a search in names and in the code. */
function FilePicker({ edits, onOpen, onClose }) {
  const [query, setQuery] = useState("");
  const [inCode, setInCode] = useState(false);
  const all = useMemo(() => ({ ...ownSources(), ...edits }), [edits]);
  const names = useMemo(() => Object.keys(all).filter((p) => isModule(p) && !isMadeByScript(p)).sort(), [all]);
  const q = query.trim();
  const shown = !q ? names : names.filter((p) => (inCode ? all[p].includes(q) : p.toLowerCase().includes(q.toLowerCase())));
  return (
    <View style={{ flex: 1 }}>
      <Header left={t("חזרה")} onLeft={onClose} title={t("הקבצים של בית")} />
      <View style={{ padding: 12, gap: 8 }}>
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder={inCode ? t("חיפוש בתוך הקוד") : t("חיפוש לפי שם קובץ")}
          placeholderTextColor={T.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity onPress={() => setInCode(!inCode)} style={styles.inline} accessibilityRole="switch" accessibilityState={{ checked: inCode }}>
          <Ionicons name={inCode ? "checkbox" : "square-outline"} size={18} color={T.accent} />
          <Text style={styles.sub}>{t("לחפש בתוך הקוד")}</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={shown}
        keyExtractor={(p) => p}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        renderItem={({ item }) => (
          <TouchableOpacity style={[styles.row, styles.rowBorder, { flexDirection: "row" }]} onPress={() => onOpen(item)}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.file, item in edits && { color: T.accent }]}>{item.split("/").pop()}</Text>
              <Text style={styles.fileDir} numberOfLines={1}>{item.split("/").slice(0, -1).join("/")}</Text>
            </View>
            {item in edits ? <Ionicons name="ellipse" size={8} color={T.accent} /> : null}
          </TouchableOpacity>
        )}
      />
    </View>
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
  const [, refresh] = useState(0);
  const [busy, setBusy] = useState(null);
  const [picking, setPicking] = useState(false);
  const [file, setFile] = useState(null); // { path, text, first } in the editor
  const status = visible ? ownStatus() : null;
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
  const run = (files, label) =>
    work(t("מכין את הקוד…"), async () => {
      const { modules, problems } = compileEdits(files);
      if (problems.length) return Alert.alert(t("הקוד לא הופעל"), list(problems.map(problemText)));
      installEdits(saveEdits(files, label), modules);
      return restart();
    });

  const load = async (get, label) => {
    const got = await work(label, get);
    if (!got) return;
    const plan = planOwnUpdate({ files: got.files, base: ownSources(), bulky: bulkyPrints(), edits: status?.edits.files || readEdits().files, native: nativeParts() });
    if (plan.problem) return Alert.alert(t("הקוד לא נטען"), t("אין בקובץ קוד של בית."));
    // A few files go on top of the changes made so far, so those come to this build first.
    if (!plan.whole && ownStatus().stale) return putOnNewBuild();
    const names = Object.keys(plan.edits);
    if (!names.length) {
      return Alert.alert(t("אין מה לעדכן"), t("זה הקוד שבית נבנתה איתו."), [
        { text: t("סגירה"), style: "cancel" },
        ...(ownStatus().running ? [{ text: t("חזרה לקוד המובנה"), onPress: goBuiltIn }] : []),
      ]);
    }
    const ready = await work(t("בודק את הקוד…"), async () => compileEdits(plan.edits));
    if (!ready) return;
    // Code that can't run on the parts this build has is not loaded at all.
    if (ready.problems.length) {
      return Alert.alert(t("הקוד לא נטען"), [t("הוא לא מתאים לבנייה שמותקנת. צריך להתקין בנייה חדשה, או לתקן את הקובץ:"), list(ready.problems.map(problemText))].join("\n"));
    }
    const lines = [
      plan.changed.length ? t("קבצים שיוחלפו: {0}", plan.changed.length) : null,
      plan.added.length ? t("קבצים חדשים: {0}", plan.added.length) : null,
      plan.dropped.length ? t("שינויים שלך שלא נמצאים בקובץ ויימחקו: {0}", plan.dropped.map((p) => p.split("/").pop()).join(", ")) : null,
      plan.native.length ? t("הקובץ נכתב לבנייה עם חלקים אחרים של הטלפון ({0} קבצים), אז משהו בו יכול לא לעבוד עד שמתקינים בנייה חדשה.", plan.native.length) : null,
      "",
      t("הקוד ירוץ עם גישה לכל מה שיש בבית, כולל ההתחברויות השמורות."),
      t("אם הוא לא יגיע למסך הראשון, בית תחזור לבד לקוד הקודם בפתיחה הבאה."),
    ].filter((x) => x !== null);
    Alert.alert(t("לטעון את הקוד מ-{0}?", got.name || t("הקובץ")), lines.join("\n"), [
      { text: t("ביטול"), style: "cancel" },
      {
        text: t("טעינה והפעלה"),
        onPress: () =>
          work(t("מכין את הקוד…"), async () => {
            installEdits(saveEdits(plan.edits, got.name || null), ready.modules);
            return restart();
          }),
      },
    ]);
  };

  // A file opened with בית from another app.
  useEffect(() => {
    if (!visible || !importUri) return;
    onImported?.();
    load(async () => ({ name: decodeURIComponent(String(importUri).split("?")[0].split("/").pop() || ""), files: await readProjectFile(importUri) }), t("קורא את הקובץ…"));
  }, [visible, importUri]);

  const goBuiltIn = () =>
    work(t("חוזר לקוד המובנה…"), async () => {
      runBuiltInCode();
      return restart();
    });

  const askDrop = () =>
    Alert.alert(t("מחיקת כל השינויים"), t("השינויים בקוד של בית יימחקו, ובית תיפתח שוב עם הקוד המובנה. האפליקציות והמידע שלך נשארים."), [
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
            if (count) return run(fits);
            dropEdits();
            runBuiltInCode();
            return again();
          },
        },
      ],
    );
  };

  const openFile = (path) => {
    const text = status.edits.files[path] ?? ownSources()[path];
    setPicking(false);
    setFile({ path, text, first: text });
  };
  const closeFile = () => {
    if (file.text === file.first) return setFile(null);
    return Alert.alert(t("יש שינויים שלא נשמרו"), file.path, [
      { text: t("להמשיך לערוך"), style: "cancel" },
      { text: t("בלי לשמור"), style: "destructive", onPress: () => setFile(null) },
      { text: t("שמירה"), onPress: saveFile },
    ]);
  };
  const saveFile = () => {
    const files = { ...status.edits.files };
    if (ownSources()[file.path] === file.text) delete files[file.path];
    else files[file.path] = file.text;
    saveEdits(files);
    setFile(null);
    again();
  };
  const checkFile = async (text) => {
    const { problems } = compileEdits({ ...status.edits.files, [file.path]: text }, [file.path]);
    const p = problems[0];
    return p ? { ok: false, error: problemText(p), line: p.line } : { ok: true };
  };

  const page = () => {
    const { running, failed, edits } = status;
    const names = Object.keys(edits.files).sort();
    return (
      <>
        <Header left={t("סגירה")} onLeft={onClose} title={t("הקוד של בית")} />
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.card, { padding: 14, gap: 6 }]}>
            <Text style={styles.big}>{running ? t("פועל קוד ששונה") : t("פועל הקוד המובנה")}</Text>
            <Text style={styles.sub}>
              {status.off
                ? t("השינויים כבויים בהגדרות האייפון, בעמוד של בית. הפעלה מכאן מדליקה אותם שוב.")
                : running
                  ? t("{0} קבצים שונו מאז הבנייה.", running.count)
                  : t("כל הקוד של בית פתוח: אפשר לשתף אותו, לטעון גרסה מקובץ ולשנות כל קובץ.")}
            </Text>
          </View>

          {failed ? (
            <View style={[styles.card, { padding: 14, gap: 8, marginTop: 12 }]} testID="own-code-went-back">
              <Text style={[styles.big, { color: T.red }]}>{t("הקוד ששונה לא נפתח, ובית חזרה לקוד הקודם")}</Text>
              {failed.error ? <Text style={styles.error} selectable>{`${failed.error.path}: ${failed.error.message}`}</Text> : <Text style={styles.sub}>{t("בית נסגרה לפני המסך הראשון, בלי הודעת שגיאה.")}</Text>}
              <Text style={styles.sub}>{t("השינויים נשמרו, ואפשר לתקן אותם ולהפעיל שוב.")}</Text>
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
            <Row icon="share-outline" label={t("שיתוף בית")} sub={t("כל הקוד של בית בקובץ אחד, עם השינויים. בלי המידע, ההתחברויות והאפליקציות שלך.")} onPress={() => work(t("מכין קובץ לשיתוף…"), () => shareProject(edits.files))} testID="own-code-share" />
            <Row icon="document-attach-outline" label={t("עדכון בית מקובץ")} sub={t("קובץ שמישהו שיתף, או zip של הפרויקט")} onPress={() => load(pickProjectFile, t("קורא את הקובץ…"))} testID="own-code-file" />
            <Row icon="logo-github" label={t("עדכון בית מ-GitHub")} sub={t("הקוד האחרון מעמוד הפרויקט, בלי להתקין מחדש")} onPress={() => load(fetchProject, t("מוריד מ-GitHub…"))} testID="own-code-github" />
            <Row icon="code-slash-outline" label={t("עריכת הקוד של בית")} sub={t("כל המסכים והקבצים, בעורך הקוד")} onPress={() => (status.stale ? putOnNewBuild() : setPicking(true))} last testID="own-code-edit" />
          </View>

          {names.length ? (
            <>
              <Text style={styles.group}>{t("קבצים ששונו")}</Text>
              <View style={styles.card}>
                {names.slice(0, 40).map((p, i, arr) => (
                  <TouchableOpacity
                    key={p}
                    style={[styles.row, i < arr.length - 1 && styles.rowBorder, { flexDirection: "row" }]}
                    onPress={isModule(p) && !isMadeByScript(p) && !status.stale ? () => openFile(p) : undefined}
                    onLongPress={() =>
                      Alert.alert(p, t("להחזיר את הקובץ לקוד המובנה?"), [
                        { text: t("ביטול"), style: "cancel" },
                        {
                          text: t("החזרה"),
                          style: "destructive",
                          onPress: () => {
                            const { [p]: _gone, ...rest } = edits.files;
                            saveEdits(rest);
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
              <Text style={styles.hint}>{t("לחיצה ארוכה מחזירה קובץ אחד לקוד המובנה.")}</Text>
            </>
          ) : null}

          {running || names.length ? (
            <View style={[styles.card, { marginTop: 16 }]}>
              {status.canGoBack ? (
                <Row icon="arrow-undo-outline" label={t("חזרה לגרסה הקודמת")} onPress={() => work(t("חוזר לגרסה הקודמת…"), async () => { runPreviousCode(); return restart(); })} />
              ) : null}
              {running ? <Row icon="home-outline" label={t("חזרה לקוד המובנה")} sub={t("השינויים נשמרים ואפשר להפעיל אותם שוב")} onPress={goBuiltIn} testID="own-code-builtin" /> : null}
              <Row icon="trash-outline" color={T.red} label={t("מחיקת כל השינויים")} onPress={askDrop} last />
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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={file ? closeFile : picking ? () => setPicking(false) : onClose}>
      <SafeAreaView style={[styles.sheet, { paddingBottom: insets.bottom ? 0 : 8 }]} testID="own-code">
        {!visible ? null : file ? (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Header left={t("חזרה")} onLeft={closeFile} title={file.path.split("/").pop()} right={file.text !== file.first ? t("שמירה") : null} onRight={file.text !== file.first ? saveFile : undefined} />
            <CodeEditor key={file.path} embedded plain value={file.text} lang="jsx" title={file.path} onDraft={(text) => setFile((f) => f && { ...f, text })} onCommit={(text) => setFile((f) => f && { ...f, text })} onCheck={checkFile} />
          </KeyboardAvoidingView>
        ) : picking ? (
          <FilePicker edits={status.edits.files} onOpen={openFile} onClose={() => setPicking(false)} />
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
    fileDir: { color: T.textSecondary, fontSize: 11, fontFamily: MONO, textAlign: "left", writingDirection: "ltr" },
    error: { color: T.text, fontSize: 12, fontFamily: MONO, textAlign: "left", writingDirection: "ltr" },
    primary: { backgroundColor: T.accent, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginTop: 14 },
    primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
    search: { backgroundColor: T.cardBg, color: T.text, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
    inline: { flexDirection: "row-reverse", alignItems: "center", gap: 6 },
    busy: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
    busyBox: { backgroundColor: T.cardBg, borderRadius: 14, padding: 20, gap: 12, alignItems: "center", minWidth: 180 },
  }),
);
