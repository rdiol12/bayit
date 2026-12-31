/**
 * Whole apps in Lua and as a web page, and Bayit's own versions of packages with Swift / Kotlin.
 * (Python and Ruby need their runtimes, which aren't here: see README.)
 * @jest-environment node
 */
import { openSession } from "../../../../scripts/test-session.js";
import { PHONE_KIT } from "../phoneKitNames.js";
import { STARTERS } from "../scripts/langs/starters.js";

let s;
beforeAll(() => {
  s = openSession();
});
afterEach(() => s.stop());

test("a Lua app: state, a file of its own, the phone, a package, and an error with its line", async () => {
  s.answer = async (kind, a) => (kind === "location" ? { lat: 31.7 } : kind === "phone" && a.mod === "battery" ? { batteryLevel: 0.5 } : null);
  const code = `local ui = require("ui")
local helper = require("helper")
local n, note = store.get("n", 0), ""
local function add() n = n + 1; store.set("n", n) end
local function where()
  note = "at " .. app.device.location().lat .. " " .. ui.use("expo-battery").getBatteryLevelAsync()
end
local function bad() local t = nil; return t.x end
function view()
  return ui.Screen{ ui.Text{ helper.shout("count ") .. n }, ui.Button{ "add", on_press = add, id = "add" }, ui.Button{ "w", on_press = where, id = "where" }, ui.Button{ "b", on_press = bad, id = "bad" }, ui.Text{ note } }
end`;
  s.start(code, { lang: "lua", modules: [{ name: "helper", lang: "lua", code: "return { shout = function(x) return x:upper() end }" }] });
  await s.wait(300);
  expect(s.errors()).toEqual([]);
  s.press("add");
  await s.wait(50);
  s.press("where");
  await s.wait(100);
  expect(s.texts().join("|")).toMatch(/COUNT 1\|.*at 31\.7 0\.5/);
  s.press("bad");
  await s.wait(50);
  expect(s.out.filter((m) => m.type === "error").pop().line).toBe(8);
});

test("the starter in Lua opens", async () => {
  s.start(STARTERS.lua, { lang: "lua" });
  await s.wait(300);
  expect(s.errors()).toEqual([]);
  expect(s.texts().length).toBeGreaterThan(2);
});

test("a web page gets no way out but the phone's own", async () => {
  s.start('<!doctype html><html><head><title>P</title></head><body><h1>Hello</h1><script src="app.js"></script></body></html>', { lang: "html", modules: [{ name: "app", lang: "js", code: "document.title = 'x';" }] });
  await s.wait(200);
  expect(s.errors()).toEqual([]);
  const page = s.find((x) => x.type === "WebView").props.local;
  expect(page).toContain("Hello");
  expect(page).toContain("document.title = 'x';");
});

test("every package Bayit has a version of loads", async () => {
  s.start(`import { Text } from "react-native";
const bad = [];
for (const n of ${JSON.stringify(PHONE_KIT)}) try { require(n); } catch (e) { bad.push(n + ": " + e.message); }
export default () => <Text>{bad.join("; ") || "all"}</Text>;`);
  await s.wait(200);
  expect(s.texts()).toEqual(["all"]);
});

test("Python-like names, permission and a listener that stops with the screen", async () => {
  const asked = [];
  s.answer = async (kind, a) => {
    asked.push(`${a.mod}.${a.fn}`);
    if (a.fn === "request" || a.fn === "get") return true;
    if (a.fn === "listen") {
      setTimeout(() => globalThis.onmessage({ data: { type: "nativeEvent", id: a.cb, args: [{ x: 1, y: 2, z: 3 }] } }), 5);
      return "h1";
    }
    return null;
  };
  s.start(`import { useEffect, useState } from "react"; import { Text } from "react-native"; import { Accelerometer } from "expo-sensors"; import { useCameraPermissions, CameraView } from "expo-camera";
export default function App() { const [z, set] = useState(0); const [cam] = useCameraPermissions(); useEffect(() => { const l = Accelerometer.addListener((v) => { set(v.z); l.remove(); }); }, []); return <>{cam?.granted && <CameraView testID="cam" />}<Text>{"z" + z}</Text></>; }`);
  await s.wait(200);
  expect(s.texts()).toEqual(["z3"]);
  expect(s.find((x) => x.type === "Camera")).toBeTruthy();
  expect(asked).toContain("sensors.unlisten");
});
