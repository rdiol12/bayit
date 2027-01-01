/**
 * "עדכון בית": which version this is, the newest one with what changed in it,
 * one button to update, and the way back. Opened from בית's home screen (when
 * there is an update) and from its settings. What it does is in updates.js.
 */
import React, { useEffect, useRef, useState } from "react";
import { Alert, AppState, Linking, Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { t, appName, locale } from "../../shared/i18n";
import { darkTheme as T } from "../../shared/theme.js";
import { Button, Header, Row, styles } from "../store/parts.js";
import { problemText } from "./OwnCode.js";
import { ownEdits, ownSourcesSteps, restartBayit } from "./store.js";
import { inPieces } from "../jobs/pace.js";
import { isLive } from "../jobs/queue.js";
import { jobs, useJob } from "../jobs/jobs.js";
import { JobLine } from "../jobs/JobsScreen.js";
import {
  asideFiles, bringRelease, canGoBack, checkForUpdate, dropAside, goBack, hasUpdates, installUpdate, knownUpdate, leftVersion, notesOf, prepareBack, readyUpdate, settleUpdate,
  shareAside, signInText, updateKey,
} from "./updates.js";
import { BUILDS_PAGE } from "./updateKeys.js";
import { RELEASE } from "./version.js";

const AT_LAUNCH_MS = 4000; // after the first screen, so opening בית doesn't wait for it
const nameOf = (p) => p.split("/").pop();

/**
 * The newest update for the rest of בית: { update, notice, check }.
 *   on: may בית ask the store by itself? (the store and this check are both on)
 */
export function useUpdates({ on, address, ready }) {
  const [update, setUpdate] = useState(null);
  const check = async (options) => {
    const r = await checkForUpdate(address, options);
    setUpdate(r.update);
    return r;
  };
  useEffect(() => {
    if (!on || !ready || !hasUpdates()) return setUpdate(null);
    let gone = false;
    const quietly = () => checkForUpdate(address, { quiet: true }).then((r) => !gone && setUpdate(r.update), () => {});
    knownUpdate().then((u) => !gone && u && setUpdate(u));
    const timer = setTimeout(quietly, AT_LAUNCH_MS);
    const sub = AppState.addEventListener("change", (s) => s === "active" && quietly());
    return () => {
      gone = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [on, address, ready]);
  // No notice about a version that didn't open here, or that the person went back from.
  const notice = update && !update.failedHere && leftVersion() !== update.version ? update : null;
  return { update, notice, check };
}

/** Says once how the last update went. Calls onQuiet when there was none. */
export function tellAboutUpdate(onQuiet) {
  const r = settleUpdate();
  if (r?.kind === "wait") return void setTimeout(() => tellAboutUpdate(() => {}), 2500);
  if (r?.kind === "updated") return Alert.alert(t("{0} עודכנה לגרסה {1}", appName(), r.version));
  if (r?.kind === "failed")
    return Alert.alert(
      t("העדכון לא נפתח בטלפון הזה"),
      [t("{0} חזרה לגרסה {1}, והכול נשאר כמו שהיה.", appName(), RELEASE.version), r.error ? `${r.error.path}: ${r.error.message}`.slice(0, 300) : null].filter(Boolean).join("\n\n"),
    );
  return onQuiet?.();
}

const day = (at) => (at ? new Date(at).toLocaleDateString(locale(), { day: "numeric", month: "long" }) : null);
const megabytes = (n) => String(Math.max(0.1, Math.round(n / 104857.6) / 10));

export default function UpdateScreen({ visible, onClose, storeOn, address, update, onCheck, onOpenStore }) {
  const [state, setState] = useState(null); // { checking } | { text } while it works
  const [note, setNote] = useState(null); // { text, bad }
  const [signedOut, setSignedOut] = useState(false);
  const [, refresh] = useState(0);
  // The built-in code is opened in pieces, before anything here compares with it.
  const [opened, setOpened] = useState(false);
  const off = !storeOn || !hasUpdates();

  const check = async () => {
    setNote(null);
    setState({ checking: true });
    try {
      const r = await onCheck();
      setSignedOut(!!r.signedOut);
    } catch (e) {
      setNote({ text: String(e?.message || e), bad: true });
    }
    setState(null);
  };
  useEffect(() => {
    if (visible && update && !opened) inPieces(ownSourcesSteps()).then(() => setOpened(true));
  }, [visible, !!update, opened]);
  useEffect(() => {
    if (visible && !off) check();
    if (!visible) setNote(null);
  }, [visible, off]);

  /** Long work with its words on the screen. An error changes nothing, and is shown. */
  const work = async (text, fn) => {
    setNote(null);
    setState({ text });
    await new Promise((r) => setTimeout(r, 60));
    try {
      await fn();
    } catch (e) {
      if (e?.kind === "sign_in") setSignedOut(true);
      setNote({ text: String(e?.message || e), bad: true });
      setState(null);
    }
  };
  const confirm = (title, text, action, run) =>
    Alert.alert(title, text, [
      { text: t("ביטול"), style: "cancel", onPress: () => setState(null) },
      { text: action, onPress: () => work(t("מתקין…"), run) },
    ]);

  // Bringing the update is a job (updates.js), so this page may close meanwhile.
  const job = useJob(update ? updateKey(update.version) : null);
  const bringing = isLive(job);
  const plan = visible && update ? readyUpdate(update.version) : null;
  const install = () => {
    const now = readyUpdate(update.version);
    if (!now) return bringRelease(address, update, problemText);
    const go = async () => {
      installUpdate(update, now);
      await restartBayit();
    };
    const aside = Object.keys(now.aside);
    const kept = Object.keys(now.kept).length;
    const running = jobs.list().some(isLive);
    if (!aside.length && !running) return work(t("מתקין…"), go);
    // Something of theirs would stop, so they decide.
    return confirm(
      aside.length ? t("הגרסה החדשה שינתה קבצים ששינית") : t("להתקין את גרסה {0}?", update.version),
      [
        aside.length ? t("בקבצים האלה תיכנס הגרסה החדשה, והשינוי שלך יישמר בצד: {0}", aside.map(nameOf).join(", ")) : null,
        aside.length && kept ? t("שאר השינויים שלך נשארים ({0} קבצים).", kept) : null,
        running ? t("בית תיפתח מחדש, אז הורדות שרצות עכשיו ייעצרו. אפשר להמשיך אותן אחר כך במסך ההורדות.") : null,
      ].filter(Boolean).join("\n\n"),
      t("עדכון"),
      go,
    );
  };
  const before = useRef(null);
  useEffect(() => {
    const was = before.current;
    before.current = visible && job ? job.state : null;
    if (!visible || !isLive({ state: was })) return;
    // One press is enough for whoever waited here. Anyone else is not thrown out of what they do.
    if (job?.state === "done" && AppState.currentState === "active") install();
    if (job?.state === "failed" && job.error === signInText()) setSignedOut(true);
  }, [visible, job?.state]);

  const back = canGoBackNow(visible);
  const askBack = () =>
    Alert.alert(t("לחזור לגרסה {0}?", back.from), t("בית תיפתח מחדש. האפליקציות והמידע שלך נשארים."), [
      { text: t("ביטול"), style: "cancel" },
      {
        text: t("חזרה"),
        onPress: () =>
          work(t("חוזר לגרסה הקודמת…"), async () => {
            const plan = await prepareBack(problemText);
            const go = async () => {
              goBack(plan);
              await restartBayit();
            };
            const aside = Object.keys(plan.aside);
            return aside.length ? confirm(t("שינויים שעשית אחרי העדכון"), t("הם לא מתאימים לגרסה הקודמת, ויישמרו בצד: {0}", aside.map(nameOf).join(", ")), t("חזרה"), go) : go();
          }),
      },
    ]);

  const aside = visible ? asideFiles() : null;
  const mine = visible && update && opened ? Object.keys(ownEdits()).length : 0;
  const busy = !!state && !state.checking;
  const notes = (list) => list.map((x, i) => (
    <View key={i} style={[styles.line, { alignItems: "flex-start" }]}>
      <Text style={styles.text}>•</Text>
      <Text style={[styles.text, { flex: 1 }]}>{x}</Text>
    </View>
  ));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => !busy && onClose()}>
      <SafeAreaView style={styles.sheet} testID="bayit-update">
        <Header title={t("עדכון {0}", appName())} left={busy ? "" : t("סגירה")} onLeft={() => !busy && onClose()} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.big}>{update ? t("גרסה {0}", update.version) : t("{0}, גרסה {1}", appName(), RELEASE.version)}</Text>
          {update ? (
            <Text style={styles.small}>{[day(update.at), t("{0} MB", megabytes(update.size)), t("עכשיו: {0}", RELEASE.version)].filter(Boolean).join(" · ")}</Text>
          ) : null}

          {off ? (
            <View style={styles.notice}>
              <Text style={styles.text}>{hasUpdates() ? t("העדכונים מגיעים דרך חנות האפליקציות. היא כבויה, ולכן בית לא מתחברת אליה ולא בודקת אם יש גרסה חדשה. אפשר להדליק אותה בהגדרות.") : t("בגרסה הזו אין עדכונים דרך החנות.")}</Text>
            </View>
          ) : signedOut ? (
            <>
              <Text style={styles.text}>{t("צריך להתחבר לחנות כדי לקבל עדכונים.")}</Text>
              <Button label={t("כניסה לחנות")} onPress={onOpenStore} testID="update-sign-in" />
            </>
          ) : update ? (
            <>
              <View style={{ gap: 6 }}>
                <Text style={styles.label}>{t("מה השתנה")}</Text>
                {notes(notesOf(update))}
              </View>
              {update.failedHere ? <Text style={styles.error}>{t("הגרסה הזו כבר הותקנה כאן ולא נפתחה. אפשר לנסות שוב.")}</Text> : null}
              {update.needsBuild ? (
                <>
                  <View style={styles.notice}>
                    <Text style={styles.text}>{t("בגרסה הזו השתנו גם חלקים שרק התקנה מחדש מביאה, אז אי אפשר לעדכן מכאן. מתקינים את הגרסה החדשה מעל הקיימת, והאפליקציות והמידע נשארים.")}</Text>
                  </View>
                  <Button label={t("לעמוד ההורדה")} icon="open-outline" onPress={() => Linking.openURL(BUILDS_PAGE)} testID="update-build" />
                </>
              ) : (
                <>
                  {bringing ? (
                    <JobLine jobKey={job.key} style={[styles.card, { padding: 14 }]} />
                  ) : (
                    <>
                      {job?.state === "failed" ? <Text style={styles.error} testID="update-note">{job.error}</Text> : null}
                      <Button label={state?.text || (plan ? t("התקנה") : job?.state === "failed" ? t("לנסות שוב") : t("עדכון"))} busy={busy} onPress={install} testID="update-go" />
                    </>
                  )}
                  <Text style={styles.small}>
                    {[bringing ? t("אם המסך הזה פתוח כשההורדה מסתיימת, הגרסה החדשה מותקנת מיד. אפשר גם לסגור אותו ולהמשיך, ואז ההתקנה תחכה במסך ההורדות.") : null, t("בית תיפתח מחדש. האפליקציות והמידע שלך נשארים."), mine ? t("שינית {0} קבצים בקוד של בית. שינוי נשאר כל עוד הגרסה החדשה לא נגעה באותו קובץ.", mine) : null].filter(Boolean).join(" ")}
                  </Text>
                </>
              )}
            </>
          ) : state?.checking ? (
            <Text style={styles.text}>{t("בודק אם יש גרסה חדשה…")}</Text>
          ) : note ? null : (
            <View style={styles.line}>
              <Ionicons name="checkmark-circle" size={20} color={T.accent} />
              <Text style={[styles.text, { flex: 1 }]} testID="update-none">{t("זו הגרסה הכי חדשה.")}</Text>
            </View>
          )}

          {note ? <Text style={note.bad ? styles.error : styles.text} testID="update-note">{note.text}</Text> : null}
          {!off && !signedOut && !update && !state ? <Button quiet label={t("בדיקה עכשיו")} icon="refresh" onPress={check} testID="update-check" /> : null}

          {!update && RELEASE.notes ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>{t("מה השתנה בגרסה הזו")}</Text>
              {notes(notesOf(RELEASE))}
            </View>
          ) : null}

          {(back || aside) && !busy ? (
            <View style={styles.card}>
              {back ? <Row icon="arrow-undo-outline" label={t("חזרה לגרסה {0}", back.from)} onPress={askBack} last={!aside} testID="update-back" /> : null}
              {aside ? <Row icon="document-text-outline" label={t("השינויים שלי שנשמרו בצד")} sub={Object.keys(aside.files).map(nameOf).join(", ")} onPress={() => shareAside().catch((e) => setNote({ text: String(e?.message || e), bad: true }))} testID="update-aside" /> : null}
              {aside ? (
                <Row
                  icon="trash-outline"
                  color={T.red}
                  label={t("מחיקת מה שנשמר בצד")}
                  onPress={() =>
                    Alert.alert(t("למחוק את השינויים שנשמרו בצד?"), t("אי אפשר לבטל את זה."), [
                      { text: t("ביטול"), style: "cancel" },
                      { text: t("מחיקה"), style: "destructive", onPress: () => { dropAside(); refresh((n) => n + 1); } },
                    ])
                  }
                  last
                />
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const canGoBackNow = (visible) => (visible && hasUpdates() ? canGoBack() : null);
