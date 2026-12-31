/**
 * A code editor for a project of many files, made for a phone: open files as
 * tabs, a list of files that finds them by a few letters, search and replace
 * in every file, the parts of a file, jumping to where a name is made and
 * back, and mistakes marked at their line. Used for the apps the user built
 * (AppWorkspace.js) and for בית's own code (own/OwnCode.js).
 *
 * What is typed is kept by itself a moment later (onWrite), so there is no
 * "save" to forget. Typing happens in CodeSurface.js.
 */
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Alert, AppState, FlatList, ScrollView, StyleSheet, Text as RNText, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
// Not the mirrored icons: code is left to right in both languages.
import { Ionicons } from "@expo/vector-icons";
import { t } from "../../../shared/i18n";
import { darkTheme as T } from "../../../shared/theme.js";
import { MONO } from "../../../shared/monoFont.js";
import { CODE_COLORS } from "./codeTokens.js";
import { findDefinition, matchFiles, replaceInFiles, searchFiles, searchPattern } from "./codeNav.js";
import CodeSurface from "./CodeSurface.js";

const WRITE_AFTER = 700;
const CHECK_AFTER = 500;
const FORMATTABLE = new Set(["js", "ts", "jsx"]);
const ICONS = { js: "logo-javascript", ts: "code-slash", jsx: "logo-react", python: "logo-python", lua: "moon-outline", ruby: "diamond-outline", css: "logo-css3", html: "logo-html5", json: "settings-outline" };
const ICON_COLORS = { js: "#E5C07B", ts: "#61AFEF", jsx: "#56B6C2", python: "#98C379", lua: "#C678DD", ruby: "#E06C75", css: "#61AFEF", html: "#E06C75", json: "#D19A66" };
const KIND = { function: ["ƒ", "#61AFEF"], class: ["C", "#E5C07B"], const: ["=", "#D19A66"] };

const nameOf = (path) => path.slice(path.lastIndexOf("/") + 1);
const folderOf = (path) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

/**
 * Props:
 *   files [{ path, lang, readOnly?, changed?, canDelete? }], read(path) -> text
 *   original(path) -> the text before any change, or null   (for "show changes" and putting back)
 *   onWrite({ path: text })                                 what was typed, a moment later
 *   all() -> { path: text }                                 the files that search looks in
 *   check(path, text) -> [{ line, col?, message, severity }] or a promise of it
 *   resolve(from, name) -> path or null                     what an import means
 *   suggest(path, text, pos) -> suggestions
 *   pageCheck { check, names, globals }                     what the page itself checks
 *   format(text, lang) -> { text } or { error, line }
 *   onAdd(name, folder) -> path or an error in words, onDelete(path)
 *   run { label, onPress, disabled }                        the button at the top
 *   tools [{ icon, label, onPress, on }], below             more at the bottom (a terminal)
 *   storeKey, start { path, line, col }, onOpen(path), onClose
 * Ref: flush(), open(path, at), problems(path, list), text(path).
 */
