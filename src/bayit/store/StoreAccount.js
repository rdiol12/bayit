/**
 * "Mine" in the store: joining and signing in, the apps the user uploaded,
 * uploading one, and the account itself.
 */
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Switch, View } from "react-native";
import Text from "../../shared/i18n/Text";
import { getLanguage, t } from "../../shared/i18n";
import { darkTheme as T } from "../../shared/theme.js";
import { importPicked, leftOut } from "../engine/importPicked.js";
import { pickTextFiles } from "../engine/miniAppFiles.js";
import { ask, MAX_SENT } from "./client.js";
import { envOf, packApp, printOf, secretsIn } from "./pack.js";
import { dropDownloads, withExactPackages, withOwnFiles } from "./ready.js";
import { Button, Counts, Field, Row, styles, Tile } from "./parts.js";

const PASSWORD = { ltr: true, secureTextEntry: true, autoCapitalize: "none", autoCorrect: false };
const NAME = { ltr: true, autoCapitalize: "none", autoCorrect: false, maxLength: 20, textContentType: "username", autoComplete: "username" };

const MAIL = { ltr: true, autoCapitalize: "none", autoCorrect: false, maxLength: 200, keyboardType: "email-address", textContentType: "emailAddress", autoComplete: "email" };
const CODE = { ltr: true, autoCapitalize: "none", autoCorrect: false, maxLength: 40 };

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
      <Text style={styles.text}>{t("אם תשכחו את הסיסמה, הקוד הזה פותח את החשבון גם בלי מייל. הוא מוצג רק עכשיו, ואי אפשר לשלוח אותו שוב. שמרו אותו במקום בטוח.")}</Text>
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

