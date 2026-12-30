import { useEffect, useState } from "react";
import { View, Text, TextInput, ScrollView, ActivityIndicator } from "react-native";
import { Icon } from "salaryapp";
import { signIn, cleanAddress, deviceName } from "./server";
import { C, Button, errorText } from "./parts";
import { tr } from "./words";

const field = { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13, color: C.text, fontSize: 17 };

function Field({ label, ltr, ...props }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: C.dim, fontSize: 14 }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={C.dim} autoCapitalize="none" autoCorrect={false} style={[field, ltr ? { textAlign: "left", writingDirection: "ltr" } : null]} {...props} />
    </View>
  );
}

export default function SignIn({ device, note, address, onAddress, onDone }) {
  const [server, setServer] = useState(address || "");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const go = async () => {
    const url = cleanAddress(server);
    if (!url) return setError(tr("הכתובת צריכה להתחיל ב-https"));
    setBusy(true);
    setError(null);
    try {
      const session = await signIn(url, device, name.trim(), password);
      setPassword("");
      onAddress(url);
      onDone(session);
    } catch (e) {
      setBusy(false);
      setError(e.status === 400 || e.status === 401 ? tr("שם המשתמש או הסיסמה לא נכונים") : e.status === 404 ? tr("אין בכתובת הזו שרת Jellyfin") : errorText(e));
    }
  };

  return (
    <ScrollView automaticallyAdjustKeyboardInsets style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, paddingTop: 64, gap: 16 }}>
      <Icon name="school" size={46} color={C.accent} />
      <View style={{ gap: 4 }}>
        <Text style={{ color: C.text, fontSize: 32, fontWeight: "800" }}>{tr("קורסים")}</Text>
        <Text style={{ color: C.dim, fontSize: 16 }}>{tr("הקורסים מהשרת שלך")}</Text>
      </View>
      {note ? <Text style={{ color: C.accent, fontSize: 15 }}>{note}</Text> : null}
      <Field label={tr("כתובת השרת")} ltr value={server} onChangeText={setServer} keyboardType="url" textContentType="URL" placeholder="https://" />
      <Field label={tr("שם משתמש")} value={name} onChangeText={setName} textContentType="username" autoComplete="username" />
      <Field label={tr("סיסמה")} value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="current-password" onSubmitEditing={go} />
      {error ? <Text style={{ color: C.bad, fontSize: 15 }}>{error}</Text> : null}
      <Button title={busy ? tr("נכנס…") : tr("כניסה")} onPress={go} disabled={busy || !server.trim() || !name.trim()} />
      <Text style={{ color: C.dim, fontSize: 13, lineHeight: 19 }}>{tr("הסיסמה לא נשמרת. הכניסה נשמרת מוצפנת בטלפון הזה בלבד.")}</Text>
    </ScrollView>
  );
}

/** Signed in, but the server's owner hasn't approved this phone yet (or refused it). */
export function Waiting({ s, state, onState, onSignOut, onError }) {
  const [problem, setProblem] = useState(null);
  useEffect(() => {
    let gone = false;
    let timer;
    const look = () => s.state().then(
      (x) => { if (!gone) { setProblem(null); onState(x); } },
      (e) => { if (!gone) { setProblem(errorText(e)); onError(e); } },
    ).then(() => { if (!gone) timer = setTimeout(look, 5000); });
    timer = setTimeout(look, 5000);
    return () => { gone = true; clearTimeout(timer); };
  }, [s]);
  const blocked = state === "no";
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 28, gap: 16 }}>
      {blocked ? <Icon name="lock-closed" size={44} color={C.bad} /> : <ActivityIndicator size="large" color={C.accent} style={{ alignSelf: "flex-start" }} />}
      <Text style={{ color: C.text, fontSize: 26, fontWeight: "800" }}>{blocked ? tr("המכשיר הזה נחסם") : tr("מחכה לאישור שלך")}</Text>
      <Text style={{ color: C.dim, fontSize: 16, lineHeight: 23 }}>
        {blocked ? tr("אפשר לשחרר את החסימה מדף האישורים, במכשיר מאושר.") : tr("פתח את דף האישורים במכשיר שכבר אושר, ואשר שם את המכשיר {0}. המסך הזה יתעדכן לבד.", `${deviceName} · Bayit`)}
      </Text>
      {problem ? <Text style={{ color: C.bad, fontSize: 15 }}>{problem}</Text> : null}
      <Button title={tr("יציאה")} kind="quiet" style={{ alignSelf: "flex-start" }} onPress={onSignOut} />
    </View>
  );
}
