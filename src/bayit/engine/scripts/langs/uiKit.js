/**
 * Whole apps in Python, Lua and Ruby. The language runs in the app's own
 * worker, next to React: its view() gives a tree of parts (plain data, with
 * a number in place of every function), this file draws the tree with the
 * same components React apps use, and a tap calls the function back in the
 * language. After each call the screen is asked for again, so an app only
 * keeps its values in variables.
 *
 * self.__uiKit({ React, rn, kit, api, require, report, lang, code, modules, extras }) → App
 * A language registers self.__uiLangs[lang] = function (host) → Promise of
 *   { view() → JSON text, call(id, argsJson) → nothing or a promise }
 * host: { code, modules, extras, call(name, argsJson), names, print, redraw }.
 *
 * Kept as text (see adapters.js): no backticks and no dollar-brace inside.
 */
const UI = String.raw`
(function () {
  self.__uiLangs = self.__uiLangs || {};
  // The parts every language has by name. Any other name is one of React Native's
  // components, and "package:Name" is a component of a package.
  var NAMES = ["Screen", "Column", "Row", "Scroll", "List", "Card", "Text", "Button", "Input", "Image", "Icon", "Switch", "Slider", "Picker", "DatePicker",
    "Sheet", "Spacer", "Divider", "Loading", "Pressable", "Canvas", "Rect", "Circle", "Ellipse", "Path", "Line", "Polyline", "Polygon", "Label",
    "BarChart", "LineChart", "ProgressRing", "Map", "Web", "Video", "Gradient"];
  var ALIAS = { size: "fontSize", background: "backgroundColor", radius: "borderRadius", paddingX: "paddingHorizontal", paddingY: "paddingVertical", marginX: "marginHorizontal", marginY: "marginVertical", weight: "fontWeight", justify: "justifyContent", wrap: "flexWrap" };
  var STYLE = {};
  ("color fontSize fontWeight fontStyle fontFamily lineHeight letterSpacing textAlign textDecorationLine backgroundColor borderRadius borderTopLeftRadius borderTopRightRadius borderBottomLeftRadius borderBottomRightRadius " +
   "borderWidth borderColor borderStyle borderTopWidth borderBottomWidth borderLeftWidth borderRightWidth padding paddingHorizontal paddingVertical paddingTop paddingBottom paddingLeft paddingRight " +
   "margin marginHorizontal marginVertical marginTop marginBottom marginLeft marginRight width height minWidth minHeight maxWidth maxHeight flex flexGrow flexShrink flexBasis flexWrap flexDirection gap rowGap columnGap " +
   "alignItems alignSelf alignContent justifyContent position top bottom left right zIndex opacity overflow transform aspectRatio shadowColor shadowOpacity shadowRadius shadowOffset elevation display"
  ).split(" ").forEach(function (k) { STYLE[k] = 1; });
  var FLEX = { start: "flex-start", end: "flex-end", between: "space-between", around: "space-around", evenly: "space-evenly" };
  function camel(k) { return k.replace(/_([a-z0-9])/g, function (_, c) { return c.toUpperCase(); }); }

  self.__uiKit = function (o) {
    var React = o.React, h = React.createElement, rn = o.rn, api = o.api;
    var live = null;       // the language, once it is up
    var failed = null;
    var redraw = function () {};
    var asked = false;
    function again() { if (asked) return; asked = true; Promise.resolve().then(function () { asked = false; redraw(); }); }

    // ---- what the language can ask for: "haptic", "device.location", "expo-battery:getBatteryLevelAsync" ----
    var timers = {};
    var OWN = {
      redraw: function () { again(); },
      every: function (ms, f) { var id = setInterval(function () { run(f, []); }, Math.max(16, Number(ms) || 1000)); timers[id] = 1; return Number(id); },
      after: function (ms, f) { var id = setTimeout(function () { delete timers[id]; run(f, []); }, Math.max(0, Number(ms) || 0)); timers[id] = 1; return Number(id); },
      cancel: function (id) { clearInterval(id); clearTimeout(id); delete timers[id]; },
      wait: function (ms) { return new Promise(function (r) { setTimeout(r, Number(ms) || 0); }); },
      data: function () { return api.data; },
      window: function () { return rn.Dimensions.get("window"); },
      theme: function () { return rn.useColorScheme ? o.start.scheme || "light" : "light"; },
      os: function () { return o.start.os; },
      // The internet: { ok, status, text, json }.
      fetch: function (url, options) {
        return api.fetch(url, options || undefined).then(function (r) {
          return r.text().then(function (text) {
            var json = null;
            try { json = JSON.parse(text); } catch (e) {}
            return { ok: r.ok, status: r.status, text: text, json: json };
          });
        });
      },
      sql: function (sql, params) { return /^\s*(select|with|pragma)\b/i.test(sql) ? o.db.all(sql, params || []) : o.db.run(sql, params || []); },
    };
    function find(name) {
      if (OWN[name]) return [OWN, OWN[name]];
      var colon = name.lastIndexOf(":");
      var root = api;
      var path = name;
      if (colon > 0) {
        root = o.require(name.slice(0, colon));
        path = name.slice(colon + 1);
      }
      var parts = path.split(".");
      var at = root;
      // open_url is openUrl, for languages that write names so.
      var key = function (x, k) { return x == null || x[k] !== undefined ? k : camel(k); };
      for (var i = 0; i < parts.length - 1; i++) at = at == null ? at : at[key(at, parts[i])];
      var last = key(at, parts[parts.length - 1]);
      var v = at == null ? undefined : at[last];
      if (v === undefined && root && root.default && root !== api) { at = root.default; last = key(at, parts[parts.length - 1]); v = at[last]; if (last === "default") { at = root; v = root.default; } }
      if (v === undefined) throw new Error("אין " + name.replace(":", "."));
      return [at, v];
    }
    function json(v) {
      if (v === undefined || typeof v === "function") return null;
      try { var s = JSON.stringify(v); return s === undefined ? null : s; } catch (e) { return JSON.stringify(String(v)); }
    }
    function revive(v) {
      if (!v || typeof v !== "object") return v;
      if (typeof v.$f === "number") return function () { return run(v.$f, [].slice.call(arguments)); };
      if (Array.isArray(v)) return v.map(revive);
      var out = {};
      for (var k in v) out[k] = revive(v[k]);
      return out;
    }
    function call(name, argsJson) {
      var args = JSON.parse(argsJson || "[]");
      if (name !== "every" && name !== "after") args = args.map(revive);
      else args = [args[0], args[1] && args[1].$f];
      var f = find(String(name));
      if (typeof f[1] !== "function") return json(f[1]);
      var r = f[1].apply(f[0], args);
      return r && typeof r.then === "function" ? Promise.resolve(r).then(json) : json(r);
    }
    // Calls a function of the language, then asks for the screen again.
    function run(id, args) {
      if (!live) return undefined;
      var r;
      try { r = live.call(id, json(args.map(plainArg)) || "[]"); } catch (e) { o.report(e, "event"); return undefined; }
      again();
      if (r && typeof r.then === "function") r.then(again, function (e) { o.report(e, "event"); again(); });
      return undefined;
    }
    function plainArg(a) {
      if (!a || typeof a !== "object") return a === undefined ? null : a;
      if (a.nativeEvent) {
        var n = a.nativeEvent;
        return n.text !== undefined ? n.text : n.locationX !== undefined ? { x: n.locationX, y: n.locationY, page_x: n.pageX, page_y: n.pageY } : n.contentOffset ? n.contentOffset : n.layout ? n.layout : {};
      }
      return a;
    }

    // A web app is a page of its own, with the same calls.
    if (o.lang === "html") {
      var page = self.__webApp({ React: React, api: api, code: o.code, modules: o.modules, require: o.require, report: o.report, call: call });
      page.back = function () { return false; };
      page.changed = function () {};
      return page;
    }

    // ---- a part of the language's tree as a React element ----
    function props(p) {
      var out = {}, style = {};
      for (var k0 in p || {}) {
        var v = p[k0];
        if (v === null || v === undefined) continue;
        var k = camel(k0);
        if (k === "style") { Object.assign(style, props(v).style, {}); continue; }
        if (k === "bold") { if (v) style.fontWeight = "700"; continue; }
        if (k === "italic") { if (v) style.fontStyle = "italic"; continue; }
        if (k === "center") { if (v) { style.alignItems = "center"; style.justifyContent = "center"; style.textAlign = "center"; } continue; }
        if (k === "border" && typeof v === "string") { style.borderWidth = 1; style.borderColor = v; continue; }
        if (k === "border") { style.borderWidth = v; continue; }
        if (k === "align") { style.alignItems = FLEX[v] || v; style.textAlign = v === "start" ? "left" : v === "end" ? "right" : v; continue; }
        k = ALIAS[k] || k;
        v = revive(v);
        if (typeof v === "function" && /^on(Press|LongPress|PressIn|PressOut|Close|Refresh|Submit|End|Focus|Blur|EndReached)$/.test(k)) v = (function (f) { return function () { f(); }; })(v);
        if (STYLE[k]) style[k] = k === "justifyContent" ? FLEX[v] || v : k === "fontWeight" ? String(v) : k === "flexWrap" && typeof v === "boolean" ? (v ? "wrap" : "nowrap") : v;
        else out[k] = v;
      }
      out.style = style;
      return out;
    }
    var accent = "#007AFF";
    var dark = o.start.scheme === "dark";
    var ink = dark ? "#FFFFFF" : "#111111", soft = "#8E8E93", paper = dark ? "#000000" : "#F2F2F7", card = dark ? "#1C1C1E" : "#FFFFFF", line = dark ? "#38383A" : "#D1D1D6";
    function without(p, keys) { var q = Object.assign({}, p); keys.forEach(function (k) { delete q[k]; }); return q; }
    function words(kids) { return kids.filter(function (k) { return k !== null && k !== undefined && k !== false; }).join(""); }
    var backs = [];
    function BackOn(p) {
      var last = React.useRef(p.back);
      last.current = p.back;
      React.useEffect(function () {
        var f = function () { last.current(); return true; };
        backs.push(f);
        return function () { backs.splice(backs.indexOf(f), 1); };
      }, []);
      return null;
    }
    var S = function (n) { return o.require("salaryapp")[n]; };
    var MAKE = {
      Screen: function (p, kids) {
        var head = p.title || p.onBack
          ? h("View", { style: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 6 } },
              p.onBack ? h("Pressable", { onPress: p.onBack, hitSlop: 12, testID: "back" }, h(S("Icon"), { name: o.start.rtl ? "chevron-forward" : "chevron-back", size: 26, color: accent })) : null,
              h("Text", { style: { fontSize: p.onBack ? 20 : 32, fontWeight: "800", color: ink, flex: 1 } }, p.title || ""))
          : null;
        var body = p.scroll === false
          ? h("View", { style: Object.assign({ flex: 1, padding: 20, gap: 12 }, p.style) }, kids)
          : h("ScrollView", { style: { flex: 1 }, contentContainerStyle: Object.assign({ padding: 20, gap: 12 }, p.style), keyboardShouldPersistTaps: "handled" }, kids);
        return h("View", { style: { flex: 1, backgroundColor: p.style.backgroundColor || paper } }, p.onBack ? h(BackOn, { back: p.onBack }) : null, head, body);
      },
      Column: function (p, kids) { p.style = Object.assign({ gap: 8 }, p.style); return h("View", p, kids); },
      Row: function (p, kids) { p.style = Object.assign({ flexDirection: "row", alignItems: "center", gap: 8 }, p.style); return h("View", p, kids); },
      Scroll: function (p, kids) { var q = without(p, ["style"]); return h("ScrollView", Object.assign({ style: { flex: p.style.flex === undefined ? 1 : p.style.flex }, contentContainerStyle: Object.assign({ gap: 8 }, without(p.style, ["flex"])) }, q), kids); },
      List: function (p, kids) { return h(rn.FlatList, Object.assign({ data: kids, keyExtractor: function (_, i) { return String(i); }, renderItem: function (x) { return x.item; } }, without(p, ["style"]), { style: { flex: 1 }, contentContainerStyle: Object.assign({ gap: 8 }, p.style) })); },
      Card: function (p, kids) { p.style = Object.assign({ backgroundColor: card, borderRadius: 16, padding: 16, gap: 8 }, p.style); return h(p.onPress ? "Pressable" : "View", p, kids); },
      Text: function (p, kids) { p.style = Object.assign({ color: ink, fontSize: 17 }, without(p.style, ["alignItems"])); return h("Text", p, kids.map(function (k) { return k; })); },
      Button: function (p, kids) {
        var plain = p.kind === "plain", s = p.style;
        var on = p.disabled ? { opacity: 0.4 } : null;
        return h("Pressable", Object.assign({}, without(p, ["style", "kind", "icon"]), { style: Object.assign({ backgroundColor: plain ? "transparent" : accent, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 }, without(s, ["color", "fontSize", "fontWeight"]), on) }),
          p.icon ? h(S("Icon"), { name: p.icon, size: 20, color: s.color || (plain ? accent : "#FFFFFF") }) : null,
          h("Text", { style: { color: s.color || (plain ? accent : "#FFFFFF"), fontSize: s.fontSize || 17, fontWeight: s.fontWeight || "600" } }, words(kids)));
      },
      Input: function (p, kids) {
        var change = p.onChange || p.onChangeText;
        var q = without(p, ["onChange", "onSubmit", "style", "password", "lines", "keyboard"]);
        if (p.password) q.secureTextEntry = true;
        if (p.lines > 1) { q.multiline = true; q.numberOfLines = p.lines; }
        if (p.keyboard) q.keyboardType = p.keyboard === "number" ? "decimal-pad" : p.keyboard;
        if (q.value !== undefined) q.value = String(q.value);
        return h("TextInput", Object.assign(q, { onChangeText: change, onSubmitEditing: p.onSubmit, placeholderTextColor: soft, style: Object.assign({ color: ink, fontSize: 17, borderWidth: 1, borderColor: line, borderRadius: 12, padding: 12, backgroundColor: card }, p.style) }));
      },
      Image: function (p, kids) { var src = p.source || p.src || kids[0]; return h("Image", Object.assign({}, without(p, ["src"]), { source: typeof src === "string" ? { uri: src } : src, style: Object.assign({ width: 100, height: 100 }, p.style) })); },
      Icon: function (p, kids) { return h(S("Icon"), { name: p.name || kids[0], size: p.style.fontSize || 24, color: p.style.color || ink, style: without(p.style, ["fontSize", "color"]) }); },
      Switch: function (p) { return h("Switch", Object.assign({}, p, { value: !!p.value, onValueChange: p.onChange })); },
      Slider: function (p) { return h(o.require("@react-native-community/slider").default || "Slider", Object.assign({}, without(p, ["min", "max", "onChange"]), { minimumValue: p.min === undefined ? 0 : p.min, maximumValue: p.max === undefined ? 1 : p.max, onValueChange: p.onChange, style: Object.assign({ height: 40 }, p.style) })); },
      // items: ["a", "b"] or [{ label, value }]. A row of choices.
      Picker: function (p) {
        return h("View", { style: Object.assign({ flexDirection: "row", flexWrap: "wrap", gap: 6 }, p.style) }, (p.items || []).map(function (it, i) {
          var v = it && typeof it === "object" ? it.value : it, l = it && typeof it === "object" ? it.label : it, on = v === p.value;
          return h("Pressable", { key: i, testID: p.testID ? p.testID + "-" + i : undefined, onPress: function () { if (p.onChange) p.onChange(v); }, style: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 18, backgroundColor: on ? accent : card } },
            h("Text", { style: { color: on ? "#FFFFFF" : ink, fontSize: 15, fontWeight: "600" } }, String(l)));
        }));
      },
      DatePicker: function (p) { return h(S("DatePicker"), p); },
      Sheet: function (p, kids) { return h(S("BottomSheet"), Object.assign({}, p, { visible: p.visible !== false && p.open !== false, onClose: p.onClose }), h("View", { style: { padding: 20, gap: 12 } }, kids)); },
      Spacer: function (p) { return h("View", { style: Object.assign({ flex: p.style.height || p.style.width ? undefined : 1 }, p.style) }); },
      Divider: function (p) { return h("View", { style: Object.assign({ height: 1, backgroundColor: line }, p.style) }); },
      Loading: function (p) { return h("ActivityIndicator", { size: p.big ? "large" : "small", color: p.style.color, style: p.style }); },
      Pressable: function (p, kids) { return h("Pressable", p, kids); },
      // Shapes: Canvas(Rect(x, y, width, height, fill), Circle(cx, cy, r, fill)...), on_touch({ x, y, phase }).
      Canvas: function (p, kids) {
        var w = p.style.width || rn.Dimensions.get("window").width - 40, ht = p.style.height || 300;
        var svg = h("Svg", { width: w, height: ht }, kids);
        var box = Object.assign({ width: w, height: ht, overflow: "hidden" }, p.style);
        if (!p.onTouch) return h("View", { style: box }, svg);
        var on = function (phase) { return function (e) { var n = e.nativeEvent || e; p.onTouch({ x: n.locationX, y: n.locationY, phase: phase }); }; };
        var yes = function () { return true; };
        return h("View", { style: box, testID: p.testID, onStartShouldSetResponder: yes, onMoveShouldSetResponder: yes, onResponderGrant: on("start"), onResponderMove: on("move"), onResponderRelease: on("end") }, svg);
      },
      Label: function (p, kids) { return shape("SvgText", p, [words(kids)]); },
      BarChart: function (p) { return h(S("BarChart"), flat(p)); },
      LineChart: function (p) { return h(S("LineChart"), flat(p)); },
      ProgressRing: function (p, kids) { var q = flat(p); q.size = p.style.fontSize; return h(S("ProgressRing"), q, kids); },
      Map: function (p, kids) { return h(S("Map"), p, kids); },
      Web: function (p) { return h(o.require("react-native-webview").default, Object.assign({}, without(p, ["url", "html"]), { source: p.html ? { html: p.html } : { uri: p.url }, style: Object.assign({ height: 400 }, p.style) })); },
      Video: function (p) { return h(VideoPart, p); },
      Gradient: function (p, kids) { return h("LinearGradient", Object.assign({ colors: [accent, "#5AC8FA"] }, p), kids); },
    };
    function VideoPart(p) {
      var V = o.require("expo-video");
      var player = V.useVideoPlayer(p.url || p.source, function (x) { x.loop = !!p.loop; if (p.autoplay) x.play(); });
      return h(V.VideoView, { player: player, style: Object.assign({ height: 220 }, p.style) });
    }
    function flat(p) { return Object.assign({}, without(p, ["style"]), p.style); }
    function shape(type, p, kids) {
      var q = flat(p);
      if (type === "Rect" && q.borderRadius !== undefined) { q.rx = q.borderRadius; delete q.borderRadius; }
      if (q.color) { q.fill = q.color; delete q.color; }
      return h(type, q, kids);
    }
    ["Rect", "Circle", "Ellipse", "Path", "Line", "Polyline", "Polygon"].forEach(function (n) { MAKE[n] = function (p, kids) { return shape(n, p, kids); }; });

    function draw(node, key) {
      if (node === null || node === undefined || node === false || node === true) return null;
      if (typeof node === "string" || typeof node === "number") return node;
      if (Array.isArray(node)) return node.map(draw);
      if (typeof node !== "object" || !node.t) throw new Error("view() צריך להחזיר רכיבים, לא " + JSON.stringify(node).slice(0, 60));
      var p = props(node.p);
      if (p.id !== undefined) { p.testID = String(p.id); delete p.id; }
      var kids = (node.c || []).map(function (c, i) {
        var d = draw(c, i);
        // Text belongs in a Text part: a plain word in a Column gets one.
        if (typeof d === "string" || typeof d === "number") return HOLDS_TEXT[node.t] ? d : h("Text", { key: i, style: { color: ink, fontSize: 17 } }, String(d));
        return d;
      });
      var el;
      if (MAKE[node.t]) el = MAKE[node.t](p, kids);
      else if (node.t.indexOf(":") > 0) {
        var at = node.t.lastIndexOf(":"), m = o.require(node.t.slice(0, at)), n = node.t.slice(at + 1);
        var C = n === "default" ? m.default || m : m[n] || (m.default && m.default[n]);
        if (!C) throw new Error("אין " + n + " ב-" + node.t.slice(0, at));
        el = h(C, p, kids.length ? kids : undefined);
      } else el = h(rn[node.t] || node.t, p, kids.length ? kids : undefined);
      return p.key !== undefined || key === undefined ? el : React.cloneElement(el, { key: el.key || String(key) });
    }
    var HOLDS_TEXT = { Text: 1, Button: 1, Label: 1, Icon: 1, Image: 1 };

    var stopped = false;
    var up = Promise.resolve().then(function () {
      if (!self.__uiLangs[o.lang]) throw new Error("השפה " + o.lang + " לא זמינה בגרסה הזו");
      return self.__uiLangs[o.lang]({ code: o.code, modules: o.modules, paths: o.start.paths, extras: o.extras || {}, call: call, names: NAMES, print: function (s) { try { console.log(s); } catch (e) {} }, redraw: again,
        kind: function (name) { var v = find(name)[1]; return typeof v === "object" && v !== null && !Array.isArray(v) ? "object" : typeof v; }, fail: function (e) { o.report(e, "event"); again(); }, busy: o.busy || function () {} });
    }).then(function (l) { if (!stopped) live = l; }, function (e) { failed = e; o.report(e, "start"); }).then(function () { redraw(); });

    var last = null;
    function App() {
      var st = React.useState(0);
      React.useEffect(function () {
        redraw = function () { st[1](function (n) { return n + 1; }); };
        if (live || failed) redraw();
        return function () { redraw = function () {}; stopped = true; Object.keys(timers).forEach(function (t) { clearInterval(+t); clearTimeout(+t); }); };
      }, []);
      if (failed) return null;
      if (!live) return h("View", { style: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: paper } }, h("ActivityIndicator", { size: "large" }));
      try {
        var text = live.view();
        last = draw(JSON.parse(text === undefined || text === null ? "null" : text));
      } catch (e) {
        // The screen stays as it was, with the error under it.
        Promise.resolve().then(function () { o.report(e, "render"); });
      }
      return last;
    }
    App.ready = up;
    App.back = function () { var b = backs[backs.length - 1]; return b ? b() : false; };
    App.changed = again;
    return App;
  };
})();
`;

