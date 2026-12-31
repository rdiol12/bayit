/**
 * "Mine" in the store: joining and signing in, the apps the user uploaded,
 * uploading one, and the account itself.
 */
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, View } from "react-native";
import Text from "../../shared/i18n/Text";
import { t } from "../../shared/i18n";
import { darkTheme as T } from "../../shared/theme.js";
import { ask } from "./client.js";
import { packApp, printOf, secretsIn } from "./pack.js";
import { Button, Counts, Field, Row, styles, Tile } from "./parts.js";

const PASSWORD = { ltr: true, secureTextEntry: true, autoCapitalize: "none", autoCorrect: false };
const NAME = { ltr: true, autoCapitalize: "none", autoCorrect: false, maxLength: 20, textContentType: "username", autoComplete: "username" };

const sure = (title, text, action, run) =>
  Alert.alert(title, text, [
    { text: t("ביטול"), style: "cancel" },
    { text: action, style: "destructive", onPress: run },
  ]);

/** The code that opens the account when the password is forgotten: shown once. */
function RecoveryCode({ code, onDone }) {
  const [copied, setCopied] = useState(false);
  return (
    <ScrollView contentContainerStyle={styles.body} testID="store-recovery">
      <Text style={styles.big}>{t("קוד השחזור שלך")}</Text>
      <Text style={styles.text}>{t("אם תשכחו את הסיסמה, רק הקוד הזה פותח את החשבון. החנות לא מבקשת מייל, ולכן אי אפשר לשלוח אותו שוב. שמרו אותו במקום בטוח.")}</Text>
      <View style={[styles.card, { padding: 18 }]}>
        <Text style={styles.code} selectable>{code}</Text>
      </View>
      <Button
        quiet
        icon="copy-outline"
        label={copied ? t("הועתק") : t("העתקה")}
        onPress={async () => {
          await require("expo-clipboard").setStringAsync(code);
          setCopied(true);
        }}
      />
      <Button label={t("שמרתי את הקוד")} onPress={onDone} testID="store-recovery-done" />
    </ScrollView>
  );
}

function SignIn({ address, onDone, onAddress }) {
  const [mode, setMode] = useState("login"); // login | join | forgot
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { name: name.trim(), password, ...(mode === "forgot" ? { code } : {}) };
      onDone(await ask(address, { login: "/v1/login", join: "/v1/register", forgot: "/v1/recover" }[mode], { body }));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  const to = (next) => () => {
    setMode(next);
    setError(null);
  };
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID={`store-${mode}`}>
      <Text style={styles.big}>{mode === "join" ? t("הרשמה לחנות") : mode === "forgot" ? t("סיסמה חדשה") : t("כניסה לחנות")}</Text>
      <Text style={styles.text}>
        {mode === "join"
          ? t("צריך חשבון כדי להוסיף אפליקציות ולהעלות. שם המשתמש גלוי לכולם: הוא מופיע על כל אפליקציה שתעלו. החנות שומרת את השם, טביעה של הסיסמה שאי אפשר לקרוא ממנה את הסיסמה, מה שהעליתם, וספירה של הורדות ולייקים בלי השמות.")
          : mode === "forgot"
            ? t("כותבים את קוד השחזור שקיבלתם בהרשמה ובוחרים סיסמה חדשה. מי שאיבד גם אותו מבקש קוד ממנהל החנות.")
            : t("הסיסמה לא נשמרת בטלפון. ההתחברות נשמרת בו מוצפנת, עד שתתנתקו.")}
      </Text>
      <Field label={t("שם משתמש")} hint={mode === "join" ? t("3 עד 20 אותיות באנגלית, ספרות או קו תחתון. גלוי לכולם.") : undefined} {...NAME} value={name} onChangeText={setName} testID="store-name" />
      {mode === "forgot" ? <Field label={t("קוד השחזור")} ltr autoCapitalize="none" autoCorrect={false} value={code} onChangeText={setCode} testID="store-code" /> : null}
      <Field
        label={mode === "login" ? t("סיסמה") : t("סיסמה חדשה")}
        hint={mode === "login" ? undefined : t("10 תווים לפחות. כדאי סיסמה שלא משמשת אתכם במקום אחר.")}
        {...PASSWORD}
        textContentType={mode === "login" ? "password" : "newPassword"}
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={() => name && password && !busy && go()}
        testID="store-password"
      />
      {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
      <Button label={mode === "join" ? t("הרשמה") : mode === "forgot" ? t("שמירה וכניסה") : t("כניסה")} busy={busy} onPress={name && password ? go : undefined} testID="store-go" />
      {mode === "login" ? (
        <>
          <Button quiet label={t("אין לי חשבון, הרשמה")} onPress={to("join")} testID="store-to-join" />
          <Button quiet label={t("שכחתי את הסיסמה")} onPress={to("forgot")} testID="store-to-forgot" />
        </>
      ) : (
        <Button quiet label={t("יש לי חשבון, כניסה")} onPress={to("login")} testID="store-to-login" />
      )}
      <Row icon="link-outline" label={t("כתובת החנות")} sub={address} onPress={onAddress} last />
    </ScrollView>
  );
}

