/**
 * Checks a download against the hash its registry gives for it ("sha512-..."
 * from npm, "sha256-..." for the others, in base64). The phone's own crypto does
 * it when it is there (native/swiftKit.js); the code below is for the rest. Pure.
 *
 * The ones that end in Steps are the same work in small pieces (jobs/pace.js).
 */
import { finish, spread } from "../jobs/pace.js";

const PIECE = 32 * 1024; // bytes
const K256 = [];
const K512 = []; // high and low halves, one after the other
const H256 = [];
const H512 = [];
(function constants() {
  // The first 64 bits after the point of the square roots (H) and the cube
  // roots (K) of the first primes, worked out with whole numbers.
  const root = (n, k) => {
    // floor(n^(1/k) * 2^64), by halving
    const shifted = BigInt(n) << BigInt(64 * k);
    let lo = 0n;
    let hi = 1n << 72n;
    while (lo < hi) {
      const mid = (lo + hi + 1n) >> 1n;
      if (mid ** BigInt(k) <= shifted) lo = mid;
      else hi = mid - 1n;
    }
    return lo & ((1n << 64n) - 1n);
  };
  const halves = (v) => [Number(v >> 32n) | 0, Number(v & 0xffffffffn) | 0];
  for (let n = 2, count = 0; count < 80; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
    if (!prime) continue;
    const c = halves(root(n, 3));
    K512.push(c[0], c[1]);
    if (count < 64) K256.push(c[0]);
    if (count < 8) {
      const s = halves(root(n, 2));
      H512.push(s[0], s[1]);
      H256.push(s[0]);
    }
    count++;
  }
})();

/** The message with its padding, as big-endian 32-bit words, `block` bytes to a block. */
function* words(bytes, block) {
  const lengthBytes = block / 8;
  const total = Math.ceil((bytes.length + 1 + lengthBytes) / block) * block;
  const w = new Int32Array(total / 4);
  for (let i = 0; i < bytes.length; ) {
    for (const end = Math.min(i + PIECE, bytes.length); i < end; i++) w[i >> 2] |= bytes[i] << (24 - (i & 3) * 8);
    yield;
  }
  w[bytes.length >> 2] |= 0x80 << (24 - (bytes.length & 3) * 8);
  w[w.length - 2] = Math.floor(bytes.length / 0x20000000);
  w[w.length - 1] = bytes.length << 3;
  return w;
}
const toBytes = (h) => {
  const out = new Uint8Array(h.length * 4);
  for (let i = 0; i < h.length; i++) for (let j = 0; j < 4; j++) out[i * 4 + j] = h[i] >>> (24 - j * 8);
  return out;
};

export function* sha256Steps(bytes) {
  const m = yield* words(bytes, 64);
  const h = Int32Array.from(H256);
  const w = new Int32Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let at = 0; at < m.length; at += 16) {
    if ((at & 1023) === 1008) yield;
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = m[at + i];
      else {
        const a = w[i - 15];
        const b = w[i - 2];
        w[i] = (w[i - 16] + w[i - 7] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) | 0;
      }
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  return toBytes(h);
}

export function* sha512Steps(bytes) {
  const m = yield* words(bytes, 128);
  const h = Int32Array.from(H512);
  const w = new Int32Array(160);
  const v = new Int32Array(16); // a..h, high and low halves
  for (let at = 0; at < m.length; at += 32) {
    if ((at & 511) === 480) yield;
    for (let i = 0; i < 32; i++) w[i] = m[at + i];
    for (let i = 32; i < 160; i += 2) {
      const ah = w[i - 30], al = w[i - 29], bh = w[i - 4], bl = w[i - 3];
      const s0h = ((ah >>> 1) | (al << 31)) ^ ((ah >>> 8) | (al << 24)) ^ (ah >>> 7);
      const s0l = ((al >>> 1) | (ah << 31)) ^ ((al >>> 8) | (ah << 24)) ^ ((al >>> 7) | (ah << 25));
      const s1h = ((bh >>> 19) | (bl << 13)) ^ ((bl >>> 29) | (bh << 3)) ^ (bh >>> 6);
      const s1l = ((bl >>> 19) | (bh << 13)) ^ ((bh >>> 29) | (bl << 3)) ^ ((bl >>> 6) | (bh << 26));
      const lo = (w[i - 31] >>> 0) + (s0l >>> 0) + (w[i - 13] >>> 0) + (s1l >>> 0);
      w[i + 1] = lo | 0;
      w[i] = (w[i - 32] + s0h + w[i - 14] + s1h + Math.floor(lo / 4294967296)) | 0;
    }
    v.set(h);
    for (let i = 0; i < 160; i += 2) {
      const eh = v[8], el = v[9], ah = v[0], al = v[1];
      const S1h = ((eh >>> 14) | (el << 18)) ^ ((eh >>> 18) | (el << 14)) ^ ((el >>> 9) | (eh << 23));
      const S1l = ((el >>> 14) | (eh << 18)) ^ ((el >>> 18) | (eh << 14)) ^ ((eh >>> 9) | (el << 23));
      const chh = (eh & v[10]) ^ (~eh & v[12]);
      const chl = (el & v[11]) ^ (~el & v[13]);
      const t1lo = (v[15] >>> 0) + (S1l >>> 0) + (chl >>> 0) + (K512[i + 1] >>> 0) + (w[i + 1] >>> 0);
      const t1l = t1lo | 0;
      const t1h = (v[14] + S1h + chh + K512[i] + w[i] + Math.floor(t1lo / 4294967296)) | 0;
      const S0h = ((ah >>> 28) | (al << 4)) ^ ((al >>> 2) | (ah << 30)) ^ ((al >>> 7) | (ah << 25));
      const S0l = ((al >>> 28) | (ah << 4)) ^ ((ah >>> 2) | (al << 30)) ^ ((ah >>> 7) | (al << 25));
      const mjh = (ah & v[2]) ^ (ah & v[4]) ^ (v[2] & v[4]);
      const mjl = (al & v[3]) ^ (al & v[5]) ^ (v[3] & v[5]);
      const t2lo = (S0l >>> 0) + (mjl >>> 0);
      const t2h = (S0h + mjh + Math.floor(t2lo / 4294967296)) | 0;
      const el2 = (v[7] >>> 0) + (t1l >>> 0);
      const eh2 = (v[6] + t1h + Math.floor(el2 / 4294967296)) | 0;
      const al2 = (t1l >>> 0) + (t2lo >>> 0);
      const ah2 = (t1h + t2h + Math.floor(al2 / 4294967296)) | 0;
      v.copyWithin(2, 0, 14);
      v[8] = eh2;
      v[9] = el2;
      v[0] = ah2;
      v[1] = al2;
    }
    for (let i = 0; i < 16; i += 2) {
      const lo = (h[i + 1] >>> 0) + (v[i + 1] >>> 0);
      h[i + 1] = lo;
      h[i] = h[i] + v[i] + Math.floor(lo / 4294967296);
    }
  }
  return toBytes(h);
}

