/**
 * The place code is typed in: a WebView with the page in surfacePage.js.
 * It holds several open files at once, each with its own undo and place,
 * and keeps the text of each here too, so nothing waits for the page when
 * the code is saved, and nothing is lost if the phone ends the page.
 *
 * If the page doesn't open at all, a plain text field takes its place: the
 * editor that could fix the page must not depend on it.
 */
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Keyboard, Platform, TextInput, View } from "react-native";
import { WebView } from "react-native-webview";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import { inflateSync, strFromU8 } from "fflate";
import { t } from "../../../shared/i18n";
import { darkTheme as T } from "../../../shared/theme.js";
import { MONO } from "../../../shared/monoFont.js";
import { base64ToBytes } from "../miniAppFiles.js";
import { CODE_COLORS } from "./codeTokens.js";
import { applyChanges, surfaceHtml } from "./surfacePage.js";

const SIZE_KEY = "code_editor_font_size";
const WRAP_KEY = "code_editor_wrap";
const OPENS_WITHIN = 9000;

let library = null;
/** CodeMirror, unpacked the first time an editor opens. */
const codeMirror = () => (library ??= strFromU8(inflateSync(base64ToBytes(require("./codemirror.generated.js").CODEMIRROR))));
let compiler = null;
/** The compiler the script sandbox carries, for the check while typing. */
const sucrase = () => (compiler ??= require("../scripts/langs/runtimes.generated.js").LANG_RUNTIMES.ts);

const palette = () => {
  const dark = !!T.isDark;
  const c = dark ? CODE_COLORS.dark : CODE_COLORS.light;
  return {
    dark,
    colors: {
      ...c,
      red: "#E06C75",
      line: `${c.gutterText}44`,
      selection: dark ? "rgba(97,175,239,0.32)" : "rgba(64,120,242,0.24)",
      activeLine: dark ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.035)",
      caretSoft: `${c.caret}22`,
      key: dark ? "#2F343D" : "#FFFFFF",
      keyDown: dark ? "#454B57" : "#D5D8DE",
    },
  };
};

const labels = () => ({
  code: t("קוד"), undo: t("ביטול השינוי האחרון"), redo: t("ביצוע מחדש"), left: t("שמאלה"), right: t("ימינה"), up: t("למעלה"), down: t("למטה"),
  select: t("בחירה עם החיצים"), tab: t("הזחה"), hide: t("סגירת המקלדת"),
  definition: t("להגדרה"), usages: t("שימושים"), word: t("בחירת מילה"), line: t("בחירת שורה"), block: t("הרחבת הבחירה"),
  copy: t("העתקה"), cut: t("גזירה"), paste: t("הדבקה"), comment: t("הערה"), duplicate: t("שכפול שורה"), moveUp: t("שורה למעלה"),
  moveDown: t("שורה למטה"), deleteLine: t("מחיקת שורה"), indent: t("הזחה פנימה"), outdent: t("הזחה החוצה"),
  find: t("חיפוש"), replaceWith: t("החלפה ב…"), replace: t("החלפה"), replaceAll: t("הכול"), previous: t("הקודם"), next: t("הבא"),
  close: t("סגירה"), matchCase: t("התאמת אותיות גדולות וקטנות"), wholeWord: t("מילה שלמה"), regexp: t("תבנית (regex)"),
  inAllFiles: t("בכל הקבצים"), putBack: t("להחזיר"), unknown: t("{0} לא מוגדר בקובץ"),
  closeTag: t("התגית הסוגרת לא מתאימה לתגית הפותחת"),
});

/**
 * Props:
 *   file { id, text, lang, readOnly, base, pos, top }   the one to show; text counts only when it is opened
 *   options { check, names, globals, nav, searchAll }   what the page checks and offers (read once)
 *   suggest(text, pos, id) -> [{ label, insert, from, also }]
 *   onChange(id, text), onInfo(info), onFocusChange(on), onAsk(message)
 * Ref: go, act, find, set, close, compare, problems, outline, blur, textOf, look, setLook.
 */
