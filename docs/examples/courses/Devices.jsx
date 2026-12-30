import { useEffect, useState } from "react";
import { View, Text, ScrollView, Switch, ActivityIndicator } from "react-native";
import { api } from "salaryapp";
import dayjs from "dayjs";
import { C, Head, Title, Button, Ask, State, useShared, useLoad, errorText } from "./parts";
import { tr } from "./words";

export const WATCH = "new-device";

// The server's own pages sign in as "apps" too: call them what they are.
const appName = (d) => ({ Approvals: tr("דף האישורים"), Upload: tr("דף ההעלאה") }[String(d.app).split(" ")[0]] || d.app);
const deviceName = (d) => ({ Computer: tr("מחשב"), Browser: tr("דפדפן") }[d.name] || d.name || tr("מכשיר בלי שם"));

/** Who may watch: new devices wait here for a yes. */
export default function Devices({ nav }) {
  const { s, version, touched } = useShared();
  const load = useLoad(() => s.devices(), [s, version]);
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(null);
  const all = (load.data && load.data.list) || [];
  const me = load.data && load.data.me;

  const set = (d, to) => {
    setBusy(d.key);
    s.setDevice(d.key, to)
      .then(() => { api.haptic("success"); }, (e) => api.alert(errorText(e)))
      .then(() => load.reload())
      .then(() => { setBusy(null); touched(); });
  };
  const block = (d) => setAsk({ title: tr("לחסום את {0}?", deviceName(d)), text: tr("המכשיר יפסיק לצפות מיד."), yes: tr("חסימה"), act: () => set(d, "no") });
  const remove = (d) => setAsk({ title: tr("להסיר את {0}?", deviceName(d)), text: tr("המכשיר יצטרך להיכנס שוב ולחכות לאישור."), yes: tr("הסרה"), act: () => set(d, "gone") });

  const group = (title, state, none) => {
    const list = all.filter((d) => d.state === state);
    if (!list.length && !none) return null;
    return (
      <View style={{ marginBottom: 26 }}>
        <Title>{title}</Title>
        {list.length ? null : <Text style={{ color: C.dim, fontSize: 15 }}>{none}</Text>}
        <View style={{ gap: 12 }}>
          {list.map((d) => (
            <View key={d.key} style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, gap: 5, borderWidth: 1, borderColor: state === "wait" ? C.accent : C.card }}>
              <Text style={{ color: C.text, fontSize: 18, fontWeight: "700" }}>{deviceName(d)}</Text>
              <Text style={{ color: C.dim, fontSize: 14 }}>{appName(d)}{d.key === me ? " · " + tr("המכשיר הזה") : ""}</Text>
              <Text style={{ color: C.dim, fontSize: 14 }}>{tr("נכנס ב-{0}, מכתובת {1}", dayjs(d.at * 1000).format("D.M.YYYY HH:mm"), d.ip)}</Text>
              <Text style={{ color: C.dim, fontSize: 12 }}>{tr("מזהה: {0}", d.id)}</Text>
              {d.key === me ? null : busy === d.key ? <ActivityIndicator color={C.accent} style={{ marginTop: 10, alignSelf: "flex-start" }} /> : (
                <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                  {state === "ok" ? null : <Button title={tr("אישור")} style={{ flex: 1 }} onPress={() => set(d, "ok")} />}
                  {state === "no" ? null : <Button title={tr("חסימה")} kind="bad" style={{ flex: 1 }} onPress={() => block(d)} />}
                  {state === "wait" ? null : <Button title={tr("הסרה")} kind="quiet" style={{ flex: 1 }} onPress={() => remove(d)} />}
                </View>
              )}
            </View>
          ))}
        </View>
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView>
        <Head title={tr("מכשירים")} nav={nav} />
        <View style={{ paddingHorizontal: 16, paddingBottom: 50 }}>
          <State load={load}>
            {group(tr("מחכים לאישור"), "wait", tr("אין מכשירים שמחכים."))}
            <Notify />
            {group(tr("מאושרים"), "ok")}
            {group(tr("חסומים"), "no")}
          </State>
        </View>
      </ScrollView>
      <Ask ask={ask} onClose={() => setAsk(null)} />
    </View>
  );
}

function Notify() {
  const { s } = useShared();
  const [on, setOn] = useState(null);
  const look = () => api.notifications.watches().then((l) => setOn(l.some((w) => w.id === WATCH)), () => setOn(false));
  useEffect(() => { look(); }, []);
  const change = (v) => {
    setOn(v);
    const done = v
      ? api.notifications.watch({ id: WATCH, ...s.deviceWatch(), field: "list", newItems: { id: "key", where: { state: "wait" } }, every: 15, title: tr("מכשיר חדש מחכה לאישור"), body: "{{name}} · {{app}}" })
      : api.notifications.unwatch(WATCH);
    done.catch((e) => { api.alert(e.message); look(); });
  };
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, gap: 8, marginBottom: 26 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text style={{ flex: 1, color: C.text, fontSize: 16, fontWeight: "600" }}>{tr("התראה על מכשיר חדש")}</Text>
        <Switch value={!!on} disabled={on === null} onValueChange={change} trackColor={{ true: C.accent, false: C.raised }} accessibilityLabel={tr("התראה על מכשיר חדש")} />
      </View>
      <Text style={{ color: C.dim, fontSize: 13, lineHeight: 19 }}>{tr("בית בודק ברקע כשהטלפון מרשה, לכל היותר כל רבע שעה. ההתראה יכולה לאחר, ולא תגיע אם סגרת את בית לגמרי.")}</Text>
    </View>
  );
}
