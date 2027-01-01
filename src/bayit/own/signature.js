/**
 * Checks an Ed25519 signature (RFC 8032). Only checks: nothing secret is ever
 * here, so it doesn't matter how long a step takes. In pieces, because the
 * phone counts slowly with such big numbers (src/bayit/jobs/pace.js). Pure.
 */
import { sha512Steps } from "../engine/hash.js";
import { finish } from "../jobs/pace.js";

const P = 2n ** 255n - 19n;
const L = 2n ** 252n + 27742317777372353535851937790883648493n; // how many points the base makes
const mod = (a, m = P) => {
  const r = a % m;
  return r < 0n ? r + m : r;
};
const power = (b, e) => {
  let r = 1n;
  for (b = mod(b); e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % P;
    b = (b * b) % P;
  }
  return r;
};
const invert = (a) => power(a, P - 2n);
const D = mod(-121665n * invert(121666n));
const ROOT = power(2n, (P - 1n) / 4n); // the square root of -1

/** Bytes as a number, the smallest byte first. */
const number = (bytes) => {
  let hex = "";
  for (let i = bytes.length - 1; i >= 0; i--) hex += bytes[i].toString(16).padStart(2, "0");
  return BigInt(`0x${hex || "0"}`);
};

/** 32 bytes as a point [X, Y, Z, T], or null when they aren't one. */
function point(bytes) {
  const n = number(bytes);
  const odd = n >> 255n;
  const y = n & ((1n << 255n) - 1n);
  if (y >= P) return null;
  const u = mod(y * y - 1n);
  const v = mod(D * y * y + 1n);
  const v3 = mod(v * v * v);
  let x = mod(u * v3 * power(u * v3 * v3 * v, (P - 5n) / 8n));
  const check = mod(v * x * x);
  if (check !== u) {
    if (check !== mod(-u)) return null;
    x = mod(x * ROOT);
  }
  if (x === 0n && odd) return null;
  if ((x & 1n) !== odd) x = P - x;
  return [x, y, 1n, mod(x * y)];
}
function add([x1, y1, z1, t1], [x2, y2, z2, t2]) {
  const a = mod((y1 - x1) * (y2 - x2));
  const b = mod((y1 + x1) * (y2 + x2));
  const c = mod(2n * D * t1 * t2);
  const d = mod(2n * z1 * z2);
  const e = b - a;
  const f = d - c;
  const g = d + c;
  const h = b + a;
  return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)];
}
const NONE = [0n, 1n, 1n, 0n];
function* times(p, n) {
  let r = NONE;
  for (let i = 1; n > 0n; n >>= 1n, i++) {
    if (i % 4 === 0) yield;
    if (n & 1n) r = add(r, p);
    p = add(p, p);
  }
  return r;
}
const same = ([x1, y1, z1], [x2, y2, z2]) => mod(x1 * z2 - x2 * z1) === 0n && mod(y1 * z2 - y2 * z1) === 0n;
let base = null;

/** Was `signature` (64 bytes) made for `message` by the owner of `key` (32 bytes)? */
export const checkSignature = (...of) => finish(signatureSteps(...of));
export function* signatureSteps(signature, message, key) {
  if (signature?.length !== 64 || key?.length !== 32) return false;
  const a = point(key);
  yield;
  const r = point(signature.subarray(0, 32));
  const s = number(signature.subarray(32));
  if (!a || !r || s >= L) return false;
  // A key every signature fits (one of the eight small points) is no key.
  if (same(yield* times(a, 8n), NONE)) return false;
  if (!base) base = point(Uint8Array.from([0x58, ...Array(31).fill(0x66)]));
  const all = new Uint8Array(64 + message.length);
  all.set(signature.subarray(0, 32));
  all.set(key, 32);
  all.set(message, 64);
  const k = number(yield* sha512Steps(all)) % L;
  return same(yield* times(base, s), add(r, yield* times(a, k)));
}
