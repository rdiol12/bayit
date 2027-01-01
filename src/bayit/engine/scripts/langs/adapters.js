/**
 * How the sandbox runs each extra language, as code (text) that runs in
 * the sandbox after the language's runtime (runtimes.generated.js). Each
 * registers self.__sandboxLangs[lang] = { check(code, isModule), run(code, api, require, isModule, modules) }.
 * check and run may return promises. Errors carry __line (and __module)
 * so the editor can point at the line.
 *
 * Kept as text: the app's JS engine (Hermes) can't turn functions back
 * into source, and this code only ever runs inside the sandbox.
 */

const TS = String.raw`
(function () {
  var S = self.__sucrase;
  function toJs(code, isModule) {
    try {
      // A script may "return" at the top, so it is wrapped on its first
      // line (line numbers stay the same).
      return isModule
        ? S.transform(code, { transforms: ["typescript", "imports"] }).code
        : S.transform("(async function (api, require) {" + code + "\n})", { transforms: ["typescript"] }).code;
    } catch (e) {
      var err = new SyntaxError(String(e.message).replace(/\s*\(\d+:\d+\)\s*$/, ""));
      if (e.loc) err.__line = e.loc.line;
      throw err;
    }
  }
  self.__sandboxLangs.ts = {
    check: function (code, isModule) { toJs(code, isModule); },
    run: function (code, api, req, isModule) {
      var js = toJs(code, isModule);
      if (isModule) {
        var module = { exports: {} };
        new Function("api", "module", "exports", "require", js)(api, module, module.exports, req);
        return module.exports;
      }
      return new Function("return " + js)()(api, req);
    },
  };
})();
`;

const LUA = String.raw`
(function () {
  var F = self.fengari;
  // Lua side: api with Lua tables turned into JS objects on the way out.
  var PRELUDE = [
    'local js = require "js"',
    'local J = js.global.__luaApi',
    'local function tojs(v)',
    '  if type(v) ~= "table" then return v end',
    '  local n = #v',
    '  local isArray = n > 0',
    '  if isArray then for k in pairs(v) do if type(k) ~= "number" then isArray = false break end end end',
    '  local o',
    '  if isArray then',
    '    o = js.new(js.global.Array)',
    '    for i = 1, n do o:push(tojs(v[i])) end',
    '  else',
    '    o = js.new(js.global.Object)',
    '    for k, x in pairs(v) do o[tostring(k)] = tojs(x) end',
    '  end',
    '  return o',
    'end',
    'local function call(name) return function(...) local a = table.pack(...) for i = 1, a.n do a[i] = tojs(a[i]) end return J[name](J, table.unpack(a, 1, a.n)) end end',
    'local api = { data = J.data, shifts = J.shifts, event = J.event, tojs = tojs }',
    'for _, name in ipairs({ "action", "saveShift", "deleteShift", "setSetting", "goTo", "haptic", "notify", "share", "print", "saveFile", "pickImage", "openUrl", "alert", "require" }) do api[name] = call(name) end',
    'api.block = function(t, props, children) return { type = t, props = props or {}, children = children } end',
    'local function box(obj) return { get = function(k) return obj:get(k) end, set = function(k, v) obj:set(k, tojs(v)) end, remove = function(k) if obj.remove then obj:remove(k) end end } end',
    'api.store = box(J.store)',
    'api.storage = box(J.storage)',
    'print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end J:alert(table.concat(t, " ")) end',
    'local chunk, err = load(js.global.__luaSrc, "=code", "t", setmetatable({ api = api }, { __index = _G }))',
    'if not chunk then error(err, 0) end',
    'return tojs(chunk())',
  ].join("\n");
  function luaError(e) {
    var text = String((e && e.message) || e);
    var err = new Error(text.replace(/^code:\d+:\s*/, ""));
    var m = text.match(/code:(\d+):/);
    if (m) err.__line = Number(m[1]);
    return err;
  }
  self.__sandboxLangs.lua = {
    check: function (code) {
      var L = F.L;
      var status = F.lauxlib.luaL_loadbuffer(L, F.to_luastring(code), null, F.to_luastring("=code"));
      var msg = status !== 0 ? F.to_jsstring(F.lua.lua_tostring(L, -1)) : null;
      F.lua.lua_pop(L, 1);
      if (msg) throw luaError(msg);
    },
    run: function (code, api, req) {
      var prevSrc = self.__luaSrc;
      var prevApi = self.__luaApi;
      self.__luaSrc = code;
      self.__luaApi = Object.assign({}, api, { require: req });
      try {
        var out = F.load(PRELUDE)();
        return out === undefined ? null : out;
      } catch (e) {
        throw luaError(e);
      } finally {
        self.__luaSrc = prevSrc;
        self.__luaApi = prevApi;
      }
    },
  };
})();
`;

const PYTHON = String.raw`
(function () {
  // Python talks to the app through JSON, so Python code only ever sees
  // plain dicts and lists. "import api" gives this module:
  var API_PY = [
    'import json',
    'import _app',
    'data = json.loads(_app.data_json)',
    'shifts = data.get("shifts", {})',
    'event = data.get("event")',
    'def _call(name, *args):',
    '    r = _app.call(name, json.dumps(args))',
    '    return json.loads(r) if r else None',
    'def action(name, args=None): _call("action", name, args or {})',
    'def save_shift(date, shift): _call("saveShift", date, shift)',
    'def delete_shift(date): _call("deleteShift", date)',
    'def set_setting(key, value): _call("setSetting", key, value)',
    'def go_to(page): _call("goTo", page)',
    'def haptic(style="light"): _call("haptic", style)',
    'def notify(title, body="", in_seconds=0): _call("notify", title, body, in_seconds)',
    'def share(text): _call("share", str(text))',
    'def print_html(html): _call("print", html)',
    'def save_file(name, text): _call("saveFile", name, text)',
    'def pick_image(key): _call("pickImage", key)',
    'def open_url(url): _call("openUrl", url)',
    'def alert(message): _call("alert", str(message))',
    'def block(type, props=None, children=None):',
    '    b = {"type": type, "props": props or {}}',
    '    if children: b["children"] = children',
    '    return b',
    'class _Box:',
    '    def __init__(self, name): self._n = name',
    '    def get(self, key, default=None):',
    '        v = _call(self._n + ".get", key)',
    '        return default if v is None else v',
    '    def set(self, key, value): _call(self._n + ".set", key, value)',
    '    def remove(self, key): _call(self._n + ".remove", key)',
    'store = _Box("store")',
    'storage = _Box("storage")',
    'def require(name): return _call("require", name)',
  ].join("\n");

  function pyError(e) {
    var text = String((e && e.message) || e).trim();
    var lines = text.split("\n");
    var err = new Error(lines[lines.length - 1]);
    var re = /File "([^"]+)", line (\d+)/g;
    var m;
    var file = null;
    var line = null;
    while ((m = re.exec(text))) { file = m[1]; line = Number(m[2]); }
    if (file === "<stdin>" || file === "<code>") err.__line = line;
    else if (file && /^\/lib\/.+\.py$/.test(file) && !/\/api\.py$/.test(file)) {
      err.__module = file.slice(5, -3);
      err.__line = line;
    }
    return err;
  }

  function jsonOrNull(v) {
    if (v === undefined || typeof v === "function") return "null";
    try { return JSON.stringify(v); } catch (e) { return "null"; }
  }

  function boot(api, modules) {
    var alerts = api && api.alert;
    return self.__loadMicroPython({
      url: self.__mpWasmUrl,
      stdout: function (line) { if (alerts) alerts(line); },
      stderr: function () {},
    }).then(function (mp) {
      try { mp.FS.mkdir("/lib"); } catch (e) {}
      mp.FS.writeFile("/lib/api.py", API_PY);
      (modules || []).forEach(function (m) {
        if (m && m.lang === "python" && m.name !== "api") mp.FS.writeFile("/lib/" + m.name + ".py", String(m.code || ""));
      });
      if (api) {
        var call = function (name, argsJson) {
          var args = JSON.parse(argsJson || "[]");
          var dot = name.indexOf(".");
          var fn = dot > 0 ? api[name.slice(0, dot)][name.slice(dot + 1)] : api[name];
          return jsonOrNull(fn.apply(null, args));
        };
        var dataJson = JSON.stringify(Object.assign({}, api.data || {}, { event: api.event || null }));
        mp.registerJsModule("_app", { call: call, data_json: dataJson });
      }
      return mp;
    });
  }

  self.__sandboxLangs.python = {
    check: function (code) {
      return boot(null, []).then(function (mp) {
        try { mp.runPython("compile(" + JSON.stringify(String(code)) + ", '<code>', 'exec')"); }
        catch (e) {
          // match and except* are only in the whole Python, which isn't here to check them.
          if (/^[ \t]*(match|case)\b.*:[ \t]*(#.*)?$/m.test(code) || /^[ \t]*except\*/m.test(code)) return;
          throw pyError(e);
        }
      });
    },
    // The result is the variable "result" (Python has no top-level return).
    run: function (code, api, req, isModule, modules) {
      return boot(api, modules).then(function (mp) {
        try {
          mp.runPython(String(code) + "\nimport json as __json\n__result = __json.dumps(globals().get('result'))");
        } catch (e) {
          throw pyError(e);
        }
        var out = mp.globals.get("__result");
        return typeof out === "string" ? JSON.parse(out) : null;
      });
    },
  };
})();
`;


