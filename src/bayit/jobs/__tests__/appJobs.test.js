/**
 * Adding and updating apps on a pretend phone: a store, npm, a network that
 * can be cut in the middle of a file, files, and a phone with no room.
 */
const mockDisk = new Map(); // uri -> text (base64 for downloaded files)
const mockNet = { files: {}, answers: {}, cut: null, hold: null, asked: [], stopped: 0 };
const mockSaved = {};
const mockVault = {};
let mockFree = 1e12;
const mockStates = [];
jest.mock("react-native", () => ({
  Platform: { OS: "ios", select: (o) => o.ios ?? o.default },
  Appearance: { setColorScheme() {}, getColorScheme: () => "light" },
  AppState: { currentState: "active", addEventListener: (_, fn) => (mockStates.push(fn), { remove() {} }) },
  StyleSheet: { create: (s) => s, flatten: (s) => s, hairlineWidth: 1 },
  NativeModules: {},
}));
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: async (k) => mockSaved[k] ?? null, setItem: async (k, v) => void (mockSaved[k] = v) }));
jest.mock("expo-secure-store", () => ({ getItemAsync: async (k) => mockVault[k] ?? null, setItemAsync: async (k, v) => void (mockVault[k] = v), deleteItemAsync: async (k) => void delete mockVault[k] }));
const mockNear = { listeners: [], get: null, stopped: 0 };
jest.mock("../../engine/nearby.js", () => ({
  canSendNearby: () => true,
  getNearby: (near) => mockNear.get(near),
  stopGetting: () => void mockNear.stopped++,
  onNearby: (fn) => (mockNear.listeners.push(fn), () => (mockNear.listeners = mockNear.listeners.filter((x) => x !== fn))),
}));
jest.mock("expo-sharing", () => ({}));
jest.mock("expo-document-picker", () => ({}));
jest.mock("../../engine/native/nativeBridge.js", () => ({ nativeVersions: () => ({}) }));
jest.mock("../../engine/native/runtime.js", () => ({ canRunObjc: () => false }));
jest.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  cacheDirectory: "file:///cache/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  getInfoAsync: async (p) => ({ exists: mockDisk.has(p) || [...mockDisk.keys()].some((k) => k.startsWith(p.endsWith("/") ? p : `${p}/`)) }),
  readDirectoryAsync: async (p) => [...new Set([...mockDisk.keys()].filter((k) => k.startsWith(p)).map((k) => k.slice(p.length).split("/")[0]))],
  makeDirectoryAsync: async () => {},
  readAsStringAsync: async (p) => mockDisk.get(p),
  writeAsStringAsync: async (p, v) => {
    if (mockFree < v.length) throw new Error("no space left");
    mockDisk.set(p, v);
  },
  deleteAsync: async (p) => [...mockDisk.keys()].filter((k) => k === p || k.startsWith(p.endsWith("/") ? p : `${p}/`)).forEach((k) => mockDisk.delete(k)),
  moveAsync: async ({ from, to }) => (mockDisk.set(to, mockDisk.get(from)), mockDisk.delete(from)),
  getFreeDiskStorageAsync: async () => mockFree,
  createDownloadResumable: (url, to, _options, onProgress) => {
    let stop = null;
    return {
      cancelAsync: async () => (mockNet.stopped++, stop?.()),
      downloadAsync: async () => {
        mockNet.asked.push(url);
        const body = mockNet.files[url];
        if (!body) return { status: 404 };
        const size = Math.floor((body.length * 3) / 4);
        for (let i = 1; i <= 4; i++) {
          onProgress({ totalBytesWritten: Math.floor((size * i) / 4), totalBytesExpectedToWrite: size });
          await new Promise((r) => setTimeout(r, 1));
          if (i === 2 && mockNet.cut?.(url)) throw new Error("The network connection was lost.");
          if (i === 2 && mockNet.hold?.(url)) await new Promise((r) => (stop = r));
          if (stop) return null;
        }
        mockDisk.set(to, body);
        return { status: 200, uri: to };
      },
    };
  },
}));

