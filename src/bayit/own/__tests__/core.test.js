/**
 * בית's own code, changed from inside בית: what is compiled, what a file may
 * change, and what a shared file holds.
 */
const fs = require("fs");
const path = require("path");
const core = require("../core.js");
const build = require("../../../../scripts/own-code.js");

const ROOT = path.join(__dirname, "../../../..");
const runtimes = build.splitBulky(core.cleanText(fs.readFileSync(path.join(ROOT, "src/bayit/engine/scripts/langs/runtimes.generated.js"), "utf8")), "LANG_RUNTIMES");
const scope = {};
new Function("self", runtimes.value.ts)(scope);
const transform = scope.__sucrase.transform;

const base = {
  "App.js": 'import Bayit from "./src/bayit/Bayit.js";\nexport default Bayit;\n',
  "src/bayit/Bayit.js": 'import { View } from "react-native";\nimport { t } from "../shared/i18n";\nexport default () => <View>{t("a")}</View>;\n',
  "src/shared/i18n/index.js": "export const t = (x) => x;\n",
  "src/bayit/unused.js": "export const left = 1;\n",
};
const table = { files: { "App.js": 0, "src/bayit/Bayit.js": 1, "src/shared/i18n/index.js": 2 }, packages: { "react-native": 7, "react/jsx-runtime": 8 } };
const buildWith = (edits, extra) => core.buildModules({ edits, base, table, transform, ...extra });

describe("what a file asks for", () => {
  test("only real calls count: not text, comments, patterns or other functions", () => {
    const code = [
      'var a = require("./a"); // require("./comment")',
      "/* require('./block') */ var s = 'require(\"./text\")';",
      'var p = /require\\("x"\\)/; var q = a / b; var r = c / require("./b");',
      'var tpl = `require("./tpl") ${ require("./inside") } ${ { a: `${require("./deep")}` }.a } require("./after")`;',
      'obj.require("./method"); my_require("./other"); return /[/"]/.test(x) ? require("./c") : 1;',
    ].join("\n");
    expect(core.requiresIn(code)).toEqual(["./a", "./b", "./inside", "./deep", "./c"]);
  });

  test("a name means the file the bundler would find", () => {
    const has = (p) => p in base;
    expect(core.resolveFile("src/bayit/Bayit.js", "../shared/i18n", has)).toBe("src/shared/i18n/index.js");
    expect(core.resolveFile("App.js", "./src/bayit/Bayit", has)).toBe("src/bayit/Bayit.js");
    expect(core.resolveFile("App.js", "../../etc/passwd", has)).toBe(null);
  });
});

describe("compiling changes", () => {
  test("a changed file takes the number of the built-in one; a new file gets its own", () => {
    const { modules, problems } = buildWith({
      "src/bayit/Bayit.js": base["src/bayit/Bayit.js"].replace('t("a")', "<New />").replace("import { t }", 'import New from "./New.js";\nimport { t }'),
      "src/bayit/New.js": 'import { left } from "./unused.js";\nexport default () => left;\n',
    });
    expect(problems).toEqual([]);
    expect(modules.map((m) => m.path)).toEqual(["src/bayit/Bayit.js", "src/bayit/New.js", "src/bayit/unused.js"]);
    expect(modules[0].id).toBe(1);
    expect(modules[0].needs["react-native"]).toBe(7);
    expect(modules[0].needs["./New.js"]).toBe(modules[1].id);
    // A file of the project that the bundle left out comes along.
    expect(modules[1].needs["./unused.js"]).toBe(modules[2].id);
    expect(new Set(modules.map((m) => m.id)).size).toBe(3);
  });

  test("says what can't run on this build, and where", () => {
    const kinds = (edits) => buildWith(edits).problems.map((p) => [p.kind, p.detail, p.line]);
    expect(kinds({ "src/a.js": 'import x from "left-pad";\nx();' })).toEqual([["package", "left-pad", null]]);
    expect(kinds({ "src/a.js": 'import x from "./nowhere.js";\nx();' })).toEqual([["file", "./nowhere.js", null]]);
    expect(kinds({ "src/a.js": 'import { useAnimatedStyle } from "react-native";\nuseAnimatedStyle(() => ({}));' })).toEqual([["worklet", "useAnimatedStyle", null]]);
    const [syntax] = buildWith({ "src/a.js": "const a = 1;\nconst b = ;\n" }).problems;
    expect([syntax.kind, syntax.line]).toEqual(["syntax", 2]);
  });

  test("a name in a text or a comment is not a worklet", () => {
    expect(buildWith({ "src/a.js": '// useAnimatedStyle\nexport const s = "useAnimatedStyle";\n' }).problems).toEqual([]);
  });
});

