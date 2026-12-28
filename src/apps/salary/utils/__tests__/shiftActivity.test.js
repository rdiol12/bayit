import { buildShiftActivity } from "../widgetData.js";

describe("buildShiftActivity", () => {
  it("is null without a running shift", () => {
    expect(buildShiftActivity({ clockStart: null, todayHours: 3 })).toBeNull();
    expect(buildShiftActivity(null)).toBeNull();
  });

  it("counts only the running shift, not hours saved earlier today", () => {
    const a = buildShiftActivity(
      {
        clockStart: "2026-12-19T12:00:00.000Z",
        todayHours: 1.5,
        target: { met: false, reachAt: "2026-12-19T18:30:00.000Z" },
        alert: { hours: 9, at: "2026-12-19T19:30:00.000Z" },
      },
      "מסעדה",
    );
    expect(a).toEqual({
      jobName: "מסעדה",
      timerStart: "2026-12-19T12:00:00.000Z",
      clockStart: "2026-12-19T12:00:00.000Z",
      targetAt: "2026-12-19T18:30:00.000Z",
      alertHours: 9,
      alertAt: "2026-12-19T19:30:00.000Z",
    });
  });

  it("drops a target that is already met", () => {
    const a = buildShiftActivity({
      clockStart: "2026-12-19T12:00:00.000Z",
      todayHours: 0,
      target: { met: true, reachAt: null },
      alert: null,
    });
    expect(a.targetAt).toBeNull();
    expect(a.alertAt).toBeNull();
    expect(a.jobName).toBe("");
  });
});

describe("androidShiftNotification", () => {
  const { androidShiftNotification } = require("../widgetData.js");
  const now = new Date("2026-12-19T14:00:00.000Z");

  it("is null without a running shift", () => {
    expect(androidShiftNotification(null, now)).toBeNull();
  });

  it("counts the running shift and ends it through the widget's end link", () => {
    const n = androidShiftNotification(
      { jobName: "מסעדה", timerStart: "2026-12-19T12:00:00.000Z", targetAt: "2026-12-19T18:30:00.000Z" },
      now,
    );
    expect(n.appId).toBe("salary");
    expect(n.timerStart).toBe("2026-12-19T12:00:00.000Z");
    expect(n.timerEnd).toBeNull();
    expect(n.title).toContain("מסעדה");
    expect(n.subtitle).toMatch(/\d\d:\d\d/);
    expect(n.buttonLink).toBe("salarypro://shift?action=shift-end");
    expect(n.link).toBe("salarypro://app?id=salary");
  });

  it("leaves out a target that has passed", () => {
    const n = androidShiftNotification({ jobName: "", timerStart: "2026-12-19T12:00:00.000Z", targetAt: "2026-12-19T13:00:00.000Z" }, now);
    expect(n.subtitle).toBeNull();
    expect(n.title).not.toContain("·");
  });
});
