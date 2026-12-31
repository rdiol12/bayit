/**
 * The rest of "react-native" for apps in "האפליקציות שלי", and Bayit's own
 * "react-native-reanimated" and "react-native-gesture-handler": code (text)
 * that runs in the sandbox, next to the React session (adapters.js).
 *
 * One driver for everything that moves: values change here, about 60 times a
 * second, and only the parts that moved are sent to the app (`live`), which
 * draws them without drawing the rest of the screen again.
 *
 * self.__rnKit({ React, api, start, rn, live, HostRef }) adds to rn and
 * returns { env(msg), back(), reanimated, gestures }.
 * Kept as text, like the languages: Hermes can't turn functions into source.
 */
export const RN_KIT = String.raw`
(function () {
self.__rnKit = function (k) {
  var React = k.React, api = k.api, start = k.start, rn = k.rn, HostRef = k.HostRef;
  var h = React.createElement;
  var noop = function () {};
  var isFn = function (f) { return typeof f === "function"; };

  // Older phones' workers don't have these.
  if (!isFn(self.requestAnimationFrame)) { self.requestAnimationFrame = function (f) { return setTimeout(function () { f(performance.now()); }, 16); }; self.cancelAnimationFrame = clearTimeout.bind(self); }
  if (!isFn(self.setImmediate)) { self.setImmediate = function (f) { var a = [].slice.call(arguments, 1); return setTimeout(function () { f.apply(null, a); }, 0); }; self.clearImmediate = clearTimeout.bind(self); }
  if (self.__DEV__ === undefined) self.__DEV__ = false;
  if (!self.global) self.global = self;

  // ---------- easing ----------
  function bezier(x1, y1, x2, y2) {
    var at = function (a, b, t) { return ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t; };
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 24; i++) { if (at(x1, x2, t) < x) lo = t; else hi = t; t = (lo + hi) / 2; }
      return at(y1, y2, t);
    };
  }
  var ease = bezier(0.42, 0, 1, 1);
  var Easing = {
    step0: function (n) { return n > 0 ? 1 : 0; }, step1: function (n) { return n >= 1 ? 1 : 0; },
    linear: function (t) { return t; }, ease: ease, quad: function (t) { return t * t; }, cubic: function (t) { return t * t * t; },
    poly: function (n) { return function (t) { return Math.pow(t, n); }; },
    sin: function (t) { return 1 - Math.cos(t * Math.PI / 2); },
    circle: function (t) { return 1 - Math.sqrt(1 - t * t); },
    exp: function (t) { return Math.pow(2, 10 * (t - 1)); },
    elastic: function (b) { var p = (b === undefined ? 1 : b) * Math.PI; return function (t) { return 1 - Math.pow(Math.cos(t * Math.PI / 2), 3) * Math.cos(t * p); }; },
    back: function (s) { s = s === undefined ? 1.70158 : s; return function (t) { return t * t * ((s + 1) * t - s); }; },
    bounce: function (t) {
      if (t < 1 / 2.75) return 7.5625 * t * t;
      if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
      if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
      t -= 2.625 / 2.75; return 7.5625 * t * t + 0.984375;
    },
    bezier: function (a, b, c, d) { var f = bezier(a, b, c, d); f.factory = function () { return f; }; return f; },
    bezierFn: bezier,
    steps: function (n) { return function (t) { return Math.min(Math.floor(t * n), n) / n; }; },
    "in": function (f) { return f; },
    out: function (f) { return function (t) { return 1 - f(1 - t); }; },
    inOut: function (f) { return function (t) { return t < 0.5 ? f(t * 2) / 2 : 1 - f((1 - t) * 2) / 2; }; },
  };
  var easeInOut = Easing.inOut(Easing.ease);

  // ---------- the clock: runs only while something moves ----------
  var steps = new Set();
  var timer = null;
  function tick() {
    timer = null;
    var now = Date.now();
    steps.forEach(function (f) {
      var go = false;
      try { go = f(now); } catch (e) { steps.delete(f); throw e; }
      if (go === false) steps.delete(f);
    });
    flush();
    if (steps.size && !timer) timer = setTimeout(tick, 16);
  }
  function run(f) { steps.add(f); if (!timer) timer = setTimeout(tick, 0); return function () { steps.delete(f); }; }
  // Parts whose values changed: sent once, together.
  var dirty = new Set();
  var willFlush = false;
  function mark(c) {
    dirty.add(c);
    if (willFlush) return;
    willFlush = true;
    Promise.resolve().then(flush);
  }
  function flush() {
    willFlush = false;
    var list = Array.from(dirty);
    dirty.clear();
    list.forEach(function (c) { c(); });
  }

  // ---------- colours and ranges ----------
  var NAMED = { transparent: [0, 0, 0, 0], black: [0, 0, 0, 1], white: [255, 255, 255, 1], red: [255, 0, 0, 1], green: [0, 128, 0, 1], blue: [0, 0, 255, 1], yellow: [255, 255, 0, 1], orange: [255, 165, 0, 1], purple: [128, 0, 128, 1], pink: [255, 192, 203, 1], gray: [128, 128, 128, 1], grey: [128, 128, 128, 1], cyan: [0, 255, 255, 1], magenta: [255, 0, 255, 1], tomato: [255, 99, 71, 1], gold: [255, 215, 0, 1], silver: [192, 192, 192, 1], navy: [0, 0, 128, 1], teal: [0, 128, 128, 1], lime: [0, 255, 0, 1], brown: [165, 42, 42, 1] };
  function rgba(c) {
    if (typeof c !== "string") return null;
    var s = c.trim().toLowerCase();
    if (NAMED[s]) return NAMED[s];
    var m = /^#([0-9a-f]{3,8})$/.exec(s);
    if (m) {
      var x = m[1];
      if (x.length === 3 || x.length === 4) x = x.replace(/./g, "$&$&");
      if (x.length !== 6 && x.length !== 8) return null;
      return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), x.length === 8 ? parseInt(x.slice(6), 16) / 255 : 1];
    }
    m = /^rgba?\(([^)]+)\)$/.exec(s);
    if (m) {
      var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(function (v) { return /%$/.test(v) ? parseFloat(v) * 2.55 : parseFloat(v); });
      return p.length >= 3 ? [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]] : null;
    }
    m = /^hsla?\(([^)]+)\)$/.exec(s);
    if (m) {
      var q = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
      var a = q[1] / 100 * Math.min(q[2] / 100, 1 - q[2] / 100);
      var f = function (n) { var kk = (n + q[0] / 30) % 12; return 255 * (q[2] / 100 - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1))); };
      return [f(0), f(8), f(4), q[3] === undefined ? 1 : q[3]];
    }
    return null;
  }
  function colorText(c) { return "rgba(" + Math.round(c[0]) + ", " + Math.round(c[1]) + ", " + Math.round(c[2]) + ", " + Math.round(c[3] * 1000) / 1000 + ")"; }
  var NUM = /-?\d+\.?\d*(?:e-?\d+)?/gi;
  /** Between two values of the same kind: numbers, colours, or text with numbers in it ("45deg"). */
  function mix(a, b, t) {
    if (typeof a === "number" && typeof b === "number") return a + (b - a) * t;
    var ca = rgba(a), cb = rgba(b);
    if (ca && cb) return colorText(ca.map(function (x, i) { return x + (cb[i] - x) * t; }));
    if (typeof a === "string" && typeof b === "string") {
      var nb = b.match(NUM) || [];
      var i = 0;
      return a.replace(NUM, function (x) { var y = Number(nb[i++]); return String(Number(x) + ((isNaN(y) ? Number(x) : y) - Number(x)) * t); });
    }
    return t < 1 ? a : b;
  }
  function range(v, input, output, o) {
    var n = input.length;
    var left = o.left || "extend", right = o.right || "extend";
    if (v < input[0]) { if (left === "identity") return v; if (left === "clamp") v = input[0]; }
    if (v > input[n - 1]) { if (right === "identity") return v; if (right === "clamp") v = input[n - 1]; }
    var i = 1;
    while (i < n - 1 && v >= input[i]) i++;
    var a = input[i - 1], b = input[i];
    var t = a === b ? (v <= a ? 0 : 1) : (v - a) / (b - a);
    if (!isFinite(t)) t = v < 0 ? 0 : 1;
    if (o.easing && t >= 0 && t <= 1) t = o.easing(t);
    return mix(output[i - 1], output[i], t);
  }

  // ---------- Animated: values, and what is worked out from them ----------
  function Node() { this.kids = new Set(); }
  Node.prototype = {
    attach: function (f) { this.kids.add(f); },
    detach: function (f) { this.kids.delete(f); },
    changed: function () { this.kids.forEach(function (f) { f(); }); },
    __getValue: function () { return this.get(); },
    toJSON: function () { return this.get(); },
    interpolate: function (o) {
      var ext = o.extrapolate;
      return new Derived([this], function (v) {
        return range(v, o.inputRange, o.outputRange, { left: o.extrapolateLeft || ext, right: o.extrapolateRight || ext, easing: o.easing });
      });
    },
    addListener: function (f) {
      var me = this;
      me.heard = me.heard || {};
      var id = String(++Node.ids);
      var g = function () { f({ value: me.get() }); };
      me.heard[id] = g;
      me.attach(g);
      return id;
    },
    removeListener: function (id) { if (this.heard && this.heard[id]) { this.detach(this.heard[id]); delete this.heard[id]; } },
    removeAllListeners: function () { for (var id in this.heard || {}) this.removeListener(id); },
    hasListeners: function () { return this.kids.size > 0; },
  };
  Node.ids = 0;
  function isNode(v) { return v instanceof Node; }
  function val(v) { return isNode(v) ? v.get() : v; }

  function Derived(from, f) {
    Node.call(this);
    this.from = from.filter(isNode);
    this.get = function () { return f.apply(null, from.map(val)); };
    var me = this;
    this.hear = function () { me.changed(); };
  }
  Derived.prototype = Object.create(Node.prototype);
  // Listens to its parents only while someone listens to it.
  Derived.prototype.attach = function (f) { if (!this.kids.size) this.from.forEach(function (p) { p.attach(this.hear); }, this); this.kids.add(f); };
  Derived.prototype.detach = function (f) { this.kids.delete(f); if (!this.kids.size) this.from.forEach(function (p) { p.detach(this.hear); }, this); };

  function Value(v) { Node.call(this); this.v = v === undefined ? 0 : v; this.offset = 0; this.first = this.v; this.anim = null; }
  Value.prototype = Object.create(Node.prototype);
  Object.assign(Value.prototype, {
    get: function () { return typeof this.v === "number" ? this.v + this.offset : this.v; },
    put: function (v) { this.v = v; this.changed(); },
    setValue: function (v) { this.halt(); this.put(v); },
    halt: function () { var a = this.anim; this.anim = null; if (a) a(false); },
    setOffset: function (o) { this.offset = o; this.changed(); },
    flattenOffset: function () { this.v += this.offset; this.offset = 0; },
    extractOffset: function () { this.offset += this.v; this.v = 0; },
    stopAnimation: function (cb) { this.halt(); if (cb) cb(this.get()); },
    resetAnimation: function (cb) { this.halt(); this.put(this.first); if (cb) cb(this.get()); },
  });
  function ValueXY(v) {
    v = v || {};
    this.x = v.x instanceof Node ? v.x : new Value(v.x || 0);
    this.y = v.y instanceof Node ? v.y : new Value(v.y || 0);
  }
  ValueXY.prototype = {
    setValue: function (v) { this.x.setValue(v.x); this.y.setValue(v.y); },
    setOffset: function (v) { this.x.setOffset(v.x); this.y.setOffset(v.y); },
    flattenOffset: function () { this.x.flattenOffset(); this.y.flattenOffset(); },
    extractOffset: function () { this.x.extractOffset(); this.y.extractOffset(); },
    stopAnimation: function (cb) { this.x.stopAnimation(); this.y.stopAnimation(); if (cb) cb(this.__getValue()); },
    resetAnimation: function (cb) { this.x.resetAnimation(); this.y.resetAnimation(); if (cb) cb(this.__getValue()); },
    addListener: function (f) { var me = this; var g = function () { f(me.__getValue()); }; return [this.x.addListener(g), this.y.addListener(g)]; },
    removeListener: function (id) { this.x.removeListener(id[0]); this.y.removeListener(id[1]); },
    removeAllListeners: function () { this.x.removeAllListeners(); this.y.removeAllListeners(); },
    getLayout: function () { return { left: this.x, top: this.y }; },
    getTranslateTransform: function () { return [{ translateX: this.x }, { translateY: this.y }]; },
    __getValue: function () { return { x: this.x.get(), y: this.y.get() }; },
  };

  // ---------- how a value moves: each gives { at(ms) -> value, done(ms) } ----------
  function timingCurve(from, c) {
    var to = val(c.toValue), d = c.duration === undefined ? 500 : c.duration, e = c.easing || easeInOut;
    return function (ms) { return d <= 0 || ms >= d ? { v: to, end: true } : { v: mix(from, to, e(ms / d)) }; };
  }
  function springCurve(from, c, v0) {
    var to = val(c.toValue), s, d, m = 1;
    if (c.stiffness !== undefined || c.damping !== undefined || c.mass !== undefined) {
      s = c.stiffness === undefined ? 100 : c.stiffness; d = c.damping === undefined ? 10 : c.damping; m = c.mass === undefined ? 1 : c.mass;
    } else if (c.speed !== undefined || c.bounciness !== undefined) {
      // Origami's bounciness and speed, near enough to feel the same.
      var b = c.bounciness === undefined ? 8 : c.bounciness, sp = c.speed === undefined ? 12 : c.speed;
      s = Math.pow(4 + sp * 1.3, 2); d = 2 * Math.sqrt(s) * Math.max(0.25, 1 - b * 0.045);
    } else {
      s = ((c.tension === undefined ? 40 : c.tension) - 30) * 3.62 + 194; d = ((c.friction === undefined ? 7 : c.friction) - 8) * 3 + 25;
    }
    var w0 = Math.sqrt(s / m), z = d / (2 * Math.sqrt(s * m));
    var x0 = typeof to === "number" && typeof from === "number" ? to - from : 1;
    var vel = -(v0 !== undefined ? v0 : c.velocity || 0);
    if (typeof vel !== "number") vel = 0;
    var restV = c.restSpeedThreshold === undefined ? 0.001 : c.restSpeedThreshold, restX = c.restDisplacementThreshold === undefined ? 0.001 : c.restDisplacementThreshold;
    var scale = Math.max(Math.abs(x0), 1);
    var off = function (t) { // how far from the end, and how fast
      var e;
      if (z < 1) {
        var w1 = w0 * Math.sqrt(1 - z * z);
        e = Math.exp(-z * w0 * t);
        var A = (vel + z * w0 * x0) / w1;
        return e * (A * Math.sin(w1 * t) + x0 * Math.cos(w1 * t));
      }
      e = Math.exp(-w0 * t);
      return e * (x0 + (vel + w0 * x0) * t);
    };
    return function (ms) {
      var t = ms / 1000, x = off(t), sp2 = Math.abs(off(t + 0.001) - x) * 1000;
      var over = c.overshootClamping && ((x0 > 0 && x < 0) || (x0 < 0 && x > 0));
      if (over || (ms > 30 && Math.abs(x) <= restX * scale && sp2 <= Math.max(restV * scale * 5, restV)) || ms > 20000) return { v: to, end: true };
      return typeof to === "number" && typeof from === "number" ? { v: to - x } : { v: mix(from, to, 1 - x) };
    };
  }
  function decayCurve(from, c) {
    var k0 = 1 - (c.deceleration === undefined ? 0.998 : c.deceleration), v0 = c.velocity || 0;
    return function (ms) {
      var x = from + (v0 / k0) * (1 - Math.exp(-k0 * ms));
      var end = Math.abs(v0 * Math.exp(-k0 * ms)) < 0.005;
      if (c.clamp && c.clamp.length === 2 && (x <= c.clamp[0] || x >= c.clamp[1])) return { v: Math.min(Math.max(x, c.clamp[0]), c.clamp[1]), end: true };
      return { v: x, end: end };
    };
  }
  /** Moves one value along a curve; cb(finished) once. */
  function move(value, makeCurve, delay, cb) {
    value.halt();
    var over = false, curve = null, t0 = 0, began = Date.now(), stop;
    var end = function (finished) { if (over) return; over = true; stop(); if (value.anim === end) value.anim = null; if (cb) cb(finished); };
    stop = run(function (now) {
      if (over) return false;
      if (now - began < delay) return true;
      if (!curve) { curve = makeCurve(value.v); t0 = now; }
      var r = curve(now - t0);
      value.put(r.v);
      if (r.end) { end(true); return false; }
      return true;
    });
    value.anim = end;
    return end;
  }
  /** What Animated.timing(...) and the others give: { start, stop, reset }. */
  function animation(begin, reset) {
    var now = null;
    return {
      start: function (cb) {
        var ended = false;
        now = begin(function (finished) { if (ended) return; ended = true; now = null; if (cb) cb({ finished: finished }); });
      },
      stop: function () { var n = now; now = null; if (n) n(false); },
      reset: function () { this.stop(); if (reset) reset(); },
      __begin: begin,
      __reset: reset || noop,
    };
  }
  function single(kind) {
    return function (value, c) {
      if (value instanceof ValueXY) {
        var part = function (axis) {
          var o = Object.assign({}, c);
          ["toValue", "velocity"].forEach(function (n) { if (c[n] && typeof c[n] === "object") o[n] = c[n][axis]; });
          return single(kind)(value[axis], o);
        };
        return parallel([part("x"), part("y")], { stopTogether: false });
      }
      return animation(function (done) {
        var v0 = kind === springCurve && c.velocity === undefined ? undefined : c.velocity;
        // Following another value: it moves again whenever that one does.
        if (isNode(c.toValue)) {
          var hear = function () { move(value, function (from) { return kind(from, c, v0); }, 0, null); };
          c.toValue.attach(hear);
        }
        return move(value, function (from) { return kind(from, c, v0); }, c.delay || 0, function (fin) { if (hear && !fin) c.toValue.detach(hear); done(fin); });
      }, function () { value.setValue(value.first); });
    };
  }
  var timing = single(timingCurve), spring = single(springCurve), decay = single(decayCurve);
  function delay(ms) { return timing(new Value(0), { toValue: 0, delay: ms, duration: 0 }); }
  function sequence(list) {
    return animation(function (done) {
      var i = 0, now = null, off = false;
      var next = function (fin) {
        if (off) return;
        if (!fin || i >= list.length) { off = true; return done(fin); }
        now = list[i++].__begin(next);
      };
      next(true);
      return function () { if (off) return; off = true; if (now) now(false); done(false); };
    }, function () { list.forEach(function (a) { a.reset(); }); });
  }
  function parallel(list, o) {
    var together = !o || o.stopTogether !== false;
    return animation(function (done) {
      var left = list.length, all = true, stops = [], off = false;
      if (!left) { done(true); return noop; }
      var stopAll = function () { stops.forEach(function (f) { if (f) f(false); }); };
      list.forEach(function (a, i) {
        stops[i] = a.__begin(function (fin) {
          stops[i] = null;
          left--;
          if (!fin) { all = false; if (together && !off) { off = true; stopAll(); } }
          if (left === 0) done(all);
        });
      });
      return stopAll;
    }, function () { list.forEach(function (a) { a.reset(); }); });
  }
  function stagger(ms, list) { return parallel(list.map(function (a, i) { return i ? sequence([delay(ms * i), a]) : a; })); }
  function loop(a, o) {
    var n = o && o.iterations !== undefined ? o.iterations : -1, fresh = !o || o.resetBeforeIteration !== false;
    return animation(function (done) {
      var i = 0, off = false, now = null;
      var next = function (fin) {
        if (off) return;
        if (!fin || i === n) { off = true; return done(fin); }
        if (i > 0 && fresh) a.__reset();
        i++;
        // Never inside itself: an animation of no length would never end.
        setTimeout(function () { if (!off) now = a.__begin(next); }, i > 1 ? 1 : 0);
      };
      next(true);
      return function () { if (off) return; off = true; if (now) now(false); done(false); };
    }, a.__reset);
  }
  function event(map, o) {
    var set = function (m, v) {
      if (m instanceof Value) { if (typeof v === "number") m.setValue(v); } else if (m instanceof ValueXY) { if (v) m.setValue(v); } else if (isFn(m)) m(v); else if (m && typeof m === "object") for (var x in m) set(m[x], v == null ? undefined : v[x]);
    };
    return function () {
      var a = arguments;
      map.forEach(function (m, i) { set(m, a[i]); });
      if (o && isFn(o.listener)) o.listener.apply(null, a);
    };
  }

  // ---------- parts that follow values without the screen being drawn again ----------
  function hasNode(v, depth) {
    if (isNode(v)) return true;
    if (!v || typeof v !== "object" || depth > 5 || v.$$typeof || v instanceof HostRef) return false;
    if (Array.isArray(v)) return v.some(function (x) { return hasNode(x, depth + 1); });
    var pr = Object.getPrototypeOf(v);
    if (pr !== Object.prototype && pr !== null) return false;
    for (var x in v) if (hasNode(v[x], depth + 1)) return true;
    return false;
  }
  function collect(v, out, depth) {
    if (isNode(v)) return out.add(v);
    if (!v || typeof v !== "object" || depth > 5 || v.$$typeof || v instanceof HostRef) return;
    for (var x in v) collect(v[x], out, depth + 1);
  }
  function settle(v, depth) {
    if (isNode(v)) return settle(v.get(), depth);
    if (!v || typeof v !== "object" || depth > 6 || v.$$typeof) return v;
    if (Array.isArray(v)) return v.map(function (x) { return settle(x, depth + 1); });
    var o = {};
    for (var x in v) o[x] = settle(v[x], depth + 1);
    return o;
  }
  function flatten(s) {
    if (isNode(s)) s = s.get();
    if (!s) return {};
    if (!Array.isArray(s)) return s;
    return s.reduce(function (a, x) { return Object.assign(a, flatten(x)); }, {});
  }
  var SKIP = { children: 1, ref: 1, key: 1 };
  /** The props that hold values, as they are now. */
  function current(props) {
    var o = {};
    for (var n in props) {
      if (SKIP[n]) continue;
      if (n === "style") { if (hasNode(props.style, 0)) o.style = settle(flatten(props.style), 0); }
      else if (n === "animatedProps") Object.assign(o, settle(flatten(props.animatedProps), 0));
      else if (hasNode(props[n], 0)) o[n] = settle(props[n], 0);
    }
    return o;
  }
  function setRef(ref, v) { if (isFn(ref)) ref(v); else if (ref && typeof ref === "object") ref.current = v; }
  function createAnimatedComponent(C, fix) {
    if (C && C.__animated) return C;
    function AnimatedComponent(given) {
      var props = fix ? fix(given) : given;
      var latest = React.useRef(null);
      latest.current = props;
      var inner = React.useRef(null);
      var draw = React.useState(0)[1];
      var update = React.useRef(null);
      if (!update.current) {
        update.current = function () {
          if (!latest.current) return;
          if (inner.current instanceof HostRef) k.live(inner.current, current(latest.current));
          else draw(function (n) { return n + 1; });
        };
        update.current.hear = function () { mark(update.current); };
      }
      React.useLayoutEffect(function () {
        var nodes = new Set();
        for (var n in props) if (!SKIP[n]) collect(props[n], nodes, 0);
        var hear = update.current.hear;
        nodes.forEach(function (x) { x.attach(hear); });
        return function () { nodes.forEach(function (x) { x.detach(hear); }); };
      });
      React.useEffect(function () { return function () { latest.current = null; }; }, []);
      var give = React.useCallback(function (v) { inner.current = v; setRef(latest.current && latest.current.ref, v); }, []);
      var out = Object.assign({}, props, current(props));
      delete out.animatedProps;
      // Only parts of the phone and classes take a ref this way.
      if (typeof C === "string" || (C.prototype && C.prototype.isReactComponent) || props.ref || (C && C.$$typeof)) out.ref = give;
      return h(C, out);
    }
    AnimatedComponent.__animated = true;
    AnimatedComponent.displayName = "Animated(" + (typeof C === "string" ? C : C.displayName || C.name || "") + ")";
    return AnimatedComponent;
  }
  var Animated = {
    Value: Value, ValueXY: ValueXY, Node: Node,
    timing: timing, spring: spring, decay: decay, sequence: sequence, parallel: parallel, stagger: stagger, delay: delay, loop: loop, event: event,
    forkEvent: function (e, f) { return function () { if (isFn(e)) e.apply(null, arguments); f.apply(null, arguments); }; }, unforkEvent: noop,
    add: function (a, b) { return new Derived([a, b], function (x, y) { return x + y; }); },
    subtract: function (a, b) { return new Derived([a, b], function (x, y) { return x - y; }); },
    multiply: function (a, b) { return new Derived([a, b], function (x, y) { return x * y; }); },
    divide: function (a, b) { return new Derived([a, b], function (x, y) { return y === 0 ? 0 : x / y; }); },
    modulo: function (a, m) { return new Derived([a], function (x) { return ((x % m) + m) % m; }); },
    diffClamp: function (a, lo, hi) {
      var last = val(a), v = Math.min(Math.max(last, lo), hi);
      return new Derived([a], function (x) { v = Math.min(Math.max(v + x - last, lo), hi); last = x; return v; });
    },
    createAnimatedComponent: createAnimatedComponent,
  };
  Animated.default = Animated;

  // ---------- lists ----------
  function part(c, props) { return !c ? null : isFn(c) || (c.$$typeof && !React.isValidElement(c)) ? h(c, props || null) : c; }
  function pick(p, drop) { var o = {}; for (var n in p) if (!drop[n]) o[n] = p[n]; return o; }
  var LIST = {}; ["data", "sections", "renderItem", "keyExtractor", "ItemSeparatorComponent", "SectionSeparatorComponent", "ListEmptyComponent", "ListHeaderComponent", "ListFooterComponent", "ListHeaderComponentStyle", "ListFooterComponentStyle", "numColumns", "columnWrapperStyle", "extraData", "renderSectionHeader", "renderSectionFooter", "getItemLayout", "initialNumToRender", "maxToRenderPerBatch", "windowSize", "updateCellsBatchingPeriod", "onEndReached", "onEndReachedThreshold", "onRefresh", "refreshing", "getItem", "getItemCount", "removeClippedSubviews", "viewabilityConfig", "onViewableItemsChanged", "CellRendererComponent", "stickySectionHeadersEnabled", "estimatedItemSize", "progressViewOffset", "inverted", "ref", "initialScrollIndex", "onScrollToIndexFailed", "disableVirtualization", "getItemType", "overrideItemLayout", "drawDistance", "estimatedListSize"].forEach(function (n) { LIST[n] = 1; });
  // The first rows at once and the rest a moment later, so a long list opens fast.
  function List(p) {
    var rows = [];
    var keyOf = function (item, i) { return p.keyExtractor ? p.keyExtractor(item, i) : item && item.key != null ? item.key : item && item.id != null ? item.id : i; };
    var cols = Math.max(1, Number(p.numColumns) || 1);
    var sticky = [];
    if (p.sections) {
      p.sections.forEach(function (s, si) {
        var data = s.data || [];
        var render = s.renderItem || p.renderItem;
        var sk = s.key || "s" + si;
        if (p.renderSectionHeader) { if (p.stickySectionHeadersEnabled !== false && !p.horizontal) sticky.push(rows.length); rows.push({ key: sk + ":head", make: function () { return p.renderSectionHeader({ section: s }); } }); }
        data.forEach(function (item, i) {
          rows.push({ key: sk + ":" + (s.keyExtractor || p.keyExtractor ? (s.keyExtractor || p.keyExtractor)(item, i) : item && item.key != null ? item.key : item && item.id != null ? item.id : i),
            make: function () { return [h(React.Fragment, { key: "i" }, render({ item: item, index: i, section: s, separators: {} })), i < data.length - 1 ? h(React.Fragment, { key: "s" }, part(s.ItemSeparatorComponent || p.ItemSeparatorComponent)) : null]; } });
        });
        if (p.renderSectionFooter) rows.push({ key: sk + ":foot", make: function () { return p.renderSectionFooter({ section: s }); } });
        if (p.SectionSeparatorComponent && si < p.sections.length - 1) rows.push({ key: sk + ":sep", make: function () { return part(p.SectionSeparatorComponent); } });
      });
    } else {
      var count = p.getItemCount ? p.getItemCount(p.data) : (p.data || []).length;
      var at = function (i) { return p.getItem ? p.getItem(p.data, i) : p.data[i]; };
      for (var i = 0; i < count; i += cols) (function (i) {
        var cells = [];
        for (var c = i; c < Math.min(i + cols, count); c++) cells.push({ item: at(c), index: c });
        rows.push({ key: cells.map(function (x) { return String(keyOf(x.item, x.index)); }).join("|"), make: function () {
          var made = cells.map(function (x) { return h(React.Fragment, { key: String(keyOf(x.item, x.index)) }, p.renderItem ? p.renderItem({ item: x.item, index: x.index, separators: {} }) : null); });
          return [cols > 1 ? h("View", { key: "r", style: [{ flexDirection: "row" }, p.columnWrapperStyle] }, made) : made[0], i + cols < count ? h(React.Fragment, { key: "s" }, part(p.ItemSeparatorComponent)) : null];
        } });
      })(i);
    }
    var firstN = Math.max(Number(p.initialNumToRender) || 0, 30);
    var st = React.useState(firstN);
    var shown = st[0], show = st[1];
    var scroller = React.useRef(null);
    var places = React.useRef({});
    var told = React.useRef(-1);
    var size = React.useRef({});
    React.useEffect(function () {
      if (shown >= rows.length || shown >= 600) return undefined;
      var id = setTimeout(function () { show(shown + 60); }, 40);
      return function () { clearTimeout(id); };
    }, [shown, rows.length]);
    var end = function () { if (p.onEndReached && told.current !== rows.length) { told.current = rows.length; p.onEndReached({ distanceFromEnd: 0 }); } };
    // A short list is at its end from the start.
    React.useEffect(function () { if (p.onEndReached && rows.length && size.current.view && size.current.all && size.current.all <= size.current.view) end(); });
    var near = function (e) {
      var ne = (e && e.nativeEvent) || {};
      var o = ne.contentOffset || {}, v = ne.layoutMeasurement || {}, a = ne.contentSize || {};
      var left = p.horizontal ? a.width - v.width - o.x : a.height - v.height - o.y;
      var one = (p.horizontal ? v.width : v.height) || 800;
      if (left < one * 1.5 && shown < rows.length) show(shown + 80);
      if (shown >= rows.length && left < one * (p.onEndReachedThreshold === undefined || p.onEndReachedThreshold === null ? 0.5 : p.onEndReachedThreshold) + 1) end();
      if (p.onScroll) p.onScroll(e);
    };
    React.useImperativeHandle(p.ref, function () {
      var go = function (o) { if (scroller.current) scroller.current.scrollTo(o); };
      var toRow = function (i, o) {
        if (i >= shown) show(rows.length);
        var x = p.getItemLayout ? p.getItemLayout(p.data, i).offset : null;
        var y = x == null ? places.current[Math.floor(i / cols)] : x;
        if (y != null) return go(Object.assign({ animated: !o || o.animated !== false }, p.horizontal ? { x: y } : { y: y }));
        // Not measured yet: once more in a moment.
        if (!(o && o.again)) setTimeout(function () { toRow(i, Object.assign({}, o, { again: true })); }, 250);
      };
      return {
        scrollToOffset: function (o) { go(p.horizontal ? { x: o.offset, animated: o.animated } : { y: o.offset, animated: o.animated }); },
        scrollToEnd: function (o) { show(rows.length); setTimeout(function () { if (scroller.current) scroller.current.scrollToEnd(o); }, 60); },
        scrollToIndex: function (o) { toRow(o.index, o); },
        scrollToItem: function (o) { toRow((p.data || []).indexOf(o.item), o); },
        scrollToLocation: function (o) { var n = 0; (p.sections || []).slice(0, o.sectionIndex).forEach(function (s) { n += (s.data || []).length + (p.renderSectionHeader ? 1 : 0) + (p.renderSectionFooter ? 1 : 0); }); toRow(n + (o.itemIndex || 0), o); },
        scrollTo: go, getNativeScrollRef: function () { return scroller.current; }, getScrollResponder: function () { return scroller.current; }, getScrollableNode: function () { return scroller.current; },
        recordInteraction: noop, flashScrollIndicators: noop, recomputeViewableItems: noop, prepareForLayoutAnimationRender: noop,
      };
    }, [rows.length, shown]);
    var rest = pick(p, LIST);
    if (p.onEndReached || shown < rows.length || p.onScroll) rest.onScroll = near;
    if (p.onEndReached) {
      rest.onLayout = function (e) { size.current.view = p.horizontal ? e.nativeEvent.layout.width : e.nativeEvent.layout.height; if (p.onLayout) p.onLayout(e); };
      rest.onContentSizeChange = function (w, hh) { size.current.all = p.horizontal ? w : hh; if (size.current.view && size.current.all <= size.current.view && rows.length) end(); if (p.onContentSizeChange) p.onContentSizeChange(w, hh); };
    }
    if (p.onRefresh) { rest.onRefresh = p.onRefresh; rest.refreshing = !!p.refreshing; }
    var flip = p.inverted ? { transform: [p.horizontal ? { scaleX: -1 } : { scaleY: -1 }] } : null;
    if (flip) rest.style = [rest.style, flip];
    var head = part(p.ListHeaderComponent), foot = part(p.ListFooterComponent);
    var box = function (key, style, x) { return x && (style || flip || sticky.length) ? h("View", { key: key, style: [style, flip] }, x) : x; };
    head = box("head", p.ListHeaderComponentStyle, head);
    foot = box("foot", p.ListFooterComponentStyle, foot);
    if (sticky.length && !p.stickyHeaderIndices) rest.stickyHeaderIndices = sticky.filter(function (x) { return x < shown; }).map(function (x) { return x + (head ? 1 : 0); });
    // A list with a ref may be asked to go to a row, so it notes where each one is.
    var note = !!p.ref && !p.getItemLayout && !sticky.length;
    var wrap = sticky.length || flip || note;
    var body = rows.slice(0, shown).map(function (r, i) { var made = r.make(); return wrap ? h("View", { key: r.key, style: flip, onLayout: note ? function (e) { var l = e.nativeEvent.layout; places.current[i] = p.horizontal ? l.x : l.y; } : undefined }, made) : h(React.Fragment, { key: r.key }, made); });
    if (!rows.length) { var none = part(p.ListEmptyComponent); body = none && (flip || p.ListEmptyComponentStyle) ? h("View", { key: "none", style: [p.ListEmptyComponentStyle, flip] }, none) : none; }
    return h("ScrollView", Object.assign(rest, { ref: scroller }), head, body, foot);
  }

  // ---------- small parts ----------
  function Image(p) {
    var s = p.source;
    if (Array.isArray(s)) s = s[s.length - 1];
    if (typeof s === "string") s = { uri: s };
    return h("Image", s === p.source ? p : Object.assign({}, p, { source: s }));
  }
  Object.assign(Image, {
    getSize: function (uri, ok, bad) {
      var r = k.ask("view", { op: "imageSize", uri: String(uri) }).then(function (s) { if (ok) ok(s.width, s.height); return s; });
      if (bad) r = r.catch(bad);
      return r;
    },
    getSizeWithHeaders: function (uri, hh, ok, bad) { return Image.getSize(uri, ok, bad); },
    prefetch: function () { return Promise.resolve(true); }, queryCache: function () { return Promise.resolve({}); },
    resolveAssetSource: function (s) { return typeof s === "string" ? { uri: s } : s; },
  });
  function ImageBackground(p) {
    var o = pick(p, { style: 1, imageStyle: 1, imageRef: 1, children: 1, ref: 1 });
    return h("View", { ref: p.ref, style: p.style, accessibilityIgnoresInvertColors: true }, h(Image, Object.assign(o, { ref: p.imageRef, style: [{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }, p.imageStyle] })), p.children);
  }
  // style={({ pressed }) => ...} and children the same way: drawn again as the finger goes down and up.
  function Pressing(p) {
    var st = React.useState(false), on = { pressed: st[0], hovered: false, focused: false };
    return h("Pressable", Object.assign({}, p, {
      style: isFn(p.style) ? p.style(on) : p.style,
      onPressIn: function (e) { st[1](true); if (p.onPressIn) p.onPressIn(e); },
      onPressOut: function (e) { st[1](false); if (p.onPressOut) p.onPressOut(e); },
    }), isFn(p.children) ? p.children(on) : p.children);
  }
  function Pressable(p) { return h(isFn(p.style) || isFn(p.children) ? Pressing : "Pressable", p); }
  function TouchableHighlight(p) { return h("TouchableOpacity", Object.assign(pick(p, { underlayColor: 1, onShowUnderlay: 1, onHideUnderlay: 1 }), { activeOpacity: p.activeOpacity || 0.7 })); }
  // Takes no place of its own: the touch goes to the one part inside it.
  function TouchableWithoutFeedback(p) {
    var c = React.Children.toArray(p.children)[0];
    var on = pick(p, { children: 1, background: 1, useForeground: 1 });
    if (c && c.type === "View") return h("Pressable", Object.assign({}, c.props, on, { style: c.props.style, key: null }), c.props.children);
    return h("Pressable", on, c);
  }
  TouchableWithoutFeedback.SelectableBackground = TouchableWithoutFeedback.Ripple = TouchableWithoutFeedback.SelectableBackgroundBorderless = function () { return {}; };
  TouchableWithoutFeedback.canUseNativeForeground = function () { return false; };
  function RefreshControl() { return null; }
  RefreshControl.__refresh = true;
  function StatusBar() { return null; }
  Object.assign(StatusBar, { currentHeight: 0, setBarStyle: noop, setHidden: noop, setBackgroundColor: noop, setTranslucent: noop, setNetworkActivityIndicatorVisible: noop, pushStackEntry: noop, popStackEntry: noop, replaceStackEntry: noop });
  function MissingPart(name) { return function () { return h("View", { style: { padding: 12, borderRadius: 10, backgroundColor: "#FFF3CD" } }, h("Text", { style: { color: "#7A5A00" } }, name + ": אין את זה בבית")); }; }

  // ---------- events ----------
  function Emitter() { this.on = {}; }
  Emitter.prototype = {
    addListener: function (n, f, ctx) { var me = this; var g = ctx ? f.bind(ctx) : f; (me.on[n] = me.on[n] || []).push(g); return { remove: function () { me.on[n] = (me.on[n] || []).filter(function (x) { return x !== g; }); } }; },
    removeAllListeners: function (n) { if (n === undefined) this.on = {}; else delete this.on[n]; },
    removeListener: function (n, f) { this.on[n] = (this.on[n] || []).filter(function (x) { return x !== f; }); },
    removeSubscription: function (s) { if (s) s.remove(); },
    emit: function (n) { var a = [].slice.call(arguments, 1); (this.on[n] || []).slice().forEach(function (f) { f.apply(null, a); }); },
    listenerCount: function (n) { return (this.on[n] || []).length; },
  };
  var phone = new Emitter(); // what the app says about the phone: see env()
  var state = { appState: "active", scheme: start.scheme || "light", window: Object.assign({ width: 390, height: 844, scale: 3, fontScale: 1 }, start.window || {}), keyboard: null };
  function useEnv(key) {
    var s = React.useState(0)[1];
    React.useEffect(function () { return phone.addListener(key, function () { s(function (n) { return n + 1; }); }).remove; }, []);
    return state[key];
  }
  var backs = [];

  // ---------- fingers: PanResponder, responder props, gestures ----------
  function points(e) {
    var ne = (e && e.nativeEvent) || {};
    return ne.touches && ne.touches.length ? ne.touches : [{ pageX: ne.pageX || 0, pageY: ne.pageY || 0, locationX: ne.locationX || 0, locationY: ne.locationY || 0 }];
  }
  function middle(list) {
    var n = list.length || 1, x = 0, y = 0, lx = 0, ly = 0;
    list.forEach(function (q) { x += q.pageX; y += q.pageY; lx += q.locationX || 0; ly += q.locationY || 0; });
    return { x: x / n, y: y / n, lx: lx / n, ly: ly / n };
  }
  var PanResponder = {
    create: function (c) {
      var g = null, mine = false, last = null;
      var ask = function (names, e) { return names.some(function (n) { return isFn(c[n]) && c[n](e, g); }); };
      var grant = function (e) { if (!mine) { mine = true; g.x0 = g.moveX; g.y0 = g.moveY; if (c.onPanResponderGrant) c.onPanResponderGrant(e, g); if (c.onPanResponderStart) c.onPanResponderStart(e, g); } };
      var finish = function (e, how) { if (g && mine) { if (c.onPanResponderEnd) c.onPanResponderEnd(e, g); if (c[how]) c[how](e, g); } mine = false; g = null; };
      return { getInteractionHandle: function () { return null; }, panHandlers: {
        onTouchStart: function (e) {
          var p = middle(points(e));
          if (!g) g = { stateID: Math.random(), dx: 0, dy: 0, vx: 0, vy: 0, x0: p.x, y0: p.y, moveX: p.x, moveY: p.y, numberActiveTouches: 1 };
          g.numberActiveTouches = points(e).length;
          last = { x: p.x, y: p.y, at: Date.now() };
          g.from = g.from || { x: p.x, y: p.y };
          if (ask(["onStartShouldSetPanResponderCapture", "onStartShouldSetPanResponder"], e)) grant(e);
        },
        onTouchMove: function (e) {
          if (!g) return;
          var p = middle(points(e)), now = Date.now(), dt = Math.max(now - last.at, 1);
          g.numberActiveTouches = points(e).length;
          g.dx = p.x - g.from.x; g.dy = p.y - g.from.y; g.moveX = p.x; g.moveY = p.y;
          g.vx = (p.x - last.x) / dt; g.vy = (p.y - last.y) / dt;
          last = { x: p.x, y: p.y, at: now };
          if (!mine && ask(["onMoveShouldSetPanResponderCapture", "onMoveShouldSetPanResponder"], e)) grant(e);
          if (mine && c.onPanResponderMove) c.onPanResponderMove(e, g);
        },
        onTouchEnd: function (e) { finish(e, "onPanResponderRelease"); },
        onTouchCancel: function (e) { finish(e, c.onPanResponderTerminate ? "onPanResponderTerminate" : "onPanResponderRelease"); },
      } };
    },
  };
  /** onStartShouldSetResponder and its friends on a plain View, as touches. */
  function responderProps(p) {
    if (!p || !(p.onStartShouldSetResponder || p.onMoveShouldSetResponder || p.onStartShouldSetResponderCapture || p.onMoveShouldSetResponderCapture)) return p;
    var o = {};
    for (var n in p) if (!/Responder/.test(n)) o[n] = p[n];
    var mine = false;
    var both = function (a, b) { return function (e) { if (a) a(e); b(e); }; };
    var take = function (e) { if (!mine) { mine = true; if (p.onResponderGrant) p.onResponderGrant(e); } };
    o.onTouchStart = both(p.onTouchStart, function (e) { mine = false; if ((p.onStartShouldSetResponderCapture && p.onStartShouldSetResponderCapture(e)) || (p.onStartShouldSetResponder && p.onStartShouldSetResponder(e))) take(e); });
    o.onTouchMove = both(p.onTouchMove, function (e) { if (!mine && ((p.onMoveShouldSetResponderCapture && p.onMoveShouldSetResponderCapture(e)) || (p.onMoveShouldSetResponder && p.onMoveShouldSetResponder(e)))) take(e); if (mine && p.onResponderMove) p.onResponderMove(e); });
    var end = function (e) { if (mine && p.onResponderRelease) p.onResponderRelease(e); mine = false; };
    o.onTouchEnd = both(p.onTouchEnd, end);
    o.onTouchCancel = both(p.onTouchCancel, function (e) { if (mine && p.onResponderTerminate) { mine = false; return p.onResponderTerminate(e); } end(e); });
    return o;
  }

  // react-native-gesture-handler's gestures, read from the same touches.
  var State = { UNDETERMINED: 0, FAILED: 1, BEGAN: 2, CANCELLED: 3, ACTIVE: 4, END: 5 };
  function gesture(kind) {
    var c = { kind: kind };
    var self_ = new Proxy({ __gesture: true, c: c }, {
      get: function (t, n) {
        if (n in t || typeof n !== "string" || n === "then" || n === "toJSON" || n === "$$typeof") return t[n];
        return function (v) { c[n] = arguments.length > 1 ? [].slice.call(arguments) : v; if (arguments.length === 0) c[n] = true; return self_; };
      },
    });
    return self_;
  }
  function group(kind) { return function () { return { __gesture: true, kind: kind, list: [].slice.call(arguments) }; }; }
  function each(g) { return !g ? [] : !g.c ? [].concat.apply([], g.list.map(each)) : [g]; }
  var Gesture = { Pan: function () { return gesture("pan"); }, Tap: function () { return gesture("tap"); }, LongPress: function () { return gesture("long"); }, Pinch: function () { return gesture("pinch"); }, Rotation: function () { return gesture("rotation"); }, Fling: function () { return gesture("fling"); }, Native: function () { return gesture("native"); }, Manual: function () { return gesture("manual"); }, Hover: function () { return gesture("hover"); }, ForceTouch: function () { return gesture("force"); }, Race: group("race"), Simultaneous: group("both"), Exclusive: group("first") };
  function outside(v, lim, both) { // activeOffsetX(10), ([-10, 10])
    if (lim === undefined) return false;
    if (Array.isArray(lim)) return v < lim[0] || v > lim[1];
    return lim < 0 ? v < lim : both ? Math.abs(v) > lim : v > lim;
  }
  function tracker(g, others) {
    var c = g.c, s = null, taps = 0, lastTap = 0, wait = null;
    var call = function (n, e, ok) { if (isFn(c[n])) c[n](e, ok); };
    var info = function (p, now) {
      var e = { x: p.lx, y: p.ly, absoluteX: p.x, absoluteY: p.y, translationX: p.x - s.x, translationY: p.y - s.y, velocityX: s.vx, velocityY: s.vy, numberOfPointers: s.n, state: s.on ? State.ACTIVE : State.BEGAN };
      if (c.kind === "pinch") Object.assign(e, { scale: s.scale, velocity: s.vs || 0, focalX: p.lx, focalY: p.ly });
      if (c.kind === "rotation") Object.assign(e, { rotation: s.turn, velocity: 0, anchorX: p.lx, anchorY: p.ly });
      if (c.kind === "long") e.duration = now - s.at;
      return e;
    };
    var spread = function (list) { var a = list[0], b = list[1]; return { d: Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY) || 1, a: Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) }; };
    var begin = function (p) { s.on = true; if (c.kind === "pan") { s.x = p.x; s.y = p.y; } var e = info(p, Date.now()); call("onStart", e); others.taken(g); };
    var over = function (p, ok) {
      if (!s) return;
      var e = info(p || s.p, Date.now());
      clearTimeout(s.hold);
      if (s.on) call("onEnd", e, ok);
      call("onFinalize", e, ok && s.on);
      s = null;
    };
    return {
      g: g,
      start: function (list) {
        if (c.enabled === false) return;
        var p = middle(list);
        if (!s) {
          s = { x: p.x, y: p.y, p: p, at: Date.now(), last: Date.now(), vx: 0, vy: 0, n: list.length, on: false, scale: 1, turn: 0 };
          call("onTouchesDown", { allTouches: list, numberOfTouches: list.length });
          call("onBegin", info(p, Date.now()));
          if (c.kind === "long") s.hold = setTimeout(function () { if (s && !s.on) { begin(s.p); if (c.runOnJS === undefined) noop(); } }, c.minDuration === undefined ? 500 : c.minDuration);
        }
        s.n = Math.max(list.length, 1);
        if (list.length > 1) s.two = Object.assign(spread(list), { scale: s.scale, turn: s.turn });
        s.p = p;
      },
      move: function (list) {
        if (!s) return;
        var p = middle(list), now = Date.now(), dt = Math.max(now - s.last, 1), prev = s.p;
        if (list.length !== s.n) { s.x += p.x - prev.x; s.y += p.y - prev.y; s.n = list.length; prev = p; if (list.length > 1) s.two = Object.assign(spread(list), { scale: s.scale, turn: s.turn }); }
        s.vx = (p.x - prev.x) / dt * 1000; s.vy = (p.y - prev.y) / dt * 1000; s.last = now;
        var dx = p.x - s.x, dy = p.y - s.y, far = Math.hypot(dx, dy);
        s.p = p;
        if (c.kind === "pan") {
          if (!s.on) {
            if (outside(dx, c.failOffsetX, true) || outside(dy, c.failOffsetY, true)) return over(p, false);
            if (c.minPointers && list.length < c.minPointers) return;
            var asked = c.activeOffsetX !== undefined || c.activeOffsetY !== undefined;
            if (c.activateAfterLongPress && now - s.at < c.activateAfterLongPress) { if (far > 10) over(p, false); return; }
            if (asked ? outside(dx, c.activeOffsetX) || outside(dy, c.activeOffsetY) : far >= (c.minDistance === undefined ? 10 : c.minDistance)) begin(p);
          }
          if (s && s.on) {
            var e = info(p, now);
            e.changeX = p.x - prev.x; e.changeY = p.y - prev.y;
            call("onUpdate", e); call("onChange", e);
          }
        } else if (c.kind === "pinch" || c.kind === "rotation") {
          if (list.length < 2 || !s.two) return;
          var q = spread(list), was = c.kind === "pinch" ? s.scale : s.turn;
          s.scale = s.two.scale * q.d / s.two.d; s.turn = s.two.turn + Math.atan2(Math.sin(q.a - s.two.a), Math.cos(q.a - s.two.a));
          if (!s.on && (c.kind === "pinch" ? Math.abs(s.scale - 1) > 0.02 : Math.abs(s.turn) > 0.03)) begin(p);
          if (s.on) { var pe = info(p, now); pe.scaleChange = was ? s.scale / was : 1; pe.rotationChange = s.turn - was; call("onUpdate", pe); call("onChange", pe); }
        } else if (c.kind === "tap" || c.kind === "long") {
          if (far > (c.maxDistance === undefined ? 12 : c.maxDistance) && !(c.kind === "long" && s.on)) over(p, false);
        }
        if (isFn(c.onTouchesMove)) c.onTouchesMove({ allTouches: list, numberOfTouches: list.length });
      },
      end: function () {
        if (!s) return;
        var p = s.p, now = Date.now();
        call("onTouchesUp", { allTouches: [], numberOfTouches: 0 });
        if (c.kind === "tap") {
          if (now - s.at > (c.maxDuration === undefined ? 500 : c.maxDuration)) return over(p, false);
          var want = c.numberOfTaps || 1;
          taps = now - lastTap < (c.maxDelay || 300) + 200 ? taps + 1 : 1;
          lastTap = now;
          if (taps < want) { s = null; return; }
          taps = 0;
          var fire = function () { begin(p); over(p, true); };
          // A double tap elsewhere on the same part goes first.
          var longer = others.moreTaps(want);
          if (longer) { clearTimeout(wait); wait = setTimeout(function () { if (s) fire(); }, 260); others.hold(function () { clearTimeout(wait); s = null; }); } else { others.cancelHeld(g); fire(); }
          return;
        }
        if (c.kind === "fling") {
          var dir = c.direction || 1, dx = p.x - s.x, dy = p.y - s.y, quick = now - s.at < 800;
          if (quick && ((dir & 1 && dx > 40) || (dir & 2 && dx < -40) || (dir & 4 && dy < -40) || (dir & 8 && dy > 40))) begin(p);
        }
        if (s && s.on && now - s.last > 100) { s.vx = 0; s.vy = 0; }
        over(p, true);
      },
      cancel: function () { if (s) over(s.p, false); },
    };
  }
  function trackAll(g) {
    var held = null, all = each(g), race = !g.c && (g.kind === "race" || g.kind === "first");
    var others = {
      moreTaps: function (n) { return race && all.some(function (x) { return x.c.kind === "tap" && (x.c.numberOfTaps || 1) > n; }); },
      hold: function (f) { held = f; },
      cancelHeld: function () { if (held) held(); held = null; },
      taken: function (who) { if (race) list.forEach(function (t) { if (t.g !== who) t.cancel(); }); },
    };
    var list = all.map(function (x) { return tracker(x, others); });
    return list;
  }
  function GestureDetector(p) {
    var ref = React.useRef({ g: null, list: [] });
    var now = ref.current;
    // New handlers on each draw; a touch under way goes on with the same tracker.
    var flat = each(p.gesture);
    var kind = flat.map(function (x) { return x.c.kind; }).join() + (p.gesture && !p.gesture.c ? p.gesture.kind : "");
    if (now.kind !== kind) { now.list = p.gesture ? trackAll(p.gesture) : []; now.kind = kind; }
    else now.list.forEach(function (t, i) { var to = t.g.c, from = flat[i].c; if (to !== from) { Object.keys(to).forEach(function (n) { delete to[n]; }); Object.assign(to, from); } });
    var child = React.Children.only(p.children);
    var q = child.props;
    var on = function (n, f) { return function (e) { if (q[n]) q[n](e); f(e); }; };
    var fingers = React.useRef(0);
    return React.cloneElement(child, {
      onTouchStart: on("onTouchStart", function (e) { var l = points(e); fingers.current = l.length; now.list.forEach(function (t) { t.start(l); }); }),
      onTouchMove: on("onTouchMove", function (e) { var l = points(e); now.list.forEach(function (t) { t.move(l); }); }),
      onTouchEnd: on("onTouchEnd", function (e) {
        var ne = (e && e.nativeEvent) || {};
        // One finger of two went up: the gesture goes on with the other.
        if (ne.touches && ne.touches.length) { fingers.current = ne.touches.length; return; }
        now.list.forEach(function (t) { t.end(); });
      }),
      onTouchCancel: on("onTouchCancel", function () { now.list.forEach(function (t) { t.cancel(); }); }),
    });
  }
  // The older way: <PanGestureHandler onGestureEvent onHandlerStateChange>.
  function handler(kind, map) {
    return function (p) {
      var g = gesture(kind), was = State.UNDETERMINED;
      var tell = function (st) { return function (e) { var ev = { nativeEvent: Object.assign({}, e, { state: st, oldState: was }) }; was = st; if (p.onHandlerStateChange) p.onHandlerStateChange(ev); var n = { 2: "onBegan", 4: "onActivated", 5: "onEnded" }[st]; if (p[n]) p[n](ev); }; };
      if (p.enabled !== undefined) g.enabled(p.enabled);
      ["activeOffsetX", "activeOffsetY", "failOffsetX", "failOffsetY", "numberOfTaps", "minPointers", "direction"].forEach(function (n) { if (p[n] !== undefined) g[n](p[n]); });
      if (p.minDist !== undefined) g.minDistance(p.minDist);
      if (p.minDurationMs !== undefined) g.minDuration(p.minDurationMs);
      g.onBegin(tell(State.BEGAN)); g.onStart(tell(State.ACTIVE)); g.onEnd(tell(State.END));
      g.onUpdate(function (e) { if (p.onGestureEvent) p.onGestureEvent({ nativeEvent: Object.assign({}, e, { state: State.ACTIVE }) }); });
      return h(GestureDetector, { gesture: g }, React.isValidElement(p.children) ? p.children : h("View", null, p.children));
    };
  }
  function Swipeable(p) {
    var x = React.useRef(null), w = React.useRef({ left: 0, right: 0, at: 0 });
    if (!x.current) x.current = new Value(0);
    var to = function (v) { w.current.at = v; spring(x.current, { toValue: v, bounciness: 0 }).start(function () { if (v && p.onSwipeableOpen) p.onSwipeableOpen(v > 0 ? "left" : "right", me); if (!v && p.onSwipeableClose) p.onSwipeableClose("left", me); }); if (v && p.onSwipeableWillOpen) p.onSwipeableWillOpen(v > 0 ? "left" : "right"); };
    var me = React.useRef(null);
    me = me.current = me.current || { close: function () { to(0); }, openLeft: function () { to(w.current.left); }, openRight: function () { to(-w.current.right); }, reset: function () { x.current.setValue(0); w.current.at = 0; } };
    React.useImperativeHandle(p.ref, function () { return me; }, []);
    var pan = Gesture.Pan().activeOffsetX([-12, 12]).failOffsetY([-14, 14])
      .onUpdate(function (e) { var v = w.current.at + e.translationX; if ((v > 0 && !p.renderLeftActions) || (v < 0 && !p.renderRightActions)) v = 0; x.current.setValue(v); })
      .onEnd(function (e) { var v = w.current.at + e.translationX + e.velocityX * 0.1; to(v > (p.leftThreshold || w.current.left / 2 || 40) && p.renderLeftActions ? w.current.left : v < -(p.rightThreshold || w.current.right / 2 || 40) && p.renderRightActions ? -w.current.right : 0); });
    var side = function (name, render) {
      if (!render) return null;
      var width = w.current[name] || 80;
      var progress = x.current.interpolate({ inputRange: name === "left" ? [0, width] : [-width, 0], outputRange: name === "left" ? [0, 1] : [1, 0], extrapolate: "clamp" });
      return h("View", { key: name, style: { position: "absolute", top: 0, bottom: 0, left: name === "left" ? 0 : undefined, right: name === "right" ? 0 : undefined, flexDirection: "row" }, onLayout: function (e) { w.current[name] = e.nativeEvent.layout.width; } }, render(progress, x.current, me));
    };
    return h("View", { style: [{ overflow: "hidden" }, p.containerStyle] }, side("left", p.renderLeftActions), side("right", p.renderRightActions),
      h(GestureDetector, { gesture: pan }, h(Animated.View, { style: [p.childrenContainerStyle, { transform: [{ translateX: x.current }] }] }, p.children)));
  }

  // ---------- react-native-reanimated ----------
  var reading = null; // who reads values now, so it can be told when they change
  function Shared(v) { Value.call(this, v); this.id = ++Node.ids; }
  Shared.prototype = Object.create(Value.prototype);
  Object.defineProperty(Shared.prototype, "value", {
    get: function () { if (reading) reading.add(this); return this.v; },
    set: function (v) {
      if (v && v.__move) { var me = this; this.halt(); v.__move(me, function () {}); return; }
      this.halt();
      if (v !== this.v || (v && typeof v === "object")) this.put(v);
    },
  });
  Object.assign(Shared.prototype, {
    get: function () { if (reading) reading.add(this); return this.v; },
    set: function (v) { this.value = isFn(v) ? v(this.v) : v; },
    modify: function (f) { var r = f ? f(this.v) : this.v; this.put(r === undefined ? this.v : r); },
    addListener: function (id, f) { var me = this; me.heard = me.heard || {}; var g = function () { f(me.v); }; me.heard[id] = g; me.attach(g); },
  });
  function watch(f) { var old = reading; reading = new Set(); try { var v = f(); return { v: v, from: reading }; } finally { reading = old; } }
  function moving(makeCurve, cb, c) {
    return { __move: function (sv, done) {
      if (sv.v && typeof sv.v === "object") { // several values at once ({ x, y })
        var goal = c.toValue, from = Object.assign(Array.isArray(sv.v) ? [] : {}, sv.v), t = new Value(0);
        sv.halt();
        move(t, function () { return makeCurve(0, Object.assign({}, c, { toValue: 1 })); }, 0, function (fin) { sv.anim = null; if (cb) cb(fin, sv.v); done(fin); });
        t.attach(function () { var o = Array.isArray(from) ? from.slice() : Object.assign({}, from); for (var n in goal) o[n] = mix(from[n], goal[n], t.v); sv.put(o); });
        sv.anim = function (fin) { t.halt(); };
        return;
      }
      move(sv, function (from) { return makeCurve(from, c); }, 0, function (fin) { if (cb) cb(fin, sv.v); done(fin); });
    }, __goal: c.toValue };
  }
  var R = {
    useSharedValue: function (v) { var r = React.useRef(null); if (!r.current) r.current = new Shared(isFn(v) ? v() : v); React.useEffect(function () { return function () { r.current.halt(); }; }, []); return r.current; },
    makeMutable: function (v) { return new Shared(v); },
    withTiming: function (to, c, cb) { c = Object.assign({ duration: 300, easing: Easing.inOut(Easing.quad) }, c, { toValue: to }); if (c.easing && c.easing.factory) c.easing = c.easing.factory(); return moving(timingCurve, cb, c); },
    withSpring: function (to, c, cb) {
      c = Object.assign({}, c, { toValue: to });
      if (c.duration !== undefined || c.dampingRatio !== undefined) { var z = c.dampingRatio === undefined ? 1 : c.dampingRatio, w = 2 * Math.PI / ((c.duration === undefined ? 550 : c.duration) * 1.5 / 1000); c.stiffness = w * w; c.damping = 2 * z * w; c.mass = 1; } else { if (c.stiffness === undefined) c.stiffness = c.damping === undefined ? 900 : 100; if (c.damping === undefined) c.damping = c.stiffness === 900 ? 60 : 10; if (c.mass === undefined) c.mass = 1; }
      return moving(springCurve, cb, c);
    },
    withDecay: function (c, cb) { return { __move: function (sv, done) { var clampTo = c.clamp; move(sv, function (from) { return decayCurve(from, { velocity: (c.velocity || 0) / 1000, deceleration: c.deceleration, clamp: clampTo }); }, 0, function (fin) { if (cb) cb(fin, sv.v); done(fin); }); } }; },
    withDelay: function (ms, a) { return { __goal: a && a.__goal, __move: function (sv, done) { var id = setTimeout(function () { sv.anim = null; start_(a, sv, done); }, ms); sv.anim = function () { clearTimeout(id); done(false); }; } }; },
    withSequence: function () { var list = [].slice.call(arguments).filter(function (a) { return a && (a.__move || typeof a === "number"); }); return { __goal: list.length && list[list.length - 1].__goal, __move: function (sv, done) { var i = 0; var next = function (fin) { if (!fin || i >= list.length) return done(fin); start_(list[i++], sv, next); }; next(true); } }; },
    withRepeat: function (a, times, back, cb) {
      times = times === undefined ? 2 : times;
      return { __goal: a && a.__goal, __move: function (sv, done) {
        var from = sv.v, i = 0, stopped = false;
        var next = function (fin) {
          if (stopped) return;
          if (!fin || (times > 0 && i >= times)) { if (cb) cb(fin, sv.v); return done(fin); }
          var turn = i % 2 === 1;
          i++;
          if (back && a.__again) return a.__again(turn, from)(sv, next);
          if (back && turn && a.__goal !== undefined) return R.withTiming(from, a.__c).__move(sv, next);
          if (!back && i > 1) sv.put(from);
          a.__move(sv, next);
        };
        next(true);
      } };
    },
    withClamp: function (o, a) { return { __goal: a.__goal, __move: function (sv, done) { var put = sv.put; sv.put = function (v) { put.call(sv, Math.min(Math.max(v, o.min === undefined ? -Infinity : o.min), o.max === undefined ? Infinity : o.max)); }; a.__move(sv, function (f) { delete sv.put; done(f); }); } }; },
    cancelAnimation: function (sv) { sv.halt(); },
    runOnJS: function (f) { return function () { var a = arguments; Promise.resolve().then(function () { f.apply(null, a); }); }; },
    runOnUI: function (f) { return function () { var a = arguments; Promise.resolve().then(function () { f.apply(null, a); }); }; },
    executeOnUIRuntimeSync: function (f) { return f; }, createWorkletRuntime: noop, isWorkletFunction: function () { return false; },
    useDerivedValue: function (f, deps) {
      var r = React.useRef(null);
      if (!r.current) r.current = new Shared(undefined);
      follow(function () { var w = watch(f); r.current.value = w.v; return w.from; }, deps, r.current.v === undefined);
      return r.current;
    },
    useAnimatedStyle: function (f, deps) { return animatedStyle(f, deps); },
    useAnimatedProps: function (f, deps) { return animatedStyle(f, deps); },
    useAnimatedReaction: function (get, react, deps) {
      var last = React.useRef(null);
      var fns = React.useRef(null);
      fns.current = react;
      follow(function (first) { var w = watch(get); var old = last.current; last.current = w.v; if (JSON.stringify(old) !== JSON.stringify(w.v) || first) fns.current(w.v, old); return w.from; }, deps);
    },
    useAnimatedRef: function () { var r = React.useRef(null); return r; },
    useAnimatedScrollHandler: function (o) {
      var ctx = React.useRef({});
      return function (e) { var ne = Object.assign({ contentOffset: { x: 0, y: 0 } }, e && e.nativeEvent); (isFn(o) ? o : o.onScroll || noop)(ne, ctx.current); };
    },
    useScrollViewOffset: function () { return new Shared(0); }, useScrollOffset: function () { return new Shared(0); },
    useAnimatedKeyboard: function () { var v = R.useSharedValue(0), s = R.useSharedValue(0); React.useEffect(function () { return phone.addListener("keyboard", function () { v.value = state.keyboard ? state.keyboard.height : 0; }).remove; }, []); return { height: v, state: s }; },
    useFrameCallback: function (f, auto) {
      var r = React.useRef(null);
      if (!r.current) r.current = { on: false, stop: null, setActive: function (v) { var me = r.current; if (me.stop) { me.stop(); me.stop = null; } if (!v) return; var t0 = Date.now(), last = null; me.stop = run(function (now) { me.f({ timestamp: now, timeSincePreviousFrame: last === null ? null : now - last, timeSinceFirstFrame: now - t0 }); last = now; return true; }); } };
      r.current.f = f;
      React.useEffect(function () { if (auto !== false) r.current.setActive(true); return function () { r.current.setActive(false); }; }, []);
      return r.current;
    },
    useReducedMotion: function () { return false; }, useEvent: function (f) { return f; }, useHandler: function () { return { context: {}, doDependenciesDiffer: true }; },
    useComposedEventHandler: function (l) { return function (e) { l.forEach(function (f) { if (f) f(e); }); }; },
    interpolate: function (v, input, output, ext) { var o = typeof ext === "object" && ext ? { left: ext.extrapolateLeft, right: ext.extrapolateRight } : { left: ext, right: ext }; return range(v, input, output, o); },
    interpolateColor: function (v, input, output) { return range(v, input, output, { left: "clamp", right: "clamp" }); },
    useInterpolateConfig: function (a, b) { return { a: a, b: b }; },
    clamp: function (v, lo, hi) { return Math.min(Math.max(v, lo), hi); },
    measure: function (ref) { return ref.current && ref.current.__box ? ref.current.__box : null; },
    scrollTo: function (ref, x, y, animated) { if (ref.current && ref.current.scrollTo) ref.current.scrollTo({ x: x, y: y, animated: !!animated }); },
    setNativeProps: function (ref, p) { if (ref.current) ref.current.setNativeProps(p); },
    dispatchCommand: noop, getRelativeCoords: function (ref, x, y) { return { x: x, y: y }; },
    getAnimatedStyle: function (x) { return x; }, configureReanimatedLogger: noop, enableLayoutAnimations: noop, processColor: function (c) { return c; }, isColor: function (c) { return !!rgba(c); }, convertToRGBA: rgba,
    Extrapolate: { EXTEND: "extend", CLAMP: "clamp", IDENTITY: "identity" }, Extrapolation: { EXTEND: "extend", CLAMP: "clamp", IDENTITY: "identity" },
    ReduceMotion: { System: "system", Always: "always", Never: "never" }, ColorSpace: { RGB: "RGB", HSV: "HSV" }, KeyboardState: { UNKNOWN: 0, OPENING: 1, OPEN: 2, CLOSING: 3, CLOSED: 4 }, SensorType: { ACCELEROMETER: 1, GYROSCOPE: 2, GRAVITY: 3, MAGNETIC_FIELD: 4, ROTATION: 5 },
    ReducedMotionConfig: function () { return null; }, LayoutAnimationConfig: function (p) { return p.children; }, PerformanceMonitor: function () { return null; },
    Easing: Easing,
  };
  // withRepeat(..., reverse): how a move goes back the way it came.
  ["withTiming", "withSpring"].forEach(function (n) {
    var f = R[n];
    R[n] = function (to, c, cb) { var a = f(to, c, cb); a.__again = function (turn, from) { return function (sv, done) { (turn ? f(from, c, cb) : f(to, c, cb)).__move(sv, done); }; }; return a; };
  });
  function start_(a, sv, done) { if (a && a.__move) a.__move(sv, done); else { sv.put(a); done(true); } }
  /** Runs f now and again whenever a value it read changes, until the part leaves the screen. */
  function follow(f, deps, now) {
    var r = React.useRef(null);
    if (!r.current) r.current = { from: new Set(), soon: false, gone: false };
    var me = r.current;
    me.f = f;
    if (!me.hear) {
      me.go = function (first) {
        me.soon = false;
        if (me.gone) return;
        var from = me.f(first) || new Set();
        me.from.forEach(function (x) { if (!from.has(x)) x.detach(me.hear); });
        from.forEach(function (x) { if (!me.from.has(x)) x.attach(me.hear); });
        me.from = from;
      };
      me.hear = function () { if (!me.soon) { me.soon = true; Promise.resolve().then(function () { me.go(false); }); } };
    }
    if (now) me.from = (function () { var w = me.f(true); w.forEach(function (x) { x.attach(me.hear); }); return w; })();
    React.useEffect(function () { me.gone = false; me.go(true); }, deps === undefined ? undefined : deps);
    React.useEffect(function () { return function () { me.gone = true; me.from.forEach(function (x) { x.detach(me.hear); }); me.from = new Set(); }; }, []);
  }
  function StyleNode() { Node.call(this); this.out = {}; this.moves = {}; }
  StyleNode.prototype = Object.create(Node.prototype);
  StyleNode.prototype.get = function () { return this.out; };
  StyleNode.prototype.take = function (style, first) {
    var me = this;
    // { opacity: withTiming(1) }: the part itself moves to where it was told.
    var walk = function (v, path) {
      if (v && v.__move) {
        var m = me.moves[path];
        if (!m) { m = me.moves[path] = new Shared(v.__goal); m.attach(function () { me.out = walk2(me.raw, ""); me.changed(); }); m.goal = v.__goal; m.fresh = true; }
        if (m.fresh) { m.fresh = false; if (me.last && me.last[path] !== undefined) { m.v = me.last[path]; v.__move(m, noop); } else if (!first) v.__move(m, noop); else if (v.__goal === undefined) v.__move(m, noop); } else if (m.goal !== v.__goal || v.__goal === undefined) { m.goal = v.__goal; m.halt(); v.__move(m, noop); }
        return;
      }
      if (v && typeof v === "object" && !isNode(v)) for (var n in v) walk(v[n], path + "." + n);
      else { me.seen = me.seen || {}; me.seen[path] = v; }
    };
    var walk2 = function (v, path) {
      if (v && v.__move) return me.moves[path] ? me.moves[path].v : undefined;
      if (Array.isArray(v)) return v.map(function (x, i) { return walk2(x, path + "." + i); });
      if (v && typeof v === "object" && !isNode(v)) { var o = {}; for (var n in v) o[n] = walk2(v[n], path + "." + n); return o; }
      return v;
    };
    this.last = this.seen;
    this.raw = style || {};
    walk(this.raw, "");
    this.out = walk2(this.raw, "");
    this.changed();
  };
  function animatedStyle(f, deps) {
    var r = React.useRef(null);
    var isNew = !r.current;
    if (isNew) r.current = new StyleNode();
    follow(function (first) { var w = watch(f); r.current.take(w.v, first && isNew); return w.from; }, deps, isNew);
    return r.current;
  }
  // entering={FadeIn.duration(300)}: the closest of the ways a part comes in here.
  function enter(name) {
    var b = { __enter: name };
    ["duration", "delay", "springify", "damping", "mass", "stiffness", "easing", "withCallback", "randomDelay", "withInitialValues", "build", "overshootClamping", "restDisplacementThreshold", "restSpeedThreshold", "rotate", "reduceMotion", "dampingRatio", "getDuration"].forEach(function (n) { b[n] = function () { return b; }; });
    return b;
  }
  var WAYS = { FadeIn: "fade", FadeInUp: "up", FadeInDown: "down", FadeInLeft: "slideBack", FadeInRight: "slide", SlideInRight: "slide", SlideInLeft: "slideBack", SlideInUp: "up", SlideInDown: "down", ZoomIn: "zoom", ZoomInEasyDown: "zoom", ZoomInEasyUp: "zoom", ZoomInRotate: "zoom", BounceIn: "zoom", BounceInDown: "down", BounceInUp: "up", FlipInXUp: "up", FlipInYLeft: "fade", FlipInYRight: "fade", FlipInEasyX: "fade", FlipInEasyY: "fade", StretchInX: "fade", StretchInY: "fade", LightSpeedInRight: "slide", LightSpeedInLeft: "slideBack", RollInLeft: "slideBack", RollInRight: "slide", PinwheelIn: "zoom" };
  Object.keys(WAYS).forEach(function (n) { R[n] = enter(WAYS[n]); R[n.replace("In", "Out")] = enter("out"); });
  ["Layout", "LinearTransition", "FadingTransition", "SequencedTransition", "JumpingTransition", "CurvedTransition", "EntryExitTransition"].forEach(function (n) { R[n] = enter("layout"); });
  R.Keyframe = function () { return enter("fade"); };
  R.BaseAnimationBuilder = R.ComplexAnimationBuilder = function () { return enter("fade"); };
  var ways = function (p) {
    if (!p.entering && !p.exiting && !p.layout) return p;
    var o = Object.assign({}, p);
    if (p.entering && typeof p.entering !== "string") o.entering = p.entering.__enter || "fade";
    if (p.layout) o.layout = true;
    delete o.exiting;
    return o;
  };
  Animated.View = createAnimatedComponent("AnimatedView", ways);
  Animated.Text = createAnimatedComponent("Text", ways);
  Animated.Image = createAnimatedComponent(Image, ways);
  Animated.ScrollView = createAnimatedComponent("ScrollView");
  Animated.FlatList = createAnimatedComponent(List);
  Animated.SectionList = Animated.FlatList;
  var RAnimated = { View: Animated.View, Text: Animated.Text, Image: Animated.Image, ScrollView: Animated.ScrollView, FlatList: Animated.FlatList, createAnimatedComponent: function (C) { return createAnimatedComponent(C, ways); }, addWhitelistedUIProps: noop, addWhitelistedNativeProps: noop };
  R.createAnimatedComponent = RAnimated.createAnimatedComponent;
  R.useAnimatedGestureHandler = function (o) { var ctx = React.useRef({}); return function (e) { var ne = e.nativeEvent || e; if (o.onActive) o.onActive(ne, ctx.current); }; };
  R.__esModule = true;
  R.default = RAnimated;

  // ---------- the rest of react-native ----------
  function alertBox(title, message, buttons, more) {
    var list = Array.isArray(buttons) && buttons.length ? buttons : [];
    if (!list.length && !(more && more.prompt)) { api.alert([title, message].filter(Boolean).join("\n")); return; }
    k.ask("dialog", Object.assign({ title: title == null ? "" : String(title), message: message == null ? "" : String(message), buttons: list.map(function (b) { return { text: String(b.text || ""), style: b.style || null }; }) }, more || {}))
      .then(function (r) { var b = r && list[r.index]; if (b && isFn(b.onPress)) b.onPress(r.text); else if (!list.length && more && isFn(more.done)) more.done(r && r.text); }, noop);
  }
  var device = new Emitter();
  var own = start.__natives || { any: false, get: noop, view: noop };
  if (own.any) own.start(function (n, body) { device.emit(n, body); }, { reload: function () { api.reload && api.reload(); }, exit: function () { api.close(); }, log: function (t) { console.log(t); } });
  Object.assign(rn, {
    Animated: Animated, Easing: Easing, PanResponder: PanResponder, Pressable: Pressable,
    Image: Image, ImageBackground: ImageBackground, FlatList: List, SectionList: List, VirtualizedList: List, VirtualizedSectionList: List,
    TouchableHighlight: TouchableHighlight, TouchableWithoutFeedback: TouchableWithoutFeedback, TouchableNativeFeedback: TouchableWithoutFeedback,
    RefreshControl: RefreshControl, StatusBar: StatusBar, InputAccessoryView: "View", DrawerLayoutAndroid: "View", unstable_batchedUpdates: function (f, a) { return f(a); },
    useAnimatedValue: function (v) { var r = React.useRef(null); if (!r.current) r.current = new Value(v); return r.current; },
    Alert: { alert: function (a, b, c) { alertBox(a, b, c); }, prompt: function (a, b, cb, type, text) { alertBox(a, b, Array.isArray(cb) ? cb : [{ text: "ביטול", style: "cancel" }, { text: "אישור", onPress: cb }], { prompt: true, value: text == null ? "" : String(text), secure: type === "secure-text" }); } },
    ActionSheetIOS: { showActionSheetWithOptions: function (o, cb) { k.ask("dialog", { sheet: true, title: o.title || "", message: o.message || "", buttons: (o.options || []).map(function (x, i) { return { text: String(x), style: i === o.cancelButtonIndex ? "cancel" : i === o.destructiveButtonIndex || (Array.isArray(o.destructiveButtonIndex) && o.destructiveButtonIndex.indexOf(i) >= 0) ? "destructive" : null }; }) }).then(function (r) { if (cb) cb(r.index); }, noop); }, dismissActionSheet: noop, showShareActionSheetWithOptions: function (o) { api.share(o.message || o.url || ""); } },
    ToastAndroid: { SHORT: 0, LONG: 1, TOP: 48, BOTTOM: 80, CENTER: 17, show: function (m) { api.alert(m); }, showWithGravity: function (m) { api.alert(m); }, showWithGravityAndOffset: function (m) { api.alert(m); } },
    Appearance: { getColorScheme: function () { return state.scheme; }, setColorScheme: function (s) { state.scheme = s && s !== "unspecified" ? s : start.scheme || "light"; phone.emit("scheme", { colorScheme: state.scheme }); }, addChangeListener: function (f) { return phone.addListener("scheme", function () { f({ colorScheme: state.scheme }); }); } },
    useColorScheme: function () { return useEnv("scheme"); },
    Dimensions: { get: function (w) { return state.window; }, addEventListener: function (n, f) { return phone.addListener("window", function () { f({ window: state.window, screen: state.window }); }); }, set: noop },
    useWindowDimensions: function () { return useEnv("window"); },
    AppState: { get currentState() { return state.appState; }, isAvailable: true, addEventListener: function (n, f) { return phone.addListener(n === "change" ? "appState" : n, function () { f(state.appState); }); } },
    Keyboard: { dismiss: function () { k.ask("view", { op: "dismissKeyboard" }).catch(noop); }, isVisible: function () { return !!state.keyboard; }, metrics: function () { return state.keyboard || undefined; }, scheduleLayoutAnimation: noop, removeAllListeners: noop,
      addListener: function (n, f) { var show = /Show$/.test(n); return phone.addListener("keyboard", function () { if (!!state.keyboard === show || n === "keyboardWillChangeFrame" || n === "keyboardDidChangeFrame") f({ duration: 250, easing: "keyboard", endCoordinates: state.keyboard || { height: 0, width: 0, screenX: 0, screenY: state.window.height } }); }); } },
    Linking: { openURL: function (u) { api.openUrl(String(u)); return Promise.resolve(true); }, canOpenURL: function (u) { return Promise.resolve(/^(https?|tel|sms|mailto|maps|geo|facetime|whatsapp|waze):/i.test(String(u))); }, getInitialURL: function () { return Promise.resolve(null); }, addEventListener: function () { return { remove: noop }; }, openSettings: function () { return k.ask("phone", { mod: "linking", fn: "openSettings", args: [] }); }, sendIntent: function () { return Promise.reject(new Error("Android")); } },
    BackHandler: { addEventListener: function (n, f) { backs.push(f); return { remove: function () { backs = backs.filter(function (x) { return x !== f; }); } }; }, exitApp: function () { api.close(); }, removeEventListener: function (n, f) { backs = backs.filter(function (x) { return x !== f; }); } },
    PixelRatio: { get: function () { return state.window.scale || 3; }, getFontScale: function () { return state.window.fontScale || 1; }, getPixelSizeForLayoutSize: function (n) { return Math.round(n * (state.window.scale || 3)); }, roundToNearestPixel: function (n) { var s = state.window.scale || 3; return Math.round(n * s) / s; } },
    InteractionManager: { runAfterInteractions: function (f) { var id = null; var p = new Promise(function (r) { id = setTimeout(function () { r(f ? (isFn(f) ? f() : f.gen ? f.gen() : undefined) : undefined); }, 0); }); return { then: p.then.bind(p), done: noop, cancel: function () { clearTimeout(id); } }; }, createInteractionHandle: function () { return 1; }, clearInteractionHandle: noop, setDeadline: noop },
    LayoutAnimation: { configureNext: noop, create: function () { return {}; }, easeInEaseOut: noop, linear: noop, spring: noop, Presets: { easeInEaseOut: {}, linear: {}, spring: {} }, Types: {}, Properties: {} },
    AccessibilityInfo: ["isReduceMotionEnabled", "isScreenReaderEnabled", "isBoldTextEnabled", "isGrayscaleEnabled", "isInvertColorsEnabled", "isReduceTransparencyEnabled", "prefersCrossFadeTransitions"].reduce(function (o, n) { o[n] = function () { return Promise.resolve(false); }; return o; }, { addEventListener: function () { return { remove: noop }; }, announceForAccessibility: noop, setAccessibilityFocus: noop, sendAccessibilityEvent: noop, getRecommendedTimeoutMillis: function (n) { return Promise.resolve(n); } }),
    // A package's own Objective-C, when it runs here (objcModules.js).
    NativeModules: new Proxy({}, { get: function (t, n) { return own.get(n); }, has: function (t, n) { return !!own.get(n); } }),
    TurboModuleRegistry: { get: function (n) { return own.get(n) || null; }, getEnforcing: function (n) { if (own.get(n)) return own.get(n); throw new Error("ב-" + n + " יש קוד של iPhone או Android, ואין אותו בבית"); } },
    NativeEventEmitter: own.any ? own.Emitter(Emitter, device) : Emitter, DeviceEventEmitter: device, NativeAppEventEmitter: device,
    UIManager: { getViewManagerConfig: function () { return null; }, hasViewManagerConfig: function () { return false; }, setLayoutAnimationEnabledExperimental: noop, dispatchViewManagerCommand: noop, measure: function (n, f) { if (n && n.measure) n.measure(f); }, measureInWindow: function (n, f) { if (n && n.measureInWindow) n.measureInWindow(f); } },
    requireNativeComponent: function (n) { return own.view(n, React) || MissingPart(n); }, findNodeHandle: function (r) { return r || null; }, processColor: function (c) { return c; },
    PlatformColor: function (n) { return { systemBlue: "#007AFF", systemRed: "#FF3B30", systemGreen: "#34C759", systemOrange: "#FF9500", systemYellow: "#FFCC00", systemGray: "#8E8E93", label: state.scheme === "dark" ? "#FFFFFF" : "#000000", secondaryLabel: "#8E8E93", systemBackground: state.scheme === "dark" ? "#000000" : "#FFFFFF", separator: "#C6C6C8" }[n] || "#8E8E93"; },
    DynamicColorIOS: function (o) { return state.scheme === "dark" ? o.dark : o.light; },
    LogBox: { ignoreLogs: noop, ignoreAllLogs: noop, install: noop, uninstall: noop }, YellowBox: { ignoreWarnings: noop }, Systrace: { beginEvent: noop, endEvent: noop }, DevSettings: { addMenuItem: noop, reload: noop }, Settings: { get: noop, set: noop, watchKeys: noop, clearWatch: noop },
    AppRegistry: { registerComponent: function (n, f) { k.registered = f; return n; }, registerRunnable: noop, runApplication: noop, setWrapperComponentProvider: noop },
    PermissionsAndroid: { PERMISSIONS: new Proxy({}, { get: function (t, n) { return String(n); } }), RESULTS: { GRANTED: "granted", DENIED: "denied", NEVER_ASK_AGAIN: "never_ask_again" }, check: function () { return Promise.resolve(true); }, request: function () { return Promise.resolve("granted"); }, requestMultiple: function (l) { return Promise.resolve(l.reduce(function (o, n) { o[n] = "granted"; return o; }, {})); } },
    PushNotificationIOS: {}, codegenNativeComponent: function (n) { return own.view(n, React) || MissingPart(n); }, codegenNativeCommands: function () { return {}; }, ReactNativeVersion: { version: { major: 0, minor: 88, patch: 2 }, getVersionString: function () { return "0.88.2"; } },
    ViewPropTypes: {}, TextPropTypes: {}, ColorPropType: {}, EdgeInsetsPropType: {}, PointPropType: {}, ImagePropTypes: {},
  });
  rn.Platform.Version = start.osVersion || (start.os === "android" ? 35 : "26.0");
  rn.Platform.isPad = rn.Platform.isTV = rn.Platform.isTesting = rn.Platform.isVision = false;
  rn.Platform.constants = { reactNativeVersion: { major: 0, minor: 88, patch: 0 } };
  var os = rn.Platform.OS;
  rn.Platform.select = function (o) { return o[os] !== undefined ? o[os] : o.native !== undefined ? o.native : o.default; };
  rn.StyleSheet.flatten = function (s) { return s ? flatten(s) : undefined; };
  rn.StyleSheet.setStyleAttributePreprocessor = noop;

  var touchables = { TouchableOpacity: "TouchableOpacity", TouchableHighlight: TouchableHighlight, TouchableWithoutFeedback: TouchableWithoutFeedback, TouchableNativeFeedback: TouchableWithoutFeedback, Pressable: Pressable, ScrollView: "ScrollView", FlatList: List, TextInput: "TextInput", Switch: "Switch", Text: "Text", RefreshControl: RefreshControl, RawButton: Pressable, BaseButton: Pressable, RectButton: Pressable, BorderlessButton: "TouchableOpacity" };
  var gestures = Object.assign({ __esModule: true, Gesture: Gesture, GestureDetector: GestureDetector, State: State, Swipeable: Swipeable,
    GestureHandlerRootView: function (p) { return h("View", Object.assign({}, p, { style: p.style || { flex: 1 } })); },
    gestureHandlerRootHOC: function (C) { return C; }, createNativeWrapper: function (C) { return C; }, enableExperimentalWebImplementation: noop, enableLegacyWebImplementation: noop,
    Directions: { RIGHT: 1, LEFT: 2, UP: 4, DOWN: 8 }, PointerType: { TOUCH: 0, STYLUS: 1, MOUSE: 2 }, HoverEffect: { NONE: 0, LIFT: 1, HIGHLIGHT: 2 }, MouseButton: { LEFT: 1, RIGHT: 2 },
    PanGestureHandler: handler("pan"), TapGestureHandler: handler("tap"), LongPressGestureHandler: handler("long"), PinchGestureHandler: handler("pinch"), RotationGestureHandler: handler("rotation"), FlingGestureHandler: handler("fling"), NativeViewGestureHandler: function (p) { return p.children; },
  }, touchables);
  ["Pan", "Tap", "LongPress", "Pinch", "Rotation", "Fling", "Native"].forEach(function (n) {
    // Version 3 writes them as hooks: usePanGesture({ onUpdate, ... }).
    gestures["use" + n + "Gesture"] = function (o) { var g = Gesture[n](); for (var x in o || {}) g[x === "onActivate" ? "onStart" : x === "onDeactivate" ? "onEnd" : x](o[x]); return g; };
  });
  gestures.useSimultaneousGestures = Gesture.Simultaneous; gestures.useCompetingGestures = Gesture.Race; gestures.useExclusiveGestures = Gesture.Exclusive;

  return {
    reanimated: R, gestures: gestures, Swipeable: Swipeable, Emitter: Emitter, phone: phone, state: state, useEnv: useEnv, List: List, Image: Image,
    responderProps: responderProps, createAnimatedComponent: createAnimatedComponent,
    back: function () { for (var i = backs.length - 1; i >= 0; i--) if (backs[i]() === true) return true; return false; },
    /** News from the phone: { appState, scheme, window, keyboard }. */
    env: function (m) { ["appState", "scheme", "window", "keyboard"].forEach(function (n) { if (m[n] !== undefined && JSON.stringify(m[n]) !== JSON.stringify(state[n])) { state[n] = m[n]; phone.emit(n, m[n]); } }); },
    registered: function () { return k.registered ? k.registered() : null; },
    stop: function () { steps.clear(); clearTimeout(timer); timer = null; },
  };
};
})();
`;
