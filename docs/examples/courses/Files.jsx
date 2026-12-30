import { useEffect, useState } from "react";
import { View, Text, Pressable, Modal, ActivityIndicator, Platform } from "react-native";
import { api, Icon, WebPage } from "salaryapp";
import { C, Title, Tick, Problem, useShared, errorText } from "./parts";
import { tr } from "./words";

const KIND = {
  page: { icon: "document-text", text: "דף או משימה" },
  pdf: { icon: "reader", text: "PDF" },
  file: { icon: "attach", text: "קובץ" },
};

/** The assignments and files of a course, a subject or a lesson. onOpen(true) while one covers the screen. */
export default function Files({ id, onOpen }) {
  const { s, version } = useShared();
  const [found, setFound] = useState(null);
  const [open, setOpen] = useState(null);
  const [marks, setMarks] = useState({});

  useEffect(() => {
    let gone = false;
    setMarks({});
    // No files, or a server without this part: the screen is the same without the list.
    s.files(id).then((f) => gone || setFound(f), () => gone || setFound(null));
    return () => { gone = true; };
  }, [id, version]);

  const show = (f) => { setOpen(f); onOpen?.(!!f); };
  const press = async (f) => {
    // Files the phone can't show here open in its browser, which knows how to save them.
    if (f.kind === "page" || (f.kind === "pdf" && Platform.OS === "ios")) return show(f);
    try {
      const d = await s.files(id);
      if (d) api.openUrl(s.fileUrl(d, f.path));
    } catch (e) { api.alert(errorText(e)); }
  };
  const mark = (f, on) => {
    setMarks((m) => ({ ...m, [f.path]: on }));
    api.haptic("light");
    s.fileDone(found.dir, f.path, on).catch((e) => { setMarks((m) => ({ ...m, [f.path]: !on })); api.alert(errorText(e)); });
  };

  if (!found) return null;
  return (
    <View style={{ marginTop: 26 }}>
      <Title>{tr("משימות וקבצים")}</Title>
      {found.groups.map((g) => (
        <View key={g.name} style={{ marginBottom: 14 }}>
          {found.groups.length > 1 ? <Text style={{ color: C.dim, fontSize: 14, marginBottom: 6 }}>{g.name}</Text> : null}
          <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 14 }}>
            {g.files.map((f, i) => {
              const done = marks[f.path] ?? f.done;
              const kind = KIND[f.kind] || KIND.file;
              return (
                <View key={f.path} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
                  <Tick on={done} label={tr("סימון כבוצע")} onPress={() => mark(f, !done)} />
                  <Pressable onPress={() => press(f)} accessibilityRole="button" style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 13 }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: C.text, fontSize: 16 }}>{f.name}</Text>
                      <Text style={{ color: C.dim, fontSize: 13 }}>{tr(kind.text)}</Text>
                    </View>
                    <Icon name={kind.icon} size={20} color={C.dim} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ))}
      <Viewer id={id} file={open} onClose={() => show(null)} />
    </View>
  );
}

function Viewer({ id, file, onClose }) {
  const { s } = useShared();
  const [at, setAt] = useState(null); // { url, dir }
  const [error, setError] = useState(null);
  const [shown, setShown] = useState(false);
  const path = file ? file.path : null;

  // The address holds a ticket for a few hours, so it is asked for each time.
  const load = () => {
    setAt(null); setError(null); setShown(false);
    if (!path) return;
    s.files(id).then((d) => (d ? setAt({ url: s.fileUrl(d, path), dir: d.dir }) : setError(tr("הקובץ לא נפתח"))), (e) => setError(errorText(e)));
  };
  useEffect(load, [path]);

  // What a page saves (answers, progress) goes to the server, like in the browser.
  const message = (text) => {
    let m;
    try { m = JSON.parse(text); } catch { return; }
    if (!at || !m || typeof m.saved !== "object" || !m.saved) return;
    s.fileAnswers(at.dir, String(m.scope), m.saved).catch(() => {});
  };

  return (
    <Modal visible={!!file} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: 54 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text style={{ flex: 1, color: C.text, fontSize: 17, fontWeight: "700" }}>{file ? file.name : ""}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button"><Text style={{ color: C.accent, fontSize: 17, fontWeight: "700" }}>{tr("סגירה")}</Text></Pressable>
        </View>
        {error ? <Problem text={error} onRetry={load} /> : at ? (
          <WebPage uri={at.url} boxed={!!file && file.kind === "page"} onMessage={message} onLoad={() => setShown(true)} onError={() => setError(tr("הקובץ לא נפתח"))} style={{ flex: 1 }} />
        ) : null}
        {!error && !shown ? <ActivityIndicator color={C.accent} size="large" style={{ position: "absolute", top: 180, alignSelf: "center" }} /> : null}
      </View>
    </Modal>
  );
}
