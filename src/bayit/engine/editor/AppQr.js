/**
 * A whole app in one QR code: showing it (AppQrModal), scanning it
 * (AppScanModal), and an app whose code was opened with the phone's own
 * camera (AppFromLink). appLink.js says what is in the code, and nearby.js
 * brings the app when the code only leads to it.
 */
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, Linking, StyleSheet, TouchableOpacity, View } from "react-native";
import Text from "../../../shared/i18n/Text";
import { t, appName } from "../../../shared/i18n";
import { darkTheme as T, themedStyles } from "../../../shared/theme.js";
import { isKnownBlockType } from "../registry.js";
import { buildMiniAppFile, MiniAppFileError } from "../miniApps.js";
import { loadAppPackages, saveAppPackages } from "../appPackages.js";
import { shareMiniAppFile } from "../miniAppFiles.js";
import { createAppQrCollector, encodeAppQr } from "../qr.js";
import { packApp, openPacked, openAppText, howToShow, nearLink, readAddLink } from "../appLink.js";
import { canSendNearby, offerApp, stopOffer, getNearby, stopGetting, onNearby } from "../nearby.js";
import { QrShowModal, QrScanModal } from "./QrModals.js";

// ---------- showing ----------

/** The app as one code. While it shows, a bigger app waits on this phone for whoever scans it. */
export function AppQrModal({ visible, app, onClose }) {
  const [show, setShow] = useState(null); // { kind: "inside" | "near" | "parts", texts }
  const [news, setNews] = useState(null); // { what, count }
  const [again, setAgain] = useState(0); // bumped to offer it again

  const showParts = () => {
    stopOffer();
    const texts = encodeAppQr(buildMiniAppFile(app));
    if (texts) return setShow({ kind: "parts", texts });
    onClose();
    Alert.alert(t("האפליקציה גדולה מדי לקוד QR"), t("אפשר לשתף אותה בקובץ במקום."), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("שיתוף האפליקציה בקובץ"), onPress: () => shareMiniAppFile(app).catch((e) => Alert.alert(t("שגיאה"), String(e?.message || e))) },
    ]);
  };

  useEffect(() => {
    if (!visible) return undefined;
    let live = true;
    let count = 0;
    let ended = false;
    setShow(null);
    setNews(null);
    const unsubscribe = onNearby(({ what }) => {
      if (what === "closed") {
        // The phone took the connection back (בית left the screen).
        ended = true;
        if (AppState.currentState === "active") setAgain((n) => n + 1);
      } else if (what === "sending" || what === "received") {
        if (what === "received") count += 1;
        setNews({ what, count });
      }
    });
    const back = AppState.addEventListener("change", (state) => {
      if (state === "active" && ended) setAgain((n) => n + 1);
    });
    (async () => {
      const packed = packApp(app, await loadAppPackages(app.id));
      const how = howToShow(packed, canSendNearby());
      if (how.kind === "inside") return live && setShow({ kind: "inside", texts: [how.link] });
      if (how.kind === "near" && live) {
        const link = nearLink(await offerApp(packed));
        if (!live) return stopOffer(); // closed before it was ready
        if (link) return setShow({ kind: "near", texts: [link] });
      }
      if (live) showParts();
    })().catch(() => live && showParts());
    return () => {
      live = false;
      unsubscribe();
      back.remove();
      stopOffer();
    };
  }, [visible, again]);

  const kind = show?.kind;
  const status =
    kind !== "near"
      ? null
      : news?.what === "sending"
        ? t("שולח…")
        : news?.what === "received"
          ? news.count > 1
            ? t("הגיעה ל-{0} טלפונים", news.count)
            : t("הגיעה לטלפון השני")
          : t("מחכה לטלפון השני…");
  return (
    <QrShowModal
      visible={visible}
      busy
      texts={show?.texts}
      title={app.name}
      status={status}
      hint={
        kind === "parts"
          ? t("בטלפון השני: האפליקציות שלי ← סריקת קוד QR, ומכוונים את המצלמה לקוד עד שכל החלקים נסרקים.")
          : kind === "near"
            ? t("בטלפון השני: האפליקציות שלי ← סריקת קוד QR. משאירים את המסך הזה פתוח, ושני הטלפונים על אותו Wi-Fi.")
            : t("בטלפון השני: האפליקציות שלי ← סריקת קוד QR. כל האפליקציה בתוך הקוד הזה.")
      }
      other={kind === "near" || kind === "inside" ? { label: t("הטלפון השני לא מצליח? כמה קודים, אחד אחרי השני"), onPress: showParts } : null}
      onClose={onClose}
    />
  );
}

