/**
 * Long work that leaves the screen alive.
 *
 * All of Bayit's code runs on one thread, and while it works no tap is
 * answered. So long work is written as a generator that stops (`yield`) after
 * every small piece:
 *   finish(work())              runs it at once, where there is nobody to wait for
 *   await spread(work(), pace)  runs it in pieces, with the screen's turn between them
 * pace() is asked after every piece. It waits only when this turn has used its
 * time (SLICE), so many small pieces cost nothing extra. However many jobs run
 * together, they share one turn. Pure.
 */

/** Milliseconds of work before the screen gets its turn: half a frame. */
export const SLICE = 8;

/** The user stopped it. Never an error to show. */
export class Cancelled extends Error {
  constructor() {
    super("cancelled");
    this.cancelled = true;
  }
}
/** The network, not the thing that was asked for: worth another try as it is. */
export class Offline extends Error {
  constructor(message, status = 0) {
    super(message);
    this.offline = true;
    this.status = status;
  }
}
/** Errors that stop the whole job. Any other belongs to the one package it came from. */
export const stopsAll = (e) => !!(e && (e.cancelled || e.offline));

export function finish(work) {
  let r = work.next();
  while (!r.done) r = work.next();
  return r.value;
}
export async function spread(work, pace) {
  if (!pace) return finish(work);
  let r = work.next();
  while (!r.done) {
    const wait = pace();
    if (wait) await wait;
    r = work.next();
  }
  return r.value;
}

const clock = () => (globalThis.performance?.now ? globalThis.performance.now() : Date.now());

/**
 * One clock for all the work there is. pacer(signal) gives the pace() of one job:
 * it returns a promise when it is time to wait, null when not, and throws
 * Cancelled once the signal says so.
 */
export function createClock({ now = clock, turn = (fn) => setTimeout(fn, 0), slice = SLICE } = {}) {
  let until = -1; // when this turn's time is over; -1: nobody works in this turn
  let waiting = null;
  const rest = () => {
    if (!waiting) {
      waiting = new Promise((resolve) =>
        turn(() => {
          waiting = null;
          until = -1;
          resolve();
        }),
      );
    }
    return waiting;
  };
  return {
    pacer(signal) {
      const check = () => {
        if (signal?.aborted) throw new Cancelled();
      };
      const pace = () => {
        check();
        const at = now();
        // Work that came back from the network starts a turn of its own.
        if (until < 0 || at > until + 1000) until = at + slice;
        return at < until ? null : rest().then(check);
      };
      pace.check = check;
      return pace;
    },
  };
}
/** The phone has one thread, so all of Bayit shares one clock. */
export const sharedClock = createClock();
/** For work that a screen does for itself, outside the line of downloads. */
export const screenPace = sharedClock.pacer();
export const inPieces = (work) => spread(work, screenPace);
