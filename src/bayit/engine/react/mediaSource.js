/**
 * What <WebView> and <VideoView> of a user-built app may load, checked.
 * Only https: the address and its headers often carry a sign-in. Pure.
 */
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isHttps = (uri) => typeof uri === "string" && /^https:\/\/[^\s/]+/i.test(uri);

/** Plain text headers, without line breaks (a header can't smuggle another one in). */
export function cleanHeaders(headers) {
  const out = {};
  if (!isObject(headers)) return out;
  for (const [name, v] of Object.entries(headers).slice(0, 20)) {
    if (!/^[\w-]{1,60}$/.test(name) || v == null) continue;
    const value = String(v);
    if (value.length <= 4000 && !/[\r\n\0]/.test(value)) out[name] = value;
  }
  return out;
}
const withHeaders = (out, headers) => {
  const clean = cleanHeaders(headers);
  return Object.keys(clean).length ? { ...out, headers: clean } : out;
};

/** An app's video source, as expo-video takes it, or null. */
export function cleanVideoSource(source) {
  const s = typeof source === "string" ? { uri: source } : source;
  if (!isHttps(s?.uri)) return null;
  const out = withHeaders({ uri: s.uri }, s.headers);
  if (["auto", "progressive", "hls", "dash", "smoothStreaming"].includes(s.contentType)) out.contentType = s.contentType;
  if (isObject(s.metadata)) {
    const text = (v) => (v == null ? undefined : String(v).slice(0, 200));
    out.metadata = { title: text(s.metadata.title), artist: text(s.metadata.artist) };
    if (isHttps(s.metadata.artwork)) out.metadata.artwork = s.metadata.artwork;
  }
  return out;
}

const between = (v, min, max, other) => (Number.isFinite(Number(v)) && v !== null ? Math.min(max, Math.max(min, Number(v))) : other);
/** The player's settings, where the phone's player can go. */
export const cleanVideoSettings = ({ loop, muted, volume, playbackRate, preservesPitch, interval }) => ({
  loop: !!loop,
  muted: !!muted,
  volume: between(volume, 0, 1, 1),
  playbackRate: between(playbackRate, 0.25, 4, 1),
  preservesPitch: preservesPitch !== false,
  // The app always hears where the video is, about once a second or more often.
  timeUpdateEventInterval: Number(interval) > 0 ? between(interval, 0.25, 1, 1) : 1,
});

/** An app's page, as react-native-webview takes it: an https address, or its own html. Or null. */
export function cleanPageSource(source) {
  if (!isObject(source)) return null;
  if (typeof source.html === "string") return isHttps(source.baseUrl) ? { html: source.html, baseUrl: source.baseUrl } : { html: source.html };
  return isHttps(source.uri) ? withHeaders({ uri: source.uri }, source.headers) : null;
}

/** Whether a page may load an address, itself or in a frame of its own. */
export const mayLoad = (url) => /^(https:\/\/|about:|data:|blob:)/i.test(String(url || ""));
