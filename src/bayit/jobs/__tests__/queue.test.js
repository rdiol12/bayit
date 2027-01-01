import { createQueue, isLive, needsUser, shareOf } from "../queue.js";
import { Offline } from "../pace.js";

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/** Work that waits for a word from the test. */
function gate() {
  const g = { started: 0 };
  g.wait = new Promise((ok, no) => Object.assign(g, { ok, no }));
  return g;
}
const states = (q) => q.list().map((j) => `${j.title}:${j.state}`).sort();

describe("the line", () => {
  test("two run together, the others wait, the first asked goes first", async () => {
    const q = createQueue();
    const g = [gate(), gate(), gate(), gate()];
    const began = [];
    g.forEach((x, i) => q.add({ title: `${i}`, run: () => (began.push(i), x.wait) }));
    await tick();
    expect(states(q)).toEqual(["0:running", "1:running", "2:waiting", "3:waiting"]);
    g[1].ok({});
    await tick();
    expect(began).toEqual([0, 1, 2]);
    g.forEach((x) => x.ok({}));
    await tick();
    await tick();
    expect(states(q)).toEqual(["0:done", "1:done", "2:done", "3:done"]);
  });
  test("the same thing twice is one job, until it ended", async () => {
    const q = createQueue();
    const g = gate();
    const a = q.add({ key: "x", title: "x", run: () => g.wait });
    expect(q.add({ key: "x", title: "again", run: () => 1 })).toBe(a);
    g.ok({ value: 5 });
    expect(await q.result(a)).toEqual({ value: 5 });
    const b = q.add({ key: "x", title: "x", run: async () => ({}) });
    expect(b).not.toBe(a);
    expect(q.list()).toHaveLength(1);
  });
  test("progress: known, unknown, and a file inside a step", async () => {
    const q = createQueue();
    const g = gate();
    let ctx;
    q.add({ key: "x", run: (c) => ((ctx = c), g.wait) });
    await tick();
    ctx.stage("מוריד {0}", "a");
    ctx.progress(500, null, "bytes");
    expect(shareOf(q.get("x"))).toBe(null);
    ctx.progress(500, 1000, "bytes");
    expect(shareOf(q.get("x"))).toBe(0.5);
    ctx.stage("מתקין");
    expect(shareOf(q.get("x"))).toBe(null);
    ctx.file(1, 4);
    expect(shareOf(q.get("x"))).toBe(0.25);
    ctx.progress(1, 4, "count");
    expect(shareOf(q.get("x"))).toBe(0.25 + 0.25 / 4);
    g.ok({});
  });
  test("many messages about progress reach the screens a few times a second", async () => {
    const q = createQueue();
    const g = gate();
    let ctx;
    let told = 0;
    q.add({ key: "x", run: (c) => ((ctx = c), g.wait) });
    await tick();
    q.subscribe(() => told++);
    for (let i = 0; i < 1000; i++) ctx.progress(i, 1000, "bytes");
    expect(told).toBe(0);
    await tick(120);
    expect(told).toBe(1);
    expect(q.get("x").done).toBe(999);
    g.ok({});
  });
});

describe("stopping", () => {
  test("a running one: its signal says so, it leaves the list, and the next begins", async () => {
    const q = createQueue({ atOnce: 1 });
    let signal;
    const a = q.add({ key: "a", title: "a", run: (c) => ((signal = c.signal), new Promise((_, no) => c.signal.addEventListener("abort", () => no(new Error("late"))))) });
    q.add({ key: "b", title: "b", run: async () => ({}) });
    await tick();
    const end = q.result(a);
    expect(q.cancel(a)).toBe(true);
    expect(signal.aborted).toBe(true);
    expect(await end).toEqual({ cancelled: true });
    await tick();
    expect(states(q)).toEqual(["b:done"]);
  });
  test("once the change itself began there is no stop, and no second run", async () => {
    const q = createQueue();
    const g = gate();
    const a = q.add({ key: "a", run: (c) => c.commit(() => g.wait) });
    await tick();
    expect(q.cancel(a)).toBe(false);
    g.no(new Error("no room"));
    await tick();
    expect(q.get("a")).toMatchObject({ state: "failed", error: "no room" });
    expect(q.canRetry(q.get("a"))).toBe(false);
  });
  test("work that ends after it was stopped changes nothing", async () => {
    const q = createQueue();
    const g = gate();
    let changed = 0;
    const a = q.add({ key: "a", run: async (c) => (await g.wait, c.commit(() => void (changed += 1))) });
    await tick();
    q.cancel(a);
    g.ok();
    await tick();
    expect(changed).toBe(0);
    expect(q.list()).toEqual([]);
  });
});