// ---- Python: "from ui import *", in the small Python and in the full one ----
const PY_UI = String.raw`
import json as _json
import _app
_fns = {}
_old = {}
_kept = {}
_n = [0]
class _El(dict):
    pass
def _fid(f, keep=False):
    _n[0] += 1
    (_kept if keep else _fns)[_n[0]] = f
    return {"$f": _n[0]}
def _plain(v, keep=False):
    if v is None or isinstance(v, (str, int, float, bool)):
        return v
    if isinstance(v, dict):
        return {str(k): _plain(x, keep) for k, x in v.items()}
    if callable(v):
        return _fid(v, keep)
    if isinstance(v, (list, tuple, set)) or hasattr(v, "__iter__"):
        return [_plain(x, keep) for x in v]
    if hasattr(v, "item"):
        return v.item()
    return str(v)
def _kids(args):
    out = []
    for a in args:
        if isinstance(a, (list, tuple)):
            out.extend(_kids(a))
        elif a is not None and not isinstance(a, bool):
            out.append(a if isinstance(a, (str, dict)) else str(a))
    return out
def Part(name, *children, **props):
    return _El(t=name, c=_kids(children), p=props)
def _part(name):
    def make(*children, **props):
        return Part(name, *children, **props)
    return make
#NAMES#
def BarChart(data=None, **p): return Part("BarChart", data=data or [], **p)
def LineChart(data=None, **p): return Part("LineChart", data=data or [], **p)

def _answer(r):
    if r is None:
        return None
    if r[:1] == "!":
        raise RuntimeError(r[1:])
    return _json.loads(r)
async def _later(p):
    return _answer(await p)
def _call(name, *args):
    r = _app.call(name, _json.dumps([_plain(a, True) for a in args]))
    if r is None or isinstance(r, str):
        return _answer(r)
    return _later(r)
class _Names:
    # app.haptic(), app.store.get("x"), app.device.location(): the names of api (open_url is openUrl).
    def __init__(self, path):
        self._path = path
    def __getattr__(self, name):
        if name.startswith("__"):
            raise AttributeError(name)
        return _Names(self._path + ("" if self._path == "" or self._path.endswith(":") else ".") + name)
    def __call__(self, *args):
        return _call(self._path, *args)
class _App(_Names):
    def __init__(self):
        self._path = ""
    @property
    def data(self): return _call("data")
    @property
    def window(self): return _call("window")
    @property
    def os(self): return _call("os")
    @property
    def dark(self): return _call("theme") == "dark"
app = _App()
class store:
    @staticmethod
    def get(key, default=None):
        v = _call("store.get", key)
        return default if v is None else v
    @staticmethod
    def set(key, value): _call("store.set", key, value)
    @staticmethod
    def remove(key): _call("store.remove", key)
def use(package):
    """A phone package or one from npm: await use("expo-battery").getBatteryLevelAsync()"""
    return _Names(package + ":")
def _view(f):
    global _fns, _old
    _old = _fns
    _fns = {}
    v = f()
    return _json.dumps(_plain(v))
def _find(i):
    return _fns.get(i) or _old.get(i) or _kept.get(i)
def _run(i, args):
    f = _find(i)
    if f is None:
        return None
    args = _json.loads(args)
    return f(*args)
`;

