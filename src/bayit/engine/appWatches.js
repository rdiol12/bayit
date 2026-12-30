/**
 * "Push" with no server of our own: an app asks בית to look at an address
 * on the internet now and then (api.notifications.watch), and when what it
 * finds there changes, בית shows the app's own notification.
 *
 * The phone wakes בית in the background for this (the same background task
 * as the "background" scripts: iOS decides when, at least 15 minutes apart).
 * בית does the looking itself, without starting the app, so it works when
 * the app (and בית) are closed. Only for apps the user allowed both the
 * internet and notifications. בית itself still talks to no server.
 *
 *   api.notifications.watch({
 *     id: "price",
 *     url: "https://api.example.com/price.json",
 *     field: "data.price",          // a value in the JSON (or the whole page)
 *     every: 30,                    // minutes, at least 15
 *     title: "המחיר השתנה",
 *     body: "עכשיו {{value}}",      // {{value}}, {{old}}
 *   })
 *
 * What is new in a list, instead of "something changed": `field` is where the
 * list is, and newItems says what makes an item (its own id, and which items
 * count). Only an item not seen before notifies, with its own fields:
 *
 *   api.notifications.watch({
 *     id: "orders", url: "https://api.example.com/orders", field: "list",
 *     headers: { Authorization: "Bearer {{secret:token}}" },   // from api.secrets
 *     newItems: { id: "key", where: { state: "open" } },
 *     title: "הזמנה חדשה", body: "{{name}}",                   // any field of the item, {{count}}
 *   })
 *
 * A sign-in in `headers` is written as {{secret:name}}: only the name is kept
 * with the watch, and the value is read from the phone's secure storage for
 * each look.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { t } from "../../shared/i18n";
import { fillSecrets, readSecrets, usesSecrets } from "./appSecrets.js";
import { cleanHeaders } from "./react/mediaSource.js";

const KEY = "app_watches";
export const MAX_WATCHES = 10;
export const MIN_EVERY = 15;
const FETCH_MS = 15000;
const MAX_TEXT = 512 * 1024;

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const short = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** A watch, checked. Throws on a bad address or id. Pure. */
export function cleanWatch(o) {
  if (!isObject(o)) throw new Error(t("חסר מה לבדוק"));
  const id = String(o.id ?? "").trim();
  if (!/^[\w\-.]{1,40}$/.test(id)) throw new Error(t("מזהה לא תקין: {0}", id.slice(0, 40)));
  const url = String(o.url || "");
  if (!/^https?:\/\/[^\s]+$/i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", url.slice(0, 80)));
  const every = Math.min(Math.max(Math.round(Number(o.every) || 60), MIN_EVERY), 24 * 60);
  const field = o.field == null ? "" : short(o.field, 120);
  const headers = cleanHeaders(o.headers);
  if (Object.keys(headers).length && !/^https:/i.test(url)) throw new Error(t("כתובת לא תקינה: {0}", url.slice(0, 80)));
  const newItems = o.newItems == null ? null : cleanNewItems(o.newItems);
  return {
    id,
    url,
    every,
    field,
    title: short(o.title, 60) || t("משהו השתנה"),
    body: short(o.body, 160) || "{{value}}",
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(newItems ? { newItems } : {}),
  };
}

/** { id: the item's own id, where: { field: value } }, checked. Pure. */
function cleanNewItems(o) {
  if (!isObject(o)) throw new Error(t("חסר מה לבדוק"));
  const where = {};
  for (const [k, v] of Object.entries(isObject(o.where) ? o.where : {}).slice(0, 5)) {
    if (["string", "number", "boolean"].includes(typeof v)) where[short(k, 60)] = v;
  }
  return { id: short(o.id, 60) || "id", where };
}

/** A value inside JSON by a path like "data.items.0.price". Pure. */
export function valueAt(json, path) {
  if (!path) return json;
  let v = json;
  for (const part of String(path).split(".")) {
    if (v == null) return undefined;
    v = v[/^\d+$/.test(part) ? Number(part) : part];
  }
  return v;
}

/** A short fingerprint of a text (to notice a change without keeping the page). Pure. */
export function fingerprint(text) {
  let h = 5381;
  const s = String(text);
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `#${(h >>> 0).toString(36)}:${s.length}`;
}

/** What one look found: { value, shown } where shown is what {{value}} becomes. Pure. */
export function readWatch(watch, text) {
  if (!watch.field) return { value: fingerprint(text), shown: short(text, 80) };
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    return { value: fingerprint(text), shown: short(text, 80) };
  }
  const v = valueAt(json, watch.field);
  const shown = typeof v === "object" ? short(JSON.stringify(v), 80) : short(v, 80);
  return { value: JSON.stringify(v ?? null), shown };
}