describe("the network, and leaving Bayit", () => {
  test("no network while on the screen: failed, and can be tried again", async () => {
    const q = createQueue();
    let n = 0;
    q.add({ key: "a", run: async () => { if (n++ === 0) throw new Offline("no net"); return {}; } });
    await tick();
    expect(q.get("a")).toMatchObject({ state: "failed", error: "no net" });
    expect(q.canRetry(q.get("a"))).toBe(true);
    q.retry(q.get("a").id);
    await tick();
    expect(q.get("a").state).toBe("done");
  });
  test("cut because Bayit left the screen: it waits, and goes on by itself on return", async () => {
    const q = createQueue();
    const g = gate();
    let n = 0;
    q.add({ key: "a", run: () => (n++ === 0 ? g.wait : Promise.resolve({})) });
    await tick();
    q.setAway(true);
    g.no(new Offline("cut"));
    await tick();
    expect(q.get("a").state).toBe("paused");
    expect(isLive(q.get("a"))).toBe(true);
    q.setAway(false);
    await tick();
    expect(q.get("a").state).toBe("done");
    expect(n).toBe(2);
  });
  test("the cut is noticed only after coming back: the same", async () => {
    const q = createQueue();
    const g = gate();
    let n = 0;
    q.add({ key: "a", run: () => (n++ === 0 ? g.wait : Promise.resolve({})) });
    await tick();
    q.setAway(true);
    q.setAway(false);
    g.no(new Offline("cut"));
    await tick();
    await tick();
    expect(q.get("a").state).toBe("done");
  });
  test("a network that is really gone doesn't go round for ever", async () => {
    const q = createQueue();
    let n = 0;
    q.add({ key: "a", run: async () => { n++; q.setAway(true); q.setAway(false); throw new Offline("no net"); } });
    await tick(20);
    expect(q.get("a").state).toBe("failed");
    expect(n).toBe(6);
  });
});

describe("Bayit closed in the middle", () => {
  test("what ran says it stopped and can start again; finished ones stay; one-time work is gone", async () => {
    let saved = null;
    const save = (list) => (saved = JSON.parse(JSON.stringify(list)));
    const before = createQueue({ save });
    before.handle("get", { run: (c) => (c.args.quick ? Promise.resolve({ note: "ok", appId: "app1" }) : new Promise(() => {})) });
    before.add({ key: "a", title: "a", kind: "get", args: { n: 1 } });
    before.add({ key: "b", title: "b", kind: "get", args: { quick: true }, live: { big: "x" } });
    before.add({ key: "c", title: "c", run: () => new Promise(() => {}) });
    await tick();
    expect(JSON.stringify(saved)).not.toContain("big");

    const after = createQueue({ save });
    const ran = [];
    after.handle("get", { run: async (c) => void ran.push(c.args.n) });
    after.restore(saved);
    await tick();
    expect(states(after)).toEqual(["a:stopped", "b:done"]);
    expect(after.get("b")).toMatchObject({ note: "ok", appId: "app1" });
    expect(ran).toEqual([]); // nothing starts unasked
    expect(needsUser(after.get("a"))).toBe(true);
    after.retry(after.get("a").id);
    await tick();
    expect(ran).toEqual([1]);
    expect(after.get("a").state).toBe("done");
    after.clear();
    expect(saved).toEqual([]);
  });
  test("a broken or foreign list is not trusted", () => {
    const q = createQueue();
    q.handle("get", { run: async () => {} });
    q.restore(null);
    q.restore([null, 5, { id: 1 }, { id: "x", kind: "other", state: "running" }]);
    expect(q.list()).toEqual([]);
  });
});
