import { zipSync, strToU8, strFromU8, unzipSync } from "fflate";
import { Cancelled, createClock, finish, spread } from "../pace.js";
import { namesInZip, unzipSteps } from "../unzip.js";

/** A clock where time passes only in the work. */
function slow() {
  let time = 0;
  const turns = [];
  const clock = createClock({ now: () => time, turn: (fn) => turns.push([time, fn]) && Promise.resolve().then(fn), slice: 8 });
  return { clock, turns, work: (ms) => (time += ms) };
}

describe("long work in pieces", () => {
  test("the screen gets its turn after every 8 ms of work, and not more often", async () => {
    const { clock, turns, work } = slow();
    function* job() {
      for (let i = 0; i < 100; i++) {
        work(1);
        yield;
      }
      return "done";
    }
    expect(await spread(job(), clock.pacer())).toBe("done");
    const gaps = turns.map(([at], i) => at - (turns[i - 1]?.[0] || 0));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(10);
    expect(turns.length).toBeGreaterThan(8);
    expect(turns.length).toBeLessThan(14);
  });
  test("two jobs share one turn", async () => {
    const { clock, turns, work } = slow();
    function* job() {
      for (let i = 0; i < 40; i++) {
        work(1);
        yield;
      }
    }
    await Promise.all([spread(job(), clock.pacer()), spread(job(), clock.pacer())]);
    const gaps = turns.map(([at], i) => at - (turns[i - 1]?.[0] || 0));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(10);
  });
  test("a stop is felt at the next piece", async () => {
    const { clock, work } = slow();
    const ctrl = new AbortController();
    let pieces = 0;
    function* job() {
      for (;;) {
        work(1);
        if (++pieces === 20) ctrl.abort();
        yield;
      }
    }
    await expect(spread(job(), clock.pacer(ctrl.signal))).rejects.toBeInstanceOf(Cancelled);
    expect(pieces).toBe(20);
  });
});

describe("opening a zip in pieces", () => {
  const big = new Uint8Array(300000).map((_, i) => (i * 7919) % 251);
  const files = { "a/one.js": strToU8("export const x = 1;"), "a/empty.txt": new Uint8Array(0), "a/עברית.js": strToU8("שלום"), "a/big.bin": big, "a/stored.txt": [strToU8("as it is"), { level: 0 }] };
  const zip = zipSync(files);
  test("the same files as fflate's own unzip", () => {
    expect(namesInZip(zip)).toEqual(Object.keys(unzipSync(zip)));
    expect(finish(unzipSteps(zip))).toEqual(unzipSync(zip));
  });
  test("only what is wanted, and it says how far it got", () => {
    const said = [];
    const work = unzipSteps(zip, (f) => /\.(js|bin)$/.test(f.name) && f.originalSize < 1e6);
    let r = work.next();
    for (; !r.done; r = work.next()) if (r.value) said.push(r.value);
    expect(Object.keys(r.value)).toEqual(["a/one.js", "a/עברית.js", "a/big.bin"]);
    expect(strFromU8(r.value["a/עברית.js"])).toBe("שלום");
    expect(said).toEqual([{ done: 1, left: 2 }, { done: 2, left: 1 }, { done: 3, left: 0 }]);
  });
  test("one that was cut is refused", () => {
    expect(() => finish(unzipSteps(zip.subarray(0, zip.length - 400)))).toThrow();
    const hole = zip.slice();
    hole.fill(255, 120, 2000);
    expect(() => finish(unzipSteps(hole))).toThrow();
  });
});
