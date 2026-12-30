import { useEffect, useMemo, useState } from "react";
import { View, ActivityIndicator } from "react-native";
import { api, Stack, useStore } from "salaryapp";
import { connect } from "./server";
import { C, Shared, Ask, Problem, errorText } from "./parts";
import SignIn, { Waiting } from "./SignIn";
import { Home, Course, Subject } from "./Browse";
import Lesson from "./Lesson";
import Devices from "./Devices";
import { tr } from "./words";

// The courses on your own Jellyfin server: covers, subjects, lessons, a
// player that remembers where you stopped, each course's assignments and
// files, and (on a server that has it) approving new devices.
//
// The server's address is typed in the app. The sign-in it gives is kept in
// api.secrets, never in the app's store, so it isn't in backups or in the app
// when it is shared.

const SECRET = ["token", "session"];
const EVERY_MS = 60000;
const newId = () => "bayit-" + Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

export default function App() {
  const [address, setAddress] = useStore("address", "");
  const [session, setSession] = useState(undefined); // undefined: still reading; null: not signed in
  const [me, setMe] = useState(null);
  const [problem, setProblem] = useState(null);
  const [note, setNote] = useState(null);
  const [version, setVersion] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [ask, setAsk] = useState(null);
  const [device] = useState(newId);

  useEffect(() => {
    Promise.all(SECRET.map((k) => api.secrets.get(k))).then(
      ([token, rest]) => setSession(token && rest ? { ...JSON.parse(rest), token } : null),
      () => setSession(null),
    );
  }, []);

  const s = useMemo(() => (session ? connect(session) : null), [session]);

  const forget = () => {
    SECRET.forEach((k) => api.secrets.remove(k).catch(() => {}));
    api.notifications.unwatch().catch(() => {});
    api.badge.clear().catch(() => {});
    setSession(null);
    setMe(null);
    setWaiting(0);
  };
  // 401: the sign-in ended. 403: the approval was taken back, so ask what this phone is now.
  const failed = (e) => {
    if (e.status === 401) { setNote(errorText(e)); forget(); }
    else if (e.status === 403 && (e.code === "wait" || e.code === "refused")) check();
  };
  const check = () => {
    if (!s) return;
    setProblem(null);
    s.state().then(setMe, (e) => (e.status === 401 ? failed(e) : setProblem(errorText(e))));
  };
  useEffect(check, [s]);

  // Devices that wait, while the app is open: the number on the shield and on the app's tile.
  const approver = !!(s && me && me.state === "ok" && me.managed && me.admin);
  useEffect(() => {
    if (!approver) return undefined;
    const look = () => s.devices().then((d) => {
      const n = d.list.filter((x) => x.state === "wait").length;
      setWaiting(n);
      api.badge.set(n).catch(() => {});
    }, failed);
    look();
    const timer = setInterval(look, EVERY_MS);
    return () => clearInterval(timer);
  }, [approver, s, version]);

  const signedIn = (x) => {
    setNote(null);
    setSession(x);
    const { token, ...rest } = x;
    Promise.all([api.secrets.set("token", token), api.secrets.set("session", JSON.stringify(rest))])
      .catch(() => api.alert(tr("הטלפון לא שמר את הכניסה, אז תצטרך להיכנס שוב בפעם הבאה.")));
  };
  const signOut = () => { s.signOut(); forget(); };
  const askSignOut = () => setAsk({ title: tr("לצאת מהשרת בטלפון הזה?"), yes: tr("יציאה"), act: signOut });

  let body;
  if (session === undefined || (session && !me && !problem)) {
    body = <ActivityIndicator color={C.accent} size="large" style={{ marginTop: 160 }} />;
  } else if (!session) {
    body = <SignIn device={device} note={note} address={address} onAddress={setAddress} onDone={signedIn} />;
  } else if (!me) {
    body = <View style={{ flex: 1, justifyContent: "center" }}><Problem text={problem} onRetry={check} /></View>;
  } else if (me.state !== "ok") {
    body = <Waiting s={s} state={me.state} onState={setMe} onSignOut={signOut} onError={failed} />;
  } else {
    const shared = { s, me, version, waiting, failed, askSignOut, touched: () => setVersion((v) => v + 1) };
    body = (
      <Shared.Provider value={shared}>
        <Stack header={false} screenStyle={{ backgroundColor: C.bg }} style={{ flex: 1 }}
          screens={{ home: Home, course: Course, subject: Subject, lesson: Lesson, devices: Devices }} />
      </Shared.Provider>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {body}
      <Ask ask={ask} onClose={() => setAsk(null)} />
    </View>
  );
}
