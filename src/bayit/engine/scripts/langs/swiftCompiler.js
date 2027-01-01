/**
 * Swift, as it comes in a package's source, turned into JavaScript for the
 * runtime of objcRuntime.js + swiftRuntime.js. Swift leaves much unsaid
 * (".denied", manager.location, center.add(x)), so this knows Apple's classes
 * (iosApi.generated.js) and follows types far enough to name the Objective-C
 * method behind each call. What it can't follow is decided when it runs.
 * Kept as text (see adapters.js).
 *
 * self.__swiftCompile({ "ios/A.swift": source }, { api, consts, known: { Class: info } }) →
 *   { code, classes, frameworks, problems }
 */
export const SWIFT_COMPILER = String.raw`
(function () {
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
  function low(s) { var m = /^[A-Z]+(?=[A-Z][a-z]|$|\d)/.exec(s); return m ? m[0].toLowerCase() + s.slice(m[0].length) : s ? s[0].toLowerCase() + s.slice(1) : s; }
  var J = JSON.stringify;

  // ---- Apple's classes: "Name<Super|prop:T;+stat:T;method(T,T)R" a line ----
  var API = null;
  self.__iosApi = function (text) {
    if (API) return API;
    var lines = Object.create(null), made = Object.create(null);
    String(text || "").split("\n").forEach(function (l) { var i = l.indexOf("|"), m = /^(\w+)(!?)(?:<(\w+))?/.exec(l.slice(0, i)); if (!m) return; var b = l.slice(i + 1), was = lines[m[1]]; lines[m[1]] = was ? { proto: was.proto && !!m[2], sup: was.sup || m[3] || null, body: was.body + ";" + b } : { proto: !!m[2], sup: m[3] || null, body: b }; });
    function parts(s) { var o = [], d = 0, c = ""; for (var i = 0; i < s.length; i++) { var x = s[i]; if (x === "{") d++; if (x === "}") d--; if (x === "," && !d) { o.push(c); c = ""; } else c += x; } if (s.length) o.push(c); return o; }
    return API = {
      has: function (n) { return n in lines; },
      cls: function (n) {
        if (made[n]) return made[n]; var l = lines[n]; if (!l) return null;
        var c = made[n] = { n: n, sup: l.sup, proto: l.proto, p: Object.create(null), sp: Object.create(null), m: [] };
        l.body.split(";").forEach(function (x) {
          var st = x[0] === "+"; if (st) x = x.slice(1);
          var i = x.indexOf("("), j = x.indexOf(":");
          if (i < 0) { if (j > 0) (st ? c.sp : c.p)[x.slice(0, j)] = x.slice(j + 1); return; }
          var e = x.lastIndexOf(")"); c.m.push({ n: x.slice(0, i), a: parts(x.slice(i + 1, e)), r: x.slice(e + 1), st: st });
        });
        return c;
      },
      up: function (n, f) { for (var g = 0; n && g < 12; g++) { var c = this.cls(n); if (!c) return null; var r = f(c); if (r) return r; n = c.sup; } return null; },
    };
  };
  function swiftType(c) { // the table's short types as Swift's
    if (c === "s") return "String"; if (c === "n") return "Num"; if (c === "b") return "Bool"; if (c === "v" || c === "" || c === undefined) return c === "v" ? "Void" : "?"; if (c === "d") return "[String:?]"; if (c === "p") return "?";
    if (c[0] === "[") return "[" + swiftType(c.slice(1)) + "]";
    if (c[0] === "{") { var d = 0, o = [], x = "", s = c.slice(1, -1); for (var i = 0; i < s.length; i++) { if (s[i] === "{") d++; if (s[i] === "}") d--; if (s[i] === "," && !d) { o.push(x); x = ""; } else x += s[i]; } if (s) o.push(x); return "(" + o.map(swiftType).join(",") + ")->Void"; }
    return c;
  }
  var NUM = { Int: "Int", Int8: "Int", Int16: "Int", Int32: "Int", Int64: "Int", UInt: "Int", UInt8: "Int", UInt16: "Int", UInt32: "Int", UInt64: "Int", OSStatus: "Int", NSInteger: "Int", NSUInteger: "Int", Double: "Double", Float: "Double", CGFloat: "Double", Float32: "Double", Float64: "Double", TimeInterval: "Double", CLLocationDistance: "Double", CLLocationDegrees: "Double", CLLocationAccuracy: "Double", CLLocationDirection: "Double", CLLocationSpeed: "Double", NSString: "String", Substring: "String", Character: "String", StaticString: "String", Boolean: "Bool", AnyObject: "?", Any: "?", AnyHashable: "?", NSObjectProtocol: "?", NSNumber: "Num", NSDictionary: "[String:?]", NSMutableDictionary: "[String:?]", NSArray: "[?]", NSMutableArray: "[?]", id: "?" };
  var STRUCT = { CGRect: { origin: "CGPoint", size: "CGSize", width: "Double", height: "Double", minX: "Double", minY: "Double", maxX: "Double", maxY: "Double", midX: "Double", midY: "Double" }, CGPoint: { x: "Double", y: "Double" }, CGSize: { width: "Double", height: "Double" }, CLLocationCoordinate2D: { latitude: "Double", longitude: "Double" }, UIEdgeInsets: { top: "Double", left: "Double", bottom: "Double", right: "Double" }, CMTime: { seconds: "Double", value: "Int", timescale: "Int" }, CGAffineTransform: {}, NSRange: { location: "Int", length: "Int" }, CMTimeRange: { start: "CMTime", duration: "CMTime" }, CGVector: {}, NSOperatingSystemVersion: {}, MKCoordinateRegion: { center: "CLLocationCoordinate2D", span: "MKCoordinateSpan" }, MKCoordinateSpan: {} };
  // Swift's own names for Foundation's: the table has the Objective-C ones.
  var MAP = { Notification: "NSNotification", FileManager: "NSFileManager", UserDefaults: "NSUserDefaults" };
  var PSEUDO = /^(Date|Data|URL|UUID|Array|Set|Dictionary|DispatchQueue|DispatchTime|DispatchGroup|DispatchSemaphore|Notification\.Name|NSNotification\.Name|Task|Thread|JSONDecoder|JSONEncoder|Exception|GenericException|Exceptions|Promise|Unmanaged|MainActor|Result|ProcessInfo|Float|CGFloat|Locale|TimeZone|Calendar|DateComponents|CharacterSet|IndexSet|IndexPath|Measurement|Selector|Logger|OSLog|ExpoAppDelegate|EXPermissionsMethodsDelegate|AudioServices)\b/;
  var DSL = /^(Name|Constants?|Property|Function|AsyncFunction|Events|OnCreate|OnDestroy|OnStartObserving|OnStopObserving|OnAppContextDestroys|OnAppEntersForeground|OnAppEntersBackground|OnAppBecomesActive|View|ViewName|Prop|Class|Constructor|StaticFunction|StaticAsyncFunction|OnViewDidUpdateProps|OnViewDestroys|GroupView|DefineEvents|EventDispatcher)$/;
  var STD = { count: "Int", isEmpty: "Bool", first: "@", last: "@", keys: "[String]", values: "[@]", description: "String", uppercased: "String", lowercased: "String", hash: "Int", hashValue: "Int", debugDescription: "String", capitalized: "String", utf8: "[Int]", indices: "[Int]", lastPathComponent: "String", pathExtension: "String", deletingLastPathComponent: "String", deletingPathExtension: "String", isNaN: "Bool", isInfinite: "Bool", isFinite: "Bool", magnitude: "Double", localizedDescription: "String" };

  self.__swiftCompile = function (files, o) {
    var api = o.api, consts = o.consts, problems = [], heads = [], frameworks = {}, serial = 0;
    var types = Object.create(null), globals = Object.create(null), alias = Object.create(null), protoExt = Object.create(null);
    var lowConsts = null;
    function constOf(en, name) { // UIDeviceOrientation + faceUp → 5
      if (!lowConsts) { lowConsts = Object.create(null); for (var k in consts) lowConsts[k.toLowerCase()] = consts[k]; }
      var tries = [en + name, en + "k" + name], n = name.toLowerCase();
      for (var i = 0; i < tries.length; i++) if (tries[i].toLowerCase() in lowConsts) return lowConsts[tries[i].toLowerCase()];
      if (("k" + en + n).toLowerCase() in lowConsts) return lowConsts[("k" + en + n).toLowerCase()];
      return undefined;
    }
    var enumNames = null;
    function isEnum(n) { if (!enumNames) { enumNames = Object.create(null); String(o.enumText || "").split(";").forEach(function (e) { enumNames[e.slice(0, e.indexOf(":"))] = 1; }); } return n in enumNames || (n + "s") in enumNames; }
    function enumKey(n) { isEnum(n); return n in enumNames ? n : n + "s"; }

    // ---- types ----
    function objc(n) { // a type's name in Objective-C, or null
      if (!n || /[^\w.]/.test(n) || /^(Exception|GenericException|Module|Record|Promise|Function|Class|Property|Constants?|Task|Set|Array|Dictionary|Result|Selector|String|Int|Double|Bool|Num)$/.test(n)) return null; // Swift's and Expo's own
      var j = n.replace(/\./g, "");
      if (has(MAP, n)) return MAP[n];
      if (api.has(j)) return j; if (isEnum(j)) return j;
      if (api.has("NS" + j)) return "NS" + j; if (isEnum("NS" + j)) return "NS" + j;
      return null;
    }
    function norm(t) {
      if (!t) return "?";
      t = String(t);
      for (var g = 0; g < 5 && t in alias; g++) t = alias[t];
      if (has(NUM, t)) return NUM[t];
      if (t === "Self") return cur ? cur.n : "?";
      if (t[0] === "[" ) { var kv = pair(t); return kv ? "[" + norm(kv[0]) + ":" + norm(kv[1]) + "]" : "[" + norm(t.slice(1, -1)) + "]"; }
      if (t in types) return types[t].n;
      if (cur && (cur.n + "." + t) in types) return types[cur.n + "." + t].n;
      if (short[t]) return short[t];
      return t;
    }
    function pair(t) { if (t[0] !== "[") return null; var s = t.slice(1, -1), d = 0; for (var i = 0; i < s.length; i++) { if (/[\[(<]/.test(s[i])) d++; if (/[\])>]/.test(s[i]) && s[i - 1] !== "-") d--; if (s[i] === ":" && !d) return [s.slice(0, i), s.slice(i + 1)]; } return null; }
    function elem(t) { if (!t || t[0] !== "[") return "?"; var kv = pair(t); return kv ? kv[1] : t.slice(1, -1); }
    function fnParts(t) { // "(A,B)->R"
      if (!t || t[0] !== "(") return null; var d = 0, i = 0, ps = [], c = "";
      for (; i < t.length; i++) { var x = t[i]; if (/[\[(]/.test(x)) { if (d++) c += x; continue; } if (/[\])]/.test(x)) { if (!--d) break; c += x; continue; } if (x === "," && d === 1) { ps.push(c); c = ""; continue; } c += x; }
      if (c) ps.push(c); var r = t.slice(i + 1); if (r.slice(0, 2) !== "->") return null; return { a: ps[0] === "Void" && ps.length === 1 ? [] : ps, r: r.slice(2) };
    }
    var short = Object.create(null), cur = null, fn = null;
    function own(t) { return t && t in types ? types[t] : null; }
    /** An own type that has this name. One the package only added to (UIDevice) is Apple's for the rest. */
    function ownOf(t, n) { var w = own(t); return w && w.k === "ext" && !member(w, n) ? null : w; }
    function real(t) { var w = own(t); return w && w.k !== "ext" ? w : null; }
    function appleOf(tn, n) { return tn && tn[0] === "=" && !ownOf(tn.slice(1), n) ? tkey(tn.slice(1), 1) : tn; }
    function isNum(t) { return t === "Int" || t === "Double" || t === "Num"; }
    function letter(t) { t = norm(t); return t === "Int" ? "q" : t === "Double" || t === "Num" ? "d" : t === "Bool" ? "B" : real(t) && real(t).k === "enum" ? "@" : isEnum(objc(t) || "") ? "q" : has(STRUCT, t) ? "{" : "@"; }
    function desc(t) { // a type as the runtime needs it to take a value from JavaScript
      t = norm(t); var w = real(t); if (w) return { k: w.k === "enum" ? "e" : w.record ? "r" : "o", n: w.n };
      if (t[0] === "[") { var kv = pair(t); return kv ? { k: "d", of: desc(kv[1]) } : { k: "a", of: desc(t.slice(1, -1)) }; }
      return { k: t === "Int" ? "i" : t === "Double" ? "f" : t === "Bool" ? "b" : t === "String" ? "s" : "x", n: t };
    }

    // ---- what is declared, before any body ----
    var units = [], order = [];
    function info(n, k) { return n in types ? types[n] : (order.push(n), types[n] = { n: n, k: k, sup: [], vars: Object.create(null), funcs: [], cases: [], inits: [], bodies: [], nested: [] }); }
    function collect(it, outer, file) {
      if (it.s === "alias") { if (it.ty) alias[(outer ? outer.n + "." : "") + it.n] = it.ty, short[it.n] = undefined, alias[it.n] = it.ty; return; }
      if (it.s === "var" && !outer) { it.vs.forEach(function (v) { if (v.n) globals[v.n] = { v: v, t: v.ty, js: "$g_" + v.n, file: file }; }); return; }
      if (it.s === "func" && !outer) { (globals[it.n] = globals[it.n] || { f: [], js: "$f_" + it.n }).f && globals[it.n].f.push(it); it.js = "$f_" + it.n + "_" + (++serial); it.file = file; return; }
      if (it.s !== "type") return;
      var name = outer && it.k !== "extension" ? outer.n + "." + it.n : it.n;
      if (it.k === "extension") { var real = name in types ? name : short[name] || null; name = real || name; }
      var t = info(name, it.k === "extension" ? (types[name] ? types[name].k : "ext") : it.k);
      if (it.k !== "extension") { t.k = it.k; t.file = file; if (!(it.n in types) || it.n === name) short[it.n] = name; if (outer) outer.nested.push(name); }
      if (it.m && it.m.sel) t.objc = it.m.sel;
      it.sup.forEach(function (s) { if (t.sup.indexOf(s) < 0) t.sup.push(s); });
      it.items.forEach(function (x) {
        if (x.s === "case") { x.t = t; t.cases.push(x); }
        else if (x.s === "var") x.vs.forEach(function (v) { if (v.n) t.vars[v.n] = { v: v, t: v.ty, st: !!(x.m["static"] || x.m["class"]), let: x["let"], lazy: !!x.m.lazy, over: !!x.m.override, field: x.m["@Field"] || x.m["@Event"], file: file, calc: !!v.get, m: x.m }; });
        else if (x.s === "func") { x.file = file; if (x.n === "init") t.inits.push(x); else if (x.n !== "subscript") t.funcs.push(x); }
        else collect(x, t, file);
      });
    }
    var parsed = {};
    Object.keys(files).forEach(function (f) {
      var r = self.__swiftParse(files[f], {}); parsed[f] = r;
      r.problems.forEach(function (p) { problems.push({ file: f, line: p.line, what: p.what, where: p.where }); });
      String(files[f]).replace(/^\s*(?:@\w+\s+)?import\s+(\w+)/gm, function (_, n) { frameworks[n] = 1; return _; });
    });
    // Types first, then extensions of them.
    Object.keys(parsed).forEach(function (f) { parsed[f].items.forEach(function (x) { if (!(x.s === "type" && x.k === "extension")) collect(x, null, f); }); });
    Object.keys(parsed).forEach(function (f) { parsed[f].items.forEach(function (x) { if (x.s === "type" && x.k === "extension") collect(x, null, f); }); });
    Object.keys(types).forEach(function (n) { var t = types[n], x = t, g = 0; while (x && g++ < 10) { if (x.sup.some(function (s) { return /^(Record|ViewProps)$/.test(s); })) t.record = 1; if (x.sup.some(function (s) { return /^(Module|AnyModule)$/.test(s); })) t.module = 1; x = own(norm(x.sup[0])); } });
    function chain(t) { var out = [], g = 0; while (t && g++ < 12) { out.push(t); var s = null; t.sup.forEach(function (x) { var w = own(norm(x)); if (!s && w && w.k !== "protocol") s = w; }); t = s; } return out; }
    function appleSup(t) { var c = chain(t), l = c[c.length - 1]; for (var i = 0; i < l.sup.length; i++) { var n = objc(l.sup[i]); if (n && api.has(n) && !api.cls(n).proto) return n; } return null; }
    function member(t, n) { // of an own type: its variable or function, from it or above it
      var c = chain(t);
      for (var i = 0; i < c.length; i++) { if (n in c[i].vars) return { v: c[i].vars[n], of: c[i] }; var f = c[i].funcs.filter(function (x) { return x.n === n; }); if (f.length) return { f: f, of: c[i] }; }
      for (i = 0; i < c.length; i++) for (var j = 0; j < c[i].sup.length; j++) { var p = own(norm(c[i].sup[j])); if (p && p.k === "protocol") { if (n in p.vars) return { v: p.vars[n], of: p }; var g = p.funcs.filter(function (x) { return x.n === n; }); if (g.length) return { f: g, of: p }; } }
      return null;
    }

    // ---- names of methods in Objective-C ----
    var PREP = /^(with|for|from|to|by|at|in|on|of|and|using|as|into)([A-Z]|$)/;
    function selOf(f) {
      if (f.m && f.m.sel) return f.m.sel;
      if (!f.ps.length) return f.n;
      return f.n + f.ps.map(function (p, i) { return (i ? p.l || "" : p.l ? (PREP.test(p.l) ? cap(p.l) : "With" + cap(p.l)) : "") + ":"; }).join("");
    }
    /** Where Swift's base name and labels fall in "requestAuthorizationWithOptionsCompletionHandler": its selector and how much was left over. */
    function fit(name, base, labels) {
      if (name.slice(0, base.length) !== base) return null;
      var rest = name.slice(base.length), at = [], pos = 0, left = 0, i;
      if (!labels.length) return { sel: name, left: rest.length };
      if (labels[0]) { var c0 = cap(labels[0]), k = rest.indexOf(c0); if (k < 0) { var k2 = rest.toLowerCase().indexOf(labels[0].toLowerCase()); if (k2 < 0 || k2 > 6) return null; k = k2; } if (k > 24) return null; left += k === 4 && rest.slice(0, 4) === "With" ? 0 : k; pos = k + c0.length; }
      at.push(0);
      for (i = 1; i < labels.length; i++) { var c = labels[i] ? cap(labels[i]) : null, tail = c === null && i === labels.length - 1 ? /([A-Z][a-z]+)?(Handler|Completion|Block|Reply|Animations)$/.exec(rest.slice(pos)) : null, x = tail ? pos + tail.index : c === null ? pos : rest.indexOf(c, pos); if (x < 0) return null; at.push(x); pos = x + (c ? c.length : 0); }
      var sel = "";
      for (i = 0; i < at.length; i++) { var piece = rest.slice(at[i], i + 1 < at.length ? at[i + 1] : undefined); sel += (i ? low2(piece) : base + piece) + ":"; left += i && !labels[i] && /(Handler|Completion|Block|Reply|Animations)$/.test(piece) ? 0 : piece.length - (labels[i] ? labels[i].length : 0); }
      return { sel: sel, left: Math.max(0, left) };
    }
    function low2(s) { return s ? s[0].toLowerCase() + s.slice(1) : s; }
    /** The method of one of Apple's classes behind a Swift call. */
    function appleCall(cn, stat, base, labels, awaiting) {
      var best = null, extra = [[], ["error"], ["completionHandler"], ["completion"], ["options", "completionHandler"], ["options"]];
      if (awaiting) extra.unshift(["completionHandler"], ["completion"]);
      for (var e = 0; e < extra.length && !best; e++) {
        var ls = labels.concat(extra[e]);
        api.up(cn, function (c) {
          c.m.forEach(function (m) {
            if (m.st !== stat || m.a.length !== ls.length) return;
            var f = fit(m.n, base, ls); if (!f) return;
            if (extra[e][0] === "error" && m.a[m.a.length - 1] !== "p" && m.a[m.a.length - 1] !== "") return;
            if (!best || f.left < best.left) best = { sel: f.sel, left: f.left, m: m, more: extra[e] };
          });
          return best && best.left === 0;
        });
        if (best && best.left > 28 + (labels[0] === null ? 20 : 0)) best = null;
      }
      return best;
    }
    function appleInit(cn, labels) {
      var r = labels.length ? appleCall(cn, false, "init", labels) : null;
      if (r) return r;
      // A class method that makes one: alertControllerWithTitle:message:preferredStyle:
      var best = null;
      api.up(cn, function (c) { c.m.forEach(function (m) { if (!m.st || m.a.length !== labels.length || (m.r !== cn && m.r !== c.n)) return; var i = m.n.indexOf("With"); if (i < 0) return; var f = fit(m.n, m.n.slice(0, i), labels); if (f && (!best || f.left < best.left)) best = { sel: f.sel, left: f.left, m: m, stat: 1, more: [] }; }); return best && best.left === 0; });
      return best && best.left < 12 ? best : null;
    }
    function appleProp(cn, stat, n) { // the real name and type of a property
      return api.up(cn, function (c) {
        var p = stat ? c.sp : c.p;
        if (n in p) return { n: n, t: swiftType(p[n]) };
        if (/^is[A-Z]/.test(n)) { var q = low2(n.slice(2)); if (q in p) return { n: n, set: q, t: swiftType(p[q]) }; }
        for (var k in p) if (k.toLowerCase() === n.toLowerCase()) return { n: k, t: swiftType(p[k]) };
        for (var i = 0; i < c.m.length; i++) if (c.m[i].st === stat && !c.m[i].a.length && c.m[i].n === n) return { n: n, t: swiftType(c.m[i].r) };
        if (stat) {
          // UIDevice.current is currentDevice, UIColor.red is redColor
          for (k in p) if (k.slice(0, n.length) === n && c.n.toLowerCase().slice(-(k.length - n.length)) === k.slice(n.length).toLowerCase()) return { n: k, t: swiftType(p[k]) };
          for (i = 0; i < c.m.length; i++) { var m = c.m[i]; if (m.st && !m.a.length && m.n.slice(0, n.length) === n && c.n.toLowerCase().slice(-(m.n.length - n.length)) === m.n.slice(n.length).toLowerCase()) return { n: m.n, t: swiftType(m.r) }; }
        }
        return null;
      });
    }
    /** A method of an own class that answers one of Apple's delegates gets the delegate's own name. */
    function protoSel(t, f) {
      var best = null;
      chain(t).forEach(function (c) { c.sup.forEach(function (s) {
        var n = objc(s); if (!n || !api.has(n)) return;
        api.up(n, function (p) { p.m.forEach(function (m) { if (m.a.length !== f.ps.length) return; var ls = f.ps.map(function (q) { return q.l; }), x = fit(m.n, f.n, ls); if (!x && ls.length > 1 && ls[0]) { x = fit(m.n, f.n, [null].concat(ls.slice(1))); if (x && x.sel.indexOf(f.n + ":") !== 0) x = null; } if (x && (!best || x.left < best.left)) best = { sel: x.sel, left: x.left, m: m }; }); return null; });
      }); });
      return best && best.left < 60 ? best : null;
    }
    Object.keys(types).forEach(function (n) { var t = types[n]; t.funcs.concat(t.inits).forEach(function (f) { f.sel = selOf(f); if (t.k !== "protocol" && !f.m["static"] && !(f.m && f.m.sel) && f.n !== "init") { var p = protoSel(t, f); if (p) { f.sel = p.sel; f.apple = p.m; } } }); });

    // ---- code ----
    function Stop(w, l) { this.message = w; this.line = l; }
    var scopes = [], file = "", temps = [], waiting = false;
    function push() { scopes.push(Object.create(null)); }
    function pop() { scopes.pop(); }
    function let_(n, t) { var js = "$" + n.replace(/\W/g, "_") + "_" + (++serial); scopes[scopes.length - 1][n] = { js: js, t: norm(t) }; return js; }
    function find(n) { for (var i = scopes.length - 1; i >= 0; i--) if (n in scopes[i]) return scopes[i][n]; return null; }
    function R1(c, t) { return { c: c, t: t || "?" }; }
    function conv(e, want) { // a value into a place with a known type
      want = want && norm(want);
      if (want === "Int" && e.t !== "Int") return e.t === "Num" ? e.c : e.c;
      return e.c;
    }
    function exprs(list, wants) { return list.map(function (a, i) { return conv(X(a.e, wants && wants[i]), wants && wants[i]); }).join(","); }
    function code(list, wants) { return "[" + exprs(list, wants) + "]"; }
    function labels(as) { return as.map(function (a) { return a.l; }); }
    function lv(e) { return e.t === "id" || e.t === "mem" || e.t === "sub" || e.t === "opt" || e.t === "force"; }
    function copy(e, r) { return lv(e) && !isNum(r.t) && r.t !== "Bool" && r.t !== "String" && !(r.t in types && types[r.t].k !== "struct") && !objc(r.t) ? "R.cv(" + r.c + ")" : r.c; }

    function X(e, want) { var f = G[e.t]; if (!f) throw new Stop("a value it can't read (" + e.t + ")", e.l); if (want) want = norm(want); return f(e, want); }
    var G = {
      num: function (e, w) { return R1(e.v, e.f || w === "Double" ? "Double" : "Int"); },
      bool: function (e) { return R1(e.v, "Bool"); }, nil: function (e, w) { return R1("null", w || "?"); },
      str: function (e, w) { if (e.p.length === 1) return R1(J(e.p[0]), "String"); return R1("R.str([" + e.p.map(function (p) { return typeof p === "string" ? J(p) : X(p).c; }).join(",") + "])", "String"); },
      paren: function (e, w) { var r = X(e.e, w); return R1("(" + r.c + ")", r.t); },
      tuple: function (e, w) { var ps = w && w[0] === "(" ? fnParts(w + "->Void").a : []; var xs = e.a.map(function (a, i) { return X(a.e, ps[i]); }); if (!xs.length) return R1("null", "Void"); return R1("R.tup([" + xs.map(function (x) { return x.c; }).join(",") + "]," + J(e.a.map(function (a) { return a.l; })) + ")", "(" + xs.map(function (x) { return x.t; }).join(",") + ")"); },
      arr: function (e, w) {
        if (e.ty) w = norm(e.ty);
        var en = w && w[0] !== "[" && objc(w); // an option set: [.alert, .sound]
        if (en && isEnum(en)) return R1("R.opts([" + e.a.map(function (x) { return X(x, w).c; }).join(",") + "])", w);
        var of = w && w[0] === "[" && !pair(w) ? w.slice(1, -1) : null, xs = e.a.map(function (x) { return X(x, of); });
        return R1("[" + xs.map(function (x) { return "R.box(" + x.c + ")"; }).join(",") + "]", w && w[0] === "[" ? w : "[" + (xs[0] ? xs[0].t : "?") + "]");
      },
      dict: function (e, w) { if (e.ty) w = norm(e.ty); var kv = w && pair(w), v0 = null; return R1("R.sdict([" + e.a.map(function (p) { var v = X(p[1], kv && kv[1]); v0 = v0 || v.t; return "[" + X(p[0], kv && kv[0]).c + "," + v.c + "]"; }).join(",") + "])", kv ? w : "[String:" + (v0 || "?") + "]"); },
      self: function () { return R1("self", cur ? cur.n : "?"); }, "super": function () { return R1("self", cur ? cur.n : "?"); },
      Self: function () { return R1("R.cl(" + J(cur.n) + ")", "#" + cur.n); },
      typ: function (e) { return R1("null", "?"); },
      opt: function (e, w) { return X(e.e, w); }, force: function (e, w) { var r = X(e.e, w); return R1("R.must(" + r.c + ")", r.t); },
      "try": function (e, w) { var r = X(e.e, w); return e.how === "?" ? R1("(await R.maybe(async()=>" + r.c + "))", r.t) : r; },
      "await": function (e, w) { var old = waiting; waiting = true; try { return X(e.e, w); } finally { waiting = old; } },
      un: function (e, w) { if (e.op === "!") return R1("(!" + T(X(e.e)) + ")", "Bool"); var r = X(e.e, w); return R1("(" + (e.op === "~" ? "~" : e.op) + "R.N(" + r.c + "))", isNum(r.t) ? r.t : "Num"); },
      inout: function (e) { var r = X(e.e), s = place(e.e); return R1("{get v(){return " + (/await/.test(r.c) ? "null" : r.c) + "},set v(n){" + (/await/.test(s("n")) ? "" : s("n")) + "}}", r.t); },
      tern: function (e, w) { var a = X(e.y, w), b = X(e.n, w || a.t); if (a.c === "null") a = R1("null", b.t); return R1("(" + T(X(e.c)) + "?" + a.c + ":" + b.c + ")", a.t === "?" ? b.t : a.t); },
      range: function (e) { return R1("R.range(" + (e.a ? X(e.a).c : "null") + "," + (e.b ? X(e.b).c : "null") + "," + (e.open ? 1 : 0) + ")", "[Int]"); },
      as: function (e) {
        var t = norm(e.ty), r = X(e.e, t);
        if (!e.how) return R1(r.c, t === "?" ? r.t : t);
        return R1((e.how === "!" ? "R.must(" : "(") + "await R.as(" + r.c + "," + J(typeKey(t)) + "))", t);
      },
      is: function (e) { return R1("((await R.as(" + X(e.e).c + "," + J(typeKey(norm(e.ty))) + "))!=null)", "Bool"); },
      avail: function (e) { return R1((e.no ? "(!" : "(") + "R.ios(" + e.v + "))", "Bool"); },
      sel: function (e) {
        var x = e.e, n = x.t === "mem" ? x.n : x.v, t = x.t === "mem" ? own(norm(name(x.o))) || (x.o.t === "self" ? cur : null) : cur, m = t && member(t, n);
        if (m && m.f) { var f = m.f.filter(function (y) { return !x.names || (y.ps.length === x.names.length && y.ps.every(function (p, i) { return (p.l || "_") === x.names[i]; })); })[0] || m.f[0]; return R1(J(f.sel), "Selector"); }
        var ls = (x.names || []).map(function (l) { return l === "_" ? null : l; });
        return R1(J(selOf({ n: n, ps: ls.map(function (l) { return { l: l }; }) })), "Selector");
      },
      keyname: function (e) { var x = e.e; return R1(J(x.t === "mem" ? x.n : x.v), "String"); },
      keypath: function (e) { return R1("(async(x)=>R.path(x," + J(e.p) + "))", "(?)->?"); },
      opf: function (e) { return R1("((a,b)=>R.op(" + J(e.op) + ",a,b))", "(?,?)->?"); },
      bin: function (e, w) {
        var a, b, op = e.op;
        if (op === "&&" || op === "||") return R1("(" + T(X(e.a)) + op + T(X(e.b)) + ")", "Bool");
        if (op === "??") { a = X(e.a, w); b = X(e.b, a.t !== "?" ? a.t : w); return R1("(" + a.c + "??" + b.c + ")", a.t === "?" ? b.t : a.t); }
        if (e.a.t === "imp" && e.b.t !== "imp") { b = X(e.b); a = X(e.a, b.t); } else { a = X(e.a, /^[-+*\/%&|]$/.test(op) ? w : undefined); b = X(e.b, a.t !== "?" ? a.t : undefined); }
        if (op === "==" || op === "!=" || op === "===" || op === "!==") { var c = b.c === "null" ? "(" + a.c + ")==null" : a.c === "null" ? "(" + b.c + ")==null" : isNum(a.t) && isNum(b.t) ? a.c + "===" + b.c : "R.eq(" + a.c + "," + b.c + ")"; return R1((op[0] === "!" ? "(!(" : "((") + c + "))", "Bool"); }
        if (/^[<>]=?$/.test(op)) return isNum(a.t) && isNum(b.t) ? R1("(" + a.c + op + b.c + ")", "Bool") : R1("R.op(" + J(op) + "," + a.c + "," + b.c + ")", "Bool");
        var t = a.t === "Double" || b.t === "Double" ? "Double" : a.t === "Int" && b.t === "Int" ? "Int" : isNum(a.t) && isNum(b.t) ? "Num" : a.t === "?" ? b.t : a.t;
        if (isNum(t) && isNum(a.t) && isNum(b.t) && /^[-+*\/%]$/.test(op)) return R1(op === "/" && t === "Int" ? "Math.trunc(" + a.c + "/" + b.c + ")" : "(" + a.c + op + b.c + ")", t);
        if (op === "+" && a.t === "String" && b.t === "String") return R1("(" + a.c + "+" + b.c + ")", "String");
        return R1("(await R.op(" + J(op) + "," + a.c + "," + b.c + (t === "Int" ? ",1" : "") + "))", t);
      },
      set: function (e) {
        if (e.a.t === "id" && e.a.v === "_") return X(e.b);
        if (e.a.t === "tuple") { var tt = "_t" + (++serial); temps.push(tt); return R1("(" + tt + "=" + X(e.b).c + "," + e.a.a.map(function (a, i) { return place(a.e)(tt + "[" + i + "]"); }).join(",") + ")", "Void"); }
        var l = X(e.a), put = place(e.a), v;
        if (e.op === "=") { var r = X(e.b, l.t !== "?" ? l.t : undefined); v = copy(e.b, r); }
        else v = X({ t: "bin", op: e.op.replace(/^&?(.*)=$/, "$1"), a: e.a, b: e.b, l: e.l }, l.t).c;
        return R1(put(v), "Void");
      },
      closure: function (e, w) { return closure(e, w); },
      stmt: function (e, w) { var s = e.s, old = fn; fn = { ret: w || "?", value: 1, clos: 1 }; var c = "(await(async()=>{" + lastValue([s], w) + "})())"; fn = old; return R1(c, w || "?"); },
      imp: function (e, w) { return implicit(e.n, null, w, e.l); },
      id: function (e, w) { return ident(e, w); },
      mem: function (e, w) { return mem(e, w); },
      sub: function (e, w) {
        var a = X(e.o), t = a.t, d = e.a.filter(function (x) { return x.l === "default"; })[0], i = X(e.a[0].e, "String").c;
        if (e.a[0].e.t === "range") return R1("R.slice(" + a.c + "," + i + ")", t);
        return R1("(await R.at(" + a.c + "," + i + "))" + (d ? "??" + X(d.e, elem(t)).c : ""), elem(t));
      },
      call: function (e, w) { return call(e, w); },
    };
    function typeKey(t) { var w = real(t); if (w) return "=" + w.n; if (t[0] === "[") return pair(t) ? "[:]" : "[]" + typeKey(t.slice(1, -1)); if (/^(Int|Double|Num|String|Bool|\?|Void)$/.test(t)) return t; if (t[0] === "(") return "()"; var q = objc(t); if (/^(URL|Date|Data|Error|UUID)$/.test(t)) return "@NS" + t; return (q && api.has(q) && api.cls(q).proto ? "&" : "@") + (q || t); }
    function T(r) { return r.t === "Bool" ? r.c : "R.yes(" + r.c + ")"; }
    function name(e) { return e.t === "id" ? e.v : e.t === "mem" ? name(e.o) + "." + e.n : e.t === "Self" ? cur.n : ""; }
    /** Is this expression a type's name? Its name, normalized: "=Own", "@UIDevice", "~Int" */
    function typeName(e) {
      if (e.t === "Self") return "=" + cur.n;
      var n = name(e); if (!n || !/^[A-Z]/.test(n.split(".").pop()) && !/^[A-Z]/.test(n)) return null;
      if (e.t === "id" && (find(e.v) || (cur && member(cur, e.v) && !/^[A-Z]/.test(e.v)))) return null;
      if (e.t === "mem") { var up = typeName(e.o); if (!up) return null; if (up[0] === "=") { var full = up.slice(1) + "." + e.n; return full in types ? "=" + full : full in alias ? tkey(alias[full]) : null; } if (!/^[A-Z]/.test(e.n)) return null; }
      return tkey(n);
    }
    function tkey(n, not) { var t = norm(n); if (!not && own(t)) return "=" + t; if (/^(Int|Double|String|Bool|Num)$/.test(t)) return "~" + t; if (has(STRUCT, t)) return "%" + t; var x = objc(t); if (x) return "@" + x; if (PSEUDO.test(n)) return "!" + n; return /^[A-Z]\w*(\.[A-Z]\w*)*$/.test(n) ? "!" + n : null; }

    function implicit(n, args, want, l) { // .name or .name(...) where a type is expected
      want = want ? norm(want) : "?";
      var t = ownOf(want, n);
      if (t) {
        var c = t.cases.filter(function (x) { return x.n === n; })[0];
        if (c) return R1("R.kase(" + J(t.n) + "," + J(n) + (args ? "," + code(args, (c.a || []).map(function (x) { return x.ty; })) : "") + ")", t.n);
        if (args) return ownCall("R.cl(" + J(t.n) + ")", t, true, n, args);
        return R1("(await R.get(R.cl(" + J(t.n) + ")," + J(n) + "))", memType(t, n) || t.n);
      }
      if (want[0] === "[") return implicit(n, args, elem(want), l);
      var a = objc(want);
      if (a && isEnum(a)) { var v = constOf(enumKey(a).replace(/s$/, "").length ? a : a, n); if (v === undefined) v = constOf(enumKey(a), n); if (v !== undefined) return R1(String(v), want); }
      if (a && api.has(a)) { if (args) { var r = appleCall(a, true, n, labels(args)); if (r) return R1("(await R.msg(R.cl(" + J(a) + ")," + J(r.sel) + "," + code(args, r.m.a.map(swiftType)) + "))", swiftType(r.m.r)); return R1("(await R.sw(R.cl(" + J(a) + ")," + J(n) + "," + J(labels(args)) + "," + code(args) + "))", want); } var p = appleProp(a, true, n); if (p) return R1("(await R.get(R.cl(" + J(a) + ")," + J(p.n) + "))", p.t); }
      if (has(STRUCT, want)) return R1("R.zero(" + J(want) + "," + J(n) + ")", want);
      if (want === "Bool" || want === "Int" || want === "Double") return R1("R.stat(" + J(want) + "," + J(n) + ")", want);
      return R1("(await R.imp(" + J(want.replace(/\./g, "")) + "," + J(n) + (args ? "," + J(labels(args)) + "," + code(args) : "") + "))", want);
    }
    function memType(t, n) { var m = member(t, n); if (!m) return null; if (m.v) return norm(m.v.t || (m.v.v.e ? guess(m.v.v.e, m.of) : null)); return "(" + m.f[0].ps.map(function (p) { return p.ty; }).join(",") + ")->" + m.f[0].ret; }
    function guess(e, of) { // the type of a variable that doesn't say it
      if (e.t === "num") return e.f ? "Double" : "Int"; if (e.t === "str") return "String"; if (e.t === "bool") return "Bool"; if (e.ty && (e.t === "arr" || e.t === "dict")) return e.ty;
      if (e.t === "call" || e.t === "mem") { var f = e.t === "call" ? e.f : e.o, k = typeName(f); if (k && e.t === "call") return k.slice(1); if (k && k[0] === "=") { var w = own(k.slice(1)); if (w && w.cases.some(function (c) { return c.n === e.n; })) return w.n; } if (k && k[0] === "@" && e.t === "mem") { var p = appleProp(k.slice(1), true, e.n); if (p) return p.t; } }
      if (e.t === "arr" && e.a[0]) return "[" + (guess(e.a[0]) || "?") + "]";
      if (e.t === "as") return e.ty;
      return null;
    }
    function ident(e, w) {
      var n = e.v, v = find(n);
      if (v) return R1(v.js, v.t);
      if (cur) {
        for (var t = cur, st = fn && fn.stat; t; t = outerOf(t)) {
          var m = member(t, n);
          if (m && (m.v || m.f)) {
            var stat = m.v ? m.v.st : m.f[0].m["static"] || m.f[0].m["class"], who = stat || t !== cur ? "R.cl(" + J(t.n) + ")" : st ? "self" : "self";
            if (m.v && m.of.k === "ext" && !m.v.st) return R1("(await R.xm(" + J(m.of.n) + "," + who + "," + J(n) + ",[]))", memType(t, n));
            if (m.v) return R1(m.v.st || m.v.calc || m.v.lazy || t !== cur || st ? "(await R.get(" + who + "," + J(n) + "))" : "self.iv[" + J(n) + "]", memType(t, n));
            return R1("R.meth(" + who + "," + J(e.names ? pick(m.f, e.names).sel : m.f[0].sel) + ")", memType(t, n));
          }
        }
        var ap = appleSup(cur) || (cur.k === "ext" && objc(cur.n)); if (ap && api.has(ap) && !(fn && fn.stat)) { var q = appleProp(ap, false, n); if (q) return R1("(await R.get(self," + J(q.n) + "))", q.t); }
        if (cur.module && /^(appContext)$/.test(n)) return R1("R.appContext()", "AppContext");
      }
      if (n in globals) { var g = globals[n]; if (g.f) return R1("R.fnOf(" + g.f[0].js + ")", "(" + g.f[0].ps.map(function (p) { return p.ty; }).join(",") + ")->" + g.f[0].ret); return R1("(await " + g.js + "())", norm(g.t || (g.v.e && guess(g.v.e)))); }
      var k = typeName(e);
      // a word with a capital that is no type it knows: one of the phone's constants
      if (k && k[0] === "!" && !PSEUDO.test(n)) return R1("(await R.K(" + J(n) + "))", "?");
      if (k) return R1("R.cl(" + J(k[0] === "!" ? "!" + k.slice(1) : k.slice(1)) + ")", "#" + k.slice(1));
      if (n in consts) return R1(String(consts[n]), "Num");
      if (n[0] === "$") return R1(n === "$0" ? "_a[0]" : "_a[" + n.slice(1) + "]", fn && fn.anon ? fn.anon[+n.slice(1)] || "?" : "?");
      if (/^(print|NSLog|fatalError|max|min|abs|round|floor|ceil|sqrt|pow|type|zip|debugPrint|precondition|assert)$/.test(n)) return R1("((...a)=>R.sfn(" + J(n) + ",[],a))", "?");
      return R1("(await R.K(" + J(n) + "))", /Notification$|Key$/.test(n) ? "String" : "?");
    }
    function outerOf(t) { var i = t.n.lastIndexOf("."); return i > 0 ? types[t.n.slice(0, i)] || null : null; }
    function pick(fs, names) { return fs.filter(function (f) { return f.ps.length === names.length && f.ps.every(function (p, i) { return (p.l || "_") === names[i]; }); })[0] || fs[0]; }

    function mem(e, w) {
      var k = typeName(e); if (k) return R1("R.cl(" + J(k[0] === "!" ? "!" + k.slice(1) : k.slice(1)) + ")", "#" + k.slice(1));
      var n = e.n, tn = appleOf(typeName(e.o), n);
      if (tn) {
        var c = tn.slice(1);
        if (n === "self" || n === "Type") return R1("R.cl(" + J(c) + ")", "#" + c);
        if (tn[0] === "=") { var t = own(c); if (n === "allCases") return R1("R.cases(" + J(t.n) + ")", "[" + t.n + "]"); if (n === "init") return R1("R.maker(" + J(t.n) + "," + J(e.names || null) + ")", "(?)->" + t.n); if (t.cases.some(function (x) { return x.n === n; })) { var cs = t.cases.filter(function (x) { return x.n === n; })[0]; return R1(cs.a ? "R.kaseFn(" + J(t.n) + "," + J(n) + ")" : "R.kase(" + J(t.n) + "," + J(n) + ")", t.n); } var m = member(t, n); if (m && m.f) return R1("R.meth(R.cl(" + J(t.n) + ")," + J(m.f[0].sel) + ")", memType(t, n)); return R1("(await R.get(R.cl(" + J(t.n) + ")," + J(n) + "))", memType(t, n) || "?"); }
        if (tn[0] === "~") return R1("R.stat(" + J(c) + "," + J(n) + ")", c);
        if (tn[0] === "%") return R1("R.zero(" + J(c) + "," + J(n) + ")", c);
        if (tn[0] === "@") {
          if (isEnum(c)) { var v = constOf(c, n); if (v === undefined) v = constOf(enumKey(c), n); if (v !== undefined) return R1(String(v), c); }
          var p = api.has(c) && appleProp(c, true, n); if (p) return R1("(await R.get(R.cl(" + J(c) + ")," + J(p.n) + "))", p.t);
          if (n === "init") return R1("R.maker(" + J("@" + c) + "," + J(e.names || null) + ")", "(?)->" + c);
          // CLError.denied is kCLErrorDenied; UIApplication.didBecomeActiveNotification is a constant
          var kv = constOf(c, n); if (kv !== undefined) return R1(String(kv), c);
          return R1("(await R.K(" + J(c + cap(n)) + "))", /Notification$/.test(n) ? "String" : "?");
        }
        if (/^(NS)?Notification\.Name$/.test(c)) return R1("(await R.imp(\"NotificationName\"," + J(n) + "))", "String");
        return R1("(await R.imp(" + J(c.replace(/\./g, "")) + "," + J(n) + "))", c === "DispatchQueue" ? "DispatchQueue" : "?");
      }
      var a = X(e.o);
      return prop(a, n, e);
    }
    function prop(a, n, e) {
      var t = a.t, w = ownOf(t, n);
      if (e && e.o.t === "super") return R1("(await R.sup(" + J(cur.n) + ",self,0," + J(n) + ",[]))", memType(cur, n) || "?");
      if (w) {
        var m = member(w, n);
        if (m && m.v && m.of.k === "ext" && !m.v.st) return R1("(await R.xm(" + J(m.of.n) + "," + a.c + "," + J(n) + ",[]))", memType(w, n));
        if (m && m.v) return R1(!m.v.calc && !m.v.lazy && !m.v.st && w.k !== "protocol" && a.c === "self" ? "self.iv[" + J(n) + "]" : "(await R.get(" + a.c + "," + J(n) + "))", memType(w, n));
        if (m && m.f) return R1("R.meth(" + a.c + "," + J(e && e.names ? pick(m.f, e.names).sel : m.f[0].sel) + ")", memType(w, n));
        if (n === "rawValue") return R1("R.raw(" + a.c + ")", rawType(w));
        var up = appleSup(w), q = up && appleProp(up, false, n); if (q) return R1("(await R.get(" + a.c + "," + J(q.n) + "))", q.t);
        return R1("(await R.sp(" + a.c + "," + J(n) + "))", "?");
      }
      if (has(STRUCT, t)) return R1("(await R.sp(" + a.c + "," + J(n) + "))", STRUCT[t][n] || "Double");
      if (t[0] === "(") { var ps = fnParts(t + "->Void"); if (/^\d+$/.test(n)) return R1(a.c + "[" + n + "]", ps ? ps.a[+n] : "?"); }
      if (t[0] === "[" || /^(String|Int|Double|Num|Bool)$/.test(t)) { if (n === "rawValue") return R1("R.raw(" + a.c + ")", t); var s = STD[n]; return R1("(await R.sp(" + a.c + "," + J(n) + "))", s ? s.replace("@", t[0] === "[" ? elem(t) : "String") : "?"); }
      var o1 = objc(t);
      if (o1 && isEnum(o1)) return R1("(await R.sp(" + a.c + "," + J(n) + "))", n === "rawValue" ? "Int" : "?");
      if (o1 && api.has(o1)) { var p = appleProp(o1, false, n); if (p) return R1("(await R.get(" + a.c + "," + J(p.n) + "))", p.t); }
      return R1("(await R.sp(" + a.c + "," + J(n) + "))", has(STD, n) && !/@/.test(STD[n]) ? STD[n] : "?");
    }
    function rawType(w) { return w.sup.some(function (s) { return norm(s) === "String"; }) ? "String" : w.sup.some(function (s) { return norm(s) === "Int"; }) ? "Int" : "?"; }

    function place(e) { // how to write into it
      if (e.t === "id") {
        var v = find(e.v); if (v) return function (x) { return "(" + v.js + "=" + x + ")"; };
        for (var t = cur; t; t = outerOf(t)) { var m = member(t, e.v); if (m && m.v) { var st = m.v.st || t !== cur; if (!st && !m.v.calc && !m.v.v.didSet && !m.v.v.willSet && !m.v.lazy) return function (x) { return "(self.iv[" + J(e.v) + "]=" + x + ")"; }; return function (x) { return "(await R.put(" + (st ? "R.cl(" + J(t.n) + ")" : "self") + "," + J(e.v) + "," + x + "))"; }; } }
        if (e.v in globals) return function (x) { return "(await " + globals[e.v].js + "(" + x + "))"; };
        if (cur) return function (x) { var q = appleSup(cur) && appleProp(appleSup(cur), false, e.v); return "(await R.put(self," + J(q ? q.set || q.n : e.v) + "," + x + "))"; };
        throw new Stop("a name it doesn't know: " + e.v, e.l);
      }
      if (e.t === "self") return function (x) { return "R.become(self," + x + ")"; };
      if (e.t === "force" || e.t === "opt" || e.t === "paren") return place(e.e);
      if (e.t === "mem") {
        if (e.o.t === "self" || e.o.t === "Self") { var m2 = cur && member(cur, e.n); if (m2 && m2.v) return place({ t: "id", v: e.n, l: e.l, me: 1 }.v in (scopes[scopes.length - 1] || {}) || find(e.n) ? { t: "mem2", n: e.n, l: e.l } : { t: "id", v: e.n, l: e.l }); }
        var a = X(e.o), n = e.n, t2 = ownOf(a.t, n), o1 = !t2 && objc(a.t), p = o1 && api.has(o1) ? appleProp(o1, false, n) : t2 && !member(t2, n) && appleSup(t2) ? appleProp(appleSup(t2), false, n) : null, real = p ? p.set || p.n : n;
        // a struct inside something: change it and put it back
        if (a.t && (has(STRUCT, a.t) || (t2 && t2.k === "struct")) && lv(e.o) && e.o.t !== "self") { var back = place(e.o); return function (x) { return back("(await R.with(" + a.c + "," + J(real) + "," + x + "))"); }; }
        return function (x) { return "(await R.put(" + a.c + "," + J(real) + "," + x + "))"; };
      }
      if (e.t === "mem2") { var mv = member(cur, e.n).v; return function (x) { return mv.calc || mv.v.didSet || mv.v.willSet || mv.st ? "(await R.put(" + (mv.st ? "R.cl(" + J(cur.n) + ")" : "self") + "," + J(e.n) + "," + x + "))" : "(self.iv[" + J(e.n) + "]=" + x + ")"; }; }
      if (e.t === "sub") { var b = X(e.o), i = X(e.a[0].e, "String"), put = lv(e.o) && b.t[0] === "[" ? place(e.o) : null; void put; return function (x) { return "(await R.atSet(" + b.c + "," + i.c + "," + x + "))"; }; }
      throw new Stop("a place it can't write to", e.l);
    }

    // the function's own parameters, with what the call left out as undefined
    function align(f, as) {
      var out = [], j = 0;
      for (var i = 0; i < f.ps.length; i++) {
        var p = f.ps[i], a = as[j];
        if (p.many) { var xs = []; while (as[j] && (xs.length === 0 ? as[j].l === p.l : !as[j].l)) xs.push(as[j++].e); out.push({ e: { t: "arr", a: xs } }); continue; }
        if (a && (a.l === p.l || (a.tr && (!a.l || a.l === p.l) && (/->/.test(norm(p.ty)) || i === f.ps.length - 1 || !p.d)))) { out.push(a); j++; } else if (p.d || /->/.test(p.ty)) out.push(null); else return null;
      }
      return j === as.length ? out : null;
    }
    function passed(f, got) { return "[" + got.map(function (a, i) { return a ? conv(X(a.e, f.ps[i].ty), f.ps[i].ty) : "undefined"; }).join(",") + "]"; }
    /** Same name and labels, but made for values of another type. */
    function other(f, got) {
      return got.some(function (a, i) {
        if (!a || /^(imp|closure|nil|arr|dict)$/.test(a.e.t)) return false;
        var x = X(a.e).t, y = norm(f.ps[i].ty), plain = function (t) { return /^(\?|#.*|Error|T|[A-Z])$/.test(t) || t[0] === "(" || t[0] === "["; };
        if (plain(x) || plain(y) || x === y || (isNum(x) && isNum(y))) return false;
        var ox = own(x), oy = own(y); if (ox && oy) return !chain(ox).some(function (c) { return c === oy || c.sup.indexOf(oy.n) >= 0; }) && oy.k !== "protocol";
        return !!((objc(x) && isEnum(objc(x))) || (objc(y) && isEnum(objc(y))) || /^(String|Bool|Int|Double|Num)$/.test(x + "") && /^(String|Bool|Int|Double|Num)$/.test(y));
      });
    }
    function ownCall(who, t, stat, n, as, sup) {
      var m = member(t, n);
      if (m && m.f) { for (var i = 0; i < m.f.length; i++) { var got = align(m.f[i], as); if (got && (m.of.k === "ext" || m.f.length > 1) && other(m.f[i], got)) continue; if (got) return R1("(await R." + (sup ? "sup(" + J(cur.n) + ",self,0," : m.of.k === "ext" && !stat ? "xm(" + J(m.of.n) + "," + who + "," : "msg(" + who + ",") + J(m.f[i].sel) + "," + passed(m.f[i], got) + "))", norm(m.f[i].ret)); } }
      if (m && m.v) { var ft = fnParts(memType(t, n) || ""); return R1("(await R.run((await R.get(" + who + "," + J(n) + "))," + code(as, ft && ft.a) + "))", ft ? norm(ft.r) : "?"); }
      return null;
    }
    function applesCall(who, cn, stat, n, as, waits, sup) {
      var r = cn === "NSUserDefaults" && n === "set" ? { sel: "setObject:forKey:", more: [], m: { a: ["", "s"], r: "v" } } : appleCall(cn, stat, n, labels(as), waits); if (!r) return null;
      var wants = r.m.a.map(swiftType), list = as.map(function (a, i) { return X(a.e, wants[i]).c; });
      r.more.forEach(function () { list.push("null"); });
      var c = "R." + (sup ? "sup(" + J(cur.n) + ",self,0," : "msg(" + who + ",") + J(r.sel) + ",[" + list.join(",") + "])";
      if (waits && /^completion/.test(r.more[r.more.length - 1] || "")) { list.pop(); var bp = fnParts(wants[wants.length - 1]) || { a: [] }; return R1("(await R.awaited(" + who + "," + J(r.sel) + ",[" + list.join(",") + "]," + J(bp.a.map(letter).join("")) + "," + (/^NSError$/.test(bp.a[bp.a.length - 1]) ? 1 : 0) + "))", bp.a[0] || "Void"); }
      return R1("(await " + c + ")", swiftType(r.m.r));
    }
    function make(tn, e, w) { // Type(...)
      var c = tn.slice(1), as = e.a;
      if (tn[0] === "=" && own(c).k === "ext" && !own(c).inits.some(function (f) { return align(f, as); })) { tn = tkey(c, 1); c = tn.slice(1); }
      if (tn[0] === "=") {
        var t = own(c), list = chain(t), i, j;
        for (i = 0; i < list.length; i++) for (j = 0; j < list[i].inits.length; j++) { var got = align(list[i].inits[j], as); if (got) return R1("(await R.make(" + J(t.n) + "," + J(list[i].inits[j].sel) + "," + passed(list[i].inits[j], got) + "))", t.n); }
        if (t.k === "enum") return R1("R.fromRaw(" + J(t.n) + "," + X(as[0].e, rawType(t)).c + ")", t.n);
        if (t.k === "struct") { return R1("(await R.member(" + J(t.n) + ",{" + as.map(function (a) { return J(a.l) + ":" + X(a.e, t.vars[a.l] && t.vars[a.l].t).c; }).join(",") + "}))", t.n); }
        var up = appleSup(t); if (up && as.length) { var r0 = appleInit(up, labels(as)); if (r0 && !r0.stat) return R1("(await R.make(" + J(t.n) + "," + J(r0.sel) + "," + code(as, r0.m.a.map(swiftType)) + "))", t.n); }
        return R1("(await R.make(" + J(t.n) + "," + J(as.length ? selOf({ n: "init", ps: as }) : "init") + "," + code(as) + "))", t.n);
      }
      if (tn[0] === "~") return R1("(await R.std(" + J(c) + "," + J(labels(as)) + "," + code(as) + "))", c);
      if (tn[0] === "%") return R1("(await R.struct(" + J(c) + "," + J(labels(as)) + "," + code(as, as.map(function (a) { return a.l === "origin" ? "CGPoint" : a.l === "size" ? "CGSize" : "Double"; })) + "))", c);
      if (tn[0] === "@") {
        if (isEnum(c)) return R1(X(as[0].e).c, c); // UIDeviceOrientation(rawValue: x)
        if (!as.length) return R1("(await R.msg((await R.msg(R.cl(" + J(c) + "),\"alloc\",[])),\"init\",[]))", c);
        var r = appleInit(c, labels(as));
        if (r) { var args = code(as, r.m.a.map(swiftType)); if (r.more.length) args = args.replace(/\]$/, r.more.map(function () { return ",null"; }).join("") + "]"); return R1(r.stat ? "(await R.msg(R.cl(" + J(c) + ")," + J(r.sel) + "," + args + "))" : "(await R.msg((await R.msg(R.cl(" + J(c) + "),\"alloc\",[]))," + J(r.sel) + "," + args + "))", c); }
      }
      return R1("(await R.build(" + J(c) + "," + J(labels(as)) + "," + code(as) + "))", /^(Date|URL|Data)$/.test(c) ? "NS" + c : tn[0] === "@" ? c : "?");
    }
    var MATH = { max: "Num", min: "Num", abs: "Num", round: "Double", floor: "Double", ceil: "Double", sqrt: "Double", pow: "Double" };
    function call(e, w) {
      var f = e.f, as = e.a, waits = waiting, k, r, a; waiting = false;
      if (f.t === "opt" || f.t === "force" || f.t === "paren") { a = X(f.e); var ft0 = fnParts(a.t); return R1("(await R.run(" + a.c + "," + code(as, ft0 && ft0.a) + "))", ft0 ? norm(ft0.r) : "?"); }
      if (f.t === "imp") return implicit(f.n, as, w, e.l);
      if (f.t === "id") {
        var n = f.v, v = find(n);
        if (v) { var ft = fnParts(v.t); return R1("(await R.run(" + v.js + "," + code(as, ft && ft.a) + "))", ft ? norm(ft.r) : "?"); }
        for (var t = cur; t; t = outerOf(t)) { var m = member(t, n); if (m) { var stat = m.f && (m.f[0].m["static"] || m.f[0].m["class"]) || t !== cur; r = ownCall(stat ? "R.cl(" + J(t.n) + ")" : "self", t, stat, n, as); if (r) return r; } }
        if (n in globals && globals[n].f) { for (var i = 0; i < globals[n].f.length; i++) { var g = globals[n].f[i], got = align(g, as); if (got) return R1("(await " + g.js + "(..." + passed(g, got) + "))", norm(g.ret)); } }
        if (n in globals) { var gt = fnParts(globals[n].t || ""); return R1("(await R.run((await " + globals[n].js + "())," + code(as, gt && gt.a) + "))", gt ? gt.r : "?"); }
        if (cur && cur.module && DSL.test(n) || (fn && fn.dsl && DSL.test(n))) return dsl(n, as, e);
        if (n === "sendEvent" && cur && labels(as)[0]) return R1("(await R.sw(self,\"sendEvent\"," + J(labels(as)) + "," + code(as) + "))", "Void");
        if (n === "sendEvent" && cur) return R1("(await R.sendEvent(self," + code(as, ["String", "[String:?]"]) + "))", "Void");
        if ((k = typeName(f))) return make(k, e, w);
        if (n === "type") return R1("(await R.msg(" + X(as[0].e).c + ",\"class\",[]))", "?");
        var mineUp = cur && !(fn && fn.stat) && (appleSup(cur) || (cur.k === "ext" && objc(cur.n))); if (mineUp && api.has(mineUp)) { r = applesCall("self", mineUp, false, n, as, waits); if (r) return r; }
        if (/^with(Checked|Unsafe)(Throwing)?Continuation$/.test(n)) { var cl = as[as.length - 1].e; return R1("(await R.continuation(" + closure(cl, "(Continuation)->Void").c + "))", w || "?"); }
        if (/^withAnimation$/.test(n)) return R1("(await R.run(" + X(as[as.length - 1].e).c + ",[]))", "?");
        var mt = has(MATH, n) ? MATH[n] : null, xs = as.map(function (q) { return X(q.e); }); if (mt === "Num" && xs.every(function (q) { return q.t === "Int"; })) mt = "Int"; if (mt === "Num" && xs.some(function (q) { return q.t === "Double"; })) mt = "Double";
        return R1("(await R.sfn(" + J(n) + "," + J(labels(as)) + ",[" + xs.map(function (q) { return q.c; }).join(",") + "]))", mt || "?");
      }
      if (f.t === "mem") {
        if (f.o.t === "super") { if (f.n === "init") { r = superInit(as); if (r) return r; } r = ownCall("self", chain(cur)[1] || cur, false, f.n, as, true); if (r && chain(cur)[1]) return r; var up = appleSup(cur); if (up) { r = applesCall("self", up, false, f.n, as, false, true); if (r) return r; } return R1("(await R.sup(" + J(cur.n) + ",self,0," + J(selOf({ n: f.n, ps: as })) + "," + code(as) + "))", "?"); }
        if ((k = typeName(f))) return make(k, e, w);
        var tn = appleOf(typeName(f.o), f.n);
        if (f.n === "init") { if (tn) return make(tn, e, w); if (f.o.t === "self" || f.o.t === "Self") { var mine = cur.inits; for (var q = 0; q < mine.length; q++) { var g2 = align(mine[q], as); if (g2) return R1("(self=(await R.msg(self," + J(mine[q].sel) + "," + passed(mine[q], g2) + "))??self)", cur.n); } if (cur.k === "enum") return R1("(self=R.fromRaw(" + J(cur.n) + "," + X(as[0].e).c + "))", cur.n); } }
        if (tn) {
          var c = tn.slice(1);
          if (tn[0] === "=") { var ot = own(c), cs = ot.cases.filter(function (x) { return x.n === f.n; })[0]; if (cs) return R1("R.kase(" + J(c) + "," + J(f.n) + "," + code(as, (cs.a || []).map(function (x) { return x.ty; })) + ")", c); r = ownCall("R.cl(" + J(c) + ")", ot, true, f.n, as); if (r) return r; }
          if (tn[0] === "@" && api.has(c)) { r = applesCall("R.cl(" + J(c) + ")", c, true, f.n, as, waits); if (r) return r; }
          return R1("(await R.sw(R.cl(" + J(tn[0] === "!" ? tn : c) + ")," + J(f.n) + "," + J(labels(as)) + "," + code(as) + "))", "?");
        }
        a = X(f.o); return method(a, f.n, as, e, w, waits);
      }
      a = X(f); var ft2 = fnParts(a.t); return R1("(await R.run(" + a.c + "," + code(as, ft2 && ft2.a) + "))", ft2 ? norm(ft2.r) : "?");
    }
    function superInit(as) {
      var up = chain(cur)[1];
      if (up) { for (var i = 0; i < up.inits.length; i++) { var got = align(up.inits[i], as); if (got) return R1("(await R.sup(" + J(cur.n) + ",self,0," + J(up.inits[i].sel) + "," + passed(up.inits[i], got) + "))", cur.n); } }
      var ap = appleSup(cur), r = ap && as.length ? appleInit(ap, labels(as)) : null;
      return R1("(await R.sup(" + J(cur.n) + ",self,0," + J(r ? r.sel : as.length ? selOf({ n: "init", ps: as }) : "init") + "," + code(as, r ? r.m.a.map(swiftType) : null) + "))", cur.n);
    }
    function method(a, n, as, e, w, waits) {
      var t = a.t, m = ownOf(t, n), r;
      if (m) { r = ownCall(a.c, m, false, n, as); if (r) return r; var up = appleSup(m); if (up) { r = applesCall(a.c, up, false, n, as, waits); if (r) return r; } }
      var o1 = !m && objc(t);
      if (o1 && api.has(o1) && !/^NS(URL|Date|Data|Error)$/.test(o1)) { r = applesCall(a.c, o1, false, n, as, waits); if (r) return r; }
      if (o1 && api.has(o1) && /^NS(URL|Date|Data)$/.test(o1) && !/^(appendingPathComponent|appendingPathExtension|deleting\w+|write|addingTimeInterval|base64EncodedString|formatted)$/.test(n)) { r = applesCall(a.c, o1, false, n, as, waits); if (r) return r; }
      if (o1 && isEnum(o1) && /^(insert|remove|formUnion|formIntersection|subtract)$/.test(n) && lv(e.f.o)) return R1("(await R.mut(" + a.c + "," + J(n) + "," + J(labels(as)) + "," + code(as, as.map(function () { return t; })) + ",async(n)=>{" + place(e.f.o)("n") + "}))", "?");
      if (o1 && isEnum(o1)) return R1("(await R.sw(" + a.c + "," + J(n) + "," + J(labels(as)) + "," + code(as, as.map(function () { return t; })) + "))", /^(contains|isSuperset)$/.test(n) ? "Bool" : t);
      // Swift's own collections: the closure's values have the elements' type
      var el = t[0] === "[" ? elem(t) : t === "String" ? "String" : "?", kv = t[0] === "[" && pair(t), clT = kv ? "(" + kv[0] + "," + kv[1] + ")->?" : "(" + el + ")->?";
      if (n === "reduce") clT = "(?," + el + ")->?"; if (/^(sorted|sort|min|max)$/.test(n)) clT = "(" + el + "," + el + ")->Bool"; if (n === "mapValues") clT = "(" + el + ")->?"; if (n === "async" || n === "asyncAfter" || n === "sync") clT = "()->Void";
      if (n === "requestAccess" || n === "enumerate") clT = "(?,?)->Void";
      var xs = as.map(function (q) { return q.e.t === "closure" ? X(q.e, clT) : X(q.e, /^(append|contains|firstIndex|insert|remove|index|updateValue)$/.test(n) && q.l !== "at" ? el : q.l === "at" ? "Int" : undefined); });
      // a number, a text or a set of options that changes in place: worked out, then written back
      if (/^(append|insert|remove|formUnion|formIntersection|subtract|toggle|negate|round|removeAll|removeFirst|removeLast|popLast|write)$/.test(n) && lv(e.f.o) && !own(t) && (!/^[\[(]/.test(t) || e.f.o.t === "sub") && !(o1 && api.has(o1))) return R1("(await R.mut(" + a.c + "," + J(n) + "," + J(labels(as)) + ",[" + xs.map(function (q) { return q.c; }).join(",") + "],async(n)=>{" + place(e.f.o)("n") + "}))", "?");
      var last = xs[xs.length - 1], rt = fnParts((last && last.t) || ""), ret = /^(filter|sorted|reversed|prefix|suffix|dropFirst|dropLast|shuffled)$/.test(n) ? t : /^(map|compactMap)$/.test(n) ? "[" + (rt ? rt.r : "?") + "]" : n === "flatMap" ? (rt && rt.r[0] === "[" ? rt.r : t[0] === "[" ? "[" + (rt ? rt.r : "?") + "]" : rt ? rt.r : "?") : n === "mapValues" ? "[" + (kv ? kv[0] : "String") + ":" + (rt ? rt.r : "?") + "]" : n === "reduce" ? xs[0].t : /^(contains|hasPrefix|hasSuffix|isEqual|allSatisfy|isKind|responds|fileExists)$/.test(n) ? "Bool" : /^(first|last|removeFirst|removeLast|popLast|randomElement|removeValue|min|max)$/.test(n) ? el : /^(joined|uppercased|lowercased|replacingOccurrences|trimmingCharacters|appending|appendingPathComponent|padding|base64EncodedString)$/.test(n) ? (t === "NSURL" ? "NSURL" : "String") : /^(split|components)$/.test(n) ? "[String]" : /^(firstIndex|lastIndex|distance)$/.test(n) ? "Int" : /^(union|intersection|subtracting|inserting)$/.test(n) ? t : "?";
      return R1("(await R.sw(" + a.c + "," + J(n) + "," + J(labels(as)) + ",[" + xs.map(function (q) { return q.c; }).join(",") + "]))", norm(ret));
    }
    function dsl(n, as, e) {
      var old = fn; fn = Object.assign({}, fn, { dsl: 1 });
      var sync = null;
      var c = as.map(function (a) {
        if (a.e.t === "closure" && /^(View|Class|GroupView)$/.test(n)) return "(async()=>{const _b=R.B;R.B=[];try{" + a.e.body.map(ST).join("") + "return R.B}finally{R.B=_b}})";
        if (a.e.t === "closure") {
          var cl = closure(a.e, null), ps = (a.e.ps || []).map(function (p) { return p.ty ? desc(p.ty) : { k: "x" }; });
          sync = cl.t; return "R.typed(" + cl.c + "," + J(ps) + "," + J(a.e.ret ? norm(a.e.ret) : null) + ")";
        }
        var v = X(a.e), vt = a.e.t !== "str" && fnParts(v.t); // a function of the module by its name
        return vt ? "R.typed(" + v.c + "," + J(vt.a.map(desc)) + "," + J(norm(vt.r) === "Void" ? null : norm(vt.r)) + ")" : v.c;
      });
      fn = old;
      return R1("R.dsl(self," + J(n) + "," + J(labels(as)) + ",[" + c.join(",") + "])", "DSL");
    }

    function closure(e, want) {
      var ft = fnParts(want || ""), wps = ft ? ft.a : [], oldFn = fn, oldT = temps; temps = [];
      push(); fn = { ret: e.ret || (ft && ft.r !== "?" ? ft.r : null) || "?", clos: 1, stat: oldFn && oldFn.stat, dsl: oldFn && oldFn.dsl, anon: wps, got: [] };
      var names = [], pre = "";
      if (e.ps) {
        // one closure value that is a pair, taken apart: dict.map { key, value in }
        e.ps.forEach(function (p, i) { names.push(p.n === "_" ? "_p" + i : let_(p.n, p.ty || wps[i] || "?")); });
        if (e.ps.length > 1) pre = "if(_a.length===1&&_a[0]&&_a[0].$tup)[" + names.join(",") + "]=_a[0];";
      }
      var one = e.body.length === 1 && e.body[0].s === "expr" && e.body[0].e.t !== "set", body, rt = fn.ret;
      if (one) { var r = X(e.body[0].e, rt === "?" || rt === "Void" ? undefined : rt); body = "return " + r.c + ";"; if (rt === "?") rt = r.t; }
      else if (e.body.length === 1 && e.body[0].s === "expr") body = X(e.body[0].e).c + ";";
      else { body = block(e.body); if (rt === "?" && fn.got.length) rt = fn.got[0]; }
      var tv = temps.length ? "let " + temps.join(",") + ";" : "";
      fn = oldFn; pop(); temps = oldT;
      var ps = e.ps ? e.ps.map(function (p, i) { return p.ty || wps[i] || "?"; }) : wps;
      var js = "async(..._a)=>{" + (names.length ? "let [" + names.join(",") + "]=_a;" + pre : "") + tv + body + "}";
      return R1("R.blk(" + js + "," + J(ps.map(function (p) { return letter(p).replace("{", "@"); }).join("")) + ")", "(" + ps.join(",") + ")->" + rt);
    }

    // ---- statements ----
    function block(list) {
      push(); var out = "";
      for (var i = 0; i < list.length; i++) {
        if (list[i].s === "defer") { var d = block(list[i].b), rest = blockHere(list.slice(i + 1)); pop(); return out + "try{" + rest + "}finally{" + d + "}"; }
        out += ST(list[i]);
      }
      pop(); return out;
    }
    function blockHere(list) { var o = ""; for (var i = 0; i < list.length; i++) { if (list[i].s === "defer") return o + "try{" + blockHere(list.slice(i + 1)) + "}finally{" + block(list[i].b) + "}"; o += ST(list[i]); } return o; }
    function lastValue(list, w) { // an if or switch that is a value
      var l = list.slice(), x = l.pop(); push();
      var pre = l.map(ST).join(""), o;
      if (!x) o = ""; else if (x.s === "expr") o = "return " + X(x.e, w).c + ";";
      else if (x.s === "if") { push(); var c = conds(x.c); o = c.pre + "if(" + c.c + "){" + lastValue(x.y, w) + "}"; pop(); o += x.n ? "else{" + lastValue(x.n, w) + "}" : ""; }
      else if (x.s === "switch") o = sw(x, w);
      else o = ST(x);
      pop(); return pre + o;
    }
    function conds(cs) {
      var pre = "", c = cs.map(function (q) {
        if (q.c === "is") return T(X(q.e));
        if (q.c === "let") { var r = X(q.e, q.ty || undefined), js = let_(q.n, q.ty || r.t); pre += "let " + js + ";"; return "((" + js + "=" + r.c + ")!=null)"; }
        var v = X(q.e), tmp = "_c" + (++serial); pre += "let " + tmp + ";"; var p = pat(q.p, tmp, v.t); pre += p.pre; return "((" + tmp + "=" + v.c + ")," + p.c + ")";
      }).join("&&");
      return { pre: pre, c: c || "true" };
    }
    function pat(p, v, t) { // { pre: declarations, c: condition that also fills them }
      if (p.p === "wild") return { pre: "", c: "true" };
      if (p.p === "bind") { var js = let_(p.n, t); return { pre: "let " + js + ";", c: "((" + js + "=" + v + ")," + (p.some ? js + "!=null" : "true") + ")" }; }
      if (p.p === "is") return { pre: "", c: "((await R.as(" + v + "," + J(typeKey(norm(p.ty))) + "))!=null)" };
      if (p.p === "as") { var tp = "_c" + (++serial), q = pat(p.of, tp, norm(p.ty)); return { pre: "let " + tp + ";" + q.pre, c: "((" + tp + "=await R.as(" + v + "," + J(typeKey(norm(p.ty))) + "))!=null&&" + q.c + ")" }; }
      if (p.p === "tuple") { var ts = (fnParts(t + "->Void") || { a: [] }).a, xs = p.a.map(function (x, i) { return pat(x, v + "[" + i + "]", ts[i] || "?"); }); return { pre: xs.map(function (x) { return x.pre; }).join(""), c: "(" + (xs.map(function (x) { return x.c; }).join("&&") || "true") + ")" }; }
      if (p.p === "enum") {
        var en = own(norm(p.owner || t)), c = en && en.cases.filter(function (x) { return x.n === p.n; })[0];
        if (p.n === "some") { var s = pat(p.a[0], v, t); return { pre: s.pre, c: "(" + v + "!=null&&" + s.c + ")" }; }
        var ys = p.a.map(function (x, i) { return pat(x, v + ".a[" + i + "]", c && c.a && c.a[i] ? norm(c.a[i].ty) : "?"); });
        return { pre: ys.map(function (x) { return x.pre; }).join(""), c: "(R.isCase(" + v + "," + J(p.n) + ")&&" + (ys.map(function (x) { return x.c; }).join("&&") || "true") + ")" };
      }
      var e = p.e;
      if (e.t === "nil") return { pre: "", c: "(" + v + "==null)" };
      if (e.t === "imp" && e.n === "none" && !(own(t) && own(t).cases.some(function (x) { return x.n === "none"; }))) return { pre: "", c: "(" + v + "==null)" };
      if (e.t === "imp" && own(t) && own(t).cases.some(function (x) { return x.n === e.n; })) return { pre: "", c: "R.isCase(" + v + "," + J(e.n) + ")" };
      if (e.t === "range") return { pre: "", c: "R.within(" + v + "," + X(e).c + ")" };
      return { pre: "", c: "(await R.fits(" + v + "," + X(e, t).c + "))" };
    }
    var loops = [];
    function sw(s, w) {
      var v = X(s.e), tmp = "_s" + (++serial), lab = s.label ? "$L_" + s.label : "_w" + serial, out = lab + ":{const " + tmp + "=" + v.c + ";", dflt = "";
      loops.push({ sw: lab });
      s.cs.forEach(function (c, i) {
        push();
        var b = "", pre = "";
        if (!c.d) { var cs = c.p.map(function (q) { var r = pat(q.p, tmp, v.t); pre += r.pre; return "(" + r.c + (q.w ? "&&" + T(X(q.w)) : "") + ")"; }).join("||"); b = "if(" + cs + "){"; } else b = "{";
        var body = c.b, fall = body.length && body[body.length - 1].s === "fallthrough"; if (fall) body = body.slice(0, -1).concat(s.cs[i + 1] ? s.cs[i + 1].b : []);
        var one = "{" + pre + b + (w !== undefined ? lastValue(body, w) : block(body)) + "break " + lab + ";}}";
        if (c.d) dflt = one; else out += one;
        pop();
      });
      loops.pop();
      return out + dflt + "}";
    }
    function ST(s) {
      switch (s.s) {
        case "expr": { var r = X(s.e); if (r.t === "DSL" || (s.e.t === "call" && /^\(?(await )?(R\.sw\(\(?(await )?)*R\.dsl\(/.test(r.c))) return "R.B.push(" + r.c + ");"; return r.c + ";"; }
        case "var": return s.vs.map(function (v) {
          if (v.p) { var x = X(v.e, v.ty), tmp = "_t" + (++serial), p = pat(v.p, tmp, x.t); return "const " + tmp + "=" + x.c + ";" + p.pre + p.c + ";"; }
          if (v.get) { var gjs = let_(v.n, v.ty); scopes[scopes.length - 1][v.n].js = "(await " + gjs + "())"; return "const " + gjs + "=async()=>{" + funcBody(v.get.body, v.ty) + "};"; }
          var r2 = v.e ? X(v.e, v.ty) : null, js = let_(v.n, v.ty || (r2 && r2.t)); return "let " + js + (r2 ? "=" + (s["let"] ? r2.c : copy(v.e, r2)) : "=null") + ";";
        }).join("");
        case "return": {
          if (!s.e) return "return;";
          var rr = X(s.e, fn && fn.ret && !/^(\?|Void)$/.test(fn.ret) ? fn.ret : undefined); if (fn && fn.got) fn.got.push(rr.t); return "return " + rr.c + ";";
        }
        case "if": { push(); var c = conds(s.c), y = block(s.y); pop(); var n = s.n ? "else{" + block(s.n) + "}" : ""; return "{" + c.pre + "if(" + c.c + "){" + y + "}" + n + "}"; }
        case "guard": { var no = block(s.n), g = conds(s.c); return g.pre + "if(!(" + g.c + ")){" + no + "}"; }
        case "while": { push(); loops.push({}); var wc = conds(s.c), wb = block(s.b); loops.pop(); pop(); return (s.label ? "$L_" + s.label + ":" : "") + "for(;;){" + wc.pre + "if(!(" + wc.c + "))break;" + wb + "}"; }
        case "repeat": { loops.push({}); var rb = block(s.b); loops.pop(); return (s.label ? "$L_" + s.label + ":" : "") + "do{" + rb + "}while(" + T(X(s.e)) + ");"; }
        case "for": {
          push(); loops.push({}); var it = X(s.e), iv = "_i" + (++serial), kv = it.t[0] === "[" && pair(it.t), et = kv ? "(" + kv[0] + "," + kv[1] + ")" : elem(it.t), fp = pat(s.p, iv, et);
          var fb = (s.w ? "if(!" + T(X(s.w)) + ")continue;" : "") + block(s.b); loops.pop(); pop();
          return (s.label ? "$L_" + s.label + ":" : "") + "for(const " + iv + " of await R.items(" + it.c + ")){" + fp.pre + (fp.c === "true" ? "" : "if(!" + fp.c + ")continue;") + fb + "}";
        }
        case "switch": return sw(s);
        case "do": {
          var b = block(s.b); if (!s.k.length) return "{" + b + "}";
          var ks = "", all = false;
          s.k.forEach(function (k) {
            push(); var er = "_x", pc = "true", pre = "";
            if (k.p) { var p = pat(k.p, er, "Error"); pre = p.pre; pc = p.c; } else { all = true; scopes[scopes.length - 1].error = { js: er, t: "Error" }; }
            if (k.w) pc += "&&" + T(X(k.w));
            if (k.p && k.p.p === "bind") all = true;
            ks += "{" + pre + "if(!_done&&" + pc + "){_done=1;" + block(k.b) + "}}"; pop();
          });
          return "try{" + b + "}catch(_e){const _x=R.err(_e);let _done=0;" + ks + (all ? "" : "if(!_done)throw _e;") + "}";
        }
        case "defer": return "";
        case "throw": return "throw R.toss(" + X(s.e).c + ");";
        case "break": { if (s.to) return "break $L_" + s.to + ";"; var l = loops[loops.length - 1]; return l && l.sw ? "break " + l.sw + ";" : "break;"; }
        case "continue": return "continue" + (s.to ? " $L_" + s.to : "") + ";";
        case "func": { // a function inside a function
          var js2 = let_(s.n, "(" + s.ps.map(function (p) { return p.ty; }).join(",") + ")->" + s.ret); return "const " + js2 + "=" + func(s) + ";";
        }
        case "alias": alias[s.n] = s.ty; return "";
        case "none": case "import": return "";
        case "type": collect(s, null, file); lateTypes.push(s.n); return "";
      }
      throw new Stop("a statement it can't read (" + s.s + ")", s.l);
    }
    var lateTypes = [];
    function funcBody(body, ret) {
      var old = fn; fn = Object.assign({}, old, { ret: norm(ret || "Void"), clos: 0 }); var out;
      if (body.length === 1 && body[0].s === "expr" && fn.ret !== "Void") out = "return " + X(body[0].e, fn.ret).c + ";";
      else if (body.length === 1 && (body[0].s === "if" || body[0].s === "switch") && fn.ret !== "Void" && !/"s":"return"/.test(J(body[0]).slice(0, 4000))) out = lastValue(body, fn.ret);
      else out = block(body);
      fn = old; return out;
    }
    function func(f, stat) {
      var oldT = temps, oldL = loops; temps = []; loops = [];
      push(); var old = fn; fn = { ret: f.ret, stat: stat };
      try {
        var names = f.ps.map(function (p) { return p.n === "_" ? "_u" + (++serial) : let_(p.n, p.ty); });
        var pre = f.ps.map(function (p, i) { return p.d ? "if(" + names[i] + "===undefined)" + names[i] + "=" + X(p.d, p.ty).c + ";" : ""; }).join("");
        var b = funcBody(f.body || [], f.ret), tv = temps.length ? "let " + temps.join(",") + ";" : "";
        return "async(" + names.join(",") + ")=>{" + tv + pre + b + "}";
      } finally { pop(); fn = old; temps = oldT; loops = oldL; }
    }
    function safe(where, line, f) {
      var d = scopes.length, old = [cur, fn, temps, loops];
      try { return f(); } catch (e) { if (!(e instanceof Stop)) { if (!o.debug) e = new Stop(String(e.message), line); else throw e; } scopes.length = d; cur = old[0]; fn = old[1]; temps = old[2]; loops = old[3]; problems.push({ file: file, line: e.line || line, what: e.message, where: where }); return "async()=>{R.stop(" + J(e.message + " (" + file.split("/").pop() + ":" + (e.line || line) + ")") + ")}"; }
    }
    function stopped(f) { return "async()=>{R.stop(" + J(f.failed) + ")}"; }

    function typeCode(t) {
      cur = t; file = t.file || file;
      var inst = [], cls = [], iv = [], svars = [], index = [], props = {}, tys = {}, ready = [], lazy = [], fields = [];
      t.funcs.forEach(function (f) {
        file = f.file || file; var stat = !!(f.m["static"] || f.m["class"]);
        if (!f.body && !f.failed) return;
        var js = f.failed ? stopped(f) : safe(t.n + "." + f.n, f.l, function () { return func(f, stat); });
        (stat ? cls : inst).push(J(f.sel) + ":(self,_cmd)=>" + js);
        index.push({ n: f.n, l: f.ps.map(function (p) { return p.l; }), d: f.ps.map(function (p) { return p.d || /->/.test(p.ty) ? 1 : 0; }), s: f.sel, st: stat ? 1 : 0 });
        if (!stat) { var L = letter(f.ret === "Void" ? "Void" : f.ret); tys[f.sel] = (f.ret === "Void" ? "v" : L.replace("{", "@")) + "@:" + f.ps.map(function (p) { return /->/.test(norm(p.ty)) ? "@?" : letter(p.ty).replace("{", "@"); }).join(""); var one = /^async\([^)]*\)=>\{return ([^;]*);\}$/.exec(js); if (one && !/R\.(msg|run|sw|sfn|make|sup|blk|K)\(|=[^=]/.test(one[1].replace(/==/g, ""))) ready.push(f.sel); }
      });
      t.inits.forEach(function (f) { file = f.file || file; if (!f.body) return; inst.push(J(f.sel) + ":(self,_cmd)=>" + (f.failed ? stopped(f) : safe(t.n + ".init", f.l, function () { var c = func(f); return c.replace(/\}$/, "return self;}").replace(/return;/g, "return self;").replace(/return null;/g, "return null;"); }))); index.push({ n: "init", l: f.ps.map(function (p) { return p.l; }), d: f.ps.map(function (p) { return p.d ? 1 : 0; }), s: f.sel }); });
      Object.keys(t.vars).forEach(function (n) {
        var x = t.vars[n], v = x.v, side = x.st ? cls : inst; file = x.file || file;
        if (v.get || v.set) {
          if (v.get && v.get.body) side.push(J(n) + ":(self,_cmd)=>" + safe(t.n + "." + n, 0, function () { return func({ ps: [], ret: v.ty, body: v.get.body }, x.st); }));
          if (v.set && v.set.body) side.push(J("set" + cap(n) + ":") + ":(self,_cmd)=>" + safe(t.n + "." + n, 0, function () { return func({ ps: [{ n: v.set.arg || "newValue", ty: v.ty }], ret: "Void", body: v.set.body }, x.st); }));
          return;
        }
        if (t.k === "protocol") return;
        var ty = memType(t, n), init = v.e ? function () { return safe(t.n + "." + n, 0, function () { push(); var old = fn, oT = temps; fn = { ret: ty, stat: x.st }; temps = []; try { var r = X(v.e, x.t || undefined); var tv = temps.length ? "let " + temps.join(",") + ";" : ""; return "async(self)=>{" + tv + "return " + copy(v.e, r) + ";}"; } finally { fn = old; temps = oT; pop(); } }); } : null;
        if (x.st) { svars.push(J(n) + ":" + (init ? init() : "null")); return; }
        if (x.lazy) lazy.push(J(n) + ":" + (init ? init() : "null")); else if (init) iv.push(J(n) + ":" + init());
        props[n] = { iv: n, get: n, set: "set" + cap(n) + ":", t: ty, k: "obj" };
        if (x.field || t.k === "struct") fields.push([n, desc(x.t || ty || "?"), x["let"] ? 1 : 0]);
        if (v.didSet || v.willSet) inst.push(J("set" + cap(n) + ":") + ":(self,_cmd)=>" + safe(t.n + "." + n, 0, function () { var nv = v.willSet && v.willSet.arg || "newValue", ov = v.didSet && v.didSet.arg || "oldValue"; return func({ ps: [{ n: nv, ty: v.ty || ty }], ret: "Void", body: (v.willSet ? v.willSet.body : []).concat([{ s: "observed", n: n, nv: nv, ov: ov, t: ty, b: v.didSet ? v.didSet.body : [] }]) }); }));
      });
      var sup = null; t.sup.forEach(function (s) { var w = own(norm(s)); if (!sup && w && w.k !== "protocol") sup = w.n; }); if (!sup) sup = appleSup(t) || (t.sup.some(function (s) { return s === "Module"; }) ? "ExpoModule" : t.sup.filter(function (s) { return /^(ExpoView|RCTEventEmitter|RCTViewManager|Exception|GenericException|SharedObject|SharedRef)$/.test(s); })[0]) || null;
      var prot = []; t.sup.forEach(function (s) { var n = objc(s), w = own(norm(s)); if (n && api.has(n) && api.cls(n).proto && n !== "NSObjectProtocol") prot.push(n); else if (w && w.k === "protocol") prot.push("=" + w.n); });
      var cases = t.cases.map(function (c, i) { return "{n:" + J(c.n) + (c.a ? ",a:" + J(c.a.map(function (x) { return x.l; })) : "") + (c.raw ? ",r:" + X(c.raw).c : "") + "}"; }).join(",");
      var c = "R.sdef(" + J(t.n) + ",{kind:" + J(t.k) + ",sup:" + J(sup) + ",prot:" + J(prot) + ",objc:" + J(t.objc || null) + ",sups:" + J(t.sup) + ",cases:[" + cases + "],raw:" + J(t.k === "enum" ? rawType(t) : null) + ",props:" + J(props) + ",types:" + J(tys) + ",ready:" + J(ready) + ",fields:" + J(fields) + ",index:" + J(index) + ",init0:{" + iv.join(",\n") + "},lazy:{" + lazy.join(",") + "},sv:{" + svars.join(",\n") + "},inst:{" + inst.join(",\n") + "},cls:{" + cls.join(",\n") + "}});";
      cur = null;
      return c;
    }
    // didSet and willSet around the change itself
    var ST0 = ST;
    ST = function (s) {
      if (s.s !== "observed") return ST0(s);
      var nv = find(s.nv), js = let_(s.ov, s.t), pre = "let " + js + "=self.iv[" + J(s.n) + "];self.iv[" + J(s.n) + "]=" + nv.js + ";";
      if (s.b.length) { var keep = member(cur, s.n).v, dv = keep.v.didSet; keep.v.didSet = null; var b = block(s.b); keep.v.didSet = dv; return pre + b; }
      return pre;
    };

    var fns = [], vars = [];
    Object.keys(globals).forEach(function (n) {
      var g = globals[n];
      if (g.f) g.f.forEach(function (f) { file = f.file; fns.push("const " + f.js + "=" + (f.failed ? stopped(f) : safe(n + "()", f.l, function () { return func(f); })) + ";"); });
      else { file = g.file; vars.push("const " + g.js + "=R.cell(" + (g.v.get ? safe(n, 0, function () { return func({ ps: [], ret: g.v.ty, body: g.v.get.body }); }) + ",1" : g.v.e ? "async()=>" + safe(n, 0, function () { push(); fn = { ret: "?" }; try { return X(g.v.e, g.v.ty).c; } finally { pop(); fn = null; } }).replace(/^async\(\)=>/, "") : "async()=>null") + ");"); }
    });
    var defs = [];
    for (var i = 0; i < order.length; i++) defs.push((function (t) { return safe(t.n, 0, function () { return typeCode(t); }).replace(/^async\(\)=>\{R\.stop.*$/, ""); })(types[order[i]]));
    var fw = Object.keys(frameworks).filter(function (n) { return !/^(ExpoModulesCore|React|Foundation|UIKit|SwiftUI|Combine|os|OSLog|Darwin|CommonCrypto|ObjectiveC|Dispatch|CoreGraphics|Swift|PackageDescription|QuartzCore|XCTest)$/.test(n) && !/_/.test(n); });
    return { resolve: function (cn, st, n, ls) { var b = api.has(cn) && appleCall(cn, st, n, ls); return b ? { sel: b.sel, more: b.more.length } : null; }, prop: function (cn, st, n) { return api.has(cn) ? appleProp(cn, st, n) : null; }, has: api.has, code: heads.join("\n") + fns.join("\n") + "\n" + vars.join("\n") + "\n" + defs.join("\n"), classes: order, frameworks: fw, problems: problems, types: types, modules: order.filter(function (n) { return types[n].module; }) };
  };
})();
`;
