/**
 * npm packages for user-built React apps.
 *
 * A package comes as a .tgz (from npm, or a file the user opens). Only its
 * JavaScript is kept, and only the files its entry point can reach, so
 * a big package stays small. Its dependencies come along the same way.
 * Inside the sandbox the files are compiled (sucrase: import/export and
 * JSX) the first time they are required, and `import x from "name"` finds
 * them. Popular packages with native code have Bayit's own version of them
 * (PROVIDED); others with Swift, Kotlin, Java or Objective-C can't run
 * without a new build of Bayit, so they are refused, with the reason.
 *
 * Every download is checked against the hash the registry gives for it, and
 * the exact version and hash are kept (lockOf), so an app that is shared
 * gets the same code on the next phone.
 *
 * Stored shape, per app: { [key]: { version, integrity, main, entries, links,
 * files: { path: code }, deps: [keys], use, user } }
 *   key       the package's name; "name@1.2.3" for a second version of one
 *   user      the user added it; the others came along as dependencies
 *   entries   { "": file, "sub/path": file }: what an import of it opens
 *   links     { file: { specifier: "./file" | "package" | false } }: imports the
 *             package changes for browsers and phones (false: an empty module)
 *   use       { name: key }: which version of a package this one was given
 * This file is pure (no React Native), so it is easy to test.
 *
 * Opening a package is long work for a phone (date-fns is 20 MB open), so it
 * is done in small pieces: the functions that end in Steps, and the `pace`
 * that the installing functions take (jobs/pace.js).
 */
import { Gunzip, strFromU8 } from "fflate";
import { t } from "../../shared/i18n/index.js";
import { PHONE_KIT } from "./phoneKitNames.js";
import { checkHash, toBase64 } from "./hash.js";
import { finish, spread, stopsAll } from "../jobs/pace.js";

// Packages Bayit already gives every app: never downloaded. The second part
// has native code, and Bayit has a version of its own (scripts/langs/phoneKit.js).
export const PROVIDED = [
  "react", "react-native", "salaryapp", "react-native-svg", "expo-linear-gradient", "@expo/vector-icons",
  "react-native-reanimated", "react-native-maps", "react-native-webview", "expo-video", "expo-secure-store", "expo",
  "lodash", "dayjs", "zustand",
  ...PHONE_KIT,
];
// Node's own modules. Bayit has small versions of the ones that make sense on
// a phone (scripts/langs/nodeKit.js), and four come from npm (NODE_FROM_NPM).
// The rest are there only so that a package that never uses them can load.
export const NODE_BUILTINS = [
  "fs", "path", "os", "child_process", "http", "https", "net", "tls", "crypto", "stream", "zlib", "dns",
  "cluster", "worker_threads", "readline", "vm", "module", "url", "util", "events", "buffer", "assert",
  "querystring", "string_decoder", "punycode", "process", "timers", "tty", "constants", "http2", "inspector",
  "perf_hooks", "async_hooks", "dgram", "v8", "repl", "diagnostics_channel",
];
// Of these, paths Bayit doesn't have ("dayjs/plugin/utc") can still come from npm.
export const PARTS_FROM_NPM = ["lodash", "dayjs", "zustand"];
export const NODE_FROM_NPM = { buffer: "buffer", stream: "stream-browserify", string_decoder: "string_decoder", punycode: "punycode" };
export const MAX_PACKAGE_BYTES = 10 * 1024 * 1024; // per app, all packages together
const KEEP = /\.(js|cjs|mjs|jsx|json|ts|tsx)$/i;
// A package's own small pictures come along, as text the app can draw.
const PICTURE = /\.(png|jpe?g|gif|webp)$/i;
const MAX_PICTURE = 64 * 1024;
const keeps = (p) => KEEP.test(p) && !/\.d\.[cm]?ts$/i.test(p);

export class PackageError extends Error {}
/** What came isn't what the registry (or the app's own list) says it should be. */
export class HashError extends PackageError {}
/** A package with Swift / Kotlin: it can only come with a new build. */
export class NeedsBuildError extends PackageError {
  constructor(name, range = "latest") {
    super(t("ב-{0} יש קוד של iPhone או Android (Swift/Kotlin). חבילה כזו צריכה גרסה חדשה של בית.", name || "החבילה"));
    this.pkg = name;
    this.range = range;
  }
}

/** "name", "name@1.2", "@scope/name@^2", "name/part" -> { name, range, sub? }. */
export function parseSpec(spec) {
  const s = String(spec || "").trim();
  const at = s.indexOf("@", s.startsWith("@") ? 1 : 0);
  const whole = (at > 0 ? s.slice(0, at) : s).trim();
  // "firebase/app": the part of it that the app imports.
  const name = (whole.includes("..") ? whole : packageNameOf(whole)).toLowerCase();
  const sub = whole.slice(name.length + 1);
  const range = (at > 0 ? s.slice(at + 1) : "").trim() || "latest";
  if (!/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/.test(name)) throw new PackageError(t('"{0}" הוא לא שם של חבילה', s));
  return { name, range, ...(sub ? { sub } : {}) };
}

/** The package a specifier points at: "lodash/fp" -> "lodash", "@a/b/c" -> "@a/b". */
export const packageNameOf = (spec) => {
  const parts = String(spec).split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
};

// ---- versions (the parts of semver package.json files use) ----
const parseV = (v) => {
  const m = /^v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(?:-([\w.-]+))?/.exec(String(v).trim());
  if (!m) return null;
  const n = (x) => (x === undefined || x === "x" || x === "*" ? null : Number(x));
  return { major: Number(m[1]), minor: n(m[2]), patch: n(m[3]), pre: m[4] || "" };
};
const cmp = (a, b) => a.major - b.major || (a.minor || 0) - (b.minor || 0) || (a.patch || 0) - (b.patch || 0) || (a.pre ? (b.pre ? (a.pre < b.pre ? -1 : a.pre > b.pre ? 1 : 0) : -1) : b.pre ? 1 : 0);
const full = (p) => ({ major: p.major, minor: p.minor || 0, patch: p.patch || 0, pre: p.pre });

function satisfiesOne(v, comp) {
  comp = comp.trim();
  if (!comp || comp === "*" || comp === "x" || comp === "latest") return true;
  const m = /^(\^|~|>=|<=|>|<|=)?\s*(.+)$/.exec(comp);
  const op = m[1] || "";
  const p = parseV(m[2]);
  if (!p) return false;
  const lo = full(p);
  if (op === ">=") return cmp(v, lo) >= 0;
  if (op === ">") return cmp(v, lo) > 0;
  if (op === "<=") return cmp(v, lo) <= 0;
  if (op === "<") return cmp(v, lo) < 0;
  let hi;
  if (op === "^") {
    hi = p.major > 0 || p.minor === null ? { major: p.major + 1, minor: 0, patch: 0, pre: "" }
      : p.minor > 0 || p.patch === null ? { major: 0, minor: p.minor + 1, patch: 0, pre: "" }
      : { major: 0, minor: 0, patch: p.patch + 1, pre: "" };
  } else if (op === "~" || p.patch === null) {
    hi = p.minor === null ? { major: p.major + 1, minor: 0, patch: 0, pre: "" } : { major: p.major, minor: p.minor + 1, patch: 0, pre: "" };
  } else return cmp(v, lo) === 0;
  return cmp(v, lo) >= 0 && cmp(v, hi) < 0;
}

