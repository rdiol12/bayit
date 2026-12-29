import { resolveClockStart } from "../clockStart.js";

const at = (h, m) => {
  const d = new Date(2026, 11, 29, 0, 0, 0, 0);
  d.setHours(h, m);
  return d;
};

describe("resolveClockStart", () => {
  const now = at(13, 30);

  it("keeps an earlier time today", () => {
    const r = resolveClockStart(at(8, 15), now);
    expect(r.getDate()).toBe(29);
    expect(r.getHours()).toBe(8);
    expect(r.getMinutes()).toBe(15);
    expect(r.getSeconds()).toBe(0);
  });

  it("moves a later time to yesterday", () => {
    const r = resolveClockStart(at(22, 0), now);
    expect(r.getDate()).toBe(28);
    expect(r.getHours()).toBe(22);
  });

  it("allows exactly now", () => {
    expect(resolveClockStart(at(13, 30), now).getDate()).toBe(29);
  });

  it("rejects a bad date", () => {
    expect(resolveClockStart(new Date("x"), now)).toBeNull();
    expect(resolveClockStart(null, now)).toBeNull();
  });
});
