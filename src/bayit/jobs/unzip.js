/**
 * Opening a .zip in pieces (pace.js). The list of files at its end is read
 * first, and only the files that are wanted are opened. Anything unusual goes
 * through fflate's own unzip, in one piece. Pure.
 */
import { Inflate, inflateSync, strFromU8, unzipSync } from "fflate";

const PIECE = 16 * 1024; // closed bytes opened at once

/** The files in it: [{ name, size (open), closed, method, at }], or null when it can't be read here. */
function readList(b) {
  const u16 = (i) => b[i] | (b[i + 1] << 8);
  const u32 = (i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  let end = b.length - 22;
  for (const stop = Math.max(0, end - 65536); end >= stop && u32(end) !== 0x06054b50; end--);
  if (end < 0 || u32(end) !== 0x06054b50) return null;
  const count = u16(end + 10);
  let at = u32(end + 16);
  if (count === 0xffff || at === 0xffffffff) return null;
  const out = [];
  for (let i = 0; i < count; i++) {
    if (at + 46 > b.length || u32(at) !== 0x02014b50) return null;
    const nameEnd = at + 46 + u16(at + 28);
    const file = { name: strFromU8(b.subarray(at + 46, nameEnd), !(u16(at + 8) & 2048)), method: u16(at + 10), closed: u32(at + 20), size: u32(at + 24), at: u32(at + 42) };
    if (file.closed === 0xffffffff || file.size === 0xffffffff || file.at === 0xffffffff) return null;
    out.push(file);
    at = nameEnd + u16(at + 30) + u16(at + 32);
  }
  return out;
}

function* openOne(b, file) {
  const head = file.at;
  if (head + 30 > b.length || b[head] !== 0x50 || b[head + 1] !== 0x4b) throw new Error("bad zip");
  const from = head + 30 + (b[head + 26] | (b[head + 27] << 8)) + (b[head + 28] | (b[head + 29] << 8));
  const closed = b.subarray(from, from + file.closed);
  if (closed.length < file.closed) throw new Error("the zip was cut");
  if (file.method === 0) {
    if (file.size !== file.closed) throw new Error("bad zip");
    return closed.slice();
  }
  if (file.method !== 8) throw new Error(`zip method ${file.method}`);
  // No bigger than it says: a few bytes can hide a file that fills the phone.
  if (closed.length <= PIECE) return inflateSync(closed, { out: new Uint8Array(file.size) });
  const out = new Uint8Array(file.size);
  let size = 0;
  const open = new Inflate((part) => {
    if (size + part.length > out.length) throw new Error("bad zip");
    out.set(part, size);
    size += part.length;
  });
  for (let at = 0; at < closed.length; at += PIECE) {
    open.push(closed.subarray(at, at + PIECE), at + PIECE >= closed.length);
    yield;
  }
  return out.subarray(0, size);
}

/** { name: Uint8Array } of the files that wanted({ name, originalSize }, names) takes. Yields { done, left }. */
export function* unzipSteps(bytes, wanted = () => true) {
  const list = readList(bytes);
  if (!list) return unzipSync(bytes, { filter: (f) => wanted(f, null) });
  const names = list.map((f) => f.name);
  const take = list.filter((f) => !f.name.endsWith("/") && wanted({ name: f.name, originalSize: f.size }, names));
  const out = {};
  for (let i = 0; i < take.length; i++) {
    out[take[i].name] = yield* openOne(bytes, take[i]);
    yield { done: i + 1, left: take.length - i - 1 };
  }
  return out;
}
/** The names in it. */
export const namesInZip = (bytes) => {
  const list = readList(bytes);
  if (list) return list.map((f) => f.name);
  const names = [];
  unzipSync(bytes, { filter: (f) => (names.push(f.name), false) });
  return names;
};
