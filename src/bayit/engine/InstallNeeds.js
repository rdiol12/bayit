/**
 * What an app shows when something it needs isn't on the phone: a screen
 * before it starts (an app that came from someone, without its packages), and
 * a button under an error about a missing package. Nothing is downloaded
 * before the tap, and each says what comes from where.
 */
import React, { useState } from "react";
import { View, TouchableOpacity, ScrollView } from "react-native";
import Text from "../../shared/i18n/Text";
import { darkTheme as T, flip } from "../../shared/theme.js";
import { t } from "../../shared/i18n";
import { isLive, needsUser } from "../jobs/queue.js";
import { useJob, useJobEnd } from "../jobs/jobs.js";
import { appKey, installPackages, said } from "../jobs/appJobs.js";
import { JobLine } from "../jobs/JobsScreen.js";

const from = { npm: "npm", py: "PyPI", lang: "" };
const sizeText = (mb) => (mb ? ` · ${mb < 1 ? t("{0} KB", Math.max(1, Math.round(mb * 1024))) : t("{0} MB", mb.toFixed(1))}` : "");

/**
 * The install as a download (jobs/): it goes on when this is closed, and is
 * found again when it opens in the middle.
 */
function useInstall(app, args, onDone) {
  const job = useJob(appKey(app.id));
  const [problem, setProblem] = useState(null);
  useJobEnd(appKey(app.id), ({ value: r }) => {
    if (!r) return; // stopped, or failed: the line under the button says why
    if (r.needsBuild) setProblem(said(r));
    // What did install is kept, also when something else didn't.
    if (r.patch) onDone(r.patch, r.failed?.length ? r.failed.join("\n") : null);
  });
  const start = () => {
    setProblem(null);
    installPackages(app, args);
  };
  return { live: isLive(job), failed: needsUser(job), problem, start };
}

const Button = ({ label, onPress }) => (
  <TouchableOpacity onPress={onPress} accessibilityRole="button" testID="install-go" style={{ backgroundColor: T.accent, borderRadius: T.radiusMd, paddingVertical: 12, paddingHorizontal: 26, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center" }}>
    <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>{label}</Text>
  </TouchableOpacity>
);

export function InstallScreen({ app, lang, needs, onDone, onSkip, before }) {
  const { live, failed, problem, start } = useInstall(app, { op: "needed", lang }, onDone);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: T.bg }} contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 14 }}>
      <Text style={{ color: T.text, fontSize: 20, fontWeight: "800", textAlign: "center" }}>{t("עוד הורדה אחת לפני שמתחילים")}</Text>
      <Text style={{ color: T.textSecondary, fontSize: 14, lineHeight: 20, textAlign: "center" }}>{t("{0} משתמשת בחבילות שעוד לא בטלפון הזה. מורידים אותן פעם אחת, ואחר כך היא עובדת גם בלי אינטרנט.", app.name || "")}</Text>
      <View style={{ alignSelf: "stretch", backgroundColor: T.cardBg, borderRadius: T.radiusMd, padding: 14, gap: 6 }}>
        {needs.slice(0, 30).map((n) => (
          <Text key={`${n.kind}:${n.name || n.id}`} style={flip({ color: T.text, fontSize: 14, textAlign: "right" })}>
            {[n.label, from[n.kind]].filter(Boolean).join(" · ") + sizeText(n.mb)}
          </Text>
        ))}
      </View>
      {problem || before ? <Text style={{ color: T.red, fontSize: 13, textAlign: "center" }} selectable>{problem || before}</Text> : null}
      {live || failed ? <JobLine jobKey={appKey(app.id)} style={{ alignSelf: "stretch" }} /> : <Button label={t("הורדה והתקנה")} onPress={start} />}
      {live ? <Text style={{ color: T.textSecondary, fontSize: 13, textAlign: "center" }}>{t("אפשר לצאת מכאן, וזה ימשיך.")}</Text> : null}
      {onSkip && !live ? (
        <TouchableOpacity onPress={onSkip} hitSlop={8}>
          <Text style={{ color: T.accent, fontSize: 15 }}>{t("לפתוח בלי")}</Text>
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

export function InstallOffer({ app, offer, onDone }) {
  const { live, failed, problem, start } = useInstall(app, { op: "offer", offer }, onDone);
  return (
    <View style={{ marginTop: 10, gap: 8 }}>
      {live || failed ? <JobLine jobKey={appKey(app.id)} /> : <Button label={t("התקנת {0}", offer.label) + (from[offer.kind] ? ` (${from[offer.kind]})` : "") + sizeText(offer.mb)} onPress={start} />}
      {problem ? <Text style={flip({ color: T.red, fontSize: 13, textAlign: "right" })} selectable>{problem}</Text> : null}
    </View>
  );
}
