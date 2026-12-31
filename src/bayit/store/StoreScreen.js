/**
 * The store: apps that people uploaded. Browse and search, read an app's page
 * and its code, and add it to Bayit with one tap. Exists only while the store
 * is turned on in Bayit's settings; nothing here connects before it is opened.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, RefreshControl, ScrollView, Share, Text as RNText, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { t, locale } from "../../shared/i18n";
import { darkTheme as T } from "../../shared/theme.js";
import { MONO } from "../../shared/monoFont.js";
import { isKnownBlockType } from "../engine/registry.js";
import { listAppFiles } from "../engine/appFiles.js";
import { tokenize, CODE_COLORS } from "../engine/editor/codeTokens.js";
import { installManifest, npmGetter, parsePatches } from "../engine/packages.js";
import { saveAppPackages } from "../engine/appPackages.js";
import { nativeVersions } from "../engine/native/nativeBridge.js";
import { addedApp, appFromStore, reachOf, updatedApp } from "./pack.js";
import { ask, loadSession, saveSession } from "./client.js";
import { cleanAddress, storeSettings, storeWebLink } from "./link.js";
import { Button, Counts, Field, Header, Row, styles, Tile } from "./parts.js";
import { Mine } from "./StoreAccount.js";

const SORTS = [
  { key: "new", label: "חדשות" },
  { key: "adds", label: "הכי מורדות" },
  { key: "likes", label: "הכי אהובות" },
];
const REACH = {
  native: ["hardware-chip-outline", "גישה ישירה לטלפון: לתת רק לאפליקציה שסומכים עליה"],
  internet: ["globe-outline", "אינטרנט"],
  salaryWrite: ["create-outline", "שינוי משמרות והגדרות באפליקציית השכר"],
  salaryRead: ["cash-outline", "קריאת הנתונים של אפליקציית השכר"],
  location: ["location-outline", "מיקום"],
  camera: ["camera-outline", "מצלמה או תמונות"],
  contacts: ["people-outline", "איש קשר שתבחרו"],
  calendar: ["calendar-outline", "הוספה ליומן"],
  clipboard: ["clipboard-outline", "קריאת מה שהעתקתם"],
  files: ["document-outline", "קובץ שתבחרו"],
  notifications: ["notifications-outline", "התראות"],
  apps: ["apps-outline", "פתיחת אפליקציות אחרות בבית"],
};
const REASONS = [
  ["harmful", "מזיקה לטלפון או לנתונים"],
  ["steals", "שולחת מידע החוצה"],
  ["offensive", "תוכן פוגעני"],
  ["copied", "העתקה של אפליקציה אחרת"],
  ["broken", "לא עובדת"],
];

/** Downloads the npm packages an app asks for. Returns what to say, or null. */
async function addPackages(app) {
  if (!Object.keys(app.packages || {}).length) return { app, note: null };
  try {
    const r = await installManifest(app.packages, {}, npmGetter((url, o) => fetch(url, o)), { patches: parsePatches((app.patches || []).map((p) => p.text)), native: nativeVersions() });
    await saveAppPackages(app.id, r.packages);
    const missing = [...r.failed.map((f) => f.name), ...Object.keys(r.needsBuild)];
    return {
      app: { ...app, packagesAt: Date.now(), nativePackages: { ...(app.nativePackages || {}), ...r.needsBuild } },
      note: missing.length ? t("החבילות האלה לא הותקנו: {0}. אפשר לנסות שוב בעמוד האפליקציה.", missing.join(", ")) : null,
    };
  } catch (e) {
    return { app, note: String(e?.message || e) };
  }
}

