/**
 * Bayit's one line of downloads, installs and updates (queue.js), connected
 * to the phone: what is not finished is remembered when Bayit closes, and
 * iOS stopping Bayit's network in the background is not an error.
 *
 * iOS lets an app that left the screen run for a few seconds only. So work
 * goes on while the user is anywhere inside Bayit, waits while Bayit is in
 * the background, and goes on by itself on return. If iOS closed Bayit
 * meanwhile, the row says so and one tap starts it again. Nothing is changed
 * before all of it is here (ctx.commit), so the version that was there stays.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createQueue, isLive, needsUser } from "./queue.js";
import { forgetFiles, noRoomText, phoneIsFull } from "./download.js";

const KEY = "bayit.jobs";
let saving = null;
let latest = null;
/** Written one at a time; of those that wait only the last counts. */
const save = (list) => {
  latest = JSON.stringify(list);
  saving =
    saving ||
    (async () => {
      while (latest !== null) {
        const text = latest;
        latest = null;
        await AsyncStorage.setItem(KEY, text).catch(() => {});
      }
      saving = null;
    })();
};

export const jobs = createQueue({ save });

/** Apps in Bayit, as Bayit.js gives them: { get(id), add(app), change(id, app => app), open(id) }. */
let host = null;
export const setJobHost = (h) => void (host = h);
export const appsHost = () => host;

let ready = false;
/** Once, when Bayit starts. */
export function startJobs() {
  if (ready) return;
  ready = true;
  AsyncStorage.getItem(KEY)
    .then((text) => jobs.restore(JSON.parse(text || "[]")))
    .catch(() => {})
    .then(() => {
      // Files wait in the cache for a second try, and go when nobody needs them.
      let needed = true;
      const look = () => {
        const now = jobs.list().some((j) => isLive(j) || needsUser(j));
        if (needed && !now) forgetFiles();
        needed = now;
      };
      look();
      jobs.subscribe(look);
    });
  jobs.setAway(AppState.currentState === "background");
  AppState.addEventListener("change", (state) => {
    if (state === "background") jobs.setAway(true);
    else if (state === "active") jobs.setAway(false);
  });
}

/** Before anything is changed: is there room for it? */
export async function needRoom() {
  if (await phoneIsFull()) throw new Error(noRoomText());
}
/** Writing files: when it fails because the phone is full, that is what is said. */
export async function keepFiles(write) {
  try {
    return await write();
  } catch (e) {
    await needRoom();
    throw e;
  }
}

export const useJobs = () => useSyncExternalStore(jobs.subscribe, jobs.list);
export const useJob = (key) => useSyncExternalStore(jobs.subscribe, () => (key ? jobs.get(key) : null));
/** Calls onEnd({ value } | { error } | { cancelled }) when a job with this key ends while the screen is here. */
export function useJobEnd(key, onEnd) {
  const latest = useRef(onEnd);
  latest.current = onEnd;
  useEffect(() => {
    let here = true;
    let watched = null;
    const look = () => {
      const job = jobs.get(key);
      if (!isLive(job) || watched === job.id) return;
      watched = job.id;
      jobs.result(job.id).then((r) => {
        watched = null;
        if (here) latest.current(r);
      });
    };
    look();
    const off = jobs.subscribe(look);
    return () => {
      here = false;
      off();
    };
  }, [key]);
}
