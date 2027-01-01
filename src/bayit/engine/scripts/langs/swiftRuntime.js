/**
 * What a package's Swift runs on, over the same phone bridge as its
 * Objective-C (objcRuntime.js): Swift's enums, structs and optionals, its
 * strings and collections, closures and waiting, and the Expo Modules way of
 * describing a module (Name, Function, AsyncFunction, Events...).
 * Kept as text (see adapters.js).
 *
 * self.__swiftRuntime(R) → S; S.load(compiled); S.expo() → modules for the app's JavaScript.
 */
export const SWIFT_RUNTIME = String.raw`
(function () {
  self.__swiftRuntime = function (R) {
    var S = Object.create(R), I = R.inner(), NUL = I.NUL, Obj = I.Obj, Cls = I.Cls, JsObj = I.JsObj, Url = I.Url, Err = I.Err, known = I.known, isRef = I.isRef, isDict = I.isDict, str = I.str, N = R.N;
    var has = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }, C = null, types = {};
    var nil = function (v) { return v === undefined || v === NUL ? null : v; };
    S.stop = R.stop;
    S.inner = R.inner;
    S.B = [];

    // ---- a package's own types ----
    S.sdef = function (n, d) {
      var was = types[n];
      if (was && d.kind === "ext") d.kind = was.kind;
      types[n] = d; d.n = n; d.name = d.objc || n.split(".").pop();
      d.exports = (known["$" + n] && known["$" + n].exports) || []; d.sigs = {}; d.acc = null;
      d.prot = d.prot.filter(function (p) { return p[0] !== "="; });
      d.iv = function () { return {}; };
      d.start = async function (x) { for (var k in d.init0) x.iv[k] = await d.init0[k](x); };
      if (d.kind === "ext" && !d.sup) { // added to somebody else's type
        d.props = {};
        if (!/\./.test(n)) I.exts["$" + (C.prop && C.has("NS" + n) ? "NS" + n : n)] = d;
        return;
      }
      known["$" + n] = d;
      if (d.objc && d.objc !== n) known["$" + d.objc] = d;
      d.by = {}; d.cases.forEach(function (c, i) { c.i = i; d.by[c.n] = c; if (c.r === undefined) c.r = d.raw === "String" ? c.n : d.raw === "Int" ? (i ? d.cases[i - 1].r + 1 : 0) : undefined; });
    };
    function swiftD(x) { return x instanceof Obj && x.d.kind ? x.d : null; }
    S.kase = function (t, n, a) { var d = types[t]; if (!a && d.by[n].one) return d.by[n].one; var x = new Obj(d); x.iv = {}; x.n = n; x.a = a || null; if (!a) d.by[n].one = x; return x; };
    S.kaseFn = function (t, n) { return async function () { return S.kase(t, n, Array.prototype.slice.call(arguments)); }; };
    S.cases = function (t) { return types[t].cases.map(function (c) { return S.kase(t, c.n); }); };
    S.fromRaw = function (t, v) { var d = types[t], c = d.cases.filter(function (c) { return c.r === v || (v != null && typeof v !== "object" && String(c.r) === String(v)); })[0]; return c ? S.kase(t, c.n) : null; };
    S.raw = function (x) { var d = swiftD(x); return d && d.by[x.n] ? d.by[x.n].r : d && "rawValue" in x.iv ? x.iv.rawValue : x; };
    S.isCase = function (v, n) { if (v == null) return n === "none"; if (isRef(v)) return false; if (v.$res) return v.$res === n; return v.n === n; };
    S.maker = function (t, names) { return async function () { var a = [].slice.call(arguments); if (t[0] === "@") return S.build(t.slice(1), (names || ["_"]).map(function (l) { return l === "_" ? null : l; }), a); var d = types[t], i = names && idx(d, "init", names.map(function (l) { return l === "_" ? null : l; })); if (i) return S.make(t, i.s, a); return d.kind === "enum" ? S.fromRaw(t, a[0]) : S.make(t, "init", a); }; };
    S.make = async function (t, sel, a) { return R.msg(await R.msg(R.cl(t), "alloc", []), sel, a); };
    S.member = async function (t, v) { var d = types[t], x = new Obj(d); x.iv = {}; await d.start(x); for (var k in v) x.iv[k] = v[k]; return x; };
    S.become = function (x, v) { if (x instanceof Obj && v instanceof Obj) { x.iv = v.iv; x.n = v.n; x.a = v.a; } return v; };
    function copyObj(x) { var c = new Obj(x.d); c.iv = {}; for (var k in x.iv) c.iv[k] = S.cv(x.iv[k]); return c; }
    /** Swift copies structs, arrays and dictionaries when they get a second name. */
    S.cv = function (v) { if (Array.isArray(v)) return v.$tup ? v : v.slice(); if (v instanceof I.Struct) return R.cp(v, v.$t); if (v instanceof Set) return new Set(v); if (v instanceof Obj) return v.d.kind === "struct" && !v.nat ? copyObj(v) : v; if (isDict(v)) return Object.assign({}, v); return v; };
    S["with"] = async function (x, k, v) { var c = S.cv(x); if (c instanceof I.Struct) { if (k === "width" || k === "height") { if (c.size) c.size[k] = v; else c[k] = v; } else if ((k === "x" || k === "y") && c.origin) c.origin[k] = v; else c[k] = v; return c; } await S.put(c, k, v); return c; };
    function idx(d, n, labels) { // a function by its name and labels; what has defaults may be left out
      for (var c = d, g = 0; c && g < 20; c = I.chain(c), g++) for (var i = 0; i < (c.index || []).length; i++) {
        var f = c.index[i]; if (f.n !== n) continue;
        var j = 0, map = [];
        for (var k = 0; k < f.l.length; k++) { if (j < labels.length && (labels[j] === f.l[k] || (labels[j] == null && j === labels.length - 1))) { map.push(j++); } else if (f.d[k]) map.push(-1); else { j = -1; break; } }
        if (j === labels.length) return { s: f.s, map: map, st: f.st };
      }
      return null;
    }

    // ---- reading and writing ----
    async function statics(c, n) {
      for (var d = types[c.n], g = 0; d && g < 20; d = I.chain(d), g++) {
        if (has(d.sv, n)) { d.sval = d.sval || {}; if (!has(d.sval, n)) d.sval[n] = d.sv[n] ? await d.sv[n](c) : null; return { d: d, v: d.sval[n] }; }
        if (has(d.cls, n)) return { v: await d.cls[n](c, n)() };
      }
      return null;
    }
    S.get = async function (x, n) {
      if (x == null || x === NUL) return null;
      if (x instanceof Cls) { var st = await statics(x, n); if (st) return st.v; if (types[x.n]) { var t = I.top(types[x.n]); if (t && !/^(ExpoModule|NSObject|Exception)$/.test(t)) return R.get(R.cl(t), n); return S.imp(x.n.replace(/\./g, ""), n); } return pseudo(x) ? S.sw(x, n, [], []) : R.get(x, n); }
      var d = swiftD(x);
      if (d) {
        for (var c = d, g = 0; c && g < 20; c = I.chain(c), g++) {
          if (has(c.inst, n)) return nil(await c.inst[n](x, n)());
          if (has(x.iv, n)) return nil(x.iv[n]);
          if (has(c.lazy, n)) return x.iv[n] = c.lazy[n] ? await c.lazy[n](x) : null;
        }
        if (n === "rawValue") return S.raw(x); if (n === "description" || n === "debugDescription") return S.str([x]); if (n === "hashValue") return 0;
        if (x.nat) return nil(await R.get(x.nat, n));
        var up = above(x, n); return up === undefined ? null : up;
      }
      if (x instanceof I.Struct || isRef(x)) return nil(await R.get(x, n));
      return S.sp(x, n);
    };
    S.put = async function (x, n, v) {
      if (x == null) return v;
      if (x instanceof Cls) { var d0 = types[x.n]; for (var q = d0, h = 0; q && h < 20; q = I.chain(q), h++) { var s0 = "set" + n[0].toUpperCase() + n.slice(1) + ":"; if (has(q.cls, s0)) { await q.cls[s0](x, s0)(v); return v; } if (has(q.sv, n)) { (q.sval = q.sval || {})[n] = v; return v; } } return R.set(x, n, v); }
      var d = swiftD(x), sel = "set" + n[0].toUpperCase() + n.slice(1) + ":";
      if (d) {
        for (var c = d, g = 0; c && g < 20; c = I.chain(c), g++) { if (has(c.inst, sel)) { await c.inst[sel](x, sel)(v); return v; } if (has(c.props, n)) { x.iv[n] = v; return v; } }
        if (x.nat) return R.set(x.nat, n, v);
        x.iv[n] = v; return v;
      }
      if (x instanceof JsObj && !isRef(x)) { x[n] = v; return v; }
      return R.set(x, n, v);
    };
    function above(x, n) { // what Expo's own classes have
      var sup = I.top(x.d);
      if (n === "appContext") return app;
      if (/Exception$/.test(sup || "")) { if (n === "param") return x.iv.param; if (n === "code") return codeOf(x); if (n === "reason") return "undefined reason"; if (n === "name") return x.d.name; if (n === "cause") return x.iv.cause || null; }
      return undefined;
    }
    S.sup = async function (cn, x, isClass, sel, a) {
      if (x instanceof Obj) {
        var d = types[cn], up = I.chain(d), m = up && I.find(up, sel, "inst");
        if (!m && /^init/.test(sel)) { var top = I.top(d); if (/^(GenericException|Exception|ExpoModule|SharedObject|SharedRef)$/.test(top || "")) { if (a.length && !("param" in x.iv)) x.iv.param = a[0]; return x; } if (top === "ExpoView") { x.nat = await I.objc.__ask("new", { "class": "UIView", init: "init", args: [], raw: true }); return x; } }
        if (!m && sel.indexOf(":") < 0) { var v = above(x, sel); if (v !== undefined) return v; }
      }
      return nil(await R.sup(cn, x, isClass, sel, a));
    };
    S.msg = async function (x, sel, a) {
      if (x == null || x === NUL) return null;
      if (x instanceof Cls && !types[x.n] && a.length && /^(NSUserDefaults)$/.test(x.n)) return nil(await R.msg(x, sel, a));
      return nil(await R.msg(x, sel, a));
    };
    /** A method the package added to somebody else's type, whose values are plain here. */
    S.xm = async function (t, x, sel, a) { if (x == null) return null; var d = types[t]; return x instanceof Obj || !has(d.inst, sel) ? S.msg(x, sel, a) : nil(await d.inst[sel](x, sel).apply(null, a)); };
    S.meth = function (x, sel) { if (x == null) return null; var f = async function () { return S.msg(x, sel, [].slice.call(arguments)); }; f.shape = sel.replace(/[^:]/g, "").replace(/:/g, "@"); return f; };
    S.fnOf = function (f) { return f; };
    S.run = async function (f, a) { if (f == null) return null; if (f instanceof Cls) return S.build(f.n, a.map(function () { return null; }), a); if (typeof f !== "function" && !isRef(f) && !(f instanceof Obj) && !(f instanceof JsObj)) R.stop("calling " + say(f)); if (f instanceof Obj || isRef(f) || f instanceof JsObj) { if (isRef(f)) return R.run(f, a); return S.sw(f, "callAsFunction", a.map(function () { return null; }), a); } return nil(await f.apply(null, a)); };
    S.cell = function (f, calc) { var done = null; return async function (v) { if (arguments.length) { done = Promise.resolve(v); return v; } if (calc) return (await f)(); return done || (done = f()); }; };
    S.awaited = function (x, sel, a, shape, fails) {
      return new Promise(function (ok, no) {
        var f = R.blk(async function () { var v = [].slice.call(arguments).map(nil); if (fails) { var e = v.pop(); if (e != null) return no(S.toss(e)), null; } ok(v.length > 1 ? S.tup(v, []) : v.length ? v[0] : null); return null; }, shape);
        R.msg(x, sel, a.concat([f])).catch(no);
      });
    };
    S.continuation = function (f) { return new Promise(function (ok, no) { var c = new JsObj("continuation", { ok: ok, no: no }); f(c).catch(no); }); };

    // ---- small things of the language ----
    S.tup = function (v, labels) { Object.defineProperty(v, "$tup", { value: labels || [], enumerable: false }); return v; };
    S.must = function (v) { if (v == null || v === NUL) throw new Error("Unexpectedly found nil while unwrapping an Optional value"); return v; };
    S.maybe = async function (f) { try { return await f(); } catch (e) { if (/can't run here/.test(String(e && e.message))) I.warn(String(e.message)); return null; } };
    S.yes = function (v) { return v === true || v === 1; };
    S.sdict = function (pairs) { var d = {}; pairs.forEach(function (p) { d[ky(p[0])] = p[1] == null ? NUL : p[1]; }); return d; };
    var ids = 0, back = {}; // keys that aren't text: an enum's case
    function ky(k) { if (typeof k === "string") return k; if (k instanceof Obj && k.n) { var s = S.raw(k); s = typeof s === "string" ? s : k.d.n + "." + k.n; back[s] = k; return s; } if (k instanceof Obj || isRef(k)) { var id = k instanceof Obj ? "\u0001" + (k.$id || (k.$id = ++ids)) : "\u0001r" + k.__ref; back[id] = k; return id; } var t = str(k); return t == null ? String(k) : t; }
    S.opts = function (l) { return l.reduce(function (a, b) { return R.bit(a, "|", N(b)); }, 0); };
    S.range = function (a, b, open) { var r = { $r: 1, a: a, b: b == null ? null : open ? b - 1 : b }; return r; };
    S.within = function (v, r) { return v != null && (r.a == null || v >= r.a) && (r.b == null || v <= r.b); };
    S.slice = function (x, r) { var t = str(x), v = t == null ? x : t; var a = r.a == null ? 0 : +r.a, b = r.b == null ? v.length : +r.b + 1; return v.slice(a, b); };
    S.items = async function (x) {
      if (x == null) return [];
      if (isRef(x)) return R.each(x);
      if (x.$r) { var o = []; for (var i = x.a || 0; i <= x.b; i++) o.push(i); return o; }
      if (Array.isArray(x)) return x.slice(); if (typeof x === "string") return Array.from(x); if (x instanceof Set) return Array.from(x);
      if (isDict(x)) return Object.keys(x).map(function (k) { return S.tup([has(back, k) ? back[k] : k, nil(x[k])], ["key", "value"]); });
      if (x instanceof Url) return [x]; if (x.$st) return x.$st;
      return R.each(x);
    };
    S.at = async function (x, i) { if (x == null) return null; if (Array.isArray(x) && x.$tup) return x[i]; if (isDict(x)) { var k = ky(i); return has(x, k) ? nil(x[k]) : null; } if (typeof x === "string") return x[i]; if (isRef(x)) { var ud = /UserDefaults/.test(x.className); if (ud) return nil(await R.msg(x, "objectForKey:", [i])); } return nil(await R.at(x, i)); };
    S.atSet = async function (x, i, v) { if (isDict(x)) { if (v == null) delete x[ky(i)]; else x[ky(i)] = v; return v; } return R.atSet(x, i, v); };
    S.path = async function (x, p) { for (var i = 0; i < p.length; i++) x = p[i] === "self" ? x : await S.sp(x, p[i]); return x; };
    S.eq = function (a, b) {
      a = nil(a); b = nil(b); if (a == null || b == null) return a == null && b == null;
      if (a instanceof Obj && b instanceof Obj) { if (a === b) return true; if (a.n && b.n) return a.d === b.d && a.n === b.n && (a.a || []).every(function (x, i) { return S.eq(x, (b.a || [])[i]); }); if (a.d.kind === "struct" && a.d === b.d) return Object.keys(a.iv).every(function (k) { return S.eq(a.iv[k], b.iv[k]); }); return false; }
      if (a instanceof Cls && b instanceof Cls) return a.n === b.n;
      if (a instanceof I.Struct && b instanceof I.Struct) return JSON.stringify(a) === JSON.stringify(b);
      return I.equal(a, b);
    };
    S.fits = async function (v, p) { if (isRef(p)) return S.eq(v, p); if (p && p.$r) return S.within(v, p); if (p && p.$imp) return S.isCase(v, p.$imp); return S.eq(v, p); };
    S.op = function (op, a, b, int) {
      if (op === "+") { if (Array.isArray(a)) return a.concat(b || []); if (str(a) != null && str(b) != null) return str(a) + str(b); if (isDict(a)) return Object.assign({}, a, b); if (a instanceof Date) return new Date(+a + N(b) * 1000); return N(a) + N(b); }
      if (op === "-") { if (a instanceof Date) return b instanceof Date ? (a - b) / 1000 : new Date(+a - N(b) * 1000); return N(a) - N(b); }
      if (op === "*") return N(a) * N(b); if (op === "/") return int ? Math.trunc(N(a) / N(b)) : N(a) / N(b); if (op === "%") return N(a) % N(b);
      if (op === "|" || op === "&" || op === "^" || op === "<<" || op === ">>") return R.bit(N(a), op, N(b));
      if (op === "&+" || op === "&-" || op === "&*") return S.op(op[1], a, b, int);
      if (/^[<>]=?$/.test(op)) { if (a instanceof Obj && a.n) { a = a.d.by[a.n].i; b = b.d.by[b.n].i; } if (a == null || b == null) return false; var c = a instanceof I.Struct ? N(a.value) / (N(a.timescale) || 1) - N(b.value) / (N(b.timescale) || 1) : I.cmp(a, b); return op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0; }
      if (op === "==") return S.eq(a, b);
      R.stop("the sign " + op);
    };
    var say = S.say = function (v, deep) {
      if (v == null || v === NUL) return "nil"; if (v === true || v === false) return String(v);
      if (typeof v === "string") return deep ? JSON.stringify(v) : v; if (typeof v === "number") return v === Infinity ? "inf" : String(v);
      if (isRef(v)) return R.desc(v); if (v && v.$tup) return "(" + v.map(function (x) { return say(x, 1); }).join(", ") + ")"; if (Array.isArray(v)) return "[" + v.map(function (x) { return say(x, 1); }).join(", ") + "]";
      if (v instanceof Obj) return v.n ? v.n + (v.a ? "(" + v.a.map(function (x) { return say(x, 1); }).join(", ") + ")" : "") : v.d.n.split(".").pop();
      if (v instanceof Cls) return v.n.replace(/^[!@]/, ""); if (isDict(v)) return "[" + Object.keys(v).map(function (k) { return JSON.stringify(k) + ": " + say(v[k], 1); }).join(", ") + "]";
      return R.desc(v);
    };
    S.str = function (p) { return p.map(function (x) { return typeof x === "string" ? x : say(x); }).join(""); };
    S.as = async function (v, k) {
      v = nil(v); if (v == null) return null;
      if (k === "?" || k === "Void") return v;
      if (k === "String") return str(v); if (k === "Bool") return typeof v === "boolean" ? v : v === 1 || v === 0 ? !!v : null;
      if (k === "Int") return typeof v === "number" && v % 1 === 0 ? v : v === true ? 1 : v === false ? 0 : null; if (k === "Double" || k === "Num") return typeof v === "number" ? v : typeof v === "boolean" ? +v : null;
      if (k === "()") return typeof v === "function" ? v : null;
      if (k === "[:]") return isDict(v) ? v : null;
      if (k.slice(0, 2) === "[]") { if (v instanceof Set) v = Array.from(v); if (!Array.isArray(v)) return null; if (k === "[]?") return v; var o = []; for (var i = 0; i < v.length; i++) { var x = await S.as(v[i], k.slice(2)); if (x == null) return null; o.push(x); } return o; }
      var n = k.slice(1);
      if (k[0] === "=") { if (!(v instanceof Obj)) return v && !isRef(v) && v.$e && v.$e instanceof Obj ? S.as(v.$e, k) : null; for (var c = v.d, g = 0; c && g < 20; c = I.chain(c), g++) if (c.n === n || (c.sups || []).indexOf(n) >= 0 || (c.sups || []).indexOf(n.split(".").pop()) >= 0) return v; return null; }
      if (n === "NSURL") return v instanceof Url ? v : null; if (n === "NSDate") return v instanceof Date ? v : null; if (n === "NSString") return str(v);
      if (n === "NSError") return v instanceof Err ? v : isRef(v) ? v : v instanceof Obj ? I.err({ message: say(v) }) : null; if (n === "NSData") return v instanceof I.Bytes || isRef(v) ? v : null;
      if (v instanceof I.Struct) return v.$t === n ? v : null;
      if (k[0] === "&") { if (v instanceof Obj) { for (c = v.d; c; c = I.chain(c)) if (c.prot.indexOf(n) >= 0) return v; return null; } return v; }
      if (v instanceof Obj) return I.isA(v.d, n) ? v : null;
      if (isRef(v)) { if (v.className === n) return v; if (/Error$/.test(n)) return (await R.get(v, "domain")) === (n === "CLError" ? "kCLErrorDomain" : n + "Domain") ? v : null; return (await R.msg(v, "isKindOfClass:", [R.cl(n)])) ? v : null; }
      if (typeof v === "string" || typeof v === "number") return isRef(v) ? v : /^(UI|NS|AV|CL|PH|UN|MK|SK)/.test(n) ? null : v; // a constant's own type
      return null;
    };
    // errors
    function codeOf(x) { return "ERR_" + x.d.name.replace(/Exception$/, "").replace(/([a-z0-9])([A-Z])|([A-Z])(?=[A-Z][a-z])/g, function (m, a, b, c) { return a ? a + "_" + b : c + "_"; }).toUpperCase(); }
    S.toss = function (x) { if (x instanceof Error) return x; var e = new Error(x instanceof Err ? R.toJS(x).message : x instanceof Obj && !/Exception$/.test(I.top(x.d) || "") ? say(x) : x && x.description ? String(x.description) : "Error"); e.$e = x; return e; };
    S.err = function (e) { if (e && /can't run here|doesn't have/.test(String(e.message))) I.warn(String(e.message)); return e && e.$e ? e.$e : I.err(e); };
    /** An error as the app's JavaScript gets it: an Expo exception's reason and code, or what the phone said. */
    async function jsErr(e) {
      var x = e && e.$e, r = null;
      if (e instanceof Error && !x) return e;
      if (x instanceof Obj) {
        if (/Exception$/.test(I.top(x.d) || "")) { r = new Error(String(nil(await S.get(x, "reason")) || x.d.name)); r.code = String((await S.get(x, "code")) || codeOf(x)); }
        else { var d = (await S.get(x, "errorDescription").catch(function () { return null; })) || (await S.get(x, "localizedDescription").catch(function () { return null; })); r = new Error(String(d || say(x))); r.code = "ERR_UNEXPECTED"; }
      } else if (x instanceof JsObj && x.t === "exception") { r = new Error(x.reason); r.code = x.code; }
      else if (isRef(x)) { r = new Error(String(await R.get(x, "localizedDescription"))); r.code = "ERR_UNEXPECTED"; } else { var j = I.jsError(x instanceof Err ? x : I.err(e)); r = new Error(j.message); r.code = j.code; }
      return r;
    }

    // ---- .name with nothing in front, and types Swift renamed ----
    var ALIAS = { NotificationName: null, FileAttributeKey: { size: "NSFileSize", modificationDate: "NSFileModificationDate", creationDate: "NSFileCreationDate", type: "NSFileType" }, URLResourceKey: { fileSizeKey: "NSURLFileSizeKey", nameKey: "NSURLNameKey", isDirectoryKey: "NSURLIsDirectoryKey", contentModificationDateKey: "NSURLContentModificationDateKey", localizedNameKey: "NSURLLocalizedNameKey" }, NSAttributedStringKey: { font: "NSFont", foregroundColor: "NSColor", backgroundColor: "NSBackgroundColor", paragraphStyle: "NSParagraphStyle", kern: "NSKern" } };
    var QOS = { background: 9, utility: 17, "default": 21, userInitiated: 25, userInteractive: 33 }, CODES = { utf8: 4, ascii: 1, unicode: 10, isoLatin1: 5, utf16: 10 };
    S.imp = async function (t, n, labels, a) {
      var c = n[0].toUpperCase() + n.slice(1);
      if (/DispatchTime|DispatchQueue|^\?$|DispatchTimeInterval/.test(t)) {
        if (n === "now") return 0; if (n === "distantFuture") return 1e9; if (a && n === "seconds") return N(a[0]); if (a && n === "milliseconds") return N(a[0]) / 1000; if (a && n === "microseconds") return N(a[0]) / 1e6; if (a && n === "nanoseconds") return N(a[0]) / 1e9;
        if (n === "main") return I.main; if (n === "global") return I.back0;
      }
      if (t === "Result" || t === "?" && (n === "success" || n === "failure")) return { $res: n, n: n, a: a || [] };
      if (has(CODES, n) && /Encoding|^\?$/.test(t)) return CODES[n]; if (has(QOS, n) && /QoS|Priority|^\?$/.test(t)) return QOS[n];
      if (/Locale$/.test(t)) return R.get(R.cl("NSLocale"), n === "current" ? "currentLocale" : n); if (/CharacterSet$/.test(t)) return R.msg(R.cl("NSCharacterSet"), { whitespaces: "whitespaceCharacterSet", whitespacesAndNewlines: "whitespaceAndNewlineCharacterSet", newlines: "newlineCharacterSet", decimalDigits: "decimalDigitCharacterSet", alphanumerics: "alphanumericCharacterSet", letters: "letterCharacterSet", urlQueryAllowed: "URLQueryAllowedCharacterSet", urlPathAllowed: "URLPathAllowedCharacterSet", urlHostAllowed: "URLHostAllowedCharacterSet" }[n] || n, []);
      if (/TimeZone$/.test(t)) return R.get(R.cl("NSTimeZone"), n === "current" ? "localTimeZone" : n);
      if (t === "NotificationName" || t === "NSNotificationName") return nil(await R.K(/Notification$/.test(c) ? c : c + "Notification"));
      if (has(ALIAS, t) && ALIAS[t] && ALIAS[t][n]) return ALIAS[t][n];
      if (t === "?" || t === "") return { $imp: n, a: a };
      for (var i = 0, tries = [t + c, t.replace(/(Key|Name|Type|Mode|Identifier|ID)$/, "") + c, "NS" + t + c, t + c + "Key"]; i < tries.length; i++) if (R.hasK(tries[i])) return R.K(tries[i]);
      if (a) R.stop(t + "." + n + "()");
      return nil(await R.K(t + c));
    };
    S.stat = function (t, n) {
      if (n === "now") return 0; if (n === "zero") return 0; if (n === "pi") return Math.PI; if (n === "infinity") return Infinity; if (n === "nan") return NaN; if (n === "greatestFiniteMagnitude") return Number.MAX_VALUE; if (n === "ulpOfOne") return Number.EPSILON; if (n === "leastNormalMagnitude") return 2.2250738585072014e-308;
      if (n === "max") return t === "Int" ? 9223372036854775807 : Number.MAX_VALUE; if (n === "min") return t === "Int" ? -9223372036854775808 : Number.MIN_VALUE; if (n === "self") return R.cl(t); if (n === "init") return async function (v) { return S.std(t, [null], [v]); };
      R.stop(t + "." + n);
    };
    S.zero = function (t, n) { if (n === "zero" || n === "identity" || n === "invalid") return I.mk(t, t === "CMTime" && n === "zero" ? { timescale: 1, flags: 1 } : null); if (n === "indefinite") return I.mk(t, { flags: 17 }); if (n === "positiveInfinity") return I.mk(t, { flags: 5 }); return R.K(t + n[0].toUpperCase() + n.slice(1)); };
    S.struct = async function (t, l, a) {
      var o = {}; if (!a.length) return I.mk(t); if (t === "CGRect" && l[0] === "x") return R.F("CGRectMake", a); if (t === "CGRect") return R.st(t, { origin: a[0], size: a[1] }); if (t === "CMTime") return l[0] === "seconds" ? R.F("CMTimeMakeWithSeconds", [a[0], a[1] || 600]) : I.mk(t, { value: a[0], timescale: a[1], flags: 1 });
      if (t === "CGAffineTransform" && l[0] !== "a") return R.F(l[0] === "scaleX" ? "CGAffineTransformMakeScale" : l[0] === "translationX" ? "CGAffineTransformMakeTranslation" : "CGAffineTransformMakeRotation", a);
      l.forEach(function (k, i) { if (k) o[k] = a[i]; }); return I.mk(t, o);
    };
    S.std = async function (t, l, a) { // Int("5"), String(x), String(format:)
      var v = nil(a[0]);
      if (!a.length) return t === "String" ? "" : t === "Bool" ? false : 0;
      if (t === "String") {
        if (l[0] === "format") return R.msg(R.cl("NSString"), "stringWithFormat:", a); if (l[0] === "describing" || l[0] === "reflecting") return say(v); if (l[0] === "data" || l[0] === "decoding" || l[0] === "bytes") return v instanceof Array ? I.utf8.from(new Uint8Array(v)) : nil(await R.msg(await R.msg(R.cl("NSString"), "alloc", []), "initWithData:encoding:", [v, 4]));
        if (l[0] === "contentsOf" || l[0] === "contentsOfFile") return nil(await R.msg(R.cl("NSString"), "stringWithContentsOfFile:encoding:error:", [v instanceof Url ? await R.get(v, "path") : v, 4, null])); if (l[0] === "repeating") return String(v).repeat(a[1]); if (l[1] === "radix") { var s = N(v).toString(a[1]); return a[2] === true ? s.toUpperCase() : s; }
        if (Array.isArray(v)) return v.join(""); return v == null ? null : say(v);
      }
      if (t === "Bool") return typeof v === "string" ? (v === "true" ? true : v === "false" ? false : null) : v == null ? null : !!N(v);
      if (v == null) return null;
      if (typeof v === "string") { if (l[1] === "radix") { var q = parseInt(v, a[1]); return q === q ? q : null; } if (t === "Int") return /^[+-]?\d+$/.test(v) ? parseInt(v, 10) : null; return v.trim() !== "" && !/\s/.test(v) && !isNaN(v) ? +v : null; }
      v = typeof v === "object" ? await S.sp(v, "doubleValue") : N(v); if (l[0] === "exactly" && t === "Int" && v % 1) return null;
      return t === "Int" ? Math.trunc(v) : v;
    };
    S.build = async function (c, l, a) {
      var t = c.replace(/^[!@]/, "").replace(/^NS(?=(Array|Dictionary|Set|MutableArray|MutableDictionary|Number|Null|NotificationName)$)/, ""), f = l[0], v = a[0];
      switch (t) {
        case "Array": case "MutableArray": case "ContiguousArray": if (f === "repeating") return Array(N(a[1])).fill(v); return a.length ? S.items(v) : [];
        case "Set": return new Set(a.length ? await S.items(v) : []);
        case "Dictionary": case "MutableDictionary": if (!a.length) return {}; if (f === "grouping") { var g = {}, it = await S.items(v); for (var i = 0; i < it.length; i++) { var k = ky(await a[1](it[i])); (g[k] = g[k] || []).push(it[i]); } return g; } var d = {}; if (isDict(v)) return Object.assign({}, v); (await S.items(v)).forEach(function (p) { d[ky(p[0])] = p[1]; }); return d;
        case "Number": return v; case "Null": return NUL; case "Notification.Name": case "NSNotification.Name": case "NotificationName": case "Selector": case "AnyHashable": case "Character": case "URLRequest1": return v;
        case "DispatchQueue": return new I.Queue(v); case "DispatchGroup": return new I.Group(); case "DispatchSemaphore": return new I.Sem(v); case "DispatchWorkItem": return new JsObj("work", { f: a[a.length - 1], on: true });
        case "Task": return task(a[a.length - 1]); case "UUID": case "NSUUID": if (f === "uuidString") return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? new JsObj("uuid", { s: v.toUpperCase() }) : null; return new JsObj("uuid", { s: (self.crypto && crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); })).toUpperCase() });
        case "Exception": case "GenericException": return new JsObj("exception", { name: v, reason: a[1] || String(v), code: a[2] || "ERR_UNEXPECTED" });
        case "Data": case "NSData": if (f === "base64Encoded") { try { return new I.Bytes(I.unb64(String(v).replace(/\s/g, ""))); } catch (e) { return null; } } if (f === "contentsOf") { var dt = nil(await R.msg(R.cl("NSData"), "dataWithContentsOfURL:", [v])); if (dt == null) throw S.toss(new Err("NSCocoaErrorDomain", 260, { NSLocalizedDescription: "The file couldn’t be opened." })); return dt; } if (Array.isArray(v)) return new I.Bytes(new Uint8Array(v)); if (f === "count") return new I.Bytes(new Uint8Array(N(v))); return v || new I.Bytes(new Uint8Array(0));
        case "URL": case "NSURL": if (f === "resolvingBookmarkData") R.stop("a saved pointer to a file"); if (f === "filePath") return R.msg(R.cl("NSURL"), "fileURLWithPath:", [v]); return v == null ? null : nil(await R.msg(R.cl("NSURL"), f === "string" ? "URLWithString:" : "fileURLWithPath:", [v]));
        case "JSONDecoder": case "JSONEncoder": R.stop(t); break; case "Logger": case "OSLog": return new JsObj("logger", {}); case "CharacterSet": return R.msg(R.cl("NSCharacterSet"), "characterSetWithCharactersInString:", [v]);
        case "Locale": return R.msg(R.cl("NSLocale"), "localeWithLocaleIdentifier:", [v]); case "Calendar": return R.msg(R.cl("NSCalendar"), "calendarWithIdentifier:", [v]); case "TimeZone": return R.msg(R.cl("NSTimeZone"), "timeZoneWithName:", [v]);
        case "AppContext": case "ExpoAppDelegate": R.stop(t);
      }
      if (R.hasF(t) || /^(NSLog|RCTFatal|RCTPresentedViewController)$/.test(t)) return S.sfn(t, l, a);
      if (/^[a-z]/.test(t) || c[0] === "!") R.stop(t + "()");
      var i0 = "init" + l.map(function (x, j) { return (j ? x || "" : x ? "With" + x[0].toUpperCase() + x.slice(1) : "") + ":"; }).join("");
      return nil(await R.msg(await R.msg(R.cl(t), "alloc", []), a.length ? i0 : "init", a));
    };
    function task(f) { var t = new JsObj("task", { off: false }); t.p = Promise.resolve().then(function () { return f ? f() : null; }); t.p.catch(function (e) { I.warn(String((e && e.message) || e)); }); return t; }
    function pseudo(c) { return c instanceof Cls && c.n[0] === "!"; }
    var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

    // ---- what Swift's own types answer ----
    var ONLY = { // properties
      string: { count: function (s) { return Array.from(s).length; }, isEmpty: function (s) { return !s; }, first: function (s) { return s[0] || null; }, last: function (s) { return s[s.length - 1] || null; }, utf8: function (s) { return Array.from(I.utf8.to(s)); }, utf8CString: function (s) { return Array.from(I.utf8.to(s)); }, unicodeScalars: function (s) { return Array.from(s); }, capitalized: function (s) { return s.replace(/\S+/g, function (w) { return w[0].toUpperCase() + w.slice(1).toLowerCase(); }); }, startIndex: function () { return 0; }, endIndex: function (s) { return s.length; }, description: function (s) { return s; }, rawValue: function (s) { return s; }, localized: function (s) { return s; }, removingPercentEncoding: function (s) { try { return decodeURIComponent(s); } catch (e) { return null; } }, indices: function (s) { return Array.from(s).map(function (_, i) { return i; }); }, isNumber: function (s) { return /^\d+$/.test(s); }, isLetter: function (s) { return /^\p{L}+$/u.test(s); }, hashValue: function () { return 0; }, asciiValue: function (s) { return s.charCodeAt(0); } },
      array: { count: function (a) { return a.length; }, isEmpty: function (a) { return !a.length; }, first: function (a) { return a.length ? nil(a[0]) : null; }, last: function (a) { return a.length ? nil(a[a.length - 1]) : null; }, indices: function (a) { return a.map(function (_, i) { return i; }); }, startIndex: function () { return 0; }, endIndex: function (a) { return a.length; }, lazy: function (a) { return a; } },
      dict: { count: function (d) { return Object.keys(d).length; }, isEmpty: function (d) { return !Object.keys(d).length; }, keys: function (d) { return Object.keys(d).map(function (k) { return has(back, k) ? back[k] : k; }); }, values: function (d) { return Object.values(d).map(nil); } },
      number: { doubleValue: N, floatValue: N, intValue: R.I, boolValue: function (n) { return !!n; }, int32Value: R.I, int64Value: R.I, integerValue: R.I, uintValue: R.I, stringValue: function (n) { return say(n); }, description: function (n) { return say(n); }, isNaN: function (n) { return n !== n; }, isInfinite: function (n) { return Math.abs(n) === Infinity; }, isFinite: function (n) { return isFinite(n); }, magnitude: function (n) { return Math.abs(n); }, rawValue: function (n) { return n; }, isEmpty: function (n) { return !n; }, seconds: N, hashValue: N },
      date: { timeIntervalSince1970: function (d) { return +d / 1000; }, timeIntervalSinceNow: function (d) { return (d - Date.now()) / 1000; } },
    };
    function sort(x) { return typeof x === "string" ? "string" : x instanceof I.MStr ? "string" : typeof x === "number" || typeof x === "boolean" ? "number" : Array.isArray(x) ? "array" : x instanceof Set ? "set" : x instanceof Date ? "date" : isDict(x) ? "dict" : null; }
    var URLP = { path: "path", absoluteString: "absoluteString", lastPathComponent: "lastPathComponent", pathExtension: "pathExtension", scheme: "scheme", host: "host", query: "query", fragment: "fragment", isFileURL: "isFileURL", standardizedFileURL: "URLByStandardizingPath", pathComponents: "pathComponents", port: "port", relativePath: "relativePath", absoluteURL: "absoluteURL" };
    S.sp = async function (x, n) { // a property of anything
      x = nil(x); if (x == null) return null;
      if (isRef(x)) return refProp(x, n);
      if (x.$tup) { var ti = x.$tup.indexOf(n); return ti >= 0 ? nil(x[ti]) : /^\d+$/.test(n) ? nil(x[+n]) : S.sp(x[0], n); }
      if (x.$r) { if (n === "lowerBound") return x.a; if (n === "upperBound") return x.b + 1; if (n === "count") return x.b - x.a + 1; }
      if (x instanceof Cls || swiftD(x)) return S.get(x, n);
      var k = sort(x), own = ext(x, n); if (own) return nil(await own(x, n)());
      if (k && has(ONLY[k === "set" ? "array" : k], n)) return ONLY[k === "set" ? "array" : k][n](k === "set" ? Array.from(x) : k === "string" ? str(x) : x);
      if (n === "self") return x; if (n === "description" || n === "debugDescription") return say(x);
      if (x instanceof Url) return nil(await R.get(x, URLP[n] || n));
      if (x instanceof I.Struct) { if (x.$t === "CGRect") { var m = /^(min|mid|max)([XY])$/.exec(n); if (m) { var ax = m[2] === "X", o = ax ? x.origin.x : x.origin.y, s = ax ? x.size.width : x.size.height; return m[1] === "min" ? o : m[1] === "max" ? o + s : o + s / 2; } if (n === "width" || n === "height") return x.size[n]; } if (n === "seconds") return R.F("CMTimeGetSeconds", [x]); if (/^is(Numeric|Valid)$/.test(n)) return !!(x.flags & 1); if (n === "isIndefinite") return !!(x.flags & 16); return nil(x[n]); }
      if (x instanceof Err) { if (n === "localizedDescription" || n === "domain" || n === "code" || n === "userInfo") return nil(await R.get(x, n)); return null; }
      if (x instanceof I.Bytes) { if (n === "count") return x.b.length; if (n === "isEmpty") return !x.b.length; if (n === "bytes") return Array.from(x.b); }
      if (x instanceof Error) return S.sp(S.err(x), n);
      if (x instanceof JsObj) { if (has(JP, x.t) && has(JP[x.t], n)) return JP[x.t][n](x); if (n in x && typeof x[n] !== "undefined") return nil(x[n]); try { return nil(await R.get(x, n)); } catch (e) { return S.sw(x, n, [], []); } }
      if (x.$res) return null;
      R.stop((x.t || typeof x) + "." + n);
    };
    var ups = {};
    async function refProp(x, n) { var own = ext(x, n); if (own) return nil(await own(x, n)()); if (n === "self") return x; if (n === "description" || n === "debugDescription") return say(x); var r = await classesOf(x, function (c) { return C.prop(c, false, n); }); if (/NSError$|Error$/.test(x.className) && n === "errorCode") r = { n: "code" }; if (n === "rawValue") return x; if (n === "count" && /Data/.test(x.className)) return nil(await R.get(x, "length")); if (n === "uuidString") r = { n: "UUIDString" }; return nil(await R.get(x, r ? r.n : n)); }
    async function classesOf(x, f) { // the class's own name, then those above it
      var c = String(x.className || ""), r = f(c); if (r) return r;
      if (C.has(c)) return null;
      ups[c] = ups[c] || (async function () { try { var s = x, out = []; for (var i = 0; i < 6; i++) { s = await R.get(s, "superclass"); if (!(s instanceof Cls)) break; out.push(s.n); if (C.has(s.n)) break; } return out; } catch (e) { return []; } })();
      var l = await ups[c]; for (var i = 0; i < l.length; i++) { r = f(l[i]); if (r) return r; } return null;
    }
    function ext(x, sel) { // added by the package to a type that isn't its own
      var k = sort(x), names = k === "string" ? ["String", "NSString"] : k === "number" ? ["Int", "Double", "CGFloat", "NSNumber", "Bool"] : k === "array" ? ["Array"] : k === "dict" ? ["Dictionary"] : k === "date" ? ["Date", "NSDate"] : x instanceof Url ? ["URL", "NSURL"] : x instanceof I.Struct ? [x.$t] : x instanceof I.Bytes ? ["Data", "NSData"] : null;
      if (names) { for (var i = 0; i < names.length; i++) { var d = types[names[i]]; if (d && has(d.inst, sel)) return d.inst[sel]; } return null; }
      if (isRef(x)) for (var t in types) if (types[t].kind === "ext" && has(types[t].inst, sel) && (x.className === t || x.className === "NS" + t || /^(NSObject|UIView|UIViewController|UIApplication|UIImage)$/.test(t))) return types[t].inst[sel];
      return null;
    }
    async function filt(a, f) { var o = []; for (var i = 0; i < a.length; i++) if (S.yes(await f(a[i]))) o.push(a[i]); return o; }
    async function order(a, lt) { var l = a.slice(); for (var i = 1; i < l.length; i++) { var x = l[i], j = i; while (j > 0 && S.yes(await lt(x, l[j - 1]))) { l[j] = l[j - 1]; j--; } l[j] = x; } return l; }
    var less = function (a, b) { return S.op("<", a, b); };
    var LIST = {
      union: function (a, l, p) { return new Set(a.concat(Array.from(p[0]))); }, intersection: async function (a, l, p) { var b = Array.from(p[0]); return new Set(a.filter(function (x) { return b.some(function (y) { return S.eq(x, y); }); })); }, subtracting: function (a, l, p) { var b = Array.from(p[0]); return new Set(a.filter(function (x) { return !b.some(function (y) { return S.eq(x, y); }); })); },
      map: async function (a, l, p) { var o = []; for (var i = 0; i < a.length; i++) o.push(await p[0](a[i])); return o; }, compactMap: async function (a, l, p) { return (await LIST.map(a, l, p)).filter(function (x) { return nil(x) != null; }); }, flatMap: async function (a, l, p) { var o = await LIST.map(a, l, p), r = []; o.forEach(function (x) { if (Array.isArray(x)) r.push.apply(r, x); else if (x != null) r.push(x); }); return r; },
      filter: function (a, l, p) { return filt(a, p[0]); }, forEach: async function (a, l, p) { for (var i = 0; i < a.length; i++) await p[0](a[i]); return null; }, reduce: async function (a, l, p) { if (l[0] === "into") { var box = { v: S.cv(p[0]) }; for (var j = 0; j < a.length; j++) { if (typeof box.v === "object") await p[1](box.v, a[j]); else R.stop("reduce(into:) of a number"); } return box.v; } var v = p[0]; for (var i = 0; i < a.length; i++) v = await p[1](v, a[i]); return v; },
      contains: async function (a, l, p) { if (l[0] === "where" || typeof p[0] === "function") { for (var i = 0; i < a.length; i++) if (S.yes(await p[0](a[i]))) return true; return false; } var v = p[0] && p[0].$imp ? p[0].$imp : null; return a.some(function (x) { return v ? S.isCase(x, v) : S.eq(x, p[0]); }); }, allSatisfy: async function (a, l, p) { return (await filt(a, p[0])).length === a.length; }, first: async function (a, l, p) { for (var i = 0; i < a.length; i++) if (S.yes(await p[0](a[i]))) return a[i]; return null; }, last: function (a, l, p) { return LIST.first(a.slice().reverse(), l, p); },
      firstIndex: async function (a, l, p) { for (var i = 0; i < a.length; i++) if (l[0] === "where" || typeof p[0] === "function" ? S.yes(await p[0](a[i])) : S.eq(a[i], p[0])) return i; return null; }, sorted: function (a, l, p) { return order(a, p[0] || less); }, reversed: function (a) { return a.slice().reverse(); }, joined: function (a, l, p) { return Array.isArray(a[0]) ? [].concat.apply([], a) : a.join(p.length ? p[0] : ""); }, enumerated: function (a) { return a.map(function (x, i) { return S.tup([i, x], ["offset", "element"]); }); },
      prefix: async function (a, l, p) { if (typeof p[0] === "function") { var i = 0; while (i < a.length && S.yes(await p[0](a[i]))) i++; return a.slice(0, i); } return a.slice(0, p[0]); }, suffix: function (a, l, p) { return p[0] ? a.slice(-p[0]) : []; }, dropFirst: function (a, l, p) { return a.slice(p.length ? p[0] : 1); }, dropLast: function (a, l, p) { return a.slice(0, a.length - (p.length ? p[0] : 1)); }, min: async function (a, l, p) { return (await order(a, p[0] || less))[0]; }, max: async function (a, l, p) { var o = await order(a, p[0] || less); return o.length ? o[o.length - 1] : null; }, randomElement: function (a) { return a.length ? a[Math.floor(Math.random() * a.length)] : null; }, shuffled: function (a) { return a.slice().sort(function () { return Math.random() - 0.5; }); }, makeIterator: function (a) { return new JsObj("iter", { a: a.slice() }); }, elementsEqual: function (a, l, p) { return S.eq(a, p[0]); }, split: function (a) { return a; },
      isSubset: function (a, l, p) { var b = Array.from(p[0]); return a.every(function (x) { return b.some(function (y) { return S.eq(x, y); }); }); }, isSuperset: function (a, l, p) { return LIST.isSubset(Array.from(p[0]), l, [a]); }, isDisjoint: function (a, l, p) { var b = Array.from(p[0]); return !a.some(function (x) { return b.some(function (y) { return S.eq(x, y); }); }); }, withUnsafeBufferPointer: function () { R.stop("raw memory"); }, withUnsafeBytes: function () { R.stop("raw memory"); },
    };
    var CHANGE = {
      append: function (a, l, p) { if (l[0] === "contentsOf") a.push.apply(a, Array.isArray(p[0]) ? p[0] : Array.from(p[0] || [])); else a.push(R.box(p[0])); return null; }, insert: function (a, l, p) { a.splice(p[1], 0, p[0]); return null; }, remove: function (a, l, p) { return a.splice(p[0], 1)[0]; }, removeAll: async function (a, l, p) { if (l[0] === "where" || typeof p[0] === "function") { var bad = await filt(a, p[0]), keep = a.filter(function (x) { return bad.indexOf(x) < 0; }); a.length = 0; a.push.apply(a, keep); } else a.length = 0; return null; }, removeFirst: function (a, l, p) { return p.length ? (a.splice(0, p[0]), null) : a.shift(); }, removeLast: function (a, l, p) { return p.length ? (a.splice(a.length - p[0]), null) : a.pop(); }, popLast: function (a) { return a.length ? a.pop() : null; }, sort: async function (a, l, p) { var o = await order(a, p[0] || less); a.length = 0; a.push.apply(a, o); return null; }, reverse: function (a) { a.reverse(); return null; }, swapAt: function (a, l, p) { var t = a[p[0]]; a[p[0]] = a[p[1]]; a[p[1]] = t; return null; }, reserveCapacity: function () { return null; },
    };
    var DICT = { removeValue: function (d, l, p) { var k = ky(p[0]), v = has(d, k) ? nil(d[k]) : null; delete d[k]; return v; }, updateValue: function (d, l, p) { var k = ky(p[1]), v = has(d, k) ? nil(d[k]) : null; d[k] = p[0]; return v; }, removeAll: function (d) { for (var k in d) delete d[k]; return null; }, mapValues: async function (d, l, p) { var o = {}; for (var k in d) o[k] = await p[0](nil(d[k])); return o; }, compactMapValues: async function (d, l, p) { var o = {}; for (var k in d) { var v = await p[0](nil(d[k])); if (v != null) o[k] = v; } return o; }, merging: async function (d, l, p) { var o = Object.assign({}, d); await DICT.merge(o, l, p); return o; }, merge: async function (d, l, p) { var b = p[0] || {}; for (var k in b) d[k] = has(d, k) && p[1] ? await p[1](nil(d[k]), nil(b[k])) : b[k]; return null; }, filter: async function (d, l, p) { var o = {}; for (var k in d) if (S.yes(await p[0](S.tup([k, nil(d[k])], ["key", "value"])))) o[k] = d[k]; return o; }, index: function (d, l, p) { return has(d, ky(p[0])) ? ky(p[0]) : null; }, setValue: function (d, l, p) { d[ky(p[1])] = p[0]; return null; }, object: function (d, l, p) { return S.at(d, p[0]); }, value: function (d, l, p) { return S.at(d, p[0]); } };
    var TEXT = {
      hasPrefix: function (s, l, p) { return s.startsWith(str(p[0])); }, hasSuffix: function (s, l, p) { return s.endsWith(str(p[0])); }, lowercased: function (s) { return s.toLowerCase(); }, uppercased: function (s) { return s.toUpperCase(); }, contains: function (s, l, p) { return typeof p[0] === "function" ? LIST.contains(Array.from(s), l, p) : s.indexOf(str(p[0])) >= 0; }, components: function (s, l, p) { var d = p[0]; return d instanceof JsObj ? s.split(new RegExp(d.re)) : s.split(str(d)); }, split: function (s, l, p) { var f = l[0] === "separator" ? str(p[0]) : " ", o = s.split(f), m = l.indexOf("maxSplits"); if (m > 0 && o.length > p[m] + 1) o = o.slice(0, p[m]).concat(o.slice(p[m]).join(f)); return l.indexOf("omittingEmptySubsequences") > 0 ? o : o.filter(Boolean); }, replacingOccurrences: function (s, l, p) { var re = p[2] && N(p[2]) & 1024 || p[2] && p[2].$imp === "regularExpression"; return re ? s.replace(new RegExp(p[0], "g"), p[1]) : s.split(str(p[0])).join(str(p[1])); }, replacing: function (s, l, p) { return s.split(str(p[0])).join(str(p[1])); }, trimmingCharacters: function (s, l, p) { return R.msg(s, "stringByTrimmingCharactersInSet:", [p[0] && p[0].$imp ? null : p[0]]); },
      append: function () { R.stop("text that changes in place"); }, data: function (s) { return new I.Bytes(I.utf8.to(s)); }, appending: function (s, l, p) { return s + str(p[0]); }, appendingPathComponent: function (s, l, p) { return R.msg(s, "stringByAppendingPathComponent:", p); }, addingPercentEncoding: function (s) { return encodeURI(s); }, padding: function (s, l, p) { return s.length > p[0] ? s.slice(0, p[0]) : s.padEnd(p[0], p[1]); }, index: function (s, l, p) { return l.indexOf("offsetBy") > 0 ? p[0] + p[1] : p[0] + 1; }, distance: function (s, l, p) { return p[1] - p[0]; }, range: function (s, l, p) { var i = s.indexOf(str(p[0])); return i < 0 ? null : S.range(i, i + p[0].length, 1); }, caseInsensitiveCompare: function (s, l, p) { return I.cmp(s.toLowerCase(), p[0].toLowerCase()); }, compare: function (s, l, p) { return I.cmp(s, p[0]); }, isEqual: function (s, l, p) { return s === str(p[0]); }, cString: function (s) { return s; }, prefix: function (s, l, p) { return s.slice(0, p[0]); }, suffix: function (s, l, p) { return p[0] ? s.slice(-p[0]) : ""; }, dropFirst: function (s, l, p) { return s.slice(p.length ? p[0] : 1); }, dropLast: function (s, l, p) { return s.slice(0, s.length - (p.length ? p[0] : 1)); }, reversed: function (s) { return Array.from(s).reverse().join(""); }, firstIndex: function (s, l, p) { var i = s.indexOf(str(p[l.indexOf("of") >= 0 ? 0 : 0])); return i < 0 ? null : i; }, filter: async function (s, l, p) { return (await filt(Array.from(s), p[0])).join(""); }, withCString: function () { R.stop("raw memory"); }, write: async function (s, l, p) { await R.msg(new I.Bytes(I.utf8.to(s)), p[0] instanceof Url ? "writeToURL:atomically:" : "writeToFile:atomically:", [p[0], true]); return null; },
    };
    var NUM = { rounded: function (n, l, p) { var m = p[0] && p[0].$imp; return m === "up" ? Math.ceil(n) : m === "down" ? Math.floor(n) : m === "towardZero" ? Math.trunc(n) : Math.sign(n) * Math.round(Math.abs(n)); }, advanced: function (n, l, p) { return n + p[0]; }, contains: function (n, l, p) { var b = N(p[0]); return b !== 0 && R.bit(n, "&", b) === b; }, union: function (n, l, p) { return R.bit(n, "|", N(p[0])); }, intersection: function (n, l, p) { return R.bit(n, "&", N(p[0])); }, isMultiple: function (n, l, p) { return n % p[0] === 0; }, truncatingRemainder: function (n, l, p) { return n % p[0]; }, isEqual: function (n, l, p) { return n === p[0]; }, distance: function (n, l, p) { return p[0] - n; } };
    var JP = { uuid: { uuidString: function (x) { return x.s; }, description: function (x) { return x.s; } }, appContext: {}, promise: {}, exception: { description: function (x) { return x.reason; }, localizedDescription: function (x) { return x.reason; }, code: function (x) { return x.code; }, reason: function (x) { return x.reason; } }, work: { isCancelled: function (x) { return !x.on; } }, task: { isCancelled: function (x) { return x.off; }, value: function (x) { return x.p; } } };
    var JS = {
      continuation: { resume: function (c, l, p) { if (l[0] === "throwing") c.no(S.toss(p[0])); else if (l[0] === "with") p[0].$res === "failure" ? c.no(S.toss(p[0].a[0])) : c.ok(p[0].a[0]); else c.ok(p.length ? p[0] : null); return null; } },
      work: { cancel: function (w) { w.on = false; return null; }, perform: function (w) { return w.f(); } }, task: { cancel: function (t) { t.off = true; return null; } }, logger: {}, iter: { next: function (i) { return i.a.length ? i.a.shift() : null; } }, DSL: {},
    };
    S.mut = async function (x, n, l, p, put) {
      var v = nil(x), t = str(v), q = p[0], r = null;
      if (t != null) { var w = t; if (n === "append") w = t + (l[0] === "contentsOf" && Array.isArray(q) ? q.join("") : say(q)); else if (n === "write") w = t + say(q); else if (n === "insert") w = t.slice(0, p[1]) + say(q) + t.slice(p[1]); else if (n === "removeAll") w = ""; else if (n === "removeFirst") { r = t[0]; w = t.slice(p.length ? q : 1); } else if (n === "removeLast" || n === "popLast") { r = t[t.length - 1] || null; w = t.slice(0, t.length - (p.length ? q : 1)); } else if (n === "remove") { r = t[q]; w = t.slice(0, q) + t.slice(q + 1); } await put(w); return r; }
      if (typeof v === "boolean" && n === "toggle") { await put(!v); return null; }
      if (typeof v === "number") { var b = N(q); await put(n === "insert" || n === "formUnion" ? R.bit(v, "|", b) : n === "remove" || n === "subtract" ? R.bit(v, "&", R.not(b)) : n === "formIntersection" ? R.bit(v, "&", b) : n === "negate" ? -v : NUM.rounded(v, l, p)); return null; }
      var done = await S.sw(x, n, l, p); if (Array.isArray(x) || x instanceof Set || isDict(x)) await put(x); return done;
    };
    async function refCall(x, n, l, p) {
        var own = ownExt(x, n, l); if (own) return nil(await own.f(x, own.s).apply(null, own.map.map(function (i) { return i < 0 ? undefined : p[i]; })));
        if (/UserDefaults/.test(x.className) && n === "set") return nil(await R.msg(x, "setObject:forKey:", p));
        if (/Data/.test(x.className) && n === "base64EncodedString") return R.msg(x, "base64EncodedStringWithOptions:", [0]);
        var r = await classesOf(x, function (c) { return C.resolve(c, false, n, l); });
        if (!r) r = { sel: n + l.map(function (q, i) { return (i ? q || "" : q ? (/^(with|for|from|to|by|at|in|on|of|and|using|as|into)([A-Z]|$)/.test(q) ? "" : "With") + q[0].toUpperCase() + q.slice(1) : "") + ":"; }).join(""), more: 0 };
        for (var m = 0; m < r.more; m++) p.push(null);
        return nil(await R.msg(x, r.sel, p));
    }
    S.sw = async function (x, n, l, p) { // a method of anything, by its Swift name
      x = nil(x); if (x == null) return null;
      p = p.map(function (v) { return v === undefined ? null : v; });
      if (x instanceof Cls) return onClass(x, n, l, p);
      // Optional's map: on one value, not on a list
      if (isRef(x)) return /^(map|flatMap)$/.test(n) && p.length === 1 && typeof p[0] === "function" && !isRef(p[0]) ? p[0](x) : refCall(x, n, l, p);
      if (x.t === "DSL") return x;
      var d = swiftD(x);
      if (d) {
        var f = idx(d, n, l); if (f) return S.msg(x, f.s, f.map.map(function (i) { return i < 0 ? undefined : p[i]; }));
        if (d.cases.length && n === "hash") return null;
        var up = expoSw(x, n, l, p); if (up !== undefined) return up;
        if (x.nat) return S.sw(x.nat, n, l, p);
        var v = has(x.iv, n) ? x.iv[n] : undefined; if (typeof v === "function") return S.run(v, p);
        R.stop(d.n + "." + n + "()");
      }
      if (x.$r) return n === "contains" ? S.within(p[0], x) : LIST[n] ? LIST[n](await S.items(x), l, p) : R.stop("a range's " + n);
      if (x.$res) { if (n === "get") { if (x.$res === "success") return x.a[0]; throw S.toss(x.a[0]); } }
      var k = sort(x), own = ownExt(x, n, l); if (own) return nil(await own.f(x, own.s).apply(null, own.map.map(function (i) { return i < 0 ? undefined : p[i]; })));
      if ((n === "map" || n === "flatMap") && k !== "array" && k !== "dict" && k !== "set" && p.length === 1 && typeof p[0] === "function") return p[0](x);
      if (k === "string") { x = str(x); if (has(TEXT, n)) return TEXT[n](x, l, p); if (has(LIST, n)) return LIST[n](Array.from(x), l, p); }
      if (k === "number" && has(NUM, n)) return NUM[n](N(x), l, p);
      if (k === "array") { if (has(CHANGE, n)) return CHANGE[n](x, l, p); if (has(LIST, n)) return nil(await LIST[n](x, l, p)); if (n === "write") return null; }
      if (k === "set") { if (n === "insert") { if (!(await LIST.contains(Array.from(x), [null], p))) x.add(p[0]); return null; } if (n === "remove") { var hit = null; x.forEach(function (y) { if (S.eq(y, p[0])) { hit = y; x.delete(y); } }); return hit; } if (n === "removeAll") { x.clear(); return null; } if (n === "union") return new Set(Array.from(x).concat(Array.from(p[0]))); if (n === "subtracting") return new Set(Array.from(x).filter(function (y) { return !Array.from(p[0]).some(function (z) { return S.eq(y, z); }); })); if (n === "intersection") return new Set(Array.from(x).filter(function (y) { return Array.from(p[0]).some(function (z) { return S.eq(y, z); }); })); if (has(LIST, n)) { var so = await LIST[n](Array.from(x), l, p); return n === "filter" ? new Set(so) : so; } }
      if (k === "dict") { if (has(DICT, n)) return DICT[n](x, l, p); if (has(LIST, n)) return nil(await LIST[n](await S.items(x), l, p)); }
      if (k === "date") { if (n === "timeIntervalSince") return (x - p[0]) / 1000; if (n === "addingTimeInterval") return new Date(+x + N(p[0]) * 1000); if (n === "compare") return I.cmp(x, p[0]); }
      if (x instanceof I.Queue) return queue(x, n, l, p);
      if (x instanceof I.Group) { if (n === "enter" || n === "leave") return R.F("dispatch_group_" + n, [x]); if (n === "notify") return R.F("dispatch_group_notify", [x, null, p[p.length - 1]]); if (n === "wait") return R.F("dispatch_group_wait", [x]); }
      if (x instanceof I.Sem) return n === "signal" ? R.F("dispatch_semaphore_signal", [x]) : R.F("dispatch_semaphore_wait", [x, p.length ? N(p[0]) * 1000 : 1e18]).then(function (r) { return { $res: r ? "timedOut" : "success", n: r ? "timedOut" : "success", a: [] }; });
      if (x instanceof Url) return url(x, n, l, p);
      if (x instanceof I.Bytes) { if (n === "base64EncodedString") return I.b64(x.b); if (n === "write") { await R.msg(x, p[0] instanceof Url ? "writeToURL:atomically:" : "writeToFile:atomically:", [p[0], true]); return null; } if (n === "map") return LIST.map(Array.from(x.b), l, p); if (n === "subdata") return new I.Bytes(x.b.slice(p[0].a, p[0].b + 1)); if (n === "append") return R.msg(x, "appendData:", p); }
      if (x instanceof JsObj) { if (x.t === "logger") { I.log(say(p[p.length - 1])); return null; } var e = expoSw(x, n, l, p); if (e !== undefined) return e; if (has(JS, x.t) && has(JS[x.t], n)) return JS[x.t][n](x, l, p); return nil(await R.msg(x, n + l.map(function (q, i) { return (i ? q || "" : q ? q[0].toUpperCase() + q.slice(1) : "") + ":"; }).join(""), p)); }
      if (x instanceof I.Struct) { if (n === "contains") return p[0].x >= x.origin.x && p[0].x < x.origin.x + x.size.width && p[0].y >= x.origin.y && p[0].y < x.origin.y + x.size.height; if (n === "insetBy") return R.F("CGRectInset", [x].concat(p)); if (n === "offsetBy") return R.F("CGRectOffset", [x].concat(p)); if (n === "scaledBy") return R.F("CGAffineTransformScale", [x].concat(p)); if (n === "translatedBy") return R.F("CGAffineTransformTranslate", [x].concat(p)); if (n === "rotated") return R.F("CGAffineTransformRotate", [x].concat(p)); }
      if (typeof x === "function" && !isRef(x)) return S.run(x, p);
      R.stop((x.t || k || typeof x) + "." + n + "()");
    };
    function ownExt(x, n, l) { var k = sort(x); for (var t in types) { var d = types[t]; if (d.kind !== "ext") continue; var i = idx(d, n, l); if (!i || i.st) continue; var f = ext(x, i.s); if (f) return { f: f, s: i.s, map: i.map }; } return null; }
    function queue(q, n, l, p) { var f = p[p.length - 1]; if (f instanceof JsObj && f.t === "work") { var w = f; f = async function () { return w.on ? w.f() : null; }; } if (n === "async" || n === "addOperation") { I.later(f); return null; } if (n === "asyncAfter") { I.later(f, Math.max(0, N(p[0]) * 1000)); return null; } if (n === "sync") return f(); if (/^dispatchPrecondition|^activate|^setTarget|^cancelAllOperations/.test(n)) return null; R.stop("a queue's " + n); }
    async function url(x, n, l, p) {
      if (n === "appendingPathComponent" || n === "appending") return R.msg(x, "URLByAppendingPathComponent:", [p[0]]); if (n === "appendingPathExtension") return R.msg(x, "URLByAppendingPathExtension:", p); if (n === "deletingLastPathComponent") return R.get(x, "URLByDeletingLastPathComponent"); if (n === "deletingPathExtension") return R.get(x, "URLByDeletingPathExtension"); if (n === "path") return R.get(x, "path");
      if (n === "resourceValues") { var v = await R.msg(x, "resourceValuesForKeys:error:", [Array.from(p[0]), null]); return new JsObj("resource", { v: v, fileSize: v && nil(v.NSURLFileSizeKey), name: v && nil(v.NSURLNameKey), isDirectory: v && nil(v.NSURLIsDirectoryKey) }); }
      return nil(await R.msg(x, n + (p.length ? ":" : ""), p));
    }
    async function onClass(c, n, l, p) {
      var d = types[c.n], name = c.n.replace(/^!/, "");
      if (d) {
        var f = idx(d, n, l); if (f) return S.msg(c, f.s, f.map.map(function (i) { return i < 0 ? undefined : p[i]; }));
        var st = await statics(c, n); if (st) return S.run(st.v, p);
        if (n === "init") return S.maker(c.n, l.map(function (q) { return q || "_"; })).apply(null, p);
        var top = I.top(d); if (top && !/^(ExpoModule|NSObject|Exception|ExpoView)$/.test(top)) return onClass(R.cl(top), n, l, p);
      }
      if (/^Dispatch/.test(name)) { if (n === "now") return 0; if (n === "main") return I.main; if (n === "global") return I.back0; }
      if (name === "Task") { if (n === "sleep") { var s = N(p[0]); await wait(l[0] === "nanoseconds" ? s / 1e6 : s * 1000); return null; } if (n === "detached") return task(p[p.length - 1]); if (n === "yield") return wait(0); if (n === "isCancelled") return false; if (n === "checkCancellation") return null; }
      if (name === "MainActor" && (n === "run" || n === "assumeIsolated")) return p[p.length - 1]();
      if (name === "AppStore" && n === "requestReview") return R.msg(R.cl("SKStoreReviewController"), "requestReviewInScene:", p);
      if (name === "Permissions" || name === "EXPermissionsMethodsDelegate") return permissions(n, l, p);
      if (/^(SceneGeometry|Utilities)$/.test(name)) { if (n === "currentViewController") return topController(); if (/Scene$/.test(n)) return scene(); if (n === "displayScale") return R.get(await R.get(R.cl("UIScreen"), "mainScreen"), "scale"); if (n === "interfaceOrientation") { var sc = await scene(); return sc ? R.get(sc, "interfaceOrientation") : 1; } if (n === "keyWindow") return window0(); }
      if (name === "EXUtilities" && n === "nsDate") return p[0] == null ? null : new Date(N(p[0]));
      if (name === "EXUtilities" && /^(perform|catchException|run)/.test(n)) { var ef = p.filter(function (x) { return typeof x === "function"; })[0]; return ef ? ef() : null; }
      if (name === "FileSystemUtilities") { if (/^(isReadable|isWritable|ensureDirExists)/.test(n)) { if (/^ensure/.test(n)) await R.msg(await R.get(R.cl("NSFileManager"), "defaultManager"), "createDirectoryAtPath:withIntermediateDirectories:attributes:error:", [await R.get(p[p.length - 1], "path"), true, null, null]); return true; } if (/^generateCachePath/.test(n)) { var ext1 = p[l.indexOf("extension")] || "", dir1 = p[l.indexOf("in")] || "", root = await R.F("NSTemporaryDirectory", []); return String(root).replace(/\/?$/, "/") + (dir1 ? dir1 + "-" : "") + (await S.build("!UUID", [], [])).s + ext1; } }
      if (/^(Locale|TimeZone|Calendar|CharacterSet)$/.test(name)) return p.length ? S.build("!" + name, l, p) : S.imp(name, n);
      if (name === "Thread" || name === "NSThread") return n === "isMainThread" || n === "main" ? true : null;
      var r = C.resolve(name, true, n, l) || (C.has("NS" + name) && (name = "NS" + name, C.resolve(name, true, n, l)));
      if (r) { for (var m = 0; m < r.more; m++) p.push(null); return nil(await R.msg(R.cl(name), r.sel, p)); }
      if (c.n[0] === "!") R.stop(name + "." + n);
      return nil(await R.msg(R.cl(name), n + l.map(function (q, i) { return (i ? q || "" : q ? "With" + q[0].toUpperCase() + q.slice(1) : "") + ":"; }).join(""), p));
    }
    S.sfn = async function (n, l, a) { // functions with no owner
      switch (n) {
        case "print": case "debugPrint": case "NSLog": case "os_log": I.log(n === "NSLog" ? a.map(say).join(" ") : a.filter(function (_, i) { return !l[i]; }).map(function (x) { return say(x); }).join(" ")); return null;
        case "fatalError": case "preconditionFailure": case "assertionFailure": throw new Error(say(a[0]) || "fatalError");
        case "precondition": case "assert": if (!S.yes(a[0])) throw new Error(say(a[1]) || "precondition"); return null;
        case "max": return a.reduce(function (x, y) { return S.op(">", y, x) ? y : x; }); case "min": return a.reduce(function (x, y) { return S.op("<", y, x) ? y : x; }); case "abs": return Math.abs(N(a[0])); case "swap": return S.op("swap");
        case "zip": { var p = await S.items(a[0]), q = await S.items(a[1]); return p.slice(0, q.length).map(function (x, i) { return S.tup([x, q[i]], []); }); }
        case "stride": { var o = [], st = N(a[2]); for (var v = N(a[0]); l[1] === "to" ? (st > 0 ? v < a[1] : v > a[1]) : (st > 0 ? v <= a[1] : v >= a[1]); v += st) o.push(v); return o; }
        case "Mirror": case "withUnsafePointer": case "withUnsafeMutablePointer": case "withUnsafeBytes": R.stop(n);
        case "RCTPresentedViewController": return topController(); case "dispatchPrecondition": return null; case "RCTFatal": I.warn(say(a[0])); return null;
        case "autoreleasepool": case "withExtendedLifetime": case "withAnimation": return a[a.length - 1]();
      }
      if (R.hasF(n)) return nil(await R.F(n, a));
      R.stop("the function " + n + "()");
    };

    // ---- Expo Modules ----
    async function scene() { var s = await S.items(nil(await R.get(await R.get(R.cl("UIApplication"), "sharedApplication"), "connectedScenes"))); for (var i = 0; i < s.length; i++) if ((await R.get(s[i], "activationState")) === 0 && (await R.msg(s[i], "isKindOfClass:", [R.cl("UIWindowScene")]))) return s[i]; return s[0] || null; }
    async function window0() { var s = await scene(), w = (s && nil(await R.get(s, "windows"))) || []; for (var i = 0; i < w.length; i++) if (await R.get(w[i], "isKeyWindow")) return w[i]; return w[0] || null; }
    async function topController() { var s = await scene(), w = s && nil(await R.get(s, "windows")), c = null; w = w || []; for (var i = 0; i < w.length; i++) if (!c || (await R.get(w[i], "isKeyWindow"))) c = nil(await R.get(w[i], "rootViewController")) || c; for (var g = 0; c && g < 20; g++) { var p = nil(await R.get(c, "presentedViewController")); if (!p) break; c = p; } return c; }
    var PST = ["denied", "granted", "undetermined"];
    async function permission(req) { var x = req instanceof Cls ? await S.make(req.n, "init", []) : req, r = await S.sw(x, "getPermissions", [], []); return reply(r); }
    function reply(r) { var o = Object.assign({}, R.toJS(r)), s = o.status; s = s && typeof s === "object" ? 2 : s; if (typeof s === "number") { o.status = PST[s] || "undetermined"; o.granted = s === 1; o.canAskAgain = o.canAskAgain === undefined ? s !== 0 : o.canAskAgain; o.expires = "never"; } return o; }
    async function permissions(n, l, p) {
      if (/^register/.test(n)) return null;
      var req = p.filter(function (x) { return x instanceof Cls || x instanceof Obj; })[0], ok = p.filter(function (x) { return typeof x === "function"; })[0], no = p.filter(function (x) { return typeof x === "function"; })[1];
      if (!req) R.stop("asking for a permission");
      if (/^hasGranted/.test(n)) return (await permission(req)).granted === true;
      if (/^getPermission/.test(n)) { await ok(await permission(req)); return null; }
      var was = await permission(req); if (was.status !== "undetermined" || !was.canAskAgain) { await ok(was); return null; }
      var x = req instanceof Cls ? await S.make(req.n, "init", []) : req, done = R.blk(async function (r) { await ok(reply(r)); return null; }, "@");
      await S.sw(x, "requestPermissions", ["resolver", "rejecter"], [done, no || function () {}]); return null;
    }
    S.K = async function (n) { if (/^EXPermissionStatus/.test(n)) return PST.indexOf(n.slice(18).toLowerCase()); if (n === "nan") return NaN; var v = nil(await R.K(n)); return v; };
    var app = new JsObj("appContext", {});
    S.appContext = function () { return app; };
    var ACP = { utilities: app, permissions: app, constants: app, eventEmitter: null, fileSystem: app, reactBridge: null, moduleRegistry: null, activityProvider: app, imageLoader: app, appCodeSignEntitlements: app, hostingRuntimeContext: app };
    JP.appConfig = {}; [["cacheDirectory", 13], ["documentDirectory", 9]].forEach(function (d) { JP.appConfig[d[0]] = async function () { return R.msg(R.cl("NSURL"), "fileURLWithPath:", [(await R.F("NSSearchPathForDirectoriesInDomains", [d[1], 1, true]))[0]]); }; });
    ACP.config = new JsObj("appConfig", {});
    JP.appContext = {}; Object.keys(ACP).forEach(function (k) { JP.appContext[k] = function () { return ACP[k]; }; });
    function expoSw(x, n, l, p) {
      if (x === app) { if (n === "currentViewController") return topController(); if (/^register/.test(n)) return null; if (/Permission/.test(n)) return permissions(/^(get|has)/.test(n) ? n : "ask", l, p); R.stop("the app context's " + n); }
      if (x instanceof JsObj && x.t === "promise") { if (n === "resolve") { x.ok(p.length ? p[0] : null); return null; } if (n === "reject") { if (p.length > 1) { var e = new Error(say(p[1])); e.code = say(p[0]); x.no(e); } else x.no(S.toss(p[0])); return null; } if (n === "settle") return JS.continuation.resume({ ok: x.ok, no: x.no }, ["with"], p); }
      if (x instanceof Obj) {
        if (n === "sendEvent" && l[0] === "withName") return R.msg(x, "sendEventWithName:body:", p); if (n === "sendEvent" && x.expo) return S.sendEvent(x, p);
        if (/Exception$/.test(I.top(x.d) || "") && (n === "causedBy" || n === "withCause")) { x.iv.cause = p[0]; return x; }
      }
      if (x instanceof JsObj && x.t === "exception" && n === "causedBy") return x;
      return undefined;
    }
    JP.promise = { legacyResolver: function (x) { return R.blk(async function (v) { x.ok(v); return null; }, "@"); }, legacyRejecter: function (x) { return R.blk(async function (c, m) { var e = new Error(say(m)); e.code = say(c); x.no(e); return null; }, "@@@"); } };
    JP.promise.resolver = JP.promise.legacyResolver;
    S.typed = function (f, ps, ret) { f.ps = ps; f.ret = ret; return f; };
    S.dsl = function (x, name, l, a) { return new JsObj("DSL", { k: name, l: l, a: a }); };
    S.sendEvent = function (x, p) { var b = p.length > 1 ? jsOut(p[1]) : undefined; (x.hear[p[0]] || []).slice().forEach(function (f) { f(b); }); I.emit(x.expo, p[0], b); return null; };
    /** What Swift gives, as plain JavaScript. */
    function jsOut(v) {
      v = nil(v); if (v == null) return null; if (v instanceof Obj) { for (var c = v.d; c; c = I.chain(c)) if (c.js) return c.js(v); if (v.n) { var r = S.raw(v); return r === v ? v.n : r; } var o = {}; (v.d.fields || []).forEach(function (f) { if (v.iv[f[0]] !== undefined) o[f[0]] = jsOut(v.iv[f[0]]); }); return o; }
      if (v instanceof JsObj && v.t === "uuid") return v.s; if (!isRef(v) && v.$res) return null;
      if (isRef(v)) return R.toJS(v); if (v && v.$tup) return v.map(jsOut); if (Array.isArray(v)) return v.map(jsOut); if (v instanceof Set) return Array.from(v).map(jsOut); if (isDict(v)) { var d = {}; for (var k in v) d[k] = jsOut(v[k]); return d; }
      return R.toJS(v);
    }
    /** What the app's JavaScript gave, as the Swift type asks. */
    async function jsIn(v, t) {
      if (v == null) return null;
      if (v instanceof Obj) return v; if (v.__own) return v.__own;
      switch (t.k) {
        case "i": return R.I(v); case "f": return N(v); case "b": return !!v; case "s": return String(v);
        case "a": if (!Array.isArray(v)) v = [v]; return Promise.all(v.map(function (x) { return jsIn(x, t.of); }));
        case "d": { var d = {}; for (var k in v) d[k] = await jsIn(v[k], t.of); return d; }
        case "e": { var e = S.fromRaw(t.n, v); if (e == null) throw new Error("'" + v + "' is not one of " + types[t.n].cases.map(function (c) { return c.r; }).join(", ")); return e; }
        case "r": case "o": { var D = types[t.n]; if (!D || !D.start) return R.plain(v); var x = new Obj(D); x.iv = {}; for (var c = D, list = []; c; c = I.chain(c)) list.unshift(c); for (var i = 0; i < list.length; i++) { await list[i].start(x); var fs = list[i].fields; for (var j = 0; j < fs.length; j++) if (v[fs[j][0]] !== undefined) x.iv[fs[j][0]] = await jsIn(v[fs[j][0]], fs[j][1]); else if (x.iv[fs[j][0]] === undefined) x.iv[fs[j][0]] = null; } return x; }
      }
      if (/^(NS)?URL$/.test(t.n)) return S.build("URL", [/^[\w+.-]+:/.test(v) ? "string" : "fileURLWithPath"], [v]); if (t.n === "UIColor" || t.n === "CGColor") return I.conv("UIColor:", [v]); if (/^CG|Date$|^(NS)?Data$/.test(t.n || "")) return I.conv(t.n.replace(/^(NS)?(Date|Data)$/, "NS$2") + ":", [v]);
      if (typeof v === "function") return async function () { return v.apply(null, [].slice.call(arguments).map(jsOut)); };
      return R.plain(v);
    }
    async function enter(f, args) { return jsOut(await raw(f, args)); }
    async function raw(f, args) { // one of the module's functions, from JavaScript
      var ps = f.ps || [], list = [], i = 0, prom = null, p = null;
      for (var j = 0; j < ps.length; j++) { if (ps[j].n === "Promise") { p = new JsObj("promise", {}); prom = new Promise(function (ok, no) { p.ok = ok; p.no = no; }); list.push(p); } else list.push(await jsIn(args[i++], ps[j])); }
      try { var r = await f.apply(null, list); return prom ? await prom : r; } catch (e) { throw await jsErr(e); }
    }
    // Class(Asset.self) { Constructor... }: an object of the phone's side with a stand-in for JavaScript.
    async function shared(q, mod) {
      var t = q.a.filter(function (x) { return x instanceof Cls; })[0], name = typeof q.a[0] === "string" ? q.a[0] : t ? t.n.split(".").pop() : "Object", d = t && types[t.n], list = await q.a[q.a.length - 1](), ctor = null, props = {};
      function K() { var a = [].slice.call(arguments); if (a[0] === shared) { this.__own = Promise.resolve(a[1]); } else this.__own = ctor ? raw(ctor, a) : S.make(t.n, "init", []); this.__own.catch(function () {}); var me = this; me.__v = {}; Object.keys(props).forEach(function (n) { me.__own.then(function (o) { return enter(props[n], [o]); }).then(function (v) { me.__v[n] = v; }, function () {}); }); }
      list.forEach(function (x) {
        var n = x.a[0], f = x.a[x.a.length - 1];
        if (x.k === "Constructor") ctor = f; else if (x.k === "AsyncFunction" || x.k === "Function") K.prototype[n] = function () { var a = [].slice.call(arguments); return this.__own.then(function (o) { return enter(f, (f.ps || []).length && (f.ps[0].k === "o" || f.ps[0].n === (t && t.n)) ? [o].concat(a) : a); }); };
        else if (/^Static/.test(x.k)) K[n] = function () { return enter(f, [].slice.call(arguments)); };
        else if (x.k === "Property" && typeof f === "function") { props[n] = f; Object.defineProperty(K.prototype, n, { get: function () { return this.__v[n]; }, set: function (v) { this.__v[n] = v; } }); }
      });
      K.prototype.release = K.prototype.addListener = K.prototype.removeListener = function () { return { remove: function () {} }; };
      if (d) d.js = function (o) { return o.$js || (o.$js = new K(shared, o)); };
      return [name, K];
    }
    /** The package's Expo modules: { name: { face, start() } }. */
    S.expo = async function () {
      var out = {};
      for (var i = 0; i < C.modules.length; i++) {
        var d = types[C.modules[i]], x = await S.make(d.n, "init", []), old = S.B, name = d.name, b;
        x.hear = {}; x.expo = name;
        S.B = []; try { var last = await R.msg(x, "definition", []); b = S.B; if (last && last.t === "DSL") b.push(last); } finally { S.B = old; }
        var face = {}, now = {}, hooks = {}, late = [], views = {};
        for (var j = 0; j < b.length; j++) { var q = b[j], f = q.a[q.a.length - 1]; if (q.k === "Name") name = q.a[0];
          else if (q.k === "AsyncFunction") (function (n, f) { face[n] = function () { return enter(f, [].slice.call(arguments)); }; face[n].takes = f.ps; })(q.a[0], f);
          else if (q.k === "Function") (function (n, f) { face[n] = function () { var a = [].slice.call(arguments); if (!(f.ps || []).length && now[n]) { if (now[n].e) throw now[n].e; enter(f, a).then(function (v) { now[n] = { v: v }; }, function () {}); return now[n].v; } var r = enter(f, a); if (!f.ret) { r.catch(function (e) { I.warn(name + "." + n + ": " + String((e && e.message) || e)); }); return undefined; } r.catch(function () {}); throw new Error(name + "." + n + " answers at once on a phone, and here an answer takes a moment. Look for a version of it that gives a promise"); }; if (!(f.ps || []).length && f.ret && f.ret !== "Void") late.push([n, f]); })(q.a[0], f);
          else if (q.k === "Constants") { if (typeof f === "function") late.push([null, f]); else Object.assign(face, jsOut(f)); } else if (q.k === "Constant" || q.k === "Property") (function (n, f) { if (typeof f !== "function") return; late.push([n, f]); Object.defineProperty(face, n, { enumerable: true, configurable: true, get: function () { if (!now[n]) return undefined; if (now[n].e) throw now[n].e; return now[n].v; } }); })(q.a[0], f);
          else if (q.k === "Class") { var K = await shared(q, name); face[K[0]] = K[1]; } else if (q.k === "View") views[q.l.length] = q; else if (/^On/.test(q.k)) hooks[q.k] = f; }
        x.expo = name;
        (function (x, name, face, now, hooks) {
          var n = 0, fire = function (k) { return hooks[k] ? enter(hooks[k], []).catch(function (e) { I.warn(name + ": " + String((e && e.message) || e)); }) : null; };
          face.addListener = function (ev, f) { (x.hear[ev] = x.hear[ev] || []).push(f); if (n++ === 0) fire("OnStartObserving"); var on = true; return { remove: function () { if (!on) return; on = false; x.hear[ev] = x.hear[ev].filter(function (g) { return g !== f; }); if (--n === 0) fire("OnStopObserving"); } }; };
          face.removeListener = function (ev, f) { x.hear[ev] = (x.hear[ev] || []).filter(function (g) { return g !== f; }); }; face.removeAllListeners = function (ev) { x.hear[ev] = []; }; face.listenerCount = function (ev) { return (x.hear[ev] || []).length; }; face.emit = function (ev, b) { (x.hear[ev] || []).slice().forEach(function (f) { f(b); }); };
          if (!face.removeListeners) face.removeListeners = function () {}; face.startObserving = face.stopObserving = function () {};
          out[name] = { face: face, view: Object.keys(views).length > 0, go: async function () { await fire("OnCreate"); for (var i = 0; i < late.length; i++) { var k = late[i][0]; try { var v = await enter(late[i][1], []); if (k == null) Object.assign(face, v); else now[k] = { v: v }; } catch (e) { if (k != null) now[k] = { e: e }; else throw e; } } } };
        })(x, name, face, now, hooks);
        await out[name].go();
      }
      return out;
    };
    S.load = async function (c) {
      C = c;
      for (var i = 0; i < c.frameworks.length; i++) await Promise.resolve(I.objc.loadFramework(c.frameworks[i])).catch(function (e) { I.warn(String((e && e.message) || e)); });
      var Run = Object.getPrototypeOf(async function () {}).constructor;
      await new Run("R", c.code)(S);
      // What a protocol's extension gives, every type that follows it has, unless it has its own.
      for (var n in types) if (types[n].kind !== "protocol") (function give(d, list, deep) {
        (list || []).forEach(function (p) {
          var x = types[p]; if (!x || x.kind !== "protocol" || deep > 6) return;
          for (var k in x.inst) if (!I.find(d, k, "inst") && !(k in d.props)) d.inst[k] = x.inst[k];
          for (k in x.cls) if (!I.find(d, k, "cls")) d.cls[k] = x.cls[k];
          x.index.forEach(function (f) { if (has(x[f.st ? "cls" : "inst"], f.s)) d.index.push(f); });
          give(d, x.sups, deep + 1);
        });
      })(types[n], types[n].sups, 0);
    };
    S.types = types; S.jsOut = jsOut; S.jsErr = jsErr;
    return S;
  };
})();
`;
