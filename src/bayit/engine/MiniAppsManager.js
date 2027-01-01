/**
 * "My apps" (side menu): the mini apps users build with the engine.
 *
 * List: open an app, make a new one, or load app files (from Files, or
 *   shared by someone). A long press on an app opens its menu (AppMenu.js).
 * One app: name, emoji and color; its design (colors, light/dark, font,
 *   text size, corners) and behavior; its screens (the layout editor);
 *   its code modules, each checked for syntax; its data; sharing; and
 *   "Add to home screen" with the app's own icon, the emoji, or a photo.
 *
 * Changes are kept in a draft until Save. Save stores the app (also as
 * files on the phone) and offers to add its home screen icon.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, View, ScrollView, TouchableOpacity, TextInput, Switch, Alert, StyleSheet, Platform, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { darkTheme as T, themedStyles, flip } from "../../shared/theme.js";
import { t } from "../../shared/i18n";
import { isKnownBlockType } from "./registry.js";
import {
  createMiniApp,
  MINI_APP_COLORS,
  MINI_APP_EMOJIS,
  CODE_LANGS,
  langLabel,
  cleanModuleName,
  setModule,
  removeModule,
  EXAMPLE_MODULES,
  appsFromFiles,
  langFromFileName,
  miniAppLink,
} from "./miniApps.js";
import { FONTS, THEME_COLORS, cleanTheme, themeOverrideOf } from "./miniAppTheme.js";
import { shareMiniAppFile, pickTextFiles, MINI_APPS_DIR } from "./miniAppFiles.js";
import { importPicked, leftOut } from "./importPicked.js";
import PackagesCard from "./PackagesCard.js";
import { PACKAGE_FIELDS } from "./appInstall.js";
import { APP_PERMISSIONS } from "./phoneKit.js";
import { STARTERS } from "./scripts/langs/starters.js";
import { pluginsSupported, pluginsUnsupportedReason, listPlugins, installPluginFile, removePlugin, pluginSignature, loadPlugin, callPlugin } from "./native/pluginStore.js";
import { pickPluginFiles } from "./miniAppFiles.js";
import { planAppUpdate } from "./miniApps.js";
import { AppQrModal, AppScanModal } from "./editor/AppQr.js";
import {
  addToHomeScreen,
  homeScreenMethod,
  originalIconBase64,
  shareLinkForShortcuts,
  openShortcutsApp,
  profileSteps,
  PROFILE_STEPS,
  openSettingsApp,
  SHORTCUTS_STEPS,
  IPHONE_STEPS,
  copyLink,
  shareIconPicture,
} from "./homeScreen.js";
import { plainIconBase64 } from "./iconPng.js";
import IconMaker, { notifyIconKey } from "./AppIconMaker.js";
import { notificationsAllowed, saveAppNotificationIcon, sendAppNotification, writeNotifyIconKey } from "./appNotifications.js";
import { cancelAppNotifications } from "./phoneActions.js";
import CodeEditor from "./editor/CodeEditor.js";
import AppWorkspace from "./editor/AppWorkspace.js";
import { exampleReact } from "./blocks/reactApp.js";
import { EXAMPLE_APPS } from "./examples.generated.js";
import { useScriptHost } from "./scripts/ScriptHost.js";
import AppMenu, { openMenuAt } from "../AppMenu.js";

// ---------- small pieces ----------

const AppTile = ({ app, size = 44 }) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size * 0.24,
      backgroundColor: app.color || T.accent,
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <Text style={{ fontSize: size * 0.55 }}>{app.emoji || "📱"}</Text>
  </View>
);

const Chips = ({ items, selected, onSelect }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
    {items.map((it) => {
      const on = it.key === selected;
      return (
        <TouchableOpacity key={String(it.key)} onPress={() => onSelect(it.key)} style={[styles.chip, on && styles.chipOn]}>
          <Text style={[styles.chipText, on && styles.chipTextOn, it.fontFamily ? { fontFamily: it.fontFamily } : null]}>{it.label}</Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

const ColorDots = ({ colors, selected, onSelect, allowNone }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
    {allowNone ? (
      <TouchableOpacity onPress={() => onSelect("")} style={[styles.dot, styles.dotNone, !selected && styles.dotOn]}>
        <Ionicons name="ban-outline" size={16} color={T.textSecondary} />
      </TouchableOpacity>
    ) : null}
    {colors.map((c) => (
      <TouchableOpacity
        key={c}
        onPress={() => onSelect(c)}
        style={[styles.dot, { backgroundColor: c }, selected === c && styles.dotOn]}
        accessibilityLabel={c}
      />
    ))}
  </ScrollView>
);

const Row = ({ icon, label, sub, onPress, color, last, right }) => (
  <TouchableOpacity style={[styles.row, !last && styles.rowBorder]} onPress={onPress} disabled={!onPress}>
    {icon ? <Ionicons name={icon} size={20} color={color || T.accent} /> : null}
    {sub ? (
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
    ) : (
      <Text style={[styles.rowLabel, color ? { color } : null]} numberOfLines={1}>
        {label}
      </Text>
    )}
    {right || (onPress ? <Ionicons name="chevron-back" size={16} color={T.textSecondary} /> : null)}
  </TouchableOpacity>
);

const Field = ({ label, children, hint }) => (
  <View style={{ gap: 6 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    {children}
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
  </View>
);

// ---------- the home screen sheet ----------

/**
 * Adds an app's icon to the phone's home screen. Also used by בית's home
 * screen (long-press on a tile, and the one-time question when an app is
 * first opened): fixedIcon is an app's own picture (the salary app's),
 * with no choice of icon; autoAdd starts adding as soon as it opens, so
 * the phone's own prompt (Android) or share sheet (iPhone) comes up by itself.
 */
