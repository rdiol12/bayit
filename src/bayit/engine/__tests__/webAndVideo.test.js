/** <WebView> and <VideoView> of apps: what they may load, and never without the internet permission. */
jest.mock("react-native", () => ({ Platform: { OS: "ios" }, View: "View", Pressable: "Pressable", Modal: "Modal", AppState: { currentState: "active" }, useWindowDimensions: () => ({ width: 400, height: 800 }), Linking: {}, Appearance: { setColorScheme() {} }, StyleSheet: { flatten: (s) => s } }));
jest.mock("../../../shared/i18n/Text", () => ({ __esModule: true, default: "Text" }));
jest.mock("../../../shared/i18n/Ionicons", () => ({ __esModule: true, default: "Ionicons" }));
jest.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockLoaded = [];
jest.mock("react-native-webview", () => (mockLoaded.push("web"), { WebView: "RealWebView" }));
jest.mock("expo-video", () => (mockLoaded.push("video"), { VideoView: "RealVideo", useVideoPlayer: () => ({}) }), { virtual: true });

import AppWebView from "../react/WebPart.js";
import AppVideo from "../react/VideoPart.js";
import { swipedDown, turnOf } from "../react/turned.js";
import { bringApp, setAppOpener } from "../activeApp.js";
import { cleanHeaders, cleanPageSource, cleanVideoSettings, cleanVideoSource, mayLoad } from "../react/mediaSource.js";
import { withoutGuarded } from "../native/nativeBridge.js";

const uri = "https://example.com/a";

test("without the internet permission nothing is loaded, not even the app's own html", () => {
  for (const source of [{ uri }, { html: "<img src='https://example.com/x.png'>" }]) {
    const el = AppWebView({ source, allowNet: false });
    expect(el.type.name).toBe("Note"); // only words
  }
  expect(AppVideo({ source: uri, load: 1, allowNet: false }).type.name).toBe("Note");
  expect(AppVideo({ source: uri, load: 1 }).type.name).toBe("Note");
  expect(mockLoaded).toEqual([]);
  // With it, they are.
  expect(AppWebView({ source: { uri }, allowNet: true }).props.WebView).toBe("RealWebView");
  expect(AppVideo({ source: uri, load: 1, allowNet: true }).props.source).toEqual({ uri });
});

test("only https is loaded", () => {
  for (const bad of ["http://example.com/a", "file:///a", "javascript:alert(1)", "https://", "", null, 5]) {
    expect(cleanVideoSource(bad)).toBeNull();
    expect(cleanVideoSource({ uri: bad })).toBeNull();
    expect(cleanPageSource({ uri: bad })).toBeNull();
    expect(AppWebView({ source: { uri: bad }, allowNet: true }).type.name).toBe("Note");
  }
  expect(cleanPageSource({ html: "<b>x</b>", baseUrl: "file:///" })).toEqual({ html: "<b>x</b>" });
  expect(cleanPageSource({ html: "<b>x</b>", baseUrl: uri })).toEqual({ html: "<b>x</b>", baseUrl: uri });
  expect(["https://a.com/", "about:blank", "about:srcdoc", "data:text/html,x", "http://a.com/", "file:///etc", "tel:1", "itms-apps://x"].map(mayLoad)).toEqual([
    true, true, true, true, false, false, false, false,
  ]);
});

test("headers are plain text and can't carry another one", () => {
  expect(cleanHeaders({ "Bad Name": "x", A: "1\r\nB: 2", C: 3, D: null })).toEqual({ C: "3" });
  expect(cleanVideoSource({ uri, headers: { Authorization: "T" }, contentType: "hls", metadata: { title: "One", artwork: "file:///x" } })).toEqual({
    uri, headers: { Authorization: "T" }, contentType: "hls", metadata: { title: "One", artist: undefined },
  });
});

test("the player's settings stay where the phone's player can go", () => {
  expect(cleanVideoSettings({})).toEqual({ loop: false, muted: false, volume: 1, playbackRate: 1, preservesPitch: true, timeUpdateEventInterval: 1 });
  expect(cleanVideoSettings({ volume: 7, playbackRate: 99, interval: 0.01, preservesPitch: false, loop: true })).toEqual({
    loop: true, muted: false, volume: 1, playbackRate: 4, preservesPitch: false, timeUpdateEventInterval: 0.25,
  });
});

test("a build that adds the bare packages doesn't hand them to apps", () => {
  expect(Object.keys(withoutGuarded({ "expo-secure-store": {}, "react-native-webview": {}, "expo-video": {}, "react-native-maps": {} }))).toEqual(["react-native-maps"]);
});

test("how the phone is held: sideways to either side, upright, and nothing new while it lies flat", () => {
  expect(turnOf({ x: 0, y: -1 })).toBe(0);
  expect(turnOf({ x: -1, y: 0 })).toBe(90);
  expect(turnOf({ x: 1, y: 0.1 })).toBe(-90);
  for (const was of [0, 90, -90]) {
    expect(turnOf({ x: 0.05, y: 0.05 }, was)).toBe(was); // on a table
    expect(turnOf({ x: 0.65, y: -0.65 }, was)).toBe(was); // half way
    expect(turnOf({ x: 0, y: 1 }, was)).toBe(was); // upside down
  }
});

test("a swipe down is down as the picture stands, long, quick and straight", () => {
  const go = (dx, dy, turn, ms = 200) => swipedDown({ x: 200, y: 200, at: 0 }, { x: 200 + dx, y: 200 + dy, at: ms }, turn);
  expect([go(0, 120), go(-120, 0, 90), go(120, 0, -90)]).toEqual([true, true, true]);
  expect([go(0, -120), go(0, 40), go(110, 120), go(0, 120, 0, 2000), go(0, 120, 90), go(120, 0, 90)]).toEqual([false, false, false, false, false, false]);
});

test("a floating video brings its own app back", () => {
  setAppOpener(null);
  expect(bringApp("a")).toBe(false);
  const opened = [];
  setAppOpener((id) => opened.push(id));
  expect([bringApp("a"), bringApp(null)]).toEqual([true, false]);
  expect(opened).toEqual(["a"]);
  setAppOpener(null);
});
