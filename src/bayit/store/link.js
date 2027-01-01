/**
 * The store's address and the links of its apps. Pure.
 *
 * Bayit talks to one address only, this one. Nothing can set another: no
 * setting (one saved by an older Bayit is passed over), no link and no QR
 * code. They can name an app in the store, and that is all.
 */

/** The store starts turned off, and nothing goes to this address before the user turns it on. */
export const STORE_ADDRESS = "bayit.genms.fun";

const APP_ID = /^[a-z2-7]{10}$/;
const ROOM = /[?&]room=([A-Z2-9]{6})(?:[&#]|$)/;

export const isStoreAppId = (id) => typeof id === "string" && APP_ID.test(id);

/** The settings of the store: off until the user turns it on. */
export function storeSettings(fullConfig) {
  const s = fullConfig?.store || {};
  return {
    on: s.on === true,
    address: STORE_ADDRESS,
    // Asking it once a day for a new version of בית: only while the store is on, and can be turned off alone.
    updates: s.on === true && s.updates !== false,
    favorites: Array.isArray(s.favorites) ? s.favorites.filter((f) => isStoreAppId(f?.id)) : [],
  };
}

export const storeWebLink = (address, id) => `https://${address}/a/${id}`;
export const storeAppLink = (id) => `salarypro://store?app=${id}`;

/**
 * The app that a link or a scanned code names: its id, or null for anything
 * else. A web link counts only when it is at `address`.
 */
export function storeAppFromLink(text, address) {
  const s = String(text || "").trim();
  const own = /^[a-z][a-z0-9+.-]*:\/\/+store\/?\?(?:[^#]*&)?app=([^&#]+)/i.exec(s);
  if (own && !/^https?:/i.test(s)) return isStoreAppId(own[1]) ? own[1] : null;
  const web = /^https:\/\/([^/?#@\s]+)\/a\/([^/?#]+)\/?(?:\?room=[A-Z2-9]{6})?$/i.exec(s);
  return web && address && web[1].toLowerCase() === address && isStoreAppId(web[2]) ? web[2] : null;
}

/** The room (a game on two phones, store/rooms.js) that such a link also carries, or null. */
export const storeRoomFromLink = (text) => ROOM.exec(String(text || "").trim())?.[1] || null;
