jest.mock("react-native", () => ({ Appearance: { setColorScheme() {}, getColorScheme: () => "light" }, Platform: { OS: "ios" } }), { virtual: true });
const mockVault = {};
jest.mock("expo-secure-store", () => ({ WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6, getItemAsync: async (k) => mockVault[k] ?? null, setItemAsync: async (k, v) => { mockVault[k] = v; }, deleteItemAsync: async (k) => { delete mockVault[k]; } }), { virtual: true });
import { storeAppFromLink, storeAppLink, storeRoomFromLink, storeSettings } from "../link.js";
import { addedApp, appFromStore, packApp, printOf, reachOf, secretsIn, updatedApp } from "../pack.js";
import { loadSession, myAccount, saveSession, uploadApp, webLink } from "../api.js";
import { appsFromFiles, createMiniApp, setModule } from "../../engine/miniApps.js";

const known = () => true;
const reactApp = (code, extra = {}) => ({ ...createMiniApp({ name: "Water", emoji: "💧", now: 1000, react: code }), ...extra });

describe("settings and links", () => {
  test("no setting names another store", () => {
    for (const address of [undefined, "", "other.example.com", "https://other.example.com", null, 5, {}]) expect(storeSettings({ store: { on: true, address } })).toEqual({ on: true, updates: true, favorites: [] });
  });
  test("a link opens an app of this store only", () => {
    const id = "abcdefg234";
    const web = webLink(id);
    const host = web.split("/")[2];
    expect(storeAppFromLink(storeAppLink(id))).toBe(id);
    expect(storeAppFromLink(web)).toBe(id);
    expect(storeAppFromLink(web.replace(host, host.toUpperCase()))).toBe(id);
    for (const bad of [`https://evil.example.com/a/${id}`, `https://${host}.evil.com/a/${id}`, `https://${host}@evil.com/a/${id}`, `http://${host}/a/${id}`, `https://${host}/a/../x`, "salarypro://store?app=../../x", `salarypro://app?id=${id}`, `https://${host}/store?app=${id}`, "", null]) expect(storeAppFromLink(bad)).toBe(null);
  });
  test("off until it is turned on", () => {
    expect(storeSettings({}).on).toBe(false);
    expect(storeSettings({ store: { on: "yes" } }).on).toBe(false);
    // The daily question about a new Bayit never outlives the store's own switch.
    expect(storeSettings({ store: { on: false, updates: true } }).updates).toBe(false);
    expect(storeSettings({ store: { on: true, updates: false } }).updates).toBe(false);
    expect(storeSettings({ store: { on: true, favorites: [{ id: "abcdefg234" }, { id: "../x" }, null] } })).toEqual({ on: true, updates: true, favorites: [{ id: "abcdefg234" }] });
  });
});

describe("what goes up", () => {
  test("screens and code, and nothing that was saved or allowed", () => {
    const app = setModule(reactApp("export default 1", { permissions: { internet: true, native: true }, homeIconAdded: true, packages: { "date-fns": "^4" }, store: { id: "x" }, badge: 3, notifyPicture: "photo" }), { name: "Stat", lang: "jsx", code: "x" });
    const { file } = packApp(app);
    expect(Object.keys(file.miniApp).sort()).toEqual(["behavior", "color", "emoji", "layout", "modules", "name", "packages", "tabsShown", "theme"]);
    expect(file.miniApp.modules).toEqual([{ name: "Stat", lang: "jsx", code: "x" }]);
  });
  test("pictures of this phone stay here, and code is left as it is", () => {
    const app = reactApp('const a = "file:///x"');
    app.layout.pages.home.root.children.push({ id: "i", type: "image", props: { uri: "file:///var/mobile/ron/1.jpg" } });
    const { file, pictures } = packApp(app);
    expect(pictures).toBe(1);
    expect(JSON.stringify(file)).not.toContain("/var/mobile");
    expect(file.miniApp.layout.pages.home.root.children[0].props.code).toContain("file:///x");
  });
  test("a widget that the code fills is left to the code", () => {
    const widget = { items: [{ type: "text", text: "₪8,200" }] };
    expect(packApp(reactApp("api.widget.set({})", { widget })).file.miniApp.widget).toBe(undefined);
    expect(packApp(reactApp("1", { widget })).file.miniApp.widget).toEqual(widget);
  });
  test("passwords and keys in the code are found", () => {
    const code = ['const a = 1;', 'const password = "hunter2222";', 'headers: { Authorization: "Bearer abcdefghijklmnopqrstu" }', 'const url = "https://user:secret@x.com"', 'const passwordLabel = t("password");', 'password = ""', "const k = `ghp_abcdefghijklmnopqrstuv`"].join("\n");
    expect(secretsIn(reactApp(code)).map((s) => s.line)).toEqual([2, 3, 4, 7]);
  });
});

