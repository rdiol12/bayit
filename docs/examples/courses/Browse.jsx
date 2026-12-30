import { View, Text, ScrollView, Pressable, useWindowDimensions } from "react-native";
import { api } from "salaryapp";
import { C, Head, Title, IconButton, State, Bar, Picture, Tick, useShared, useLoad, lessonsCount, progressText, minutes, errorText } from "./parts";
import Files from "./Files";
import { tr } from "./words";

const page = { paddingHorizontal: 16, paddingBottom: 50 };

/** All the courses, with what was started on top. */
export function Home({ nav }) {
  const { s, version, me, waiting, askSignOut } = useShared();
  const { width } = useWindowDimensions();
  const courses = useLoad(() => s.courses(), [s, version]);
  const next = useLoad(() => s.next(), [s, version]);
  const col = (width - 32 - 14) / 2;
  return (
    <ScrollView>
      <Head title={tr("קורסים")} nav={nav} right={[
        me.managed && me.admin ? <IconButton key="d" icon="shield-checkmark" label={tr("מכשירים")} count={waiting} onPress={() => nav.push("devices")} /> : null,
        <IconButton key="o" icon="log-out-outline" label={tr("יציאה")} onPress={askSignOut} />,
      ]} />
      <View style={page}>
        {next.data && next.data.length ? (
          <View style={{ marginBottom: 26 }}>
            <Title>{tr("להמשיך לצפות")}</Title>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              {next.data.map((l) => (
                <Pressable key={l.id} style={{ width: 236, gap: 7 }} accessibilityRole="button" onPress={() => nav.push("lesson", { id: l.id, course: l.courseId, subject: l.subjectId })}>
                  <View>
                    <Picture uri={s.image(l.id, l.tag, 480)} name={l.name} ratio={16 / 9} />
                    <Bar value={l.part} style={{ position: "absolute", bottom: 8, left: 10, right: 10 }} />
                  </View>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: "600" }}>{l.name}</Text>
                  <Text style={{ color: C.dim, fontSize: 13 }}>{l.course}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
        <State load={courses} empty={tr("אין עדיין קורסים בשרת.")}>
          <Title>{tr("כל הקורסים")}</Title>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 22 }}>
            {(courses.data || []).map((c) => (
              <Pressable key={c.id} style={{ width: col, gap: 8 }} accessibilityRole="button" onPress={() => nav.push("course", { id: c.id, name: c.name, tag: c.tag })}>
                <Picture uri={s.image(c.id, c.tag, 500)} name={c.name} ratio={2 / 3} />
                <Text style={{ color: C.text, fontSize: 16, fontWeight: "700" }}>{c.name}</Text>
                <Text style={{ color: C.dim, fontSize: 13 }}>{progressText(c.count, c.left)}</Text>
              </Pressable>
            ))}
          </View>
        </State>
      </View>
    </ScrollView>
  );
}

/** One course: its subjects, and its files. */
export function Course({ nav, params }) {
  const { s, version } = useShared();
  const load = useLoad(() => s.subjects(params.id), [s, version, params.id]);
  const list = load.data || [];
  const total = list.reduce((n, x) => n + x.count, 0);
  return (
    <ScrollView>
      <Head title={params.name} sub={total ? lessonsCount(total) : null} nav={nav} />
      <View style={page}>
        <State load={load} empty={tr("אין עדיין שיעורים.")}>
          <View style={{ backgroundColor: C.card, borderRadius: 18, paddingHorizontal: 16 }}>
            {list.map((x, i) => (
              <Pressable key={x.id} accessibilityRole="button" onPress={() => nav.push("subject", { id: x.id, name: x.name, course: params.id, courseName: params.name })}
                style={{ paddingVertical: 15, gap: 7, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
                <Text style={{ color: C.text, fontSize: 17, fontWeight: "600" }}>{x.name}</Text>
                <Text style={{ color: x.left === 0 && x.count ? C.ok : C.dim, fontSize: 14 }}>{progressText(x.count, x.left)}</Text>
                <Bar value={x.count && x.left != null && x.left > 0 ? (x.count - x.left) / x.count : 0} />
              </Pressable>
            ))}
          </View>
        </State>
        <Files id={params.id} />
      </View>
    </ScrollView>
  );
}

/** One subject: its lessons in order, and its files. */
export function Subject({ nav, params }) {
  const { s, version, touched } = useShared();
  const load = useLoad(() => s.lessons(params.course, params.id), [s, version, params.id]);
  return (
    <ScrollView>
      <Head title={params.name} sub={params.courseName} nav={nav} />
      <View style={page}>
        <State load={load} empty={tr("אין עדיין שיעורים.")}>
          <Lessons list={load.data || []} onOpen={(l) => nav.push("lesson", { id: l.id, course: params.course, subject: params.id })}
            onDone={(l, on) => s.setDone(l.id, on).then(touched, (e) => api.alert(errorText(e)))} />
        </State>
        <Files id={params.id} />
      </View>
    </ScrollView>
  );
}

export function Lessons({ list, now, onOpen, onDone }) {
  const { s } = useShared();
  return (
    <View style={{ gap: 14 }}>
      {list.map((l) => (
        <View key={l.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable onPress={() => onOpen(l)} accessibilityRole="button" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 124 }}>
              <Picture uri={s.image(l.id, l.tag, 320)} name={l.name} ratio={16 / 9} radius={10} />
              <Bar value={l.part} style={{ position: "absolute", bottom: 5, left: 6, right: 6 }} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: l.id === now ? C.accent : C.text, fontSize: 15, fontWeight: "600" }}>{l.name}</Text>
              {l.length ? <Text style={{ color: C.dim, fontSize: 13 }}>{minutes(l.length)}</Text> : null}
            </View>
          </Pressable>
          <Tick on={l.done} label={tr("סימון כנצפה")} onPress={() => { api.haptic("light"); onDone(l, !l.done); }} />
        </View>
      ))}
    </View>
  );
}