const PY_DRIVER = String.raw`
(function () {
  // Works with both Pythons: they have the same runPython, globals and FS.
  self.__pyUi = function (py, host, fix) {
    var src = PY_UI_SRC.replace("#NAMES#", host.names.map(function (n) { return n + ' = _part("' + n + '")'; }).join("\n"));
    // A JavaScript error must not pass through Python's own frames: it goes in as text, and is raised there.
    var said = function (e) { return "!" + String((e && e.message) || e); };
    py.registerJsModule("_app", { call: function (name, args) {
      var r;
      try { r = host.call(name, args); } catch (e) { return said(e); }
      if (r && typeof r.then === "function") return r.then(function (v) { return v === undefined ? null : v; }, said);
      return r === undefined ? null : r;
    } });
    var dir = "/lib";
    try { py.FS.mkdir(dir); } catch (e) {}
    py.FS.writeFile(dir + "/ui.py", src);
    // A project's files keep their folders: "from game.board import Board".
    var paths = (host.paths && host.paths.files) || {};
    var top = String(paths[""] || "").split("/").slice(0, -1).join("/");
    (host.modules || []).forEach(function (m) {
      if (!m || m.lang !== "python" || m.name === "ui") return;
      var p = paths[m.name] || m.name + ".py";
      if (top && p.indexOf(top + "/") === 0) p = p.slice(top.length + 1);
      p.split("/").slice(0, -1).reduce(function (at, d) { try { py.FS.mkdir(at + "/" + d); } catch (e) {} return at + "/" + d; }, dir);
      host.files[p] = m.name;
      py.FS.writeFile(dir + "/" + p, String(m.code || ""));
    });
    py.runPython("import sys\nif '/lib' not in sys.path: sys.path.insert(0, '/lib')\nimport ui as __ui");
    try {
      // Compiled with a name of its own, so errors say which line of the app.
      py.globals.set("__src", String(host.code || ""));
      py.runPython("exec(compile(__src, '<code>', 'exec'), globals())");
      py.runPython("if 'view' not in globals(): raise NameError('view')");
    } catch (e) { throw fix(e, true); }
    py.runPython([
      "import asyncio as __aio",
      "def __bayit_view(): return __ui._view(view)",
      "def __bayit_call(i, args, done, bad):",
      "    r = __ui._run(i, args)",
      "    if not (hasattr(r, 'send') or hasattr(r, '__await__')): return False",
      "    async def go():",
      "        try:",
      "            await r",
      "        except Exception as e:",
      "            import sys as s",
      "            try:",
      "                import traceback",
      "                bad(''.join(traceback.format_exception(type(e), e, e.__traceback__)))",
      "            except (ImportError, AttributeError):",
      "                import io",
      "                o = io.StringIO()",
      "                s.print_exception(e, o)",
      "                bad(o.getvalue())",
      "            return",
      "        done()",
      "    __aio.create_task(go()) if hasattr(s_aio(), 'create_task') else __aio.ensure_future(go())",
      "    return True",
      "def s_aio(): return __aio",
    ].join("\n"));
    var view = py.globals.get("__bayit_view");
    var call = py.globals.get("__bayit_call");
    return {
      view: function () { try { return view(); } catch (e) { throw fix(e); } },
      call: function (id, args) {
        var ok, no;
        var p = new Promise(function (a, b) { ok = a; no = b; });
        var later;
        try { later = call(id, args, function () { ok(); }, function (t) { no(fix(new Error(String(t)))); }); } catch (e) { throw fix(e); }
        return later === true ? p : undefined;
      },
    };
  };
  self.__uiLangs = self.__uiLangs || {};
  var files = {}; // { path under /lib: module name }
  self.__uiLangs.python = function (host) {
    host.files = files = {};
    if (host.extras.python) return self.__fullPython(host.extras.python, host).then(function (py) { return self.__pyUi(py, host, pyFix); });
    return self.__loadMicroPython({ url: self.__mpWasmUrl, heapsize: 16 * 1024 * 1024, stdout: host.print, stderr: function () {} }).then(function (py) { return self.__pyUi(py, host, pyFix); });
  };
  // What Python says, short, with the line in the app's own code (or its module).
  function pyFix(e, start) {
    var text = String((e && e.message) || e).trim();
    var lines = text.split("\n").filter(function (l) { return l.trim(); });
    var err = new Error(lines[lines.length - 1] || text);
    if (start && /NameError: view$/.test(err.message)) { err.message = "הקוד צריך def view(): שמחזיר את המסך"; return err; }
    var re = /File "([^"]+)", line (\d+)/g, m;
    while ((m = re.exec(text))) {
      if (m[1] === "<code>") { err.__line = Number(m[2]); err.__module = undefined; }
      else if (/^\/lib\/[\w\/]+\.py$/.test(m[1]) && !/\/ui\.py$/.test(m[1]) && files[m[1].slice(5)]) { err.__line = Number(m[2]); err.__module = files[m[1].slice(5)]; }
    }
    var none = /(?:ImportError: no module named|ModuleNotFoundError: No module named) '([^']+)'/.exec(err.message);
    if (none) err.__missing = "python:" + none[1].split(".")[0];
    return err;
  }
  self.__pyFix = pyFix;
})();
`.replace("PY_UI_SRC", () => JSON.stringify(PY_UI));