export function HomeScreenSheet({ app, visible, onClose, onAdded, fixedIcon, autoAdd }) {
  const insets = useSafeAreaInsets();
  const [iconKind, setIconKind] = useState("emoji"); // emoji | original | photo
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null); // method used
  const maker = useRef(null);
  const method = homeScreenMethod();

  useEffect(() => {
    if (visible) {
      setDone(null);
      setBusy(false);
    }
  }, [visible]);

  // Starts by itself once the sheet is up (and the emoji picture is drawn).
  useEffect(() => {
    // iPhone: the steps come first (the button leaves for Shortcuts).
    if (!visible || !autoAdd || method === "needsBuild" || method === "shortcuts") return undefined;
    const timer = setTimeout(() => add(), 600);
    return () => clearTimeout(timer);
  }, [visible, autoAdd]);

  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
      base64: true,
    });
    if (!r.canceled && r.assets?.[0]?.base64) {
      setPhoto(r.assets[0]);
      setIconKind("photo");
    }
  };

  const iconBase64 = async () => {
    if (fixedIcon) return fixedIcon;
    if (iconKind === "original") return originalIconBase64();
    if (iconKind === "photo" && photo?.base64) return photo.base64;
    return maker.current ? maker.current.capture() : plainIconBase64(app.color);
  };

  const add = async () => {
    setBusy(true);
    try {
      const icon = await iconBase64();
      const r = await addToHomeScreen(app, icon);
      setDone(r.method);
      if (r.ok) onAdded?.(icon);
      else if (r.method === "pin") Alert.alert("", t("מסך הבית של הטלפון לא מאפשר להוסיף אייקונים. אפשר להשתמש בקיצור דרך במקום."));
    } catch (e) {
      Alert.alert(t("שגיאה"), String(e?.message || e));
    }
    setBusy(false);
  };

  const iconChoices = [
    { key: "emoji", label: t("האימוג'י והצבע") },
    { key: "original", label: t("האייקון של בית") },
    { key: "photo", label: photo ? t("התמונה שבחרתם") : t("תמונה מהגלריה…") },
  ];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Text style={styles.done}>{t("סגירה")}</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{t("אייקון למסך הבית")}</Text>
          <View style={{ width: 50 }} />
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.card, { padding: 16, alignItems: "center", gap: 10 }]}>
            {fixedIcon ? (
              <View style={{ width: 72, height: 72, borderRadius: 17, overflow: "hidden" }}>
                <ImageView uri={`data:image/png;base64,${fixedIcon}`} />
              </View>
            ) : iconKind === "photo" && photo?.uri ? (
              <View style={{ width: 72, height: 72, borderRadius: 17, overflow: "hidden" }}>
                <ImageView uri={photo.uri} />
              </View>
            ) : iconKind === "original" ? (
              <View style={{ width: 72, height: 72, borderRadius: 17, overflow: "hidden" }}>
                <ImageView uri={`data:image/png;base64,${originalIconBase64()}`} />
              </View>
            ) : (
              <AppTile app={app} size={72} />
            )}
            <Text style={{ color: T.text, fontSize: 14 }}>{app.name}</Text>
          </View>
          {fixedIcon ? null : (
            <Field label={t("איזה אייקון")}>
              <Chips items={iconChoices} selected={iconKind} onSelect={(k) => (k === "photo" ? pickPhoto() : setIconKind(k))} />
            </Field>
          )}

          {method === "needsBuild" ? (
            <Text style={styles.warn}>
              {t("הגרסה המותקנת עוד לא יודעת להוסיף אייקונים. אחרי העדכון הבא של האפליקציה זה יעבוד. בינתיים אפשר להוסיף קיצור דרך עם הקישור:")}
            </Text>
          ) : null}

          {method !== "needsBuild" ? (
            <TouchableOpacity style={[styles.bigBtn, busy && { opacity: 0.6 }]} onPress={add} disabled={busy}>
              <Ionicons name="add-circle" size={20} color="#fff" />
              <Text style={styles.bigBtnText}>
                {method === "shortcuts" ? t("הוספה דרך קיצורים") : method === "pin" || (method === "profile" && profileSteps() !== PROFILE_STEPS) ? t("הוספה למסך הבית") : method === "profile" ? t("יצירת קובץ האייקון") : t("הורדת קובץ האייקון")}
              </Text>
            </TouchableOpacity>
          ) : null}

          {method === "profile" || method === "download" ? (
            <View style={[styles.card, { padding: 14, gap: 8 }]}>
              <Text style={styles.cardTitle}>{t("באייפון: התקנת האייקון")}</Text>
              {profileSteps().map((s, i) => (
                <Text key={i} style={styles.step}>{`${i + 1}. ${t(s)}`}</Text>
              ))}
              {done === "safari" ? (
                <TouchableOpacity onPress={openSettingsApp}>
                  <Text style={styles.link}>{t("פתיחת ההגדרות")}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
          {method === "shortcuts" ? (
            <View style={[styles.card, { padding: 14, gap: 8 }]}>
              <Text style={styles.cardTitle}>{t("באייפון: אייקון דרך קיצורים")}</Text>
              {IPHONE_STEPS.map((s, i) => (
                <Text key={i} style={styles.step}>{`${i + 1}. ${t(s)}`}</Text>
              ))}
              <Text style={[styles.step, styles.mono]} selectable>{miniAppLink(app.id)}</Text>
              {done === "shortcuts" ? <Text style={styles.ok}>{t("הקישור הועתק.")}</Text> : null}
              <View style={flip({ flexDirection: "row-reverse", gap: 16, flexWrap: "wrap" })}>
                <TouchableOpacity onPress={() => copyLink(app).then(() => setDone("shortcuts"))}>
                  <Text style={styles.link}>{t("העתקת הקישור")}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => iconBase64().then((b64) => shareIconPicture(app, b64)).catch(() => {})}>
                  <Text style={styles.link}>{t("שמירת תמונת האייקון")}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
          {done === "pin" ? <Text style={styles.ok}>{t("אשרו את ההוספה בחלון של הטלפון. האייקון יופיע במסך הבית.")}</Text> : null}

          {(Platform.OS !== "android" && method !== "shortcuts") || method === "needsBuild" ? (
            <View style={[styles.card, { padding: 14, gap: 8 }]}>
              <Text style={styles.cardTitle}>{t("דרך נוספת: אפליקציית קיצורים")}</Text>
              {SHORTCUTS_STEPS.map((s, i) => (
                <Text key={i} style={styles.step}>{`${i + 1}. ${t(s)}`}</Text>
              ))}
              <Text style={[styles.step, styles.mono]} selectable>{miniAppLink(app.id)}</Text>
              <View style={flip({ flexDirection: "row-reverse", gap: 16 })}>
                <TouchableOpacity onPress={() => shareLinkForShortcuts(app)}>
                  <Text style={styles.link}>{t("העתקת הקישור")}</Text>
                </TouchableOpacity>
                {Platform.OS === "ios" ? (
                  <TouchableOpacity onPress={openShortcutsApp}>
                    <Text style={styles.link}>{t("פתיחת קיצורים")}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : null}
        </ScrollView>
        <IconMaker ref={maker} app={app} />
      </View>
    </Modal>
  );
}

const ImageView = ({ uri }) => <Image source={{ uri }} style={{ width: "100%", height: "100%" }} />;

// ---------- compiled plugins (Swift / Kotlin) ----------

/**
 * Plugins SalaryApp loads while it runs, without a new build: a Swift
 * .dylib on iPhone (signed with the same certificate as SalaryApp) or a
 * Kotlin .jar on Android. Apps call them with api.plugin(name, input).
 */
function PluginsScreen({ onBack }) {
  const [list, setList] = useState([]);
  const [note, setNote] = useState(null);
  const [results, setResults] = useState({});
  const refresh = () => listPlugins().then(setList, () => setList([]));
  useEffect(() => {
    refresh();
  }, []);
  const add = async () => {
    setNote(null);
    try {
      const files = await pickPluginFiles();
      const done = [];
      for (const f of files) done.push((await installPluginFile(f.bytes)).name);
      if (done.length) setNote({ ok: t("נוסף: {0}", done.join(", ")) });
      refresh();
    } catch (e) {
      setNote({ error: String(e?.message || e) });
    }
  };
  const tryIt = async (p) => {
    setResults((r) => ({ ...r, [p.name]: "…" }));
    try {
      const { info } = await loadPlugin(p.name);
      const method = info?.methods?.[0];
      const out = await callPlugin(p.name, method ? { method } : {});
      setResults((r) => ({ ...r, [p.name]: JSON.stringify(out, null, 1) }));
    } catch (e) {
      setResults((r) => ({ ...r, [p.name]: { error: String(e?.message || e) } }));
    }
  };
  const supported = pluginsSupported();
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <TouchableOpacity onPress={onBack} hitSlop={8}>
        <Text style={styles.done}>{t("חזרה")}</Text>
      </TouchableOpacity>
      <Text style={styles.hint}>
        {t("קוד מקומפל ב-Swift (iPhone) או Kotlin (Android) שנטען בלי גרסה חדשה של בית. אפליקציות קוראות לו עם api.plugin(\"שם\", ערכים). ב-iPhone התוסף צריך להיות חתום באותה תעודה כמו בית, כמו ב-LiveContainer.")}
      </Text>
      {!supported ? <Text style={[styles.hint, { color: T.red }]}>{pluginsUnsupportedReason()}</Text> : null}
      <View style={styles.card}>
        {list.map((p) => {
          const sig = pluginSignature(p.path);
          const res = results[p.name];
          return (
            <View key={p.name} style={[styles.rowBorder, { padding: 12, gap: 6 }]}>
              <View style={flip({ flexDirection: "row-reverse", alignItems: "center", gap: 10 })}>
                <Ionicons name="hardware-chip-outline" size={22} color={T.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{`${p.name} ${p.version}`}</Text>
                  {p.description ? <Text style={styles.sub}>{p.description}</Text> : null}
                  <Text style={[styles.sub, { color: sig.check === "ok" ? T.green : sig.check === "unknown" ? T.textSecondary : T.red }]}>
                    {sig.check === "ok"
                      ? t("חתום כמו בית")
                      : sig.check === "otherTeam"
                        ? t("חתום בתעודה אחרת ({0}, בית: {1})", sig.fileTeam, sig.appTeam)
                        : sig.check === "unsigned"
                          ? t("לא חתום: iPhone לא יטען אותו")
                          : t("אי אפשר לבדוק את החתימה")}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => tryIt(p)} hitSlop={8} accessibilityLabel={t("ניסיון")}>
                  <Ionicons name="play-circle" size={28} color={T.accent} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => removePlugin(p.name).then(refresh)} hitSlop={8} accessibilityLabel={t("הסרת {0}", p.name)}>
                  <Ionicons name="trash-outline" size={20} color={T.textMuted} />
                </TouchableOpacity>
              </View>
              {res ? (
                <Text style={[styles.sub, { textAlign: "left", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", color: res.error ? T.red : T.text }]}>
                  {res.error || res}
                </Text>
              ) : null}
            </View>
          );
        })}
        <Row icon="folder-open-outline" label={t("הוספת תוסף (.salaryplugin)")} onPress={add} last />
      </View>
      {note ? <Text style={[styles.hint, { color: note.error ? T.red : T.green, marginTop: 6 }]}>{note.error || note.ok}</Text> : null}
      <Text style={styles.hint}>{t("תוספים נבנים מהתיקייה native-plugins במאגר, בפעולה \"Build native plugin\" ב-GitHub.")}</Text>
    </ScrollView>
  );
}

// ---------- a code module ----------

function ModuleEditor({ app, mod, onSave, onDelete, onClose }) {
  const host = useScriptHost();
  const [name, setName] = useState(mod.name);
  const [lang, setLang] = useState(mod.lang || "js");
  const [code, setCode] = useState(mod.code || "");
  // What is in the editor right now, saved or not: checked as you type.
  const [typed, setTyped] = useState(code);
  const [status, setStatus] = useState(null); // { ok } | { error, line }

  const others = (app.modules || []).filter((m) => m.name !== mod.name);
  const check = (text = typed, l = lang) =>
    host
      ? host.run("", { check: true, modules: [...others, { name: cleanModuleName(name) || "module", lang: l, code: text }] })
      : Promise.resolve({ ok: true });

  // Checks the syntax a moment after each change.
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      check().then((r) => {
        if (live) setStatus(r.ok ? { ok: true } : { error: r.error, line: r.line, module: r.module });
      });
    }, 500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [typed, lang]);

  const save = async () => {
    const clean = cleanModuleName(name);
    if (!clean) return Alert.alert("", t("צריך שם למודול"));
    if (others.some((m) => m.name === clean)) return Alert.alert("", t("כבר יש מודול בשם הזה"));
    const r = await check();
    const doSave = () => onSave({ name: clean, lang, code: typed }, mod.name);
    if (!r.ok) {
      Alert.alert(t("יש שגיאת תחביר"), r.line ? t("שורה {0}: {1}", r.line, r.error) : r.error, [
        { text: t("תיקון"), style: "cancel" },
        { text: t("שמירה בכל זאת"), onPress: doSave },
      ]);
      return;
    }
    doSave();
  };

  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={flip({ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" })}>
        <TouchableOpacity onPress={onClose} hitSlop={10}>
          <Text style={styles.link}>{t("חזרה")}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={save} style={styles.saveBtn}>
          <Text style={styles.saveText}>{t("שמירת המודול")}</Text>
        </TouchableOpacity>
      </View>
      <Field label={t("שם המודול")} hint={t("בסקריפטים: api.require(\"{0}\")", cleanModuleName(name) || "name")}>
        <TextInput style={[styles.input, styles.ltrInput]} value={name} onChangeText={setName} autoCapitalize="none" autoCorrect={false} />
      </Field>
      <Field label={t("שפה")}>
        <Chips
          items={CODE_LANGS.map((l) => ({ key: l.id, label: l.label }))}
          selected={lang}
          onSelect={(l) => {
            setLang(l);
            if (!typed.trim()) setCode(EXAMPLE_MODULES[l].replace(/\{name\}/g, cleanModuleName(name) || "name"));
          }}
        />
      </Field>
      <View style={[styles.status, status?.error ? styles.statusBad : styles.statusOk]}>
        <Ionicons name={status?.error ? "alert-circle" : "checkmark-circle"} size={18} color={status?.error ? T.red : T.green} />
        <Text style={[styles.statusText, { color: status?.error ? T.red : T.green }]} selectable>
          {status === null
            ? t("בודק תחביר…")
            : status.error
              ? status.line
                ? t("שגיאת תחביר בשורה {0}: {1}", status.line, status.error)
                : t("שגיאה: {0}", status.error)
              : t("התחביר תקין ✓")}
        </Text>
      </View>
      <CodeEditor
        value={code}
        lang={lang}
        title={`modules/${cleanModuleName(name) || "module"}`}
        modules={others}
        onCommit={setCode}
        onDraft={setTyped}
        onCheck={host ? (text) => check(text) : null}
        inputStyle={styles.input}
        previewStyle={styles.hint}
      />
      {onDelete ? (
        <TouchableOpacity
          onPress={() =>
            Alert.alert(t("מחיקת המודול"), t("למחוק את {0}?", mod.name), [
              { text: t("ביטול"), style: "cancel" },
              { text: t("מחיקה"), style: "destructive", onPress: onDelete },
            ])
          }
          style={{ alignSelf: "center", padding: 12 }}
        >
          <Text style={{ color: T.red, fontWeight: "700" }}>{t("מחיקת המודול")}</Text>
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

// ---------- one app ----------

function AppDetail({ draft, setDraft, dirty, onSave, onUpdate, onDelete, onOpen, onEditScreens, onHomeScreen, store, onClearStore, onBack, onPackages, onTestNotification }) {
  const [moduleOpen, setModuleOpen] = useState(null); // module being edited, or {new:true}
  const [codeOpen, setCodeOpen] = useState(false); // the code workspace (all the app's files)
  const [qrOpen, setQrOpen] = useState(false); // the app as a QR code, being shown
  const asked = Object.keys(APP_PERMISSIONS).filter((k) => typeof draft.permissions?.[k] === "boolean");
  const theme = cleanTheme(draft.theme);
  const behavior = draft.behavior || {};
  const setTheme = (patch) => setDraft({ ...draft, theme: { ...theme, ...patch } });
  const setBehavior = (patch) => setDraft({ ...draft, behavior: { ...behavior, ...patch } });
  const preview = themeOverrideOf(theme, draft.id)?.colors || {};
  const pages = draft.layout?.tabs || [];

  if (moduleOpen) {
    const isNew = !!moduleOpen.isNew;
    return (
      <ModuleEditor
        app={draft}
        mod={moduleOpen}
        onClose={() => setModuleOpen(null)}
        onDelete={isNew ? null : () => {
          setDraft(removeModule(draft, moduleOpen.name));
          setModuleOpen(null);
        }}
        onSave={(mod, oldName) => {
          const base = oldName && oldName !== mod.name ? removeModule(draft, oldName) : draft;
          setDraft(setModule(base, mod));
          setModuleOpen(null);
        }}
      />
    );
  }

  const newModuleName = () => {
    let n = 1;
    while ((draft.modules || []).some((m) => m.name === `module${n}`)) n += 1;
    return `module${n}`;
  };

  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={flip({ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" })}>
        <TouchableOpacity onPress={onBack} hitSlop={10}>
          <Text style={styles.link}>{t("כל האפליקציות")}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onSave} style={[styles.saveBtn, !dirty && { opacity: 0.5 }]}>
          <Text style={styles.saveText}>{t("שמירה")}</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.card, { padding: 14, gap: 12 }]}>
        <View style={flip({ flexDirection: "row-reverse", alignItems: "center", gap: 12 })}>
          <AppTile app={draft} size={56} />
          <TextInput
            style={[styles.input, { flex: 1, fontSize: 18, fontWeight: "700" }]}
            value={draft.name}
            onChangeText={(name) => setDraft({ ...draft, name: name.slice(0, 40) })}
            placeholder={t("שם האפליקציה")}
            placeholderTextColor={T.textPlaceholder}
          />
        </View>
        <Chips items={MINI_APP_EMOJIS.map((e) => ({ key: e, label: e }))} selected={draft.emoji} onSelect={(emoji) => setDraft({ ...draft, emoji })} />
        <ColorDots colors={MINI_APP_COLORS} selected={draft.color} onSelect={(color) => setDraft({ ...draft, color })} />
        <View style={flip({ flexDirection: "row-reverse", gap: 10 })}>
          <TouchableOpacity style={[styles.smallBtn, { flex: 1 }]} onPress={onOpen}>
            <Ionicons name="play" size={16} color="#fff" />
            <Text style={styles.smallBtnText}>{t("פתיחה")}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.smallBtn, styles.smallBtnAlt, { flex: 1 }]} onPress={onHomeScreen}>
            <Ionicons name="phone-portrait-outline" size={16} color={T.accent} />
            <Text style={[styles.smallBtnText, { color: T.accent }]}>{t("למסך הבית")}</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={[styles.smallBtn, styles.smallBtnAlt]} onPress={onUpdate} accessibilityRole="button">
          <Ionicons name="cloud-download-outline" size={16} color={T.accent} />
          <Text style={[styles.smallBtnText, { color: T.accent }]}>{t("עדכון האפליקציה מקובץ")}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.groupTitle}>{t("מסכים")}</Text>
      <View style={styles.card}>
        <Row icon="color-wand-outline" label={t("עריכת המסכים ({0})", pages.length)} onPress={onEditScreens} last />
      </View>

      <Text style={styles.groupTitle}>{t("עיצוב")}</Text>
      <View style={[styles.card, { padding: 14, gap: 14 }]}>
        <View style={[styles.preview, { backgroundColor: preview.bg || T.bg, borderRadius: (preview.radiusMd ?? T.radiusMd) + 4 }]}>
          <View style={{ backgroundColor: preview.cardBg || T.cardBg, borderRadius: preview.radiusMd ?? T.radiusMd, padding: 12, gap: 6 }}>
            <Text style={{ color: preview.text || T.text, fontWeight: "700", fontSize: 15 * theme.textScale, fontFamily: fontOf(theme.font) }}>
              {t("כך ייראה כרטיס")}
            </Text>
            <Text style={{ color: preview.textSecondary || T.textSecondary, fontSize: 13 * theme.textScale, fontFamily: fontOf(theme.font) }}>
              {t("טקסט משני, מספרים ₪1,234")}
            </Text>
            <View style={{ alignSelf: "flex-start", backgroundColor: preview.accent || T.accent, borderRadius: preview.radiusSm ?? T.radiusSm, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ color: preview.onAccent || "#fff", fontWeight: "700", fontSize: 13 * theme.textScale, fontFamily: fontOf(theme.font) }}>{t("כפתור")}</Text>
            </View>
          </View>
        </View>
        <Field label={t("מצב תצוגה")}>
          <Chips
            items={[
              { key: "app", label: t("כמו האפליקציה") },
              { key: "light", label: t("בהיר") },
              { key: "dark", label: t("כהה") },
            ]}
            selected={theme.mode}
            onSelect={(mode) => setTheme({ mode })}
          />
        </Field>
        <Field label={t("צבע ראשי")}>
          <ColorDots colors={THEME_COLORS} selected={theme.accent} onSelect={(accent) => setTheme({ accent })} allowNone />
        </Field>
        <Field label={t("רקע")}>
          <ColorDots colors={THEME_COLORS} selected={theme.bg} onSelect={(bg) => setTheme({ bg })} allowNone />
        </Field>
        <Field label={t("כרטיסים")}>
          <ColorDots colors={THEME_COLORS} selected={theme.card} onSelect={(card) => setTheme({ card })} allowNone />
        </Field>
        <Field label={t("טקסט")}>
          <ColorDots colors={THEME_COLORS} selected={theme.text} onSelect={(text) => setTheme({ text })} allowNone />
        </Field>
        <Field label={t("גופן")}>
          <Chips items={FONTS.map((f) => ({ key: f.id, label: t(f.label), fontFamily: fontOf(f.id) }))} selected={theme.font} onSelect={(font) => setTheme({ font })} />
        </Field>
        <Field label={t("גודל טקסט")}>
          <Chips
            items={[
              { key: 0.9, label: t("קטן") },
              { key: 1, label: t("רגיל") },
              { key: 1.15, label: t("גדול") },
              { key: 1.3, label: t("ענק") },
            ]}
            selected={theme.textScale}
            onSelect={(textScale) => setTheme({ textScale })}
          />
        </Field>
        <Field label={t("פינות")}>
          <Chips
            items={[
              { key: "sharp", label: t("חדות") },
              { key: "normal", label: t("רגילות") },
              { key: "round", label: t("עגולות") },
            ]}
            selected={theme.corners}
            onSelect={(corners) => setTheme({ corners })}
          />
        </Field>
      </View>

      <Text style={styles.groupTitle}>{t("התנהגות")}</Text>
      <View style={styles.card}>
        <Row
          label={t("שורת כותרת")}
          right={<Switch value={behavior.header !== false} onValueChange={(v) => setBehavior({ header: v })} trackColor={{ true: T.accent }} />}
        />
        {behavior.header === false ? (
          <Row
            label={t("כפתור קטן לחזרה לבית")}
            sub={t("בלעדיו יוצאים רק מהקוד (api.close()), כמו באפליקציה נפרדת")}
            right={<Switch value={behavior.closeButton !== false} onValueChange={(v) => setBehavior({ closeButton: v })} trackColor={{ true: T.accent }} />}
          />
        ) : null}
        <Row
          label={t("סרגל לשוניות (כשיש כמה מסכים)")}
          right={<Switch value={behavior.tabBar !== "hidden"} onValueChange={(v) => setBehavior({ tabBar: v ? "auto" : "hidden" })} trackColor={{ true: T.accent }} />}
        />
        <View style={{ padding: 12, gap: 6 }}>
          <Text style={styles.fieldLabel}>{t("נפתחת במסך")}</Text>
          <Chips
            items={pages.map((id) => ({ key: id, label: draft.layout.pages[id]?.tabLabel || draft.layout.pages[id]?.title || id }))}
            selected={behavior.startPage && pages.includes(behavior.startPage) ? behavior.startPage : pages[0]}
            onSelect={(startPage) => setBehavior({ startPage })}
          />
        </View>
      </View>

      <Text style={styles.groupTitle}>{t("הרשאות")}</Text>
      <View style={styles.card}>
        <Row
          icon="notifications-outline"
          label={t("התראות")}
          sub={
            notificationsAllowed(draft)
              ? t("מותר: ההתראות מופיעות עם השם והתמונה של {0}", draft.name || "")
              : t("כבוי. האפליקציה תשאל אם היא צריכה.")
          }
          right={
            <Switch
              value={notificationsAllowed(draft)}
              onValueChange={(v) => setDraft({ ...draft, permissions: { ...(draft.permissions || {}), notifications: v } })}
              trackColor={{ true: T.accent }}
            />
          }
        />
        {notificationsAllowed(draft) ? (
          <View style={[{ padding: 12, gap: 8 }, styles.rowBorder]}>
            <Text style={styles.fieldLabel}>{t("התמונה בהתראות")}</Text>
            <Chips
              items={[
                { key: "emoji", label: t("האימוג'י והצבע") },
                ...(draft.notifyPicture === "home" ? [{ key: "home", label: t("האייקון של מסך הבית") }] : []),
                { key: "photo", label: draft.notifyPicture === "photo" ? t("התמונה שבחרתם") : t("תמונה מהגלריה…") },
              ]}
              selected={draft.notifyPicture || "emoji"}
              onSelect={async (key) => {
                if (key !== "photo") return setDraft({ ...draft, notifyPicture: key });
                const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true });
                if (r.canceled || !r.assets?.[0]?.base64) return;
                try {
                  await saveAppNotificationIcon(draft.id, r.assets[0].base64);
                  setDraft({ ...draft, notifyPicture: "photo" });
                } catch (e) {
                  Alert.alert(t("שגיאה"), String(e?.message || e));
                }
              }}
            />
            <Text style={styles.hint}>
              {Platform.OS === "ios"
                ? t("באייפון התמונה היא הסמל הגדול של ההתראה, וסמל בית קטן בפינה שלה.")
                : t("באנדרואיד התמונה מופיעה כסמל הגדול של ההתראה, ולכל אפליקציה יש קטגוריה משלה בהגדרות ההתראות.")}
            </Text>
            <TouchableOpacity onPress={onTestNotification} hitSlop={6}>
              <Text style={styles.link}>{t("שליחת התראת ניסיון")}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <Row
          icon="globe-outline"
          label={t("גישה לאינטרנט")}
          sub={
            draft.permissions?.internet === true
              ? t("מותר: api.fetch ותמונות מהאינטרנט עובדים")
              : t("כבוי. האפליקציה תשאל אם היא צריכה. בית עצמו תמיד בלי אינטרנט.")
          }
          right={
            <Switch
              value={draft.permissions?.internet === true}
              onValueChange={(v) => setDraft({ ...draft, permissions: { ...(draft.permissions || {}), internet: v } })}
              trackColor={{ true: T.accent }}
            />
          }
        />
        <Row
          icon="hardware-chip-outline"
          label={t("גישה ישירה לטלפון")}
          sub={
            draft.permissions?.native === true
              ? t("מותר: objc / java קוראים לקוד של הטלפון")
              : t("כבוי. האפליקציה תשאל אם היא צריכה. רק לאפליקציות שסומכים עליהן.")
          }
          right={
            <Switch
              value={draft.permissions?.native === true}
              onValueChange={(v) => setDraft({ ...draft, permissions: { ...(draft.permissions || {}), native: v } })}
              trackColor={{ true: T.accent }}
            />
          }
          last={!asked.length}
        />
        {/* Only what the app asked for: place, camera, contacts and the like (phoneKit.js). */}
        {asked.map((key, i) => (
          <Row
            key={key}
            icon={APP_PERMISSIONS[key].icon}
            label={t(APP_PERMISSIONS[key].label)}
            sub={draft.permissions[key] ? t("מותר") : t("כבוי")}
            right={
              <Switch
                value={draft.permissions[key] === true}
                onValueChange={(v) => setDraft({ ...draft, permissions: { ...(draft.permissions || {}), [key]: v } })}
                trackColor={{ true: T.accent }}
              />
            }
            last={i === asked.length - 1}
          />
        ))}
      </View>

      <Text style={styles.groupTitle}>{t("מודולי קוד")}</Text>
      <Text style={styles.hint}>{t("קבצי קוד משותפים לכל הסקריפטים של האפליקציה. התחביר נבדק בכל שינוי.")}</Text>
      <View style={styles.card}>
        <Row icon="code-slash" label={t("עורך הקוד: כל הקבצים של האפליקציה")} onPress={() => setCodeOpen(true)} />
        {(draft.modules || []).map((m) => (
          <Row
            key={m.name}
            icon="document-text-outline"
            label={`${m.name} · ${langLabel(m.lang)}`}
            onPress={() => setModuleOpen(m)}
          />
        ))}
        <Row
          icon="add-circle"
          label={t("מודול חדש")}
          onPress={() => {
            const name = newModuleName();
            setModuleOpen({ isNew: true, name, lang: "js", code: EXAMPLE_MODULES.js.replace(/\{name\}/g, name) });
          }}
          last
        />
      </View>

      <AppWorkspace visible={codeOpen} app={draft} onChange={setDraft} onClose={() => setCodeOpen(false)} />

      <PackagesCard app={draft} onChange={onPackages} />

      <Text style={styles.groupTitle}>{t("נתונים")}</Text>
      <View style={styles.card}>
        <Row
          icon="server-outline"
          label={t("{0} ערכים שמורים (api.store)", Object.keys(store || {}).length)}
          right={
            Object.keys(store || {}).length ? (
              <TouchableOpacity
                onPress={() =>
                  Alert.alert(t("מחיקת הנתונים"), t("למחוק את כל מה שהאפליקציה שמרה? המשמרות לא ייפגעו."), [
                    { text: t("ביטול"), style: "cancel" },
                    { text: t("מחיקה"), style: "destructive", onPress: onClearStore },
                  ])
                }
              >
                <Text style={{ color: T.red, fontWeight: "700" }}>{t("מחיקה")}</Text>
              </TouchableOpacity>
            ) : (
              <View />
            )
          }
          last
        />
      </View>

      <Text style={styles.groupTitle}>{t("קבצים")}</Text>
      <View style={styles.card}>
        <Row icon="share-outline" label={t("שיתוף האפליקציה בקובץ")} onPress={() => shareMiniAppFile(draft).catch((e) => Alert.alert(t("שגיאה"), String(e?.message || e)))} />
        <Row icon="qr-code-outline" label={t("שיתוף בקוד QR")} onPress={() => setQrOpen(true)} />
        <Row
          icon="trash-outline"
          color={T.red}
          label={t("מחיקת האפליקציה")}
          onPress={() => confirmDeleteApp(draft, onDelete)}
          last
        />
      </View>
      <AppQrModal visible={qrOpen} app={draft} onClose={() => setQrOpen(false)} />
    </ScrollView>
  );
}

/** Asks once, then deletes the app with everything it saved on the phone. */
export const confirmDeleteApp = (app, onDelete) => {
  const title = t("מחיקת האפליקציה");
  const message =
    t("למחוק את {0}? יימחקו גם הקוד, הנתונים, מסד הנתונים, התמונות שהיא שמרה והתזכורות שלה. אי אפשר לבטל את זה.", app.name) +
    "\n\n" +
    t("אייקון שהוספתם למסך הבית לא נמחק לבד: לוחצים עליו לחיצה ארוכה ← הסרה. ב-iPhone מוחקים גם את הפרופיל בהגדרות ← כללי ← VPN וניהול מכשירים.");
  // Alert does nothing on the web.
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${message}`)) onDelete();
    return;
  }
  Alert.alert(
    title,
    message,
    [
      { text: t("ביטול"), style: "cancel" },
      { text: t("מחיקה"), style: "destructive", onPress: onDelete },
    ],
  );
};

const fontOf = (id) => {
  const f = FONTS.find((x) => x.id === id);
  if (!f) return undefined;
  return (Platform.OS === "android" ? f.android : Platform.OS === "ios" ? f.ios : null) || undefined;
};

// ---------- an app in the list ----------

/** Its page on a press, its menu on a long one. */
function AppRow({ app, onPress, onMenu, onDelete, onOpen }) {
  const icon = useRef(null);
  const tile = <AppTile app={app} size={40} />;
  const openMenu = () => openMenuAt(icon, (anchor) => onMenu(anchor, tile));
  return (
    <View style={[styles.row, styles.rowBorder]}>
      <TouchableOpacity
        style={styles.rowApp}
        onPress={onPress}
        onLongPress={openMenu}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityActions={[{ name: "menu", label: t("תפריט") }]}
        onAccessibilityAction={openMenu}
        testID={`my-app-${app.id}`}
      >
        <View ref={icon} collapsable={false}>{tile}</View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel} numberOfLines={1}>{app.name}</Text>
          <Text style={styles.sub}>
            {t("{0} מסכים · {1} מודולים", app.layout?.tabs?.length || 0, (app.modules || []).length)}
          </Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity onPress={onDelete} hitSlop={8} accessibilityLabel={t("מחיקת האפליקציה")} style={{ marginHorizontal: 6 }}>
        <Ionicons name="trash-outline" size={20} color={T.textMuted || "#8E8E93"} />
      </TouchableOpacity>
      <TouchableOpacity onPress={onOpen} hitSlop={8} accessibilityLabel={t("פתיחה")}>
        <Ionicons name="play-circle" size={30} color={app.color || T.accent} />
      </TouchableOpacity>
    </View>
  );
}

// ---------- the sheet ----------

export default function MiniAppsManager({
  visible,
  onClose,
  apps,
  stores,
  initialAppId,
  updateNow, // open straight into "update from a file" of that app
  menuOf, // (id, own) => what is in an app's menu (Bayit.js)
  onOpenStore,
  onSaveApp,
  onDeleteApp,
  onClearStore,
  onOpenApp,
  onEditScreens,
  onAddApps,
  storeLink,
}) {
  const [showExamples, setShowExamples] = useState(false);
  const [showPlugins, setShowPlugins] = useState(false);
  const [scanning, setScanning] = useState(false);
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(null);
  const [homeFor, setHomeFor] = useState(null);
  const [message, setMessage] = useState(null);
  const [menu, setMenu] = useState(null); // the menu of a long press, while it is open
  const [qrFor, setQrFor] = useState(null); // an app shown as a QR code from that menu
  const saved = useMemo(() => (draft ? apps.find((a) => a.id === draft.id) : null), [apps, draft?.id]);
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(saved || null);
  // A download that ended meanwhile (jobs/) changed the app: the page goes on from there.
  const version = `${saved?.store?.version || ""}:${saved?.packagesAt || ""}`;
  useEffect(() => {
    if (!draft || !saved) return;
    if (saved.store?.version !== draft.store?.version) setDraft(saved);
    else if (saved.packagesAt !== draft.packagesAt) setDraft((d) => ({ ...d, ...Object.fromEntries(PACKAGE_FIELDS.filter((k) => saved[k] !== d[k]).map((k) => [k, saved[k]])) }));
  }, [version]);

  useEffect(() => {
    setMenu(null);
    if (!visible) return undefined;
    setMessage(null);
    const a = initialAppId ? apps.find((x) => x.id === initialAppId) : null;
    setDraft(a ? JSON.parse(JSON.stringify(a)) : null);
    if (!a || !updateNow) return undefined;
    // The phone's file window comes up once this sheet is all the way up.
    const timer = setTimeout(() => installFromFile(a), 700);
    return () => clearTimeout(timer);
  }, [visible, initialAppId, updateNow]);
  // The screens were edited elsewhere (layout editor): keep the draft's other edits.
  useEffect(() => {
    if (draft && saved && JSON.stringify(saved.layout) !== JSON.stringify(draft.layout)) {
      setDraft((d) => ({ ...d, layout: saved.layout, tabsShown: saved.tabsShown }));
    }
  }, [saved?.layout, saved?.tabsShown]);

  // The picture on the app's notifications, drawn now for a test (Bayit's
  // NotifyIconKeeper redraws it when the emoji or color changes).
  const iconMaker = useRef(null);
  const refreshNotifyIcon = async (app) => {
    if (!notificationsAllowed(app) || app.notifyPicture === "photo" || app.notifyPicture === "home") return;
    const b64 = iconMaker.current ? await iconMaker.current.capture() : plainIconBase64(app.color);
    await saveAppNotificationIcon(app.id, b64);
    await writeNotifyIconKey(app.id, notifyIconKey(app));
  };

  const save = (andThen) => {
    if (!draft) return;
    const app = { ...draft, name: draft.name.trim() || t("אפליקציה חדשה"), savedAt: Date.now() };
    onSaveApp(app);
    setDraft(app);
    // Turned off: the reminders it scheduled won't come.
    if (notificationsAllowed(saved) && !notificationsAllowed(app)) cancelAppNotifications(app.id).catch(() => {});
    if (andThen) return andThen(app);
    if (!app.homeIconAdded) {
      Alert.alert(t("נשמר"), t("להוסיף את {0} למסך הבית של הטלפון?", app.name), [
        { text: t("לא עכשיו"), style: "cancel" },
        { text: t("הוספה למסך הבית"), onPress: () => setHomeFor(app) },
      ]);
    } else {
      setMessage(t("נשמר"));
    }
  };

  const leave = (next) => {
    if (!dirty) return next();
    Alert.alert(t("יש שינויים שלא נשמרו"), "", [
      { text: t("ביטול"), style: "cancel" },
      { text: t("בלי לשמור"), style: "destructive", onPress: next },
      { text: t("שמירה"), onPress: () => save(() => next()) },
    ]);
  };

  // code: start from a screen written in code ("jsx", "python", "lua", "ruby") instead of blocks.
  const newApp = (code = null) => {
    const app = createMiniApp({
      name: code && code !== "jsx" ? t("אפליקציית {0}", langLabel(code)) : t(code ? "אפליקציית React" : "אפליקציה חדשה"),
      emoji: MINI_APP_EMOJIS[(apps.length + 1) % MINI_APP_EMOJIS.length],
      color: MINI_APP_COLORS[apps.length % MINI_APP_COLORS.length],
      react: code ? STARTERS[code] || exampleReact() : null,
      lang: code || undefined,
    });
    app.layout.pages.home.title = t(app.layout.pages.home.title);
    app.layout.pages.home.tabLabel = t(app.layout.pages.home.tabLabel);
    const first = app.layout.pages.home.root.children[0];
    if (first.props.text) first.props.text = t(first.props.text);
    onSaveApp(app);
    setDraft(app);
  };

  // Loads app files (shared .salaryapp.json), code files (.js .ts .py .lua .rb
  // .jsx .tsx) and whole apps in a .zip.
  const openFiles = async () => {
    setMessage(null);
    let picked;
    try {
      picked = await pickTextFiles(() => setMessage(t("קורא את הקבצים…")));
    } catch (e) {
      setMessage({ error: true, text: String(e?.message || e) });
      return;
    }
    setMessage(null);
    if (!picked.length) return;
    const { apps: added, modules, problems } = importPicked(picked, { intoApp: !!draft });
    let modulesAdded = 0;
    if (modules.length && draft) {
      setDraft(modules.reduce((a, m) => setModule(a, m), draft));
      modulesAdded = modules.length;
    } else if (modules.length) {
      problems.push(t("קובצי קוד נטענים לתוך אפליקציה. פתחו את האפליקציה ב\"האפליקציות שלי\" ולחצו על \"עדכון האפליקציה מקובץ\", או צרפו App.jsx."));
    }
    if (added.length) onAddApps(added);
    const parts = [];
    if (added.length) parts.push(added.length === 1 ? t("נטענה האפליקציה {0}", added[0].name) : t("נטענו {0} אפליקציות", added.length));
    if (added.length && leftOut(picked)) parts.push(leftOut(picked));
    if (modulesAdded) parts.push(t("נוספו {0} מודולי קוד (שמרו כדי לשמור אותם)", modulesAdded));
    if (!parts.length && !problems.length) problems.push(t("לא נמצאה אפליקציה בקבצים"));
    setMessage({ error: !!problems.length && !parts.length, text: [...parts, ...problems].join("\n") });
  };

  // A new version of the open app, from a file: asked first, saved at once,
  // and said when it is done. The app stays the same one (planAppUpdate).
  // Changes on its page that were not saved are asked about before that: a
  // switch touched while scrolling must not be saved along with the update.
  const updateFromFile = () => {
    if (!dirty || !saved) return installFromFile(draft);
    Alert.alert(t("יש שינויים שלא נשמרו"), t("מה לעשות איתם לפני העדכון?"), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("בלי לשמור"), style: "destructive", onPress: () => installFromFile(saved) },
      { text: t("שמירה"), onPress: () => save(installFromFile) },
    ]);
  };
  const installFromFile = async (base) => {
    setMessage(null);
    const fail = (text) => Alert.alert(t("העדכון לא הותקן"), text);
    let picked;
    try {
      picked = await pickTextFiles(() => setMessage(t("קורא את הקבצים…")));
    } catch (e) {
      setMessage(null);
      return fail(String(e?.message || e));
    }
    setMessage(null);
    if (!picked.length) return;
    const plan = planAppUpdate(base, picked.flatMap((f) => (f.zip ? f.files : [f])), { isKnownType: isKnownBlockType });
    if (plan.problem) return fail(t(plan.problem));
    const changes = [
      plan.screens ? t("המסכים יתעדכנו") : null,
      plan.replaced.length ? t("קבצים שיוחלפו: {0}", plan.replaced.length) : null,
      plan.added.length ? t("קבצים חדשים: {0}", plan.added.length) : null,
      plan.removed.length ? t("קבצים שיוסרו: {0}", plan.removed.join(", ")) : null,
      plan.packages ? t("החבילות יתעדכנו") : null,
    ].filter(Boolean);
    // Another app's file, by mistake or not: said before anything is replaced.
    if (changes.length && plan.from && plan.from !== base.name) changes.unshift(t("האפליקציה שבקובץ: {0}", plan.from));
    if (!changes.length) return Alert.alert(t("אין מה לעדכן"), t("הגרסה שבקובץ כבר מותקנת."));
    const install = () => {
      const app = { ...plan.app, name: plan.app.name.trim() || t("אפליקציה חדשה"), savedAt: Date.now() };
      onSaveApp(app);
      setDraft(app);
      setMessage(t("{0} עודכנה", app.name));
      Alert.alert(t("{0} עודכנה", app.name), plan.packages ? t("אם נוספו חבילות, האפליקציה תציע להתקין אותן כשפותחים אותה.") : t("הנתונים שלה וההתחברויות נשארו."), [
        { text: t("סגירה"), style: "cancel" },
        { text: t("פתיחה"), onPress: () => onOpenApp(app.id) },
      ]);
    };
    Alert.alert(t("לעדכן את {0}?", base.name), [...changes, "", t("מה שהאפליקציה שמרה וההתחברויות שלה נשארים.")].join("\n"), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("עדכון"), onPress: install },
    ]);
  };

  // An app scanned from a QR code shown on another phone (AppQr.js).
  const startScan = () => {
    setMessage(null);
    setScanning(true);
  };

  // A ready example app (React code), added as a new app of the user's.
  const addExample = (ex) => {
    const { apps: made } = appsFromFiles(ex.files, { name: ex.name, isKnownType: isKnownBlockType });
    if (!made.length) return;
    const app = { ...made[0], emoji: ex.emoji, color: ex.color };
    onAddApps([app]);
    setShowExamples(false);
    setMessage(t("נטענה האפליקציה {0}", app.name));
  };

  const store = draft ? stores[draft.id] || {} : {};

  // The same menu as on בית's home screen, with what this sheet does by itself.
  const openMenu = (a) => (anchor, icon) => {
    const what = menuOf?.(a.id, {
      open: () => onOpenApp(a.id),
      home: () => setHomeFor(a),
      edit: () => setDraft(JSON.parse(JSON.stringify(a))),
      update: () => installFromFile(a),
      qr: () => setQrFor(a),
      store: () => onOpenStore?.(a.store?.id ? { appId: a.store.id } : { tab: "mine" }),
    });
    if (what) setMenu({ key: a.id, anchor, icon, ...what });
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => (menu ? setMenu(null) : leave(onClose))}>
      <View style={[styles.sheet, { paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => leave(onClose)} hitSlop={10}>
            <Text style={styles.done}>{t("סגירה")}</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{t("האפליקציות שלי")}</Text>
          <View style={{ width: 50 }} />
        </View>
        {message ? (
          <Text style={[styles.message, message.error && { color: T.red }]}>{typeof message === "string" ? message : message.text}</Text>
        ) : null}
        {showPlugins && !draft ? (
          <PluginsScreen onBack={() => setShowPlugins(false)} />
        ) : showExamples && !draft ? (
          <ScrollView contentContainerStyle={styles.body}>
            <TouchableOpacity onPress={() => setShowExamples(false)} hitSlop={8}>
              <Text style={styles.done}>{t("חזרה")}</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>
              {t("אפליקציות לדוגמה: ב-React, וגם ב-Python, ב-Lua, ב-Ruby, כדף אינטרנט וכפרויקט שלם. מוסיפים, פותחים, ואפשר לשנות להן את הקוד.")}
            </Text>
            <View style={styles.card}>
              {EXAMPLE_APPS.map((ex, i) => (
                <TouchableOpacity
                  key={ex.id}
                  style={[styles.row, i < EXAMPLE_APPS.length - 1 && styles.rowBorder]}
                  onPress={() => addExample(ex)}
                >
                  <AppTile app={ex} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowLabel} numberOfLines={1}>{ex.name}</Text>
                    <Text style={styles.sub}>{ex.about}</Text>
                  </View>
                  <Ionicons name="add-circle" size={26} color={T.accent} />
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        ) : draft ? (
          <AppDetail
            draft={draft}
            setDraft={setDraft}
            dirty={dirty}
            store={store}
            onBack={() => leave(() => setDraft(null))}
            onSave={() => save()}
            onOpen={() => leave(() => onOpenApp(draft.id))}
            onEditScreens={() => leave(() => onEditScreens(draft.id))}
            onHomeScreen={() => leave(() => setHomeFor(saved || draft))}
            onClearStore={() => onClearStore(draft.id)}
            onUpdate={updateFromFile}
            onTestNotification={async () => {
              try {
                const on = { ...draft, name: draft.name.trim() || t("אפליקציה חדשה") };
                await refreshNotifyIcon(on);
                await sendAppNotification(on, { title: t("התראת ניסיון"), body: t("כך ייראו ההתראות של {0}", on.name) }, { test: true });
              } catch (e) {
                Alert.alert(t("שגיאה"), String(e?.message || e));
              }
            }}
            onPackages={(patch) => {
              // Packages are saved at once (their files already are), with the app as it was saved.
              setDraft((d) => ({ ...d, ...patch }));
              onSaveApp({ ...(saved || draft), ...patch });
            }}
            onDelete={() => {
              onDeleteApp(draft.id);
              setDraft(null);
            }}
          />
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.hint}>
              {t("בונים אפליקציות שלמות בתוך בית: מסכים, עיצוב, נתונים וקוד. כל אפליקציה יכולה לקבל אייקון משלה במסך הבית. הכל נשמר בטלפון, בלי אינטרנט.")}
            </Text>
            <View style={styles.card}>
              {apps.map((a) => (
                <AppRow
                  key={a.id}
                  app={a}
                  onPress={() => setDraft(JSON.parse(JSON.stringify(a)))}
                  onMenu={openMenu(a)}
                  onDelete={() => confirmDeleteApp(a, () => onDeleteApp(a.id))}
                  onOpen={() => onOpenApp(a.id)}
                />
              ))}
              <Row icon="add-circle" label={t("אפליקציה חדשה")} onPress={() => newApp()} />
              <Row icon="logo-react" label={t("אפליקציה חדשה בקוד React")} onPress={() => newApp("jsx")} />
              <Row
                icon="logo-python"
                label={t("אפליקציה חדשה בשפה אחרת")}
                onPress={() =>
                  Alert.alert(t("באיזו שפה?"), t("Python ו-Lua כבר בתוך בית. Ruby תורד פעם אחת כשהאפליקציה תיפתח."), [
                    ...["python", "lua", "ruby"].map((l) => ({ text: langLabel(l), onPress: () => newApp(l) })),
                    { text: t("ביטול"), style: "cancel" },
                  ])
                }
              />
              <Row icon="sparkles-outline" label={t("דוגמאות מוכנות")} onPress={() => setShowExamples(true)} />
              <Row icon="folder-open-outline" label={t("טעינת קבצים")} onPress={openFiles} />
              {Platform.OS !== "web" ? <Row icon="qr-code-outline" label={t("סריקת קוד QR")} onPress={startScan} /> : null}
              <Row icon="hardware-chip-outline" label={t("תוספים (Swift / Kotlin)")} onPress={() => setShowPlugins(true)} last />
            </View>
            <Text style={styles.hint}>
              {t("אפשר לטעון קובץ אפליקציה, קובצי קוד (.js .ts .py .lua .rb .jsx .tsx), או ‎.zip של פרויקט שלם (Expo, React Native, Python), עם התיקיות והתמונות. חבילות שהוא צריך בית מתקין בלחיצה אחת. אפשר גם לפתוח קובץ כזה מכל אפליקציה אחרת עם \"פתיחה באמצעות בית\".")}
            </Text>
            {MINI_APPS_DIR && Platform.OS === "ios" ? (
              <Text style={styles.hint}>
                {t("כל אפליקציה נשמרת גם כתיקייה משלה בקבצים ← בטלפון שלי ← בית ← apps. קבצים שמעתיקים לשם נטענים כשהאפליקציה נפתחת.")}
              </Text>
            ) : null}
          </ScrollView>
        )}
        <AppMenu menu={menu} onClose={() => setMenu(null)} edge={{ bottom: insets.bottom }} />
      </View>
      {qrFor ? <AppQrModal visible app={qrFor} onClose={() => setQrFor(null)} /> : null}
      <AppScanModal
        visible={scanning}
        onClose={() => setScanning(false)}
        onOpenApp={onOpenApp}
        storeLink={storeLink}
      />
      {draft ? <IconMaker ref={iconMaker} app={draft} /> : null}
      {homeFor ? (
        <HomeScreenSheet
          app={homeFor}
          visible={!!homeFor}
          onClose={() => setHomeFor(null)}
          onAdded={(iconB64) => {
            const a = apps.find((x) => x.id === homeFor.id);
            // The same picture on its notifications, unless a photo was chosen for them.
            const usePic = iconB64 && a?.notifyPicture !== "photo";
            if (usePic) saveAppNotificationIcon(homeFor.id, iconB64).catch(() => {});
            const patch = { homeIconAdded: true, ...(usePic ? { notifyPicture: "home" } : {}) };
            if (a) onSaveApp({ ...a, ...patch });
            if (draft?.id === homeFor.id) setDraft((d) => ({ ...d, ...patch }));
          }}
        />
      ) : null}
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sheet: { flex: 1, backgroundColor: T.bg, paddingTop: 12 },
    header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
    title: { fontSize: 17, fontWeight: "800", color: T.text },
    done: { fontSize: 16, fontWeight: "700", color: T.accent },
    body: { padding: 16, gap: 10, paddingBottom: 60 },
    groupTitle: { fontSize: 13, fontWeight: "700", color: T.textSecondary, textAlign: "right", marginTop: 8 },
    hint: { fontSize: 12, color: T.textSecondary, textAlign: "right", lineHeight: 17 },
    warn: { fontSize: 13, color: T.orange, textAlign: "right", lineHeight: 18 },
    ok: { fontSize: 13, color: T.green, textAlign: "right" },
    message: { marginHorizontal: 16, marginBottom: 6, fontSize: 13, color: T.green, textAlign: "right" },
    card: { backgroundColor: T.cardBg, borderRadius: T.radiusMd, borderWidth: 1, borderColor: T.border, overflow: "hidden" },
    cardTitle: { fontSize: 15, fontWeight: "700", color: T.text, textAlign: "right" },
    step: { fontSize: 13, color: T.text, textAlign: "right", lineHeight: 19 },
    mono: { fontFamily: Platform.OS === "android" ? "monospace" : "Menlo", fontSize: 12, textAlign: "left" },
    row: { flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 11, minHeight: 48 },
    rowApp: { flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 10 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    rowLabel: { flex: 1, fontSize: 15, color: T.text, textAlign: "right" },
    sub: { fontSize: 12, color: T.textSecondary, textAlign: "right" },
    fieldLabel: { fontSize: 13, fontWeight: "700", color: T.textSecondary, textAlign: "right" },
    input: { backgroundColor: T.inputBg, borderRadius: 10, padding: 10, color: T.text, fontSize: 15, textAlign: "right" },
    ltrInput: { textAlign: "left", writingDirection: "ltr" },
    chips: { gap: 8, flexDirection: "row-reverse", paddingVertical: 2 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, backgroundColor: T.inputBg, borderWidth: 1, borderColor: T.border },
    chipOn: { backgroundColor: T.accent, borderColor: T.accent },
    chipText: { color: T.text, fontSize: 14 },
    chipTextOn: { color: "#fff", fontWeight: "700" },
    dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: T.border },
    dotNone: { alignItems: "center", justifyContent: "center", backgroundColor: T.inputBg },
    dotOn: { borderWidth: 3, borderColor: T.text },
    preview: { padding: 12 },
    saveBtn: { backgroundColor: T.accent, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 18 },
    saveText: { color: "#fff", fontWeight: "800", fontSize: 15 },
    link: { color: T.accent, fontWeight: "700", fontSize: 15 },
    smallBtn: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 12, backgroundColor: T.accent },
    smallBtnAlt: { backgroundColor: T.accentLight },
    smallBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
    bigBtn: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 14, backgroundColor: T.accent },
    bigBtnText: { color: "#fff", fontWeight: "800", fontSize: 16 },
    status: { flexDirection: "row-reverse", alignItems: "center", gap: 6, padding: 10, borderRadius: 10 },
    statusOk: { backgroundColor: T.greenLight },
    statusBad: { backgroundColor: T.redLight },
    statusText: { flex: 1, fontSize: 13, textAlign: "right" },
  }),
);
