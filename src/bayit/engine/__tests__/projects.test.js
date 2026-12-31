/**
 * A whole project from a computer: its folders, pictures and package list.
 * @jest-environment node
 */
import { appsFromFiles, buildMiniAppFile, parseMiniAppFile, planAppUpdate } from "../miniApps.js";
import { registerBlock, isKnownBlockType } from "../registry.js";
import { findProject, requirementsOf, aliasesOf, cleanPaths, publicEnv } from "../projectFiles.js";
import { windColors } from "../scripts/langs/windKit.js";
import { neededBy, installNeeded, awayFrom, unlisted } from "../appInstall.js";
import { openSession } from "../../../../scripts/test-session.js";

jest.mock("react-native", () => ({ Platform: { OS: "ios" }, Appearance: { setColorScheme() {} }, StyleSheet: { flatten: (s) => s } }));
jest.mock("expo-file-system/legacy", () => ({ documentDirectory: "file:///docs/", getInfoAsync: async () => ({ exists: false }) }));
jest.mock("expo-sharing", () => ({}));
jest.mock("expo-document-picker", () => ({}));

["scroll", "react"].forEach((type) => registerBlock(type, { component: () => null, label: type, fields: [], create: () => ({ type }) }));

const f = (name, text) => ({ name: `shop/${name}`, text });
const PIC = "data:image/png;base64,iVBORw0KGgo=";
const EXPO = [
  f("package.json", JSON.stringify({ name: "shop", main: "expo-router/entry", dependencies: { "expo-router": "~58.1.0", "date-fns": "^4.1.0", "react-native-ble-plx": "^3.5.0", express: "^5.0.0", nativewind: "^4.0.0", react: "19.2.0" } })),
  f("app.json", JSON.stringify({ expo: { name: "The Shop", slug: "shop", extra: { stage: "test" } } })),
  f("tsconfig.json", '{ "compilerOptions": { "paths": { "@/*": ["./src/*"], /* mine */ "#lib/*": ["./src/lib/*"], } } }'),
  f(".env", "EXPO_PUBLIC_API=https://x.test\nSECRET=never"),
  f("tailwind.config.js", 'module.exports = { theme: { extend: { colors: { brand: { DEFAULT: "#112233", soft: "#abcdef" } } } } };'),
  f("server/index.js", 'require("express");'),
  f("src/app/_layout.tsx", 'import { Stack } from "expo-router";\nexport default function Layout() { return <Stack><Stack.Screen name="index" options={{ title: "Home" }} /></Stack>; }'),
  f("src/app/index.tsx", `import { Text, View, Image } from "react-native";
import { Link } from "expo-router";
import Constants from "expo-constants";
import Button from "@/components/Button";
import Button2 from "../components/old/Button";
import { shout } from "#lib/words";
import items from "../data/items.json";
import Logo from "../../assets/logo.svg";
export default function Home() {
  return (
    <View className="flex-1 bg-brand p-4 dark:bg-black web:hidden">
      <Text className="text-lg font-bold text-white/50">{shout(items[0].name)}</Text>
      <Text>{process.env.EXPO_PUBLIC_API + " " + Constants.expoConfig.extra.stage}</Text>
      <Image testID="pic" source={require("../../assets/pic.png")} />
      <Logo testID="logo" width={20} height={20} />
      <Button /><Button2 />
      <Link href="/item/7?from=home" testID="go">open</Link>
    </View>
  );
}`),
  f("src/app/item/[id].tsx", `import { Text } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BleManager, BleView } from "react-native-ble-plx";
export default function Item() {
  const { id, from } = useLocalSearchParams();
  const router = useRouter();
  return <><Text testID="back" onPress={() => router.back()}>{"item " + id + " " + from}</Text><BleView /></>;
}`),
  f("src/components/Button.tsx", 'import { Text } from "react-native";\nexport default () => <Text>new button</Text>;'),
  f("src/components/old/Button.tsx", 'import { Text } from "react-native";\nexport default () => <Text>old button</Text>;'),
  f("src/lib/words.ts", "export const shout = (s: string): string => s.toUpperCase();"),
  f("src/data/items.json", '[{ "name": "tea" }]'),
  { name: "shop/assets/pic@2x.png", dataUri: PIC },
  { name: "shop/assets/logo.svg", dataUri: `data:image/svg+xml;base64,${Buffer.from('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="red"/></svg>').toString("base64")}` },
];
const load = (files = EXPO) => appsFromFiles(files, { isKnownType: isKnownBlockType, now: 5 }).apps[0];
const again = (app) => parseMiniAppFile(JSON.stringify(buildMiniAppFile(app)), isKnownBlockType, 6).app;

test("one app, with its files where they were", () => {
  const app = again(load());
  expect(app.name).toBe("The Shop");
  expect(Object.values(app.paths.files)).toEqual(expect.arrayContaining(["src/app/index.tsx", "src/components/Button.tsx", "src/components/old/Button.tsx", "src/data/items.json"]));
  expect(new Set(app.modules.map((m) => m.name)).size).toBe(app.modules.length);
  expect(app.paths.router).toBe("src/app");
  expect(app.paths.env).toEqual({ EXPO_PUBLIC_API: "https://x.test" });
  expect(app.paths.wind).toMatchObject({ brand: "#112233", "brand-soft": "#abcdef" });
  expect(JSON.stringify(app)).not.toContain("never");
});