export const sha256 = (bytes) => finish(sha256Steps(bytes));
export const sha512 = (bytes) => finish(sha512Steps(bytes));

const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const THIRDS = 3 * 8 * 1024; // whole groups of three, so that the pieces join
export function* toBase64Steps(bytes) {
  const parts = [];
  const quick = typeof globalThis.btoa === "function"; // the engine's own, compiled
  for (let at = 0; at < bytes.length; at += THIRDS) {
    const end = Math.min(at + THIRDS, bytes.length);
    if (quick) {
      let bin = "";
      for (let i = at; i < end; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 8192, end)));
      parts.push(globalThis.btoa(bin));
    } else {
      let out = "";
      for (let i = at; i < end; i += 3) {
        const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
        out += ABC[n >> 18] + ABC[(n >> 12) & 63] + (i + 1 < bytes.length ? ABC[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? ABC[n & 63] : "=");
      }
      parts.push(out);
    }
    yield;
  }
  return parts.join("");
}
export const toBase64 = (bytes) => finish(toBase64Steps(bytes));

// Bytes that came from a file on the phone were base64 already: no need to write it again.
const known = new WeakMap();
export const rememberBase64 = (bytes, text) => {
  known.set(bytes, text);
  return bytes;
};
export const base64Of = async (bytes, pace = null) => known.get(bytes) ?? spread(toBase64Steps(bytes), pace);

/** The bytes of a base64 text. */
export function* fromBase64Steps(text) {
  const clean = /[^A-Za-z0-9+/=]/.test(text.slice(0, 200)) ? text.replace(/\s+/g, "") : text;
  const pad = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  const out = new Uint8Array(Math.max(0, Math.floor((clean.length * 3) / 4) - pad));
  let to = 0;
  for (let at = 0; at < clean.length; at += 32768) {
    const bin = globalThis.atob(clean.slice(at, at + 32768));
    for (let i = 0; i < bin.length; i++) out[to++] = bin.charCodeAt(i);
    yield;
  }
  return to === out.length ? out : out.subarray(0, to);
}
/** "ab01..." (as PyPI writes a hash) as base64. */
export const hexToBase64 = (hex) => toBase64(Uint8Array.from(String(hex).match(/../g) || [], (x) => parseInt(x, 16)));

/** "sha512-..." of the bytes. fast(alg, bytes) may give the base64 instead (the phone's own), or null. */
export async function hashOf(bytes, alg = "sha256", fast = null, pace = null) {
  let b64 = null;
  try {
    b64 = fast ? await fast(alg, bytes, pace) : null;
  } catch (e) {}
  return `${alg}-${b64 || toBase64(await spread(alg === "sha512" ? sha512Steps(bytes) : sha256Steps(bytes), pace))}`;
}

/** Are these the bytes the hash was made of? integrity: "sha512-<base64>" or "sha256-<base64>". */
export async function checkHash(bytes, integrity, fast = null, pace = null) {
  const alg = String(integrity).split("-")[0];
  if (alg !== "sha512" && alg !== "sha256") return false;
  return (await hashOf(bytes, alg, fast, pace)) === integrity;
}
