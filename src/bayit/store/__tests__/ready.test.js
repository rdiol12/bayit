/**
 * All an app needs goes up with it: exact packages, its own pictures and
 * sounds, a whole project from a .zip.
 */
import { zipSync, strToU8 } from "fflate";

const mockFiles = {};
jest.mock("react-native", () => ({ Platform: { OS: "ios" }, Appearance: { setColorScheme() {}, getColorScheme: () => "light" }, StyleSheet: { flatten: (s) => s } }), { virtual: true });
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  getInfoAsync: async (p) => (p in mockFiles ? { exists: true, size: mockFiles[p].size ?? 3 } : { exists: false }),
  readAsStringAsync: async (p) => mockFiles[p].b64,
  deleteAsync: jest.fn(async () => {}),
  makeDirectoryAsync: async () => {},
  writeAsStringAsync: async () => {},
  moveAsync: async () => {},
  readDirectoryAsync: async () => [],
}));
jest.mock("expo-sharing", () => ({}));
jest.mock("expo-document-picker", () => ({}));

const FS = require("expo-file-system/legacy");
const { dropDownloads, ownFileOf, withExactPackages, withOwnFiles } = require("../ready.js");
const { envOf, packApp, secretsIn } = require("../pack.js");
const { importPicked, leftOut } = require("../../engine/importPicked.js");
const { textFilesInZip } = require("../../engine/miniAppFiles.js");
const { notExact } = require("../../engine/appInstall.js");
const { createMiniApp } = require("../../engine/miniApps.js");
const { registerBlock } = require("../../engine/registry.js");
["react", "scroll"].forEach((k) => registerBlock(k, { component: () => null }));

const app = (code = "export default () => null", extra = {}) => ({ ...createMiniApp({ name: "Water", now: 1000, react: code }), ...extra });
const sha = (c) => `sha512-${c.repeat(86)}==`;

describe("pictures and sounds in the app's folder on this phone", () => {
  test("go inside the app, and no other file does", async () => {
    const a = app();
    // The folder of an installed app moves with every update of iOS: only its end counts.
    const at = `file:///var/mobile/Containers/Data/Application/OLD/Documents/apps/${a.id}/images/k1.jpg`;
    a.layout.pages.home.root.children.push({ id: "i", type: "image", props: { src: at } }, { id: "j", type: "image", props: { src: "file:///var/mobile/DCIM/private.jpg" } }, { id: "k", type: "image", props: { src: `file:///x/apps/other/images/k1.jpg` } });
    Object.assign(mockFiles, { [`file:///docs/apps/${a.id}/images/k1.jpg`]: { b64: "AQID" }, [`file:///docs/apps/${a.id}/splash.png`]: { b64: "BBBB" } });
    const { file, pictures } = packApp(await withOwnFiles(a));
    const kids = file.miniApp.layout.pages.home.root.children.slice(1).map((c) => c.props.src);
    expect(kids).toEqual(["data:image/jpeg;base64,AQID", "", ""]);
    expect(pictures).toBe(2);
    expect(file.miniApp.splash).toEqual({ image: "data:image/png;base64,BBBB" });
    expect(a.layout.pages.home.root.children[1].props.src).toBe(at); // the app itself stays as it was
  });
  test("only names in its own folder, and not files that are too big", async () => {
    for (const bad of ["file:///x/apps/m1/../m2/images/a.jpg", "file:///x/apps/m1/data.db", "file:///x/apps/m1/images/../../x.png", "https://x/apps/m1/images/a.jpg", "file:///x/apps/m2/images/a.jpg", ""]) expect(ownFileOf("m1", bad)).toBe(null);
    expect(ownFileOf("m1", "file:///x/apps/m1/images/a.mp3")).toBe("images/a.mp3");
    const a = app();
    mockFiles[`file:///docs/apps/${a.id}/splash.png`] = { b64: "BBBB", size: 3e6 };
    expect((await withOwnFiles(a)).splash).toBeUndefined();
  });
});

describe("packages in exact versions", () => {
  test("nothing is downloaded when the list is whole", async () => {
    const whole = app('import { format } from "date-fns"', { packages: { "date-fns": "^4" }, packageLock: { npm: { "date-fns": ["4.1.0", sha("A")] } } });
    expect(notExact(whole)).toEqual([]);
    const install = jest.fn();
    expect(await withExactPackages(whole, install)).toEqual({ app: whole, failed: [], native: [] });
    expect(install).not.toHaveBeenCalled();
  });
  test("what is missing is found before it goes up, and said when it isn't there", async () => {
    const a = app('import { format } from "date-fns"; import x from "left-over"', { packages: { "date-fns": "^4" } });
    expect(notExact(a)).toEqual(["date-fns", "left-over"]);
    const packageLock = { npm: { "date-fns": ["4.1.0", sha("A")] } };
    const r = await withExactPackages(a, async () => ({ patch: { packageLock }, failed: ["left-over: no such package"] }));
    expect(packApp(r.app).file.miniApp.packageLock).toEqual(packageLock);
    expect(r.failed).toEqual(["left-over: no such package"]);
  });
  test("what was downloaded for an app that isn't kept goes", async () => {
    await dropDownloads(app());
    expect(FS.deleteAsync).toHaveBeenCalledWith(expect.stringMatching(/^file:\/\/\/docs\/apps\/m[0-9a-z]+$/), { idempotent: true });
  });
});

