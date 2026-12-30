/**
 * The "קורסים" example against a small stand-in server: signing in, waiting
 * for approval, a course, a lesson playing, and what is kept on the phone.
 * @jest-environment node
 */
import { SANDBOX_HTML, LANG_SOURCES } from "../scripts/sandboxHtml.js";
import { EXAMPLE_APPS } from "../examples.generated.js";
import { treeKeeper } from "../react/treePatch.js";

const src = SANDBOX_HTML.slice(SANDBOX_HTML.indexOf("function sessionMain()"), SANDBOX_HTML.indexOf("  var sessionUrls"));
const app = EXAMPLE_APPS.find((e) => e.id === "courses");
const TOKEN = "t0k3n";
const lesson = (n) => ({ Id: `lesson${n}`, Name: `Lesson ${n}`, Type: "Episode", SeriesName: "Networks", SeriesId: "course", SeasonId: "subject", RunTimeTicks: 6e9, UserData: { PlaybackPositionTicks: n === 1 ? 9e8 : 0 } });

let state;
let calls;
function server(method, path, headers, body) {
  if (path === "/System/Info/Public") return [200, { Id: "x" }];
  if (path === "/Users/AuthenticateByName") return body.Pw === "right" ? [200, { AccessToken: TOKEN, User: { Id: "user" } }] : [401];
  if (!headers.Authorization.includes(`Token="${TOKEN}"`)) return [401];
  if (path === "/device/status") return [200, { state, admin: true }];
  if (state !== "ok") return [403, { error: "wait" }];
  if (path === "/device/list") return [200, { me: "a", list: [{ key: "a", state: "ok", name: "iPhone", app: "Bayit", id: "1", ip: "1.1.1.1", at: 1 }, { key: "b", state: "wait", name: "TV", app: "TV app", id: "2", ip: "2.2.2.2", at: 2 }] }];
  if (path.startsWith("/Items?")) return [200, { Items: [{ Id: "course", Name: "Networks", RecursiveItemCount: 2, UserData: { UnplayedItemCount: 1 } }] }];
  if (path.startsWith("/UserItems/Resume") || path.startsWith("/Shows/NextUp")) return [200, { Items: [] }];
  if (path.startsWith("/Shows/course/Seasons")) return [200, { Items: [{ Id: "subject", Name: "Basics", ChildCount: 2 }] }];
  if (path.startsWith("/Shows/course/Episodes")) return [200, { Items: [lesson(1), lesson(2)] }];
  if (path.includes("/PlaybackInfo")) return [200, { PlaySessionId: "p", MediaSources: [{ Id: "m", Container: "mp4", SupportsDirectPlay: true }] }];
  if (path.startsWith("/Sessions/Playing")) return [204];
  return [404]; // a course with no files
}

let out;
let kept;
let store;
let keeper;
let saveFetch;
const send = (m) => globalThis.onmessage({ data: m });
const answer = ({ kind, args }) => {
  if (kind === "fetch") {
    expect(args.url.startsWith("https://watch.example.com/")).toBe(true);
    const path = args.url.slice("https://watch.example.com".length);
    calls.push([args.method, path, args.body && JSON.parse(args.body)]);
    const [status, json] = server(args.method, path, args.headers, args.body && JSON.parse(args.body));
    return { status, url: args.url, headers: {}, text: json ? JSON.stringify(json) : "" };
  }
  if (kind === "secrets") {
    if (args.op === "set") kept[args.name] = args.value;
    if (args.op === "remove") delete kept[args.name];
    return args.op === "get" ? kept[args.name] ?? null : true;
  }
  if (kind === "badge") return calls.push(["badge", args.value]);
  return null;
};

beforeAll(() => {
  saveFetch = globalThis.fetch;
  globalThis.self = globalThis;
  globalThis.location = { href: "file:///sandbox" };
  globalThis.__sandboxLangs = {};
  globalThis.__installLang = (lang) => {
    if (!globalThis.__sandboxLangs[lang]) (0, eval)(LANG_SOURCES[lang]);
  };
  globalThis.postMessage = (msg) => {
    const m = JSON.parse(JSON.stringify(msg));
    keeper.take(m);
    out.push(m);
    if (m.type === "store") store = m.appStore;
    if (m.type === "request") Promise.resolve().then(() => send({ type: "response", rid: m.rid, ok: true, value: answer(m) }));
  };
  // eslint-disable-next-line no-new-func
  new Function(`${src}; sessionMain();`)();
});
afterAll(() => {
  globalThis.fetch = saveFetch;
});