/** Uploading an app, or a new version of one that is already in the store. */
function Upload({ app, entry, address, session, onDone, onCancel, onSignedOut }) {
  const [about, setAbout] = useState(entry?.about || "");
  const [guide, setGuide] = useState(entry?.guide || "");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { packed, secrets, kb } = useMemo(() => {
    const p = packApp(app);
    return { packed: p, secrets: secretsIn(app), kb: Math.max(1, Math.round(JSON.stringify(p.file).length / 1024)) };
  }, [app]);
  const others = app.store?.by && app.store.by !== session.name && !entry;
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await ask(address, entry ? `/v1/apps/${entry.id}/versions` : "/v1/apps", { token: session.token, seconds: 90, body: { about: about.replace(/\s+/g, " ").trim(), guide, notes, file: packed.file } });
      onDone(r);
    } catch (e) {
      if (e.code === "sign_in") return onSignedOut();
      setError(e.message);
      setBusy(false);
    }
  };
  const press = () =>
    secrets.length
      ? sure(t("להעלות בכל זאת?"), t("הקוד יהיה גלוי לכולם, ונראה שיש בו סיסמה או מפתח: {0}", secrets.slice(0, 5).map((s) => `${s.file}:${s.line}`).join(", ")), t("העלאה"), send)
      : send();
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="store-upload">
      <View style={[styles.line, { gap: 14 }]}>
        <Tile app={app} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.big}>{app.name}</Text>
          <Text style={styles.small}>{t("{0} קובצי קוד, {1} KB", (app.modules || []).length + 1, kb)}</Text>
        </View>
      </View>
      <View style={styles.notice}>
        <Text style={styles.text}>{t("הקוד יהיה גלוי לכל מי שנרשם, עם השם {0}. מה שהאפליקציה שמרה, ההתחברויות וההרשאות נשארים בטלפון.", session.name)}</Text>
      </View>
      {secrets.length ? <Text style={styles.error}>{t("נראה שיש בקוד סיסמה או מפתח: {0}", secrets.map((s) => `${s.file}:${s.line}`).join(", "))}</Text> : null}
      {packed.pictures ? <Text style={styles.small}>{t("{0} תמונות מהטלפון לא יעלו עם האפליקציה.", packed.pictures)}</Text> : null}
      {others ? <Text style={styles.error}>{t("האפליקציה הזו הגיעה מהחנות, מאת {0}. כדאי להעלות רק אם מותר לכם לפרסם אותה.", app.store.by)}</Text> : null}
      <Field label={t("משפט אחד לרשימה")} value={about} onChangeText={setAbout} maxLength={160} placeholder={t("למשל: סופרת כוסות מים ומזכירה לשתות")} testID="store-about" />
      <Field label={t("מה זה ואיך משתמשים")} value={guide} onChangeText={setGuide} maxLength={4000} multiline placeholder={t("הסבר למי שפותח את האפליקציה בפעם הראשונה")} testID="store-guide" />
      {entry ? <Field label={t("מה חדש בגרסה הזו")} value={notes} onChangeText={setNotes} maxLength={500} multiline testID="store-notes" /> : null}
      {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
      <Button label={entry ? t("העלאת הגרסה") : t("העלאה לחנות")} icon="cloud-upload-outline" busy={busy} onPress={press} testID="store-send" />
      <Button quiet label={t("ביטול")} onPress={onCancel} />
    </ScrollView>
  );
}

