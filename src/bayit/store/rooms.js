/**
 * Games on two phones or more (api.rooms.* in an app), over the store's server.
 *
 * An app never talks to the server itself. It asks here, and gets the room's
 * code, the seats and the messages: not the address, not the sign-in, not the
 * account. The user's name goes to the other players only if they agree.
 * With the store turned off in the settings, nothing here connects.
 */
import { Alert } from "react-native";
import { t } from "../../shared/i18n";
import { ask, loadSession, StoreError } from "./client.js";
import { storeWebLink } from "./link.js";

const INVITE_MS = 15 * 60 * 1000;
let bayit = { on: false, address: null, openStore: null };
const agreed = new Map(); // app id -> show the name? Until Bayit closes.
const inside = new Map(); // app id + code -> { key, token, address }
const waiting = new Set(); // the asks that wait for news
const invites = new Map(); // app id in the store -> { code, until }

/** Bayit tells what the settings say now. Turning the store off ends the games here. */
export function connectRooms(next) {
  bayit = next;
  if (next.on) return;
  for (const c of [...waiting]) c.abort();
  inside.clear();
  invites.clear();
}

/** A link to an app that also carries a room: the app takes it with api.rooms.invited(). */
export function keepInvite(storeId, code) {
  if (code) invites.set(storeId, { code, until: Date.now() + INVITE_MS });
}

const problem = (code, message) => new StoreError(code, message);

const mayPlay = (app, name) =>
  new Promise((ok, no) => {
    const answer = (show) => () => {
      agreed.set(app.id, show);
      ok(show);
    };
    Alert.alert(
      t("לשחק עם אחרים?"),
      t("{0} רוצה לשחק עם טלפונים אחרים דרך החנות. להראות לשחקנים האחרים את השם שלך בחנות, {1}?", app.name, name),
      [
        { text: t("להראות את השם"), onPress: answer(true) },
        { text: t("לשחק בלי שם"), onPress: answer(false) },
        { text: t("ביטול"), style: "cancel", onPress: () => no(problem("declined", t("המשחק עם אחרים בוטל."))) },
      ],
      { cancelable: false },
    );
  });

async function enter(op, args, ctx) {
  const app = ctx.thisApp?.();
  if (!app?.id) throw problem("declined", t("צריך לשמור את האפליקציה לפני שמשחקים עם אחרים."));
  if (!(await ctx.allowInternet?.())) throw problem("declined", t("לאפליקציה הזו אין גישה לאינטרנט"));
  const { address } = bayit;
  const session = await loadSession(address);
  if (!session) {
    Alert.alert(t("צריך חשבון בחנות"), t("כדי לשחק עם טלפון אחר נכנסים לחנות עם שם משתמש. אחר כך חוזרים למשחק."), [
      { text: t("ביטול"), style: "cancel" },
      { text: t("פתיחת החנות"), onPress: () => bayit.openStore?.() },
    ]);
    throw problem("sign_in", t("צריך להתחבר לחנות."));
  }
  const showName = agreed.has(app.id) ? agreed.get(app.id) : await mayPlay(app, session.name);
  const body = { game: String(args.game || ""), players: args.players ?? 2, showName, ...(op === "join" ? { code: String(args.code || "") } : {}) };
  const r = await ask(address, op === "join" ? "/v1/rooms/join" : "/v1/rooms", { body, token: session.token });
  inside.set(`${app.id} ${r.code}`, { key: r.key, token: session.token, address });
  const storeId = (ctx.apps?.() || []).find((a) => a.id === app.id)?.store?.id;
  return { code: r.code, me: r.me, size: r.size, players: r.players, link: storeId ? `${storeWebLink(address, storeId)}?room=${r.code}` : null };
}

async function run(args, ctx) {
  const op = String(args.op || "");
  if (op === "invited") {
    const storeId = (ctx.apps?.() || []).find((a) => a.id === ctx.appId)?.store?.id;
    const invite = storeId && invites.get(storeId);
    if (invite) invites.delete(storeId);
    return invite && invite.until > Date.now() ? invite.code : null;
  }
  if (!bayit.on || !bayit.address) throw problem("store_off", t("כדי לשחק עם טלפון אחר מדליקים את החנות בהגדרות בית."));
  if (op === "create" || op === "join") return enter(op, args, ctx);
  const id = `${ctx.appId} ${args.code}`;
  const room = inside.get(id);
  if (!room || room.address !== bayit.address) throw problem("no_room", t("המשחק הזה כבר נגמר, או שהקוד לא נכון."));
  const { address, token, key } = room;
  if (op === "send") return ask(address, "/v1/rooms/send", { body: { code: args.code, key, id: String(args.id || ""), data: args.data ?? null }, token });
  if (op === "leave") {
    inside.delete(id);
    return ask(address, "/v1/rooms/leave", { body: { code: args.code, key }, token });
  }
  if (op === "next") {
    const ctrl = new AbortController();
    waiting.add(ctrl);
    try {
      const query = `code=${encodeURIComponent(args.code)}&key=${encodeURIComponent(key)}&after=${Number(args.after) || 0}&look=${encodeURIComponent(String(args.look || ""))}`;
      return await ask(address, `/v1/rooms/next?${query}`, { token, seconds: 30, signal: ctrl.signal });
    } finally {
      waiting.delete(ctrl);
    }
  }
  throw new Error(t("פעולה לא מוכרת: {0}", op));
}

/** Answers with { value } or { error }: the app gets the code of what went wrong too. */
export async function roomRequest(args = {}, ctx = {}) {
  try {
    return { value: (await run(args, ctx)) ?? null };
  } catch (e) {
    return { error: { code: e?.code || "server", message: String(e?.message || e) } };
  }
}
