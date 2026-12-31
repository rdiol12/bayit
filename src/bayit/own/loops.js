/**
 * Hermes, the phone's engine, keeps one place for a `let` or `const` for the
 * whole call of a function when it compiles code while the app runs (block
 * scoping is an engine flag that is off). So functions made in a loop all see
 * the last round's value:
 *   for (const x of [1, 2]) later.push(() => x);   // 2 and 2, not 1 and 2
 * A build does not meet this, Babel rewrites such loops. Here freshLoops()
 * does it for code that is compiled on the phone: a function made in a loop is
 * handed the variables of its round.
 *   later.push(((x) => () => x)(x));
 * A variable that changes after the function was made is kept in a small box,
 * a new one for every round, and the function is handed the box.
 *
 * Text is only added, and no lines: a line in an error is still the line in
 * the file. Going down the code uses plain loops, not forEach: Hermes lets
 * only a few built-in functions call each other in a row.
 *
 * @own-code 2 (see COMPILER in core.js)
 */
const { parse } = require("acorn");

const isFunction = (n) => n.type === "FunctionDeclaration" || n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression";
const isClass = (n) => n.type === "ClassDeclaration" || n.type === "ClassExpression";
const isLoop = (n) => /^(For|ForIn|ForOf|While|DoWhile)Statement$/.test(n.type);
const isForEach = (n) => n.type === "ForInStatement" || n.type === "ForOfStatement";

function children(node) {
  const out = [];
  for (const key in node) {
    if (key === "up") continue; // the way back, put in by readScopes
    const v = node[key];
    if (!v || typeof v !== "object") continue;
    // { a } has one name as both key and value: the value counts.
    if (key === "key" && node.shorthand) continue;
    if (Array.isArray(v)) out.push(...v.filter((x) => x && typeof x.type === "string"));
    else if (typeof v.type === "string") out.push(v);
  }
  return out;
}

/** The names a pattern makes. */
function namesIn(p, out = []) {
  if (!p) return out;
  if (p.type === "Identifier") out.push(p);
  else if (p.type === "ObjectPattern") p.properties.forEach((x) => namesIn(x.type === "RestElement" ? x.argument : x.value, out));
  else if (p.type === "ArrayPattern") p.elements.forEach((x) => namesIn(x, out));
  else if (p.type === "AssignmentPattern") namesIn(p.left, out);
  else if (p.type === "RestElement") namesIn(p.argument, out);
  return out;
}

/** Every variable, where it is made and used. */
function readScopes(tree) {
  const variables = [];
  const link = (n, parent) => {
    n.up = parent;
    for (const c of children(n)) link(c, n);
  };
  link(tree, null);
  const make = (scope, name, more) => {
    const had = scope.names.get(name);
    if (had) return had;
    const v = { name, scope, uses: [], ...more };
    scope.names.set(name, v);
    variables.push(v);
    return v;
  };
  const newScope = (node, up, fn) => ({ node, up, fn: fn || null, names: new Map() });
  const functionScope = (s) => {
    while (!s.fn) s = s.up;
    return s;
  };
  // First what every scope makes, then what is used: a use can come before its variable.
  const uses = [];
  const statements = (list, scope) => {
    for (const s of list) {
      if (s.type === "VariableDeclaration" && s.kind !== "var") for (const d of s.declarations) for (const id of namesIn(d.id)) make(scope, id.name, { kind: s.kind, id, made: d, declaration: s });
      else if (s.type === "FunctionDeclaration") make(scope, s.id.name, { kind: "function", id: s.id, made: s });
      else if (s.type === "ClassDeclaration") make(scope, s.id.name, { kind: "class", id: s.id, made: s });
    }
  };
  const visit = (n, scope) => {
    let inner = scope;
    if (n.type === "Program") {
      inner = newScope(n, null, n);
      statements(n.body, inner);
    } else if (isFunction(n)) {
      let around = scope;
      if (n.type === "FunctionExpression" && n.id) {
        around = newScope(n, scope);
        make(around, n.id.name, { kind: "own" });
      }
      inner = newScope(n, around, n);
      n.params.forEach((p) => namesIn(p).forEach((id) => make(inner, id.name, { kind: "param" })));
      if (n.body.type === "BlockStatement") statements(n.body.body, inner);
    } else if (isClass(n)) {
      inner = newScope(n, scope);
      if (n.id) make(inner, n.id.name, { kind: "own" });
    } else if (n.type === "BlockStatement" && !(n.up && isFunction(n.up))) {
      inner = newScope(n, scope);
      statements(n.body, inner);
    } else if (n.type === "StaticBlock") {
      inner = newScope(n, scope, n);
      statements(n.body, inner);
    } else if (n.type === "SwitchStatement") {
      inner = newScope(n, scope);
      n.cases.forEach((c) => statements(c.consequent, inner));
    } else if (n.type === "ForStatement") {
      inner = newScope(n, scope);
      if (n.init) statements([n.init], inner);
    } else if (isForEach(n)) {
      inner = newScope(n, scope);
      statements([n.left], inner);
    } else if (n.type === "CatchClause") {
      inner = newScope(n, scope);
      namesIn(n.param).forEach((id) => make(inner, id.name, { kind: "caught", id, made: n.param }));
    } else if (n.type === "VariableDeclaration" && n.kind === "var") {
      for (const d of n.declarations) for (const id of namesIn(d.id)) make(functionScope(scope), id.name, { kind: "var" });
    }
    if (n.type === "Identifier" && isUse(n)) uses.push([n, scope]);
    for (const c of children(n)) visit(c, inner);
  };
  visit(tree, null);
  for (const [id, from] of uses) {
    let s = from;
    while (s && !s.names.has(id.name)) s = s.up;
    if (s) s.names.get(id.name).uses.push(id);
  }
  return variables;
}

