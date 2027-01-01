/**
 * Python packages from PyPI (and, for the big ones made of C that only
 * Pyodide's makers build, from Pyodide's own collection), for the whole
 * Python (langPacks.js). Packages of plain Python run as they are; compiled
 * ones run when they come built for a browser ("pyemscripten").
 *
 * An app keeps { name: { version, file, url, sha256, size, deps, user, lock? } }:
 * the files themselves are shared between the apps, by their hash.
 * Everything here is pure except for the get functions it is given.
 */
import { t } from "../../shared/i18n/index.js";
import { stopsAll } from "../jobs/pace.js";

const PY = "3.14";
const ABI = "2026_0";
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";

export class PyPackageError extends Error {}

/** One spelling for a name, as PyPI has it: "Foo.Bar_x" is "foo-bar-x". */
export const pyName = (n) => String(n).trim().toLowerCase().replace(/[-_.]+/g, "-");

// ---- versions (PEP 440, the parts packages use) ----
export function parsePyVersion(v) {
  const m = String(v).trim().toLowerCase().match(/^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:[-_.]?(a|b|c|rc|alpha|beta|pre|preview)[-_.]?(\d*))?(?:(?:[-_.]?(?:post|rev|r)[-_.]?(\d*))|-(\d+))?(?:[-_.]?dev[-_.]?(\d*))?(?:\+[a-z0-9.]+)?$/);
  if (!m) return null;
  const pre = m[3] ? { a: 0, alpha: 0, b: 1, beta: 1 }[m[3]] ?? 2 : null;
  const dev = /dev/.test(String(v).toLowerCase());
  return { epoch: +(m[1] || 0), rel: m[2].split(".").map(Number), pre, preN: +(m[4] || 0), post: m[5] !== undefined || m[6] !== undefined ? +(m[5] || m[6] || 0) + 1 : 0, dev: dev ? +(m[7] || 0) : null };
}
export function comparePy(a, b) {
  if (a.epoch !== b.epoch) return a.epoch - b.epoch;
  for (let i = 0; i < Math.max(a.rel.length, b.rel.length); i++) {
    const d = (a.rel[i] || 0) - (b.rel[i] || 0);
    if (d) return d;
  }
  const stage = (x) => (x.pre !== null ? x.pre : x.dev !== null && !x.post ? -1 : 3);
  return stage(a) - stage(b) || a.preN - b.preN || a.post - b.post || (a.dev === null ? 1e9 : a.dev) - (b.dev === null ? 1e9 : b.dev);
}
/** Does a version fit ">=1.2,<2"? An empty one fits all. */
export function satisfiesPy(version, spec) {
  const v = parsePyVersion(version);
  if (!v) return false;
  return String(spec || "").split(",").every((part) => {
    const m = part.trim().match(/^(===|~=|==|!=|<=|>=|<|>)\s*([^\s*]+?)(\.\*)?$/);
    if (!m) return !part.trim();
    const [, op, text, star] = m;
    const w = parsePyVersion(text);
    if (!w) return op === "!=";
    if (star) {
      const same = w.rel.every((n, i) => (v.rel[i] || 0) === n);
      return op === "!=" ? !same : same;
    }
    const c = comparePy(v, w);
    if (op === "~=") return c >= 0 && w.rel.slice(0, -1).every((n, i) => (v.rel[i] || 0) === n);
    return { "===": c === 0, "==": c === 0, "!=": c !== 0, "<=": c <= 0, ">=": c >= 0, "<": c < 0, ">": c > 0 }[op];
  });
}

