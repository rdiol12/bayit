/** What apps need from outside: Python packages, languages, and an app that travels without its packages. */
const mockFiles = new Map();
jest.mock("react-native", () => ({ Platform: { OS: "android", select: (o) => o.android ?? o.default } }));
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (p) => ({ exists: mockFiles.has(p) }),
  makeDirectoryAsync: async () => {},
  readAsStringAsync: async (p) => mockFiles.get(p),
  writeAsStringAsync: async (p, v) => void mockFiles.set(p, v),
  deleteAsync: async (p) => void mockFiles.delete(p),
}));
jest.mock("../miniAppFiles.js", () => ({ MINI_APPS_DIR: "file:///docs/apps/", appsDirReady: async () => {} }));
jest.mock("../native/nativeBridge.js", () => ({ nativeVersions: () => ({}) }));

import { strToU8 } from "fflate";
import { satisfiesPy, markerHolds, parsePySpec, parseRequirement, wheelFits, resolvePy, pypiReader, prunePy, pyPackageFor, comparePy, parsePyVersion } from "../pyPackages.js";
import { sha256 } from "../hash.js";
import { createMiniApp, buildMiniAppFile, parseMiniAppFile, cleanPackageLock, appsFromFiles, planAppUpdate, setModule } from "../miniApps.js";
import { registerBlock, isKnownBlockType } from "../registry.js";
import { offerFor, pyImportsOf, neededBy, unlisted, appLang, addPython, removePython, installNeeded, extrasFor } from "../appInstall.js";
import { LANG_PACKS } from "../langPacks.js";

["scroll", "react", "text"].forEach((type) => registerBlock(type, { component: () => null, label: type, fields: [], create: () => ({ type }) }));
const hex = (bytes) => [...sha256(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

describe("versions of Python packages", () => {
  test.each([
    ["2.1.0", ">=2,<3", true], ["3.0", ">=2,<3", false], ["1.4.5", "~=1.4", true], ["2.0", "~=1.4", false], ["1.2.9", "==1.2.*", true],
    ["1.2", "!=1.2", false], ["1.0", ">=1.0rc1", true], ["1.0.dev1", ">=1.0", false], ["1.0.post1", ">1.0", true], ["5", "", true],
  ])("%s %s", (v, spec, yes) => expect(satisfiesPy(v, spec)).toBe(yes));
  test("order", () => {
    const list = ["1.0", "1.0rc1", "1.0.post1", "1.0a2", "0.9", "1.0.dev3"].sort((a, b) => comparePy(parsePyVersion(a), parsePyVersion(b)));
    expect(list).toEqual(["0.9", "1.0.dev3", "1.0a2", "1.0rc1", "1.0", "1.0.post1"]);
  });
  test("conditions", () => {
    expect(markerHolds("python_version < '3.8'")).toBe(false);
    expect(markerHolds("extra == 'x' and python_version >= '3.8'", ["x"])).toBe(true);
    expect(markerHolds("sys_platform == 'win32' or (os_name == 'nt')")).toBe(false);
    expect(markerHolds("platform_system != 'Windows'")).toBe(true);
  });
  test("what is typed, and what a package asks for", () => {
    expect(parsePySpec("pip install numpy==2.1")).toMatchObject({ name: "numpy", range: "==2.1" });
    expect(parsePySpec("rich@13.1").range).toBe("==13.1");
    expect(() => parsePySpec("../x")).toThrow();
    expect(parseRequirement("Requests[socks, x] (>=2 , <3) ; python_version > '3'")).toMatchObject({ name: "requests", extras: ["socks", "x"], range: ">=2,<3" });
  });
  test("files that run here", () => {
    expect(wheelFits("a-1-py3-none-any.whl")).toBe(2);
    expect(wheelFits("a-1-py2.py3-none-any.whl")).toBe(2);
    expect(wheelFits("a-1-py2-none-any.whl")).toBe(0);
    expect(wheelFits("a-1-cp314-cp314-pyemscripten_2026_0_wasm32.whl")).toBe(1);
    expect(wheelFits("a-1-cp314-cp314-manylinux_2_28_x86_64.whl")).toBe(0);
    expect(wheelFits("a-1-cp312-cp312-pyemscripten_2024_0_wasm32.whl")).toBe(0);
  });
});

// A small PyPI: { name: { version: { requires, tag } } }.
const wheelOf = (name, v) => strToU8(`wheel ${name} ${v}`);
function shop(list) {
  const asked = [];
  const f = async (url) => {
    asked.push(url);
    const at = url.match(/^https:\/\/pypi\.org\/simple\/([^/]+)\/$/);
    const body = (x) => ({ ok: true, status: 200, json: async () => x, text: async () => x, arrayBuffer: async () => (x instanceof Uint8Array ? x : strToU8(x)).slice().buffer });
    if (at) {
      if (!list[at[1]]) return { ok: false, status: 404 };
      return body({
        files: Object.entries(list[at[1]]).map(([v, o]) => {
          const filename = `${at[1]}-${v}-${o.tag || "py3-none-any"}${o.sdist ? ".tar.gz" : ".whl"}`;
          return { filename, url: `https://files.pythonhosted.org/packages/${filename}`, hashes: { sha256: hex(wheelOf(at[1], v)) }, "core-metadata": true, size: 10, yanked: !!o.yanked };
        }),
      });
    }
    const m = url.match(/packages\/(.+?)-(\d[^-]*)-[^/]*?\.whl(\.metadata)?$/);
    if (!m) return { ok: false, status: 404 };
    return m[3] ? body(["Name: x", ...(list[m[1]][m[2]].requires || []).map((r) => `Requires-Dist: ${r}`), "", "body"].join("\n")) : body(list[m[1]][m[2]].broken ? strToU8("other") : wheelOf(m[1], m[2]));
  };
  return Object.assign(f, { asked });
}

describe("finding Python packages", () => {
  const list = {
    app: { "1.0": {}, "2.0": { requires: ["lib>=1,<2", "win; sys_platform == 'win32'", "more; extra == 'all'"] }, "3.0b1": {} },
    lib: { "1.5": {}, "2.0": {}, "1.6": { yanked: true } },
    hard: { "1.0": { tag: "cp314-cp314-manylinux_2_28_x86_64" } },
    old: { "1.0": { sdist: true, tag: "src" } },
  };
  test("the newest that fits, with what it needs", async () => {
    const r = await resolvePy({ app: "" }, pypiReader(shop(list)));
    expect(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.version]))).toEqual({ app: "2.0", lib: "1.5" });
    expect(r.app.user).toBe(true);
    expect(r.lib.user).toBe(false);
    expect(Object.keys(prunePy(r, ["lib"]))).toEqual(["lib"]);
  });
  test("says why one can't be used", async () => {
    await expect(resolvePy({ hard: "" }, pypiReader(shop(list)))).rejects.toThrow(/C/);
    await expect(resolvePy({ old: "" }, pypiReader(shop(list)))).rejects.toThrow(/מקור/);
    await expect(resolvePy({ nope: "" }, pypiReader(shop(list)))).rejects.toThrow("nope");
    await expect(resolvePy({ app: "==9" }, pypiReader(shop(list)))).rejects.toThrow("9");
  });
  test("a compiled one comes from Pyodide's collection, with all it needs from there", async () => {
    const lock = { packages: { hard: { version: "1.0", file_name: "hard-1.0-cp314.whl", sha256: "a".repeat(64), depends: ["lib"] }, lib: { version: "1.4", file_name: "lib-1.4.whl", sha256: "b".repeat(64), depends: [] } } };
    const r = await resolvePy({ lib: "", hard: "" }, pypiReader(shop(list)), { lock });
    expect(r.hard).toMatchObject({ lock: true, url: "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/hard-1.0-cp314.whl" });
    expect(r.lib).toMatchObject({ lock: true, version: "1.4", user: true });
  });
  test("names", () => {
    expect(pyPackageFor("yaml")).toBe("pyyaml");
    expect(pyPackageFor("dataclasses")).toBe(null);
    expect(pyImportsOf([{ name: "App", lang: "python", code: "import os, numpy as np\nfrom ui import *\n  from yaml.x import y\nimport helper\n# import rich\n" }, { name: "helper", lang: "python", code: "" }])).toEqual(["numpy", "pyyaml"]);
  });
});