const CodeWorkspace = forwardRef(function CodeWorkspace({
  files, read, original, onWrite, all, check, resolve, suggest, pageCheck, format, onAdd, onDelete, run, tools = [], below, storeKey, start, onOpen, onClose, title,
}, ref) {
  const c = T.isDark ? CODE_COLORS.dark : CODE_COLORS.light;
  const S = useMemo(() => sheet(c), [c]);
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const surface = useRef(null);
  const [tabs, setTabs] = useState(start?.path ? [start.path] : []);
  const [active, setActive] = useState(start?.path || null);
  const [panel, setPanel] = useState(start?.path ? null : "files");
  const [info, setInfo] = useState(null);
  const [typing, setTyping] = useState(false);
  const [look, setLook] = useState({ size: 13, wrap: true });
  const [comparing, setComparing] = useState(false);
  const [trail, setTrail] = useState([]); // places left by a jump
  const [recent, setRecent] = useState([]);
  const [note, setNote] = useState(null);
  const [search, setSearch] = useState({ query: "", replacement: "", caseSensitive: false, wholeWord: false, regexp: false });
  const places = useRef({});
  const byPath = useMemo(() => new Map(files.map((f) => [f.path, f])), [files]);
  const live = useRef({});
  live.current = { files, byPath, read, onWrite, check, tabs, active, recent };

  // ---- what was typed, kept a moment later ----
  const pending = useRef({});
  const writeTimer = useRef(null);
  const flush = useCallback(() => {
    clearTimeout(writeTimer.current);
    const now = pending.current;
    pending.current = {};
    if (Object.keys(now).length) live.current.onWrite(now);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, []);
  /** The newest text of a file: as typed, or as kept. */
  const textOf = (path) => pending.current[path] ?? live.current.read(path) ?? "";
  const allNow = () => ({ ...all(), ...pending.current });

  // ---- checks ----
  const checkTimer = useRef(null);
  const checkRound = useRef(0);
  const runCheck = async (path) => {
    if (!live.current.check || live.current.byPath.get(path)?.readOnly) return;
    const round = ++checkRound.current;
    const list = (await live.current.check(path, textOf(path))) || [];
    if (round === checkRound.current) surface.current?.problems(path, list);
  };
  const checkLater = (path) => {
    clearTimeout(checkTimer.current);
    checkTimer.current = setTimeout(() => runCheck(path), CHECK_AFTER);
  };
  useEffect(() => () => clearTimeout(checkTimer.current), []);

  const onChange = (path, text) => {
    pending.current[path] = text;
    clearTimeout(writeTimer.current);
    writeTimer.current = setTimeout(flush, WRITE_AFTER);
    checkLater(path);
  };

  // ---- open files ----
  const loaded = useRef(!storeKey);
  useEffect(() => {
    if (!storeKey) return;
    AsyncStorage.getItem(storeKey)
      .then((v) => {
        const was = JSON.parse(v || "null");
        if (!was) return;
        const there = (p) => live.current.byPath.has(p);
        places.current = was.places || {};
        setRecent((now) => [...now, ...(was.recent || []).filter((p) => there(p) && !now.includes(p))]);
        const old = (was.tabs || []).filter(there);
        setTabs((now) => [...old, ...now.filter((p) => !old.includes(p))]);
        if (!start?.path && was.active && there(was.active)) {
          setActive(was.active);
          setPanel(null);
        }
      })
      .catch(() => {})
      .finally(() => (loaded.current = true));
  }, [storeKey]);
  const remember = () => {
    if (!storeKey || !loaded.current) return;
    const { tabs: open, active: now, recent: last } = live.current;
    const kept = {};
    for (const p of new Set([...open, ...last.slice(0, 20)])) {
      const at = surface.current?.placeOf(p) || places.current[p];
      if (at) kept[p] = at;
    }
    places.current = kept;
    AsyncStorage.setItem(storeKey, JSON.stringify({ tabs: open.slice(-12), active: now, recent: last.slice(0, 20), places: kept })).catch(() => {});
  };
  const rememberRef = useRef(remember);
  rememberRef.current = remember;
  useEffect(() => {
    rememberRef.current();
    if (active) {
      onOpen?.(active);
      runCheck(active);
      setRecent((list) => [active, ...list.filter((p) => p !== active)].slice(0, 20));
    }
    setComparing(false);
    setNote(null);
  }, [active, tabs.length]);
  useEffect(() => {
    if (start?.line) surface.current?.go({ line: start.line, col: start.col });
    return () => rememberRef.current();
  }, []);

  const awaited = useRef(null); // a file just made, that is not in the list yet
  const open = (path, at) => {
    if (!live.current.byPath.has(path)) {
      awaited.current = path;
      return;
    }
    awaited.current = null;
    if (at) surface.current?.go(at, path);
    setTabs((list) => (list.includes(path) ? list : [...list, path]));
    setActive(path);
    setPanel(null);
  };
  const here = () => (active ? { path: active, ...(surface.current?.placeOf(active) || {}) } : null);
  /** Goes somewhere and remembers where from, for the way back. */
  const jump = (path, at) => {
    const from = here();
    if (from) setTrail((list) => [...list.slice(-30), from]);
    open(path, at);
  };
  const back = () => {
    const last = trail[trail.length - 1];
    if (!last) return;
    setTrail(trail.slice(0, -1));
    open(last.path, { pos: last.pos || 0 });
  };
  const closeTab = (path) => {
    flush();
    const at = tabs.indexOf(path);
    const rest = tabs.filter((p) => p !== path);
    places.current[path] = surface.current?.placeOf(path) || places.current[path];
    surface.current?.close(path);
    setTabs(rest);
    if (active === path) {
      setActive(rest[Math.min(at, rest.length - 1)] || null);
      if (!rest.length) setPanel("files");
    }
  };
  // A file that is gone (deleted here or by the terminal) closes its tab.
  useEffect(() => {
    if (byPath.has(awaited.current)) open(awaited.current);
    const gone = tabs.filter((p) => !byPath.has(p));
    if (!gone.length) return;
    gone.forEach((p) => {
      delete pending.current[p];
      surface.current?.close(p);
    });
    const rest = tabs.filter((p) => byPath.has(p));
    setTabs(rest);
    if (active && !byPath.has(active)) setActive(rest[rest.length - 1] || null);
  }, [byPath]);
  // Text that changed elsewhere (the terminal, an update): into the open files.
  useEffect(() => {
    for (const p of live.current.tabs) if (byPath.has(p) && !(p in pending.current)) surface.current?.set(p, read(p) ?? "");
  }, [files]);

  const setTexts = (changes) => {
    for (const [p, text] of Object.entries(changes)) {
      surface.current?.set(p, text);
      pending.current[p] = text;
    }
    flush();
    if (active) checkLater(active);
  };

  useImperativeHandle(ref, () => ({
    flush,
    open: jump,
    text: textOf,
    problems: (path, list) => surface.current?.problems(path, list),
  }));

  const leave = () => {
    flush();
    remember();
    onClose();
  };

  // ---- what the page asks for ----
  const project = { read: (p) => (live.current.byPath.has(p) ? textOf(p) : null), resolve: resolve || (() => null) };
  const say = (text) => setNote(text);
  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(null), 3500);
    return () => clearTimeout(timer);
  }, [note]);
  const onAsk = (m) => {
    if (m.what === "definition") {
      const to = findDefinition({ path: active, text: textOf(active), word: m.word, line: m.line }, project);
      if (to && byPath.has(to.path)) return jump(to.path, { line: to.line, col: to.col, len: to.len });
      return say(m.word ? t("לא נמצא איפה {0} מוגדר", m.word) : t("אין כאן שם לחפש"));
    }
    if (m.what === "usages") {
      setSearch((s) => ({ ...s, query: m.word, wholeWord: true, caseSensitive: true, regexp: false }));
      return show("search");
    }
    if (m.what === "searchAll") {
      if (m.text && !m.text.includes("\n")) setSearch((s) => ({ ...s, query: m.text }));
      return show("search");
    }
    if (m.what === "files") return show("files");
    if (m.what === "save") {
      flush();
      return say(t("נשמר"));
    }
    return undefined;
  };
  const show = (name) => {
    surface.current?.blur();
    setPanel((now) => (now === name ? null : name));
  };

  const formatNow = async () => {
    const f = byPath.get(active);
    const got = await format(textOf(active), f.lang);
    if (got?.text !== undefined) {
      setTexts({ [active]: got.text });
      say(t("הקוד סודר ✓"));
    } else {
      say(t("אי אפשר לסדר: {0}", got?.error || ""));
      if (got?.line) surface.current?.go({ line: got.line });
    }
  };

  const file = active ? byPath.get(active) : null;
  const before = file && original ? original(file.path) : null;
  const isChanged = !!file && before !== null && before !== undefined && textOf(file.path) !== before;
  const canFormat = !!format && !!file && !file.readOnly && FORMATTABLE.has(file.lang);

  const compare = (on) => {
    surface.current?.compare(on);
    setComparing(on);
  };
  const putBack = () =>
    Alert.alert(nameOf(active), t("להחזיר את הקובץ כמו שהיה לפני השינויים?"), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("להחזיר"), style: "destructive", onPress: () => setTexts({ [active]: before }) },
    ]);
  const remove = () =>
    Alert.alert(t("מחיקת הקובץ"), t("למחוק את {0}?", nameOf(active)), [
      { text: t("ביטול"), style: "cancel" },
      {
        text: t("מחיקה"),
        style: "destructive",
        onPress: () => {
          delete pending.current[active];
          onDelete(active);
        },
      },
    ]);

  // ---- drawing ----
  const menu = [
    canFormat && { icon: "color-wand-outline", label: t("סידור הקוד"), onPress: formatNow },
    isChanged && { icon: "git-compare-outline", label: comparing ? t("הסתרת השינויים") : t("הצגת השינויים"), onPress: () => compare(!comparing) },
    isChanged && !file.readOnly && { icon: "arrow-undo-circle-outline", label: t("להחזיר את הקובץ כמו שהיה"), onPress: putBack },
    { icon: "return-down-back-outline", label: look.wrap ? t("שורות ארוכות: נשברות לפי המסך") : t("שורות ארוכות: גלילה לצדדים"), onPress: () => surface.current?.setLook({ wrap: !look.wrap }), stay: true },
    { icon: "contract-outline", label: t("קיפול כל הפונקציות"), onPress: () => surface.current?.act("fold") },
    { icon: "expand-outline", label: t("פתיחת כל הקיפולים"), onPress: () => surface.current?.act("unfold") },
    { icon: "copy-outline", label: t("העתקת כל הקובץ"), onPress: () => Clipboard.setStringAsync(textOf(active)).then(() => say(t("הועתק"))).catch(() => {}) },
    file?.canDelete && onDelete && { icon: "trash-outline", label: t("מחיקת הקובץ"), onPress: remove, red: true },
  ].filter(Boolean);

  const panels = {
    files: () => <FilesPanel {...{ c, S, files, recent, active, title, onAdd, onOpen: (p) => (active && p !== active ? jump(p) : open(p)), onClose: () => setPanel(null), closable: !!active }} />,
    search: () => <SearchPanel {...{ c, S, search, setSearch, allNow, byPath, onOpen: jump, onReplace: setTexts, onClose: () => setPanel(null) }} />,
    outline: () => <OutlinePanel {...{ c, S, load: () => surface.current?.outline() || Promise.resolve([]), lines: info?.lines, line: info?.line, onGo: (line, col, len) => { setPanel(null); setTrail((l) => [...l.slice(-30), here()]); surface.current?.go({ line, col, len }); }, onClose: () => setPanel(null) }} />,
    more: () => (
      <Panel S={S} c={c} title={file ? nameOf(file.path) : ""} onClose={() => setPanel(null)}>
        <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
          <View style={S.sizeRow}>
            <RNText style={[S.menuText, { flex: 1 }]}>{t("גודל האותיות")}</RNText>
            <TouchableOpacity style={S.sizeBtn} onPress={() => surface.current?.setLook({ size: look.size - 1 })} accessibilityLabel={t("הקטנת הגופן")}><RNText style={S.sizeText}>A−</RNText></TouchableOpacity>
            <RNText style={S.sizeNow}>{look.size}</RNText>
            <TouchableOpacity style={S.sizeBtn} onPress={() => surface.current?.setLook({ size: look.size + 1 })} accessibilityLabel={t("הגדלת הגופן")}><RNText style={S.sizeText}>A+</RNText></TouchableOpacity>
          </View>
          {menu.map((m) => (
            <TouchableOpacity key={m.label} style={S.menuRow} onPress={() => { if (!m.stay) setPanel(null); m.onPress(); }}>
              <Ionicons name={m.icon} size={20} color={m.red ? "#E06C75" : c.caret} />
              <RNText style={[S.menuText, m.red && { color: "#E06C75" }]}>{m.label}</RNText>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Panel>
    ),
  };

  const tab = (p) => {
    const f = byPath.get(p);
    if (!f) return null;
    const on = p === active;
    // Two open files with one name: the folder says which is which.
    const twice = tabs.some((x) => x !== p && nameOf(x) === nameOf(p));
    return (
      <TouchableOpacity key={p} onPress={() => (on ? show("files") : open(p))} style={[S.tab, on && S.tabOn]} accessibilityLabel={p}>
        <Ionicons name={ICONS[f.lang] || "document-outline"} size={12} color={ICON_COLORS[f.lang] || c.gutterText} />
        <RNText style={[S.tabText, { color: on ? c.text : c.gutterText }]} numberOfLines={1}>{twice ? `${nameOf(folderOf(p))}/${nameOf(p)}` : nameOf(p)}</RNText>
        {f.changed ? <View style={S.dot} /> : null}
        <TouchableOpacity onPress={() => closeTab(p)} hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }} accessibilityLabel={t("סגירת הקובץ")}>
          <Ionicons name="close" size={14} color={c.gutterText} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const tool = (icon, label, onPress, { on, disabled, id } = {}) => (
    <TouchableOpacity key={id || icon} testID={id} onPress={onPress} disabled={disabled} style={[S.tool, on && { backgroundColor: `${c.caret}33` }, disabled && { opacity: 0.3 }]} accessibilityLabel={label}>
      <Ionicons name={icon} size={21} color={on ? c.caret : c.text} />
    </TouchableOpacity>
  );

  const docked = wide && panel && panel !== "more";
  return (
    <View style={S.root} testID="code-workspace">
      <View style={S.head}>
        <TouchableOpacity onPress={leave} hitSlop={10} testID="code-close" accessibilityLabel={t("סגירה")}>
          <Ionicons name="close" size={24} color={c.caret} />
        </TouchableOpacity>
        {trail.length ? (
          <TouchableOpacity onPress={back} hitSlop={8} testID="code-back" accessibilityLabel={t("חזרה למקום הקודם")}>
            <Ionicons name="arrow-undo-outline" size={20} color={c.caret} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={{ flex: 1 }} onPress={() => show("files")} testID="code-title">
          <RNText style={S.headTitle} numberOfLines={1}>{file ? nameOf(file.path) : title}</RNText>
          {note || file ? (
            <RNText style={S.headSub} numberOfLines={1}>{note || [folderOf(file.path), info && info.id === active ? `${info.line}:${info.col}` : ""].filter(Boolean).join("  ")}</RNText>
          ) : null}
        </TouchableOpacity>
        {run ? (
          <TouchableOpacity onPress={() => { flush(); run.onPress(); }} disabled={run.disabled} style={[S.run, run.disabled && { opacity: 0.35 }]} testID="code-run">
            <Ionicons name="play" size={13} color="#fff" />
            <RNText style={S.runText}>{run.label}</RNText>
          </TouchableOpacity>
        ) : null}
      </View>

      {tabs.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={S.tabs} contentContainerStyle={{ flexDirection: "row", direction: "ltr" }}>
          {tabs.map(tab)}
        </ScrollView>
      ) : null}

      <View style={S.body}>
        {docked ? <View style={S.side}>{panels[panel]()}</View> : null}
        <View style={{ flex: 1 }}>
          <CodeSurface
            ref={surface}
            file={file ? { id: file.path, text: textOf(file.path), lang: file.lang, readOnly: file.readOnly, base: before, ...(places.current[file.path] || {}) } : null}
            options={{ nav: !!resolve, searchAll: !!all, ...(pageCheck || {}) }}
            suggest={suggest ? (text, pos, id) => suggest(id, text, pos) : undefined}
            onChange={onChange}
            onInfo={setInfo}
            onFocusChange={setTyping}
            onAsk={onAsk}
            onLook={setLook}
          />
          {!file && !panel ? (
            <TouchableOpacity style={S.blank} onPress={() => show("files")}>
              <Ionicons name="code-slash" size={40} color={c.gutterText} />
              <RNText style={{ color: c.caret, fontWeight: "700", fontSize: 15 }}>{t("בחירת קובץ")}</RNText>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {comparing && !typing ? (
        <View style={S.compareBar}>
          <RNText style={[S.menuText, { flex: 1, fontSize: 13 }]}>{t("ירוק: מה שהוספת. אדום: מה שהיה.")}</RNText>
          {tool("chevron-up", t("הקודם"), () => surface.current?.act("prevChange"), { id: "prev-change" })}
          {tool("chevron-down", t("הבא"), () => surface.current?.act("nextChange"), { id: "next-change" })}
          {tool("close", t("סגירה"), () => compare(false), { id: "end-compare" })}
        </View>
      ) : null}
      {below}
      {typing || (panel && !docked) ? null : (
        <View style={S.tools}>
          {tool("documents-outline", t("קבצים"), () => show("files"), { on: panel === "files", id: "code-files" })}
          {tool("search-outline", t("חיפוש והחלפה בקובץ"), () => surface.current?.find(), { disabled: !file, id: "code-find" })}
          {tool("file-tray-stacked-outline", t("חיפוש בכל הקבצים"), () => show("search"), { on: panel === "search", id: "code-search" })}
          {tool("list-outline", t("חלקי הקובץ"), () => show("outline"), { on: panel === "outline", disabled: !file, id: "code-outline" })}
          {tool("arrow-undo-outline", t("ביטול השינוי האחרון"), () => surface.current?.act("undo"), { disabled: !info?.undo, id: "code-undo" })}
          {tool("arrow-redo-outline", t("ביצוע מחדש"), () => surface.current?.act("redo"), { disabled: !info?.redo, id: "code-redo" })}
          {tools.map((x) => tool(x.icon, x.label, () => x.onPress(active), { on: x.on, disabled: x.needsFile && (!file || file.readOnly), id: x.id }))}
          {tool("ellipsis-horizontal", t("עוד"), () => show("more"), { disabled: !file, id: "code-more" })}
        </View>
      )}
      {panel && !docked ? <View style={S.over}>{panels[panel]()}</View> : null}
    </View>
  );
});

export default CodeWorkspace;

// ---------- panels ----------

function Panel({ S, c, title, onClose, children, right }) {
  return (
    <View style={{ flex: 1 }}>
      <View style={S.panelHead}>
        <RNText style={S.panelTitle} numberOfLines={1}>{title}</RNText>
        {right}
        {onClose ? (
          <TouchableOpacity onPress={onClose} hitSlop={10} testID="panel-close" accessibilityLabel={t("סגירה")}>
            <Ionicons name="close" size={22} color={c.caret} />
          </TouchableOpacity>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const inputProps = { autoCapitalize: "none", autoCorrect: false, spellCheck: false, smartQuotesType: "disabled", smartDashesType: "disabled", autoComplete: "off" };
const listProps = { keyboardShouldPersistTaps: "handled", keyboardDismissMode: "on-drag", automaticallyAdjustKeyboardInsets: true, initialNumToRender: 24, contentContainerStyle: { paddingBottom: 60 } };

/** Every file: the ones used last, the changed ones, and the folders. A few letters find any of them. */
function FilesPanel({ c, S, files, recent, active, title, onAdd, onOpen, onClose, closable }) {
  const [query, setQuery] = useState("");
  const [openDirs, setOpenDirs] = useState(() => (files.length < 40 ? null : {})); // null: all open
  const [adding, setAdding] = useState(null);
  const by = useMemo(() => new Map(files.map((f) => [f.path, f])), [files]);
  const rows = useMemo(() => {
    if (query.trim()) return matchFiles(files.map((f) => f.path), query).map((p) => ({ file: by.get(p), full: true }));
    const out = [];
    const big = files.length >= 40;
    const last = recent.filter((p) => p !== active && by.has(p)).slice(0, 6);
    if (big && last.length) out.push({ head: t("אחרונים") }, ...last.map((p) => ({ file: by.get(p), full: true, key: `r:${p}` })));
    const changed = files.filter((f) => f.changed);
    if (big && changed.length) out.push({ head: t("קבצים ששונו") }, ...changed.slice(0, 30).map((f) => ({ file: f, full: true, key: `c:${f.path}` })));
    if (big) out.push({ head: t("כל הקבצים") });
    const isOpen = (d) => (openDirs ? !!openDirs[d] : true);
    const shown = new Set();
    // Folders first by name, each with what is in it.
    const sorted = [...files].sort((a, b) => {
      const x = a.path.split("/");
      const y = b.path.split("/");
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if (x[i] === y[i]) continue;
        const dirs = (i < x.length - 1 ? 0 : 1) - (i < y.length - 1 ? 0 : 1);
        return dirs || (x[i] < y[i] ? -1 : 1);
      }
      return 0;
    });
    for (const f of sorted) {
      const parts = f.path.split("/");
      let hidden = false;
      for (let k = 1; k < parts.length; k++) {
        const dir = parts.slice(0, k).join("/");
        if (!hidden && !shown.has(dir)) {
          shown.add(dir);
          out.push({ dir, depth: k - 1, open: isOpen(dir) });
        }
        if (!isOpen(dir)) hidden = true;
      }
      if (!hidden) out.push({ file: f, depth: parts.length - 1 });
    }
    return out;
  }, [query, files, recent, active, openDirs]);

  const add = () => {
    const got = onAdd(adding.name.trim(), adding.folder);
    if (!got) return setAdding(null);
    if (got.error) return Alert.alert("", got.error);
    setAdding(null);
    return onOpen(got.path);
  };

  return (
    <Panel
      S={S}
      c={c}
      title={title}
      onClose={closable ? onClose : undefined}
      right={onAdd ? (
        <TouchableOpacity onPress={() => setAdding(adding ? null : { name: "", folder: active ? folderOf(active) : "" })} hitSlop={8} testID="code-add" accessibilityLabel={t("קובץ חדש")}>
          <Ionicons name="add" size={25} color={c.caret} />
        </TouchableOpacity>
      ) : null}
    >
      <View style={S.fields}>
        {adding ? (
          <TextInput {...inputProps} autoFocus testID="code-new-name" style={S.field} value={adding.name} onChangeText={(name) => setAdding({ ...adding, name })} onSubmitEditing={add} placeholder={t("שם הקובץ, למשל {0}", "utils.js")} placeholderTextColor={c.gutterText} returnKeyType="done" />
        ) : (
          <TextInput {...inputProps} testID="code-file-query" style={S.field} value={query} onChangeText={setQuery} placeholder={t("חיפוש לפי שם קובץ")} placeholderTextColor={c.gutterText} clearButtonMode="while-editing" onSubmitEditing={() => query.trim() && rows[0]?.file && onOpen(rows[0].file.path)} returnKeyType="go" />
        )}
      </View>
      <FlatList
        {...listProps}
        data={rows}
        keyExtractor={(r) => r.key || (r.head ? `h:${r.head}` : r.dir ? `d:${r.dir}` : `f:${r.file.path}`)}
        renderItem={({ item }) => {
          if (item.head) return <RNText style={S.group}>{item.head}</RNText>;
          if (item.dir)
            return (
              <TouchableOpacity style={[S.row, { paddingLeft: 12 + item.depth * 14 }]} onPress={() => setOpenDirs((d) => ({ ...(d || Object.fromEntries(rows.filter((r) => r.dir).map((r) => [r.dir, true]))), [item.dir]: !item.open }))}>
                <Ionicons name={item.open ? "chevron-down" : "chevron-forward"} size={13} color={c.gutterText} />
                <Ionicons name={item.open ? "folder-open-outline" : "folder-outline"} size={16} color="#E5C07B" />
                <RNText style={[S.rowText, { fontWeight: "700" }]} numberOfLines={1}>{nameOf(item.dir)}</RNText>
              </TouchableOpacity>
            );
          const f = item.file;
          return (
            <TouchableOpacity testID={`file:${f.path}`} style={[S.row, { paddingLeft: item.full ? 14 : 14 + item.depth * 14 }, f.path === active && { backgroundColor: `${c.caret}26` }]} onPress={() => onOpen(f.path)}>
              <Ionicons name={ICONS[f.lang] || "document-outline"} size={16} color={ICON_COLORS[f.lang] || c.gutterText} />
              <View style={{ flex: 1 }}>
                <RNText style={S.rowText} numberOfLines={1}>{nameOf(f.path)}</RNText>
                {item.full && folderOf(f.path) ? <RNText style={S.rowSub} numberOfLines={1}>{folderOf(f.path)}</RNText> : null}
              </View>
              {f.readOnly ? <Ionicons name="lock-closed-outline" size={12} color={c.gutterText} /> : null}
              {f.changed ? <View style={S.dot} /> : null}
            </TouchableOpacity>
          );
        }}
      />
    </Panel>
  );
}

/** Search in every file, and replace. */
function SearchPanel({ c, S, search, setSearch, allNow, byPath, onOpen, onReplace, onClose }) {
  const [found, setFound] = useState({ groups: [], count: 0, more: false });
  const [showReplace, setShowReplace] = useState(!!search.replacement);
  const [closed, setClosed] = useState({});
  const [round, setRound] = useState(0);
  const { query, replacement, ...options } = search;
  const bad = !!query && !searchPattern(query, options);
  const texts = useRef(null);
  useEffect(() => {
    if (!texts.current || round) texts.current = allNow();
    const timer = setTimeout(() => setFound(query.length < 2 && !options.regexp ? { groups: [], count: 0, more: false } : searchFiles(texts.current, query, options)), 180);
    return () => clearTimeout(timer);
  }, [query, options.caseSensitive, options.wholeWord, options.regexp, round]);

  const rows = [];
  for (const g of found.groups) {
    rows.push({ path: g.path, count: g.hits.length });
    if (!closed[g.path]) for (const h of g.hits) rows.push({ path: g.path, hit: h });
  }
  const flag = (key, label, about) => (
    <TouchableOpacity key={key} style={[S.flag, search[key] && { backgroundColor: c.caret }]} onPress={() => setSearch({ ...search, [key]: !search[key] })} accessibilityLabel={about}>
      <RNText style={[S.flagText, search[key] && { color: "#fff" }]}>{label}</RNText>
    </TouchableOpacity>
  );
  const replaceAll = () => {
    const writable = Object.fromEntries(Object.entries(texts.current).filter(([p]) => byPath.has(p) && !byPath.get(p).readOnly));
    const r = replaceInFiles(writable, query, replacement, options);
    const n = Object.keys(r.files).length;
    if (!n) return;
    Alert.alert(t("להחליף בכל הקבצים?"), t("{0} מופעים ב-{1} קבצים. אפשר לבטל בכל קובץ פתוח עם ↶.", r.count, n), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("החלפה"), onPress: () => { onReplace(r.files); setRound((x) => x + 1); } },
    ]);
  };
  return (
    <Panel S={S} c={c} title={t("חיפוש בכל הקבצים")} onClose={onClose}>
      <View style={S.fields}>
        <TextInput {...inputProps} autoFocus={!query} testID="search-query" style={[S.field, bad && { borderColor: "#E06C75" }]} value={query} onChangeText={(q) => setSearch({ ...search, query: q })} placeholder={t("חיפוש בתוך הקוד")} placeholderTextColor={c.gutterText} clearButtonMode="while-editing" returnKeyType="search" />
        {showReplace ? (
          <View style={S.inline}>
            <TextInput {...inputProps} testID="search-replace" style={[S.field, { flex: 1 }]} value={replacement} onChangeText={(r) => setSearch({ ...search, replacement: r })} placeholder={t("החלפה ב…")} placeholderTextColor={c.gutterText} />
            <TouchableOpacity onPress={replaceAll} disabled={!found.count} style={[S.flag, !found.count && { opacity: 0.35 }]} testID="search-replace-all">
              <RNText style={[S.flagText, { color: c.caret }]}>{t("החלפת הכול")}</RNText>
            </TouchableOpacity>
          </View>
        ) : null}
        <View style={S.inline}>
          {flag("caseSensitive", "Aa", t("התאמת אותיות גדולות וקטנות"))}
          {flag("wholeWord", "ab|", t("מילה שלמה"))}
          {flag("regexp", ".*", t("תבנית (regex)"))}
          <TouchableOpacity style={[S.flag, showReplace && { backgroundColor: c.caret }]} onPress={() => setShowReplace(!showReplace)} testID="search-show-replace">
            <RNText style={[S.flagText, showReplace && { color: "#fff" }]}>{t("החלפה")}</RNText>
          </TouchableOpacity>
          <RNText style={[S.rowSub, { flex: 1, textAlign: "right" }]}>{query.length > 1 ? t("{0} ב-{1} קבצים", `${found.count}${found.more ? "+" : ""}`, found.groups.length) : ""}</RNText>
        </View>
      </View>
      <FlatList
        {...listProps}
        data={rows}
        keyExtractor={(r, i) => `${i}:${r.path}`}
        renderItem={({ item }) =>
          item.hit ? (
            <TouchableOpacity style={S.hit} testID="search-hit" onPress={() => onOpen(item.path, { line: item.hit.line, col: item.hit.col, len: item.hit.len })}>
              <RNText style={S.hitLine}>{item.hit.line}</RNText>
              <RNText style={S.hitText} numberOfLines={2}>
                {`\u2066${item.hit.text.slice(0, item.hit.at)}`}
                <RNText style={{ backgroundColor: c.findNow, color: c.text }}>{item.hit.text.slice(item.hit.at, item.hit.at + item.hit.len)}</RNText>
                {item.hit.text.slice(item.hit.at + item.hit.len)}
              </RNText>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={S.hitFile} onPress={() => setClosed({ ...closed, [item.path]: !closed[item.path] })}>
              <Ionicons name={closed[item.path] ? "chevron-forward" : "chevron-down"} size={13} color={c.gutterText} />
              <RNText style={[S.rowText, { flex: 1, fontWeight: "700" }]} numberOfLines={1}>{nameOf(item.path)}</RNText>
              <RNText style={[S.rowSub, { flexShrink: 1 }]} numberOfLines={1}>{folderOf(item.path)}</RNText>
              <RNText style={S.count}>{item.count}</RNText>
            </TouchableOpacity>
          )
        }
      />
    </Panel>
  );
}

/** The functions, components and big constants of the open file, and going to a line by its number. */
function OutlinePanel({ c, S, load, lines, line, onGo, onClose }) {
  const [list, setList] = useState(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    load().then(setList);
  }, []);
  const q = query.trim().toLowerCase();
  const number = /^:?(\d+)$/.exec(q)?.[1];
  const shown = (list || []).filter((x) => !q || x.name.toLowerCase().includes(q));
  const now = (list || []).filter((x) => x.line <= (line || 0)).pop();
  const go = () => (number ? onGo(Number(number), 1, 0) : shown[0] && onGo(shown[0].line, 1, 0));
  return (
    <Panel S={S} c={c} title={t("חלקי הקובץ")} onClose={onClose}>
      <View style={S.fields}>
        <TextInput {...inputProps} testID="outline-query" style={S.field} value={query} onChangeText={setQuery} onSubmitEditing={go} placeholder={t("שם, או מספר שורה (עד {0})", lines || "?")} placeholderTextColor={c.gutterText} returnKeyType="go" />
      </View>
      <FlatList
        {...listProps}
        data={number ? [{ line: Number(number), goLine: true }, ...shown] : shown}
        keyExtractor={(x, i) => `${i}:${x.line}`}
        ListEmptyComponent={list ? <RNText style={[S.group, { textAlign: "center", paddingTop: 30 }]}>{t("אין כאן פונקציות")}</RNText> : null}
        renderItem={({ item }) => (
          <TouchableOpacity testID={item.goLine ? "go-line" : `part:${item.name}`} style={[S.row, { paddingLeft: 14 + (item.depth || 0) * 14 }, item === now && { backgroundColor: `${c.caret}26` }]} onPress={() => onGo(item.line, 1, 0)}>
            <RNText style={[S.kind, { color: item.goLine ? c.caret : KIND[item.kind]?.[1] }]}>{item.goLine ? "→" : KIND[item.kind]?.[0]}</RNText>
            <RNText style={[S.rowText, { flex: 1 }]} numberOfLines={1}>{item.goLine ? t("לשורה {0}", item.line) : item.name}</RNText>
            {item.goLine ? null : <RNText style={S.count}>{item.line}</RNText>}
          </TouchableOpacity>
        )}
      />
    </Panel>
  );
}

// Laid out left to right like any code editor, in both languages.
const sheet = (c) => {
  const hair = StyleSheet.hairlineWidth;
  const line = `${c.gutterText}44`;
  const ltr = { textAlign: "left", writingDirection: "ltr" };
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.bg, direction: "ltr" },
    head: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 14, paddingHorizontal: 14, height: 48, borderBottomWidth: hair, borderBottomColor: line },
    headTitle: { color: c.text, fontFamily: MONO, fontSize: 14, fontWeight: "700", ...ltr },
    headSub: { color: c.gutterText, fontSize: 11, ...ltr },
    run: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 5, backgroundColor: "#2FA84F", borderRadius: 15, height: 30, paddingHorizontal: 12 },
    runText: { color: "#fff", fontSize: 14, fontWeight: "700" },
    tabs: { flexGrow: 0, borderBottomWidth: hair, borderBottomColor: line, backgroundColor: c.gutterBg },
    tab: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 6, paddingLeft: 11, paddingRight: 8, height: 36, borderTopWidth: 2, borderTopColor: "transparent", maxWidth: 220 },
    tabOn: { backgroundColor: c.bg, borderTopColor: c.caret },
    tabText: { fontFamily: MONO, fontSize: 12, flexShrink: 1 },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#E5C07B" },
    body: { flex: 1, flexDirection: "row", direction: "ltr" },
    side: { width: 300, borderRightWidth: hair, borderRightColor: line, backgroundColor: c.gutterBg },
    over: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg },
    blank: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: c.bg },
    tools: { flexDirection: "row", direction: "ltr", justifyContent: "space-around", alignItems: "center", height: 46, borderTopWidth: hair, borderTopColor: line, backgroundColor: c.gutterBg },
    tool: { width: 40, height: 36, borderRadius: 9, alignItems: "center", justifyContent: "center" },
    compareBar: { flexDirection: "row", direction: "ltr", alignItems: "center", paddingHorizontal: 12, borderTopWidth: hair, borderTopColor: line },
    panelHead: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 18, paddingHorizontal: 14, height: 48 },
    panelTitle: { flex: 1, color: c.text, fontSize: 16, fontWeight: "700", textAlign: "left" },
    fields: { paddingHorizontal: 12, paddingBottom: 8, gap: 8 },
    field: { height: 42, borderRadius: 10, borderWidth: 1, borderColor: line, backgroundColor: c.gutterBg, color: c.text, paddingHorizontal: 12, fontSize: 15, fontFamily: MONO, ...ltr },
    inline: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 8 },
    flag: { height: 34, minWidth: 40, paddingHorizontal: 10, borderRadius: 8, backgroundColor: `${c.gutterText}2E`, alignItems: "center", justifyContent: "center" },
    flagText: { color: c.text, fontSize: 13, fontWeight: "700" },
    group: { color: c.gutterText, fontSize: 12, fontWeight: "700", paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4, textAlign: "left" },
    row: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 9, minHeight: 42, paddingRight: 14, paddingVertical: 5 },
    rowText: { color: c.text, fontFamily: MONO, fontSize: 14, ...ltr },
    rowSub: { color: c.gutterText, fontFamily: MONO, fontSize: 11, ...ltr },
    kind: { width: 16, textAlign: "center", fontFamily: MONO, fontSize: 14, fontWeight: "700" },
    count: { color: c.gutterText, fontFamily: MONO, fontSize: 12, textAlign: "right" },
    hitFile: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 8, paddingHorizontal: 12, height: 36, backgroundColor: c.gutterBg },
    hit: { flexDirection: "row", direction: "ltr", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: hair, borderBottomColor: line },
    hitLine: { width: 38, color: c.gutterText, fontFamily: MONO, fontSize: 12, textAlign: "right" },
    hitText: { flex: 1, color: c.text, fontFamily: MONO, fontSize: 12.5, lineHeight: 18, ...ltr },
    menuRow: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 14, paddingHorizontal: 18, minHeight: 48 },
    menuText: { color: c.text, fontSize: 15.5, textAlign: "left" },
    sizeRow: { flexDirection: "row", direction: "ltr", alignItems: "center", gap: 10, paddingHorizontal: 18, minHeight: 52 },
    sizeBtn: { width: 48, height: 36, borderRadius: 9, backgroundColor: `${c.gutterText}2E`, alignItems: "center", justifyContent: "center" },
    sizeText: { color: c.text, fontSize: 16, fontWeight: "700" },
    sizeNow: { color: c.text, fontFamily: MONO, fontSize: 14, minWidth: 28, textAlign: "center" },
  });
};