// The store itself (store/api.js comes ready-made): files by app and version.
jest.mock("../../store/api.js", () => ({
  loadSession: async () => ({ name: "me", token: "t" }),
  saveSession: async () => {},
  appWasAdded: async () => ({ ok: true }),
  appFile: async (id, version) => {
    const r = await global.fetch(`https://store.example/${id}/${version}`);
    if (!r.ok) throw Object.assign(new Error("no app"), { code: "no_app" });
    return (await r.json()).file;
  },
}));

import { createHash } from "crypto";
import { gzipSync, strToU8 } from "fflate";
import { createMiniApp, setModule } from "../../engine/miniApps.js";
import { registerBlock } from "../../engine/registry.js";
import { loadAppPackages } from "../../engine/appPackages.js";
import { packApp } from "../../store/pack.js";
import { jobs, setJobHost, startJobs } from "../jobs.js";
import { packApp as packForCode } from "../../engine/appLink.js";
import { receiveApp, QR_KEY } from "../../engine/editor/receiveApp.js";
import { addFromStore, appKey, installPackages, rememberStoreFile, storeKey, updateFromStore } from "../appJobs.js";

["scroll", "react", "text"].forEach((type) => registerBlock(type, { component: () => null, label: type, fields: [], create: () => ({ type }) }));
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const until = async (ok) => {
  for (let i = 0; i < 400; i++) {
    if (ok()) return;
    await tick();
  }
  throw new Error(`waited for ${ok}: ${JSON.stringify(jobs.list().map((j) => [j.title, j.state, j.error]))}`);
};

function tgz(files) {
  const blocks = [];
  for (const [path, body] of Object.entries(files)) {
    const data = strToU8(body);
    const head = new Uint8Array(512);
    head.set(strToU8(`package/${path}`).slice(0, 100), 0);
    head.set(strToU8(data.length.toString(8).padStart(11, "0") + "\0"), 124);
    head[156] = 48;
    blocks.push(head, data, new Uint8Array((512 - (data.length % 512)) % 512));
  }
  blocks.push(new Uint8Array(1024));
  return gzipSync(Buffer.concat(blocks));
}
function publish(name, version, files) {
  const bytes = tgz({ "package.json": JSON.stringify({ name, version, main: "index.js" }), ...files });
  const url = `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`;
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  mockNet.files[url] = Buffer.from(bytes).toString("base64");
  mockNet.answers[`https://registry.npmjs.org/${name}`] = { name, "dist-tags": { latest: version }, versions: { [version]: { name, version, main: "index.js", dist: { tarball: url, integrity } } } };
  return url;
}

const info = (id, version = 1) => ({ id, version, name: `App ${id}`, emoji: "🪴", color: "#123456", by: "dana" });
/** The store's app in a version whose code uses these packages. */
function inStore(id, version, code, packages = {}) {
  let app = createMiniApp({ name: `App ${id}`, emoji: "🪴" });
  app = setModule({ ...app, packages }, { name: "Main", lang: "js", code });
  mockNet.answers[`https://store.example/${id}/${version}`] = { file: JSON.stringify(packApp(app).file) };
}

let apps;
const mainOf = (app) => app.modules.find((m) => m.name === "Main").code;
const filesOf = (id) => [...mockDisk.keys()].filter((k) => k.startsWith(`file:///docs/apps/${id}`));

beforeAll(async () => {
  startJobs();
  await tick();
});
beforeEach(async () => {
  jobs.list().forEach((j) => jobs.cancel(j.id));
  jobs.clear();
  jobs.setAway(false);
  mockDisk.clear();
  Object.assign(mockNet, { files: {}, answers: {}, cut: null, hold: null, asked: [], stopped: 0 });
  mockFree = 1e12;
  apps = [];
  setJobHost({
    get: (id) => apps.find((a) => a.id === id) || null,
    add: (a) => void (apps = [...apps.filter((x) => x.id !== a.id), a]),
    change: (id, fn) => void (apps = apps.map((a) => (a.id === id ? fn(a) : a))),
    open() {},
    openOwnCode() {},
  });
  rememberStoreFile(null, 0, "");
  global.XMLHttpRequest = undefined;
  global.fetch = async (url) => {
    mockNet.asked.push(url);
    if (mockNet.cut?.(url)) throw new Error("network");
    const a = mockNet.answers[url];
    const text = JSON.stringify(a || { error: "no_app" });
    return { ok: !!a, status: a ? 200 : 404, url, json: async () => JSON.parse(text), text: async () => text };
  };
});