/** Does version v match the range ("^1.2", "1.x", ">=2 <3", "1 || 2", "1.2.3 - 1.4")? */
export function satisfies(version, range) {
  const v = parseV(version);
  if (!v) return false;
  return String(range || "*").split("||").some((part) => {
    const hy = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(part);
    const comps = hy ? [">=" + hy[1], "<=" + hy[2]] : part.trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1").split(/\s+/);
    // A pre-release only matches a range that names one.
    if (v.pre && !/-/.test(part)) return false;
    return comps.every((c) => satisfiesOne(v, c));
  });
}

/** The newest of the versions that matches (npm's dist-tags first for "latest" and other tags). */
export function pickVersion(meta, range) {
  const tags = meta?.["dist-tags"] || {};
  if (tags[range]) return tags[range];
  const versions = Object.keys(meta?.versions || {});
  if (versions.includes(range)) return range;
  const ok = versions.filter((v) => satisfies(v, range)).sort((a, b) => cmp(parseV(b), parseV(a)));
  if (tags.latest && ok.includes(tags.latest) && range !== "*") {
    // Like npm: prefer "latest" when it fits.
    return tags.latest;
  }
  return ok[0] || null;
}

// ---- the .tgz ----
const ZIPPED_PIECE = 16 * 1024;
/** What a .gz holds. */
export function* gunzipSteps(bytes) {
  const zip = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const n = zip.length;
  // Its last four bytes say how long it is open: one place for all of it, when that is believable.
  const said = n > 18 ? (zip[n - 4] | (zip[n - 3] << 8) | (zip[n - 2] << 16) | (zip[n - 1] << 24)) >>> 0 : 0;
  let out = new Uint8Array(said > n * 1100 ? n * 4 : said);
  let size = 0;
  const open = new Gunzip((piece) => {
    if (size + piece.length > out.length) {
      const more = new Uint8Array(Math.max(out.length * 2, size + piece.length));
      more.set(out.subarray(0, size));
      out = more;
    }
    out.set(piece, size);
    size += piece.length;
  });
  for (let at = 0; at < n || !at; at += ZIPPED_PIECE) {
    open.push(zip.subarray(at, at + ZIPPED_PIECE), at + ZIPPED_PIECE >= n);
    yield;
  }
  return out.subarray(0, size);
}

