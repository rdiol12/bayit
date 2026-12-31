/**
 * The internet for apps in "האפליקציות שלי", in the shapes that code and
 * packages expect: fetch, XMLHttpRequest and WebSocket. The sandbox itself
 * has no way out (its page allows no connections): each one is a question to
 * the app, which asks the user once for this app (appRequests.js, phoneKit.js).
 *
 * self.__netKit(ask, listen) returns { fetch, XMLHttpRequest, WebSocket }.
 */
export const NET_KIT = String.raw`
(function () {
self.__netKit = function (ask, listen) {
  function bytes64(u) { var s = ""; for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function from64(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  var H = typeof Headers === "function" ? Headers : null;
  /** { name: value }, whatever shape the headers came in. */
  function plainHeaders(h) {
    var o = {};
    if (!h) return o;
    if (Array.isArray(h)) h.forEach(function (p) { o[p[0]] = String(p[1]); });
    else if (typeof h.forEach === "function" && !Object.prototype.hasOwnProperty.call(h, "forEach")) h.forEach(function (v, n) { o[n] = v; });
    else for (var n in h) if (h[n] !== undefined && h[n] !== null) o[n] = String(h[n]);
    return o;
  }
  function readHeaders(o) {
    var low = {};
    for (var n in o) low[n.toLowerCase()] = o[n];
    var get = function (n) { var v = low[String(n).toLowerCase()]; return v === undefined ? null : v; };
    // The names themselves work too (r.headers["content-type"]), as before.
    var r = Object.assign({}, o);
    var add = { get: get, has: function (n) { return get(n) !== null; }, forEach: function (f) { for (var n in low) f(low[n], n, r); }, keys: function () { return Object.keys(low)[Symbol.iterator](); }, values: function () { return Object.keys(low).map(get)[Symbol.iterator](); }, entries: function () { return Object.entries(low)[Symbol.iterator](); } };
    add[Symbol.iterator] = add.entries;
    Object.keys(add).concat([Symbol.iterator]).forEach(function (n) { Object.defineProperty(r, n, { value: add[n], enumerable: false, configurable: true }); });
    return r;
  }
  /** The body as { body } text or { base64 } bytes, and the type it says it is. */
  function readBody(b) {
    if (b === undefined || b === null) return Promise.resolve({});
    if (typeof b === "string") return Promise.resolve({ body: b });
    if (typeof URLSearchParams === "function" && b instanceof URLSearchParams) return Promise.resolve({ body: b.toString(), type: "application/x-www-form-urlencoded;charset=UTF-8" });
    if (b instanceof ArrayBuffer) return Promise.resolve({ base64: bytes64(new Uint8Array(b)) });
    if (ArrayBuffer.isView(b)) return Promise.resolve({ base64: bytes64(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)) });
    if ((typeof Blob === "function" && b instanceof Blob) || (typeof FormData === "function" && b instanceof FormData)) {
      var r = new Response(b);
      var type = r.headers.get("content-type");
      return r.arrayBuffer().then(function (a) { return { base64: bytes64(new Uint8Array(a)), type: type }; });
    }
    return Promise.resolve({ body: String(b) });
  }
  function abortError() { var e = new Error("Aborted"); e.name = "AbortError"; return e; }
  function fetch_(url, options) {
    var o = options || {};
    if (url && typeof url === "object" && url.url) { o = Object.assign({ method: url.method, headers: url.headers, body: url._bodyInit }, o); url = url.url; }
    var signal = o.signal;
    if (signal && signal.aborted) return Promise.reject(signal.reason || abortError());
    var headers = plainHeaders(o.headers);
    var go = readBody(o.body).then(function (b) {
      if (b.type && !Object.keys(headers).some(function (n) { return n.toLowerCase() === "content-type"; })) headers["Content-Type"] = b.type;
      var req = { url: String(url), method: o.method || "GET", headers: headers, body: b.body === undefined ? null : b.body, bytes: true };
      if (b.base64 !== undefined) req.base64 = b.base64;
      return ask("fetch", req);
    }).then(answer);
    if (!signal) return go;
    return new Promise(function (ok, bad) {
      signal.addEventListener("abort", function () { bad(signal.reason || abortError()); });
      go.then(ok, bad);
    });
  }
  function answer(r) {
    var data = function () { return r.base64 !== undefined ? from64(r.base64) : new TextEncoder().encode(r.text); };
    var text = function () { return Promise.resolve(r.base64 !== undefined ? new TextDecoder().decode(data()) : r.text); };
    var res = {
      ok: r.status >= 200 && r.status < 300, status: r.status, statusText: r.statusText || "", url: r.url, headers: readHeaders(r.headers || {}), redirected: false, type: "default", bodyUsed: false,
      text: text, json: function () { return text().then(JSON.parse); },
      arrayBuffer: function () { return Promise.resolve(data().buffer); }, bytes: function () { return Promise.resolve(data()); },
      blob: function () { return Promise.resolve(new Blob([data()], { type: res.headers.get("content-type") || "" })); },
      formData: function () { return new Response(data(), { headers: { "content-type": res.headers.get("content-type") || "" } }).formData(); },
      base64: function () { return Promise.resolve(r.base64 !== undefined ? r.base64 : bytes64(data())); },
      clone: function () { return answer(r); },
    };
    // The whole answer is already here: read as one piece.
    Object.defineProperty(res, "body", { enumerable: false, get: function () { return typeof ReadableStream === "function" ? new ReadableStream({ start: function (c) { c.enqueue(data()); c.close(); } }) : null; } });
    return res;
  }

  function Target() { this.on = {}; }
  Target.prototype = {
    addEventListener: function (n, f) { (this.on[n] = this.on[n] || []).push(f); },
    removeEventListener: function (n, f) { this.on[n] = (this.on[n] || []).filter(function (x) { return x !== f; }); },
    fire: function (n, e) { e = Object.assign({ type: n, target: this, currentTarget: this }, e || {}); var me = this; if (typeof me["on" + n] === "function") me["on" + n](e); (me.on[n] || []).slice().forEach(function (f) { (typeof f === "function" ? f : f.handleEvent).call(me, e); }); return true; },
    dispatchEvent: function (e) { return this.fire(e.type, e); },
  };

  function XHR() { Target.call(this); this.readyState = 0; this.status = 0; this.statusText = ""; this.response = ""; this.responseText = ""; this.responseType = ""; this.responseURL = ""; this.timeout = 0; this.withCredentials = false; this.upload = new Target(); this.h = {}; this.got = null; }
  XHR.prototype = Object.create(Target.prototype);
  Object.assign(XHR.prototype, { UNSENT: 0, OPENED: 1, HEADERS_RECEIVED: 2, LOADING: 3, DONE: 4,
    open: function (m, u) { this.m = m; this.u = u; this.go(1); }, setRequestHeader: function (n, v) { this.h[n] = v; }, overrideMimeType: function () {},
    go: function (n) { this.readyState = n; this.fire("readystatechange"); },
    getResponseHeader: function (n) { return this.got ? this.got.headers.get(n) : null; },
    getAllResponseHeaders: function () { var s = ""; if (this.got) this.got.headers.forEach(function (v, n) { s += n + ": " + v + "\r\n"; }); return s; },
    abort: function () { this.off = true; this.fire("abort"); this.fire("loadend"); },
    send: function (body) {
      var me = this, timer = null;
      var end = function (n) { clearTimeout(timer); if (me.off) return; me.off = true; me.readyState = 4; me.fire("readystatechange"); me.fire(n); me.fire("loadend"); };
      me.fire("loadstart");
      if (me.timeout > 0) timer = setTimeout(function () { end("timeout"); }, me.timeout);
      fetch_(me.u, { method: me.m, headers: me.h, body: body }).then(function (r) {
        return (me.responseType === "arraybuffer" ? r.arrayBuffer() : me.responseType === "blob" ? r.blob() : r.text()).then(function (v) {
          if (me.off) return;
          me.got = r; me.status = r.status; me.statusText = r.statusText; me.responseURL = r.url;
          me.go(2); me.go(3);
          if (typeof v === "string") me.responseText = v;
          me.response = me.responseType === "json" ? (function () { try { return JSON.parse(v); } catch (e) { return null; } })() : v;
          me.fire("progress", { loaded: v.length || v.byteLength || v.size || 0, total: 0, lengthComputable: false });
          end("load");
        });
      }).catch(function (e) { me.error = e; end("error"); });
    },
  });
  ["UNSENT", "OPENED", "HEADERS_RECEIVED", "LOADING", "DONE"].forEach(function (n, i) { XHR[n] = i; });

  function Socket(url, protocols) {
    Target.call(this);
    var me = this;
    me.url = String(url); me.readyState = 0; me.protocol = ""; me.extensions = ""; me.binaryType = "blob"; me.bufferedAmount = 0; me.id = null;
    var phone = function (fn, args, cb) { return ask("phone", { mod: "socket", fn: fn, args: args, cb: cb }); };
    var ended = function (e) { if (me.readyState === 3) return; me.readyState = 3; ear.stop(); if (me.id !== null) phone("unlisten", [me.id]).catch(function () {}); me.fire("close", { code: e.code === undefined ? 1006 : e.code, reason: e.reason || "", wasClean: e.code === 1000 }); };
    var ear = listen(function (e) {
      if (e.type === "open") { me.readyState = 1; me.protocol = e.protocol || ""; me.fire("open"); }
      else if (e.type === "message") { var d = e.data; if (e.base64 !== undefined) { d = from64(e.base64).buffer; if (me.binaryType === "blob") d = new Blob([d]); } me.fire("message", { data: d }); }
      else if (e.type === "error") me.fire("error", { message: e.message });
      else if (e.type === "close") ended(e);
    });
    me.done = ended;
    phone("listen", [me.url, protocols ? [].concat(protocols) : []], ear.id).then(function (id) { me.id = id; if (me.readyState >= 2) phone("unlisten", [id]).catch(function () {}); }, function (e) { me.fire("error", { message: e.message }); ended({ code: 1006, reason: e.message }); });
    me.say = phone;
  }
  Socket.prototype = Object.create(Target.prototype);
  Object.assign(Socket.prototype, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3,
    send: function (d) { var me = this; if (me.readyState === 0) throw new Error("WebSocket is still connecting"); if (me.readyState !== 1) return; readBody(d).then(function (b) { return me.say("send", [me.id, b.body === undefined ? null : b.body, b.base64 === undefined ? null : b.base64]); }).catch(function () {}); },
    close: function (code, reason) { if (this.readyState >= 2) return; this.readyState = 2; var me = this; setTimeout(function () { me.done({ code: code === undefined ? 1000 : code, reason: reason }); }, 0); },
  });
  ["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach(function (n, i) { Socket[n] = i; });
  return { fetch: fetch_, XMLHttpRequest: XHR, WebSocket: Socket };
};
})();
`;
