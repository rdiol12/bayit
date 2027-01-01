/**
 * Mini apps: whole small apps that users build inside SalaryApp with the
 * UI engine. Each one has its own pages and tabs (a full engine layout,
 * edited with the same layout editor), a name, an emoji and a color, and
 * its own data store that its scripts and formulas share.
 *
 * A mini app opens full screen, on its own tabs, from the side menu or from
 * an icon on the phone's home screen. The icon opens the link
 *   salarypro://app?id=<id>
 * Everything stays on the phone: no server, no network.
 *
 * Stored in the person-level config (so it travels in backups):
 *   fullConfig.miniApps    = [{ id, name, emoji, color, layout, tabsShown,
 *                              theme, behavior, modules: [{ name, lang, code }], savedAt }]
 *   fullConfig.miniAppData = { <id>: { key: value, ... } }   // api.store
 *
 * Everything in this file is pure.
 */
import { cleanSplash } from "./appSplash.js";
import { validateLayout, LAYOUT_SCHEMA_VERSION } from "./layout.js";
import { PROVIDED } from "./packages.js";
import { cleanWidget } from "./appWidgets.js";
import { windColors } from "./scripts/langs/windKit.js";
import { findProject, nativesOf, projectParts, cleanPaths, publicEnv } from "./projectFiles.js";
import { cleanActions, cleanReceives } from "./appSystem.js";

export const MINI_APP_FILE_KIND = "miniapp";
export const MINI_APP_HOST = "app";
export const MINI_APP_COLORS = ["#3E8ED0", "#34C759", "#FF9500", "#AF52DE", "#FF3B30", "#5AC8FA", "#FF2D55", "#8E8E93"];
export const MINI_APP_EMOJIS = ["📱", "💰", "📊", "🚗", "🍔", "🏋️", "📚", "✅", "🎯", "🧾", "⏱️", "💡", "🛒", "🏠", "✈️", "🎮"];
// A store bigger than this (as JSON) is not saved, so one script can't fill the phone.
export const MINI_APP_STORE_LIMIT = 200 * 1024;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const clean = (s, max = 40) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** A new mini app with one empty page. */
export function createMiniApp({ name, emoji, color, now = Date.now(), react = null, lang = "jsx" } = {}) {
  const id = `m${now.toString(36)}`;
  const pageId = "home";
  return {
    id,
    name: clean(name) || "אפליקציה חדשה",
    emoji: clean(emoji, 8) || MINI_APP_EMOJIS[0],
    color: /^#[0-9a-f]{6}$/i.test(color || "") ? color : MINI_APP_COLORS[0],
    layout: {
      schemaVersion: LAYOUT_SCHEMA_VERSION,
      tabs: [pageId],
      pages: {
        [pageId]: {
          title: clean(name) || "אפליקציה חדשה",
          tabLabel: "בית",
          icon: "home-outline",
          activeIcon: "home",
          root: {
            id: `${id}-home-root`,
            type: "scroll",
            children: [
              typeof react === "string"
                ? // A React app: one screen that fills the page, drawn by its code.
                  { id: `${id}-react`, type: "react", props: { code: react, height: 0, lang } }
                : {
                    id: `${id}-hello`,
                    type: "text",
                    props: { text: "המסך הראשון של האפליקציה. פותחים את העריכה ומוסיפים רכיבים, מסכים וסקריפטים." },
                  },
            ],
          },
        },
      },
    },
    tabsShown: {},
    theme: null,
    // A React app draws its own top: no header, like an app of its own.
    behavior: typeof react === "string" ? { header: false } : null,
    modules: [],
    savedAt: now,
  };
}

/** The saved list, with anything unusable dropped. */
export function getMiniApps(fullConfig) {
  const list = Array.isArray(fullConfig?.miniApps) ? fullConfig.miniApps : [];
  return list.filter((a) => isObject(a) && typeof a.id === "string" && isObject(a.layout));
}

export const findMiniApp = (fullConfig, id) => getMiniApps(fullConfig).find((a) => a.id === id) || null;

/** The mini app's layout, checked like the main one (unknown blocks dropped). */
export function miniAppLayout(app, isKnownType) {
  const { layout, problems } = validateLayout(app?.layout, isKnownType);
  return { layout, problems };
}

/** Its tabs, in order, without the hidden ones. */
export function miniAppTabs(layout, tabsShown = {}) {
  return layout.tabs.filter((id) => (tabsShown || {})[id] !== false).map((id) => ({ id, ...layout.pages[id] }));
}

