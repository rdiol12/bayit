/**
 * What a package's Objective-C runs on (objcCompiler.js): messages, the
 * package's own classes, and small versions of the Foundation classes that are
 * plain values (NSString, NSArray, NSDictionary, NSDate, NSURL...). Everything
 * else goes to the phone's real classes through the bridge of api.objc, so it
 * needs the same permission. Kept as text (see adapters.js).
 *
 * self.__objcRuntime({ objc, emit(module, event, body), consts, warn(text), rn }) → R
 * R.load(compiled) runs a package's code; R.modules() → { name: { constants, methods } }.
 */
export const OBJC_RUNTIME = String.raw`
(function () {
  // "Enum:Member=1,..." to the names Objective-C code uses.
  var table0 = null;
  self.__iosConstants = function (text) {
    if (table0) return table0;
    var t = table0 = Object.create(null);
    String(text || "").split(";").forEach(function (e) {
      var i = e.indexOf(":"), en = e.slice(0, i), one = en.replace(/s$/, "");
      e.slice(i + 1).split(",").forEach(function (m) {
        var p = m.split("="), n = p[0], v = p[1] === undefined ? 0 : +p[1];
        t[en + n] = v;
        if (one !== en) t[one + n] = v;
        if (/^k[A-Z]|_|^[A-Z]{2,}[A-Za-z]*[a-z]/.test(n)) t[n] = v;
        // NSCalendarUnit + CalendarUnitDay: the shared words once
        for (var k = Math.min(en.length, n.length); k > 2; k--) if (en.slice(-k) === n.slice(0, k)) { t[en + n.slice(k)] = v; break; }
      });
    });
    return t;
  };
  self.__objcRuntime = function (o) {
    var objc = o.objc, R = {}, has = function (x, k) { return Object.prototype.hasOwnProperty.call(x, k); };
    var warn = o.warn || function () {};
    R.stop = function (what) { throw new Error("This part of the package can't run here: " + what); };

    // ---- values ----
    function Cls(n) { this.n = n; }
    function Obj(d) { this.d = d; this.iv = null; this.nat = null; }
    function Alloc(n) { this.n = n; }
    function Url(s) { this.s = String(s); }
    function MStr(s) { this.s = String(s == null ? "" : s); }
    function Bytes(b) { this.b = b; } // NSData made here
    function Err(d, c, u) { this.domain = d; this.code = c; this.userInfo = u || {}; }
    function Exc(n, r, u) { this.name = n; this.reason = r; this.userInfo = u || null; }
    function Queue(n) { this.n = n; }
    function Sem(n) { this.n = n; this.w = []; }
    function Group() { this.n = 0; this.w = []; }
    function JsObj(t, x) { this.t = t; Object.assign(this, x); } // small stand-ins with their own table of messages
    function Struct() {}
    function Null() {}
    var NUL = new Null();
    var known = {}, classes = {}, exts = {};
    R.cl = function (n) { return classes["$" + n] || (classes["$" + n] = new Cls(n)); };
    R.proto = function (n) { return new JsObj("Protocol", { n: n }); };
    var ZERO = {
      CGRect: function () { return { origin: mk("CGPoint"), size: mk("CGSize") }; }, CGPoint: { x: 0, y: 0 }, CGSize: { width: 0, height: 0 }, CGVector: { dx: 0, dy: 0 },
      NSRange: { location: 0, length: 0 }, UIEdgeInsets: { top: 0, left: 0, bottom: 0, right: 0 }, NSDirectionalEdgeInsets: { top: 0, leading: 0, bottom: 0, trailing: 0 }, UIOffset: { horizontal: 0, vertical: 0 },
      CGAffineTransform: { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }, CLLocationCoordinate2D: { latitude: 0, longitude: 0 }, CMTime: { value: 0, timescale: 0, flags: 0, epoch: 0 },
      CMTimeRange: function () { return { start: mk("CMTime"), duration: mk("CMTime") }; }, MKCoordinateSpan: { latitudeDelta: 0, longitudeDelta: 0 },
      MKCoordinateRegion: function () { return { center: mk("CLLocationCoordinate2D"), span: mk("MKCoordinateSpan") }; }, NSOperatingSystemVersion: { majorVersion: 0, minorVersion: 0, patchVersion: 0 },
    };
    function mk(n, v) { var s = new Struct(), z = ZERO[n]; z = typeof z === "function" ? z() : z || {}; Object.defineProperty(s, "$t", { value: n, enumerable: false }); for (var k in z) s[k] = z[k]; if (v) for (var j in v) s[j] = v[j]; return s; }
    R.shape = function (n, z) { ZERO[n] = z; };
    R.st = function (n, v) { // by place or by name
      var s = mk(n), keys = Object.keys(s);
      for (var k in v) { var f = /^\d+$/.test(k) ? keys[+k] : k; if (f) s[f] = Array.isArray(v[k]) && s[f] instanceof Struct ? R.st(s[f].$t, Object.assign({}, v[k])) : v[k]; }
      return s;
    };
    function shaped(v) { // the bridge's plain structs as these
      if (!v || typeof v !== "object") return null;
      if (v.values && v.__struct) {
        var f = v.values, m = /^\{\??=?(\w*)/.exec(v.__struct), n = m ? m[1] : "";
        if (/CLLocationCoordinate2D/.test(n)) return mk(n, { latitude: f[0], longitude: f[1] });
        if (/^\{\?=qiIq\}/.test(v.__struct) || /CMTime\b/.test(n)) return mk("CMTime", { value: f[0], timescale: f[1], flags: f[2], epoch: f[3] });
        if (/CGAffineTransform/.test(n)) return mk(n, { a: f[0], b: f[1], c: f[2], d: f[3], tx: f[4], ty: f[5] });
        if (/^\{\?=qqq\}/.test(v.__struct)) return mk("NSOperatingSystemVersion", { majorVersion: f[0], minorVersion: f[1], patchVersion: f[2] });
        if (ZERO[n]) return R.st(n, Object.assign({}, f));
        var raw = mk("?"); f.forEach(function (x, i) { raw["f" + i] = x; }); return raw;
      }
      var k = Object.keys(v).sort().join();
      if (k === "height,width,x,y") return R.st("CGRect", { origin: mk("CGPoint", { x: v.x, y: v.y }), size: mk("CGSize", { width: v.width, height: v.height }) });
      if (k === "x,y") return mk("CGPoint", v);
      if (k === "height,width") return mk("CGSize", v);
      if (k === "length,location") return mk("NSRange", v);
      if (k === "bottom,left,right,top") return mk("UIEdgeInsets", v);
      return null;
    }
    R.cp = function (s, n) { if (!(s instanceof Struct)) { var g = s && shaped(s); return g || mk(n); } var c = mk(s.$t); for (var k in s) c[k] = s[k] instanceof Struct ? R.cp(s[k], s[k].$t) : s[k]; return c; };
    function flat(s) { // a struct as the bridge takes it
      var t = s.$t;
      if (t === "CGRect") return { x: s.origin.x, y: s.origin.y, width: s.size.width, height: s.size.height };
      if (/^(CGPoint|CGSize|NSRange|UIEdgeInsets)$/.test(t)) return Object.assign({}, s);
      var vals = []; (function walk(x) { for (var k in x) x[k] instanceof Struct ? walk(x[k]) : vals.push(x[k]); })(s);
      return { values: vals };
    }
    var NUMS = function (v) { return typeof v === "number" ? v : v == null || v === NUL ? 0 : v === true ? 1 : v === false ? 0 : typeof v === "string" || v instanceof MStr ? parseFloat(v.s === undefined ? v : v.s) || 0 : typeof v === "bigint" ? Number(v) : NaN; };
    R.N = NUMS;
    R.I = function (v) { var n = NUMS(v); return n === n && n !== Infinity && n !== -Infinity ? Math.trunc(n) : 0; };
    R.X = function (v) { return v == null ? 0 : v; };
    R.T = function (v) { return typeof v === "number" ? v !== 0 : typeof v === "boolean" ? v : v != null; };
    R.U = function (v) { return typeof v === "string" ? new Url(v) : v; };
    R.not = function (n) { return n >= 0 && n <= 0xffffffff && !(n & 0) ? ~n : Number(~BigInt(n)); };
    R.bit = function (a, op, b) {
      if (op === "<<") return a * Math.pow(2, b);
      if (op === ">>") return Math.floor(a / Math.pow(2, b));
      if (a >= -2147483648 && a <= 2147483647 && b >= -2147483648 && b <= 2147483647) return op === "&" ? a & b : op === "|" ? a | b : a ^ b;
      var x = BigInt(Math.trunc(a) || 0), y = BigInt(Math.trunc(b) || 0);
      return Number(op === "&" ? x & y : op === "|" ? x | y : x ^ y);
    };
    R.box = function (v) { return v == null ? NUL : v; };
    R.dict = function (pairs) { var d = {}; pairs.forEach(function (p) { if (p[1] != null) d[key(p[0])] = p[1]; else warn("a nil value in a dictionary, for " + key(p[0])); }); return d; };
    function key(k) { return typeof k === "string" ? k : k instanceof MStr || k instanceof Url ? k.s : String(k); }
    R.arr = function (a) { return a || []; };
    R.iv = function (x) { return x && x.iv ? x.iv : {}; };
    function str(v) { return typeof v === "string" ? v : v instanceof MStr || v instanceof Url ? v.s : v == null ? null : null; }
    function isRef(v) { return !!v && (typeof v === "object" || typeof v === "function") && v.__isHandle === true; }
    function isDict(v) { return !!v && typeof v === "object" && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null); }
    R.same = function (a, b) {
      if (a === b || (a == null && b == null)) return true;
      if (a == null || b == null) return false;
      if (typeof a === "number" || typeof b === "number" || typeof a === "boolean" || typeof b === "boolean") return NUMS(a) === NUMS(b);
      if (str(a) != null) return str(a) === str(b);
      if (isRef(a) && isRef(b)) return a.__ref === b.__ref;
      if (a instanceof Obj && isRef(b)) return !!(a.nat && a.nat.__ref === b.__ref || a.px && a.px.__ref === b.__ref);
      if (b instanceof Obj && isRef(a)) return R.same(b, a);
      return false;
    };
    function equal(a, b) {
      if (R.same(a, b)) return true;
      if (a instanceof Date && b instanceof Date) return +a === +b;
      if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every(function (x, i) { return equal(x, b[i]); });
      if (isDict(a) && isDict(b)) { var k = Object.keys(a); return k.length === Object.keys(b).length && k.every(function (x) { return has(b, x) && equal(a[x], b[x]); }); }
      return false;
    }
    R.ios = function (v) { return (o.version || 17) >= v; };
    function err(e) { return e instanceof Err ? e : new Err(e && e.domain || "SARuntime", e && typeof e.code === "number" ? e.code : 1, { NSLocalizedDescription: String((e && e.message) || e) }); }
    R.exc = function (e) { return e && e.exc ? e.exc : new Exc("NSException", String((e && e.message) || e)); };
    R.thrown = function (x) { var e = new Error(x instanceof Exc ? x.name + ": " + x.reason : String(x)); e.exc = x; return e; };

    // ---- to the phone and back ----
    async function out(v, depth, as) {
      if (v == null || v === NUL) return null;
      var t = typeof v;
      if (t === "string" || t === "boolean" || t === "number") return v;
      if (t === "function") return v.__isHandle ? { __ref: v.__ref } : v.__isClass ? { __class: v.__name } : { __ref: (await blockRef(v)).__ref };
      if (v.__isHandle) return { __ref: v.__ref };
      if (v instanceof Cls) return { __class: v.n };
      if (v instanceof Url) return { __url: v.s };
      if (v instanceof MStr) return v.s;
      if (v instanceof Date) return { __date: +v };
      if (v instanceof Bytes) return { __data: b64(v.b) };
      if (v instanceof Struct) return flat(v);
      if (v instanceof Obj) return { __ref: (await face(v, as)).__ref };
      if (v instanceof Queue) return { __ref: (await queueRef(v)).__ref };
      if (v instanceof Set) v = Array.from(v);
      if (v instanceof Err) return { __ref: (await objc.__ask("call", { target: { "class": "NSError" }, name: "errorWithDomain:code:userInfo:", args: [v.domain, v.code, await out(v.userInfo)], raw: true })).__ref };
      if (Array.isArray(v)) return Promise.all(v.map(function (x) { return out(x, 1); }));
      if (isDict(v)) { var d = {}; for (var k in v) d[k] = await out(v[k], 1); return d; }
      if (v instanceof JsObj && v.ref) return { __ref: (await v.ref()).__ref };
      R.stop("handing a " + (v.t || "value") + " to the phone");
    }
    var KIND = /^(_|NS|__NS|_NS|__)?.*?(Array|Dictionary|Set|URL|Date)([A-Z0-9]\w{0,2})?_?$/;
    async function back(v) {
      if (v === undefined || v === null) return null;
      if (typeof v !== "object" && typeof v !== "function") return v;
      if (v.__isHandle) {
        var c = String(v.className || "");
        if (/^(NSURL|__NSURL|_NSURL)$/.test(c)) { var s = await objc.__ask("call", { target: { ref: v.__ref }, name: "absoluteString", args: [] }); return new Url(s); }
        if (/(^|_)(NS|CF|Swift\.|_)\w*(Array|Dictionary|Set)([A-Z]\w{0,1}|I|M|_Transfer|Storage)?$/.test(c) && !/Controller|IndexSet|CharacterSet|Enumerator|Manager|UserDefaults/.test(c) || /Date$/.test(c) && /NS/.test(c)) return plain(await objc.__ask("call", { target: { ref: v.__ref }, name: "self", args: [] }), v);
        return v;
      }
      if (v.__isClass) return R.cl(v.__name);
      return plain(v);
    }
    function plain(v, was) {
      if (v == null) return NUL;
      if (typeof v !== "object" && typeof v !== "function") return v;
      if (v.__isHandle || v instanceof Date) return v;
      if (v.__isClass) return R.cl(v.__name);
      if (typeof v.__url === "string") return new Url(v.__url);
      if (typeof v.__data === "string") return new Bytes(unb64(v.__data));
      if (Array.isArray(v)) return v.map(function (x) { return plain(x); });
      var s = was ? null : shaped(v);
      if (s) return s;
      var d = {}; for (var k in v) d[k] = plain(v[k]); return d;
    }
    function b64(b) { var s = "", i; for (i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); }
    function unb64(t) { var s = atob(t), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
    var utf8 = { to: function (s) { return new TextEncoder().encode(s); }, from: function (b) { return new TextDecoder().decode(b); } };
    async function ask(op, req) { req.raw = true; return back(await objc.__ask(op, req)); }
    async function native(target, sel, args) {
      var parts = sel.split(":");
      var list = await Promise.all(args.map(function (a, i) { return out(a, 0, /delegate|datasource|target|observer|handler/i.test(parts[i] || "")); }));
      return ask("call", { target: target, name: sel, args: list });
    }
    async function queueRef(q) { return q.r || (q.r = await objc.__ask("call", { target: { "class": "NSOperationQueue" }, name: "mainQueue", args: [], raw: true })); }
    // A block of the package, given to the phone.
    R.blk = function (f, shape) { f.shape = shape; return f; };
    function blockRef(f) { return f.r || (f.r = objc.block(String(f.shape || "").replace(/[#:]/g, "@"), async function () { var a = await Promise.all(Array.prototype.map.call(arguments, back)); return quiet(f.apply(null, a)); })); }
    function quiet(p) { return Promise.resolve(p).catch(function (e) { warn(String((e && e.message) || e)); if (o.onError) o.onError(e); return null; }); }
    // An object of the package's own class, given to the phone: a delegate whose calls come here.
    function face(x, as) {
      if (x.nat && !as) return Promise.resolve(x.nat); // one of the phone's own, unless it stands for a delegate
      if (x.px) return Promise.resolve(x.px);
      if (x.making) return x.making;
      var d = x.d, sels = {}, types = {}, prot = {}, skip = {};
      for (var c = d; c; c = known["$" + c.sup]) { c.exports.forEach(function (e) { skip[e.sel] = 1; }); c.prot.forEach(function (p) { if (!/^RCT|^NSObject$|^NSCopying$|^NSCoding$|^NSSecureCoding$|Spec$/.test(p) && !known["$" + p]) prot[p] = 1; }); for (var s in c.inst) if (!/^init|^dealloc$|^set_/.test(s)) { if (!sels[s]) { sels[s] = 1; types[s] = c.types[s]; } } }
      // What it can answer before the phone asks (the phone doesn't wait for this page).
      var impl = {}, ret = {}, n = 0, soon = [];
      for (c = d; c; c = known["$" + c.sup]) { (c.ready || []).forEach(function (s) { if (soon.indexOf(s) < 0) soon.push(s); }); if (Object.keys(prot).length) for (var pn in c.props) { var pg = c.props[pn].get; if (!sels[pg] && c.props[pn].k !== "blk" && !/delegate/i.test(pn)) { sels[pg] = 1; soon.push(pg); types[pg] = { "int": "q@:", "float": "d@:", "bool": "B@:", "enum": "q@:" }[c.props[pn].k] || (c.props[pn].k === "obj" ? "@@:" : "*"); } } }
      Object.keys(sels).filter(function (s) { return !skip[s] && !/[*{}^]/.test(types[s] || ""); }).forEach(function (s) {
        if (n++ > 180) return;
        impl[s.indexOf(":") < 0 ? s : s] = async function () { var a = await Promise.all(Array.prototype.map.call(arguments, back)); return quiet(call(x, s, a)); };
        if (/^B/.test(types[s] || "")) ret[s] = true;
      });
      for (var k in types) if (!impl[k]) delete types[k];
      return x.making = (async function () {
        var ok = [];
        for (var i = 0; i < soon.length; i++) if (impl[soon[i]] && soon[i].split(":").length < 4) { try { var v0 = await call(x, soon[i], [null, 0, 0]); if (v0 !== x) ret[soon[i]] = await out(v0, 1); } catch (e) { warn(String(e && e.message)); } }
        for (var p in prot) { try { await objc.delegate([p], impl, { types: types, returns: ret }).then(function (h) { ok.push(p); if (h && h.release) h.release(); }); } catch (e) { warn(String(e && e.message)); } }
        x.px = await objc.delegate(ok, impl, { types: types, returns: ret });
        return x.px;
      })();
    }

    // ---- classes of the package ----
    R.E = Object.create(o.consts || null);
    R.def = function (n, d) {
      d.n = n;
      var was = known["$" + n] || exts["$" + n];
      d.sup = d.sup || (was && was.sup) || null;
      if (!d.sup && !d.module && !Object.keys(d.props).length) { // a category on somebody else's class
        exts["$" + n] = d;
        return;
      }
      known["$" + n] = d;
    };
    function chain(d) { return d && d.sup ? known["$" + d.sup] : null; }
    function find(d, sel, side) { for (var c = d, g = 0; c && g < 30; c = chain(c), g++) if (has(c[side], sel)) return c[side][sel]; return null; }
    function prop(d, sel) {
      for (var c = d, g = 0; c && g < 30; c = chain(c), g++) {
        if (!c.acc) { c.acc = {}; for (var k in c.props) { var p = c.props[k]; c.acc["$" + p.get] = p; c.acc["$" + p.set] = Object.assign({ w: 1 }, p); if (p.get !== k) c.acc["$" + k] = p; } }
        if (c.acc["$" + sel]) return c.acc["$" + sel];
      }
      return null;
    }
    function top(d) { for (var c = d, g = 0; c && g < 30; g++) { var u = chain(c); if (!u) return c.sup; c = u; } return null; }
    var PLAIN = /^(NSObject|ExpoModule|Exception|GenericException|SharedObject|SharedRef|RCTEventEmitter|RCTViewManager|EXExportedModule|EXModule|NSProxy|NSOperation)$/;
    function fresh(d) { var x = new Obj(d); x.iv = {}; var list = []; for (var c = d; c; c = chain(c)) list.unshift(c); list.forEach(function (c) { Object.assign(x.iv, c.iv()); }); return x; }
    // Swift's classes work out their first values by running code.
    async function born(d) { var x = fresh(d), list = []; for (var c = d; c; c = chain(c)) if (c.start) list.unshift(c); for (var i = 0; i < list.length; i++) await list[i].start(x); return x; }
    async function call(x, sel, args) {
      var m = find(x.d, sel, "inst");
      if (m) return m(x, sel).apply(null, args);
      var p = prop(x.d, sel);
      if (p) { if (p.w) { x.iv[p.iv] = p.k === "struct" ? R.cp(args[0], p.t) : p.t === "NSURL" ? R.U(args[0]) : args[0]; return null; } return x.iv[p.iv] === undefined ? null : x.iv[p.iv]; }
      return base(x, sel, args);
    }
    async function base(x, sel, args) { // what the classes above the package's own ones answer
      var sup = top(x.d);
      if (/^init/.test(sel)) {
        if (!sup || PLAIN.test(sup) || sel === "init" && EMU[sup]) return x;
        x.nat = await ask("new", { "class": sup, init: sel, args: await Promise.all(args.map(function (a) { return out(a); })) });
        return x;
      }
      if (/^(sendEventWithName:body:|bridge|callableJSModules|viewRegistry_DEPRECATED|bundleManager|turboModuleRegistry|moduleRegistry)$/.test(sel)) {
        if (sel === "bridge" || sel !== "sendEventWithName:body:") return BRIDGE;
        o.emit(R.nameOf(x), str(args[0]), toJS(args[1])); return null;
      }
      if (/^(startObserving|stopObserving|invalidate|dealloc|supportedEvents|constantsToExport|requiresMainQueueSetup|methodQueue|initialize|setBridge:|addListener:|removeListeners:|awakeFromNib|viewDidLoad|viewWillAppear:|viewDidAppear:|viewWillDisappear:|viewDidDisappear:|layoutSubviews|didMoveToWindow|didMoveToSuperview|prepareForReuse|updateConstraints)$/.test(sel)) return null;
      if (has(ANY, sel)) return ANY[sel](x, args);
      if (x.nat) return native({ ref: x.nat.__ref }, sel, args);
      throw new Error("-[" + x.d.n + " " + sel + "]: this package calls something Bayit doesn't have");
    }
    var EMU = {};
    R.sup = async function (cn, x, isClass, sel, args) {
      var d = known["$" + cn], up = chain(d);
      if (isClass) { var c = up && find(up, sel, "cls"); return c ? c(x, sel).apply(null, args) : sel === "alloc" ? new Alloc(x.n) : d && d.sup ? clsMsg(R.cl(d.sup), sel, args) : null; }
      var m = up && find(up, sel, "inst");
      return m ? m(x, sel).apply(null, args) : base(x, sel, args);
    };
    R.nameOf = function (x) { return x.d.module || x.d.n; };

    // ---- messages ----
    R.msg = async function (x, sel, args, errAt) {
      if (x == null) return null;
      if (errAt === undefined) return send(x, sel, args);
      // The bridge turns a filled NSError ** into an error; the package reads it from its own variable.
      var box = args[errAt];
      if (x instanceof Obj || x instanceof Cls && known["$" + x.n] && find(known["$" + x.n], sel, "cls")) return send(x, sel, args);
      var list = args.slice(); list[errAt] = null;
      try { var r = await send(x, sel, list, box); return r; } catch (e) { if (e && e.stopHere) throw e; if (box) { box.v = err(e); return null; } throw e; }
    };
    async function send(x, sel, args, box) {
      if (x instanceof Obj) return call(x, sel, args);
      if (x instanceof Cls) return clsMsg(x, sel, args, box);
      if (x instanceof Alloc) {
        var d = known["$" + x.n];
        if (d) return call(await born(d), sel, args);
        if (NEW[x.n]) { var r = NEW[x.n](sel, args); if (r !== undefined) return r; }
        if (!/^init/.test(sel)) return send(await ask("new", { "class": x.n, init: "init", args: [] }), sel, args);
        return ask("new", { "class": x.n, init: sel, args: await Promise.all(args.map(function (a) { return out(a); })) });
      }
      if (isRef(x)) {
        if (sel === "retain" || sel === "autorelease") return x;
        if (sel === "release") return null;
        var ex = ext(x.className, sel); if (ex) return ex(x, sel).apply(null, args);
        return native({ ref: x.__ref }, sel, args);
      }
      var t = table(x), own = t && exts["$" + t[1]] && find(exts["$" + t[1]], sel, "inst");
      if (own) return own(x, sel).apply(null, args);
      if (t && has(t[0], sel)) return t[0][sel](x, args, box);
      if (has(ANY, sel)) return ANY[sel](x, args);
      if (t && t[1] && !(x instanceof JsObj)) throw new Error("-[" + t[1] + " " + sel + "]: Bayit's own " + t[1] + " doesn't have this yet");
      throw new Error("-[" + ((x && x.t) || typeof x) + " " + sel + "]: this package calls something Bayit doesn't have");
    }
    function ext(cn, sel) { for (var k in exts) { var d = exts[k]; if (has(d.inst, sel) && (cn === d.n || d.n === "NSObject" || /^UI|^NS|^CL|^AV/.test(d.n))) return d.inst[sel]; } return null; }
    async function clsMsg(c, sel, args, box) {
      var d = known["$" + c.n] || exts["$" + c.n], m = d && find(d, sel, "cls");
      if (m) return m(c, sel).apply(null, args);
      if (has(STAT, c.n) && has(STAT[c.n], sel)) return STAT[c.n][sel](args, box);
      if (sel === "alloc") return new Alloc(c.n);
      if (sel === "new") return send(new Alloc(c.n), "init", []);
      if (sel === "class" || sel === "self") return c;
      if (sel === "description") return c.n;
      if (sel === "isSubclassOfClass:") return !!d && isA(d, args[0].n);
      if (sel === "instancesRespondToSelector:" && known["$" + c.n]) return !!find(d, args[0], "inst");
      if (d && known["$" + c.n]) { var p = prop(d, sel); if (p) { c.sp = c.sp || {}; if (p.w) { c.sp[p.iv] = args[0]; return null; } return c.sp[p.iv] === undefined ? null : c.sp[p.iv]; } if (!top(d) || PLAIN.test(top(d))) throw new Error("+[" + c.n + " " + sel + "]: this package calls something Bayit doesn't have"); return native({ "class": top(d) }, sel, args); }
      if (/^RCT|^React|^EX/.test(c.n)) { if (c.n === "RCTConvert") return conv(sel, args); return send(BRIDGE, sel, args); }
      return native({ "class": c.n }, sel, args);
    }
    function isA(d, n) { for (var c = d, g = 0; c && g < 30; c = chain(c), g++) if (c.n === n || c.sup === n) return true; return n === "NSObject"; }
    R.get = async function (x, f, supOf) {
      if (x == null) return null;
      if (x instanceof Struct) return x[f];
      if (supOf) return R.sup(supOf, x, false, f, []);
      if (x instanceof Obj) {
        var p = prop(x.d, f);
        return call(x, p && !p.w ? p.get : f, []);
      }
      if (isRef(x)) {
        var ex = ext(x.className, f); if (ex) return ex(x, f)();
        try { return await native({ ref: x.__ref }, f, []); } catch (e) {
          if (/^is[A-Z]|:/.test(f)) throw e;
          return native({ ref: x.__ref }, "is" + f[0].toUpperCase() + f.slice(1), []).catch(function () { throw e; });
        }
      }
      return send(x, f, []);
    };
    R.set = async function (x, f, v) {
      if (x == null) return v;
      if (x instanceof Struct) { x[f] = v; return v; }
      var s = "set" + f[0].toUpperCase() + f.slice(1) + ":";
      if (x instanceof Obj) { var p = prop(x.d, f); await call(x, p ? p.set : s, [v]); return v; }
      await send(x, s, [v]); return v;
    };
    R.run = async function (f, args) {
      if (typeof f === "function" && !f.__isHandle) return f.apply(null, args);
      if (f == null) return null;
      if (isRef(f)) { // a block the phone gave
        if (!args.length) { var op = await native({ "class": "NSBlockOperation" }, "blockOperationWithBlock:", [f]); return native({ ref: op.__ref }, "start", []); }
        R.stop("answering a block of the phone that takes values");
      }
      return null;
    };
    R.at = async function (x, i) {
      if (x == null) return null;
      if (Array.isArray(x)) { if (i < 0 || i >= x.length) throw R.thrown(new Exc("NSRangeException", "index " + i + " beyond bounds")); return x[i] === undefined ? null : x[i]; }
      if (isDict(x)) { var k = key(i); return has(x, k) ? x[k] : null; }
      if (x instanceof Struct) return x[i];
      return send(x, typeof i === "number" ? "objectAtIndexedSubscript:" : "objectForKeyedSubscript:", [i]);
    };
    R.atSet = async function (x, i, v) {
      if (x == null) return v;
      if (Array.isArray(x)) { x[i] = v; return v; }
      if (isDict(x)) { if (v == null) delete x[key(i)]; else x[key(i)] = v; return v; }
      await send(x, typeof i === "number" ? "setObject:atIndexedSubscript:" : "setObject:forKeyedSubscript:", [v, i]); return v;
    };
    R.each = async function (x) {
      if (x == null) return [];
      if (Array.isArray(x)) return x.slice();
      if (x instanceof Set) return Array.from(x);
      if (isDict(x)) return Object.keys(x);
      if (isRef(x)) return R.each(await native({ ref: x.__ref }, "allObjects", []));
      return [];
    };

    // ---- what any object answers ----
    var desc = R.desc = function (v, d) {
      if (v == null) return "(null)";
      if (v === NUL) return "<null>";
      if (typeof v === "string") return v;
      if (typeof v === "boolean") return v ? "1" : "0";
      if (typeof v === "number") return String(v);
      if (typeof v === "function" && !v.__isHandle) return "<block>";
      if (v instanceof MStr || v instanceof Url) return v.s;
      if (v instanceof Date) return v.toISOString().replace("T", " ").replace(/\.\d+Z/, " +0000");
      if (v instanceof Err) return "Error Domain=" + v.domain + " Code=" + v.code + ' "' + (v.userInfo.NSLocalizedDescription || "") + '"';
      if (v instanceof Cls) return v.n;
      if (v instanceof Obj) return "<" + v.d.n + ">";
      if (Array.isArray(v)) return "(" + v.map(function (x) { return "\n    " + desc(x, 1); }).join(",") + "\n)";
      if (v instanceof Bytes) return "{length = " + v.b.length + "}";
      if (isRef(v)) return v.description || "<" + v.className + ">";
      if (isDict(v)) return "{" + Object.keys(v).map(function (k) { return "\n    " + k + " = " + desc(v[k], 1) + ";"; }).join("") + "\n}";
      if (v instanceof Exc) return v.reason || v.name;
      return String(v.t || "object");
    };
    function fmt(f, args) {
      var i = 0;
      return String(str(f) == null ? "" : str(f)).replace(/%(?:(\d+)\$)?([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?(hh|h|ll|l|q|L|z|t|j)?([@dDiuUxXoOfFeEgGcCsSpaA%])/g, function (_, pos, flags, w, p, __, c) {
        if (c === "%") return "%";
        if (w === "*") w = NUMS(args[i++]); if (p === "*") p = NUMS(args[i++]);
        var v = pos ? args[+pos - 1] : args[i++], s;
        if (c === "@") s = desc(v); else if (c === "s" || c === "S") s = v == null ? "(null)" : desc(v);
        else if (/[dDiuU]/.test(c)) s = String(R.I(v)); else if (c === "x" || c === "X") { s = (R.I(v) >>> 0).toString(16); if (c === "X") s = s.toUpperCase(); } else if (/[oO]/.test(c)) s = R.I(v).toString(8);
        else if (/[fF]/.test(c)) s = NUMS(v).toFixed(p === undefined ? 6 : +p); else if (/[eE]/.test(c)) s = NUMS(v).toExponential(p === undefined ? 6 : +p); else if (/[gG]/.test(c)) s = String(+NUMS(v).toPrecision(p === undefined ? 6 : +p || 1));
        else if (c === "c" || c === "C") s = String.fromCharCode(R.I(v)); else s = "0x0";
        if (/[dDiuUxX]/.test(c) && p !== undefined) s = s.replace(/\d+/, function (d) { return d.padStart(+p, "0"); });
        if (/[s@]/.test(c) && p !== undefined) s = s.slice(0, +p);
        if (flags.indexOf("+") >= 0 && /[dDifFeEgG]/.test(c) && NUMS(v) >= 0) s = "+" + s;
        if (w) s = flags.indexOf("-") >= 0 ? s.padEnd(+w) : flags.indexOf("0") >= 0 && c !== "@" && c !== "s" ? (s[0] === "-" ? "-" + s.slice(1).padStart(+w - 1, "0") : s.padStart(+w, "0")) : s.padStart(+w);
        return s;
      });
    }
    var NAMES = { NSString: "S", NSNumber: "N", NSArray: "A", NSDictionary: "D", NSMutableArray: "A", NSMutableDictionary: "D", NSMutableString: "M", NSDate: "T", NSURL: "U", NSData: "B", NSMutableData: "B", NSNull: "0", NSError: "E", NSSet: "Z", NSMutableSet: "Z", NSValue: "N", NSException: "X" };
    function kind(v) { return typeof v === "string" ? "S" : typeof v === "number" || typeof v === "boolean" ? "N" : Array.isArray(v) ? "A" : v instanceof MStr ? "M" : v instanceof Date ? "T" : v instanceof Url ? "U" : v instanceof Bytes ? "B" : v === NUL ? "0" : v instanceof Err ? "E" : v instanceof Set ? "Z" : v instanceof Exc ? "X" : isDict(v) ? "D" : null; }
    function sorted(list, f) { // sort with an async compare
      return (async function go(a) { if (a.length < 2) return a; var m = a.length >> 1, l = await go(a.slice(0, m)), r = await go(a.slice(m)), res = []; while (l.length && r.length) res.push(NUMS(await f(l[0], r[0])) <= 0 ? l.shift() : r.shift()); return res.concat(l, r); })(list.slice());
    }
    function cmp(a, b) { var x = str(a), y = str(b); if (x == null || y == null) { x = NUMS(a instanceof Date ? +a : a); y = NUMS(b instanceof Date ? +b : b); } return x < y ? -1 : x > y ? 1 : 0; }
    async function valueFor(x, k) { if (isDict(x)) return has(x, k) ? x[k] : null; if (Array.isArray(x)) return Promise.all(x.map(function (y) { return valueFor(y, k).then(R.box); })); if (isRef(x)) return back(await objc.__ask("get", { target: { ref: x.__ref }, key: k })); return R.get(x, k); }
    var ANY = {
      "class": function (x) { var t = table(x); return x instanceof Obj ? R.cl(x.d.n) : isRef(x) ? R.cl(x.className) : R.cl(t ? t[1] : "NSObject"); },
      self: function (x) { return x; }, retain: function (x) { return x; }, autorelease: function (x) { return x; }, release: function () { return null; }, copy: function (x) { return Array.isArray(x) ? x.slice() : isDict(x) ? Object.assign({}, x) : x instanceof MStr ? x.s : x; },
      mutableCopy: function (x) { return typeof x === "string" ? new MStr(x) : x instanceof MStr ? new MStr(x.s) : x instanceof Set ? new Set(x) : ANY.copy(x); },
      init: function (x) { return x; }, dealloc: function () { return null; },
      isEqual: null, hash: function (x) { return desc(x).length; }, description: function (x) { return desc(x); }, debugDescription: function (x) { return desc(x); }, isProxy: function () { return false; },
      "isEqual:": function (x, a) { return equal(x, a[0]); },
      "isKindOfClass:": async function (x, a) {
        var n = a[0] && a[0].n;
        if (!n) return false;
        if (x instanceof Obj) return isA(x.d, n) || !!x.nat && !!(await native({ ref: x.nat.__ref }, "isKindOfClass:", [a[0]]));
        if (n === "NSObject") return true;
        var k = kind(x), w = NAMES[n];
        if (n === "NSString" && k === "M") return true;
        if (w === "N" && n === "NSValue") return k === "N";
        return !!w && w === k;
      },
      "respondsToSelector:": function (x, a) { if (x instanceof Obj) return !!find(x.d, a[0], "inst") || !!prop(x.d, a[0]); var t = table(x); return !!t && has(t[0], a[0]) || has(ANY, a[0]); },
      "conformsToProtocol:": function (x, a) { for (var c = x.d; c; c = chain(c)) if (c.prot.indexOf(a[0].n) >= 0) return true; return false; },
      "performSelector:": function (x, a) { return R.msg(x, a[0], []); }, "performSelector:withObject:": function (x, a) { return R.msg(x, a[0], a[0].indexOf(":") < 0 ? [] : [a[1]]); }, "performSelector:withObject:withObject:": function (x, a) { return R.msg(x, a[0], [a[1], a[2]]); },
      "performSelector:withObject:afterDelay:": function (x, a) { var k = a[0] + "", id = setTimeout(function () { quiet(R.msg(x, k, k.indexOf(":") < 0 ? [] : [a[1]])); }, NUMS(a[2]) * 1000); (x.later = x.later || []).push([k, id]); return null; },
      "performSelectorOnMainThread:withObject:waitUntilDone:": function (x, a) { var p = R.msg(x, a[0], a[0].indexOf(":") < 0 ? [] : [a[1]]); return a[2] ? p : (quiet(p), null); }, "performSelectorInBackground:withObject:": function (x, a) { quiet(R.msg(x, a[0], a[0].indexOf(":") < 0 ? [] : [a[1]])); return null; },
      "valueForKey:": function (x, a) { return valueFor(x, a[0]); }, "valueForKeyPath:": async function (x, a) { for (var p = a[0].split("."), i = 0; i < p.length && x != null; i++) x = await valueFor(x, p[i]); return x; }, "setValue:forKey:": function (x, a) { return isDict(x) ? R.atSet(x, a[1], a[0]) : R.set(x, a[1], a[0]); },
      "addObserver:forKeyPath:options:context:": function (x) { warn("watching a value of " + desc(x)); return null; }, "removeObserver:forKeyPath:": function () { return null; }, "removeObserver:forKeyPath:context:": function () { return null; },
      "willChangeValueForKey:": function () { return null; }, "didChangeValueForKey:": function () { return null; },
    };
    delete ANY.isEqual;

    // ---- strings, numbers, lists... ----
    var S = {
      length: function (x) { return x.length; }, UTF8String: function (x) { return x; }, boolValue: function (x) { return /^\s*[+-]?0*([1-9]|[yYtT])/.test(x); }, intValue: function (x) { return parseInt(x, 10) || 0; }, integerValue: function (x) { return parseInt(x, 10) || 0; }, longLongValue: function (x) { return parseInt(x, 10) || 0; }, doubleValue: function (x) { return parseFloat(x) || 0; }, floatValue: function (x) { return parseFloat(x) || 0; }, unsignedIntegerValue: function (x) { return parseInt(x, 10) || 0; },
      "isEqualToString:": function (x, a) { return x === str(a[0]); }, "compare:": function (x, a) { return cmp(x, a[0]); }, "caseInsensitiveCompare:": function (x, a) { return cmp(x.toLowerCase(), str(a[0]).toLowerCase()); }, "localizedCaseInsensitiveCompare:": function (x, a) { return x.localeCompare(str(a[0])); }, "localizedCompare:": function (x, a) { return x.localeCompare(str(a[0])); }, "compare:options:": function (x, a) { return a[1] & 64 ? x.localeCompare(str(a[0]), undefined, { numeric: true }) : a[1] & 1 ? cmp(x.toLowerCase(), str(a[0]).toLowerCase()) : cmp(x, a[0]); },
      "hasPrefix:": function (x, a) { return x.indexOf(str(a[0])) === 0; }, "hasSuffix:": function (x, a) { return x.endsWith(str(a[0])); }, "containsString:": function (x, a) { return x.indexOf(str(a[0])) >= 0; }, "localizedCaseInsensitiveContainsString:": function (x, a) { return x.toLowerCase().indexOf(str(a[0]).toLowerCase()) >= 0; }, "localizedStandardContainsString:": function (x, a) { return x.toLowerCase().indexOf(str(a[0]).toLowerCase()) >= 0; },
      "rangeOfString:": function (x, a) { var i = x.indexOf(str(a[0])); return mk("NSRange", { location: i < 0 ? 9223372036854775807 : i, length: i < 0 ? 0 : str(a[0]).length }); }, "rangeOfString:options:": function (x, a) { var f = str(a[0]), o2 = a[1], i, n = f.length; if (o2 & 1024) { var m = new RegExp(f, o2 & 1 ? "i" : "").exec(x); i = m ? m.index : -1; n = m ? m[0].length : 0; } else { var X = o2 & 1 ? x.toLowerCase() : x, F = o2 & 1 ? f.toLowerCase() : f; i = o2 & 4 ? X.lastIndexOf(F) : X.indexOf(F); } return mk("NSRange", { location: i < 0 ? 9223372036854775807 : i, length: i < 0 ? 0 : n }); },
      "stringByAppendingString:": function (x, a) { return x + str(a[0]); }, "stringByAppendingFormat:": function (x, a) { return x + fmt(a[0], a.slice(1)); }, "stringByAppendingPathComponent:": function (x, a) { return x.replace(/\/$/, "") + "/" + str(a[0]).replace(/^\//, ""); }, "stringByAppendingPathExtension:": function (x, a) { return x + "." + str(a[0]); },
      lastPathComponent: function (x) { return x.replace(/\/+$/, "").split("/").pop(); }, pathExtension: function (x) { var m = /\.([^./]+)$/.exec(x); return m ? m[1] : ""; }, stringByDeletingLastPathComponent: function (x) { return x.replace(/\/?[^/]*\/?$/, "") || (x[0] === "/" ? "/" : ""); }, stringByDeletingPathExtension: function (x) { return x.replace(/\.[^./]+$/, ""); }, pathComponents: function (x) { return (x[0] === "/" ? ["/"] : []).concat(x.split("/").filter(Boolean)); }, isAbsolutePath: function (x) { return x[0] === "/"; }, stringByStandardizingPath: function (x) { return x; }, stringByExpandingTildeInPath: function (x) { return x; }, stringByResolvingSymlinksInPath: function (x) { return x; },
      lowercaseString: function (x) { return x.toLowerCase(); }, uppercaseString: function (x) { return x.toUpperCase(); }, localizedLowercaseString: function (x) { return x.toLowerCase(); }, localizedUppercaseString: function (x) { return x.toUpperCase(); }, capitalizedString: function (x) { return x.replace(/\S+/g, function (w) { return w[0].toUpperCase() + w.slice(1).toLowerCase(); }); },
      "substringFromIndex:": function (x, a) { return x.slice(a[0]); }, "substringToIndex:": function (x, a) { return x.slice(0, a[0]); }, "substringWithRange:": function (x, a) { return x.substr(a[0].location, a[0].length); }, "characterAtIndex:": function (x, a) { return x.charCodeAt(a[0]); },
      "componentsSeparatedByString:": function (x, a) { return x.split(str(a[0])); }, "componentsJoinedByString:": null, "componentsSeparatedByCharactersInSet:": function (x, a) { return x.split(new RegExp(a[0].re)); }, "stringByTrimmingCharactersInSet:": function (x, a) { var r = a[0].re; return x.replace(new RegExp("^(?:" + r + ")+|(?:" + r + ")+$", "g"), ""); }, "rangeOfCharacterFromSet:": function (x, a) { var i = x.search(new RegExp(a[0].re)); return mk("NSRange", { location: i < 0 ? 9223372036854775807 : i, length: i < 0 ? 0 : 1 }); },
      "stringByReplacingOccurrencesOfString:withString:": function (x, a) { return x.split(str(a[0])).join(str(a[1])); }, "stringByReplacingOccurrencesOfString:withString:options:range:": function (x, a) { return a[2] & 1024 ? x.replace(new RegExp(str(a[0]), a[2] & 1 ? "gi" : "g"), str(a[1])) : x.split(str(a[0])).join(str(a[1])); }, "stringByReplacingCharactersInRange:withString:": function (x, a) { return x.slice(0, a[0].location) + str(a[1]) + x.slice(a[0].location + a[0].length); },
      "dataUsingEncoding:": function (x) { return new Bytes(utf8.to(x)); }, "dataUsingEncoding:allowLossyConversion:": function (x) { return new Bytes(utf8.to(x)); }, "lengthOfBytesUsingEncoding:": function (x) { return utf8.to(x).length; }, "cStringUsingEncoding:": function (x) { return x; }, fileSystemRepresentation: function (x) { return x; },
      "stringByAddingPercentEncodingWithAllowedCharacters:": function (x) { return encodeURI(x); }, "stringByAddingPercentEscapesUsingEncoding:": function (x) { return encodeURI(x); }, stringByRemovingPercentEncoding: function (x) { try { return decodeURIComponent(x); } catch (e) { return null; } }, "stringByReplacingPercentEscapesUsingEncoding:": function (x) { return S.stringByRemovingPercentEncoding(x); },
      "writeToFile:atomically:encoding:error:": async function (x, a) { var r = await objc.__ask("call", { target: { "class": "NSFileManager" }, name: "defaultManager", args: [], raw: true }); return native({ ref: r.__ref }, "createFileAtPath:contents:attributes:", [a[0], new Bytes(utf8.to(x)), null]); },
      absoluteString: function (x) { return x; }, "stringByPaddingToLength:withString:startingAtIndex:": function (x, a) { return x.length > a[0] ? x.slice(0, a[0]) : x.padEnd(a[0], str(a[1])); }, stringValue: function (x) { return x; }, string: function (x) { return x; },
    };
    delete S["componentsJoinedByString:"];
    var M = { "appendString:": function (x, a) { x.s += str(a[0]); return null; }, "appendFormat:": function (x, a) { x.s += fmt(a[0], a.slice(1)); return null; }, "setString:": function (x, a) { x.s = str(a[0]); return null; }, "insertString:atIndex:": function (x, a) { x.s = x.s.slice(0, a[1]) + str(a[0]) + x.s.slice(a[1]); return null; }, "deleteCharactersInRange:": function (x, a) { x.s = x.s.slice(0, a[0].location) + x.s.slice(a[0].location + a[0].length); return null; }, "replaceCharactersInRange:withString:": function (x, a) { x.s = x.s.slice(0, a[0].location) + str(a[1]) + x.s.slice(a[0].location + a[0].length); return null; }, "replaceOccurrencesOfString:withString:options:range:": function (x, a) { var n = x.s.split(str(a[0])).length - 1; x.s = x.s.split(str(a[0])).join(str(a[1])); return n; } };
    Object.keys(S).forEach(function (k) { if (!M[k]) M[k] = function (x, a, b) { return S[k](x.s, a, b); }; });
    var N = {
      boolValue: function (x) { return !!x; }, stringValue: function (x) { return desc(x); }, charValue: function (x) { return +x; }, "isEqualToNumber:": function (x, a) { return NUMS(x) === NUMS(a[0]); }, "compare:": function (x, a) { return cmp(x, a[0]); }, objCType: function (x) { return typeof x === "boolean" ? "c" : x % 1 ? "d" : "q"; }, decimalValue: function (x) { return x; }, length: function (x) { return desc(x).length; },
    };
    ["intValue", "integerValue", "longValue", "longLongValue", "unsignedIntValue", "unsignedIntegerValue", "unsignedLongValue", "unsignedLongLongValue", "shortValue", "unsignedShortValue", "unsignedCharValue"].forEach(function (k) { N[k] = function (x) { return R.I(x); }; });
    ["floatValue", "doubleValue"].forEach(function (k) { N[k] = function (x) { return NUMS(x); }; });
    async function blockEach(x, f) { var st = { v: false }; for (var i = 0, l = x.slice(); i < l.length && !st.v; i++) await R.run(f, [l[i], i, st]); return null; }
    async function test(p, v) { if (p && p.t === "NSPredicate") return p.f(v); R.stop("this predicate"); }
    var A = {
      count: function (x) { return x.length; }, firstObject: function (x) { return x.length ? x[0] : null; }, lastObject: function (x) { return x.length ? x[x.length - 1] : null; }, "objectAtIndex:": function (x, a) { return R.at(x, a[0]); }, "objectAtIndexedSubscript:": function (x, a) { return R.at(x, a[0]); },
      "containsObject:": function (x, a) { return x.some(function (y) { return equal(y, a[0]); }); }, "indexOfObject:": function (x, a) { for (var i = 0; i < x.length; i++) if (equal(x[i], a[0])) return i; return 9223372036854775807; }, "arrayByAddingObject:": function (x, a) { return x.concat([a[0]]); }, "arrayByAddingObjectsFromArray:": function (x, a) { return x.concat(a[0] || []); }, "componentsJoinedByString:": function (x, a) { return x.map(function (y) { return desc(y); }).join(str(a[0])); }, "subarrayWithRange:": function (x, a) { return x.slice(a[0].location, a[0].location + a[0].length); }, "isEqualToArray:": function (x, a) { return equal(x, a[0]); }, reverseObjectEnumerator: function (x) { return x.slice().reverse(); }, objectEnumerator: function (x) { return x.slice(); }, allObjects: function (x) { return x; }, array: function (x) { return x; },
      "sortedArrayUsingSelector:": function (x, a) { return sorted(x, function (p, q) { return R.msg(p, a[0], [q]); }); }, "sortedArrayUsingComparator:": function (x, a) { return sorted(x, function (p, q) { return R.run(a[0], [p, q]); }); }, "sortedArrayUsingDescriptors:": function (x, a) { return sorted(x, async function (p, q) { for (var i = 0; i < a[0].length; i++) { var s = a[0][i], c = cmp(await valueFor(p, s.key), await valueFor(q, s.key)); if (c) return s.asc ? c : -c; } return 0; }); },
      "enumerateObjectsUsingBlock:": function (x, a) { return blockEach(x, a[0]); }, "enumerateObjectsWithOptions:usingBlock:": function (x, a) { return blockEach(a[0] & 2 ? x.slice().reverse() : x, a[1]); }, "filteredArrayUsingPredicate:": async function (x, a) { var r = []; for (var i = 0; i < x.length; i++) if (await test(a[0], x[i])) r.push(x[i]); return r; },
      "indexOfObjectPassingTest:": async function (x, a) { for (var i = 0; i < x.length; i++) if (await R.run(a[0], [x[i], i, {}])) return i; return 9223372036854775807; },
      "makeObjectsPerformSelector:": async function (x, a) { for (var i = 0; i < x.length; i++) await R.msg(x[i], a[0], []); return null; }, "firstObjectCommonWithArray:": function (x, a) { return x.filter(function (y) { return a[0].some(function (z) { return equal(y, z); }); })[0] || null; },
      "addObject:": function (x, a) { if (a[0] == null) throw R.thrown(new Exc("NSInvalidArgumentException", "object cannot be nil")); x.push(a[0]); return null; }, "addObjectsFromArray:": function (x, a) { x.push.apply(x, a[0] || []); return null; }, "insertObject:atIndex:": function (x, a) { x.splice(a[1], 0, a[0]); return null; }, "removeObjectAtIndex:": function (x, a) { x.splice(a[0], 1); return null; }, removeAllObjects: function (x) { x.length = 0; return null; }, removeLastObject: function (x) { x.pop(); return null; }, removeFirstObject: function (x) { x.shift(); return null; }, "removeObject:": function (x, a) { for (var i = x.length; i--;) if (equal(x[i], a[0])) x.splice(i, 1); return null; }, "removeObjectsInArray:": function (x, a) { (a[0] || []).forEach(function (y) { A["removeObject:"](x, [y]); }); return null; }, "replaceObjectAtIndex:withObject:": function (x, a) { x[a[0]] = a[1]; return null; }, "setArray:": function (x, a) { x.length = 0; x.push.apply(x, a[0]); return null; }, "removeObjectsInRange:": function (x, a) { x.splice(a[0].location, a[0].length); return null; }, "sortUsingComparator:": async function (x, a) { var r = await A["sortedArrayUsingComparator:"](x, a); x.length = 0; x.push.apply(x, r); return null; }, "sortUsingDescriptors:": async function (x, a) { var r = await A["sortedArrayUsingDescriptors:"](x, a); x.length = 0; x.push.apply(x, r); return null; }, "exchangeObjectAtIndex:withObjectAtIndex:": function (x, a) { var t = x[a[0]]; x[a[0]] = x[a[1]]; x[a[1]] = t; return null; },
      nextObject: function (x) { return x.length ? x.shift() : null; },
    };
    var D = {
      count: function (x) { return Object.keys(x).length; }, allKeys: function (x) { return Object.keys(x); }, allValues: function (x) { return Object.values(x); }, "objectForKey:": function (x, a) { return R.at(x, a[0]); }, "valueForKey:": function (x, a) { return R.at(x, a[0]); }, "objectForKeyedSubscript:": function (x, a) { return R.at(x, a[0]); },
      "setObject:forKey:": function (x, a) { if (a[0] == null) throw R.thrown(new Exc("NSInvalidArgumentException", "object cannot be nil (key: " + a[1] + ")")); x[key(a[1])] = a[0]; return null; }, "setValue:forKey:": function (x, a) { return R.atSet(x, a[1], a[0]).then(function () { return null; }); }, "setObject:forKeyedSubscript:": function (x, a) { return R.atSet(x, a[1], a[0]); }, "removeObjectForKey:": function (x, a) { delete x[key(a[0])]; return null; }, "removeObjectsForKeys:": function (x, a) { a[0].forEach(function (k) { delete x[key(k)]; }); return null; }, removeAllObjects: function (x) { for (var k in x) delete x[k]; return null; }, "addEntriesFromDictionary:": function (x, a) { Object.assign(x, a[0] || {}); return null; }, "setDictionary:": function (x, a) { D.removeAllObjects(x); Object.assign(x, a[0]); return null; },
      "enumerateKeysAndObjectsUsingBlock:": async function (x, a) { var st = { v: false }; for (var k in Object.assign({}, x)) { if (st.v) break; await R.run(a[0], [k, x[k], st]); } return null; }, "isEqualToDictionary:": function (x, a) { return equal(x, a[0]); }, keyEnumerator: function (x) { return Object.keys(x); }, objectEnumerator: function (x) { return Object.values(x); }, "allKeysForObject:": function (x, a) { return Object.keys(x).filter(function (k) { return equal(x[k], a[0]); }); }, "dictionaryWithValuesForKeys:": function (x, a) { var r = {}; a[0].forEach(function (k) { r[k] = R.box(x[k]); }); return r; }, "objectsForKeys:notFoundMarker:": function (x, a) { return a[0].map(function (k) { return has(x, k) ? x[k] : a[1]; }); },
      fileSize: function (x) { return NUMS(x.NSFileSize); },
    };
    var T = { timeIntervalSince1970: function (x) { return +x / 1000; }, timeIntervalSinceNow: function (x) { return (+x - Date.now()) / 1000; }, timeIntervalSinceReferenceDate: function (x) { return +x / 1000 - 978307200; }, "timeIntervalSinceDate:": function (x, a) { return (+x - +a[0]) / 1000; }, "dateByAddingTimeInterval:": function (x, a) { return new Date(+x + NUMS(a[0]) * 1000); }, "compare:": function (x, a) { return cmp(x, a[0]); }, "isEqualToDate:": function (x, a) { return +x === +a[0]; }, "earlierDate:": function (x, a) { return +x < +a[0] ? x : a[0]; }, "laterDate:": function (x, a) { return +x > +a[0] ? x : a[0]; } };
    function pathOf(s) { var m = /^file:\/\/(?:localhost)?(\/[^?#]*)/.exec(s) || /^[\w+.-]+:\/\/[^/?#]*(\/[^?#]*)?/.exec(s); if (m) { try { return decodeURIComponent(m[1] || ""); } catch (e) { return m[1] || ""; } } return s; }
    var UU = {
      absoluteString: function (x) { return x.s[0] === "/" ? "file://" + encodeURI(x.s) : x.s; }, absoluteURL: function (x) { return x; }, relativePath: function (x) { return pathOf(x.s); }, path: function (x) { return pathOf(x.s); }, relativeString: function (x) { return x.s; }, scheme: function (x) { var m = /^([\w+.-]+):/.exec(x.s); return m ? m[1] : x.s[0] === "/" ? "file" : null; }, host: function (x) { var m = /^[\w+.-]+:\/\/(?:[^@/]*@)?([^:/?#]+)/.exec(x.s); return m ? m[1] : null; }, port: function (x) { var m = /^[\w+.-]+:\/\/[^:/?#]+:(\d+)/.exec(x.s); return m ? +m[1] : null; }, query: function (x) { var m = /\?([^#]*)/.exec(x.s); return m ? m[1] : null; }, fragment: function (x) { var m = /#(.*)/.exec(x.s); return m ? m[1] : null; }, isFileURL: function (x) { return /^(file:|\/)/.test(x.s); },
      lastPathComponent: function (x) { return S.lastPathComponent(pathOf(x.s)); }, pathExtension: function (x) { return S.pathExtension(pathOf(x.s)); }, pathComponents: function (x) { return S.pathComponents(pathOf(x.s)); }, URLByDeletingLastPathComponent: function (x) { return new Url(x.s.replace(/[^/]*\/?$/, "")); }, URLByDeletingPathExtension: function (x) { return new Url(x.s.replace(/\.[^./]+$/, "")); }, "URLByAppendingPathComponent:": function (x, a) { return new Url(x.s.replace(/\/$/, "") + "/" + (/^file:|:\/\//.test(x.s) ? encodeURI(str(a[0])) : str(a[0]))); }, "URLByAppendingPathComponent:isDirectory:": function (x, a) { return UU["URLByAppendingPathComponent:"](x, a); }, "URLByAppendingPathExtension:": function (x, a) { return new Url(x.s + "." + str(a[0])); }, URLByStandardizingPath: function (x) { return x; }, URLByResolvingSymlinksInPath: function (x) { return x; }, "isEqualToString:": function (x, a) { return x.s === str(a[0]); }, length: function (x) { return x.s.length; }, fileSystemRepresentation: function (x) { return pathOf(x.s); },
    };
    ["startAccessingSecurityScopedResource", "stopAccessingSecurityScopedResource", "getResourceValue:forKey:error:", "setResourceValue:forKey:error:", "resourceValuesForKeys:error:", "checkResourceIsReachableAndReturnError:", "bookmarkDataWithOptions:includingResourceValuesForKeys:relativeToURL:error:"].forEach(function (s) {
      UU[s] = async function (x, a) {
        // The phone's own object is kept, so what it was given stays with it.
        var u = x.r || (x.r = await objc.__ask("call", { target: { "class": "NSURL" }, name: /^(file:|\/)/.test(x.s) ? "fileURLWithPath:" : "URLWithString:", args: [/^(file:|\/)/.test(x.s) ? pathOf(x.s) : x.s], raw: true }));
        if (s.indexOf("getResourceValue") === 0) { var g = await native({ ref: u.__ref }, "resourceValuesForKeys:error:", [[a[1]], null]); if (a[0]) a[0].v = g ? R.X(await R.at(g, a[1])) || null : null; return !!g; }
        return native({ ref: u.__ref }, s, a);
      };
    });
    var B = {
      length: function (x) { return x.b.length; }, "base64EncodedStringWithOptions:": function (x, a) { var t = b64(x.b); return a[0] & 1 ? t.replace(/(.{64})/g, "$1\r\n") : a[0] & 2 ? t.replace(/(.{76})/g, "$1\r\n") : t; }, "base64EncodedDataWithOptions:": function (x) { return new Bytes(utf8.to(b64(x.b))); }, "appendData:": function (x, a) { var n = new Uint8Array(x.b.length + a[0].b.length); n.set(x.b); n.set(a[0].b, x.b.length); x.b = n; return null; }, "subdataWithRange:": function (x, a) { return new Bytes(x.b.slice(a[0].location, a[0].location + a[0].length)); }, "isEqualToData:": function (x, a) { return b64(x.b) === b64(a[0].b); },
      "writeToFile:atomically:": async function (x, a) { return native({ ref: (await fm()).__ref }, "createFileAtPath:contents:attributes:", [a[0], x, null]); }, "writeToFile:options:error:": function (x, a) { return B["writeToFile:atomically:"](x, a); }, "writeToURL:atomically:": function (x, a) { return B["writeToFile:atomically:"](x, [pathOf(str(a[0]))]); }, "writeToURL:options:error:": function (x, a) { return B["writeToURL:atomically:"](x, a); },
    };
    function fm() { return objc.__ask("call", { target: { "class": "NSFileManager" }, name: "defaultManager", args: [], raw: true }); }
    var E = { domain: function (x) { return x.domain; }, code: function (x) { return x.code; }, userInfo: function (x) { return x.userInfo; }, localizedDescription: function (x) { return x.userInfo.NSLocalizedDescription || "The operation couldn’t be completed. (" + x.domain + " error " + x.code + ".)"; }, localizedFailureReason: function (x) { return x.userInfo.NSLocalizedFailureReason || null; }, localizedRecoverySuggestion: function (x) { return x.userInfo.NSLocalizedRecoverySuggestion || null; } };
    var Z = { count: function (x) { return x.size; }, allObjects: function (x) { return Array.from(x); }, anyObject: function (x) { return x.size ? x.values().next().value : null; }, "containsObject:": function (x, a) { return x.has(a[0]) || Array.from(x).some(function (y) { return equal(y, a[0]); }); }, "addObject:": function (x, a) { if (!Z["containsObject:"](x, a)) x.add(a[0]); return null; }, "removeObject:": function (x, a) { Array.from(x).forEach(function (y) { if (equal(y, a[0])) x.delete(y); }); return null; }, removeAllObjects: function (x) { x.clear(); return null; }, "addObjectsFromArray:": function (x, a) { a[0].forEach(function (y) { Z["addObject:"](x, [y]); }); return null; }, "enumerateObjectsUsingBlock:": function (x, a) { return blockEach(Array.from(x), a[0]); }, "setByAddingObject:": function (x, a) { return new Set(x).add(a[0]); }, "unionSet:": function (x, a) { a[0].forEach(function (y) { x.add(y); }); return null; } };
    var XX = { name: function (x) { return x.name; }, reason: function (x) { return x.reason; }, userInfo: function (x) { return x.userInfo; }, callStackSymbols: function () { return []; }, raise: function (x) { throw R.thrown(x); } };
    var TB = { S: [S, "NSString"], M: [M, "NSString"], N: [N, "NSNumber"], A: [A, "NSArray"], D: [D, "NSDictionary"], T: [T, "NSDate"], U: [UU, "NSURL"], B: [B, "NSData"], 0: [{}, "NSNull"], E: [E, "NSError"], Z: [Z, "NSSet"], X: [XX, "NSException"] };
    var OBJ = {};
    function table(x) { if (x instanceof JsObj) return [OBJ[x.t] || {}, x.t]; if (x instanceof Queue) return [OBJ.queue, "OS_dispatch_queue"]; return TB[kind(x)] || null; }

    // ---- small stand-ins ----
    OBJ.queue = { "addOperationWithBlock:": function (x, a) { later(a[0]); return null; }, "setMaxConcurrentOperationCount:": function () { return null; }, "setName:": function () { return null; }, "setQualityOfService:": function () { return null; }, cancelAllOperations: function () { return null; }, "addOperation:": function (x, a) { quiet(R.msg(a[0], "start", [])); return null; }, underlyingQueue: function (x) { return x; } };
    var MAINQ = new Queue("main"), BACKQ = new Queue("back");
    function later(f, ms) { var id = setTimeout(function () { quiet(R.run(f, [])); }, ms || 0); return id; }
    var BRIDGE = new JsObj("bridge", {});
    var EMITTER = { "sendAppEventWithName:body:": function (x, a) { o.emit(null, str(a[0]), toJS(a[1])); return null; } };
    EMITTER["sendDeviceEventWithName:body:"] = EMITTER["sendAppEventWithName:body:"]; EMITTER["sendInputEventWithName:body:"] = EMITTER["sendAppEventWithName:body:"];
    OBJ.bridge = Object.assign({ eventDispatcher: function (x) { return x; }, uiManager: function (x) { return x; }, valid: function () { return true; }, isValid: function () { return true; }, "enqueueJSCall:args:": function (x, a) { var l = toJS(a[1]) || []; if (/emit$/.test(a[0])) o.emit(null, l[0], l[1]); return null; }, "enqueueJSCall:method:args:completion:": function (x, a) { var l = toJS(a[2]) || []; if (a[1] === "emit") o.emit(null, l[0], l[1]); return null; }, "moduleForClass:": function (x, a) { return instance(a[0].n); }, "moduleForName:": function (x, a) { var n = str(a[0]); for (var k in known) if (known[k].module === n) return instance(known[k].n); return null; }, "moduleForName:lazilyLoadIfNecessary:": function (x, a) { return OBJ.bridge["moduleForName:"](x, a); }, launchOptions: function () { return null; }, reload: function () { if (o.reload) o.reload(); return null; }, "reloadWithReason:": function () { return OBJ.bridge.reload(); }, bundleURL: function () { return new Url("file:///"); }, isLoading: function () { return false; }, "addUIBlock:": function () { return R.stop("a part that works on React Native's own views"); }, "viewForReactTag:": function () { return R.stop("a part that works on React Native's own views"); }, sharedSettings: function (x) { return x; } }, EMITTER);
    OBJ.charset = { invertedSet: function (x) { return new JsObj("charset", { re: "[^" + x.set + "]", set: "^" + x.set }); }, "addCharactersInString:": function (x, a) { x.set += str(a[0]).replace(/[\]\\^-]/g, "\\$&"); x.re = "[" + x.set + "]"; return null; }, "removeCharactersInString:": function () { return null; }, "characterIsMember:": function (x, a) { return new RegExp(x.re).test(String.fromCharCode(a[0])); } };
    function cset(s) { return function () { return new JsObj("charset", { set: s, re: "[" + s + "]" }); }; }
    OBJ.sort = { key: function (x) { return x.key; }, ascending: function (x) { return x.asc; } };
    OBJ.timer = { invalidate: function (x) { clearInterval(x.id); clearTimeout(x.id); x.on = false; return null; }, isValid: function (x) { return x.on; }, valid: function (x) { return x.on; }, fire: function (x) { return x.go(); }, userInfo: function (x) { return x.info; }, "setTolerance:": function () { return null; }, "addToRunLoop:forMode:": function (x) { x.start(); return null; }, "removeFromRunLoop:forMode:": function (x) { return OBJ.timer.invalidate(x); }, "setPaused:": function (x, a) { a[0] ? OBJ.timer.invalidate(x) : x.start(); return null; }, isPaused: function (x) { return !x.on; }, paused: function (x) { return !x.on; }, "setPreferredFramesPerSecond:": function () { return null; }, timestamp: function () { return performance.now() / 1000; }, duration: function () { return 1 / 60; }, timeInterval: function (x) { return x.ms / 1000; } };
    function timer(sec, rep, go, wait) { var t = new JsObj("timer", { on: false, ms: Math.max(NUMS(sec) * 1000, 1) }); t.go = function () { return quiet(go(t)); }; t.start = function () { if (t.on) return; t.on = true; t.id = rep ? setInterval(t.go, t.ms) : setTimeout(function () { t.on = false; t.go(); }, t.ms); }; if (!wait) t.start(); return t; }
    OBJ.runloop = { "addTimer:forMode:": function (x, a) { a[0].start(); return null; }, runMode: function () { return null; }, "runMode:beforeDate:": async function () { await new Promise(function (r) { setTimeout(r, 10); }); return true; }, "runUntilDate:": async function (x, a) { await new Promise(function (r) { setTimeout(r, Math.max(0, +a[0] - Date.now())); }); return null; } };
    OBJ.regex = {
      "matchesInString:options:range:": function (x, a) { return Array.from(str(a[0]).matchAll(new RegExp(x.p, x.f))).map(match); }, "firstMatchInString:options:range:": function (x, a) { var m = OBJ.regex["matchesInString:options:range:"](x, a); return m[0] || null; }, "numberOfMatchesInString:options:range:": function (x, a) { return OBJ.regex["matchesInString:options:range:"](x, a).length; }, "stringByReplacingMatchesInString:options:range:withTemplate:": function (x, a) { return str(a[0]).replace(new RegExp(x.p, x.f), str(a[3])); },
    };
    function match(m) { return new JsObj("match", { m: m }); }
    OBJ.match = { range: function (x) { return mk("NSRange", { location: x.m.index, length: x.m[0].length }); }, numberOfRanges: function (x) { return x.m.length; }, "rangeAtIndex:": function (x, a) { var g = x.m[a[0]]; return mk("NSRange", g === undefined ? { location: 9223372036854775807, length: 0 } : { location: x.m.index + x.m[0].indexOf(g), length: g.length }); } };
    OBJ.lock = { lock: function (x) { if (!x.on) { x.on = true; return null; } return new Promise(function (r) { x.w.push(r); }).then(function () { return null; }); }, unlock: function (x) { var n = x.w.shift(); if (n) n(); else x.on = false; return null; }, tryLock: function (x) { if (x.on) return false; x.on = true; return true; } };
    OBJ.Protocol = {};
    OBJ.indexset = { count: function (x) { return x.l.length; }, "addIndex:": function (x, a) { x.l.push(a[0]); return null; }, "containsIndex:": function (x, a) { return x.l.indexOf(a[0]) >= 0; }, "enumerateIndexesUsingBlock:": function (x, a) { return blockEach(x.l, a[0]); } };

    function str1(a) { return str(a[0]) == null ? null : str(a[0]); }
    function list(a) { return a.filter(function (x) { return x != null; }); }
    function pairs(a) { var d = {}; for (var i = 0; i + 1 < a.length && a[i] != null; i += 2) d[key(a[i + 1])] = a[i]; return d; }
    function json(d) { try { return plain(JSON.parse(utf8.from(d.b))); } catch (e) { throw new Err("NSCocoaErrorDomain", 3840, { NSLocalizedDescription: "The data couldn’t be read because it isn’t in the correct format." }); } }
    async function bytesOf(d) { return d instanceof Bytes ? d : isRef(d) ? new Bytes(unb64(await objc.__ask("call", { target: { ref: d.__ref }, name: "base64EncodedStringWithOptions:", args: [0] }))) : d; }
    var STAT = {
      NSString: { string: function () { return ""; }, "stringWithFormat:": function (a) { return fmt(a[0], a.slice(1)); }, "stringWithString:": str1, "stringWithUTF8String:": str1, "stringWithCString:encoding:": str1, "localizedStringWithFormat:": function (a) { return fmt(a[0], a.slice(1)); }, "pathWithComponents:": function (a) { return a[0].join("/").replace(/^\/\//, "/"); }, "stringWithContentsOfFile:encoding:error:": async function (a) { var d = await native({ "class": "NSData" }, "dataWithContentsOfFile:", [a[0]]); if (d == null) throw new Err("NSCocoaErrorDomain", 260, { NSLocalizedDescription: "The file couldn’t be opened because there is no such file." }); return utf8.from((await bytesOf(d)).b); }, "stringWithContentsOfURL:encoding:error:": function (a) { return STAT.NSString["stringWithContentsOfFile:encoding:error:"]([pathOf(str(a[0]))]); } },
      NSNumber: {}, NSNull: { "null": function () { return NUL; } },
      NSArray: { array: function () { return []; }, "arrayWithObjects:": function (a) { return list(a); }, "arrayWithObject:": function (a) { return [a[0]]; }, "arrayWithArray:": function (a) { return (a[0] || []).slice(); }, "arrayWithCapacity:": function () { return []; } },
      NSDictionary: { dictionary: function () { return {}; }, "dictionaryWithObjectsAndKeys:": pairs, "dictionaryWithObject:forKey:": function (a) { return R.dict([[a[1], a[0]]]); }, "dictionaryWithDictionary:": function (a) { return Object.assign({}, a[0]); }, "dictionaryWithCapacity:": function () { return {}; }, "dictionaryWithObjects:forKeys:": function (a) { return R.dict(a[1].map(function (k, i) { return [k, a[0][i]]; })); } },
      NSSet: { set: function () { return new Set(); }, "setWithArray:": function (a) { return new Set(a[0]); }, "setWithObjects:": function (a) { return new Set(list(a)); }, "setWithObject:": function (a) { return new Set([a[0]]); }, "setWithCapacity:": function () { return new Set(); }, "setWithSet:": function (a) { return new Set(a[0]); } },
      NSDate: { date: function () { return new Date(); }, now: function () { return new Date(); }, "dateWithTimeIntervalSince1970:": function (a) { return new Date(NUMS(a[0]) * 1000); }, "dateWithTimeIntervalSinceNow:": function (a) { return new Date(Date.now() + NUMS(a[0]) * 1000); }, "dateWithTimeInterval:sinceDate:": function (a) { return new Date(+a[1] + NUMS(a[0]) * 1000); }, "dateWithTimeIntervalSinceReferenceDate:": function (a) { return new Date((NUMS(a[0]) + 978307200) * 1000); }, timeIntervalSinceReferenceDate: function () { return Date.now() / 1000 - 978307200; }, distantFuture: function () { return new Date(64092211200000); }, distantPast: function () { return new Date(-62135769600000); } },
      NSURL: { "URLWithString:": function (a) { var s = str(a[0]); return s == null || /[\s]/.test(s) || s === "" ? null : new Url(s); }, "fileURLWithPath:": function (a) { return new Url("file://" + encodeURI(str(a[0]))); }, "fileURLWithPath:isDirectory:": function (a) { return new Url("file://" + encodeURI(str(a[0])) + (a[1] && !/\/$/.test(str(a[0])) ? "/" : "")); }, "URLWithString:relativeToURL:": function (a) { try { return new Url(new URL(str(a[0]), str(a[1])).href); } catch (e) { return new Url(str(a[0])); } } },
      NSError: { "errorWithDomain:code:userInfo:": function (a) { return new Err(a[0], R.I(a[1]), a[2] || {}); } }, NSException: { "exceptionWithName:reason:userInfo:": function (a) { return new Exc(a[0], a[1], a[2]); }, "raise:format:": function (a) { throw R.thrown(new Exc(a[0], fmt(a[1], a.slice(2)))); } },
      NSJSONSerialization: { "dataWithJSONObject:options:error:": function (a) { return new Bytes(utf8.to(JSON.stringify(toJS(a[0]), null, a[1] & 1 ? 2 : undefined))); }, "JSONObjectWithData:options:error:": async function (a) { return json(await bytesOf(a[0])); }, "isValidJSONObject:": function (a) { return isDict(a[0]) || Array.isArray(a[0]); } },
      NSData: { data: function () { return new Bytes(new Uint8Array(0)); }, "dataWithData:": function (a) { return a[0]; } },
      NSCharacterSet: { whitespaceCharacterSet: cset(" \\t"), whitespaceAndNewlineCharacterSet: cset("\\s"), newlineCharacterSet: cset("\\n\\r"), decimalDigitCharacterSet: cset("0-9"), alphanumericCharacterSet: cset("A-Za-z0-9\\u00c0-\\uffff"), letterCharacterSet: cset("A-Za-z\\u00c0-\\uffff"), punctuationCharacterSet: cset("!-\\/:-@\\[-\`{-~"), URLQueryAllowedCharacterSet: cset("A-Za-z0-9"), URLPathAllowedCharacterSet: cset("A-Za-z0-9"), URLHostAllowedCharacterSet: cset("A-Za-z0-9"), URLFragmentAllowedCharacterSet: cset("A-Za-z0-9"), "characterSetWithCharactersInString:": function (a) { return cset(str(a[0]).replace(/[\]\\^-]/g, "\\$&"))(); } },
      NSSortDescriptor: { "sortDescriptorWithKey:ascending:": function (a) { return new JsObj("sort", { key: str(a[0]), asc: !!a[1], ref: function () { return objc.__ask("call", { target: { "class": "NSSortDescriptor" }, name: "sortDescriptorWithKey:ascending:", args: [str(a[0]), !!a[1]], raw: true }); } }); } },
      NSPredicate: { "predicateWithBlock:": function (a) { return new JsObj("NSPredicate", { f: function (v) { return R.run(a[0], [v, null]); } }); } },
      NSTimer: { "scheduledTimerWithTimeInterval:repeats:block:": function (a) { return timer(a[0], a[1], function (t) { return R.run(a[2], [t]); }); }, "timerWithTimeInterval:repeats:block:": function (a) { return timer(a[0], a[1], function (t) { return R.run(a[2], [t]); }, true); }, "scheduledTimerWithTimeInterval:target:selector:userInfo:repeats:": function (a) { var t = timer(a[0], a[4], function (t2) { return R.msg(a[1], a[2], a[2].indexOf(":") < 0 ? [] : [t2]); }); t.info = a[3]; return t; }, "timerWithTimeInterval:target:selector:userInfo:repeats:": function (a) { var t = timer(a[0], a[4], function (t2) { return R.msg(a[1], a[2], a[2].indexOf(":") < 0 ? [] : [t2]); }, true); t.info = a[3]; return t; } },
      CADisplayLink: { "displayLinkWithTarget:selector:": function (a) { return timer(1 / 60, true, function (t) { return R.msg(a[0], a[1], a[1].indexOf(":") < 0 ? [] : [t]); }, true); } },
      NSRunLoop: { currentRunLoop: function () { return new JsObj("runloop", {}); }, mainRunLoop: function () { return new JsObj("runloop", {}); } },
      NSThread: { isMainThread: function () { return true; }, "sleepForTimeInterval:": async function (a) { await new Promise(function (r) { setTimeout(r, NUMS(a[0]) * 1000); }); return null; }, callStackSymbols: function () { return []; }, mainThread: function () { return MAINQ; }, currentThread: function () { return MAINQ; } },
      NSOperationQueue: { mainQueue: function () { return MAINQ; }, currentQueue: function () { return MAINQ; } },
      NSRegularExpression: { "regularExpressionWithPattern:options:error:": function (a) { return new JsObj("regex", { p: str(a[0]), f: "g" + (a[1] & 1 ? "i" : "") + (a[1] & 8 ? "s" : "") + (a[1] & 16 ? "m" : "") }); } },
      NSValue: { "valueWithCGRect:": function (a) { return a[0]; }, "valueWithCGSize:": function (a) { return a[0]; }, "valueWithCGPoint:": function (a) { return a[0]; }, "valueWithRange:": function (a) { return a[0]; }, "valueWithNonretainedObject:": function (a) { return a[0]; } },
      NSMutableIndexSet: { indexSet: function () { return new JsObj("indexset", { l: [] }); } },
      NSAssertionHandler: { currentHandler: function () { return null; } },
      NSObject: { "cancelPreviousPerformRequestsWithTarget:selector:object:": function (a) { ((a[0] && a[0].later) || []).forEach(function (l) { if (l[0] === a[1]) clearTimeout(l[1]); }); return null; }, "cancelPreviousPerformRequestsWithTarget:": function (a) { ((a[0] && a[0].later) || []).forEach(function (l) { clearTimeout(l[1]); }); return null; } },
    };
    ["Int", "Integer", "Long", "LongLong", "UnsignedInt", "UnsignedInteger", "UnsignedLong", "UnsignedLongLong", "Short", "Char", "UnsignedShort", "UnsignedChar"].forEach(function (k) { STAT.NSNumber["numberWith" + k + ":"] = function (a) { return R.I(a[0]); }; });
    ["Float", "Double"].forEach(function (k) { STAT.NSNumber["numberWith" + k + ":"] = function (a) { return NUMS(a[0]); }; });
    STAT.NSNumber["numberWithBool:"] = function (a) { return R.T(a[0]); };
    STAT.NSMutableString = Object.assign({}, STAT.NSString, { string: function () { return new MStr(""); }, "stringWithFormat:": function (a) { return new MStr(fmt(a[0], a.slice(1))); }, "stringWithString:": function (a) { return new MStr(str(a[0])); }, "stringWithCapacity:": function () { return new MStr(""); } });
    STAT.NSMutableArray = STAT.NSArray; STAT.NSMutableDictionary = STAT.NSDictionary; STAT.NSMutableSet = STAT.NSSet; STAT.NSMutableData = STAT.NSData; STAT.NSOrderedSet = STAT.NSSet; STAT.NSMutableOrderedSet = STAT.NSSet; STAT.NSMutableCharacterSet = STAT.NSCharacterSet;
    // [[X alloc] init...] of the classes above; undefined: ask the phone.
    function copyOf(n) { return function (sel, a) { if (sel === "init" || /^initWithCapacity:/.test(sel)) return ({ A: function () { return []; }, D: function () { return {}; }, Z: function () { return new Set(); }, M: function () { return new MStr(""); }, S: function () { return ""; }, B: function () { return new Bytes(new Uint8Array(0)); } })[n](); var f = sel.replace(/^initWith/, function () { return { A: "arrayWith", D: "dictionaryWith", Z: "setWith", M: "stringWith", S: "stringWith", B: "dataWith" }[n]; }), t = STAT[{ A: "NSArray", D: "NSDictionary", Z: "NSSet", M: "NSMutableString", S: "NSString", B: "NSData" }[n]]; return has(t, f) ? t[f](a) : undefined; }; }
    var NEW = {
      NSArray: copyOf("A"), NSMutableArray: copyOf("A"), NSDictionary: copyOf("D"), NSMutableDictionary: copyOf("D"), NSSet: copyOf("Z"), NSMutableSet: copyOf("Z"), NSOrderedSet: copyOf("Z"),
      NSString: function (sel, a) { if (sel === "initWithData:encoding:") return bytesOf(a[0]).then(function (d) { return d == null ? null : utf8.from(d.b); }); if (sel === "initWithFormat:arguments:") return fmt(a[0], a[1] || []); return copyOf("S")(sel, a); },
      NSMutableString: copyOf("M"),
      NSData: function (sel, a) { if (sel === "initWithBase64EncodedString:options:") { try { return new Bytes(unb64(str(a[0]).replace(/\s/g, ""))); } catch (e) { return null; } } return copyOf("B")(sel, a); },
      NSNumber: function (sel, a) { var f = sel.replace(/^init/, "number"); return has(STAT.NSNumber, f) ? STAT.NSNumber[f](a) : undefined; },
      NSDate: function (sel, a) { if (sel === "init") return new Date(); var f = sel.replace(/^init/, "date"); return has(STAT.NSDate, f) ? STAT.NSDate[f](a) : undefined; },
      NSURL: function (sel, a) { return sel === "initWithString:" ? STAT.NSURL["URLWithString:"](a) : sel === "initFileURLWithPath:" ? STAT.NSURL["fileURLWithPath:"](a) : undefined; },
      NSError: function (sel, a) { return sel === "initWithDomain:code:userInfo:" ? new Err(a[0], R.I(a[1]), a[2] || {}) : undefined; },
      NSException: function (sel, a) { return new Exc(a[0], a[1], a[2]); },
      NSRegularExpression: function (sel, a) { return STAT.NSRegularExpression["regularExpressionWithPattern:options:error:"](a); },
      NSSortDescriptor: function (sel, a) { return STAT.NSSortDescriptor["sortDescriptorWithKey:ascending:"](a); },
      NSOperationQueue: function () { return new Queue("ops"); }, NSMutableIndexSet: function () { return new JsObj("indexset", { l: [] }); },
      NSObject: function () { return new JsObj("NSObject", {}); }, NSMutableCharacterSet: function () { return cset("")(); },
      NSLock: function () { return new JsObj("lock", { w: [] }); }, NSRecursiveLock: function () { return new JsObj("lock", { w: [] }); },
    };
    OBJ.NSObject = {}; OBJ.NSPredicate = {};
    // Colors and the like: RCTConvert, from what JavaScript gave.
    async function conv(sel, a) {
      var n = sel.replace(/:$/, ""), v = a[0];
      if (/^(NSArray|NSDictionary|id|NSNumber|NSString|NSStringArray|NSNumberArray|NSDictionaryArray|NSObjectArray|NSArrayArray)$/.test(n)) return v == null || v === NUL ? null : n === "NSString" ? (str(v) == null ? desc(v) : str(v)) : n === "NSNumber" ? (typeof v === "string" ? parseFloat(v) : v) : v;
      if (n === "BOOL") return R.T(v === "false" ? false : v); if (/^(NSInteger|NSUInteger|int|int64_t|uint64_t)$/.test(n)) return R.I(v); if (/^(CGFloat|double|float|NSTimeInterval)$/.test(n)) return NUMS(v) / (n === "NSTimeInterval" ? 1000 : 1);
      if (n === "NSDate") return v == null ? null : new Date(typeof v === "string" ? Date.parse(v) : NUMS(v)); if (n === "NSURL") return v == null ? null : new Url(str(isDict(v) ? v.uri : v) || ""); if (n === "NSData") return v == null ? null : new Bytes(utf8.to(str(v)));
      if (n === "CGSize" || n === "CGPoint") return Array.isArray(v) ? R.st(n, Object.assign({}, v)) : mk(n, v); if (n === "CGRect") return v ? R.st(n, { origin: mk("CGPoint", { x: v.x, y: v.y }), size: mk("CGSize", { width: v.width, height: v.height }) }) : mk(n); if (n === "UIEdgeInsets") return mk(n, v);
      if (n === "UIColor" || n === "CGColor") return v == null ? null : color(v);
      if (n === "UIImage") { var u = str(isDict(v) ? v.uri : v); if (!u) return null; var d = /^data:/.test(u) ? new Bytes(unb64(u.split(",")[1])) : null; return d ? native({ "class": "UIImage" }, "imageWithData:", [d]) : native({ "class": "UIImage" }, "imageWithContentsOfFile:", [pathOf(u)]); }
      return v;
    }
    async function color(v) { var c; if (typeof v === "number") c = [(v >>> 16) & 255, (v >>> 8) & 255, v & 255, (v >>> 24) / 255]; else { var m = /^#?([0-9a-f]{3,8})$/i.exec(str(v) || ""), h = m && m[1]; if (h && h.length < 5) h = h.replace(/./g, "$&$&"); c = h ? [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length > 6 ? parseInt(h.slice(6, 8), 16) / 255 : 1] : (/[\d.]+/.test(v) && String(v).match(/[\d.]+/g).map(Number)) || [0, 0, 0, 1]; if (c.length < 4) c[3] = 1; } return native({ "class": "UIColor" }, "colorWithRed:green:blue:alpha:", [c[0] / 255, c[1] / 255, c[2] / 255, c[3]]); }

    // ---- C functions ----
    var F = {
      NSLog: function (a) { if (o.log) o.log(fmt(a[0], a.slice(1))); return null; }, dispatch_async: function (a) { later(a[1]); return null; }, dispatch_sync: function (a) { return R.run(a[1], []); }, dispatch_barrier_async: function (a) { later(a[1]); return null; }, dispatch_after: function (a) { later(a[2], Math.max(0, a[0])); return null; }, dispatch_time: function (a) { return a[1] / 1e6; }, dispatch_walltime: function (a) { return a[1] / 1e6; }, dispatch_once: async function (a) { if (!a[0].v) { a[0].v = 1; await R.run(a[1], []); } return null; },
      dispatch_get_main_queue: function () { return MAINQ; }, dispatch_get_global_queue: function () { return BACKQ; }, dispatch_queue_create: function (a) { return new Queue(a[0]); }, dispatch_queue_attr_make_with_qos_class: function () { return null; }, dispatch_queue_set_specific: function () { return null; }, dispatch_get_current_queue: function () { return MAINQ; }, dispatch_queue_get_label: function (a) { return a[0] ? a[0].n : ""; },
      dispatch_semaphore_create: function (a) { return new Sem(a[0]); }, dispatch_semaphore_signal: function (a) { var w = a[0].w.shift(); if (w) w(0); else a[0].n++; return 0; }, dispatch_semaphore_wait: function (a) { var s = a[0]; if (s.n > 0) { s.n--; return 0; } return new Promise(function (r) { s.w.push(r); if (typeof a[1] === "number" && a[1] < 1e9) setTimeout(function () { var i = s.w.indexOf(r); if (i >= 0) { s.w.splice(i, 1); r(1); } }, a[1]); }); },
      dispatch_group_create: function () { return new Group(); }, dispatch_group_enter: function (a) { a[0].n++; return null; }, dispatch_group_leave: function (a) { if (--a[0].n <= 0) a[0].w.splice(0).forEach(function (f) { f(); }); return null; }, dispatch_group_notify: function (a) { if (a[0].n <= 0) later(a[2]); else a[0].w.push(function () { later(a[2]); }); return null; }, dispatch_group_wait: function (a) { return a[0].n <= 0 ? 0 : new Promise(function (r) { a[0].w.push(function () { r(0); }); }); }, dispatch_group_async: function (a) { var g = a[0]; g.n++; setTimeout(function () { quiet(R.run(a[2], [])).then(function () { F.dispatch_group_leave([g]); }); }, 0); return null; },
      MIN: function (a) { return Math.min(NUMS(a[0]), NUMS(a[1])); }, MAX: function (a) { return Math.max(NUMS(a[0]), NUMS(a[1])); }, ABS: function (a) { return Math.abs(NUMS(a[0])); }, arc4random_uniform: function (a) { return Math.floor(Math.random() * a[0]); }, arc4random: function () { return Math.floor(Math.random() * 4294967296); }, rand: function () { return Math.floor(Math.random() * 2147483647); }, isnan: function (a) { return a[0] !== a[0]; }, isinf: function (a) { return Math.abs(a[0]) === Infinity; }, isfinite: function (a) { return isFinite(a[0]); }, fmod: function (a) { return a[0] % a[1]; }, round: function (a) { var x = NUMS(a[0]); return Math.sign(x) * Math.round(Math.abs(x)); }, strcmp: function (a) { return cmp(a[0], a[1]); }, strlen: function (a) { return utf8.to(a[0]).length; }, time: function () { return Math.floor(Date.now() / 1000); }, usleep: async function (a) { await new Promise(function (r) { setTimeout(r, a[0] / 1000); }); return 0; }, sleep: async function (a) { await new Promise(function (r) { setTimeout(r, a[0] * 1000); }); return 0; },
      CGRectMake: function (a) { return R.st("CGRect", { origin: mk("CGPoint", { x: NUMS(a[0]), y: NUMS(a[1]) }), size: mk("CGSize", { width: NUMS(a[2]), height: NUMS(a[3]) }) }); }, CGPointMake: function (a) { return mk("CGPoint", { x: NUMS(a[0]), y: NUMS(a[1]) }); }, CGSizeMake: function (a) { return mk("CGSize", { width: NUMS(a[0]), height: NUMS(a[1]) }); }, NSMakeRange: function (a) { return mk("NSRange", { location: NUMS(a[0]), length: NUMS(a[1]) }); }, UIEdgeInsetsMake: function (a) { return R.st("UIEdgeInsets", Object.assign({}, a)); }, CLLocationCoordinate2DMake: function (a) { return R.st("CLLocationCoordinate2D", Object.assign({}, a)); }, UIOffsetMake: function (a) { return R.st("UIOffset", Object.assign({}, a)); },
      CLLocationCoordinate2DIsValid: function (a) { return Math.abs(a[0].latitude) <= 90 && Math.abs(a[0].longitude) <= 180; }, CGRectGetWidth: function (a) { return a[0].size.width; }, CGRectGetHeight: function (a) { return a[0].size.height; }, CGRectGetMinX: function (a) { return a[0].origin.x; }, CGRectGetMinY: function (a) { return a[0].origin.y; }, CGRectGetMaxX: function (a) { return a[0].origin.x + a[0].size.width; }, CGRectGetMaxY: function (a) { return a[0].origin.y + a[0].size.height; }, CGRectGetMidX: function (a) { return a[0].origin.x + a[0].size.width / 2; }, CGRectGetMidY: function (a) { return a[0].origin.y + a[0].size.height / 2; }, CGRectInset: function (a) { var r = a[0]; return F.CGRectMake([r.origin.x + a[1], r.origin.y + a[2], r.size.width - 2 * a[1], r.size.height - 2 * a[2]]); }, CGRectOffset: function (a) { var r = a[0]; return F.CGRectMake([r.origin.x + a[1], r.origin.y + a[2], r.size.width, r.size.height]); }, CGRectIsEmpty: function (a) { return !(a[0].size.width > 0 && a[0].size.height > 0); }, CGRectIsNull: function (a) { return a[0].origin.x === Infinity; }, CGSizeEqualToSize: function (a) { return a[0].width === a[1].width && a[0].height === a[1].height; }, CGPointEqualToPoint: function (a) { return a[0].x === a[1].x && a[0].y === a[1].y; }, CGRectEqualToRect: function (a) { return JSON.stringify(a[0]) === JSON.stringify(a[1]); }, CGRectContainsPoint: function (a) { var r = a[0], p = a[1]; return p.x >= r.origin.x && p.y >= r.origin.y && p.x < r.origin.x + r.size.width && p.y < r.origin.y + r.size.height; }, CGRectIntegral: function (a) { return a[0]; },
      CGAffineTransformMakeScale: function (a) { return mk("CGAffineTransform", { a: a[0], d: a[1] }); }, CGAffineTransformMakeTranslation: function (a) { return mk("CGAffineTransform", { tx: a[0], ty: a[1] }); }, CGAffineTransformMakeRotation: function (a) { var c = Math.cos(a[0]), s = Math.sin(a[0]); return mk("CGAffineTransform", { a: c, b: s, c: -s, d: c }); }, CGAffineTransformMake: function (a) { return R.st("CGAffineTransform", Object.assign({}, a)); }, CGAffineTransformConcat: function (a) { var p = a[0], q = a[1]; return mk("CGAffineTransform", { a: p.a * q.a + p.b * q.c, b: p.a * q.b + p.b * q.d, c: p.c * q.a + p.d * q.c, d: p.c * q.b + p.d * q.d, tx: p.tx * q.a + p.ty * q.c + q.tx, ty: p.tx * q.b + p.ty * q.d + q.ty }); }, CGAffineTransformTranslate: function (a) { return F.CGAffineTransformConcat([F.CGAffineTransformMakeTranslation([a[1], a[2]]), a[0]]); }, CGAffineTransformScale: function (a) { return F.CGAffineTransformConcat([F.CGAffineTransformMakeScale([a[1], a[2]]), a[0]]); }, CGAffineTransformRotate: function (a) { return F.CGAffineTransformConcat([F.CGAffineTransformMakeRotation([a[1]]), a[0]]); }, CGAffineTransformIsIdentity: function (a) { return JSON.stringify(a[0]) === JSON.stringify(mk("CGAffineTransform")); }, CGPointApplyAffineTransform: function (a) { var p = a[0], t = a[1]; return mk("CGPoint", { x: p.x * t.a + p.y * t.c + t.tx, y: p.x * t.b + p.y * t.d + t.ty }); }, CGSizeApplyAffineTransform: function (a) { var p = a[0], t = a[1]; return mk("CGSize", { width: p.width * t.a + p.height * t.c, height: p.width * t.b + p.height * t.d }); },
      CMTimeMake: function (a) { return mk("CMTime", { value: NUMS(a[0]), timescale: a[1], flags: 1 }); }, CMTimeMakeWithSeconds: function (a) { return mk("CMTime", { value: Math.round(NUMS(a[0]) * a[1]), timescale: a[1], flags: 1 }); }, CMTimeGetSeconds: function (a) { return a[0] && a[0].flags & 1 && a[0].timescale ? a[0].value / a[0].timescale : NaN; }, CMTimeCompare: function (a) { return cmp(F.CMTimeGetSeconds([a[0]]), F.CMTimeGetSeconds([a[1]])); }, CMTimeRangeMake: function (a) { return mk("CMTimeRange", { start: a[0], duration: a[1] }); }, CMTimeAdd: function (a) { return mk("CMTime", { value: a[0].value + a[1].value * a[0].timescale / a[1].timescale, timescale: a[0].timescale, flags: 1 }); }, CMTimeSubtract: function (a) { return mk("CMTime", { value: a[0].value - a[1].value * a[0].timescale / a[1].timescale, timescale: a[0].timescale, flags: 1 }); }, CMTIME_IS_INDEFINITE: function (a) { return !!(a[0].flags & 16); }, CMTIME_IS_VALID: function (a) { return !!(a[0].flags & 1); }, CMTIME_IS_INVALID: function (a) { return !(a[0].flags & 1); }, CMTIME_IS_NUMERIC: function (a) { return (a[0].flags & 29) === 1; },
      NSStringFromClass: function (a) { return a[0] ? a[0].n : null; }, NSClassFromString: async function (a) { var n = str(a[0]); return n && (known["$" + n] || STAT[n] || (await objc.__ask("exists", { "class": n }))) ? R.cl(n) : null; }, NSStringFromSelector: function (a) { return a[0]; }, NSSelectorFromString: function (a) { return str(a[0]); }, NSStringFromCGRect: function (a) { var r = a[0]; return "{{" + r.origin.x + ", " + r.origin.y + "}, {" + r.size.width + ", " + r.size.height + "}}"; }, NSStringFromCGSize: function (a) { return "{" + a[0].width + ", " + a[0].height + "}"; }, NSStringFromCGPoint: function (a) { return "{" + a[0].x + ", " + a[0].y + "}"; }, NSStringFromRange: function (a) { return "{" + a[0].location + ", " + a[0].length + "}"; }, NSProtocolFromString: function (a) { return R.proto(str(a[0])); }, NSLocalizedStringFromTableInBundle: function (a) { return a[0]; }, exit: function () { if (o.exit) o.exit(); return null; }, NSLocalizedString: function (a) { return a[0]; }, NSEqualRanges: function (a) { return JSON.stringify(a[0]) === JSON.stringify(a[1]); }, NSMaxRange: function (a) { return a[0].location + a[0].length; }, CFAbsoluteTimeGetCurrent: function () { return Date.now() / 1000 - 978307200; }, CACurrentMediaTime: function () { return performance.now() / 1000; }, CFBridgingRelease: function (a) { return a[0]; }, CFBridgingRetain: function (a) { return a[0]; }, CFRelease: function () { return null; }, CFRetain: function (a) { return a[0]; }, CFAutorelease: function (a) { return a[0]; },
      // UIKit's own, as messages
      UIAccessibilityPostNotification: function (a) { return cf("UIAccessibilityPostNotification", "v", ["I", a[0], "@", a[1]]); }, UIApplicationMain: function () { return 0; }, UIEdgeInsetsEqualToEdgeInsets: function (a) { return JSON.stringify(a[0]) === JSON.stringify(a[1]); }, UTTypeConformsTo: async function (a) { var t = await native({ "class": "UTType" }, "typeWithIdentifier:", [a[0]]), u = await native({ "class": "UTType" }, "typeWithIdentifier:", [a[1]]); return t && u ? native({ ref: t.__ref }, "conformsToType:", [u]) : false; },
      SecItemAdd: keychain, SecItemCopyMatching: keychain, SecItemDelete: keychain, SecItemUpdate: keychain,
      // React Native's
      RCTLogInfo: function (a) { if (o.log) o.log(fmt(a[0], a.slice(1))); return null; }, RCTExecuteOnMainQueue: function (a) { later(a[0]); return null; }, RCTUnsafeExecuteOnMainQueueSync: function (a) { return R.run(a[0], []); }, RCTIsMainQueue: function () { return true; }, RCTGetMainQueue: function () { return MAINQ; }, RCTMakeError: function (a) { return { message: str(a[0]), code: "EUNSPECIFIED" }; }, RCTMakeAndLogError: function (a) { return F.RCTMakeError(a); }, RCTJSErrorFromNSError: function (a) { return jsError(a[0]); }, RCTJSErrorFromCodeMessageAndNSError: function (a) { return { code: str(a[0]), message: str(a[1]), nativeErrorIOS: a[2] ? jsError(a[2]) : null }; }, RCTErrorWithMessage: function (a) { return new Err("RCTErrorDomain", 0, { NSLocalizedDescription: str(a[0]) }); }, RCTNilIfNull: function (a) { return a[0] === NUL ? null : a[0]; }, RCTNullIfNil: function (a) { return a[0] == null ? NUL : a[0]; }, RCTJSONStringify: function (a) { return JSON.stringify(toJS(a[0])); }, RCTJSONParse: function (a) { try { return plain(JSON.parse(str(a[0]))); } catch (e) { return null; } }, RCTSharedApplication: function () { return native({ "class": "UIApplication" }, "sharedApplication", []); }, RCTKeyWindow: async function () { var w = await R.get(await F.RCTSharedApplication(), "windows"); for (var i = 0; w && i < w.length; i++) if (await native({ ref: w[i].__ref }, "isKeyWindow", [])) return w[i]; return (w && w[0]) || null; }, RCTPresentedViewController: async function () { var c = await R.get(await F.RCTKeyWindow(), "rootViewController"), p; while (c && (p = await R.get(c, "presentedViewController"))) c = p; return c; }, RCTRunningInAppExtension: function () { return false; }, RCTRunningInTestEnvironment: function () { return false; }, RCTScreenScale: async function () { return R.get(await native({ "class": "UIScreen" }, "mainScreen", []), "scale"); }, RCTScreenSize: async function () { return (await R.get(await native({ "class": "UIScreen" }, "mainScreen", []), "bounds")).size; }, RCTBridgeModuleNameForClass: function (a) { var d = known["$" + a[0].n]; return d ? d.module : a[0].n; },
    };
    ["RCTLogWarn", "RCTLogError", "RCTLog", "RCTLogTrace", "RCTLogAdvice", "RCTTrace"].forEach(function (k) { F[k] = F.RCTLogInfo; });
    ["sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "exp", "log", "log2", "log10", "pow", "floor", "ceil", "trunc", "hypot"].forEach(function (k) { F[k] = function (a) { return Math[k].apply(null, a.map(NUMS)); }; F[k + "f"] = F[k]; });
    F.fabs = F.fabsf = F.abs = F.llabs = F.labs = F.ABS; F.fmin = F.fminf = F.MIN; F.fmax = F.fmaxf = F.MAX; F.roundf = F.lround = F.lroundf = F.llround = F.rint = F.round; F.fmodf = F.fmod; F.random = F.rand; F.dispatch_queue_create_with_target = F.dispatch_queue_create;
    function keychain() { R.stop("the phone's saved passwords (Keychain), which Bayit keeps for itself"); }
    async function cf(n, ret, list) { var l = []; for (var i = 0; i < list.length; i += 2) l.push({ t: list[i], v: await out(list[i + 1]) }); return back(await objc.__ask("cfunc", { name: n, returns: ret, args: l, raw: true })); }
    var CF = { AudioServicesPlaySystemSound: ["v", "I"], AudioServicesPlayAlertSound: ["v", "I"], AudioServicesPlaySystemSoundWithCompletion: ["v", "I@"], UIImageJPEGRepresentation: ["@", "@d"], UIImagePNGRepresentation: ["@", "@"], UIImageWriteToSavedPhotosAlbum: ["v", "@@:^"], UISaveVideoAtPathToSavedPhotosAlbum: ["v", "@@:^"], UIGraphicsGetImageFromCurrentImageContext: ["@", ""], UIGraphicsEndImageContext: ["v", ""], UTTypeCreatePreferredIdentifierForTag: ["@", "@@@"], UTTypeCopyPreferredTagWithClass: ["@", "@@"], NSTemporaryDirectory: ["@", ""], NSHomeDirectory: ["@", ""], NSSearchPathForDirectoriesInDomains: ["@", "QQB"], UIAccessibilityIsVoiceOverRunning: ["B", ""], UIAccessibilityIsReduceMotionEnabled: ["B", ""], UIAccessibilityIsBoldTextEnabled: ["B", ""], UIAccessibilityIsReduceTransparencyEnabled: ["B", ""] };
    F.UIGraphicsBeginImageContextWithOptions = function (a) { return cf("UIGraphicsBeginImageContextWithOptions", "v", ["d", a[0].width, "d", a[0].height, "B", !!a[1], "d", a[2]]); };
    F.UIGraphicsBeginImageContext = function (a) { return F.UIGraphicsBeginImageContextWithOptions([a[0], false, 1]); };
    F.CMTIME_IS_POSITIVE_INFINITY = function (a) { return !!(a[0].flags & 4); };
    R.F = function (n, args) {
      if (has(F, n)) return F[n](args);
      if (has(CF, n)) { var c = CF[n], l = []; for (var i = 0; i < c[1].length; i++) l.push(c[1][i], args[i] === undefined ? null : args[i]); return cf(n, c[0], l); }
      R.stop("the C function " + n);
    };
    R.hasF = function (n) { return has(F, n) || has(CF, n); };

    // ---- constants ----
    var K = {
      NSNotFound: 9223372036854775807, NSIntegerMax: 9223372036854775807, NSIntegerMin: -9223372036854775808, NSUIntegerMax: 18446744073709551615, INT_MAX: 2147483647, INT_MIN: -2147483648, UINT_MAX: 4294967295, UINT32_MAX: 4294967295, LONG_MAX: 9223372036854775807, CGFLOAT_MAX: Number.MAX_VALUE, CGFLOAT_MIN: 2.2250738585072014e-308, DBL_MAX: Number.MAX_VALUE, FLT_MAX: 3.4028234663852886e38, FLT_EPSILON: 1.1920929e-7, DBL_EPSILON: 2.220446049250313e-16, MAXFLOAT: 3.4028234663852886e38, INFINITY: Infinity, HUGE_VAL: Infinity, NAN: NaN, M_PI: Math.PI, M_PI_2: Math.PI / 2, M_PI_4: Math.PI / 4, NSEC_PER_SEC: 1e9, NSEC_PER_MSEC: 1e6, USEC_PER_SEC: 1e6, NSEC_PER_USEC: 1000, MSEC_PER_SEC: 1000, DISPATCH_TIME_NOW: 0, DISPATCH_TIME_FOREVER: 1e18, noErr: 0, errSecSuccess: 0, errSecItemNotFound: -25300,
      QOS_CLASS_DEFAULT: 21, QOS_CLASS_UTILITY: 17, QOS_CLASS_BACKGROUND: 9, QOS_CLASS_USER_INITIATED: 25, QOS_CLASS_USER_INTERACTIVE: 33, DISPATCH_QUEUE_PRIORITY_DEFAULT: 0, DISPATCH_QUEUE_PRIORITY_HIGH: 2, DISPATCH_QUEUE_PRIORITY_LOW: -2, DISPATCH_QUEUE_PRIORITY_BACKGROUND: -32768, DISPATCH_QUEUE_SERIAL: null, DISPATCH_QUEUE_CONCURRENT: null, DISPATCH_QUEUE_SERIAL_WITH_AUTORELEASE_POOL: null, kNilOptions: 0, kCFBooleanTrue: true, kCFBooleanFalse: false, kCFAllocatorDefault: null, kCLLocationAccuracyBest: -1, kCLLocationAccuracyBestForNavigation: -2, kCLLocationAccuracyNearestTenMeters: 10, kCLLocationAccuracyHundredMeters: 100, kCLLocationAccuracyKilometer: 1000, kCLLocationAccuracyThreeKilometers: 3000, kCLLocationAccuracyReduced: 1e300, kCLDistanceFilterNone: -1, CLLocationDistanceMax: Number.MAX_VALUE, CLTimeIntervalMax: Number.MAX_VALUE, CLErrorDomain: "kCLErrorDomain", kCLErrorDomain: "kCLErrorDomain",
      kSystemSoundID_Vibrate: 4095, NSInternalInconsistencyException: "NSInternalInconsistencyException", NSInvalidArgumentException: "NSInvalidArgumentException", NSGenericException: "NSGenericException", errSecDuplicateItem: -25299, kAudioFormatLinearPCM: 1819304813, kAudioFormatMPEG4AAC: 1633772320, kAudioFormatFlagIsFloat: 1, kAudioFormatFlagIsNonInterleaved: 32, kLinearPCMFormatFlagIsSignedInteger: 4, kLinearPCMFormatFlagIsPacked: 8, RCTResizeModeContain: 1, RCTResizeModeCover: 0, RCTResizeModeStretch: 2, RCTResizeModeCenter: 4, UIBackgroundTaskInvalid: 0, UIWindowLevelNormal: 0, UIWindowLevelAlert: 2000, UIWindowLevelStatusBar: 1000, NSOrderedAscending: -1, NSOrderedSame: 0, NSOrderedDescending: 1, NSUTF8StringEncoding: 4, NSASCIIStringEncoding: 1, NSISOLatin1StringEncoding: 5, NSUnicodeStringEncoding: 10, NSDocumentDirectory: 9, NSCachesDirectory: 13, NSLibraryDirectory: 5, NSDownloadsDirectory: 15, NSApplicationSupportDirectory: 14, NSMoviesDirectory: 17, NSUserDomainMask: 1, NSCaseInsensitiveSearch: 1, NSLiteralSearch: 2, NSBackwardsSearch: 4, NSNumericSearch: 64, NSRegularExpressionSearch: 1024, NSLocalizedDescriptionKey: "NSLocalizedDescription", NSLocalizedFailureReasonErrorKey: "NSLocalizedFailureReason", NSUnderlyingErrorKey: "NSUnderlyingError", NSLocalizedRecoverySuggestionErrorKey: "NSLocalizedRecoverySuggestion", NSRunLoopCommonModes: "kCFRunLoopCommonModes", NSDefaultRunLoopMode: "kCFRunLoopDefaultMode", RCTErrorUnspecified: "EUNSPECIFIED", RCTErrorDomain: "RCTErrorDomain", kUTTagClassFilenameExtension: "public.filename-extension", kUTTagClassMIMEType: "public.mime-type",
    }, cache = {};
    R.K = async function (n) {
      if (n in R.E) return R.E[n];
      if (has(K, n)) return K[n];
      if (n === "CGRectZero") return mk("CGRect"); if (n === "CGSizeZero") return mk("CGSize"); if (n === "CGPointZero") return mk("CGPoint"); if (n === "UIEdgeInsetsZero") return mk("UIEdgeInsets"); if (n === "CGAffineTransformIdentity") return mk("CGAffineTransform"); if (n === "kCMTimeZero") return mk("CMTime", { timescale: 1, flags: 1 }); if (n === "kCMTimeInvalid") return mk("CMTime"); if (n === "kCMTimeIndefinite") return mk("CMTime", { flags: 17 }); if (n === "kCMTimePositiveInfinity") return mk("CMTime", { flags: 5 }); if (n === "UIEdgeInsetsZero") return mk("UIEdgeInsets"); if (n === "kCLLocationCoordinate2DInvalid") return mk("CLLocationCoordinate2D", { latitude: -180, longitude: -180 });
      if (n === "UIApplicationOpenSettingsURLString") return "app-settings:";
      if (known["$" + n] || exts["$" + n] || STAT[n]) return R.cl(n);
      if (has(cache, n)) return cache[n];
      return cache[n] = await back(await objc.symbol(n));
    };
    R.hasK = function (n) { return n in R.E || has(K, n) || /^(CGRectZero|CGSizeZero|CGPointZero|UIEdgeInsetsZero|CGAffineTransformIdentity|kCMTime\w+|kCLLocationCoordinate2DInvalid)$/.test(n); };

    // ---- the package's modules, for its JavaScript ----
    function jsError(e) { var m = e == null ? "" : E.localizedDescription(e instanceof Err ? e : err(e)); return { code: e instanceof Err ? "E" + e.domain.toUpperCase() + e.code : "EUNSPECIFIED", message: m, domain: e && e.domain, userInfo: e && e.userInfo ? toJS(e.userInfo) : null }; }
    function toJS(v) {
      if (v == null || v === NUL) return null;
      if (typeof v !== "object" && typeof v !== "function") return v;
      if (v instanceof MStr) return v.s; if (v instanceof Url) return UU.absoluteString(v); if (v instanceof Date) return +v; if (v instanceof Struct) return v.$t === "CGRect" ? flat(v) : Object.assign({}, v); if (v instanceof Set) return Array.from(v).map(toJS); if (v instanceof Err) return jsError(v); if (v instanceof Bytes) return b64(v.b);
      if (Array.isArray(v)) return v.map(toJS);
      if (isRef(v)) return v.description || v.className;
      if (isDict(v)) { var d = {}; for (var k in v) d[k] = toJS(v[k]); return d; }
      return desc(v);
    }
    R.toJS = toJS; R.plain = plain;
    var made = {};
    function instance(n) { var d = known["$" + n]; if (!d) return null; return made["$" + n] || (made["$" + n] = (async function () { var m = find(d, "sharedInstance", "cls") && find(d, "allocWithZone:", "cls") ? await clsMsg(R.cl(n), "sharedInstance", []) : await call(await born(d), "init", []); return m; })()); }
    async function argIn(t, v) {
      if (v === undefined) v = null;
      if (t.k === "int") return R.I(v); if (t.k === "float") return NUMS(v); if (t.k === "bool") return R.T(v);
      if (v == null) return t.k === "enum" ? 0 : null;
      if (t.k === "ptr") return v || null; // "BOOL *x": what React Native hands over is null for false
      var c = known.$RCTConvert || exts.$RCTConvert;
      if (c && find(c, t.n + ":", "cls")) return find(c, t.n + ":", "cls")(R.cl("RCTConvert"), t.n + ":")(plain(v));
      if (/^(NSURL|NSDate|NSData|UIColor|UIImage)$/.test(t.n) || t.k === "struct") return conv(t.n + ":", [plain(v)]);
      if (typeof v === "function") return v;
      return plain(v);
    }
    R.call = async function (cn, ex, args) {
      var x = await instance(cn), i = 0, list = [], done, wait = null;
      var isP = ex.args.some(function (t) { return /^RCTPromise/.test(t.n); });
      if (isP) wait = new Promise(function (res, rej) { done = { res: res, rej: rej }; });
      for (var j = 0; j < ex.args.length; j++) {
        var t = ex.args[j];
        if (t.n === "RCTPromiseResolveBlock") list.push(function (v) { done.res(toJS(v)); return null; });
        else if (t.n === "RCTPromiseRejectBlock") list.push(function (code, msg, e) { var er = new Error(str(msg) || (e ? E.localizedDescription(err(e)) : String(code))); er.code = str(code) || "EUNSPECIFIED"; if (e instanceof Err) { er.domain = e.domain; er.userInfo = toJS(e.userInfo); } done.rej(er); return null; });
        else if (t.n === "RCTResponseSenderBlock") (function (f) { list.push(typeof f === "function" ? function (a) { f.apply(null, toJS(a) || []); return null; } : null); })(args[i++]);
        else if (t.n === "RCTResponseErrorBlock") (function (f) { list.push(typeof f === "function" ? function (e) { f(jsError(e)); return null; } : null); })(args[i++]);
        else list.push(await argIn(t, args[i++]));
      }
      var run = call(x, ex.sel, list);
      if (!isP) return toJS(await run);
      run.catch(function (e) { done.rej(e); });
      return wait;
    };
    /** Runs a compiled package: its classes, then each module's instance and constants. */
    R.load = async function (c) {
      for (var i = 0; i < c.frameworks.length; i++) await Promise.resolve(objc.loadFramework(c.frameworks[i])).catch(function (e) { warn(String((e && e.message) || e)); });
      var Run = Object.getPrototypeOf(async function () {}).constructor;
      await new Run("R", c.code)(R);
    };
    R.modules = async function () {
      var res = {};
      for (var k in known) {
        var d = known[k];
        if (!d.module) continue;
        res[d.module] = await (async function (d) {
          var m = { constants: {}, methods: {}, view: !!d.view || top(d) === "RCTViewManager", sync: [], count: {} };
          try { var x = await instance(d.n); if (find(d, "constantsToExport", "inst")) m.constants = toJS(await call(x, "constantsToExport", [])) || {}; } catch (e) { m.error = String((e && e.message) || e); warn(d.module + ": " + m.error); }
          for (var c = d; c; c = chain(c)) c.exports.forEach(function (ex) { if (ex.sync) { m.sync.push(ex.js); m.count[ex.js] = ex.args.length; } if (!m.methods[ex.js]) m.methods[ex.js] = function () { return R.call(d.n, ex, Array.prototype.slice.call(arguments)); }; });
          m.listen = function (on) { return instance(d.n).then(function (x) { return call(x, on ? "startObserving" : "stopObserving", []); }); };
          return m;
        })(d);
      }
      return res;
    };
    R.convert = function (t, v) { return conv(t + ":", [plain(v)]); }; R.known = Object.setPrototypeOf(known, null); R.instance = instance; R.send = R.msg;
    /** What swiftRuntime.js builds on. */
    R.inner = function () { return { Cls: Cls, Obj: Obj, Url: Url, Bytes: Bytes, Err: Err, Exc: Exc, Struct: Struct, JsObj: JsObj, Queue: Queue, Group: Group, Sem: Sem, MStr: MStr, NUL: NUL, OBJ: OBJ, known: known, exts: exts, made: made, find: find, chain: chain, top: top, isA: isA, call: call, send: send, native: native, back: back, out: out, mk: mk, equal: equal, cmp: cmp, str: str, err: err, isRef: isRef, isDict: isDict, later: later, quiet: quiet, main: MAINQ, back0: BACKQ, conv: conv, utf8: utf8, b64: b64, unb64: unb64, emit: o.emit, warn: warn, objc: objc, jsError: jsError, log: o.log || function () {} }; };
    return R;
  };
})();
`;
