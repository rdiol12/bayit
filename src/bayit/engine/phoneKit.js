/**
 * The app's side of Bayit's own versions of packages with Swift / Kotlin
 * (scripts/langs/phoneKit.js): each question an app in "האפליקציות שלי" asks
 * is answered here, with the native code that is already in Bayit's build.
 *
 * What is private (place, camera, microphone, contacts, calendar) the user
 * allows for each app by itself, once, and can take back on the app's page;
 * the phone's own question comes after that. Files are only the app's own.
 * Players, listeners and recordings stop when the app closes (releasePhone).
 */
import { Platform } from "react-native";
import { t } from "../../shared/i18n";

const load = (get) => {
  try {
    return get();
  } catch {
    throw new Error(t("צריך גרסה חדשה של בית בשביל זה"));
  }
};
const native = Platform.OS === "ios" || Platform.OS === "android";
const ios = Platform.OS === "ios";
const unknown = (what) => new Error(t("פעולה לא מוכרת: {0}", what));

/** What the user allows each app by itself: its row on the app's page, and the question. */
export const APP_PERMISSIONS = {
  location: { icon: "location-outline", label: "מיקום", ask: "לאפשר ל-{0} לדעת איפה אתם?" },
  camera: { icon: "camera-outline", label: "מצלמה", ask: "לאפשר ל-{0} להשתמש במצלמה?" },
  microphone: { icon: "mic-outline", label: "מיקרופון", ask: "לאפשר ל-{0} להקליט מהמיקרופון?" },
  contacts: { icon: "people-outline", label: "אנשי קשר", ask: "לאפשר ל-{0} לקרוא את כל אנשי הקשר?" },
  calendar: { icon: "calendar-outline", label: "יומן", ask: "לאפשר ל-{0} לקרוא ולשנות את היומן?" },
  reminders: { icon: "checkbox-outline", label: "תזכורות של הטלפון", ask: "לאפשר ל-{0} לקרוא ולשנות את התזכורות של הטלפון?" },
  motion: { icon: "walk-outline", label: "צעדים ותנועה", ask: "לאפשר ל-{0} לקרוא כמה צעדים הלכתם?" },
};

// ---- the phone's own question for each ----
const system = {
  location: () => load(() => require("expo-location")),
  camera: () => load(() => require("expo-image-picker")),
  microphone: () => load(() => require("expo-audio")),
  contacts: () => load(() => require("expo-contacts/legacy")),
  calendar: () => load(() => require("expo-calendar/legacy")),
  reminders: () => load(() => require("expo-calendar/legacy")),
  motion: () => load(() => require("expo-sensors")).Pedometer,
};
const SYSTEM_FN = {
  location: ["getForegroundPermissionsAsync", "requestForegroundPermissionsAsync"],
  camera: ["getCameraPermissionsAsync", "requestCameraPermissionsAsync"],
  microphone: ["getRecordingPermissionsAsync", "requestRecordingPermissionsAsync"],
  contacts: ["getPermissionsAsync", "requestPermissionsAsync"],
  calendar: ["getCalendarPermissionsAsync", "requestCalendarPermissionsAsync"],
  reminders: ["getRemindersPermissionsAsync", "requestRemindersPermissionsAsync"],
  motion: ["getPermissionsAsync", "requestPermissionsAsync"],
};

/** Asks for one of APP_PERMISSIONS: the app's own first, then the phone's. */
export async function allowedFor(what, ctx) {
  if (!APP_PERMISSIONS[what]) throw unknown(what);
  if (!(await ctx.allow?.(what))) return false;
  if (!native) return true;
  const r = await system[what]()[SYSTEM_FN[what][1]]();
  return !!r?.granted;
}
async function need(what, ctx) {
  if (!(await allowedFor(what, ctx))) throw new Error(t("לא ניתנה הרשאה ({0})", t(APP_PERMISSIONS[what].label)));
}

// ---- what an open app holds, to stop when it closes ----
const held = new Map(); // appId -> Map id -> stop()
let nextId = 1;
const holder = (ctx) => {
  const key = String(ctx.appId || "");
  if (!held.has(key)) held.set(key, new Map());
  return held.get(key);
};
const hold = (ctx, stop, id = `h${nextId++}`) => {
  const mine = holder(ctx);
  if (mine.size >= 60) throw new Error(t("יותר מדי דברים פתוחים באפליקציה אחת"));
  drop(ctx, id);
  mine.set(id, stop);
  return id;
};
const drop = (ctx, id) => {
  const mine = holder(ctx);
  const stop = mine.get(id);
  mine.delete(id);
  try {
    stop?.();
  } catch {}
};
/** The app closed: everything it left open stops. */
export function releasePhone(appId) {
  const ctx = { appId };
  for (const id of [...holder(ctx).keys()]) drop(ctx, id);
  held.delete(String(appId || ""));
}
const tell = (ctx) => (...args) => ctx.onNativeEvent?.({ id: ctx.cb, args });

