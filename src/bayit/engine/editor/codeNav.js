// Finding the way in a project of many files, for the code workspace: what a
// file imports and exports, where a name comes from, search and replace in
// every file, and suggestions. Pure functions, easy to test. A project here
// is { read(path) -> text, resolve(fromPath, name) -> path or null }.

const NAME = "[A-Za-z_$][\\w$]*";

export const lineCol = (text, index) => {
  const before = text.slice(0, index);
  const line = before.split("\n").length;
  return { line, col: index - (before.lastIndexOf("\n") + 1) + 1 };
};

const parts = (list) => String(list || "").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * What a file takes from others: [{ from, index, def, star, names: [{ name, imported }] }].
 * `name` is what it is called here, `imported` what it is called there.
 */
export function importsOf(text) {
  const src = String(text || "");
  const out = [];
  const es = new RegExp(`^[ \\t]*import\\s+(?:(${NAME})\\s*,?\\s*)?(?:\\*\\s*as\\s+(${NAME})\\s*|\\{([^}]*)\\}\\s*)?(?:from\\s*)?(["'])([^"'\\n]+)\\4`, "gm");
  for (const m of src.matchAll(es)) {
    out.push({
      from: m[5],
      index: m.index + m[0].length - m[5].length - 1,
      def: m[1] || null,
      star: m[2] || null,
      names: parts(m[3]).map((p) => {
        const [imported, name] = p.split(/\s+as\s+/);
        return { imported: imported.trim(), name: (name || imported).trim() };
      }),
    });
  }
  const cjs = new RegExp(`\\b(?:const|let|var)\\s+(?:(${NAME})|\\{([^}]*)\\})\\s*=\\s*(?:api\\.)?require\\(\\s*(["'])([^"'\\n]+)\\3`, "g");
  for (const m of src.matchAll(cjs)) {
    out.push({
      from: m[4],
      index: m.index + m[0].length - m[4].length - 1,
      def: null,
      star: m[1] || null,
      names: parts(m[2]).map((p) => {
        const [imported, name] = p.split("=")[0].split(":");
        return { imported: imported.trim(), name: (name || imported).trim() };
      }),
    });
  }
  return out;
}