/** A password asked again, before a change in the account. */
function PasswordPage({ kind, onRun, onCancel }) {
  const [password, setPassword] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const words = {
    password: [t("החלפת סיסמה"), t("שאר הטלפונים שמחוברים לחשבון יתנתקו, ותקבלו קוד שחזור חדש."), t("החלפה")],
    recovery: [t("קוד שחזור חדש"), t("הקוד הקודם יפסיק לעבוד."), t("קוד חדש")],
    remove: [t("מחיקת החשבון"), t("החשבון וכל האפליקציות שהעליתם יימחקו מהחנות מיד, ואי אפשר לבטל את זה. אצל מי שכבר הוסיף אותן הן נשארות. אף אחד לא יוכל להירשם שוב עם השם הזה."), t("מחיקה לתמיד")],
  }[kind];
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRun({ password, next });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <Text style={styles.big}>{words[0]}</Text>
      <Text style={styles.text}>{words[1]}</Text>
      <Field label={t("הסיסמה של עכשיו")} {...PASSWORD} textContentType="password" value={password} onChangeText={setPassword} testID="store-password" />
      {kind === "password" ? <Field label={t("סיסמה חדשה")} {...PASSWORD} textContentType="newPassword" value={next} onChangeText={setNext} testID="store-next" /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button danger={kind === "remove"} label={words[2]} busy={busy} onPress={password && (kind !== "password" || next) ? run : undefined} testID="store-confirm" />
      <Button quiet label={t("ביטול")} onPress={onCancel} />
    </ScrollView>
  );
}

const stateOf = (a) => {
  if (a.hidden !== null) return a.hidden ? t("הוסרה על ידי מנהל החנות: {0}", a.hidden) : t("הוסרה על ידי מנהל החנות");
  if (a.waiting) return a.version ? t("גרסה {0} מחכה לאישור", String(a.waiting)) : t("מחכה לאישור");
  if (a.refused) return a.version ? t("גרסה {0} לא אושרה", String(a.refused)) : t("לא אושרה");
  return t("בחנות, גרסה {0}", String(a.version));
};

