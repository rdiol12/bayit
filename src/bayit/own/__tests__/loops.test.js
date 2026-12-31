/**
 * Functions made in a loop, in code that the phone compiles (loops.js). Hermes
 * can't run here, so asHermes() rewrites code to do what it does: one place
 * for a loop's variables in each call. (hermesc -dump-ir shows it: the scope
 * is made once, outside the loop, unless -Xes6-block-scoping is on.)
 */
const fs = require("fs");
const path = require("path");
const babel = { parse: require("@babel/parser").parse, traverse: require("@babel/traverse").default, generate: require("@babel/generator").default, types: require("@babel/types") };
const { freshLoops } = require("../loops.js");
const core = require("../core.js");
const build = require("../../../../scripts/own-code.js");

function asHermes(code) {
  const tree = babel.parse(code, { sourceType: "script", allowReturnOutsideFunction: true });
  const inLoops = [];
  const home = (p) => p.getFunctionParent()?.node;
  babel.traverse(tree, {
    VariableDeclaration(p) {
      if (p.node.kind !== "var" && p.findParent((q) => q.isLoop() && home(q) === home(p))) inLoops.push(p);
    },
  });
  let n = 0;
  for (const p of inLoops) for (const name of Object.keys(babel.types.getBindingIdentifiers(p.node))) p.scope.getBinding(name).scope.rename(name, `${name}$h${++n}`);
  for (const p of inLoops) {
    p.node.kind = "var";
    if (p.parentPath.isForXStatement({ left: p.node })) continue;
    for (const d of p.node.declarations) d.init = d.init || babel.types.unaryExpression("void", babel.types.numericLiteral(0));
  }
  return babel.generate(tree).code;
}
const run = (code) => {
  const out = [];
  new Function("out", code)(out);
  return out.map((f) => f());
};

const LOOPS = {
  "a list": "for (const x of [1, 2]) out.push(() => x)",
  "a count": "for (let i = 0; i < 3; i++) out.push(() => i)",
  "two counts, one brought back": "for (let i = 0, n = 4; i < n; i++) { out.push(() => [i, n]); if (i % 2) continue; i++; }",
  "no step in the head": "for (let i = 0; i < 3; ) { out.push(() => i); i++; }",
  "parts of an item": "for (const { a, b: [c] } of [{ a: 1, b: [2] }, { a: 3, b: [4] }]) out.push(() => ({ a, c }))",
  "an item that changes": "for (let x of [1, 2]) { x *= 2; out.push(() => x++); }",
  "a value that comes later": "for (const x of [1, 2]) { let y; out.push(() => y); y = x; }",
  "functions that call each other": "for (const x of [1, 2]) { const f = () => x + g(); const g = () => x * 10; out.push(f); }",
  "names made together": "for (const x of [1, 2]) { const { a, b } = { a: x, b: () => a }; out.push(b); }",
  "changed inside the function": "for (const x of [1, 2]) { let n = 0; const add = () => (n += x); add(); add(); out.push(() => n); }",
  "short names in an object": "for (const x of [1, 2]) { let y = 1; ({ y } = { y: x }); out.push(() => ({ x, y })); }",
  "methods and getters": "for (const x of [1, 2]) { const o = { get v() { return x; }, m(a) { return x + a; } }; out.push(() => [o.v, o.m(1)]); }",
  "a class": "for (const x of [1, 2]) { class A { q = x; static make() { return new A().q; } } out.push(() => A.make()); }",
  "a function that calls itself": "for (const x of [1, 2]) { function f(n) { return n ? f(n - 1) + x : 0; } out.push(() => f(3)); }",
  "loops in loops": "a: for (const x of [1, 2, 3]) for (let j = 0; j < 3; j++) { if (j === 2) continue a; out.push(() => [x, j]); }",
  while: "let k = 0; while (k < 3) { let x = k++, y = x * 2; out.push(() => x + y); y++; }",
  switch: "for (const x of [1, 2]) switch (x) { case 1: { let z = x; out.push(() => z); break; } default: { const z = -x; out.push(() => z); } }",
  "a caught error": "for (const x of [1, 2]) try { throw x; } catch (e) { out.push(() => e); }",
};

describe("functions made in a loop", () => {
  test.each(Object.entries(LOOPS))("%s", (_, code) => {
    const want = run(code);
    const fixed = freshLoops(code);
    expect(run(fixed)).toEqual(want);
    expect(run(asHermes(fixed))).toEqual(want);
    expect(fixed.split("\n")).toHaveLength(code.split("\n").length);
  });

  test("without it they would share the last round", () => {
    expect(run(asHermes(LOOPS["a list"]))).toEqual([2, 2]);
  });

  test("other code stays as it is", () => {
    for (const code of ["for (const x of list) use(x);", "while (next()) { let a = 1; a++; }", "const f = () => 1;", "for (const x of ) broken"]) expect(freshLoops(code)).toBe(code);
  });

  test("a loop it can't do is named, with its line", () => {
    expect(() => freshLoops("async () => {\n  for (const x of l) {\n    use({ get a() { return x; }, b: await x });\n  }\n}")).toThrow(expect.objectContaining({ loopLine: 3 }));
  });
});

describe("the compiler on the phone", () => {
  const text = core.cleanText(fs.readFileSync(path.join(__dirname, "../../engine/scripts/langs/runtimes.generated.js"), "utf8"));
  const { ts } = build.splitBulky(text, "LANG_RUNTIMES").value;
  const compilerFrom = (code) => {
    const scope = {};
    new Function("self", code)(scope);
    return scope.__sucrase.transform;
  };

  test("runs on Hermes, and gives what it gives elsewhere", () => {
    const options = { transforms: ["jsx", "imports"], jsxRuntime: "automatic", production: true };
    const code = fs.readFileSync(path.join(__dirname, "../OwnCode.js"), "utf8");
    expect(() => compilerFrom(asHermes(ts))(code, options)).toThrow(/strictCheck/);
    expect(compilerFrom(asHermes(freshLoops(ts)))(code, options).code).toBe(compilerFrom(ts)(code, options).code);
  });
});