test("an app from the store comes with its packages, and only then is in Bayit", async () => {
  const url = publish("left", "1.0.0", { "index.js": "module.exports = 1" });
  inStore("a", 1, 'import left from "left";', { left: "^1.0.0" });
  const stages = new Set();
  const off = jobs.subscribe(() => jobs.get(storeKey("a"))?.stage && stages.add(jobs.get(storeKey("a")).stage[0]));
  const id = addFromStore(info("a"));
  expect(addFromStore(info("a"))).toBe(id); // pressed twice
  const { value } = await jobs.result(id);
  off();
  expect(apps).toHaveLength(1);
  expect(apps[0]).toMatchObject({ id: value.id, store: { id: "a", version: 1, by: "dana" } });
  expect(Object.keys(await loadAppPackages(value.id))).toEqual(["left"]);
  expect(jobs.get(storeKey("a"))).toMatchObject({ state: "done", appId: value.id, warn: false });
  expect(mockNet.asked.filter((u) => u === url)).toHaveLength(1);
});

test("a cut in the middle of a package: nothing is added, and the next try brings only what is missing", async () => {
  const one = publish("one", "1.0.0", { "index.js": "1" });
  const two = publish("two", "1.0.0", { "index.js": "2" });
  inStore("a", 1, 'import "one"; import "two";', { one: "1.0.0", two: "1.0.0" });
  mockNet.cut = (u) => u === two;
  addFromStore(info("a"));
  await until(() => jobs.get(storeKey("a"))?.state === "failed");
  expect(apps).toEqual([]);
  expect([...mockDisk.keys()].filter((k) => k.startsWith("file:///docs/"))).toEqual([]);
  expect(jobs.get(storeKey("a")).error).toMatch(/אינטרנט/);
  mockNet.cut = null;
  jobs.retry(jobs.get(storeKey("a")).id);
  await until(() => jobs.get(storeKey("a")).state === "done");
  expect(Object.keys(await loadAppPackages(apps[0].id)).sort()).toEqual(["one", "two"]);
  expect(mockNet.asked.filter((u) => u === one)).toHaveLength(1);
  expect(mockNet.asked.filter((u) => u === two)).toHaveLength(2);
});

test("leaving Bayit in the middle: it waits, and ends by itself on return", async () => {
  const url = publish("one", "1.0.0", { "index.js": "1" });
  inStore("a", 1, 'import "one";', { one: "1.0.0" });
  mockNet.cut = (u) => u === url && (mockStates.forEach((fn) => fn("background")), true);
  addFromStore(info("a"));
  await until(() => jobs.get(storeKey("a"))?.state === "paused");
  expect(apps).toEqual([]);
  mockNet.cut = null;
  mockStates.forEach((fn) => fn("active"));
  await until(() => jobs.get(storeKey("a")).state === "done");
  expect(apps).toHaveLength(1);
});

test("a stop in the middle of a file: the download is stopped and nothing stays", async () => {
  const url = publish("one", "1.0.0", { "index.js": "1" });
  inStore("a", 1, 'import "one";', { one: "1.0.0" });
  mockNet.hold = (u) => u === url;
  const id = addFromStore(info("a"));
  await until(() => mockNet.asked.includes(url));
  await tick(10);
  expect(jobs.cancel(id)).toBe(true);
  await tick(20);
  expect(mockNet.stopped).toBe(1);
  expect(jobs.list()).toEqual([]);
  expect(apps).toEqual([]);
  expect([...mockDisk.keys()]).toEqual([]);
});

