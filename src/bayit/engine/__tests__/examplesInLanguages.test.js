/**
 * The example apps in Lua and as a web page open, and the whole project becomes one app.
 * The one in Python and the one in Ruby need runtimes that aren't here; that they load as apps is checked.
 * @jest-environment node
 */
import { appsFromFiles } from "../miniApps.js";
import { registerBlock, isKnownBlockType } from "../registry.js";
import { EXAMPLE_APPS } from "../examples.generated.js";
import { openSession } from "../../../../scripts/test-session.js";

jest.mock("react-native", () => ({ Platform: { OS: "ios" }, Appearance: { setColorScheme() {} }, StyleSheet: { flatten: (s) => s } }));

["scroll", "react"].forEach((type) => registerBlock(type, { component: () => null, label: type, fields: [], create: () => ({ type }) }));
const load = (id) => {
  const ex = EXAMPLE_APPS.find((e) => e.id === id);
  const { apps, problems } = appsFromFiles(ex.files, { name: ex.name, isKnownType: isKnownBlockType, now: 5 });
  expect(problems).toEqual([]);
  expect(apps.length).toBe(1);
  return { app: apps[0], block: apps[0].layout.pages.home.root.children[0].props };
};

test("each one is an app in its own language", () => {
  expect(["bill", "reaction", "scramble", "clock", "trip"].map((id) => load(id).block.lang || "jsx")).toEqual(["python", "lua", "ruby", "html", "jsx"]);
  const { app } = load("trip");
  expect(app.packages).toEqual({ "date-fns": "^4.1.0", nativewind: "^4.1.0" });
  expect(app.paths.router).toBe("src/app");
});

describe("on the screen", () => {
  let s;
  beforeAll(() => {
    s = openSession();
  });
  afterEach(() => s.stop());

  test("Lua: tap, wait for green, tap", async () => {
    const { app, block } = load("reaction");
    s.start(block.code, { lang: "lua", modules: app.modules });
    await s.wait(300);
    s.press("pad");
    await s.wait(100);
    expect(s.texts()).toContain("מחכים לירוק…");
    s.press("pad");
    await s.wait(100);
    expect(s.texts()).toContain("מוקדם מדי. עוד פעם?");
    expect(s.errors()).toEqual([]);
  });

  test("the web page carries its own files", async () => {
    const { app, block } = load("clock");
    s.start(block.code, { lang: "html", modules: app.modules });
    await s.wait(200);
    const page = s.find((x) => x.type === "WebView").props.local;
    expect(page).toContain("requestAnimationFrame(draw)");
    expect(page).toContain("background: #10131a");
    expect(s.errors()).toEqual([]);
  });
});
