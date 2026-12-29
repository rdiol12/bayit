import React, { useEffect, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Alert,
  Modal,
  Platform,
  Pressable,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import Text from "../../../shared/i18n/Text";
import Ionicons from "../../../shared/i18n/Ionicons";
import * as Haptics from "expo-haptics";
import { darkTheme as T, themedStyles } from "../../../shared/theme.js";
import { timeLabel } from "../utils/workAlert.js";
import { formatClock, formatHoursMinutes } from "../utils/dailyTarget.js";
import { resolveClockStart } from "../utils/clockStart.js";
import { t } from "../../../shared/i18n";

/**
 * `clock` is the shared useShiftClock() from App, so a shift started or ended
 * from the app icon's quick actions shows here too. `alerts` comes from the
 * main app's useShiftAlerts (src/bayit/services), which schedules the
 * notifications; the bar only shows them.
 */
export default function ShiftClockBar({ clock, onShiftEnd, onStart, config, alerts }) {
  const {
    clockedIn,
    startTime,
    elapsed,
    formatElapsed,
    clockIn,
    clockOut,
    setStart,
    cancel,
  } = clock;
  const { settings, approved, toggleApproved, reachTime, plannedEnd, target, reachedAt } = alerts;

  // "יעד היום 8:24" when idle, "יעד ב-16:54" while on shift.
  let targetLabel = null;
  if (target) {
    if (target.hours <= 0) targetLabel = t("עמדת במינימום ✓");
    else if (clockedIn && reachedAt) targetLabel = t("יעד ב-{0}", formatClock(reachedAt));
    else if (target.isWorkDay) targetLabel = t("יעד היום {0}", formatHoursMinutes(target.hours));
  }

  // Pulse animation when clocked in
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (clockedIn) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1.08,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      ).start();
    } else {
      pulse.stopAnimation();
      pulse.setValue(1);
    }
  }, [clockedIn]);

  const handlePress = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    if (!clockedIn) {
      // onStart asks first when the day already has a shift (add or replace).
      if (onStart) await onStart(config?.jobId);
      else await clockIn(config?.jobId);
    } else {
      const result = await clockOut();
      if (result) {
        onShiftEnd(result);
      }
    }
  };

  // Long press on the running timer: pick a new start time. The clock
  // stores it, and the widget, Live Activity, alerts and daily target all
  // follow the clock's start, so they update too.
  const [editStart, setEditStart] = useState(null); // Date shown in the picker, or null

  const openStartEditor = () => {
    if (!clockedIn || !startTime || typeof setStart !== "function") return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}
    setEditStart(new Date(startTime));
  };

  const applyStart = async (picked) => {
    setEditStart(null);
    const at = resolveClockStart(picked, new Date());
    if (!at || at.getTime() === startTime?.getTime()) return;
    const ok = await setStart(at);
    if (ok) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
    }
  };

  const handleCancel = () => {
    Alert.alert(t("ביטול משמרת"), t("לבטל את המשמרת הנוכחית?"), [
      { text: t("לא"), style: "cancel" },
      {
        text: t("ביטול משמרת"),
        style: "destructive",
        onPress: cancel,
      },
    ]);
  };

  const startLabel = startTime
    ? `${String(startTime.getHours()).padStart(2, "0")}:${String(
        startTime.getMinutes(),
      ).padStart(2, "0")}`
    : "";
  const startedYesterday =
    !!startTime && startTime.toDateString() !== new Date().toDateString();

  // Android shows its own clock dialog; iPhone gets a small sheet.
  const startEditor = !editStart ? null : Platform.OS === "android" ? (
    <DateTimePicker
      value={editStart}
      mode="time"
      is24Hour={true}
      display="clock"
      onChange={(e, d) => {
        if (e?.type === "set" && d) applyStart(d);
        else setEditStart(null);
      }}
    />
  ) : (
    <Modal transparent animationType="fade" visible onRequestClose={() => setEditStart(null)}>
      <Pressable style={styles.sheetBackdrop} onPress={() => setEditStart(null)}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={styles.sheetTitle}>{t("שעת התחלת המשמרת")}</Text>
          <Text style={styles.sheetHint}>
            {t("הטיימר, הווידג'ט והתראות יתעדכנו לפי השעה שתבחר")}
          </Text>
          <DateTimePicker
            value={editStart}
            mode="time"
            is24Hour={true}
            display="spinner"
            textColor={T.text}
            onChange={(e, d) => {
              if (d) {
                Haptics.selectionAsync();
                setEditStart(d);
              }
            }}
          />
          <View style={styles.sheetButtons}>
            <TouchableOpacity
              style={[styles.sheetBtn, styles.sheetBtnCancel]}
              onPress={() => setEditStart(null)}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetBtnCancelText}>{t("ביטול")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.sheetBtn, styles.sheetBtnSave]}
              onPress={() => applyStart(editStart)}
              activeOpacity={0.7}
            >
              <Text style={styles.sheetBtnSaveText}>{t("שמור")}</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );

  const passed = !!reachTime && Date.now() >= reachTime.getTime();
  const alertRow = reachTime ? (
    <View style={styles.alertRow}>
      <View style={styles.alertInfo}>
        <Ionicons
          name={passed ? "alert-circle" : "notifications-outline"}
          size={14}
          color={passed && !approved ? T.red : T.textSecondary}
        />
        <Text
          style={[styles.alertText, passed && !approved && { color: T.red }]}
        >
          {!clockedIn ? t("משמרת ידנית: ") : ""}
          {passed
            ? t("עברת {0} שעות", settings.thresholdHours)
            : t("{0} שעות ב-{1}", settings.thresholdHours, timeLabel(reachTime))}
          {!clockedIn && plannedEnd ? t(" · סיום {0}", timeLabel(plannedEnd)) : ""}
        </Text>
      </View>
      <TouchableOpacity
        style={[styles.approveChip, approved && styles.approveChipOn]}
        onPress={toggleApproved}
        activeOpacity={0.7}
      >
        <Ionicons
          name={approved ? "checkmark-circle" : "ellipse-outline"}
          size={15}
          color={approved ? "#fff" : T.textSecondary}
        />
        <Text style={[styles.approveText, approved && { color: "#fff" }]}>
          {t("שעות נוספות אושרו היום")}
        </Text>
      </TouchableOpacity>
    </View>
  ) : null;

  if (!clockedIn) {
    return (
      <View>
        <TouchableOpacity
          style={styles.idleBar}
          onPress={handlePress}
          activeOpacity={0.75}
        >
          <Ionicons name="play-circle" size={22} color={T.accent} />
          <Text style={styles.idleText}>{t("התחל משמרת")}</Text>
          {targetLabel ? <Text style={styles.idleTarget}>· {targetLabel}</Text> : null}
          <Ionicons name="time-outline" size={16} color={T.textSecondary} />
        </TouchableOpacity>
        {alertRow}
      </View>
    );
  }

  return (
    <View>
      <Animated.View
        style={[styles.activeBar, { transform: [{ scale: pulse }] }]}
      >
        {/* Live timer display. Long press: change the start time. */}
        <TouchableOpacity
          style={styles.timerSection}
          onLongPress={openStartEditor}
          delayLongPress={450}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityHint={t("לחיצה ארוכה לשינוי שעת ההתחלה")}
        >
          <Text style={styles.elapsed}>{formatElapsed()}</Text>
          <Text style={styles.since}>
            {t("מ-")}{startLabel}
            {startedYesterday ? ` ${t("(אתמול)")}` : ""}
            {targetLabel ? ` · ${targetLabel}` : ""}
          </Text>
        </TouchableOpacity>

        {/* Stop button */}
        <TouchableOpacity
          style={styles.stopBtn}
          onPress={handlePress}
          activeOpacity={0.7}
        >
          <Ionicons name="stop-circle" size={20} color="#fff" />
          <Text style={styles.stopText}>{t("סיום")}</Text>
        </TouchableOpacity>

        {/* Cancel (trash) */}
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={handleCancel}
          activeOpacity={0.7}
        >
          <Ionicons name="close-circle-outline" size={20} color={T.red} />
        </TouchableOpacity>
      </Animated.View>
      {alertRow}
      {startEditor}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  idleBar: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 20,
    marginHorizontal: 16,
    marginVertical: 6,
    backgroundColor: T.accentLight,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: T.accent + "50",
  },
  idleText: {
    color: T.accent,
    fontSize: 14,
    fontWeight: "700",
  },
  idleTarget: {
    color: T.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },

  activeBar: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginHorizontal: 16,
    marginVertical: 6,
    backgroundColor: T.green,
    borderRadius: 20,
    ...T.shadows.sm,
  },
  timerSection: {
    flex: 1,
    alignItems: "flex-end",
  },
  elapsed: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
  },
  since: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 11,
    marginTop: 1,
  },
  stopBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.25)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    marginRight: 8,
  },
  stopText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  cancelBtn: {
    padding: 4,
  },

  alertRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: 20,
    marginBottom: 4,
    gap: 8,
  },
  alertInfo: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
  },
  alertText: {
    color: T.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
  approveChip: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.textMuted,
  },
  approveChipOn: {
    backgroundColor: T.green,
    borderColor: T.green,
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    backgroundColor: T.cardBg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 34,
  },
  sheetTitle: {
    color: T.text,
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  sheetHint: {
    color: T.textSecondary,
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
  },
  sheetButtons: {
    flexDirection: "row-reverse",
    gap: 10,
    marginTop: 8,
  },
  sheetBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 14,
  },
  sheetBtnSave: {
    backgroundColor: T.accent,
  },
  sheetBtnCancel: {
    backgroundColor: T.inputBg,
  },
  sheetBtnSaveText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  sheetBtnCancelText: {
    color: T.text,
    fontSize: 15,
    fontWeight: "700",
  },
  approveText: {
    color: T.textSecondary,
    fontSize: 12,
    fontWeight: "600",
  },
}));