// React mini apps (JSX / TSX). Code is compiled with sucrase. A React
// "session" renders the user's App with React's own reconciler into plain
// objects, and posts the tree to the app after each change; the app draws
// it with real native components and sends events back.
const JSX = String.raw`
(function () {
  if (self.__installLang) self.__installLang("ts");
  var S = self.__sucrase;
  var React = self.__React;
  var HEAD = "var React = require(\"react\");";
  function toJs(code, isModule) {
    try {
      // Everything stays on the user's first line, so line numbers match.
      return isModule
        ? S.transform(HEAD + code, { transforms: ["jsx", "typescript", "imports"], production: true }).code
        : S.transform("(async function (api, require) {" + HEAD + code + "\n})", { transforms: ["jsx", "typescript"], production: true }).code;
    } catch (e) {
      var err = new SyntaxError(String(e.message).replace(/\s*\(\d+:\d+\)\s*$/, ""));
      if (e.loc) err.__line = e.loc.line;
      throw err;
    }
  }
  // sucrase doesn't check that JSX tags match, so check that here: walk
  // the tags (skipping strings, comments and {...}) with a stack.
  function checkTags(code) {
    var stack = [];
    var line = 1;
    var i = 0;
    var n = code.length;
    var BEFORE_TAG = /(^|[(\[{,:?=>&|!;}]|return|\s)\s*$/;
    function err(msg, at) {
      var e = new SyntaxError(msg);
      e.__line = at;
      throw e;
    }
    while (i < n) {
      var c = code[i];
      if (c === "\n") { line++; i++; continue; }
      if (c === "/" && code[i + 1] === "/") { while (i < n && code[i] !== "\n") i++; continue; }
      if (c === "/" && code[i + 1] === "*") {
        i += 2;
        while (i < n && !(code[i] === "*" && code[i + 1] === "/")) { if (code[i] === "\n") line++; i++; }
        i += 2;
        continue;
      }
      if ((c === '"' || c === "'" || c === "\x60") && !stack.length) {
        i++;
        while (i < n && code[i] !== c) { if (code[i] === "\\") i++; else if (code[i] === "\n") line++; i++; }
        i++;
        continue;
      }
      if (c === "<") {
        var close = code[i + 1] === "/";
        var m = /^[A-Za-z][\w.]*/.exec(code.slice(i + (close ? 2 : 1)));
        var fragment = !m && code[i + (close ? 2 : 1)] === ">";
        var tagStart = close || BEFORE_TAG.test(code.slice(Math.max(0, i - 8), i)) || stack.length;
        if ((m || fragment) && tagStart) {
          var name = m ? m[0] : "";
          var at = line;
          // Find the end of this tag, skipping {...} and strings.
          var j = i + 1;
          var depth = 0;
          var q = null;
          for (; j < n; j++) {
            var d = code[j];
            if (d === "\n") line++;
            if (q) { if (d === q) q = null; continue; }
            if (d === '"' || d === "'") q = d;
            else if (d === "{") depth++;
            else if (d === "}") depth--;
            else if (d === ">" && depth === 0) break;
          }
          var selfClosing = code[j - 1] === "/";
          if (close) {
            var top = stack.pop();
            if (!top) err("</" + name + "> בלי <" + name + "> שנפתח", at);
            if (top.name !== name) err("<" + top.name + "> משורה " + top.line + " נסגר ב-</" + name + ">", at);
          } else if (!selfClosing) stack.push({ name: name, line: at });
          i = j + 1;
          continue;
        }
      }
      i++;
    }
    if (stack.length) err("<" + stack[stack.length - 1].name + "> לא נסגר", stack[stack.length - 1].line);
  }

  // module: given when the file may be asked for again before it is done (files that import each other).
  var appProcess = { env: { NODE_ENV: "production" } }; // process.env in the app's own code
  function runModule(code, api, req, module) {
    module = module || { exports: {} };
    new Function("api", "module", "exports", "require", "process", toJs(code, true))(api, module, module.exports, req, appProcess);
    return module.exports;
  }

  // What user code gets from "react-native". Components are only names:
  // the app decides what each one draws.
  var COMPONENTS = ["View", "Text", "Image", "ScrollView", "TextInput", "Switch", "Pressable",
    "TouchableOpacity", "Button", "ActivityIndicator", "SafeAreaView", "KeyboardAvoidingView",
    "Modal", "Icon", "LinearGradient", "AnimatedView", "NativeObjectView", "BottomSheet", "SheetHeader", "DatePicker", "SwipeRow", "DrawPad", "TouchArea", "Follow", "SwipeArea", "StackHost", "StackScreen", "Map", "WebView", "Video",
    "Picker", "Camera", "Blur", "Glass",
    "Svg", "Path", "Circle", "Rect", "Line", "Polyline", "Polygon", "G", "SvgText", "Ellipse"];
  // Web tags work too: they become the native component closest to them.
  var WEB = {
    div: "View", section: "View", main: "View", header: "View", footer: "View", nav: "View",
    article: "View", aside: "View", ul: "View", ol: "View", li: "View", form: "View", hr: "View",
    span: "Text", p: "Text", label: "Text", strong: "Text", b: "Text", em: "Text", i: "Text",
    small: "Text", a: "Text", h1: "Text", h2: "Text", h3: "Text", h4: "Text", h5: "Text", h6: "Text", br: "Text",
    img: "Image", button: "Pressable", input: "TextInput", textarea: "TextInput",
  };
  var WEB_STYLE = {
    h1: { fontSize: 32, fontWeight: "800" }, h2: { fontSize: 26, fontWeight: "800" }, h3: { fontSize: 22, fontWeight: "700" },
    h4: { fontSize: 18, fontWeight: "700" }, h5: { fontSize: 16, fontWeight: "700" }, h6: { fontSize: 14, fontWeight: "700" },
    strong: { fontWeight: "700" }, b: { fontWeight: "700" }, em: { fontStyle: "italic" }, i: { fontStyle: "italic" },
    small: { fontSize: 12 }, a: { color: "#007AFF", textDecorationLine: "underline" },
    hr: { height: 1, backgroundColor: "#C7C7CC", marginVertical: 8 },
    button: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, backgroundColor: "#E5E5EA", alignItems: "center" },
    input: { borderWidth: 1, borderColor: "#C7C7CC", borderRadius: 8, padding: 8 },
    textarea: { borderWidth: 1, borderColor: "#C7C7CC", borderRadius: 8, padding: 8, minHeight: 80 },
  };
  function cssValue(v) {
    if (typeof v === "string") {
      var m = /^(-?\d+(\.\d+)?)px$/.exec(v.trim());
      if (m) return Number(m[1]);
    }
    return v;
  }
  function flatStyle(st) {
    if (Array.isArray(st)) return st.reduce(function (a, x) { return Object.assign(a, flatStyle(x)); }, {});
    var out = {};
    if (st && typeof st === "object") for (var k in st) out[k] = cssValue(st[k]);
    return out;
  }
  function fakeEvent(extra) {
    return Object.assign({ preventDefault: function () {}, stopPropagation: function () {}, target: {}, currentTarget: {} }, extra || {});
  }
  // style={({ pressed }) => ...}: drawn as not pressed.
  function pressStyle(props) {
    if (typeof props.style !== "function") return props;
    var out = Object.assign({}, props);
    try { out.style = props.style({ pressed: false }); } catch (e) { out.style = undefined; }
    return out;
  }
  var wind = null; // className, for projects made with Tailwind (windKit.js)
  function translate(type, props) {
    var to = WEB[type];
    if (!to && wind && typeof props.className === "string") {
      var look = wind(props.className);
      props = Object.assign({}, props, { className: undefined, style: props.style ? [look, props.style] : look }, /(^|\s)truncate(\s|$)/.test(props.className) && type === "Text" ? { numberOfLines: 1 } : null);
      if (typeof props.contentContainerClassName === "string") { props.contentContainerStyle = [wind(props.contentContainerClassName), props.contentContainerStyle]; delete props.contentContainerClassName; }
    }
    if (!to) {
      // <ScrollView refreshControl={<RefreshControl refreshing onRefresh />}>.
      var rc = type === "ScrollView" && props.refreshControl && props.refreshControl.props;
      if (rc || props.refreshControl) props = Object.assign({}, props, rc ? { refreshing: !!rc.refreshing, onRefresh: rc.onRefresh, refreshTint: rc.tintColor || (rc.colors && rc.colors[0]) } : null, { refreshControl: undefined });
      return { type: type, props: props };
    }
    var p = {};
    for (var k in props) {
      if (k === "className" || k === "onClick" || k === "onChange" || k === "htmlFor" || k === "src" || k === "alt" || k === "type") continue;
      p[k] = props[k];
    }
    var webStyle = WEB_STYLE[type] || {};
    p.style = Object.assign({}, webStyle, flatStyle(props.style));
    if (typeof props.onClick === "function") {
      var click = props.onClick;
      p.onPress = function () { return click(fakeEvent()); };
    }
    if (type === "img") {
      p.source = { uri: props.src };
      if (props.alt) p.accessibilityLabel = props.alt;
    }
    if (type === "br") p.__text = "\n";
    if (type === "input" && (props.type === "checkbox" || props.type === "radio")) {
      var onCheck = props.onChange;
      p = { value: !!props.checked };
      if (typeof onCheck === "function") p.onValueChange = function (v) { return onCheck(fakeEvent({ target: { checked: v, value: v } })); };
      return { type: "Switch", props: p };
    }
    if (type === "input" || type === "textarea") {
      if (typeof props.onChange === "function") {
        var change = props.onChange;
        var user = props.onChangeText;
        p.onChangeText = function (text) {
          if (user) user(text);
          return change(fakeEvent({ target: { value: text }, currentTarget: { value: text } }));
        };
      }
      if (props.type === "number") p.keyboardType = "numeric";
      if (props.type === "email") p.keyboardType = "email-address";
      if (props.type === "password") p.secureTextEntry = true;
      if (type === "textarea") p.multiline = true;
      if (props.value !== undefined) p.value = String(props.value);
    }
    return { type: to, props: p };
  }

  function nativeModule(start, api) {
    var rn = {};
    COMPONENTS.forEach(function (n) { rn[n] = n; });
    var flatten = function (s) {
      if (!Array.isArray(s)) return s || {};
      return s.reduce(function (a, x) { return Object.assign(a, flatten(x)); }, {});
    };
    rn.StyleSheet = {
      create: function (x) { return x; },
      flatten: flatten,
      compose: function (a, b) { return [a, b]; },
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
      absoluteFillObject: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
    };
    rn.Platform = {
      OS: start.os || "ios",
      select: function (o) { return o[start.os] !== undefined ? o[start.os] : o.default; },
    };
    rn.Dimensions = { get: function () { return start.window || { width: 390, height: 844 }; } };
    rn.useWindowDimensions = function () { return start.window || { width: 390, height: 844 }; };
    rn.useColorScheme = function () { return start.scheme || "light"; };
    rn.Alert = { alert: function (title, message) { api.alert([title, message].filter(Boolean).join("\n")); } };
    rn.Vibration = { vibrate: function () { api.haptic("medium"); } };
    rn.Share = { share: function (o) { api.share((o && (o.message || o.url)) || ""); return Promise.resolve({}); } };
    rn.FlatList = FlatList;
    rn.SectionList = FlatList;
    rn.Animated = { View: AnimatedView, Text: "Text", ScrollView: "ScrollView", Image: "Image" };
    rn.LayoutAnimation = { configureNext: function () {}, Presets: {} };
    rn.I18nManager = { isRTL: !!start.rtl, doLeftAndRightSwapInRTL: true, allowRTL: function () {}, forceRTL: function () {}, swapLeftAndRightInRTL: function () {}, getConstants: function () { return { isRTL: !!start.rtl, doLeftAndRightSwapInRTL: true }; } };
    return rn;
  }

  // ---- Richer parts, built from the native ones (all run here) ----
  var h = React.createElement;
  function renderPart(c, props) {
    if (!c) return null;
    return typeof c === "function" ? h(c, props || null) : c;
  }
  function omit(o, keys) {
    var out = {};
    for (var k in o) if (keys.indexOf(k) < 0) out[k] = o[k];
    return out;
  }
  // FlatList: every item, in a ScrollView (fine for hundreds of rows).
  function FlatList(p) {
    var data = p.data || (p.sections ? [].concat.apply([], p.sections.map(function (s) { return s.data || []; })) : []);
    var items = data.map(function (item, i) {
      var key = p.keyExtractor ? p.keyExtractor(item, i) : item && item.key != null ? item.key : item && item.id != null ? item.id : i;
      return h(React.Fragment, { key: String(key) },
        p.renderItem({ item: item, index: i }),
        p.ItemSeparatorComponent && i < data.length - 1 ? renderPart(p.ItemSeparatorComponent) : null);
    });
    var rest = omit(p, ["data", "sections", "renderItem", "keyExtractor", "ItemSeparatorComponent", "ListEmptyComponent",
      "ListHeaderComponent", "ListFooterComponent", "numColumns", "extraData", "renderSectionHeader"]);
    return h("ScrollView", rest,
      renderPart(p.ListHeaderComponent),
      data.length ? items : renderPart(p.ListEmptyComponent),
      renderPart(p.ListFooterComponent));
  }
  // An animated box: entering = "fade" | "slide" | "slideBack" | "zoom" | "up" | "down", layout = true to animate changes.
  function AnimatedView(p) { return h("AnimatedView", p); }
  function Icon(p) { return h("Icon", p); }
  // Drawn by the app, so drags and pickers stay smooth:
  // <BottomSheet visible onClose>, <DatePicker value mode onChange>, <SwipeRow actions onAction>.
  function BottomSheet(p) { return h("BottomSheet", p); }
  // <SheetHeader> inside a <BottomSheet>: stays at the top while the rest
  // scrolls, and dragging it always moves the sheet.
  function SheetHeader(p) { return h("SheetHeader", p); }
  function DatePicker(p) { return h("DatePicker", p); }
  function SwipeRow(p) { return h("SwipeRow", p); }
  // The finger is followed by the app itself, with no round trip:
  // <DrawPad strokes color width onStroke>, <TouchArea onMove onDrop><Follow axis="x" /></TouchArea>.
  function DrawPad(p) { return h("DrawPad", p); }
  function TouchArea(p) { return h("TouchArea", p); }
  // <SwipeArea onSwipe={(dir) => ...}>: a sideways swipe, "left" or "right", heard when the finger lifts.
  function SwipeArea(p) { return h("SwipeArea", p); }
  function Follow(p) { return h("Follow", p); }
  // A map (OpenStreetMap, no key; needs the app's internet permission, asked once):
  // <Map region={{ latitude, longitude, zoom }} markers={[{ latitude, longitude, title, color }]}
  //   onPress={(e) => e.nativeEvent.coordinate} onMarkerPress={(i) => ...} />.
  // Code written for react-native-maps works too: <MapView initialRegion>, <Marker coordinate title onPress />.
  function makeMap(api) {
    function Marker() { return null; }
    function MapView(p) {
      React.useEffect(function () {
        if (api.maps && api.maps.allow) api.maps.allow().catch(function () {});
      }, []);
      var pins = [];
      var presses = [];
      React.Children.forEach(p.children, function (c) {
        if (c && c.type === Marker) {
          var q = c.props || {};
          var at = q.coordinate || q;
          pins.push({ latitude: at.latitude, longitude: at.longitude, title: q.title || "", color: q.pinColor || q.color });
          presses.push(q.onPress || null);
        }
      });
      (p.markers || []).forEach(function (m) { pins.push(m); presses.push(null); });
      var onMarkerPress = function (i) {
        if (presses[i]) presses[i]({ nativeEvent: { coordinate: { latitude: pins[i].latitude, longitude: pins[i].longitude } } });
        if (p.onMarkerPress) p.onMarkerPress(i, pins[i]);
      };
      return h("Map", {
        style: p.style,
        region: p.region || p.initialRegion || null,
        markers: pins,
        onPress: p.onPress,
        onMarkerPress: onMarkerPress,
        onRegionChange: p.onRegionChange || p.onRegionChangeComplete,
      });
    }
    return { Map: MapView, MapView: MapView, Marker: Marker };
  }
  // A page from the internet, as react-native-webview gives it (needs the app's internet permission, asked once):
  // <WebView source={{ uri, headers } or { html, baseUrl }} injectedJavaScript onMessage={(e) => e.nativeEvent.data}
  //   onLoad onError onHttpError onNavigationStateChange onOpenWindow ref />, and on the ref:
  // injectJavaScript(code), postMessage(text), reload(), goBack(), goForward(), stopLoading().
  function makeWebView(api) {
    return function WebView(p) {
      // What the ref was asked to do, in order: the app does each one once.
      var st = React.useState([]);
      var count = React.useRef(0);
      React.useEffect(function () { askInternet(api); }, []);
      React.useImperativeHandle(p.ref, function () {
        var run = function (op, value) {
          var c = { n: ++count.current, op: op, value: value === undefined ? null : String(value) };
          st[1](function (list) { return list.concat([c]).slice(-200); });
        };
        return {
          injectJavaScript: function (code) { run("inject", code); },
          postMessage: function (text) { run("post", text); },
          reload: function () { run("reload"); },
          goBack: function () { run("goBack"); },
          goForward: function () { run("goForward"); },
          stopLoading: function () { run("stopLoading"); },
        };
      }, []);
      return h("WebView", Object.assign(omit(p, ["ref", "children"]), { commands: st[0] }));
    };
  }
  function askInternet(api) {
    if (api.maps && api.maps.allow) api.maps.allow().catch(function () {});
  }

  // The phone's own video player, as expo-video gives it (https, with the app's internet permission):
  // const player = useVideoPlayer("https://...", (p) => { p.loop = true; p.play(); });
  // <VideoView player={player} style={{ width: "100%", aspectRatio: 16 / 9 }} />
  // The real player lives in the app while a VideoView shows it; this one keeps where it is,
  // so a view that comes back goes on from the same place.
  // Floating window: <VideoView allowsPictureInPicture startsPictureInPictureAutomatically />.
  // Turning the phone sideways fills the screen: fullscreenOptions={{ enable: true, autoEnterOnRotate: true }}.
  // A swipe down on the video: <VideoView onSwipeDown={() => ...} />. (These two are of בית, not of expo-video.)
  var videoLoads = 0; // each video of each player gets a number of its own
  function VideoPlayer(source) {
    this._ = { source: source, load: ++videoLoads, n: 0, cmds: [], views: [], on: {}, status: source ? "loading" : "idle", wanted: false, playing: false, time: 0, at: 0, duration: 0,
      loop: false, muted: false, volume: 1, playbackRate: 1, preservesPitch: true, timeUpdateEventInterval: 0 };
  }
  VideoPlayer.prototype = {
    _redraw: function () { this._.views.forEach(function (f) { f(); }); },
    _run: function (op, value) {
      var s = this._;
      s.cmds = s.cmds.concat([{ n: ++s.n, op: op, value: value === undefined ? null : value }]).slice(-200);
      this._redraw();
    },
    _emit: function (name, payload) { (this._.on[name] || []).slice().forEach(function (f) { f(payload); }); },
    _setTime: function (v) { this._.time = Math.max(0, Number(v) || 0); this._.at = Date.now(); },
    // What the app says about the real player.
    _heard: function (e) {
      var s = this._;
      if (e.load !== s.load) return; // about the video before this one
      if (typeof e.duration === "number" && e.duration > 0) s.duration = e.duration;
      if (e.event === "status") {
        var old = s.status;
        s.status = e.status;
        if (old !== e.status) this._emit("statusChange", { status: e.status, oldStatus: old, error: e.error ? { message: e.error } : undefined });
      } else if (e.event === "time") {
        this._setTime(e.currentTime);
        if (s.timeUpdateEventInterval > 0) this._emit("timeUpdate", { currentTime: s.time, bufferedPosition: e.bufferedPosition === undefined ? -1 : e.bufferedPosition });
      } else if (e.event === "playing") {
        this._setTime(e.currentTime);
        var was = s.playing;
        s.playing = s.wanted = !!e.isPlaying;
        if (was !== s.playing) this._emit("playingChange", { isPlaying: s.playing, oldIsPlaying: was });
      } else if (e.event === "end") {
        this._setTime(s.duration);
        this._emit("playToEnd");
      }
    },
    play: function () { this._.wanted = true; this._run("play"); },
    pause: function () { this._.wanted = false; this._run("pause"); },
    replay: function () { this.currentTime = 0; this.play(); },
    seekBy: function (seconds) { this.currentTime = this.currentTime + (Number(seconds) || 0); },
    replace: function (source) {
      var s = this._;
      s.source = source;
      s.load = ++videoLoads;
      s.status = source ? "loading" : "idle";
      s.duration = 0;
      s.playing = false;
      this._setTime(0);
      this._redraw();
    },
    replaceAsync: function (source) { this.replace(source); return Promise.resolve(); },
    addListener: function (name, fn) {
      var on = this._.on;
      (on[name] = on[name] || []).push(fn);
      return { remove: function () { on[name] = on[name].filter(function (f) { return f !== fn; }); } };
    },
    removeListener: function (name, fn) { this._.on[name] = (this._.on[name] || []).filter(function (f) { return f !== fn; }); },
    removeAllListeners: function (name) { this._.on[name] = []; },
    release: function () { this._.on = {}; this.replace(null); },
  };
  Object.defineProperty(VideoPlayer.prototype, "currentTime", {
    get: function () {
      var s = this._;
      if (!s.playing) return s.time;
      var now = s.time + (Date.now() - s.at) / 1000 * s.playbackRate;
      return s.duration ? Math.min(now, s.duration) : now;
    },
    set: function (v) { this._setTime(v); this._run("seek", this._.time); },
  });
  ["status", "playing", "duration"].forEach(function (k) {
    Object.defineProperty(VideoPlayer.prototype, k, { get: function () { return this._[k]; } });
  });
  ["loop", "muted", "volume", "playbackRate", "preservesPitch", "timeUpdateEventInterval"].forEach(function (k) {
    Object.defineProperty(VideoPlayer.prototype, k, {
      get: function () { return this._[k]; },
      set: function (v) {
        if (k === "playbackRate") this._setTime(this.currentTime);
        this._[k] = v;
        this._redraw();
      },
    });
  });
  function useVideoPlayer(source, setup) {
    var player = React.useMemo(function () {
      var p = new VideoPlayer(source);
      if (setup) setup(p);
      return p;
    }, [JSON.stringify(source === undefined ? null : source)]);
    return player;
  }
  function makeVideoView(api) {
    return function VideoView(p) {
      var player = p.player;
      var st = React.useState(0);
      var start = React.useRef(null);
      var s = player && player._;
      React.useEffect(function () { askInternet(api); }, []);
      React.useEffect(function () {
        if (!s) return undefined;
        var draw = function () { st[1](function (n) { return n + 1; }); };
        s.views.push(draw);
        draw(); // it may have changed since this was drawn
        return function () {
          s.views = s.views.filter(function (f) { return f !== draw; });
          if (!s.views.length) { player._setTime(player.currentTime); s.playing = false; } // nothing plays without a view
        };
      }, [player]);
      React.useImperativeHandle(p.ref, function () {
        return {
          enterFullscreen: function () { if (player) player._run("fullscreen", true); },
          exitFullscreen: function () { if (player) player._run("fullscreen", false); },
          startPictureInPicture: function () { if (player) player._run("pip", true); return Promise.resolve(); },
          stopPictureInPicture: function () { if (player) player._run("pip", false); return Promise.resolve(); },
        };
      }, [player]);
      if (!s || !s.source) return h("View", { style: p.style });
      // A new view, or a new video: from where the player is now, and only what is asked from here on.
      if (!start.current || start.current.player !== player || start.current.load !== s.load) {
        start.current = { player: player, load: s.load, from: s.n, at: player.currentTime, play: s.wanted };
      }
      var b = start.current;
      return h("Video", {
        style: p.style,
        source: s.source,
        load: b.load,
        startAt: b.at,
        autoPlay: b.play,
        commands: s.cmds.filter(function (c) { return c.n > b.from; }),
        loop: !!s.loop,
        muted: !!s.muted,
        volume: s.volume,
        playbackRate: s.playbackRate,
        preservesPitch: !!s.preservesPitch,
        interval: s.timeUpdateEventInterval,
        nativeControls: p.nativeControls !== false,
        contentFit: p.contentFit || "contain",
        allowsPictureInPicture: !!p.allowsPictureInPicture,
        startsPictureInPictureAutomatically: !!p.startsPictureInPictureAutomatically,
        swipeDown: !!p.onSwipeDown,
        fullscreenOptions: p.fullscreenOptions || null,
        onEvent: function (e) {
          e = e.nativeEvent || e;
          if (e.event === "fullscreen") {
            var f = e.on ? p.onFullscreenEnter : p.onFullscreenExit;
            if (f) f();
          } else if (e.event === "pip") {
            var g = e.on ? p.onPictureInPictureStart : p.onPictureInPictureStop;
            if (g) g();
          } else if (e.event === "swipeDown") {
            if (p.onSwipeDown) p.onSwipeDown();
          } else player._heard(e);
        },
      });
    };
  }
  // expo's hooks for what a player reports: useEvent(player, "playingChange", { isPlaying: player.playing }).
  function useEventListener(emitter, name, fn) {
    var last = React.useRef(fn);
    last.current = fn;
    React.useEffect(function () {
      var sub = emitter.addListener(name, function (e) { last.current(e); });
      return function () { sub.remove(); };
    }, [emitter, name]);
  }
  function useEvent(emitter, name, first) {
    var st = React.useState(first === undefined ? null : first);
    useEventListener(emitter, name, function (e) { st[1](e); });
    return st[0];
  }

  // Encrypted storage, as expo-secure-store gives it: this app's own secrets only (see api.secrets).
  function makeSecureStore(api) {
    // Bayit can't ask for a face or a fingerprint here, so it doesn't pretend it did.
    var check = function (o) {
      if (o && o.requireAuthentication) return Promise.reject(new Error("requireAuthentication לא נתמך בבית"));
      return null;
    };
    return {
      __esModule: true,
      getItemAsync: function (key, o) { return check(o) || api.secrets.get(key); },
      setItemAsync: function (key, value, o) {
        if (typeof value !== "string") return Promise.reject(new Error("אפשר לשמור רק טקסט. לערך אחר: JSON.stringify"));
        return check(o) || api.secrets.set(key, value).then(function () {});
      },
      deleteItemAsync: function (key) { return api.secrets.remove(key).then(function () {}); },
      isAvailableAsync: function () { return api.secrets.available(); },
    };
  }

  // A native view the bridge made (objc / java): <NativeView object={mapView} style={{ height: 300 }} />.
  function NativeView(p) { return h("NativeObjectView", { refId: p.object && p.object.__ref ? p.object.__ref : null, style: p.style }); }

  // Screens with a back button: <Stack screens={{ home: Home, item: Item }} />,
  // and in a screen: const nav = useNav(); nav.push("item", { id }); nav.back().
  var NavContext = React.createContext(null);
  // Every Stack on screen, so the phone's "back" (edge swipe, Android's
  // button) goes one screen back inside the app before it leaves the app.
  var navStacks = [];
  function navBack() {
    for (var i = navStacks.length - 1; i >= 0; i--) {
      var n = navStacks[i].current;
      if (n && n.canGoBack) { n.back(); return true; }
    }
    return false;
  }
  function makeStack(start) {
    var nextKey = 1;
    var entry = function (name, params) { return { key: nextKey++, name: name, params: params || {} }; };
    return function Stack(props) {
      var screens = props.screens || {};
      var names = Object.keys(screens);
      var st = React.useState(function () { return [{ key: 0, name: props.initial || names[0], params: props.initialParams || {} }]; });
      var stack = st[0];
      var setStack = st[1];
      var act = {
        push: function (name, params) { setStack(function (s) { return s.concat([entry(name, params)]); }); },
        back: function () { setStack(function (s) { return s.length > 1 ? s.slice(0, -1) : s; }); },
        replace: function (name, params) { setStack(function (s) { return s.slice(0, -1).concat([entry(name, params)]); }); },
        reset: function (name) { setStack([entry(name || names[0])]); },
      };
      var navOf = function (e, i) {
        return Object.assign({ name: e.name, params: e.params || {}, canGoBack: i > 0, depth: i + 1 }, act);
      };
      var last = stack.length - 1;
      var navRef = React.useRef(null);
      navRef.current = navOf(stack[last], last);
      React.useEffect(function () {
        navStacks.push(navRef);
        return function () { navStacks.splice(navStacks.indexOf(navRef), 1); };
      }, []);
      var tint = props.tint || "#007AFF";
      // Every open screen stays alive, so going back finds it as it was
      // left. The app slides the top one with the finger (see StackScreen).
      var layers = stack.map(function (e, i) {
        var nav = navOf(e, i);
        var Screen = screens[e.name];
        var opts = (props.options || {})[e.name] || {};
        var title = typeof opts.title === "function" ? opts.title(e.params || {}) : opts.title !== undefined ? opts.title : e.name;
        var showHeader = props.header !== false && opts.header !== false;
        var header = showHeader
          ? h("View", { style: Object.assign({ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 6, minHeight: 56 }, props.headerStyle || {}) },
              nav.canGoBack
                ? h("Pressable", { onPress: nav.back, hitSlop: 12, style: { flexDirection: "row", alignItems: "center" } },
                    h("Icon", { name: start.rtl ? "chevron-forward" : "chevron-back", size: 26, color: tint }),
                    h("Text", { style: { color: tint, fontSize: 17 } }, props.backLabel || (start.rtl ? "חזרה" : "Back")))
                : null,
              h("Text", { style: Object.assign({ flex: 1, fontSize: nav.canGoBack ? 18 : 30, fontWeight: "800" }, props.titleStyle || {}), numberOfLines: 1 }, title),
              renderPart(opts.right, { nav: nav }))
          : null;
        return h(NavContext.Provider, { key: e.key, value: nav },
          h("StackScreen", { role: i === last ? "top" : i === last - 1 ? "under" : "hidden", swipe: i > 0, animate: i > 0, onBack: act.back, style: props.screenStyle },
            header,
            h("View", { style: { flex: 1 } },
              Screen ? h(Screen, { nav: nav, params: nav.params }) : h("Text", null, "?" + e.name))));
      });
      return h("StackHost", { style: props.style }, layers);
    };
  }
  function useNav() { return React.useContext(NavContext); }

  // Charts drawn with SVG. data: [{ label, value, color? }].
  function chartWidth(start, p) { return p.width || ((start.window && start.window.width) || 390) - 72; }
  function makeCharts(start) {
    function BarChart(p) {
      var data = p.data || [];
      var w = chartWidth(start, p);
      var ht = p.height || 160;
      var max = Math.max.apply(null, data.map(function (d) { return Number(d.value) || 0; }).concat([1]));
      var bw = w / Math.max(data.length, 1);
      var color = p.color || "#007AFF";
      return h("Svg", { width: w, height: ht + 22 },
        data.map(function (d, i) {
          var bh = Math.max(2, ((Number(d.value) || 0) / max) * (ht - 16));
          return h("G", { key: i },
            h("Rect", { x: i * bw + bw * 0.18, y: ht - bh, width: bw * 0.64, height: bh, rx: Math.min(8, bw * 0.2), fill: d.color || color }),
            p.values === false ? null : h("SvgText", { x: i * bw + bw / 2, y: ht - bh - 5, fontSize: 10, fill: "#8E8E93", textAnchor: "middle" }, p.format ? p.format(d.value) : String(Math.round(d.value))),
            h("SvgText", { x: i * bw + bw / 2, y: ht + 16, fontSize: 11, fill: "#8E8E93", textAnchor: "middle" }, String(d.label == null ? "" : d.label)));
        }));
    }
    function LineChart(p) {
      var data = p.data || [];
      var w = chartWidth(start, p);
      var ht = p.height || 160;
      var vals = data.map(function (d) { return Number(d.value) || 0; });
      var max = Math.max.apply(null, vals.concat([1]));
      var min = Math.min.apply(null, vals.concat([0]));
      var step = data.length > 1 ? (w - 20) / (data.length - 1) : 0;
      var pts = vals.map(function (v, i) { return [10 + i * step, 10 + (ht - 30) * (1 - (v - min) / (max - min || 1))]; });
      var line = pts.map(function (q) { return q[0] + "," + q[1]; }).join(" ");
      var area = pts.length ? "M" + pts[0][0] + "," + (ht - 20) + " L" + pts.map(function (q) { return q[0] + "," + q[1]; }).join(" L") + " L" + pts[pts.length - 1][0] + "," + (ht - 20) + " Z" : "";
      var color = p.color || "#34C759";
      return h("Svg", { width: w, height: ht },
        h("Path", { d: area, fill: color, fillOpacity: 0.15 }),
        h("Polyline", { points: line, fill: "none", stroke: color, strokeWidth: 3, strokeLinejoin: "round", strokeLinecap: "round" }),
        pts.map(function (q, i) {
          return h("G", { key: i },
            h("Circle", { cx: q[0], cy: q[1], r: 4, fill: "#fff", stroke: color, strokeWidth: 2 }),
            h("SvgText", { x: q[0], y: ht - 4, fontSize: 10, fill: "#8E8E93", textAnchor: "middle" }, String(data[i].label == null ? "" : data[i].label)));
        }));
    }
    // A ring that fills to value (0..1), with children in the middle.
    function ProgressRing(p) {
      var size = p.size || 140;
      var sw = p.strokeWidth || 14;
      var r = (size - sw) / 2;
      var c = 2 * Math.PI * r;
      var v = Math.max(0, Math.min(1, Number(p.value) || 0));
      return h("View", { style: { width: size, height: size, alignItems: "center", justifyContent: "center" } },
        h("Svg", { width: size, height: size, style: { position: "absolute" } },
          h("Circle", { cx: size / 2, cy: size / 2, r: r, stroke: p.track || "#E5E5EA", strokeWidth: sw, fill: "none" }),
          h("Circle", { cx: size / 2, cy: size / 2, r: r, stroke: p.color || "#007AFF", strokeWidth: sw, fill: "none",
            strokeDasharray: c + " " + c, strokeDashoffset: c * (1 - v), strokeLinecap: "round",
            transform: "rotate(-90 " + size / 2 + " " + size / 2 + ")" })),
        p.children);
    }
    return { BarChart: BarChart, LineChart: LineChart, ProgressRing: ProgressRing };
  }
  var SVG = { __esModule: true, default: "Svg", Svg: "Svg", Path: "Path", Circle: "Circle", Rect: "Rect", Line: "Line",
    Polyline: "Polyline", Polygon: "Polygon", G: "G", Text: "SvgText", Ellipse: "Ellipse" };

  self.__sandboxLangs.jsx = {
    check: function (code, isModule) {
      // A React page is a module (export default function App).
      isModule = isModule || /\bexport\b/.test(code);
      var js = toJs(code, isModule);
      checkTags(String(code));
      // Plain JavaScript mistakes sucrase lets through.
      try { new Function("api", "module", "exports", "require", js); }
      catch (e) { if (e instanceof SyntaxError) throw e; }
    },
    run: function (code, api, req, isModule) {
      if (isModule || /\bexport\b/.test(code)) return runModule(code, api, req);
      return new Function("return " + toJs(code, false))()(api, req);
    },
    // start: { code, modules, data, appStore, os, window, scheme }.
    // post(msg): { type: "tree", tree, patch } | { type: "actions", actions }
    // After the first tree only what changed is sent: a part that is as the
    // app already has it comes as { $: id } (see react/treePatch.js).
    //   | { type: "store", appStore } | { type: "alert", message } | { type: "error", ... }
    session: function (start, post, makeApi) {
      var Reconciler = self.__Reconciler;
      var C = self.__ReconcilerConstants;
      var data = start.data || {};
      var appStore = Object.assign({}, start.appStore || {});
      var dataListeners = [];
      var storeListeners = [];
      var api = makeApi({
        data: function () { return data; },
        store: function () { return appStore; },
        storeChanged: function () {
          post({ type: "store", appStore: appStore });
          storeListeners.forEach(function (f) { f(); });
        },
      });

      // What a ref on a part of the screen can do. The app does it on the real one.
      function HostRef() {}
      function view(inst, op, args) {
        return new Promise(function (ok) { setTimeout(ok, 0); }).then(function () { return api.__ask("view", Object.assign({ op: op, id: inst.id }, args || {})); });
      }
      var quiet = function () {};
      HostRef.prototype = {
        focus: function () { view(this, "focus").catch(quiet); },
        blur: function () { view(this, "blur").catch(quiet); },
        clear: function () { view(this, "clear").catch(quiet); },
        isFocused: function () { return false; },
        scrollTo: function (o, x, animated) {
          if (typeof o === "number") o = { y: o, x: x || 0, animated: animated !== false };
          view(this, "scrollTo", { x: (o && o.x) || 0, y: (o && o.y) || 0, animated: !o || o.animated !== false }).catch(quiet);
        },
        scrollToEnd: function (o) { view(this, "scrollToEnd", { animated: !o || o.animated !== false }).catch(quiet); },
        flashScrollIndicators: function () {},
        getScrollResponder: function () { return this; },
        getInnerViewNode: function () { return this; },
        getScrollableNode: function () { return this; },
        getNode: function () { return this; },
        measure: function (f) { view(this, "measure").then(function (b) { if (b) f(0, 0, b.width, b.height, b.x, b.y); }, quiet); },
        measureInWindow: function (f) { view(this, "measure").then(function (b) { if (b) f(b.x, b.y, b.width, b.height); }, quiet); },
        measureLayout: function (to, f) {
          Promise.all([view(this, "measure"), to && to.id ? view(to, "measure") : { x: 0, y: 0 }]).then(function (r) { if (r[0] && r[1]) f(r[0].x - r[1].x, r[0].y - r[1].y, r[0].width, r[0].height); }, quiet);
        },
        setNativeProps: function (p) { live(this, p.style ? Object.assign({}, p, { style: Object.assign({}, flatStyle(this.props.style), flatStyle(p.style)) }) : p); },
      };
      // Values that move (animations): only the parts that moved are sent, not
      // the screen. The app says it drew them before it is sent many more.
      var livePending = {};
      var liveOut = 0;
      var liveAt = 0;
      var liveTimer = null;
      function live(inst, props) {
        if (!instances[inst.id]) return;
        inst.props = Object.assign({}, inst.props, props);
        touch(inst);
        livePending[inst.id] = Object.assign(livePending[inst.id] || {}, plainValue(props, 0));
        sendLive();
      }
      function sendLive() {
        var ids = Object.keys(livePending);
        if (!ids.length || scheduled) return; // a new tree is on its way, with these in it
        if (liveOut >= 2 && Date.now() - liveAt < 250) {
          if (!liveTimer) liveTimer = setTimeout(function () { liveTimer = null; sendLive(); }, 260);
          return;
        }
        var list = ids.map(function (id) { return [Number(id), livePending[id]]; });
        livePending = {};
        liveOut++;
        liveAt = Date.now();
        post({ type: "live", list: list });
      }

      // ---- the renderer: instances are plain objects ----
      var nextId = 1;
      var container = { children: [] };
      var kit = null; // the rest of react-native (rnKit.js), once api is there
      // Every instance by id (events find their handler here), and which
      // ones changed since the last tree was sent, with the path up to them.
      var instances = {};
      var sentOnce = false;
      var eventAt = 0;
      function touch(i) { while (i) { i.touched = true; i = i.parent; } }
      function remove(list, child) { var i = list.indexOf(child); if (i >= 0) list.splice(i, 1); }
      function insert(list, child, before) {
        remove(list, child);
        var i = list.indexOf(before);
        if (i < 0) list.push(child); else list.splice(i, 0, child);
      }
      // Equal as the app would draw them. Functions count as equal: the app
      // only knows that a handler is there, and the newest one is called.
      function sameValue(a, b, depth) {
        if (a === b) return true;
        var ta = typeof a;
        if (ta !== typeof b) return false;
        if (ta === "function") return true;
        if (ta !== "object" || a === null || b === null || depth > 8) return false;
        if (Array.isArray(a) !== Array.isArray(b)) return false;
        if (depth === 0 || !Array.isArray(a)) {
          var ka = Object.keys(a), kb = Object.keys(b);
          if (ka.length !== kb.length) return false;
          for (var i = 0; i < ka.length; i++) {
            var k = ka[i];
            if (depth === 0 && k === "children") continue;
            if (!Object.prototype.hasOwnProperty.call(b, k) || !sameValue(a[k], b[k], depth + 1)) return false;
          }
          return true;
        }
        if (a.length !== b.length) return false;
        for (var j = 0; j < a.length; j++) if (!sameValue(a[j], b[j], depth + 1)) return false;
        return true;
      }
      function put(p, c, before) {
        c.parent = p;
        if (before === undefined) { remove(p.children, c); p.children.push(c); } else insert(p.children, c, before);
        touch(p);
      }
      function take(p, c) { remove(p.children, c); touch(p); }
      var priority = C.DefaultEventPriority;
      var scheduled = false;
      function schedulePost() {
        if (scheduled) return;
        scheduled = true;
        Promise.resolve().then(function () {
          scheduled = false;
          var patch = sentOnce;
          sentOnce = true;
          livePending = {}; // in the tree already
          var msg = { type: "tree", tree: serialize(!patch), patch: patch };
          // How long the app's own code took for the tap behind this tree.
          if (eventAt) { msg.ms = Date.now() - eventAt; eventAt = 0; }
          post(msg);
        });
      }
      var host = {
        supportsMutation: true,
        supportsPersistence: false,
        supportsHydration: false,
        supportsMicrotasks: true,
        scheduleMicrotask: function (f) { Promise.resolve().then(f); },
        isPrimaryRenderer: true,
        noTimeout: -1,
        scheduleTimeout: setTimeout,
        cancelTimeout: clearTimeout,
        rendererPackageName: "salaryapp-mini",
        rendererVersion: "1",
        getRootHostContext: function () { return {}; },
        getChildHostContext: function (ctx) { return ctx; },
        // A ref on it: the app keeps the real part at hand, for focus() and the like.
        getPublicInstance: function (i) { if (i && i.type && !i.wantsRef) { i.wantsRef = true; touch(i); } return i; },
        shouldSetTextContent: function () { return false; },
        createInstance: function (type, props) {
          var tr = translate(type, kit.responderProps(pressStyle(props)));
          if (typeof tr.type !== "string" || (COMPONENTS.indexOf(tr.type) < 0 && tr.type.indexOf("Native:") !== 0)) {
            throw new Error("אין רכיב בשם " + type + ". אפשר: " + COMPONENTS.join(", ") + ", או תגיות כמו div, span, p, img, button, input");
          }
          var inst = Object.assign(new HostRef(), { id: nextId++, type: tr.type, web: type, props: tr.props, children: [], touched: true });
          instances[inst.id] = inst;
          return inst;
        },
        createTextInstance: function (text) { return { id: nextId++, text: String(text) }; },
        appendInitialChild: function (p, c) { c.parent = p; p.children.push(c); },
        finalizeInitialChildren: function () { return false; },
        prepareForCommit: function () { return null; },
        resetAfterCommit: function () { schedulePost(); },
        preparePortalMount: function () {},
        appendChild: function (p, c) { put(p, c); },
        appendChildToContainer: function (p, c) { put(p, c); },
        insertBefore: function (p, c, b) { put(p, c, b); },
        insertInContainerBefore: function (p, c, b) { put(p, c, b); },
        removeChild: function (p, c) { take(p, c); },
        removeChildFromContainer: function (p, c) { take(p, c); },
        clearContainer: function (p) { p.children.length = 0; },
        commitUpdate: function (inst, type, oldProps, newProps) {
          // A redraw in the app's code gives every part new props, most of
          // them equal to the old ones: only a real change is sent.
          var next = translate(type, kit.responderProps(pressStyle(newProps))).props;
          var same = sameValue(inst.props, next, 0);
          inst.props = next;
          if (!same) touch(inst);
        },
        commitTextUpdate: function (inst, oldText, text) { inst.text = String(text); touch(inst.parent); },
        commitMount: function () {},
        resetTextContent: function () {},
        hideInstance: function (i) { i.hidden = true; touch(i); },
        unhideInstance: function (i) { i.hidden = false; touch(i); },
        hideTextInstance: function (i) { i.hidden = true; touch(i.parent); },
        unhideTextInstance: function (i) { i.hidden = false; touch(i.parent); },
        detachDeletedInstance: function (i) { if (i && i.id) delete instances[i.id]; },
        getInstanceFromNode: function () { return null; },
        beforeActiveInstanceBlur: function () {},
        afterActiveInstanceBlur: function () {},
        prepareScopeUpdate: function () {},
        getInstanceFromScope: function () { return null; },
        setCurrentUpdatePriority: function (p) { priority = p; },
        getCurrentUpdatePriority: function () { return priority; },
        resolveUpdatePriority: function () { return priority || C.DefaultEventPriority; },
        trackSchedulerEvent: function () {},
        resolveEventType: function () { return null; },
        resolveEventTimeStamp: function () { return -1.1; },
        shouldAttemptEagerTransition: function () { return false; },
        requestPostPaintCallback: function () {},
        maySuspendCommit: function () { return false; },
        maySuspendCommitOnUpdate: function () { return false; },
        maySuspendCommitInSyncRender: function () { return false; },
        preloadInstance: function () { return true; },
        startSuspendingCommit: function () {},
        suspendInstance: function () {},
        waitForCommitToBeReady: function () { return null; },
        getSuspendedCommitReason: function () { return null; },
        NotPendingTransition: null,
        HostTransitionContext: React.createContext(null),
        resetFormInstance: function () {},
        bindToConsole: function (fn) { return fn; },
      };
      var R = Reconciler(host);

      // ---- the tree the app draws; functions become handler ids ----
      var sendAll = false;
      function plainValue(v, depth) {
        if (v == null || typeof v === "number" || typeof v === "string" || typeof v === "boolean") return v;
        if (depth > 8 || typeof v === "function" || typeof v === "symbol" || v instanceof HostRef || v.$$typeof) return undefined;
        if (Array.isArray(v)) return v.map(function (x) { return plainValue(x, depth + 1); });
        if (typeof v === "object") {
          var o = {};
          for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = plainValue(v[k], depth + 1);
          return o;
        }
        return undefined;
      }
      function node(inst) {
        if (inst.hidden) return null;
        if (inst.text !== undefined) return inst.text;
        // As the app already has it: only its id.
        if (!inst.touched && !sendAll) return { $: inst.id };
        inst.touched = false;
        var props = {};
        var ev = [];
        for (var k in inst.props) {
          if (k === "children" || k === "key" || k === "ref") continue;
          var v = inst.props[k];
          if (typeof v === "function") {
            ev.push(k);
          } else {
            props[k] = plainValue(v, 0);
            // Expo UI modifiers that report back (onTapGesture, onAppear...).
            if (k === "modifiers" && Array.isArray(v)) {
              v.forEach(function (m, i) {
                if (m && typeof m.eventListener === "function") ev.push("modifiers." + i);
              });
            }
          }
        }
        var kids = inst.children.map(node).filter(function (x) { return x !== null; });
        var out = { id: inst.id, type: inst.type, props: props };
        if (ev.length) out.events = ev;
        if (inst.wantsRef) out.ref = 1;
        if (kids.length) out.children = kids;
        return out;
      }
      function serialize(all) {
        sendAll = !!all;
        return container.children.map(node).filter(function (x) { return x !== null; });
      }

      // ---- errors ----
      function report(err, where) {
        post({ type: "error", error: String((err && err.message) || err), line: (err && err.__line) || null,
          module: (err && err.__module) || null, where: where || null, missing: (err && err.__missing) || null });
      }
      var root = R.createContainer(container, C.ConcurrentRoot, null, false, null, "",
        function (e) { report(e, "render"); }, function (e) { report(e, "render"); }, function () {}, function () {});

      // ---- modules and imports ----
      var modules = {};
      (start.modules || []).forEach(function (m) { if (m && m.name) modules[m.name] = m; });
      var loaded = {};
      var LANGS = self.__sandboxLangs;
      // The app's own SQLite database (opened before the first render).
      var noDb = function () { throw new Error("אין מסד נתונים: יש לייבא את db או useQuery מ-salaryapp"); };
      var appDb = start.__db || { all: noDb, get: noDb, run: noDb, exec: noDb, transaction: noDb, subscribe: function () { return function () {}; }, flush: function () {} };
      // Rows that redraw when the database changes: useQuery("SELECT ...", [params]).
      var useQuery = function (sql, params) {
        var st = React.useState(0);
        React.useEffect(function () { return appDb.subscribe(function () { st[1](function (n) { return n + 1; }); }); }, []);
        return appDb.all(sql, params);
      };
      var useData = function () {
        var st = React.useState(0);
        React.useEffect(function () {
          var f = function () { st[1](function (n) { return n + 1; }); };
          dataListeners.push(f);
          return function () { dataListeners.splice(dataListeners.indexOf(f), 1); };
        }, []);
        return data;
      };
      // A value kept in the mini app's store: it is still there next time.
      var useStore = function (key, initial) {
        var st = React.useState(0);
        React.useEffect(function () {
          var f = function () { st[1](function (n) { return n + 1; }); };
          storeListeners.push(f);
          return function () { storeListeners.splice(storeListeners.indexOf(f), 1); };
        }, []);
        var value = appStore[key] === undefined ? initial : appStore[key];
        return [value, function (next) {
          var v = typeof next === "function" ? next(appStore[key] === undefined ? initial : appStore[key]) : next;
          api.store.set(key, v);
        }];
      };
      var RN = nativeModule(start, api);
      kit = self.__rnKit({ React: React, api: api, start: start, rn: RN, live: live, view: view, ask: api.__ask, HostRef: HostRef });
      var builtins = {
        react: React,
        "react-native": RN,
        salaryapp: Object.assign({ api: api, objc: api.objc, java: api.java, swift: api.swift, kotlin: api.kotlin, BottomSheet: BottomSheet, SheetHeader: SheetHeader, DatePicker: DatePicker, SwipeRow: SwipeRow, DrawPad: DrawPad, TouchArea: TouchArea, Follow: Follow, SwipeArea: SwipeArea, NativeView: NativeView, useData: useData, useStore: useStore, db: appDb, useQuery: useQuery, Icon: Icon, Stack: makeStack(start), useNav: useNav, AnimatedView: AnimatedView }, makeCharts(start), (function () { var m = makeMap(api); return { Map: m.Map, Marker: m.Marker }; })()),
        "react-native-svg": SVG,
        "react-native-maps": (function () { var m = makeMap(api); return { __esModule: true, default: m.MapView, Marker: m.Marker, PROVIDER_DEFAULT: null }; })(),
        "expo-linear-gradient": { LinearGradient: "LinearGradient" },
        "react-native-webview": (function () { var W = makeWebView(api); return { __esModule: true, default: W, WebView: W }; })(),
        "expo-video": { __esModule: true, useVideoPlayer: useVideoPlayer, createVideoPlayer: function (source) { return new VideoPlayer(source); }, VideoView: makeVideoView(api), isPictureInPictureSupported: function () { return true; } },
        "expo-secure-store": makeSecureStore(api),
        expo: { __esModule: true, useEvent: useEvent, useEventListener: useEventListener },
        "react-native-reanimated": kit.reanimated,
        "react-native-gesture-handler": kit.gestures,
      };
      // Bayit's own versions of packages with Swift / Kotlin (phoneKit.js).
      var phoneMods = self.__phoneKit({ React: React, api: api, start: start, rn: RN, kit: kit, ask: api.__ask, listen: api.__listen, db: appDb, HostRef: HostRef, Icon: Icon, view: view });
      Object.keys(phoneMods).forEach(function (n) {
        var made = null;
        Object.defineProperty(builtins, n, { enumerable: true, configurable: true, get: function () { return made || (made = phoneMods[n]()); } });
      });
      // Tailwind's words in className, for a project that has them.
      wind = null;
      if (start.paths && start.paths.wind) {
        var win = start.window || { width: 390, height: 844 }, words = self.__wind({ dark: start.scheme === "dark", width: win.width, height: win.height, os: start.os, rtl: !!start.rtl });
        var brand = Object.keys(start.paths.wind).length ? start.paths.wind : null, looks = {};
        wind = function (w) { return looks[w] || (looks[w] = words(w, brand)); };
        var asIs = function (C) { return C; };
        ["nativewind", "react-native-css", "uniwind", "react-native-css-interop"].forEach(function (n) {
          var scheme = { colorScheme: start.scheme || "light", setColorScheme: function () {}, toggleColorScheme: function () {} };
          builtins[n] = { __esModule: true, cssInterop: asIs, remapProps: asIs, styled: asIs, useCssElement: function (C, p) { return h(C, p); }, withUniwind: asIs, vars: function () { return {}; }, useColorScheme: function () { return scheme; }, colorScheme: { get: function () { return scheme.colorScheme; }, set: function () {} }, useUniwind: function () { return { theme: scheme.colorScheme }; }, Uniwind: { setTheme: function () {} }, useCSSVariable: function () { return undefined; }, useUnstableNativeVariable: function () { return undefined; }, verifyInstallation: function () { return true; } };
          ["components", "components/index", "components/react-native-safe-area-context"].forEach(function (x) { builtins[n + "/" + x] = RN; });
        });
      }
      // "expo" gives out everything of expo-modules-core too.
      (function (core) { Object.keys(core).forEach(function (n) { if (n !== "default" && !(n in builtins.expo)) builtins.expo[n] = core[n]; }); })(builtins["expo-modules-core"]);
      builtins.expo.registerRootComponent = function (C) { RN.AppRegistry.registerComponent("main", function () { return C; }); };
      // Screens by files (expo-router), for a project that has them.
      var router = null;
      {
        var at = ((start.paths && start.paths.router) || "app") + "/";
        Object.defineProperty(builtins, "expo-router", { enumerable: true, configurable: true, get: function () {
          return router || (router = self.__routerKit({ React: React, rn: RN, start: start, Icon: Icon, symbol: builtins["expo-symbols"].SymbolView,
            files: Object.keys(byPath).filter(function (p) { return p.slice(0, at.length) === at; }).map(function (p) { return p.slice(at.length); }),
            load: function (f) { return req("./" + byPath[at + f]); } }));
        } });
        ["native-tabs", "unstable-native-tabs", "ui"].forEach(function (x) { Object.defineProperty(builtins, "expo-router/" + x, { enumerable: false, get: function () { var r = builtins["expo-router"]; return x === "ui" ? r.__ui : r.__native; } }); });
        ["entry", "stack", "tabs", "build/layouts/Tabs"].forEach(function (x) { Object.defineProperty(builtins, "expo-router/" + x, { enumerable: false, get: function () { var r = builtins["expo-router"]; return x === "stack" ? Object.assign({ default: r.Stack }, r) : /abs$/.test(x) ? Object.assign({ default: r.Tabs }, r) : r; } }); });
      }
      // Packages with Swift / Kotlin that aren't in this build: the project still
      // opens. Their parts are drawn as an empty box with the name, and calling
      // one says once that it isn't there.
      var AWAY = {};
      (start.away || []).forEach(function (n) { AWAY[n] = 1; });
      var toldAway = {};
      function standIn(n) {
        var tell = function (what) {
          if (toldAway[n]) return;
          toldAway[n] = 1;
          report(new Error(n + ": " + what + " צריכה קוד Swift או Kotlin שלא נמצא בגרסה הזו של בית. החלק הזה לא יעבוד, והשאר כן"), "event");
        };
        var made = {};
        var part = function (name) {
          var Part = function (p) {
            React.useEffect(function () { tell("<" + name + ">"); }, []);
            return h("View", { style: [{ minHeight: 44, borderWidth: 1, borderStyle: "dashed", borderColor: "#8E8E93", borderRadius: 8, alignItems: "center", justifyContent: "center", padding: 8 }, p.style] },
              h("Text", { style: { color: "#8E8E93", fontSize: 12 } }, n), p.children && typeof p.children !== "function" ? p.children : null);
          };
          Part.displayName = name;
          return Part;
        };
        var call = function (name) {
          var f = function (a) {
            tell(name + "()");
            if (/^(wrap|with|create)/.test(name) && (typeof a === "function" || (a && a.$$typeof))) return a;
            if (/^use[A-Z]/.test(name)) return new Proxy({}, { get: function (t, k) { return typeof k === "string" && k !== "then" ? member(k) : undefined; } });
            if (!/^(get|is|has|request|load|start|stop|open|show|fetch|check|set|read|write|connect|present|confirm|create)/.test(name)) return undefined;
            var no = Promise.reject(new Error(n + "." + name));
            no.catch(function () {}); // said once already
            return no;
          };
          return new Proxy(f, { get: function (t, k) { return k in t ? t[k] : typeof k === "string" && k !== "then" ? member(k) : undefined; } });
        };
        var member = function (k) { return made[k] || (made[k] = /^[A-Z]/.test(k) && !/^[A-Z0-9_]+$/.test(k) ? part(k) : call(k)); };
        return new Proxy({ __esModule: true }, { get: function (t, k) { return k in t ? t[k] : typeof k !== "string" || k === "then" ? undefined : k === "default" ? made.default || (made.default = Object.assign(part(n), {})) : member(k); } });
      }
      // Bundled packages (lodash, dayjs, zustand): no network needed.
      var PKGS = self.__sandboxPackages || {};
      for (var pk in PKGS) builtins[pk] = PKGS[pk];
      if (PKGS.zustand && !PKGS.zustand.default) builtins.zustand = Object.assign({}, PKGS.zustand, { __esModule: true, default: PKGS.zustand.create });
      builtins["expo/fetch"] = { __esModule: true, fetch: function (u, o) { return fetch(u, o); } };
      builtins["@expo/metro-runtime"] = {};
      builtins["server-only"] = builtins["client-only"] = {};
      // JSX compiled by packages with React's automatic runtime.
      var jsxRt = function (type, props, key) {
        var p = Object.assign({}, props);
        if (key !== undefined) p.key = key;
        return React.createElement(type, p);
      };
      builtins["react/jsx-runtime"] = builtins["react/jsx-dev-runtime"] = { jsx: jsxRt, jsxs: jsxRt, jsxDEV: jsxRt, Fragment: React.Fragment };

      // ---- native packages compiled into this build (engine/native) ----
      // Functions ask the app (they return promises); components are drawn by the app.
      var NATIVE = start.native || {};
      Object.keys(NATIVE).forEach(function (pkg) {
        var d = NATIVE[pkg];
        var call = function (path) { return function () { return api.native(pkg, path, [].slice.call(arguments)); }; };
        var m = { __esModule: true };
        if (d.error) {
          var fail = function () { throw new Error(d.error); };
          builtins[pkg] = new Proxy({}, { get: function () { return fail; } });
          return;
        }
        (d.functions || []).forEach(function (f) { m[f] = call(f); });
        (d.components || []).forEach(function (c) { if (c !== "default") m[c] = "Native:" + pkg + ":" + c; });
        Object.keys(d.values || {}).forEach(function (k) { m[k] = d.values[k]; });
        Object.keys(d.objects || {}).forEach(function (o) {
          var obj = Object.assign({}, d.objects[o].values || {});
          d.objects[o].functions.forEach(function (f) { obj[f] = call(o + "." + f); });
          m[o] = obj;
        });
        if ((d.components || []).indexOf("default") >= 0) m.default = "Native:" + pkg + ":default";
        else if (typeof m.default !== "function") m.default = m;
        builtins[pkg] = m;
      });

      // Expo UI's modifiers (padding(), font()...): plain objects, made right here.
      var EUI = self.__expoUiModifiers;
      if (EUI) {
        builtins["@expo/ui/swift-ui/modifiers"] = Object.assign({ __esModule: true }, EUI.swiftUi);
        builtins["@expo/ui/jetpack-compose/modifiers"] = Object.assign({ __esModule: true }, EUI.compose);
      }

      // ---- npm packages the user installed (packages.js says how they are kept) ----
      var PK = start.packages || {};
      // One of Bayit's own (lodash, dayjs, zustand) in another version the app installed.
      Object.keys(PKGS).forEach(function (n) { if (PK[n] && PK[n].user && (!PK[n].entries || PK[n].entries[""] !== undefined)) Object.defineProperty(builtins, n, { enumerable: true, configurable: true, get: function () { return pkLoad(n, pkEntry(n, "")); } }); });
      var pkCache = {};
      var nodeKit = self.__nodeKit ? self.__nodeKit(function (n) { return builtins[n]; }, api) : { modules: {}, process: {}, missing: function (n) { throw new Error(n); }, names: {} };
      if (start.paths && start.paths.env) Object.assign(nodeKit.process.env, start.paths.env);
      appProcess = nodeKit.process;
      if (!appProcess.env) appProcess.env = {};
      var pkName = function (s) { var p = s.split("/"); return s.charAt(0) === "@" ? p.slice(0, 2).join("/") : p[0]; };
      var pkNorm = function (p) {
        var out = [];
        p.split("/").forEach(function (x) { if (!x || x === ".") return; if (x === "..") out.pop(); else out.push(x); });
        return out.join("/");
      };
      var pkFile = function (files, p) {
        p = pkNorm(p);
        var ends = [".native.js", ".native.ts", ".native.tsx", "", ".js", ".cjs", ".mjs", ".jsx", ".json", ".ts", ".tsx"];
        var c = ends.map(function (e) { return p + e; }).concat(ends.slice(0, 3).concat(ends.slice(4)).map(function (e) { return (p ? p + "/" : "") + "index" + e; }));
        if (/\.[cm]?jsx?$/.test(p)) c.push(p.replace(/\.[cm]?jsx?$/, ".ts"), p.replace(/\.[cm]?jsx?$/, ".tsx"));
        for (var i = 0; i < c.length; i++) if (c[i] && files[c[i]] !== undefined) return c[i];
        if (files[p + "/package.json"] !== undefined) {
          try {
            var pj = JSON.parse(files[p + "/package.json"]);
            var mains = [pj["react-native"], pj.browser, pj.main, pj.module];
            for (var k = 0; k < mains.length; k++) { var r = typeof mains[k] === "string" && pkFile(files, p + "/" + mains[k]); if (r) return r; }
          } catch (e) {}
        }
        return null;
      };
      // The file an import of the package (or of a path in it) opens.
      var pkEntry = function (key, sub) {
        var p = PK[key];
        if (p.entries && p.entries[sub] !== undefined) return p.entries[sub];
        if (!sub && p.main) return p.main;
        if (!p.entries && sub) {
          // Installed before entries were kept: its own "exports" say it.
          var way = function (x) {
            if (typeof x === "string") return pkFile(p.files, x);
            var c = ["react-native", "browser", "require", "default", "import"];
            for (var i = 0; x && i < c.length; i++) { var f = x[c[i]] && way(x[c[i]]); if (f) return f; }
            return null;
          };
          try { var ex = JSON.parse(p.files["package.json"]).exports; var hit = ex && ex["./" + sub] && way(ex["./" + sub]); if (hit) return hit; } catch (e) {}
        }
        return pkFile(p.files, sub);
      };
      // Compiled the first time it is needed: import/export, JSX and TypeScript.
      var pkCompile = function (code, file) {
        code = code.replace(/\bimport\.meta\.url\b/g, '"file:///' + file + '"').replace(/\bimport\.meta\b/g, "({})");
        var ts = /\.tsx?$/.test(file);
        if (!ts && !/(^|[\n;}]|\*\/)\s*(import|export)\b/.test(code) && !/<[A-Za-z][\w.-]*[\s\/>]/.test(code) && !/\.mjs$/.test(file)) return code;
        // Plain JavaScript that only looked like something else (minified code): as it is.
        if (!ts && !/\.mjs$/.test(file)) try { new Function(code); return code; } catch (e) {}
        var kinds = ts ? (/x$/.test(file) ? ["jsx", "typescript", "imports"] : ["typescript", "imports"]) : /@flow/.test(code) ? ["jsx", "flow", "imports"] : ["jsx", "imports"];
        try {
          return S.transform(code, { transforms: kinds, production: true, jsxRuntime: "classic" }).code;
        } catch (e) {
          if (ts) throw e;
          return code; // plain JS that only looked like JSX
        }
      };
      var pkLoad = function (name, file) {
        var key = name + ":" + file;
        if (pkCache[key]) return pkCache[key].exports;
        var files = PK[name].files;
        var module = { exports: {}, id: key, loaded: false };
        pkCache[key] = module;
        try {
          if (/\.json$/i.test(file)) module.exports = JSON.parse(files[file]);
          else if (/\.(png|jpe?g|gif|webp)$/i.test(file)) module.exports = { uri: files[file] };
          else {
            var dir = file.indexOf("/") >= 0 ? file.slice(0, file.lastIndexOf("/")) : "";
            var links = (PK[name].links || {})[file] || {};
            var localReq = function (spec) {
              spec = String(spec);
              if (Object.prototype.hasOwnProperty.call(links, spec)) {
                if (links[spec] === false) return {};
                spec = links[spec];
                if (spec.slice(0, 2) === "./") return pkLoad(name, spec.slice(2));
              }
              if (/\.(css|scss|ttf|otf|woff2?|mp3|wav|svg|html)$/i.test(spec)) return {}; // not kept
              if (spec.charAt(0) === "." || spec.charAt(0) === "/") {
                var f = pkFile(files, spec.charAt(0) === "/" ? spec : dir + "/" + spec);
                if (!f) throw new Error("לא נמצא " + spec + " בתוך " + name);
                return pkLoad(name, f);
              }
              return pkgRequire(spec, name);
            };
            new Function("module", "exports", "require", "process", "global", "__filename", "__dirname", "React", pkCompile(files[file], file) + "\n//# sourceURL=" + name + "/" + file)(
              module, module.exports, localReq, nodeKit.process, self, "/" + file, "/" + dir, React);
          }
          module.loaded = true;
        } catch (e) {
          delete pkCache[key];
          if (e instanceof ReferenceError && /\b(window|document|HTMLElement|navigator)\b/.test(e.message)) {
            var web = new Error(name + " עובדת רק בתוך דף אינטרנט (היא מחפשת " + /\b(window|document|HTMLElement|navigator)\b/.exec(e.message)[1] + "). אפשר להשתמש בה באפליקציית אינטרנט (HTML) בבית");
            web.__module = name;
            throw web;
          }
          if (e && typeof e === "object" && !e.__module) { try { e.__module = name; } catch (x) {} }
          throw e;
        }
        return module.exports;
      };
      // A file from inside react-native itself ("react-native/Libraries/...").
      function rnInside(sub) {
        if (sub === "package.json") return { version: "0.88.2" };
        var last = sub.split("/").pop().replace(/\.js$/, "");
        var part = last in RN ? RN[last] : undefined;
        if (last === "NewAppScreen") part = { Colors: { primary: "#1292B4", white: "#FFF", lighter: "#F3F3F3", light: "#DAE1E7", dark: "#444", darker: "#222", black: "#000" }, Header: function () { return h("Text", { style: { fontSize: 32, fontWeight: "700", textAlign: "center", padding: 32 } }, "Welcome to React Native"); }, LearnMoreLinks: function () { return null; }, ReloadInstructions: function () { return null; }, DebugInstructions: function () { return null; } };
        if (part === undefined) return Object.assign({ __esModule: true, default: RN }, { version: { major: 0, minor: 88, patch: 0 } }, RN);
        return Object.assign({ __esModule: true, default: part }, typeof part === "object" ? part : {});
      }
      // from: the package that asks. It gets the version of a package it was given.
      function pkgRequire(spec, from) {
        spec = String(spec).replace(/^node:/, "").replace(/\/$/, "").replace(/^expo-router\/build\//, "expo-router/");
        if (builtins[spec]) return builtins[spec];
        var n = pkName(spec);
        var sub = spec.slice(n.length + 1);
        var use = from && PK[from] && PK[from].use;
        var key = use && use[n] || n;
        // Its own copy of one of Node's modules goes before Bayit's small one.
        if (from && !PK[key] && nodeKit.modules[spec]) return nodeKit.modules[spec]();
        if (!PK[key] && nodeKit.names[n]) {
          var alias = nodeKit.names[n];
          if (typeof alias === "string" && PK[alias]) { key = alias; sub = ""; }
          else return nodeKit.missing(spec);
        }
        if (sub && n === "react-native") return builtins[spec] = rnInside(sub);
        if (sub && n === "expo-router" && !builtins["expo-router"]) return standIn(n);
        if (sub && n === "expo" && sub === "package.json") return { version: "58.1.4" };
        if (sub && builtins[n] && !PK[key]) {
          // lodash/isEqual, zustand's middleware...
          if (n === "lodash" && typeof builtins.lodash[sub.replace(/\.js$/, "")] === "function") return builtins.lodash[sub.replace(/\.js$/, "")];
          throw new Error("אין " + spec + " בבית. מתקינים אותה בשם הזה, " + spec + ", ב\"חבילות\"");
        }
        if (!PK[key] && AWAY[n]) return builtins[n] = standIn(n);
        if (!PK[key]) {
          var miss = new Error("החבילה " + n + " לא מותקנת. מוסיפים אותה בדף של האפליקציה, ב\"חבילות\"");
          miss.__missing = spec;
          throw miss;
        }
        var f = pkEntry(key, sub);
        if (!f || PK[key].files[f] === undefined) {
          var gone = new Error("אין ב-" + n + " קובץ בשם " + (sub || "הראשי"));
          if (sub) gone.__missing = spec;
          throw gone;
        }
        return pkLoad(key, f);
      }

      // A project keeps its folders (app.paths, projectFiles.js): an import is
      // looked for from the file that asks, as it would be on a computer.
      var PATHS = start.paths && start.paths.files ? start.paths : null;
      var byPath = {};
      if (PATHS) Object.keys(PATHS.files).forEach(function (n) { if (n) byPath[PATHS.files[n]] = n; });
      var PICS = null;
      var pics = function () { if (!PICS) { PICS = {}; if (modules.pictures) try { PICS = req("pictures") || {}; } catch (e) {} } return PICS; };
      var ENDS = (function () { var out = []; ["." + start.os, ".native", ""].forEach(function (os) { [".tsx", ".ts", ".jsx", ".js", ".mjs", ".json"].forEach(function (e) { out.push(os + e); }); }); return [""].concat(out); })();
      function placeOf(p) {
        p = pkNorm(p);
        for (var i = 0; i < ENDS.length; i++) if (byPath[p + ENDS[i]]) return { name: byPath[p + ENDS[i]] };
        for (var j = 1; j < ENDS.length; j++) if (byPath[(p ? p + "/" : "") + "index" + ENDS[j]]) return { name: byPath[(p ? p + "/" : "") + "index" + ENDS[j]] };
        var pic = pics();
        if (pic[p]) return { uri: pic[p] };
        var big = p.replace(/(\.[a-z0-9]+)$/i, "@2x$1"), huge = p.replace(/(\.[a-z0-9]+)$/i, "@3x$1");
        return pic[big] ? { uri: pic[big] } : pic[huge] ? { uri: pic[huge] } : null;
      }
      function inProject(raw, from) {
        if (!PATHS) return null;
        if (raw.charAt(0) === ".") {
          var dir = from.indexOf("/") >= 0 ? from.slice(0, from.lastIndexOf("/")) : "";
          return placeOf(dir + "/" + raw);
        }
        var al = PATHS.aliases || [];
        for (var i = 0; i < al.length; i++) {
          if (raw.slice(0, al[i][0].length) !== al[i][0]) continue;
          var hit = placeOf(al[i][1] + raw.slice(al[i][0].length));
          if (hit) return hit;
        }
        return null;
      }
      // SVG kept as text (SvgXml, .svg files): its tags as react-native-svg's parts.
      var svgSeen = {};
      function svgRead(xml) {
        if (svgSeen[xml]) return svgSeen[xml];
        var top = { kids: [] }, at = [top], vars = {};
        xml.replace(/<style[^>]*>([\s\S]*?)<\/style>/g, function (all, css) { css.replace(/\.([\w-]+)\s*\{([^}]*)\}/g, function (a, n, body) { vars[n] = body; return a; }); return ""; });
        xml.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(style|metadata|title|desc)\b[\s\S]*?<\/\1>/gi, "").replace(/<(\/?)([\w:]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g, function (all, end, tag, attrs, self_, text) {
          var now = at[at.length - 1];
          if (text) { if (text.trim() && now.tag && /text|tspan/i.test(now.tag)) now.kids.push(text.trim()); return ""; }
          if (end) { if (at.length > 1) at.pop(); return ""; }
          var p = {};
          var put = function (k, v) { p[k.replace(/^xlink:/, "").replace(/[-:](\w)/g, function (a, c) { return c.toUpperCase(); })] = v; };
          attrs.replace(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g, function (a, k, v1, v2) {
            var v = v1 !== undefined ? v1 : v2;
            if (/^xmlns/.test(k)) return a;
            if (k === "class") { String(v).split(/\s+/).forEach(function (n) { (vars[n] || "").split(";").forEach(function (d) { var i = d.indexOf(":"); if (i > 0) put(d.slice(0, i).trim(), d.slice(i + 1).trim()); }); }); return a; }
            if (k === "style") { v.split(";").forEach(function (d) { var i = d.indexOf(":"); if (i > 0) put(d.slice(0, i).trim(), d.slice(i + 1).trim()); }); return a; }
            put(k, v); return a;
          });
          var node = { tag: tag, props: p, kids: [] };
          now.kids.push(node);
          if (!self_) at.push(node);
          return "";
        });
        return svgSeen[xml] = top.kids.filter(function (x) { return x.tag && x.tag.toLowerCase() === "svg"; })[0] || null;
      }
      function SvgXml(p) {
        var s = typeof p.xml === "string" ? svgRead(p.xml) : null;
        if (!s) return null;
        var fill = p.fill, color = p.color;
        var draw = function (n, i) {
          if (typeof n === "string") return n;
          var P = SVG[n.tag.charAt(0).toUpperCase() + n.tag.slice(1)];
          if (!P) return null;
          var q = Object.assign({ key: i }, n.props);
          ["fill", "stroke"].forEach(function (k) { if (q[k] === "currentColor") q[k] = color || "#000"; });
          return h.apply(null, [P, q].concat(n.kids.map(draw)));
        };
        var q = Object.assign({}, s.props, p, { xml: undefined });
        if (!q.viewBox && s.props.width) q.viewBox = "0 0 " + parseFloat(s.props.width) + " " + parseFloat(s.props.height);
        if (fill === undefined) delete q.fill; 
        return h.apply(null, [SVG.default || SVG.Svg, q].concat(s.kids.map(draw)));
      }
      SVG.SvgXml = SVG.SvgXml || SvgXml;
      // import Logo from "./logo.svg": a part to draw (<Logo width={40} />), and a picture's source too.
      var svgs = {};
      function svgPart(uri) {
        if (svgs[uri]) return svgs[uri];
        var part = svgs[uri] = function (p) { return h(SvgXml, Object.assign({}, p, { xml: atobText(uri) })); };
        part.uri = uri;
        return part;
      }
      function atobText(uri) {
        var i = uri.indexOf(","), body = uri.slice(i + 1);
        if (!/;base64/.test(uri.slice(0, i))) return decodeURIComponent(body);
        var bin = atob(body), out = new Uint8Array(bin.length);
        for (var k = 0; k < bin.length; k++) out[k] = bin.charCodeAt(k);
        return new TextDecoder().decode(out);
      }
      function reqFrom(from) {
        return function (raw) {
          raw = String(raw).replace(/^expo-router\/build\//, "expo-router/");
          // A package of that name goes before an alias that takes everything.
          if (raw.charAt(0) !== "." && (builtins[raw] || PK[pkName(raw)])) return req(raw);
          var hit = inProject(raw, from);
          if (hit) return hit.name ? req("./" + hit.name) : /^data:image\/svg/.test(hit.uri) ? svgPart(hit.uri) : { uri: hit.uri };
          if (PATHS && (raw.charAt(0) === "." || /^[@~]\//.test(raw))) {
            var miss = new Error("לא נמצא " + raw + (from ? " (מתוך " + from + ")" : ""));
            if (/\.(png|jpe?g|gif|webp|svg|ttf|otf|woff2?|mp3|wav|m4a|mp4|css)$/i.test(raw)) return { uri: "" }; // too big to come along, or not used here
            throw miss;
          }
          return req(raw);
        };
      }

      function req(name) {
        var raw = String(name);
        if (builtins[raw]) return builtins[raw];
        if (raw.charAt(0) !== "." && (PK[pkName(raw)] || (AWAY[pkName(raw)] && !modules[raw]) || (!modules[raw] && (/[\/:]/.test(raw) || nodeKit.names[raw])))) return pkgRequire(raw, null);
        name = raw.replace(/^\.\//, "").replace(/\.(jsx|tsx|js|ts)$/, "");
        if (builtins[name]) return builtins[name];
        if (loaded[name]) return loaded[name].exports;
        var m = modules[name];
        if (!m) {
          var none = new Error('אין מודול בשם "' + name + '". אם זו חבילה מ-npm, מוסיפים אותה בדף של האפליקציה, ב"חבילות"');
          if (raw.charAt(0) !== ".") none.__missing = raw;
          throw none;
        }
        var module = { exports: {} };
        loaded[name] = module;
        try {
          var lang = m.lang || "js";
          var mine = PATHS && PATHS.files[name] !== undefined ? reqFrom(PATHS.files[name]) : req;
          if (lang === "jsx") module.exports = runModule(m.code, api, mine, module);
          else if (lang === "js") new Function("api", "module", "exports", "require", "process", '"use strict";\n' + m.code)(api, module, module.exports, mine, appProcess);
          else {
            if (!LANGS[lang] && self.__installLang) self.__installLang(lang);
            var out = LANGS[lang].run(m.code, api, mine, true, start.modules || []);
            if (out !== undefined) module.exports = out;
          }
        } catch (e) {
          delete loaded[name];
          if (!e.__module) e.__module = name;
          throw e;
        }
        return module.exports;
      }

      // ---- the app's code: it exports (or defines) App ----
      var App;
      var uiApp = null; // an app in Python, Lua or Ruby (uiKit.js)
      if (start.lang && start.lang !== "jsx") {
        try {
          if (self.__installLang) { self.__installLang("ui"); if (!(start.lang === "python" && start.extras && start.extras.python)) self.__installLang(start.lang); }
          uiApp = App = self.__uiKit({ React: React, rn: RN, api: api, db: appDb, start: start, require: req, report: report, lang: start.lang, code: start.code, modules: start.modules || [], extras: start.extras || {},
            busy: function (ms) { post({ type: "busy", ms: ms }); } });
          start.extras = null; // big, and used
        } catch (e) { report(e, "start"); }
      } else try {
        var mainExports = runModule(start.code, api, PATHS && PATHS.files[""] !== undefined ? reqFrom(PATHS.files[""]) : req);
        App = typeof mainExports === "function" ? mainExports
          : mainExports && (mainExports.default || mainExports.App);
        // AppRegistry.registerComponent("name", () => App), as in a project's index.js.
        if (typeof App !== "function" && kit.registered()) App = kit.registered();
        // A class, memo() or forwardRef() as the app itself.
        if (App && typeof App === "object" && App.$$typeof) { var Made = App; App = function App() { return h(Made, null); }; }
        if (typeof App !== "function") throw new Error("הקוד צריך export default function App() { ... }");
      } catch (e) {
        report(e, "start");
        return { api: api, event: function () {}, data: function () {}, env: function () {}, liveDone: function () {}, stop: function () {} };
      }
      function render() {
        R.updateContainer(React.createElement(App, null), root, null, null);
      }
      render();

      return {
        api: api,
        back: function () { return kit.back() || (router && router.__back()) || (uiApp && uiApp.back()) || navBack(); },
        env: kit.env,
        // The app drew what moved: more can come.
        liveDone: function () { liveOut = Math.max(0, liveOut - 1); sendLive(); },
        event: function (handlerId, args) {
          var inst = instances[handlerId.slice(0, handlerId.indexOf(":"))];
          eventAt = Date.now();
          var prop = handlerId.slice(handlerId.indexOf(":") + 1);
          var isMod = /^modifiers\.\d+$/.test(prop);
          var mods = inst && inst.props && inst.props.modifiers;
          var fn = isMod ? mods && mods[+prop.slice(10)] && mods[+prop.slice(10)].eventListener : inst && inst.props && inst.props[prop];
          if (typeof fn !== "function") return;
          var prev = priority;
          priority = C.DiscreteEventPriority;
          try {
            // Touches and layouts arrive as plain objects; give them the
            // shape React Native code expects (e.nativeEvent.locationX).
            var a = (args || []).map(function (x) {
              if (isMod || !x || typeof x !== "object" || Array.isArray(x) || /^on(Stroke|Move|Drop)$/.test(prop)) return x;
              var ne = /^on(Layout)$/.test(prop) ? { layout: x } : /^onScroll|^onMomentumScroll/.test(prop) ? { contentOffset: { x: x.x || 0, y: x.y || 0 }, contentSize: x.content, layoutMeasurement: x.size } : /^onContentSizeChange$/.test(prop) ? null : x;
              if (ne === null) return x;
              return Object.assign(fakeEvent({ nativeEvent: ne }), x);
            });
            var r = fn.apply(null, a);
            if (r && typeof r.then === "function") r.then(null, function (e) { report(e, "event"); });
          } catch (e) {
            report(e, "event");
          } finally {
            priority = prev;
          }
        },
        data: function (nextData, nextStore) {
          if (nextData) data = nextData;
          if (nextStore) appStore = Object.assign({}, nextStore);
          dataListeners.concat(storeListeners).forEach(function (f) { f(); });
          if (uiApp) uiApp.changed();
        },
        // The app lost its copy of the tree: send all of it again.
        resync: function () { post({ type: "tree", tree: serialize(true), patch: false }); },
        stop: function () { kit.stop(); R.updateContainer(null, root, null, null); },
      };
    },
  };
})();
`;


