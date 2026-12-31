/**
 * The way back to בית's home screen, the same in every app: the salary app
 * has it in its header, and an app the user built has it at the same place,
 * at the top right. A long press opens the open apps switcher.
 */
import React from "react";
import { TouchableOpacity } from "react-native";
import * as Haptics from "expo-haptics";
import Ionicons from "../i18n/Ionicons";
import { t } from "../i18n";

export default function HomeButton({ onPress, onLongPress, color = "#fff", style }) {
  return (
    <TouchableOpacity
      onPress={() => {
        try {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch (e) {
          // no haptics (web)
        }
        onPress();
      }}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={[{ padding: 10 }, style]}
      activeOpacity={0.6}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={t("חזרה לבית")}
      testID="app-home"
    >
      <Ionicons name="home-outline" size={24} color={color} />
    </TouchableOpacity>
  );
}
