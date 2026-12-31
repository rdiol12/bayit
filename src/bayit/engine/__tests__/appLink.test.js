import { createMiniApp, buildMiniAppFile, setModule, MiniAppFileError } from "../miniApps.js";
import { deflateSync, strToU8 } from "fflate";
import {
  packApp,
  openPacked,
  openAppText,
  cleanInstalled,
  insideLink,
  nearLink,
  isAddLink,
  readAddLink,
  howToShow,
  isLocalAddress,
  toUrl64,
  fromUrl64,
  EASY_CODE_CHARS,
} from "../appLink.js";
import { encodeAppQr, isAppQr, qrMatrix, QR_MAX_CHARS } from "../qr.js";

const known = () => true;
const code = (n) => Array.from({ length: n }, (_, i) => `export const v${i} = ${(i * 7919) % 104729};`).join("\n");
const small = () => createMiniApp({ name: "Notes", emoji: "📝", now: 1, react: "export default () => null;" });
const big = () =>
  ["List", "Row", "server", "words"].reduce((a, name, i) => setModule(a, { name, lang: "jsx", code: `// ${name}\n${code(1500 + i)}` }), {
    ...small(),
    name: "גדולה",
    packages: { "date-fns": "^4" },
    nativePackages: { "expo-sensors": "latest" },
    patches: [{ name: "a.patch", text: "--- a\n+++ b\n" }],
    permissions: { internet: true, native: true },
  });
const installed = { "date-fns": { version: "4.1.0", main: "index.js", files: { "index.js": "module.exports = 1;", "package.json": "{}" }, deps: [], user: true } };
const secret = toUrl64(Uint8Array.from({ length: 32 }, (_, i) => (i * 73) % 256));

describe("an app in one code", () => {
  test("a small app is inside the code", () => {
    const packed = packApp(small());
    const how = howToShow(packed, true);
    expect(how.kind).toBe("inside");
    expect(how.link.length).toBeLessThan(EASY_CODE_CHARS + 1);
    expect(qrMatrix(how.link).length).toBeLessThan(125);
    const { app, installed: none } = openPacked(readAddLink(how.link).packed, known);
    expect(app.name).toBe("Notes");
    expect(app.layout.pages.home.root.children[0].props.code).toBe("export default () => null;");
    expect(none).toEqual({});
  });

  test("a big app comes whole: every module, its packages and fixes, and no permissions", () => {
    const packed = packApp(big(), installed);
    expect(howToShow(packed, true)).toEqual({ kind: "near" });
    const got = openPacked(packed, known, 99);
    expect(got.app.modules).toEqual(big().modules);
    expect(got.app.packages).toEqual({ "date-fns": "^4" });
    expect(got.app.nativePackages).toEqual({ "expo-sensors": "latest" });
    expect(got.app.patches).toHaveLength(1);
    expect(got.installed).toEqual(installed);
    expect(got.app.permissions).toBe(undefined);
    expect(got.app.id === big().id).toBe(false);
  });

  test("only the design and the code are sent", () => {
    const app = { ...small(), permissions: { internet: true }, homeIconAdded: true, notifyPicture: "photo" };
    const text = JSON.stringify(buildMiniAppFile(app));
    expect(text.includes("permissions")).toBe(false);
    expect(text.includes("homeIconAdded")).toBe(false);
    expect(JSON.stringify(openAppText(JSON.stringify({ ...buildMiniAppFile(app), miniApp: { ...buildMiniAppFile(app).miniApp, permissions: { native: true } } }), known)).includes("native\":true")).toBe(false);
  });

  test("without a way to send, a middling app still fits in a denser code, and a bigger one in several", () => {
    const middling = setModule(small(), { name: "m", lang: "js", code: code(240) });
    const packed = packApp(middling);
    expect(insideLink(packed).length).toBeGreaterThan(EASY_CODE_CHARS);
    expect(howToShow(packed, true).kind).toBe("near");
    const how = howToShow(packed, false);
    expect(how.kind).toBe("inside");
    expect(how.link.length).toBeLessThan(QR_MAX_CHARS + 1);
    expect(howToShow(packApp(big()), false)).toEqual({ kind: "parts" });
    expect(encodeAppQr(buildMiniAppFile(big())).length).toBeGreaterThan(5);
  });

  test("a file that opens to far more than an app stops at the limit", () => {
    const bomb = deflateSync(new Uint8Array(60 * 1024 * 1024), { level: 9 });
    expect(bomb.length).toBeLessThan(100 * 1024);
    expect(() => openPacked(bomb, known)).toThrow(MiniAppFileError);
  });

  test("broken and foreign content is refused", () => {
    expect(() => openPacked(new Uint8Array(0), known)).toThrow(MiniAppFileError);
    expect(() => openPacked(new Uint8Array([1, 2, 3]), known)).toThrow(MiniAppFileError);
    expect(() => openPacked(deflateSync(strToU8('{"app":"Other"}')), known)).toThrow(MiniAppFileError);
    const cut = packApp(big());
    expect(() => openPacked(cut.subarray(0, cut.length - 20), known)).toThrow(MiniAppFileError);
  });

  test("packages keep only what packages.js makes", () => {
    const got = cleanInstalled({
      ok: { version: 3, main: 5, files: { "a.js": "1", bad: 7 }, deps: ["x", 4], user: "yes", more: 1 },
      react: installed["date-fns"],
      "../up": installed["date-fns"],
      none: null,
    });
    expect(got).toEqual({ ok: { version: "3", main: null, files: { "a.js": "1" }, deps: ["x"], user: false } });
    expect(() => cleanInstalled({ a: { files: { "a.js": "x".repeat(11 * 1024 * 1024) } } })).toThrow(MiniAppFileError);
  });
});