const CodeSurface = forwardRef(function CodeSurface({ file, options, suggest, onChange, onInfo, onFocusChange, onAsk, onLook, style }, ref) {
  const web = useRef(null);
  const box = useRef(null);
  const [run, setRun] = useState(0); // a new page after the phone ended the last one
  const [failed, setFailed] = useState(false);
  const [look, setLookState] = useState(null); // { size, wrap }
  const ready = useRef(false);
  const waiting = useRef([]);
  const texts = useRef(new Map());
  const known = useRef(new Set()); // files this page has
  const files = useRef(new Map()); // id -> the last `file` given for it
  const places = useRef(new Map()); // id -> { pos, top }
  const trouble = useRef(new Map()); // id -> problems shown
  const comparing = useRef(new Set());
  const asked = useRef({}); // answers someone waits for
  const suggestTimer = useRef(null);
  const props = useRef({});
  props.current = { file, options, suggest, onChange, onInfo, onFocusChange, onAsk, onLook };
  const c = palette().colors;

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(SIZE_KEY), AsyncStorage.getItem(WRAP_KEY)])
      .catch(() => [])
      .then(([size, wrap]) => setLookState({ size: Math.min(26, Math.max(9, Number(size) || 13)), wrap: wrap !== "no" }));
  }, []);
  const setLook = (next) => {
    const now = { ...look, ...next };
    now.size = Math.min(26, Math.max(9, now.size));
    setLookState(now);
    AsyncStorage.setItem(SIZE_KEY, String(now.size)).catch(() => {});
    AsyncStorage.setItem(WRAP_KEY, now.wrap ? "yes" : "no").catch(() => {});
    send({ t: "options", options: now });
    onLook?.(now);
  };
  useEffect(() => {
    if (look) onLook?.(look);
  }, [!!look]);

  const post = (m) => web.current?.injectJavaScript(`self.__ed(${JSON.stringify(JSON.stringify(m)).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029")});true;`);
  const send = (m) => (ready.current ? post(m) : waiting.current.push(m));

  if (file && !texts.current.has(file.id)) texts.current.set(file.id, String(file.text ?? "").replace(/\r\n?/g, "\n"));
  if (file) files.current.set(file.id, file);

  const open = (f, more = {}) => {
    const first = !known.current.has(f.id);
    known.current.add(f.id);
    const at = places.current.get(f.id) || { pos: f.pos, top: f.top };
    post({ t: "open", id: f.id, lang: f.lang, readOnly: !!f.readOnly, ...(first ? { text: texts.current.get(f.id), base: f.base ?? null, first: true, ...(at.pos !== undefined ? at : {}) } : {}), ...more });
    if (first && trouble.current.has(f.id)) post({ t: "problems", id: f.id, list: trouble.current.get(f.id) });
    if (first && comparing.current.has(f.id)) post({ t: "compare", on: true });
  };

  const goneTo = useRef(null); // a place asked for together with a file that opens now
  useEffect(() => {
    if (!ready.current || !file) return;
    open(file, goneTo.current?.id === file.id ? goneTo.current.at : {});
    goneTo.current = null;
  }, [file?.id]);

  const started = () => {
    ready.current = true;
    known.current = new Set();
    const o = props.current.options || {};
    post({ t: "init", labels: labels(), ...palette(), options: { size: look.size, wrap: look.wrap, ...o } });
    if (o.check) web.current?.injectJavaScript(`${sucrase()};true;`);
    if (props.current.file) open(props.current.file, goneTo.current?.id === props.current.file.id ? goneTo.current.at : {});
    goneTo.current = null;
    waiting.current.splice(0).forEach(post);
    tellKeyboard();
  };

  // The page stopped (memory, a crash): a new one, with the files as they are here.
  const again = () => {
    ready.current = false;
    props.current.onFocusChange?.(false);
    setRun((n) => n + 1);
  };
  useEffect(() => {
    if (!look || failed) return undefined;
    const timer = setTimeout(() => !ready.current && setFailed(true), OPENS_WITHIN);
    return () => clearTimeout(timer);
  }, [run, !!look, failed]);

  const changed = (id, text) => {
    texts.current.set(id, text);
    props.current.onChange?.(id, text);
  };

  const offerSuggestions = (info) => {
    clearTimeout(suggestTimer.current);
    if (!props.current.suggest || !info.focus || info.selected) return;
    suggestTimer.current = setTimeout(() => {
      const list = props.current.suggest(texts.current.get(info.id) || "", info.pos, info.id) || [];
      post({ t: "strip", pos: info.pos, list: list.slice(0, 24) });
    }, 80);
  };

  const onMessage = async (e) => {
    let m;
    try {
      m = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (m.t === "ready") started();
    else if (m.t === "change") {
      const text = applyChanges(texts.current.get(m.id) ?? "", m.changes);
      // The two copies went apart (it should not happen): take the page's.
      if (text.length !== m.length) return post({ t: "full", id: m.id });
      changed(m.id, text);
    } else if (m.t === "full") changed(m.id, m.text);
    else if (m.t === "info") {
      places.current.set(m.id, { pos: m.pos, top: m.top });
      props.current.onInfo?.(m);
      offerSuggestions(m);
    } else if (m.t === "focus") props.current.onFocusChange?.(m.on);
    else if (m.t === "size") setLook({ size: m.size });
    else if (m.t === "outline") {
      asked.current.outline?.(m.list);
      asked.current.outline = null;
    } else if (m.t === "error") {
      if (!ready.current) setFailed(true);
      else console.warn(`code editor: ${m.message}`);
    } else if (m.t === "ask" && m.what === "copy") Clipboard.setStringAsync(m.text).catch(() => {});
    else if (m.t === "ask" && m.what === "paste") {
      const text = await Clipboard.getStringAsync().catch(() => "");
      if (text) post({ t: "insert", text });
    } else if (m.t === "ask") props.current.onAsk?.(m);
  };

  useImperativeHandle(ref, () => ({
    /** Goes to a place: in the open file, or in `id` when that opens now. at: { line, col, len } or { pos }. */
    go(at, id) {
      if (id && id !== props.current.file?.id) goneTo.current = { id, at: { ...at, focus: false } };
      else send({ t: "go", quiet: true, ...at });
    },
    act: (name) => send({ t: "act", name }),
    find(text) {
      web.current?.requestFocus?.();
      send({ t: "find", text });
    },
    blur: () => send({ t: "blur" }),
    focus() {
      web.current?.requestFocus?.();
      send({ t: "focus" });
    },
    /** New text that was not typed here (formatting, AI, replacing in all files). */
    set(id, text) {
      const clean = String(text).replace(/\r\n?/g, "\n");
      if (!texts.current.has(id) || texts.current.get(id) === clean) return;
      texts.current.set(id, clean);
      if (known.current.has(id)) send({ t: "set", id, text: clean });
      setPlain((n) => n + 1);
    },
    close(id) {
      [texts, files, places, trouble].forEach((r) => r.current.delete(id));
      comparing.current.delete(id);
      if (known.current.delete(id)) send({ t: "close", id });
    },
    compare(on) {
      const id = props.current.file?.id;
      on ? comparing.current.add(id) : comparing.current.delete(id);
      send({ t: "compare", on });
    },
    problems(id, list) {
      trouble.current.set(id, list);
      if (known.current.has(id)) send({ t: "problems", id, list });
    },
    outline: () =>
      new Promise((done) => {
        if (!ready.current) return done([]);
        asked.current.outline = done;
        post({ t: "outline" });
        return setTimeout(() => done([]), 4000);
      }),
    textOf: (id) => texts.current.get(id),
    placeOf: (id) => places.current.get(id),
    setLook,
  }));

  // ---- the keyboard: how much of this view it covers ----
  const keyboardTop = useRef(null);
  const [covered, setCovered] = useState(0);
  const tellKeyboard = useCallback(() => {
    if (keyboardTop.current === null || !box.current?.measureInWindow) {
      setCovered(0);
      if (ready.current) post({ t: "keyboard", height: 0 });
      return;
    }
    box.current.measureInWindow((x, y, w, h) => {
      const over = keyboardTop.current === null || !Number.isFinite(y + h) ? 0 : Math.max(0, Math.min(h, y + h - keyboardTop.current));
      setCovered(over);
      if (ready.current) post({ t: "keyboard", height: over });
    });
  }, []);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const shown = (e) => {
      const end = e?.endCoordinates;
      keyboardTop.current = end && end.height > 0 ? end.screenY : null;
      tellKeyboard();
    };
    const hidden = () => {
      keyboardTop.current = null;
      tellKeyboard();
    };
    const subs = [
      Keyboard.addListener(ios ? "keyboardWillChangeFrame" : "keyboardDidShow", shown),
      Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", hidden),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      clearTimeout(suggestTimer.current);
    };
  }, []);

  // ---- without the page ----
  const [, setPlain] = useState(0);
  const plainField = file ? (
    <TextInput
      key={file.id}
      testID="code-plain"
      multiline
      editable={!file.readOnly}
      defaultValue={texts.current.get(file.id)}
      onChangeText={(text) => changed(file.id, text)}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => onFocusChange?.(false)}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      smartQuotesType="disabled"
      smartDashesType="disabled"
      style={{ flex: 1, padding: 10, marginBottom: covered, color: c.text, fontFamily: MONO, fontSize: look?.size || 13, textAlign: "left", textAlignVertical: "top", writingDirection: "ltr" }}
    />
  ) : null;

  const html = useMemo(() => (failed || !look ? null : surfaceHtml(codeMirror(), c.bg)), [failed, !!look]);

  return (
    <View ref={box} collapsable={false} style={[{ flex: 1, backgroundColor: c.bg }, style]} onLayout={tellKeyboard}>
      {failed ? (
        plainField
      ) : html ? (
        <WebView
          key={run}
          ref={web}
          testID="code-surface"
          source={{ html }}
          style={{ flex: 1, backgroundColor: c.bg }}
          containerStyle={{ backgroundColor: c.bg }}
          originWhitelist={["*"]}
          javaScriptEnabled
          onMessage={onMessage}
          onShouldStartLoadWithRequest={(req) => /^(about:|data:)/.test(req.url)}
          setSupportMultipleWindows={false}
          cacheEnabled={false}
          // The page has its own keys and places itself above the keyboard.
          hideKeyboardAccessoryView
          keyboardDisplayRequiresUserAction={false}
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          automaticallyAdjustContentInsets={false}
          contentInsetAdjustmentBehavior="never"
          textZoom={100}
          onContentProcessDidTerminate={again}
          onRenderProcessGone={again}
          onError={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
});

export default CodeSurface;
