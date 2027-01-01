/**
 * The store's settings and the links of its apps. Pure.
 *
 * Bayit talks to one store only. Nothing can set another: no setting, no link
 * and no QR code. They can name an app in the store, and that is all.
 */
import { appInWebLink } from "./api.js";

const APP_ID = /^[a-z2-7]{10}$/;
const ROOM = /[?&]room=([A-Z2-9]{6})(?:[&#]|$)/;

export const isStoreAppId = (id) => typeof id === "string" && APP_ID.test(id);

/** The settings of the store: off until the user turns it on. */
export function storeSettings(fullConfig) {
  const s = fullConfig?.store || {};
  return {
    on: s.on === true,
    // Asking it once a day for a new version of בית: only while the store is on, and can be turned off alone.
    updates: s.on === true && s.updates !== false,
    favorites: Array.isArray(s.favorites) ? s.favorites.filter((f) => isStoreAppId(f?.id)) : [],
  };
}

export const storeAppLink = (id) => `salarypro://store?app=${id}`;

/** The app that a link or a scanned code names: its id, or null for anything else. A web link counts only when it is this store's. */
export function storeAppFromLink(text) {
  const s = String(text || "").trim();
  const own = /^[a-z][a-z0-9+.-]*:\/\/+store\/?\?(?:[^#]*&)?app=([^&#]+)/i.exec(s);
  const id = own && !/^https?:/i.test(s) ? own[1] : appInWebLink(s);
  return isStoreAppId(id) ? id : null;
}

/** The room (a game on two phones, store/rooms.js) that such a link also carries, or null. */
export const storeRoomFromLink = (text) => ROOM.exec(String(text || "").trim())?.[1] || null;