/** Joining, signing in, and a forgotten password (forgot: asking for a code by mail; code: using one). */
function SignIn({ address, onDone }) {
  const [mode, setMode] = useState("login"); // login | join | forgot | code
  const [store, setStore] = useState({ mail: false, signups: true });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [invited, setInvited] = useState(false);
  const [invite, setInvite] = useState("");
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    let live = true;
    ask(address, "/v1/info").then((r) => live && setStore({ mail: r.mail === true, signups: r.signups !== false }), () => {});
    return () => {
      live = false;
    };
  }, [address]);
  const to = (next, said = null) => {
    setMode(next);
    setError(null);
    setNote(said);
    setBusy(false);
  };
  const byInvite = invited || !store.signups;
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const lang = getLanguage();
      if (mode === "forgot") {
        await ask(address, "/v1/forgot", { body: { who: name.trim(), lang } });
        // The store answers the same for everybody, so this can't say more.
        if (name.includes("@")) setName("");
        setPassword("");
        return to("code", t("אם יש חשבון כזה עם מייל מאושר, נשלח אליו קוד עכשיו. הוא טוב לחצי שעה. כדאי לבדוק גם בספאם."));
      }
      const body = { name: name.trim(), password, lang };
      if (mode === "code") body.code = code;
      if (mode === "join" && store.mail && email.trim()) body.email = email.trim();
      if (mode === "join" && byInvite) body.invite = invite.trim();
      return onDone(await ask(address, { login: "/v1/login", join: "/v1/register", code: "/v1/recover" }[mode], { body }));
    } catch (e) {
      setError(e.message);
      return setBusy(false);
    }
  };
  const full = mode === "forgot" ? name.trim() : name && password && (mode !== "code" || code) && (mode !== "join" || !byInvite || invite);
  const text = {
    login: [t("כניסה לחנות"), t("הסיסמה לא נשמרת בטלפון. ההתחברות נשמרת בו מוצפנת, עד שתתנתקו."), t("כניסה")],
    join: [
      t("הרשמה לחנות"),
      `${t("צריך חשבון כדי להוסיף אפליקציות ולהעלות. שם המשתמש גלוי לכולם: הוא מופיע על כל אפליקציה שתעלו.")} ${t("החנות שומרת את השם, טביעה של הסיסמה שאי אפשר לקרוא ממנה את הסיסמה, את המייל אם נתתם, ומה שהעליתם. הורדות, לייקים ושימוש נספרים לפי יום, בלי שמות.")}`,
      t("הרשמה"),
    ],
    forgot: [t("שכחתי את הסיסמה"), t("נשלח קוד למייל שמחובר לחשבון, ואיתו בוחרים סיסמה חדשה."), t("שליחת קוד למייל")],
    code: [t("סיסמה חדשה"), note || t("כותבים את קוד השחזור שקיבלתם בהרשמה ובוחרים סיסמה חדשה. מי שאיבד גם אותו מבקש קוד ממנהל החנות."), t("שמירה וכניסה")],
  }[mode];
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID={`store-${mode === "code" ? "recover" : mode}`}>
      <Text style={styles.big}>{text[0]}</Text>
      <Text style={styles.text}>{text[1]}</Text>
      <Field
        label={mode === "forgot" ? t("שם משתמש או מייל") : t("שם משתמש")}
        hint={mode === "join" ? t("3 עד 20 אותיות באנגלית, ספרות או קו תחתון. גלוי לכולם.") : undefined}
        {...NAME}
        maxLength={mode === "forgot" ? 200 : 20}
        value={name}
        onChangeText={setName}
        testID="store-name"
      />
      {mode === "join" && store.mail ? (
        <Field label={t("מייל")} hint={t("לא חובה. הוא משמש רק כדי לבחור סיסמה חדשה אם תשכחו אותה, ואף אחד אחר לא רואה אותו.")} {...MAIL} value={email} onChangeText={setEmail} testID="store-email" />
      ) : null}
      {mode === "code" ? <Field label={note ? t("הקוד מהמייל") : t("קוד השחזור")} {...CODE} value={code} onChangeText={setCode} testID="store-code" /> : null}
      {mode === "forgot" ? null : (
        <Field
          label={mode === "login" ? t("סיסמה") : t("סיסמה חדשה")}
          hint={mode === "login" ? undefined : t("10 תווים לפחות. כדאי סיסמה שלא משמשת אתכם במקום אחר.")}
          {...PASSWORD}
          textContentType={mode === "login" ? "password" : "newPassword"}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => full && !busy && go()}
          testID="store-password"
        />
      )}
      {mode === "join" && byInvite ? <Field label={t("קוד הזמנה")} hint={store.signups ? undefined : t("כרגע נרשמים רק עם הזמנה ממנהל החנות.")} {...CODE} value={invite} onChangeText={setInvite} testID="store-invite" /> : null}
      {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
      <Button label={text[2]} busy={busy} onPress={full ? go : undefined} testID="store-go" />
      {mode === "login" ? (
        <>
          <Button quiet label={t("אין לי חשבון, הרשמה")} onPress={() => to("join")} testID="store-to-join" />
          <Button quiet label={t("שכחתי את הסיסמה")} onPress={() => to(store.mail ? "forgot" : "code")} testID="store-to-forgot" />
        </>
      ) : (
        <>
          {mode === "join" && !byInvite ? <Button quiet label={t("יש לי קוד הזמנה")} onPress={() => setInvited(true)} testID="store-to-invite" /> : null}
          {mode === "forgot" ? <Button quiet label={t("יש לי קוד שחזור")} onPress={() => to("code")} testID="store-to-code" /> : null}
          {mode === "code" && store.mail ? <Button quiet label={t("שליחת קוד למייל")} onPress={() => to("forgot")} testID="store-to-mail" /> : null}
          <Button quiet label={t("יש לי חשבון, כניסה")} onPress={() => to("login")} testID="store-to-login" />
        </>
      )}
    </ScrollView>
  );
}

