/**
 * Around בית only while changed code runs (App.js): says that the first
 * screen was reached, and shows a plain way back when drawing it fails.
 */
import React from "react";
import { View, Text, TouchableOpacity, Platform } from "react-native";
import { t } from "../../shared/i18n";
import { hasPreviousCode, markWorking, watchBackgroundLaunch, noteFailure, restartBayit, runBuiltInCode, runPreviousCode } from "./store.js";

// Long enough for a screen that fails while it settles, short enough that
// closing the app right away rarely counts as a failure.
const SETTLED_MS = 1500;

class Guard extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    clearTimeout(this.timer);
    noteFailure("screen", error);
  }
  componentDidMount() {
    this.timer = setTimeout(() => {
      if (!this.state.error) markWorking();
    }, SETTLED_MS);
  }
  componentWillUnmount() {
    clearTimeout(this.timer);
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const previous = hasPreviousCode();
    return (
      <View style={{ flex: 1, justifyContent: "center", gap: 14, padding: 28, backgroundColor: "#0F1419" }} testID="own-code-failed">
        <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700", textAlign: "center" }}>{t("הקוד ששונה נעצר")}</Text>
        <Text style={{ color: "#B8C1CC", fontSize: 13, textAlign: "center", fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" }} selectable numberOfLines={8}>
          {String(error?.message || error)}
        </Text>
        <TouchableOpacity
          onPress={() => {
            if (previous) runPreviousCode();
            else runBuiltInCode();
            restartBayit();
          }}
          style={{ alignSelf: "center", backgroundColor: "#3E8ED0", borderRadius: 12, paddingVertical: 12, paddingHorizontal: 22 }}
          accessibilityRole="button"
        >
          <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>{previous ? t("חזרה לגרסה הקודמת") : t("חזרה לקוד המובנה")}</Text>
        </TouchableOpacity>
        <Text style={{ color: "#B8C1CC", fontSize: 13, textAlign: "center" }}>{t("השינויים והמידע שלך נשמרים.")}</Text>
      </View>
    );
  }
}

export function guarded(App) {
  watchBackgroundLaunch();
  return function GuardedBayit(props) {
    return (
      <Guard>
        <App {...props} />
      </Guard>
    );
  };
}
