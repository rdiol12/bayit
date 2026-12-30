jest.mock("react-native", () => ({ Platform: { OS: "ios" }, Appearance: { setColorScheme() {} }, StyleSheet: { flatten: (s) => s } }));
const kept = {};
const asked = [];
jest.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 5,
  getItemAsync: async (k, o) => (asked.push(o), k in kept ? kept[k] : null),
  setItemAsync: async (k, v, o) => {
    asked.push(o);
    kept[k] = v;
  },
  deleteItemAsync: async (k) => {
    delete kept[k];
  },
}));

import { secretsRequest, removeAppSecrets, fillSecrets, usesSecrets, secretsKey, MAX_SECRETS } from "../appSecrets.js";

const ctx = (appId) => ({ appId });
beforeEach(() => {
  for (const k of Object.keys(kept)) delete kept[k];
  asked.length = 0;
});

test("a secret is kept per app, on this phone only", async () => {
  await secretsRequest({ op: "set", name: "token", value: "abc" }, ctx("m1"));
  expect(await secretsRequest({ op: "get", name: "token" }, ctx("m1"))).toBe("abc");
  expect(await secretsRequest({ op: "get", name: "token" }, ctx("m2"))).toBeNull();
  expect(asked.every((o) => o.keychainAccessible === 5)).toBe(true);
});

test("two saved at once are both kept", async () => {
  await Promise.all([
    secretsRequest({ op: "set", name: "a", value: "1" }, ctx("m1")),
    secretsRequest({ op: "set", name: "b", value: "2" }, ctx("m1")),
  ]);
  expect(JSON.parse(kept[secretsKey("m1")])).toEqual({ a: "1", b: "2" });
});

test("removing the last one, or deleting the app, leaves nothing", async () => {
  await secretsRequest({ op: "set", name: "a", value: "1" }, ctx("m1"));
  await secretsRequest({ op: "remove", name: "a" }, ctx("m1"));
  expect(kept).toEqual({});
  await secretsRequest({ op: "set", name: "a", value: "1" }, ctx("m1"));
  await removeAppSecrets("m1");
  expect(kept).toEqual({});
});

test("an app that isn't saved, a bad name and too much text are refused", async () => {
  await expect(secretsRequest({ op: "get", name: "a" }, ctx(null))).rejects.toThrow();
  await expect(secretsRequest({ op: "set", name: "a b", value: "1" }, ctx("m1"))).rejects.toThrow();
  await expect(secretsRequest({ op: "set", name: "a", value: "x".repeat(MAX_SECRETS) }, ctx("m1"))).rejects.toThrow();
  expect(kept).toEqual({});
});

test("{{secret:name}} is filled in, and a missing one throws", () => {
  expect(usesSecrets('Token="{{secret:token}}"')).toBe(true);
  expect(usesSecrets("{{token}}")).toBe(false);
  expect(fillSecrets('Token="{{secret:token}}"', { token: "abc" })).toBe('Token="abc"');
  expect(() => fillSecrets("{{secret:other}}", { token: "abc" })).toThrow();
  expect(() => fillSecrets("{{secret:constructor}}", {})).toThrow();
});
