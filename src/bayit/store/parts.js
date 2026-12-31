/** The small pieces of the store's screens. */
import React from "react";
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import Text from "../../shared/i18n/Text";
import Ionicons from "../../shared/i18n/Ionicons";
import { t } from "../../shared/i18n";
import { MONO } from "../../shared/monoFont.js";
import { darkTheme as T, themedStyles } from "../../shared/theme.js";

export const Tile = ({ app, size = 52 }) => (
  <View style={{ width: size, height: size, borderRadius: size * 0.24, backgroundColor: app.color || T.accent, alignItems: "center", justifyContent: "center" }}>
    <Text style={{ fontSize: size * 0.52 }}>{app.emoji || "📱"}</Text>
  </View>
);

/** How many added it and how many liked it. */
export const Counts = ({ app }) => (
  <View style={styles.counts} accessibilityLabel={t("{0} הורדות, {1} לייקים", app.adds || 0, app.likes || 0)}>
    <Ionicons name="arrow-down-circle-outline" size={14} color={T.textSecondary} />
    <Text style={styles.small}>{String(app.adds || 0)}</Text>
    <Ionicons name="heart-outline" size={14} color={T.textSecondary} style={{ marginHorizontal: 2 }} />
    <Text style={styles.small}>{String(app.likes || 0)}</Text>
  </View>
);

export const Button = ({ label, icon, onPress, busy, quiet, danger, style, testID }) => {
  const color = quiet ? (danger ? T.red : T.accent) : "#fff";
  return (
    <TouchableOpacity
      style={[styles.button, quiet && styles.buttonQuiet, danger && !quiet && { backgroundColor: T.red }, busy && { opacity: 0.6 }, style]}
      onPress={onPress}
      disabled={!!busy || !onPress}
      accessibilityRole="button"
      testID={testID}
    >
      {busy ? <ActivityIndicator color={color} /> : icon ? <Ionicons name={icon} size={19} color={color} /> : null}
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
};

export const Row = ({ icon, label, sub, onPress, color, last, testID, ltr }) => (
  <TouchableOpacity style={[styles.row, !last && styles.rowBorder]} onPress={onPress} disabled={!onPress} testID={testID}>
    {icon ? <Ionicons name={icon} size={21} color={color || T.accent} /> : null}
    <View style={{ flex: 1 }}>
      <Text style={[ltr ? styles.file : styles.rowLabel, color ? { color } : null]} numberOfLines={2}>{label}</Text>
      {sub ? <Text style={styles.small}>{sub}</Text> : null}
    </View>
    {onPress ? <Ionicons name="chevron-back" size={16} color={T.textSecondary} /> : null}
  </TouchableOpacity>
);

export const Field = ({ label, hint, ltr, ...input }) => (
  <View style={{ gap: 6 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput style={[styles.input, ltr && styles.ltr, input.multiline && { minHeight: 96, textAlignVertical: "top" }]} placeholderTextColor={T.textPlaceholder} accessibilityLabel={label} {...input} />
    {hint ? <Text style={styles.small}>{hint}</Text> : null}
  </View>
);

export const Header = ({ title, left, onLeft, icon, onIcon, iconLabel }) => (
  <View style={styles.header}>
    <TouchableOpacity onPress={onLeft} hitSlop={10} style={{ width: 70 }} testID="store-back">
      <Text style={styles.link}>{left}</Text>
    </TouchableOpacity>
    <Text style={styles.title} numberOfLines={1}>{title}</Text>
    <View style={{ width: 70, alignItems: "center" }}>
      {icon ? (
        <TouchableOpacity onPress={onIcon} hitSlop={10} accessibilityLabel={iconLabel}>
          <Ionicons name={icon} size={22} color={T.accent} />
        </TouchableOpacity>
      ) : null}
    </View>
  </View>
);

export const styles = themedStyles(() =>
  StyleSheet.create({
    sheet: { flex: 1, backgroundColor: T.bg },
    // Hebrew is the base layout (right to left); themedStyles mirrors it for English.
    header: { flexDirection: "row-reverse", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 },
    title: { flex: 1, color: T.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
    link: { color: T.accent, fontSize: 16, fontWeight: "600", textAlign: "right" },
    body: { padding: 16, paddingBottom: 48, gap: 14 },
    big: { color: T.text, fontSize: 24, fontWeight: "800", textAlign: "right" },
    text: { color: T.text, fontSize: 15, lineHeight: 22, textAlign: "right" },
    small: { color: T.textSecondary, fontSize: 13, textAlign: "right" },
    label: { color: T.textSecondary, fontSize: 13, fontWeight: "600", textAlign: "right" },
    group: { color: T.textSecondary, fontSize: 13, fontWeight: "600", marginTop: 6, textAlign: "right" },
    card: { backgroundColor: T.cardBg, borderRadius: 14, overflow: "hidden" },
    row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
    rowLabel: { color: T.text, fontSize: 15, textAlign: "right" },
    counts: { flexDirection: "row-reverse", alignItems: "center", gap: 3 },
    line: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
    button: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, paddingHorizontal: 10, borderRadius: 14, backgroundColor: T.accent },
    buttonQuiet: { backgroundColor: T.accentLight },
    buttonText: { fontSize: 16, fontWeight: "700" },
    input: { backgroundColor: T.cardBg, color: T.text, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, textAlign: "right" },
    ltr: { textAlign: "left", writingDirection: "ltr" },
    search: { flexDirection: "row-reverse", alignItems: "center", gap: 8, backgroundColor: T.cardBg, borderRadius: 12, paddingHorizontal: 12, marginHorizontal: 16 },
    searchInput: { flex: 1, color: T.text, fontSize: 16, paddingVertical: 11, textAlign: "right" },
    chips: { flexDirection: "row-reverse", gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
    chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: T.cardBg },
    chipOn: { backgroundColor: T.accent },
    chipText: { color: T.text, fontSize: 14, fontWeight: "600" },
    tabs: { flexDirection: "row-reverse", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border, paddingTop: 8 },
    tab: { flex: 1, alignItems: "center", gap: 2, paddingBottom: 6 },
    tabText: { fontSize: 11, fontWeight: "600" },
    notice: { backgroundColor: T.accentLight, borderRadius: 12, padding: 12 },
    error: { color: T.red, fontSize: 14, textAlign: "right" },
    code: { color: T.text, fontSize: 20, fontWeight: "700", fontFamily: MONO, textAlign: "center", letterSpacing: 1 },
    file: { color: T.text, fontSize: 13, fontFamily: MONO, textAlign: "left", writingDirection: "ltr" },
  }),
);
