import { cleanHeaders, cleanVideoSource, cleanRate, cleanPageUri, pageStep, boxedPage } from "../react/mediaSource.js";

test("a video loads only over https, with plain headers", () => {
  expect(cleanVideoSource({ uri: "http://x.com/a.mp4" })).toBeNull();
  expect(cleanVideoSource({ uri: "file:///a.mp4" })).toBeNull();
  expect(cleanVideoSource(null)).toBeNull();
  expect(cleanVideoSource({ uri: "https://x.com/a.mp4", headers: { Authorization: "T" } }, "One")).toEqual({
    uri: "https://x.com/a.mp4",
    headers: { Authorization: "T" },
    metadata: { title: "One" },
  });
  expect(cleanHeaders({ "Bad Name": "x", A: "1\r\nB: 2", C: 3 })).toEqual({ C: "3" });
});

test("speeds stay where the phone's player can go", () => {
  expect([cleanRate(undefined), cleanRate(9), cleanRate(0.1), cleanRate(1.5)]).toEqual([1, 2, 0.5, 1.5]);
});

test("a page keeps to its own site; other links go to the browser", () => {
  const uri = "https://x.com/a/b.html";
  expect(cleanPageUri("javascript:alert(1)")).toBeNull();
  expect(pageStep({ url: "https://x.com/c.html", isTopFrame: true }, uri)).toBe("load");
  expect(pageStep({ url: "https://other.com/", isTopFrame: true }, uri)).toBe("open");
  expect(pageStep({ url: "https://other.com/", isTopFrame: false }, uri)).toBe("load");
  expect(pageStep({ url: "tel:123", isTopFrame: true }, uri)).toBe("stop");
  // In a box, a link that wants the whole window never replaces the box.
  expect(pageStep({ url: "https://x.com/c.html", isTopFrame: true }, uri, true)).toBe("open");
  expect(pageStep({ url: "https://x.com/c.html", isTopFrame: false }, uri, true)).toBe("load");
});

test("the box can't be broken by the address", () => {
  const html = boxedPage('https://x.com/a"><script>alert(1)</script>&b');
  expect(html).toContain('src="https://x.com/a&quot;>&lt;script>alert(1)&lt;/script>&amp;b"');
  expect(html).not.toContain("allow-same-origin");
});
