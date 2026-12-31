/**
 * The page the code editor types in: CodeMirror (codemirror.generated.js)
 * and, below, what בית puts around it: the keys above the keyboard, the
 * strip of suggestions and selection actions, find and replace, and the
 * line that says what is wrong. CodeSurface.js shows it in a WebView.
 *
 * Why a page: the phone's own text field draws the whole file again after
 * every letter, so a long file could not keep up. CodeMirror draws only the
 * lines on the screen, and it works in the page's own process, so typing
 * stays quick while the app checks or saves.
 *
 * Messages. App to page: self.__ed({ t, ... }), see `handlers`.
 * Page to app: { t: "ready" | "change" | "info" | "ask" | ... }, see `send`.
 *
 * SURFACE_JS is kept as text, so no backticks and no dollar-brace in it.
 */

export const SURFACE_CSS = String.raw`
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: var(--bg); color: var(--text); overscroll-behavior: none; }
body { font-family: -apple-system, system-ui, Roboto, sans-serif; -webkit-text-size-adjust: 100%; direction: ltr; }
#app { position: fixed; top: 0; left: 0; right: 0; display: flex; flex-direction: column; height: 100%; }
#code { flex: 1 1 0; min-height: 0; position: relative; }
#code .cm-editor { height: 100%; background: var(--bg); color: var(--text); font-size: var(--size); }
#code .cm-editor.cm-focused { outline: none; }
#code .cm-scroller { font-family: Menlo, ui-monospace, "Roboto Mono", monospace; line-height: 1.55; overflow: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
#code .cm-content { caret-color: var(--caret); padding: 6px 0 40vh; }
#code .cm-line { padding: 0 10px 0 6px; }
#code .cm-gutters { background: var(--gutterBg); color: var(--gutterText); border: none; }
#code .cm-lineNumbers .cm-gutterElement { padding: 0 2px 0 6px; min-width: 26px; font-size: 0.86em; line-height: inherit; }
#code .cm-foldGutter .cm-gutterElement { width: 15px; text-align: center; padding: 0; }
#code .cm-activeLine { background: var(--activeLine); }
#code .cm-activeLineGutter { background: transparent; color: var(--text); }
#code .cm-gutterElement.bad { color: #fff; background: var(--red); }
#code .cm-gutterElement.doubt { color: var(--type); }
#code .cm-line.badLine { background: var(--errorLine); }
#code .cm-matchingBracket { background: var(--bracketMatch) !important; color: inherit !important; outline: none; }
#code .cm-nonmatchingBracket { color: var(--red) !important; background: transparent !important; }
#code .cm-selectionMatch { background: var(--find); }
#code .cm-searchMatch { background: var(--find); }
#code .cm-searchMatch-selected { background: var(--findNow); }
#code ::selection { background: var(--selection); }
#code .cm-foldPlaceholder { background: var(--gutterBg); border: 1px solid var(--line); color: var(--gutterText); padding: 0 6px; }
#code .cm-tooltip { display: none; }
#code .iso { unicode-bidi: isolate; direction: ltr; }
#code .cm-changedLine { background: rgba(80, 180, 90, 0.16) !important; }
#code .cm-changedText { background: rgba(80, 180, 90, 0.30) !important; }
#code .cm-deletedChunk { background: rgba(224, 108, 117, 0.14) !important; padding-left: 6px; }
#code .cm-deletedChunk .cm-chunkButtons { position: static; float: right; }
.back { font: 600 12px -apple-system, system-ui, sans-serif; color: #fff; background: var(--red); border: none; border-radius: 6px; padding: 5px 9px; margin: 3px; }

.bar { display: none; flex: none; background: var(--gutterBg); border-top: 1px solid var(--line); user-select: none; -webkit-user-select: none; }
.bar.on { display: flex; }
.scroll { overflow-x: auto; overflow-y: hidden; white-space: nowrap; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.scroll::-webkit-scrollbar { display: none; }
button { font: inherit; color: var(--text); background: none; border: none; margin: 0; padding: 0; touch-action: manipulation; }
#problem { align-items: center; gap: 2px; min-height: 36px; padding: 0 4px 0 10px; font-size: 13px; }
#problem .say { flex: 1; min-width: 0; max-height: 54px; overflow: hidden; text-align: start; unicode-bidi: plaintext; padding: 6px 0; line-height: 1.3; }
#problem .dot { flex: none; width: 8px; height: 8px; border-radius: 4px; background: var(--red); margin-right: 8px; }
#problem .dot.doubt { background: var(--type); }
#problem .count { color: var(--gutterText); font-size: 12px; padding: 0 4px; font-variant-numeric: tabular-nums; }
#strip { align-items: center; gap: 6px; height: 40px; padding: 0 8px; background: var(--bg); }
.chip { flex: none; height: 30px; padding: 0 11px; border-radius: 15px; font-size: 13.5px; background: var(--key); }
.chip.code { font-family: Menlo, ui-monospace, monospace; font-size: 13px; color: var(--caret); background: var(--caretSoft); }
#acts { gap: 5px; padding: 4px 6px 0; }
#acts button { flex: 1 1 0; }
#keys { gap: 5px; padding: 5px 6px; }
#acts, #keys { border-top: none; }
.key { flex: none; min-width: 35px; height: 36px; padding: 0 6px; border-radius: 7px; background: var(--key); font: 600 16px Menlo, ui-monospace, monospace; display: inline-flex; align-items: center; justify-content: center; }
.key:active, .chip:active { background: var(--keyDown); }
.key.on { background: var(--caret); color: #fff; }
.key svg { width: 19px; height: 19px; stroke: currentColor; fill: none; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.key[disabled] { opacity: 0.32; }
#find { flex-direction: column; gap: 6px; padding: 6px 8px; border-top: none; border-bottom: 1px solid var(--line); }
#find .row { display: flex; gap: 5px; align-items: center; }
#find input { flex: 1; min-width: 0; height: 36px; border-radius: 8px; border: 1px solid var(--line); background: var(--bg); color: var(--text); padding: 0 9px; font: 16px Menlo, ui-monospace, monospace; user-select: text; -webkit-user-select: text; -webkit-appearance: none; appearance: none; outline: none; }
#find input.wrong { border-color: var(--red); }
#find .n { font-size: 12px; color: var(--gutterText); min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }
#find .key { font-size: 13px; }
#find .word { height: 36px; padding: 0 10px; border-radius: 7px; background: var(--key); font-size: 13.5px; font-weight: 600; color: var(--caret); white-space: nowrap; }
`;