// How many items of a list a watch remembers.
const MAX_SEEN = 200;

/** stepWatch for a watch with newItems: only an item not seen before notifies. Pure. */
function stepItems(watch, text, now) {
  let list;
  try {
    list = valueAt(JSON.parse(text), watch.field);
  } catch {}
  // Not the answer that was asked for (a server's error page): as if it wasn't looked at.
  if (!Array.isArray(list)) return { next: { ...watch, lastAt: now }, notify: null };
  const { id, where } = watch.newItems;
  const items = list.filter((x) => isObject(x) && x[id] != null && Object.entries(where).every(([k, v]) => x[k] === v)).slice(0, MAX_SEEN);
  const next = { ...watch, last: JSON.stringify(items.map((x) => String(x[id]))), lastShown: String(items.length), lastAt: now };
  if (watch.last === undefined) return { next, notify: null };
  const seen = new Set(JSON.parse(watch.last));
  const fresh = items.filter((x) => !seen.has(String(x[id])));
  if (!fresh.length) return { next, notify: null };
  const fill = (s) =>
    s.replace(/\{\{\s*([\w-]{1,40})\s*\}\}/g, (_, k) => (k === "count" || k === "value" ? String(fresh.length) : isObject(fresh[0][k]) ? "" : short(fresh[0][k], 80)));
  return { next, notify: { title: fill(watch.title), body: fill(watch.body) } };
}

/**
 * The next state of a watch after a look, and the notification to show (or
 * null). The first look only remembers. Pure.
 */
export function stepWatch(watch, text, now = Date.now()) {
  if (watch.newItems) return stepItems(watch, text, now);
  const { value, shown } = readWatch(watch, text);
  const next = { ...watch, last: value, lastShown: shown, lastAt: now };
  if (watch.last === undefined || watch.last === value) return { next, notify: null };
  const fill = (s) => s.replace(/\{\{\s*value\s*\}\}/g, shown).replace(/\{\{\s*old\s*\}\}/g, watch.lastShown ?? "");
  return { next, notify: { title: fill(watch.title), body: fill(watch.body) } };
}

/** True when a watch should be looked at now. Pure. */
export const isDue = (watch, now = Date.now()) => watch.lastAt == null || now - watch.lastAt >= watch.every * 60 * 1000 - 60 * 1000;

async function readAll() {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(KEY)) || "{}");
    return isObject(all) ? all : {};
  } catch {
    return {};
  }
}
const writeAll = (all) => AsyncStorage.setItem(KEY, JSON.stringify(all));

/** True when some app has a watch (so the background task is wanted). */
export async function hasWatches() {
  const all = await readAll();
  return Object.values(all).some((x) => Array.isArray(x?.list) && x.list.length);
}

/** Forgets every watch of an app (when it is deleted, or its permissions are taken back). */
export async function removeAppWatches(appId) {
  const all = await readAll();
  if (!all[appId]) return;
  delete all[appId];
  await writeAll(all);
}

/** A watch's headers with the app's secrets filled in. */
async function headersOf(watch, appId) {
  const headers = { ...(watch.headers || {}) };
  if (!Object.values(headers).some(usesSecrets)) return headers;
  const secrets = await readSecrets(appId);
  for (const k of Object.keys(headers)) headers[k] = fillSecrets(headers[k], secrets);
  // A secret with a line break in it is not a header.
  return cleanHeaders(headers);
}

const sameLook = (a, b) => a.url === b.url && a.field === b.field && JSON.stringify(a.newItems || null) === JSON.stringify(b.newItems || null);

/**
 * Looks at every watch that is due and shows the notifications. Runs in the
 * background task (scripts/background.js); safe to call any time.
 */
