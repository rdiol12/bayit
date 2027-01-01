/**
 * The menu that a long press on an app opens, on בית's home screen, in "my
 * apps" and in the .ipa apps: the app's icon comes up, the rest goes dark,
 * and its actions open under it. What is in it: appMenuItems.js.
 *
 * It is drawn over the screen that opened it, not in a Modal of its own. An
 * action often opens a question, a sheet or the phone's share window, and
 * iPhone refuses to show one while another is still going away.
 *
 * Plain React Native, with no native menu, so it reaches the phone as an
 * update of בית's code.
 */
import React, { useEffect, useRef, useState } from "react";
import { Alert, Animated, BackHandler, Easing, Keyboard, Platform, Pressable, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from "react-native";
import * as Haptics from "expo-haptics";
import Text from "../shared/i18n/Text";
import Ionicons from "../shared/i18n/Ionicons";
import { darkTheme as T, themedStyles } from "../shared/theme.js";
import { t, appName } from "../shared/i18n";
import { canPinAppWidget, pinAppWidget } from "../shared/widgetBridge.js";
import { NAME_LIMIT, cleanAppName } from "./appMenuItems.js";

const WIDTH = 272;
const ROW = 46;
const HEAD = 46;
const HEAD_NOTE = 60;
const BREAK = 7; // between two groups
const SPACE = 12; // from the icon to its menu, and from the screen's edges

/**
 * Where a view is on the screen, for the menu to open beside it: tells `done`
 * { x, y, width, height }, or null when the phone can't say (the menu then
 * opens in the middle). The phone gives a small knock at once.
 */
export function openMenuAt(ref, done) {
  try {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch (e) {
    // no haptics (web)
  }
  const view = ref?.current;
  if (!view?.measureInWindow) return done(null);
  return view.measureInWindow((x, y, width, height) => done(width > 0 && height > 0 ? { x, y, width, height } : null));
}

/** Where everything goes, in the overlay's own numbers. Pure. */
export function placeMenu({ box, anchor, edge, height, atTop }) {
  const size = anchor ? { width: anchor.width, height: anchor.height } : { width: 64, height: 64 };
  const x = anchor ? anchor.x - box.x : (box.width - size.width) / 2;
  const y = anchor ? anchor.y - box.y : (box.height - size.height) / 2 - height / 2;
  const top = edge.top + SPACE;
  const most = Math.max(ROW * 2, box.height - top - edge.bottom - SPACE - size.height - SPACE);
  const card = Math.min(height, most);
  const block = size.height + SPACE + card;
  // The menu is always under the icon; both go up together when there is no room below.
  const to = atTop ? top : Math.max(top, Math.min(y, box.height - edge.bottom - SPACE - block));
  const middle = x + size.width / 2;
  const side = middle > box.width * 0.6 ? "right" : middle < box.width * 0.4 ? "left" : "center";
  const wanted = side === "right" ? x + size.width - WIDTH : side === "left" ? x : middle - WIDTH / 2;
  const left = Math.max(SPACE, Math.min(wanted, box.width - WIDTH - SPACE));
  return { icon: { left: x, ...size }, from: y, to, left, card, block, side, scrolls: card < height };
}

const heightOf = (menu, rows) =>
  (menu.note ? HEAD_NOTE : HEAD) + rows.reduce((h, g) => h + g.length * ROW, 0) + (rows.length - 1) * BREAK + 1;

function MenuRow({ row, first, onPress }) {
  const color = row.danger ? T.red : T.text;
  return (
    <TouchableOpacity
      style={[styles.row, !first && styles.line]}
      onPress={onPress}
      activeOpacity={0.5}
      accessibilityRole="menuitem"
      accessibilityState={row.on === undefined ? undefined : { checked: row.on }}
      testID={`app-menu-${row.key}`}
    >
      <Ionicons name={row.icon} size={20} color={row.danger ? T.red : T.accent} />
      <Text style={[styles.label, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>
        {row.label}
      </Text>
      {row.on ? <Ionicons name="checkmark" size={20} color={T.accent} /> : null}
      {row.rows ? <Ionicons name="chevron-back" size={16} color={T.textMuted} /> : null}
    </TouchableOpacity>
  );
}

function Rename({ rename, onDone, onCancel }) {
  const [name, setName] = useState(rename.value);
  const next = cleanAppName(name, rename.value);
  const save = () => next && onDone(next);
  return (
    <View style={styles.rename}>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder={t("שם האפליקציה")}
        placeholderTextColor={T.textPlaceholder}
        maxLength={NAME_LIMIT}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={save}
        accessibilityLabel={t("שם האפליקציה")}
        testID="app-menu-name"
      />
      {rename.hint ? <Text style={styles.hint}>{rename.hint}</Text> : null}
      <View style={styles.buttons}>
        <TouchableOpacity style={[styles.button, { backgroundColor: T.accent }, !next && { opacity: 0.45 }]} onPress={save} disabled={!next} accessibilityRole="button" testID="app-menu-save">
          <Text style={[styles.buttonText, { color: T.onAccent || "#fff" }]}>{t("שמירה")}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.button, { backgroundColor: T.inputBg }]} onPress={onCancel} accessibilityRole="button" testID="app-menu-cancel">
          <Text style={styles.buttonText}>{t("ביטול")}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

/**
 * menu: null, or { anchor, icon, title, note, groups } while it is open; `icon`
 *   draws the app's picture at the anchor's size.
 * edge: how much of the screen's top and bottom is not for it (the clock, the
 *   home line).
 */
export default function AppMenu({ menu, onClose, edge }) {
  return menu ? <OpenMenu key={menu.key} menu={menu} onClose={onClose} edge={{ top: 0, bottom: 0, ...edge }} /> : null;
}

function OpenMenu({ menu, onClose, edge }) {
  const [box, setBox] = useState(null); // the overlay, on the screen
  const [page, setPage] = useState(null); // a row that opened in the menu's place
  const root = useRef(null);
  const shown = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const leaving = useRef(false);

  const groups = page?.rows ? [page.rows] : menu.groups;
  // The name's page sits at the top, clear of the keyboard, and needs no exact height.
  const height = page?.rename ? 190 : heightOf(menu, groups);
  const at = box ? placeMenu({ box, anchor: menu.anchor, edge, height, atTop: !!page?.rename }) : null;

  useEffect(() => {
    if (!at) return;
    if (!placed.current) {
      placed.current = true;
      y.setValue(at.from);
      Animated.spring(shown, { toValue: 1, useNativeDriver: true, damping: 24, stiffness: 320, mass: 0.9 }).start();
    }
    Animated.spring(y, { toValue: at.to, useNativeDriver: true, damping: 26, stiffness: 300 }).start();
  }, [at?.to]);

  // Closes, and only then does what was chosen.
  const leave = (then) => {
    if (leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    Animated.timing(shown, { toValue: 0, duration: 130, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      onClose();
      then?.();
    });
  };
  const back = () => (page ? setPage(null) : leave());
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  const press = (row) => (row.rows || row.rename ? setPage(row) : leave(row.onPress));
  const measure = (e) => {
    const size = e?.nativeEvent?.layout;
    const own = { x: 0, y: 0, width: size?.width || 0, height: size?.height || 0 };
    if (!root.current?.measureInWindow) return setBox(own);
    return root.current.measureInWindow((x, yy, width, h) => setBox(width > 0 && h > 0 ? { x, y: yy, width, height: h } : own));
  };
  const scale = shown.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const seen = shown.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" });

  return (
    <View ref={root} collapsable={false} style={styles.root} onLayout={measure} accessibilityViewIsModal onAccessibilityEscape={back} testID="app-menu">
      <Animated.View style={[styles.dark, { opacity: seen }]}>
        <Pressable style={styles.fill} onPress={() => leave()} accessibilityLabel={t("סגירה")} testID="app-menu-away" />
      </Animated.View>
      {at ? (
        <Animated.View style={[styles.block, { width: box.width, height: at.block, transform: [{ translateY: y }] }]} pointerEvents="box-none">
          <Animated.View
            pointerEvents="none"
            style={{ position: "absolute", top: 0, left: at.icon.left, width: at.icon.width, height: at.icon.height, opacity: seen }}
          >
            {menu.icon}
          </Animated.View>
          <Animated.View
            style={[
              styles.card,
              { left: at.left, top: at.icon.height + SPACE, opacity: seen, transformOrigin: `${at.side} top`, transform: [{ scale }] },
              page?.rename ? null : { height: at.card },
            ]}
          >
            <View style={styles.clip}>
              <ScrollView bounces={false} scrollEnabled={at.scrolls} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={at.scrolls}>
                <TouchableOpacity style={[styles.head, { height: menu.note ? HEAD_NOTE : HEAD }]} onPress={() => setPage(null)} disabled={!page} accessibilityLabel={page ? t("חזרה") : undefined} testID="app-menu-head">
                  {page ? <Ionicons name="chevron-forward" size={18} color={T.accent} /> : null}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={1.2}>{page ? page.label : menu.title}</Text>
                    {menu.note ? <Text style={styles.note} numberOfLines={1} maxFontSizeMultiplier={1.2}>{page ? menu.title : menu.note}</Text> : null}
                  </View>
                </TouchableOpacity>
                {page?.rename ? (
                  <Rename rename={page.rename} onCancel={() => setPage(null)} onDone={(name) => leave(() => page.rename.onSave(name))} />
                ) : (
                  groups.map((rows, i) => (
                    <View key={rows[0].key} style={i ? styles.group : styles.line}>
                      {rows.map((row, k) => (
                        <MenuRow key={row.key} row={row} first={!k} onPress={() => press(row)} />
                      ))}
                    </View>
                  ))
                )}
              </ScrollView>
            </View>
          </Animated.View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * An app's own widget (every app has one: an app that didn't make its own gets
 * its icon and name). On Android the launcher adds it already showing this
 * app; on iPhone it is in the phone's widget list, so this says where.
 */
export function addAppWidget(id, name) {
  if (canPinAppWidget() && pinAppWidget(id)) return;
  Alert.alert(
    t("ווידג׳ט של {0}", name),
    Platform.OS === "ios"
      ? t("לוחצים לחיצה ארוכה על מסך הבית ← עריכה ← הוספת ווידג׳ט ← {0}. שם מופיע \"{1}\", או \"אפליקציות בית\" ובוחרים בו את {1}.", appName(), name)
      : t("לוחצים לחיצה ארוכה על מסך הבית ← ווידג׳טים ← {0} ← \"אפליקציות בית\", ובוחרים את {1}.", appName(), name),
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    root: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, elevation: 50 },
    // Explicit size, like SwipeSheet's: an absolute fill was laid out 0 high on a phone.
    dark: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", backgroundColor: T.isDark ? "rgba(0,0,0,0.66)" : "rgba(20,28,38,0.45)" },
    fill: { width: "100%", height: "100%" },
    block: { position: "absolute", top: 0, left: 0 },
    card: {
      position: "absolute",
      width: WIDTH,
      borderRadius: 16,
      backgroundColor: T.cardBg,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.28,
      shadowRadius: 24,
      elevation: 16,
    },
    clip: { borderRadius: 16, overflow: "hidden", flexShrink: 1 },
    head: { flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingHorizontal: 16 },
    title: { color: T.text, fontSize: 15, fontWeight: "800", textAlign: "right" },
    note: { color: T.textSecondary, fontSize: 12, textAlign: "right", marginTop: 1 },
    group: { borderTopWidth: BREAK, borderTopColor: T.isDark ? "rgba(0,0,0,0.35)" : T.bg },
    line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: T.border },
    row: { height: ROW, flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 16 },
    label: { flex: 1, fontSize: 16, textAlign: "right" },
    rename: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
    input: { backgroundColor: T.inputBg, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: T.text, fontSize: 16, textAlign: "right" },
    hint: { color: T.textSecondary, fontSize: 12, lineHeight: 17, textAlign: "right" },
    buttons: { flexDirection: "row-reverse", gap: 8 },
    button: { flex: 1, height: 42, borderRadius: 11, alignItems: "center", justifyContent: "center" },
    buttonText: { color: T.text, fontSize: 15, fontWeight: "700" },
  }),
);