describe("an app and its packages", () => {
  const put = (id, files) => {
    const p = LANG_PACKS[id];
    p.files.forEach(([n]) => mockFiles.set(`file:///docs/langs/${id}-${p.version}/${n.replace(/\//g, "__")}`, n === "pyodide-lock.json" ? JSON.stringify({ info: { python: "3.14" }, packages: { x: {} } }) : files));
    mockFiles.set(`file:///docs/langs/${id}-${p.version}/.ready`, "1");
  };
  const list = { app: { "2.0": { requires: ["lib"] } }, lib: { "1.5": {} } };
  const newApp = (lang, code) => createMiniApp({ name: "A", react: code, lang, now: 5 });

  test("install, share, and install the same files on another phone", async () => {
    mockFiles.clear();
    put("python", "text");
    const app = newApp("python", "import app\ndef view(): pass");
    expect(appLang(app)).toBe("python");
    expect(unlisted(app)).toEqual([{ kind: "py", name: "app", label: "app" }]);
    const r = await addPython(app, "app", { fetchFn: shop(list) });
    expect(r.version).toBe("2.0");
    const have = { ...app, ...r.patch };
    expect(have.pyPackages).toEqual({ app: ">=2.0" });
    expect(await neededBy(have)).toEqual([]);
    const x = await extrasFor(have, "python");
    expect(x.python.wheels.map((w) => w.name).sort()).toEqual(["app", "lib"]);
    expect(x.python.lock).toEqual({ info: { python: "3.14" }, packages: {} });

    // To a friend: the names and hashes, not the files.
    const file = JSON.stringify(buildMiniAppFile(have));
    expect(file).not.toContain(Buffer.from(wheelOf("app", "2.0")).toString("base64"));
    [...mockFiles.keys()].filter((k) => /wheels/.test(k)).forEach((k) => mockFiles.delete(k));
    const got = parseMiniAppFile(file, isKnownBlockType, 9).app;
    expect(got.packageLock.py).toEqual(have.packageLock.py);
    expect((await neededBy(got)).map((n) => n.name)).toEqual(["app", "lib"]);
    const fetchFn = shop({ ...list, app: { "2.0": { requires: ["lib"] }, "3.0": {} } });
    const again = await installNeeded(got, { fetchFn });
    expect(again.failed).toEqual([]);
    expect(await neededBy({ ...got, ...again.patch })).toEqual([]);
    // Straight to those files: PyPI isn't asked what is newest now.
    expect(fetchFn.asked.every((u) => /\.whl$/.test(u))).toBe(true);
    expect(Object.keys(removePython(got, "app").packageLock.py)).toEqual([]);
  });

  test("a file that changed on the way is refused", async () => {
    mockFiles.clear();
    put("python", "text");
    await expect(addPython(newApp("python", ""), "app", { fetchFn: shop({ app: { "2.0": { broken: true } } }) })).rejects.toThrow("app");
    expect([...mockFiles.keys()].some((k) => /wheels/.test(k))).toBe(false);
  });

  test("a list from a stranger's file is checked", () => {
    const good = { version: "1.0", file: "a-1.0-py3-none-any.whl", url: "https://files.pythonhosted.org/packages/a.whl", sha256: "a".repeat(64), deps: ["b", "../c"] };
    const lock = cleanPackageLock({
      npm: { "left-pad": ["1.0.0", "sha512-" + "A".repeat(88)], "../x": ["1", "sha512-" + "A".repeat(88)], y: ["1", "md5-x"], "@a/b@2.0.0": ["2.0.0", "sha512-" + "A".repeat(88)] },
      py: { a: good, b: { ...good, url: "https://evil.example/a.whl" }, c: { ...good, sha256: "x" }, d: { ...good, file: "../../a.whl" } },
      other: 1,
    });
    expect(Object.keys(lock.npm)).toEqual(["left-pad", "@a/b@2.0.0"]);
    expect(Object.keys(lock.py)).toEqual(["a"]);
    expect(lock.py.a.deps).toEqual(["b"]);
    expect(lock.other).toBeUndefined();
    expect(cleanPackageLock("x")).toBe(null);
  });

  test("what an error offers", () => {
    expect(offerFor("python:yaml")).toMatchObject({ kind: "py", name: "pyyaml" });
    expect(offerFor("python:dataclasses")).toMatchObject({ kind: "lang", name: "python" });
    expect(offerFor("ruby:")).toMatchObject({ kind: "lang", name: "ruby" });
    expect(offerFor("firebase/app")).toMatchObject({ kind: "npm", name: "firebase", spec: "firebase/app" });
    expect(offerFor("lua:x")).toBe(null);
    expect(offerFor("")).toBe(null);
  });

  test("Ruby is needed only by Ruby apps", async () => {
    mockFiles.clear();
    expect((await neededBy(newApp("ruby", "def view\nend"))).map((n) => n.id)).toEqual(["ruby"]);
    expect(await neededBy(newApp("jsx", "x"))).toEqual([]);
    expect(await neededBy(newApp("python", "x"))).toEqual([]);
    put("ruby", "text");
    expect(await neededBy(newApp("ruby", "x"))).toEqual([]);
    expect(Object.keys((await extrasFor(newApp("ruby", "x"), "ruby")).ruby.files)).toContain("opal.js");
  });

  test("files become apps in their language, and update them", () => {
    const files = [{ name: "game/main.py", text: "from ui import *\ndef view():\n    return Text('a')" }, { name: "game/help.py", text: "a = 1" }];
    const { apps } = appsFromFiles(files, { isKnownType: isKnownBlockType });
    expect(apps).toHaveLength(1);
    expect(appLang(apps[0])).toBe("python");
    expect(apps[0].modules.map((m) => m.name)).toEqual(["help"]);
    const plan = planAppUpdate(apps[0], [{ name: "main.py", text: "def view(): return 1" }], { isKnownType: isKnownBlockType });
    expect(plan.app.layout.pages.home.root.children[0].props).toMatchObject({ code: "def view(): return 1", lang: "python" });
    expect(appsFromFiles([{ name: "lib.py", text: "a = 1" }], { isKnownType: isKnownBlockType }).apps).toHaveLength(0);
    expect(appLang(appsFromFiles([{ name: "clock.lua", text: "local ui = require('ui')\nfunction view() end" }], { isKnownType: isKnownBlockType }).apps[0])).toBe("lua");
    // A React app is as it was, with a Python file as its module.
    const both = appsFromFiles([{ name: "App.jsx", text: "x" }, ...files], { isKnownType: isKnownBlockType }).apps[0];
    expect(appLang(both)).toBe("jsx");
    expect(setModule(both, { name: "r", lang: "ruby", code: "" }).modules.pop().lang).toBe("ruby");
  });
});