/** A name that means a variable, and not a property, a label or a key. */
function isUse(id) {
  const p = id.up;
  if (p.type === "MemberExpression") return p.object === id || p.computed;
  if (p.type === "Property" || p.type === "MethodDefinition" || p.type === "PropertyDefinition") return p.value === id || p.computed;
  if (/^(Labeled|Break|Continue)Statement$/.test(p.type) || p.type === "MetaProperty") return false;
  if ((isFunction(p) || isClass(p)) && p.id === id) return false;
  return true;
}

const parentFunction = (n) => {
  let p = n.up;
  while (p && !isFunction(p) && p.type !== "Program" && p.type !== "StaticBlock") p = p.up;
  return p;
};
/** Is this a place that gets a new value (x = 1, x++, [x] = list, for (x of list))? */
function isWrite(id) {
  let n = id;
  for (let p = n.up; p; n = p, p = p.up) {
    if (p.type === "AssignmentExpression" || p.type === "AssignmentPattern") {
      if (p.left !== n) return false;
      if (p.type === "AssignmentExpression") return true;
    } else if (p.type === "UpdateExpression") return true;
    else if (isForEach(p)) return p.left === n && p.left.type !== "VariableDeclaration";
    else if (!/^(Property|ObjectPattern|ArrayPattern|RestElement)$/.test(p.type)) return false;
    else if (p.type === "Property" && p.up.type !== "ObjectPattern") return false;
  }
  return false;
}
const within = (n, outer) => n.start >= outer.start && n.end <= outer.end;

/**
 * What to wrap so that a use in a function inside `home` keeps this round's
 * variable: the outermost function, or the class or object it is a part of.
 */
function closureOf(id, home) {
  let found = null;
  for (let n = id.up, below = id; n && n !== home; below = n, n = n.up) {
    if (isFunction(n) || (isClass(n) && below === n.body)) found = n;
  }
  const p = found && found.up;
  if (p && p.type === "Property" && p.value === found && (p.method || p.kind !== "init")) {
    const plain = p.method && !found.async && !found.generator && !some(found, (n) => n.type === "Super");
    return plain ? { node: found, method: true } : { node: p.up };
  }
  return found && { node: found };
}
function some(n, test, stop) {
  if (test(n)) return true;
  if (stop && stop(n)) return false;
  for (const c of children(n)) if (some(c, test, stop)) return true;
  return false;
}
/** await or yield can't go into the function that is put around a class or an object. */
const pauses = (n) => some(n, (x) => x.type === "AwaitExpression" || x.type === "YieldExpression", (x) => isFunction(x));