// ---- the app's own files ----
const fs = () => load(() => require("expo-file-system/legacy"));
const appDir = (ctx) => {
  if (!ctx.appId) throw new Error(t("רק אפליקציה שמורה יכולה לשמור קבצים"));
  if (!native) throw new Error(t("זה עובד רק בטלפון"));
  return `${fs().documentDirectory}apps/${ctx.appId}/`;
};
/** Where an app keeps its files (a file:// folder), or null. */
export const filesDirOf = (appId) => (native && appId ? `${appDir({ appId })}files/` : null);
/** A path of the app's: inside its own folder, with no way out of it. Pure. */
export function insideOf(dir, uri) {
  const s = String(uri || "");
  let plain = s;
  try {
    plain = decodeURIComponent(s);
  } catch {}
  if (!s.startsWith(dir) || /(^|\/)\.\.(\/|$)/.test(plain) || /[\0?#]/.test(plain)) throw new Error(t("אפליקציה יכולה לפתוח רק קבצים שלה"));
  return s;
}
const toRead = (ctx, uri) => insideOf(appDir(ctx), uri);
const toWrite = (ctx, uri) => insideOf(`${appDir(ctx)}files/`, uri);
const MAX_FILE = 25 * 1024 * 1024; // read or written at once
const name = (uri) => String(uri).split(/[?#]/)[0].split("/").pop() || "file";
/** A file the phone just gave (a photo, a recording), kept in the app's folder. */
async function keep(ctx, uri, folder = "cache") {
  if (!native || !uri || !/^(file|content):/.test(uri)) return uri;
  const dir = `${appDir(ctx)}files/${folder}/`;
  await require("./miniAppFiles.js").appsDirReady();
  await fs().makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const to = `${dir}${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}-${name(uri).replace(/[^\w.-]/g, "_").slice(-60)}`;
  await fs().copyAsync({ from: uri, to });
  return to;
}

// Objective-C and Java, called by Bayit itself with fixed names: an app only
// picks the values, so its "direct access" permission isn't needed.
const objc = (ctx, req, deliver) => require("./native/runtime.js").runRuntime({ lang: "objc", ...req }, ctx.appId, deliver);
const java = (ctx, req, deliver) => require("./native/runtime.js").runRuntime({ lang: "java", ...req }, ctx.appId, deliver);
const ref = (v) => ({ ref: v.__ref });

const SENSORS = ["Accelerometer", "Gyroscope", "Magnetometer", "MagnetometerUncalibrated", "Barometer", "DeviceMotion", "LightSensor", "Pedometer"];
const sensor = (n) => {
  if (!SENSORS.includes(n)) throw unknown(n);
  return load(() => require("expo-sensors"))[n];
};
const plain = (v) => require("./native/nativeBridge.js").toPlain(v);

export const PHONE = {
  permission: {
    // null: never asked, for this app or by the phone.
    async get([what], ctx) {
      if (what === "notifications") return !!ctx.notificationsOn?.();
      if (!APP_PERMISSIONS[what]) throw unknown(what);
      const mine = ctx.allowed?.(what);
      if (mine === false) return false;
      if (mine !== true) return null;
      if (!native) return true;
      const r = await system[what]()[SYSTEM_FN[what][0]]();
      return r?.granted ? true : r?.canAskAgain ? null : false;
    },
    async request([what], ctx) {
      if (what === "notifications") return ctx.notifyApp ? !!(await ctx.notifyApp().catch(() => null)) : false;
      return allowedFor(what, ctx);
    },
  },
  browser: {
    async open([url]) {
      if (!/^https?:\/\//i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", String(url).slice(0, 80)));
      return plain(await load(() => require("expo-web-browser")).openBrowserAsync(url));
    },
    async auth([url, back]) {
      if (!/^https?:\/\//i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", String(url).slice(0, 80)));
      return plain(await load(() => require("expo-web-browser")).openAuthSessionAsync(url, back || undefined));
    },
    close: async () => plain(await load(() => require("expo-web-browser")).dismissBrowser()),
  },
  linking: {
    async openSettings() {
      await require("react-native").Linking.openSettings();
      return true;
    },
  },
  share: {
    async file([uri, o], ctx) {
      let at = String(uri);
      const data = /^data:([\w./+-]+);base64,(.+)$/s.exec(at);
      if (data) {
        at = `${appDir(ctx)}files/cache/share-${Date.now().toString(36)}.${data[1].split("/").pop().replace("jpeg", "jpg").replace(/\W.*/, "") || "bin"}`;
        await fs().makeDirectoryAsync(`${appDir(ctx)}files/cache/`, { intermediates: true }).catch(() => {});
        await fs().writeAsStringAsync(at, data[2], { encoding: "base64" });
      } else toRead(ctx, at);
      await load(() => require("expo-sharing")).shareAsync(at, { dialogTitle: o?.dialogTitle, mimeType: o?.mimeType, UTI: o?.UTI });
      return null;
    },
  },
  print: {
    async print([o], ctx) {
      const Print = load(() => require("expo-print"));
      await Print.printAsync(o.uri ? { uri: toRead(ctx, o.uri) } : { html: String(o.html || ""), ...(o.orientation ? { orientation: o.orientation } : {}) });
      return null;
    },
    async file([o], ctx) {
      const Print = load(() => require("expo-print"));
      const r = await Print.printToFileAsync({ html: String(o.html || ""), ...(o.width ? { width: o.width } : {}), ...(o.height ? { height: o.height } : {}), base64: !!o.base64 });
      return { uri: await keep(ctx, r.uri), numberOfPages: r.numberOfPages, ...(o.base64 ? { base64: r.base64 } : {}) };
    },
  },
  awake: {
    on([tag], ctx) {
      const m = keepAwake();
      const id = `${ctx.appId || ""}:${tag}`;
      hold(ctx, () => m.deactivate(id), `awake:${tag}`);
      return m.activate(id);
    },
    off: ([tag], ctx) => (drop(ctx, `awake:${tag}`), null),
  },
  battery: {
    async now(_, ctx) {
      if (ios) {
        const d = await objc(ctx, { op: "call", target: { class: "UIDevice" }, name: "currentDevice" });
        await objc(ctx, { op: "call", target: ref(d), name: "setBatteryMonitoringEnabled:", args: [true] });
        const level = await objc(ctx, { op: "call", target: ref(d), name: "batteryLevel" });
        const state = await objc(ctx, { op: "call", target: ref(d), name: "batteryState" });
        const p = await objc(ctx, { op: "call", target: { class: "NSProcessInfo" }, name: "processInfo" });
        const low = await objc(ctx, { op: "call", target: ref(p), name: "isLowPowerModeEnabled" });
        return { batteryLevel: Number(level), batteryState: Number(state) || 0, lowPowerMode: low === true || low === 1 };
      }
      const c = await java(ctx, { op: "context" });
      const b = await java(ctx, { op: "call", target: ref(c), name: "getSystemService", args: ["batterymanager"] });
      const level = await java(ctx, { op: "call", target: ref(b), name: "getIntProperty", args: [4] });
      const charging = await java(ctx, { op: "call", target: ref(b), name: "isCharging" });
      const p = await java(ctx, { op: "call", target: ref(c), name: "getSystemService", args: ["power"] });
      const low = await java(ctx, { op: "call", target: ref(p), name: "isPowerSaveMode" });
      return { batteryLevel: Number(level) / 100, batteryState: charging ? (Number(level) >= 100 ? 3 : 2) : 1, lowPowerMode: !!low };
    },
  },
  brightness: {
    async get(_, ctx) {
      if (!ios) throw new Error(t("זה עובד רק באייפון"));
      const s = await objc(ctx, { op: "call", target: { class: "UIScreen" }, name: "mainScreen" });
      return Number(await objc(ctx, { op: "call", target: ref(s), name: "brightness" }));
    },
    // The screen goes back to how it was when the app closes.
    async set([v], ctx) {
      const s = await objc(ctx, { op: "call", target: { class: "UIScreen" }, name: "mainScreen" });
      if (!holder(ctx).has("brightness")) {
        const was = Number(await objc(ctx, { op: "call", target: ref(s), name: "brightness" }));
        hold(ctx, () => {
          objc({ appId: null }, { op: "call", target: { class: "UIScreen" }, name: "mainScreen" })
            .then((x) => objc({ appId: null }, { op: "call", target: ref(x), name: "setBrightness:", args: [was] }))
            .catch(() => {});
        }, "brightness");
      }
      await objc(ctx, { op: "call", target: ref(s), name: "setBrightness:", args: [Math.min(Math.max(Number(v) || 0, 0), 1)] });
      return null;
    },
  },
  speech: {
    async speak([text, o], ctx) {
      const said = tell(ctx);
      await PHONE.speech.stop([], ctx);
      if (ios) {
        const synth = await objc(ctx, { op: "new", class: "AVSpeechSynthesizer" });
        const u = await objc(ctx, { op: "call", target: { class: "AVSpeechUtterance" }, name: "speechUtteranceWithString:", args: [String(text).slice(0, 100000)] });
        const set = (key, v) => objc(ctx, { op: "call", target: ref(u), name: `set${key}:`, args: [v] });
        const lang = o.voice ? null : o.language || (/[\u0590-\u05FF]/.test(text) ? "he-IL" : null);
        const voice = o.voice
          ? await objc(ctx, { op: "call", target: { class: "AVSpeechSynthesisVoice" }, name: "voiceWithIdentifier:", args: [String(o.voice)] })
          : lang && (await objc(ctx, { op: "call", target: { class: "AVSpeechSynthesisVoice" }, name: "voiceWithLanguage:", args: [String(lang)] }));
        if (voice?.__ref) await set("Voice", { __ref: voice.__ref });
        // Expo's 1 is the usual speed, which the iPhone calls 0.5.
        if (o.rate != null) await set("Rate", Math.min(Math.max(Number(o.rate) * 0.5, 0), 1));
        if (o.pitch != null) await set("PitchMultiplier", Math.min(Math.max(Number(o.pitch), 0.5), 2));
        if (o.volume != null) await set("Volume", Math.min(Math.max(Number(o.volume), 0), 1));
        const NAMES = { "speechSynthesizer:didStartSpeechUtterance:": "start", "speechSynthesizer:didFinishSpeechUtterance:": "done", "speechSynthesizer:didCancelSpeechUtterance:": "stopped" };
        const hears = await objc(ctx, { op: "delegate", callback: `cb_speech_${nextId++}`, protocols: ["AVSpeechSynthesizerDelegate"], selectors: Object.keys(NAMES) }, (e) => NAMES[e.name] && said(NAMES[e.name]));
        await objc(ctx, { op: "call", target: ref(synth), name: "setDelegate:", args: [{ __ref: hears.__ref }] });
        speaking.set(String(ctx.appId || ""), synth);
        hold(ctx, () => objc(ctx, { op: "call", target: ref(synth), name: "stopSpeakingAtBoundary:", args: [0] }).catch(() => {}), "speech");
        await objc(ctx, { op: "call", target: ref(synth), name: "speakUtterance:", args: [{ __ref: u.__ref }] });
        return true;
      }
      const c = await java(ctx, { op: "context" });
      let engine = null;
      const ready = new Promise((ok, bad) => {
        java(ctx, { op: "proxy", callback: `cb_speech_${nextId++}`, interfaces: ["android.speech.tts.TextToSpeech$OnInitListener"] }, () => ok())
          .then((l) => java(ctx, { op: "new", class: "android.speech.tts.TextToSpeech", args: [{ __ref: c.__ref }, { __ref: l.__ref }] }))
          .then((e) => (engine = e), bad);
        setTimeout(ok, 4000);
      });
      await ready;
      if (!engine) throw new Error(t("אין דיבור בטלפון הזה"));
      const tag = o.language || (/[\u0590-\u05FF]/.test(text) ? "he-IL" : null);
      if (tag) {
        const locale = await java(ctx, { op: "call", target: { class: "java.util.Locale" }, name: "forLanguageTag", args: [String(tag)] });
        await java(ctx, { op: "call", target: ref(engine), name: "setLanguage", args: [{ __ref: locale.__ref }] });
      }
      if (o.rate != null) await java(ctx, { op: "call", target: ref(engine), name: "setSpeechRate", args: [Number(o.rate)] });
      if (o.pitch != null) await java(ctx, { op: "call", target: ref(engine), name: "setPitch", args: [Number(o.pitch)] });
      speaking.set(String(ctx.appId || ""), engine);
      hold(ctx, () => java(ctx, { op: "call", target: ref(engine), name: "stop" }).catch(() => {}), "speech");
      said("start");
      await java(ctx, { op: "call", target: ref(engine), name: "speak", args: [String(text), 0, null, "bayit"] });
      return true;
    },
    stop: (_, ctx) => (drop(ctx, "speech"), speaking.delete(String(ctx.appId || "")), null),
    async pause(_, ctx) {
      const s = speaking.get(String(ctx.appId || ""));
      if (s && ios) await objc(ctx, { op: "call", target: ref(s), name: "pauseSpeakingAtBoundary:", args: [0] });
      return null;
    },
    async resume(_, ctx) {
      const s = speaking.get(String(ctx.appId || ""));
      if (s && ios) await objc(ctx, { op: "call", target: ref(s), name: "continueSpeaking" });
      return null;
    },
    async speaking(_, ctx) {
      const s = speaking.get(String(ctx.appId || ""));
      return s ? !!(await (ios ? objc : java)(ctx, { op: "call", target: ref(s), name: "isSpeaking" })) : false;
    },
    async voices(_, ctx) {
      if (!ios) return [];
      const list = await objc(ctx, { op: "call", target: { class: "AVSpeechSynthesisVoice" }, name: "speechVoices" });
      const out = [];
      for (const v of Array.isArray(list) ? list.slice(0, 80) : []) {
        const get = (k) => objc(ctx, { op: "get", target: ref(v), key: k });
        out.push({ identifier: await get("identifier"), name: await get("name"), language: await get("language"), quality: "Default" });
      }
      return out;
    },
  },
  pick: {
    async library([o], ctx) {
      const P = load(() => require("expo-image-picker"));
      return assets(await P.launchImageLibraryAsync(pickerOptions(o)), ctx);
    },
    async camera([o], ctx) {
      await need("camera", ctx);
      const P = load(() => require("expo-image-picker"));
      return assets(await P.launchCameraAsync(pickerOptions(o)), ctx);
    },
    async document([o], ctx) {
      const P = load(() => require("expo-document-picker"));
      const r = await P.getDocumentAsync({ type: o.type, multiple: o.multiple, copyToCacheDirectory: true });
      if (r.canceled) return { canceled: true, assets: null };
      return { canceled: false, assets: await Promise.all((r.assets || []).slice(0, 20).map(async (a) => ({ name: a.name, size: a.size, mimeType: a.mimeType, lastModified: a.lastModified, uri: await keep(ctx, a.uri) }))) };
    },
  },
  location: {
    ...fromPackage(() => require("expo-location"), "location", {
      getCurrentPositionAsync: (L, [o]) => L.getCurrentPositionAsync({ accuracy: accuracyOf(o) }),
      getLastKnownPositionAsync: (L) => L.getLastKnownPositionAsync(),
      getHeadingAsync: (L) => L.getHeadingAsync(),
      geocodeAsync: (L, [s]) => L.geocodeAsync(String(s)),
      reverseGeocodeAsync: (L, [p]) => L.reverseGeocodeAsync({ latitude: Number(p?.latitude), longitude: Number(p?.longitude) }),
    }),
    hasServicesEnabledAsync: async () => load(() => require("expo-location")).hasServicesEnabledAsync(),
    async listen([what, o], ctx) {
      await need("location", ctx);
      const L = load(() => require("expo-location"));
      const say = tell(ctx);
      const sub = what === "heading"
        ? await L.watchHeadingAsync((h) => say(plain(h)))
        : await L.watchPositionAsync({ accuracy: accuracyOf(o), timeInterval: Math.max(Number(o?.timeInterval) || 1000, 250), distanceInterval: Number(o?.distanceInterval) || 0 }, (p) => say(plain(p)));
      return hold(ctx, () => sub.remove());
    },
    unlisten: ([id], ctx) => (drop(ctx, String(id)), null),
  },
  sensors: {
    available: ([n]) => sensor(n).isAvailableAsync(),
    async listen([n, every], ctx) {
      const s = sensor(n);
      const say = tell(ctx);
      if (n === "Pedometer") {
        await need("motion", ctx);
        const sub = s.watchStepCount((r) => say(plain(r)));
        return hold(ctx, () => sub.remove());
      }
      if (!(await s.isAvailableAsync())) throw new Error(t("אין חיישן כזה בטלפון הזה"));
      s.setUpdateInterval(Math.max(Number(every) || 100, 16));
      const sub = s.addListener((v) => say(plain(v)));
      return hold(ctx, () => sub.remove());
    },
    unlisten: ([id], ctx) => (drop(ctx, String(id)), null),
    every: ([n, ms]) => (sensor(n).setUpdateInterval(Math.max(Number(ms) || 100, 16)), null),
    async steps([from, to], ctx) {
      await need("motion", ctx);
      return plain(await sensor("Pedometer").getStepCountAsync(new Date(from), new Date(to)));
    },
  },
  auth: fromPackage(() => require("expo-local-authentication"), null, {
    hasHardwareAsync: (A) => A.hasHardwareAsync(),
    isEnrolledAsync: (A) => A.isEnrolledAsync(),
    supportedAuthenticationTypesAsync: (A) => A.supportedAuthenticationTypesAsync(),
    getEnrolledLevelAsync: (A) => A.getEnrolledLevelAsync(),
    // The app's name is always in the question, so nobody thinks another app asks.
    authenticateAsync: (A, [o], ctx) =>
      A.authenticateAsync({
        promptMessage: [ctx.thisApp?.()?.name, String(o?.promptMessage || t("אישור זהות")).slice(0, 120)].filter(Boolean).join(": "),
        cancelLabel: o?.cancelLabel ? String(o.cancelLabel).slice(0, 30) : undefined,
        fallbackLabel: o?.fallbackLabel ? String(o.fallbackLabel).slice(0, 30) : undefined,
        disableDeviceFallback: !!o?.disableDeviceFallback,
      }),
  }),
  contacts: {
    ...fromPackage(() => require("expo-contacts/legacy"), "contacts", {
      getContactsAsync: (C, [o]) => C.getContactsAsync({ name: o?.name ? String(o.name) : undefined, fields: Array.isArray(o?.fields) ? o.fields.map(String) : undefined, pageSize: Math.min(Number(o?.pageSize) || 1000, 2000), pageOffset: Number(o?.pageOffset) || 0, sort: o?.sort, id: o?.id }),
      getContactByIdAsync: (C, [id, fields]) => C.getContactByIdAsync(String(id), Array.isArray(fields) ? fields.map(String) : undefined),
    }),
    // The phone's own list: the app gets only the one that was picked.
    presentContactPickerAsync: async () => plain(await load(() => require("expo-contacts/legacy")).presentContactPickerAsync()),
  },
  calendar: {
    ...fromPackage(() => require("expo-calendar/legacy"), "calendar", {
      getCalendarsAsync: (C, [type]) => C.getCalendarsAsync(type === "reminder" ? undefined : "event"),
      getDefaultCalendarAsync: (C) => C.getDefaultCalendarAsync(),
      getEventsAsync: (C, [ids, a, b]) => C.getEventsAsync((ids || []).map(String), new Date(a), new Date(b)),
      getEventAsync: (C, [id]) => C.getEventAsync(String(id)),
      createEventAsync: (C, [id, o]) => C.createEventAsync(String(id), withDates(o)),
      updateEventAsync: (C, [id, o]) => C.updateEventAsync(String(id), withDates(o)),
      deleteEventAsync: (C, [id]) => C.deleteEventAsync(String(id)),
    }),
    ...fromPackage(() => require("expo-calendar/legacy"), "reminders", {
      getRemindersAsync: (C, [ids, s, a, b]) => C.getRemindersAsync(ids && ids.length ? ids.map(String) : [null], s, a ? new Date(a) : null, b ? new Date(b) : null),
      createReminderAsync: (C, [id, o]) => C.createReminderAsync(id == null ? null : String(id), withDates(o)),
      deleteReminderAsync: (C, [id]) => C.deleteReminderAsync(String(id)),
    }),
  },
  fs: {
    async readAsStringAsync([uri, o], ctx) {
      const at = toRead(ctx, uri);
      const info = await fs().getInfoAsync(at);
      if (!info.exists) throw new Error(t("אין קובץ בשם {0}", name(at)));
      if (info.size > MAX_FILE) throw new Error(t("הקובץ גדול מדי"));
      return fs().readAsStringAsync(at, o?.encoding === "base64" ? { encoding: "base64" } : undefined);
    },
    async writeAsStringAsync([uri, text, o], ctx) {
      const at = toWrite(ctx, uri);
      if (String(text ?? "").length > MAX_FILE * 1.4) throw new Error(t("הקובץ גדול מדי"));
      await parentOf(at);
      await fs().writeAsStringAsync(at, String(text ?? ""), o?.encoding === "base64" ? { encoding: "base64" } : undefined);
      return null;
    },
    async getInfoAsync([uri], ctx) {
      const i = await fs().getInfoAsync(toRead(ctx, uri));
      return { exists: !!i.exists, uri: String(uri), isDirectory: !!i.isDirectory, ...(i.exists ? { size: i.size || 0, modificationTime: i.modificationTime } : {}) };
    },
    async readDirectoryAsync([uri], ctx) {
      const at = toRead(ctx, uri);
      if (at === `${appDir(ctx)}files/`) await fs().makeDirectoryAsync(at, { intermediates: true }).catch(() => {});
      return fs().readDirectoryAsync(at);
    },
    async makeDirectoryAsync([uri], ctx) {
      await fs().makeDirectoryAsync(toWrite(ctx, uri), { intermediates: true }).catch(() => {});
      return null;
    },
    deleteAsync: async ([uri], ctx) => (await fs().deleteAsync(toWrite(ctx, uri), { idempotent: true }), null),
    async copyAsync([o], ctx) {
      const to = toWrite(ctx, o.to);
      await parentOf(to);
      await fs().copyAsync({ from: toRead(ctx, o.from), to });
      return null;
    },
    async moveAsync([o], ctx) {
      const to = toWrite(ctx, o.to);
      await parentOf(to);
      await fs().moveAsync({ from: toWrite(ctx, o.from), to });
      return null;
    },
    async downloadAsync([url, uri, o], ctx) {
      const at = toWrite(ctx, uri);
      if (!/^https?:\/\//i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", String(url).slice(0, 80)));
      if (!(await ctx.allowInternet?.())) throw new Error(t("לאפליקציה הזו אין גישה לאינטרנט"));
      await parentOf(at);
      const r = await fs().downloadAsync(String(url), at, { headers: o?.headers || {} });
      return { uri: at, status: r.status, headers: r.headers || {}, mimeType: r.mimeType || null };
    },
    async uploadAsync([url, uri, o], ctx) {
      if (!/^https?:\/\//i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", String(url).slice(0, 80)));
      if (!(await ctx.allowInternet?.())) throw new Error(t("לאפליקציה הזו אין גישה לאינטרנט"));
      const r = await fs().uploadAsync(String(url), toRead(ctx, uri), { headers: o?.headers || {}, httpMethod: o?.httpMethod || "POST", uploadType: o?.uploadType || 0, fieldName: o?.fieldName, mimeType: o?.mimeType, parameters: o?.parameters });
      return { status: r.status, headers: r.headers || {}, body: r.body };
    },
    getFreeDiskStorageAsync: () => fs().getFreeDiskStorageAsync(),
  },
  audio: {
    async open([id, source, every], ctx) {
      const uri = String(source?.uri || "");
      if (/^https?:/i.test(uri)) {
        if (!(await ctx.allowInternet?.())) throw new Error(t("לאפליקציה הזו אין גישה לאינטרנט"));
      } else if (/^data:audio\//i.test(uri)) {
        // A player opens files: the sound is written to one first.
        const m = /^data:audio\/([\w.+-]+);base64,(.+)$/s.exec(uri);
        if (!m) throw new Error(t("קובץ הקול חסר או גדול מדי"));
        source = { uri: `${fs().cacheDirectory}app-audio-${nextId++}.${({ mpeg: "mp3", "x-wav": "wav", wave: "wav", mp4: "m4a", "x-m4a": "m4a" })[m[1]] || m[1]}` };
        await fs().writeAsStringAsync(source.uri, m[2], { encoding: "base64" });
      } else toRead(ctx, uri);
      const A = load(() => require("expo-audio"));
      const p = A.createAudioPlayer({ uri: source.uri, headers: source.headers }, { updateInterval: Math.max(Number(every) || 500, 100) });
      const say = tell(ctx);
      const sub = p.addListener("playbackStatusUpdate", (s) => say({ playing: !!s.playing, currentTime: s.currentTime || 0, duration: s.duration || 0, isLoaded: !!s.isLoaded, isBuffering: !!s.isBuffering, didJustFinish: !!s.didJustFinish }));
      players.set(`${ctx.appId}:${id}`, p);
      hold(ctx, () => {
        players.delete(`${ctx.appId}:${id}`);
        sub?.remove?.();
        p.remove();
      }, `audio:${id}`);
      return true;
    },
    play: ([id], ctx) => (player(id, ctx).play(), null),
    pause: ([id], ctx) => (player(id, ctx).pause(), null),
    seek: async ([id, s], ctx) => (await player(id, ctx).seekTo(Math.max(Number(s) || 0, 0)), null),
    set([id, o], ctx) {
      const p = player(id, ctx);
      if (o.volume !== undefined) p.volume = Math.min(Math.max(Number(o.volume), 0), 1);
      if (o.loop !== undefined) p.loop = !!o.loop;
      if (o.muted !== undefined) p.muted = !!o.muted;
      if (o.playbackRate !== undefined) p.setPlaybackRate(Math.min(Math.max(Number(o.playbackRate), 0.1), 4));
      return null;
    },
    remove: ([id], ctx) => (drop(ctx, `audio:${id}`), null),
    async mode([o]) {
      await load(() => require("expo-audio")).setAudioModeAsync({ playsInSilentMode: !!o.playsInSilentMode, allowsRecording: !!o.allowsRecording });
      return null;
    },
  },
  recorder: {
    async prepare([id, o], ctx) {
      await need("microphone", ctx);
      const A = load(() => require("expo-audio"));
      const preset = o.quality === "low" ? A.RecordingPresets.LOW_QUALITY : A.RecordingPresets.HIGH_QUALITY;
      await A.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      const flat = { ...preset, ...(ios ? preset.ios : preset.android), isMeteringEnabled: !!o.metering, extension: ".m4a" };
      delete flat.ios;
      delete flat.android;
      delete flat.web;
      const Rec = A.AudioModule.AudioRecorder;
      const r = new Rec(flat);
      await r.prepareToRecordAsync();
      recorders.set(`${ctx.appId}:${id}`, r);
      hold(ctx, () => {
        recorders.delete(`${ctx.appId}:${id}`);
        Promise.resolve(r.stop()).catch(() => {}).then(() => A.setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false })).catch(() => {});
      }, `recorder:${id}`);
      return true;
    },
    record: ([id], ctx) => (recorder(id, ctx).record(), null),
    pause: ([id], ctx) => (recorder(id, ctx).pause(), null),
    async stop([id], ctx) {
      const r = recorder(id, ctx);
      await r.stop();
      const uri = await keep(ctx, r.uri);
      drop(ctx, `recorder:${id}`);
      return uri;
    },
  },
  socket: {
    async listen([url, protocols], ctx) {
      if (!/^wss?:\/\//i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", String(url).slice(0, 80)));
      if (!(await ctx.allowInternet?.())) throw new Error(t("לאפליקציה הזו אין גישה לאינטרנט"));
      const ws = new WebSocket(String(url), Array.isArray(protocols) && protocols.length ? protocols.map(String) : undefined);
      ws.binaryType = "arraybuffer";
      const say = tell(ctx);
      const { toBase64 } = require("./hash.js");
      ws.onopen = () => say({ type: "open", protocol: ws.protocol || "" });
      ws.onmessage = (e) => say(typeof e.data === "string" ? { type: "message", data: e.data } : { type: "message", base64: toBase64(new Uint8Array(e.data)) });
      ws.onerror = (e) => say({ type: "error", message: String(e?.message || "") });
      ws.onclose = (e) => say({ type: "close", code: e?.code ?? 1006, reason: String(e?.reason || "") });
      const id = hold(ctx, () => {
        sockets.delete(id);
        ws.close();
      });
      sockets.set(id, ws);
      return id;
    },
    send([id, text, base64], ctx) {
      if (!holder(ctx).has(id)) throw new Error("WebSocket");
      sockets.get(id)?.send(base64 ? Uint8Array.from(globalThis.atob(base64), (c) => c.charCodeAt(0)).buffer : String(text));
      return null;
    },
    unlisten: ([id], ctx) => (drop(ctx, String(id)), null),
  },
  // A font of the app itself, under the name its styles use. Never in place of one that is already there.
  font: {
    async load([name, uri], ctx) {
      const Font = load(() => require("expo-font"));
      name = String(name).slice(0, 80);
      if (!/^[\w -]+$/.test(name) || Font.isLoaded(name)) return null;
      if (/^file:/.test(uri)) uri = toRead(ctx, uri);
      else {
        const m = /^data:font\/(ttf|otf|woff2?);base64,([A-Za-z0-9+/=]+)$/.exec(String(uri));
        if (!m || m[2].length > 1500000) throw new Error(t("לא הצלחנו לטעון את הגופן {0}", name));
        const at = `${fs().cacheDirectory}font-${name.replace(/\W/g, "_")}-${m[2].length}.${m[1]}`;
        await fs().writeAsStringAsync(at, m[2], { encoding: "base64" });
        uri = at;
      }
      await Font.loadAsync({ [name]: { uri } });
      return null;
    },
  },
  torch: {
    async set([on], ctx) {
      if (!ios) throw new Error(t("זה עובד רק באייפון"));
      const d = await objc(ctx, { op: "call", target: { class: "AVCaptureDevice" }, name: "defaultDeviceWithMediaType:", args: ["vide"] });
      if (!d?.__ref) throw new Error(t("אין פנס בטלפון הזה"));
      await objc(ctx, { op: "call", target: ref(d), name: "lockForConfiguration:", args: [null] });
      await objc(ctx, { op: "call", target: ref(d), name: "setTorchMode:", args: [on ? 1 : 0] });
      await objc(ctx, { op: "call", target: ref(d), name: "unlockForConfiguration" });
      if (on) hold(ctx, () => PHONE.torch.set([false], { appId: null }).catch(() => {}), "torch");
      else holder(ctx).delete("torch");
      return !!on;
    },
  },
};

const speaking = new Map();
const players = new Map();
const recorders = new Map();
const sockets = new Map();
const player = (id, ctx) => players.get(`${ctx.appId}:${id}`) || (() => { throw new Error(t("הקול הזה כבר נסגר")); })();
const recorder = (id, ctx) => recorders.get(`${ctx.appId}:${id}`) || (() => { throw new Error(t("ההקלטה הזו לא התחילה")); })();
const accuracyOf = (o) => Math.min(Math.max(Math.round(Number(o?.accuracy)) || 3, 1), 6);
const parentOf = (at) => fs().makeDirectoryAsync(at.replace(/[^/]*$/, ""), { intermediates: true }).catch(() => {});
const withDates = (o = {}) => {
  const out = { ...o };
  for (const k of ["startDate", "endDate", "dueDate"]) if (out[k]) out[k] = new Date(out[k]);
  return out;
};
const pickerOptions = (o = {}) => ({
  mediaTypes: (Array.isArray(o.mediaTypes) ? o.mediaTypes : ["images"]).filter((x) => ["images", "videos", "livePhotos"].includes(x)),
  allowsEditing: !!o.allowsEditing,
  ...(Array.isArray(o.aspect) ? { aspect: o.aspect.map(Number) } : {}),
  quality: o.quality === undefined || o.quality === null ? 0.8 : Number(o.quality),
  allowsMultipleSelection: !!o.allowsMultipleSelection,
  ...(o.selectionLimit ? { selectionLimit: Number(o.selectionLimit) } : {}),
  base64: !!o.base64,
  ...(o.videoMaxDuration ? { videoMaxDuration: Number(o.videoMaxDuration) } : {}),
  ...(o.cameraType === "front" ? { cameraType: "front" } : {}),
});
async function assets(r, ctx) {
  if (r.canceled) return { canceled: true, assets: null };
  const list = await Promise.all(
    (r.assets || []).slice(0, 50).map(async (a) => ({ uri: await keep(ctx, a.uri), width: a.width, height: a.height, type: a.type || "image", fileName: a.fileName || null, fileSize: a.fileSize, mimeType: a.mimeType, duration: a.duration ?? null, base64: a.base64 || null })),
  );
  return { canceled: false, assets: list };
}
/** Functions of a package, each after the app's own permission; answers as plain values. */
function fromPackage(get, permission, fns) {
  return Object.fromEntries(
    Object.entries(fns).map(([n, f]) => [
      n,
      async (args, ctx) => {
        if (permission) await need(permission, ctx);
        return plain(await f(load(get), args, ctx));
      },
    ]),
  );
}
function keepAwake() {
  const { requireOptionalNativeModule } = require("expo-modules-core");
  const m = requireOptionalNativeModule("ExpoKeepAwake");
  if (!m) throw new Error(t("צריך גרסה חדשה של בית בשביל זה"));
  return m;
}

/** One question: { mod, fn, args, cb }. cb: the id that hears what comes later. */
export async function phoneRequest(args = {}, ctx = {}) {
  const mod = Object.prototype.hasOwnProperty.call(PHONE, args.mod) ? PHONE[args.mod] : null;
  const fn = mod && Object.prototype.hasOwnProperty.call(mod, args.fn) ? mod[args.fn] : null;
  if (!fn) throw unknown(`${args.mod}.${args.fn}`);
  const cb = /^cb_[A-Za-z0-9_]{1,40}$/.test(String(args.cb || "")) ? String(args.cb) : null;
  const v = await fn(Array.isArray(args.args) ? args.args : [], { ...ctx, cb });
  return v === undefined ? null : v;
}

/** Alert with buttons, a question with a text box, or a sheet of choices: { index, text }. */
export function dialogRequest(args = {}) {
  const RN = require("react-native");
  const list = (Array.isArray(args.buttons) ? args.buttons : []).slice(0, 20).map((b) => ({ text: String(b?.text ?? "").slice(0, 80), style: ["cancel", "destructive", "default"].includes(b?.style) ? b.style : undefined }));
  const title = String(args.title || "").slice(0, 300);
  const message = String(args.message || "").slice(0, 3000);
  return new Promise((resolve) => {
    if (Platform.OS === "web") {
      if (args.prompt) {
        const text = globalThis.prompt?.(`${title}\n${message}`, args.value || "");
        return resolve({ index: text == null ? 0 : Math.max(0, list.length - 1), text: text ?? "" });
      }
      const yes = globalThis.confirm?.(`${title}\n${message}`);
      const other = list.findIndex((b) => b.style !== "cancel");
      return resolve({ index: yes ? Math.max(other, 0) : Math.max(list.findIndex((b) => b.style === "cancel"), 0) });
    }
    if (args.sheet && ios) {
      const at = (s) => list.findIndex((b) => b.style === s);
      return RN.ActionSheetIOS.showActionSheetWithOptions(
        { title: title || undefined, message: message || undefined, options: list.map((b) => b.text), cancelButtonIndex: at("cancel") >= 0 ? at("cancel") : undefined, destructiveButtonIndex: at("destructive") >= 0 ? at("destructive") : undefined },
        (index) => resolve({ index }),
      );
    }
    const buttons = (list.length ? list : [{ text: t("אישור") }]).map((b, index) => ({ ...b, onPress: (text) => resolve({ index, text: typeof text === "string" ? text : undefined }) }));
    if (args.prompt && RN.Alert.prompt) return RN.Alert.prompt(title, message || undefined, buttons, args.secure ? "secure-text" : "plain-text", String(args.value || ""));
    RN.Alert.alert(title, message || undefined, buttons, { cancelable: false });
  });
}
