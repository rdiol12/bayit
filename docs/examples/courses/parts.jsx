import { createContext, useContext, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, Image, Modal } from "react-native";
import { Icon } from "salaryapp";
import { tr, he } from "./words";

export const C = {
  bg: "#101218", card: "#1A1D27", raised: "#252937", line: "#2C3140",
  text: "#F5F2EA", dim: "#A0A5B4", accent: "#FFB454", onAccent: "#241600", ok: "#5BD69B", bad: "#FF7A70",
};

/** What every screen shares: { s (the server), version, touched(), signOut(), me, waiting }. */
export const Shared = createContext(null);
export const useShared = () => useContext(Shared);

/** The words for an error from the server. */
export function errorText(e) {
  if (!e) return "";
  if (e.status === 0 || e.status >= 500) return tr("השרת לא עונה. בדוק את הכתובת ואת החיבור.");
  if (e.status === 429) return tr("יותר מדי ניסיונות. נסה שוב בעוד רבע שעה.");
  if (e.status === 401) return tr("הכניסה פגה. צריך להיכנס שוב.");
  if (e.code === "nojellyfin") return tr("אין בכתובת הזו שרת Jellyfin");
  return tr("משהו השתבש ({0})", e.status || e.message);
}

/** Loads something, and again when deps change. The old answer stays on screen meanwhile. */
export function useLoad(load, deps) {
  const { failed } = useShared();
  const [st, setSt] = useState({ data: undefined, error: null });
  const turn = useRef(0);
  const run = () => {
    const mine = ++turn.current;
    return load().then(
      (data) => mine === turn.current && setSt({ data, error: null }),
      (error) => {
        if (mine !== turn.current) return;
        // The sign-in ended, or the device isn't approved any more: the whole app goes back a step.
        failed(error);
        setSt((x) => ({ ...x, error }));
      },
    );
  };
  useEffect(() => {
    run();
    return () => { turn.current++; };
  }, deps);
  return { ...st, reload: run };
}

export function Head({ title, sub, nav, right }) {
  return (
    <View style={{ paddingTop: 26, paddingHorizontal: 16, paddingBottom: 12, gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 36 }}>
        {nav && nav.canGoBack ? (
          <Pressable onPress={nav.back} hitSlop={12} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
            <Icon name={he ? "chevron-forward" : "chevron-back"} size={24} color={C.accent} />
            <Text style={{ color: C.accent, fontSize: 17 }}>{tr("חזרה")}</Text>
          </Pressable>
        ) : <View />}
        <View style={{ flexDirection: "row", gap: 10 }}>{right}</View>
      </View>
      <Text style={{ color: C.text, fontSize: 27, fontWeight: "800" }}>{title}</Text>
      {sub ? <Text style={{ color: C.dim, fontSize: 15 }}>{sub}</Text> : null}
    </View>
  );
}

export const Title = ({ children }) => (
  <Text style={{ color: C.text, fontSize: 19, fontWeight: "700", marginBottom: 10 }}>{children}</Text>
);

export function Button({ title, onPress, icon, kind = "main", disabled, style }) {
  const look = {
    main: { bg: C.accent, ink: C.onAccent },
    quiet: { bg: C.raised, ink: C.text },
    bad: { bg: C.bad + "26", ink: C.bad },
  }[kind];
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      style={[{ minHeight: 46, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: look.bg, opacity: disabled ? 0.45 : 1 }, style]}
    >
      {icon ? <Icon name={icon} size={18} color={look.ink} /> : null}
      <Text style={{ color: look.ink, fontSize: 16, fontWeight: "700", textAlign: "center" }}>{title}</Text>
    </Pressable>
  );
}

export const IconButton = ({ icon, label, onPress, count }) => (
  <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.card, alignItems: "center", justifyContent: "center" }}>
    <Icon name={icon} size={21} color={C.text} />
    {count ? (
      <View style={{ position: "absolute", top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.accent, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: C.onAccent, fontSize: 12, fontWeight: "800" }}>{count > 9 ? "9+" : count}</Text>
      </View>
    ) : null}
  </Pressable>
);

/** While loading, when it failed, or when there is nothing. */
export function State({ load, empty, children }) {
  if (load.data === undefined) {
    if (!load.error) return <ActivityIndicator color={C.accent} size="large" style={{ marginTop: 70 }} />;
    return <Problem text={errorText(load.error)} onRetry={load.reload} />;
  }
  if (empty && Array.isArray(load.data) && !load.data.length) {
    return <Text style={{ color: C.dim, fontSize: 16, textAlign: "center", marginTop: 50, paddingHorizontal: 24 }}>{empty}</Text>;
  }
  return children;
}

export const Problem = ({ text, onRetry }) => (
  <View style={{ alignItems: "center", gap: 14, padding: 28 }}>
    <Text style={{ color: C.text, fontSize: 16, textAlign: "center" }}>{text}</Text>
    {onRetry ? <Button title={tr("לנסות שוב")} kind="quiet" onPress={onRetry} /> : null}
  </View>
);

/** A thin line that shows how much was watched. */
export const Bar = ({ value, style }) =>
  value > 0 ? (
    <View style={[{ height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.22)", overflow: "hidden" }, style]}>
      <View style={{ height: 4, width: `${Math.max(3, Math.round(value * 100))}%`, backgroundColor: C.accent }} />
    </View>
  ) : null;

/** A picture from the server, or the name's first letter until there is one. */
export function Picture({ uri, name, ratio, radius = 14, width }) {
  return (
    <View style={{ width: width || "100%", aspectRatio: ratio, borderRadius: radius, overflow: "hidden", backgroundColor: C.raised, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: C.dim, fontSize: 30, fontWeight: "800" }}>{String(name || "").trim().slice(0, 1)}</Text>
      {uri ? <Image source={{ uri }} resizeMode="cover" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} /> : null}
    </View>
  );
}

/** The round mark of something done. */
export const Tick = ({ on, label, onPress }) => (
  <Pressable onPress={onPress} hitSlop={8} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: !!on }}
    style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: on ? C.ok : C.dim, backgroundColor: on ? C.ok : "transparent", alignItems: "center", justifyContent: "center" }}>
    {on ? <Icon name="checkmark" size={17} color="#07301C" /> : null}
  </Pressable>
);

/** A question before something that can't be taken back with a tap. ask: { title, text, yes, act } or null. */
export function Ask({ ask, onClose }) {
  return (
    <Modal visible={!!ask} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 28 }}>
        {ask ? (
          <View style={{ backgroundColor: C.card, borderRadius: 22, padding: 20, gap: 12 }}>
            <Text style={{ color: C.text, fontSize: 19, fontWeight: "800" }}>{ask.title}</Text>
            {ask.text ? <Text style={{ color: C.dim, fontSize: 15, lineHeight: 21 }}>{ask.text}</Text> : null}
            <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
              <Button title={ask.yes} kind="bad" style={{ flex: 1 }} onPress={() => { onClose(); ask.act(); }} />
              <Button title={tr("ביטול")} kind="quiet" style={{ flex: 1 }} onPress={onClose} />
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

export const minutes = (s) => tr("{0} דקות", Math.max(1, Math.round(s / 60)));
export const lessonsCount = (n) => (n === 1 ? tr("שיעור אחד") : tr("{0} שיעורים", n));
export const progressText = (count, left) => (left === 0 && count ? tr("הושלם") : left === 1 && count > 1 ? tr("נשאר שיעור אחד מתוך {0}", count) : left != null && left < count ? tr("נשארו {0} מתוך {1}", left, count) : lessonsCount(count));
