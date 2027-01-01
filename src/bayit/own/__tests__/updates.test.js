/**
 * Updates of בית: whose signature counts, which version is newer, and what
 * happens to the person's own changes.
 */
const { generateKeyPairSync, sign } = require("crypto");
const fs = require("fs");
const path = require("path");
const core = require("../core.js");
const up = require("../updateCore.js");
const { checkSignature } = require("../signature.js");
const en = require("../../../shared/i18n/en.js").default;

const bytes = (x, as) => Uint8Array.from(Buffer.from(x, as));
const raw = (k) => bytes(k.export({ format: "der", type: "spki" }).subarray(-32));

describe("the signature", () => {
  test("the examples of RFC 8032", () => {
    const cases = [
      ["d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a", "", "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b"],
      ["3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c", "72", "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00"],
      ["fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025", "af82", "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a"],
    ];
    for (const [key, message, sig] of cases) expect(checkSignature(bytes(sig, "hex"), bytes(message, "hex"), bytes(key, "hex"))).toBe(true);
  });

  test("fits only the same words, the same key and the same signature", () => {
    for (let i = 0; i < 6; i++) {
      const a = generateKeyPairSync("ed25519");
      const b = generateKeyPairSync("ed25519");
      const message = bytes("x".repeat(i * 40) + "שלום");
      const sig = bytes(sign(null, message, a.privateKey));
      const changed = (from, at) => from.map((x, j) => (j === at ? x ^ 1 : x));
      expect(checkSignature(sig, message, raw(a.publicKey))).toBe(true);
      expect(checkSignature(sig, message, raw(b.publicKey))).toBe(false);
      expect(checkSignature(sig, changed(message, 1), raw(a.publicKey))).toBe(false);
      for (const at of [0, 31, 32, 63]) expect(checkSignature(changed(sig, at), message, raw(a.publicKey))).toBe(false);
    }
  });

  test("a key that fits every signature is no key, and odd input is refused", () => {
    const m = bytes("hi");
    const one = Uint8Array.from([1, ...Array(31).fill(0)]);
    expect(checkSignature(Uint8Array.from([...one, ...Array(32).fill(0)]), m, one)).toBe(false);
    for (const bad of [null, new Uint8Array(0), new Uint8Array(63)]) expect(checkSignature(bad, m, one)).toBe(false);
    expect(checkSignature(new Uint8Array(64).fill(255), m, new Uint8Array(32).fill(255))).toBe(false);
  });
});

test("versions are compared as numbers", () => {
  expect(up.compareVersions("2.1.10", "2.1.9")).toBe(1);
  expect(up.compareVersions("2.2", "2.2.0")).toBe(0);
  expect(up.compareVersions("2.1.1", "10.0")).toBe(-1);
});

describe("what an update says about itself", () => {
  const good = { version: "2.1.2", at: "2027-01-01T00:00:00Z", size: 10, hash: `sha256-${"A".repeat(43)}=`, notes: { he: ["א"], en: [] }, native: { "app.json": "x" } };
  test("comes back as it was written", () => {
    expect(up.readManifest(up.writeManifest(good))).toEqual({ ...good, withoutBuild: false });
  });
  test("anything else is nothing", () => {
    for (const over of [{ version: "2.1.2-beta" }, { version: "../x" }, { size: 0 }, { size: 1e9 }, { hash: "sha1-x" }]) expect(up.readManifest(up.writeManifest({ ...good, ...over }))).toBe(null);
    for (const text of ["", "null", "[]", '{"kind":"other"}']) expect(up.readManifest(text)).toBe(null);
  });
  test("needs a build only when the phone's own parts differ", () => {
    const mine = { "app.json": "1", "modules/a/x.swift": "2" };
    expect(up.buildParts(mine, mine)).toEqual([]);
    expect(up.buildParts(mine, { ...mine, "modules/a/x.swift": "3" })).toEqual(["modules/a/x.swift"]);
    // A build with packages of its own has another app.json, and nothing is missing in it.
    expect(up.buildParts(mine, { ...mine, "app.json": "9" }, true)).toEqual([]);
  });
});

