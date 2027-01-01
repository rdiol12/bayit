/**
 * A whole project from a computer (a .zip of an Expo, React Native or Python
 * project, folders and all) as one app. Pure.
 *
 * The code files keep their place: app.paths is { module name: path }, with ""
 * for the main file, so "../components/Button" opens the file it means even
 * when two files have one name. Data files (.json) become code files of their
 * own, and pictures, sounds and fonts go together into one, "pictures".
 * What the project asks for (package.json, requirements.txt) becomes the
 * app's list of packages; appInstall.js installs them when it is opened.
 */

import { objcSourceOf } from "./packages.js";

const SKIP_DIRS = /(^|\/)(node_modules|android|ios|dist|build|web-build|coverage|__tests__|__mocks__|e2e|\.[^/]+|__pycache__|venv|site-packages)\//i;
const SKIP_FILES = /(\.d\.ts|\.(test|spec|stories)\.[jt]sx?|(^|\/)(babel|metro|jest|webpack|vite|eslint|prettier|tailwind|postcss|react-native|app)\.config\.[cm]?[jt]s|(^|\/)(package-lock|tsconfig[^/]*|eas|app|composer|\.[^/]*)\.json|(^|\/)(setup|conftest)\.py|(^|\/)test_[^/]*\.py)$/i;
const base = (p) => String(p).split("/").pop();
const dirOf = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
const depth = (p) => p.split("/").length;
const parse = (text) => {
  try {
    const v = JSON.parse(String(text).replace(/^\uFEFF/, ""));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
};
/** tsconfig.json may have comments and a comma at the end. */
const parseLoose = (text) => parse(text) || parse(String(text).replace(/("(?:[^"\\]|\\.)*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (all, s) => s || "").replace(/,(\s*[}\]])/g, "$1"));

