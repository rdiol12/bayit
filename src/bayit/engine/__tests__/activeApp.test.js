import { withOpened, drawOrder, setActiveAppId, activeAppId, onActiveApp } from "../activeApp.js";

describe("open apps", () => {
  it("puts the opened app last, once", () => {
    expect(withOpened([], "a")).toEqual(["a"]);
    expect(withOpened(["a", "b"], "a")).toEqual(["b", "a"]);
  });
  it("closes the built app used longest ago past the limit, never the salary app", () => {
    expect(withOpened(["a", "salary", "b", "c", "d"], "e")).toEqual(["salary", "b", "c", "d", "e"]);
    expect(withOpened(["salary", "a", "b", "c", "d"], "salary")).toEqual(["a", "b", "c", "d", "salary"]);
    expect(withOpened(["a", "b"], "c", 2)).toEqual(["b", "c"]);
  });
  it("remembers the app on screen", () => {
    setActiveAppId("x");
    expect(activeAppId()).toBe("x");
    setActiveAppId(undefined);
    expect(activeAppId()).toBe(null);
  });
  it("opening an app never moves the views of the others", () => {
    // Every way between a few apps: whoever stays open keeps its place among the rest.
    const visits = ["b", "salary", "b", "a", "salary", "c", "a", "b", "d", "e", "a", "c"];
    let ids = [];
    let drawn = [];
    for (const id of visits) {
      ids = withOpened(ids, id);
      const next = drawOrder(ids);
      expect([...next].sort()).toEqual([...ids].sort());
      const stayed = (list, other) => list.filter((x) => other.includes(x));
      expect(stayed(next, drawn)).toEqual(stayed(drawn, next));
      drawn = next;
    }
    expect(ids[ids.length - 1]).toBe("c"); // the switcher still goes by the last use
  });
  it("tells who listens after another app comes to the screen, once", async () => {
    const seen = [];
    const stop = onActiveApp(() => seen.push(activeAppId()));
    for (const id of ["a", "a", null, "b"]) {
      setActiveAppId(id);
      await Promise.resolve();
      await Promise.resolve();
    }
    stop();
    setActiveAppId("c");
    await Promise.resolve();
    expect(seen).toEqual(["a", null, "b"]);
  });
});
