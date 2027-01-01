/**
 * בית's own code, changed from inside בית: everything here is pure.
 *
 * How it works. The build puts two things in the app besides the usual fast
 * code: בית's own sources (sources.generated.js) and a table with the number
 * the bundler gave each file (table.generated.js). A changed file is compiled
 * on the phone, and loader.js, which runs before anything else, defines it
 * under the same number. The bundler's runtime keeps the first definition of
 * a number, so only the changed files are replaced and the rest stays the
 * code that was built in.
 *
 * CommonJS, because scripts/own-code.js uses the same code during a build.
 *
 * @own-code 2 (see COMPILER in core.js)
 */
const { freshLoops } = require("./loops.js");

const ROOT_FILES = ["App.js"];
/** Rewritten by every build: never taken from a file, never sent in one. */
const isBuildFile = (path) => /^src\/bayit\/own\/[^/]+\.generated\.js$/.test(path) || path === "src/bayit/engine/native/nativePackages.generated.js";
const isSource = (path) => (ROOT_FILES.includes(path) || /^src\/.+\.(js|jsx)$/.test(path)) && !/(^|\/)__tests__\//.test(path) && !isBuildFile(path);
/**
 * The part that talks to the store comes ready-made. Its text isn't among the
 * sources in the app, so the editor, its search and a shared copy are without
 * it, and a file that somebody sends doesn't replace it. A new version of
 * בית does. What keeps the store safe is the store's own checks, not this.
 */
const CLOSED = ["src/bayit/store/api.js"];
const isClosed = (path) => CLOSED.includes(path);
/** With where it was in older builds, whose sources still have it. */
const isHidden = (path) => isClosed(path) || path === "src/bayit/store/client.js";