/** Returns a new config with the app added or replaced. */
export function saveMiniApp(fullConfig, app) {
  const list = getMiniApps(fullConfig);
  const i = list.findIndex((a) => a.id === app.id);
  const next = i >= 0 ? list.map((a, k) => (k === i ? app : a)) : [...list, app];
  return { ...fullConfig, miniApps: next };
}

/** Returns a new config without the app and its data. */
export function removeMiniApp(fullConfig, id) {
  const data = { ...(fullConfig?.miniAppData || {}) };
  delete data[id];
  return { ...fullConfig, miniApps: getMiniApps(fullConfig).filter((a) => a.id !== id), miniAppData: data };
}

export const getMiniAppStore = (fullConfig, id) => {
  const s = fullConfig?.miniAppData?.[id];
  return isObject(s) ? s : {};
};

/**
 * Returns a new config with the app's store replaced, or null when nothing
 * changed or the store is too big to keep.
 */
export function setMiniAppStore(fullConfig, id, store) {
  const next = isObject(store) ? store : {};
  const text = JSON.stringify(next);
  if (text.length > MINI_APP_STORE_LIMIT) return null;
  if (text === JSON.stringify(getMiniAppStore(fullConfig, id))) return null;
  return { ...fullConfig, miniAppData: { ...(fullConfig?.miniAppData || {}), [id]: next } };
}

// ---- Links -----------------------------------------------------------------

export const miniAppLink = (id, scheme = "salarypro") => `${scheme}://${MINI_APP_HOST}?id=${encodeURIComponent(id)}`;