describe("what comes down", () => {
  const file = (over = {}, code = "v1") => JSON.stringify({ ...packApp(setModule(reactApp("main"), { name: "A", lang: "js", code })).file, ...over });
  test("it is checked like a shared file, and gets no permission from it", () => {
    const raw = JSON.parse(file());
    raw.miniApp.permissions = { internet: true, native: true };
    raw.miniApp.id = "m1";
    raw.miniApp.store = { id: "zzz", mine: true };
    const { app, missing } = appFromStore(JSON.stringify(raw), known, 5000);
    expect(missing).toBe(0);
    expect(appFromStore(JSON.stringify(raw), (type) => type !== "react").missing).toBe(1);
    expect(app.permissions).toBe(undefined);
    expect(app.store).toBe(undefined);
    expect(app.id).toBe("m3uw");
    expect(() => appFromStore("{}", known)).toThrow();
    expect(() => appFromStore("<html>", known)).toThrow();
  });
  test("an update keeps the app, its id and its look, and asks again for direct access", () => {
    const app = { ...addedApp(appFromStore(file(), known, 5000).app, { id: "abcdefg234", version: 1, by: "dana" }), permissions: { internet: true, native: true }, name: "My water" };
    const r = updatedApp(app, file({}, "v2"), 2, known);
    expect(r.changed).toBe(false);
    expect([r.app.id, r.app.name, r.app.modules[0].code]).toEqual([app.id, "My water", "v2"]);
    expect(r.app.permissions).toEqual({ internet: true });
    expect(r.app.store).toMatchObject({ id: "abcdefg234", version: 2, by: "dana", print: printOf(r.app) });
    const mine = setModule(app, { name: "A", lang: "js", code: "my own" });
    expect(updatedApp(mine, file({}, "v2"), 2, known).changed).toBe(true);
    // Its place on the phone's disk and back changes nothing.
    expect(printOf(JSON.parse(JSON.stringify(app)))).toBe(app.store.print);
  });
  test("what the code reaches", () => {
    expect(reachOf(reactApp("export default () => 1"))).toEqual([]);
    expect(reachOf(reactApp("fetch('https://x'); useData(); objc.UIDevice; api.device.takePhoto()"))).toEqual(["native", "internet", "salaryRead", "camera"]);
    expect(reachOf(reactApp("runAction({ action: 'deleteShift' })"))).toEqual(["salaryWrite"]);
  });
  test("every ready example can go up and come down the same", () => {
    const { EXAMPLE_APPS } = require("../../engine/examples.generated.js");
    expect(EXAMPLE_APPS.length).toBeGreaterThan(10);
    for (const ex of EXAMPLE_APPS) {
      const app = appsFromFiles(ex.files, { name: ex.name, isKnownType: known }).apps[0];
      const back = appFromStore(JSON.stringify(packApp(app).file), known).app;
      expect([back.name, printOf({ ...back, layout: 0 })]).toEqual([app.name, printOf({ ...app, layout: 0 })]);
      expect(secretsIn(app)).toEqual([]);
    }
  });
});