// ---- Python, whole (Pyodide): downloaded once, when an app needs it ----
// pack: { files: { "pyodide.js", "pyodide.asm.mjs": text, "pyodide.asm.wasm", "python_stdlib.zip": base64 }, wheels: [{ name, base64 }] }
const FULL_PYTHON = String.raw`
(function () {
  function bytes(b64) {
    if (typeof b64 !== "string") return b64;
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64);
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  self.__fullPython = function (pack, host) {
    var F = pack.files;
    var base = "https://python.bayit/";
    var loc = { href: base, toString: function () { return base; } };
    // It asks for its own files; they are here already. Nothing else is let through.
    var give = function (url) {
      var n = String((url && url.url) || url).split("/").pop();
      if (!F[n]) return Promise.reject(new Error(n));
      var r = new Response(bytes(F[n]), { headers: { "content-type": /wasm$/.test(n) ? "application/wasm" : "application/octet-stream" } });
      delete F[n];
      return Promise.resolve(r);
    };
    host.busy(60000);
    var none = undefined;
    var load = new Function("fetch", "process", "module", "exports", "define", "location", F["pyodide.js"] + "\n;return globalThis.loadPyodide;")(give, none, none, none, none, loc);
    var make = new Function("fetch", "process", "location", F["pyodide.asm.mjs"]
      .replace(/import\.meta\.url/g, JSON.stringify(base + "pyodide.asm.mjs"))
      .replace(/export default _createPyodideModule;?\s*$/, "return _createPyodideModule;"))(give, none, loc);
    return load({
      indexURL: base, createPyodideModule: make, convertNullToNone: true, lockFileContents: pack.lock || { info: {}, packages: {} },
      stdout: host.print, stderr: function () {},
    }).then(function (py) {
      var theirs = [];
      (pack.wheels || []).forEach(function (w) {
        // From Pyodide's own collection: it knows how to load those (shared libraries too).
        if (w.lock) { F[w.file] = w.base64; theirs.push(w.name); }
        else py.unpackArchive(bytes(w.base64), "wheel");
      });
      return Promise.resolve(theirs.length ? py.loadPackage(theirs, { checkIntegrity: false, messageCallback: function () {}, errorCallback: function (m) { host.print(m); } }) : null).then(function () {
        py.runPython("import importlib; importlib.invalidate_caches()");
        host.busy(20000);
        return py;
      });
    });
  };
})();
`;