test("it needs what its screens import, not its server", async () => {
  const app = again(load());
  expect((await neededBy(app, "jsx", { used: true })).map((n) => n.name)).toEqual(["date-fns", "react-native-ble-plx"].filter((n) => n === "react-native-ble-plx"));
  expect(unlisted({ ...app, packages: {}, nativePackages: {} }).map((x) => x.name)).toEqual(["react-native-ble-plx"]);
});

describe("on the screen", () => {
  let s;
  beforeAll(() => {
    s = openSession();
  });
  afterEach(() => s.stop());

  test("aliases, folders, pictures, data, Tailwind, settings and screens by files", async () => {
    const app = { ...again(load()), nativePackages: { "react-native-ble-plx": "^3.5.0" } };
    expect(awayFrom(app)).toEqual(["react-native-ble-plx"]);
    const { code } = app.layout.pages.home.root.children[0].props;
    s.start(code, { modules: app.modules, paths: app.paths, away: awayFrom(app) });
    await s.wait(300);
    expect(s.errors()).toEqual([]);
    expect(s.texts()).toEqual(["Home", "TEA", "https://x.test test", "new button", "old button", "open"]);
    expect(s.find((x) => x.props?.testID === "pic").props.source).toEqual({ uri: PIC });
    expect(s.find((x) => x.props?.style?.backgroundColor === "#112233").props.style).toMatchObject({ flex: 1, padding: 16 });
    expect(s.find((x) => x.type === "Text" && x.children[0] === "TEA").props.style).toMatchObject({ fontSize: 18, fontWeight: "700", color: "rgba(255,255,255,0.5)" });
    expect(s.find((x) => /circle/i.test(x.type))).toBeTruthy();
    s.press("go");
    await s.wait(200);
    expect(s.texts()).toContain("item 7 home");
    // A package with Swift this Bayit doesn't have: an empty box, said once, and the screen goes on.
    expect(s.texts()).toContain("react-native-ble-plx");
    expect(s.errors().length).toBe(1);
    s.press("back");
    await s.wait(500);
    expect(s.texts()).not.toContain("item 7 home");
  });
});

test("a React Native project, and one with only folders", () => {
  const rn = load([f("package.json", '{"name":"rn","dependencies":{"react-native":"0.88.2"}}'), f("index.js", 'import { AppRegistry } from "react-native"; import App from "./App"; AppRegistry.registerComponent("x", () => App);'), f("App.tsx", "export default () => null;"), f("ios/x.js", "1"), f("__tests__/a.test.tsx", "1")]);
  expect(rn.paths.files[""]).toBe("App.tsx");
  expect(rn.modules.map((m) => rn.paths.files[m.name])).toEqual(["index.js"]);
  expect(findProject([{ name: "App.jsx", text: "" }, { name: "util.js", text: "" }])).toBe(null);
  expect(findProject([{ name: "App.jsx", text: "" }, { name: "parts/util.js", text: "" }]).main).toBe("App.jsx");
});

test("a Python project: requirements and folders", () => {
  const app = again(load([f("main.py", "from ui import *\nfrom game.board import size\ndef view():\n    return size()"), f("game/__init__.py", ""), f("game/board.py", "def size(): return 3"), f("requirements.txt", "# list\nnumpy>=2 ; python_version > '3'\nPyYAML==6.0.2\n-r other.txt")]));
  expect(app.pyPackages).toEqual({ numpy: ">=2", pyyaml: "==6.0.2" });
  expect(app.pyFull).toBe(true);
  expect(Object.values(app.paths.files)).toEqual(expect.arrayContaining(["main.py", "game/board.py"]));
});

test("loading the project again keeps the app and takes the new files", () => {
  const app = { ...load(), id: "m9", emoji: "🛒", color: "#ff0000", permissions: { internet: true } };
  const newer = EXPO.filter((x) => !/old\/Button/.test(x.name)).map((x) => (/words/.test(x.name) ? { ...x, text: `${x.text}\n// v2` } : x));
  const { app: next } = planAppUpdate(app, newer, { isKnownType: isKnownBlockType });
  expect(next).toMatchObject({ id: "m9", emoji: "🛒", permissions: { internet: true } });
  expect(Object.values(next.paths.files)).not.toContain("src/components/old/Button.tsx");
  expect(next.modules.some((m) => /\/\/ v2/.test(m.code))).toBe(true);
});

test("small readers", () => {
  expect(requirementsOf("a_b[extra]~=1.2 # x\ngit+https://x\n--hash=1")).toEqual({ "a-b": "~=1.2" });
  expect(aliasesOf([], "")).toContainEqual(["@/", "src/"]);
  expect(publicEnv([{ text: 'EXPO_PUBLIC_A="1"\nB=2' }])).toEqual({ EXPO_PUBLIC_A: "1" });
  expect(windColors([{ name: "global.css", text: ":root { --primary: 240 5% 10%; --card: hsl(var(--primary)); } .dark { --primary: 0 0% 0%; }" }])).toEqual({ primary: "hsl(240, 5%, 10%)", card: "hsl(240, 5%, 10%)" });
  expect(cleanPaths({ files: { a: "../x.js" } })).toBe(null);
  expect(cleanPaths({ files: { a: "x.js" }, env: { A: 1 }, router: "../app" })).toEqual({ files: { a: "x.js" }, aliases: [] });
});

test("nothing to install, nothing asked", async () => {
  const app = load([f("package.json", '{"name":"x"}'), f("App.js", "export default () => null;")]);
  expect(await neededBy(app, "jsx", { used: true })).toEqual([]);
  expect((await installNeeded(app, { fetchFn: async () => { throw new Error("no net"); } })).failed).toEqual([]);
});