describe("the person's own changes", () => {
  const base = { "App.js": "app", "src/bayit/Bayit.js": "bayit", "src/a.js": "a1", "src/b.js": "b1", "src/c.js": "c1" };
  const pack = (over) => ({ ...base, ...over });
  const none = { files: {}, release: null };
  const first = () => up.planUpdate({ files: pack({ "src/a.js": "a2", "src/new.js": "n2" }), version: "2", base, have: none });

  test("an update alone: its files, and nothing counts as the person's", () => {
    const p = first();
    expect(p.files).toEqual({ "src/a.js": "a2", "src/new.js": "n2" });
    expect(up.ownChanges({ files: p.files, release: p.release, base })).toEqual({});
  });

  test("a change stays when the new version didn't touch that file, and is put aside when it did", () => {
    const one = first();
    const have = { files: { ...one.files, "src/a.js": "a2 mine", "src/b.js": "b1 mine", "src/mine.js": "m" }, release: one.release };
    expect(up.ownChanges({ files: have.files, release: have.release, base })).toEqual({ "src/a.js": "a2 mine", "src/b.js": "b1 mine", "src/mine.js": "m" });
    const p = up.planUpdate({ files: pack({ "src/a.js": "a2", "src/b.js": "b3", "src/new.js": "n3" }), version: "3", base, have });
    expect(p.kept).toEqual({ "src/a.js": "a2 mine", "src/mine.js": "m" });
    expect(p.aside).toEqual({ "src/b.js": "b1 mine" });
    expect(p.files).toEqual({ "src/a.js": "a2 mine", "src/b.js": "b3", "src/new.js": "n3", "src/mine.js": "m" });
    // And once more: what stayed is still known as theirs.
    expect(Object.keys(up.ownChanges({ files: p.files, release: p.release, base })).sort()).toEqual(["src/a.js", "src/mine.js"]);
  });

  test("a change that the new version brings too is no longer a change", () => {
    const p = up.planUpdate({ files: pack({ "src/b.js": "same" }), version: "2", base, have: { files: { "src/b.js": "same" }, release: null } });
    expect([p.kept, p.aside]).toEqual([{}, {}]);
  });

  test("a file that the person put back to the build's stays that way", () => {
    const one = first();
    const p = up.planUpdate({ files: pack({ "src/a.js": "a2", "src/new.js": "n2", "src/c.js": "c2" }), version: "3", base, have: { files: { "src/new.js": "n2" }, release: one.release } });
    expect(p.files).toEqual({ "src/new.js": "n2", "src/c.js": "c2" });
  });

  test("a file that the new version no longer has: the change to it is put aside", () => {
    const files = pack({});
    delete files["src/b.js"];
    const p = up.planUpdate({ files, version: "2", base, have: { files: { "src/b.js": "mine" }, release: null } });
    expect([p.kept, p.aside]).toEqual([{}, { "src/b.js": "mine" }]);
  });

  test("going back gives what was there, with the changes made since where they fit", () => {
    const before = { files: { "src/b.js": "b1 mine" }, release: null };
    const now = up.planUpdate({ files: pack({ "src/a.js": "a2", "src/b.js": "b2" }), version: "2", base, have: before });
    expect(now.aside).toEqual({ "src/b.js": "b1 mine" });
    expect(up.planBack({ have: now, before, base })).toEqual({ files: before.files, release: null, kept: {}, aside: {} });
    const since = { files: { ...now.files, "src/a.js": "a2 mine", "src/c.js": "c1 mine" }, release: now.release };
    const back = up.planBack({ have: since, before, base });
    expect(back.files).toEqual({ "src/b.js": "b1 mine", "src/c.js": "c1 mine" });
    expect(back.aside).toEqual({ "src/a.js": "a2 mine" });
  });

  test("a new build: an older update's files don't come along, the person's do", () => {
    const one = first();
    const have = { files: { ...one.files, "src/b.js": "b1 mine", "src/a.js": "a2 mine" }, release: one.release };
    const was = Object.fromEntries(Object.keys(have.files).map((p) => [p, p in base ? core.hashOf(base[p]) : null]));
    expect(up.planNewBuild({ have, was, base: { ...base, "src/a.js": "a2", "src/new.js": "n2" } })).toEqual({ fits: { "src/a.js": "a2 mine", "src/b.js": "b1 mine" }, clash: [] });
    expect(up.planNewBuild({ have, was, base: { ...base, "src/a.js": "a5", "src/new.js": "n5" } })).toEqual({ fits: { "src/b.js": "b1 mine" }, clash: ["src/a.js"] });
    expect(up.planNewBuild({ have: one, was, base: { ...base, "src/a.js": "a5", "src/new.js": "n5" } })).toEqual({ fits: {}, clash: [] });
  });
});