// ---- SQLite for apps (sql.js, runs in the sandbox) ----
// open(base64 or null, onSave) resolves to the app's database. Every change
// is saved a moment later as one base64 file, through onSave.
const SQL = String.raw`
(function () {
  function fromB64(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function toB64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  var lib = null;
  self.__sandboxLangs = self.__sandboxLangs || {};
  self.__sandboxLangs.sql = {
    open: function (b64, onSave) {
      lib = lib || self.__initSqlJs({ wasmBinary: fromB64(self.__sqlWasm) });
      return lib.then(function (SQL) {
        var raw;
        try { raw = b64 ? new SQL.Database(fromB64(b64)) : new SQL.Database(); }
        catch (e) { raw = new SQL.Database(); }
        var listeners = [];
        var timer = null;
        function changed() {
          listeners.slice().forEach(function (f) { try { f(); } catch (e) {} });
          clearTimeout(timer);
          timer = setTimeout(function () { timer = null; onSave(toB64(raw.export())); }, 300);
        }
        function args(p) { return p === undefined || p === null ? [] : p; }
        function all(sql, params) {
          var st = raw.prepare(String(sql));
          try {
            st.bind(args(params));
            var out = [];
            while (st.step()) out.push(st.getAsObject());
            return out;
          } finally { st.free(); }
        }
        var inTx = 0;
        var db = {
          all: all,
          get: function (sql, params) { return all(sql, params)[0] || null; },
          run: function (sql, params) {
            raw.run(String(sql), args(params));
            var res = { changes: raw.getRowsModified(), lastId: (all("SELECT last_insert_rowid() AS id")[0] || {}).id };
            if (!inTx) changed();
            return res;
          },
          exec: function (sql) { raw.exec(String(sql)); if (!inTx) changed(); },
          transaction: function (fn) {
            raw.exec("BEGIN");
            inTx++;
            try { var r = fn(db); inTx--; raw.exec("COMMIT"); changed(); return r; }
            catch (e) { inTx--; try { raw.exec("ROLLBACK"); } catch (x) {} throw e; }
          },
          subscribe: function (f) {
            listeners.push(f);
            return function () { var i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); };
          },
          // Saves now (the app also saves a moment after each change).
          flush: function () { if (timer) { clearTimeout(timer); timer = null; onSave(toB64(raw.export())); } },
        };
        return db;
      });
    },
  };
})();
`;

