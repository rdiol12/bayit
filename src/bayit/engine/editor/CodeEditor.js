/**
 * The code editor for one piece of code: a script, a page, a module. In a
 * form it is a colored preview, and a tap opens it on the whole screen;
 * `embedded` fills its parent. Typing happens in CodeSurface.js. Around it:
 * a syntax check while typing, test runs with a console, formatting, the AI
 * helper, help and examples. Projects of many files use CodeWorkspace.js.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, TouchableOpacity, ScrollView, Modal, StyleSheet, Text as RNText, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Text from "../../../shared/i18n/Text";
import Ionicons from "../../../shared/i18n/Ionicons";
import { t } from "../../../shared/i18n";
import { darkTheme as T, themedStyles } from "../../../shared/theme.js";
import { MONO } from "../../../shared/monoFont.js";
import { suggestionsAt, API_HELP } from "./codeHelp.js";
import { tokenize, CODE_COLORS } from "./codeTokens.js";
import { ToolButton, ConsolePanel } from "./codeParts.js";
import CodeSurface from "./CodeSurface.js";
import AiPanel from "./AiPanel.js";
import { TEMPLATES } from "../templates.js";
import { explainError } from "../explainError.js";
import { useScriptHost } from "../scripts/ScriptHost.js";

const FORMATTABLE = new Set(["js", "ts", "jsx"]);
const PREVIEW_LINES = 12;
const FILE = "code";

function HelpModal({ visible, onClose, onUseExample }) {
  const examples = TEMPLATES.filter((tp) => tp.kind === "block" && tp.build().type === "script");
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Text style={styles.done}>{t("סגירה")}</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{t("עזרה לסקריפטים")}</Text>
          <View style={{ width: 50 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 48 }}>
          <Text style={styles.para}>
            {t("סקריפט הוא קוד JavaScript שרץ בתוך האפליקציה, בלי אינטרנט. הוא מקבל את api, ומה שהוא מחזיר (return) מוצג במסך.")}
          </Text>
          <Text style={styles.para}>
            {t("בעורך: צבעים לפי סוג הקוד, סוגריים ומירכאות נסגרים לבד, Enter שומר הזחה. בשורת המקשים יש חיצים, ביטול וחזרה. console.log מוצג בקונסול אחרי הרצת בדיקה. לחיצה על שגיאה קופצת לשורה שלה.")}
          </Text>
          {API_HELP.map((h) => (
            <View key={h.code} style={styles.helpRow}>
              <RNText style={mono.text} selectable>{h.code}</RNText>
              <Text style={styles.para}>{t(h.text)}</Text>
            </View>
          ))}
          <Text style={styles.groupTitle}>{t("דוגמאות")}</Text>
          {examples.map((tp) => {
            const code = tp.build().props.code;
            return (
              <View key={tp.id} style={styles.example}>
                <View style={styles.exampleHead}>
                  <Text style={styles.exampleTitle}>{tp.title}</Text>
                  <TouchableOpacity onPress={() => onUseExample(code)} style={styles.useBtn}>
                    <Text style={styles.useText}>{t("להשתמש בקוד הזה")}</Text>
                  </TouchableOpacity>
                </View>
                <RNText style={[mono.text, { fontSize: 11 }]} selectable>{code}</RNText>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The first lines of the code, in color. Tapping opens the editor. */
function Preview({ code, lang, c, onPress, title }) {
  const lines = code.split("\n");
  const shown = lines.slice(0, PREVIEW_LINES).map((l) => l.slice(0, 200)).join("\n");
  const tokens = useMemo(() => tokenize(shown, lang === "json" ? "js" : lang), [shown, lang]);
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} testID="code-preview" accessibilityLabel={title || t("קוד")} style={[F.box, { backgroundColor: c.bg, borderColor: c.gutterText + "44" }]}>
      <RNText style={[F.code, { color: c.text }]} numberOfLines={PREVIEW_LINES}>
        {code.trim() ? tokens.map((tk, i) => <RNText key={i} style={{ color: c[tk.type] || c.text }}>{tk.text}</RNText>) : " "}
      </RNText>
      <View style={F.boxFoot}>
        <RNText style={[F.more, { color: c.gutterText }]}>{lines.length > PREVIEW_LINES ? t("ועוד {0} שורות", lines.length - PREVIEW_LINES) : ""}</RNText>
        <Ionicons name="create-outline" size={16} color={c.caret} />
        <Text style={[F.edit, { color: c.caret }]}>{t("עריכה")}</Text>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Props: value, onCommit(text) (when typing stops and after tools),
 * onDraft(text) (every change), onTest(code) and onCheck(code) (sandbox
 * answers), lang, previewStyle, modules (for suggestions and the AI), title,
 * embedded (fills its parent).
 */
