/** Pieces of the code editor: the toolbar buttons and the console panel. */
import React from "react";
import { View, TouchableOpacity, ScrollView, Text as RNText, StyleSheet } from "react-native";
import Ionicons from "../../../shared/i18n/Ionicons";
import { t } from "../../../shared/i18n";
import { MONO } from "../../../shared/monoFont.js";

/** A small icon button on the editor's toolbar. */
export function ToolButton({ icon, label, onPress, active, disabled, c, text }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.tool, active && { backgroundColor: c.caret + "33" }, disabled && { opacity: 0.35 }]}
      accessibilityLabel={label}
      hitSlop={4}
    >
      {text ? <RNText style={[styles.toolText, { color: c.text }]}>{text}</RNText> : <Ionicons name={icon} size={18} color={active ? c.caret : c.text} />}
    </TouchableOpacity>
  );
}

const LEVEL_COLOR = { warn: "#E5C07B", error: "#E06C75", info: "#61AFEF", log: null, print: null };

/** What the script wrote with console.log (and print in Python / Lua). */
export function ConsolePanel({ c, logs, onClear }) {
  if (!logs?.length) return null;
  return (
    <View style={[styles.console, { backgroundColor: c.bg, borderColor: c.gutterText + "44" }]}>
      <View style={styles.consoleHead}>
        <RNText style={[styles.consoleTitle, { color: c.gutterText }]}>{t("קונסול")}</RNText>
        {onClear ? (
          <TouchableOpacity onPress={onClear} hitSlop={8}>
            <Ionicons name="trash-outline" size={14} color={c.gutterText} />
          </TouchableOpacity>
        ) : null}
      </View>
      <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
        {logs.map((l, i) => (
          <RNText key={i} selectable style={[styles.consoleLine, { color: LEVEL_COLOR[l.level] || c.text }]}>
            {`${l.level === "warn" ? "⚠ " : l.level === "error" ? "✖ " : "› "}${l.text}`}
          </RNText>
        ))}
      </ScrollView>
    </View>
  );
}

// Code reads left to right in every language, so nothing here is mirrored.
const styles = StyleSheet.create({
  tool: { width: 32, height: 30, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  toolText: { fontFamily: MONO, fontSize: 13, fontWeight: "700" },
  console: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 8, gap: 4, direction: "ltr" },
  consoleHead: { flexDirection: "row", direction: "ltr", justifyContent: "space-between", alignItems: "center" },
  consoleTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  consoleLine: { fontFamily: MONO, fontSize: 12, lineHeight: 18, textAlign: "left", writingDirection: "ltr" },
});