/** What a file gives to others: { names: [..], def, stars: [from], open } (open: something this can't read). */
export function exportsOf(text) {
  const src = String(text || "");
  const names = new Set();
  const stars = [];
  let open = false;
  for (const m of src.matchAll(new RegExp(`^[ \\t]*export\\s+(?:async\\s+)?(?:function\\s*\\*?|const|let|var|class|type|interface|enum)\\s+(${NAME})`, "gm"))) names.add(m[1]);
  for (const m of src.matchAll(/^[ \t]*export\s+(?:const|let|var)\s*[{[]([^}\]]*)[}\]]\s*=/gm)) parts(m[1]).forEach((p) => names.add(p.split("=")[0].split(":").pop().trim()));
  for (const m of src.matchAll(/^[ \t]*export\s*\{([^}]*)\}/gm)) parts(m[1]).forEach((p) => names.add(p.split(/\s+as\s+/).pop().trim()));
  for (const m of src.matchAll(/^[ \t]*export\s*\*\s*(?:as\s+([\w$]+)\s*)?from\s*["']([^"'\n]+)["']/gm)) m[1] ? names.add(m[1]) : stars.push(m[2]);
  // const a = 1, b = 2: the names after the first
  for (const m of src.matchAll(/^[ \t]*export\s+(?:const|let|var)\s+[\w$]+\s*=[^\n;({[]*,([^\n;]*)/gm)) for (const x of m[1].matchAll(/([\w$]+)\s*=/g)) names.add(x[1]);
  for (const m of src.matchAll(/\b(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/g)) names.add(m[1]);
  const all = /\bmodule\.exports\s*=\s*(\{)?/.exec(src);
  if (all) {
    const obj = all[1] ? /^\{([^{}()]*)\}/.exec(src.slice(all.index + all[0].length - 1)) : null;
    if (obj && !/\.\.\./.test(obj[1])) parts(obj[1]).forEach((p) => names.add(p.split(":")[0].trim()));
    else open = true;
  }
  const def = /^[ \t]*export\s+default\b/m.test(src) || names.has("default") || !!all;
  names.delete("default");
  return { names: [...names], def, stars, open };
}

/** Does `path` give `name`? Follows "export * from". null when it can't be told. */
function gives(path, name, project, seen = new Set()) {
  if (!path || seen.has(path)) return false;
  seen.add(path);
  const body = project.read(path);
  if (typeof body !== "string") return null; // made by a build: not here to read
  const e = exportsOf(body);
  if (name === "default" ? e.def : e.names.includes(name)) return path;
  if (e.open) return null;
  for (const s of e.stars) {
    const to = s.startsWith(".") ? project.resolve(path, s) : null;
    const g = to ? gives(to, name, project, seen) : null;
    if (g !== false) return g;
  }
  return false;
}

/**
 * Imports that would break the app when it runs: a file or package that is
 * not there, or a name the other file does not give.
 *   project: { read, resolve, hasPackage(name)? }
 * Returns [{ line, col, kind: "file" | "package" | "name" | "default", name, from }].
 */
export function importProblems(path, text, project) {
  const out = [];
  const src = String(text || "");
  for (const im of importsOf(src)) {
    const at = lineCol(src, im.index);
    if (!im.from.startsWith(".")) {
      if (project.hasPackage && !project.hasPackage(im.from)) out.push({ ...at, kind: "package", name: im.from, from: im.from });
      continue;
    }
    const file = project.resolve(path, im.from);
    if (!file) {
      out.push({ ...at, kind: "file", name: im.from, from: im.from });
      continue;
    }
    if (!/\.jsx?$/.test(file)) continue;
    const wants = [...(im.def ? [["default", im.def]] : []), ...im.names.map((n) => [n.imported, n.imported])];
    for (const [name, shown] of wants) {
      if (gives(file, name, project) === false) out.push({ ...at, kind: name === "default" ? "default" : "name", name: shown, from: im.from });
    }
  }
  return out;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Where `name` is made inside one file: an offset, or -1. */
export function declarationIn(text, name) {
  const src = String(text || "");
  const n = escape(name);
  const ways = [
    `\\b(?:function\\s*\\*?|class|interface|type|enum|def|local\\s+function)\\s+(${n})(?![\\w$])`,
    `\\b(?:const|let|var|local)\\s+(${n})(?![\\w$])`,
    `\\b(?:const|let|var)\\s*[{[][^=;]*?(?<![\\w$.])(${n})(?![\\w$]|\\s*:)[^=;]*?[}\\]]\\s*=`,
    `^[ \\t]*(?:async\\s+|static\\s+)?(${n})\\s*(?:\\([^()\\n]*\\)\\s*\\{|[:=]\\s*(?:async\\s*)?(?:function\\b|\\([^()\\n]*\\)\\s*=>|[\\w$]+\\s*=>))`,
    `^[ \\t]*(${n})\\s*:`,
    `\\(\\s*\\{?[^()]*?(?<![\\w$.])(${n})(?![\\w$])[^()]*\\)\\s*(?:=>|\\{)`,
  ];
  for (const w of ways) {
    const m = new RegExp(w, "m").exec(src);
    if (m) return m.index + m[0].search(new RegExp(`(?<![\\w$.])${n}(?![\\w$])`));
  }
  return -1;
}

/**
 * Where the name at the cursor comes from: { path, line, col, len }, or null.
 * On an import line's path, the file itself.
 */
export function findDefinition({ path, text, word, line }, project) {
  const inPath = /(?:from|import|require\()\s*["'](\.[^"']*)["']/.exec(line || "");
  const place = (file, body, at, len) => ({ path: file, ...lineCol(body, Math.max(0, at)), len });
  if (word) {
    for (const im of importsOf(text)) {
      const hit = im.def === word ? "default" : im.star === word ? "*" : im.names.find((n) => n.name === word)?.imported;
      if (!hit) continue;
      const file = project.resolve(path, im.from);
      if (!file) break;
      if (hit === "*") return { path: file, line: 1, col: 1, len: 0 };
      const home = gives(file, hit, project) || file;
      const body = project.read(home) || "";
      if (hit === "default") {
        const m = /^[ \t]*export\s+default\s+(?:async\s+)?(?:function\s*\*?\s*|class\s+)?([\w$]+)?/m.exec(body);
        const own = m?.[1] ? declarationIn(body, m[1]) : -1;
        return place(home, body, own >= 0 ? own : m ? m.index : 0, own >= 0 ? m[1].length : 0);
      }
      // export { a as b } from "./c": go to where it is made
      const re = new RegExp(`^[ \\t]*export\\s*\\{([^}]*(?<![\\w$])${escape(hit)}(?![\\w$])[^}]*)\\}\\s*from\\s*["']([^"']+)["']`, "m").exec(body);
      if (re) {
        const real = parts(re[1]).map((p) => p.split(/\s+as\s+/)).find((p) => (p[1] || p[0]).trim() === hit)?.[0].trim();
        const next = project.resolve(home, re[2]);
        const at = next && real ? declarationIn(project.read(next), real) : -1;
        if (at >= 0) return place(next, project.read(next), at, real.length);
      }
      // Imported there and passed on: where it was imported from.
      if (home !== path && importsOf(body).some((x) => x.from.startsWith(".") && x.names.some((n) => n.name === hit))) {
        return findDefinition({ path: home, text: body, word: hit }, project);
      }
      const at = declarationIn(body, hit);
      return place(home, body, at, at >= 0 ? hit.length : 0);
    }
    const at = declarationIn(text, word);
    if (at >= 0) return place(path, text, at, word.length);
  }
  const file = inPath ? project.resolve(path, inPath[1]) : null;
  return file ? { path: file, line: 1, col: 1, len: 0 } : null;
}

// ---------- search in every file ----------

/** The pattern to look for, or null when it is empty or can't be read. */
export function searchPattern(query, { caseSensitive = false, wholeWord = false, regexp = false } = {}) {
  if (!query) return null;
  try {
    const body = regexp ? query : escape(query);
    const re = new RegExp(wholeWord ? `(?<![\\w$])(?:${body})(?![\\w$])` : body, caseSensitive ? "gm" : "gim");
    return re.test("") ? null : new RegExp(re.source, re.flags);
  } catch {
    return null;
  }
}

/**
 * Every place the query is in: { groups: [{ path, hits: [{ line, col, len, text, at }] }], count, more }.
 * `text` is the line around the match and `at` where in it the match starts.
 */
export function searchFiles(files, query, options = {}, limit = 600) {
  const re = searchPattern(query, options);
  const out = { groups: [], count: 0, more: false };
  if (!re) return out;
  // Most files don't have it: a plain look first is much quicker than the pattern.
  const plain = options.regexp ? null : options.caseSensitive ? query : query.toLowerCase();
  for (const path of Object.keys(files)) {
    const src = files[path];
    if (plain && !(options.caseSensitive ? src : lower(src)).includes(plain)) continue;
    const hits = [];
    let line = 1;
    let start = 0;
    re.lastIndex = 0;
    for (let m = re.exec(src); m; m = re.exec(src)) {
      if (!m[0]) {
        re.lastIndex += 1;
        continue;
      }
      for (let nl = src.indexOf("\n", start); nl >= 0 && nl < m.index; nl = src.indexOf("\n", start)) {
        line += 1;
        start = nl + 1;
      }
      if (out.count >= limit) {
        out.more = true;
        break;
      }
      const end = src.indexOf("\n", m.index);
      const whole = src.slice(start, end < 0 ? src.length : end);
      const col = m.index - start;
      const lead = whole.length - whole.trimStart().length;
      const from = Math.max(Math.min(lead, col), col - 40);
      hits.push({ line, col: col + 1, len: Math.min(m[0].length, whole.length - col), text: whole.slice(from, from + 160), at: col - from });
      out.count += 1;
    }
    if (hits.length) out.groups.push({ path, hits });
    if (out.more) break;
  }
  return out;
}
// Lower case of the big texts, kept: they are searched after every letter.
const lowered = new Map();
function lower(text) {
  let l = lowered.get(text);
  if (l === undefined) {
    if (lowered.size > 800) lowered.clear();
    l = text.toLowerCase();
    lowered.set(text, l);
  }
  return l;
}

/** Replaces it everywhere: { files: { path: newText }, count }. With a pattern, $1 is its first group. */
export function replaceInFiles(files, query, replacement, options = {}) {
  const re = searchPattern(query, options);
  const out = { files: {}, count: 0 };
  if (!re) return out;
  for (const path of Object.keys(files)) {
    let n = 0;
    const next = files[path].replace(re, (...a) => {
      n += 1;
      if (!options.regexp) return replacement;
      return replacement.replace(/\$(\d|&)/g, (_, k) => (k === "&" ? a[0] : typeof a[k] === "string" ? a[k] : ""));
    });
    if (n && next !== files[path]) {
      out.files[path] = next;
      out.count += n;
    }
  }
  return out;
}

/** File names for what was typed: letters in order are enough ("lnch" finds Launcher.js). Best first. */
export function matchFiles(paths, query, limit = 80) {
  const q = String(query || "").trim().toLowerCase().replace(/\s+/g, "");
  if (!q) return [];
  const scored = [];
  for (const p of paths) {
    const low = p.toLowerCase();
    const name = low.slice(low.lastIndexOf("/") + 1);
    let score = name === q || name.replace(/\.\w+$/, "") === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : low.includes(q) ? 3 : -1;
    if (score < 0) {
      let i = 0;
      for (const ch of name) if (ch === q[i]) i += 1;
      if (i < q.length) continue;
      score = 4;
    }
    scored.push([score, name.length, p]);
  }
  return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : 1)).slice(0, limit).map((x) => x[2]);
}

// ---------- suggestions ----------

/** name -> [path], of everything the project's files give. */
export function exportIndex(files) {
  const index = new Map();
  for (const path of Object.keys(files)) {
    if (!/\.jsx?$/.test(path)) continue;
    for (const n of exportsOf(files[path]).names) index.set(n, [...(index.get(n) || []), path]);
  }
  return index;
}

const relative = (from, to) => {
  const a = from.split("/").slice(0, -1);
  const b = to.split("/");
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i += 1;
  return `${a.length === i ? "./" : "../".repeat(a.length - i)}${b.slice(i).join("/")}`;
};

/** What to add to a file so it has `name` from `target`: { at, text }. */
export function importEdit(path, text, name, target, resolve) {
  let last = null;
  for (const m of text.matchAll(/^import\b[^;]*?["'][^"'\n]+["'];?[ \t]*$/gm)) last = m;
  for (const m of text.matchAll(/^import\s[^;{]*\{([^}]*)\}\s*from\s*["'](\.[^"'\n]+)["']/gm)) {
    if (resolve(path, m[2]) !== target) continue;
    const open = m.index + m[0].indexOf("{") + 1;
    const body = m[1];
    const end = open + body.trimEnd().length;
    return { at: end, text: `${/,\s*$/.test(body) || !body.trim() ? "" : ","} ${name}` };
  }
  const line = `import { ${name} } from "${relative(path, target)}";`;
  return last ? { at: last.index + last[0].length, text: `\n${line}` } : { at: 0, text: `${line}\n` };
}

const KEYWORDS = "const let return if else for while function async await try catch finally throw new typeof instanceof true false null undefined export default import from switch case break continue class extends".split(" ");

/**
 * Suggestions for the word being typed in a project's file: names of this
 * file, nearest first, then names other files give (taking one adds its import).
 */
export function projectSuggestions(path, text, pos, { index, resolve, limit = 14 } = {}) {
  const before = text.slice(Math.max(0, pos - 300), pos);
  const inImport = /(?:from|import|require\()\s*["'](\.[^"'\n]*)$/.exec(before);
  if (inImport) return [];
  const word = /[A-Za-z_$][\w$]*$/.exec(before)?.[0] || "";
  if (!word || /[\w$]/.test(text[pos] || "")) return [];
  const afterDot = /\.\s*$/.test(before.slice(0, before.length - word.length));
  const low = word.toLowerCase();
  const seen = new Map(); // name -> how far it is
  const re = afterDot ? /(?:\.|(?:^|[{,])\s*)([A-Za-z_$][\w$]*)(?=\s*:|)/gm : /[A-Za-z_$][\w$]*/g;
  for (const m of text.matchAll(re)) {
    const n = afterDot ? m[1] : m[0];
    const at = m.index + m[0].length - n.length;
    if (n === word || n.length <= word.length || !n.toLowerCase().startsWith(low) || at === pos - word.length) continue;
    const far = Math.abs(at - pos);
    if (!(seen.get(n) <= far)) seen.set(n, far);
  }
  const exact = (n) => (n.startsWith(word) ? 0 : 1);
  const own = [...seen].sort((a, b) => exact(a[0]) - exact(b[0]) || a[1] - b[1]).map((x) => x[0]);
  const out = own.slice(0, limit).map((n) => ({ label: n, insert: n, from: word.length }));
  if (afterDot) return out;
  for (const k of KEYWORDS) if (k.startsWith(word) && k !== word && !seen.has(k) && word.length > 1) out.push({ label: k, insert: k, from: word.length });
  if (index && word.length > 2) {
    const more = [];
    for (const [n, paths] of index) {
      if (!n.toLowerCase().startsWith(low) || seen.has(n)) continue;
      for (const target of paths) if (target !== path) more.push([n, target]);
      if (more.length > 40) break;
    }
    more.sort((a, b) => exact(a[0]) - exact(b[0]) || a[0].length - b[0].length);
    // A name in the file already (an import, or this very word) needs no import again.
    for (const [n, target] of more.slice(0, 6)) out.push({ label: `${n}  +${target.split("/").pop()}`, insert: n, from: word.length, also: [importEdit(path, text, n, target, resolve)] });
  }
  return out.slice(0, limit + 6);
}
