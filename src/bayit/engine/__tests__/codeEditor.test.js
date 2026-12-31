import { tokenize } from "../editor/codeTokens.js";
import { SURFACE_JS, applyChanges, surfaceHtml } from "../editor/surfacePage.js";
import {
  declarationIn, exportsOf, findDefinition, importEdit, importProblems, importsOf, matchFiles, projectSuggestions, exportIndex, replaceInFiles, searchFiles, searchPattern,
} from "../editor/codeNav.js";

const types = (code, lang) => tokenize(code, lang).filter((t) => t.text.trim()).map((t) => [t.text.trim(), t.type]);

describe("tokenize", () => {
  test("joins back to the same text", () => {
    const code = 'const a = "x\\"y"; // hi\n/* c */ return api.data.month.net * 1.5e3;';
    expect(tokenize(code).map((t) => t.text).join("")).toBe(code);
  });
  test("JavaScript kinds", () => {
    expect(types('const n = api.block("x", 2); // note')).toEqual([
      ["const", "keyword"], ["n", "plain"], ["=", "punct"], ["api", "plain"], [".", "punct"], ["block", "func"],
      ["(", "bracket"], ['"x"', "string"], [",", "punct"], ["2", "number"], [")", "bracket"], [";", "punct"], ["// note", "comment"],
    ]);
    expect(types("a.b")).toEqual([["a", "plain"], [".", "punct"], ["b", "prop"]]);
  });
  test("JSX tags, not less-than", () => {
    expect(types("return <View style={s}></View>")).toEqual(expect.arrayContaining([["View", "tag"]]));
    expect(types("a < b").find((t) => t[0] === "b")[1]).toBe("plain");
  });
  test("Python and Lua comments and keywords", () => {
    expect(types("def f(x):  # hi\n  return None", "python")).toEqual(expect.arrayContaining([["def", "keyword"], ["# hi", "comment"], ["None", "atom"]]));
    expect(types("local x = nil -- c", "lua")).toEqual(expect.arrayContaining([["local", "keyword"], ["-- c", "comment"], ["nil", "atom"]]));
  });
  test("HTML", () => {
    expect(types('<div class="a">hi</div>', "html")).toEqual(expect.arrayContaining([["div", "tag"], ["class", "attr"], ['"a"', "string"]]));
  });
});