/** The mini app id a link opens, or null for any other link. */
export function miniAppIdFromUrl(url) {
  if (typeof url !== "string") return null;
  const m = url.match(/^[a-z][a-z0-9+.-]*:\/\/+app\/?\?(.*)$/i);
  if (!m) return null;
  for (const pair of m[1].split("&")) {
    const [k, v = ""] = pair.split("=");
    if (k === "id") {
      try {
        return decodeURIComponent(v) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

// ---- Sharing as a file -----------------------------------------------------


/** A file with the mini app's design (pages, scripts), without its data. */
export function buildMiniAppFile(app) {
  return {
    app: "SalaryApp",
    kind: MINI_APP_FILE_KIND,
    version: 1,
    miniApp: {
      name: app.name,
      emoji: app.emoji,
      color: app.color,
      layout: app.layout,
      tabsShown: app.tabsShown || {},
      theme: app.theme || null,
      behavior: app.behavior || null,
      modules: Array.isArray(app.modules) ? app.modules : [],
      // The packages it uses, by name, version and signature (not their files): see appInstall.js.
      ...cleanNeeds(app),
      ...(app.widget ? { widget: app.widget } : {}),
      ...(cleanSplash(app.splash) ? { splash: cleanSplash(app.splash) } : {}),
      // Siri / Shortcuts actions and what it takes from the share menu (appSystem.js).
      ...(cleanActions(app.actions).length ? { actions: cleanActions(app.actions) } : {}),
      ...(cleanReceives(app.receives).length ? { receives: cleanReceives(app.receives) } : {}),
    },
  };
}

export const miniAppFileName = (app) =>
  `${clean(app.name).replace(/[\\/:*?"<>|]/g, "") || "mini-app"}.salaryapp.json`;

export class MiniAppFileError extends Error {}

/** Reads a shared file into a new mini app (new id). Throws MiniAppFileError. */
// ---- npm packages an app asks for (its package.json) and patch files ----
const PKG_NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/;
/** { name: range } with only names and ranges npm could have. */
export function cleanManifest(m) {
  const out = {};
  if (!isObject(m)) return out;
  for (const [n, r] of Object.entries(m)) {
    const name = String(n).toLowerCase();
    if (PKG_NAME.test(name) && name.length <= 214 && typeof r === "string" && r.length <= 60 && /^[\w.^~<>=*|\s-]+$/.test(r)) out[name] = r.trim() || "latest";
  }
  return out;
}
const PY_FILES = /^https:\/\/(files\.pythonhosted\.org\/packages\/|cdn\.jsdelivr\.net\/pyodide\/v[\d.]+\/full\/)[\w./%+-]+$/;
/** Python packages: { name: range }, as in cleanManifest. */
export function cleanPyPackages(m) {
  const out = {};
  if (isObject(m)) for (const [n, r] of Object.entries(m)) if (/^[a-z0-9][a-z0-9-]{0,99}$/.test(n) && typeof r === "string" && r.length <= 80 && /^[\w.<>=!~*,+-]*$/.test(r)) out[n] = r || "latest";
  return out;
}
/** The exact files an app's packages came from (appInstall.js), or null. A file is only ever taken by its hash. */
export function cleanPackageLock(lock) {
  if (!isObject(lock)) return null;
  const out = {};
  if (isObject(lock.npm)) {
    out.npm = {};
    for (const [k, v] of Object.entries(lock.npm).slice(0, 500)) {
      if (PKG_NAME.test(k.replace(/(.)@[\w.+-]+$/, "$1")) && Array.isArray(v) && /^[\w.+-]{1,60}$/.test(v[0]) && /^sha512-[A-Za-z0-9+/=]{80,100}$/.test(v[1])) out.npm[k] = [v[0], v[1], ...(v[2] === "objc" ? ["objc"] : [])];
    }
  }
  if (isObject(lock.py)) {
    out.py = {};
    for (const [n, p] of Object.entries(lock.py).slice(0, 300)) {
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(n) || !isObject(p) || !/^[0-9a-f]{64}$/.test(p.sha256) || !PY_FILES.test(p.url) || !/^[\w.+-]{1,200}\.whl$/.test(p.file) || !/^[\w.+!-]{1,60}$/.test(p.version)) continue;
      out.py[n] = { version: p.version, file: p.file, url: p.url, sha256: p.sha256, size: Number(p.size) || 0, deps: (Array.isArray(p.deps) ? p.deps : []).filter((d) => /^[a-z0-9][a-z0-9-]{0,99}$/.test(d)), user: p.user === true, ...(p.lock === true ? { lock: true } : {}) };
    }
  }
  return out.npm || out.py ? out : null;
}
/** What an app needs from outside, checked, for a file of it: only the parts that are there. */
export function cleanNeeds(src) {
  const out = {};
  const put = (k, v) => v && Object.keys(v).length && (out[k] = v);
  put("packages", cleanManifest(src.packages));
  put("nativePackages", cleanManifest(src.nativePackages));
  put("patches", cleanPatches(src.patches));
  put("pyPackages", cleanPyPackages(src.pyPackages));
  put("packageLock", cleanPackageLock(src.packageLock));
  if (src.pyFull === true) out.pyFull = true;
  // Where each code file was in the project it came from (projectFiles.js).
  put("paths", cleanPaths(src.paths));
  return out;
}
/** [{ name, text }] patch files (patch-package style). */
export function cleanPatches(list) {
  return (Array.isArray(list) ? list : [])
    .filter((p) => isObject(p) && typeof p.text === "string" && p.text.length <= 300000)
    .map((p) => ({ name: String(p.name || "fix.patch").replace(/[\\/:*?"<>|]/g, "_").slice(0, 120), text: p.text }))
    .slice(0, 50);
}
/** The npm package.json of an app (not a SalaryApp app file): its dependencies. */
export function manifestFromPackageJson(text) {
  let pj;
  try {
    pj = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(pj) || pj.app === "SalaryApp") return null;
  const all = cleanManifest({ ...(isObject(pj.peerDependencies) ? pj.peerDependencies : {}), ...(isObject(pj.dependencies) ? pj.dependencies : {}) });
  // What SalaryApp already gives every app isn't downloaded.
  for (const n of PROVIDED) delete all[n];
  return all;
}

export function parseMiniAppFile(text, isKnownType, now = Date.now()) {
  let file;
  try {
    file = typeof text === "string" ? JSON.parse(text) : text;
  } catch {
    throw new MiniAppFileError("הקובץ לא נקרא");
  }
  if (!isObject(file) || file.app !== "SalaryApp" || file.kind !== MINI_APP_FILE_KIND || !isObject(file.miniApp)) {
    throw new MiniAppFileError("זה לא קובץ של אפליקציה קטנה");
  }
  const src = file.miniApp;
  const { layout, problems } = validateLayout(src.layout, isKnownType);
  const base = createMiniApp({ name: src.name, emoji: src.emoji, color: src.color, now });
  const modules = (Array.isArray(src.modules) ? src.modules : [])
    .filter((m) => isObject(m) && typeof m.code === "string")
    .reduce((a, m) => setModule(a, m), { modules: [] }).modules;
  return {
    app: {
      ...base,
      layout,
      tabsShown: isObject(src.tabsShown) ? src.tabsShown : {},
      theme: isObject(src.theme) ? src.theme : null,
      behavior: isObject(src.behavior) ? src.behavior : null,
      modules,
      packages: {},
      nativePackages: {},
      patches: [],
      ...cleanNeeds(src),
      // Its home screen widget (appWidgets.js), checked like everything else.
      ...(cleanWidget(src.widget) ? { widget: cleanWidget(src.widget) } : {}),
      ...(cleanSplash(src.splash) ? { splash: cleanSplash(src.splash) } : {}),
      ...(cleanActions(src.actions).length ? { actions: cleanActions(src.actions) } : {}),
      ...(cleanReceives(src.receives).length ? { receives: cleanReceives(src.receives) } : {}),
    },
    problems,
  };
}

// ---- Home screen icon on iPhone: a configuration profile -------------------

const xml = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A stable UUID-looking string from text (profiles need UUIDs). */
export function uuidFrom(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const hex = [];
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < text.length; i++) {
      h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619) >>> 0;
      h2 = Math.imul(h2 + text.charCodeAt(i) + round, 2246822519) >>> 0;
    }
    hex.push(((h1 ^ h2) >>> 0).toString(16).padStart(8, "0"));
  }
  const s = hex.join("").toUpperCase();
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-A${s.slice(17, 20)}-${s.slice(20, 32)}`;
}

/**
 * A .mobileconfig with one Web Clip: an icon on the home screen that opens
 * the mini app's link. iconBase64 is a PNG, without the data: prefix.
 * The profile is unsigned, so iOS shows it as "Not Verified"; that's normal.
 */
// FullScreen stays false: a full-screen web clip starts its own web-app
// window, which then hands the link to בית, so the app switcher showed two
// cards. A plain web clip with an app link opens בית directly.
export function buildHomeScreenProfile(app, { iconBase64, scheme = "salarypro" } = {}) {
  const label = clean(app.name, 30) || "SalaryApp";
  const ident = `com.salarypro.app.miniapp.${app.id.replace(/[^a-z0-9]/gi, "")}`;
  const iconXml = iconBase64
    ? `
      <key>Icon</key>
      <data>${String(iconBase64).replace(/\s+/g, "")}</data>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <false/>
      <key>IsRemovable</key>
      <true/>
      <key>Precomposed</key>
      <true/>
      <key>Label</key>
      <string>${xml(label)}</string>
      <key>URL</key>
      <string>${xml(miniAppLink(app.id, scheme))}</string>${iconXml}
      <key>PayloadIdentifier</key>
      <string>${ident}.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>${uuidFrom(`${app.id}-clip`)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>PayloadDisplayName</key>
      <string>${xml(label)}</string>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>${xml(label)} (SalaryApp)</string>
  <key>PayloadDescription</key>
  <string>${xml(`Home screen icon for "${label}", a mini app inside SalaryApp. Remove it any time in Settings › General › VPN & Device Management.`)}</string>
  <key>PayloadIdentifier</key>
  <string>${ident}</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${uuidFrom(`${app.id}-profile`)}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}

export const profileFileName = (app) => `${clean(app.name).replace(/[\\/:*?"<>|\s]/g, "-") || "mini-app"}.mobileconfig`;

// ---- Code modules ----------------------------------------------------------

export const CODE_LANGS = [
  { id: "js", label: "JavaScript", ext: "js" },
  { id: "ts", label: "TypeScript", ext: "ts" },
  { id: "python", label: "Python", ext: "py" },
  { id: "lua", label: "Lua", ext: "lua" },
  { id: "ruby", label: "Ruby", ext: "rb" },
  { id: "html", label: "HTML", ext: "html" },
  { id: "css", label: "CSS", ext: "css" },
  { id: "jsx", label: "React", ext: "jsx" },
];
/** Languages a whole app (its screen too) can be written in. */
export const APP_LANGS = ["jsx", "python", "lua", "ruby", "html"];
export const langLabel = (id) => (CODE_LANGS.find((l) => l.id === id) || CODE_LANGS[0]).label;
export const langFromFileName = (name) => {
  const ext = String(name).split(".").pop().toLowerCase();
  if (ext === "tsx") return "jsx";
  if (ext === "htm") return "html";
  if (ext === "mjs") return "js";
  return (CODE_LANGS.find((l) => l.ext === ext) || {}).id || null;
};
/** A module name usable in api.require("name"): letters, digits, _ and -. */
export const cleanModuleName = (name) => String(name || "").trim().replace(/\.[a-z]+$/i, "").replace(/[^\w-]/g, "_").slice(0, 40);
export const moduleFileName = (m) => `${m.name}.${(CODE_LANGS.find((l) => l.id === m.lang) || CODE_LANGS[0]).ext}`;

/** Returns the app with the module added or replaced (by name). */
export function setModule(app, mod) {
  const name = cleanModuleName(mod.name);
  if (!name) return app;
  const list = Array.isArray(app.modules) ? app.modules : [];
  const next = { name, lang: CODE_LANGS.some((l) => l.id === mod.lang) ? mod.lang : "js", code: String(mod.code ?? "") };
  const i = list.findIndex((m) => m.name === name);
  return { ...app, modules: i >= 0 ? list.map((m, k) => (k === i ? next : m)) : [...list, next] };
}
export const removeModule = (app, name) => ({ ...app, modules: (app.modules || []).filter((m) => m.name !== name) });

export const EXAMPLE_MODULES = {
  js: "// api.require(\"{name}\") נותן את מה שבתוך module.exports\nmodule.exports.perHour = (net, hours) => (hours ? Math.round(net / hours) : 0);\n",
  ts: "// TypeScript: הסוגים נבדקים בתחביר ומוסרים לפני ההרצה\nexport function perHour(net: number, hours: number): number {\n  return hours ? Math.round(net / hours) : 0;\n}\n",
  python: "# לקוד Python אחר: from {name} import per_hour\n# ל-JavaScript, api.require(\"{name}\") נותן את המשתנה result (ערכים, לא פונקציות)\ndef per_hour(net, hours):\n    return round(net / hours) if hours else 0\n\nresult = {\"goal\": 60}\n",
  ruby: "# לאפליקציית Ruby: require \"{name}\"\ndef per_hour(net, hours)\n  hours.zero? ? 0 : (net / hours).round\nend\n",
  jsx: "// רכיב React: import {name} from \"./{name}\"\nimport { View, Text } from \"react-native\";\n\nexport default function {name}({ title, value }) {\n  return (\n    <View style={{ padding: 12, borderRadius: 12, backgroundColor: \"#F2F2F7\" }}>\n      <Text style={{ color: \"#8E8E93\" }}>{title}</Text>\n      <Text style={{ fontSize: 24, fontWeight: \"700\" }}>{value}</Text>\n    </View>\n  );\n}\n",
  html: "<h1>{name}</h1>\n",
  css: "body { font-family: -apple-system, system-ui, sans-serif; margin: 20px; }\n",
  lua: "-- api.require(\"{name}\") נותן את מה שהקוד מחזיר (return)\nlocal M = {}\nfunction M.per_hour(net, hours)\n  if hours == 0 then return 0 end\n  return math.floor(net / hours + 0.5)\nend\nreturn M\n",
};

// ---- Files from outside (the picker, "Open with", a .zip) -----------------

const baseName = (path) => String(path || "").split("/").pop();
const MAIN_FILE = /^(app|index|main)\.(jsx|tsx)$/i;
// main.py, app.lua, main.rb: a whole app in that language when it has a view().
const MAIN_LANG_FILE = /^((app|index|main)\.(py|lua|rb)|index\.html?)$/i;
const HAS_VIEW = /^[ \t]*(def[ \t]+view\b|(local[ \t]+)?function[ \t]+view\b|view[ \t]*=)/m;

/**
 * A web app out of index.html and the files next to it: CSS and JavaScript as
 * its code files (app.css and app.js are app_css and app), and its pictures
 * and sounds in one, "pictures", by their paths from the page.
 */
function webApp(index, code, files, { name, now }) {
  const text = String(index.text ?? "");
  const title = clean((text.match(/<title[^>]*>([^<]*)</i) || [])[1]);
  const dir = index.name.slice(0, index.name.length - baseName(index.name).length);
  const from = (n) => (n.startsWith(dir) ? n.slice(dir.length) : n);
  let app = createMiniApp({ name: name || title || "אפליקציה חדשה", now, react: text, lang: "html" });
  const taken = new Set(code.map((f) => cleanModuleName(baseName(f.name))).filter((n, i, all) => all.indexOf(n) !== i));
  for (const f of code) {
    const n = cleanModuleName(baseName(f.name));
    app = setModule(app, { name: taken.has(n) && f.lang !== "js" ? `${n}_${CODE_LANGS.find((l) => l.id === f.lang).ext}` : n, lang: f.lang, code: String(f.text ?? "") });
  }
  const pictures = Object.fromEntries((files || []).filter((f) => typeof f.dataUri === "string").map((f) => [from(f.name), f.dataUri]));
  if (Object.keys(pictures).length) app = setModule(app, { name: "pictures", lang: "js", code: `// ${Object.keys(pictures).length} files\nmodule.exports = ${JSON.stringify(pictures, null, 1)};\n` });
  return app;
}

/** A whole project (folders, package.json) as one app. */
function appOfProject(project, all, { name, now }) {
  const parts = projectParts(project, { nameOf: cleanModuleName });
  const cfg = all.map((f) => (/(^|\/)app\.json$/.test(f.name) ? f : null)).filter(Boolean).sort((a, b) => a.name.length - b.name.length)[0];
  let title = "";
  let config = null;
  try {
    const j = JSON.parse(cfg.text);
    config = j.expo && typeof j.expo === "object" ? j.expo : j;
    title = clean(j.expo?.name || j.displayName || j.name);
  } catch {}
  const app = createMiniApp({ name: title || name || clean(project.name) || "אפליקציה חדשה", now, react: parts.code, lang: parts.lang });
  const patches = cleanPatches(all.filter((f) => /\.(patch|diff)$/i.test(f.name)).map((f) => ({ name: baseName(f.name), text: String(f.text ?? "") })));
  return {
    ...app,
    modules: parts.modules,
    paths: cleanPaths({ files: parts.paths, aliases: parts.aliases, router: parts.router, native: nativesOf(all, project.root), env: publicEnv(all.filter((f) => /(^|\/)\.env(\.[\w.]+)?$/.test(f.name))), config, wind: /"(nativewind|uniwind|react-native-css|tailwindcss|twrnc)"/.test(JSON.stringify(project.pkg || {})) ? windColors(all) : null }),
    packages: project.pkg ? manifestFromPackageJson(JSON.stringify(project.pkg)) || {} : {},
    ...(Object.keys(parts.requirements).length ? { pyPackages: cleanPyPackages(parts.requirements), pyFull: true } : {}),
    ...(patches.length ? { patches } : {}),
  };
}

/**
 * Turns files into new mini apps. `files` is [{ name, text }] (a path for
 * files from a .zip). An app file (.salaryapp.json or a folder's app.json)
 * becomes an app, with the code files next to it as its modules. Code with
 * a React main file (App.jsx / App.tsx, or the only .jsx) and no app file
 * becomes a new React app, with the other code files as its modules.
 * Returns { apps, modules (code files nobody took), problems: [{ file, message }] }.
 */
export function appsFromFiles(files, { name, isKnownType, now = Date.now() } = {}) {
  const project = findProject(files);
  files = (files || []).filter((f) => project || !/(^|\/)\.env[\w.]*$/.test(f.name));
  if (!project) files = files.filter((f) => !/\.(swift|mm?|h|podspec)$/.test(f.name));
  if (project) return { apps: [appOfProject(project, files, { name, now })], modules: [], problems: [], packages: null, patches: [] };
  const apps = [];
  const problems = [];
  const code = [];
  let appFiles = 0;
  let manifest = null;
  const patches = [];
  for (const f of files || []) {
    // npm's package.json (what packages the app needs) and patch files for them.
    if (/(^|\/)package\.json$/i.test(f.name) && !/node_modules\//.test(f.name)) {
      const m = manifestFromPackageJson(f.text);
      if (m) {
        manifest = { ...(manifest || {}), ...m };
        continue;
      }
    }
    if (/\.(patch|diff)$/i.test(f.name)) {
      patches.push({ name: baseName(f.name), text: String(f.text ?? "") });
      continue;
    }
    const lang = langFromFileName(f.name);
    if (lang) {
      code.push({ ...f, lang });
      continue;
    }
    if (!/\.json$/i.test(f.name)) continue;
    appFiles += 1;
    try {
      apps.push(parseMiniAppFile(f.text, isKnownType, now + apps.length).app);
    } catch (e) {
      problems.push({ file: baseName(f.name), message: e instanceof MiniAppFileError ? e.message : "הקובץ לא נקרא" });
    }
  }
  const toModule = (f) => ({ name: cleanModuleName(baseName(f.name)), lang: f.lang, code: String(f.text ?? "") });
  let rest = code;
  if (apps.length === 1 && code.length) {
    // Code next to one app file: that app's modules.
    apps[0] = code.reduce((a, f) => setModule(a, toModule(f)), apps[0]);
    rest = [];
  } else if (!apps.length && !appFiles) {
    const jsx = code.filter((f) => f.lang === "jsx");
    const main = jsx.find((f) => MAIN_FILE.test(baseName(f.name))) || (jsx.length === 1 ? jsx[0] : null);
    if (main) {
      const appName = name || (MAIN_FILE.test(baseName(main.name)) ? "אפליקציה חדשה" : cleanModuleName(baseName(main.name)));
      let app = createMiniApp({ name: appName, now, react: String(main.text ?? "") });
      app = code.filter((f) => f !== main).reduce((a, f) => setModule(a, toModule(f)), app);
      apps.push(app);
      rest = [];
    } else {
      const page = code.filter((f) => f.lang === "html");
      const index = page.find((f) => /^index\.html?$/i.test(baseName(f.name))) || (page.length === 1 ? page[0] : null);
      const other = index ? [] : code.filter((f) => APP_LANGS.includes(f.lang) && HAS_VIEW.test(String(f.text ?? "")));
      const top = other.find((f) => MAIN_LANG_FILE.test(baseName(f.name))) || (other.length === 1 ? other[0] : null);
      if (index) {
        apps.push(webApp(index, code.filter((f) => f !== index), files, { name, now }));
        rest = [];
      }
      if (top) {
        const appName = name || (MAIN_LANG_FILE.test(baseName(top.name)) ? "אפליקציה חדשה" : cleanModuleName(baseName(top.name)));
        apps.push(code.filter((f) => f !== top).reduce((a, f) => setModule(a, toModule(f)), createMiniApp({ name: appName, now, react: String(top.text ?? ""), lang: top.lang })));
        rest = [];
      }
    }
  }
  if ((manifest || patches.length) && apps.length === 1) {
    apps[0] = { ...apps[0], packages: { ...(apps[0].packages || {}), ...(manifest || {}) }, patches: cleanPatches([...(apps[0].patches || []), ...patches]) };
  }
  return { apps, modules: rest.map(toModule), problems, packages: manifest, patches: cleanPatches(patches) };
}

// ---- Updating an app from a file --------------------------------------------

const jsonNode = (node) => (isObject(node) ? { ...node, id: undefined, children: (node.children || []).map(jsonNode) } : node);
/** The screens without the ids of their parts, which every file has of its own. */
const screensOf = (layout) => JSON.stringify([layout?.tabs, Object.entries(layout?.pages || {}).map(([id, p]) => [id, { ...p, root: jsonNode(p.root) }])]);

/** The one React screen that a React app is made of, or null. */
const reactMain = (layout) => {
  const pages = Object.values(layout?.pages || {});
  const parts = pages.length === 1 ? pages[0].root?.children || [] : [];
  return parts.length === 1 && parts[0].type === "react" ? parts[0] : null;
};

/**
 * What an app would be after an update from files, [{ name, text }] as in
 * appsFromFiles. A file of a whole app brings its screens and all its code,
 * and code that is not in it goes. Code files alone (loose, or in a .zip)
 * replace the ones with the same name and leave the rest; App.jsx is the
 * app's main code, unless it has a file of that name.
 *
 * The app stays the same one: its id, name, picture and permissions, and what
 * the user set on its page (look, header, hidden tabs), whatever the file says.
 * With the id stay everything it saved and its sign-ins.
 *
 * Returns { app, replaced, added, removed (names of code files), screens
 * (whether they change), packages (the same), from (the name in an app file) },
 * or { problem }.
 */
export function planAppUpdate(app, files, { isKnownType } = {}) {
  const code = (files || []).filter((f) => langFromFileName(f.name));
  const read = appsFromFiles(files, { name: app.name, isKnownType });
  const hasAppFile = !findProject(files) && (files || []).some((f) => /\.json$/i.test(f.name) && !/(^|\/)package\.json$/i.test(f.name));
  if (read.problems.length) return { problem: read.problems[0].message };
  if (hasAppFile && read.apps.length !== 1) return { problem: "יש בקבצים יותר מאפליקציה אחת" };

  let next = app;
  const project = !hasAppFile && findProject(files);
  if (project) {
    // The whole project again: all its files, where they are now.
    const [from] = read.apps;
    next = { ...app, modules: from.modules, paths: from.paths, layout: from.layout, tabsShown: from.tabsShown, packages: from.packages, ...(from.pyPackages ? { pyPackages: from.pyPackages, pyFull: true } : {}) };
  } else if (hasAppFile) {
    const [from] = read.apps;
    next = { ...app, modules: from.modules };
    if (screensOf(from.layout) !== screensOf(app.layout)) next = { ...next, layout: from.layout, tabsShown: { ...from.tabsShown, ...app.tabsShown } };
  } else {
    for (const f of code) {
      const name = cleanModuleName(baseName(f.name));
      const other = reactMain(next.layout)?.props?.lang;
      const isMain = MAIN_FILE.test(baseName(f.name)) || (MAIN_LANG_FILE.test(baseName(f.name)) && other === langFromFileName(f.name));
      const main = isMain && !(app.modules || []).some((m) => m.name === name) ? reactMain(next.layout) : null;
      if (main) {
        const layout = JSON.parse(JSON.stringify(next.layout));
        reactMain(layout).props.code = String(f.text ?? "");
        next = { ...next, layout };
      } else next = setModule(next, { name, lang: langFromFileName(f.name), code: f.text });
    }
  }
  const packages = read.packages || (hasAppFile && Object.keys(read.apps[0].packages || {}).length ? read.apps[0].packages : null);
  if (packages) next = { ...next, packages: { ...(app.packages || {}), ...packages } };
  const patches = hasAppFile ? read.apps[0].patches || [] : read.patches;
  if (hasAppFile) {
    // Its Python packages, and the exact files of all of them.
    const { pyPackages, pyFull, packageLock, paths } = read.apps[0];
    next = { ...next, paths: paths || undefined, ...(pyPackages ? { pyPackages } : {}), ...(pyFull ? { pyFull } : {}), ...(packageLock ? { packageLock } : {}) };
  }
  if (patches.length) next = { ...next, patches: cleanPatches([...(app.patches || []).filter((p) => !patches.some((q) => q.name === p.name)), ...patches]) };
  if (!hasAppFile && !project && !code.length && !packages && !patches.length) return { problem: "לא נמצאה אפליקציה בקבצים" };

  const before = new Map((app.modules || []).map((m) => [m.name, m]));
  const after = new Map((next.modules || []).map((m) => [m.name, m]));
  const names = [...after.keys()];
  return {
    app: next,
    from: hasAppFile ? read.apps[0].name : null,
    replaced: names.filter((n) => before.has(n) && (before.get(n).code !== after.get(n).code || before.get(n).lang !== after.get(n).lang)),
    added: names.filter((n) => !before.has(n)),
    removed: [...before.keys()].filter((n) => !after.has(n)),
    screens: screensOf(next.layout) !== screensOf(app.layout),
    packages: JSON.stringify([next.packages || {}, next.patches || [], next.pyPackages || {}, next.packageLock || {}]) !== JSON.stringify([app.packages || {}, app.patches || [], app.pyPackages || {}, app.packageLock || {}]),
  };
}

// ---- Files on the phone ----------------------------------------------------
// Each mini app is also kept as its own folder of files:
//   apps/<id>/app.json                the design (pages, theme, behavior)
//   apps/<id>/modules/<name>.<ext> each code module
// Files put there from outside (the Files app) are loaded on start.

/** The app.json contents for a mini app (modules are separate files). */
export function appFileOf(app) {
  const { modules, ...rest } = app;
  return { app: "SalaryApp", kind: MINI_APP_FILE_KIND, version: 1, savedAt: app.savedAt || 0, miniApp: rest };
}

/**
 * Merges what was read from the files into the saved list. A folder whose
 * id isn't in the list is added; one whose file is newer than the saved
 * copy (edited outside the app) replaces it. Returns null when nothing changed.
 * `read` is [{ id, file (parsed app.json), modules: [{name, lang, code}], mtime }].
 */
export function mergeFromFiles(list, read, isKnownType) {
  let changed = false;
  const out = list.slice();
  for (const r of read) {
    const src = r?.file?.miniApp;
    if (!isObject(src) || r.file.kind !== MINI_APP_FILE_KIND) continue;
    const id = typeof src.id === "string" && src.id ? src.id : r.id;
    const i = out.findIndex((a) => a.id === id);
    const savedAt = Number(src.savedAt) || Math.round((r.mtime || 0) * 1000);
    if (i >= 0 && (Number(out[i].savedAt) || 0) >= savedAt) {
      // Same or older design; still pick up module files changed outside.
      const mods = r.modules || [];
      const cur = JSON.stringify(out[i].modules || []);
      if (mods.length && JSON.stringify(mods) !== cur && (r.modulesMtime || 0) * 1000 > (Number(out[i].savedAt) || 0)) {
        out[i] = { ...out[i], modules: mods };
        changed = true;
      }
      continue;
    }
    const { layout } = validateLayout(src.layout, isKnownType);
    // Permissions (like the internet) are only ever given in the app, never by a file.
    const app = {
      ...src,
      id,
      layout,
      widget: cleanWidget(src.widget) || undefined,
      splash: cleanSplash(src.splash) || undefined,
      actions: cleanActions(src.actions).length ? cleanActions(src.actions) : undefined,
      receives: cleanReceives(src.receives).length ? cleanReceives(src.receives) : undefined,
      savedAt,
      modules: r.modules?.length ? r.modules : out[i]?.modules || [],
      permissions: out[i]?.permissions || {},
    };
    if (i >= 0) out[i] = app;
    else out.push(app);
    changed = true;
  }
  return changed ? out : null;
}
