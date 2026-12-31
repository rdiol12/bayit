/** The colour an app gives the strip of the clock: what it has right under it. */
jest.mock("react-native", () => ({
  processColor: (c) => {
    if (c === "white") return 0xffffffff;
    if (c === "transparent") return 0;
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) return ((0xff << 24) | parseInt(m[1], 16)) >>> 0;
    const a = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(String(c).replace(/\s/g, ""));
    return a ? ((Math.round(a[4] * 255) << 24) | (a[1] << 16) | (a[2] << 8) | +a[3]) >>> 0 : undefined;
  },
}));
import { edgeColors, isDark } from "../react/edgeColors.js";

const n = (type, style, children = [], props = {}) => ({ id: type, type, props: { ...props, style }, children });
const top = (...tree) => edgeColors(tree).top;
const DARK = "#101218";

test("the app's background, through the boxes that hold it", () => {
  expect(top(n("View", { flex: 1, backgroundColor: DARK }))).toBe(DARK);
  expect(top(n("View", { flex: 1 }, [n("View", [{ flex: 1 }, { backgroundColor: DARK }], ["text"])]))).toBe(DARK);
  expect(top(n("ScrollView", { flex: 1, backgroundColor: DARK }, [n("View", { backgroundColor: "white" })]))).toBe(DARK);
  expect(top(n("ScrollView", undefined, [], { contentContainerStyle: { backgroundColor: DARK } }))).toBe(DARK);
  // Nothing of its own, or a colour that shows what is behind it: בית's.
  expect(top(n("View", { flex: 1 }, [n("Text", {})]))).toBeNull();
  expect(top(n("View", { backgroundColor: "rgba(0,0,0,0.5)" }))).toBeNull();
  expect(top("text", n("View", { backgroundColor: DARK }))).toBeNull();
  expect(edgeColors(null)).toEqual({ top: null, bottom: null });
});

test("a header that lies along the top gives its own colour, a card inside the page doesn't", () => {
  const page = (style, child) => n("View", { flex: 1, backgroundColor: "white", ...style }, [child, n("View", { flex: 1, backgroundColor: "#00ff00" })]);
  const header = (style) => n("View", { height: 50, backgroundColor: DARK, ...style });
  expect(edgeColors([page({}, header())])).toEqual({ top: DARK, bottom: "white" });
  expect(top(page({ padding: 16 }, header()))).toBe("white");
  expect(top(page({}, header({ marginTop: 8 })))).toBe("white");
  expect(top(page({}, header({ borderRadius: 12 })))).toBe("white");
  expect(top(page({ flexDirection: "row" }, header()))).toBe("white");
  expect(top(page({ justifyContent: "center" }, header()))).toBe("white");
  expect(top(page({ alignItems: "center" }, header()))).toBe("white");
  expect(top(page({ alignItems: "center" }, header({ width: "100%" })))).toBe(DARK);
});

test("a gradient gives the colour it has at the top", () => {
  const g = (props) => n("LinearGradient", { flex: 1 }, [], { colors: ["#111111", "#eeeeee"], ...props });
  expect(edgeColors([g()])).toEqual({ top: "#111111", bottom: "#eeeeee" });
  expect(top(g({ start: { x: 0, y: 1 }, end: { x: 0, y: 0 } }))).toBe("#eeeeee");
});

test("the screen on top of a stack, and what covers the whole screen", () => {
  const screen = (role, color, kids) => n("StackScreen", { backgroundColor: color }, kids, { role });
  expect(top(n("StackHost", {}, [screen("under", "white"), screen("top", DARK)]))).toBe(DARK);
  const over = n("View", { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "#000000" });
  expect(top(n("View", { flex: 1, backgroundColor: DARK }, [n("Text", {}), over]))).toBe("#000000");
  const corner = n("View", { position: "absolute", top: 0, right: 0, width: 40, backgroundColor: "white" });
  expect(top(n("View", { flex: 1, backgroundColor: DARK }, [corner]))).toBe(DARK);
  // A closed or open sheet has a window of its own.
  expect(top(n("View", { flex: 1, backgroundColor: DARK }, [n("Modal", {}, [over])]))).toBe(DARK);
});

test("white is read on dark colours, black on light ones", () => {
  expect([DARK, "#3E8ED0", "#000000"].map(isDark)).toEqual([true, true, true]);
  expect(["white", "#F1F4F7", "#FFB454", null, "transparent"].map(isDark)).toEqual([false, false, false, false, true]);
});