// ---------- getting ----------

/** Why it didn't come, and what to do. */
const reasonText = (e) => {
  if (e instanceof MiniAppFileError) return t(e.message);
  switch (e?.code) {
    case "closed":
      return t("הקוד כבר לא פתוח בטלפון השני. פותחים אותו שם שוב, וסורקים.");
    case "changed":
      return t("מה שהגיע הוא לא האפליקציה של הקוד הזה, ולכן היא לא נוספה. פותחים קוד חדש בטלפון השני וסורקים שוב.");
    case "cut":
      return t("החיבור נקטע באמצע. מקרבים את הטלפונים ומנסים שוב.");
    case "newer":
      return t("הקוד נעשה בגרסה חדשה יותר של {0}. צריך לעדכן את {0} כאן.", appName());
    case "bad":
      return t("הקוד לא נקרא. פותחים קוד חדש בטלפון השני וסורקים שוב.");
    case "unreachable":
      return t("הטלפונים לא רואים זה את זה. מחברים את שניהם לאותו Wi-Fi, או את אחד לנקודה החמה של השני. ברשת שחוסמת את זה, בטלפון השני בוחרים \"כמה קודים\".");
    case "old":
      return t("בגרסה הזו של {0} אי אפשר לקבל אפליקציה גדולה בקוד אחד. בטלפון השני בוחרים \"כמה קודים\", או מתקינים כאן גרסה חדשה.", appName());
    default:
      return t(String(e?.message || e));
  }
};
const problem = (code) => Object.assign(new Error(code), { code });

/** { app, installed } from what readAddLink gave, or from the text of codes scanned one after another. */
async function fetchApp(link) {
  if (link.text) return openAppText(link.text, isKnownBlockType);
  if (link.packed) return openPacked(link.packed, isKnownBlockType);
  if (!link.near) throw problem(link.newer ? "newer" : "bad");
  if (!canSendNearby()) throw problem("old");
  return openPacked(await getNearby(link.near), isKnownBlockType);
}

/** Puts it in בית: its packages first, so it can open right away. */
async function keep({ app, installed }, onAdd) {
  if (Object.keys(installed || {}).length) await saveAppPackages(app.id, installed);
  onAdd(app);
}

/** Runs one fetch at a time: { state: null | { going, share, asks } | { error }, run(link), stop() }. */
function useFetchApp(onCame) {
  const [state, setState] = useState(null);
  const turn = useRef(0);
  const came = useRef(onCame);
  came.current = onCame;
  const stop = () => {
    turn.current += 1;
    stopGetting();
    setState(null);
  };
  useEffect(() => () => stopGetting(), []);
  const run = async (link) => {
    const mine = ++turn.current;
    const now = (next) => mine === turn.current && setState(next);
    now({ link, going: true, share: 0 });
    const unsubscribe = onNearby((e) => {
      if (e.what === "permission") now({ link, going: true, share: 0, asks: true });
      if (e.what === "getting") now({ link, going: true, share: e.share });
    });
    try {
      const got = await fetchApp(link);
      if (mine !== turn.current) return;
      setState(null);
      await came.current(got);
    } catch (e) {
      now({ link, error: reasonText(e) });
    } finally {
      unsubscribe();
    }
  };
  return { state, run, stop };
}

/** The wait, or what went wrong with a way on. Drawn on black or on a card. */
function FetchPanel({ state, onRetry, onScanAgain, color }) {
  const text = [styles.text, { color }];
  if (state.error)
    return (
      <View style={styles.panel}>
        <Text style={text}>{state.error}</Text>
        {state.link.near ? <PanelButton label={t("לנסות שוב")} onPress={onRetry} /> : null}
        {onScanAgain ? <PanelButton label={t("לסרוק שוב")} onPress={onScanAgain} /> : null}
      </View>
    );
  return (
    <View style={styles.panel}>
      <ActivityIndicator color={color} size="large" />
      <Text style={text}>
        {state.asks
          ? t("ב-iPhone צריך לאשר ל{0} למצוא מכשירים ברשת המקומית, כדי שהאפליקציה תעבור מהטלפון השני. אם לא נפתחה שאלה, מאשרים בהגדרות.", appName())
          : state.share > 0
            ? t("האפליקציה מגיעה: {0}%", Math.round(state.share * 100))
            : t("מביא את האפליקציה מהטלפון השני…")}
      </Text>
      {state.asks ? <PanelButton label={t("פתיחת ההגדרות")} onPress={() => Linking.openSettings().catch(() => {})} /> : null}
    </View>
  );
}
const PanelButton = ({ label, onPress }) => (
  <TouchableOpacity style={styles.btn} onPress={onPress}>
    <Text style={styles.btnText}>{label}</Text>
  </TouchableOpacity>
);

