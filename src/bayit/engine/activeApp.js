/**
 * Which app is on screen now. בית keeps several apps open at once (see
 * src/bayit/OpenApps.js): the ones in the background stay mounted but
 * hidden, so the phone's "back" and the edge swipe must reach only the app
 * on screen. null = the salary app or בית's home screen.
 */
import React from "react";

let active = null;
const watching = new Set();
export const setActiveAppId = (id) => {
  const next = id || null;
  if (next === active) return;
  active = next;
  // It is set while בית draws: who listens is told right after.
  Promise.resolve().then(() => watching.forEach((fn) => fn()));
};
export const activeAppId = () => active;
/** Calls fn after another app comes to the screen. Returns how to stop. */
export const onActiveApp = (fn) => {
  watching.add(fn);
  return () => {
    watching.delete(fn);
  };
};

let opener = null;
/** How בית brings an open app back to the screen (Bayit.js gives it). */
export const setAppOpener = (fn) => {
  opener = fn;
};
/** Brings an app back to the screen: its floating video was tapped. false when nothing can. */
export const bringApp = (id) => {
  if (!opener || !id) return false;
  opener(id);
  return true;
};

/** The id of the app a part is drawn in (MiniAppScreen provides it). */
export const AppIdContext = React.createContext(null);

/** How many apps the user built may stay open; opening one more closes the one used longest ago. */
export const MAX_OPEN_APPS = 4;

/**
 * The new list of open apps after `id` is opened: it moves to the end (the
 * most recent). Past `max` apps the user built, the one used longest ago
 * is closed. `keep` (the salary app) is never closed this way.
 */
export function withOpened(ids, id, max = MAX_OPEN_APPS, keep = "salary") {
  const next = ids.filter((x) => x !== id).concat(id);
  let extra = next.filter((x) => x !== keep).length - max;
  return extra > 0 ? next.filter((x) => x === keep || x === id || extra-- <= 0) : next;
}

/**
 * The open apps in the order they are drawn: always the same one, whichever
 * was used last. Going by the last use would move an app's views out of the
 * screen and in again each time another app is opened.
 */
export const drawOrder = (ids) => [...ids].sort();