/** The account's address: a code goes to it, and once it is entered here the address counts. sent: a code is already on its way there. */
function EmailPage({ address, token, sent, has, onDone, onCancel }) {
  const [to, setTo] = useState(sent || null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = (fn) => async () => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };
  const send = run(async () => {
    const r = await ask(address, "/v1/email", { token, seconds: 40, body: { email: email.trim(), password, lang: getLanguage() } });
    setPassword("");
    setCode("");
    setTo(r.sent);
  });
  const confirm = run(async () => {
    await ask(address, "/v1/email/confirm", { token, body: { code, lang: getLanguage() } });
    onDone(t("המייל מחובר"), t("אם תשכחו את הסיסמה, נשלח אליו קוד."));
  });
  const remove = run(async () => {
    await ask(address, "/v1/email", { token, body: { remove: true, password, lang: getLanguage() } });
    onDone(t("המייל הוסר"));
  });
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="store-email-page">
      <Text style={styles.big}>{to ? t("אישור המייל") : t("מייל לשחזור")}</Text>
      <Text style={styles.text}>{to ? t("שלחנו קוד אל {0}. כותבים אותו כאן, והמייל מחובר לחשבון. כדאי לבדוק גם בספאם.", to) : t("המייל משמש רק כדי לבחור סיסמה חדשה אם תשכחו אותה. אף אחד אחר לא רואה אותו, גם לא מנהל החנות.")}</Text>
      {to ? (
        <Field label={t("הקוד מהמייל")} {...CODE} value={code} onChangeText={setCode} testID="store-code" />
      ) : (
        <>
          <Field label={has ? t("מייל חדש") : t("מייל")} hint={has ? t("עכשיו מחובר: {0}", has) : undefined} {...MAIL} value={email} onChangeText={setEmail} testID="store-email" />
          <Field label={t("הסיסמה של עכשיו")} {...PASSWORD} textContentType="password" value={password} onChangeText={setPassword} testID="store-password" />
        </>
      )}
      {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
      {to ? <Button label={t("אישור")} busy={busy} onPress={code ? confirm : undefined} testID="store-confirm" /> : <Button label={t("שליחת קוד למייל")} busy={busy} onPress={email && password ? send : undefined} testID="store-send-code" />}
      {to ? <Button quiet label={t("לא הגיע, או שהמייל שגוי")} onPress={() => setTo(null)} testID="store-again" /> : null}
      {!to && has ? <Button quiet danger label={t("הסרת המייל")} onPress={password && !busy ? remove : undefined} testID="store-email-remove" /> : null}
      <Button quiet label={sent ? t("אחר כך") : t("ביטול")} onPress={onCancel} testID="store-later" />
    </ScrollView>
  );
}

/** For the store's owner: the mailbox that the store's letters go out from. */
function MailboxPage({ address, token, onCancel }) {
  const [mail, setMail] = useState(null);
  const [box, setBox] = useState({ host: "", port: "465", user: "", pass: "" });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    ask(address, "/v1/admin", { token }).then(
      (r) => setMail(r.mail || { can: false }),
      (e) => setError(e.message),
    );
  }, []);
  const save = async (key, body) => {
    setBusy(key);
    setError(null);
    try {
      const r = await ask(address, "/v1/admin/mail", { token, seconds: 60, body: { password, ...body } });
      setMail(r.mail);
      setBox((b) => ({ ...b, pass: "" }));
      setPassword("");
      Alert.alert(r.mail.on ? t("התיבה מחוברת") : t("התיבה נותקה"), r.mail.on ? t("החנות נכנסה אליה. מעכשיו אפשר לחבר מייל לחשבון.") : undefined);
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  };
  const field = (key) => ({ value: box[key], onChangeText: (v) => setBox((b) => ({ ...b, [key]: v })), testID: `store-box-${key}` });
  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="store-mailbox">
      <Text style={styles.big}>{t("שליחת מיילים מהחנות")}</Text>
      {mail?.can === false ? <Text style={styles.text}>{t("בשרת הזה אין עדיין שירות לשליחת מייל.")}</Text> : null}
      {mail?.can ? (
        <>
          <Text style={styles.text}>{mail.on ? t("המיילים יוצאים מ-{0}.", mail.from) : t("התיבה שממנה יוצאים הקודים לשחזור סיסמה. הסיסמה שלה נשמרת רק בשירות המייל שבשרת, ואי אפשר לקרוא אותה בחזרה.")}</Text>
          <Field label={t("שרת המייל היוצא (SMTP)")} ltr autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="smtp.example.com" {...field("host")} />
          <Field label={t("פורט")} hint={t("465, או 587")} ltr keyboardType="number-pad" maxLength={3} {...field("port")} />
          <Field label={t("כתובת התיבה")} {...MAIL} textContentType="none" autoComplete="off" {...field("user")} />
          <Field label={t("הסיסמה של התיבה")} {...PASSWORD} textContentType="oneTimeCode" autoComplete="off" {...field("pass")} />
          <Field label={t("הסיסמה שלך בחנות")} {...PASSWORD} textContentType="password" value={password} onChangeText={setPassword} testID="store-password" />
          {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
          <Button label={t("בדיקה ושמירה")} busy={busy === "save"} onPress={password && box.host && box.user && box.pass && !busy ? () => save("save", { box: { ...box, port: Number(box.port) || 0 } }) : undefined} testID="store-box-save" />
          {mail.on ? <Button quiet danger label={t("ניתוק התיבה")} busy={busy === "off"} onPress={password && !busy ? () => save("off", {}) : undefined} testID="store-box-off" /> : null}
        </>
      ) : error ? (
        <Text style={styles.error}>{error}</Text>
      ) : mail ? null : (
        <ActivityIndicator color={T.accent} />
      )}
      <Button quiet label={t("חזרה")} onPress={onCancel} testID="store-box-back" />
    </ScrollView>
  );
}

