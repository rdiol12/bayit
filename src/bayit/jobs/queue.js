/**
 * Everything that Bayit downloads, installs or updates, in one line.
 *
 * A job belongs to no screen: whoever starts it may close, and any screen can
 * show it (JobsScreen.js). A few run together and the others wait. This file
 * knows nothing of React or the phone; jobs.js connects it.
 *
 *   add({ key, title, emoji, color, icon, what, kind, args }) -> id
 *       kind: a handler made with handle(). Kept across a restart of Bayit.
 *   add({ key, title, ..., run }) -> id     one-time work; not kept
 *       With a key that is waiting or running, that job's id comes back.
 *   await result(id) -> { value } | { error } | { cancelled: true }
 *
 * run(ctx), and a handler's run(ctx):
 *   ctx.args, ctx.live   what add() was given (live: only in memory)
 *   ctx.signal           for fetch
 *   await ctx.pace()     the screen's turn (pace.js); throws when cancelled
 *   ctx.stage(text, ...) what it does now: Hebrew, as for t()
 *   ctx.progress(done, total, "bytes" | "count")   total null: not known, and then no percent is shown
 *   ctx.file(done, total)   bytes of the one file that comes now
 *   ctx.look({ title, emoji, color })   when its name is known only now
 *   await ctx.commit(fn) the one step that changes something. After it began
 *                        there is no cancel, and a second try never repeats it,
 *                        unless the handler (or add()) says again: true.
 * It returns { note, warn, appId, open, value }: words for the row (warn: a part
 * of it didn't work), the app that its
 * button opens (or open: { label, run }), and what result() gives.
 *
 * States: waiting, running, paused (goes on by itself when Bayit is back on
 * the screen), done, failed, stopped (Bayit closed in the middle).
 */
import { Cancelled, sharedClock } from "./pace.js";

const LIVE = ["waiting", "running", "paused"];
export const isLive = (job) => !!job && LIVE.includes(job.state);
/** Something for the user to look at: it failed, or stopped in the middle. */
export const needsUser = (job) => !!job && (job.state === "failed" || job.state === "stopped");
/** 0 to 1, or null when it isn't known. With a count of things, the file that comes now is a part of the next one. */
export const shareOf = (job) => {
  const part = (p) => (p?.total > 0 ? Math.max(0, Math.min(1, p.done / p.total)) : null);
  const all = part(job);
  const file = part(job?.file);
  if (all === null) return file;
  return job.unit === "count" && file !== null ? Math.min(1, all + file / job.total) : all;
};
const NOTHING = { stage: null, done: 0, total: null, unit: null, file: null };

const KEPT = 40; // finished ones in the list
const TELL_EVERY = 100; // ms between two messages about progress