// ---- Lua: local ui = require("ui") ----
const LUA_UI = String.raw`
local js = require "js"
local J = js.global
local H = J.__luaUiHost
local fns, old, kept, n = {}, {}, {}, 0
local function fid(f, keep) n = n + 1; (keep and kept or fns)[n] = f; return n end
local El = {}
local function isarray(t) local c = #t; if c == 0 then return false end; for k in pairs(t) do if type(k) ~= "number" then return false end end; return true end
local function tojs(v, keep)
  local k = type(v)
  if k == "function" then local o = js.new(J.Object); o["$f"] = fid(v, keep); return o end
  if k ~= "table" then return v end
  local o
  if isarray(v) then o = js.new(J.Array); for i = 1, #v do o:push(tojs(v[i], keep)) end
  else o = js.new(J.Object); for a, b in pairs(v) do o[tostring(a)] = tojs(b, keep) end end
  return o
end
local function fromjs(v)
  if v == js.null then return nil end
  if type(v) == "number" then return math.tointeger(v) or v end
  if type(v) ~= "userdata" then return v end
  if J.Array:isArray(v) then local t = {}; for i = 0, v.length - 1 do t[i + 1] = fromjs(v[i]) end; return t end
  if J.Object:getPrototypeOf(v) == J.Object.prototype then
    local t, keys = {}, J.Object:keys(v)
    for i = 0, keys.length - 1 do t[keys[i]] = fromjs(v[keys[i]]) end
    return t
  end
  return v
end
local ui = {}
local function el(name, a)
  if type(a) ~= "table" or getmetatable(a) == El then a = { a } end
  local p, c = js.new(J.Object), js.new(J.Array)
  local function add(x)
    if type(x) == "table" and getmetatable(x) ~= El then for i = 1, #x do add(x[i]) end
    elseif type(x) == "table" then c:push(x.node)
    elseif x ~= nil and type(x) ~= "boolean" then c:push(math.type(x) == "float" and x == math.floor(x) and string.format("%d", x) or tostring(x)) end
  end
  local top = 0
  for k in pairs(a) do if type(k) == "number" and k > top then top = k end end
  for i = 1, top do add(a[i]) end
  for k, v in pairs(a) do if type(k) == "string" then p[k] = tojs(v) end end
  local o = js.new(J.Object)
  o.t = name; o.p = p; o.c = c
  return setmetatable({ node = o }, El)
end
function ui.Part(name, a) return el(name, a or {}) end
for i = 0, H.names.length - 1 do local name = H.names[i]; ui[name] = function(a) return el(name, a == nil and {} or a) end end
local function call(name, ...)
  local a, count = js.new(J.Array), select("#", ...)
  for i = 1, count do a:push(tojs((select(i, ...)), true)) end
  local r = H:raw(name, a)
  -- An answer that takes time: this function waits for it, the app goes on.
  if type(r) == "userdata" and r ~= js.null and r.__later then
    if not coroutine.isyieldable() then error(name .. ": אפשר לקרוא לזה רק מתוך פונקציה של כפתור או טיימר", 0) end
    local ok, v = coroutine.yield(r)
    if not ok then error(v, 0) end
    return fromjs(v)
  end
  return fromjs(r)
end
local function names(path)
  return setmetatable({}, {
    __index = function(_, k)
      return names((path == "" or path:sub(-1) == ":") and path .. k or path .. "." .. k)
    end,
    __call = function(_, ...) return call(path, ...) end,
  })
end
ui.app = names("")
ui.store = { get = function(k, d) local v = call("store.get", k); if v == nil then return d end; return v end, set = function(k, v) call("store.set", k, v) end, remove = function(k) call("store.remove", k) end }
function ui.use(package) return names(package .. ":") end
local LUA = {}
-- Runs f to its end, through every wait. done(ok, error)
local function run(f, done, ...)
  local co = coroutine.create(f)
  local function step(...)
    local ok, r = coroutine.resume(co, ...)
    if not ok then return done(false, debug and debug.traceback and tostring(r) or r) end
    if coroutine.status(co) == "dead" then return done(true, r) end
    H:wait(r, function(_, good, v) step(good, v) end)
  end
  step(...)
  return coroutine.status(co) ~= "dead"
end
function LUA.load(src, env)
  local e = setmetatable({ ui = ui, app = ui.app, store = ui.store, print = function(...) local t = {} for i = 1, select("#", ...) do t[i] = tostring((select(i, ...))) end H:print(table.concat(t, " ")) end }, { __index = _G })
  LUA.env = e
  local loaded = {}
  e.require = function(name)
    if name == "ui" then return ui end
    if loaded[name] ~= nil then return loaded[name] end
    local code = H:module(name)
    if type(code) ~= "string" then
      local ok, m = pcall(require, name)
      if ok then return m end
      error("module '" .. name .. "' not found", 2)
    end
    local chunk, err = load(code, "=" .. name, "t", e)
    if not chunk then error(err, 0) end
    local v = chunk(name)
    loaded[name] = v == nil and true or v
    return loaded[name]
  end
  local chunk, err = load(src, "=code", "t", e)
  if not chunk then error(err, 0) end
  local r = chunk()
  LUA.view = rawget(e, "view") or (type(r) == "function" and r) or (type(r) == "table" and r.view) or nil
  return LUA.view ~= nil
end
function LUA.draw()
  old, fns = fns, {}
  local v = LUA.view()
  if type(v) == "table" and getmetatable(v) == El then return v.node end
  return tojs(v)
end
function LUA.call(id, args, done)
  local f = fns[id] or old[id] or kept[id]
  if not f then return false end
  local a, c = {}, args.length
  for i = 0, c - 1 do a[i + 1] = fromjs(args[i]) end
  return run(f, function(ok, err) H:finished(done, ok, err) end, table.unpack(a, 1, c))
end
J.__luaUi = js.createproxy({ load = function(_, ...) return LUA.load(...) end, draw = function() return LUA.draw() end, call = function(_, ...) return LUA.call(...) end })
`;

