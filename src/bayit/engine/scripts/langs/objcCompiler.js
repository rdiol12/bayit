/**
 * Objective-C as it comes in a package (.h / .m), turned into JavaScript that
 * runs in the sandbox. Nothing is compiled for the phone: every message to one
 * of Apple's classes goes through the same bridge as api.objc, and everything
 * else (the package's own classes, NSString, NSArray...) runs as JavaScript
 * (objcRuntime.js). Every call is async. Kept as text (see adapters.js).
 *
 * self.__objcCompile({ "ios/A.m": source, ... }) →
 *   { code, classes: [names], frameworks: [names], problems: [{ file, line, what }] }
 * code is the body of an async function (R): R is the runtime.
 */
export const OBJC_COMPILER = String.raw`
(function () {
  function Stop(what, line) { this.message = what; this.line = line; }
  var INT = { int: "i", short: "s", long: "q", unsigned: "I", signed: "i", NSInteger: "q", NSUInteger: "Q", size_t: "Q", ssize_t: "q", uint8_t: "C", int8_t: "c", uint16_t: "S", int16_t: "s", uint32_t: "I", int32_t: "i", uint64_t: "Q", int64_t: "q", UInt8: "C", UInt16: "S", UInt32: "I", SInt16: "s", SInt32: "i", UInt64: "Q", SInt64: "q", unichar: "S", OSStatus: "i", CFIndex: "q", AVAudioFrameCount: "I", SystemSoundID: "I", CFTypeID: "Q", FourCharCode: "I", OSType: "I", pid_t: "i", UIBackgroundTaskIdentifier: "Q", ABRecordID: "i", dispatch_once_t: "q", dispatch_time_t: "Q", CLAuthorizationStatus: "i" };
  var FLT = { float: "f", double: "d", CGFloat: "d", NSTimeInterval: "d", CFTimeInterval: "d", CLLocationDegrees: "d", CLLocationDistance: "d", CLLocationAccuracy: "d", CLLocationDirection: "d", CLLocationSpeed: "d", CFAbsoluteTime: "d", Float32: "f", Float64: "d", UILayoutPriority: "f", UIWindowLevel: "d" };
  var BOOLS = { BOOL: 1, bool: 1, Boolean: 1, _Bool: 1 };
  var STRUCTS = { CGRect: 1, CGPoint: 1, CGSize: 1, NSRange: 1, UIEdgeInsets: 1, CGAffineTransform: 1, CLLocationCoordinate2D: 1, CMTime: 1, CMTimeRange: 1, CGVector: 1, UIOffset: 1, MKCoordinateRegion: 1, MKCoordinateSpan: 1, NSOperatingSystemVersion: 1, NSDirectionalEdgeInsets: 1, CATransform3D: 1 };
  var QUAL = { static: 1, const: 1, extern: 1, inline: 1, volatile: 1, register: 1, __block: 1, __weak: 1, __strong: 1, __unsafe_unretained: 1, __autoreleasing: 1, __kindof: 1, _Nullable: 1, _Nonnull: 1, nullable: 1, nonnull: 1, __nullable: 1, __nonnull: 1, _Null_unspecified: 1, null_unspecified: 1, __unused: 1, __deprecated: 1, NS_NOESCAPE: 1, FOUNDATION_EXPORT: 1, FOUNDATION_EXTERN: 1, UIKIT_EXTERN: 1, RCT_EXTERN: 1, NS_INLINE: 1, __inline: 1, NS_RETURNS_RETAINED: 1, IBOutlet: 1, IBInspectable: 1, _Atomic: 1, __unused_: 1, CF_BRIDGED_TYPE: 1, UNUSED: 1, __attribute__: 2, NS_AVAILABLE_IOS: 2, API_AVAILABLE: 2, API_DEPRECATED: 2, NS_SWIFT_NAME: 2, NS_DEPRECATED_IOS: 2, API_UNAVAILABLE: 2, NS_ENUM_AVAILABLE_IOS: 2, NS_CLASS_AVAILABLE_IOS: 2, NS_EXTENSION_UNAVAILABLE_IOS: 2, NS_REQUIRES_SUPER: 1, NS_DESIGNATED_INITIALIZER: 1, NS_UNAVAILABLE: 1, UI_APPEARANCE_SELECTOR: 1, DEPRECATED_ATTRIBUTE: 1, IBAction: 0 };
  var APPLE = /^(Foundation|UIKit|CoreGraphics|CoreLocation|AVFoundation|AVKit|AudioToolbox|CoreMotion|CoreBluetooth|CoreMedia|CoreVideo|CoreImage|CoreText|CoreFoundation|CoreTelephony|CoreNFC|CoreData|CoreServices|CoreHaptics|Contacts|ContactsUI|AddressBook|AddressBookUI|EventKit|EventKitUI|HealthKit|LocalAuthentication|MapKit|MediaPlayer|MessageUI|Messages|MobileCoreServices|Network|NetworkExtension|PDFKit|Photos|PhotosUI|QuartzCore|QuickLook|SafariServices|Security|Speech|StoreKit|SystemConfiguration|UniformTypeIdentifiers|UserNotifications|Vision|WebKit|AuthenticationServices|AdSupport|AppTrackingTransparency|ImageIO|Accelerate|GameController|GameKit|PassKit|PushKit|CallKit|Intents|IntentsUI|BackgroundTasks|WatchConnectivity|ExternalAccessory|CFNetwork|CommonCrypto|objc|sys|net|os|dispatch|LinkPresentation|MultipeerConnectivity|ReplayKit|Metal|MetalKit|OpenGLES|SceneKit|SpriteKit|ARKit|SoundAnalysis|NaturalLanguage|CryptoKit|DeviceCheck|ActivityKit|WidgetKit|Accounts|Social|iAd|AssetsLibrary)$/;
  var LAZY = { UIKit: 1, Foundation: 1, CoreGraphics: 1, CoreFoundation: 1, objc: 1, sys: 1, net: 1, os: 1, dispatch: 1, CommonCrypto: 1, QuartzCore: 1, AssetsLibrary: 1 };

  [INT, FLT, BOOLS, STRUCTS, QUAL, LAZY].forEach(function (o) { Object.setPrototypeOf(o, null); });

  // ---- source to lines, with #if, #define and comments done ----
  function uncomment(s) {
    var out = "", i = 0, n = s.length;
    while (i < n) {
      var c = s[i], d = s[i + 1];
      if (c === "/" && d === "/") { while (i < n && s[i] !== "\n") i++; continue; }
      if (c === "/" && d === "*") { var e = s.indexOf("*/", i + 2); if (e < 0) e = n; for (var k = i; k < e; k++) if (s[k] === "\n") out += "\n"; out += " "; i = e + 2; continue; }
      if (c === '"' || c === "'") { var q = i++; while (i < n && s[i] !== c && s[i] !== "\n") { if (s[i] === "\\") i++; i++; } i++; out += s.slice(q, i); continue; }
      out += c; i++;
    }
    return out;
  }
  function has(x, ctx) {
    var m = /[<"]([^>"]+)[>"]/.exec(x);
    if (!m) return 0;
    var name = m[1], first = name.split("/")[0], base = name.split("/").pop();
    if (ctx.paths[base]) return 1;
    if (/^RCT|^React$|^React-Core$/.test(first) && !/Spec|Fabric|TurboModule|RCTComponentView|jsi|\/renderer\//.test(name)) return 1;
    return APPLE.test(first) ? 1 : 0;
  }
  function condition(text, ctx, macros) {
    var t = text.replace(/__has_include\s*\(\s*([<"][^>"]+[>"])\s*\)/g, function (_, x) { return has(x, ctx); });
    t = t.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, function (_, a, b) { var k = a || b; return macros[k] || /^(__OBJC__|TARGET_OS_IOS|TARGET_OS_IPHONE|__has_include|__has_feature|__IPHONE_\d+_\d+|__IPHONE_OS_VERSION_MAX_ALLOWED)$/.test(k) ? 1 : 0; });
    t = t.replace(/__has_(feature|attribute|builtin|extension)\s*\(\s*\w+\s*\)/g, "1");
    for (var r = 0; r < 4; r++) t = t.replace(/[A-Za-z_]\w*(\s*\([^()]*\))?/g, function (w, call) {
      var k = /^\w+/.exec(w)[0];
      if (macros[k] && !macros[k].args) return "(" + (macros[k].body.trim() || "1") + ")";
      if (k === "TARGET_OS_IOS" || k === "TARGET_OS_IPHONE" || k === "__OBJC__") return "1" + (call || "");
      if (/^__IPHONE_OS_VERSION_(MAX|MIN)_/.test(k)) return /MAX/.test(k) ? "260000" : "160000";
      var v = /^__IPHONE_(\d+)_(\d+)/.exec(k);
      if (v) return String(+v[1] * 10000 + +v[2] * 100);
      return "0";
    });
    t = t.replace(/(\d)[uUlL]+\b/g, "$1");
    if (!/^[\d\s()&|!<>=+\-*\/%~^xa-fA-F]*$/.test(t)) return false;
    try { return !!(0, eval)("(" + (t.trim() || "0") + ")"); } catch (e) { return false; }
  }
  function prepare(file, src, ctx, macros) {
    var lines = uncomment(String(src).replace(/\r\n?/g, "\n")).split("\n"), out = [], stack = [], on = true;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i], at = i;
      if (!/^\s*#/.test(l)) { out.push(on ? l : ""); continue; }
      while (/\\\s*$/.test(l) && i + 1 < lines.length) l = l.replace(/\\\s*$/, " ") + lines[++i];
      for (var k = at; k <= i; k++) out.push("");
      var m = /^\s*#\s*(\w+)\s*([\s\S]*)$/.exec(l);
      if (!m) continue;
      var d = m[1], rest = m[2];
      if (d === "if" || d === "ifdef" || d === "ifndef") {
        var v = on && (d === "if" ? condition(rest, ctx, macros) : (condition("defined(" + rest.trim() + ")", ctx, macros)) === (d === "ifdef"));
        stack.push({ outer: on, done: v }); on = v; continue;
      }
      var top = stack[stack.length - 1];
      if (d === "elif" && top) { on = top.outer && !top.done && condition(rest, ctx, macros); if (on) top.done = true; continue; }
      if (d === "else" && top) { on = top.outer && !top.done; top.done = true; continue; }
      if (d === "endif" && top) { on = top.outer; stack.pop(); continue; }
      if (!on) continue;
      if (d === "import" || d === "include") {
        var f = /<(\w+)\//.exec(rest);
        if (f && APPLE.test(f[1]) && !LAZY[f[1]]) ctx.frameworks[f[1]] = 1;
        else if (f && !APPLE.test(f[1]) && !/^(React|RCT|std|stdlib|yoga)/.test(f[1]) && !ctx.paths[(/([\w.+-]+)>/.exec(rest) || [])[1]]) ctx.outside[f[1]] = 1;
        else if (/<\w+>/.test(rest) && !/\.h>/.test(rest) && /\.mm$/.test(file)) ctx.cpp[file] = 1;
        else if (!f) {
          var own = (/"([^"]+)"/.exec(rest) || [])[1], b = own && own.split("/").pop();
          if (b && !ctx.paths[b] && !/^RCT|^React|-Swift\.h$|Bridging-Header/.test(own)) ctx.outside[b.replace(/\.h$/, "")] = 1;
        }
        continue;
      }
      if (d === "define") {
        var dm = /^(\w+)(\(([^)]*)\))?\s*([\s\S]*)$/.exec(rest);
        if (dm) macros[dm[1]] = { args: dm[2] ? dm[3].split(",").map(function (x) { return x.trim(); }).filter(Boolean) : null, body: dm[4] };
      }
      if (d === "undef") delete macros[rest.trim()];
    }
    return out.join("\n");
  }

  // ---- tokens: { t: id | num | str | ostr | chr | at | p, v, l } ----
  var PUNCT = /^(\.\.\.|<<=|>>=|->|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||\+=|-=|\*=|\/=|%=|&=|\|=|\^=|::|##|[\[\](){}.,;:?~!%^&*\-+=|<>\/#\\@])/;
  function lex(s, line) {
    var out = [], i = 0, l = line || 1, n = s.length, m;
    function str() {
      var v = "", st = i++;
      while (i < n && s[i] !== '"') {
        if (s[i] === "\\") {
          var c = s[++i]; i++;
          if (c === "n") v += "\n"; else if (c === "t") v += "\t"; else if (c === "r") v += "\r"; else if (c === "0" && !/[0-7]/.test(s[i])) v += "\0";
          else if (c === "u" || c === "U") { var w = c === "u" ? 4 : 8; v += String.fromCodePoint(parseInt(s.substr(i, w), 16) || 63); i += w; }
          else if (c === "x") { var x = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i, i + 2)); v += String.fromCharCode(parseInt(x ? x[0] : "3f", 16)); i += x ? x[0].length : 0; }
          else if (c === "e") v += "\x1b"; else if (c === "\n") l++; else v += c;
        } else v += s[i++];
      }
      i++;
      return v;
    }
    while (i < n) {
      var c = s[i];
      if (c === "\n") { l++; i++; continue; }
      if (c === " " || c === "\t" || c === "\f" || c === "\v" || c === "\u00a0" || c === "\ufeff" || c === "\\") { i++; continue; }
      if (c === '"') { out.push({ t: "str", v: str(), l: l }); continue; }
      if (c === "@") {
        if (s[i + 1] === '"') { i++; out.push({ t: "ostr", v: str(), l: l }); continue; }
        m = /^@([A-Za-z_]\w*)/.exec(s.slice(i, i + 40));
        if (m && !/^(YES|NO|true|false)$/.test(m[1])) { out.push({ t: "at", v: m[1], l: l }); i += m[0].length; continue; }
        out.push({ t: "p", v: "@", l: l }); i++; continue;
      }
      if (c === "'") {
        m = /^'((?:\\.|[^'\\])*)'/.exec(s.slice(i, i + 24));
        if (!m) throw new Stop("a character that doesn't end", l);
        var b = m[1].replace(/\\(.)/g, function (_, x) { return { n: "\n", t: "\t", r: "\r", 0: "\0" }[x] || x; }), v = 0;
        for (var q = 0; q < b.length; q++) v = v * 256 + b.charCodeAt(q);
        out.push({ t: "num", v: String(v), f: "int", l: l }); i += m[0].length; continue;
      }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] || ""))) {
        m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)([uUlLfF]*)/.exec(s.slice(i, i + 60));
        var hex = /^0[xXbB]/.test(m[1]), fl = !hex && (/[.eE]/.test(m[1]) || /[fF]/.test(m[4]));
        var nv = !hex && !fl && /^0\d/.test(m[1]) ? "0o" + m[1].slice(1) : m[1].replace(/^\./, "0.").replace(/\.$/, "");
        out.push({ t: "num", v: nv, f: fl ? "float" : "int", l: l }); i += m[0].length; continue;
      }
      m = /^[A-Za-z_$]\w*/.exec(s.slice(i, i + 200));
      if (m) { out.push({ t: "id", v: m[0], l: l }); i += m[0].length; continue; }
      m = PUNCT.exec(s.slice(i, i + 3));
      if (m) { out.push({ t: "p", v: m[0], l: l }); i += m[0].length; continue; }
      if (c.charCodeAt(0) > 127) { i++; continue; }
      throw new Stop("a sign it doesn't know: " + c, l);
    }
    return out;
  }
  function expand(toks, macros, hide) {
    var out = [];
    for (var i = 0; i < toks.length; i++) {
      var k = toks[i], m = k.t === "id" && Object.prototype.hasOwnProperty.call(macros, k.v) ? macros[k.v] : null;
      if (!m || (hide && hide[k.v]) || /^RCT_(EXPORT|REMAP|EXTERN|CUSTOM|ENUM)/.test(k.v)) { out.push(k); continue; }
      var next = Object.assign({}, hide); next[k.v] = 1;
      var body = m.toks || (m.toks = lex(m.body));
      if (!m.args) { out.push.apply(out, expand(body.map(function (b) { return Object.assign({}, b, { l: k.l }); }), macros, next)); continue; }
      if (!toks[i + 1] || toks[i + 1].v !== "(" || toks[i + 1].t !== "p") { out.push(k); continue; }
      var args = [[]], depth = 0, j = i + 1;
      for (; j < toks.length; j++) {
        var x = toks[j], op = x.t === "p" && x.v;
        if (op === "(" || op === "[" || op === "{") { if (depth++) args[args.length - 1].push(x); continue; }
        if (op === ")" || op === "]" || op === "}") { if (!--depth) break; args[args.length - 1].push(x); continue; }
        if (op === "," && depth === 1 && !(m.args[args.length - 1] === "...")) { args.push([]); continue; }
        args[args.length - 1].push(x);
      }
      var map = {};
      m.args.forEach(function (a, n) { map[a === "..." ? "__VA_ARGS__" : a.replace(/\.\.\.$/, "")] = args[n] || []; });
      var got = [];
      for (var b = 0; b < body.length; b++) {
        var y = body[b];
        if (y.t === "p" && y.v === "#" && body[b + 1] && map[body[b + 1].v]) { got.push({ t: "str", v: map[body[++b].v].map(function (z) { return z.v; }).join(" "), l: k.l }); continue; }
        if (y.t === "p" && y.v === "##") {
          if (body[b + 1] && body[b + 1].v === "__VA_ARGS__") { if (!(map.__VA_ARGS__ || []).length && got.length && got[got.length - 1].v === ",") got.pop(); continue; }
          var a0 = got.pop(), z0 = body[++b], w0 = z0 && z0.t === "id" && map[z0.v] ? map[z0.v] : [z0];
          if (a0 && w0[0]) got.push({ t: a0.t === "p" ? w0[0].t : "id", v: (a0.t === "p" ? "" : a0.v) + w0[0].v, l: k.l });
          else if (a0) got.push(a0);
          got.push.apply(got, w0.slice(1)); continue;
        }
        if (y.t === "id" && map[y.v]) { got.push.apply(got, map[y.v]); continue; }
        got.push(Object.assign({}, y, { l: k.l }));
      }
      out.push.apply(out, expand(got, macros, next));
      i = j;
    }
    return out;
  }

  // ---- the parser, writing JavaScript as it reads ----
  function Unit(ctx, file, toks) {
    this.x = ctx; this.file = file; this.k = toks; this.i = 0;
    this.scopes = []; this.cls = null; this.inst = false; this.out = []; this.tmp = 0; this.over = 0;
    this.no = Object.keys(ctx.paths).indexOf(file.split("/").pop());
    // What is static in this file, known from the first reading on.
    var kept = ctx.byFile[file] || (ctx.byFile[file] = { own: {}, vars: {} });
    this.own = kept.own; this.vars = kept.vars;
  }
  var U = Unit.prototype;
  var END = { t: "end", v: "", l: 0 };
  U.at = function (n) {
    var a = this.k[this.i + (n || 0)];
    if (a) return a;
    if (++this.over > 5000) { var e = new Error("the file ends in the middle"); e.past = 1; throw e; }
    return END;
  };
  U.is = function (v, n) { var a = this.at(n); return (a.t === "p" || a.t === "id") && a.v === v; };
  U.isAt = function (v, n) { var a = this.at(n); return a.t === "at" && a.v === v; };
  U.eat = function (v) { if (this.is(v)) { this.i++; return true; } return false; };
  U.need = function (v) { if (!this.eat(v)) throw new Stop("expected " + v + " and found " + (this.at().v || "the end"), this.at().l); };
  U.id = function () { var a = this.at(); if (a.t !== "id") throw new Stop("expected a name and found " + (a.v || "the end"), a.l); this.i++; return a.v; };
  U.bad = function (w) { throw new Stop(w, this.at().l); };
  var OPEN = { "(": ")", "[": "]", "{": "}" };
  U.skip = function () { // a balanced group, from its opening sign; gives what is inside
    var st = this.i + 1, d = 0;
    for (; this.i < this.k.length; this.i++) {
      var a = this.k[this.i];
      if (a.t !== "p" && !(a.t === "p" && a.v === "@")) continue;
      if (OPEN[a.v]) d++;
      else if (a.v === ")" || a.v === "]" || a.v === "}") { if (!--d) { this.i++; return this.k.slice(st, this.i - 1); } }
    }
    throw new Stop("a bracket that doesn't close", this.k[st - 1] ? this.k[st - 1].l : 0);
  };
  U.quals = function (into) {
    for (;;) {
      var a = this.at();
      if (a.t !== "id" || !QUAL[a.v] || !Object.prototype.hasOwnProperty.call(QUAL, a.v)) return;
      if (into) into[a.v] = 1;
      this.i++;
      if (QUAL[a.v] === 2 && this.is("(")) this.skip();
    }
  };
  /** A type from here, or null. { k: int|float|bool|obj|struct|blk|sel|class|void|ptr, n: name, e: letter, stars } */
  U.type = function (q) {
    var st = this.i, n = "", self = this;
    q = q || {};
    this.quals(q);
    var a = this.at();
    if (a.t !== "id") { this.i = st; return null; }
    if (a.v === "typeof" || a.v === "__typeof__" || a.v === "__typeof") {
      this.i++;
      if (!this.is("(")) { this.i = st; return null; }
      this.skip(); n = "id";
    } else if (a.v === "struct" || a.v === "enum" || a.v === "union") { this.i++; n = this.at().t === "id" ? this.id() : a.v; if (a.v === "enum") n = "int"; else if (this.is("{")) { this.i = st; return null; } }
    else if (a.v === "unsigned" || a.v === "signed" || a.v === "long" || a.v === "short") {
      n = a.v; this.i++;
      while (this.at().t === "id" && /^(int|long|short|char|double|const)$/.test(this.at().v)) { var w = this.id(); if (w === "double") n = "double"; else if (w === "char") n = n === "unsigned" ? "uint8_t" : "char"; }
    } else if (a.v === "JS" && this.is("::", 1)) { this.i++; while (this.eat("::")) this.i++; this.quals(q); this.eat("&"); return this.typed("JS::", 0); }
    else { n = a.v; this.i++; }
    this.quals(q);
    if (this.is("<")) {
      var j = this.i, d = 0, ok = false;
      for (; j < this.k.length && j < this.i + 80; j++) {
        var b = this.k[j];
        if (b.t === "p" && b.v === "<") d++;
        else if (b.t === "p" && (b.v === ">" || b.v === ">>")) { d -= b.v.length; if (d <= 0) { ok = d === 0; break; } }
        else if (!(b.t === "id" || (b.t === "p" && /^[*,^()]$/.test(b.v)))) break;
      }
      if (!ok) { this.i = st; return null; }
      this.i = j + 1;
    }
    var stars = 0;
    for (;;) { this.quals(q); if (this.is("*")) { stars++; this.i++; } else break; }
    return this.typed(n, stars, st);
  };
  U.typed = function (n, stars) {
    var x = this.x, T = Object.prototype.hasOwnProperty;
    if (n === "JS::") return { k: "cxx", n: n, e: "@" };
    var alias = T.call(x.types, n) ? x.types[n] : null;
    if (alias && !stars) return alias;
    if (stars) {
      if (stars === 1 && (n === "char" || n === "UInt8" && false)) return { k: "cstr", n: n, e: "*", stars: 1 };
      if (stars === 1 && !T.call(INT, n) && !T.call(FLT, n) && !T.call(BOOLS, n) && !T.call(STRUCTS, n) && n !== "void" && !(alias && alias.k !== "obj")) return { k: "obj", n: n, e: "@", stars: 1 };
      return { k: "ptr", n: n, e: "^", stars: stars, of: this.typed(n, stars - 1) };
    }
    if (T.call(INT, n)) return { k: "int", n: n, e: INT[n] };
    if (n === "char") return { k: "int", n: n, e: "c" };
    if (T.call(FLT, n)) return { k: "float", n: n, e: FLT[n] };
    if (T.call(BOOLS, n)) return { k: "bool", n: n, e: "B" };
    if (T.call(STRUCTS, n) || T.call(x.structs, n)) return { k: "struct", n: n, e: "{" };
    if (n === "void") return { k: "void", n: n, e: "v" };
    if (n === "SEL") return { k: "sel", n: n, e: ":" };
    if (n === "Class") return { k: "class", n: n, e: "#" };
    if (n === "id" || n === "instancetype") return { k: "obj", n: "id", e: "@" };
    if (n === "dispatch_block_t") return { k: "blk", n: n, e: "@?", ret: "v", args: [] };
    if (/^RCT(PromiseResolveBlock|PromiseRejectBlock|ResponseSenderBlock|ResponseErrorBlock|DirectEventBlock|BubblingEventBlock)$/.test(n)) return { k: "blk", n: n, e: "@?", ret: "v", args: null };
    if (/Ref$/.test(n) || /^(dispatch_|NSNotificationName|NSErrorDomain|NSRunLoopMode|AVAudioSessionCategory$|AVAudioSessionMode$|UTType)/.test(n) || /(Key|Name|Identifier|Category|MediaType)$/.test(n) && !/^(int|UIBack)/.test(n)) return { k: "obj", n: n, e: "@" };
    return { k: "enum", n: n, e: "q" };
  };
  /** A type and a name (or none): "NSString *x", "void (^x)(int)", "int x[3]". */
  U.typeAndName = function (q, abstract) {
    var st = this.i, t = this.type(q);
    if (!t) return null;
    var name = null;
    if (this.is("(") && this.is("^", 1)) {
      this.i += 2; this.quals();
      if (this.at().t === "id") name = this.id();
      if (this.is("(")) this.skip(); // a block that gives a block
      if (!this.eat(")")) { this.i = st; return null; }
      var ps = this.is("(") ? this.params() : [];
      return { type: { k: "blk", n: "block", e: "@?", ret: t.e, args: ps.map(function (p) { return p.type; }) }, name: name };
    }
    if (this.is("(") && this.is("*", 1)) { this.i += 2; if (this.at().t === "id") name = this.id(); if (!this.eat(")")) { this.i = st; return null; } if (this.is("(")) this.skip(); return { type: { k: "fn", n: "function", e: "^" }, name: name }; }
    if (this.at().t === "id") name = this.id();
    else if (!abstract) { this.i = st; return null; }
    this.quals();
    if (name && this.is("[")) { var inside = []; while (this.is("[")) inside.push(this.skip()); return { type: { k: "arr", n: t.n, e: "^", of: t, size: inside[0] }, name: name }; }
    return { type: t, name: name };
  };
  U.params = function () {
    this.need("(");
    var out = [];
    if (this.eat(")")) return out;
    if (this.is("void") && this.is(")", 1)) { this.i += 2; return out; }
    do {
      if (this.eat("...")) { out.rest = true; break; }
      var p = this.typeAndName({}, true);
      if (!p) this.bad("a parameter it can't read");
      out.push(p);
    } while (this.eat(","));
    this.need(")");
    return out;
  };
  // scopes
  U.push = function () { this.scopes.push({}); };
  U.pop = function () { this.scopes.pop(); };
  U.let = function (name, type, code) { this.scopes[this.scopes.length - 1]["$" + name] = { type: type, code: code || "$" + name }; return code || "$" + name; };
  U.find = function (name) {
    for (var i = this.scopes.length - 1; i >= 0; i--) if (this.scopes[i]["$" + name]) return this.scopes[i]["$" + name];
    if (this.cls && this.inst) { var iv = this.x.ivar(this.cls, name); if (iv) return { type: iv, code: "self.iv." + name, iv: 1 }; }
    if (this.vars["$" + name]) return this.vars["$" + name];
    return this.x.globals["$" + name] || null;
  };
  var TOP = { k: "?", n: "?", e: "@" };
  var tInt = { k: "int", n: "NSInteger", e: "q" }, tFlt = { k: "float", n: "double", e: "d" }, tBool = { k: "bool", n: "BOOL", e: "B" }, tObj = { k: "obj", n: "id", e: "@" }, tStr = { k: "obj", n: "NSString", e: "@" };
  function scalar(t) { return t.k === "int" || t.k === "float" || t.k === "bool" || t.k === "enum"; }
  function num(e) { return e.lit || e.t.k === "int" && !e.maybe || e.t.k === "float" && !e.maybe ? e.c : "R.N(" + e.c + ")"; }
  function truth(e) {
    if (e.t.k === "bool" && !e.maybe) return e.c;
    if (scalar(e.t)) return "(!!" + (e.maybe ? "R.N(" + e.c + ")" : "(" + e.c + ")") + ")";
    if (e.t.k === "?" || e.t.k === "cxx") return "R.T(" + e.c + ")";
    return "((" + e.c + ")!=null)";
  }
  /** A value on its way into something with a declared type. */
  function into(t, e) {
    if (!t) return e.c;
    if (t.k === "int") return e.lit && e.t.k === "int" ? e.c : "R.I(" + e.c + ")";
    if (t.k === "enum") return e.lit || e.t.k === "enum" ? e.c : "R.X(" + e.c + ")";
    if (t.k === "float") return e.lit || e.t.k === "float" && !e.maybe ? e.c : "R.N(" + e.c + ")";
    if (t.k === "bool") return truth(e);
    if (t.k === "struct") return "R.cp(" + e.c + ',"' + t.n + '")';
    if (t.k === "obj" && t.n === "NSURL" && e.t.n !== "NSURL") return "R.U(" + e.c + ")";
    if (t.k === "blk" && t.args && e.t.k !== "blk") return e.c;
    return e.c;
  }
  function zero(t) { return !t ? "null" : t.k === "int" || t.k === "float" || t.k === "enum" ? "0" : t.k === "bool" ? "false" : t.k === "struct" ? 'R.cp(null,"' + t.n + '")' : "null"; }

  // expressions: { c: code, t: type, lit, maybe (may be nil: from a message), set(valueExpr) → code }
  U.expr = function () { var e = this.assign(); while (this.is(",")) { this.i++; var f = this.assign(); e = { c: "(" + e.c + "," + f.c + ")", t: f.t }; } return e; };
  U.store = function (l, v) { if (!l.set) this.bad("a place it can't write to"); return { c: l.set(v), t: l.t }; };
  U.assign = function () {
    var l = this.cond(), a = this.at();
    if (a.t !== "p") return l;
    if (a.v === "=") { this.i++; var r = this.assign(); return this.store(l, into(l.t.k === "?" ? null : l.t, r)); }
    if (/^(\+|-|\*|\/|%|&|\||\^|<<|>>)=$/.test(a.v)) {
      this.i++;
      var r2 = this.assign();
      return this.store(l, into(l.t.k === "?" ? null : l.t, this.math(a.v.slice(0, -1), l, r2)));
    }
    return l;
  };
  U.cond = function () {
    var c = this.binary(0);
    if (!this.eat("?")) return c;
    if (this.eat(":")) { var o = this.cond(); var v = "_" + (++this.tmp); this.temps && this.temps.push(v); return { c: "(" + truth({ c: "(" + v + "=" + c.c + ")", t: c.t, maybe: c.maybe }) + "?" + v + ":" + o.c + ")", t: c.t.k === "?" ? o.t.k === "?" ? c.t : o.t : c.t, maybe: 1 }; }
    var a = this.is("(") || 1 ? this.expr() : null; this.need(":");
    var b = this.cond();
    var t = a.t.k === b.t.k ? (a.t.n === b.t.n ? a.t : a.t.k === "obj" ? tObj : a.t) : a.t.k === "float" || b.t.k === "float" ? tFlt : a.c === "null" ? b.t : a.t;
    return { c: "(" + truth(c) + "?" + a.c + ":" + b.c + ")", t: t, maybe: a.maybe || b.maybe || a.t.k !== b.t.k };
  };
  var PREC = { "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "<": 7, ">": 7, "<=": 7, ">=": 7, "<<": 8, ">>": 8, "+": 9, "-": 9, "*": 10, "/": 10, "%": 10 };
  U.binary = function (min) {
    var l = this.unary();
    for (;;) {
      var a = this.at(), p = a.t === "p" ? PREC[a.v] : 0;
      if (!p || p <= min) return l;
      this.i++;
      var r = this.binary(p);
      l = this.math(a.v, l, r);
    }
  };
  U.math = function (op, l, r) {
    if (op === "||" || op === "&&") return { c: "(" + truth(l) + op + truth(r) + ")", t: tBool };
    if (op === "==" || op === "!=") {
      if (l.c === "null" || r.c === "null") { var o = l.c === "null" ? r : l; if (!scalar(o.t)) return { c: "((" + o.c + ")" + op + "null)", t: tBool }; }
      if (scalar(l.t) || scalar(r.t)) return { c: "(" + num(l) + op + "=" + num(r) + ")", t: tBool };
      return { c: "(" + (op === "!=" ? "!" : "") + "R.same(" + l.c + "," + r.c + "))", t: tBool };
    }
    if (/^[<>]=?$/.test(op)) return { c: "(" + num(l) + op + num(r) + ")", t: tBool };
    var fl = l.t.k === "float" || r.t.k === "float", un = l.t.k === "?" || r.t.k === "?";
    if (l.t.k === "cstr" || l.t.k === "ptr" || l.t.k === "arr") this.bad("arithmetic on a pointer");
    if (op === "/" && !fl && !un) return { c: "Math.trunc(" + num(l) + "/" + num(r) + ")", t: tInt };
    if (op === "&" || op === "|" || op === "^" || op === "<<" || op === ">>") return { c: "R.bit(" + num(l) + ',"' + op + '",' + num(r) + ")", t: l.t.k === "enum" ? l.t : tInt };
    return { c: "(" + num(l) + op + num(r) + ")", t: fl || un ? tFlt : tInt };
  };
  U.castHere = function () { // "(Type)" before a value: the type, or null
    var st = this.i;
    if (!this.is("(")) return null;
    this.i++;
    if (this.at().t !== "id") { this.i = st; return null; }
    var bridge = null;
    if (/^__bridge/.test(this.at().v)) bridge = this.id();
    var first = this.at().v, p = this.typeAndName({}, true);
    if (!p || p.name || !this.eat(")")) { this.i = st; return null; }
    if (bridge) return p.type;
    var a = this.at(), t = p.type, sure = t.stars || t.k === "blk" || (t.k !== "enum") || Object.prototype.hasOwnProperty.call(this.x.types, first) || /^[A-Z][a-zA-Z]*[a-z]/.test(first) && !this.x.consts[first];
    if (this.find(first)) { this.i = st; return null; }
    var starts = a.t === "id" || a.t === "num" || a.t === "str" || a.t === "ostr" || a.t === "at" || (a.t === "p" && /^[(\[@^~!]$/.test(a.v)) || (sure && a.t === "p" && /^(-|\+|&|\*|--|\+\+)$/.test(a.v)) || (sure && a.t === "p" && a.v === "{");
    if (!starts || (a.t === "p" && a.v === "[" && !sure)) { this.i = st; return null; }
    return t;
  };
  U.unary = function () {
    var a = this.at();
    if (a.t === "p") {
      if (a.v === "!") { this.i++; return { c: "(!" + truth(this.unary()) + ")", t: tBool }; }
      if (a.v === "-" || a.v === "+") { this.i++; var e = this.unary(); return { c: "(" + a.v + num(e) + ")", t: e.t.k === "?" ? tFlt : e.t, lit: e.lit }; }
      if (a.v === "~") { this.i++; return { c: "R.not(" + num(this.unary()) + ")", t: tInt }; }
      if (a.v === "++" || a.v === "--") { this.i++; var l = this.unary(); return this.store(l, "(" + num(l) + (a.v === "++" ? "+1" : "-1") + ")"); }
      if (a.v === "&") {
        this.i++;
        var x = this.unary();
        if (!x.set) this.bad("the address of a value");
        if (x.aw) this.bad("the address of a property");
        return { c: "{get v(){return " + x.c + "},set v(n){" + x.set("n") + "}}", t: { k: "ptr", n: x.t.n, of: x.t, e: "^" }, ref: 1 };
      }
      if (a.v === "*") {
        this.i++;
        var p = this.unary();
        if (p.t.k !== "ptr" && p.t.k !== "?" && p.t.k !== "obj") this.bad("reading memory by its address");
        return { c: "(" + p.c + ").v", t: p.t.of || TOP, set: function (v) { return "((" + p.c + ").v=" + v + ")"; } };
      }
      if (a.v === "(") {
        var t = this.castHere();
        if (t) {
          if (this.is("{")) { var vals = this.list(); return this.structOf(t, vals); }
          var v = this.unary();
          if (t.k === "int") return { c: v.lit ? "Math.trunc(" + v.c + ")" : "R.I(" + v.c + ")", t: t };
          if (t.k === "enum") return { c: v.c, t: v.t.k === "obj" ? t : t, maybe: v.maybe };
          if (t.k === "float") return { c: num(v), t: t };
          if (t.k === "bool") return { c: truth(v), t: t };
          if (t.k === "void") return v;
          return { c: v.c, t: v.t.k === "blk" ? v.t : t, maybe: v.maybe, set: v.set, aw: v.aw };
        }
      }
    }
    if (a.t === "id" && a.v === "sizeof") { this.i++; if (this.is("(")) this.skip(); else this.unary(); return { c: "0", t: tInt, lit: 1 }; }
    return this.postfix(this.primary());
  };
  U.args = function (close) { var out = []; if (this.eat(close)) return out; do { if (this.is(close)) break; out.push(this.assign()); } while (this.eat(",")); this.need(close); return out; };
  U.list = function () { // { a, .b = c }
    this.need("{");
    var out = [];
    while (!this.eat("}")) {
      var name = null;
      if (this.is(".")) { this.i++; name = this.id(); this.need("="); }
      var e = this.is("{") ? { c: "[" + this.list().map(function (x) { return x.c; }).join(",") + "]", t: TOP } : this.assign();
      out.push({ n: name, c: e.c, t: e.t });
      if (!this.eat(",")) { this.need("}"); break; }
    }
    return out;
  };
  U.structOf = function (t, vals) {
    if (t.k === "arr") return { c: "[" + vals.map(function (v) { return v.c; }).join(",") + "]", t: t };
    if (t.k !== "struct") this.bad("a list of values for " + t.n);
    return { c: 'R.st("' + t.n + '",{' + vals.map(function (v, i) { return JSON.stringify(v.n || String(i)) + ":" + v.c; }).join(",") + "})", t: t };
  };
  U.block = function () { // after ^
    var st = this.i, ret = null, ps = [];
    if (!this.is("(") && !this.is("{")) { ret = this.type({}); if (!ret) { this.i = st; this.bad("a block it can't read"); } }
    if (this.is("(")) ps = this.params();
    return this.fnBody(ps, ret, true);
  };
  U.fnBody = function (ps, ret, asBlock) {
    var self = this, oldRet = this.ret, oldTemps = this.temps;
    this.push(); this.ret = ret; this.temps = [];
    var names = ps.map(function (p, i) { return p.name ? self.let(p.name, p.type) : "$_" + i; });
    var body = this.body(), temps = this.temps.length ? "let " + this.temps.join(",") + ";" : "";
    this.pop(); this.ret = oldRet; this.temps = oldTemps;
    var pre = ps.map(function (p, i) { return p.type.k === "obj" && p.type.n === "NSURL" ? names[i] + "=R.U(" + names[i] + ");" : p.type.k === "struct" ? names[i] + "=R.cp(" + names[i] + ',"' + p.type.n + '");' : ""; }).join("");
    var js = "async(" + names.join(",") + ")=>{" + temps + pre + body + "}";
    if (!asBlock) return js;
    var shape = (ret && ret.e !== "v" ? ret.e : "") ? "" : "";
    return { c: "R.blk(" + js + ',"' + shape + ps.map(function (p) { return letter(p.type); }).join("") + '")', t: { k: "blk", n: "block", e: "@?", ret: ret ? ret.e : "v", args: ps.map(function (p) { return p.type; }) } };
  };
  function letter(t) { return t.k === "blk" || t.k === "obj" || t.k === "?" ? "@" : t.k === "ptr" || t.k === "arr" || t.k === "cstr" || t.k === "fn" ? "^" : t.k === "class" ? "@" : t.e; }
  U.sel = function () { // the text of a selector, up to a closing bracket
    var s = "";
    while (!this.is(")")) { var a = this.at(); if (a.t === "end") this.bad("a selector that doesn't end"); s += a.v; this.i++; }
    return s;
  };
  U.primary = function () {
    var a = this.at(), self = this;
    if (a.t === "num") { this.i++; return { c: a.v, t: a.f === "float" ? tFlt : tInt, lit: 1 }; }
    if (a.t === "str" || a.t === "ostr") {
      var s = "";
      while (this.at().t === "str" || this.at().t === "ostr") { s += this.at().v; this.i++; }
      return { c: JSON.stringify(s), t: a.t === "ostr" ? tStr : { k: "cstr", n: "char", e: "*" } };
    }
    if (a.t === "at") {
      this.i++;
      if (a.v === "selector") { this.need("("); var sl = this.sel(); this.need(")"); return { c: JSON.stringify(sl), t: { k: "sel", n: "SEL", e: ":" } }; }
      if (a.v === "protocol") { this.need("("); var pn = this.sel(); this.need(")"); return { c: 'R.proto("' + pn + '")', t: tObj }; }
      if (a.v === "encode") { this.skip(); return { c: '"@"', t: { k: "cstr", n: "char", e: "*" } }; }
      if (a.v === "available") { var v = this.skip().map(function (x) { return x.v; }).join(""), m = /iOS([\d.]+)/.exec(v); return { c: "R.ios(" + (m ? parseFloat(m[1]) : 0) + ")", t: tBool }; }
      this.bad("@" + a.v);
    }
    if (a.t === "p") {
      if (a.v === "(") {
        if (this.is("{", 1)) { // ({ statements; value; })
          this.i++;
          this.push(); this.need("{");
          var parts = [], lastE = null;
          while (!this.eat("}")) {
            var keep = this.i, e0 = null;
            try { if (!this.declAhead() && this.at().t !== "at" && !/^(if|for|while|switch|do|return)$/.test(this.at().v)) { e0 = this.expr(); this.need(";"); } } catch (e) { e0 = null; }
            if (e0) { lastE = e0; parts.push("_r=" + e0.c + ";"); } else { this.i = keep; parts.push(this.statement()); }
          }
          this.pop(); this.need(")");
          return { c: "(await(async()=>{let _r;" + parts.join("") + "return _r})())", t: lastE ? lastE.t : TOP };
        }
        this.i++; var e = this.expr(); this.need(")"); return { c: "(" + e.c + ")", t: e.t, maybe: e.maybe, set: e.set, lit: e.lit, aw: e.aw, ref: e.ref };
      }
      if (a.v === "^") { this.i++; return this.block(); }
      if (a.v === "[") return this.message();
      if (a.v === "@") {
        this.i++;
        if (this.is("[")) { this.i++; return { c: "[" + this.args("]").map(function (x) { return "R.box(" + x.c + ")"; }).join(",") + "]", t: { k: "obj", n: "NSArray", e: "@" } }; }
        if (this.is("{")) {
          this.i++;
          var ps = [];
          while (!this.eat("}")) { var k = this.cond(); this.need(":"); var v2 = this.assign(); ps.push("[" + k.c + "," + v2.c + "]"); if (!this.eat(",")) { this.need("}"); break; } }
          return { c: "R.dict([" + ps.join(",") + "])", t: { k: "obj", n: "NSDictionary", e: "@" } };
        }
        if (this.is("(")) { this.i++; var b = this.expr(); this.need(")"); return { c: b.t.k === "bool" ? truth(b) : b.t.k === "cstr" ? b.c : b.c, t: { k: "obj", n: b.t.k === "cstr" ? "NSString" : "NSNumber", e: "@" } }; }
        if (this.at().t === "num") { var nn = this.at(); this.i++; return { c: nn.v, t: { k: "obj", n: "NSNumber", e: "@" } }; }
        if (this.is("-") && this.at(1).t === "num") { this.i++; var n2 = this.at(); this.i++; return { c: "(-" + n2.v + ")", t: { k: "obj", n: "NSNumber", e: "@" } }; }
        if (this.at().t === "id") { var w = this.id(); if (w === "YES" || w === "true") return { c: "true", t: { k: "obj", n: "NSNumber", e: "@" } }; if (w === "NO" || w === "false") return { c: "false", t: { k: "obj", n: "NSNumber", e: "@" } }; }
        this.bad("@ and then " + this.at().v);
      }
      if (a.v === "{") { var li = this.list(); return { c: "[" + li.map(function (x) { return x.c; }).join(",") + "]", t: { k: "arr", n: "?", e: "^" }, li: li }; }
    }
    if (a.t !== "id") this.bad("found " + (a.v || "the end") + " where a value should be");
    this.i++;
    return this.name(a);
  };
  U.name = function (a) {
    var n = a.v, f = this.find(n);
    if (f) return { c: f.code, t: f.type, set: f.ro ? null : function (v) { return "(" + f.code + "=" + v + ")"; } };
    if (n === "self") return { c: "self", t: tObj, self: 1, set: function (v) { return "(self=" + v + ")"; } };
    if (n === "YES" || n === "true" || n === "TRUE") return { c: "true", t: tBool };
    if (n === "NO" || n === "false" || n === "FALSE") return { c: "false", t: tBool };
    if (n === "nil" || n === "NULL" || n === "Nil" || n === "nullptr") return { c: "null", t: TOP };
    if (n === "_cmd") return { c: "_cmd", t: { k: "sel", n: "SEL", e: ":" } };
    if (n === "__FUNCTION__" || n === "__func__" || n === "__PRETTY_FUNCTION__" || n === "__FILE__") return { c: '""', t: { k: "cstr", n: "char", e: "*" } };
    if (n === "__LINE__") return { c: "0", t: tInt, lit: 1 };
    if (/^(static|reinterpret|const|dynamic)_cast$/.test(n) && this.eat("<")) { var ct = this.type({}); this.need(">"); this.need("("); var ce = this.expr(); this.need(")"); return { c: ct && ct.k === "bool" ? truth(ce) : ct && ct.k === "int" ? "R.I(" + ce.c + ")" : ce.c, t: ct || TOP, maybe: ce.maybe }; }
    if (n === "__builtin_available") { var v = this.skip().map(function (x) { return x.v; }).join(""), m = /iOS([\d.]+)/.exec(v); return { c: "R.ios(" + (m ? parseFloat(m[1]) : 0) + ")", t: tBool }; }
    if (this.is("(")) {
      this.i++;
      if (n === "va_start" || n === "va_end" || n === "va_arg" || n === "va_copy") this.bad("a function with any number of values");
      if (/^NS_VALID_UNTIL_END_OF_SCOPE|^NSParameterAssert$|^NSAssert$|^NSCAssert$|^assert$|^RCTAssert/.test(n)) { this.i--; this.skip(); return { c: "0", t: { k: "void", n: "void", e: "v" } }; }
      if (/^(malloc|calloc|realloc|memcpy|memset|memmove|memcmp|objc_msgSend|method_\w+|class_\w+|object_\w+|imp_\w+|vDSP_\w+|CC_\w+|CCCrypt|CCHmac|open|close|read|write|socket|getifaddrs|sysctl\w*|ioctl|fopen|fread|fclose|fwrite|sqlite3_\w+)$/.test(n)) this.x.low[n] = (this.x.low[n] || 0) + 1, this.bad("the C function " + n);
      var args = this.args(")");
      var own = (this.own["$" + n] || this.x.funcs["$" + n]);
      if (own) return { c: "(await " + own.code + "(" + args.map(function (x, i) { return own.params[i] ? into(own.params[i].type, x) : x.c; }).join(",") + "))", t: own.ret, maybe: 1 };
      this.x.cfuncs[n] = (this.x.cfuncs[n] || 0) + 1;
      return { c: '(await R.F("' + n + '",[' + args.map(function (x) { return x.c; }).join(",") + "]))", t: cret(n), maybe: 1 };
    }
    if (Object.prototype.hasOwnProperty.call(this.x.consts, n)) return { c: "R.E." + n, t: { k: "enum", n: "?", e: "q" }, lit: 0 };
    if (Object.prototype.hasOwnProperty.call(this.x.classes, n) || this.x.fwd[n] || this.is(".") && /^[A-Z]/.test(n) && !/Center$|^k/.test(n)) return { c: 'R.cl("' + n + '")', t: { k: "class", n: n, e: "#" } };
    this.x.names[n] = (this.x.names[n] || 0) + 1;
    return { c: '(await R.K("' + n + '"))', t: TOP };
  };
  function cret(n) {
    var m = /^(CGRect|CGPoint|CGSize|CGAffineTransform|CMTimeRange|CMTime|NSRange|UIEdgeInsets|CLLocationCoordinate2D)(Make\w*|FromString|Inset|Offset|Union|Intersection|Integral|Standardize|Scale|Translate|Rotate|Concat|Invert|Add|Subtract|Multiply\w*|ApplyAffineTransform|WithSeconds)$/.exec(n);
    if (m) return { k: "struct", n: m[1], e: "{" };
    if (n === "NSMakeRange") return { k: "struct", n: "NSRange", e: "{" };
    if (/^(MIN|MAX|ABS|fabs|fabsf|fmin|fmax|fminf|fmaxf|pow|powf|sqrt|sqrtf|sin|cos|tan|atan2|log|log2|log10|exp|CGRectGet\w+|CMTimeGetSeconds|CACurrentMediaTime|CFAbsoluteTimeGetCurrent|RCTScreenScale)$/.test(n)) return tFlt;
    if (/^(floor|ceil|round|roundf|floorf|ceilf|lround|lroundf|rint|trunc|fmod|fmodf)$/.test(n)) return tFlt;
    if (/^(arc4random|arc4random_uniform|strlen|abs|CMTimeCompare|CGImageGetWidth|CGImageGetHeight|dispatch_time|dispatch_semaphore_wait|dispatch_group_wait)$/.test(n)) return tInt;
    if (/(IsNull|IsEmpty|EqualTo\w+|Contains\w+|Intersects\w+|IsValid|IsNumeric|^RCTIsMainQueue|^isnan|^isinf|^NSEqual\w+)$/.test(n)) return tBool;
    if (/^NSStringFrom|^NS\w*Directory$|^RCT(NSStringFrom|Format|MD5)/.test(n)) return tStr;
    if (/^dispatch_get|^dispatch_queue_create|^NSClassFromString|^NSSelectorFromString/.test(n)) return tObj;
    return TOP;
  }
  U.postfix = function (e) {
    for (;;) {
      var a = this.at();
      if (a.t !== "p") return e;
      if (a.v === ".") {
        this.i++; var f = this.id();
        e = this.member(e, f);
      } else if (a.v === "->") {
        this.i++; var g = this.id();
        e = (function (o, n, x) {
          var t = (x.cls && x.x.ivar(x.cls, n)) || TOP, c = "R.iv(" + o.c + ")." + n;
          return { c: c, t: t, set: function (v) { return "(" + c + "=" + v + ")"; } };
        })(e, g, this);
      } else if (a.v === "[") {
        this.i++; var ix = this.expr(); this.need("]");
        e = (function (o, i) {
          if (o.t.k === "arr") return { c: "R.arr(" + o.c + ")[" + i.c + "]", t: o.t.of || TOP, set: function (v) { return "(" + o.c + "[" + i.c + "]=" + v + ")"; } };
          if (o.t.k === "cstr" || o.t.k === "ptr") throw new Stop("reading memory by its place", a.l);
          return { c: "(await R.at(" + o.c + "," + i.c + "))", t: TOP, maybe: 1, aw: 1, set: function (v) { return "(await R.atSet(" + o.c + "," + i.c + "," + v + "))"; } };
        })(e, ix);
      } else if (a.v === "(") {
        this.i++; var args = this.args(")"), ps = e.t.args || [];
        e = { c: "(await R.run(" + e.c + ",[" + args.map(function (x, i) { return ps[i] ? into(ps[i], x) : x.c; }).join(",") + "]))", t: e.t.ret === "B" ? tBool : TOP, maybe: 1 };
      } else if (a.v === "++" || a.v === "--") {
        this.i++;
        var s = this.store(e, "(" + num(e) + (a.v === "++" ? "+1" : "-1") + ")");
        e = { c: "(" + s.c + (a.v === "++" ? "-1" : "+1") + ")", t: e.t };
      } else return e;
    }
  };
  var PT = { count: tInt, length: tInt, boolValue: tBool, intValue: tInt, integerValue: tInt, floatValue: tFlt, doubleValue: tFlt, unsignedIntegerValue: tInt, longLongValue: tInt, frame: { k: "struct", n: "CGRect", e: "{" }, bounds: { k: "struct", n: "CGRect", e: "{" }, center: { k: "struct", n: "CGPoint", e: "{" }, hash: tInt, code: tInt, coordinate: { k: "struct", n: "CLLocationCoordinate2D", e: "{" }, absoluteString: tStr, path: tStr, localizedDescription: tStr };
  U.member = function (o, f) {
    // What codegen's C++ gives a method: options.quality(), options.quality().has_value()
    if (o.t.k === "cxx" && this.is("(") && this.is(")", 1)) { this.i += 2; return f === "has_value" ? { c: "(" + o.c + "!=null)", t: tBool } : f === "value" ? o : { c: "(await R.at(" + o.c + ',"' + f + '"))', t: { k: "cxx", n: "JS::", e: "@" }, maybe: 1 }; }
    if (o.t.k === "struct") { var c = o.c + "." + f; return { c: c, t: o.t.n === "CGRect" ? { k: "struct", n: f === "origin" ? "CGPoint" : "CGSize", e: "{" } : /^(center|span|start|duration)$/.test(f) ? { k: "struct", n: "?", e: "{" } : /^(CGPoint|CGSize|CGVector|UIEdgeInsets|CGAffineTransform|CLLocationCoordinate2D|UIOffset|NSDirectionalEdgeInsets)$/.test(o.t.n) ? tFlt : tInt, set: function (v) { return "(" + c + "=" + v + ")"; } }; }
    var own = o.self && this.cls ? this.x.prop(this.cls, f) : o.t.k === "obj" && this.x.classes[o.t.n] ? this.x.prop(o.t.n, f) : null;
    var t = own ? own.type : Object.prototype.hasOwnProperty.call(PT, f) ? PT[f] : o.t.k === "class" && /^(shared|default|main|current|standard)/.test(f) ? tObj : TOP;
    var recv = o.sup ? "self" : o.c;
    return { c: '(await R.get(' + recv + ',"' + f + '"' + (o.sup ? "," + JSON.stringify(this.cls) : "") + "))", t: t, maybe: 1, aw: 1, set: function (v) { return "(await R.set(" + recv + ',"' + f + '",' + v + "))"; } };
  };
  U.message = function () { // [who does:it with:that]
    var line = this.at().l;
    this.need("[");
    var a = this.at(), who, sup = false;
    if (a.t === "id" && a.v === "super" && !this.find("super")) { this.i++; sup = true; who = { c: "self", t: tObj }; }
    else if (a.t === "id" && a.v !== "self" && !this.find(a.v) && !this.own["$" + a.v] && !this.x.funcs["$" + a.v] && /^[A-Z_]/.test(a.v) && (this.at(1).t === "id" || this.is(".", 1)) && !Object.prototype.hasOwnProperty.call(this.x.consts, a.v)) { this.i++; who = { c: 'R.cl("' + a.v + '")', t: { k: "class", n: a.v, e: "#" } }; if (this.is(".")) who = this.postfix(who); if (!this.x.classes[a.v]) this.x.uses[a.v] = (this.x.uses[a.v] || 0) + 1; }
    else who = this.expr();
    var sel = "", args = [], rest = [];
    if (this.at().t === "id" && !this.is(":", 1)) sel = this.id();
    else {
      while (this.at().t === "id" || this.is(":") || this.is("::")) {
        if (this.at().t === "id") sel += this.id();
        if (this.is("::")) this.bad("a selector it can't read");
        this.need(":"); sel += ":";
        args.push(this.assign());
        while (this.eat(",")) rest.push(this.assign());
      }
    }
    this.need("]");
    if (!sel) throw new Stop("a message with no name", line);
    var own = who.t.k === "class" ? this.x.method(who.t.n, sel, true) : sup || who.self ? this.x.method(this.cls, sel, !this.inst) : who.t.k === "obj" && this.x.classes[who.t.n] ? this.x.method(who.t.n, sel, false) : null;
    var vals = args.map(function (e, i) { return own && own.params[i] ? into(own.params[i].type, e) : e.t.k === "bool" && !e.maybe ? e.c : e.c; });
    var errAt = -1;
    if (!own) args.forEach(function (e, i) { if (e.ref || e.t.k === "ptr") errAt = i; });
    var code = "(await R." + (sup ? 'sup("' + this.cls + '",self,' + (this.inst ? 0 : 1) + "," : "msg(" + who.c + ",") + JSON.stringify(sel) + ",[" + vals.concat(rest.map(function (e) { return e.c; })).join(",") + "]" + (errAt >= 0 ? "," + errAt : "") + "))";
    var PTs = PT, t = own ? own.ret : /^(alloc|new|init\w*:?.*|shared\w*|default\w*|copy|mutableCopy)$/.test(sel) ? { k: "obj", n: who.t.k === "class" ? who.t.n : who.t.k === "obj" ? who.t.n : "id", e: "@" } : /^(isEqual\w*:|is[A-Z]\w*|has[A-Z]\w*:?|respondsToSelector:|containsObject:|containsString:|conformsToProtocol:|writeTo\w+:.*|fileExists\w*:.*|can[A-Z]\w*:?)$/.test(sel) ? tBool : who.t.k === "class" && /^stringWith|^NSString/.test(sel) ? tStr : who.t.k === "class" && /^(URLWithString:|fileURLWithPath:)/.test(sel) ? { k: "obj", n: "NSURL", e: "@" } : who.t.k === "class" && /^numberWith/.test(sel) ? { k: "obj", n: "NSNumber", e: "@" } : Object.prototype.hasOwnProperty.call(PTs, sel) ? PTs[sel] : TOP;
    if (own && own.ret.n === "id" && who.t.k === "class" && /^(new|alloc|init|shared|default)/.test(sel)) t = { k: "obj", n: who.t.n, e: "@" };
    if (t.k === "class") t = tObj;
    return { c: code, t: t, maybe: 1 };
  };

  // statements
  U.declAhead = function () { // is a declaration next? gives how far the first name is
    var st = this.i, q = {}, a = this.at();
    if (a.t !== "id" || a.v === "self" || a.v === "super") return false;
    if (a.v === "typedef" || a.v === "static" || a.v === "extern" || a.v === "__block" || a.v === "__weak" || a.v === "__strong" || a.v === "const" || a.v === "__unused") return true;
    if (this.find(a.v) && this.at(1).t !== "id") return false;
    var p = this.typeAndName(q), ok = false;
    if (p && p.name) { var b = this.at(); ok = b.t === "p" && /^(=|;|,|:|\))$/.test(b.v) || b.t === "id" && b.v === "in" || p.type.k === "arr" || b.t === "p" && b.v === "(" && this.i - st > 1 && false; }
    this.i = st;
    return ok;
  };
  U.decl = function () {
    var q = {}, st = this.i, self = this, out = "";
    this.quals(q);
    if (this.is("struct") || this.is("enum") || this.is("union")) { if (this.is("{", 1) || this.is("{", 2)) { this.i = st; this.topType(); return ""; } }
    var first = true, base = this.i;
    for (;;) {
      if (!first) { var keep = this.i; this.i = base; this.type({}); var after = this.i; this.i = keep; var bt = this.k[after - 1]; void bt; }
      var p;
      if (first) p = this.typeAndName(q);
      else { var stars = 0; while (this.eat("*")) stars++; this.quals(); var nm = this.id(); var bn = this.baseName; p = { name: nm, type: this.typed(bn, stars) }; if (this.is("[")) { p.type = { k: "arr", n: bn, of: p.type, e: "^", size: this.skip() }; } }
      if (!p || !p.name) { this.i = st; this.bad("a declaration it can't read"); }
      if (first) { this.baseName = p.type.k === "arr" ? p.type.n : p.type.n === "block" || p.type.n === "function" ? "id" : p.type.n; if (p.type.k === "ptr") this.baseName = p.type.n; }
      first = false;
      var init = null, t = p.type;
      if (t.k === "arr" && t.of && t.of.e === "C" || t.k === "arr" && t.of && t.of.e === "c") { if (!this.is("=")) this.bad("a buffer of bytes"); }
      if (q.static && this.scopes.length) {
        var g = "$s" + (++this.x.serial) + "_" + p.name;
        this.scopes[this.scopes.length - 1]["$" + p.name] = { type: t, code: g };
        if (this.eat("=")) init = this.initial(t);
        this.x.head.push("let " + g + "=" + zero(t) + ";");
        if (init && !/await|\$/.test(init)) this.x.head[this.x.head.length - 1] = "let " + g + "=" + init + ";";
        else if (init) { var w = g + "_w"; this.x.head.push("let " + w + "=0;"); out += "if(!" + w + "){" + w + "=1;" + g + "=" + init + ";}"; }
      } else {
        var nameCode = "$" + p.name;
        // the name is known inside its own first value (a block that calls itself)
        if (this.is("=") && this.is("^", 1)) this.let(p.name, t);
        if (this.eat("=")) init = this.initial(t);
        this.let(p.name, t);
        out += "let " + nameCode + "=" + (init === null ? t.k === "arr" ? "[]" : zero(t) : init) + ";";
      }
      if (this.eat(",")) continue;
      break;
    }
    void self;
    return out;
  };
  U.initial = function (t) {
    if (this.is("{")) { var li = this.list(); if (t.k === "struct") return this.structOf(t, li).c; return "[" + li.map(function (x) { return x.c; }).join(",") + "]"; }
    var e = this.assign();
    if (t.k === "obj" && t.n === "id" && this.baseName === "__auto") t = null;
    return into(t, e);
  };
  U.body = function () { this.need("{"); this.push(); var out = ""; while (!this.eat("}")) { if (this.at().t === "end") this.bad("a body that doesn't end"); out += this.statement(); } this.pop(); return out; };
  U.inner = function () { return this.is("{") ? "{" + this.body() + "}" : "{" + this.statement() + "}"; };
  U.statement = function () {
    var a = this.at(), self = this;
    if (a.t === "p") {
      if (a.v === "{") return "{" + this.body() + "}";
      if (a.v === ";") { this.i++; return ""; }
    }
    if (a.t === "at") {
      if (a.v === "autoreleasepool") { this.i++; return "{" + this.body() + "}"; }
      if (a.v === "synchronized") { this.i++; this.skip(); return "{" + this.body() + "}"; }
      if (a.v === "try") {
        this.i++;
        var o = "try{" + this.body() + "}", caught = "";
        while (this.isAt("catch")) {
          this.i++; this.need("(");
          this.push();
          var nm = null;
          if (!this.eat("...")) { var p = this.typeAndName({}, true); nm = p && p.name; }
          this.need(")");
          if (nm) this.let(nm, tObj);
          var b = this.body(); this.pop();
          if (!caught) caught = "catch(_e){" + (nm ? "let $" + nm + "=R.exc(_e);" : "") + b + "}";
        }
        if (this.isAt("finally")) { this.i++; caught += "finally{" + this.body() + "}"; }
        return o + (caught || "catch(_e){}");
      }
      if (a.v === "throw") { this.i++; if (this.eat(";")) return "throw _e;"; var te = this.expr(); this.need(";"); return "throw R.thrown(" + te.c + ");"; }
    }
    if (a.t === "id") {
      var v = a.v;
      if (v === "return") {
        this.i++;
        if (this.eat(";")) return "return;";
        var r = this.expr(); this.need(";");
        return "return " + (this.ret && this.ret.k !== "void" ? into(this.ret, r) : r.c) + ";";
      }
      if (v === "if") {
        this.i++; this.need("("); var c = this.expr(); this.need(")");
        var s = "if(" + truth(c) + ")" + this.inner();
        if (this.is("else")) { this.i++; s += "else " + (this.is("if") ? this.statement() : this.inner()); }
        return s;
      }
      if (v === "while") { this.i++; this.need("("); var w = this.expr(); this.need(")"); return "while(" + truth(w) + ")" + this.inner(); }
      if (v === "do") { this.i++; var db = this.inner(); if (!this.eat("while")) this.bad("do with no while"); this.need("("); var dw = this.expr(); this.need(")"); this.need(";"); return "do" + db + "while(" + truth(dw) + ");"; }
      if (v === "for") {
        this.i++; this.need("("); this.push();
        var out;
        var st = this.i, p2 = this.at().t === "id" && !this.is(";") ? this.typeAndName({}) : null;
        if (p2 && p2.name && this.is("in")) {
          this.i++; var coll = this.expr(); this.need(")");
          this.let(p2.name, p2.type);
          out = "for(let $" + p2.name + " of await R.each(" + coll.c + "))" + this.inner();
          this.pop(); return out;
        }
        this.i = st;
        if (this.at().t === "id" && this.is("in", 1)) { var lv = this.primary(); this.i++; var c2 = this.expr(); this.need(")"); out = "for(const _x of await R.each(" + c2.c + ")){" + this.store(lv, "_x").c + ";" + this.inner() + "}"; this.pop(); return out; }
        var init = "", cond = "", step = "";
        if (!this.is(";")) init = this.declAhead() ? this.decl() : this.expr().c + ";"; else init = "";
        this.need(";");
        if (!this.is(";")) cond = truth(this.expr());
        this.need(";");
        if (!this.is(")")) step = this.expr().c;
        this.need(")");
        out = "{" + init + "for(;" + cond + ";" + step + ")" + this.inner() + "}";
        this.pop(); return out;
      }
      if (v === "switch") {
        this.i++; this.need("("); var sv = this.expr(); this.need(")"); this.need("{"); this.push();
        var so = "switch(" + (scalar(sv.t) ? num(sv) : "R.N(" + sv.c + ")") + "){";
        while (!this.eat("}")) {
          if (this.is("case")) { this.i++; var ce = this.cond(); this.need(":"); so += "case " + ce.c + ":"; }
          else if (this.is("default") && this.is(":", 1)) { this.i += 2; so += "default:"; }
          else so += this.statement();
        }
        this.pop();
        return so + "}";
      }
      if ((v === "break" || v === "continue") && this.is(";", 1)) { this.i += 2; return v + ";"; }
      if (v === "goto") this.bad("goto");
      if (/^NS_ASSUME|^NSLOG_IGNORE/.test(v)) { this.i++; return ""; }
      if (v === "typedef") { this.topType(); return ""; }
      if (this.declAhead()) { var d = this.decl(); this.need(";"); return d; }
    }
    void self;
    var e = this.expr();
    if (!this.is(";") && !this.is("}")) this.need(";");
    this.eat(";");
    return e.c + ";";
  };

  // ---- the top of a file ----
  U.enumBody = function () {
    this.need("{");
    var prev = "-1", x = this.x;
    while (!this.eat("}")) {
      if (this.at().t !== "id") this.bad("a list of constants it can't read");
      var n = this.id();
      this.quals();
      if (this.eat("=")) { var e = this.cond(); prev = e.c; } else prev = "(" + prev + "+1)";
      x.consts[n] = 1;
      x.head.push("R.E." + n + "=" + prev + ";");
      prev = "R.E." + n;
      this.quals();
      if (!this.eat(",")) { this.need("}"); break; }
    }
  };
  U.structBody = function (names) {
    this.need("{");
    var fields = [];
    while (!this.eat("}")) { var p = this.typeAndName({}); if (!p) this.bad("a struct it can't read"); fields.push([p.name, p.type]); while (this.eat(",")) { while (this.eat("*")); fields.push([this.id(), p.type]); } this.need(";"); }
    var x = this.x;
    return function (n) { x.structs[n] = 1; x.head.push('R.shape("' + n + '",{' + fields.map(function (f) { return f[0] + ":" + zero(f[1]); }).join(",") + "});"); void names; };
  };
  U.topType = function () { // typedef, enum, struct
    var td = this.eat("typedef"), x = this.x;
    if (this.is("NS_ENUM") || this.is("NS_OPTIONS") || this.is("CF_ENUM") || this.is("NS_CLOSED_ENUM") || this.is("NS_ERROR_ENUM")) {
      this.i++; var g = this.skip(), nm = g.filter(function (y) { return y.t === "id"; }).pop();
      if (nm) x.types[nm.v] = { k: "enum", n: nm.v, e: "q" };
      if (this.is("{")) this.enumBody(); this.quals(); this.eat(";"); return;
    }
    if (this.is("enum")) {
      this.i++; var en = this.at().t === "id" ? this.id() : null;
      if (this.eat(":")) this.type({});
      if (this.is("{")) this.enumBody();
      if (en) x.types[en] = { k: "enum", n: en, e: "q" };
      if (this.at().t === "id") x.types[this.id()] = { k: "enum", n: "?", e: "q" };
      this.eat(";"); return;
    }
    if (this.is("struct")) {
      this.i++; var sn = this.at().t === "id" ? this.id() : null;
      this.quals();
      if (this.is("{")) { var done = this.structBody(); if (sn) done(sn); this.quals(); if (this.at().t === "id") { var s2 = this.id(); done(s2); } this.eat(";"); return; }
      while (!this.eat(";")) this.i++;
      return;
    }
    var p = this.typeAndName({});
    if (p && p.name && td) {
      var t = p.type;
      if (t.k === "fn") t = { k: "fn", n: p.name, e: "^" };
      x.types[p.name] = t;
      this.quals(); this.eat(";"); return;
    }
    while (!this.eat(";")) { if (this.at().t === "end") return; if (this.is("{")) this.skip(); else this.i++; }
  };
  U.group = function () { this.need("("); while (this.at().t === "id" && /^(in|out|inout|bycopy|byref|oneway)$/.test(this.at().v)) this.i++; var st = this.i, p = this.typeAndName({}, true); if (!p || !this.eat(")")) { this.i = st - 1; var toks = this.skip(); void toks; return tObj; } return p.type; };
  U.signature = function () { // after - or +: (type)name:(type)arg name2:(type)arg2
    var ret = this.is("(") ? this.group() : tObj, sel = "", ps = [];
    if (this.at().t !== "id" && !this.is(":")) this.bad("a method with no name");
    while (this.at().t === "id" || this.is(":")) {
      if (this.at().t === "id") { if (sel && QUAL[this.at().v]) { this.quals(); continue; } sel += this.id(); }
      if (!this.eat(":")) break;
      sel += ":";
      var t = this.is("(") ? this.group() : tObj;
      this.quals();
      ps.push({ type: t, name: this.id() });
      this.quals();
      if (this.eat(",")) { this.need("..."); ps.rest = true; }
    }
    this.quals();
    return { sel: sel, ret: ret, params: ps };
  };
  U.property = function (c) {
    var attrs = {};
    if (this.is("(")) { var g = this.skip(); for (var i = 0; i < g.length; i++) if (g[i].t === "id") { attrs[g[i].v] = 1; if (g[i + 1] && g[i + 1].v === "=") { attrs[g[i].v] = g[i + 2].v; i += 2; } } }
    var p = this.typeAndName({});
    if (!p || !p.name) this.bad("a property it can't read");
    c.props[p.name] = { type: p.type, getter: attrs.getter, setter: attrs.setter, weak: !!attrs.weak, stat: !!attrs["class"] };
    while (this.eat(",")) { while (this.eat("*")); c.props[this.id()] = { type: p.type }; }
    this.quals(); this.eat(";");
  };
  U.ivars = function (c) {
    this.need("{");
    while (!this.eat("}")) {
      if (this.at().t === "at") { this.i++; continue; }
      if (this.eat(";")) continue;
      if (this.is("#")) { this.i++; continue; }
      var p = this.typeAndName({});
      if (!p || !p.name) this.bad("the class's own variables");
      c.ivars[p.name] = p.type;
      while (this.eat(",")) { while (this.eat("*")); c.ivars[this.id()] = p.type; }
      if (this.eat(":")) this.i++;
      this.need(";");
    }
  };
  U.klass = function (n) { var x = this.x; return Object.prototype.hasOwnProperty.call(x.classes, n) ? x.classes[n] : (x.classes[n] = { name: n, sup: null, prot: [], ivars: Object.create(null), props: Object.create(null), inst: Object.create(null), cls: Object.create(null), impl: false }); };
  U.interface = function () {
    this.i++; this.quals();
    var n = this.id(), c = this.klass(n);
    if (this.is("<")) this.angle(c, false);
    if (this.is("(")) { this.skip(); }
    else if (this.eat(":")) { c.sup = this.id(); }
    while (this.is("<")) this.angle(c, true);
    if (this.is("{")) this.ivars(c);
    while (!this.isAt("end")) {
      if (this.at().t === "end") this.bad("@interface that doesn't end");
      if (this.isAt("property")) { this.i++; this.property(c); continue; }
      if (this.is("-") || this.is("+")) { var stat = this.is("+"); this.i++; var s = this.signature(); (stat ? c.cls : c.inst)[s.sel] = c.inst[s.sel] && c.inst[s.sel].code && !stat ? c.inst[s.sel] : s; while (!this.eat(";") && this.at().t !== "end" && !this.isAt("end")) this.i++; continue; }
      if (this.is("{")) { this.skip(); continue; }
      if (this.is("(")) { this.skip(); continue; }
      this.i++;
    }
    this.i++;
  };
  U.angle = function (c, keep) {
    this.need("<");
    while (!this.eat(">")) { var a = this.at(); if (a.t === "end") this.bad("a list of protocols that doesn't end"); if (keep && a.t === "id" && !QUAL[a.v] && c.prot.indexOf(a.v) < 0) c.prot.push(a.v); this.i++; }
  };
  U.guard = function (what, run, skipTo) { // one thing it can't read doesn't stop the rest
    var st = this.i, line = this.at().l, depth = this.scopes.length, hl = this.x.head.length;
    try { return run(); } catch (e) {
      if (!(e instanceof Stop)) throw e;
      this.scopes.length = depth; this.x.head.length = Math.max(hl, 0); this.temps = null;
      this.x.problems.push({ file: this.file, line: e.line || line, what: e.message, where: what });
      this.i = st;
      skipTo.call(this);
      return { failed: e.message + " (" + this.file.split("/").pop() + ":" + (e.line || line) + ")" };
    }
  };
  U.method = function (c, s, stat) {
    var self = this;
    this.inst = !stat;
    var had = this.at();
    var r = this.guard((stat ? "+" : "-") + s.sel, function () { return { js: self.fnBody(s.params, s.ret, false) }; }, function () { while (!this.is("{") && this.at().t !== "end") this.i++; this.skip(); });
    void had;
    var m = (stat ? c.cls : c.inst)[s.sel] = s;
    m.own = true;
    var js = r.failed ? "async()=>{R.stop(" + JSON.stringify(r.failed) + ")}" : r.js;
    m.code = "(self,_cmd)=>" + js;
    var one = /^async\([^)]*\)=>\{return ([^;]*);\}$/.exec(js);
    m.ready = !!one && !stat && !/R\.(msg|F|sup|run|at|blk)\(|=/.test(one[1].replace(/==/g, ""));
    m.failed = !!r.failed;
  };
  U.exported = function (c, kind) { // RCT_EXPORT_METHOD(name:(type)a ...) { }
    this.need("(");
    var js = null;
    if (kind === "remap") { js = this.id(); this.need(","); }
    if (kind === "blockingRemap") { js = this.id(); this.need(","); this.group0(); this.need(","); }
    var st = this.i, s = this.signature();
    void st;
    this.need(")");
    s.ret = kind && /blocking/.test(kind) ? tObj : { k: "void", n: "void", e: "v" };
    this.quals();
    if (this.eat(";")) { c.exports.push({ js: js || s.sel.split(":")[0], sel: s.sel, args: s.params.map(short), sync: /blocking/.test(kind || "") }); return; }
    this.method(c, s, false);
    (c.exports || (c.exports = [])).push({ js: js || s.sel.split(":")[0], sel: s.sel, args: s.params.map(short), sync: /blocking/.test(kind || "") });
  };
  U.group0 = function () { while (!this.is(",") && this.at().t !== "end") this.i++; };
  function short(p) { return { n: p.type.n, k: p.type.k, e: p.type.e }; }
  U.implementation = function () {
    this.i++;
    var n = this.id(), c = this.klass(n), old = this.cls, self = this;
    if (this.is("(")) this.skip();
    if (this.eat(":")) c.sup = this.id();
    this.cls = n; c.impl = true; c.exports = c.exports || []; c.file = this.file;
    if (this.is("{")) this.guard("ivars", function () { self.ivars(c); }, function () { this.skip(); });
    while (!this.isAt("end")) {
      var a = this.at();
      if (a.t === "end") break;
      if (a.t === "at" && (a.v === "synthesize" || a.v === "dynamic")) {
        this.i++;
        while (!this.eat(";")) { var pn = this.id(), iv = pn; if (this.eat("=")) iv = this.id(); if (a.v === "synthesize") { c.syn = c.syn || {}; c.syn[pn] = iv; if (c.props[pn] && !c.ivars[iv]) c.ivars[iv] = c.props[pn].type; else if (!c.ivars[iv]) c.ivars[iv] = tObj; } this.eat(","); }
        continue;
      }
      if (this.is("-") || this.is("+")) {
        var stat = this.is("+"), at = this.i; this.i++;
        var s;
        try { s = this.signature(); this.eat(";"); if (!this.is("{")) this.bad("a method it can't read"); }
        catch (e) { if (!(e instanceof Stop)) throw e; this.x.problems.push({ file: this.file, line: e.line, what: e.message, where: "signature" }); this.i = at; while (!this.is("{") && !this.isAt("end") && this.at().t !== "end") this.i++; if (this.is("{")) this.skip(); continue; }
        this.method(c, s, stat); continue;
      }
      if (a.t === "id" && /^RCT_/.test(a.v)) {
        this.i++;
        if (a.v === "RCT_EXPORT_MODULE" || a.v === "RCT_EXPORT_MODULE_NO_LOAD") { var g = this.is("(") ? this.skip() : []; c.module = g[0] ? g[0].v : n.replace(/^RCT/, ""); this.eat(";"); continue; }
        if (a.v === "RCT_EXPORT_METHOD" || a.v === "RCT_REMAP_METHOD" || a.v === "RCT_EXPORT_BLOCKING_SYNCHRONOUS_METHOD" || a.v === "RCT_REMAP_BLOCKING_SYNCHRONOUS_METHOD") {
          var at2 = this.i;
          try { this.exported(c, a.v === "RCT_REMAP_METHOD" ? "remap" : a.v === "RCT_EXPORT_METHOD" ? "" : /REMAP/.test(a.v) ? "blockingRemap" : "blocking"); }
          catch (e) { if (!(e instanceof Stop)) throw e; this.x.problems.push({ file: this.file, line: e.line, what: e.message, where: "export" }); this.i = at2; this.skip(); if (this.is("{")) this.skip(); }
          continue;
        }
        if (a.v === "RCT_EXPORT_VIEW_PROPERTY" || a.v === "RCT_REMAP_VIEW_PROPERTY") { var vp = this.skip(); c.view = c.view || {}; c.view[vp[0].v] = { type: vp[vp.length - 1].v, key: vp.length > 3 ? vp.slice(2, -2).map(function (y) { return y.v; }).join("") : vp[0].v }; this.eat(";"); continue; }
        if (a.v === "RCT_CUSTOM_VIEW_PROPERTY") {
          this.need("("); var cn = this.id(); this.need(","); var ct = this.type({}); this.need(","); var cv = this.id(); this.need(")");
          this.method(c, { sel: "set_" + cn + ":forView:withDefaultView:", ret: { k: "void", n: "void", e: "v" }, params: [{ name: "json", type: tObj }, { name: "view", type: { k: "obj", n: cv, e: "@" } }, { name: "defaultView", type: tObj }] }, false);
          c.view = c.view || {}; c.view[cn] = { type: ct ? ct.n : "id", custom: 1 }; continue;
        }
        if (this.is("(")) this.skip(); if (this.is("{")) this.skip(); this.eat(";"); continue;
      }
      if (this.is(";")) { this.i++; continue; }
      this.inst = false;
      this.top();
    }
    this.i++;
    this.cls = old; void self;
  };
  U.top = function () { // one thing outside a class
    var a = this.at(), self = this;
    if (a.t === "end") return;
    if (a.t === "at") {
      if (a.v === "interface") { this.guard("@interface", function () { self.interface(); }, function () { this.i++; while (!this.isAt("end") && this.at().t !== "end") this.i++; this.i++; }); return; }
      if (a.v === "implementation") { this.implementation(); return; }
      if (a.v === "protocol") {
        this.i++;
        var j = this.i; while (this.k[j] && this.k[j].v !== ";" && this.k[j].t !== "at" && this.k[j].v !== "-" && this.k[j].v !== "+") j++;
        if (this.k[j] && this.k[j].v === ";") { this.i = j + 1; return; }
        while (!this.isAt("end") && this.at().t !== "end") this.i++;
        this.i++; return;
      }
      if (a.v === "class") { this.i++; while (!this.eat(";") && this.at().t !== "end") { if (this.at().t === "id") this.x.fwd[this.at().v] = 1; this.i++; } return; }
      if (a.v === "import") { this.i++; var fw = this.id(); if (!LAZY[fw]) this.x.frameworks[fw] = 1; while (!this.eat(";")) this.i++; return; }
      this.i++; return;
    }
    if (a.t === "p") { if (a.v === "{" || a.v === "(" || a.v === "[") this.skip(); else this.i++; return; }
    if (a.t !== "id") { this.i++; return; }
    if (/^(NS_ASSUME_NONNULL_BEGIN|NS_ASSUME_NONNULL_END|RCT_EXTERN_C_BEGIN|RCT_EXTERN_C_END|NS_HEADER_AUDIT_BEGIN)$/.test(a.v)) { this.i++; return; }
    if (a.v === "extern" && this.at(1).t === "str") { this.i += 2; if (this.is("{")) { this.k.splice(this.i, 1); } return; }
    if (a.v === "RCT_ENUM_CONVERTER" || /^RCT_|^NS_|^API_|^FB_/.test(a.v) && this.is("(", 1)) { this.i++; this.skip(); if (this.is("{")) this.skip(); this.eat(";"); return; }
    if (a.v === "typedef" || a.v === "enum" || a.v === "struct" && (this.is("{", 1) || this.is("{", 2))) { this.guard("type", function () { self.topType(); }, function () { while (!this.eat(";")) { if (this.at().t === "end") return; if (this.is("{")) this.skip(); else this.i++; } }); return; }
    this.guard("top", function () {
      var q = {}, st = self.i, p = self.typeAndName(q);
      if (!p || !p.name) { self.bad("something outside a class it can't read"); }
      if (self.is("(")) { // a C function
        var ps = self.params();
        self.quals();
        var mine = q.static && !/\.h$/.test(self.file), code = "$f_" + p.name + (mine ? "_" + self.no : "");
        var f = { code: code, ret: p.type, params: ps };
        if (mine) self.own["$" + p.name] = f; else self.x.funcs["$" + p.name] = f;
        if (self.is("{")) { var inst = self.inst; self.inst = false; var r = self.guard(p.name + "()", function () { return { js: self.fnBody(ps, p.type, false) }; }, function () { this.skip(); }); self.inst = inst; if (!self.x.made[code]) self.x.made[code] = 1, self.out.push("const " + code + "=" + (r.failed ? "async()=>{R.stop(" + JSON.stringify(r.failed) + ")}" : r.js) + ";"); }
        else self.eat(";");
        return;
      }
      self.i = st; self.quals(q);
      var ex = q.extern || q.FOUNDATION_EXPORT || q.FOUNDATION_EXTERN || q.UIKIT_EXTERN || q.RCT_EXTERN;
      p = self.typeAndName({}); self.baseName = p.type.n;
      for (;;) {
        var my = q.static && !/\.h$/.test(self.file), g = "$g_" + p.name + (my ? "_" + self.no : ""), known = self.x.made[g];
        self.x.made[g] = 1;
        (my ? self.vars : self.x.globals)["$" + p.name] = { type: p.type, code: g };
        if (!known) self.x.head.push("let " + g + "=" + (p.type.k === "arr" ? "[]" : zero(p.type)) + ";");
        if (self.eat("=")) { self.scopes.push({}); self.temps = null; var v = self.initial(p.type); self.scopes.pop(); self.out.push(g + "=" + v + ";"); }
        void ex;
        if (!self.eat(",")) break;
        var stars = 0; while (self.eat("*")) stars++; p = { name: self.id(), type: self.typed(self.baseName, stars) };
      }
      self.need(";");
    }, function () { var d = this.i; while (this.at().t !== "end" && !this.isAt("end") && !this.isAt("implementation") && !this.isAt("interface")) { if (this.is("{")) { this.skip(); return; } if (this.eat(";")) return; if (this.i > d && (this.is("-") || this.is("+")) && this.is("(", 1)) return; this.i++; } if (this.i === d) this.i++; });
  };
  U.file_ = function () { var last = -1; while (this.at().t !== "end") { if (this.i === last) this.i++; last = this.i; this.top(); } };

  self.__objcCompile = function (files, opts) {
    var ctx = { paths: {}, frameworks: {}, outside: {}, cpp: {}, problems: [], types: {}, structs: {}, consts: {}, classes: {}, fwd: {}, globals: {}, funcs: {}, names: {}, cfuncs: {}, uses: {}, low: {}, head: [], serial: 0, made: {}, byFile: {} };
    Object.keys(ctx).forEach(function (k) { if (ctx[k] && typeof ctx[k] === "object" && !Array.isArray(ctx[k])) Object.setPrototypeOf(ctx[k], null); });
    ctx.ivar = function (cls, name) {
      for (var n = cls, g = 0; n && ctx.classes[n] && g < 20; n = ctx.classes[n].sup, g++) {
        var c = ctx.classes[n];
        if (Object.prototype.hasOwnProperty.call(c.ivars, name)) return c.ivars[name];
        if (name[0] === "_" && Object.prototype.hasOwnProperty.call(c.props, name.slice(1)) && !(c.syn && c.syn[name.slice(1)] && c.syn[name.slice(1)] !== name)) return c.props[name.slice(1)].type;
      }
      return null;
    };
    ctx.prop = function (cls, name) { for (var n = cls, g = 0; n && ctx.classes[n] && g < 20; n = ctx.classes[n].sup, g++) if (Object.prototype.hasOwnProperty.call(ctx.classes[n].props, name)) return ctx.classes[n].props[name]; return null; };
    ctx.method = function (cls, sel, stat) { for (var n = cls, g = 0; n && ctx.classes[n] && g < 20; n = ctx.classes[n].sup, g++) { var m = ctx.classes[n][stat ? "cls" : "inst"]; if (Object.prototype.hasOwnProperty.call(m, sel)) return m[sel]; } return null; };
    var names = Object.keys(files).filter(function (f) { return /\.(h|m|mm)$/.test(f); });
    names.forEach(function (f) { ctx.paths[f.split("/").pop()] = 1; });
    // C++ is another language: such a file is left out, and what needs it says so.
    names = names.filter(function (f) {
      // The one C++ method every package has for React Native's new way in; nothing here calls it.
      if (/\.mm$/.test(f)) files = Object.assign({}, files), files[f] = files[f].replace(/-\s*\(std::shared_ptr<[\s\S]*?\n\}/g, function (m) { return m.replace(/[^\n]/g, ""); });
      if (!/\bnamespace\s+\w+|\b\w+::\w|^\s*class\s+\w+[^;]*\{|\bconstexpr\b|\bjsi::|\btemplate\s*<|^\s*(public|private):/m.test(uncomment(files[f]).replace(/\bJS::[\w:]+/g, "").replace(/#\s*(ifdef RCT_NEW_ARCH_ENABLED|if RCT_NEW_ARCH_ENABLED)[\s\S]*?#\s*(else|endif)/g, ""))) return true;
      ctx.problems.push({ file: f, line: 1, what: "C++", where: "file" });
      return false;
    });
    var heads = names.filter(function (f) { return /\.h$/.test(f); }), impls = names.filter(function (f) { return !/\.h$/.test(f); });
    var macros = Object.assign({}, opts && opts.macros), units = [];
    // Headers first, each once; what one defines the others can use, so two rounds.
    var texts = {};
    heads.forEach(function (f) { try { prepare(f, files[f], ctx, macros); } catch (e) { if (!(e instanceof Stop)) throw e; } });
    var guards = {};
    heads.forEach(function (f) { var g = /#\s*ifndef\s+(\w+)\s*\n\s*#\s*define\s+\1\b/.exec(files[f]); if (g) guards[g[1]] = 1; });
    Object.keys(guards).forEach(function (g) { delete macros[g]; });
    heads.concat(impls).forEach(function (f) {
      try {
        var local = /\.h$/.test(f) ? macros : Object.assign({}, macros);
        texts[f] = expand(lex(prepare(f, files[f], ctx, local)), local);
      } catch (e) { if (!(e instanceof Stop)) throw e; ctx.problems.push({ file: f, line: e.line, what: e.message, where: "file" }); texts[f] = []; }
    });
    // Classes, types and signatures of every file, before any body is read.
    var early = impls.concat(heads).map(function (f) { return f; });
    void early;
    function read(list, keep) { list.forEach(function (f) { var u = new Unit(ctx, f, texts[f].slice());
      try { u.file_(); } catch (e) { if (!e.past && !(e instanceof Stop)) throw e; ctx.problems.push({ file: f, line: e.line || 0, what: e.message, where: "file" }); }
      if (keep) units.push(u); }); }
    read(heads, true);
    var head0 = ctx.head.slice(), probs = ctx.problems.slice();
    if (impls.length) {
      read(impls, false); // the first reading learns every file's own classes and names
      var ser = ctx.classes;
      Object.keys(ser).forEach(function (n) { ser[n].exports = null; });
      ctx.head = head0; ctx.problems = probs; ["names", "cfuncs", "uses", "low"].forEach(function (k) { ctx[k] = Object.create(null); }); ctx.serial = 0; ctx.made = Object.create(null);
      units = []; ctx.head = []; ctx.problems = ctx.problems.filter(function (p) { return p.where === "file"; });
      read(heads, true); read(impls, true);
    }
    var body = [];
    Object.keys(ctx.classes).forEach(function (n) {
      var c = ctx.classes[n];
      if (!c.impl) return;
      function side(o) { return "{" + Object.keys(o).filter(function (s) { return o[s].code; }).map(function (s) { return JSON.stringify(s) + ":" + o[s].code; }).join(",\n") + "}"; }
      function types(o) { var r = {}; Object.keys(o).forEach(function (s) { if (o[s].code) r[s] = letter(o[s].ret).replace("*", "^") + "@:" + o[s].params.map(function (p) { return p.type.k === "blk" ? "@?" : p.type.k === "struct" ? "{" + p.type.n + "}" : letter(p.type); }).join(""); }); return r; }
      var iv = {};
      Object.keys(c.ivars).forEach(function (k) { iv[k] = zero(c.ivars[k]); });
      Object.keys(c.props).forEach(function (k) { var v = c.syn && c.syn[k] ? c.syn[k] : "_" + k; if (!iv[v]) iv[v] = zero(c.props[k].type); });
      var props = {};
      Object.keys(c.props).forEach(function (k) { var p = c.props[k]; props[k] = { iv: c.syn && c.syn[k] ? c.syn[k] : "_" + k, get: p.getter || k, set: p.setter || "set" + k[0].toUpperCase() + k.slice(1) + ":", t: p.type.n, k: p.type.k }; });
      body.push("R.def(" + JSON.stringify(n) + ",{sup:" + JSON.stringify(c.sup) + ",prot:" + JSON.stringify(c.prot) + ",module:" + JSON.stringify(c.module || null) + ",view:" + JSON.stringify(c.view || null) + ",exports:" + JSON.stringify(c.exports || []) + ",props:" + JSON.stringify(props) + ",types:" + JSON.stringify(types(c.inst)) + ",ready:" + JSON.stringify(Object.keys(c.inst).filter(function (s) { return c.inst[s].ready; })) + ",sigs:" + JSON.stringify(sigs(c)) + ",iv:()=>({" + Object.keys(iv).map(function (k) { return JSON.stringify(k) + ":" + iv[k]; }).join(",") + "}),inst:" + side(c.inst) + ",cls:" + side(c.cls) + "});");
    });
    function sigs(c) { var r = {}; if (c.module) Object.keys(c.inst).forEach(function (s) { if (c.inst[s].code) r[s] = { a: c.inst[s].params.map(short), r: c.inst[s].ret.k }; }); return r; }
    var fns = [], inits = [];
    units.forEach(function (u) { u.out.forEach(function (o) { (/^const \$f_/.test(o) ? fns : inits).push(o); }); });
    return {
      code: ctx.head.join("\n") + "\n" + fns.join("\n") + "\n" + body.join("\n") + "\n" + inits.join("\n"),
      classes: Object.keys(ctx.classes).filter(function (n) { return ctx.classes[n].impl; }),
      modules: Object.keys(ctx.classes).filter(function (n) { return ctx.classes[n].module; }).map(function (n) { return ctx.classes[n].module; }),
      frameworks: Object.keys(ctx.frameworks), outside: Object.keys(ctx.outside), problems: ctx.problems,
      names: ctx.names, cfuncs: ctx.cfuncs, uses: ctx.uses, low: ctx.low, info: ctx.classes,
    };
  };
})();
`;
