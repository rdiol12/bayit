/**
 * Reads the Swift a package brings (its own source, not compiled code) into a
 * tree for swiftCompiler.js. Kept as text (see adapters.js).
 *
 * self.__swiftParse(source, flags) → { items, problems: [{ line, what }] }
 */
export const SWIFT_PARSER = String.raw`
(function () {
  function Stop(what, line) { this.message = what; this.line = line; }
  self.__SwiftStop = Stop;

  // ---- #if, then tokens: { t: id | num | str | op | p, v, l, nl (first on its line), sp (space before), ae (space after) } ----
  function flagged(text, flags) {
    var t = text.replace(/\/\/.*$/, "")
      .replace(/(os|canImport|targetEnvironment|swift|compiler|arch|hasFeature)\s*\(([^)]*)\)/g, function (_, f, a) {
        a = a.trim();
        if (f === "os") return a === "iOS" ? "true" : "false";
        if (f === "canImport") return /^(UIKit|Foundation|ExpoModulesCore|React|SwiftUI|CoreLocation|AVFoundation|Photos|CoreTelephony|AppTrackingTransparency|ActivityKit)$/.test(a) ? "true" : "false";
        if (f === "swift" || f === "compiler") return /<\s/.test(a) ? "false" : "true";
        return "false";
      }).replace(/[A-Za-z_]\w*/g, function (w) { return w === "true" || w === "false" ? w : flags && flags[w] ? "true" : "false"; });
    if (!/^[\s()&|!truefals]*$/.test(t)) return false;
    try { return !!(0, eval)("(" + (t.trim() || "false") + ")"); } catch (e) { return false; }
  }
  function conditions(src, flags) {
    var out = [], stack = [], on = true;
    src.split("\n").forEach(function (l) {
      var m = /^\s*#(if|elseif|else|endif)\b(.*)$/.exec(l), top = stack[stack.length - 1];
      if (!m) { out.push(on ? l : ""); return; }
      out.push("");
      if (m[1] === "if") { var v = on && flagged(m[2], flags); stack.push({ outer: on, done: v }); on = v; }
      else if (!top) return;
      else if (m[1] === "elseif") { on = top.outer && !top.done && flagged(m[2], flags); if (on) top.done = true; }
      else if (m[1] === "else") { on = top.outer && !top.done; top.done = true; }
      else { on = top.outer; stack.pop(); }
    });
    return out.join("\n");
  }
  var OPS = /^[-+*\/%=<>!&|^~?.]+/;
  function lex(s, line) {
    var out = [], i = 0, l = line || 1, n = s.length, nl = true, sp = true, m;
    function add(t, v, len, more) { out.push(Object.assign({ t: t, v: v, l: l, nl: nl, sp: sp }, more)); i += len; nl = false; sp = false; }
    function string(hash) { // from the opening sign: parts of text and code
      var many = s.substr(i, 3) === '"""', end = (many ? '"""' : '"') + hash, esc = "\\" + hash, at = l, parts = [], b = "";
      i += many ? 3 : 1;
      for (;;) {
        if (i >= n) throw new Stop("text that doesn't end", at);
        if (s.substr(i, end.length) === end) { i += end.length; break; }
        if (s[i] === "\n") { if (!many) throw new Stop("text that doesn't end", at); l++; b += "\n"; i++; continue; }
        if (s.substr(i, esc.length) === esc) {
          i += esc.length; var c = s[i++];
          if (c === "(") {
            var d = 1, st = i, q = false;
            for (; i < n && d; i++) { if (s[i] === '"' && s[i - 1] !== "\\") q = !q; if (q) continue; if (s[i] === "(") d++; if (s[i] === ")") d--; }
            parts.push(b); b = ""; parts.push({ code: s.slice(st, i - 1), l: l });
          } else if (c === "n") b += "\n"; else if (c === "t") b += "\t"; else if (c === "r") b += "\r"; else if (c === "0") b += "\0";
          else if (c === "u") { m = /^\{([0-9a-fA-F]+)\}/.exec(s.slice(i, i + 12)); if (m) { b += String.fromCodePoint(parseInt(m[1], 16)); i += m[0].length; } }
          else if (c === "\n" || c === " ") { while (s[i - 1] !== "\n") i++; l++; } else b += c;
          continue;
        }
        b += s[i++];
      }
      parts.push(b);
      if (many) { // the closing line's own space is taken off every line
        var pad = /\n([ \t]*)$/.exec(parts[parts.length - 1]), re = pad && new RegExp("\n" + pad[1], "g");
        parts = parts.map(function (p, k) { if (typeof p !== "string") return p; if (re) p = p.replace(re, "\n"); if (k === 0) p = p.replace(/^\n/, ""); if (k === parts.length - 1) p = p.replace(/\n[ \t]*$/, ""); return p; });
      }
      return parts;
    }
    while (i < n) {
      var c = s[i], d = s[i + 1];
      if (c === "\n") { l++; i++; nl = true; sp = true; continue; }
      if (c === " " || c === "\t" || c === "\r" || c === "\ufeff") { i++; sp = true; continue; }
      if (c === "/" && d === "/") { while (i < n && s[i] !== "\n") i++; continue; }
      if (c === "/" && d === "*") { var k = 1; i += 2; while (i < n && k) { if (s[i] === "/" && s[i + 1] === "*") { k++; i += 2; } else if (s[i] === "*" && s[i + 1] === "/") { k--; i += 2; } else { if (s[i] === "\n") { l++; nl = true; } i++; } } sp = true; continue; }
      if (c === '"' || (c === "#" && /^#+"/.test(s.slice(i, i + 4)))) { var h = /^#*/.exec(s.slice(i, i + 4))[0], at = l; i += h.length; var ps = string(h); var end = l; l = at; add("str", ps, 0); l = end; continue; }
      m = /^(0x[0-9a-fA-F_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?)/.exec(s.slice(i, i + 50));
      if (m) { add("num", m[1].replace(/_/g, ""), m[0].length, { f: !/^0[xbo]/.test(m[1]) && !!(m[2] || m[3]) }); continue; }
      m = /^(` + "`" + String.raw`[^` + "`" + String.raw`\n]+` + "`" + String.raw`|[A-Za-z_\u00c0-\uffff][\w\u00c0-\uffff]*|\$\d+|\$[A-Za-z_]\w*|#[A-Za-z]\w*|@[A-Za-z_]\w*)/.exec(s.slice(i, i + 200));
      if (m) { add("id", m[0].replace(/` + "`" + String.raw`/g, ""), m[0].length, m[0][0] === "` + "`" + String.raw`" ? { q: 1 } : null); continue; }
      if (/[()\[\]{},;:]/.test(c)) { add("p", c, 1); continue; }
      m = OPS.exec(s.slice(i, i + 8));
      if (m) {
        var o = m[0];
        // "?" and "!" after a value, and "." for a member, stand alone.
        if (!sp && /^[?!]/.test(o) && o !== "!=" && o !== "!==" && !/^\?\?/.test(o)) o = o[0];
        else if (/^\.(?!\.)/.test(o)) o = ".";
        else if (/^\.\.\./.test(o)) o = "..."; else if (/^\.\.</.test(o)) o = "..<";
        else if (o.length > 1 && /[!&-.]$/.test(o) && !/^(&\+=|&-=|&&|\|\||==|!=|<=|>=|\+=|-=|->|===|!==|\?\?|&\+|&-|&\*|<<|>>)$/.test(o)) { m = /^(&\+=|&-=|&&|\|\||===|!==|==|!=|<=|>=|[-+*\/%&|^]=|->|\?\?|<<|>>|.)/.exec(o); o = m[0]; }
        add("op", o, o.length, { ae: /[\s,;:)\]}]/.test(s[i + o.length] || " ") }); continue;
      }
      if (c === "\\") { add("op", "\\", 1); continue; }
      throw new Stop("a sign it doesn't know: " + c, l);
    }
    return out;
  }

  // ---- the parser ----
  function P(toks) { this.k = toks; this.i = 0; this.problems = []; this.over = 0; }
  var U = P.prototype, END = { t: "end", v: "", l: 0, nl: true };
  U.at = function (n) { var a = this.k[this.i + (n || 0)]; if (a) return a; if (++this.over > 5000) { var e = new Error("the file ends in the middle"); e.past = 1; throw e; } return END; };
  U.is = function (v, n) { var a = this.at(n); return a.v === v && a.t !== "str" && a.t !== "num"; };
  U.eat = function (v) { if (this.is(v)) { this.i++; return true; } return false; };
  U.bad = function (w) { throw new Stop(w, this.at().l); };
  U.need = function (v) { if (!this.eat(v)) this.bad("expected " + v + " and found " + (this.at().t === "str" ? "text" : this.at().v || "the end")); };
  U.id = function () { var a = this.at(); if (a.t !== "id") this.bad("expected a name and found " + (a.t === "str" ? "text" : a.v || "the end")); this.i++; return a.v; };
  U.skip = function () { var d = 0, st = this.i; for (; this.i < this.k.length; this.i++) { var a = this.k[this.i]; if (a.t !== "p") continue; if (/[(\[{]/.test(a.v)) d++; else if (/[)\]}]/.test(a.v) && !--d) { this.i++; return this.k.slice(st + 1, this.i - 1); } } this.bad("a bracket that doesn't close"); };

  // types, as text: "Int", "[String]", "[String:Any]", "(Int,String)->Void", "Foo"; the ? of optionals is dropped, except to say so
  U.type = function () {
    var a = this.at(), t;
    while (a.t === "id" && /^(inout|some|any|borrowing|consuming|sending|isolated|@.*)$/.test(a.v)) { this.i++; if (/^@(convention)$/.test(a.v)) this.skip(); a = this.at(); }
    if (this.is("[")) {
      this.i++; var k = this.type();
      if (this.eat(":")) t = "[" + k + ":" + this.type() + "]"; else t = "[" + k + "]";
      this.need("]");
    } else if (this.is("(")) {
      this.i++; var ps = [];
      while (!this.eat(")")) {
        if (this.at().t === "id" && (this.is(":", 1) || (this.at(1).t === "id" && this.is(":", 2)))) { this.i += this.is(":", 1) ? 2 : 3; }
        ps.push(this.type()); this.eat("...");
        if (!this.eat(",")) { this.need(")"); break; }
      }
      t = ps.length === 1 && !this.is("->") && !this.is("throws") && !this.is("async") && !this.is("throws") ? ps[0] : "(" + ps.join(",") + ")";
      if (!/^\(/.test(t) && false) t = "";
    } else {
      t = this.id();
      for (;;) {
        if (this.is("<")) { var g = this.generics(); if (g === null) break; if (t === "Array" || t === "Set") t = "[" + g[0] + "]"; else if (t === "Dictionary") t = "[" + g[0] + ":" + g[1] + "]"; else if (t === "Optional") t = g[0]; else if (t === "Either") t = "Any"; }
        else if (this.is(".") && this.at(1).t === "id") { this.i++; var nm = this.id(); if (nm === "Type" || nm === "self") { t = t; } else t = t + "." + nm; }
        else break;
      }
    }
    while (!this.at().nl && (this.is("?") || this.is("!")) && !this.at().sp) this.i++;
    while (this.is("async") || this.is("throws") || this.is("rethrows")) this.i++;
    if (this.is("->")) { this.i++; var r = this.type(); if (!/^\(/.test(t)) t = "(" + t + ")"; t = t + "->" + r; }
    while (this.is("&")) { this.i++; this.type(); }
    return t;
  };
  U.generics = function () { // <A, B>, or null and nothing read when it isn't one
    var st = this.i, out = [];
    try {
      this.i++;
      for (;;) { out.push(this.type()); if (this.eat(":")) this.type(); if (this.eat(",")) continue; break; }
      if (this.is(">")) { this.i++; return out; }
      if (/^>+/.test(this.at().v) && this.at().t === "op") { var a = this.k[this.i]; this.k = this.k.slice(); this.k[this.i] = Object.assign({}, a, { v: a.v.slice(1) }); return out; }
    } catch (e) { if (!(e instanceof Stop)) throw e; }
    this.i = st; return null;
  };

  // expressions
  var PREC = { "=": 1, "+=": 1, "-=": 1, "*=": 1, "/=": 1, "&+=": 1, "&-=": 1, "%=": 1, "&=": 1, "|=": 1, "^=": 1, "||": 4, "&&": 5, "==": 6, "!=": 6, "<": 6, ">": 6, "<=": 6, ">=": 6, "===": 6, "!==": 6, "~=": 6, "??": 7, "...": 8, "..<": 8, "+": 9, "-": 9, "|": 9, "^": 9, "&+": 9, "&-": 9, "*": 10, "/": 10, "%": 10, "&": 10, "&*": 10, "<<": 11, ">>": 11 };
  U.expr = function (nb) { var e = this.bin(0, nb); return e; };
  U.bin = function (min, nb) {
    var l = this.prefix(nb);
    for (;;) {
      var a = this.at();
      if (a.t === "id" && (a.v === "as" || a.v === "is") && !a.nl) {
        if (min >= 7) return l;
        this.i++; var how = ""; if (a.v === "as" && (this.is("?") || this.is("!"))) how = this.at().v, this.i++;
        l = { t: a.v, e: l, ty: this.type(), how: how, l: a.l }; continue;
      }
      if (a.t === "op" && a.v === "?" && a.sp) {
        if (min >= 3) return l;
        this.i++; var y = this.bin(2, nb); this.need(":"); l = { t: "tern", c: l, y: y, n: this.bin(2, nb), l: a.l }; continue;
      }
      if (a.t !== "op") return l;
      var p = PREC[a.v];
      if (!p || (p <= min && !(p === 1 && min === 0)) || (a.nl && !a.ae && (a.v === "&" || a.v === "-" ))) return l;
      if ((a.v === "..." || a.v === "..<") && (a.ae && !a.sp || /[)\]},{]/.test(this.at(1).v) && this.at(1).t === "p")) { this.i++; l = { t: "range", a: l, b: null, l: a.l }; continue; }
      this.i++;
      if (p === 1) { l = { t: "set", op: a.v, a: l, b: this.bin(0, nb), l: a.l }; continue; }
      if (a.v === "??") { l = { t: "bin", op: a.v, a: l, b: this.bin(6.5, nb), l: a.l }; continue; }
      var r = this.bin(p, nb);
      l = a.v === "..." || a.v === "..<" ? { t: "range", a: l, b: r, open: a.v === "..<", l: a.l } : { t: "bin", op: a.v, a: l, b: r, l: a.l };
    }
  };
  U.prefix = function (nb) {
    var a = this.at();
    if (a.t === "op") {
      if (a.v === "-" || a.v === "+" || a.v === "!" || a.v === "~") { this.i++; return { t: "un", op: a.v, e: this.prefix(nb), l: a.l }; }
      if (a.v === "&") { this.i++; return { t: "inout", e: this.prefix(nb), l: a.l }; }
      if (a.v === "..." || a.v === "..<") { this.i++; return { t: "range", a: null, b: this.bin(8, nb), open: a.v === "..<", l: a.l }; }
      if (a.v === "\\") { this.i++; this.need("."); var path = [this.id()]; while (this.is(".") && !this.at().nl) { this.i++; path.push(this.id()); } return { t: "keypath", p: path, l: a.l }; }
    }
    if (a.t === "id") {
      if (a.v === "try") { this.i++; var how = !this.at().sp && (this.is("?") || this.is("!")) ? this.at().v : ""; if (how) this.i++; return { t: "try", how: how, e: this.bin(1.5, nb), l: a.l }; }
      if (a.v === "await") { this.i++; return { t: "await", e: this.bin(1.5, nb), l: a.l }; }
      if ((a.v === "if" || a.v === "switch") && !a.q) { return { t: "stmt", s: this.statement(), l: a.l }; }
    }
    return this.postfix(this.primary(nb), nb);
  };
  U.args = function (close) { // after ( or [: [{ l: label, e }]
    var out = [];
    // names of parameters only, naming a function: doIt(_:with:)
    if (close === ")" && this.at().t === "id" && this.is(":", 1)) { var j = 0; while (this.at(j).t === "id" && this.is(":", j + 1)) j += 2; if (this.is(")", j)) { out.names = []; while (!this.eat(")")) { out.names.push(this.id()); this.i++; } return out; } }
    while (!this.eat(close)) {
      var lab = null;
      if (this.at().t === "id" && this.is(":", 1)) { lab = this.id(); this.i++; }
      // an operator given as a function: sorted(by: <)
      if (this.at().t === "op" && /^(<|>|\+|\*|-|==|\||&|<=|>=|\|\||&&)$/.test(this.at().v) && /^[),]$/.test(this.at(1).v)) { out.push({ l: lab, e: { t: "opf", op: this.at().v } }); this.i++; }
      else out.push({ l: lab, e: this.expr() });
      if (!this.eat(",")) { this.need(close); break; }
    }
    return out;
  };
  U.closureAhead = function (nb) { return this.is("{") && !nb && (!this.at().nl); };
  U.postfix = function (e, nb) {
    for (;;) {
      var a = this.at();
      if (a.t === "op" && a.v === "." && (this.at(1).t === "id" || this.at(1).t === "num")) {
        this.i++; var n = this.at().v; this.i++;
        if (this.at(-1).f) { var two = n.split("."); e = { t: "mem", o: { t: "mem", o: e, n: two[0], l: a.l }, n: two[1], l: a.l }; continue; }
        e = { t: "mem", o: e, n: n, l: a.l };
        if (this.is("<") && !this.at().sp) this.generics();
        continue;
      }
      if (a.t === "op" && a.v === "?" && !a.sp) { this.i++; e = { t: "opt", e: e, l: a.l }; continue; }
      if (a.t === "op" && a.v === "!" && !a.sp) { this.i++; e = { t: "force", e: e, l: a.l }; continue; }
      if (a.t === "p" && a.v === "(" && !a.nl) { this.i++; var as = this.args(")"); if (as.names) { e = Object.assign({}, e, { names: as.names }); continue; } e = { t: "call", f: e, a: as, l: a.l }; e = this.trailing(e, nb); continue; }
      if (a.t === "p" && a.v === "[" && !a.nl && !a.sp) { this.i++; e = { t: "sub", o: e, a: this.args("]"), l: a.l }; continue; }
      if (this.closureAhead(nb) && (e.t === "id" || e.t === "mem" || e.t === "imp") && a.sp) { e = this.trailing({ t: "call", f: e, a: [], l: a.l }, nb); continue; }
      if (a.t === "op" && a.v === "<" && !a.sp && e.t === "id" && /^[A-Z]/.test(e.v)) { var st = this.i, g = this.generics(); if (g && (this.is("(") || this.is("."))) { e = Object.assign({}, e, { g: g }); if (/^(Array|Set)$/.test(e.v)) e.ty = "[" + g[0] + "]"; if (e.v === "Dictionary") e.ty = "[" + g[0] + ":" + g[1] + "]"; continue; } this.i = st; return e; }
      return e;
    }
  };
  U.trailing = function (e, nb) {
    var first = true;
    while (this.closureAhead(nb) || (!first && this.at().t === "id" && this.is(":", 1) && this.is("{", 2))) {
      var lab = null;
      if (!this.is("{")) { lab = this.id(); this.i++; }
      e.a.push({ l: lab, e: this.closure(), tr: 1 });
      first = false;
      if (!(this.at().t === "id" && this.is(":", 1) && this.is("{", 2))) break;
    }
    return e;
  };
  U.closure = function () { // { [weak self] (a: Int, b) -> T in ... }
    var l = this.at().l, st;
    this.need("{");
    var ps = null, ret = null;
    st = this.i;
    var head = (function () {
      var j = this.i, d = 0;
      for (; j < this.k.length; j++) { var x = this.k[j]; if (x.t === "p") { if (/[(\[{]/.test(x.v)) { if (x.v === "{") return false; d++; } else if (/[)\]}]/.test(x.v)) { if (!d) return false; d--; } } if (!d && x.t === "id" && x.v === "in" && !x.q) return true; if (!d && x.t === "id" && /^(let|var|return|if|guard|for|switch|do|try|while)$/.test(x.v)) return false; if (j > this.i + 160) return false; }
      return false;
    }).call(this);
    if (head) {
      while (this.at().t === "id" && /^@/.test(this.at().v)) this.i++;
      if (this.is("[")) this.skip();
      ps = [];
      if (this.is("(")) {
        this.i++;
        while (!this.eat(")")) { var a1 = this.id(), nm = a1; if (this.at().t === "id") nm = this.id(); var ty = this.eat(":") ? this.type() : null; ps.push({ n: nm, ty: ty }); if (!this.eat(",")) { this.need(")"); break; } }
      } else while (this.at().t === "id" && !/^(in|async|throws)$/.test(this.at().v)) { ps.push({ n: this.id(), ty: null }); if (!this.eat(",")) break; }
      while (this.is("async") || this.is("throws") || this.is("@MainActor")) this.i++;
      if (this.eat("->")) ret = this.type();
      if (!this.eat("in")) this.bad("a closure it can't read");
    } else this.i = st;
    var body = this.stmts();
    return { t: "closure", ps: ps, ret: ret, body: body, l: l };
  };
  U.stmts = function () { var out = []; while (!this.eat("}")) { if (this.at().t === "end") this.bad("a body that doesn't end"); if (this.eat(";")) continue; out.push(this.statement()); } return out; };
  U.block = function () { this.need("{"); return this.stmts(); };
  U.primary = function (nb) {
    var a = this.at(), self = this;
    if (a.t === "num") { this.i++; return { t: "num", v: a.v, f: a.f, l: a.l }; }
    if (a.t === "str") {
      this.i++;
      return { t: "str", p: a.v.map(function (x) { if (typeof x === "string") return x; var p = new P(lex(x.code, x.l)); var as = p.args2(); self.problems = self.problems.concat(p.problems); return as; }), l: a.l };
    }
    if (a.t === "op" && a.v === "." && this.at(1).t === "id") { this.i += 2; return { t: "imp", n: this.at(-1).v, l: a.l }; }
    if (a.t === "p") {
      if (a.v === "(") {
        this.i++; var as = this.args(")");
        if (as.length === 1 && !as[0].l) return { t: "paren", e: as[0].e, l: a.l };
        return { t: "tuple", a: as, l: a.l };
      }
      if (a.v === "[") {
        this.i++;
        if (this.eat(":")) { this.need("]"); return { t: "dict", a: [], l: a.l }; }
        if (this.eat("]")) { if (this.is("(") && !this.at().nl) { this.i++; this.need(")"); } return { t: "arr", a: [], l: a.l }; }
        var st = this.i;
        // [String]() and [String: Any]()
        try { this.i--; var ty = this.type(); if (this.is("(") && this.is(")", 1) && !this.at().nl) { this.i += 2; return { t: /:/.test(ty) ? "dict" : "arr", a: [], ty: ty, l: a.l }; } if (this.is("(") && !this.at().sp && !this.at().nl && this.at(1).t === "id" && this.is(":", 2)) return { t: "id", v: /:/.test(ty) ? "Dictionary" : "Array", ty: ty, l: a.l }; if (this.is(".") && this.is("self", 1)) { this.i += 2; return { t: "typ", ty: ty, l: a.l }; } } catch (e) { if (!(e instanceof Stop)) throw e; }
        this.i = st;
        var first = this.expr();
        if (this.eat(":")) { var ps = [[first, this.expr()]]; while (this.eat(",")) { if (this.is("]")) break; var k = this.expr(); this.need(":"); ps.push([k, this.expr()]); } this.need("]"); return { t: "dict", a: ps, l: a.l }; }
        var xs = [first]; while (this.eat(",")) { if (this.is("]")) break; xs.push(this.expr()); } this.need("]");
        return { t: "arr", a: xs, l: a.l };
      }
      if (a.v === "{" && !nb) return this.closure();
    }
    if (a.t !== "id") this.bad("found " + (a.v || "the end") + " where a value should be");
    this.i++;
    var v = a.v;
    if (a.q) return { t: "id", v: v, l: a.l };
    if (v === "nil") return { t: "nil", l: a.l }; if (v === "true" || v === "false") return { t: "bool", v: v, l: a.l };
    if (v === "self") return { t: "self", l: a.l }; if (v === "super") return { t: "super", l: a.l }; if (v === "Self") return { t: "Self", l: a.l };
    if (v === "#selector") { this.need("("); var sl = this.expr(); this.need(")"); return { t: "sel", e: sl, l: a.l }; }
    if (v === "#available" || v === "#unavailable") { var x = this.skip().map(function (y) { return y.v; }).join(" "), m = /iOS\s*([\d.]+)/.exec(x); return { t: "avail", v: m ? parseFloat(m[1]) : 0, no: v === "#unavailable", l: a.l }; }
    if (v === "#keyPath") { this.need("("); var kp = this.expr(); this.need(")"); return { t: "keyname", e: kp, l: a.l }; }
    if (/^#(function|file|fileID|line|column)$/.test(v)) return { t: "str", p: [""], l: a.l };
    if (v[0] === "#") this.bad(v);
    return { t: "id", v: v, l: a.l };
  };
  U.args2 = function () { var out = []; while (this.at().t !== "end") { if (this.at().t === "id" && this.is(":", 1)) { var l = this.id(); this.i++; var e = this.expr(); out.push({ l: l, e: e }); } else out.push({ l: null, e: this.expr() }); if (!this.eat(",")) break; } return out[0] ? out[0].e : { t: "str", p: [""] }; };

  // patterns: { p: expr | bind | wild | enum | tuple | as | is }
  U.pattern = function (binding) {
    var a = this.at();
    if (a.t === "id" && (a.v === "let" || a.v === "var")) { this.i++; return this.pattern(true); }
    if (a.t === "id" && a.v === "_") { this.i++; return { p: "wild" }; }
    if (a.t === "id" && a.v === "is") { this.i++; return { p: "is", ty: this.type() }; }
    var out;
    if (a.t === "p" && a.v === "(") { this.i++; var xs = []; while (!this.eat(")")) { if (this.at().t === "id" && this.is(":", 1)) this.i += 2; xs.push(this.pattern(binding)); if (!this.eat(",")) { this.need(")"); break; } } out = xs.length === 1 ? xs[0] : { p: "tuple", a: xs }; }
    else if (binding && a.t === "id" && !this.is(".", 1) && !this.is("(", 1)) { this.i++; out = { p: "bind", n: a.v }; if (this.eat("?")) out.some = 1; }
    else if ((a.v === "." && a.t === "op") || (a.t === "id" && /^[A-Z]/.test(a.v))) {
      var st = this.i, owner = null, n = null;
      if (a.v !== ".") { owner = this.id(); while (this.is(".") && this.at(1).t === "id" && this.is(".", 2)) { this.i++; owner += "." + this.id(); } }
      if (this.eat(".") && this.at().t === "id") { n = this.id(); }
      if (n && this.is("(") && !this.at().sp) { this.i++; var ys = []; while (!this.eat(")")) { var lab = null; if (this.at().t === "id" && this.is(":", 1)) { lab = this.id(); this.i++; } var q = this.pattern(binding); q.l = lab; ys.push(q); if (!this.eat(",")) { this.need(")"); break; } } out = { p: "enum", n: n, owner: owner, a: ys }; }
      else { this.i = st; out = { p: "expr", e: this.bin(3, true) }; }
    } else out = { p: "expr", e: this.bin(3, true) };
    if (this.is("as") ) { this.i++; out = { p: "as", ty: this.type(), of: out }; }
    return out;
  };
  U.conds = function () { // what if, guard and while ask
    var out = [];
    do {
      var a = this.at();
      if (a.t === "id" && a.v === "case") { this.i++; var pt = this.pattern(false); this.need("="); out.push({ c: "case", p: pt, e: this.expr(true) }); }
      else if (a.t === "id" && (a.v === "let" || a.v === "var")) {
        this.i++; var n = this.id(), ty = this.eat(":") ? this.type() : null;
        out.push({ c: "let", n: n, ty: ty, e: this.eat("=") ? this.expr(true) : { t: "id", v: n, l: a.l } });
      } else out.push({ c: "is", e: this.expr(true) });
    } while (this.eat(","));
    return out;
  };
  var MOD = /^(public|private|internal|fileprivate|open|static|class|final|override|required|convenience|lazy|weak|unowned|mutating|nonmutating|optional|dynamic|indirect|nonisolated|isolated|package|prefix|postfix|infix|@.*)$/;
  U.declAhead = function () {
    for (var j = 0, seen = 0; seen < 14; j++, seen++) {
      var a = this.at(j);
      if (a.t !== "id") { if (a.t === "p" && a.v === "(" && j) { var d = 0; for (; this.i + j < this.k.length; j++) { if (this.is("(", j)) d++; if (this.is(")", j) && !--d) break; } continue; } return false; }
      if (/^(func|var|let|class|struct|enum|extension|protocol|typealias|init|deinit|subscript|import|actor|associatedtype|operator|precedencegroup)$/.test(a.v) && !(a.v === "class" && (this.at(j + 1).t === "id" && /^(func|var|let)$/.test(this.at(j + 1).v)))) return a.v === "init" ? (this.is("(", j + 1) || this.is("?", j + 1) || this.is("<", j + 1)) && a.v : a.v;
      if (!MOD.test(a.v)) return false;
    }
    return false;
  };
  U.statement = function () {
    var a = this.at();
    if (a.t === "id" && !a.q) {
      var v = a.v, l = a.l;
      var d = this.declAhead();
      if (d) return this.decl();
      if (this.is(":", 1) && this.at(2).t === "id" && /^(for|while|repeat|switch|do|if)$/.test(this.at(2).v)) { this.i += 2; var s0 = this.statement(); s0.label = v; return s0; }
      if (v === "return") { this.i++; if (this.at().nl || this.is("}") || this.is(";")) return { s: "return", l: l }; return { s: "return", e: this.expr(), l: l }; }
      if (v === "if") {
        this.i++; var c = this.conds(), y = this.block(), n = null;
        if (this.eat("else")) n = this.is("if") ? [this.statement()] : this.block();
        return { s: "if", c: c, y: y, n: n, l: l };
      }
      if (v === "guard") { this.i++; var gc = this.conds(); if (!this.eat("else")) this.bad("guard with no else"); return { s: "guard", c: gc, n: this.block(), l: l }; }
      if (v === "while") { this.i++; return { s: "while", c: this.conds(), b: this.block(), l: l }; }
      if (v === "repeat") { this.i++; var rb = this.block(); this.need("while"); return { s: "repeat", b: rb, e: this.expr(), l: l }; }
      if (v === "for") { this.i++; this.eat("try"); this.eat("await"); this.eat("case"); var pt = this.pattern(true); if (this.eat(":")) this.type(); if (!this.eat("in")) this.bad("a loop it can't read"); var it = this.expr(true), w = this.eat("where") ? this.expr(true) : null; return { s: "for", p: pt, e: it, w: w, b: this.block(), l: l }; }
      if (v === "switch") {
        this.i++; var sv = this.expr(true); this.need("{"); var cs = [];
        while (!this.eat("}")) {
          var one = { p: [], b: [] };
          while (this.at().t === "id" && /^@/.test(this.at().v)) this.i++;
          if (this.eat("default")) one.d = 1; else { if (!this.eat("case")) this.bad("a switch it can't read"); do { var q = { p: this.pattern(false) }; if (this.eat("where")) q.w = this.expr(true); one.p.push(q); } while (this.eat(",")); }
          this.need(":");
          while (!this.is("case") && !this.is("default") && !this.is("}") && !(this.at().t === "id" && this.at().v === "@unknown")) { if (this.at().t === "end") this.bad("a switch that doesn't end"); if (this.eat(";")) continue; one.b.push(this.statement()); }
          cs.push(one);
        }
        return { s: "switch", e: sv, cs: cs, l: l };
      }
      if (v === "do" && this.is("{", 1)) {
        this.i++; var b = this.block(), ks = [];
        while (this.eat("catch")) { var k = { p: null }; if (!this.is("{")) { k.p = this.pattern(false); if (this.eat("where")) k.w = this.expr(true); while (this.eat(",")) this.pattern(false); } k.b = this.block(); ks.push(k); }
        return { s: "do", b: b, k: ks, l: l };
      }
      if (v === "defer") { this.i++; return { s: "defer", b: this.block(), l: l }; }
      if (v === "throw") { this.i++; return { s: "throw", e: this.expr(), l: l }; }
      if (v === "break" || v === "continue") { this.i++; var lb = this.at().t === "id" && !this.at().nl ? this.id() : null; return { s: v, to: lb, l: l }; }
      if (v === "fallthrough") { this.i++; return { s: "fallthrough", l: l }; }
    }
    var e = this.expr();
    if (!this.at().nl && !this.is("}") && !this.is(";") && this.at().t !== "end") this.bad("found " + (this.at().t === "str" ? "text" : this.at().v) + " after a value");
    return { s: "expr", e: e, l: a.l };
  };

  // declarations
  U.mods = function () { var m = {}; for (;;) { var a = this.at(); if (a.t !== "id" || !MOD.test(a.v) || (a.v === "class" && !/^(func|var|let)$/.test(this.at(1).v) && !MOD.test(this.at(1).v)) || (a.v === "class" && this.is("{", 2))) return m; this.i++; m[a.v] = 1; if (this.is("(") && (!this.at().sp || a.v[0] !== "@") && !/^@(escaped)$/.test(a.v)) { var g = this.skip(); if (a.v === "@objc") m.sel = g.map(function (x) { return x.v; }).join(""); } } };
  U.params = function () {
    this.need("(");
    var out = [];
    while (!this.eat(")")) {
      while (this.at().t === "id" && /^@/.test(this.at().v)) { this.i++; if (this.is("(")) this.skip(); }
      var lab = this.id(), n = lab;
      if (this.at().t === "id") n = this.id();
      this.need(":");
      var io = this.is("inout"), ty = this.type(), many = this.eat("...");
      out.push({ l: lab === "_" ? null : lab, n: n, ty: many ? "[" + ty + "]" : ty, many: many, io: io, d: this.eat("=") ? this.expr() : null });
      if (!this.eat(",")) { this.need(")"); break; }
    }
    return out;
  };
  U.where = function () { if (this.is("where")) while (!this.is("{") && this.at().t !== "end" && !(this.at().nl && this.at(-1).v !== "," && !this.is("where"))) this.i++; };
  U.decl = function () {
    var st = this.i, l = this.at().l, m = this.mods(), k = this.id(), out;
    if (k === "import") { while (!this.at().nl) this.i++; return { s: "import", l: l }; }
    if (k === "typealias" || k === "associatedtype") { var tn = this.id(); if (this.is("<")) this.generics(); if (this.eat(":")) this.type(); return { s: "alias", n: tn, ty: this.eat("=") ? this.type() : null, l: l }; }
    if (k === "let" || k === "var") {
      var vs = [];
      do {
        var v = { };
        if (this.is("(")) { v.p = this.pattern(true); } else v.n = this.id();
        var set = false;
        if (this.eat(":")) { set = this.is("Set") && this.is("<", 1); v.ty = this.type(); }
        if (this.eat("=")) v.e = this.expr();
        if (set && v.e && v.e.t === "arr") v.e = { t: "call", f: { t: "id", v: "Set" }, a: [{ l: null, e: v.e }], l: l };
        if (this.is("{") && !(v.e && this.at().nl)) this.accessors(v);
        vs.push(v);
      } while (this.eat(","));
      return { s: "var", let: k === "let", vs: vs, m: m, l: l };
    }
    if (k === "func" || k === "init" || k === "subscript") {
      var name = k === "func" ? (this.at().t === "op" ? (this.i++, this.at(-1).v) : this.id()) : k;
      if (k === "init" && (this.is("?") || this.is("!"))) this.i++;
      if (this.is("<")) this.generics();
      var ps = this.params(), ret = "Void";
      while (this.is("async") || this.is("throws") || this.is("rethrows")) this.i++;
      if (this.is("(") ) this.skip();
      if (this.eat("->")) ret = this.type();
      this.where();
      var f = { s: "func", n: name, ps: ps, ret: ret, m: m, l: l, body: null };
      if (this.is("{")) {
        var bs = this.i;
        if (k === "subscript") { this.skip(); return f; }
        try { f.body = this.block(); } catch (e) { if (!(e instanceof Stop)) throw e; this.i = bs; this.skip(); f.failed = e.message + " (line " + e.line + ")"; this.problems.push({ line: e.line, what: e.message, where: name }); }
      }
      return f;
    }
    if (k === "deinit") { this.skip(); return { s: "none", l: l }; }
    if (k === "operator" || k === "precedencegroup") { while (!this.at().nl) this.i++; return { s: "none", l: l }; }
    if (/^(class|struct|enum|extension|protocol|actor)$/.test(k)) {
      var n = this.id();
      while (this.is(".")) { this.i++; n += "." + this.id(); }
      if (this.is("<")) this.generics();
      var sup = [];
      if (this.eat(":")) { do { while (this.at().t === "id" && /^@/.test(this.at().v)) this.i++; sup.push(this.type()); } while (this.eat(",") || this.eat("&")); }
      this.where();
      out = { s: "type", k: k, n: n, sup: sup, m: m, l: l, items: [] };
      this.need("{");
      while (!this.eat("}")) {
        if (this.at().t === "end") this.bad("a " + k + " that doesn't end");
        if (this.eat(";")) continue;
        if (k === "enum" && (this.is("case") || (this.is("indirect") && this.is("case", 1)))) {
          this.eat("indirect"); this.i++;
          do {
            var cn = this.id(), c = { s: "case", n: cn };
            if (this.is("(")) { this.i++; c.a = []; while (!this.eat(")")) { var cl = null; if (this.at().t === "id" && this.is(":", 1)) { cl = this.id(); this.i++; } c.a.push({ l: cl, ty: this.type() }); if (this.eat("=")) this.expr(); if (!this.eat(",")) { this.need(")"); break; } } }
            if (this.eat("=")) c.raw = this.expr();
            out.items.push(c);
          } while (this.eat(","));
          continue;
        }
        var at = this.i;
        try { if (!this.declAhead()) this.bad("found " + this.at().v + " in a " + k); out.items.push(this.decl()); }
        catch (e) { if (!(e instanceof Stop)) throw e; this.problems.push({ line: e.line, what: e.message, where: n }); this.i = Math.max(at + 1, this.i); while (!this.is("}") && this.at().t !== "end" && !(this.at().nl && this.declAhead())) { if (this.is("{") || this.is("(") || this.is("[")) this.skip(); else this.i++; } }
      }
      return out;
    }
    this.i = st; this.bad("a declaration it can't read");
  };
  U.accessors = function (v) { // { get { } set { } }, { didSet { } }, or a getter by itself
    this.need("{");
    var a = this.at(), j = 0;
    while (this.at(j).t === "id" && (/^@/.test(this.at(j).v) || /^(mutating|nonmutating)$/.test(this.at(j).v))) j++;
    a = this.at(j);
    if (a.t === "id" && /^(get|set|willSet|didSet)$/.test(a.v) && /^[{(}]$|^(async|throws|set|get)$/.test(this.at(j + 1).v)) {
      while (!this.eat("}")) {
        while (this.at().t === "id" && (/^@/.test(this.at().v) || /^(mutating|nonmutating)$/.test(this.at().v))) this.i++;
        var k = this.id(), arg = null;
        while (this.is("async") || this.is("throws")) this.i++;
        if (this.eat("(")) { arg = this.id(); this.need(")"); }
        if (this.is("{")) v[k] = { arg: arg, body: this.block() }; else v[k] = { req: 1 };
      }
    } else v.get = { body: this.stmts() };
  };

  self.__swiftLex = lex;
  self.__swiftParse = function (src, flags) {
    var p, items = [];
    try { p = new P(lex(conditions(String(src).replace(/\r\n?/g, "\n"), flags))); } catch (e) { if (!(e instanceof Stop)) throw e; return { items: [], problems: [{ line: e.line, what: e.message, where: "file" }] }; }
    while (p.at().t !== "end") {
      var at = p.i;
      try { if (p.eat(";")) continue; items.push(p.statement()); }
      catch (e) {
        if (!(e instanceof Stop) && !e.past) throw e;
        p.over = 0; p.problems.push({ line: e.line || 0, what: e.message, where: "top" });
        p.i = Math.max(at + 1, p.i);
        while (p.at().t !== "end" && !(p.at().nl && p.declAhead())) { if (p.is("{")) { try { p.skip(); } catch (x) { p.i = p.k.length; } } else p.i++; }
      }
    }
    return { items: items, problems: p.problems };
  };
})();
`;
