/**
 * What the line of downloads looks like (queue.js): the page with all of it,
 * the strip that leads there while something runs, the button for a header,
 * and one job's progress, for the place where it was started.
 * A percent is shown only when it is known how much there is.
 */
import React, { useEffect } from "react";
import { ActivityIndicator, Modal, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { t, appName } from "../../shared/i18n";
import { darkTheme as T, themedStyles } from "../../shared/theme.js";
import { isLive, needsUser, shareOf } from "./queue.js";
import { appsHost, jobs, useJob, useJobs } from "./jobs.js";

const size = (n) => (n < 1000 * 1024 ? t("{0} KB", Math.max(1, Math.round(n / 1024))) : t("{0} MB", (n / 1048576).toFixed(1)));
const DONE = { add: "נוספה לבית", update: "עודכנה", packages: "החבילות הותקנו", bayit: "הקוד מוכן" };

/** What a job says about itself: { text, numbers, share }. */
export function jobWords(job) {
  if (job.state === "waiting") return { text: t("מחכה בתור") };
  if (job.state === "paused") return { text: t("מחכה ש{0} תהיה על המסך", appName()) };
  if (job.state === "failed") return { text: job.error };
  if (job.state === "stopped") return { text: t("נעצרה באמצע, כי {0} נסגרה. שום דבר לא השתנה.", appName()) };
  if (job.state === "done") return { text: [job.what === "packages" && job.note ? null : t(DONE[job.what] || "הסתיים"), job.note].filter(Boolean).join(". ") };
  const share = shareOf(job);
  const [text, ...args] = job.stage || ["מתחיל"];
  const part = job.unit === "bytes" ? job : job.file;
  const numbers = [
    job.unit === "count" && job.total > 1 ? t("{0} מתוך {1}", Math.min(job.done + 1, job.total), job.total) : null,
    job.unit === "share" ? `${Math.round(share * 100)}%` : null,
    part?.done ? (part.total ? t("{0} מתוך {1}", size(part.done), size(part.total)) : size(part.done)) : null,
  ];
  return { text: t(text, ...args), numbers: numbers.filter(Boolean).join(" · "), share };
}

export function Bar({ share, color = T.accent, track = T.border }) {
  if (share === null || share === undefined) return null;
  return (
    <View style={[styles.track, { backgroundColor: track }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}>
      <View style={{ width: `${Math.max(2, share * 100)}%`, height: "100%", borderRadius: 2, backgroundColor: color }} />
    </View>
  );
}

const Link = ({ label, onPress, color = T.accent, testID }) => (
  <TouchableOpacity onPress={onPress} hitSlop={10} accessibilityRole="button" testID={testID}>
    <Text style={[styles.link, { color }]}>{label}</Text>
  </TouchableOpacity>
);
const Icon = ({ job, box = 44 }) => (
  <View style={{ width: box, height: box, borderRadius: box * 0.24, backgroundColor: job.color || T.accent, alignItems: "center", justifyContent: "center" }}>
    {job.emoji || !job.icon ? <Text style={{ fontSize: box * 0.5 }}>{job.emoji || "📱"}</Text> : <Ionicons name={job.icon} size={box * 0.5} color="#fff" />}
  </View>
);

/** What can be done with it. leave(fn): closes the screen it is on, then runs fn. */
function Actions({ job, leave }) {
  if (isLive(job)) return job.final ? null : <Link label={t("ביטול")} color={T.textSecondary} onPress={() => jobs.cancel(job.id)} testID={`job-cancel-${job.key}`} />;
  if (jobs.canRetry(job)) return <Link label={t("לנסות שוב")} onPress={() => jobs.retry(job.id)} testID={`job-retry-${job.key}`} />;
  const open = job.open || (job.appId && { label: t("פתיחה"), run: () => appsHost()?.open(job.appId) });
  return job.state === "done" && open && leave ? <Link label={open.label} onPress={() => leave(open.run)} testID={`job-open-${job.key}`} /> : null;
}

/** One job where it was started: its stage, how much came, and cancel or try again. Nothing when there is none. */
export function JobLine({ jobKey, style, leave }) {
  const job = useJob(jobKey);
  if (!job) return null;
  const { text, numbers, share } = jobWords(job);
  return (
    <View style={[{ gap: 7 }, style]} testID={`job-line-${jobKey}`}>
      <View style={styles.line}>
        {isLive(job) && share == null ? <ActivityIndicator size="small" color={T.accent} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={[styles.small, (needsUser(job) || job.warn) && { color: T.red }]} selectable={needsUser(job) || !!job.warn}>{text}</Text>
          {numbers ? <Text style={styles.small}>{numbers}</Text> : null}
        </View>
        <Actions job={job} leave={leave} />
      </View>
      {isLive(job) ? <Bar share={share} /> : null}
    </View>
  );
}

function JobRow({ job, leave, last }) {
  const { text, numbers, share } = jobWords(job);
  return (
    <View style={[styles.row, !last && styles.rowBorder]} testID={`job-${job.key}`}>
      <Icon job={job} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.name} numberOfLines={1}>{job.title}</Text>
        <Text style={[styles.small, (needsUser(job) || job.warn) && { color: T.red }]} selectable={needsUser(job) || !!job.warn}>{text}</Text>
        {isLive(job) ? <Bar share={share} /> : null}
        {numbers ? <Text style={styles.small}>{numbers}</Text> : null}
      </View>
      <Actions job={job} leave={leave} />
      {isLive(job) ? (
        job.state === "running" && share == null ? <ActivityIndicator size="small" color={T.accent} /> : null
      ) : (
        <TouchableOpacity onPress={() => jobs.clear(job.id)} hitSlop={10} accessibilityLabel={t("הסרה מהרשימה")} testID={`job-clear-${job.key}`}>
          <Ionicons name="close" size={18} color={T.textSecondary} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const Group = ({ title, list, leave, children }) =>
  list.length ? (
    <>
      <View style={[styles.line, { justifyContent: "space-between", marginTop: 6 }]}>
        <Text style={styles.group}>{title}</Text>
        {children}
      </View>
      <View style={styles.card}>
        {list.map((job, i) => <JobRow key={job.id} job={job} leave={leave} last={i === list.length - 1} />)}
      </View>
    </>
  ) : null;

/** The whole list, for a page of its own or inside another screen. */
export function JobsList({ leave }) {
  const list = useJobs();
  // On the screen, so none of it is news any more.
  useEffect(() => jobs.seen(), [list]);
  // The one that began first is on top, as they run.
  const now = list.filter(isLive).reverse();
  const stuck = list.filter(needsUser);
  const done = list.filter((j) => j.state === "done");
  return (
    <ScrollView contentContainerStyle={styles.body} testID="jobs">
      {list.length ? null : (
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 48 }}>
          <Ionicons name="arrow-down-circle-outline" size={44} color={T.textSecondary} />
          <Text style={[styles.text, { textAlign: "center" }]}>{t("אין הורדות או עדכונים. כשמשהו ירד או יתעדכן, הוא יופיע כאן.")}</Text>
        </View>
      )}
      <Group title={t("עכשיו")} list={now} leave={leave} />
      <Group title={t("לא הסתיימו")} list={stuck} leave={leave} />
      <Group title={t("הסתיימו")} list={done} leave={leave}>
        <Link label={t("ניקוי הרשימה")} onPress={() => done.forEach((j) => jobs.clear(j.id))} testID="jobs-clear" />
      </Group>
      {now.length ? (
        <Text style={styles.small}>
          {Platform.OS === "ios"
            ? t("אפשר לסגור את המסך הזה ולהמשיך להשתמש ב{0}. כשיוצאים ממנה, ה-iPhone עוצר את ההורדות אחרי כמה שניות, והן ממשיכות לבד כשחוזרים.", appName())
            : t("אפשר לסגור את המסך הזה ולהמשיך להשתמש ב{0}. אם הטלפון עוצר את ההורדות כשיוצאים ממנה, הן ממשיכות לבד כשחוזרים.", appName())}
        </Text>
      ) : null}
    </ScrollView>
  );
}

export default function JobsScreen({ visible, onClose }) {
  // One screen at a time: this one closes before what it leads to opens.
  const leave = (run) => {
    onClose();
    setTimeout(run, 450);
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: T.bg }}>
        <View style={styles.header}>
          <View style={{ width: 70 }}>
            <Link label={t("סגירה")} onPress={onClose} testID="jobs-close" />
          </View>
          <Text style={styles.title} numberOfLines={1}>{t("הורדות ועדכונים")}</Text>
          <View style={{ width: 70 }} />
        </View>
        {visible ? <JobsList leave={leave} /> : null}
      </SafeAreaView>
    </Modal>
  );
}

/** For a header: shown while there is something in the list. A number for what runs, a red dot for what needs a look. */
export function JobsButton({ onPress, style, plain }) {
  const list = useJobs();
  if (!list.length) return null;
  const live = list.filter(isLive).length;
  const stuck = list.some((j) => needsUser(j) && !j.seen);
  return (
    <TouchableOpacity onPress={onPress} hitSlop={10} style={style} accessibilityRole="button" accessibilityLabel={t("הורדות ועדכונים")} testID="jobs-button">
      <Ionicons name="arrow-down-circle-outline" size={22} color={plain ? T.accent : T.text} />
      {live || stuck ? (
        <View style={[styles.badge, { backgroundColor: stuck ? T.red : T.accent }]}>
          <Text style={styles.badgeText}>{stuck ? "!" : String(live)}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

/** What runs now, in one line that opens the page. Nothing when nothing runs. */
export function JobsStrip({ onPress, style }) {
  const now = useJobs().filter(isLive);
  const job = now.filter((j) => j.state === "running").pop() || now[now.length - 1];
  if (!job) return null;
  const { text, share } = jobWords(job);
  return (
    <TouchableOpacity style={[styles.strip, style]} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" testID="jobs-strip">
      <Icon job={job} box={34} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.name, { fontSize: 14 }]} numberOfLines={1}>{now.length > 1 ? t("{0} ועוד {1}", job.title, now.length - 1) : job.title}</Text>
        {share == null ? <Text style={styles.small} numberOfLines={1}>{text}</Text> : <Bar share={share} />}
      </View>
      {share == null ? <ActivityIndicator size="small" color={T.accent} /> : <Ionicons name="chevron-back" size={16} color={T.textSecondary} />}
    </TouchableOpacity>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    // Hebrew is the base layout (right to left); themedStyles mirrors it for English.
    header: { flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 },
    title: { flex: 1, color: T.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
    body: { padding: 16, paddingBottom: 48, gap: 12 },
    text: { color: T.text, fontSize: 15, lineHeight: 22, textAlign: "right" },
    small: { color: T.textSecondary, fontSize: 13, lineHeight: 18, textAlign: "right" },
    group: { color: T.textSecondary, fontSize: 13, fontWeight: "600", textAlign: "right" },
    link: { color: T.accent, fontSize: 15, fontWeight: "600", textAlign: "right" },
    line: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
    card: { backgroundColor: T.cardBg, borderRadius: 14, overflow: "hidden" },
    row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    name: { color: T.text, fontSize: 16, fontWeight: "700", textAlign: "right" },
    track: { height: 4, borderRadius: 2, overflow: "hidden", flexDirection: "row-reverse", marginVertical: 3 },
    strip: { flexDirection: "row-reverse", alignItems: "center", gap: 12, backgroundColor: T.cardBg, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, ...T.shadows.sm },
    badge: { position: "absolute", top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
    badgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  }),
);