/**
 * Scans an app's code, or several, and adds the app by itself: onAdd(app).
 * The person chose to scan here, so there is no question; the app has no
 * permissions until they allow them. A code that leads to an app in the store
 * opens its page there: storeLink(text) gives what to run, or null.
 */
export function AppScanModal({ visible, onAdd, onClose, onOpenApp, storeLink }) {
  const collector = useRef(null);
  if (!collector.current) collector.current = createAppQrCollector();
  const get = useFetchApp(async (got) => {
    await keep(got, onAdd);
    onClose();
    Alert.alert(t("{0} נוספה", got.app.name), t("היא מחכה במסך הבית של {0}.", appName()), [
      { text: t("סגירה"), style: "cancel" },
      { text: t("פתיחה"), onPress: () => onOpenApp(got.app.id) },
    ]);
  });
  useEffect(() => {
    if (visible) collector.current.reset();
    else get.stop();
  }, [visible]);

  const accept = (data) => {
    const store = storeLink?.(data);
    if (store) return { done: true, store };
    const link = readAddLink(data);
    if (!link) return collector.current.add(data);
    if (link.newer || link.bad) return { wrong: reasonText(problem(link.newer ? "newer" : "bad")) };
    return { done: true, link };
  };
  // Codes one after another end in the app file's own text (qr.js).
  const onScanned = ({ link, text, store }) => {
    if (!store) return get.run(link || { text });
    onClose();
    return store();
  };
  return (
    <QrScanModal
      visible={visible}
      accept={accept}
      onScanned={onScanned}
      onClose={onClose}
      hint={t("מכוונים את המצלמה לקוד QR של אפליקציה")}
      wrongHint={t("זה לא קוד של אפליקציה")}
      panel={get.state ? <FetchPanel state={get.state} color="#fff" onRetry={() => get.run(get.state.link)} onScanAgain={get.stop} /> : null}
    />
  );
}

/**
 * An app's code opened with the phone's camera (or a link someone sent).
 * Anything can open a link, so the app is added only after a yes.
 */
export function AppFromLink({ link, onAdd, onDone, onOpenApp }) {
  const get = useFetchApp(
    (got) =>
      new Promise((resolve) => {
        const add = (open) => async () => {
          await keep(got, onAdd);
          onDone();
          if (open) onOpenApp(got.app.id);
          resolve();
        };
        const no = () => {
          onDone();
          resolve();
        };
        Alert.alert(
          t("להוסיף את {0} ל{1}?", got.app.name, appName()),
          t("מוסיפים רק אפליקציה ממי שסומכים עליו. אין לה הרשאות עד שמאשרים אותן."),
          [
            { text: t("ביטול"), style: "cancel", onPress: no },
            { text: t("הוספה"), onPress: add(false) },
            { text: t("הוספה ופתיחה"), onPress: add(true) },
          ],
          { cancelable: true, onDismiss: no },
        );
      }),
  );
  useEffect(() => {
    if (link) get.run(link);
  }, [link]);
  if (!get.state) return null;
  return (
    <View style={[StyleSheet.absoluteFill, styles.over]}>
      <View style={styles.card}>
        <FetchPanel state={get.state} color={T.text} onRetry={() => get.run(get.state.link)} />
        <TouchableOpacity
          onPress={() => {
            get.stop();
            onDone();
          }}
          hitSlop={10}
        >
          <Text style={styles.cancel}>{get.state.error ? t("סגירה") : t("ביטול")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    panel: { alignItems: "center", gap: 18, padding: 28 },
    text: { fontSize: 16, lineHeight: 23, textAlign: "center" },
    btn: { backgroundColor: T.accent, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 28, alignItems: "center" },
    btnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
    // Above every open app and the switcher (OpenApps.js), below the lock.
    over: { zIndex: 2000, elevation: 20, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
    card: { backgroundColor: T.cardBg, borderRadius: 20, paddingBottom: 20, alignItems: "center", maxWidth: 380 },
    cancel: { fontSize: 15, fontWeight: "700", color: T.accent },
  }),
);