const onScreen = (nodes, pred, found = []) => {
  for (const n of nodes || []) {
    if (!n || typeof n !== "object") continue;
    if ((n.type === "StackScreen" && n.props.role !== "top") || (n.type === "Modal" && !n.props.visible)) continue;
    if (pred(n)) found.push(n);
    onScreen(n.children, pred, found);
  }
  return found;
};
const words = (n) => (typeof n === "string" ? n : (n.children || []).map(words).join(""));
const text = () => onScreen(keeper.tree(), (n) => n.type === "Text").map(words).join("\n");
const until = async (what, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    const v = what();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`not on the screen: ${what}\n${text()}`);
};
const sees = (t) => until(() => text().includes(t));
const press = async (t) => {
  const b = await until(() => onScreen(keeper.tree(), (n) => n.events?.includes("onPress") && (n.props.accessibilityLabel === t || words(n).includes(t)))[0]);
  send({ type: "event", h: `${b.id}:onPress`, args: [{}] });
};
const type = async (label, value) => {
  const f = await until(() => onScreen(keeper.tree(), (n) => n.type === "TextInput" && n.props.accessibilityLabel === label)[0]);
  send({ type: "event", h: `${f.id}:onChangeText`, args: [value] });
  await new Promise((r) => setTimeout(r, 30));
};
const open = () => {
  out = [];
  calls = [];
  keeper = treeKeeper();
  const [main, ...rest] = app.files;
  send({ type: "start", code: main.text, data: {}, appStore: store, rtl: true, os: "ios", modules: rest.map((f) => ({ name: f.name.replace(/\.\w+$/, ""), lang: "jsx", code: f.text })) });
};
const video = () => onScreen(keeper.tree(), (n) => n.type === "Video")[0];

beforeEach(() => {
  kept = {};
  store = {};
  state = "ok";
});
afterEach(() => send({ type: "stop" }));

const signIn = async (password = "right") => {
  await type("כתובת השרת", "watch.example.com/");
  await type("שם משתמש", "me");
  await type("סיסמה", password);
  await press("כניסה");
};

test("a wrong password says so, and the right one keeps the sign-in only in the secrets", async () => {
  open();
  await signIn("wrong");
  await sees("שם המשתמש או הסיסמה לא נכונים");
  await type("סיסמה", "right");
  await press("כניסה");
  await sees("Networks");
  await until(() => kept.session);
  expect(kept.token).toBe(TOKEN);
  expect(JSON.stringify([store, kept.session])).not.toContain(TOKEN);
  expect(JSON.stringify([store, kept])).not.toContain("right");
  await until(() => calls.some((c) => c[0] === "badge" && c[1] === 1));
  expect(out.filter((m) => m.type === "error")).toEqual([]);
});

test("a phone that isn't approved waits, and never asks for the courses", async () => {
  state = "wait";
  open();
  await signIn();
  await sees("מחכה לאישור שלך");
  expect(calls.some((c) => String(c[1]).startsWith("/Items"))).toBe(false);
});

test("a lesson starts where it stopped, and the server hears how far it got", async () => {
  kept = { token: TOKEN, session: JSON.stringify({ server: "https://watch.example.com", device: "d", user: "user" }) };
  open();
  await press("Networks");
  await press("Basics");
  await press("Lesson 1");
  const v = await until(video);
  expect(v.props.source.uri).toContain("/Videos/lesson1/stream.mp4?static=true");
  expect(v.props.source.uri).not.toContain(TOKEN);
  expect(v.props.source.headers.Authorization).toContain(TOKEN);
  expect(v.props.startAt).toBe(90);
  send({ type: "event", h: `${v.id}:onProgress`, args: [{ position: 95, duration: 600, playing: true }] });
  await press("השיעור הבא");
  await until(() => video()?.props.source.uri.includes("lesson2"));
  const told = calls.filter((c) => String(c[1]).startsWith("/Sessions/Playing"));
  expect(told.map((c) => [c[1], c[2].ItemId, c[2].PositionTicks / 1e7])).toEqual([
    ["/Sessions/Playing", "lesson1", 95],
    ["/Sessions/Playing/Stopped", "lesson1", 95],
  ]);
  expect(out.filter((m) => m.type === "error")).toEqual([]);
});