/** A file of an app, to read. */
function CodePage({ file }) {
  const c = T.isDark ? CODE_COLORS.dark : CODE_COLORS.light;
  const lines = useMemo(() => {
    const out = [[]];
    const code = String(file.code || "");
    // Very long files are shown without colors, so they open at once.
    const tokens = code.length > 200000 ? [{ text: code }] : tokenize(code, file.lang === "json" ? "js" : file.lang);
    for (const tk of tokens)
      tk.text.split("\n").forEach((part, i) => {
        if (i) out.push([]);
        if (part) out[out.length - 1].push({ text: part, type: tk.type });
      });
    return out;
  }, [file]);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingVertical: 10 }}
      data={lines}
      keyExtractor={(_, i) => String(i)}
      initialNumToRender={60}
      renderItem={({ item, index }) => (
        <View style={{ flexDirection: "row", paddingHorizontal: 8 }}>
          <RNText style={{ width: 38, color: c.gutterText, fontFamily: MONO, fontSize: 11, lineHeight: 18, textAlign: "right", paddingRight: 8 }}>{index + 1}</RNText>
          <RNText selectable style={{ flex: 1, color: c.text, fontFamily: MONO, fontSize: 12, lineHeight: 18, writingDirection: "ltr", textAlign: "left" }}>
            {item.map((tk, i) => (
              <RNText key={i} style={{ color: c[tk.type] || c.text }}>{tk.text}</RNText>
            ))}
          </RNText>
        </View>
      )}
    />
  );
}

const AppRow = ({ app, onPress, note }) => (
  <TouchableOpacity style={[styles.row, styles.rowBorder]} onPress={onPress} testID={`store-app-${app.id}`}>
    <Tile app={app} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[styles.rowLabel, { fontWeight: "700", fontSize: 16 }]} numberOfLines={1}>{app.name}</Text>
      {app.about ? <Text style={styles.small} numberOfLines={2}>{app.about}</Text> : null}
      <View style={styles.line}>
        <Text style={styles.small} numberOfLines={1}>{t("מאת {0}", app.by)}</Text>
        {app.adds === undefined ? null : <Counts app={app} />}
      </View>
    </View>
    {note ? <Text style={[styles.small, { color: T.accent, fontWeight: "700" }]}>{note}</Text> : null}
  </TouchableOpacity>
);