export function Mine({ address, session, onSession, apps, onSaveApp, onOpen, onAddress }) {
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(null); // { code } | { pick, entry } | { upload, entry } | { kind } | { manage }
  const [again, setAgain] = useState(0);
  const token = session?.token;

  useEffect(() => {
    if (!token) return setMe(null);
    let live = true;
    setError(null);
    ask(address, "/v1/me", { token })
      .then((r) => live && setMe(r))
      .catch((e) => {
        if (!live) return;
        if (e.code === "sign_in") onSession(null);
        else setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [address, token, again]);

  if (page?.code) return <RecoveryCode code={page.code} onDone={() => setPage(null)} />;
  if (!session)
    return (
      <SignIn
        address={address}
        onAddress={onAddress}
        onDone={async (r) => {
          await onSession(r);
          setPage(r.recovery ? { code: r.recovery } : null);
        }}
      />
    );
  if (page?.upload)
    return (
      <Upload
        app={page.upload}
        entry={page.entry}
        address={address}
        session={session}
        onCancel={() => setPage(null)}
        onSignedOut={() => onSession(null)}
        onDone={(r) => {
          onSaveApp({ ...page.upload, store: { id: r.id, version: r.version, by: session.name, mine: true, print: printOf(page.upload) } });
          setPage(null);
          setAgain((n) => n + 1);
          Alert.alert(r.live ? t("{0} בחנות", page.upload.name) : t("{0} נשלחה", page.upload.name), r.live ? t("עכשיו כולם יכולים להוסיף אותה.") : t("היא תופיע בחנות אחרי שמנהל החנות יאשר אותה."));
        }}
      />
    );
  if (page?.pick)
    return (
      <ScrollView contentContainerStyle={styles.body} testID="store-pick">
        <Text style={styles.big}>{page.entry ? t("איזו אפליקציה היא הגרסה החדשה?") : t("מה להעלות?")}</Text>
        {apps.length ? (
          <View style={styles.card}>
            {apps.map((a, i) => (
              <Row key={a.id} label={`${a.emoji || "📱"}  ${a.name}`} onPress={() => setPage({ upload: a, entry: page.entry })} last={i === apps.length - 1} testID={`store-pick-${a.id}`} />
            ))}
          </View>
        ) : (
          <Text style={styles.text}>{t("עוד אין לך אפליקציות משלך. בונים או טוענים אחת ב\"האפליקציות שלי\".")}</Text>
        )}
        <Button quiet label={t("ביטול")} onPress={() => setPage(null)} />
      </ScrollView>
    );
  if (page?.kind)
    return (
      <PasswordPage
        kind={page.kind}
        onCancel={() => setPage(null)}
        onRun={async ({ password, next }) => {
          const path = { password: "/v1/password", recovery: "/v1/recovery", remove: "/v1/delete-account" }[page.kind];
          const r = await ask(address, path, { token, body: { password, next } });
          if (page.kind === "remove") {
            await onSession(null);
            setPage(null);
            Alert.alert(t("החשבון נמחק"));
          } else setPage({ code: r.recovery });
        }}
      />
    );

  const managed = page?.manage && me?.apps.find((a) => a.id === page.manage);
  if (managed) {
    const a = managed;
    const local = apps.find((x) => x.store?.id === a.id && x.store.mine);
    const remove = () =>
      sure(t("להסיר את {0} מהחנות?", a.name), t("העמוד, הספירות והגרסאות יימחקו. האפליקציה נשארת אצלך, ואצל מי שכבר הוסיף אותה."), t("הסרה"), async () => {
        try {
          await ask(address, `/v1/apps/${a.id}/remove`, { token, body: {} });
          if (local) {
            const { store, ...rest } = local;
            onSaveApp(rest);
          }
          setPage(null);
          setAgain((n) => n + 1);
        } catch (e) {
          Alert.alert(t("שגיאה"), e.message);
        }
      });
    return (
      <ScrollView contentContainerStyle={styles.body} testID="store-manage">
        <View style={[styles.line, { gap: 14 }]}>
          <Tile app={a} size={64} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.big}>{a.name}</Text>
            <Text style={styles.small}>{stateOf(a)}</Text>
          </View>
        </View>
        <View style={[styles.card, { padding: 14, gap: 6 }]}>
          <Text style={styles.text}>{t("הורדות: {0}", a.adds)}</Text>
          <Text style={styles.text}>{t("לייקים: {0}", a.likes)}</Text>
        </View>
        <View style={styles.card}>
          <Row icon="storefront-outline" label={t("העמוד בחנות")} onPress={() => onOpen(a.id)} />
          {a.hidden === null ? <Row icon="cloud-upload-outline" label={t("העלאת גרסה חדשה")} sub={t("כאן משנים גם את ההסבר")} onPress={() => setPage(local ? { upload: local, entry: a } : { pick: true, entry: a })} testID="store-new-version" /> : null}
          <Row icon="trash-outline" color={T.red} label={t("הסרה מהחנות")} onPress={remove} last testID="store-remove" />
        </View>
        <Button quiet label={t("חזרה")} onPress={() => setPage(null)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.body} testID="store-mine">
      <Text style={styles.big}>{session.name}</Text>
      <Button icon="cloud-upload-outline" label={t("העלאת אפליקציה")} onPress={() => setPage({ pick: true })} testID="store-new" />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.group}>{t("האפליקציות שהעליתי")}</Text>
      {!me && !error ? <ActivityIndicator color={T.accent} /> : null}
      {me ? (
        <View style={styles.card}>
          {me.apps.length ? (
            me.apps.map((a, i) => (
              <View key={a.id} style={i < me.apps.length - 1 ? styles.rowBorder : null}>
                <Row label={`${a.emoji}  ${a.name}`} sub={stateOf(a)} onPress={() => setPage({ manage: a.id })} last testID={`store-mine-${a.id}`} />
                <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}><Counts app={a} /></View>
              </View>
            ))
          ) : (
            <Row label={t("עוד לא העלית אפליקציה.")} last />
          )}
        </View>
      ) : null}
      <Text style={styles.group}>{t("החשבון")}</Text>
      <View style={styles.card}>
        <Row icon="key-outline" label={t("החלפת סיסמה")} onPress={() => setPage({ kind: "password" })} testID="store-change-password" />
        <Row icon="document-lock-outline" label={t("קוד שחזור חדש")} onPress={() => setPage({ kind: "recovery" })} testID="store-new-code" />
        <Row icon="link-outline" label={t("כתובת החנות")} sub={address} onPress={onAddress} />
        <Row icon="log-out-outline" label={t("התנתקות בטלפון הזה")} onPress={() => { ask(address, "/v1/logout", { token, body: {} }).catch(() => {}); onSession(null); }} testID="store-out" />
        <Row icon="phone-portrait-outline" label={t("התנתקות בכל הטלפונים")} onPress={() => sure(t("להתנתק בכל הטלפונים?"), "", t("התנתקות"), async () => {
          try {
            await ask(address, "/v1/logout", { token, body: { everywhere: true } });
            onSession(null);
          } catch (e) {
            Alert.alert(t("שגיאה"), e.message);
          }
        })} />
        <Row icon="trash-outline" color={T.red} label={t("מחיקת החשבון")} onPress={() => setPage({ kind: "remove" })} last testID="store-remove-account" />
      </View>
    </ScrollView>
  );
}