// ---- "Requires-Dist: rich[all] (>=13) ; python_version < '3.8' and extra == 'x'" ----
const ENV = { python_version: PY, python_full_version: "3.14.2", sys_platform: "emscripten", platform_system: "Emscripten", os_name: "posix", implementation_name: "cpython", platform_python_implementation: "CPython", platform_machine: "wasm32", platform_release: "", platform_version: "" };
export function markerHolds(text, extras = []) {
  const tok = String(text || "").match(/"[^"]*"|'[^']*'|\(|\)|===|~=|==|!=|<=|>=|<|>|[\w.]+/g);
  if (!tok) return true;
  let i = 0;
  const value = () => {
    const x = tok[i++];
    return /^["']/.test(x || "") ? { text: x.slice(1, -1) } : { name: x, text: ENV[x] ?? "" };
  };
  const one = (a, op, b) => {
    if (a.name === "extra" || b.name === "extra") {
      const hit = extras.includes(pyName(a.name === "extra" ? b.text : a.text));
      return op === "!=" ? !hit : hit;
    }
    if (op === "in") return b.text.includes(a.text);
    if (op === "not in") return !b.text.includes(a.text);
    if (/version/.test(a.name || b.name || "") && parsePyVersion(a.text) && parsePyVersion(b.text)) return satisfiesPy(a.text, op + b.text);
    return op === "!=" ? a.text !== b.text : op === "==" ? a.text === b.text : false;
  };
  const atom = () => {
    if (tok[i] === "(") {
      i++;
      const r = or();
      i++;
      return r;
    }
    const a = value();
    let op = tok[i++];
    if (op === "not") op = `not ${tok[i++]}`;
    return one(a, op, value());
  };
  const and = () => {
    let r = atom();
    while (tok[i] === "and") {
      i++;
      const x = atom();
      r = r && x;
    }
    return r;
  };
  const or = () => {
    let r = and();
    while (tok[i] === "or") {
      i++;
      const x = and();
      r = r || x;
    }
    return r;
  };
  return or();
}
/** "requests[socks]>=2,<3 ; marker" → { name, extras, range, marker }, or null. */
export function parseRequirement(text) {
  const [head, ...rest] = String(text).split(";");
  const m = head.trim().match(/^([A-Za-z0-9][\w.-]*?)\s*(?:\[([^\]]*)\])?\s*\(?\s*((?:===|~=|==|!=|<=|>=|<|>)[^)]*)?\)?\s*$/);
  return m ? { name: pyName(m[1]), extras: (m[2] || "").split(",").map(pyName).filter(Boolean), range: (m[3] || "").replace(/\s+/g, ""), marker: rest.join(";").trim() } : null;
}
/** What the user typed: "numpy", "numpy==2.1", "numpy 2.1", "rich@13". */
export function parsePySpec(spec) {
  const s = String(spec || "").trim().replace(/^pip3?\s+install\s+/i, "");
  const r = parseRequirement(s) || (/^\S+[@ ]\s*\d\S*$/.test(s) ? parseRequirement(s.replace(/[@ ]\s*/, "==")) : null);
  if (!r) throw new PyPackageError(t("זה לא שם של חבילת Python: {0}", s || "?"));
  return r;
}

/** How well a wheel fits this Python: 2 plain Python, 1 built for it, 0 not. */
export function wheelFits(filename) {
  const m = String(filename).match(/-([^-]+)-([^-]+)-([^-]+)\.whl$/);
  if (!m) return 0;
  const [, py, abi, plat] = m;
  const pys = py.split(".");
  const plats = plat.split(".");
  if (plats.includes("any")) return pys.some((p) => /^(py3|py31[0-4]?|py3[0-9])$/.test(p) || p === "cp314") ? 2 : 0;
  if (!plats.some((p) => p === `pyemscripten_${ABI}_wasm32` || p === `pyodide_${ABI}_wasm32`)) return 0;
  return pys.includes("cp314") || (abi === "abi3" && pys.some((p) => /^cp3\d+$/.test(p) && +p.slice(3) <= 14)) || (pys.some((p) => /^py3/.test(p)) && abi === "none") ? 1 : 0;
}

/**
 * Reads PyPI. index(name) → [{ version, file }] that fit, newest first, with
 * .why when nothing does; requires(file) → [requirement text].
 */