export default function CodeEditor({ value, onCommit, onDraft, onTest, onCheck, lang = "js", previewStyle, modules, title, embedded = false }) {
  const host = useScriptHost();
  const c = T.isDark ? CODE_COLORS.dark : CODE_COLORS.light;
  const { height: screenH } = useWindowDimensions();
  const [draft, setDraft] = useState(String(value ?? ""));
  const draftRef = useRef(draft);
  const given = useRef(draft); // the last value from outside or sent there
  const surface = useRef(null);
  const [full, setFull] = useState(false);
  const [typing, setTyping] = useState(false);
  const [test, setTest] = useState(null);
  const [logs, setLogs] = useState(null);
  const [help, setHelp] = useState(false);
  const [ai, setAi] = useState(false);
  const latest = useRef({});
  latest.current = { value, onCommit, onDraft };

  // A new value from outside (a reset, another language's example).
  useEffect(() => {
    const v = String(value ?? "");
    if (v === draftRef.current || v === given.current) return;
    given.current = v;
    draftRef.current = v;
    setDraft(v);
    surface.current?.set(FILE, v);
    setTest(null);
    setLogs(null);
  }, [value]);

  const changed = (text) => {
    draftRef.current = text;
    setDraft(text);
    setTest((x) => (x && !x.running ? null : x));
    latest.current.onDraft?.(text);
  };
  const commit = () => {
    const text = draftRef.current;
    if (text === String(latest.current.value ?? "")) return;
    given.current = text;
    latest.current.onCommit?.(text);
  };
  useEffect(() => () => commit(), []);
  /** New text that was not typed: one undo step in the open editor. */
  const put = (text) => {
    surface.current?.set(FILE, text);
    changed(text);
    commit();
  };

  // ---- checks and test runs ----
  const showError = (answer) => {
    const line = answer.module ? null : answer.line;
    setTest({ error: answer.error, line, module: answer.module, moduleLine: answer.line });
    if (line) surface.current?.problems(FILE, [{ line, message: answer.error, severity: "error" }]);
  };
  const runTest = async () => {
    surface.current?.blur();
    commit();
    setTest({ running: true });
    const answer = await onTest(draftRef.current);
    setLogs(answer.logs?.length ? answer.logs : null);
    if (!answer.ok) return showError(answer);
    const result = answer.result === null || answer.result === undefined ? "—" : JSON.stringify(answer.result);
    const asks = (answer.actions || []).map((a) => a.action);
    return setTest({
      text:
        t("תוצאה: {0}", result.length > 300 ? `${result.slice(0, 300)}…` : result) +
        (asks.length ? t("\nבלחיצה היה מבצע: {0}", asks.join(", ")) : "") +
        (answer.alerts?.length ? t("\nהודעות: {0}", answer.alerts.join(" | ")) : ""),
    });
  };
  // Syntax check: compiles the code (and the app's modules) without running it.
  const checks = !!onCheck && lang !== "html" && lang !== "json";
  const runCheck = async () => {
    commit();
    setTest({ running: true });
    const answer = await onCheck(draftRef.current);
    if (!answer.ok) return showError(answer);
    surface.current?.problems(FILE, []);
    return setTest({ text: t("התחביר תקין ✓") });
  };
  // And by itself, a moment after typing stops (not on first open).
  const typed = useRef(false);
  useEffect(() => {
    if (!checks) return undefined;
    if (!typed.current) {
      typed.current = true;
      return undefined;
    }
    let live = true;
    const timer = setTimeout(async () => {
      const answer = await onCheck(draft);
      if (!live) return;
      if (!answer.ok) showError(answer);
      else {
        surface.current?.problems(FILE, []);
        setTest((x) => (x?.error ? null : x));
      }
    }, 700);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [draft]);

  const canFormat = !!host && FORMATTABLE.has(lang);
  const runFormat = async () => {
    const answer = await host.run(draftRef.current, { format: true, lang });
    if (!answer.ok) return showError({ error: t("אי אפשר לסדר: {0}", answer.error), line: answer.line });
    if (answer.formatted !== draftRef.current) put(answer.formatted);
    return setTest({ text: t("הקוד סודר ✓") });
  };

  const jumpToLine = (line) => {
    if (!line) return;
    if (!embedded && !full) setFull(true);
    surface.current?.go({ line });
  };

  // ---- drawing ----
  const badLine = test?.line;
  const badText = badLine ? draft.split("\n")[badLine - 1] : null;
  const words = previewStyle || styles.preview;

  const tools = (
    <>
      <ToolButton c={c} icon="search-outline" label={t("חיפוש והחלפה")} onPress={() => surface.current?.find()} />
      {canFormat ? <ToolButton c={c} icon="color-wand-outline" label={t("סידור הקוד")} onPress={runFormat} /> : null}
      <ToolButton c={c} icon="sparkles-outline" label={t("עזרה מ-AI")} onPress={() => { surface.current?.blur(); setAi(true); }} />
      {lang === "json" ? null : <ToolButton c={c} icon="help-circle-outline" label={t("עזרה ודוגמאות")} onPress={() => { surface.current?.blur(); setHelp(true); }} />}
    </>
  );
  const run =
    onTest && lang !== "html" && lang !== "jsx" ? (
      <TouchableOpacity style={F.run} onPress={runTest} disabled={test?.running} testID="code-test">
        <Ionicons name="play" size={12} color="#fff" />
        <Text style={F.runText}>{test?.running ? t("רץ…") : t("הרצת בדיקה")}</Text>
      </TouchableOpacity>
    ) : null;

  const editor = (
    <View style={{ flex: 1 }}>
      <View style={[F.tools, { backgroundColor: c.gutterBg, borderColor: c.gutterText + "44" }]}>
        {tools}
        <View style={{ flex: 1 }} />
        {run}
      </View>
      <CodeSurface
        ref={surface}
        file={{ id: FILE, text: draftRef.current, lang }}
        options={{}}
        suggest={lang === "html" || lang === "json" ? undefined : (text, pos) => suggestionsAt(text, pos, { lang, modules })}
        onChange={(_, text) => changed(text)}
        onFocusChange={(on) => {
          setTyping(on);
          if (!on) commit();
        }}
      />
    </View>
  );

  const actions = (
    <View style={styles.actions}>
      {checks ? (
        <TouchableOpacity style={styles.actionBtn} onPress={runCheck} disabled={test?.running}>
          <Ionicons name="checkmark-done-outline" size={16} color={T.accent} />
          <Text style={styles.actionText}>{t("בדיקת תחביר")}</Text>
        </TouchableOpacity>
      ) : null}
      {run ? (
        <TouchableOpacity style={styles.actionBtn} onPress={runTest} disabled={test?.running}>
          <Ionicons name="play-outline" size={16} color={T.accent} />
          <Text style={styles.actionText}>{test?.running ? t("רץ…") : t("הרצת בדיקה")}</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity style={styles.actionBtn} onPress={() => setHelp(true)}>
        <Ionicons name="help-circle-outline" size={16} color={T.accent} />
        <Text style={styles.actionText}>{t("עזרה ודוגמאות")}</Text>
      </TouchableOpacity>
    </View>
  );

  const results = test?.text || test?.error || logs ? (
    <View style={{ gap: 6 }}>
      {test?.text ? <Text style={words} selectable>{test.text}</Text> : null}
      {test?.error ? (
        <TouchableOpacity style={styles.errorBox} onPress={() => jumpToLine(badLine)} disabled={!badLine} activeOpacity={0.7}>
          <Text style={[words, { color: T.red }]} selectable>
            {test.module
              ? t("שגיאה במודול {0}{1}: {2}", test.module, test.moduleLine ? t(" (שורה {0})", test.moduleLine) : "", test.error)
              : badLine
                ? t("שגיאה בשורה {0}: {1}", badLine, test.error)
                : t("שגיאה: {0}", test.error)}
          </Text>
          {badText !== null && badText !== undefined ? (
            <RNText style={[mono.text, { color: T.red }]} selectable>{`${badLine} | ${badText}`}</RNText>
          ) : null}
          {badLine ? <Text style={styles.jumpHint}>{t("לחיצה כאן קופצת לשורה")}</Text> : null}
          {explainError(test.error) ? (
            <Text style={[words, { color: T.text }]}>{`💡 ${t(...explainError(test.error))}`}</Text>
          ) : null}
        </TouchableOpacity>
      ) : null}
      <ConsolePanel c={c} logs={logs} onClear={() => setLogs(null)} />
    </View>
  ) : null;
  // Under the open editor, once the keyboard is down.
  const below = results && !typing ? (
    <ScrollView style={{ maxHeight: screenH * 0.35, flexGrow: 0 }} contentContainerStyle={{ padding: 10 }}>{results}</ScrollView>
  ) : null;

  const modals = (
    <>
      <HelpModal
        visible={help}
        onClose={() => setHelp(false)}
        onUseExample={(code) => {
          setHelp(false);
          put(code);
          setTest(null);
        }}
      />
      <AiPanel
        visible={ai}
        onClose={() => setAi(false)}
        lang={lang}
        title={title}
        code={draft}
        onApply={(code) => {
          setAi(false);
          if (typeof code === "string" && code !== draftRef.current) put(code);
          setTest({ text: t("השינויים של ה-AI הוחלו. אפשר לבטל עם ↶.") });
        }}
      />
    </>
  );

  if (embedded) {
    return (
      <View style={{ flex: 1 }}>
        {editor}
        {below}
        {modals}
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Preview code={draft} lang={lang} c={c} title={title} onPress={() => setFull(true)} />
      {actions}
      {full ? null : results}
      <Modal visible={full} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { commit(); setFull(false); }}>
        <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={[F.head, { borderColor: c.gutterText + "44" }]}>
            <RNText style={[F.headTitle, { color: c.text }]} numberOfLines={1}>{title || t("עורך הקוד")}</RNText>
            <TouchableOpacity onPress={() => { commit(); setFull(false); }} hitSlop={10} testID="code-done">
              <Text style={[styles.done, { color: c.caret }]}>{t("סיום")}</Text>
            </TouchableOpacity>
          </View>
          {full ? editor : null}
          {below}
        </SafeAreaView>
        {full ? modals : null}
      </Modal>
      {full ? null : modals}
    </View>
  );
}

const mono = StyleSheet.create({
  text: { fontFamily: MONO, fontSize: 12, color: "#888", textAlign: "left", writingDirection: "ltr" },
});

const styles = themedStyles(() => StyleSheet.create({
    actions: { flexDirection: "row-reverse", gap: 16, alignItems: "center", flexWrap: "wrap" },
    actionBtn: { flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingVertical: 4 },
    actionText: { color: T.accent, fontWeight: "700" },
    errorBox: { gap: 4 },
    jumpHint: { fontSize: 11, color: T.textSecondary, textAlign: "right" },
    preview: { fontSize: 13, color: T.textSecondary, textAlign: "right" },
    sheet: { flex: 1, backgroundColor: T.bg, paddingTop: 12 },
    header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
    headerTitle: { fontSize: 17, fontWeight: "800", color: T.text },
    done: { fontSize: 16, fontWeight: "700", color: T.accent },
    groupTitle: { fontSize: 13, fontWeight: "700", color: T.textSecondary, textAlign: "right", marginTop: 10 },
    para: { fontSize: 14, color: T.text, textAlign: "right", lineHeight: 20 },
    helpRow: { backgroundColor: T.cardBg, borderRadius: 12, padding: 10, gap: 4, borderWidth: 1, borderColor: T.border },
    example: { backgroundColor: T.cardBg, borderRadius: 12, padding: 10, gap: 8, borderWidth: 1, borderColor: T.border },
    exampleHead: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
    exampleTitle: { fontSize: 15, fontWeight: "700", color: T.text },
    useBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: T.accent },
    useText: { color: "#fff", fontWeight: "700", fontSize: 13 },
}));

// Code styles stay out of themedStyles: English mirroring would flip them.
const F = StyleSheet.create({
    box: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden", direction: "ltr", padding: 10, gap: 6 },
    code: { fontFamily: MONO, fontSize: 12, lineHeight: 18, textAlign: "left", writingDirection: "ltr" },
    boxFoot: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 6 },
    more: { flex: 1, fontSize: 11, textAlign: "left" },
    edit: { fontSize: 14, fontWeight: "700" },
    tools: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 6, paddingHorizontal: 10, height: 42, borderBottomWidth: StyleSheet.hairlineWidth },
    run: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 6, backgroundColor: "#2FA84F", borderRadius: 14, height: 28, paddingHorizontal: 12 },
    runText: { color: "#fff", fontWeight: "700", fontSize: 13 },
    head: { flexDirection: "row", direction: "ltr", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, height: 46, borderBottomWidth: StyleSheet.hairlineWidth },
    headTitle: { fontFamily: MONO, fontSize: 14, fontWeight: "700", flex: 1, marginRight: 12, textAlign: "left" },
});
