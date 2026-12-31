/**
 * expo-router, small: screens by the files of the project's app/ folder
 * (_layout, index, (groups), [id], [...rest], +not-found), with Stack, Tabs,
 * Slot, Link, Redirect, router and the hooks. The package itself reads the
 * folder while it is compiled on a computer, so it can't run here; this one
 * reads it from app.paths. Kept as text (see adapters.js).
 *
 * self.__routerKit({ React, rn, start, load(path) → module, files: [path under app/], Icon, symbol: SymbolView }) → module
 */
export const ROUTER_KIT = String.raw`
(function () {
  self.__routerKit = function (o) {
    var React = o.React, h = React.createElement, rn = o.rn, rtl = !!o.start.rtl;
    var dark = o.start.scheme === "dark";
    var ink = dark ? "#fff" : "#000", paper = dark ? "#000" : "#fff", line = dark ? "#38383A" : "#D1D1D6", soft = "#8E8E93";

    // ---- the files as a tree: a folder with _layout is a layout ----
    var root = { seg: "", kids: [], layout: null };
    o.files.forEach(function (f) {
      var m = /^(.*?)(?:\.(ios|android|native))?\.(tsx|jsx|js|ts)$/.exec(f);
      if (!m || (m[2] && m[2] !== "native" && m[2] !== o.start.os) || /\+(html|native-intent|api)$/.test(m[1])) return;
      var parts = m[1].split("/"), last = parts.pop(), at = root;
      parts.forEach(function (p) {
        var k = at.kids.filter(function (x) { return x.seg === p && x.dir; })[0];
        if (!k) { k = { seg: p, dir: true, kids: [], layout: null }; at.kids.push(k); }
        at = k;
      });
      if (last === "_layout") at.layout = f;
      else at.kids.push({ seg: last, file: f });
    });
    // Every screen: its pattern, and the layouts from the outside in.
    var routes = [];
    (function walk(node, segs, chain) {
      if (node.dir || node === root) {
        var c = node.layout || node === root ? chain.concat([node]) : chain;
        node.name = segs.slice(0).join("/");
        node.kids.forEach(function (k) { walk(k, segs.concat([k.seg]), c); });
        return;
      }
      var real = segs.filter(function (s) { return !/^\(.*\)$/.test(s); });
      if (real[real.length - 1] === "index") real.pop();
      // The name a layout gives it: "home", "index", "user/[id]", from the layout's own folder.
      var owner = chain[chain.length - 1];
      var from = owner === root ? 0 : depthOf(owner);
      node.name = segs.slice(from).join("/");
      routes.push({ node: node, chain: chain.concat([node]), real: real, segs: segs });
    })(root, [], []);
    function depthOf(dir) { return dir.name ? dir.name.split("/").length : 0; }
    function childName(parent, child) {
      if (!child.dir) return child.name;
      return child.name.split("/").slice(depthOf(parent)).join("/");
    }
    var rank = function (r) { return r.real.reduce(function (n, s) { return n + (/^\+not-found/.test(s) ? 1000 : /^\[\.\.\./.test(s) ? 100 : /^\[/.test(s) ? 10 : 0); }, 0); };
    routes.sort(function (a, b) { return rank(a) - rank(b); });

    function parse(href, now) {
      var params = {};
      if (href && typeof href === "object") { params = Object.assign({}, href.params || {}); href = href.pathname; }
      href = String(href || "/");
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return { out: href };
      var q = href.split("?");
      (q[1] ? q[1].split("#")[0].split("&") : []).forEach(function (kv) { var i = kv.indexOf("="); params[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " ")); });
      var path = q[0].split("#")[0];
      // "/user/[id]" with params: the values go in the path.
      path = path.replace(/\[(\.\.\.)?([^\]]+)\]/g, function (all, rest, name) { if (params[name] === undefined) return all; var v = [].concat(params[name]).map(encodeURIComponent).join("/"); delete params[name]; return v; });
      var list = path.split("/").filter(function (x) { return x && x !== "."; });
      if (path.charAt(0) === ".") {
        var from = now ? now.path.split("/").filter(Boolean) : [];
        if (path.slice(0, 2) === "./" || path.slice(0, 3) === "../") from = from.slice(0, Math.max(0, from.length - 1));
        list.forEach(function (x) { if (x === "..") from.pop(); else from.push(x); });
        list = from;
      }
      return { segs: list, params: params };
    }
    function match(list) {
      var asked = list.filter(function (s) { return /^\(.*\)$/.test(s); });
      var plain = list.filter(function (s) { return !/^\(.*\)$/.test(s); });
      for (var i = 0; i < routes.length; i++) {
        var r = routes[i], got = {}, k = 0, ok = true;
        if (asked.some(function (g) { return r.segs.indexOf(g) < 0; })) continue;
        for (var j = 0; j < r.real.length && ok; j++) {
          var s = r.real[j], m;
          if (s === "+not-found") { k = plain.length; }
          else if ((m = /^\[\.\.\.(.+)\]$/.exec(s))) { if (k >= plain.length) ok = false; got[m[1]] = plain.slice(k).map(decodeURIComponent); k = plain.length; }
          else if (k >= plain.length) ok = false;
          else if ((m = /^\[(.+)\]$/.exec(s))) got[m[1]] = decodeURIComponent(plain[k++]);
          else if (s === decodeURIComponent(plain[k])) k++;
          else ok = false;
        }
        if (ok && k === plain.length) return { route: r, params: got, path: "/" + plain.join("/") };
      }
      return null;
    }

    // ---- where the app is: the screens that were opened, the last one is on top ----
    var next = 1, stack = [], heard = [];
    function make(href, now) {
      var p = parse(href, now);
      if (p.out) return p;
      var m = match(p.segs);
      if (!m) return { key: next++, path: "/" + p.segs.join("/"), params: p.params, chain: [root, { missing: true, name: "+not-found" }], segs: ["+not-found"] };
      return { key: next++, path: m.path, params: Object.assign({}, p.params, m.params), chain: m.route.chain, segs: m.route.segs };
    }
    function set(s) { stack = s; heard.slice().forEach(function (f) { f(); }); }
    function top() { return stack[stack.length - 1]; }
    function go(href, how) {
      var e = make(href, top());
      if (e.out) { rn.Linking.openURL(e.out); return; }
      if (how === "replace") return set(stack.slice(0, -1).concat([e]));
      if (how === "navigate") {
        var i = stack.map(function (x) { return x.path; }).lastIndexOf(e.path);
        if (i >= 0) { var was = Object.assign({}, stack[i], { params: e.params }); return set(stack.slice(0, i).concat([was])); }
      }
      set(stack.concat([e]));
    }
    var router = {
      push: function (href) { go(href, "push"); },
      navigate: function (href) { go(href, "navigate"); },
      replace: function (href) { go(href, "replace"); },
      back: function () { if (stack.length > 1) set(stack.slice(0, -1)); },
      canGoBack: function () { return stack.length > 1; },
      dismiss: function (n) { set(stack.slice(0, Math.max(1, stack.length - (n || 1)))); },
      dismissAll: function () { set(stack.slice(0, 1)); },
      dismissTo: function (href) { go(href, "navigate"); },
      canDismiss: function () { return stack.length > 1; },
      setParams: function (p) { var e = Object.assign({}, top(), { params: Object.assign({}, top().params, p) }); set(stack.slice(0, -1).concat([e])); },
      prefetch: function () {}, reload: function () {},
    };
    stack = [make("/")];
    // No index: the first screen there is.
    if (stack[0].segs[0] === "+not-found" && routes.length) {
      var first = routes.filter(function (r) { return !/^[\[+]/.test(r.real[r.real.length - 1] || ""); })[0];
      if (first) stack = [make("/" + first.segs.filter(function (s) { return s !== "index"; }).join("/"))];
    }

    var Level = React.createContext(null);  // { depth, node, entries }
    var Page = React.createContext(null);   // the entry a screen belongs to, and its options
    function useStackNow() {
      var st = React.useState(0);
      React.useEffect(function () { var f = function () { st[1](function (n) { return n + 1; }); }; heard.push(f); return function () { heard.splice(heard.indexOf(f), 1); }; }, []);
      return stack;
    }
    function partOf(node) {
      if (node.missing) return NotFound;
      if (!node.part) {
        var f = node.dir || node === root ? node.layout : node.file;
        var m = f ? o.load(f) : { default: Slot };
        node.part = m.default || function () { throw new Error("הקובץ " + f + " צריך export default"); };
        node.settings = m.unstable_settings;
      }
      return node.part;
    }
    function NotFound() {
      return h("View", { style: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: paper } },
        h("Text", { style: { fontSize: 20, fontWeight: "700", color: ink } }, rtl ? "אין מסך כזה" : "Unmatched route"), h("Text", { style: { color: soft } }, top().path),
        h("Pressable", { onPress: function () { set([make("/")]); } }, h("Text", { style: { color: "#007AFF", fontSize: 17 } }, rtl ? "למסך הראשון" : "Go home")));
    }
    // One child of a layout: a screen, or the next layout with the entries that are in it.
    function Child(p) {
      var node = p.node, entry = p.entries[p.entries.length - 1];
      var Part = partOf(node);
      var inner = node.dir ? { depth: p.depth + 1, node: node, entries: p.entries } : null;
      var body = h(Part, null);
      if (inner) body = h(Level.Provider, { value: inner }, body);
      return h(Page.Provider, { value: { entry: entry, setOptions: p.setOptions, focused: p.focused } }, body);
    }
    // Entries next to each other in the same inner layout are one screen of this one.
    function groups(level) {
      var out = [];
      level.entries.forEach(function (e) {
        var node = e.chain[level.depth + 1];
        var g = out[out.length - 1];
        if (g && g.node === node && node.dir) g.entries.push(e);
        else out.push({ key: e.key, node: node, entries: [e] });
      });
      return out;
    }
    function screensIn(children, S) {
      var out = {}, order = [];
      React.Children.forEach(children, function (c) {
        if (!c || !c.props) return;
        if (c.type === React.Fragment || !c.props.name) { var x = screensIn(c.props.children, S); Object.assign(out, x.map); order = order.concat(x.order); return; }
        out[c.props.name] = c.props; order.push(c.props.name);
      });
      return { map: out, order: order };
    }
    function optionsOf(all, screen, own, entry) {
      var arg = { route: { name: entry.segs.join("/"), params: entry.params, key: String(entry.key) }, navigation: navigation() };
      var get = function (x) { return typeof x === "function" ? x(arg) : x || {}; };
      return Object.assign({}, get(all), get(screen && screen.options), own || {});
    }
    function useOwn() {
      var st = React.useState({});
      return [st[0], function (key) { return function (opts) { st[1](function (s) { return sameOptions(s[key], opts) ? s : Object.assign({}, s, (function () { var a = {}; a[key] = Object.assign({}, s[key], opts); return a; })()); }); }; }];
    }
    function sameOptions(a, b) { return !!a && Object.keys(b).every(function (k) { return a[k] === b[k] || (typeof a[k] === "function" && typeof b[k] === "function") || (typeof b[k] === "object" && JSON.stringify(a[k]) === JSON.stringify(b[k])); }); }
    var draw = function (x, arg) { return typeof x === "function" ? x(arg) : x === undefined ? null : x; };

    function Stack(p) {
      var T = React.useContext(Theme).colors, ink = T.text, line = T.border, card = T.card, paper = T.background;
      var level = React.useContext(Level) || { depth: 0, node: root, entries: useStackNow() };
      var mine = useOwn();
      var kids = screensIn(p.children);
      var list = groups(level), end = list.length - 1;
      return h("StackHost", { style: { flex: 1 } }, list.map(function (g, i) {
        var name = childName(level.node, g.node), entry = g.entries[g.entries.length - 1];
        var opt = optionsOf(p.screenOptions, kids.map[name], mine[0][g.key], entry);
        var title = opt.headerTitle !== undefined && typeof opt.headerTitle !== "function" ? opt.headerTitle : opt.title !== undefined ? opt.title : name;
        var tint = opt.headerTintColor || T.primary;
        var back = level.entries.indexOf(g.entries[0]) > 0 || stack.indexOf(g.entries[0]) > 0;
        var head = opt.headerShown === false || (opt.header === null) ? null : opt.header ? draw(opt.header, { options: opt, route: { name: name, params: entry.params }, navigation: navigation(), back: back ? { title: "" } : undefined })
          : h("View", { style: Object.assign({ flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: 12, gap: 8, backgroundColor: opt.headerTransparent ? "transparent" : card, borderBottomWidth: opt.headerShadowVisible === false ? 0 : 0.5, borderBottomColor: line }, rn.StyleSheet.flatten(opt.headerStyle) || {}) },
              h("View", { style: { minWidth: 60, flexDirection: "row", alignItems: "center" } }, opt.headerLeft ? draw(opt.headerLeft, { tintColor: tint, canGoBack: back }) : back && opt.headerBackVisible !== false
                ? h("Pressable", { onPress: router.back, hitSlop: 12, testID: "router-back" }, h(o.Icon, { name: rtl ? "chevron-forward" : "chevron-back", size: 26, color: tint })) : null),
              h("View", { style: { flex: 1, alignItems: "center" } }, typeof opt.headerTitle === "function" ? opt.headerTitle({ children: opt.title || name, tintColor: opt.headerTintColor }) : h("Text", { numberOfLines: 1, style: Object.assign({ fontSize: 17, fontWeight: "600", color: opt.headerTintColor || ink }, rn.StyleSheet.flatten(opt.headerTitleStyle) || {}) }, String(title))),
              h("View", { style: { minWidth: 60, alignItems: "flex-end" } }, opt.headerRight ? draw(opt.headerRight, { tintColor: tint, canGoBack: back }) : null));
        return h("StackScreen", { key: g.key, role: i === end ? "top" : i === end - 1 ? "under" : "hidden", swipe: i > 0 && opt.gestureEnabled !== false, animate: i > 0 && opt.animation !== "none", onBack: router.back, style: Object.assign({ backgroundColor: paper }, rn.StyleSheet.flatten(opt.contentStyle) || {}) },
          head, h("View", { style: { flex: 1 } }, h(Child, { node: g.node, entries: g.entries, depth: level.depth, setOptions: mine[1](g.key), focused: i === end })));
      }));
    }
    Stack.Screen = Screen; Stack.Protected = Guard;
    // <Stack.Screen options> inside a screen changes that screen.
    function Screen(p) {
      var page = React.useContext(Page);
      React.useEffect(function () { if (page && page.setOptions && p.options && !p.name) page.setOptions(typeof p.options === "function" ? p.options({ route: { params: page.entry.params }, navigation: navigation() }) : p.options); });
      return null;
    }
    function Guard(p) { return p.guard === false ? null : p.children; }

    function Tabs(p) {
      var T = React.useContext(Theme).colors, ink = T.text, line = T.border, card = T.card, paper = T.background;
      var level = React.useContext(Level) || { depth: 0, node: root, entries: useStackNow() };
      var mine = useOwn();
      var kids = screensIn(p.children);
      var nodes = level.node.kids.filter(function (k) { return !/^\+/.test(k.seg); });
      var named = function (n) { return nodes.filter(function (k) { return childName(level.node, k) === n || k.seg === n; })[0]; };
      var order = kids.order.map(named).filter(Boolean);
      nodes.forEach(function (n) { if (order.indexOf(n) < 0) order.push(n); });
      var on = level.entries[level.entries.length - 1].chain[level.depth + 1];
      var seen = {};
      level.entries.forEach(function (e) { var n = e.chain[level.depth + 1]; var k = order.indexOf(n); (seen[k] = seen[k] || []).push(e); });
      var press = function (n) {
        var k = order.indexOf(n);
        if (n === on) { // again on the open tab: back to its first screen
          if (seen[k].length > 1) set(stack.filter(function (e) { return seen[k].indexOf(e) <= 0; }));
          return;
        }
        if (seen[k]) return set(stack.filter(function (e) { return seen[k].indexOf(e) < 0; }).concat(seen[k]));
        var r = routes.filter(function (x) { return x.chain[level.depth + 1] === n; }).sort(function (a, b) { return a.real.length - b.real.length || rank(a) - rank(b); })[0];
        if (r) set(stack.concat([{ key: next++, path: "/" + r.real.join("/"), params: {}, chain: r.chain, segs: r.segs }]));
      };
      var optOf = function (n) { var k = order.indexOf(n), name = childName(level.node, n), e = seen[k] ? seen[k][seen[k].length - 1] : { segs: [name], params: {}, key: name }; return optionsOf(p.screenOptions, kids.map[name] || kids.map[n.seg], mine[0][name], e); };
      var cur = optOf(on);
      var bar = rn.StyleSheet.flatten(cur.tabBarStyle) || {};
      var tabs = order.filter(function (n) { var x = optOf(n); return x.href !== null && !/\[/.test(n.seg) && (!p.screenOptions || !x.tabBarButton || true); });
      return h("View", { style: { flex: 1, backgroundColor: paper } },
        h("View", { style: { flex: 1 } }, order.map(function (n, k) {
          if (!seen[k]) return null;
          var show = n === on, opt = optOf(n), name = childName(level.node, n);
          return h("View", { key: name, style: show ? { flex: 1 } : { display: "none" } },
            opt.headerShown === false ? null : h("View", { style: Object.assign({ minHeight: 50, alignItems: "center", justifyContent: "center", borderBottomWidth: 0.5, borderBottomColor: line, backgroundColor: card }, rn.StyleSheet.flatten(opt.headerStyle) || {}) }, h("Text", { style: Object.assign({ fontSize: 17, fontWeight: "600", color: opt.headerTintColor || ink }, rn.StyleSheet.flatten(opt.headerTitleStyle) || {}) }, String(typeof opt.headerTitle === "string" ? opt.headerTitle : opt.title || name)),
              opt.headerRight ? h("View", { style: { position: "absolute", right: 12, top: 10 } }, draw(opt.headerRight, {})) : null),
            h("View", { style: { flex: 1 } }, h(Child, { node: n, entries: seen[k], depth: level.depth, setOptions: mine[1](name), focused: show })));
        })),
        bar.display === "none" ? null : h("View", { style: Object.assign({ flexDirection: rtl ? "row-reverse" : "row", borderTopWidth: 0.5, borderTopColor: line, backgroundColor: card, paddingTop: 6, paddingBottom: 6 }, bar.position === "absolute" ? Object.assign({}, bar, { position: undefined }) : bar) }, tabs.map(function (n) {
          var opt = optOf(n), focused = n === on, name = childName(level.node, n);
          var color = focused ? opt.tabBarActiveTintColor || T.primary : opt.tabBarInactiveTintColor || soft;
          var label = opt.tabBarLabel !== undefined ? opt.tabBarLabel : opt.title !== undefined ? opt.title : n.seg;
          return h("Pressable", { key: name, onPress: function () { press(n); }, testID: "tab-" + n.seg, accessibilityRole: "tab", style: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 2 } },
            opt.tabBarIcon ? opt.tabBarIcon({ color: color, size: 26, focused: focused }) : null,
            opt.tabBarShowLabel === false ? null : typeof label === "function" ? label({ color: color, focused: focused }) : h("Text", { numberOfLines: 1, style: Object.assign({ fontSize: 11, color: color }, rn.StyleSheet.flatten(opt.tabBarLabelStyle) || {}) }, String(label)),
            opt.tabBarBadge !== undefined ? h("View", { style: { position: "absolute", top: 0, right: "28%", minWidth: 16, borderRadius: 8, backgroundColor: "#FF3B30", alignItems: "center", paddingHorizontal: 4 } }, h("Text", { style: { color: "#fff", fontSize: 11 } }, String(opt.tabBarBadge))) : null);
        })));
    }
    Tabs.Screen = Screen; Tabs.Protected = Guard;

    function Slot() {
      var level = React.useContext(Level) || { depth: 0, node: root, entries: useStackNow() };
      var list = groups(level), g = list[list.length - 1];
      return h("View", { style: { flex: 1 } }, h(Child, { key: g.key, node: g.node, entries: g.entries, depth: level.depth, focused: true }));
    }
    // <NativeTabs>: triggers with <Icon> and <Label> in place of options.
    function readTrigger(kids, out, sf) {
      React.Children.forEach(kids, function (c) {
        if (!c || !c.props) return;
        var p = c.props;
        if (c.type === React.Fragment) return readTrigger(p.children, out, sf);
        if (c.type === TLabel) { if (p.hidden) out.tabBarShowLabel = false; out.title = [].concat(p.children).join(""); }
        else if (c.type === TBadge) { if (!p.hidden) out.tabBarBadge = p.children || ""; }
        else if (c.type === TIcon) out.tabBarIcon = function (a) {
          var src = p.src && p.src.selected !== undefined || p.src && p.src.default !== undefined ? (a.focused && p.src.selected) || p.src.default : p.src;
          if (React.isValidElement(src)) return React.cloneElement(src, { color: a.color, size: 24 });
          var name = p.sf && typeof p.sf === "object" ? (a.focused && p.sf.selected) || p.sf.default : p.sf;
          if (name && o.symbol) return h(o.symbol, { name: name, size: 24, tintColor: a.color });
          return src ? h("Image", { source: src, resizeMode: "contain", style: { width: 24, height: 24, tintColor: p.renderingMode === "original" ? undefined : a.color } }) : null;
        };
      });
      return out;
    }
    function TIcon() { return null; } function TLabel() { return null; } function TBadge() { return null; }
    function Trigger() { return null; }
    Trigger.Icon = TIcon; Trigger.Label = TLabel; Trigger.Badge = TBadge;
    function NativeTabs(p) {
      var screens = [];
      React.Children.forEach(p.children, function (c) {
        if (!c || !c.props || !c.props.name) return;
        var opt = readTrigger(c.props.children, Object.assign({ headerShown: false }, c.props.hidden ? { href: null } : {}));
        screens.push(h(Screen, { key: c.props.name, name: c.props.name, options: opt }));
      });
      return h(Tabs, { screenOptions: { headerShown: false, tabBarActiveTintColor: p.tintColor, tabBarStyle: p.backgroundColor ? { backgroundColor: p.backgroundColor } : undefined } }, screens);
    }
    NativeTabs.Trigger = Trigger;
    var native = { __esModule: true, NativeTabs: NativeTabs, Icon: TIcon, Label: TLabel, Badge: TBadge, VectorIcon: function (p) { return h(o.Icon, { name: p.name, size: p.size || 24, color: p.color }); } };

    // expo-router/ui: tabs drawn by the app itself.
    function UiTabs(p) { return h("View", { style: [{ flex: 1 }, p.style] }, p.children); }
    function TabList(p) { return p.asChild ? React.cloneElement(React.Children.only(p.children), {}) : h("View", { style: [{ flexDirection: "row", justifyContent: "space-between" }, p.style] }, p.children); }
    function TabTrigger(p) {
      useStackNow();
      var focused = !!p.href && (top().path === p.href || (p.href !== "/" && top().path.indexOf(p.href + "/") === 0)), press = function () { if (p.href) go(p.href, "navigate"); };
      if (p.asChild) return React.cloneElement(React.Children.only(p.children), { onPress: press, isFocused: focused });
      return h("Pressable", { onPress: press, style: p.style }, p.children);
    }
    var ui = { __esModule: true, Tabs: UiTabs, TabList: TabList, TabTrigger: TabTrigger, TabSlot: function (p) { return h(Slot, null); }, useTabTrigger: function () { return { trigger: {}, triggerProps: {} }; } };

    var FONTS = { regular: { fontFamily: "System", fontWeight: "400" }, medium: { fontFamily: "System", fontWeight: "500" }, bold: { fontFamily: "System", fontWeight: "600" }, heavy: { fontFamily: "System", fontWeight: "700" } };
    var DefaultTheme = { dark: false, colors: { primary: "rgb(0, 122, 255)", background: "rgb(242, 242, 242)", card: "rgb(255, 255, 255)", text: "rgb(28, 28, 30)", border: "rgb(216, 216, 216)", notification: "rgb(255, 59, 48)" }, fonts: FONTS };
    var DarkTheme = { dark: true, colors: { primary: "rgb(10, 132, 255)", background: "rgb(1, 1, 1)", card: "rgb(18, 18, 18)", text: "rgb(229, 229, 231)", border: "rgb(39, 39, 41)", notification: "rgb(255, 69, 58)" }, fonts: FONTS };
    var Theme = React.createContext(dark ? DarkTheme : DefaultTheme);

    function ExpoRoot() {
      var now = useStackNow();
      var Part = root.layout ? partOf(root) : Stack;
      return h(Level.Provider, { value: { depth: 0, node: root, entries: now } }, h(Part, null));
    }

    function navigation() {
      return Object.assign({}, router, {
        goBack: router.back, pop: router.dismiss, popToTop: router.dismissAll, getState: function () { return { index: stack.length - 1, routes: stack.map(function (e) { return { key: String(e.key), name: e.segs.join("/"), params: e.params }; }) }; },
        isFocused: function () { return true; }, addListener: function () { return function () {}; }, dispatch: function () {}, setOptions: function () {}, getParent: function () { return navigation(); }, openDrawer: function () {},
      });
    }
    function usePage() { return React.useContext(Page) || { entry: useStackNow() && top() }; }
    function useNavigation() {
      var page = React.useContext(Page);
      return React.useMemo(function () { return Object.assign(navigation(), { setOptions: function (x) { if (page && page.setOptions) Promise.resolve().then(function () { page.setOptions(x); }); } }); }, [page && page.entry.key]);
    }
    function useFocusEffect(f) {
      var page = React.useContext(Page), now = useStackNow();
      var on = !page || (page.focused !== false && now[now.length - 1].key === page.entry.key);
      React.useEffect(function () { return on ? f() : undefined; }, [on, f]);
    }
    function Link(p) {
      var press = function (e) { if (p.onPress) p.onPress(e); go(p.href, p.replace ? "replace" : p.push ? "push" : "push"); };
      if (p.asChild) { var c = React.Children.only(p.children); return React.cloneElement(c, { onPress: function (e) { if (c.props.onPress) c.props.onPress(e); press(e); } }); }
      var q = Object.assign({}, p);
      ["href", "replace", "push", "asChild", "target", "rel", "prefetch", "relativeToDirectory"].forEach(function (k) { delete q[k]; });
      return h("Text", Object.assign(q, { onPress: press }), p.children);
    }
    Link.Trigger = function (p) { return p.children; }; Link.Preview = Link.Menu = function () { return null; };
    function Redirect(p) { React.useEffect(function () { go(p.href, "replace"); }, []); return null; }

    return {
      __esModule: true, ExpoRoot: ExpoRoot, Stack: Stack, Tabs: Tabs, Slot: Slot, Navigator: Slot, Link: Link, Redirect: Redirect, router: router, Screen: Screen,
      useRouter: function () { useStackNow(); return router; }, usePathname: function () { useStackNow(); return top().path; }, useSegments: function () { useStackNow(); return top().segs.filter(function (s) { return s !== "index"; }); },
      useLocalSearchParams: function () { return usePage().entry.params; }, useGlobalSearchParams: function () { useStackNow(); return top().params; }, useSearchParams: function () { return usePage().entry.params; },
      useNavigation: useNavigation, useFocusEffect: useFocusEffect, useIsFocused: function () { return (React.useContext(Page) || {}).focused !== false; }, useRootNavigationState: function () { return { key: "root" }; }, useNavigationContainerRef: function () { return { current: navigation(), isReady: function () { return true; } }; },
      __native: native, __ui: ui, DefaultTheme: DefaultTheme, DarkTheme: DarkTheme, ThemeContext: Theme, useTheme: function () { return React.useContext(Theme); },
      ThemeProvider: function (p) { return h(Theme.Provider, { value: p.value || DefaultTheme }, p.children); },
      withLayoutContext: function (N) { return Object.assign(function (p) { return h(Slot, null); }, { Screen: Screen }); },
      SplashScreen: { preventAutoHideAsync: function () { return Promise.resolve(true); }, hideAsync: function () { return Promise.resolve(); }, hide: function () {}, setOptions: function () {} }, ErrorBoundary: function (p) { return h("Text", { style: { color: "red", padding: 20 } }, String(p.error && p.error.message)); },
      // For the phone's own "back".
      __back: function () { if (stack.length > 1) { router.back(); return true; } return false; },
    };
  };
})();
`;