describe("a .zip straight to the store", () => {
  const project = (more = {}) =>
    zipSync({
      "trip/package.json": strToU8(JSON.stringify({ name: "trip", main: "App.js", dependencies: { "date-fns": "^4" } })),
      "trip/App.js": strToU8('import { f } from "./src/f"; import { format } from "date-fns"; export default () => null'),
      "trip/src/f.ts": strToU8("export const f = 1"),
      "trip/assets/a.png": new Uint8Array([1, 2, 3]),
      "trip/assets/b.mp3": new Uint8Array([4]),
      "trip/modules/battery/expo-module.config.json": strToU8("{}"),
      "trip/modules/battery/ios/Battery.swift": strToU8('import ExpoModulesCore\npublic class B: Module { public func definition() -> ModuleDefinition { Name("B") Function("a") { 1 } Function("b") { 2 } Function("c") { 3 } } }'),
      "trip/.env": strToU8("EXPO_PUBLIC_URL=https://x.example\nSECRET_KEY=hidden-value"),
      ...more,
    });
  const load = (bytes) => {
    const left = [];
    return [{ name: "trip.zip", zip: true, files: textFilesInZip(bytes, left), left }];
  };
  test("code, pictures, sounds, its own Swift and the packages it names", () => {
    const picked = load(project());
    const [a] = importPicked(picked).apps;
    const { miniApp } = packApp(a).file;
    expect(miniApp.modules.map((m) => m.name).sort()).toEqual(["expo-module_config", "f", "pictures"]);
    expect(miniApp.modules.find((m) => m.name === "pictures").code).toMatch(/assets\/a\.png": "data:image\/png;base64,AQID"[^]*assets\/b\.mp3/);
    expect(Object.keys(miniApp.paths.native)).toEqual(["modules/battery"]);
    expect(miniApp.packages).toEqual({ "date-fns": "^4" });
    expect(leftOut(picked)).toBe(null);
    // The .env: its public values only when the maker says so, the others never.
    expect(envOf(a)).toEqual(["EXPO_PUBLIC_URL"]);
    expect(JSON.stringify(miniApp)).not.toMatch(/x\.example|hidden-value/);
    expect(packApp(a, { env: true }).file.miniApp.paths.env).toEqual({ EXPO_PUBLIC_URL: "https://x.example" });
    expect(JSON.stringify(packApp(a, { env: true }))).not.toContain("hidden-value");
  });
  test("what can't come along is named, and a project's tools aren't", () => {
    const picked = load(project({ "trip/assets/film.mp4": new Uint8Array(9), "trip/assets/huge.png": new Uint8Array(2 * 1024 * 1024 + 1), "trip/node_modules/x/y.mp4": new Uint8Array(1), "trip/android/app.mp4": new Uint8Array(1), "trip/.git/x.bin": new Uint8Array(1) }));
    expect(leftOut(picked)).toMatch(/film\.mp4, huge\.png$/);
  });
  test("hostile ones: too much inside, paths that climb, sizes that lie", () => {
    const many = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`a/${i}.js`, new Uint8Array(2 * 1024 * 1024 - 1)]));
    expect(() => load(zipSync(many))).toThrow(/24/);
    const [a] = importPicked(load(zipSync({ "App.jsx": strToU8("export default () => null"), "../../etc/x.js": strToU8("1"), "__proto__.js": strToU8("1") }))).apps;
    expect(JSON.stringify(packApp(a).file)).not.toContain("..");
    expect({}.code).toBeUndefined();
    // Says 1 byte, holds a megabyte: nothing opens to more than it said.
    const bytes = zipSync({ "App.jsx": new Uint8Array(1e6).fill(97) });
    const v = new DataView(bytes.buffer, bytes.byteOffset);
    const end = bytes.length - 22;
    v.setUint32(v.getUint32(end + 16, true) + 24, 1, true);
    let got = null;
    try {
      got = textFilesInZip(bytes);
    } catch {}
    expect(got === null || got.every((f) => f.text.length <= 1)).toBe(true);
    expect(() => textFilesInZip(new Uint8Array([80, 75, 3, 4, 0, 0]))).toThrow();
  });
  test("a big picture isn't read as a secret", () => {
    const a = app("const password = 'hunter22'", { modules: [{ name: "pictures", lang: "js", code: `module.exports = {\n "a.png": "data:image/png;base64,password='${"sk".repeat(20)}'"\n};` }] });
    expect(secretsIn(a)).toEqual([{ file: expect.any(String), line: 1 }]);
  });
});
