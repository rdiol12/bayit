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
import { appLang } from "../engine/appInstall.js";
import { inPieces } from "../jobs/pace.js";
import { isLive, needsUser } from "../jobs/queue.js";
import { useJob } from "../jobs/jobs.js";
import { addFromStore, appKey, rememberStoreFile, storeKey, updateFromStore } from "../jobs/appJobs.js";
import { JobLine, JobsButton, JobsList, JobsStrip } from "../jobs/JobsScreen.js";
import { appFromStoreSteps, changedSteps, reachSteps } from "./pack.js";
import { ask, loadSession, saveSession } from "./client.js";
import { storeSettings, storeWebLink } from "./link.js";
import { Button, Counts, Header, Row, styles, Tile } from "./parts.js";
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
  microphone: ["mic-outline", "מיקרופון"],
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

/** A file of an app, to read. */
function CodePage({ file }) {
  const c = T.isDark ? CODE_COLORS.dark : CODE_COLORS.light;
  const lines = useMemo(() => {
    const out = [[]];
    // A picture inside the app is one line of a few hundred thousand letters: shown by its start.
    const code = String(file.code || "").replace(/^([^\n]{2000})[^\n]+/gm, "$1…");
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

/** An app with a newer version. While it comes, how much came. */
function UpdateRow({ update, onPress, last }) {
  const key = appKey(update.local.id);
  const job = useJob(key);
  const shown = isLive(job) || needsUser(job);
  return (
    <>
      <Row icon="arrow-up-circle-outline" label={update.local.name} sub={shown ? null : t("עדכון")} onPress={isLive(job) ? undefined : onPress} last={last || shown} testID={`store-update-${update.id}`} />
      {shown ? <JobLine jobKey={key} style={[{ paddingHorizontal: 14, paddingBottom: 12 }, last ? null : styles.rowBorder]} /> : null}
    </>
  );
}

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
                    <UpdateRow key={u.local.id} update={u} onPress={() => onUpdate(u)} last={i === updates.length - 1} />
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
        if (!live) return;
        rememberStoreFile(id, a.version || a.versions[0]?.n || 1, f.file); // so that adding it doesn't bring it again
        setText(f.file);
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

  // A big app is read in pieces, so the page stays alive.
  const [read, setRead] = useState(null);
  useEffect(() => {
    if (!text) return undefined;
    let live = true;
    (async () => {
      try {
        const { app, missing } = await inPieces(appFromStoreSteps(text, isKnownBlockType));
        const reach = await inPieces(reachSteps(app));
        if (live) setRead({ app, missing, reach, files: listAppFiles(app).filter((f) => f.kind !== "manifest") });
      } catch (e) {
        if (live) setRead({ problem: t(e.message) });
      }
    })();
    return () => {
      live = false;
    };
  }, [text]);
  // Adding and updating are downloads (jobs/): they go on when this page closes.
  const jobKey = local ? appKey(local.id) : storeKey(id);
  const job = useJob(jobKey);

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
  // Bayit keeps its apps in one record, and on Android a record over 2 MB can't be read back.
  const tooBig = Platform.OS === "android" && text?.length > 1.5 * 1048576;
  const newer = local && info.version > (local.store?.version || 0);
  const packages = read?.app ? Object.keys({ ...(read.app.packages || {}), ...(read.app.nativePackages || {}), ...(read.app.packageLock?.py || read.app.pyPackages || {}), ...(read.app.pyFull ? { "Python 3.14": 1 } : {}), ...(appLang(read.app) === "ruby" ? { Ruby: 1 } : {}) }) : [];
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

      {isLive(job) || needsUser(job) || job?.warn ? (
        <View style={[styles.card, { padding: 14, gap: 8 }]}>
          <JobLine jobKey={jobKey} />
          {isLive(job) ? <Text style={styles.small}>{t("אפשר לצאת מכאן, וזה ימשיך.")}</Text> : null}
        </View>
      ) : null}
      {isLive(job) ? null : !token ? (
        <Button label={t("כניסה כדי להוסיף ולקרוא את הקוד")} icon="person-outline" onPress={onSignIn} testID="store-sign-in" />
      ) : local && !newer ? (
        <Button label={t("פתיחה")} icon="play" onPress={() => onOpenApp(local.id)} testID="store-open" />
      ) : (
        <Button
          label={newer ? t("עדכון לגרסה {0}", info.version) : t("הוספה לבית")}
          icon={newer ? "arrow-up-circle" : "add-circle"}
          busy={!read && !error}
          onPress={read?.app && !tooBig ? () => (newer ? onUpdate({ id, version: info.version, local }) : onAdd(info)) : undefined}
          testID="store-add"
        />
      )}
      {tooBig ? <Text style={styles.error}>{t("היא גדולה מדי לטלפון הזה ({0} MB).", (text.length / 1048576).toFixed(1))}</Text> : null}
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

const TABS = [
  { key: "browse", icon: "storefront", label: "אפליקציות" },
  { key: "favorites", icon: "star", label: "מועדפים" },
  { key: "mine", icon: "person", label: "שלי" },
];

const linesOf = (code) => {
  const n = String(code || "").split("\n").length;
  return n === 1 ? t("שורה אחת") : t("{0} שורות", n);
};

export default function StoreScreen({ visible, onClose, fullConfig, apps, linkAppId, startTab, onLinkOpened, onChangeStore, onSaveApp, onOpenApp }) {
  const { address, favorites } = storeSettings(fullConfig);
  const [session, setSession] = useState(undefined); // undefined while it is read
  const [tab, setTab] = useState("browse");
  const [stack, setStack] = useState([]); // pages over the tab: { app } | { file }
  const [updates, setUpdates] = useState([]);
  const top = stack[stack.length - 1] || null;
  const push = (page) => setStack((s) => [...s, page]);
  const pop = () => setStack((s) => s.slice(0, -1));
  const localOf = (id) => apps.find((a) => a.store?.id === id) || null;

  useEffect(() => {
    if (!visible) return undefined;
    let live = true;
    setSession(undefined);
    loadSession(address).then((s) => live && setSession(s));
    return () => {
      live = false;
    };
  }, [visible, address]);

  useEffect(() => {
    if (!visible) {
      setStack([]);
      setTab("browse");
    } else if (linkAppId) {
      setStack([{ app: linkAppId }]);
      onLinkOpened?.();
    } else if (startTab) setTab(startTab);
  }, [visible, linkAppId, address]);

  // Newer versions of the apps that came from here: asked only while the store is open.
  const fromStore = apps.filter((a) => a.store?.id && !a.store.mine).map((a) => `${a.store.id}:${a.store.version}`).join();
  useEffect(() => {
    if (!visible) return undefined;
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
  }, [visible, address, fromStore, tab]); // asked again when the user moves between the tabs

  const signIn = async (next) => {
    const s = next ? { address, name: next.name, token: next.token } : null;
    await saveSession(s).catch((e) => Alert.alert(t("ההתחברות לא נשמרה בטלפון"), String(e?.message || e)));
    setSession(s);
  };

  const signInFirst = () => {
    setTab("mine");
    setStack([]);
  };
  const add = (info) => (session ? addFromStore(address, info) : signInFirst());
  const update = async ({ id, version, local }) => {
    if (!session) return signInFirst();
    const go = () => updateFromStore(address, { id, version, local });
    if (!(await inPieces(changedSteps(local)))) return go();
    return Alert.alert(t("לעדכן את {0}?", local.name), t("שיניתם את הקוד שלה בטלפון, והעדכון יחליף אותו."), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("עדכון"), onPress: go },
    ]);
  };
  // One that was updated is not waiting any more.
  const waiting = updates.filter((u) => (apps.find((a) => a.id === u.local.id)?.store?.version || 0) < u.version);

  const isFavorite = (id) => favorites.some((f) => f.id === id);
  const toggleFavorite = (a) =>
    onChangeStore({ favorites: isFavorite(a.id) ? favorites.filter((f) => f.id !== a.id) : [{ id: a.id, name: a.name, emoji: a.emoji, color: a.color, by: a.by, about: a.about }, ...favorites].slice(0, 300) });
  const openLocal = (id) => {
    onClose();
    setTimeout(() => onOpenApp(id), 450);
  };

  const page = () => {
    if (session === undefined) return <View style={styles.body}><ActivityIndicator color={T.accent} /></View>;
    if (top?.file) return <CodePage file={top.file} />;
    if (top?.jobs)
      return (
        <JobsList
          leave={(run) => {
            onClose();
            setTimeout(run, 450);
          }}
        />
      );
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
      return <Mine address={address} session={session} onSession={signIn} apps={apps} onSaveApp={onSaveApp} onOpen={(id) => push({ app: id })} />;
    return <Browse address={address} installed={localOf} updates={waiting} onOpen={(id) => push({ app: id })} onUpdate={update} />;
  };

  const title = top?.file ? top.file.name : top?.jobs ? t("הורדות ועדכונים") : top?.app ? "" : t("חנות האפליקציות");
  const openJobs = () => push({ jobs: true });
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={top ? pop : onClose}>
      <SafeAreaView style={styles.sheet} testID="store">
        {visible ? (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <Header title={title} left={top ? t("חזרה") : t("סגירה")} onLeft={top ? pop : onClose} right={top?.jobs ? null : <JobsButton plain onPress={openJobs} />} />
            <View style={{ flex: 1 }}>{page()}</View>
            {top ? null : <JobsStrip onPress={openJobs} style={{ marginHorizontal: 16, marginVertical: 8 }} />}
            {!top ? (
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