describe("an update", () => {
  const here = async (code = "v1") => {
    publish("one", "1.0.0", { "index.js": "1" });
    inStore("a", 1, `import "one"; // ${code}`, { one: "1.0.0" });
    await jobs.result(addFromStore(info("a")));
    apps = apps.map((a) => ({ ...a, permissions: { internet: true, native: true }, badge: 3 }));
    return apps[0];
  };
  test("replaces the code and the packages in one step; what the user allowed stays, except direct access", async () => {
    const local = await here();
    publish("two", "1.0.0", { "index.js": "2" });
    inStore("a", 2, 'import "two"; // v2', { two: "1.0.0" });
    await jobs.result(await updateFromStore({ id: "a", version: 2, local }));
    expect(jobs.get(appKey(local.id)).state).toBe("done");
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({ id: local.id, badge: 3, permissions: { internet: true }, store: { version: 2 } });
    expect(apps[0].permissions.native).toBe(undefined);
    expect(mainOf(apps[0])).toContain("v2");
    expect(Object.keys(await loadAppPackages(local.id))).toContain("two");
  });
  test.each([
    ["the network is cut", () => (mockNet.cut = (u) => /two/.test(u))],
    ["the phone is full", () => (mockFree = 1000)],
  ])("%s: the version before stays as it was, packages too", async (_, harm) => {
    const local = await here();
    const before = JSON.stringify([apps, filesOf(local.id).map((f) => mockDisk.get(f))]);
    publish("two", "1.0.0", { "index.js": "2" });
    inStore("a", 2, 'import "two"; // v2', { two: "1.0.0" });
    harm();
    await updateFromStore({ id: "a", version: 2, local });
    await until(() => jobs.get(appKey(local.id)).state === "failed");
    expect(JSON.stringify([apps, filesOf(local.id).map((f) => mockDisk.get(f))])).toBe(before);
    expect(Object.keys(await loadAppPackages(local.id))).toEqual(["one"]);
    expect(jobs.canRetry(jobs.get(appKey(local.id)))).toBe(true);
  });
  test("room that ends only while saving: nothing changed either", async () => {
    const local = await here();
    publish("two", "1.0.0", { "index.js": "2".repeat(100) });
    inStore("a", 2, 'import "two"; // v2', { two: "1.0.0" });
    const free = jest.spyOn(require("expo-file-system/legacy"), "getFreeDiskStorageAsync").mockResolvedValueOnce(1e12);
    mockFree = 10;
    await updateFromStore({ id: "a", version: 2, local });
    await until(() => jobs.get(appKey(local.id)).state === "failed");
    free.mockRestore();
    expect(mainOf(apps[0])).toContain("v1");
    expect(apps[0].store.version).toBe(1);
    expect(Object.keys(await loadAppPackages(local.id))).toEqual(["one"]);
    expect(jobs.get(appKey(local.id)).error).toMatch(/מקום פנוי/);
    mockFree = 1e12;
    jobs.retry(jobs.get(appKey(local.id)).id);
    await until(() => jobs.get(appKey(local.id)).state === "done");
    expect(apps[0].store.version).toBe(2);
  });
  test("code that was changed meanwhile is not replaced", async () => {
    const local = await here();
    inStore("a", 2, "// v2");
    const id = await updateFromStore({ id: "a", version: 2, local });
    apps = apps.map((a) => setModule(a, { name: "Main", lang: "js", code: "// mine" }));
    await until(() => jobs.get(appKey(local.id)).state === "failed");
    expect(mainOf(apps[0])).toBe("// mine");
    expect(jobs.get(appKey(local.id)).id).toBe(id);
  });
});

test("five apps at once: two at a time, each whole, and packages for one more app", async () => {
  let most = 0;
  const off = jobs.subscribe(() => (most = Math.max(most, jobs.list().filter((j) => j.state === "running").length)));
  for (const n of ["a", "b", "c", "d", "e"]) {
    publish(`pkg-${n}`, "1.0.0", { "index.js": `module.exports = "${n}"` });
    inStore(n, 1, `import "pkg-${n}";`, { [`pkg-${n}`]: "1.0.0" });
  }
  ["a", "b", "c", "d", "e"].forEach((n) => addFromStore(info(n)));
  await until(() => jobs.list().every((j) => j.state === "done"));
  off();
  expect(most).toBe(2);
  expect(apps.map((a) => a.store.id).sort()).toEqual(["a", "b", "c", "d", "e"]);
  expect(new Set(apps.map((a) => a.id)).size).toBe(5);
  for (const a of apps) expect(Object.keys(await loadAppPackages(a.id))).toEqual([`pkg-${a.store.id}`]);

  publish("extra", "2.0.0", { "index.js": "0" });
  const { value } = await jobs.result(installPackages(apps[0], { op: "npm", spec: "extra" }));
  expect(value.patch.packages).toHaveProperty("extra");
  expect(apps[0].packages).toHaveProperty("extra");
  expect(Object.keys(await loadAppPackages(apps[0].id)).sort()).toEqual(["extra", `pkg-${apps[0].store.id}`].sort());
});