/** The list, with a search that follows the typing. */
function Browse({ address, installed, updates, onOpen, onUpdate }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("new");
  const [state, setState] = useState({ apps: [], more: false, loading: true, error: null });
  const last = useRef(0);

  const load = useCallback(
    async (from = 0) => {
      const turn = ++last.current;
      setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const r = await ask(address, `/v1/apps?q=${encodeURIComponent(query.trim())}&sort=${sort}&from=${from}`);
        // An answer to what was typed before is dropped.
        if (turn === last.current) setState((s) => ({ apps: from ? [...s.apps, ...r.apps.filter((a) => !s.apps.some((b) => b.id === a.id))] : r.apps, more: r.more, loading: false, error: null }));
      } catch (e) {
        if (turn === last.current) setState((s) => ({ ...s, loading: false, error: e.message }));
      }
    },
    [address, query, sort],
  );
  useEffect(() => {
    const timer = setTimeout(load, query ? 180 : 0);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={T.textSecondary} />
        <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder={t("חיפוש לפי שם")} placeholderTextColor={T.textPlaceholder} autoCorrect={false} autoCapitalize="none" returnKeyType="search" testID="store-search" />
        {query ? (
          <TouchableOpacity onPress={() => setQuery("")} hitSlop={10} accessibilityLabel={t("ניקוי")}>
            <Ionicons name="close-circle" size={18} color={T.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={styles.chips}>
        {SORTS.map((s) => (
          <TouchableOpacity key={s.key} style={[styles.chip, sort === s.key && styles.chipOn]} onPress={() => setSort(s.key)} testID={`store-sort-${s.key}`}>
            <Text style={[styles.chipText, sort === s.key && { color: "#fff" }]}>{t(s.label)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList
        data={state.apps}
        keyExtractor={(a) => a.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={state.loading && !state.apps.length} onRefresh={() => load()} tintColor={T.accent} />}
        onEndReached={() => state.more && !state.loading && load(state.apps.length)}
        ListHeaderComponent={
          <>
            {state.error ? <Text style={[styles.error, { paddingHorizontal: 16, paddingBottom: 8 }]}>{state.error}</Text> : null}
            {!query && updates.length ? (
              <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
                <Text style={styles.group}>{t("יש גרסה חדשה")}</Text>
                <View style={styles.card}>
                  {updates.map((u, i) => (
                    <Row key={u.local.id} icon="arrow-up-circle-outline" label={u.local.name} sub={t("עדכון")} onPress={() => onUpdate(u)} last={i === updates.length - 1} testID={`store-update-${u.id}`} />
                  ))}
                </View>
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={state.loading || state.error ? null : <Text style={[styles.text, { textAlign: "center", padding: 32 }]}>{query ? t("לא נמצאה אפליקציה כזו.") : t("עוד אין כאן אפליקציות.")}</Text>}
        renderItem={({ item }) => <AppRow app={item} note={installed(item.id) ? t("מותקנת") : null} onPress={() => onOpen(item.id)} />}
      />
    </View>
  );
}

/** One app: what it is, how to use it, what its code reaches, and the code. */
function AppPage({ id, address, session, local, favorite, onFavorite, onAdd, onUpdate, onOpenApp, onCode, onSignIn, onSignedOut }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [text, setText] = useState(null); // the app's file, once signed in
  const [busy, setBusy] = useState(null);
  const [reporting, setReporting] = useState(false);
  const token = session?.token;

  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      try {
        const a = await ask(address, `/v1/apps/${id}`, { token });
        if (!live) return;
        setInfo(a);
        if (!token) return;
        // Its maker can open it before it was approved.
        const f = await ask(address, `/v1/apps/${id}/file?version=${a.version || a.versions[0]?.n || 1}`, { token, seconds: 60 });
        if (live) setText(f.file);
      } catch (e) {
        if (!live) return;
        if (e.code === "sign_in") onSignedOut();
        else setError(e.message);
      }
    })();
    return () => {
      live = false;
    };
  }, [id, address, token]);

  const read = useMemo(() => {
    if (!text) return null;
    try {
      const { app, missing } = appFromStore(text, isKnownBlockType);
      return { app, missing, reach: reachOf(app), files: listAppFiles(app).filter((f) => f.kind !== "manifest") };
    } catch (e) {
      return { problem: t(e.message) };
    }
  }, [text]);

  const work = async (key, fn) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      if (e.code === "sign_in") onSignedOut();
      Alert.alert(t("שגיאה"), String(e?.message || e));
    } finally {
      setBusy(null);
    }
  };
  const like = () =>
    work("like", async () => {
      const r = await ask(address, `/v1/apps/${id}/like`, { token, body: { on: !info.liked } });
      setInfo((a) => ({ ...a, ...r }));
    });
  const report = (reason) =>
    work("report", async () => {
      await ask(address, `/v1/apps/${id}/report`, { token, body: { reason, note: "" } });
      setReporting(false);
      Alert.alert(t("הדיווח נשלח"));
    });

  if (!info) return <View style={styles.body}>{error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={T.accent} />}</View>;
  const mine = session?.name === info.by;
  const newer = local && info.version > (local.store?.version || 0);
  const packages = read?.app ? Object.keys({ ...(read.app.packages || {}), ...(read.app.nativePackages || {}) }) : [];
  return (
    <ScrollView contentContainerStyle={styles.body} testID="store-app-page">
      <View style={[styles.line, { gap: 14 }]}>
        <Tile app={info} size={76} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.big}>{info.name}</Text>
          <Text style={styles.small}>{t("מאת {0}", info.by)}</Text>
          <Counts app={info} />
        </View>
      </View>
      {info.about ? <Text style={styles.text}>{info.about}</Text> : null}

      {!token ? (
        <Button label={t("כניסה כדי להוסיף ולקרוא את הקוד")} icon="person-outline" onPress={onSignIn} testID="store-sign-in" />
      ) : local && !newer ? (
        <Button label={t("פתיחה")} icon="play" onPress={() => onOpenApp(local.id)} testID="store-open" />
      ) : (
        <Button
          label={newer ? t("עדכון לגרסה {0}", info.version) : t("הוספה לבית")}
          icon={newer ? "arrow-up-circle" : "add-circle"}
          busy={busy === "add" || (!read && !error)}
          onPress={read?.app ? () => work("add", () => (newer ? onUpdate({ id, version: info.version, local, text }) : onAdd(info, read.app))) : undefined}
          testID="store-add"
        />
      )}
      {error || read?.problem ? <Text style={styles.error}>{error || read.problem}</Text> : null}
      {read?.missing ? <Text style={styles.error}>{t("יש בה חלקים שהגרסה הזו של בית לא מכירה, והם לא יופיעו. כדאי לעדכן את בית.")}</Text> : null}

      <View style={[styles.line, { justifyContent: "space-between" }]}>
        {token && !mine && info.version ? <Button quiet style={{ flex: 1 }} icon={info.liked ? "heart" : "heart-outline"} label={info.liked ? t("אהבתי") : t("לייק")} busy={busy === "like"} onPress={like} testID="store-like" /> : null}
        <Button quiet style={{ flex: 1 }} icon={favorite ? "star" : "star-outline"} label={favorite ? t("במועדפים") : t("למועדפים")} onPress={() => onFavorite(info)} testID="store-favorite" />
        <Button quiet style={{ flex: 1 }} icon="share-outline" label={t("שיתוף")} onPress={() => Share.share({ message: storeWebLink(address, id) }).catch(() => {})} testID="store-share" />
      </View>

      {info.guide ? (
        <>
          <Text style={styles.group}>{t("מה זה ואיך משתמשים")}</Text>
          <View style={[styles.card, { padding: 14 }]}>
            <Text style={styles.text} selectable>{info.guide}</Text>
          </View>
        </>
      ) : null}

      {read?.app ? (
        <>
          <Text style={styles.group}>{t("לאן הקוד שלה מגיע")}</Text>
          <View style={styles.card}>
            {read.reach.length ? (
              read.reach.map((key, i) => <Row key={key} icon={REACH[key][0]} color={key === "native" ? T.red : undefined} label={t(REACH[key][1])} last={i === read.reach.length - 1} />)
            ) : (
              <Row icon="checkmark-circle-outline" label={t("רק למה שהיא שומרת לעצמה")} last />
            )}
          </View>
          <Text style={styles.small}>{t("זה מה שנמצא בקוד לפי מילים, אז יכול להיות שמשהו חסר. לאינטרנט, להתראות ולגישה ישירה לטלפון בית שואלת אתכם כשהאפליקציה צריכה אותם.")}</Text>
          {packages.length ? <Text style={styles.small}>{t("בהוספה יורדות גם החבילות: {0}", packages.join(", "))}</Text> : null}
          <Text style={styles.group}>{t("הקוד")}</Text>
          <View style={styles.card}>
            {read.files.map((f, i) => (
              <Row key={f.path} icon="document-text-outline" ltr label={f.path} sub={linesOf(f.code)} onPress={() => onCode(f)} last={i === read.files.length - 1} />
            ))}
          </View>
        </>
      ) : null}

      {info.versions?.some((v) => v.notes) ? (
        <>
          <Text style={styles.group}>{t("מה חדש")}</Text>
          <View style={[styles.card, { padding: 14, gap: 10 }]}>
            {info.versions.filter((v) => v.notes).slice(0, 5).map((v) => (
              <View key={v.n}>
                <Text style={styles.small}>{t("גרסה {0}, {1}", String(v.n), new Date(v.made).toLocaleDateString(locale()))}</Text>
                <Text style={styles.text}>{v.notes}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      {!token || mine || !info.version ? null : reporting ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.group}>{t("מה לא בסדר? הדיווח מגיע רק למנהל החנות.")}</Text>
          <View style={styles.card}>
            {REASONS.map(([reason, label], i) => (
              <Row key={reason} label={t(label)} onPress={busy ? undefined : () => report(reason)} last={i === REASONS.length - 1} testID={`store-report-${reason}`} />
            ))}
          </View>
        </View>
      ) : (
        <Button quiet danger label={t("דיווח על האפליקציה")} icon="flag-outline" onPress={() => setReporting(true)} testID="store-report" />
      )}
    </ScrollView>
  );
}

/** Asks for the store's address, when Bayit has none or the user changes it. */
function AddressPage({ address, onSave }) {
  const [text, setText] = useState(address || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    const next = cleanAddress(text);
    if (!next) return setError(t("הכתובת לא תקינה. דוגמה: {0}", "store.example.com"));
    setBusy(true);
    setError(null);
    try {
      const info = await ask(next, "/v1/info");
      if (info.store !== "bayit") throw new Error(t("בכתובת הזו אין חנות של בית."));
      onSave(next);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <Text style={styles.text}>{t("בית מתחברת רק לכתובת שרשומה כאן. החלפת כתובת מנתקת את החשבון בטלפון הזה.")}</Text>
      <Field label={t("כתובת החנות")} ltr value={text} onChangeText={setText} placeholder="store.example.com" autoCapitalize="none" autoCorrect={false} keyboardType="url" testID="store-address" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button label={t("שמירה")} busy={busy} onPress={save} testID="store-address-save" />
    </ScrollView>
  );
}

const TABS = [
  { key: "browse", icon: "storefront", label: "אפליקציות" },
  { key: "favorites", icon: "star", label: "מועדפים" },
  { key: "mine", icon: "person", label: "שלי" },
];

const linesOf = (code) => {
  const n = String(code || "").split("\n").length;
  return n === 1 ? t("שורה אחת") : t("{0} שורות", n);
};

export default function StoreScreen({ visible, onClose, fullConfig, apps, linkAppId, startTab, onLinkOpened, onChangeStore, onAddApp, onSaveApp, onOpenApp }) {
  const { address, favorites } = storeSettings(fullConfig);
  const [session, setSession] = useState(undefined); // undefined while it is read
  const [tab, setTab] = useState("browse");
  const [stack, setStack] = useState([]); // pages over the tab: { app } | { file } | { address }
  const [updates, setUpdates] = useState([]);
  const top = stack[stack.length - 1] || null;
  const push = (page) => setStack((s) => [...s, page]);
  const pop = () => setStack((s) => s.slice(0, -1));
  const localOf = (id) => apps.find((a) => a.store?.id === id) || null;

  useEffect(() => {
    if (!visible) return undefined;
    let live = true;
    setSession(undefined);
    if (address) loadSession(address).then((s) => live && setSession(s));
    else setSession(null);
    return () => {
      live = false;
    };
  }, [visible, address]);

  useEffect(() => {
    if (!visible) {
      setStack([]);
      setTab("browse");
    } else if (linkAppId && address) {
      setStack([{ app: linkAppId }]);
      onLinkOpened?.();
    } else if (startTab) setTab(startTab);
  }, [visible, linkAppId, address]);

  // Newer versions of the apps that came from here: asked only while the store is open.
  const fromStore = apps.filter((a) => a.store?.id && !a.store.mine).map((a) => `${a.store.id}:${a.store.version}`).join();
  useEffect(() => {
    if (!visible || !address) return undefined;
    const mine = apps.filter((a) => a.store?.id && !a.store.mine);
    if (!mine.length) return setUpdates([]);
    let live = true;
    ask(address, "/v1/updates", { body: { ids: [...new Set(mine.map((a) => a.store.id))] } })
      .then((r) => {
        if (!live) return;
        const now = new Map(r.apps.map((a) => [a.id, a]));
        setUpdates(mine.filter((a) => (now.get(a.store.id)?.version || 0) > a.store.version).map((a) => ({ id: a.store.id, version: now.get(a.store.id).version, local: a })));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [visible, address, fromStore]);

  const signIn = async (next) => {
    const s = next ? { address, name: next.name, token: next.token } : null;
    await saveSession(s).catch((e) => Alert.alert(t("ההתחברות לא נשמרה בטלפון"), String(e?.message || e)));
    setSession(s);
  };

  const add = async (info, app) => {
    const { app: ready, note } = await addPackages(app);
    // The name and picture that the store shows are the ones in the file.
    const next = addedApp(ready, { id: info.id, version: info.version || info.versions[0].n, by: info.by });
    onAddApp(next);
    ask(address, `/v1/apps/${info.id}/added`, { token: session.token, body: {} }).catch(() => {});
    Alert.alert(t("{0} נוספה לבית", next.name), note || undefined, [
      { text: t("סגירה"), style: "cancel" },
      { text: t("פתיחה"), onPress: () => openLocal(next.id) },
    ]);
  };

  const update = async ({ id, version, local, text }) => {
    if (!session) {
      setTab("mine");
      return setStack([]);
    }
    try {
      const file = text || (await ask(address, `/v1/apps/${id}/file?version=${version}`, { token: session.token, seconds: 60 })).file;
      const plan = updatedApp(local, file, version, isKnownBlockType);
      if (plan.problem) throw new Error(t(plan.problem));
      const install = async () => {
        const { app, note } = await addPackages(plan.app);
        onSaveApp({ ...app, savedAt: Date.now() });
        setUpdates((list) => list.filter((u) => u.local.id !== local.id));
        Alert.alert(t("{0} עודכנה", app.name), note || t("הנתונים שלה וההתחברויות נשארו."));
      };
      if (!plan.changed) return install();
      return Alert.alert(t("לעדכן את {0}?", local.name), t("שיניתם את הקוד שלה בטלפון, והעדכון יחליף אותו."), [
        { text: t("ביטול"), style: "cancel" },
        { text: t("עדכון"), onPress: install },
      ]);
    } catch (e) {
      if (e.code === "sign_in") signIn(null);
      return Alert.alert(t("העדכון לא הותקן"), String(e?.message || e));
    }
  };

  const isFavorite = (id) => favorites.some((f) => f.id === id);
  const toggleFavorite = (a) =>
    onChangeStore({ favorites: isFavorite(a.id) ? favorites.filter((f) => f.id !== a.id) : [{ id: a.id, name: a.name, emoji: a.emoji, color: a.color, by: a.by, about: a.about }, ...favorites].slice(0, 300) });
  const openLocal = (id) => {
    onClose();
    setTimeout(() => onOpenApp(id), 450);
  };

  const page = () => {
    if (!address || top?.address)
      return (
        <AddressPage
          address={address}
          onSave={(next) => {
            if (next !== address) signIn(null);
            onChangeStore({ address: next });
            setStack([]);
          }}
        />
      );
    if (session === undefined) return <View style={styles.body}><ActivityIndicator color={T.accent} /></View>;
    if (top?.file) return <CodePage file={top.file} />;
    if (top?.app)
      return (
        <AppPage
          key={top.app}
          id={top.app}
          address={address}
          session={session}
          local={localOf(top.app)}
          favorite={isFavorite(top.app)}
          onFavorite={toggleFavorite}
          onAdd={add}
          onUpdate={update}
          onOpenApp={openLocal}
          onCode={(file) => push({ file })}
          onSignIn={() => {
            setStack([]);
            setTab("mine");
          }}
          onSignedOut={() => signIn(null)}
        />
      );
    if (tab === "favorites")
      return (
        <FlatList
          data={favorites}
          keyExtractor={(a) => a.id}
          ListEmptyComponent={<Text style={[styles.text, { textAlign: "center", padding: 32 }]}>{t("אפליקציות שתסמנו בכוכב יופיעו כאן. הרשימה נשמרת רק בטלפון.")}</Text>}
          renderItem={({ item }) => <AppRow app={item} note={localOf(item.id) ? t("מותקנת") : null} onPress={() => push({ app: item.id })} />}
        />
      );
    if (tab === "mine")
      return <Mine address={address} session={session} onSession={signIn} apps={apps} onSaveApp={onSaveApp} onOpen={(id) => push({ app: id })} onAddress={() => push({ address: true })} />;
    return <Browse address={address} installed={localOf} updates={updates} onOpen={(id) => push({ app: id })} onUpdate={update} />;
  };

  const title = !address || top?.address ? t("כתובת החנות") : top?.file ? top.file.name : top?.app ? "" : t("חנות האפליקציות");
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={top ? pop : onClose}>
      <SafeAreaView style={styles.sheet} testID="store">
        {visible ? (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Header title={title} left={top ? t("חזרה") : t("סגירה")} onLeft={top ? pop : onClose} />
            <View style={{ flex: 1 }}>{page()}</View>
            {!top && address ? (
              <View style={styles.tabs}>
                {TABS.map((x) => (
                  <TouchableOpacity key={x.key} style={styles.tab} onPress={() => setTab(x.key)} accessibilityRole="tab" accessibilityState={{ selected: tab === x.key }} testID={`store-tab-${x.key}`}>
                    <Ionicons name={tab === x.key ? x.icon : `${x.icon}-outline`} size={22} color={tab === x.key ? T.accent : T.textSecondary} />
                    <Text style={[styles.tabText, { color: tab === x.key ? T.accent : T.textSecondary }]}>{t(x.label)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </KeyboardAvoidingView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}