/**
 * Uploading an app, or a new version of one that is already in the store.
 * picked: what stayed out of the file it came from, when it isn't one of Bayit's apps ("" when nothing did).
 */
function Upload({ app, entry, picked, address, session, onKeep, onDone, onCancel, onSignedOut }) {
  const [about, setAbout] = useState(entry?.about || "");
  const [guide, setGuide] = useState(entry?.guide || "");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(null); // { app, failed, native }, when its packages and pictures are in place
  const [env, setEnv] = useState(false);
  const [again, setAgain] = useState(0);
  const fromFile = picked !== undefined;
  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      try {
        const r = await withExactPackages(app);
        const all = await withOwnFiles(r.app);
        if (!live) return;
        // Its exact packages are kept with the app too, when it is one of Bayit's.
        if (!fromFile && r.app !== app) onKeep(r.app);
        setReady({ ...r, app: all });
      } catch (e) {
        if (live) setError(String(e?.message || e));
      }
    })();
    return () => {
      live = false;
    };
  }, [app, again]);
  useEffect(() => () => void (fromFile && dropDownloads(app)), [app]);
  const whole = ready?.app || app;
  const envNames = envOf(app);
  const { packed, kb } = useMemo(() => {
    const p = packApp(whole, { env });
    return { packed: p, kb: Math.max(1, Math.round(JSON.stringify(p.file).length / 1024)) };
  }, [whole, env]);
  const secrets = useMemo(() => secretsIn(app), [app]);
  const big = kb * 1024 > MAX_SENT;
  const others = app.store?.by && app.store.by !== session.name && !entry;
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await ask(address, entry ? `/v1/apps/${entry.id}/versions` : "/v1/apps", { token: session.token, seconds: 90, body: { about: about.replace(/\s+/g, " ").trim(), guide, notes, file: packed.file } });
      onDone(r, whole);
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
          <Text style={styles.small}>{kb < 1024 ? t("{0} קובצי קוד, {1} KB", (app.modules || []).length + 1, kb) : t("{0} קובצי קוד, {1} MB", (app.modules || []).length + 1, (kb / 1024).toFixed(1))}</Text>
        </View>
      </View>
      <View style={styles.notice}>
        <Text style={styles.text}>{t("הקוד יהיה גלוי לכל מי שנרשם, עם השם {0}. מה שהאפליקציה שמרה, ההתחברויות וההרשאות נשארים בטלפון.", session.name)}</Text>
      </View>
      {secrets.length ? <Text style={styles.error}>{t("נראה שיש בקוד סיסמה או מפתח: {0}", secrets.map((s) => `${s.file}:${s.line}`).join(", "))}</Text> : null}
      {ready && packed.pictures ? <Text style={styles.small}>{t("{0} תמונות מהטלפון לא יעלו עם האפליקציה.", packed.pictures)}</Text> : null}
      {picked ? <Text style={styles.error} testID="store-left">{picked}</Text> : null}
      {ready?.failed.length ? <Text style={styles.error} testID="store-missing">{t("החבילות האלה לא נמצאו, ובלעדיהן היא אולי לא תעבוד אצל אחרים: {0}", ready.failed.join(", "))}</Text> : null}
      {ready?.native.length ? <Text style={styles.small}>{t("חבילות שצריכות גרסה של בית שנבנתה איתן: {0}", ready.native.join(", "))}</Text> : null}
      {envNames.length ? (
        <View style={styles.card}>
          <View style={[styles.row]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>{t("להעלות גם את הערכים מקובץ .env")}</Text>
              <Text style={styles.small}>{t("הם יהיו גלויים לכולם: {0}. בלעדיהם היא אולי לא תעבוד אצל אחרים.", envNames.join(", "))}</Text>
            </View>
            <Switch value={env} onValueChange={setEnv} trackColor={{ true: T.accent }} testID="store-env" />
          </View>
        </View>
      ) : null}
      {others ? <Text style={styles.error}>{t("האפליקציה הזו הגיעה מהחנות, מאת {0}. כדאי להעלות רק אם מותר לכם לפרסם אותה.", app.store.by)}</Text> : null}
      <Field label={t("משפט אחד לרשימה")} value={about} onChangeText={setAbout} maxLength={160} placeholder={t("למשל: סופרת כוסות מים ומזכירה לשתות")} testID="store-about" />
      <Field label={t("מה זה ואיך משתמשים")} value={guide} onChangeText={setGuide} maxLength={4000} multiline placeholder={t("הסבר למי שפותח את האפליקציה בפעם הראשונה")} testID="store-guide" />
      {entry ? <Field label={t("מה חדש בגרסה הזו")} value={notes} onChangeText={setNotes} maxLength={500} multiline testID="store-notes" /> : null}
      {big ? <Text style={styles.error} testID="store-big">{t("היא שוקלת {0} MB, והחנות לוקחת עד {1}. כדאי להקטין תמונות וצלילים.", (kb / 1024).toFixed(1), String(MAX_SENT / 1048576))}</Text> : null}
      {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
      {!ready && !error ? (
        <View style={[styles.line, { justifyContent: "center" }]}>
          <ActivityIndicator color={T.accent} />
          <Text style={styles.small}>{t("אוספים את כל מה שהיא צריכה: חבילות בגרסאות מדויקות ותמונות…")}</Text>
        </View>
      ) : null}
      {!ready && error ? (
        <Button quiet label={t("ניסיון נוסף")} icon="refresh" onPress={() => setAgain((n) => n + 1)} testID="store-again" />
      ) : (
        <Button label={entry ? t("העלאת הגרסה") : t("העלאה לחנות")} icon="cloud-upload-outline" busy={busy} onPress={ready && !big ? press : undefined} testID="store-send" />
      )}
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

/** Tells two apps with one name apart. */
const whence = (a) => (a.store?.mine ? t("העלית אותה, גרסה {0}", String(a.store.version)) : a.store ? t("מהחנות, מאת {0}", a.store.by) : undefined);

const stateOf = (a) => {
  if (a.hidden !== null) return a.hidden ? t("הוסרה על ידי מנהל החנות: {0}", a.hidden) : t("הוסרה על ידי מנהל החנות");
  if (a.waiting) return a.version ? t("גרסה {0} מחכה לאישור", String(a.waiting)) : t("מחכה לאישור");
  if (a.refused) return a.version ? t("גרסה {0} לא אושרה", String(a.refused)) : t("לא אושרה");
  return t("בחנות, גרסה {0}", String(a.version));
};

export function Mine({ address, session, onSession, apps, onSaveApp, onOpen }) {
  const [me, setMe] = useState(null);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(null); // { code, email } | { email } | { mailbox } | { pick, entry, from } | { upload, entry, picked } | { kind } | { manage }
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

  if (page?.code) return <RecoveryCode code={page.code} onDone={() => setPage(page.email ? { email: page.email } : null)} />;
  if (!session)
    return (
      <SignIn
        address={address}
        onDone={async (r) => {
          await onSession(r);
          setPage(r.recovery ? { code: r.recovery, email: r.email } : null);
        }}
      />
    );
  if (page?.email)
    return (
      <EmailPage
        address={address}
        token={token}
        sent={page.email === true ? null : page.email}
        has={me?.email}
        onCancel={() => setPage(null)}
        onDone={(title, text) => {
          setPage(null);
          setAgain((n) => n + 1);
          Alert.alert(title, text);
        }}
      />
    );
  if (page?.mailbox)
    return (
      <MailboxPage
        address={address}
        token={token}
        onCancel={() => {
          setPage(null);
          setAgain((n) => n + 1);
        }}
      />
    );
  if (page?.upload)
    return (
      <Upload
        app={page.upload}
        entry={page.entry}
        picked={page.picked}
        onKeep={onSaveApp}
        address={address}
        session={session}
        onCancel={() => setPage(null)}
        onSignedOut={() => onSession(null)}
        onDone={(r, app) => {
          // One that came straight from a file isn't added to Bayit by uploading it.
          if (page.picked === undefined) {
            const { packageLock, packages, nativePackages, pyPackages, pyFull } = app;
            onSaveApp({ ...page.upload, packageLock, packages, nativePackages, pyPackages, pyFull, store: { id: r.id, version: r.version, by: session.name, mine: true, print: printOf(page.upload) } });
          }
          setPage(null);
          setAgain((n) => n + 1);
          Alert.alert(r.live ? t("{0} בחנות", page.upload.name) : t("{0} נשלחה", page.upload.name), r.live ? t("עכשיו כולם יכולים להוסיף אותה.") : t("היא תופיע בחנות אחרי שמנהל החנות יאשר אותה."));
        }}
      />
    );
  // The one that is this app's own comes first.
  const list = page?.from || (page?.entry ? [...apps].sort((a, b) => (b.store?.id === page.entry.id) - (a.store?.id === page.entry.id)) : apps);
  const fromFile = async () => {
    setError(null);
    try {
      const files = await pickTextFiles();
      if (!files.length) return;
      const { apps: found, problems } = importPicked(files);
      if (!found.length) return setError(problems.join("\n") || t("לא נמצאה אפליקציה בקבצים"));
      const left = leftOut(files) || "";
      setPage(found.length === 1 ? { upload: found[0], entry: page.entry, picked: left } : { pick: true, entry: page.entry, from: found, left });
    } catch (e) {
      setError(String(e?.message || e));
    }
  };
  if (page?.pick)
    return (
      <ScrollView contentContainerStyle={styles.body} testID="store-pick">
        <Text style={styles.big}>{page.entry ? t("איזו אפליקציה היא הגרסה החדשה?") : t("מה להעלות?")}</Text>
        <View style={styles.card}>
          <Row icon="folder-open-outline" label={t("מקובץ")} sub={t("קובץ zip של פרויקט שלם, או קובץ של אפליקציה, בלי לטעון אותה קודם לבית")} onPress={fromFile} last testID="store-pick-file" />
        </View>
        {error ? <Text style={styles.error} testID="store-error">{error}</Text> : null}
        {list.length ? (
          <>
            <Text style={styles.group}>{page.from ? t("בקובץ") : t("האפליקציות שלי")}</Text>
            <View style={styles.card}>
              {list.map((a, i) => (
                <Row key={a.id} label={`${a.emoji || "📱"}  ${a.name}`} sub={page.from ? undefined : whence(a)} onPress={() => setPage({ upload: a, entry: page.entry, picked: page.from ? page.left : undefined })} last={i === list.length - 1} testID={`store-pick-${a.id}`} />
              ))}
            </View>
          </>
        ) : null}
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
          const r = await ask(address, path, { token, body: { password, next, lang: getLanguage() } });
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
          {a.hidden === null ? <Row icon="cloud-upload-outline" label={t("העלאת גרסה חדשה")} sub={t("כאן משנים גם את ההסבר")} onPress={() => setPage({ pick: true, entry: a })} testID="store-new-version" /> : null}
          <Row icon="trash-outline" color={T.red} label={t("הסרה מהחנות")} onPress={remove} last testID="store-remove" />
        </View>
        <Button quiet label={t("חזרה")} onPress={() => setPage(null)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.body} testID="store-mine">
      <Text style={styles.big}>{session.name}</Text>
      <Button icon="cloud-upload-outline" label={t("העלאת אפליקציה")} onPress={me?.can?.upload === false ? undefined : () => setPage({ pick: true })} testID="store-new" />
      {me?.can?.upload === false ? <Text style={styles.small}>{t("מנהל החנות כיבה העלאות לחשבון הזה.")}</Text> : null}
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
        {me && (me.mail || me.email) ? <Row icon="mail-outline" label={t("מייל לשחזור")} sub={me.email || t("לא מחובר. בלעדיו רק קוד השחזור פותח את החשבון.")} onPress={() => setPage({ email: true })} testID="store-email-row" /> : null}
        {me?.owner ? <Row icon="send-outline" label={t("שליחת מיילים מהחנות")} sub={me.mail ? t("פועלת") : t("עוד לא מחוברת תיבה")} onPress={() => setPage({ mailbox: true })} testID="store-mailbox-row" /> : null}
        <Row icon="key-outline" label={t("החלפת סיסמה")} onPress={() => setPage({ kind: "password" })} testID="store-change-password" />
        <Row icon="document-lock-outline" label={t("קוד שחזור חדש")} onPress={() => setPage({ kind: "recovery" })} testID="store-new-code" />
        <Row icon="log-out-outline" label={t("התנתקות בטלפון הזה")} onPress={() => { ask(address, "/v1/logout", { token, body: {} }).catch(() => {}); onSession(null); }} testID="store-out" />
        <Row icon="phone-portrait-outline" label={t("התנתקות בכל הטלפונים")} onPress={() => sure(t("להתנתק בכל הטלפונים?"), "", t("התנתקות"), async () => {
          try {
            await ask(address, "/v1/logout", { token, body: { everywhere: true } });
            onSession(null);
          } catch (e) {
            Alert.alert(t("שגיאה"), e.message);
          }
        })} />
        {me?.owner ? null : <Row icon="trash-outline" color={T.red} label={t("מחיקת החשבון")} onPress={() => setPage({ kind: "remove" })} last testID="store-remove-account" />}
      </View>
    </ScrollView>
  );
}
