/**
 * For tests only: the sandbox's own session (the one the phone runs), in Node.
 * answer(kind, args) is what the phone would say to a request of the app.
 */
import { SANDBOX_HTML, LANG_SOURCES } from "../src/bayit/engine/scripts/sandboxHtml.js";
import { treeKeeper } from "../src/bayit/engine/react/treePatch.js";

export function openSession() {
  const src = SANDBOX_HTML.slice(SANDBOX_HTML.indexOf("function sessionMain()"), SANDBOX_HTML.indexOf("  var sessionUrls"));
  const keeper = treeKeeper();
  const s = { out: [], answer: async () => null };
  const send = (data) => globalThis.onmessage({ data });
  globalThis.self = globalThis;
  globalThis.location = { href: "file:///sandbox" };
  globalThis.__sandboxLangs = {};
  globalThis.__installLang = (lang) => {
    if (!globalThis.__sandboxLangs[lang] && LANG_SOURCES[lang]) (0, eval)(LANG_SOURCES[lang]);
  };
  globalThis.postMessage = (m) => {
    keeper.take(m);
    const msg = JSON.parse(JSON.stringify(m));
    s.out.push(msg);
    if (msg.type !== "request") return;
    Promise.resolve()
      .then(() => s.answer(msg.kind, msg.args))
      .then((value) => send({ type: "response", rid: msg.rid, ok: true, value: value === undefined ? null : value }), (e) => send({ type: "response", rid: msg.rid, ok: false, error: String(e.message || e) }));
  };
  // eslint-disable-next-line no-new-func
  new Function(`${src}; sessionMain();`)();
  s.wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
  s.start = (code, extra = {}) => {
    s.out = [];
    send({ type: "start", code, data: {}, appStore: {}, modules: [], os: "ios", window: { width: 390, height: 844 }, ...extra });
  };
  s.stop = () => send({ type: "stop" });
  s.tree = () => keeper.tree() || [];
  s.texts = (nodes = s.tree()) => nodes.flatMap((x) => (typeof x === "string" ? [x] : s.texts(x.children || [])));
  s.find = (pred, nodes = s.tree()) => {
    for (const x of nodes) {
      if (!x || typeof x !== "object") continue;
      const hit = pred(x) ? x : s.find(pred, x.children || []);
      if (hit) return hit;
    }
    return null;
  };
  s.press = (id, event = "onPress", ...args) => {
    const n = s.find((x) => x.props?.testID === id);
    if (!n) throw new Error(`nothing with testID ${id}`);
    send({ type: "event", h: `${n.id}:${event}`, args });
  };
  s.errors = () => s.out.filter((m) => m.type === "error").map((m) => m.error);
  return s;
}