// store/api.js comes ready-made, so what it promises is checked from outside.
describe("talking to the store", () => {
  const answer = (status, data, url) => ({ ok: status < 400, status, url, text: async () => (typeof data === "string" ? data : JSON.stringify(data)) });
  const before = global.fetch;
  afterEach(() => void (global.fetch = before));
  test("the sign-in is kept, and goes to one address only", async () => {
    const calls = [];
    global.fetch = async (url, o) => (calls.push([url, o]), answer(200, { ok: 1 }, url));
    await saveSession({ name: "dana", token: "T" });
    expect(await loadSession()).toEqual({ name: "dana", token: "T" });
    await myAccount("T");
    expect(calls).toHaveLength(1);
    expect(calls[0][0].startsWith(webLink("x").slice(0, -3))).toBe(true);
    expect(calls[0][1]).toMatchObject({ method: "GET", credentials: "omit" });
    // Kept under the same name as always, so an update signs nobody out; one that belongs elsewhere isn't used.
    const [key] = Object.keys(mockVault);
    expect(key).toBe("bayit.store.session");
    const kept = JSON.parse(mockVault[key]);
    expect(kept).toEqual({ address: calls[0][0].split("/")[2], name: "dana", token: "T" });
    mockVault[key] = JSON.stringify({ ...kept, address: "other.example.com" });
    expect(await loadSession()).toBe(null);
    await saveSession(null);
    expect(mockVault).toEqual({});
  });
  test("answers that are not from the store, and no answer", async () => {
    const code = async (f) => { global.fetch = f; return myAccount("T").then(() => "ok", (e) => e.code); };
    expect(await code(async () => { throw new Error("net"); })).toBe("offline");
    expect(await code(async (u) => answer(502, "<html>Bad gateway", u))).toBe("offline");
    expect(await code(async (u) => answer(200, "<html>Sign in to the wifi", u))).toBe("not_a_store");
    expect(await code(async () => answer(200, { ok: 1 }, "https://evil.example.com/x"))).toBe("not_a_store");
    expect(await code(async (u) => answer(401, { error: "sign_in" }, u))).toBe("sign_in");
    expect(await code(async (u) => answer(400, { error: "made_up" }, u))).toBe("made_up");
  });
  test("an app over the limit is stopped on the phone", async () => {
    global.fetch = jest.fn(async () => answer(200, {}));
    await expect(uploadApp(null, "T", { file: "א".repeat(4200000) })).rejects.toMatchObject({ code: "app_too_big" });
    expect(global.fetch).not.toHaveBeenCalled();
    await uploadApp(null, "T", { file: "a".repeat(4200000) });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe("games on two phones", () => {
  test("a link can carry a room, and nothing else is taken for one", () => {
    const web = webLink("abcdefghij", "K7M4QX");
    expect(storeAppFromLink(web)).toBe("abcdefghij");
    expect(storeRoomFromLink(web)).toBe("K7M4QX");
    expect(storeAppFromLink("salarypro://store?app=abcdefghij&room=K7M4QX")).toBe("abcdefghij");
    expect(storeRoomFromLink("salarypro://store?app=abcdefghij&room=K7M4QX")).toBe("K7M4QX");
    for (const bad of ["salarypro://store?app=abcdefghij", "salarypro://store?app=abcdefghij&room=k7", "salarypro://store?app=abcdefghij&room=K7M4QX9", null]) expect(storeRoomFromLink(bad)).toBeNull();
    expect(storeAppFromLink(`${webLink("abcdefghij")}?x=1`)).toBeNull();
  });

  test("with the store off nothing connects, and the app is told why", async () => {
    const { connectRooms, roomRequest } = require("../rooms.js");
    const before = global.fetch;
    global.fetch = jest.fn();
    connectRooms({ on: false });
    for (const op of ["create", "join", "next", "send"]) expect((await roomRequest({ op, game: "g", code: "K7M4QX" }, { appId: "a" })).error.code).toBe("store_off");
    expect(global.fetch).not.toHaveBeenCalled();
    global.fetch = before;
  });
});