describe("the page code is typed in", () => {
  test("its script can be read, and survives being put in a page", () => {
    expect(() => new Function(SURFACE_JS)).not.toThrow();
    expect(SURFACE_JS).not.toMatch(/`|\$\{/);
    const html = surfaceHtml('var a = "</script><!--";', "#000");
    expect(html).toContain('var a = "<\\/script><\\!--";');
    expect(html.match(/<script>/g)).toHaveLength(2);
  });
  test("changes are put in the app's copy", () => {
    expect(applyChanges("abcdef", [[0, 1, "X"], [3, 3, "--"], [5, 6, ""]])).toBe("Xbc--de");
    expect(applyChanges("", [[0, 0, "a\nb"]])).toBe("a\nb");
  });
});

const files = {
  "src/a.js": 'import React, { useState as use } from "react";\nimport Card, { size, big as large } from "./parts/card.js";\nimport * as nav from "./nav";\n\nexport default function A() {\n  const [open, setOpen] = use(size);\n  return large(open);\n}\n',
  "src/parts/card.js": 'export const size = 3;\nexport function big(x) {\n  return x;\n}\nconst Card = () => null;\nexport default Card;\nexport * from "../more.js";\n',
  "src/more.js": "export const { one, two: second } = {};\nexport class Thing {}\nconst inner = 1;\nexport { inner as outer };\n",
  "src/nav.js": "module.exports = { go, back: 1 };\n",
};
const project = {
  read: (p) => files[p] ?? null,
  resolve: (from, name) => {
    const at = new URL(name, `file:///${from}`).pathname.slice(1);
    return [at, `${at}.js`].find((p) => p in files) || null;
  },
  hasPackage: (n) => n === "react",
};

describe("moving between files", () => {
  test("imports", () => {
    expect(importsOf(files["src/a.js"]).map(({ from, def, star, names }) => [from, def, star, names.map((n) => `${n.imported}>${n.name}`).join()])).toEqual([
      ["react", "React", null, "useState>use"], ["./parts/card.js", "Card", null, "size>size,big>large"], ["./nav", null, "nav", ""],
    ]);
    expect(importsOf('const { a, b: c } = api.require("utils");')[0].names).toEqual([{ imported: "a", name: "a" }, { imported: "b", name: "c" }]);
    expect(importsOf('import "./setup.js";')[0].from).toBe("./setup.js");
  });
  test("exports", () => {
    expect(exportsOf(files["src/more.js"]).names.sort()).toEqual(["Thing", "one", "outer", "second"]);
    expect(exportsOf(files["src/nav.js"])).toMatchObject({ names: ["go", "back"], def: true, open: false });
    expect(exportsOf(files["src/parts/card.js"])).toMatchObject({ def: true, stars: ["../more.js"] });
  });
  test("where a name is made", () => {
    const from = (word, line = "") => findDefinition({ path: "src/a.js", text: files["src/a.js"], word, line }, project);
    expect(from("large")).toEqual({ path: "src/parts/card.js", line: 2, col: 17, len: 3 });
    expect(from("Card")).toMatchObject({ path: "src/parts/card.js", line: 5, len: 4 });
    expect(from("setOpen")).toMatchObject({ path: "src/a.js", line: 6 });
    expect(from("nav")).toMatchObject({ path: "src/nav.js", line: 1 });
    expect(from("", 'import x from "./more.js";')).toMatchObject({ path: "src/more.js" });
    expect(from("nothingLikeIt")).toBeNull();
    expect(declarationIn("  handler: () => 1,", "handler")).toBe(2);
  });
  test("a few letters find a file", () => {
    expect(matchFiles(Object.keys(files), "crd")).toEqual(["src/parts/card.js"]);
    expect(matchFiles(["x/abc.js", "x/b.js"], "b")).toEqual(["x/b.js", "x/abc.js"]);
  });
});

describe("mistakes in imports, before the code runs", () => {
  const wrong = (text) => importProblems("src/b.js", text, project).map((p) => `${p.line} ${p.kind} ${p.name}`);
  test("files, packages and names that aren't there", () => {
    expect(wrong('import { size, second, nope } from "./parts/card.js";\nimport x from "./gone.js";\nimport y from "lodash";\nimport z from "./more.js";')).toEqual([
      "1 name nope", "2 file ./gone.js", "3 package lodash", "4 default z",
    ]);
  });
  test("nothing to say about good ones", () => {
    expect(importProblems("src/a.js", files["src/a.js"], project)).toEqual([]);
  });
});

describe("search in all files", () => {
  test("where it is, and what is around it", () => {
    const r = searchFiles(files, "size");
    expect(r.count).toBe(3);
    expect(r.groups[1]).toEqual({ path: "src/parts/card.js", hits: [{ line: 1, col: 14, len: 4, text: "export const size = 3;", at: 13 }] });
    expect(searchFiles(files, "CARD", { caseSensitive: true }).count).toBe(0);
    expect(searchFiles(files, "big", { wholeWord: true }).groups).toHaveLength(2);
    expect(searchFiles(files, "a", {}, 5)).toMatchObject({ count: 5, more: true });
  });
  test("a pattern that can't be read is not a crash", () => {
    expect(searchPattern("(", { regexp: true })).toBeNull();
    expect(searchFiles(files, "(", { regexp: true }).count).toBe(0);
  });
  test("replace", () => {
    const r = replaceInFiles(files, "size", "$1 wide");
    expect(r.count).toBe(3);
    expect(r.files["src/parts/card.js"]).toContain("export const $1 wide = 3;");
    expect(replaceInFiles({ a: "x1 x2" }, "x(\\d)", "y$1", { regexp: true }).files.a).toBe("y1 y2");
  });
});

describe("suggestions in a project", () => {
  const index = exportIndex(files);
  const at = (text, path = "src/b.js") => projectSuggestions(path, text, text.length, { index, resolve: project.resolve });
  test("names of the file, nearest first", () => {
    expect(at("const total = 1;\nconst today = 2;\nto").map((s) => s.label).slice(0, 2)).toEqual(["today", "total"]);
  });
  test("a name from another file comes with its import", () => {
    const s = at("const x = 1;\nThin").find((x) => x.insert === "Thing");
    expect(s.also).toEqual([{ at: 0, text: 'import { Thing } from "./more.js";\n' }]);
    const text = 'import { one } from "./more.js";\nThin';
    expect(importEdit("src/b.js", text, "Thing", "src/more.js", project.resolve)).toEqual({ at: 12, text: ", Thing" });
  });
});