describe("the closed part", () => {
  const API = "src/bayit/store/api.js";
  const open = { "App.js": "a1", "src/bayit/Bayit.js": "b1", "src/x.js": "x1" };
  const v = (n, more = {}) => ({ "App.js": `a${n}`, "src/bayit/Bayit.js": `b${n}`, "src/x.js": "x1", [API]: `api${n}`, ...more });
  const builds = {
    "a build from before it": { base: { ...open, "src/bayit/store/client.js": "old" }, bulky: {} },
    "a build that has it": { base: open, bulky: { [API]: core.hashOf("api1") } },
  };
  for (const [name, build] of Object.entries(builds)) {
    test(`an update brings it, and it never counts as the person's: ${name}`, () => {
      const one = up.planUpdate({ files: v(2), version: "2", ...build, have: { files: {} } });
      expect(one.files[API]).toBe("api2");
      expect(up.ownChanges({ files: { ...one.files, "src/x.js": "mine" }, release: one.release, ...build })).toEqual({ "src/x.js": "mine" });
      // Code from a friend was loaded over it since: no note of an update is left.
      const loaded = core.planOwnUpdate({ files: { "App.js": "f", "src/bayit/Bayit.js": "f", "src/x.js": "f" }, ...build, edits: one.files, release: false });
      expect(loaded.edits[API]).toBe("api2");
      const two = up.planUpdate({ files: v(3), version: "3", ...build, have: { files: loaded.edits, release: null } });
      expect([two.files[API], API in two.aside, API in two.kept]).toEqual(["api3", false, false]);
      // And back.
      const back = up.planBack({ have: two, before: one, ...build });
      expect([back.files[API], API in back.aside]).toEqual(["api2", false]);
      // A new build has its own.
      const moved = up.planNewBuild({ have: two, was: {}, base: open, bulky: { [API]: core.hashOf("api9") } });
      expect([API in moved.fits, moved.clash.includes(API)]).toEqual([false, false]);
    });
    test(`a file that somebody sends doesn't replace it, a version of בית does: ${name}`, () => {
      const edits = name === "a build that has it" ? {} : { [API]: "api2" };
      for (const files of [v(5, { [API]: "theirs" }), { [API]: "theirs", "src/x.js": "x5" }]) {
        expect(core.planOwnUpdate({ files, ...build, edits, release: false }).edits[API]).toBe(edits[API]);
        expect(core.planOwnUpdate({ files, ...build, edits }).edits[API]).toBe("theirs");
      }
    });
    test(`a shared copy is without it: ${name}`, () => {
      const names = Object.keys(core.shareFiles({ base: build.base, edits: { [API]: "api2", "src/y.js": "y" } }));
      expect(names.sort()).toEqual(["App.js", "bayit.json", "src/bayit/Bayit.js", "src/x.js", "src/y.js"]);
    });
  }
});

test("every word on the update's page has its English", () => {
  for (const f of ["UpdateScreen.js", "updates.js"]) {
    const text = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    for (const m of text.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) if (/[א-ת]/.test(m[1])) expect([m[1], typeof en[JSON.parse(`"${m[1]}"`)]]).toEqual([m[1], "string"]);
  }
});
