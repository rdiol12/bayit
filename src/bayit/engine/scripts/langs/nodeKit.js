/**
 * Small versions of Node's own modules, for npm packages that ask for them
 * (events, path, util...), as code that runs in the sandbox. Bigger ones come
 * from npm with the package (NODE_FROM_NPM in packages.js). The ones a phone
 * can't have (fs, http, child_process...) load, so a package that only
 * mentions them still works, and fail with a clear error when they are used.
 *
 * self.__nodeKit(builtin, api) -> { names, modules, process, missing }
 */
export const NODE_KIT = String.raw`
(function () {
  self.__nodeKit = function (builtin, api) {
    var names = { fs: true, "fs/promises": true, path: true, os: true, child_process: true, http: true, https: true, http2: true, net: true, tls: true, crypto: true,
      stream: "stream-browserify", zlib: true, dns: true, cluster: true, worker_threads: true, readline: true, vm: true, module: true, url: true, util: true,
      events: true, buffer: "buffer", assert: true, querystring: true, string_decoder: "string_decoder", punycode: "punycode", process: true, timers: true,
      tty: true, constants: true, perf_hooks: true, async_hooks: true, inspector: true, dgram: true, v8: true, repl: true, diagnostics_channel: true };
    var process = { env: { NODE_ENV: "production" }, browser: true, platform: "", version: "", versions: {}, argv: [], pid: 1, title: "bayit",
      cwd: function () { return "/"; }, uptime: function () { return performance.now() / 1000; }, exit: function () {}, umask: function () { return 0; },
      on: function () { return process; }, once: function () { return process; }, off: function () { return process; }, emit: function () { return false; },
      removeListener: function () { return process; }, emitWarning: function () {}, stdout: { write: function () {}, isTTY: false }, stderr: { write: function () {}, isTTY: false },
      nextTick: function (f) { var a = [].slice.call(arguments, 1); Promise.resolve().then(function () { f.apply(null, a); }); },
      hrtime: function (prev) {
        var t = performance.now();
        var s = Math.floor(t / 1000), n = Math.floor((t % 1000) * 1e6);
        if (prev) { s -= prev[0]; n -= prev[1]; if (n < 0) { s--; n += 1e9; } }
        return [s, n];
      },
      memoryUsage: function () { return { heapUsed: 0, heapTotal: 0, rss: 0 }; } };

    function no(name) { return new Error("החבילה צריכה את " + name + " של Node, שאין בטלפון"); }
    // A module a phone doesn't have: loading it is fine, using it says why not.
    function missing(name) {
      var fail = function () { throw no(name); };
      return new Proxy(fail, {
        get: function (t, p) {
          if (p === "__esModule" || typeof p === "symbol" || p === "then" || p === "toJSON") return undefined;
          if (p === "default") return missing(name);
          if (p === "prototype") return t.prototype;
          if (p === "constants" || p === "globalAgent" || p === "STATUS_CODES") return {};
          if (p === "METHODS") return [];
          return missing(name + "." + String(p));
        },
      });
    }

    function EventEmitter() { if (!this._events) this._events = {}; }
    EventEmitter.prototype = {
      constructor: EventEmitter,
      _list: function (n) { if (!this._events) this._events = {}; return Object.prototype.hasOwnProperty.call(this._events, n) ? this._events[n] : (this._events[n] = []); },
      on: function (n, f) { this._list("newListener").length && n !== "newListener" && this.emit("newListener", n, f); this._list(n).push(f); return this; },
      prependListener: function (n, f) { this._list(n).unshift(f); return this; },
      once: function (n, f) {
        var me = this;
        var g = function () { me.removeListener(n, g); return f.apply(me, arguments); };
        g.listener = f;
        return this.on(n, g);
      },
      removeListener: function (n, f) {
        var l = this._list(n);
        for (var i = l.length - 1; i >= 0; i--) if (l[i] === f || l[i].listener === f) { this._events[n] = l.slice(0, i).concat(l.slice(i + 1)); break; }
        return this;
      },
      removeAllListeners: function (n) { if (n === undefined) this._events = {}; else if (this._events) delete this._events[n]; return this; },
      emit: function (n) {
        var l = this._list(n), a = [].slice.call(arguments, 1), me = this;
        if (!l.length) { if (n === "error") throw a[0] instanceof Error ? a[0] : new Error("Unhandled error. (" + a[0] + ")"); return false; }
        l.slice().forEach(function (f) { f.apply(me, a); });
        return true;
      },
      listeners: function (n) { return this._list(n).map(function (f) { return f.listener || f; }); },
      rawListeners: function (n) { return this._list(n).slice(); },
      listenerCount: function (n) { return this._list(n).length; },
      eventNames: function () { var e = this._events || {}; return Object.keys(e).filter(function (k) { return e[k].length; }); },
      setMaxListeners: function () { return this; },
      getMaxListeners: function () { return 10; },
    };
    EventEmitter.prototype.addListener = EventEmitter.prototype.on;
    EventEmitter.prototype.off = EventEmitter.prototype.removeListener;
    EventEmitter.EventEmitter = EventEmitter;
    EventEmitter.default = EventEmitter;
    EventEmitter.defaultMaxListeners = 10;
    EventEmitter.once = function (em, n) {
      return new Promise(function (res, rej) {
        var bad = function (e) { em.removeListener(n, ok); rej(e); };
        var ok = function () { em.removeListener("error", bad); res([].slice.call(arguments)); };
        em.once(n, ok);
        if (n !== "error") em.once("error", bad);
      });
    };

    function pathKit() {
      var clean = function (p) {
        var abs = p.charAt(0) === "/", out = [];
        p.split("/").forEach(function (x) { if (!x || x === ".") return; if (x === ".." && out.length && out[out.length - 1] !== "..") out.pop(); else if (x !== ".." || !abs) out.push(x); });
        var r = out.join("/");
        if (r && /\/$/.test(p)) r += "/";
        return (abs ? "/" : "") + r || ".";
      };
      var P = {
        sep: "/", delimiter: ":",
        normalize: clean,
        join: function () { var l = [].slice.call(arguments).filter(Boolean); return l.length ? clean(l.join("/")) : "."; },
        resolve: function () {
          var r = "";
          for (var i = arguments.length - 1; i >= 0 && r.charAt(0) !== "/"; i--) if (arguments[i]) r = arguments[i] + (r ? "/" + r : "");
          r = clean(r.charAt(0) === "/" ? r : "/" + r);
          return r.length > 1 ? r.replace(/\/$/, "") : r;
        },
        isAbsolute: function (p) { return p.charAt(0) === "/"; },
        dirname: function (p) { p = p.replace(/\/+$/, ""); var i = p.lastIndexOf("/"); return i < 0 ? "." : i === 0 ? "/" : p.slice(0, i); },
        basename: function (p, ext) { p = p.replace(/\/+$/, ""); p = p.slice(p.lastIndexOf("/") + 1); return ext && p !== ext && p.slice(-ext.length) === ext ? p.slice(0, -ext.length) : p; },
        extname: function (p) { p = P.basename(p); var i = p.lastIndexOf("."); return i > 0 ? p.slice(i) : ""; },
        relative: function (a, b) {
          a = P.resolve(a).split("/").filter(Boolean); b = P.resolve(b).split("/").filter(Boolean);
          var i = 0;
          while (i < a.length && a[i] === b[i]) i++;
          return a.slice(i).map(function () { return ".."; }).concat(b.slice(i)).join("/");
        },
        parse: function (p) { var base = P.basename(p), ext = P.extname(p); return { root: p.charAt(0) === "/" ? "/" : "", dir: P.dirname(p) === "." ? "" : P.dirname(p), base: base, ext: ext, name: ext ? base.slice(0, -ext.length) : base }; },
        format: function (o) { var b = o.base || (o.name || "") + (o.ext || ""); var d = o.dir || o.root || ""; return d ? (d === "/" ? d : d + "/") + b : b; },
      };
      P.posix = P;
      P.default = P;
      return P;
    }

    function show(v, depth, seen) {
      if (typeof v === "string") return depth ? "'" + v + "'" : v;
      if (typeof v === "function") return "[Function" + (v.name ? ": " + v.name : "") + "]";
      if (v === null || typeof v !== "object") return typeof v === "bigint" ? v + "n" : String(v);
      if (v instanceof Error) return v.stack || String(v);
      if (v instanceof Date) return v.toISOString();
      if (v instanceof RegExp) return String(v);
      if (seen.indexOf(v) >= 0) return "[Circular]";
      if (depth > 2) return Array.isArray(v) ? "[Array]" : "[Object]";
      seen = seen.concat([v]);
      if (Array.isArray(v)) return "[ " + v.slice(0, 100).map(function (x) { return show(x, depth + 1, seen); }).join(", ") + " ]";
      var k = Object.keys(v);
      return k.length ? "{ " + k.slice(0, 100).map(function (x) { return x + ": " + show(v[x], depth + 1, seen); }).join(", ") + " }" : "{}";
    }
    function same(a, b, strict) {
      if (strict ? Object.is(a, b) : a == b || (a !== a && b !== b)) return true;
      if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
      if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
      if (Array.isArray(a) !== Array.isArray(b)) return false;
      if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
      var ka = Object.keys(a), kb = Object.keys(b);
      return ka.length === kb.length && ka.every(function (k) { return Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k], strict); });
    }
    function utilKit() {
      var is = function (tag) { return function (v) { return Object.prototype.toString.call(v) === "[object " + tag + "]"; }; };
      var U = {
        inspect: function (v) { return show(v, 0, []); },
        format: function (f) {
          var a = [].slice.call(arguments, 1), i = 0;
          var out = typeof f === "string" ? f.replace(/%[sdifjoOc%]/g, function (m) {
            if (m === "%%") return "%";
            if (i >= a.length) return m;
            var v = a[i++];
            return m === "%s" ? String(v) : m === "%d" ? String(Number(v)) : m === "%i" ? String(parseInt(v, 10)) : m === "%f" ? String(parseFloat(v)) : m === "%j" ? JSON.stringify(v) : m === "%c" ? "" : show(v, 1, []);
          }) : show(f, 0, []);
          return [out].concat(a.slice(i).map(function (v) { return show(v, 0, []); })).join(" ");
        },
        inherits: function (c, s) { c.super_ = s; Object.setPrototypeOf(c.prototype, s.prototype); },
        promisify: function (f) { return function () { var me = this, a = [].slice.call(arguments); return new Promise(function (res, rej) { f.apply(me, a.concat([function (e, v) { e ? rej(e) : res(v); }])); }); }; },
        callbackify: function (f) { return function () { var a = [].slice.call(arguments), cb = a.pop(); f.apply(this, a).then(function (v) { cb(null, v); }, cb); }; },
        deprecate: function (f) { return f; },
        debuglog: function () { return function () {}; },
        isDeepStrictEqual: function (a, b) { return same(a, b, true); },
        stripVTControlCharacters: function (s) { return String(s).replace(/\u001b\[[0-9;]*m/g, ""); },
        TextEncoder: self.TextEncoder, TextDecoder: self.TextDecoder,
        isArray: Array.isArray, isString: function (v) { return typeof v === "string"; }, isFunction: function (v) { return typeof v === "function"; },
        isObject: function (v) { return v !== null && typeof v === "object"; }, isUndefined: function (v) { return v === undefined; }, isNull: function (v) { return v === null; },
        isNumber: function (v) { return typeof v === "number"; }, isBuffer: function (v) { return !!(v && v._isBuffer); }, isError: function (v) { return v instanceof Error; }, isDate: is("Date"), isRegExp: is("RegExp"),
        types: { isDate: is("Date"), isRegExp: is("RegExp"), isMap: is("Map"), isSet: is("Set"), isPromise: is("Promise"), isNativeError: function (v) { return v instanceof Error; },
          isTypedArray: function (v) { return ArrayBuffer.isView(v) && !(v instanceof DataView); }, isUint8Array: function (v) { return v instanceof Uint8Array; }, isArrayBuffer: is("ArrayBuffer"),
          isAnyArrayBuffer: function (v) { return is("ArrayBuffer")(v) || is("SharedArrayBuffer")(v); }, isArrayBufferView: ArrayBuffer.isView, isProxy: function () { return false; }, isAsyncFunction: is("AsyncFunction"), isGeneratorFunction: is("GeneratorFunction") },
      };
      U.inspect.custom = Symbol.for("nodejs.util.inspect.custom");
      U.promisify.custom = Symbol.for("nodejs.util.promisify.custom");
      U.default = U;
      return U;
    }
    function queryKit() {
      var Q = {
        parse: function (s) {
          var o = {};
          new URLSearchParams(String(s || "")).forEach(function (v, k) { o[k] = o[k] === undefined ? v : [].concat(o[k], v); });
          return o;
        },
        stringify: function (o) {
          return Object.keys(o || {}).map(function (k) { return [].concat(o[k]).map(function (v) { return encodeURIComponent(k) + "=" + encodeURIComponent(v == null ? "" : v); }).join("&"); }).join("&");
        },
        escape: encodeURIComponent, unescape: decodeURIComponent,
      };
      Q.decode = Q.parse;
      Q.encode = Q.stringify;
      Q.default = Q;
      return Q;
    }
    function urlKit() {
      var parse = function (s, query) {
        var m = /^(?:([a-z][a-z0-9+.-]*:)?(\/\/)?(?:([^\/?#@]*)@)?([^\/?#:]*)?(?::(\d+))?)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(String(s)) || [];
        var host = m[2] ? m[4] || "" : null;
        var path = (m[2] ? "" : m[4] || "") + (m[6] || "");
        return { href: String(s), protocol: m[1] || null, slashes: !!m[2], auth: m[3] || null, host: host === null ? null : host + (m[5] ? ":" + m[5] : ""), hostname: host, port: m[5] || null,
          pathname: path || null, search: m[7] || null, query: query ? queryKit().parse((m[7] || "").slice(1)) : m[7] ? m[7].slice(1) : null, path: path + (m[7] || "") || null, hash: m[8] || null };
      };
      var format = function (u) {
        if (typeof u === "string") return u;
        if (u instanceof URL) return u.href;
        var q = u.search || (u.query && typeof u.query === "object" ? "?" + queryKit().stringify(u.query) : u.query ? "?" + u.query : "");
        var host = u.host || (u.hostname ? u.hostname + (u.port ? ":" + u.port : "") : "");
        return (u.protocol ? u.protocol.replace(/:?$/, ":") : "") + (u.slashes || host ? "//" : "") + (u.auth ? u.auth + "@" : "") + host + (u.pathname || "") + (q === "?" ? "" : q) + (u.hash || "");
      };
      var L = { URL: self.URL, URLSearchParams: self.URLSearchParams, parse: parse, format: format,
        resolve: function (a, b) { try { return new URL(b, a).href; } catch (e) { return new URL(b, new URL(a, "http://x")).href.replace(/^http:\/\/x/, ""); } },
        fileURLToPath: function (u) { return decodeURIComponent(new URL(u).pathname); }, pathToFileURL: function (p) { return new URL("file://" + p); } };
      L.default = L;
      return L;
    }
    function assertKit() {
      function AssertionError(o) { var e = new Error(o.message || "Assertion failed"); e.name = "AssertionError"; e.actual = o.actual; e.expected = o.expected; return e; }
      var check = function (ok, msg, a, b, what) { if (!ok) { if (msg instanceof Error) throw msg; throw AssertionError({ message: msg || show(a, 1, []) + " " + what + " " + show(b, 1, []), actual: a, expected: b }); } };
      var A = function (v, m) { check(!!v, m, v, true, "=="); };
      A.ok = A;
      A.equal = function (a, b, m) { check(a == b, m, a, b, "=="); };
      A.notEqual = function (a, b, m) { check(a != b, m, a, b, "!="); };
      A.strictEqual = function (a, b, m) { check(Object.is(a, b), m, a, b, "==="); };
      A.notStrictEqual = function (a, b, m) { check(!Object.is(a, b), m, a, b, "!=="); };
      A.deepEqual = function (a, b, m) { check(same(a, b, false), m, a, b, "deepEqual"); };
      A.deepStrictEqual = function (a, b, m) { check(same(a, b, true), m, a, b, "deepStrictEqual"); };
      A.fail = function (m) { check(false, m || "Failed"); };
      A.throws = function (f, e, m) { try { f(); } catch (x) { return; } check(false, typeof e === "string" ? e : m || "Missing expected exception"); };
      A.AssertionError = AssertionError;
      A.strict = A;
      A.default = A;
      return A;
    }
    function cryptoKit() {
      var C = self.crypto;
      var bytes = function (n) { var b = new Uint8Array(n); C.getRandomValues(b); return b; };
      var K = missing("crypto");
      var have = {
        webcrypto: C, getRandomValues: function (a) { return C.getRandomValues(a); }, subtle: C && C.subtle,
        randomUUID: function () {
          if (C.randomUUID) return C.randomUUID();
          var b = bytes(16);
          b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
          var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
          return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
        },
        randomBytes: function (n, cb) { var b = bytes(n); if (cb) { process.nextTick(cb, null, b); return undefined; } return b; },
        randomFillSync: function (b) { C.getRandomValues(b); return b; },
        randomInt: function (a, b) { if (b === undefined) { b = a; a = 0; } var w = new Uint32Array(1); C.getRandomValues(w); return a + (w[0] % (b - a)); },
      };
      return new Proxy(K, { get: function (t, p) { return p === "default" ? have.self : Object.prototype.hasOwnProperty.call(have, p) ? have[p] : K[p]; } });
    }
    var make = {
      events: function () { return EventEmitter; },
      path: pathKit, "path/posix": pathKit, util: utilKit, querystring: queryKit, url: urlKit, assert: assertKit, "assert/strict": assertKit, crypto: cryptoKit,
      process: function () { process.default = process; return process; },
      os: function () { var o = { EOL: "\n", platform: function () { return "phone"; }, type: function () { return "phone"; }, arch: function () { return "arm64"; }, cpus: function () { return [{}]; }, tmpdir: function () { return "/tmp"; }, homedir: function () { return "/"; }, hostname: function () { return "phone"; }, release: function () { return ""; }, endianness: function () { return "LE"; }, totalmem: function () { return 0; }, freemem: function () { return 0; }, networkInterfaces: function () { return {}; } }; o.default = o; return o; },
      timers: function () { return { setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval, setImmediate: self.setImmediate, clearImmediate: self.clearImmediate }; },
      tty: function () { return { isatty: function () { return false; } }; },
      constants: function () { return {}; },
      perf_hooks: function () { return { performance: self.performance }; },
    };
    var made = {};
    var modules = {};
    Object.keys(make).forEach(function (n) { modules[n] = function () { return made[n] || (made[n] = make[n]()); }; });
    // Timers Node has and a worker doesn't.
    if (!self.setImmediate) {
      self.setImmediate = function (f) { var a = [].slice.call(arguments, 1); return setTimeout(function () { f.apply(null, a); }, 0); };
      self.clearImmediate = function (id) { clearTimeout(id); };
    }
    return { names: names, modules: modules, process: process, missing: function (n) { return modules[n] ? modules[n]() : missing(n); } };
  };
})();
`;