/** Compiled into the bundle (.jsx here are pages of the script sandbox, kept as text; .web.js is for browsers). */
const isModule = (path) => /\.js$/.test(path) && !/\.web\.js$/.test(path);
/** Files whose change needs a new build: native code, permissions, packages. */
const isNative = (path) =>
  // Not what the build itself downloads or makes there.
  (/^(modules|targets|plugins|native-plugins|locales)\/.+/.test(path) && !/\/(Frameworks|Pods|build|node_modules)\//.test(path)) || ["app.json", "package.json", "native-packages.json"].includes(path);

/** Read from a zip to be compared: text, not pictures or compiled files. */
const isComparable = (path) => /\.(js|json|swift|kt|m|mm|h|c|plist|podspec|gradle|xml|strings|entitlements)$/.test(path);

const cleanText = (text) => String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

/** A short fingerprint of a text (cyrb53): finds changes, protects nothing. */
function hashOf(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return printFrom(a, b);
}
function printFrom(a, b) {
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** The same in pieces (src/bayit/jobs/pace.js). */
function* hashSteps(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  const s = String(text);
  for (let from = 0; from < s.length; from += 32768) {
    const to = Math.min(s.length, from + 32768);
    for (let i = from; i < to; i++) {
      const c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    yield;
  }
  return printFrom(a, b);
}

/** What counts in a native file: the build number and the scripts don't. */
function nativeText(path, text) {
  try {
    if (path === "app.json") {
      const a = JSON.parse(text);
      delete a.expo.ios.buildNumber;
      delete a.expo.android.versionCode;
      return JSON.stringify(a);
    }
    if (path === "package.json") return JSON.stringify(JSON.parse(text).dependencies || {});
    if (path === "native-packages.json") return JSON.stringify(JSON.parse(text).packages || {});
  } catch {
    // not JSON: compared as it is
  }
  return cleanText(text);
}

/** Runs work that is written in pieces, all at once. */
function finish(work) {
  let r = work.next();
  while (!r.done) r = work.next();
  return r.value;
}

/** { path: fingerprint } of the files that only a build can change. */
function nativePrint(files) {
  return finish(nativeSteps(files));
}
function* nativeSteps(files) {
  const out = {};
  for (const path of Object.keys(files).sort()) if (isNative(path) && isComparable(path)) out[path] = yield* hashSteps(nativeText(path, files[path]));
  return out;
}

const nativeDiff = (mine, theirs) => [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter((p) => mine[p] !== theirs[p]).sort();

// ---------- compiling one file ----------

const REGEX_AFTER = /(^|[=(,[{;:!&|?+\-*%~^<>]|\b(return|typeof|case|in|of|delete|void|throw|new|else|do))$/;

/**
 * The code with every string, comment and pattern blanked out (same length),
 * and the strings by the position they start at.
 */
function withoutStrings(code) {
  const out = code.split("");
  const strings = new Map();
  const blank = (from, to) => {
    for (let i = from; i < to && i < out.length; i++) if (out[i] !== "\n") out[i] = " ";
  };
  const n = code.length;
  let i = 0;
  let last = ""; // the end of the code before this point, without spaces
  let gap = false;
  const braces = []; // open ${ } of template strings: the depth of { inside
  const template = (from) => {
    let j = from;
    while (j < n) {
      if (code[j] === "\\") j += 2;
      else if (code[j] === "`") {
        blank(from, j);
        return j + 1;
      } else if (code[j] === "$" && code[j + 1] === "{") {
        blank(from, j + 2);
        braces.push(0);
        return j + 2;
      } else j++;
    }
    blank(from, n);
    return n;
  };
  while (i < n) {
    const c = code[i];
    const two = code.slice(i, i + 2);
    if (two === "//" || two === "/*") {
      const at = two === "//" ? code.indexOf("\n", i) : code.indexOf("*/", i + 2);
      const end = at < 0 ? n : two === "//" ? at : at + 2;
      blank(i, end);
      i = end;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && code[j] !== c && code[j] !== "\n") j += code[j] === "\\" ? 2 : 1;
      strings.set(i, code.slice(i + 1, j));
      blank(i + 1, j);
      i = j + 1;
      last = c;
    } else if (c === "`") {
      i = template(i + 1);
      last = "`";
    } else if (c === "/" && REGEX_AFTER.test(last)) {
      let j = i + 1;
      let inClass = false;
      while (j < n && code[j] !== "\n" && (inClass || code[j] !== "/")) {
        if (code[j] === "\\") j++;
        else if (code[j] === "[") inClass = true;
        else if (code[j] === "]") inClass = false;
        j++;
      }
      blank(i + 1, j);
      i = j + 1;
      last = "/r";
    } else {
      if (c === "{" && braces.length) braces[braces.length - 1]++;
      else if (c === "}" && braces.length && braces[braces.length - 1]-- === 0) {
        braces.pop();
        i = template(i + 1);
        last = "`";
        continue;
      }
      if (/\s/.test(c)) gap = true;
      else {
        last = `${last}${gap && /\w$/.test(last) && /\w/.test(c) ? " " : ""}${c}`.slice(-12);
        gap = false;
      }
      i++;
    }
  }
  return { code: out.join(""), strings };
}

/** Every file or package that compiled code asks for with require("..."). */
function requiresIn(compiled) {
  const { code, strings } = withoutStrings(compiled);
  const found = [];
  const re = /(^|[^.\w$])require\s*\(\s*(["'])/g;
  let m;
  while ((m = re.exec(code))) {
    const name = strings.get(m.index + m[0].length - 1);
    if (name !== undefined && !found.includes(name)) found.push(name);
  }
  return found;
}

/** Reanimated hooks whose function runs on the screen's thread: only a build can prepare them. */
const WORKLETS = /\b(useAnimatedStyle|useAnimatedProps|useDerivedValue|useAnimatedReaction|useAnimatedScrollHandler|useAnimatedGestureHandler|useFrameCallback|runOnUI|scheduleOnUI|createWorkletRuntime)\b/;

class OwnCodeError extends Error {
  constructor(kind, path, detail, line) {
    super(`${path}${line ? `:${line}` : ""}: ${kind}${detail ? ` (${detail})` : ""}`);
    Object.assign(this, { kind, path, detail, line: line || null });
  }
}

/** "src/a/b.js" + "../c.js" -> "src/c.js"; null above the project. */
function joinPath(from, name) {
  const parts = from.split("/").slice(0, -1);
  for (const p of name.split("/")) {
    if (p === "" || p === ".") continue;
    if (p === "..") {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(p);
  }
  return parts.join("/");
}

/** The file that import "name" in `from` means, as the bundler finds it. */
function resolveFile(from, name, exists) {
  const base = joinPath(from, name);
  if (base === null) return null;
  return [base, `${base}.js`, `${base}/index.js`].find((p) => /\.\w+$/.test(p) && exists(p)) || null;
}

/** The first use of something only a build can prepare: { name, index }, or null. For the check while typing. */
function workletIn(source) {
  const m = WORKLETS.exec(withoutStrings(source).code);
  return m ? { name: m[1], index: m.index } : null;
}

/** One file as a plain function body: import/export and JSX become calls. Lines stay where they were. */
function compileFile(path, source, transform) {
  return finish(compileOneSteps(path, source, transform));
}
function* compileOneSteps(path, source, transform) {
  let code;
  try {
    code = transform(cleanText(source), {
      transforms: ["jsx", "imports"],
      jsxRuntime: "automatic",
      production: true,
      disableESTransforms: true,
      filePath: path,
    }).code;
  } catch (e) {
    const at = /\((\d+):\d+\)/.exec(e.message || "");
    throw new OwnCodeError("syntax", path, String(e.message || e).replace(/^Error transforming [^:]*: /, "").replace(/\s*\(\d+:\d+\)/, ""), at ? Number(at[1]) : e.loc?.line);
  }
  yield;
  const uses = WORKLETS.exec(withoutStrings(code).code);
  if (uses) throw new OwnCodeError("worklet", path, uses[1]);
  yield;
  try {
    code = freshLoops(code);
  } catch (e) {
    if (!e.loopLine) throw e;
    throw new OwnCodeError("loop", path, "", e.loopLine);
  }
  yield;
  return { code, needs: requiresIn(code) };
}

/**
 * Compiles the changed files, and any built-in file they newly need that the
 * bundle left out, into what loader.js defines at launch.
 *   edits:  { path: text }
 *   base:   { path: text }            // the built-in sources
 *   table:  { files, packages }       // path or package -> its number in the bundle
 *   check(path, code): optional, throws when the phone's engine rejects it
 *   only: [path], to look at one file while it is being typed
 * Returns { modules: [{ id, path, needs: { name: id }, code }], problems: [OwnCodeError] }.
 */
function buildModules(what) {
  return finish(buildSteps(what));
}
/** The same in pieces: yields { done, left } after every file. */
function* buildSteps({ edits, base, table, transform, check, only }) {
  const NEW_ID = 10000000; // far above any number the bundler gives
  const exists = (p) => p in edits || p in base || p in table.files;
  const ids = {};
  const problems = [];
  const modules = [];
  const queue = (only || Object.keys(edits)).filter(isModule).sort();
  const seen = new Set(queue);
  const idOf = (p) => (p in table.files ? table.files[p] : (ids[p] ??= NEW_ID + Object.keys(ids).length));
  while (queue.length) {
    const path = queue.shift();
    try {
      const { code, needs } = yield* compileOneSteps(path, path in edits ? edits[path] : base[path], transform);
      const map = {};
      for (const name of needs) {
        if (name.startsWith(".")) {
          const file = resolveFile(path, name, exists);
          if (!file || (!isModule(file) && !(file in table.files))) throw new OwnCodeError("file", path, name);
          map[name] = idOf(file);
          if (!only && !(file in table.files) && !seen.has(file)) {
            seen.add(file);
            queue.push(file);
          }
        } else if (name in table.packages) map[name] = table.packages[name];
        else throw new OwnCodeError("package", path, name);
      }
      yield;
      check?.(path, code);
      modules.push({ id: idOf(path), path, needs: map, code });
    } catch (e) {
      problems.push(e instanceof OwnCodeError ? e : new OwnCodeError("syntax", path, String(e?.message || e)));
    }
    yield { done: seen.size - queue.length, left: queue.length };
  }
  return { modules, problems };
}

// ---------- files of בית ----------

/** Where the project starts inside a zip: GitHub and the Files app put it in a folder. */
function projectRoot(names) {
  const at = (re) => names.map((n) => re.exec(n)).filter(Boolean).map((m) => m[1]).sort((a, b) => a.length - b.length)[0];
  const src = at(/^(.*?)src\/(?:bayit|shared|apps)\//);
  if (src !== undefined) return src;
  return at(/^(.*?)App\.js$/) ?? null;
}

/** Is this zip בית itself (and not an app for it)? */
function isBayitCode(names) {
  const root = projectRoot(names);
  return root !== null && (names.includes(`${root}bayit.json`) || names.includes(`${root}src/bayit/Bayit.js`));
}

/**
 * What prepares changed code to run. Loaded from a file made before the last
 * fix in here, it would bring the fault back, and then no later change could
 * be loaded over it. So of a file's copies only those as new as the built-in
 * ones are taken: "@own-code 2" at the top says how new, and goes up when an
 * older copy must not come back. Editing them in בית is not limited.
 */
const COMPILER = ["src/bayit/own/core.js", "src/bayit/own/store.js", "src/bayit/own/loops.js"];
const madeFor = (text) => Number(/@own-code (\d+)/.exec(text)?.[1] || 1);
const olderCompiler = (files, base) => COMPILER.some((p) => p in files && p in base && madeFor(files[p]) < madeFor(base[p]));

/**
 * What loading a file would change.
 *   files:  { path: text } from the zip, with the root folder already off
 *   base:   { path: text } built in;  bulky: { path: fingerprint } of built-in files kept only as a fingerprint
 *   edits:  the changes made so far
 * A whole version replaces the changes made so far; a few files are added to them.
 * `kept`: files that stay as they are in the app, because the ones in the zip are too old.
 *   release: is this a version of בית itself? Only that brings the closed part (CLOSED) with it.
 */
function planOwnUpdate(what) {
  return finish(planSteps(what));
}
function* planSteps({ files, base, bulky = {}, edits = {}, native = null, release = true }) {
  const names = Object.keys(files).filter(isSource);
  if (!names.length) return { problem: "none" };
  const whole = "App.js" in files && "src/bayit/Bayit.js" in files;
  const next = whole ? Object.fromEntries(Object.entries(edits).filter(([p]) => isClosed(p))) : { ...edits };
  const kept = olderCompiler(files, base) ? COMPILER.filter((p) => p in files) : [];
  for (const path of names) {
    if (kept.includes(path)) continue;
    if (!release && isClosed(path) && (path in bulky || path in edits)) continue;
    const text = cleanText(files[path]);
    const same = path in bulky ? bulky[path] === (yield* hashSteps(text)) : base[path] === text;
    if (same) delete next[path];
    else next[path] = text;
    yield;
  }
  const print = files["bayit.json"] ? readPrint(files["bayit.json"]) : yield* nativeSteps(files);
  return {
    whole,
    kept,
    edits: next,
    ...countChanges(next, base, bulky),
    dropped: whole ? Object.keys(edits).filter((p) => !(p in next)) : [],
    // Only a whole project says what its native parts are.
    native: native && whole && print && Object.keys(print).length ? nativeDiff(native, print) : [],
  };
}

function readPrint(text) {
  try {
    const v = JSON.parse(text);
    return v && v.kind === SHARE_KIND && v.native && typeof v.native === "object" ? v.native : null;
  } catch {
    return null;
  }
}

function countChanges(edits, base, bulky = {}) {
  const names = Object.keys(edits).sort();
  return { changed: names.filter((p) => p in base || p in bulky), added: names.filter((p) => !(p in base) && !(p in bulky)) };
}

const SHARE_KIND = "bayit-code";

/**
 * The files of a shared בית: { path: text }. Only code goes in: the sources
 * the build put in the app and the changes made to them. Nothing the person
 * saved, no sign-ins and none of their own apps can get here, because nothing
 * else is ever read.
 */
function shareFiles({ base, edits = {}, bulky = {}, native = {}, now = new Date() }) {
  const out = { "bayit.json": `${JSON.stringify({ kind: SHARE_KIND, v: 1, sharedAt: now.toISOString().slice(0, 10), native }, null, 1)}\n` };
  for (const part of [base, bulky, edits]) for (const path of Object.keys(part)) if (isSource(path) && !isHidden(path)) out[path] = part[path];
  return out;
}

/**
 * After a new build: changes made to files that the new build left as they
 * were still fit. `was` holds the fingerprint each file had when it was changed.
 */
function carryOver({ edits, was, base, bulky = {} }) {
  const fits = {};
  const clash = [];
  for (const path of Object.keys(edits)) {
    if (isClosed(path) && path in bulky) continue; // the new build has its own
    const now = path in bulky ? bulky[path] : path in base ? hashOf(base[path]) : null;
    if (path in base && base[path] === edits[path]) continue; // the new build has this very change
    if ((was[path] ?? null) === now) fits[path] = edits[path];
    else clash.push(path);
  }
  return { fits, clash };
}

module.exports = {
  OwnCodeError, SHARE_KIND, isSource, isClosed, isHidden, isModule, isNative, isComparable, isBuildFile, cleanText, hashOf, hashSteps, nativePrint, nativeDiff,
  withoutStrings, requiresIn, resolveFile, workletIn, compileFile, buildModules, buildSteps, projectRoot, isBayitCode, planOwnUpdate, planSteps, countChanges, shareFiles, carryOver,
};