const LUA_DRIVER = String.raw`
(function () {
  function fix(e) {
    var text = String((e && e.message) || e);
    var m = /(?:^|\s)([\w.\/-]+):(\d+):\s*/.exec(text);
    var err = new Error(m ? text.slice(m.index + m[0].length) : text);
    if (m) { err.__line = Number(m[2]); if (m[1] !== "code") err.__module = m[1]; }
    var none = /module '([^']+)' not found/.exec(text);
    if (none) { err.message = "אין מודול או חבילה בשם " + none[1]; err.__missing = "lua:" + none[1].split(".")[0]; }
    return err;
  }
  self.__uiLangs.lua = function (host) {
    var F = self.fengari;
    var mods = {};
    var extra = host.extras.lua || {};
    Object.keys(extra).forEach(function (p) { Object.assign(mods, extra[p]); });
    (host.modules || []).forEach(function (m) { if (!m || m.lang !== "lua") return;
      mods[m.name] = String(m.code || "");
      var p = host.paths && host.paths.files && host.paths.files[m.name];
      if (p) mods[p.replace(/\.lua$/, "").replace(/\//g, ".")] = mods[m.name];
    });
    self.__luaUiHost = {
      names: host.names,
      print: host.print,
      module: function (n) { return mods[n] !== undefined ? mods[n] : mods[n + ".init"]; },
      raw: function (name, args) {
        var r = host.call(name, JSON.stringify(args));
        if (r && typeof r.then === "function") return { __later: true, p: r };
        return r === null || r === undefined ? null : JSON.parse(r);
      },
      wait: function (r, step) {
        r.p.then(function (v) { step(true, v === null || v === undefined ? null : JSON.parse(v)); }, function (e) { step(false, String((e && e.message) || e)); }).catch(function (e) { setTimeout(function () { throw e; }); });
      },
      finished: function (done, ok, err) { done(ok, err); },
    };
    var L;
    try {
      F.load(LUA_UI_SRC, "=ui")();
      L = self.__luaUi;
      if (!L.load(String(host.code || ""))) throw new Error("הקוד צריך function view() שמחזירה את המסך");
    } catch (e) { throw fix(e); }
    return Promise.resolve({
      view: function () { try { return JSON.stringify(L.draw()); } catch (e) { throw fix(e); } },
      call: function (id, args) {
        var failed = null, over = false, ok, no;
        var p = new Promise(function (a, b) { ok = a; no = b; });
        p.catch(function () {});
        var later = L.call(id, JSON.parse(args), function (good, err) { over = true; if (good) ok(); else { failed = fix(err); no(failed); } });
        if (failed && !later) throw failed;
        return over ? undefined : p;
      },
    });
  };
})();
`.replace("LUA_UI_SRC", () => JSON.stringify(LUA_UI));

// ---- Ruby (Opal, a Ruby that compiles to JavaScript): downloaded once, when an app needs it ----
// extras.ruby: { files: { "opal.js", "opal-builder.js", "stdlib/<name>.rb": text } }
const RUBY_UI = String.raw`
class BayitNames < BasicObject
  def initialize(path)
    @path = path
  end
  def [](key) = %x{ Opal.top.$$bayit.go(#{@path + "." + key.to_s}, []) }
  def call(*args, &block) = %x{ Opal.top.$$bayit.go(#{@path}, args, block) }
  def nil? = false
  def inspect = "app." + @path
  def method_missing(name, *args, &block)
    path = @path == "" || @path.end_with?(":") ? @path + name.to_s : @path + "." + name.to_s
    %x{ return Opal.top.$$bayit.go(path, args, block) }
  end
end
module JSON
  def self.parse(text, opts = {}) = %x{ Opal.top.$$bayit.from(JSON.parse(text), #{opts[:symbolize_names]}) }
  def self.generate(value, *) = %x{ JSON.stringify(Opal.top.$$bayit.to(value)) }
  def self.pretty_generate(value, *) = %x{ JSON.stringify(Opal.top.$$bayit.to(value), null, 2) }
end
class Object
  def to_json(*) = JSON.generate(self)
end
def app = $bayit_app
def store = $bayit_app.store
def use(package) = BayitNames.new(package + ":")
$bayit_app = BayitNames.new("")
`;

const RUBY_DRIVER = String.raw`
(function () {
  self.__uiLangs.ruby = function (host) {
    var F = host.extras.ruby && host.extras.ruby.files;
    if (!F) { var e0 = new Error("Ruby עוד לא הותקנה בבית"); e0.__missing = "ruby:"; throw e0; }
    var start = function (src) { new Function("module", "exports", "require", "process", src).call(self); };
    host.busy(30000);
    if (!self.Opal) { start(F["opal.js"]); start(F["opal-builder.js"]); Opal.require("opal-builder"); }
    var Compiler = Opal.Opal.Compiler, nil = Opal.nil;
    var fns = {}, old = {}, kept = {}, n = 0;
    var maps = {};
    function El(node) { this.node = node; }

    // Ruby's values as plain ones (functions become numbers), and back.
    function to(v, keep) {
      if (v === undefined || v === null || v === nil) return null;
      if (v instanceof El) return v.node;
      if (typeof v === "function" || v.$$is_proc) { n++; (keep ? kept : fns)[n] = v; return { $f: n }; }
      if (v.$$is_string) return String(v);
      if (typeof v === "number" || typeof v === "boolean") return v;
      if (v.$$is_array) return v.map(function (x) { return to(x, keep); });
      if (v.$$is_hash) {
        var o = {};
        v.$each_pair().$to_a().forEach(function (kv) { o[String(kv[0])] = to(kv[1], keep); });
        return o;
      }
      if (v.$to_h && v.$$is_struct) return to(v.$to_h(), keep);
      return String(v.$to_s());
    }
    function from(v, sym) {
      if (v === null || v === undefined) return nil;
      if (Array.isArray(v)) return v.map(function (x) { return from(x, sym); });
      if (typeof v === "object") {
        var h = Opal.hash({});
        Object.keys(v).forEach(function (k) { h["$[]="](k, from(v[k], sym)); });
        return h;
      }
      return v;
    }
    function call(f, args) { return f.apply(null, args); }
    var B = {
      to: to,
      from: from,
      go: function (path, args, block) {
        var kind = host.kind(path);
        if (kind === "object" && !args.length) return Opal.BayitNames.$new(path);
        if (path === "every" || path === "after") { if (block && block !== nil) args = [args[0], block]; block = nil; }
        var r = host.call(path, JSON.stringify(args.map(function (a) { return to(a, true); })));
        var got = function (t) { return t === null || t === undefined ? nil : from(JSON.parse(t)); };
        if (r && typeof r.then === "function") {
          r.then(function (t) { if (block && block !== nil) call(block, [got(t)]); host.redraw(); }).catch(function (e) { host.fail(fix(e)); });
          return nil;
        }
        r = got(r);
        return block && block !== nil ? call(block, [r]) : r;
      },
    };
    Opal.top.$$bayit = B;

    function part(name, args, block) {
      var p = {}, kids = [];
      var last = args[args.length - 1];
      if (last && last.$$is_hash) { p = to(last); args = args.slice(0, -1); }
      var add = function (a) {
        if (a === null || a === undefined || a === nil || a === false || a === true) return;
        if (a.$$is_array) a.forEach(add);
        else kids.push(a instanceof El ? a.node : to(a) === null ? "" : String(a.$to_s ? a.$to_s() : a));
      };
      if ((name === "BarChart" || name === "LineChart") && args.length && args[0].$$is_array) { p.data = to(args[0]); args = args.slice(1); }
      args.forEach(add);
      if (block && block !== nil) {
        // A block is what a tap does; on the others it gives the parts inside.
        if (name === "Button" || name === "Pressable") p.on_press = to(block);
        else if (name === "Input" || name === "Switch" || name === "Slider" || name === "Picker") p.on_change = to(block);
        else add(call(block, []));
      }
      return new El({ t: name, p: p, c: kids });
    }
    function define(name, body) {
      var f = function () {
        var block = f.$$p || nil;
        f.$$p = null;
        return body([].slice.call(arguments), block);
      };
      f.$$arity = -1;
      Opal.def(Opal.top, "$" + name, f);
    }
    host.names.forEach(function (name) { define(name, function (args, block) { return part(name, args, block); }); });
    define("Part", function (args, block) { return part(String(args[0]), args.slice(1), block); });

    function compile(code, file, module) {
      var c = Compiler.$new(String(code), Opal.hash({ file: file, requirable: !!module }));
      var js = c.$compile();
      // Which line of Ruby each line of the JavaScript came from.
      var rows = [], at = 0;
      try {
        c.$fragments().forEach(function (f) {
          var l = f.$line();
          String(f.$code()).split("\n").forEach(function (part, i) {
            if (i) at++;
            if (typeof l === "number" && part.trim() && !rows[at]) rows[at] = l;
          });
        });
      } catch (e) { rows = []; }
      maps[file] = rows;
      return js + "\n//# sourceURL=bayit-rb-" + file + ".js";
    }
    function rubyLine(file, line) {
      for (var i = line - 1, rows = maps[file] || []; i >= 0; i--) if (rows[i]) return rows[i];
      return null;
    }
    var OFFSET = 0;
    (function () {
      try { new Function("throw new Error('x')\n//# sourceURL=bayit-rb-probe.js")(); }
      catch (e) { var m = /bayit-rb-probe\.js:(\d+)/.exec(e.stack || ""); OFFSET = m ? Number(m[1]) - 1 : 0; }
    })();
    function fix(e) {
      if (e && e.__bayit) return e;
      var text = String((e && e.message) || e), stack = String((e && e.stack) || "");
      var err = new Error(text.split("\n")[0]);
      err.__bayit = true;
      var at = /from ([\w.-]+):(\d+):in/.exec(stack);
      if (e && e.$$class && /Syntax/.test(e.name) && at) { err.__line = Number(at[2]); if (at[1] !== "code") err.__module = at[1]; return err; }
      var m = /bayit-rb-([\w-]+)\.js:(\d+)/.exec(stack.replace(/bayit-rb-ui\.js:\d+/g, ""));
      if (m) { err.__line = rubyLine(m[1], Number(m[2]) - OFFSET); if (m[1] !== "code") err.__module = m[1]; }
      var none = /cannot load such file -- ([\w-]+)/.exec(err.message);
      if (none) { err.message = "אין מודול בשם " + none[1] + ". אפשר להוסיף אותו כקובץ קוד Ruby"; return err; }
      if (e && e.name && !/^Error$/.test(e.name) && /Error$/.test(e.name)) err.message = e.name + ": " + err.message;
      return err;
    }
    try {
      ["stdout", "stderr"].forEach(function (s) { if (Opal.gvars[s]) Opal.gvars[s].write_proc = function (t) { host.print(String(t).replace(/\n$/, "")); }; });
      new Function(compile(RUBY_UI_SRC, "ui"))();
      ["json", "opal", "native"].forEach(function (x) { if (!Opal.modules[x]) Opal.modules[x] = function () { return nil; }; });
      Object.keys(F).forEach(function (f) {
        var m = /^stdlib\/(\w+)\.rb$/.exec(f);
        if (m && !Opal.modules[m[1]]) Opal.modules[m[1]] = function (O) { new Function(compile(F[f], m[1], true))(); return Opal.modules[m[1]](O); };
      });
      (host.modules || []).forEach(function (m) { if (m && m.lang === "ruby") new Function(compile(m.code, m.name, true))(); });
      new Function(compile(host.code, "code"))();
      if (typeof Opal.top.$view !== "function" || Opal.top.$view.$$stub) throw new Error("הקוד צריך def view ... end שמחזיר את המסך");
    } catch (e) { throw fix(e); }
    host.busy(5000);
    return Promise.resolve({
      view: function () {
        old = fns; fns = {};
        try { return JSON.stringify(to(Opal.top.$view())); } catch (e) { throw fix(e); }
      },
      call: function (id, args) {
        var f = fns[id] || old[id] || kept[id];
        if (!f) return undefined;
        try { call(f, JSON.parse(args).map(function (a) { return from(a); })); } catch (e) { throw fix(e); }
        return undefined;
      },
    });
  };
})();
`.replace("RUBY_UI_SRC", () => JSON.stringify(RUBY_UI));