describe("the link in the code", () => {
  const near = { hosts: ["192.168.1.7", "172.20.10.1"], port: 52344, service: "abcd234567", key: secret, hash: secret };

  test("comes back the same, in a light code that old versions leave alone", () => {
    const link = nearLink(near);
    expect(isAddLink(link)).toBe(true);
    expect(isAppQr(link)).toBe(false);
    expect(link.length).toBeLessThan(220);
    expect(qrMatrix(link).length).toBeLessThan(60);
    expect(readAddLink(link)).toEqual({ near });
  });

  test("an iPhone without a network has only a name; no way in gives no link", () => {
    const link = nearLink({ ...near, hosts: [] });
    expect(readAddLink(link).near).toMatchObject({ hosts: [], port: 0, service: "abcd234567" });
    expect(nearLink({ ...near, hosts: ["8.8.8.8"], service: "" })).toBeNull();
  });

  test("a code never sends the phone out to the internet", () => {
    for (const h of ["8.8.8.8", "127.0.0.1", "172.32.0.1", "192.168.1.300", "example.com", "0.0.0.0", "1921.68.1.1"]) {
      expect(isLocalAddress(h)).toBe(false);
      expect(readAddLink(nearLink(near).replace("192.168.1.7", h))).toEqual({ bad: true });
    }
    for (const h of ["10.0.0.4", "172.16.0.1", "192.168.43.1", "169.254.2.3", "100.64.1.1"]) expect(isLocalAddress(h)).toBe(true);
  });

  test("other links, later versions and cut codes", () => {
    expect(readAddLink("salarypro://app?id=x")).toBeNull();
    expect(readAddLink("https://example.com")).toBeNull();
    expect(readAddLink(undefined)).toBeNull();
    expect(readAddLink("salarypro://add?v=2&z=1")).toEqual({ newer: true });
    expect(readAddLink("salarypro://add?")).toEqual({ bad: true });
    expect(readAddLink(nearLink(near).slice(0, -5))).toEqual({ bad: true });
    expect(readAddLink(nearLink(near).replace(":52344", ":80"))).toEqual({ bad: true });
    expect(readAddLink("salarypro://add?v=1&d=%00")).toEqual({ bad: true });
  });

  test("base64 for links keeps every length", () => {
    for (const n of [0, 1, 2, 3, 31, 32, 33]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => 255 - i);
      expect(Array.from(fromUrl64(toUrl64(bytes)))).toEqual(Array.from(bytes));
    }
  });
});
