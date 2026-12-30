import { Platform } from "react-native";
import { api } from "salaryapp";

// Talks to a Jellyfin server. The parts under /device and /courses are a
// private addition to the server (approving devices, a course's files):
// a server without them works too, just without those screens.

export class ServerError extends Error {
  constructor(status, code) {
    super(code || String(status));
    this.status = status;
    this.code = code || null;
  }
}

const HEADER_SAFE = (s) => String(s).replace(/[^\w .-]/g, "");
export const deviceName = Platform.OS === "ios" ? "iPhone" : Platform.OS === "android" ? "Android" : "Web";

/** The value of the Authorization header; `token` may be a {{secret:...}} name. */
export const authValue = (device, token) =>
  `MediaBrowser Client="Bayit", Device="${deviceName}", DeviceId="${HEADER_SAFE(device)}", Version="1.0"` + (token ? `, Token="${token}"` : "");

/** "watch.example.com/" -> "https://watch.example.com", or null when it isn't an https address. */
export function cleanAddress(text) {
  const s = String(text || "").trim().replace(/\/+$/, "").replace(/\/web(\/index\.html)?$/i, "");
  if (!s) return null;
  const full = /^[a-z]+:\/\//i.test(s) ? s : "https://" + s;
  return /^https:\/\/[^\s/@?#]+(\/[^\s?#]*)?$/i.test(full) ? full : null;
}

async function ask(url, { method = "GET", headers = {}, body, auth } = {}) {
  let r;
  try {
    r = await api.fetch(url, {
      method,
      headers: { Accept: "application/json", Authorization: auth, ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new ServerError(0, e.message);
  }
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  if (!r.ok) throw new ServerError(r.status, json && typeof json.error === "string" ? json.error : null);
  return json;
}

/** Signs in with a name and password. Resolves with what to keep: no password in it. */
export async function signIn(server, device, name, password) {
  const info = await ask(server + "/System/Info/Public", { auth: authValue(device) });
  if (!info || !info.Id) throw new ServerError(404, "nojellyfin");
  const r = await ask(server + "/Users/AuthenticateByName", { method: "POST", auth: authValue(device), body: { Username: name, Pw: password } });
  if (!r || !r.AccessToken) throw new ServerError(404, "nojellyfin");
  return { server, device, token: r.AccessToken, user: r.User.Id };
}

const q = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
const TICKS = 10000000;
const seconds = (ticks) => (Number(ticks) || 0) / TICKS;
const ticks = (s) => Math.max(0, Math.round((Number(s) || 0) * TICKS));

// What the phone's own player can play as it is. Anything else the server converts.
const PLAYS = Platform.OS === "android"
  ? { Type: "Video", Container: "mp4,m4v,mov,mkv,webm", VideoCodec: "h264,hevc,vp8,vp9", AudioCodec: "aac,mp3,opus,vorbis,flac" }
  : { Type: "Video", Container: "mp4,m4v,mov", VideoCodec: "h264,hevc", AudioCodec: "aac,mp3,ac3,eac3,alac,flac" };
const PROFILE = {
  MaxStreamingBitrate: 120000000,
  DirectPlayProfiles: [PLAYS],
  TranscodingProfiles: [{ Type: "Video", Context: "Streaming", Protocol: "hls", Container: "ts", VideoCodec: "h264", AudioCodec: "aac", MaxAudioChannels: "2", MinSegments: 1, BreakOnNonKeyFrames: true }],
  CodecProfiles: [],
  SubtitleProfiles: [],
};

const lesson = (x) => ({
  id: x.Id,
  name: x.Name,
  course: x.SeriesName || "",
  courseId: x.SeriesId,
  subjectId: x.SeasonId,
  length: seconds(x.RunTimeTicks),
  at: seconds(x.UserData?.PlaybackPositionTicks),
  done: !!x.UserData?.Played,
  part: Math.min(1, (x.UserData?.PlayedPercentage || 0) / 100),
  tag: x.ImageTags?.Primary || null,
  courseTag: x.SeriesPrimaryImageTag || null,
});

/** Everything the screens ask of the server, for one sign-in. */
export function connect(session) {
  const { server, device, token, user } = session;
  const auth = authValue(device, token);
  const get = (path) => ask(server + path, { auth });
  const post = (path, body = {}) => ask(server + path, { method: "POST", auth, body });
  // Parts a plain Jellyfin doesn't have.
  const extra = (p, none) => p.catch((e) => {
    if (e.status === 404 || e.status === 405) return none;
    throw e;
  });

  return {
    session,
    image: (id, tag, width) => (id && tag ? `${server}/Items/${id}/Images/Primary?${q({ maxWidth: width, quality: 85, tag })}` : null),

    /** { state: "ok" | "wait" | "no", admin, managed }: whether this phone may watch yet. */
    async state() {
      const r = await extra(get("/device/status"), null);
      if (!r || !r.state) return { state: "ok", admin: false, managed: false };
      return { state: r.state, admin: !!r.admin, managed: true };
    },
    devices: () => get("/device/list"),
    setDevice: (key, to) => post("/device/set", { key, to }),
    /** What בית looks at in the background. The sign-in stays in the phone's secure storage: only its name is here. */
    deviceWatch: () => ({ url: server + "/device/list", headers: { Authorization: authValue(device, "{{secret:token}}") } }),

    async courses() {
      const r = await get("/Items?" + q({ userId: user, IncludeItemTypes: "Series", Recursive: true, SortBy: "SortName", Fields: "RecursiveItemCount", EnableImageTypes: "Primary" }));
      return r.Items.map((x) => ({ id: x.Id, name: x.Name, tag: x.ImageTags?.Primary || null, count: x.RecursiveItemCount || 0, left: x.UserData?.UnplayedItemCount ?? null }));
    },
    /** Lessons that were started, then the next one of each course. */
    async next() {
      const common = { userId: user, Limit: 12, EnableImageTypes: "Primary" };
      const [a, b] = await Promise.all([get("/UserItems/Resume?" + q({ ...common, MediaTypes: "Video" })), get("/Shows/NextUp?" + q(common))]);
      const seen = {};
      return [...a.Items, ...b.Items].filter((x) => x.Type === "Episode" && !seen[x.SeriesId] && (seen[x.SeriesId] = 1)).map(lesson);
    },
    async subjects(course) {
      const r = await get(`/Shows/${course}/Seasons?` + q({ userId: user, Fields: "ChildCount", EnableImageTypes: "Primary" }));
      return r.Items.map((x) => ({ id: x.Id, name: x.Name, count: x.ChildCount || 0, left: x.UserData?.UnplayedItemCount ?? null }));
    },
    async lessons(course, subject) {
      const r = await get(`/Shows/${course}/Episodes?` + q({ userId: user, seasonId: subject, EnableImageTypes: "Primary" }));
      return r.Items.map(lesson);
    },
    setDone: (id, on) => ask(`${server}/UserPlayedItems/${id}?` + q({ userId: user }), { method: on ? "POST" : "DELETE", auth }),

    /** Where to play a lesson from. converted: ask the server to convert it (the phone couldn't play it as it is). */
    async play(id, converted = false) {
      const r = await post(`/Items/${id}/PlaybackInfo?` + q({ userId: user }), {
        UserId: user, DeviceProfile: PROFILE, MaxStreamingBitrate: PROFILE.MaxStreamingBitrate, AutoOpenLiveStream: true,
        EnableDirectPlay: !converted, EnableDirectStream: !converted, AllowVideoStreamCopy: !converted,
      });
      const m = r.MediaSources && r.MediaSources[0];
      if (!m) throw new ServerError(404, r.ErrorCode || "nosource");
      const direct = m.SupportsDirectPlay && !converted;
      if (!direct && !m.TranscodingUrl) throw new ServerError(404, "nosource");
      const box = String(m.Container || "mp4").split(",")[0].toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
      const uri = direct
        ? `${server}/Videos/${id}/stream.${box}?` + q({ static: true, mediaSourceId: m.Id, playSessionId: r.PlaySessionId, tag: m.ETag })
        : server + m.TranscodingUrl;
      return { uri, headers: { Authorization: auth }, direct, item: id, media: m.Id, play: r.PlaySessionId };
    },
    /** Tells the server where the lesson is: "" when it starts, "/Progress", "/Stopped". */
    report: (what, p, position, paused) =>
      post("/Sessions/Playing" + what, {
        ItemId: p.item, MediaSourceId: p.media, PlaySessionId: p.play, PositionTicks: ticks(position), IsPaused: !!paused, CanSeek: true,
        PlayMethod: p.direct ? "DirectPlay" : "Transcode",
      }),

    /** The files of a course, a subject or a lesson: { dir, ticket, groups: [{ name, files }] }, or null. */
    async files(id) {
      const r = await extra(get("/courses/of?id=" + id), null);
      return r && r.groups && r.groups.length ? r : null;
    },
    // The ticket in the address opens this one course, for a few hours.
    fileUrl: (d, path) => [server + "/courses/f", d.ticket, encodeURIComponent(d.dir), ...path.split("/").map(encodeURIComponent)].join("/"),
    fileDone: (dir, path, on) => post("/courses/save", { dir, done: path, on }),
    fileAnswers: (dir, scope, saved) => post("/courses/save", { dir, scope, saved }),
    signOut: () => post("/Sessions/Logout").catch(() => {}),
  };
}
