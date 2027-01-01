/**
 * בית's own settings (the gear on בית's home screen). Things that belong to
 * בית itself, not to one app: colors, language, which app opens at launch,
 * and the apps' icons on the phone's home screen. The salary app's
 * settings (jobs, rates, deductions...) stay inside the salary app; a row
 * here leads to them.
 */
import React, { useState } from "react";
import { Modal, View, ScrollView, TouchableOpacity, StyleSheet, Image, Alert, Platform, Switch } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "../shared/i18n/Text";
import Ionicons from "../shared/i18n/Ionicons";
import { darkTheme as T, themedStyles } from "../shared/theme.js";
import { t, isRTL, appName } from "../shared/i18n";
import { SALARY_ICON_URI } from "../apps/salary/salaryIcon.js";
import { SALARY_APP_ID } from "./Launcher.js";
import { storeSettings } from "./store/link.js";
import { nativeSelfTest, probeWidgets, widgetDiagnostics } from "../shared/widgetBridge.js";

/**
 * Checks this build's phone parts (widgets, Siri, share menu, Live
 * Activities…) and shows the result. On iPhone it first asks every widget
 * for new content and watches for 8 seconds which steps the widget part
 * reports, so a widget that never starts or gets stuck shows where.
 */
async function runSelfTest(setBusy) {
  setBusy(true);
  const live = await probeWidgets(8);
  const facts = await widgetDiagnostics();
  setBusy(false);
  const rows = nativeSelfTest();
  if (!rows) {
    Alert.alert(t("בדיקת הטלפון"), t("הבדיקה צריכה גרסה חדשה של {0}.", appName()));
    return;
  }
  // `always` rows (what the widgets last did) show their note even when fine.
  const lines = rows.map((r) => `${r.ok ? "✓" : "✗"} ${r.name}${r.note && (!r.ok || r.always) ? ` (${r.note})` : ""}`);
  if (live !== null) {
    lines.unshift(live ? `✓ Widget live (8s):\n${live}` : "✗ Widget live (8s): the widget part did not start", "");
  }
  if (facts) {
    lines.unshift(facts, "");
  }
  Alert.alert(t("בדיקת הטלפון"), lines.join("\n"));
}

const THEMES = [
  { key: "system", label: "לפי הטלפון", icon: "phone-portrait-outline" },
  { key: "light", label: "בהיר", icon: "sunny-outline" },
  { key: "dark", label: "כהה", icon: "moon-outline" },
];

// Each language's name is written in that language.
const LANGS = [
  { key: "he", label: "עברית" },
  { key: "en", label: "English" },
];

function AppIcon({ app }) {
  if (app.id === SALARY_APP_ID) return <Image source={{ uri: SALARY_ICON_URI }} style={styles.appIcon} />;
  return (
    <View style={[styles.appIcon, { backgroundColor: app.color || T.accent, alignItems: "center", justifyContent: "center" }]}>
      <Text style={{ fontSize: 18 }}>{app.emoji || "📱"}</Text>
    </View>
  );
}

