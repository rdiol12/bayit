import { useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { api, Video } from "salaryapp";
import { C, Head, Button, State, Title, useShared, useLoad, errorText } from "./parts";
import { Lessons } from "./Browse";
import Files from "./Files";
import { tr } from "./words";

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];

/** A lesson playing, with its files and the rest of its subject. */
export default function Lesson({ nav, params }) {
  const { s, version, touched } = useShared();
  const [id, setId] = useState(params.id);
  const [reading, setReading] = useState(false);
  const load = useLoad(() => s.lessons(params.course, params.subject), [s, version, params.subject]);
  const list = load.data || [];
  const at = list.findIndex((l) => l.id === id);
  const l = list[at];
  const go = (x) => { if (x) { setReading(false); setId(x.id); } };

  return (
    <ScrollView>
      <Head title={l ? l.name : ""} sub={l ? l.course : null} nav={nav} />
      <State load={load}>
        {l ? <Player key={l.id} lesson={l} reading={reading} /> : null}
        <View style={{ paddingHorizontal: 16, paddingBottom: 50 }}>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
            <Button title={tr("השיעור הקודם")} kind="quiet" style={{ flex: 1 }} disabled={at <= 0} onPress={() => go(list[at - 1])} />
            <Button title={tr("השיעור הבא")} style={{ flex: 1 }} disabled={at < 0 || at >= list.length - 1} onPress={() => go(list[at + 1])} />
          </View>
          {l ? <Files key={l.id} id={l.id} onOpen={setReading} /> : null}
          <View style={{ height: 26 }} />
          <Title>{tr("כל השיעורים")}</Title>
          <Lessons list={list} now={id} onOpen={go} onDone={(x, on) => s.setDone(x.id, on).then(touched, (e) => api.alert(errorText(e)))} />
        </View>
      </State>
    </ScrollView>
  );
}

function Player({ lesson, reading }) {
  const { s, touched } = useShared();
  const [source, setSource] = useState(null);
  const [error, setError] = useState(null);
  const [rate, setRate] = useState(1);
  const [wide, setWide] = useState(false);
  // Where it is now. Not state: it changes every few seconds and nothing on screen shows it.
  const now = useRef({ position: lesson.at, playing: false, source: null, started: false, sentAt: 0 });

  const begin = (converted) => {
    setError(null);
    setSource(null);
    s.play(lesson.id, converted).then((p) => {
      if (now.current.gone) return;
      now.current.source = p;
      setSource(p);
    }, (e) => now.current.gone || setError(errorText(e)));
  };
  const stop = () => {
    const n = now.current;
    if (!n.started) return Promise.resolve();
    n.started = false;
    return s.report("/Stopped", n.source, n.position, true).catch(() => {});
  };
  useEffect(() => {
    // React may run an effect's cleanup and start it again: the ref lives on.
    now.current.gone = false;
    begin(false);
    return () => {
      now.current.gone = true;
      // The other screens show how far it got, once the server knows.
      if (now.current.started) stop().then(touched);
    };
  }, []);

  const progress = ({ position, playing }) => {
    const n = now.current;
    const changed = n.playing !== playing;
    n.position = position;
    n.playing = playing;
    if (!n.started) {
      if (!playing) return;
      n.started = true;
      n.sentAt = Date.now();
      s.report("", n.source, position, false).catch(() => {});
    } else if (changed || Date.now() - n.sentAt > 9000) {
      n.sentAt = Date.now();
      s.report("/Progress", n.source, position, !playing).catch(() => {});
    }
  };
  const failed = (why) => {
    // The phone couldn't play the file as it is: once more, converted by the server.
    if (source && source.direct) return stop().then(() => now.current.gone || begin(true));
    setError(tr("השיעור לא מתנגן ({0})", String(why || "").slice(0, 120)));
  };

  return (
    <View>
      {error ? (
        <View style={{ aspectRatio: 16 / 9, backgroundColor: "#000", alignItems: "center", justifyContent: "center", gap: 12, padding: 16 }}>
          <Text style={{ color: C.text, textAlign: "center" }}>{error}</Text>
          <Button title={tr("לנסות שוב")} kind="quiet" onPress={() => begin(false)} />
        </View>
      ) : source ? (
        <Video
          source={{ uri: source.uri, headers: source.headers }}
          title={lesson.name}
          startAt={now.current.position}
          paused={reading}
          rate={rate}
          wide={wide}
          onWideChange={() => setWide(false)}
          onProgress={progress}
          onEnd={() => { now.current.position = lesson.length || now.current.position; stop().then(touched); }}
          onError={failed}
          style={{ width: "100%", aspectRatio: 16 / 9 }}
        />
      ) : (
        <View style={{ aspectRatio: 16 / 9, backgroundColor: "#000", alignItems: "center", justifyContent: "center", gap: 10 }}>
          <ActivityIndicator color={C.accent} size="large" />
          <Text style={{ color: C.dim }}>{tr("מכין את הווידאו…")}</Text>
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
        <Text style={{ color: C.dim, fontSize: 14 }}>{tr("מהירות")}</Text>
        {SPEEDS.map((x) => (
          <Pressable key={x} onPress={() => setRate(x)} accessibilityRole="button" accessibilityState={{ selected: rate === x }}
            style={{ minWidth: 44, minHeight: 36, borderRadius: 12, paddingHorizontal: 8, alignItems: "center", justifyContent: "center", backgroundColor: rate === x ? C.accent : C.raised }}>
            <Text style={{ color: rate === x ? C.onAccent : C.text, fontSize: 14, fontWeight: "700" }}>{x}×</Text>
          </Pressable>
        ))}
        {source && !error ? <Button title={tr("מסך רחב")} icon="expand" kind="quiet" style={{ minHeight: 36, paddingVertical: 6 }} onPress={() => setWide(true)} /> : null}
      </View>
    </View>
  );
}
