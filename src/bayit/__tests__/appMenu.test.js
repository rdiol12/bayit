jest.mock("react-native", () => ({ Appearance: { setColorScheme() {}, getColorScheme: () => "light" } }));
import { appMenu, cleanAppName, ipaMenu, salaryMenu, NAME_LIMIT } from "../appMenuItems.js";
import { setLanguage } from "../../shared/i18n";

const all = new Proxy({}, { get: () => () => {} });
const keys = (menu) => menu.groups.map((g) => g.map((r) => r.key).join(" "));
const row = (menu, key) => menu.groups.flat().find((r) => r.key === key);

afterEach(() => setLanguage("he"));

describe("the menu of an app", () => {
  test("one made by hand, or one from long ago with almost nothing saved about it", () => {
    for (const app of [{ id: "a", name: "יומן" }, { id: "a", name: "יומן", layout: { tabs: [] }, modules: [], permissions: {}, savedAt: 1 }])
      expect(keys(appMenu(app, {}, all))).toEqual(["open", "home widget start", "edit rename update share", "remove"]);
  });

  test("deleting is always there, alone and last, and is marked as the dangerous one", () => {
    for (const menu of [appMenu({ id: "a", name: "x", store: { id: "abcdefghij", by: "maya" } }, { storeOn: true }, all), ipaMenu({ id: "b", name: "y" }, all)]) {
      expect(menu.groups.at(-1).map((r) => r.key)).toEqual(["remove"]);
      expect(menu.groups.flat().filter((r) => r.danger).map((r) => r.key)).toEqual(["remove"]);
    }
  });

  test("the salary app is part of בית: no renaming, sharing or deleting", () => {
    expect(keys(salaryMenu({}, all))).toEqual(["open", "home widget start", "settings"]);
  });

  test("the store's row only while the store is on: its page for an app from there, uploading for the rest", () => {
    const own = { id: "a", name: "x" };
    const added = { ...own, store: { id: "abcdefghij", by: "maya", version: 1 } };
    expect(row(appMenu(added, { storeOn: false }, all), "store")).toBeUndefined();
    expect(row(appMenu(own, { storeOn: true }, all), "store").label).toBe("העלאה לחנות");
    expect(row(appMenu(added, { storeOn: true }, all), "store").label).toBe("העמוד בחנות");
    expect(appMenu(added, {}, all).note).toBe("מהחנות, מאת maya");
    expect(appMenu({ ...own, store: { ...added.store, mine: true } }, {}, all).note).toBeNull();
  });

  test("a row that the place can't do isn't shown, nor a group left with none", () => {
    const menu = appMenu({ id: "a", name: "x" }, {}, { open: () => {}, file: () => {} });
    expect(keys(menu)).toEqual(["open", "share"]);
    expect(row(menu, "share").rows.map((r) => r.key)).toEqual(["file"]);
    expect(keys(appMenu({ id: "a" }, {}, {}))).toEqual([]);
  });

  test("the app that opens with בית has a check mark", () => {
    expect(row(appMenu({ id: "a", name: "x" }, { isStart: true }, all), "start").on).toBe(true);
    expect(row(appMenu({ id: "a", name: "x" }, {}, all), "start").on).toBe(false);
  });

  test("renaming says that an icon already on the phone keeps its name", () => {
    expect(row(appMenu({ id: "a", name: "x" }, { onHome: true }, all), "rename").rename.hint).toBeTruthy();
    expect(row(appMenu({ id: "a", name: "x" }, {}, all), "rename").rename.hint).toBeNull();
  });

  test("an .ipa app: the way back only for one that replaces בית, by what it is now", () => {
    expect(keys(ipaMenu({ id: "b", name: "y", kind: "native" }, all))).toEqual(["open", "home", "details files data export back", "remove"]);
    expect(keys(ipaMenu({ id: "b", name: "y", kind: "web" }, all))[2]).toBe("details files data export");
    expect(row(ipaMenu({ id: "b", kind: "native", backButton: false }, all), "back").label).toBe("הצגת כפתור החזרה");
  });

  test("no Hebrew is left in the English menu", () => {
    setLanguage("en");
    const menus = [appMenu({ id: "a", store: { id: "abcdefghij", by: "maya" } }, { onHome: true, storeOn: true }, all), appMenu({ id: "a" }, { storeOn: true }, all), salaryMenu({}, all), ipaMenu({ id: "b", kind: "native" }, all)];
    expect(JSON.stringify(menus)).not.toMatch(/[\u0590-\u05FF]/);
  });
});

describe("a new name", () => {
  test("is trimmed and kept to the length a name can have", () => {
    expect(cleanAppName("  הקופה   שלי ", "x")).toBe("הקופה שלי");
    expect(cleanAppName("a".repeat(90), "x")).toHaveLength(NAME_LIMIT);
  });
  test("empty, blank or the same: nothing to save", () => {
    for (const typed of ["", "   ", null, "יומן", " יומן "]) expect(cleanAppName(typed, "יומן")).toBeNull();
  });
});