export function pypiReader(fetchFn) {
  const kept = new Map();
  const once = (key, make) => {
    if (!kept.has(key)) {
      const p = make();
      p.catch(() => kept.delete(key));
      kept.set(key, p);
    }
    return kept.get(key);
  };
  return {
    index: (name) =>
      once(`i:${name}`, async () => {
        const res = await fetchFn(`https://pypi.org/simple/${encodeURIComponent(name)}/`, { headers: { Accept: "application/vnd.pypi.simple.v1+json" } });
        if (res.status === 404) throw new PyPackageError(t("אין חבילת Python בשם {0}", name));
        if (!res.ok) throw new PyPackageError(t("PyPI החזיר שגיאה {0}", res.status));
        const files = (await res.json()).files || [];
        const best = new Map();
        for (const f of files) {
          const fit = wheelFits(f.filename);
          if (!fit || f.yanked || !f.hashes?.sha256 || !/^https:\/\/files\.pythonhosted\.org\//.test(f.url) || !satisfiesPy("3.14.2", f["requires-python"] || "")) continue;
          const version = f.filename.split("-")[1];
          if (!best.has(version) || best.get(version).fit < fit) best.set(version, { version, fit, file: f });
        }
        const list = [...best.values()].filter((x) => parsePyVersion(x.version)).sort((a, b) => comparePy(parsePyVersion(b.version), parsePyVersion(a.version)));
        list.why = files.some((f) => /\.whl$/.test(f.filename)) ? "native" : files.length ? "source" : "none";
        return list;
      }),
    requires: (file) =>
      once(`r:${file.url}`, async () => {
        if (!(file["core-metadata"] || file["data-dist-info-metadata"])) return [];
        const res = await fetchFn(`${file.url}.metadata`);
        if (!res.ok) return [];
        const head = String(await res.text()).split(/\r?\n\r?\n/)[0];
        return [...head.matchAll(/^Requires-Dist:\s*(.+)$/gim)].map((m) => m[1].trim());
      }),
  };
}

const isPre = (v) => {
  const p = parsePyVersion(v);
  return p.pre !== null || p.dev !== null;
};

/**
 * Finds what to download for wanted ({ name: range }), keeping the versions in
 * have. lock is Pyodide's own list (pyodide-lock.json, parsed): it is used for
 * compiled packages PyPI has no fitting file of. Returns { name: { ... } }.
 */
export async function resolvePy(wanted, reader, { have = {}, lock = null } = {}) {
  const out = {};
  const theirs = lock?.packages || {};
  const queue = Object.entries(wanted).map(([name, range]) => ({ name: pyName(name), range: range === "latest" || range === "*" ? "" : range, extras: [], user: true }));
  const lockNames = new Set(); // taken from Pyodide's collection, with all they need from it
  const takeLock = (name, user, by) => {
    const p = theirs[name];
    if (!p) return false;
    if (out[name]?.lock) return true;
    lockNames.add(name);
    out[name] = { version: p.version, file: p.file_name, url: PYODIDE + p.file_name, sha256: p.sha256, size: 0, deps: p.depends || [], user: user || !!out[name]?.user, lock: true, ...(by ? { by } : {}) };
    (p.depends || []).forEach((d) => takeLock(pyName(d), false, name));
    return true;
  };
  for (let guard = 0; queue.length && guard < 400; guard++) {
    const q = queue.shift();
    const got = out[q.name];
    if (got) {
      if (q.user) got.user = true;
      if (got.lock || !q.range || satisfiesPy(got.version, q.range)) {
        if (!q.extras.length) continue;
      } else throw new PyPackageError(t("{0} צריכה {1} {2}, אבל כבר נבחרה גרסה {3}", q.by || "?", q.name, q.range, got.version));
    }
    const list = await reader.index(q.name).catch((e) => {
      if (stopsAll(e)) throw e;
      if (theirs[q.name]) return [];
      throw e;
    });
    const fits = list.filter((x) => !q.range || satisfiesPy(x.version, q.range));
    const keep = have[q.name] && fits.find((x) => x.version === have[q.name].version);
    const pick = keep || fits.find((x) => !isPre(x.version)) || fits[0];
    if (!pick) {
      if (takeLock(q.name, q.user)) continue;
      const by = q.by ? ` (${t("{0} צריכה אותה", q.by)})` : "";
      if (list.length) throw new PyPackageError(t("אין ל-{0} גרסה שמתאימה ל-{1}", q.name, q.range) + by);
      throw new PyPackageError((list.why === "source" ? t("{0} מתפרסמת רק כקוד מקור שצריך להרכיב במחשב", q.name) : t("ב-{0} יש קוד C או Rust, והיא לא מתפרסמת בגרסה שרצה בתוך אפליקציה", q.name)) + by);
    }
    const f = pick.file;
    const needs = [];
    for (const text of await reader.requires(f)) {
      const r = parseRequirement(text);
      if (!r || !markerHolds(r.marker, q.extras)) continue;
      needs.push(r.name);
      queue.push({ ...r, by: q.name });
    }
    out[q.name] = { version: pick.version, file: f.filename, url: f.url, sha256: f.hashes.sha256, size: f.size || 0, deps: [...new Set([...(got?.deps || []), ...needs])], user: !!q.user || !!got?.user };
  }
  return out;
}

/** Without the packages nothing the user added still needs. */
export function prunePy(all, names) {
  const reach = new Set();
  const visit = (n) => {
    if (reach.has(n) || !all[n]) return;
    reach.add(n);
    (all[n].deps || []).forEach((d) => visit(pyName(d)));
  };
  names.map(pyName).forEach(visit);
  return Object.fromEntries(Object.entries(all).filter(([n]) => reach.has(n)));
}

/** The names import uses that differ from the package's own. */
export const PY_IMPORT_NAMES = { yaml: "pyyaml", PIL: "pillow", bs4: "beautifulsoup4", dateutil: "python-dateutil", sklearn: "scikit-learn", cv2: "opencv-python", dotenv: "python-dotenv", slugify: "python-slugify", markdown_it: "markdown-it-py", OpenSSL: "pyopenssl", Crypto: "pycryptodome", attr: "attrs", more_itertools: "more-itertools" };
/** Modules of Python itself that the small Python in Bayit lacks: only the whole Python is needed for them. */
export const PY_STDLIB = new Set(
  ("abc argparse array ast asyncio atexit base64 bisect calendar cmath codecs collections colorsys concurrent configparser contextlib copy copyreg csv ctypes dataclasses datetime decimal difflib dis doctest email encodings enum errno fnmatch fractions ftplib functools gc getopt getpass gettext glob graphlib gzip hashlib heapq hmac html http imaplib importlib inspect io ipaddress itertools json keyword linecache locale logging lzma mailbox marshal math mimetypes numbers opcode operator optparse os pathlib pickle pickletools pkgutil platform plistlib posixpath pprint profile pstats queue quopri random re reprlib runpy sched secrets select selectors shelve shlex shutil signal smtplib socket sqlite3 ssl stat statistics string stringprep struct subprocess symtable sys sysconfig tarfile tempfile textwrap threading time timeit token tokenize tomllib traceback types typing unicodedata unittest urllib uuid venv warnings wave weakref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo __future__").split(" "),
);
/** The package for an import that wasn't found, or null when it is Python's own. */
export const pyPackageFor = (module) => (PY_STDLIB.has(module) ? null : pyName(PY_IMPORT_NAMES[module] || module));