export const SURFACE_JS = String.raw`
(function () {
"use strict";
var C = self.CM;
var L = {}; // labels, in the app's language
var opt = { size: 13, wrap: true, names: false, globals: [], check: false };
var docs = {}; // id -> { state, snap, lang, base, host: [], page: [] }
var cur = null;
var view = null;
var selecting = false; // the "select" key is on: arrows stretch the selection
var strip = []; // suggestions from the app
var el = function (id) { return document.getElementById(id); };

function send(m) {
  var text = JSON.stringify(m);
  if (self.ReactNativeWebView) self.ReactNativeWebView.postMessage(text);
  else if (self.__sent) self.__sent(m);
}
self.onerror = function (msg, src, line) { send({ t: "error", message: String(msg) + (line ? " :" + line : "") }); };

// ---------- languages and colors ----------

var tg = C.tags;
var v = function (name, more) { return Object.assign({ color: "var(--" + name + ")" }, more || {}); };
var colors = C.HighlightStyle.define([
  Object.assign({ tag: [tg.keyword, tg.modifier, tg.operatorKeyword, tg.controlKeyword, tg.definitionKeyword, tg.moduleKeyword] }, v("keyword")),
  Object.assign({ tag: [tg.atom, tg.bool, tg.null, tg.self] }, v("atom")),
  Object.assign({ tag: [tg.number, tg.integer, tg.float] }, v("number")),
  Object.assign({ tag: [tg.string, tg.special(tg.string), tg.regexp, tg.character] }, v("string")),
  Object.assign({ tag: [tg.comment, tg.lineComment, tg.blockComment, tg.docComment] }, v("comment", { fontStyle: "italic" })),
  Object.assign({ tag: [tg.function(tg.variableName), tg.function(tg.propertyName), tg.function(tg.definition(tg.variableName))] }, v("func")),
  Object.assign({ tag: [tg.propertyName, tg.definition(tg.propertyName)] }, v("prop")),
  Object.assign({ tag: [tg.typeName, tg.className, tg.namespace, tg.definition(tg.className)] }, v("type")),
  Object.assign({ tag: [tg.tagName, tg.angleBracket] }, v("tag")),
  Object.assign({ tag: [tg.attributeName] }, v("attr")),
  Object.assign({ tag: [tg.standard(tg.variableName)] }, v("atom")),
  Object.assign({ tag: [tg.punctuation, tg.bracket, tg.operator, tg.separator, tg.derefOperator] }, v("punct"))
]);

// Ruby: CodeMirror has no small package for it here, and this is enough for colors.
var RUBY_WORDS = /^(?:alias|and|begin|break|case|class|def|defined\?|do|else|elsif|end|ensure|for|if|in|module|next|not|or|raise|redo|require|require_relative|rescue|retry|return|super|then|undef|unless|until|when|while|yield|attr_reader|attr_writer|attr_accessor|private|include|extend)\b/;
var ruby = {
  name: "ruby",
  languageData: { commentTokens: { line: "#" }, closeBrackets: { brackets: ["(", "[", "{", "'", '"', "|"] }, indentOnInput: /^\s*(?:end|else|elsif|when|rescue|ensure|\}|\])$/ },
  startState: function () { return { string: null, depth: 0 }; },
  token: function (s, st) {
    if (st.string) {
      while (!s.eol()) { var c = s.next(); if (c === "\\") s.next(); else if (c === st.string) { st.string = null; break; } }
      return "string";
    }
    if (s.eatSpace()) return null;
    if (s.match(/^#.*/)) return "comment";
    var q = s.match(/^["'\x60]/);
    if (q) { st.string = q[0]; return "string"; }
    if (s.match(/^:[A-Za-z_]\w*[?!]?/)) return "atom";
    if (s.match(/^@{1,2}[A-Za-z_]\w*|^\$\w+/)) return "propertyName";
    if (s.match(/^\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?/i)) return "number";
    if (s.match(/^[a-z_]\w*[?!]?:(?!:)/i)) return "propertyName";
    if (s.match(/^(?:true|false|nil|self)\b/)) return "atom";
    if (s.match(RUBY_WORDS)) return "keyword";
    if (s.match(/^[A-Z]\w*/)) return "typeName";
    if (s.match(/^[a-z_]\w*[?!]?/)) return "variableName";
    s.next();
    return null;
  },
  indent: function (st, after, cx) { return null; }
};

function language(lang) {
  if (lang === "html") return [C.html({ autoCloseTags: true })];
  if (lang === "css") return [C.css()];
  if (lang === "json") return [C.json()];
  if (lang === "python") return [C.python()];
  if (lang === "ruby") return [C.StreamLanguage.define(ruby)];
  if (lang === "lua") return [C.StreamLanguage.define(C.lua)];
  if (lang === "js" || lang === "jsx" || lang === "ts") return [C.javascript({ jsx: lang !== "ts", typescript: lang === "ts" }), C.autoCloseTags];
  return [];
}
var isScript = function (lang) { return lang === "js" || lang === "jsx" || lang === "ts"; };
var KEYS = {
  js: "{ } ( ) [ ] ; = => \" ' \x60 : . , < > / ! ? & | + - * $ _ # \\ %",
  html: "< > / = \" ' ! - { } ( ) ; : . # & , $ _ +",
  css: "{ } : ; . # - ( ) , % > * ! @ \" '",
  json: "{ } [ ] \" : , - . _",
  python: ": ( ) [ ] { } = \" ' _ . , # + - * / < > ! % @ & |",
  ruby: "@ : ( ) [ ] { } | = \" ' # . , _ - > < + * / & ? ! %",
  lua: "( ) { } [ ] = \" ' . , : # ~ + - * / < > % _"
};

// ---------- small helpers for lines ----------

var plain = C.Annotation.define(); // a change that came from the app: not sent back

// A long line that wraps goes on under its own indent, not at the edge.
var hanging = C.ViewPlugin.fromClass(class {
  constructor(vw) { this.decorations = this.build(vw); }
  update(u) { if (u.docChanged || u.viewportChanged || u.geometryChanged) this.decorations = this.build(u.view); }
  build(vw) {
    var b = new C.RangeSetBuilder();
    if (!vw.lineWrapping) return b.finish();
    vw.visibleRanges.forEach(function (r) {
      for (var pos = r.from; pos <= r.to; ) {
        var line = vw.state.doc.lineAt(pos);
        var n = 0;
        while (n < 40 && line.text[n] === " ") n++;
        n += 2;
        if (line.length > 20) b.add(line.from, line.from, C.Decoration.line({ attributes: { style: "text-indent:-" + n + "ch;padding-left:calc(6px + " + n + "ch)" } }));
        pos = line.to + 1;
      }
    });
    return b.finish();
  }
}, { decorations: function (p) { return p.decorations; } });

// Two Hebrew strings side by side would change places on the screen: each
// string stands by itself, so code always reads left to right.
var RTL = /[\u0590-\u08ff\ufb1d-\ufefc]/;
var isoMark = C.Decoration.mark({ class: "iso", bidiIsolate: C.Direction.LTR });
var isolated = C.ViewPlugin.fromClass(class {
  constructor(vw) { this.tree = C.syntaxTree(vw.state); this.decorations = this.build(vw); }
  update(u) {
    var tree = C.syntaxTree(u.state);
    if (u.docChanged || u.viewportChanged || tree !== this.tree) { this.tree = tree; this.decorations = this.build(u.view); }
  }
  build(vw) {
    var b = new C.RangeSetBuilder();
    var last = -1;
    vw.visibleRanges.forEach(function (r) {
      if (!RTL.test(vw.state.sliceDoc(r.from, r.to))) return;
      C.syntaxTree(vw.state).iterate({ from: r.from, to: r.to, enter: function (n) {
        if (!/^(String|TemplateString|JSXText|JSXAttributeValue|AttributeValue|LineComment|Comment|string|comment)$/.test(n.name)) return;
        // Line by line: a mark must not cross the end of a line.
        for (var pos = Math.max(n.from, r.from); pos < Math.min(n.to, r.to); ) {
          var line = vw.state.doc.lineAt(pos);
          var to = Math.min(line.to, n.to);
          if (to > pos && pos >= last && RTL.test(vw.state.sliceDoc(pos, to))) { b.add(pos, to, isoMark); last = to; }
          pos = line.to + 1;
        }
        return false;
      } });
    });
    return b.finish();
  }
}, { provide: function (plugin) {
  var access = function (vw) { var p = vw.plugin(plugin); return p ? p.decorations : C.Decoration.none; };
  return C.Prec.lowest([C.EditorView.decorations.of(access), C.EditorView.bidiIsolatedRanges.of(access)]);
} });

// ---------- what is wrong ----------

var setBad = C.StateEffect.define();
var badGutter = new (class extends C.GutterMarker { constructor() { super(); this.elementClass = "bad"; } })();
var doubtGutter = new (class extends C.GutterMarker { constructor() { super(); this.elementClass = "doubt"; } })();
var badLine = C.Decoration.line({ class: "badLine" });
// { list: [{ from, severity, message }] }, moving with the text.
var badField = C.StateField.define({
  create: function () { return []; },
  update: function (list, tr) {
    tr.effects.forEach(function (e) { if (e.is(setBad)) list = e.value; });
    if (tr.docChanged && list.length && !tr.effects.some(function (e) { return e.is(setBad); })) {
      list = list.map(function (d) { return Object.assign({}, d, { from: tr.changes.mapPos(d.from), to: tr.changes.mapPos(d.to) }); });
    }
    return list;
  },
  provide: function (f) {
    var lines = function (state, make) {
      var seen = {};
      var out = [];
      state.field(f).forEach(function (d) {
        var from = state.doc.lineAt(Math.min(d.from, state.doc.length)).from;
        if (d.severity === "error" ? seen[from] !== 2 : !seen[from]) seen[from] = d.severity === "error" ? 2 : 1;
      });
      Object.keys(seen).map(Number).sort(function (a, b) { return a - b; }).forEach(function (from) { var m = make(seen[from] === 2); if (m) out.push(m.range(from)); });
      return out;
    };
    return [
      C.gutterLineClass.compute([f], function (state) { return C.RangeSet.of(lines(state, function (bad) { return bad ? badGutter : doubtGutter; })); }),
      C.EditorView.decorations.compute([f], function (state) { return C.Decoration.set(lines(state, function (bad) { return bad ? badLine : null; })); })
    ];
  }
});

function offsetOf(doc, line, col) {
  var l = doc.line(Math.max(1, Math.min(doc.lines, line || 1)));
  return Math.min(l.to, l.from + Math.max(0, (col || 1) - 1));
}
function wordEnd(doc, from) {
  var l = doc.lineAt(from);
  var m = /^[\w$]+/.exec(l.text.slice(from - l.from));
  return Math.min(doc.length, from + (m ? m[0].length : 1));
}
/** Shows the problems found here and the ones the app found, together. */
function drawProblems() {
  var d = docs[cur];
  if (!d) return;
  var doc = view.state.doc;
  var all = d.page.concat(d.host).map(function (p) {
    var from = p.from !== undefined ? Math.min(p.from, doc.length) : offsetOf(doc, p.line, p.col);
    if (p.col === undefined && p.from === undefined) { var l = doc.lineAt(from); from = l.from + (/^\s*/.exec(l.text)[0].length % (l.length + 1)); }
    return { from: from, to: Math.max(from, p.to !== undefined ? Math.min(p.to, doc.length) : wordEnd(doc, from)), message: p.message, severity: p.severity || "error" };
  });
  // The same line twice for one mistake helps nobody.
  var errors = {};
  all.forEach(function (p) { if (p.severity === "error") errors[doc.lineAt(p.from).from] = true; });
  all = all.filter(function (p) { return p.severity === "error" || !errors[doc.lineAt(p.from).from]; });
  all.sort(function (a, b) { return a.from - b.from; });
  view.dispatch(C.setDiagnostics(view.state, all), { effects: setBad.of(all) });
  showProblem();
}
var problemAt = 0;
function showProblem(step) {
  var list = view.state.field(badField);
  el("problem").className = list.length ? "bar on" : "bar";
  if (!list.length) return;
  if (step) problemAt = (problemAt + step + list.length) % list.length;
  else {
    // The one nearest to the cursor's line, going down.
    var here = view.state.doc.lineAt(view.state.selection.main.head).from;
    problemAt = 0;
    for (var i = 0; i < list.length; i++) if (list[i].from >= here) { problemAt = i; break; }
  }
  var p = list[problemAt];
  el("problem").querySelector(".dot").className = "dot" + (p.severity === "error" ? "" : " doubt");
  el("problem").querySelector(".say").textContent = view.state.doc.lineAt(p.from).number + " · " + p.message;
  el("problem").querySelector(".count").textContent = list.length > 1 ? (problemAt + 1) + "/" + list.length : "";
  var many = list.length > 1 ? "" : "none";
  el("prevProblem").style.display = many;
  el("nextProblem").style.display = many;
}
function goProblem(step) {
  if (step) showProblem(step);
  var p = view.state.field(badField)[problemAt];
  if (p) goTo(p.from, p.from);
}

/** Names that are used and never made anywhere in the file: a typo, or a missing import. */
function unknownNames(state) {
  var tree = C.ensureSyntaxTree(state, state.doc.length, 400);
  if (!tree) return [];
  var made = Object.create(null);
  opt.globals.forEach(function (g) { made[g] = true; });
  var used = [];
  var out = [];
  var broken = false;
  tree.iterate({ enter: function (n) {
    if (n.type.isError) broken = true;
    if (n.name === "JSXMismatchedCloseTag") out.push({ from: n.from, to: n.to, severity: "warning", message: L.closeTag });
    // What another file calls it, in import { a as b } and export { a as b }.
    if (n.name === "ImportGroup" || n.name === "ExportGroup") {
      var gives = n.name === "ExportGroup" && !/^\s*from\b/.test(state.sliceDoc(n.to, n.to + 20));
      for (var k = n.node.firstChild, as = false; k; k = k.nextSibling) {
        if (k.name === "VariableDefinition") made[state.sliceDoc(k.from, k.to)] = true;
        else if (k.name === "VariableName" && gives && !as) used.push([k.from, k.to]);
        as = k.name === "as";
      }
      return false;
    }
    if (n.name === "VariableDefinition" || n.name === "TypeDefinition") made[state.sliceDoc(n.from, n.to)] = true;
    else if (n.name === "VariableName") used.push([n.from, n.to]);
    else if (n.name === "JSXIdentifier" || n.name === "JSXMemberExpression") {
      if (n.node.parent && n.node.parent.name === "JSXAttribute") return false;
      var text = state.sliceDoc(n.from, n.to).split(".")[0];
      if (n.name === "JSXMemberExpression" || /^[A-Z]/.test(text)) used.push([n.from, n.from + text.length]);
      return false;
    }
  } });
  if (broken) return []; // while something is half typed, names mean nothing
  var said = Object.create(null);
  used.forEach(function (u) {
    var name = state.sliceDoc(u[0], u[1]);
    if (made[name] || said[name]) return;
    said[name] = true;
    out.push({ from: u[0], to: u[1], severity: "warning", message: L.unknown.replace("{0}", name) });
  });
  return out.slice(0, 20);
}

/** The syntax, read by the same compiler that will run the code. */
function syntaxError(text, lang) {
  if (!self.__sucrase) return null;
  try {
    self.__sucrase.transform(text, { transforms: lang === "ts" ? ["typescript", "imports"] : ["jsx", "imports"], jsxRuntime: "automatic", production: true, disableESTransforms: true });
    return null;
  } catch (e) {
    var at = /\((\d+):(\d+)\)/.exec(e.message || "");
    var bad = { severity: "error", message: String(e.message || e).replace(/^Error transforming [^:]*: /, "").replace(/\s*\(\d+:\d+\)/, "") };
    // The compiler can point at the start of the function the mistake is in;
    // the editor's own reading of the code points at the mistake.
    var tree = C.ensureSyntaxTree(view.state, view.state.doc.length, 400);
    var first = null;
    if (tree) tree.iterate({ enter: function (n) { if (first === null && n.type.isError) first = n.from; return first === null; } });
    if (first !== null) bad.from = first;
    else { bad.line = at ? Number(at[1]) : (e.loc && e.loc.line) || 1; bad.col = at ? Number(at[2]) : undefined; }
    return bad;
  }
}
var checkTimer = null;
function checkSoon(ms) {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(checkNow, ms);
}
function checkNow() {
  var d = docs[cur];
  if (!d || !opt.check || !isScript(d.lang) || d.readOnly) return;
  var bad = syntaxError(view.state.doc.toString(), d.lang);
  d.page = bad ? [bad] : opt.names ? unknownNames(view.state) : [];
  drawProblems();
  send({ t: "checked", id: cur, ok: !bad });
}

// ---------- one file ----------

var wrapping = new C.Compartment();
var comparing = new C.Compartment();
var searchSet = C.search({ createPanel: function () { return { dom: document.createElement("span") }; } });

/** What the phone's keyboard "corrects" and code must not have. */
var CURLY = { "\u201c": '"', "\u201d": '"', "\u201e": '"', "\u2018": "'", "\u2019": "'", "\u2014": "--", "\u2013": "--", "\u2026": "...", "\u00a0": " " };
var straight = C.EditorView.inputHandler.of(function (vw, from, to, text) {
  if (text.length > 2 || !/[\u201c\u201d\u201e\u2018\u2019\u2014\u2013\u2026\u00a0]/.test(text)) return false;
  var out = text.replace(/[\u201c\u201d\u201e\u2018\u2019\u2014\u2013\u2026\u00a0]/g, function (c) { return CURLY[c]; });
  var tr = out.length === 1 ? C.insertBracket(vw.state.update({ selection: { anchor: from, head: to } }).state, out) : null;
  if (tr && from === vw.state.selection.main.from && to === vw.state.selection.main.to) vw.dispatch(vw.state.update({ changes: tr.changes, selection: tr.selection, scrollIntoView: true, userEvent: "input.type" }));
  else vw.dispatch({ changes: { from: from, to: to, insert: out }, selection: { anchor: from + out.length }, scrollIntoView: true, userEvent: "input.type" });
  return true;
});
// Two spaces are two spaces, not a full stop.
var noFullStop = C.Prec.highest(C.EditorView.domEventHandlers({
  beforeinput: function (e, vw) {
    if (e.data !== ". ") return false;
    e.preventDefault();
    insert(" ");
    return true;
  }
}));

function extensions(d) {
  return [
    C.lineNumbers({ domEventHandlers: { click: function (vw, line) { vw.dispatch({ selection: { anchor: line.from, head: Math.min(vw.state.doc.length, line.to + 1) } }); vw.focus(); return true; } } }),
    C.codeFolding({ placeholderText: "\u2026" }),
    C.foldGutter({ openText: "\u2304", closedText: "\u203a" }),
    C.history({ minDepth: 400 }),
    C.EditorState.tabSize.of(2),
    C.indentUnit.of("  "),
    C.EditorState.allowMultipleSelections.of(false),
    C.EditorState.readOnly.of(!!d.readOnly),
    C.EditorView.editable.of(!d.readOnly),
    C.indentOnInput(),
    C.bracketMatching(),
    C.closeBrackets(),
    C.highlightActiveLine(),
    C.highlightActiveLineGutter(),
    C.highlightSelectionMatches({ minSelectionLength: 2, highlightWordAroundCursor: false }),
    C.syntaxHighlighting(colors),
    language(d.lang),
    searchSet,
    badField,
    straight,
    noFullStop,
    isolated,
    hanging,
    wrapping.of(opt.wrap ? C.EditorView.lineWrapping : []),
    comparing.of([]),
    C.EditorView.contentAttributes.of({ autocorrect: "off", autocapitalize: "off", spellcheck: "false", autocomplete: "off", "aria-label": L.code || "code", "data-gramm": "false" }),
    C.keymap.of([].concat(
      [{ key: "Mod-s", preventDefault: true, run: function () { send({ t: "ask", what: "save" }); return true; } },
       { key: "Mod-f", preventDefault: true, run: function () { openFind(); return true; } },
       { key: "Mod-Shift-f", preventDefault: true, run: function () { ask("searchAll"); return true; } },
       { key: "Mod-p", preventDefault: true, run: function () { send({ t: "ask", what: "files" }); return true; } },
       { key: "Mod-g", run: C.findNext, shift: C.findPrevious, preventDefault: true },
       { key: "Tab", run: function () { act("tab"); return true; }, shift: C.indentLess }],
      C.closeBracketsKeymap, C.defaultKeymap, C.historyKeymap, C.foldKeymap)),
    C.EditorView.updateListener.of(onUpdate)
  ];
}

function onUpdate(u) {
  if (u.docChanged) {
    var out = [];
    var mine = false;
    u.transactions.forEach(function (tr) { if (tr.docChanged && !tr.annotation(plain)) mine = true; });
    if (mine) {
      u.changes.iterChanges(function (fromA, toA, fromB, toB, ins) { out.push([fromA, toA, ins.toString()]); }, true);
      send({ t: "change", id: cur, changes: out, length: u.state.doc.length });
    }
    if (docs[cur]) docs[cur].page = [];
    checkSoon(600);
  }
  if (u.docChanged || u.selectionSet || u.focusChanged) infoSoon();
  if (u.focusChanged) onFocus();
}

/** Where the cursor is and what can be done there, once per frame. */
var infoWaits = false;
function infoSoon() {
  if (infoWaits) return;
  infoWaits = true;
  requestAnimationFrame(function () { infoWaits = false; info(); });
}
var RESERVED = /^(await|async|break|case|catch|class|const|continue|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|yield)$/;
function wordAt(state) {
  var head = state.selection.main.head;
  var line = state.doc.lineAt(head);
  var a = head - line.from;
  var b = a;
  while (a > 0 && /[\w$]/.test(line.text[a - 1])) a--;
  while (b < line.length && /[\w$]/.test(line.text[b])) b++;
  var text = line.text.slice(a, b);
  return { from: line.from + a, to: line.from + b, text: text, before: line.text.slice(a, head - line.from), line: line.text, name: /^[A-Za-z_$]/.test(text) && !RESERVED.test(text) };
}
function info() {
  if (!cur || !view) return;
  var s = view.state;
  var sel = s.selection.main;
  var line = s.doc.lineAt(sel.head);
  var w = wordAt(s);
  send({ t: "info", id: cur, line: line.number, col: sel.head - line.from + 1, pos: sel.head, selected: sel.to - sel.from,
    lines: s.doc.lines, word: w.text, undo: C.undoDepth(s) > 0, redo: C.redoDepth(s) > 0, focus: view.hasFocus,
    top: view.lineBlockAtHeight(Math.max(0, view.scrollDOM.scrollTop - view.documentPadding.top)).from });
  drawKeys();
  drawStrip();
  findCount();
}

// ---------- the keys above the keyboard ----------

var I = {
  undo: "M4 9h10a5 5 0 0 1 0 10h-4M4 9l4-4M4 9l4 4", redo: "M20 9H10a5 5 0 0 0 0 10h4M20 9l-4-4M20 9l-4 4",
  left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7", up: "M5 15l7-7 7 7", down: "M5 9l7 7 7-7",
  select: "M7 4v16M17 4v16M5 4h4M5 20h4M15 4h4M15 20h4M10 12h4", tab: "M4 12h11M11 8l4 4-4 4M20 6v12", hide: "M4 5h16v8H4zM8 9h8M9 17l3 3 3-3"
};
function icon(name) {
  var s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", I[name]);
  s.appendChild(p);
  return s;
}
/** A button that leaves the keyboard open. repeat: goes on while it is held. */
function button(cls, label, fn, repeat) {
  var b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.tabIndex = -1;
  b.setAttribute("aria-label", label);
  b.addEventListener("mousedown", function (e) { e.preventDefault(); });
  if (!repeat) {
    b.addEventListener("click", function () { fn(); });
    return b;
  }
  var timer = null;
  var stop = function () { clearTimeout(timer); timer = null; };
  b.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    if (b.disabled) return;
    fn();
    stop();
    var again = function () { fn(); timer = setTimeout(again, 55); };
    timer = setTimeout(again, 380);
  });
  ["pointerup", "pointercancel", "pointerleave"].forEach(function (n) { b.addEventListener(n, stop); });
  b.addEventListener("touchstart", function (e) { e.preventDefault(); }, { passive: false });
  // VoiceOver presses with a click that has no pointer before it.
  b.addEventListener("click", function (e) { if (e.detail === 0) fn(); });
  return b;
}
var acts = {};
function buildKeys() {
  var row = el("acts");
  row.textContent = "";
  [["undo", 1], ["redo", 1], ["left", 1], ["right", 1], ["up", 1], ["down", 1], ["select"], ["tab"], ["hide"]].forEach(function (k) {
    var b = button("key", L[k[0]] || k[0], function () { act(k[0]); }, !!k[1]);
    b.appendChild(icon(k[0]));
    acts[k[0]] = b;
    row.appendChild(b);
  });
}
var keysFor = null;
function drawKeys() {
  var d = docs[cur];
  if (!d) return;
  acts.undo.disabled = C.undoDepth(view.state) === 0;
  acts.redo.disabled = C.redoDepth(view.state) === 0;
  acts.select.className = selecting ? "key on" : "key";
  var set = KEYS[d.lang] || KEYS.js;
  if (keysFor === set) return;
  keysFor = set;
  var row = el("keys");
  row.textContent = "";
  set.split(" ").forEach(function (k) {
    var b = button("key", k, function () { typeKey(k); });
    b.textContent = k;
    row.appendChild(b);
  });
}

function insert(text) {
  var s = view.state.selection.main;
  view.dispatch({ changes: { from: s.from, to: s.to, insert: text }, selection: { anchor: s.from + text.length }, scrollIntoView: true, userEvent: "input.type" });
}
function typeKey(k) {
  var tr = k.length === 1 ? C.insertBracket(view.state, k) : null;
  if (tr) view.dispatch(tr);
  else insert(k);
  view.focus();
}
var MOVES = {
  left: [C.cursorCharLeft, C.selectCharLeft], right: [C.cursorCharRight, C.selectCharRight], up: [C.cursorLineUp, C.selectLineUp], down: [C.cursorLineDown, C.selectLineDown],
  start: [C.cursorLineBoundaryBackward, C.selectLineBoundaryBackward], end: [C.cursorLineBoundaryForward, C.selectLineBoundaryForward]
};
var RUN = {
  undo: C.undo, redo: C.redo, indent: C.indentMore, outdent: C.indentLess, comment: C.toggleComment, moveUp: C.moveLineUp, moveDown: C.moveLineDown,
  duplicate: C.copyLineDown, deleteLine: C.deleteLine, block: C.selectParentSyntax, line: C.selectLine, all: C.selectAll, fold: C.foldAll, unfold: C.unfoldAll,
  nextChange: C.goToNextChunk, prevChange: C.goToPreviousChunk
};
function act(name) {
  if (MOVES[name]) MOVES[name][selecting ? 1 : 0](view);
  else if (RUN[name]) RUN[name](view);
  else if (name === "select") { selecting = !selecting; drawKeys(); }
  else if (name === "tab") { if (view.state.selection.main.empty) insert("  "); else C.indentMore(view); }
  else if (name === "hide") { view.contentDOM.blur(); return; }
  else if (name === "word") { var w = wordAt(view.state); if (w.text) view.dispatch({ selection: { anchor: w.from, head: w.to } }); }
  else if (name === "copy" || name === "cut") {
    var s = view.state.selection.main;
    if (s.empty) return;
    send({ t: "ask", what: "copy", text: view.state.sliceDoc(s.from, s.to) });
    if (name === "cut") view.dispatch({ changes: { from: s.from, to: s.to }, scrollIntoView: true, userEvent: "delete.cut" });
  } else if (name === "find") return openFind();
  else if (name === "paste") send({ t: "ask", what: "paste" });
  else return ask(name);
  if (view.state.selection.main.empty === false && name !== "select" && !MOVES[name]) selecting = false;
  view.focus();
}
/** Something the app does with the word or the selection at the cursor. */
function ask(what) {
  var s = view.state.selection.main;
  var w = wordAt(view.state);
  send({ t: "ask", what: what, id: cur, word: w.text, line: w.line, pos: s.head, text: s.to - s.from < 300 ? view.state.sliceDoc(s.from, s.to) : "" });
}

/** Suggestions while a word is typed, actions for a selection, or what can be done at the cursor. */
var stripWas = "";
function drawStrip() {
  if (!view.hasFocus) return;
  var s = view.state.selection.main;
  var w = wordAt(view.state);
  var list = [];
  var add = function (name, label) { list.push({ name: name, label: label || L[name] }); };
  if (docs[cur].readOnly) add("find");
  else if (!s.empty) {
    ["copy", "cut", "paste"].forEach(function (n) { add(n); });
    // One name selected (two taps on it): where it is made, and used.
    if (opt.nav && w.name && view.state.sliceDoc(s.from, s.to) === w.text) ["definition", "usages"].forEach(function (n) { add(n); });
    ["block", "comment", "outdent", "indent", "find"].forEach(function (n) { add(n); });
  }
  else if (strip.length && strip.pos === s.head) strip.forEach(function (x) { list.push({ pick: x, label: x.label }); });
  else {
    var path = /(?:from|import|require\()\s*["'](\.[^"']*)["']/.exec(w.line);
    if (opt.nav && (path || w.name)) add("definition");
    if (opt.nav && w.name) add("usages");
    if (w.text) add("word");
    ["line", "block", "paste", "comment", "duplicate", "moveUp", "moveDown", "deleteLine"].forEach(function (n) { add(n); });
  }
  var sig = JSON.stringify(list);
  if (sig === stripWas) return;
  stripWas = sig;
  var row = el("strip");
  row.textContent = "";
  row.scrollLeft = 0;
  list.forEach(function (x) {
    var b = button(x.pick ? "chip code" : "chip", x.label, function () { if (x.pick) pick(x.pick); else act(x.name); });
    b.textContent = x.label;
    row.appendChild(b);
  });
}
function pick(x) {
  var head = view.state.selection.main.head;
  var more = (x.also || []).map(function (c) { return { from: c.at, insert: c.text }; });
  var from = head - (x.from || 0);
  var changes = view.state.changes([{ from: from, to: head, insert: x.insert }].concat(more));
  view.dispatch({ changes: changes, selection: { anchor: changes.mapPos(head, 1) - (x.back || 0) }, scrollIntoView: true, userEvent: "input.complete" });
  strip = [];
  view.focus();
}

function onFocus() {
  var on = !!view && view.hasFocus;
  ["strip", "acts", "keys"].forEach(function (id) { el(id).className = on ? (id === "acts" ? "bar on" : "bar on scroll") : "bar"; });
  if (!on) selecting = false;
  stripWas = "";
  send({ t: "focus", on: on || !!(document.activeElement && el("find").contains(document.activeElement)) });
}

// ---------- find and replace ----------

var found = { list: [], over: false };
var query = { search: "", replace: "", caseSensitive: false, wholeWord: false, regexp: false };
function openFind(text) {
  var s = view.state.selection.main;
  var t = text !== undefined ? text : !s.empty && s.to - s.from < 200 && view.state.sliceDoc(s.from, s.to).indexOf("\n") < 0 ? view.state.sliceDoc(s.from, s.to) : query.search;
  el("find").className = "bar on";
  C.openSearchPanel(view);
  el("q").value = t;
  el("q").focus();
  el("q").select();
  runQuery();
}
function closeFind() {
  el("find").className = "bar";
  C.closeSearchPanel(view);
  view.focus();
}
function buildFind() {
  var box = el("find");
  box.textContent = "";
  var row1 = document.createElement("div");
  var row2 = document.createElement("div");
  row1.className = row2.className = "row";
  var input = function (id, label) {
    var i = document.createElement("input");
    i.id = id;
    i.placeholder = label;
    ["autocorrect", "autocapitalize", "autocomplete"].forEach(function (a) { i.setAttribute(a, "off"); });
    i.spellcheck = false;
    i.enterKeyHint = "search";
    i.addEventListener("focus", function () { send({ t: "focus", on: true }); });
    i.addEventListener("blur", function () { setTimeout(onFocus, 0); });
    return i;
  };
  var q = input("q", L.find);
  var r = input("r", L.replaceWith);
  q.addEventListener("input", function () { q.value = q.value.replace(/[\u201c\u201d\u201e\u2018\u2019]/g, function (c) { return CURLY[c]; }); runQuery(); });
  r.addEventListener("input", function () { r.value = r.value.replace(/[\u201c\u201d\u201e\u2018\u2019]/g, function (c) { return CURLY[c]; }); runQuery(); });
  q.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (e.shiftKey) C.findPrevious(view); else C.findNext(view); } else if (e.key === "Escape") closeFind(); });
  var n = document.createElement("span");
  n.className = "n";
  n.id = "n";
  var arrow = function (name, label, fn) { var b = button("key", label, fn); b.appendChild(icon(name)); return b; };
  row1.append(q, n, arrow("up", L.previous, function () { C.findPrevious(view); }), arrow("down", L.next, function () { C.findNext(view); }));
  var close = button("key", L.close, closeFind);
  close.textContent = "\u2715";
  row1.append(close);
  var flag = function (key, text, label) {
    var b = button("key", label, function () { query[key] = !query[key]; b.className = query[key] ? "key on" : "key"; runQuery(); });
    b.textContent = text;
    return b;
  };
  var word = function (label, fn) { var b = button("word", label, fn); b.textContent = label; return b; };
  row2.append(r, word(L.replace, function () { if (!docs[cur].readOnly) C.replaceNext(view); }), word(L.replaceAll, function () { if (!docs[cur].readOnly) C.replaceAll(view); }));
  var row3 = document.createElement("div");
  row3.className = "row";
  row3.append(flag("caseSensitive", "Aa", L.matchCase), flag("wholeWord", "ab|", L.wholeWord), flag("regexp", ".*", L.regexp));
  if (opt.searchAll) { var all = word(L.inAllFiles, function () { send({ t: "ask", what: "searchAll", text: el("q").value }); }); all.style.marginLeft = "auto"; row3.append(all); }
  box.append(row1, row2, row3);
}
function theQuery() {
  return new C.SearchQuery({ search: query.search, replace: query.replace, caseSensitive: query.caseSensitive, wholeWord: query.wholeWord, regexp: query.regexp, literal: !query.regexp });
}
function runQuery() {
  query.search = el("q").value;
  query.replace = el("r").value;
  var sq = theQuery();
  el("q").className = query.search && !sq.valid ? "wrong" : "";
  view.dispatch({ effects: C.setSearchQuery.of(sq) });
  listFound();
  // The first match from the cursor on, without leaving the search box.
  if (found.list.length) {
    var from = view.state.selection.main.from;
    var m = found.list.find(function (x) { return x[0] >= from; }) || found.list[0];
    view.dispatch({ selection: { anchor: m[0], head: m[1] }, effects: C.EditorView.scrollIntoView(m[0], { y: "center" }) });
  }
  findCount();
}
var foundFor = null;
function listFound() {
  found = { list: [], over: false };
  foundFor = view.state.doc;
  var sq = theQuery();
  if (!query.search || !sq.valid) return;
  var c = sq.getCursor(view.state);
  for (var x = c.next(); !x.done; x = c.next()) {
    if (x.value.to > x.value.from) found.list.push([x.value.from, x.value.to]);
    if (found.list.length >= 5000) { found.over = true; break; }
  }
}
function findCount() {
  if (el("find").className !== "bar on") return;
  if (foundFor !== view.state.doc) listFound();
  var s = view.state.selection.main;
  var k = found.list.findIndex(function (x) { return x[0] === s.from && x[1] === s.to; });
  el("n").textContent = !query.search ? "" : (k + 1) + "/" + found.list.length + (found.over ? "+" : "");
}

// ---------- the parts of a file ----------

/** Functions, components, classes and big constants, for the "go to" list. */
function outline() {
  var state = view.state;
  var tree = C.ensureSyntaxTree(state, state.doc.length, 700) || C.syntaxTree(state);
  var out = [];
  var depth = 0;
  var put = function (from, name, kind) { if (out.length < 600) out.push({ name: name, kind: kind, line: state.doc.lineAt(from).number, depth: depth }); };
  tree.iterate({
    enter: function (n) {
      if (/^(FunctionDeclaration|ClassDeclaration|MethodDeclaration|FunctionDefinition|ClassDefinition)$/.test(n.name)) {
        var id = n.node.getChild("VariableDefinition") || n.node.getChild("PropertyDefinition") || n.node.getChild("VariableName");
        if (id) put(id.from, state.sliceDoc(id.from, id.to), /^Class/.test(n.name) ? "class" : "function");
      } else if (n.name === "VariableDeclaration") {
        for (var c = n.node.firstChild; c; c = c.nextSibling) {
          if (c.name !== "VariableDefinition") continue;
          var val = c.nextSibling;
          while (val && (val.name === "Equals" || val.name === "TypeAnnotation")) val = val.nextSibling;
          if (!val) continue;
          var body = state.sliceDoc(val.from, Math.min(val.to, val.from + 200));
          var fn = val.name === "ArrowFunction" || val.name === "FunctionExpression" || (val.name === "CallExpression" && /^(React\.)?(memo|forwardRef|useCallback)\b/.test(body));
          var many = state.doc.lineAt(val.to).number - state.doc.lineAt(val.from).number;
          if (fn || (depth === 0 && (many > 2 || /^[A-Z]/.test(state.sliceDoc(c.from, c.to))))) put(c.from, state.sliceDoc(c.from, c.to), fn ? "function" : "const");
        }
      }
      if (/^(Block|ClassBody|Body)$/.test(n.name)) depth++;
    },
    leave: function (n) { if (/^(Block|ClassBody|Body)$/.test(n.name)) depth--; }
  });
  if (!out.length) {
    // Other languages: by the way a line starts.
    for (var i = 1; i <= state.doc.lines && out.length < 300; i++) {
      var m = /^(\s*)(?:local\s+)?(?:async\s+)?(function|def|class)\s+([\w.:]+)|^(\s*)<(?:\w+)[^>]*\bid="([^"]+)"/.exec(state.doc.line(i).text);
      if (m) out.push({ name: m[3] || "#" + m[5], kind: m[2] === "class" ? "class" : "function", line: i, depth: Math.floor((m[1] || m[4] || "").length / 2) });
    }
  }
  return out;
}

// ---------- messages from the app ----------

function goTo(from, to, quiet) {
  var max = view.state.doc.length;
  from = Math.max(0, Math.min(from, max));
  to = Math.max(0, Math.min(to, max));
  view.dispatch({ selection: { anchor: from, head: to }, effects: C.EditorView.scrollIntoView(from, { y: "center" }) });
  if (!quiet) view.focus();
}
function keep() {
  if (!cur || !docs[cur]) return;
  docs[cur].state = view.state;
  docs[cur].snap = view.scrollSnapshot();
}
function show(id, m) {
  var d = docs[id];
  if (cur !== id) {
    keep();
    cur = id;
    view.setState(d.state);
    strip = [];
    keysFor = null;
    stripWas = "";
    found = { list: [], over: false };
    foundFor = null;
  }
  // A file kept from before may have older settings.
  view.dispatch({ effects: [wrapping.reconfigure(opt.wrap ? C.EditorView.lineWrapping : []), comparing.reconfigure(d.comparing ? compareSet(d) : [])].concat(d.snap && !(m && m.line) ? [d.snap] : []) });
  d.snap = null;
  el("find").className = "bar";
  if (m && m.line) goTo(offsetOf(view.state.doc, m.line, m.col), offsetOf(view.state.doc, m.line, (m.col || 1) + (m.len || 0)), true);
  else if (m && m.pos !== undefined && m.first) {
    var at = Math.min(m.pos, view.state.doc.length);
    view.dispatch({ selection: { anchor: at }, effects: C.EditorView.scrollIntoView(Math.min(m.top || 0, view.state.doc.length), { y: "start" }) });
  }
  drawProblems();
  checkSoon(250);
  info();
  onFocus();
}
function compareSet(d) {
  return C.unifiedMergeView({
    original: d.base, highlightChanges: true, gutter: false, syntaxHighlightDeletions: false, allowInlineDiffs: false,
    mergeControls: function (type, action) {
      var b = document.createElement("button");
      if (type === "accept") { b.style.display = "none"; return b; }
      b.className = "back";
      b.textContent = L.putBack;
      b.onmousedown = function (e) { e.preventDefault(); action(e); };
      return b;
    }
  });
}

var handlers = {
  init: function (m) {
    L = m.labels;
    Object.assign(opt, m.options);
    handlers.theme(m);
    buildKeys();
    buildFind();
    var prev = el("prevProblem");
    var next = el("nextProblem");
    prev.appendChild(icon("up"));
    next.appendChild(icon("down"));
    prev.onclick = function () { goProblem(-1); };
    next.onclick = function () { goProblem(1); };
    [prev, next].forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); }; });
    el("problem").querySelector(".say").onclick = function () { goProblem(0); };
    view = new C.EditorView({ parent: el("code"), state: C.EditorState.create({ doc: "" }) });
    size();
  },
  theme: function (m) {
    Object.keys(m.colors).forEach(function (k) { document.documentElement.style.setProperty("--" + k, m.colors[k]); });
    document.documentElement.style.colorScheme = m.dark ? "dark" : "light";
    document.documentElement.style.setProperty("--size", opt.size + "px");
  },
  /** Opens a file, or goes back to one that is open. first: with the place it was left at last time. */
  open: function (m) {
    if (!docs[m.id]) {
      var d = { lang: m.lang, readOnly: m.readOnly, base: m.base, host: [], page: [], comparing: false };
      d.state = C.EditorState.create({ doc: m.text, extensions: extensions(d) });
      docs[m.id] = d;
    }
    show(m.id, m);
    if (m.focus) view.focus();
  },
  close: function (m) {
    if (cur === m.id) { cur = null; view.setState(C.EditorState.create({ doc: "" })); el("problem").className = "bar"; onFocus(); }
    delete docs[m.id];
  },
  /** New text from the app (formatting, AI, replace in all files): one undo step, and the cursor stays by its text. */
  set: function (m) {
    var d = docs[m.id];
    if (!d) return;
    var state = cur === m.id ? view.state : d.state;
    var old = state.doc.toString();
    var next = m.text.replace(/\r\n?/g, "\n");
    if (old === next) return;
    var a = 0;
    var max = Math.min(old.length, next.length);
    while (a < max && old[a] === next[a]) a++;
    var b = 0;
    while (b < max - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
    var midA = old.slice(a, old.length - b);
    var midB = next.slice(a, next.length - b);
    var changes = midA.length + midB.length < 200000
      ? C.diff(midA, midB, { scanLimit: 300 }).map(function (c) { return { from: a + c.fromA, to: a + c.toA, insert: midB.slice(c.fromB, c.toB) }; })
      : [{ from: a, to: old.length - b, insert: midB }];
    var spec = { changes: changes, annotations: plain.of(true), userEvent: "input.app" };
    if (cur === m.id) view.dispatch(spec);
    else d.state = state.update(spec).state;
  },
  options: function (m) {
    Object.assign(opt, m.options);
    document.documentElement.style.setProperty("--size", opt.size + "px");
    if (cur) view.dispatch({ effects: wrapping.reconfigure(opt.wrap ? C.EditorView.lineWrapping : []) });
    view.requestMeasure();
  },
  problems: function (m) {
    if (!docs[m.id]) return;
    docs[m.id].host = m.list;
    if (cur === m.id) drawProblems();
  },
  check: function () { checkSoon(0); },
  strip: function (m) {
    strip = m.list || [];
    strip.pos = m.pos;
    drawStrip();
  },
  go: function (m) {
    var doc = view.state.doc;
    if (m.pos !== undefined) return goTo(m.pos, m.pos + (m.len || 0), m.quiet);
    var from = offsetOf(doc, m.line, m.col);
    goTo(from, from + (m.len || 0), m.quiet);
  },
  insert: function (m) { insert(m.text.replace(/\r\n?/g, "\n")); view.focus(); },
  act: function (m) { act(m.name); },
  find: function (m) { openFind(m.text); },
  compare: function (m) {
    var d = docs[cur];
    if (!d || d.base === undefined || d.base === null) return;
    d.comparing = m.on;
    view.dispatch({ effects: comparing.reconfigure(m.on ? compareSet(d) : []) });
    if (m.on) {
      var got = C.getChunks(view.state);
      var ch = got && got.chunks[0];
      if (ch) view.dispatch({ effects: C.EditorView.scrollIntoView(Math.min(ch.fromB, view.state.doc.length), { y: "center" }) });
    }
  },
  outline: function () { send({ t: "outline", id: cur, list: outline() }); },
  blur: function () { if (document.activeElement) document.activeElement.blur(); },
  focus: function () { view.focus(); },
  full: function (m) { var d = docs[m.id]; if (d) send({ t: "full", id: m.id, text: (cur === m.id ? view.state : d.state).doc.toString() }); },
  keyboard: function (m) { covered = m.height; size(); },
  state: function () { info(); }
};
self.__ed = function (text) {
  var m = typeof text === "string" ? JSON.parse(text) : text;
  try {
    if (handlers[m.t]) handlers[m.t](m);
  } catch (e) {
    send({ t: "error", message: m.t + ": " + (e && e.message || e), stack: String(e && e.stack || "").slice(0, 600) });
  }
};

// ---------- size: the keys always sit on the keyboard ----------

var covered = 0; // how much of this page the app says is under the keyboard
function size() {
  var full = self.innerHeight;
  var vv = self.visualViewport;
  var hidden = Math.max(covered, vv ? full - vv.height : 0);
  // A keyboard never covers everything: a number that says so is a mistake.
  if (hidden > full * 0.8) hidden = Math.min(covered, full * 0.8);
  var h = Math.round(full - Math.max(0, hidden));
  var was = el("app").style.height;
  el("app").style.height = h + "px";
  self.scrollTo(0, 0);
  if (was !== h + "px" && view && view.hasFocus) {
    requestAnimationFrame(function () { view.dispatch({ effects: C.EditorView.scrollIntoView(view.state.selection.main.head, { y: "nearest", yMargin: 24 }) }); });
  }
}
self.addEventListener("resize", size);
if (self.visualViewport) { self.visualViewport.addEventListener("resize", size); self.visualViewport.addEventListener("scroll", function () { self.scrollTo(0, 0); }); }
self.addEventListener("scroll", function () { if (self.scrollY || self.scrollX) self.scrollTo(0, 0); });

// Two fingers change the size of the letters.
var startSize = 13;
document.addEventListener("gesturestart", function (e) { e.preventDefault(); startSize = opt.size; }, { passive: false });
document.addEventListener("gesturechange", function (e) {
  e.preventDefault();
  var s = Math.max(9, Math.min(26, Math.round(startSize * e.scale * 2) / 2));
  if (s === opt.size) return;
  opt.size = s;
  document.documentElement.style.setProperty("--size", s + "px");
  view.requestMeasure();
}, { passive: false });
document.addEventListener("gestureend", function (e) { e.preventDefault(); if (opt.size !== startSize) send({ t: "size", size: opt.size }); }, { passive: false });

send({ t: "ready" });
})();
`;

/** Text changes as the page sends them, [from, to, new text] by place in the old text. */
export function applyChanges(text, changes) {
  let out = text;
  for (let i = changes.length - 1; i >= 0; i--) out = out.slice(0, changes[i][0]) + changes[i][2] + out.slice(changes[i][1]);
  return out;
}

/** The whole page. `library` is CodeMirror as text. */
export function surfaceHtml(library, bg) {
  // Inside a page, these two would end or hide the script; escaped, the code means the same.
  const script = (code) => `<script>${code.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--")}</script>`;
  return `<!doctype html><html dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>:root{--bg:${bg}}${SURFACE_CSS}</style></head><body><div id="app">
<div id="find" class="bar"></div>
<div id="code"></div>
<div id="problem" class="bar"><span class="dot"></span><span class="say"></span><span class="count"></span><button id="prevProblem" class="key"></button><button id="nextProblem" class="key"></button></div>
<div id="strip" class="bar scroll"></div>
<div id="acts" class="bar"></div>
<div id="keys" class="bar scroll"></div>
</div>${script(library)}${script(SURFACE_JS)}</body></html>`;
}