/** ["numpy>=2", ...] → { numpy: ">=2" }: requirements.txt. */
export function requirementsOf(text) {
  const out = {};
  for (const line of String(text || "").split(/\r?\n/)) {
    const m = line.replace(/\s+#.*$|^#.*$/, "").split(";")[0].trim().match(/^([A-Za-z0-9][\w.-]*)\s*(?:\[[^\]]*\])?\s*((?:===|~=|==|!=|<=|>=|<|>)[\w.*,<>=!~ +-]*)?$/);
    if (m) out[m[1].toLowerCase().replace(/[-_.]+/g, "-")] = (m[2] || "latest").replace(/\s+/g, "");
  }
  return out;
}

const MAINS = ["App", "app", "index", "main"].flatMap((n) => ["tsx", "jsx", "js", "ts"].map((e) => `${n}.${e}`));

/**
 * What in the files is a project: { root, main, lang, files, media, aliases, router, name, requirements }
 * or null when they are just an app of a few loose files (appsFromFiles does those).
 */
export function findProject(all) {
  const files = (all || []).filter((f) => !SKIP_DIRS.test(f.name));
  const pkgs = files.filter((f) => base(f.name) === "package.json" && parse(f.text)?.app !== "SalaryApp").sort((a, b) => depth(a.name) - depth(b.name));
  const python = files.filter((f) => /\.py$/i.test(f.name));
  const has = (p) => files.find((f) => f.name === p);
  let root = null;
  let main = null;
  let lang = "jsx";
  let router = null;
  const at = (p) => (root ? `${root}/${p}` : p).replace(/\/\.\//g, "/").replace(/^\.\//, "");
  for (const p of pkgs) {
    root = dirOf(p.name);
    const pj = parse(p.text) || {};
    const under = (x) => files.some((f) => f.name.startsWith(`${at(x)}/`));
    if (/expo-router/.test(pj.main || "") || (pj.dependencies?.["expo-router"] && (under("app") || under("src/app")) && !MAINS.some((m) => has(at(m))))) {
      router = under("src/app") ? "src/app" : "app";
      return { root, main: null, lang, router, name: pj.name, files, pkg: pj };
    }
    const named = typeof pj.main === "string" ? ["", ".tsx", ".jsx", ".js", ".ts"].map((e) => has(at(pj.main.replace(/^\.\//, "") + e))).find(Boolean) : null;
    const top = MAINS.map((m) => has(at(m))).find(Boolean) || MAINS.map((m) => has(at(`src/${m}`))).find(Boolean);
    // index.js of a React Native project only registers App.
    main = named || top;
    if (main) return { root, main: main.name, lang, router: null, name: pj.name, files, pkg: pj };
  }
  // Folders with no package.json: App.jsx with components/ next to it.
  const react = files.filter((f) => /^(App|index)\.(tsx|jsx|js)$/.test(base(f.name))).sort((a, b) => depth(a.name) - depth(b.name))[0];
  if (react && !files.some((f) => /^index\.html?$/i.test(base(f.name)))) {
    root = dirOf(react.name);
    const nested = files.some((f) => /\.([jt]sx?|json)$/i.test(f.name) && f.name.startsWith(root ? `${root}/` : "") && dirOf(f.name) !== root && !SKIP_FILES.test(f.name));
    return nested ? { root, main: react.name, lang, router: null, files, pkg: null } : null;
  }
  const view = python.filter((f) => /^def[ \t]+view\b|^view[ \t]*=/m.test(String(f.text))).sort((a, b) => depth(a.name) - depth(b.name) || (/^(main|app)\.py$/i.test(base(b.name)) ? 1 : -1))[0];
  if (view && (python.some((f) => dirOf(f.name) !== dirOf(view.name)) || files.some((f) => base(f.name) === "requirements.txt"))) {
    root = dirOf(view.name);
    lang = "python";
    return { root, main: view.name, lang, router: null, files, pkg: null };
  }
  return null;
}

/** "@/*": ["./src/*"] of tsconfig.json as [["@/", "src/"]]; without one, "@/" and "~/" as most templates have them. */
export function aliasesOf(files, root) {
  const cfg = files.find((f) => f.name === (root ? `${root}/` : "") + "tsconfig.json");
  const o = cfg ? parseLoose(cfg.text)?.compilerOptions : null;
  const out = [];
  const baseUrl = String(o?.baseUrl || ".").replace(/^\.\/?/, "").replace(/\/?$/, (x) => x || "");
  const join = (p) => [baseUrl, String(p).replace(/^\.\//, "")].filter((x) => x && x !== ".").join("/");
  for (const [k, list] of Object.entries(o?.paths || {}).slice(0, 40)) {
    for (const to of Array.isArray(list) ? list : []) if (typeof to === "string") out.push([k.replace(/\*$/, ""), join(to.replace(/\*$/, ""))]);
  }
  if (o?.baseUrl) out.push(["", baseUrl ? `${baseUrl}/` : ""]);
  if (!out.some(([k]) => k === "@/")) out.push(["@/", ""], ["@/", "src/"]);
  if (!out.some(([k]) => k === "~/")) out.push(["~/", ""], ["~/", "src/"]);
  return out.slice(0, 60);
}

/**
 * The parts of an app: { code, lang, modules: [{ name, lang, code }], paths, aliases, router, packages (package.json text), requirements, left }.
 * nameOf(path) cleans a name; left counts pictures that were too big to come along.
 */
export function projectParts(p, { nameOf }) {
  const inRoot = (f) => !p.root || f.name.startsWith(`${p.root}/`);
  const rel = (n) => (p.root ? n.slice(p.root.length + 1) : n);
  const files = p.files.filter((f) => inRoot(f) && !SKIP_FILES.test(f.name));
  const paths = {};
  const modules = [];
  const used = new Set(["pictures"]);
  const media = {};
  let code = "";
  for (const f of files) {
    const path = rel(f.name);
    if (typeof f.dataUri === "string") {
      media[path] = f.dataUri;
      continue;
    }
    const ext = (path.match(/\.([a-z]+)$/i) || [])[1]?.toLowerCase();
    let lang = null;
    let text = String(f.text ?? "");
    if (p.lang === "python") lang = ext === "py" ? "python" : null;
    else if (["js", "jsx", "tsx", "mjs"].includes(ext)) lang = "jsx";
    else if (ext === "ts") lang = "ts";
    else if (ext === "json" && base(path) !== "package.json" && parse(text) !== null) {
      lang = "js";
      text = `module.exports = ${text.trim()};\n`;
    }
    if (!lang) continue;
    if (f.name === p.main) {
      code = text;
      paths[""] = path;
      continue;
    }
    // The file's own name; its folder in front when another file has it.
    const short = nameOf(base(path));
    let name = used.has(short) ? nameOf(path.replace(/\.[a-z]+$/i, "").split("/").slice(-2).join("_")) : short;
    for (let i = 2; !name || used.has(name); i++) name = `${(short || "file").slice(0, 36)}_${i}`;
    used.add(name);
    paths[name] = path;
    modules.push({ name, lang, code: text });
  }
  if (Object.keys(media).length) modules.push({ name: "pictures", lang: "js", code: `// ${Object.keys(media).length} files\nmodule.exports = ${JSON.stringify(media, null, 1)};\n` });
  const req = p.files.find((f) => f.name === (p.root ? `${p.root}/` : "") + "requirements.txt");
  if (p.router) {
    code = 'import { ExpoRoot } from "expo-router";\n\nexport default ExpoRoot;\n';
    paths[""] = `${p.router}/`;
  }
  return { code, lang: p.lang, modules, paths, aliases: p.lang === "jsx" ? aliasesOf(p.files, p.root) : [], router: p.router, requirements: req ? requirementsOf(req.text) : {} };
}

/** The code files the main screen reaches: a project's server, tests and tools don't decide what it needs. */
export function reachable(app, files, specifiersIn) {
  const map = app.paths?.files;
  if (!map) return files;
  const strip = (p) => p.replace(/(\.(ios|android|native|web))?\.(json|[cm]?[jt]sx?)$/, "");
  const at = new Map();
  for (const f of files) {
    const p = map[f.module || ""];
    if (p === undefined) continue;
    const k = strip(p);
    at.set(k, [...(at.get(k) || []), { f, p }]);
  }
  const norm = (p) => p.split("/").reduce((o, x) => (x === ".." ? o.slice(0, -1) : !x || x === "." ? o : [...o, x]), []).join("/");
  const seen = new Set();
  const queue = [];
  const open = (p) => {
    const hits = at.get(strip(norm(p))) || at.get(norm(`${p}/index`)) || [];
    hits.forEach((h) => !seen.has(h.f) && (seen.add(h.f), queue.push(h)));
    return hits.length;
  };
  const router = app.paths.router;
  for (const f of files) {
    const p = map[f.module || ""];
    if (!f.module || p === undefined || (router && p.startsWith(`${router}/`) && !/\+(api|html|native-intent)\.[jt]sx?$/.test(p))) if (!seen.has(f)) seen.add(f), queue.push({ f, p: p || "" });
  }
  while (queue.length) {
    const { f, p } = queue.pop();
    const dir = dirOf(p);
    for (const spec of specifiersIn(String(f.code || ""))) {
      if (spec.startsWith(".")) open(`${dir}/${spec}`);
      else for (const [from, to] of app.paths.aliases || []) if (spec.startsWith(from) && open(to + spec.slice(from.length))) break;
    }
  }
  return files.filter((f) => seen.has(f));
}

/**
 * The project's own iPhone modules, in Swift or Objective-C, as the sandbox runs
 * them: { "modules/battery": { "ios/Battery.swift": text }, "ios": {...} } or null.
 * Expo keeps each in a folder with expo-module.config.json; React Native, in ios/.
 */
export function nativesOf(all, root) {
  const top = root ? `${root}/` : "";
  const files = (all || []).filter((f) => f.name.startsWith(top) && typeof f.text === "string" && !/(^|\/)node_modules\//.test(f.name)).map((f) => ({ name: f.name.slice(top.length), text: f.text }));
  const out = {};
  const taken = [];
  const add = (key, list) => {
    const src = list.length ? objcSourceOf(Object.fromEntries(list.map((f) => [f.name, f.text]))) : null;
    if (src) out[key] = src;
  };
  for (const c of files.filter((f) => base(f.name) === "expo-module.config.json" && f.name.includes("/"))) {
    const dir = dirOf(c.name);
    taken.push(`${dir}/`);
    add(dir, files.filter((f) => f.name.startsWith(`${dir}/ios/`)).map((f) => ({ ...f, name: f.name.slice(dir.length + 1) })));
  }
  // The app's own start isn't a module, and a widget or a share window is a program of its own.
  const own = files.filter((f) => f.name.startsWith("ios/") && /\.(swift|mm?|h)$/.test(f.name) && !taken.some((d) => f.name.startsWith(d)) && !/(^|\/)((App|Scene)Delegate\w*\.(swift|mm?|h)|main\.mm?|[\w-]*(Widget|Extension|Tests|Intent|Watch)\w*\/.*)$/.test(f.name));
  add("ios", own);
  return Object.keys(out).length ? out : null;
}

/** EXPO_PUBLIC_... values of a project's .env files: made to be in the app's code. */
export function publicEnv(files) {
  const out = {};
  for (const f of files) for (const line of String(f.text || "").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?((?:EXPO_PUBLIC|NEXT_PUBLIC|REACT_APP)_\w+)\s*=\s*(.*?)\s*$/);
    if (m && Object.keys(out).length < 60) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2").slice(0, 2000);
  }
  return out;
}

const PATH = /^[^\0\\]{0,300}$/;
/** app.paths of a file from someone: { files: { name: path }, aliases, router } or null. */
export function cleanPaths(src) {
  if (!src || typeof src !== "object" || !src.files || typeof src.files !== "object") return null;
  const files = {};
  for (const [n, p] of Object.entries(src.files).slice(0, 2000)) if (/^[\w-]{0,40}$/.test(n) && n !== "__proto__" && typeof p === "string" && PATH.test(p) && !/(^|\/)\.\.(\/|$)/.test(p)) files[n] = p;
  if (!Object.keys(files).length) return null;
  const aliases = (Array.isArray(src.aliases) ? src.aliases : []).filter((a) => Array.isArray(a) && a.length === 2 && a.every((x) => typeof x === "string" && x.length <= 200)).slice(0, 60);
  const small = (v, max) => (v && typeof v === "object" && !Array.isArray(v) && JSON.stringify(v).length <= max ? JSON.parse(JSON.stringify(v)) : null);
  const wind = src.wind && typeof src.wind === "object" ? small(src.wind, 20000) : null;
  const native = small(src.native, 600000);
  const swift = native && Object.entries(native).slice(0, 40).every(([k, v]) => /^[\w@./-]{1,120}$/.test(k) && v && typeof v === "object" && Object.entries(v).every(([p, s]) => /\.(swift|mm?|h)$/.test(p) && typeof s === "string"));
  const env = small(src.env, 20000);
  const config = small(src.config, 20000);
  return { files, aliases, ...(swift && Object.keys(native).length ? { native } : {}), ...(env && Object.values(env).every((x) => typeof x === "string") && Object.keys(env).length ? { env } : {}), ...(config ? { config } : {}), ...(wind && Object.values(wind).every((x) => typeof x === "string") ? { wind } : {}), ...(typeof src.router === "string" && /^[\w/-]{1,60}$/.test(src.router) ? { router: src.router } : {}) };
}