function Options({ items, selected, onSelect, icon }) {
  return (
    <View style={styles.optionRow}>
      {items.map((it) => {
        const on = it.key === selected;
        return (
          <TouchableOpacity
            key={it.key}
            style={[styles.option, on && styles.optionOn]}
            onPress={() => onSelect(it.key)}
            activeOpacity={0.7}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Ionicons name={it.icon || icon} size={20} color={on ? T.accent : T.textSecondary} />
            <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{t(it.label)}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function BayitSettings({
  visible,
  onClose,
  fullConfig,
  apps = [],
  onChange, // (key, value) for themeMode, language, startApp (null = בית's home screen)
  onAddToHome, // (appId)
  isOnHome, // (appId) => true when its icon was added
  onOpenSalarySettings,
  onManageApps,
  onOpenIpa,
  onOwnCode, // only on builds that can change their own code
  onUpdate, // only when this בית gets updates (own/updates.js)
  version,
  newVersion, // waits to be installed, or null
  onOpenStore,
}) {
  const insets = useSafeAreaInsets();
  const [testing, setTesting] = useState(false);
  const themeMode = fullConfig.themeMode || "system";
  const language = fullConfig.language === "en" ? "en" : "he";
  const startApp = fullConfig.startApp || null;
  const { on: storeOn, updates } = storeSettings(fullConfig);
  const all = [{ id: SALARY_APP_ID, name: t("שכר") }, ...apps.map((a) => ({ ...a, name: a.name || t("אפליקציה") }))];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingBottom: insets.bottom }]} testID="bayit-settings">
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10} style={{ width: 50 }}>
            <Text style={styles.done}>{t("סגירה")}</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{t("הגדרות {0}", appName())}</Text>
          <View style={{ width: 50 }} />
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.group}>{t("ערכת צבעים")}</Text>
          <Options items={THEMES} selected={themeMode} onSelect={(k) => onChange("themeMode", k)} />

          <Text style={styles.group}>{isRTL() ? "שפה · Language" : "Language · שפה"}</Text>
          <Options items={LANGS} selected={language} icon="language-outline" onSelect={(k) => onChange("language", k)} />

          <Text style={styles.group}>{t("מה נפתח כש{0} נפתח", appName())}</Text>
          <View style={styles.card}>
            {[{ id: null, name: t("המסך הראשי של {0}", appName()) }, ...all].map((a, i, arr) => {
              const on = startApp === a.id;
              return (
                <TouchableOpacity
                  key={a.id || "home"}
                  style={[styles.row, i < arr.length - 1 && styles.rowBorder]}
                  onPress={() => onChange("startApp", a.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? T.accent : T.textSecondary} />
                  <Text style={styles.rowLabel} numberOfLines={1}>{a.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.group}>{t("אייקונים במסך הבית של הטלפון")}</Text>
          <View style={styles.card}>
            {all.map((a, i) => (
              <View key={a.id} style={[styles.row, i < all.length - 1 && styles.rowBorder]}>
                <AppIcon app={a} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel} numberOfLines={1}>{a.name}</Text>
                  {isOnHome?.(a.id) ? <Text style={styles.sub}>{t("נוסף למסך הבית")}</Text> : null}
                </View>
                <TouchableOpacity style={styles.addBtn} onPress={() => onAddToHome(a.id)} accessibilityLabel={t("הוספה למסך הבית")}>
                  <Ionicons name="add-circle-outline" size={18} color={T.accent} />
                  <Text style={styles.addText}>{t("הוספה")}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          <Text style={styles.hint}>{t("גם לחיצה ארוכה על אפליקציה במסך של {0} מוסיפה אותה.", appName())}</Text>

          <Text style={styles.group}>{t("האפליקציות")}</Text>
          <View style={styles.card}>
            <TouchableOpacity style={[styles.row, styles.rowBorder]} onPress={onOpenSalarySettings}>
              <Image source={{ uri: SALARY_ICON_URI }} style={styles.appIcon} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowLabel}>{t("הגדרות השכר")}</Text>
                <Text style={styles.sub}>{t("עבודות, תעריפים, ניכויים ותזכורות")}</Text>
              </View>
              <Ionicons name="chevron-back" size={16} color={T.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.row, Platform.OS === "ios" && onOpenIpa && styles.rowBorder]} onPress={onManageApps}>
              <Ionicons name="apps-outline" size={22} color={T.accent} />
              <Text style={[styles.rowLabel, { flex: 1 }]}>{t("האפליקציות שלי")}</Text>
              <Ionicons name="chevron-back" size={16} color={T.textSecondary} />
            </TouchableOpacity>
            {Platform.OS === "ios" && onOpenIpa ? (
              <TouchableOpacity style={styles.row} onPress={onOpenIpa}>
                <Ionicons name="logo-apple" size={22} color={T.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{t("אפליקציות iPhone")}</Text>
                  <Text style={styles.sub}>{t("הרצה ועריכה של קובצי .ipa")}</Text>
                </View>
                <Ionicons name="chevron-back" size={16} color={T.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* The store is the one part of בית that needs the internet, so it shows only when it is turned on. */}
          <Text style={styles.group}>{t("חנות האפליקציות")}</Text>
          <View style={styles.card}>
            <View style={[styles.row, storeOn && styles.rowBorder]}>
              <Ionicons name="storefront-outline" size={22} color={T.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowLabel}>{t("הצגת החנות")}</Text>
                <Text style={styles.sub}>{!storeOn ? t("כבויה: בית לא מתחברת לחנות.") : onUpdate && updates ? t("בית מתחברת לחנות כשהיא פתוחה, ופעם ביום כדי לבדוק אם יש גרסה חדשה של בית.") : t("בית מתחברת לחנות רק כשהיא פתוחה.")}</Text>
              </View>
              <Switch value={storeOn} onValueChange={(on) => onChange("store", { ...(fullConfig.store || {}), on })} trackColor={{ true: T.accent }} testID="bayit-store-switch" />
            </View>
            {storeOn && onUpdate ? (
              <View style={[styles.row, styles.rowBorder]}>
                <Ionicons name="refresh-outline" size={22} color={T.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{t("בדיקת עדכונים לבית")}</Text>
                  <Text style={styles.sub}>{updates ? t("פעם ביום, עם החשבון שלך בחנות.") : t("כבויה: אפשר לבדוק בעמוד העדכון.")}</Text>
                </View>
                <Switch value={updates} onValueChange={(on) => onChange("store", { ...(fullConfig.store || {}), updates: on })} trackColor={{ true: T.accent }} testID="bayit-updates-switch" />
              </View>
            ) : null}
            {storeOn ? (
              <TouchableOpacity style={styles.row} onPress={onOpenStore}>
                <Text style={[styles.rowLabel, { flex: 1 }]}>{t("פתיחת החנות")}</Text>
                <Ionicons name="chevron-back" size={16} color={T.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={[styles.card, { marginTop: 16 }]}>
            {onUpdate ? (
              <TouchableOpacity style={[styles.row, styles.rowBorder]} onPress={onUpdate} testID="bayit-update-row">
                <Ionicons name="arrow-down-circle-outline" size={22} color={T.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{t("עדכון {0}", appName())}</Text>
                  <Text style={[styles.sub, newVersion ? { color: T.accent } : null]}>{newVersion ? t("גרסה {0} מחכה", newVersion) : t("גרסה {0}", version)}</Text>
                </View>
                <Ionicons name="chevron-back" size={16} color={T.textSecondary} />
              </TouchableOpacity>
            ) : null}
            {onOwnCode ? (
              <TouchableOpacity style={[styles.row, styles.rowBorder]} onPress={onOwnCode} testID="bayit-own-code">
                <Ionicons name="code-slash-outline" size={22} color={T.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowLabel}>{t("הקוד של בית")}</Text>
                  <Text style={styles.sub}>{t("שיתוף, עדכון מקובץ ושינוי כל מסך")}</Text>
                </View>
                <Ionicons name="chevron-back" size={16} color={T.textSecondary} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.row} onPress={() => !testing && runSelfTest(setTesting)} testID="bayit-self-test">
              <Ionicons name="pulse-outline" size={22} color={T.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.rowLabel}>{t("בדיקת הטלפון")}</Text>
                <Text style={styles.sub}>
                  {testing ? t("בודק את הווידג׳טים…") : t("ווידג׳טים, Siri, תפריט השיתוף, פעילות חיה וגישה ישירה לטלפון")}
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    sheet: { flex: 1, backgroundColor: T.bg },
    // Hebrew is the base layout (right to left); themedStyles mirrors it for English.
    header: {
      flexDirection: "row-reverse",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: T.border,
    },
    title: { color: T.text, fontSize: 17, fontWeight: "700" },
    done: { color: T.accent, fontSize: 16, fontWeight: "600" },
    body: { padding: 16, paddingBottom: 40 },
    group: { color: T.textSecondary, fontSize: 13, fontWeight: "600", marginTop: 18, marginBottom: 8, textAlign: "right" },
    hint: { color: T.textSecondary, fontSize: 12, marginTop: 6, textAlign: "right" },
    optionRow: { flexDirection: "row-reverse", gap: 8 },
    option: {
      flex: 1,
      alignItems: "center",
      gap: 4,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: T.cardBg,
      borderWidth: 1.5,
      borderColor: "transparent",
    },
    optionOn: { borderColor: T.accent },
    optionLabel: { color: T.textSecondary, fontSize: 13 },
    optionLabelOn: { color: T.accent, fontWeight: "700" },
    card: { backgroundColor: T.cardBg, borderRadius: 14, overflow: "hidden" },
    row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    rowLabel: { color: T.text, fontSize: 15, textAlign: "right" },
    sub: { color: T.textSecondary, fontSize: 12, marginTop: 1, textAlign: "right" },
    appIcon: { width: 32, height: 32, borderRadius: 8 },
    addBtn: { flexDirection: "row-reverse", alignItems: "center", gap: 4, paddingVertical: 4, paddingHorizontal: 6 },
    addText: { color: T.accent, fontSize: 14, fontWeight: "600" },
  }),
);