/** { path: Uint8Array } of the files in a .tgz, without the top folder ("package/"). */
export function* untgzSteps(bytes) {
  let tar;
  try {
    tar = yield* gunzipSteps(bytes);
    if (!tar.length) throw new Error("empty");
  } catch (e) {
    throw new PackageError(t("זה לא קובץ חבילה (.tgz)"));
  }
  const out = {};
  let longName = null;
  let count = 0;
  for (let off = 0; off + 512 <= tar.length; ) {
    if (++count % 64 === 0) yield;
    const head = tar.subarray(off, off + 512);
    if (head[0] === 0 && head.every((b) => b === 0)) break;
    const str = (a, b) => {
      let end = a;
      while (end < b && head[end]) end++;
      return strFromU8(head.subarray(a, end));
    };
    let name = str(0, 100);
    const prefix = str(345, 500);
    if (prefix) name = `${prefix}/${name}`;
    const size = parseInt(str(124, 136).trim() || "0", 8) || 0;
    const type = String.fromCharCode(head[156] || 48);
    const body = tar.subarray(off + 512, off + 512 + size);
    if (type === "L") longName = strFromU8(body).replace(/\0.*$/s, "");
    else {
      if (longName) name = longName;
      longName = null;
      if (type === "0" || type === "\0" || type === "7") out[name.replace(/^[^/]+\//, "")] = body;
    }
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
export const untgz = (bytes) => finish(untgzSteps(bytes));

const TEXT_PIECE = 48 * 1024;
/** Bytes as text, a piece at a time: no letter is cut in two. */
export function* textSteps(bytes) {
  if (typeof bytes === "string") return bytes;
  const parts = [];
  for (let at = 0; at < bytes.length; ) {
    let end = Math.min(at + TEXT_PIECE, bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end++;
    parts.push(strFromU8(bytes.subarray(at, end)));
    at = end;
    yield;
  }
  return parts.join("");
}

/** Does the package bring native code? It would need a new build. (Its examples and tests don't count.) */
export const hasNativeCode = (paths) =>
  paths.some(
    (p) =>
      !/(^|\/)(examples?|demos?|samples?|tests?|__tests__|docs|playground|fixtures)([-_ ][^/]*)?\//i.test(p) &&
      (/\.(podspec|swift|m|mm|kt|java|gradle)$/i.test(p) || /^(ios|android|cpp)\//.test(p)),
  );

// Apple's frameworks and React Native itself: what a package's own code may lean on.
const OWN_PODS = /^(Expo$|ExpoModulesCore$|ExpoModulesTestCore$|React|RCT|Yoga|hermes|fmt|glog|boost|DoubleConversion|fast_float|SocketRocket|FBLazyVector)/;
// What a package's Swift may import: Apple's frameworks and Expo's base, not somebody else's library.
const APPLE = /^(ExpoModulesCore|Expo|React|React_\w+|RCT\w*|Foundation|UIKit|SwiftUI|Combine|CoreGraphics|CoreLocation|CoreTelephony|CoreMotion|CoreBluetooth|CoreMedia|CoreImage|CoreText|CoreServices|CoreData|CoreML|CoreNFC|CoreHaptics|CoreVideo|CoreAudio|CoreAudioKit|CoreSpotlight|MobileCoreServices|UniformTypeIdentifiers|AVFoundation|AVFAudio|AVKit|AudioToolbox|Accelerate|ActivityKit|AdSupport|AdServices|AppIntents|AppTrackingTransparency|AuthenticationServices|BackgroundTasks|CallKit|CarPlay|Charts|ClassKit|CloudKit|CommonCrypto|Contacts|ContactsUI|CryptoKit|Darwin|DeclaredAgeRange|DeviceActivity|DeviceCheck|Dispatch|EventKit|EventKitUI|ExternalAccessory|FamilyControls|GameController|GameKit|HealthKit|HealthKitUI|HomeKit|ImageIO|Intents|IntentsUI|JavaScriptCore|LinkPresentation|LocalAuthentication|ManagedSettings|MapKit|MediaPlayer|MessageUI|Metal|MetalKit|MultipeerConnectivity|MusicKit|NaturalLanguage|NearbyInteraction|Network|NetworkExtension|ObjectiveC|os|OSLog|PassKit|PDFKit|PencilKit|Photos|PhotosUI|PushKit|QuartzCore|QuickLook|QuickLookThumbnailing|RealityKit|ReplayKit|SafariServices|ScreenTime|Security|SensorKit|ShazamKit|Social|SoundAnalysis|Speech|SpriteKit|StoreKit|Swift|Symbols|SystemConfiguration|TipKit|Translation|UserNotifications|UserNotificationsUI|VideoToolbox|Vision|VisionKit|WatchConnectivity|WeatherKit|WebKit|WidgetKit|WorkoutKit|XCTest)$/;
const ASIDE = /(^|\/)(examples?|demos?|samples?|tests?|__tests__|\w*Tests|docs|playground|fixtures|macos|osx|windows|tvos|watchos|Pods|node_modules)([-_ ][^/]*)?\//i;
const CPP = /\bnamespace\s+\w+|\bstd::|\bjsi::|\btemplate\s*</;
const MAX_OWN_CODE = 1536 * 1024;
/** The text without its View(...) { } parts, which the phone would have to draw. */
const noViews = (s) => {
  let out = s;
  for (let m; (m = /\bView\s*\([^)]*\)\s*\{/.exec(out)); ) {
    let i = m.index + m[0].length;
    for (let d = 1; i < out.length && d; i++) d += out[i] === "{" ? 1 : out[i] === "}" ? -1 : 0;
    out = out.slice(0, m.index) + out.slice(i);
  }
  return out;
};
/**
 * The package's own Objective-C, when all of it can run in the sandbox
 * (scripts/langs/objcRuntime.js): it needs no library from elsewhere, and its
 * modules are written in Objective-C. Returns { path: text } or null.
 */
export function* objcSourceSteps(rawFiles) {
  const read = (p) => (typeof rawFiles[p] === "string" ? rawFiles[p] : strFromU8(rawFiles[p]));
  const paths = Object.keys(rawFiles).filter((p) => !ASIDE.test(p));
  for (const p of paths.filter((x) => /\.podspec$/.test(x))) {
    if (/^[^#\n]*\b(spm_dependency|(?!install_)\w+_dependency\s*\()/m.test(read(p))) return null;
    for (const m of read(p).matchAll(/^[^#\n]*\.(?:\w+_)?dependency\s*\(?\s*["']([^"']+)/gm)) if (!OWN_PODS.test(m[1])) return null;
  }
  const out = {};
  let size = 0;
  for (const p of paths) if (/\.(h|m|mm|swift)$/.test(p) && !/^(android|cpp|windows|macos)\/|(^|\/)spm-\w+\/.*\.swift$|(^|\/)Package(@[\w.-]+)?\.swift$/.test(p)) {
    size += (out[p] = read(p)).length;
    // More than a phone should read in one go: no need to look at the rest.
    if (size > MAX_OWN_CODE) return null;
    yield;
  }
  const code = [];
  for (const [p, s] of Object.entries(out)) {
    if (/\.mm?$/.test(p) && !CPP.test(s.replace(/#\s*if(def)?\s+RCT_NEW_ARCH_ENABLED[\s\S]*?#\s*(else|endif)|-\s*\(std::shared_ptr<[\s\S]*?\n\}/g, ""))) code.push([p, s]);
    yield;
  }
  const swift = Object.entries(out).filter(([p]) => /\.swift$/.test(p)).map(([, s]) => s);
  for (const s of swift) {
    yield;
    for (const m of s.matchAll(/^\s*(?:@[\w()]+\s+|(?:public|internal|private|fileprivate|package)\s+)*import\s+(?:(?:struct|class|enum|protocol|func|var|let|typealias)\s+)?(\w+)/gm)) if (!APPLE.test(m[1]) && !paths.some((p) => p.split(/[/.]/).includes(m[1]) || /\.podspec$/.test(p) && read(p).includes(`module_name = '${m[1]}'`))) return null; // (a part of its own is fine)
  }
  // Somebody has to give JavaScript something: React Native's modules, or Expo's that are more than a view.
  const gives = code.some(([, s]) => /\bRCT_EXPORT_MODULE\b/.test(s) || (swift.length > 0 && /\bRCT_EXTERN_(REMAP_)?MODULE\b/.test(s))) || swift.some((s) => /\bModuleDefinition\b/.test(s) && (noViews(s).match(/\b(Async)?Function\s*\(/g) || []).length > (/\bView\s*\(/.test(s) ? 2 : 0));
  if (!gives || code.some(([, s]) => /\bEX_(EXPORT|REGISTER)_(MODULE|SINGLETON_MODULE|EXPORTED_MODULE)\b/.test(s)) || (!swift.length && code.some(([, s]) => /\bRCT_EXTERN_(REMAP_)?MODULE\b/.test(s)))) return null;
  return out;
}
export const objcSourceOf = (rawFiles) => finish(objcSourceSteps(rawFiles));

// ---- resolving inside a package (the sandbox follows `entries` and `links`) ----
// Read in the order the package wrote them, except that "require" goes before "import".
const CONDITIONS = new Set(["react-native", "browser", "require", "default", "import"]);
/** The file an "exports" target means here, or null. ok(path): the file is really there. */
const pickExport = (target, ok = (x) => x) => {
  if (typeof target === "string") return ok(target) || null;
  if (Array.isArray(target)) {
    for (const x of target) {
      const r = pickExport(x, ok);
      if (r) return r;
    }
    return null;
  }
  if (target && typeof target === "object") {
    // The code here is loaded with require: "import" only when nothing else fits.
    const all = Object.keys(target).filter((c) => CONDITIONS.has(c));
    const keys = [...all.filter((c) => c !== "import"), ...all.filter((c) => c === "import")];
    for (const c of keys) {
      const r = pickExport(target[c], ok);
      if (r) return r;
    }
  }
  return null;
};
const norm = (p) => {
  const out = [];
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
};
const ENDINGS = ["", ".js", ".cjs", ".mjs", ".jsx", ".json", ".ts", ".tsx"];
const PHONE_ENDINGS = [".native.js", ".native.ts", ".native.tsx"];

/** The file a path means: itself, with .js/.json/.ts, or a folder's index. */
export function fileOf(files, p) {
  p = norm(p);
  // "./x.js" written in TypeScript is x.ts.
  const bare = /\.[cm]?jsx?$/.test(p) ? p.replace(/\.[cm]?jsx?$/, "") : null;
  const tries = [
    ...PHONE_ENDINGS.map((e) => p + e),
    ...ENDINGS.map((e) => p + e),
    ...(p ? PHONE_ENDINGS.map((e) => `${p}/index${e}`) : []),
    ...(p ? ENDINGS.slice(1).map((e) => `${p}/index${e}`) : ENDINGS.slice(1).map((e) => `index${e}`)),
    ...(bare ? [`${bare}.ts`, `${bare}.tsx`] : []),
  ];
  for (const c of tries) if (c && files[c] !== undefined) return c;
  if (p && files[`${p}/package.json`] !== undefined) {
    try {
      const pj = JSON.parse(files[`${p}/package.json`]);
      for (const main of [pj["react-native"], pj.browser, pj.main, pj.module]) {
        const f = typeof main === "string" && fileOf(files, `${p}/${main}`);
        if (f) return f;
      }
    } catch (e) {}
  }
  return null;
}

/** The file of "name" or "name/sub" inside the package with this package.json. */
export function entryOf(pkgJson, files, sub = "") {
  const pj = pkgJson || {};
  const found = (p) => fileOf(files, p);
  const ex = pj.exports;
  if (ex && typeof ex === "object" && !Array.isArray(ex) && Object.keys(ex).some((k) => k.startsWith("."))) {
    const key = sub ? `./${sub}` : ".";
    if (ex[key] !== undefined) {
      const f = pickExport(ex[key], found);
      if (f) return f;
    } else {
      // "./lib/*": the longest beginning that fits wins, as in Node.
      const stars = Object.keys(ex)
        .filter((k) => k.includes("*") && key.startsWith(k.split("*")[0]) && key.endsWith(k.split("*")[1]))
        .sort((a, b) => b.indexOf("*") - a.indexOf("*"));
      for (const k of stars) {
        const [pre, post] = k.split("*");
        const mid = key.slice(pre.length, key.length - post.length);
        const f = pickExport(ex[k], (x) => found(x.split("*").join(mid)));
        if (f) return f;
      }
    }
  } else if (!sub && ex) {
    const f = pickExport(ex, found);
    if (f) return f;
  }
  if (sub) return fileOf(files, sub);
  for (const field of ["react-native", "browser", "main", "module"]) {
    if (typeof pj[field] === "string") {
      const f = fileOf(files, pj[field]);
      if (f) return f;
    }
  }
  return fileOf(files, "index");
}

/**
 * What a package swaps on phones and in browsers ("browser" and "react-native"
 * maps, and its own "#names"): swap(file it was asked from, specifier,
 * file it means or null) gives a specifier, false (nothing), or undefined (no change).
 */
function swapper(pj, files) {
  const map = {};
  for (const field of ["browser", "react-native"]) {
    if (pj[field] && typeof pj[field] === "object") Object.assign(map, pj[field]);
  }
  const byFile = {};
  const byName = {};
  for (const [from, to] of Object.entries(map)) {
    if (from.startsWith(".") || files[norm(from)] !== undefined) {
      const f = fileOf(files, from);
      if (f) byFile[f] = to;
    } else byName[from] = to;
  }
  const target = (to) => {
    if (to === false) return false;
    if (typeof to !== "string") return undefined;
    if (!to.startsWith(".")) return to;
    const f = fileOf(files, to);
    return f ? `./${f}` : undefined;
  };
  return (spec, file) => {
    if (file !== null) return file in byFile && target(byFile[file]) !== `./${file}` ? target(byFile[file]) : undefined;
    if (spec in byName) return target(byName[spec]);
    if (spec.startsWith("#") && pj.imports) {
      let found = null;
      const hit = pickExport(pj.imports[spec], (x) => {
        if (!x.startsWith(".")) return (found = x);
        const f = fileOf(files, x);
        return f && (found = `./${f}`);
      });
      return hit ? found : undefined;
    }
    return undefined;
  };
}

/** What a file imports or requires (static strings only). */
export function* specifierSteps(code) {
  const out = new Set();
  const re = /(?:\brequire\s*\(\s*|\bimport\s*\(\s*|\bfrom\s*|\bimport\s+)(["'])([^"'\n]+)\1/g;
  for (let at = 0; at < code.length || !at; at += READ_PIECE) {
    // One letter from before (a word that began there isn't a new one), and room for an import that crosses the end.
    const from = Math.max(0, at - 1);
    const part = code.length <= READ_PIECE ? code : code.slice(from, at + READ_PIECE + 1000);
    re.lastIndex = 0;
    for (let m = re.exec(part); m && (part === code || from + m.index < at + READ_PIECE); m = re.exec(part)) if (from + m.index >= at) out.add(m[2]);
    yield;
  }
  return [...out];
}
const READ_PIECE = 32 * 1024;
export const specifiersIn = (code) => finish(specifierSteps(String(code)));

/** A smaller build of the same file, when the package has one ("x.min.js" beside a big "x.js"). */
const smaller = (files, f, sizes) => {
  if (!f || sizes[f].length < 1024 * 1024) return f;
  const min = f.replace(/\.([cm]?js)$/, ".min.$1");
  return min !== f && files[min] !== undefined ? min : f;
};

/**
 * Keeps the JavaScript files of a package that are reachable from what is
 * used of it: subs is the set of paths imported ("" is the package itself,
 * "fp" is "name/fp"); all: also every path its "exports" names (a package
 * the user adds). Returns { version, main, entries, links, files,
 * deps: { name: { range, subs, optional } } }.
 */
export const trimPackage = (rawFiles, options) => finish(trimSteps(rawFiles, options));
export function* trimSteps(rawFiles, { name, subs = new Set([""]), all = false, soft = false, objc = false } = {}) {
  const paths = Object.keys(rawFiles);
  const own = hasNativeCode(paths) ? objc && (yield* objcSourceSteps(rawFiles)) : undefined;
  if (own !== undefined && !own) throw new NeedsBuildError(name);
  // Each file is read as text only when something needs what is in it: most packages hold far more than is used.
  const text = {};
  const sizes = {};
  const made = new Map();
  const lazy = (name, p) => {
    sizes[name] = rawFiles[p];
    Object.defineProperty(text, name, {
      enumerable: true,
      configurable: true,
      get: () => {
        if (!made.has(p)) made.set(p, typeof rawFiles[p] === "string" ? rawFiles[p] : strFromU8(rawFiles[p]));
        return made.get(p);
      },
    });
  };
  for (const p of paths) if (keeps(p) || p === "package.json") lazy(p, p);
  // Its Objective-C runs, so its files for iPhone ("index.ios.js") are the ones to open.
  if (own) for (const p of Object.keys(text)) if (/\.ios\.(js|ts|tsx)$/.test(p)) lazy(p.replace(".ios.", ".native."), p);
  yield;
  let pj = {};
  try {
    pj = JSON.parse(text["package.json"] || "{}");
  } catch (e) {}
  const label = name || pj.name || "החבילה";
  const swap = swapper(pj, text);
  const open = (sub) => {
    const f = entryOf(pj, text, sub);
    const to = f && swap(f, f);
    return smaller(text, typeof to === "string" && to.startsWith("./") ? to.slice(2) : f, sizes);
  };
  const paths_ = pj.exports && typeof pj.exports === "object" ? Object.keys(pj.exports).filter((k) => k.startsWith("./") && !k.includes("*") && !/\.(json|css|map)$/.test(k)).map((k) => k.slice(2)) : [];
  const main = open("");
  const entries = {};
  const queue = [];
  for (const sub of subs) {
    const f = sub ? open(sub) : main;
    // firebase: nothing at "firebase" itself, only "firebase/app" and the like.
    if (!f && !sub && paths_.length && subs.size > 1) continue;
    // A package another one asks for a part of that isn't there: only that import fails, when it runs.
    if (!f && soft) continue;
    if (!f && !sub && paths_.length) throw new PackageError(t("ב-{0} מייבאים חלק מסוים, למשל {1}", label, `${label}/${paths_[0]}`));
    if (!f) throw new PackageError(sub ? t("אין ב-{0} קובץ בשם {1}", label, sub) : t("ב-{0} אין קובץ JavaScript לפתוח", label));
    entries[sub] = f;
    queue.push(f);
  }
  // Sub-paths named in "exports" can be imported too (like "pkg/sub").
  if (all) {
    for (const sub of paths_) {
      yield;
      const f = open(sub);
      if (f && entries[sub] === undefined) {
        entries[sub] = f;
        queue.push(f);
      }
    }
  }
  const keep = { "package.json": text["package.json"] || "{}" };
  const used = new Map();
  const links = {};
  const want = (spec) => {
    const n = packageNameOf(spec);
    if (!used.has(n)) used.set(n, new Set());
    used.get(n).add(spec.slice(n.length + 1).replace(/\/$/, ""));
  };
  while (queue.length) {
    const f = queue.pop();
    if (keep[f] !== undefined && f !== "package.json") continue;
    if (sizes[f] && sizes[f].length > TEXT_PIECE && !made.has(f) && typeof sizes[f] !== "string") made.set(f, yield* textSteps(sizes[f]));
    yield;
    keep[f] = text[f];
    if (/\.json$/i.test(f)) continue;
    const dir = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "";
    const link = (spec, to) => ((links[f] = links[f] || {})[spec] = to);
    for (const spec of yield* specifierSteps(text[f])) {
      const own = spec.startsWith(".") || spec.startsWith("/") ? fileOf(text, spec.startsWith("/") ? spec : `${dir}/${spec}`) : null;
      if (own === null && /^[./]/.test(spec)) {
        const pic = PICTURE.test(spec) ? norm(spec.startsWith("/") ? spec : `${dir}/${spec}`) : null;
        yield;
        const at = pic && [pic, pic.replace(/\.(\w+)$/, "@2x.$1"), pic.replace(/\.(\w+)$/, "@3x.$1")].find((p) => rawFiles[p] && rawFiles[p].length <= MAX_PICTURE);
        if (at) {
          keep[pic] = `data:image/${/\.(\w+)$/.exec(pic)[1].toLowerCase().replace("jpg", "jpeg")};base64,${toBase64(rawFiles[at])}`;
          link(spec, `./${pic}`);
        }
        continue;
      }
      const to = swap(spec, own);
      if (to === false) link(spec, false);
      else if (typeof to === "string") {
        link(spec, to);
        if (to.startsWith("./")) queue.push(to.slice(2));
        else want(to);
      } else if (own !== null) {
        if (keep[own] === undefined) queue.push(own);
      } else if (packageNameOf(spec) === pj.name) {
        // The package imports itself by its name.
        const e = open(spec.slice(pj.name.length + 1));
        if (e) {
          link(spec, `./${e}`);
          queue.push(e);
        }
      } else want(spec);
    }
  }
  const declared = { ...(pj.peerDependencies || {}), ...(pj.optionalDependencies || {}), ...(pj.dependencies || {}) };
  const deps = {};
  for (const [d0, dSubs] of used) {
    const d = d0.replace(/^node:/, "");
    const node = NODE_BUILTINS.includes(d);
    // Its own copy of one of Node's modules ("events"), as it asked.
    if (node && declared[d] === undefined) {
      const from = !pj.browser || pj.browser[d] !== false ? NODE_FROM_NPM[d] : null;
      if (from) deps[from] = { range: "latest", subs: new Set([...dSubs, ""]), optional: true };
      continue;
    }
    if (d === pj.name) continue;
    if (PROVIDED.includes(d)) {
      // Bayit has the package itself, but not every path in it (dayjs/plugin/utc).
      const more = [...dSubs].filter((x) => x && PARTS_FROM_NPM.includes(d) && d !== "lodash");
      if (more.length) deps[d] = { range: declared[d] || "latest", subs: new Set(more) };
      continue;
    }
    // Babel puts this one in what it writes, and packages forget to say they need it.
    if (declared[d] === undefined && d === "@babel/runtime") declared[d] = "^7.0.0";
    // React Native brings this one, and packages lean on that.
    if (declared[d] === undefined && d === "invariant") declared[d] = "^2.2.4";
    if (declared[d] !== undefined) {
      const optional = pj.dependencies?.[d] === undefined && (pj.optionalDependencies?.[d] !== undefined || pj.peerDependenciesMeta?.[d]?.optional === true);
      deps[d] = { range: declared[d], subs: dSubs, ...(optional ? { optional: true } : {}) };
    }
  }
  return { version: pj.version || "0.0.0", main: main || null, entries, links, files: keep, deps, ...(own ? { objc: own } : {}) };
}

// ---- the app's package.json and patch files ----
/** The packages an app's package.json asks for: { name: range } (ones SalaryApp has are left out). */
export function manifestOf(text) {
  let pj;
  try {
    pj = typeof text === "string" ? JSON.parse(text) : text;
  } catch (e) {
    throw new PackageError(t("package.json לא נקרא"));
  }
  const out = {};
  for (const [n, r] of Object.entries({ ...(pj?.peerDependencies || {}), ...(pj?.dependencies || {}) })) {
    const name = String(n).toLowerCase();
    if (PROVIDED.includes(name) || NODE_BUILTINS.includes(name)) continue;
    // Only versions from npm (not git or local paths).
    if (typeof r === "string" && !/^(git|github:|file:|link:|https?:|workspace:)/.test(r)) out[name] = r;
  }
  return out;
}

/**
 * Splits patch files (patch-package style: diffs of node_modules/<name>/...)
 * into { [package]: [{ path, hunks, created, removed }] }.
 */
export function parsePatches(texts) {
  const out = {};
  for (const text of texts || []) {
    const lines = String(text).replace(/\r\n/g, "\n").split("\n");
    let cur = null;
    let hunk = null;
    const pathOf = (l) => l.replace(/^(---|\+\+\+)\s+/, "").replace(/\t.*$/, "").trim();
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.startsWith("--- ") && lines[i + 1]?.startsWith("+++ ")) {
        const from = pathOf(l);
        const to = pathOf(lines[i + 1]);
        const real = to === "/dev/null" ? from : to;
        const m = /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)\/(.+)$/.exec(real);
        if (!m) throw new PackageError(t("קובץ התיקון לא מכוון לחבילה (node_modules/...)"));
        cur = { path: m[2], hunks: [], created: from === "/dev/null", removed: to === "/dev/null" };
        (out[m[1].toLowerCase()] = out[m[1].toLowerCase()] || []).push(cur);
        hunk = null;
        i++;
        continue;
      }
      const h = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(l);
      if (h && cur) {
        hunk = { at: Number(h[1]), old: [], new: [] };
        cur.hunks.push(hunk);
        continue;
      }
      if (!hunk) continue;
      if (l.startsWith(" ")) {
        hunk.old.push(l.slice(1));
        hunk.new.push(l.slice(1));
      } else if (l.startsWith("-")) hunk.old.push(l.slice(1));
      else if (l.startsWith("+")) hunk.new.push(l.slice(1));
      else if (l === "" && i < lines.length - 1) {
        hunk.old.push("");
        hunk.new.push("");
      }
    }
  }
  return out;
}

/** Applies one package's file diffs to its files ({ path: text }); returns new files. */
export function applyPatch(files, diffs, name) {
  const out = { ...files };
  for (const d of diffs || []) {
    if (d.removed) {
      delete out[d.path];
      continue;
    }
    let lines = d.created ? [] : String(out[d.path] ?? "").split("\n");
    if (!d.created && out[d.path] === undefined) throw new PackageError(t("תיקון ל-{0}: אין קובץ {1}", name, d.path));
    let shift = 0;
    for (const h of d.hunks) {
      const want = h.old;
      const guess = Math.max(0, h.at - 1 + shift);
      let at = -1;
      const fits = (k) => k >= 0 && k + want.length <= lines.length && want.every((x, j) => lines[k + j] === x);
      for (let r = 0; r <= lines.length && at < 0; r++) {
        if (fits(guess + r)) at = guess + r;
        else if (r && fits(guess - r)) at = guess - r;
      }
      if (d.created && !want.length) at = 0;
      if (at < 0) throw new PackageError(t("תיקון ל-{0}: השינוי בשורה {1} של {2} לא מתאים לגרסה הזו", name, h.at, d.path));
      lines = [...lines.slice(0, at), ...h.new, ...lines.slice(at + want.length)];
      shift += h.new.length - want.length;
    }
    out[d.path] = lines.join("\n");
  }
  return out;
}

export const sizeOf = (pkgs) =>
  Object.values(pkgs || {}).reduce((n, p) => n + Object.values({ ...p.files, ...p.objc }).reduce((m, c) => m + String(c).length, 0), 0);

/** "name@1.2.3" -> "name", "name" -> "name": the package a key in the store is. */
export const nameOfKey = (key) => {
  const at = key.indexOf("@", 1);
  return at > 0 ? key.slice(0, at) : key;
};

/** Is what's installed enough for these paths of it? (Older installs didn't note them.) */
const hasSubs = (have, subs) => [...subs].every((x) => (have.entries ? have.entries[x] !== undefined : x === "" ? !!have.main : true));

/**
 * Installs a package and what it needs into `installed` (a copy is returned).
 * get(name, range) resolves to { version, bytes, integrity } of the package's .tgz;
 * for an opened file, pass first: { bytes } and the name is read from it.
 * paths: parts of it the app's code imports ("app" of "firebase/app").
 * pace: gives the screen its turn in the middle (jobs/pace.js).
 */
export async function installPackage(spec, installed, get, first = null, { patches = {}, native = {}, paths = [], away = null, objc = false, pace = null } = {}) {
  let out = { ...(installed || {}) };
  const patched = [];
  // A package with a patch file gets it before anything is traced.
  const readTgz = async (name, bytes) => {
    const files = await spread(untgzSteps(bytes), pace);
    if (!patches[name]) return files;
    const text = {};
    for (const [p, b] of Object.entries(files)) text[p] = keeps(p) || p === "package.json" ? strFromU8(b) : b;
    if (!patched.includes(name)) patched.push(name);
    return applyPatch(text, patches[name], name);
  };
  const nameIn = (files) => {
    try {
      const pj = files["package.json"];
      return String(JSON.parse(typeof pj === "string" ? pj : strFromU8(pj)).name || "").toLowerCase();
    } catch (e) {
      return "";
    }
  };
  let top;
  let range = "*";
  let given = null;
  let topSubs = new Set(["", ...paths]);
  if (first) {
    given = await spread(untgzSteps(first.bytes), pace);
    top = nameIn(given);
    if (top && patches[top]) given = await readTgz(top, first.bytes);
    if (!top) throw new PackageError(t("לחבילה אין שם"));
  } else {
    const p = parseSpec(spec);
    top = p.name;
    range = p.range;
    if (p.sub) topSubs.add(p.sub);
  }
  if (PROVIDED.includes(top)) {
    topSubs.delete("");
    if (!PARTS_FROM_NPM.includes(top) || !topSubs.size) throw new PackageError(t("{0} כבר כלולה בבית", top));
  }
  // A native package this build was compiled with: nothing to download.
  if (native[top]) return { packages: out, name: top, added: [], patched, native: native[top] };

  // One node for each version of a package that is needed.
  const nodes = []; // { name, range, subs, user, files?, version?, integrity?, key?, done? }
  const added = [];
  const skipped = [];
  const taken = (key) => nodes.some((n) => n.key === key);
  const download = async (n) => {
    if (n.files) return;
    const r = await get(n.name, n.range);
    n.files = await readTgz(n.name, r.bytes);
    n.version = r.version;
    n.integrity = r.integrity;
  };
  const versionIn = (files) => {
    try {
      const pj = files["package.json"];
      return JSON.parse(typeof pj === "string" ? pj : strFromU8(pj)).version || "0.0.0";
    } catch (e) {
      return "0.0.0";
    }
  };
  /** The node for a dependency: one already here whose version fits, or a new one. */
  const nodeFor = (name, r, subs) => {
    const fits = (n) => n.name === name && (n.version ? satisfies(n.version, r) || r === "latest" || !parseV(String(r).replace(/^\D+/, "")) : n.range === r);
    // "preact": "npm:other-name@1": another package under this name.
    const alias = /^npm:((?:@[^/]+\/)?[^@]+)(?:@(.+))?$/.exec(String(r));
    if (alias) return nodeFor(alias[1].toLowerCase(), alias[2] || "latest", subs);
    let n = nodes.find(fits);
    // One that waits for its download, asked for in an exact version ("0.9.13" for "0.x").
    n = n || nodes.find((x) => x.name === name && !x.version && /^\d+\.\d+\.\d+/.test(x.range) && satisfies(x.range, r));
    if (n) {
      subs.forEach((x) => n.subs.add(x));
      return n;
    }
    n = { name, range: r, subs: new Set(subs), user: false };
    // An installed one that fits stays as it is, with nothing to download.
    const key = Object.keys(out).find((k) => nameOfKey(k) === name && !taken(k) && (r === "latest" || satisfies(out[k].version, r)));
    if (key && !patches[name]) {
      n.version = out[key].version;
      n.key = key;
      n.have = out[key];
    }
    nodes.push(n);
    return n;
  };
  nodes.push({ name: top, range, subs: topSubs, user: true, files: given || undefined, version: given ? versionIn(given) : undefined });

  for (let guard = 0; guard < 2000; guard++) {
    const n = nodes.find((x) => !x.done || [...x.subs].some((y) => !x.done.has(y)));
    if (!n) break;
    if (n.have && hasSubs(n.have, n.subs)) {
      n.done = new Set(n.subs);
      continue;
    }
    if (n.have) {
      // More of it is needed than was kept: the same version again.
      n.range = n.version;
      n.user = !!n.have.user;
      (n.have.entries ? Object.keys(n.have.entries) : [""]).forEach((x) => n.subs.add(x));
      n.have = null;
    }
    let pkg;
    try {
      await download(n);
      pkg = await spread(trimSteps(n.files, { name: n.name, subs: n.subs, all: n.user && !n.small && !paths.length, soft: !n.user, objc }), pace);
      // Everything it exports is too much: only what is asked for.
      if (n.user && !n.small && !PROVIDED.includes(n.name) && sizeOf({ x: pkg }) > MAX_PACKAGE_BYTES / 2) {
        n.small = true;
        pkg = await spread(trimSteps(n.files, { name: n.name, subs: n.subs, objc }), pace);
      }
    } catch (e) {
      if (stopsAll(e)) throw e;
      if (n.optional && !(e instanceof HashError)) {
        // Something it can do without (a peer it marks optional).
        nodes.splice(nodes.indexOf(n), 1);
        skipped.push(n.name);
        continue;
      }
      if (e instanceof NeedsBuildError && away && n.name !== top) {
        // The rest of the package may well work without it.
        away[n.name] = n.asked || n.range;
        nodes.splice(nodes.indexOf(n), 1);
        skipped.push(n.name);
        continue;
      }
      if (e instanceof NeedsBuildError) {
        e.range = n.asked || n.range;
        if (n.name !== top) e.message = t("{0} צריכה את {1}: {2}", top, n.name, e.message);
      }
      throw e;
    }
    if (!n.key) {
      const free = (k) => !taken(k) && (out[k] === undefined || n.user || out[k].version === n.version);
      n.key = free(n.name) ? n.name : `${n.name}@${n.version}`;
    }
    n.pkg = pkg;
    n.done = new Set(n.subs);
    n.links = {};
    for (const [d, info] of Object.entries(pkg.deps)) {
      if (native[d] || skipped.includes(d)) continue; // compiled into this build
      const before = nodes.length;
      const dep = nodeFor(d, info.range, info.subs);
      if (nodes.length > before && info.optional) dep.optional = true;
      n.links[d] = dep;
    }
  }
  for (const n of nodes) {
    if (!n.pkg) continue;
    const was = out[n.key];
    const deps = Object.entries(n.links).filter(([, d]) => d.key);
    const use = Object.fromEntries(deps.filter(([d, x]) => x.key !== d).map(([d, x]) => [d, x.key]));
    out[n.key] = {
      version: n.version || n.pkg.version,
      ...(n.integrity ? { integrity: n.integrity } : {}),
      main: n.pkg.main,
      entries: n.pkg.entries,
      ...(Object.keys(n.pkg.links).length ? { links: n.pkg.links } : {}),
      files: n.pkg.files,
      ...(n.pkg.objc ? { objc: n.pkg.objc } : {}),
      deps: deps.map(([, x]) => x.key),
      ...(Object.keys(use).length ? { use } : {}),
      user: n.user || !!was?.user,
    };
    added.push(n.key);
  }
  out = prune(out);
  if (sizeOf(out) > MAX_PACKAGE_BYTES) {
    throw new PackageError(t("גדול מדי: כל החבילות של אפליקציה יחד יכולות לתפוס עד {0} MB", Math.round(MAX_PACKAGE_BYTES / 1024 / 1024)));
  }
  return { packages: out, name: top, added: added.filter((k) => out[k]), patched, skipped };
}

/** Without the packages that nothing the user added still reaches. */
function prune(all) {
  const reach = new Set();
  const walk = (n) => {
    if (reach.has(n) || !all[n]) return;
    reach.add(n);
    (all[n].deps || []).forEach(walk);
  };
  Object.keys(all).filter((n) => all[n].user).forEach(walk);
  return Object.fromEntries(Object.entries(all).filter(([n]) => reach.has(n)));
}

/**
 * Installs everything an app's package.json lists that isn't there yet
 * (or doesn't fit the range). paths: { name: [parts the app imports] }.
 * onStep(name, how many are done, of how many).
 * Returns { packages, added, failed: [{ name, error }] }.
 */
export async function installManifest(manifest, installed, get, { patches = {}, native = {}, paths = {}, objc = false, pace = null, onStep = null } = {}) {
  let pkgs = { ...(installed || {}) };
  const added = [];
  const failed = [];
  const needsBuild = {};
  const all = Object.entries(manifest || {});
  let count = 0;
  for (const [name, range] of all) {
    onStep?.(name, count++, all.length);
    if (native[name]) continue;
    if (pkgs[name]?.user && fitsRange(pkgs[name].version, range) && !patches[name] && hasSubs(pkgs[name], paths[name] || [])) continue;
    try {
      const r = await installPackage(`${name}@${range}`, pkgs, get, null, { patches, native: { ...native, ...needsBuild }, paths: paths[name] || [], away: needsBuild, objc, pace });
      pkgs = r.packages;
      added.push(...r.added);
    } catch (e) {
      if (stopsAll(e)) throw e;
      if (e instanceof NeedsBuildError) needsBuild[e.pkg || name] = e.pkg === name || !e.pkg ? range : e.range;
      else failed.push({ name, error: String(e?.message || e) });
    }
  }
  return { packages: pkgs, added, failed, needsBuild };
}

const fitsRange = (version, range) => range === "latest" || satisfies(version, range);

/** What still has to be installed for the app's package.json: [name]. */
export const missingFrom = (manifest, installed, native = {}) =>
  Object.entries(manifest || {}).filter(([n, r]) => !native[n] && (!installed?.[n] || !fitsRange(installed[n].version, r))).map(([n]) => n);

/** The text for the build's "native_packages" box: "name@range, ...". */
export const buildListText = (needed) =>
  Object.entries(needed || {})
    .map(([n, r]) => (r && r !== "latest" ? `${n}@${r}` : n))
    .join(", ");

/** Removes a package (dependencies no other package uses go too). */
export function removePackage(installed, name) {
  const out = { ...(installed || {}) };
  delete out[name];
  return prune(out);
}

// ---- the exact versions and hashes of an app's packages, for sharing it ----
/** { key: [version, integrity] } of everything installed from a registry. */
export const lockOf = (installed) =>
  Object.fromEntries(Object.entries(installed || {}).filter(([, p]) => p.integrity).map(([k, p]) => [k, [p.version, p.integrity, ...(p.objc ? ["objc"] : [])]]));

/**
 * The same getter, but what the lock lists comes in that exact version and
 * must have that exact hash; anything else is taken as usual.
 */
export const lockedGetter = (get, lock) => async (name, range) => {
  const hit = Object.entries(lock || {}).find(([k, [v]]) => nameOfKey(k) === name && (range === "latest" || range === v || satisfies(v, range)));
  if (!hit) return get(name, range);
  const [version, integrity] = hit[1];
  const r = await get(name, version);
  if (r.integrity !== integrity) throw new HashError(t("{0} השתנתה מאז שהאפליקציה נבנתה (חתימה אחרת), אז היא לא הותקנה", `${name}@${version}`));
  return r;
};

// ---- the npm registry ----
const REGISTRY = "https://registry.npmjs.org/";
const urlName = (name) => name.replace("/", "%2F");

/** The bytes of an answer. */
export const bytesOf = async (res) => {
  const b = res.bytes ? await res.bytes() : await res.arrayBuffer();
  return b instanceof Uint8Array ? b : new Uint8Array(b);
};

/** Metadata, then the .tgz of the chosen version, checked against its hash. */
export function npmGetter(fetchFn, { hash, pace = null } = {}) {
  const metas = new Map(); // read once for each package, however many need it
  const metaOf = (name) => {
    if (!metas.has(name)) {
      const ask = (async () => {
        const res = await fetchFn(`${REGISTRY}${urlName(name)}`, { headers: { Accept: "application/vnd.npm.install-v1+json" } });
        if (res.status === 404) throw new PackageError(t("אין חבילה בשם {0}", name));
        if (!res.ok) throw new PackageError(t("npm החזיר שגיאה {0}", res.status));
        return res.json();
      })();
      ask.catch(() => metas.delete(name));
      metas.set(name, ask);
    }
    return metas.get(name);
  };
  const get = async (name, range) => {
    const meta = await metaOf(name);
    const version = pickVersion(meta, range);
    if (!version) throw new PackageError(t("אין ל-{0} גרסה שמתאימה ל-{1}", name, range));
    const dist = meta.versions[version]?.dist;
    const url = dist?.tarball;
    // Skia and the like: hundreds of MB, all of it compiled code.
    if (dist?.unpackedSize > 60 * 1024 * 1024 && /react-native|expo|skia|w?gpu/.test(name)) throw new NeedsBuildError(name);
    if (!url || !/^https:\/\/registry\.npmjs\.org\//.test(url)) throw new PackageError(t("אין קובץ להורדה של {0}", `${name}@${version}`));
    const tg = await fetchFn(url);
    if (!tg.ok) throw new PackageError(t("ההורדה נכשלה ({0})", tg.status));
    const bytes = await bytesOf(tg);
    const integrity = String(dist.integrity || "").split(/\s+/).find((x) => /^sha512-/.test(x));
    if (!integrity) throw new HashError(t("ל-{0} אין חתימה ב-npm, אז אי אפשר לבדוק מה ירד", `${name}@${version}`));
    if (!(await checkHash(bytes, integrity, hash, pace))) throw new HashError(t("{0} ירדה פגומה או שונתה בדרך (החתימה לא מתאימה), אז היא לא הותקנה", `${name}@${version}`));
    return { version, bytes, integrity, deprecated: meta.versions[version].deprecated || null };
  };
  /** [versions] of a package, newest first, without pre-releases. */
  get.versions = async (name) => {
    const meta = await metaOf(name);
    return Object.keys(meta.versions || {}).filter((v) => !/-/.test(v)).sort((a, b) => cmp(parseV(b), parseV(a)));
  };
  return get;
}

/** Packages by words: [{ name, version, about, weekly }], as npm's own search orders them. */
export async function searchNpm(fetchFn, words, size = 20) {
  const text = String(words || "").trim().slice(0, 100);
  if (!text) return [];
  const res = await fetchFn(`${REGISTRY}-/v1/search?size=${size}&text=${encodeURIComponent(text)}`);
  if (!res.ok) throw new PackageError(t("npm החזיר שגיאה {0}", res.status));
  const list = (await res.json())?.objects;
  return (Array.isArray(list) ? list : [])
    .filter((o) => o?.package?.name)
    .map((o) => ({
      name: String(o.package.name),
      version: String(o.package.version || ""),
      about: String(o.package.description || "").replace(/\s+/g, " ").slice(0, 160),
      weekly: Number(o.downloads?.weekly) || 0,
    }));
}

/** The newest version of each package that is newer than the installed one: { name: version }. */
export async function updatesFor(fetchFn, installed) {
  const out = {};
  await Promise.all(
    Object.entries(installed || {}).filter(([, p]) => p.user && p.integrity).map(async ([name, p]) => {
      try {
        const res = await fetchFn(`${REGISTRY}-/package/${urlName(name)}/dist-tags`);
        const latest = res.ok ? (await res.json())?.latest : null;
        if (latest && cmp(parseV(latest), parseV(p.version)) > 0) out[name] = String(latest);
      } catch (e) {}
    }),
  );
  return out;
}

// ---- what the app's own code imports ----
/**
 * { name: [paths] } of the packages an app's code imports, by name, from its
 * files ([{ name, lang, code }]). Its own files and Bayit's packages are left out.
 */
export function importsOf(files, { provided = PROVIDED } = {}) {
  const own = new Set((files || []).map((f) => f.name));
  const out = {};
  for (const f of files || []) {
    if (!isScript(f)) continue;
    for (const spec of finish(importsInSteps(f.code)).live) {
      if (/^[./#]/.test(spec) || own.has(spec) || !/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(\/[\w./-]*)?$/i.test(spec)) continue;
      const name = packageNameOf(spec).toLowerCase();
      const sub = spec.slice(name.length + 1);
      if (NODE_BUILTINS.includes(name) || EXPO_UI.test(spec)) continue;
      if (provided.includes(name) && !(sub && PARTS_FROM_NPM.includes(name) && name !== "lodash")) continue;
      out[name] = out[name] || [];
      if (sub && !out[name].includes(sub)) out[name].push(sub);
    }
  }
  return out;
}
const EXPO_UI = /^@expo\/ui(\/|$)/; // in every build
const isScript = (f) => ["js", "ts", "jsx"].includes(f.lang || "js");

// What each file imports, kept by its text: the same files are asked about again and again.
const readAlready = new Map();
const COMMENTS = /\/\*[\s\S]*?\*\//g;
const LINE_COMMENTS = /(^|[^:"'])\/\/.*$/gm;
/** The imports of a file: { all, live }, where live leaves out what is only written in a comment. */
function* importsInSteps(text) {
  const code = String(text || "");
  const known = readAlready.get(code);
  if (known) return known;
  // In pieces of whole lines. A comment that is open at the end of one goes on into the next.
  const found = new Set();
  let rest = "";
  for (let at = 0; at < code.length; ) {
    let end = Math.min(code.length, at + READ_PIECE);
    const line = end < code.length ? code.indexOf("\n", end) : -1;
    if (line >= 0 && line - end < READ_PIECE) end = line + 1;
    let part = (rest + code.slice(at, end)).replace(COMMENTS, "");
    rest = "";
    at = end;
    if (at < code.length) {
      const open = part.lastIndexOf("/*");
      // "from" on one line and the name on the next stay together. A line begins whole, or its "//" is lost.
      const back = part.lastIndexOf("\n", part.length - 300) + 1;
      const cut = open >= 0 ? open : back && part.length - back < 4000 ? back : Math.max(0, part.length - 300);
      rest = part.slice(cut);
      if (open >= 0) part = part.slice(0, cut);
    }
    for (const spec of specifiersIn(part.replace(LINE_COMMENTS, "$1"))) found.add(spec);
    yield;
  }
  const out = { all: yield* specifierSteps(code), live: [...found] };
  if (readAlready.size > 500) readAlready.clear();
  readAlready.set(code, out);
  return out;
}
/** specifiersIn(), remembered. */
export const importsIn = (code) => finish(importsInSteps(code)).all;
/** Reads the imports of an app's files in pieces, so that importsOf() and importsIn() then answer at once. */
export function* readImportsSteps(files) {
  for (const f of files || []) if (isScript(f)) yield* importsInSteps(f.code);
}
