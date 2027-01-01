/**
 * The Objective-C a package brings, as React Native's NativeModules: compiled
 * (objcCompiler.js) and started (objcRuntime.js) before the app's first screen,
 * since a package reads its constants while it loads. Kept as text (see adapters.js).
 *
 * self.__objcModules({ packages, names, objc, version, report }) → promise of
 *   { any, get(name), view(name, React), Emitter(Base, device), start(emit, app) }
 */
export const OBJC_MODULES = String.raw`
(function () {
  self.__objcModules = async function (o) {
    var emit = function () {}, app = {}, args = [], expo = {}, mods = {}, views = {}, early = [], errors = {};
    var told = {}, say = function (n, t) { if (!told[n + t]) { told[n + t] = 1; o.report(n + ": " + t); } };
    var consts = self.__iosConstants(self.__iosNumbers);
    for (var i = 0; i < o.names.length; i++) await (async function (name) {
      try {
        var all = o.packages[name].objc, mine = {}, swift = {}, outside = [];
        Object.keys(all).forEach(function (f) { if (/\.swift$/.test(f)) swift[f] = all[f]; else if (/\bRCT_EXTERN_(REMAP_)?MODULE\b/.test(all[f]) && /\.mm?$/.test(f)) outside = outside.concat(externs(all[f])); else mine[f] = all[f]; });
        var c = self.__objcCompile(mine);
        var R = self.__objcRuntime({ objc: o.objc, consts: consts, version: parseFloat(o.version) || 17,
          emit: function (m, n, body) { emit ? emit(n, body) : early.push([n, body]); },
          warn: function (t) { say(name, t); }, log: function (t) { if (app.log) app.log(t); }, exit: function () { if (app.exit) app.exit(); }, reload: function () { if (app.reload) app.reload(); } });
        await R.load(c);
        if (Object.keys(swift).length) {
          var S = self.__swiftRuntime(R), sc = self.__swiftCompile(swift, { api: self.__iosApi(await apiText()), consts: consts, enumText: self.__iosNumbers });
          await S.load(sc);
          outside.forEach(function (x) { var d = R.known["$" + x.objc]; if (d) { d.module = x.js; d.exports = x.methods; d.view = x.view || d.view; } });
          var ex = await S.expo(); Object.keys(ex).forEach(function (n) { expo[n] = ex[n]; });
        }
        var made = await R.modules();
        Object.keys(made).forEach(function (n) {
          var m = made[n], d = null;
          Object.keys(R.known).forEach(function (k) { if (R.known[k].module === n) d = R.known[k]; });
          if (m.view) views[n] = { R: R, cls: d, m: m };
          m.sigs = d && d.sigs; m.byName = function (s) { return function () { return R.call(d.n, { js: s, sel: s, args: [] }, []); }; };
          mods[n] = face(name, n, m, d, R);
        });
        for (var n in made) await firsts(made[n], mods[n], name);
      } catch (e) { errors[name] = String((e && e.message) || e); say(name, errors[name]); }
    })(o.names[i]);

    // The table of Apple's classes, kept small until a package needs it.
    async function apiText() {
      var t = self.__iosApiText; if (typeof t === "string") return t;
      var s = atob(self.__iosApiZip), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      return self.__iosApiText = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    }
    // "@interface RCT_EXTERN_MODULE(Name, NSObject)": React Native's list of what a Swift class gives.
    function externs(src) {
      var out = [], text = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      text.split(/@interface\s+/).slice(1).forEach(function (part) {
        var m = /^RCT_EXTERN_(REMAP_)?MODULE\s*\(([^)]*)\)/.exec(part); if (!m) return;
        var a = m[2].split(",").map(function (x) { return x.trim(); }), x = { js: m[1] && a[0] || a[m[1] ? 1 : 0].replace(/^RCT/, ""), objc: a[m[1] ? 1 : 0], methods: [], view: null };
        var re = /_?RCT_(EXTERN_METHOD|EXTERN_REMAP_METHOD|EXTERN__BLOCKING_SYNCHRONOUS_METHOD|EXPORT_VIEW_PROPERTY|REMAP_VIEW_PROPERTY)\s*\(/g, k;
        while ((k = re.exec(part))) {
          var i = re.lastIndex, d = 1; for (; i < part.length && d; i++) { if (part[i] === "(") d++; if (part[i] === ")") d--; }
          var body = part.slice(re.lastIndex, i - 1).trim(); re.lastIndex = i;
          if (/VIEW/.test(k[1])) { var vp = body.split(",").map(function (y) { return y.trim(); }); x.view = x.view || {}; x.view[vp[0]] = { type: vp[vp.length - 1], key: vp.length > 2 ? vp[1] : vp[0] }; continue; }
          var js = null; if (/REMAP/.test(k[1])) { js = body.slice(0, body.indexOf(",")).trim(); body = body.slice(body.indexOf(",") + 1).trim(); }
          var now = /,\s*(true|false|YES|NO)\s*$/.exec(body); if (now) body = body.slice(0, now.index);
          var sel = body.replace(/:\s*\(((?:[^()]|\([^()]*\))*)\)\s*(?:__unused\s+|\w+_UNUSED\s+)*\w+/g, function (_, t) { args.push(argType(t)); return ":"; }), args0 = args; args = [];
          sel = sel.replace(/\s+/g, ""); x.methods.push({ js: js || sel.split(":")[0], sel: sel, args: args0, sync: /SYNC/.test(k[1]) || !!now && /true|YES/.test(now[1]) });
        }
        out.push(x);
      });
      return out;
    }
    function argType(t) {
      t = t.replace(/\b(nonnull|nullable|__nullable|__nonnull|_Nullable|_Nonnull|const|__unused|id)\b(?=\s*\w)/g, "").replace(/<[^>]*>/g, "").replace(/[*\s]+/g, " ").trim();
      return { k: /^(BOOL|bool)$/.test(t) ? "bool" : /^(double|float|CGFloat|NSTimeInterval)$/.test(t) ? "float" : /^(NSInteger|NSUInteger|int|long|int64_t|uint32_t|uint64_t|unsigned int)$/.test(t) ? "int" : "obj", n: t };
    }

    // A synchronous method can't wait for the phone: with no values its answer is read once, before the app starts.
    async function firsts(m, face, pkg) {
      // Methods named only in the package's TypeScript, as giving a value and not a promise.
      var files = o.packages[pkg].files || {}, src = Object.keys(files).filter(function (f) { return /Native[^/]*\.[jt]sx?$/.test(f); }).map(function (f) { return files[f]; }).join("\n");
      for (var s in m.sigs || {}) if (s.indexOf(":") < 0 && m.sigs[s].r !== "void" && !m.methods[s] && new RegExp("\\b" + s + "\\s*:?\\s*\\(\\s*\\)\\s*(:|=>)\\s*(?!Promise|void)").test(src)) { try { var v = await m.byName(s)(); face[s] = (function (v) { return function () { return v; }; })(v); } catch (e) { say(pkg, String((e && e.message) || e)); } }
      for (var i = 0; i < m.sync.length; i++) { var js = m.sync[i]; if (m.count[js]) continue; try { face.__now[js] = { v: await m.methods[js]() }; } catch (e) { face.__now[js] = { e: e }; } }
    }
    function face(pkg, name, m, d, R) {
      var now = {}, base = Object.assign({}, m.constants);
      Object.defineProperty(base, "__now", { value: now });
      m.sync.forEach(function (js) {
        base[js] = function () {
          if (now[js]) { if (now[js].e) throw now[js].e; var v = now[js].v; m.methods[js]().then(function (x) { now[js] = { v: x }; }, function () {}); return v; }
          throw new Error(pkg + ": " + js + " answers at once on a phone, and here an answer takes a moment. Look for a version of it that gives a promise");
        };
      });
      Object.keys(m.methods).forEach(function (js) { if (!base[js]) base[js] = function () { var p = m.methods[js].apply(null, arguments); p.catch(function (e) { say(pkg, js + ": " + String((e && e.message) || e)); }); return p; }; });
      base.getConstants = function () { return m.constants; };
      if (!base.addListener) base.addListener = function () {};
      if (!base.removeListeners) base.removeListeners = function () {};
      Object.defineProperty(base, "__listen", { value: m.listen });
      // Newer packages name their methods only in a JavaScript spec: the class's method of that name.
      return new Proxy(base, { get: function (t, k) {
        if (k in t || typeof k !== "string" || k === "then" || k === "$$typeof" || k === "toJSON") return t[k];
        for (var c = d; c; c = R.known["$" + c.sup]) for (var s in c.inst) if (s.split(":")[0] === k && !/^(init|set[A-Z]\w*:$)/.test(s) && c.sigs && c.sigs[s]) {
          var ex = { js: k, sel: s, args: c.sigs[s].a };
          return t[k] = function () { return R.call(d.n, ex, [].slice.call(arguments)); };
        }
        return undefined;
      } });
    }
    return {
      any: Object.keys(mods).length + Object.keys(expo).length > 0, errors: errors,
      expo: function (n) { return expo[n] && expo[n].face; }, __names: function () { return Object.keys(expo); },
      get: function (n) { return typeof n === "string" ? mods[n] || mods["RCT" + n] : undefined; },
      start: function (f, a) { emit = f; app = a || {}; early.splice(0).forEach(function (x) { f(x[0], x[1]); }); },
      // new NativeEventEmitter(module): one set of listeners for all, and the module starts with the first.
      Emitter: function (Base, device) {
        var counts = new Map();
        function NativeEmitter(mod) { this.mod = mod && mod.__listen ? mod : null; this.on = device.on; }
        NativeEmitter.prototype = Object.create(Base.prototype);
        NativeEmitter.prototype.addListener = function (n, f, ctx) {
          var mod = this.mod, sub = device.addListener(n, f, ctx), on = true;
          if (mod) { var c = (counts.get(mod) || 0) + 1; counts.set(mod, c); if (c === 1) mod.__listen(true).catch(function (e) { say("listen", String((e && e.message) || e)); }); }
          return { remove: function () { if (!on) return; on = false; sub.remove(); if (mod) { var c = counts.get(mod) - 1; counts.set(mod, c); if (!c) mod.__listen(false).catch(function () {}); } } };
        };
        NativeEmitter.prototype.removeAllListeners = function (n) { device.removeAllListeners(n); };
        NativeEmitter.prototype.emit = function () { device.emit.apply(device, arguments); };
        return NativeEmitter;
      },
      // A view the package's manager makes, drawn by the phone itself.
      view: function (name, React) {
        var v = views[name] || views[name + "Manager"] || views[name.replace(/^RCT/, "")] || views["RCT" + name];
        if (!v) return null;
        var h = React.createElement, R = v.R;
        function Part(p) {
          var st = React.useState(null), view = st[0], last = React.useRef({}), latest = React.useRef(p);
          latest.current = p;
          React.useEffect(function () {
            var on = true, x = null;
            R.instance(v.cls.n).then(function (m) { return R.msg(m, "view", []); }).then(async function (made) {
              x = made && made.d ? made.nat : made;
              if (!on || !x) return;
              await props(made, {}, latest.current); last.current = Object.assign({}, latest.current);
              if (on) st[1]({ made: made, ref: x });
            }).catch(function (e) { say(name, String((e && e.message) || e)); });
            return function () { on = false; if (x && x.release) x.release(); };
          }, []);
          React.useEffect(function () { if (view) { var was = last.current; last.current = Object.assign({}, p); props(view.made, was, p).catch(function (e) { say(name, String((e && e.message) || e)); }); } });
          return h("NativeObjectView", { refId: view ? view.ref.__ref : null, style: p.style });
        }
        async function props(made, was, now) {
          var all = {}; for (var c = v.cls; c; c = R.known["$" + c.sup]) for (var k in c.view || {}) all[k] = all[k] || c.view[k];
          for (var n in all) {
            if (!(n in now) || now[n] === was[n]) continue;
            var d = all[n], val = now[n];
            if (d.custom) { await R.msg(await R.instance(v.cls.n), "set_" + n + ":forView:withDefaultView:", [R.plain(val), made, made]); continue; }
            if (typeof val === "function") { (function (n) { val = R.blk(function (e) { var f = latestOf(now, n); if (f) f({ nativeEvent: R.toJS(e) }); return null; }, "@"); })(n); }
            else val = await R.convert(d.type, val);
            var path = d.key.split("."), at = made; while (path.length > 1) at = await R.get(at, path.shift());
            await R.set(at, path[0], val);
          }
        }
        function latestOf(now, n) { return now[n]; }
        Part.displayName = name;
        return Part;
      },
    };
  };
})();
`;