// Ruby runs whole apps (uiKit.js) and is downloaded for them, so there is
// nothing here that could check a file of it: a mistake shows when the app opens.
const RUBY = String.raw`
self.__sandboxLangs.ruby = {
  check: function () {},
  run: function () { throw new Error("קוד Ruby עובד באפליקציות Ruby (עם def view), לא בסקריפטים"); },
};
`;

// Web apps: their pages and styles have nothing to check, and run as a page.
const PAGE_PART = (lang) => `self.__sandboxLangs.${lang} = { check: function () {}, run: function (code) { return code; } };`;

// Not a language: the code editor's "format" button, run with Prettier.
// format(code, lang) resolves with the tidied code.
const PRETTIER = String.raw`
(function () {
  var P = self.__prettier;
  self.__sandboxLangs.prettier = {
    format: function (code, lang) {
      return P.format(String(code), {
        parser: lang === "ts" ? "babel-ts" : "babel",
        plugins: P.plugins,
        printWidth: 60,
        tabWidth: 2,
      });
    },
  };
})();
`;

export const LANG_ADAPTERS = { ts: TS, lua: LUA, python: PYTHON, ruby: RUBY, html: PAGE_PART("html"), css: PAGE_PART("css"), jsx: JSX, sql: SQL, prettier: PRETTIER };
export const EXTRA_LANGS = Object.keys(LANG_ADAPTERS);
