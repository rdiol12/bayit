jest.mock("react-native", () => ({ Platform: { OS: "ios" }, Appearance: { setColorScheme() {} }, StyleSheet: { flatten: (s) => s } }));
const mockKept = {};
const mockAsked = [];
jest.mock("expo-secure-store", () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItemAsync: async (k, o) => (mockAsked.push(o), k in mockKept ? mockKept[k] : null),
  setItemAsync: async (k, v, o) => {
    if (!/^[\w.-]+$/.test(k)) throw new Error("Invalid key");
    mockAsked.push(o);
    mockKept[k] = v;
  },
  deleteItemAsync: async (k) => {
    delete mockKept[k];
  },
}));

import { secretsRequest, removeAppSecrets, secretKey, secretNamesKey, MAX_SECRETS, MAX_SECRET_BYTES } from "../appSecrets.js";

const ask = (appId, op, name, value) => secretsRequest({ op, name, value }, { appId });
beforeEach(() => {
  for (const k of Object.keys(mockKept)) delete mockKept[k];
  mockAsked.length = 0;
});

test("an app reads back its own secret, kept on this phone only", async () => {
  await ask("m1", "set", "token", "abc");
  expect(await ask("m1", "get", "token")).toBe("abc");
  expect(await ask("m1", "get", "other")).toBeNull();
  expect(mockAsked.length).toBeGreaterThan(0);
  expect(mockAsked.every((o) => o.keychainAccessible === 6)).toBe(true);
});

test("an app never reaches the secrets of another", async () => {
  await ask("m1", "set", "token", "abc");
  expect(await ask("m2", "get", "token")).toBeNull();
  await ask("m2", "remove", "token");
  await ask("m2", "set", "token", "mine");
  expect(await ask("m1", "get", "token")).toBe("abc");
  // The app is who בית says it is, whatever the request says.
  expect(await secretsRequest({ op: "get", name: "token", appId: "m1", app: "m1" }, { appId: "m3" })).toBeNull();
  // Names that try to look like another app's place, or like the list of names.
  for (const name of ["m1.token", "../m1.token", ".m1.token", "names.m1"]) expect(await ask("m2", "get", name).catch(() => null)).toBeNull();
  expect(secretKey("a", "b.c")).not.toBe(secretKey("a.b".replace(".", "-"), "c"));
  expect(() => secretKey("a.b", "c")).toThrow();
  expect(secretKey("a", "x").startsWith(secretNamesKey("a"))).toBe(false);
});

test("two saved at once are both kept, and deleting the app forgets only its own", async () => {
  await Promise.all([ask("m1", "set", "a", "1"), ask("m1", "set", "b", "2"), ask("m2", "set", "a", "3")]);
  expect(JSON.parse(mockKept[secretNamesKey("m1")])).toEqual(["a", "b"]);
  await removeAppSecrets("m1");
  expect(Object.keys(mockKept).sort()).toEqual([secretKey("m2", "a"), secretNamesKey("m2")].sort());
  await ask("m2", "remove", "a");
  expect(mockKept).toEqual({});
});

test("an app that isn't saved, a bad name, too much text and too many are refused", async () => {
  await expect(ask(null, "get", "a")).rejects.toThrow();
  await expect(ask("m1", "set", "a b", "1")).rejects.toThrow();
  await expect(ask("m1", "set", "", "1")).rejects.toThrow();
  await expect(ask("m1", "set", "a", "x".repeat(MAX_SECRET_BYTES + 1))).rejects.toThrow();
  await expect(ask("m1", "set", "a", "א".repeat(MAX_SECRET_BYTES / 2 + 1))).rejects.toThrow();
  await expect(ask("m1", "steal", "a")).rejects.toThrow();
  expect(mockKept).toEqual({});
  for (let i = 0; i < MAX_SECRETS; i++) await ask("m1", "set", `n${i}`, "x");
  await expect(ask("m1", "set", "more", "x")).rejects.toThrow();
  await ask("m1", "set", "n0", "y"); // one it already has can change
  expect(await ask("m1", "get", "n0")).toBe("y");
});
