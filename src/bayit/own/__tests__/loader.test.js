/**
 * The script that runs before בית: which code it chooses, and that it goes
 * back by itself.
 */
const fs = require("fs");
const path = require("path");

const LOADER = fs.readFileSync(path.join(__dirname, "../loader.js"), "utf8").replace('"__STAMP__"', '"build1"');
const code = (body) => JSON.stringify({ modules: [{ id: 5, path: "src/a.js", needs: { "./b": 6 }, code: body }] });
const cur = (over) => ({ slot: "a", stamp: "build1", proven: false, tries: 0, label: "x", at: 1, ...over });

/** One launch: the loader, then a bundle where module 5 is built in. */
function launch(disk, { off = false, full = false, expo = true } = {}) {
  const modules = new Map();
  const root = {
    __d: (factory, id) => modules.has(id) || modules.set(id, { factory, exports: {} }),
    expo: expo
      ? { modules: { BayitOwn: { read: (n) => disk[n] ?? null, write: (n, t) => (full ? false : ((disk[n] = t), true)), remove: (n) => void delete disk[n], off: () => off } } }
      : undefined,
  };
  new Function("globalThis", LOADER)(root);
  const need = (id) => {
    const m = modules.get(id);
    if (!m.done) {
      m.done = true;
      const box = { exports: m.exports };
      m.factory(root, need, null, null, box, box.exports);
      m.exports = box.exports;
    }
    return m.exports;
  };
  root.__d((g, r, i, a, m) => void (m.exports = "built in"), 5);
  root.__d((g, r, i, a, m) => void (m.exports = "b"), 6);
  return { own: root.__bayitOwn, run: () => need(5) };
}

test("nothing changed, or no native part: the built-in code", () => {
  expect(launch({}).run()).toBe("built in");
  expect(launch({ "state.json": JSON.stringify({ cur: cur() }), "a.json": code("module.exports = 1") }, { expo: false }).run()).toBe("built in");
});

test("a changed file takes the place of the built-in one, and finds the others", () => {
  const disk = { "state.json": JSON.stringify({ cur: cur() }), "a.json": code('module.exports = "mine+" + require("./b")') };
  const l = launch(disk);
  expect(l.run()).toBe("mine+b");
  expect(l.own.running.slot).toBe("a");
  expect(JSON.parse(disk["state.json"]).cur.tries).toBe(1);
});

test("code that did not reach the first screen: the version before it, then the built-in code", () => {
  const disk = {
    "state.json": JSON.stringify({ cur: cur(), prev: cur({ slot: "b", proven: true, label: "old" }) }),
    "a.json": code('throw new Error("bad")'),
    "b.json": code('module.exports = "old"'),
  };
  expect(() => launch(disk).run()).toThrow("bad");
  const second = launch(disk);
  expect(second.run()).toBe("old");
  expect(second.own.failedNow).toBe(true);
  expect(second.own.failed.error).toMatchObject({ path: "src/a.js", message: "bad" });
  // It worked before, so it gets three launches in a row before it is given up.
  expect(launch(disk).run()).toBe("old");
  expect(launch(disk).run()).toBe("old");
  expect(launch(disk).run()).toBe("built in");
});

test("made for another build, turned off in Settings, or nothing can be written: the built-in code", () => {
  const files = (over) => ({ "state.json": JSON.stringify({ cur: cur(over) }), "a.json": code("module.exports = 1") });
  const other = launch(files({ stamp: "build0" }));
  expect([other.run(), other.own.stale]).toEqual(["built in", true]);
  expect(launch(files(), { off: true }).run()).toBe("built in");
  expect(launch(files(), { full: true }).run()).toBe("built in");
});

test("broken files on the phone never stop the launch", () => {
  expect(launch({ "state.json": "{" }).run()).toBe("built in");
  expect(launch({ "state.json": JSON.stringify({ cur: cur() }), "a.json": "[" }).run()).toBe("built in");
  expect(launch({ "state.json": JSON.stringify({ cur: cur() }) }).run()).toBe("built in");
});
