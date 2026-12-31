/**
 * What an app shows when something it needs isn't on the phone: a screen
 * before it starts (an app that came from someone, without its packages), and
 * a button under an error about a missing package. Nothing is downloaded
 * before the tap, and each says what comes from where.
 */
import React, { useState } from "react";
import { View, TouchableOpacity, ActivityIndicator, ScrollView } from "react-native";
import Text from "../../shared/i18n/Text";
import { darkTheme as T, flip } from "../../shared/theme.js";
import { t } from "../../shared/i18n";
import { installNeeded, installOffer } from "./appInstall.js";

const from = { npm: "npm", py: "PyPI", lang: "" };
const sizeText = (mb) => (mb ? ` · ${mb < 1 ? t("{0} KB", Math.max(1, Math.round(mb * 1024))) : t("{0} MB", mb.toFixed(1))}` : "");

/** One download at a time, with what it is doing and what went wrong. */
function useInstall(run, onDone) {
  const [busy, setBusy] = useState(null);
  const [problem, setProblem] = useState(null);
  const start = async () => {
    if (busy) return;
    setBusy(t("מתחבר…"));
    setProblem(null);
    try {
      const r = await run((step) => setBusy(t("מוריד {0}", step)));
      // What did install is kept, also when something else didn't.
      if (r?.failed?.length) return onDone(r.patch, r.failed.join("\n"));
      if (r?.needsBuild) setProblem(t("ל-{0} יש קוד Swift/Kotlin, אז היא נוספה לרשימה של הבנייה הבאה.", r.needsBuild));
      if (r?.patch) onDone(r.patch);
    } catch (e) {
      setProblem(String(e?.message || e));
    } finally {
      setBusy(null);
    }
  };
  return { busy, problem, start };
}

const Button = ({ busy, label, onPress }) => (
  <TouchableOpacity onPress={onPress} disabled={!!busy} accessibilityRole="button" style={{ backgroundColor: T.accent, opacity: busy ? 0.7 : 1, borderRadius: T.radiusMd, paddingVertical: 12, paddingHorizontal: 26, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center" }}>
    {busy ? <ActivityIndicator color="#fff" /> : null}
    <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>{busy || label}</Text>
  </TouchableOpacity>
);

export function InstallScreen({ app, lang, needs, onDone, onSkip, before }) {
  const { busy, problem, start } = useInstall((onStep) => installNeeded(app, { lang, onStep }), onDone);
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
      <Button busy={busy} label={t("הורדה והתקנה")} onPress={start} />
      {onSkip && !busy ? (
        <TouchableOpacity onPress={onSkip} hitSlop={8}>
          <Text style={{ color: T.accent, fontSize: 15 }}>{t("לפתוח בלי")}</Text>
        </TouchableOpacity>
      ) : null}
    </ScrollView>
  );
}

export function InstallOffer({ app, offer, onDone }) {
  const { busy, problem, start } = useInstall((onStep) => installOffer(app, offer, { onStep }), onDone);
  return (
    <View style={{ marginTop: 10, gap: 8 }}>
      <Button busy={busy} label={t("התקנת {0}", offer.label) + (from[offer.kind] ? ` (${from[offer.kind]})` : "") + sizeText(offer.mb)} onPress={start} />
      {problem ? <Text style={flip({ color: T.red, fontSize: 13, textAlign: "right" })} selectable>{problem}</Text> : null}
    </View>
  );
}
