/**
 * The store's address and the links of its apps. Pure.
 *
 * Bayit talks to one address only: the one in its settings. A link or a QR
 * code can name an app there, but never leads Bayit to another address.
 */

/**
 * The store a new Bayit is set to. The store itself starts turned off, and
 * nothing goes to this address before the user turns it on. A copy of the
 * project puts its own address here ("" = none: the user types one).
 */
export const STORE_ADDRESS = "bayit.genms.fun";

const HOST = /^(?=.{4,100}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(:\d{2,5})?$/;
const APP_ID = /^[a-z2-7]{10}$/;
const ROOM = /[?&]room=([A-Z2-9]{6})(?:[&#]|$)/;

/** "https://Store.example.com/" -> "store.example.com", or null. Always https. */
export function cleanAddress(text) {
  const m = /^(?:https:\/\/)?([^/?#@\s]+)\/?$/i.exec(String(text || "").trim());
  const host = m ? m[1].toLowerCase() : "";
  return HOST.test(host) ? host : null;
}

export const isStoreAppId = (id) => typeof id === "string" && APP_ID.test(id);

/** The settings of the store: off until the user turns it on. */
export function storeSettings(fullConfig) {
  const s = fullConfig?.store || {};
  return {
    on: s.on === true,
    address: cleanAddress(s.address) || cleanAddress(STORE_ADDRESS) || null,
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