test("files that wait for a second try go when nothing needs them", async () => {
  const one = publish("one", "1.0.0", { "index.js": "1" });
  const two = publish("two", "1.0.0", { "index.js": "2" });
  inStore("a", 1, 'import "one"; import "two";', { one: "1.0.0", two: "1.0.0" });
  mockNet.cut = (u) => u === two;
  addFromStore(info("a"));
  await until(() => jobs.get(storeKey("a"))?.state === "failed");
  expect([...mockDisk.keys()].some((k) => k.startsWith("file:///cache/bayit-jobs/"))).toBe(true);
  jobs.clear();
  await tick(20);
  expect([...mockDisk.keys()]).toEqual([]);
  expect(one).toBeTruthy();
});

test("a file that came broken is refused and brought again", async () => {
  const url = publish("one", "1.0.0", { "index.js": "1" });
  inStore("a", 1, 'import "one";', { one: "1.0.0" });
  const good = mockNet.files[url];
  mockNet.files[url] = Buffer.from(tgz({ "package.json": "{}", "index.js": "evil" })).toString("base64");
  await jobs.result(addFromStore(info("a")));
  expect(jobs.get(storeKey("a"))).toMatchObject({ state: "done", warn: true });
  expect(Object.keys(await loadAppPackages(apps[0].id))).toEqual([]);
  mockNet.files[url] = good;
  const { value } = await jobs.result(installPackages(apps[0], { op: "needed" }));
  expect(value.failed).toEqual([]);
  expect(Object.keys(await loadAppPackages(apps[0].id))).toEqual(["one"]);
});

describe("an app from a code", () => {
  const sent = () => packForCode(setModule(createMiniApp({ name: "Maze", emoji: "👾" }), { name: "Main", lang: "js", code: "1" }), { left: { version: "1.0.0", main: "index.js", files: { "index.js": "1" }, deps: [], user: true } });
  test("comes from the other phone with its packages, says how much came, and is named once it is here", async () => {
    let come;
    mockNear.get = () => new Promise((ok) => (come = ok));
    const id = receiveApp({ near: { key: "k" } });
    await until(() => come);
    mockNear.listeners.forEach((fn) => fn({ what: "getting", share: 0.4 }));
    expect(jobs.get(QR_KEY)).toMatchObject({ done: 0.4, total: 1, unit: "share" });
    come(sent());
    const { value } = await jobs.result(id);
    expect(apps).toEqual([value]);
    expect(jobs.get(QR_KEY)).toMatchObject({ state: "done", title: "Maze", emoji: "👾", appId: value.id });
    expect(Object.keys(await loadAppPackages(value.id))).toEqual(["left"]);
  });
  test("a stop reaches the other phone's connection; a cut is said and can be tried again", async () => {
    mockNear.stopped = 0;
    mockNear.get = () => new Promise(() => {});
    const id = receiveApp({ near: { key: "k" } });
    await tick();
    jobs.cancel(id);
    expect(mockNear.stopped).toBe(1);
    mockNear.get = async () => {
      throw Object.assign(new Error("x"), { code: "cut" });
    };
    receiveApp({ near: { key: "k" } });
    await until(() => jobs.get(QR_KEY)?.state === "failed");
    expect(jobs.get(QR_KEY).error).toMatch(/נקטע באמצע/);
    expect(apps).toEqual([]);
    mockNear.get = async () => sent();
    jobs.retry(jobs.get(QR_KEY).id);
    await until(() => jobs.get(QR_KEY).state === "done");
    expect(apps).toHaveLength(1);
  });
});