/** The same code, with a fresh variable for every round of a loop. Throws { loopLine } for the rare loop it can't do. */
function freshLoops(code) {
  if (!/\b(?:for|while|do)\b/.test(code)) return code;
  const tokens = [];
  let tree;
  try {
    tree = parse(code, { ecmaVersion: "latest", sourceType: "script", allowReturnOutsideFunction: true, onToken: tokens });
  } catch {
    return code; // the engine says what is wrong with it
  }
  const cannot = (node) => {
    throw Object.assign(new Error("a function made in a loop"), { loopLine: code.slice(0, node.start).split("\n").length });
  };

  const adds = [];
  // At one place: first what ends there, small things before big ones, then what starts there, big before small.
  const before = (node, text) => adds.push({ at: node.start, text, order: 1e9 - (node.end - node.start) });
  const after = (node, text) => adds.push({ at: node.end, text, order: node.end - node.start - 1e9 });
  const first = (block, text) => adds.push({ at: block.start + 1, text, order: 0 });
  let numbers = 0;
  let free = "$round";
  while (code.includes(free)) free += "$";

  const variables = readScopes(tree);
  const wraps = new Map(); // node -> { node, method, names }
  for (const v of variables) {
    if (!/^(let|const|class|function|caught)$/.test(v.kind)) continue;
    const at = v.scope.node;
    // In a loop, in the same function? A function's own top level is made anew by each call.
    if (isFunction(at) || at.type === "Program" || at.type === "StaticBlock") continue;
    const home = parentFunction(at);
    let loop = false;
    for (let n = at; n !== home; n = n.up) if (isLoop(n)) loop = true;
    if (!loop) continue;

    // A function or a class knows its own name inside.
    const uses = v.uses.filter((id) => !(v.kind === "function" && id !== v.id && within(id, v.made)));
    if (v.kind === "function" && v.uses.some((id) => id !== v.id && isWrite(id))) cannot(v.made);
    const closures = new Map();
    for (const id of uses) {
      const c = closureOf(id, home);
      if (c) closures.set(c.node, c);
    }
    if (!closures.size) continue;
    for (const c of closures.values()) {
      const w = wraps.get(c.node) || { ...c, names: [] };
      w.names.push(v.name);
      wraps.set(c.node, w);
    }

    const changes = uses.some((id) => id !== v.id && !(v.made && v.made.type === "VariableDeclarator" && within(id, v.made.id)) && isWrite(id));
    const head = at.type === "ForStatement" || isForEach(at) || v.kind === "caught";
    const whole = v.declaration || v.made; // up to here it does not have its value yet
    const soon = [...closures.keys()].some((n) => (head ? n.start < whole.end : n.start < whole.end && n !== v.made));
    if (!changes && !soon) continue;

    // ---- a box ----
    if (v.kind === "function" || v.kind === "class" || (head && soon)) cannot(v.made);
    const open = (id) => {
      const p = id.up;
      if ((p.type === "Property" && p.shorthand) || (p.type === "AssignmentPattern" && p.left === id && p.up.type === "Property" && p.up.shorthand)) before(id, `${v.name}:`);
      after(id, ".v");
    };
    const box = `${v.name}={v:${v.name}}`;
    if (!soon) {
      // It gets its value as before, and goes into the box right after.
      uses.filter((id) => !within(id, whole)).forEach(open);
      if (at.type === "ForStatement") {
        after(v.declaration.declarations[v.declaration.declarations.length - 1], `,${free}${++numbers}=(${box})`);
        // A new box before every next round.
        const next = `${v.name}={v:${v.name}.v}`;
        if (at.update) before(at.update, `${next},`);
        else if (at.nextAt === undefined) {
          at.nextAt = closingBracket(tokens, at.body.start);
          adds.push({ at: at.nextAt, text: next, order: 0 });
        } else adds.push({ at: at.nextAt, text: `,${next}`, order: 1 });
      } else if (head) {
        const body = at.body;
        if (body.type === "BlockStatement") first(body, `${box};`);
        else {
          before(body, `{${box};`);
          after(body, "}");
        }
      } else after(v.declaration, `;${box};`);
    } else {
      // A function is made before it has its value: the box is there from the start of the block.
      if (at.type !== "BlockStatement") cannot(v.made);
      first(at, `let ${v.name}={};`);
      uses.forEach(open);
      if (!v.made.filled) {
        v.made.filled = true;
        before(v.made, `${free}${++numbers}=(`);
        after(v.made, v.made.init ? ")" : "=void 0)");
        // { a, b } = …: the ones that need no box are variables of the block all the same.
        v.made.boxes = new Set();
      }
      v.made.boxes.add(v.name);
    }
  }
  if (!wraps.size) return code;

  for (const v of variables) {
    const boxes = v.made && v.made.boxes;
    if (boxes && v.declaration && !boxes.has(v.name) && namesIn(v.made.id).includes(v.id)) first(v.scope.node, `let ${v.name};`);
  }
  for (const { node, method, names } of wraps.values()) {
    const list = names.join(",");
    if (node.type === "FunctionDeclaration") {
      if (node.up.type !== "BlockStatement" && node.up.type !== "SwitchCase") cannot(node);
      if (variables.some((v) => v.made === node && v.uses.some((id) => id.start < node.start))) cannot(node);
      before(node, `let ${node.id.name}=((${list})=>`);
      after(node, `)(${list});`);
    } else if (node.type === "ClassDeclaration") {
      if (pauses(node)) cannot(node);
      before(node, `let ${node.id.name}=((${list})=>`);
      after(node, `)(${list});`);
    } else if (method) {
      // m(a) { … }  →  m:((x)=>function(a) { … })(x)
      before(node, `:((${list})=>function`);
      after(node, `)(${list})`);
    } else {
      const object = node.type === "ObjectExpression";
      if (!isFunction(node) && pauses(node)) cannot(node);
      before(node, `((${list})=>${object ? "(" : ""}`);
      after(node, `${object ? ")" : ""})(${list})`);
    }
  }

  adds.sort((a, b) => a.at - b.at || a.order - b.order);
  let out = "";
  let at = 0;
  for (const x of adds) {
    out += code.slice(at, x.at) + x.text;
    at = x.at;
  }
  return out + code.slice(at);
}

/** Where the ")" of a loop's head is. */
function closingBracket(tokens, before) {
  let found = 0;
  for (const t of tokens) {
    if (t.end > before) break;
    if (t.type.label === ")") found = t.start;
  }
  return found;
}

module.exports = { freshLoops };