export async function runWatches(now = Date.now(), fetchImpl = typeof fetch === "function" ? fetch : null) {
  if (!fetchImpl) return 0;
  const all = await readAll();
  let shown = 0;
  for (const [appId, entry] of Object.entries(all)) {
    const app = entry?.app;
    if (!app || !Array.isArray(entry.list)) continue;
    for (let i = 0; i < entry.list.length; i++) {
      const w = entry.list[i];
      if (!isDue(w, now)) continue;
      let text;
      try {
        const headers = await headersOf(w, appId);
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        const timer = setTimeout(() => ctrl?.abort(), FETCH_MS);
        const res = await fetchImpl(w.url, { signal: ctrl?.signal, headers: { ...headers, "Cache-Control": "no-cache" } });
        clearTimeout(timer);
        if (!res.ok) continue;
        text = (await res.text()).slice(0, MAX_TEXT);
      } catch {
        continue;
      }
      const { next, notify } = stepWatch(w, text, now);
      entry.list[i] = next;
      if (notify) {
        try {
          const { scheduleAppNotification } = require("./appNotifications.js");
          await scheduleAppNotification({ ...app, id: appId, permissions: { notifications: true } }, { ...notify, data: { watch: w.id } }, null);
          shown += 1;
        } catch {}
      }
    }
  }
  // Looking took a while: an app may have added or removed watches since.
  // Keep those changes and only bring in what was seen.
  const fresh = await readAll();
  for (const [appId, entry] of Object.entries(fresh)) {
    const seen = all[appId]?.list || [];
    if (!Array.isArray(entry?.list)) continue;
    entry.list = entry.list.map((w) => {
      const s = seen.find((x) => x.id === w.id && sameLook(x, w));
      return s && (s.lastAt ?? -1) > (w.lastAt ?? -1) ? { ...w, last: s.last, lastShown: s.lastShown, lastAt: s.lastAt } : w;
    });
  }
  await writeAll(fresh);
  return shown;
}

/**
 * api.notifications.watch / unwatch / watches, from an app.
 * ctx: { thisApp, allowInternet, notifyApp } (see appRequests.js).
 */
export async function watchRequest(args, ctx) {
  const app = ctx.thisApp?.();
  if (!app?.id) throw new Error(t("רק אפליקציה שמורה יכולה לעשות את זה"));
  const op = String(args.op || "list");
  const all = await readAll();
  const entry = all[app.id] || { app: null, list: [] };
  if (op === "list") return entry.list.map(({ id, url, every, field, lastShown, lastAt }) => ({ id, url, every, field, value: lastShown ?? null, at: lastAt ?? null }));
  if (op === "remove") {
    const id = args.id == null ? null : String(args.id);
    entry.list = id == null ? [] : entry.list.filter((w) => w.id !== id);
  } else if (op === "add") {
    const w = cleanWatch(args.watch);
    if (!(await ctx.allowInternet?.())) throw new Error(t("לאפליקציה הזו אין גישה לאינטרנט"));
    const allowed = ctx.notifyApp ? await ctx.notifyApp() : null;
    if (!allowed) throw new Error(t("לא ניתנה הרשאה"));
    const old = entry.list.find((x) => x.id === w.id);
    entry.list = entry.list.filter((x) => x.id !== w.id);
    if (entry.list.length >= MAX_WATCHES) throw new Error(t("יותר מדי בדיקות לאפליקציה אחת ({0})", MAX_WATCHES));
    // Same address and value: keep what was seen, so it doesn't start over.
    entry.list.push(old && sameLook(old, w) ? { ...w, last: old.last, lastShown: old.lastShown, lastAt: old.lastAt } : w);
    entry.app = { name: allowed.name || app.name, emoji: allowed.emoji || app.emoji || "", color: allowed.color || app.color || "" };
  } else {
    throw new Error(t("פעולה לא מוכרת: {0}", op));
  }
  if (entry.list.length) all[app.id] = entry;
  else delete all[app.id];
  await writeAll(all);
  const { syncBackgroundTask } = require("./scripts/background.js");
  syncBackgroundTask(entry.list.length > 0 || (await hasWatches()), "watches");
  return true;
}