// ---- Web apps: index.html with its CSS, JavaScript and pictures ----
// The page is drawn in a web view of its own (react/WebPart.js, local pages):
// with no internet unless the app was allowed. window.bayit gives it what the
// other languages have, each answer as a Promise: await bayit.device.location().
const WEB_APP = String.raw`
(function () {
  // Runs in the page, before anything of the app.
  var PAGE = function (kept, pics) {
    var waiting = {}, next = 1;
    function ask(name, args) {
      return new Promise(function (ok, no) {
        var id = next++;
        waiting[id] = [ok, no];
        window.ReactNativeWebView.postMessage(JSON.stringify({ bayit: id, name: name, args: args }));
      });
    }
    window.__bayitGot = function (id, good, value) {
      var w = waiting[id];
      delete waiting[id];
      if (w) good ? w[0](value) : w[1](new Error(value));
    };
    function names(path) {
      return new Proxy(function () {}, {
        get: function (_, k) { return typeof k === "string" && k !== "then" ? names(path === "" || path.slice(-1) === ":" ? path + k : path + "." + k) : undefined; },
        apply: function (_, me, args) { return ask(path, args); },
      });
    }
    window.bayit = names("");
    window.bayitUse = function (name) { return names(name + ":"); };
    // localStorage is kept in the app's own store.
    var timer = null;
    var save = function () { clearTimeout(timer); timer = setTimeout(function () { ask("store.set", ["localStorage", kept]); }, 60); };
    var box = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(kept, k) ? kept[k] : null; },
      setItem: function (k, v) { kept[String(k)] = String(v); save(); },
      removeItem: function (k) { delete kept[k]; save(); },
      clear: function () { Object.keys(kept).forEach(function (k) { delete kept[k]; }); save(); },
      key: function (i) { return Object.keys(kept)[i] || null; },
    };
    var asStorage = function (b, all) {
      return new Proxy(b, {
        get: function (t, k) { return k in t ? t[k] : k === "length" ? Object.keys(all).length : typeof k === "string" && Object.prototype.hasOwnProperty.call(all, k) ? all[k] : undefined; },
        set: function (t, k, v) { t.setItem(k, v); return true; },
        deleteProperty: function (t, k) { t.removeItem(k); return true; },
      });
    };
    var put = function (name, v) { try { Object.defineProperty(window, name, { value: v, configurable: true }); } catch (e) {} };
    put("localStorage", asStorage(box, kept));
    (function () {
      var all = {};
      put("sessionStorage", asStorage({ getItem: function (k) { return k in all ? all[k] : null; }, setItem: function (k, v) { all[k] = String(v); }, removeItem: function (k) { delete all[k]; }, clear: function () { all = {}; }, key: function (i) { return Object.keys(all)[i] || null; } }, all));
    })();
    // fetch goes through the app, so a server doesn't have to allow this page (no CORS).
    var own = window.fetch;
    window.fetch = function (url, o) {
      var u = String((url && url.url) || url);
      var pic = pics[u.replace(/^\.?\//, "")];
      if (pic) return own.call(window, pic);
      if (!/^https?:/i.test(u) || (o && o.body && typeof o.body !== "string")) return own.apply(window, arguments);
      return ask("fetch", [u, o ? { method: o.method, headers: o.headers && typeof o.headers.forEach === "function" ? (function () { var h = {}; o.headers.forEach(function (v, k) { h[k] = v; }); return h; })() : o.headers, body: o.body } : {}]).then(function (r) {
        return new Response(r.status === 204 ? null : r.text, { status: r.status });
      });
    };
    // Pictures and sounds of the app, by the name the code gives them.
    [window.HTMLImageElement, window.HTMLMediaElement].forEach(function (C) {
      var d = C && Object.getOwnPropertyDescriptor(C.prototype, "src");
      if (d && d.set) Object.defineProperty(C.prototype, "src", { configurable: true, get: d.get, set: function (v) { d.set.call(this, pics[String(v).replace(/^\.?\//, "")] || v); } });
    });
    if (window.Audio) { var A = window.Audio; window.Audio = function (src) { var a = new A(); if (src) a.src = src; return a; }; window.Audio.prototype = A.prototype; }
    window.addEventListener("error", function (e) {
      if (e.message) window.ReactNativeWebView.postMessage(JSON.stringify({ bayitError: e.message, file: (e.filename || "").replace(/^.*bayit-/, ""), line: e.lineno }));
    });
    window.addEventListener("unhandledrejection", function (e) { window.ReactNativeWebView.postMessage(JSON.stringify({ bayitError: String((e.reason && e.reason.message) || e.reason) })); });
  };
  var safe = function (code, tag) { return String(code).replace(new RegExp("</(" + tag + ")", "gi"), "<\\/$1"); };
  var base = function (p) { return String(p || "").split(/[?#]/)[0].split("/").pop(); };

  // One page out of the app's files.
  self.__webPage = function (html, modules, pics, kept) {
    var find = function (ref, langs) {
      var file = base(ref), name = file.replace(/\.[a-z]+$/i, "").replace(/[^\w-]/g, "_"), ext = file.split(".").pop().toLowerCase();
      var hit = null;
      modules.forEach(function (m) { if (langs.indexOf(m.lang || "js") >= 0 && (m.name === name + "_" + ext || (!hit && m.name === name))) hit = m; });
      return hit;
    };
    var pic = function (ref) { return pics[String(ref).replace(/^\.?\//, "")]; };
    var css = function (code) { return String(code).replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, function (all, q, ref) { return pic(ref) ? 'url("' + pic(ref) + '")' : all; }); };
    var js = function (m) {
      var code = String(m.code || "");
      return m.lang === "ts" ? self.__sucrase.transform(code, { transforms: ["typescript"] }).code : code;
    };
    // import x from "./file.js" between the app's own files: each becomes a page-made address.
    var parts = {};
    var needed = function (code, seen) {
      var re = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g, m;
      while ((m = re.exec(code))) {
        var f = find(m[1], ["js", "ts"]);
        if (f && !seen[f.name]) { seen[f.name] = 1; parts[f.name] = js(f); needed(parts[f.name], seen); }
      }
    };
    var linked = function (code) { return code.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(["'])(\.{1,2}\/[^"']+)\2/g, function (all, a, q, ref) { var f = find(ref, ["js", "ts"]); return f ? a + q + "bayit-" + f.name + q : all; }); };
    html = String(html || "").replace(/<link\b[^>]*>/gi, function (tag) {
      var ref = /href\s*=\s*["']?([^"'\s>]+)/i.exec(tag);
      if (!ref || !/stylesheet/i.test(tag)) return tag;
      var m = find(ref[1], ["css"]);
      return m ? "<style>" + css(safe(m.code, "style")) + "</style>" : tag;
    }).replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, function (_, a, code) { return "<style" + a + ">" + css(code) + "</style>"; });
    html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, function (all, attrs, inside) {
      var ref = /\bsrc\s*=\s*["']?([^"'\s>]+)/i.exec(attrs);
      var m = ref ? find(ref[1], ["js", "ts"]) : null;
      if (ref && !m) return all;
      var code = m ? js(m) : inside;
      var module = /type\s*=\s*["']?module/i.test(attrs);
      if (module) { needed(code, {}); code = linked(code); }
      var rest = attrs.replace(/\bsrc\s*=\s*(["'][^"']*["']|[^\s>]+)/i, "").replace(/\s(defer|async)\b(=["'][^"']*["'])?/gi, "");
      // A deferred file runs after the page is read; written into the page it would run before.
      if (m && !module && /\bdefer\b/i.test(attrs)) return "<script type=\"module\">(0,eval)(" + JSON.stringify(code + "\n//# sourceURL=bayit-" + m.name).replace(/</g, "\\u003c") + ")</" + "script>";
      return "<script" + rest + ">" + safe(code, "script") + (m && !module ? "\n//# sourceURL=bayit-" + m.name : "") + "</" + "script>";
    });
    html = html.replace(/(\s(?:src|href|poster)\s*=\s*)(["'])([^"']+)\2/gi, function (all, a, q, ref) { return pic(ref) ? a + q + pic(ref) + q : all; });
    var text = function (v) { return JSON.stringify(v).replace(/</g, "\\u003c"); };
    // No dollar signs are special here: the pieces go in through functions.
    var head = "<script>(" + PAGE.toString() + ")(" + text(kept || {}) + "," + text(pics) + ");</" + "script>";
    var names = Object.keys(parts);
    if (names.length) {
      // The files as addresses of their own, before the first module asks for them.
      head += "<script>(function(){var p=" + text(names.reduce(function (o, n) { o[n] = linked(parts[n]); return o; }, {})) +
        ",m={};Object.keys(p).forEach(function(n){m['bayit-'+n]=URL.createObjectURL(new Blob([p[n]+'\\n//# sourceURL=bayit-'+n],{type:'text/javascript'}))});" +
        "var s=document.createElement('script');s.type='importmap';s.textContent=JSON.stringify({imports:m});document.currentScript.after(s)})();</" + "script>";
    }
    return head + (/<meta[^>]+viewport/i.test(html) ? "" : "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">") + html;
  };
  // Does it load anything from the internet by itself (a font, a library, a picture)?
  self.__webNeedsNet = function (html, modules) {
    var re = /(?:src|href)\s*=\s*["']?https?:\/\/|url\(\s*["']?https?:|@import\s+["']?(?:url\()?["']?https?:|\bfrom\s*["']https?:|import\s*\(?\s*["']https?:/i;
    var strip = String(html).replace(/<a\b[^>]*>/gi, "");
    return re.test(strip) || modules.some(function (m) { return /^(css|js|ts)$/.test(m.lang || "js") && re.test(m.code || ""); });
  };

  // The page as a React app: its messages become calls, their answers go back into it.
  self.__webApp = function (o) {
    var React = o.React, h = React.createElement;
    var pics = {};
    (o.modules || []).forEach(function (m) { if (m && m.name === "pictures" && (m.lang || "js") === "js") { try { pics = o.require("pictures") || {}; } catch (e) {} } });
    var page = null;
    var ready = !self.__webNeedsNet(o.code, o.modules || []);
    var changed = function () {};
    if (!ready) o.api.maps.allow().catch(function () {}).then(function () { ready = true; changed(); });
    return function App() {
      var st = React.useState([]);
      var count = React.useRef(0);
      var again = React.useState(0);
      changed = function () { again[1](function (n) { return n + 1; }); };
      if (!ready) return h("View", { style: { flex: 1 } });
      if (page === null) {
        try { page = self.__webPage(o.code, o.modules || [], pics, o.api.store.get("localStorage")); }
        catch (e) { page = ""; Promise.resolve().then(function () { o.report(e, "start"); }); }
      }
      var answer = function (id, good, value) {
        var code = "window.__bayitGot(" + id + "," + good + "," + JSON.stringify(value === undefined ? null : value).replace(/</g, "\\u003c") + ")";
        st[1](function (list) { return list.concat([{ n: ++count.current, op: "inject", value: code }]).slice(-200); });
      };
      return h("WebView", {
        local: page, commands: st[0], style: { flex: 1 },
        onMessage: function (e) {
          var m;
          try { m = JSON.parse((e.nativeEvent || e).data); } catch (x) { return; }
          if (m && m.bayitError) {
            var err = new Error(m.bayitError);
            if (m.file && m.line) { err.__line = m.line; err.__module = m.file; }
            return o.report(err, "event");
          }
          if (!m || typeof m.bayit !== "number") return;
          var id = Number(m.bayit);
          var r;
          try { r = o.call(String(m.name), JSON.stringify(m.args || [])); } catch (x) { return answer(id, false, String(x.message || x)); }
          Promise.resolve(r).then(function (v) { answer(id, true, v === null || v === undefined ? null : JSON.parse(v)); }, function (x) { answer(id, false, String((x && x.message) || x)); });
        },
      });
    };
  };
})();
`;

export const UI_KIT = [UI, PY_DRIVER, FULL_PYTHON, LUA_DRIVER, RUBY_DRIVER, WEB_APP].join("\n;");