export function createQueue({ atOnce = 2, now = Date.now, work = sharedClock, save = () => {}, explain = (e) => String(e?.message || e) } = {}) {
  const handlers = {};
  const inside = new Map(); // id -> { run, live, ctrl, waiters, committed, tries }
  const listeners = new Set();
  let list = []; // newest first; every change makes new objects, so screens can compare
  let seq = 0;
  let away = false;
  let wentAway = 0; // how many times Bayit left the screen
  let telling = null;

  const tell = () => {
    clearTimeout(telling);
    telling = null;
    for (const fn of [...listeners]) fn();
  };
  const tellSoon = () => {
    if (!telling) telling = setTimeout(tell, TELL_EVERY);
  };
  /** What is written to the phone: never what lives only in memory. */
  const toSave = () =>
    list
      .filter((j) => j.kind && handlers[j.kind]?.resumable !== false)
      .map(({ open, done, total, unit, stage, file, ...j }) => j);
  const set = (id, patch, { quiet = false, keep = false } = {}) => {
    list = list.map((j) => (j.id === id ? { ...j, ...patch } : j));
    if (quiet) tellSoon();
    else tell();
    if (keep) save(toSave());
  };
  const get = (id) => list.find((j) => j.id === id) || null;
  const trim = () => {
    let n = 0;
    list = list.filter((j) => isLive(j) || ++n <= KEPT);
    for (const id of [...inside.keys()]) if (!get(id)) inside.delete(id);
  };

  const end = (id, patch, answer) => {
    const mine = inside.get(id);
    set(id, { ...NOTHING, endedAt: now(), ...patch }, { keep: true });
    const waiters = mine?.waiters || [];
    if (mine) mine.waiters = [];
    waiters.forEach((fn) => fn(answer));
    next();
  };

  const start = async (job) => {
    const { id } = job;
    const mine = inside.get(id);
    const handler = mine.run ? { run: mine.run } : handlers[job.kind];
    const ctrl = (mine.ctrl = new AbortController());
    const left = wentAway;
    mine.tries += 1;
    set(id, { state: "running", error: null, note: null, ...NOTHING }, { keep: true });
    const pace = work.pacer(ctrl.signal);
    const ctx = {
      id,
      args: job.args || {},
      live: mine.live,
      retried: !!mine.retried, // the user asked for it again, maybe much later
      signal: ctrl.signal,
      pace,
      check: pace.check,
      stage: (text, ...args) => set(id, { ...NOTHING, stage: [text, ...args] }, { quiet: true }),
      progress: (done, total = null, unit = "count") => set(id, { done, total, unit }, { quiet: true }),
      file: (done, total = null) => set(id, { file: { done, total } }, { quiet: true }),
      look: (what) => set(id, what, { keep: true }),
      commit: async (fn) => {
        pace.check();
        mine.committed = true;
        set(id, { final: true });
        return fn();
      },
    };
    try {
      if (!handler) throw new Error(`no handler: ${job.kind}`);
      // A step later, so that whoever added it is done first.
      await Promise.resolve();
      const r = (await handler.run(ctx)) || {};
      if (!mine.committed) pace.check();
      mine.live = null;
      end(id, { state: "done", note: r.note || null, warn: !!r.warn, open: r.open || null, appId: r.appId || null, final: false }, { value: r.value });
    } catch (e) {
      if (ctrl.signal.aborted && !mine.committed) return; // cancel() said the rest
      // iOS cuts the network of an app that isn't on the screen: that is no fault to show.
      if (!mine.committed && e?.offline && (away || wentAway !== left) && mine.tries < 6) {
        set(id, { state: "paused", ...NOTHING }, { keep: true });
        return next();
      }
      end(id, { state: "failed", error: explain(e), final: false }, { error: e });
    }
  };

  function next() {
    if (!away) for (const j of list) if (j.state === "paused") set(j.id, { state: "waiting" });
    let free = atOnce - list.filter((j) => j.state === "running").length;
    // The one that was asked for first goes first.
    for (const j of [...list].reverse()) {
      if (free <= 0) break;
      if (j.state !== "waiting") continue;
      free -= 1;
      start(j);
    }
  }

  return {
    handle(kind, handler) {
      handlers[kind] = handler;
    },
    add({ key, title = "", emoji = null, color = null, icon = null, what = "add", kind = null, args = null, live = null, run = null, again = false }) {
      const same = key && list.find((j) => j.key === key && isLive(j));
      if (same) return same.id;
      const id = `${now().toString(36)}-${++seq}`;
      inside.set(id, { run, live, again, ctrl: null, waiters: [], committed: false, tries: 0 });
      const job = { id, key: key || id, title, emoji, color, icon, what, kind: run ? null : kind, args, state: "waiting", ...NOTHING, note: null, error: null, final: false, at: now() };
      // The same thing again: its old row makes room.
      list = [job, ...list.filter((j) => j.key !== job.key)];
      trim();
      tell();
      save(toSave());
      next();
      return id;
    },
    cancel(id) {
      const j = get(id);
      if (!isLive(j) || j.final) return false;
      inside.get(id)?.ctrl?.abort();
      const waiters = inside.get(id)?.waiters || [];
      inside.delete(id);
      list = list.filter((x) => x.id !== id);
      tell();
      save(toSave());
      waiters.forEach((fn) => fn({ cancelled: true }));
      next();
      return true;
    },
    /** Can it be tried again? Not when what it was given is gone. */
    canRetry: (j) => needsUser(j) && (!!inside.get(j.id)?.run || !!handlers[j.kind]) && (!inside.get(j.id)?.committed || inside.get(j.id).again || !!handlers[j.kind]?.again),
    retry(id) {
      const j = get(id);
      if (!this.canRetry(j)) return;
      if (!inside.has(id)) inside.set(id, { run: null, live: null, ctrl: null, waiters: [], committed: false, tries: 0 });
      Object.assign(inside.get(id), { tries: 0, committed: false, retried: true });
      set(id, { state: "waiting", error: null }, { keep: true });
      next();
    },
    /** Takes finished rows off the list: one, or all of them. */
    clear(id = null) {
      list = list.filter((j) => isLive(j) || (id ? j.id !== id : false));
      trim();
      tell();
      save(toSave());
    },
    /** The user saw the list: nothing is new any more. */
    seen() {
      if (!list.some((j) => !isLive(j) && !j.seen)) return;
      list = list.map((j) => (isLive(j) || j.seen ? j : { ...j, seen: true }));
      tell();
      save(toSave());
    },
    result(id) {
      const j = get(id);
      const mine = inside.get(id);
      if (!j || !mine || !isLive(j)) return Promise.resolve({ error: new Cancelled(), cancelled: true });
      return new Promise((resolve) => mine.waiters.push(resolve));
    },
    /** What was saved the last time Bayit was open. Nothing starts by itself. */
    restore(saved) {
      const old = (Array.isArray(saved) ? saved : [])
        .filter((j) => j && typeof j === "object" && typeof j.id === "string" && handlers[j.kind] && !list.some((x) => x.id === j.id || x.key === j.key))
        .map((j) => ({ ...j, ...NOTHING, final: false, ...(isLive(j) ? { state: "stopped", endedAt: now() } : {}) }));
      if (!old.length) return;
      list = [...list, ...old];
      trim();
      tell();
      save(toSave());
    },
    /** Bayit left the screen, or is back on it. */
    setAway(is) {
      if (is === away) return;
      away = is;
      if (is) wentAway += 1;
      else next();
    },
    list: () => list,
    get: (key) => list.find((j) => j.key === key) || null,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