describe("loading a file", () => {
  const theirs = { ...base, "src/shared/i18n/index.js": "export const t = (x) => x + 1;\n", "src/bayit/New.js": "export default 1;\n" };

  test("a whole version: only what differs is kept, and my other changes go", () => {
    const plan = core.planOwnUpdate({ files: theirs, base, edits: { "App.js": "// mine" } });
    expect(plan.whole).toBe(true);
    expect(plan.changed).toEqual(["src/shared/i18n/index.js"]);
    expect(plan.added).toEqual(["src/bayit/New.js"]);
    expect(plan.dropped).toEqual(["App.js"]);
    expect(Object.keys(plan.edits).sort()).toEqual(["src/bayit/New.js", "src/shared/i18n/index.js"]);
  });

  test("a few files go on top of my changes; Windows line ends are not a change", () => {
    const plan = core.planOwnUpdate({ files: { "src/shared/i18n/index.js": base["src/shared/i18n/index.js"].replace(/\n/g, "\r\n"), "src/bayit/Bayit.js": "// new" }, base, edits: { "App.js": "// mine" } });
    expect(plan.whole).toBe(false);
    expect(Object.keys(plan.edits).sort()).toEqual(["App.js", "src/bayit/Bayit.js"]);
    expect(plan.dropped).toEqual([]);
  });

  test("files that a build makes, tests and other things are never taken", () => {
    const files = { "src/bayit/own/table.generated.js": "x", "src/bayit/engine/native/nativePackages.generated.js": "x", "src/bayit/__tests__/a.test.js": "x", "docs/a.js": "x", "modules/a/ios/A.swift": "x" };
    expect(core.planOwnUpdate({ files, base })).toEqual({ problem: "none" });
  });

  test("says when it was written for a build with other phone parts", () => {
    const app = (n, extra) => JSON.stringify({ expo: { ios: { buildNumber: n }, android: { versionCode: Number(n) }, ...extra } });
    const native = core.nativePrint({ "app.json": app("1"), "modules/a/ios/A.swift": "let a = 1\n", "package.json": '{"scripts":{"a":"b"},"dependencies":{"x":"1"}}' });
    const same = { ...theirs, "app.json": app("77"), "modules/a/ios/A.swift": "let a = 1\r\n", "package.json": '{"dependencies":{"x":"1"}}' };
    expect(core.planOwnUpdate({ files: same, base, native }).native).toEqual([]);
    expect(core.planOwnUpdate({ files: { ...same, "modules/a/ios/A.swift": "let a = 2\n" }, base, native }).native).toEqual(["modules/a/ios/A.swift"]);
  });

  test("older files that prepare code to run stay out, newer and edited ones don't", () => {
    const [CORE, STORE, LOOPS] = ["core", "store", "loops"].map((n) => `src/bayit/own/${n}.js`);
    const now = { ...base, [CORE]: "// @own-code 2\ncore", [STORE]: "// @own-code 2\nstore", [LOOPS]: "// @own-code 2\nloops" };
    const old = core.planOwnUpdate({ files: { ...theirs, [CORE]: "core", [STORE]: "store" }, base: now });
    expect(old.kept).toEqual([CORE, STORE]);
    expect(Object.keys(old.edits).sort()).toEqual(["src/bayit/New.js", "src/shared/i18n/index.js"]);
    // On top of a change of my own to them, an older one is left out too.
    const mine = { [CORE]: "// @own-code 2\nmine" };
    expect(core.planOwnUpdate({ files: { [CORE]: "core", "App.js": "// new" }, base: now, edits: mine }).edits).toEqual({ ...mine, "App.js": "// new" });
    const same = core.planOwnUpdate({ files: { [CORE]: "// @own-code 2\ntheirs", [STORE]: "// @own-code 3\nstore" }, base: now });
    expect(same.kept).toEqual([]);
    expect(same.changed).toEqual([CORE, STORE]);
    // The real ones say how new they are.
    for (const p of [CORE, STORE, LOOPS]) expect(fs.readFileSync(path.join(ROOT, p), "utf8")).toMatch(/^ \* @own-code \d+ /m);
  });

  test("finds the project inside the folder it was zipped in", () => {
    expect(core.projectRoot(["bayit-main/", "bayit-main/App.js", "bayit-main/src/bayit/Bayit.js"])).toBe("bayit-main/");
    expect(core.projectRoot(["src/shared/theme.js"])).toBe("");
    expect(core.projectRoot(["tips/App.jsx"])).toBe(null);
    expect(core.isBayitCode(["x/App.js", "x/src/bayit/Bayit.js"])).toBe(true);
    expect(core.isBayitCode(["my-app/App.js", "my-app/src/bayit-like.js"])).toBe(false);
  });
});

