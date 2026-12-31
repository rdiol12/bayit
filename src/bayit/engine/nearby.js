/**
 * Sending an app straight to a phone nearby (modules/bayit-near): over the
 * Wi-Fi both are on, over one phone's hotspot, or between two iPhones with
 * Wi-Fi on even without a network. No server and no internet.
 * appLink.js says what is in the code that brings the two together.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { toBase64, fromBase64 } from "./qr.js";
import { toUrl64, fromUrl64 } from "./appLink.js";

const Native = Platform.OS === "ios" || Platform.OS === "android" ? requireOptionalNativeModule("BayitNear") : null;

/** Can this build send to and get from a phone nearby? (It came with a build.) */
export const canSendNearby = () => !!Native;

/** Offers a packed app until stopOffer(). Resolves with what nearLink() needs. */
export async function offerApp(packed) {
  const { hosts, port, service, key, hash } = await Native.offer(packed);
  return { hosts, port, service, key: toUrl64(fromBase64(key)), hash: toUrl64(fromBase64(hash)) };
}
export const stopOffer = () => Native?.stopOffer().catch(() => {});

/**
 * Gets the app a code leads to. Rejects with a code:
 *   closed       the phone is there, but no longer shows the code
 *   unreachable  the phones don't see each other
 *   changed      what came isn't what the code promised
 *   cut          the connection ended in the middle
 *   cancelled
 */
export const getNearby = ({ hosts, port, service, key, hash }) =>
  Native.get({ hosts, port, service, key: toBase64(fromUrl64(key)), hash: toBase64(fromUrl64(hash)) });
export const stopGetting = () => Native?.stopGetting().catch(() => {});

/**
 * fn({ what, share }) while sending or getting. what:
 *   sending, received (by another phone), closed (the offer ended)
 *   permission (iPhone asks about the local network), getting (share: 0 to 1)
 */
export function onNearby(fn) {
  if (!Native) return () => {};
  const sub = Native.addListener("near", fn);
  return () => sub.remove();
}
