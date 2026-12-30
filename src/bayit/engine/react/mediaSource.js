/**
 * What <Video> and <WebPage> may load, checked. Only https: the address
 * often carries a sign-in. Pure.
 */
const isHttps = (uri) => typeof uri === "string" && /^https:\/\/[^\s/]+/i.test(uri);

/** Plain text headers, without line breaks (a header can't smuggle another one in). */
export function cleanHeaders(headers) {
  const out = {};
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) return out;
  for (const [k, v] of Object.entries(headers).slice(0, 20)) {
    if (!/^[\w-]{1,60}$/.test(k) || v == null) continue;
    const value = String(v);
    if (value.length <= 4000 && !/[\r\n\0]/.test(value)) out[k] = value;
  }
  return out;
}

/** { uri, headers, title } from an app, as expo-video takes it, or null. */
export function cleanVideoSource(source, title) {
  const s = typeof source === "string" ? { uri: source } : source;
  if (!isHttps(s?.uri)) return null;
  const headers = cleanHeaders(s.headers);
  const out = { uri: s.uri };
  if (Object.keys(headers).length) out.headers = headers;
  if (title) out.metadata = { title: String(title).slice(0, 200) };
  return out;
}

/** A playback speed the phone's player takes. */
export const cleanRate = (rate) => Math.min(2, Math.max(0.5, Number(rate) || 1));

/** The address of a <WebPage>, or null. */
export const cleanPageUri = (uri) => (isHttps(uri) ? uri : null);

const hostOf = (uri) => (/^https?:\/\/([^/?#]+)/i.exec(String(uri)) || [])[1]?.toLowerCase() || null;

/**
 * Where a page may go: "load" inside the frame, "open" in the phone's
 * browser, or "stop". A link that leaves the page's own site never replaces
 * the page the app showed.
 */
export function pageStep(req, uri, boxed = false) {
  const url = String(req?.url || "");
  if (/^(about:|data:|blob:)/i.test(url)) return "load";
  if (!/^https?:/i.test(url)) return "stop";
  // Parts of the page (its frames) load where they are.
  if (req.isTopFrame === false) return "load";
  // A boxed page stays in its frame: a link that wants the whole window goes to the browser.
  if (boxed && req.isTopFrame === true) return "open";
  return hostOf(url) === hostOf(uri) ? "load" : "open";
}

/**
 * The page around a boxed page: the address runs in a sandboxed frame (no
 * sign-in, no storage, no way out), and what it posts to its parent comes
 * out through ReactNativeWebView.
 */
export function boxedPage(uri) {
  const src = String(uri).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style></head>
<body><iframe id="f" sandbox="allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox" src="${src}"></iframe>
<script>
addEventListener("message", function (e) {
  if (e.source !== document.getElementById("f").contentWindow || !window.ReactNativeWebView) return;
  var text;
  try { text = JSON.stringify(e.data); } catch (x) { return; }
  if (text && text.length < 900000) window.ReactNativeWebView.postMessage(text);
});
</script></body></html>`;
}