describe("sharing", () => {
  test("holds the code and the changes, and nothing else", () => {
    const files = core.shareFiles({ base, edits: { "App.js": "// mine", "secrets.json": "{}", "docs/x.js": "x" }, bulky: { "src/big.js": "big" }, native: { "app.json": "abc" }, now: new Date("2026-01-02T03:04:05Z") });
    expect(Object.keys(files).sort()).toEqual(["App.js", "bayit.json", "src/bayit/Bayit.js", "src/bayit/unused.js", "src/big.js", "src/shared/i18n/index.js"]);
    expect(files["App.js"]).toBe("// mine");
    expect(JSON.parse(files["bayit.json"])).toEqual({ kind: "bayit-code", v: 1, sharedAt: "2026-01-02", native: { "app.json": "abc" } });
  });

  test("loading what was shared gives the same code", () => {
    const edits = { "src/bayit/New.js": "export default 1;\n" };
    const plan = core.planOwnUpdate({ files: core.shareFiles({ base, edits, native: { "app.json": "abc" } }), base, native: { "app.json": "abc" } });
    expect(plan.edits).toEqual(edits);
    expect(plan.native).toEqual([]);
  });
});

test("after a new build, changes to files it did not touch still fit", () => {
  const was = { "App.js": core.hashOf(base["App.js"]), "src/bayit/Bayit.js": core.hashOf("older"), "src/n.js": null, "src/bayit/unused.js": core.hashOf("older") };
  const edits = { "App.js": "// a", "src/bayit/Bayit.js": "// b", "src/n.js": "// n", "src/bayit/unused.js": base["src/bayit/unused.js"] };
  expect(core.carryOver({ edits, was, base })).toEqual({ fits: { "App.js": "// a", "src/n.js": "// n" }, clash: ["src/bayit/Bayit.js"] });
});

describe("this project", () => {
  const c = build.collect();

  test("every file can be changed on the phone, except the worklets", () => {
    expect(c.problems.map((p) => p.path)).toEqual(["src/shared/worklets.js"]);
    expect(c.files).toContain("src/bayit/Bayit.js");
    expect(c.packages).toContain("react-native");
  });

  test("the big file is put together again exactly", () => {
    expect(build.joinBulky(runtimes.head, "LANG_RUNTIMES", runtimes.value)).toBe(core.cleanText(fs.readFileSync(path.join(ROOT, "src/bayit/engine/scripts/langs/runtimes.generated.js"), "utf8")));
  });

  test("a package with one file to import and another to require is asked for the way בית asks", () => {
    const two = { node: { import: "./n.mjs", require: "./n.js" }, import: { types: "./a.d.ts", default: "./a.mjs" }, require: "./a.js" };
    expect(build.pickExport(two, ["react-native", "import"])).toBe("./a.mjs");
    expect(build.pickExport(two, ["react-native", "require"])).toBe("./a.js");
    expect(build.imports('import a from "./a";\nimport {\n  zipSync,\n} from "fflate";', "fflate")).toBe(true);
    expect(build.imports('const { zipSync } = require("fflate");\nconst s = `from "fflate"`;', "fflate")).toBe(false);
  });

  test("what a build carries is sources only", () => {
    expect(Object.keys(c.base).every((p) => core.isSource(p))).toBe(true);
    expect(Object.keys(c.base).some((p) => /__tests__|own\/.*\.generated/.test(p))).toBe(false);
    // The closed part has a number and a fingerprint, and no text.
    expect(Object.keys(c.closed)).toEqual(["src/bayit/store/api.js"]);
    expect(c.files).toContain("src/bayit/store/api.js");
    expect(c.base["src/bayit/store/api.js"]).toBe(undefined);
  });
});
