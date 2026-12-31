/**
 * What an app's code does to a part of its own screen through a ref:
 * focus(), scrollTo(), measure(), a picture of it, or its camera.
 * ReactTree keeps the real parts here by the node's id (viewRefs().set).
 */
import { t } from "../../../shared/i18n";

/** One app's parts: Map node id -> the real component. */
export const viewRefs = () => new Map();

const OPS = ["focus", "blur", "clear", "scrollTo", "scrollToEnd", "measure", "capture", "cameraPhoto", "cameraRecord", "cameraStop", "cameraPause"];

// The question can come before the part is on the screen: wait for it a little.
async function partOf(views, id) {
  for (let i = 0; i < 40; i++) {
    const v = views?.get(id);
    if (v) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
  return null;
}

export async function viewRequest(views, args = {}, ctx = {}) {
  const op = String(args.op || "");
  if (op === "dismissKeyboard") {
    require("react-native").Keyboard.dismiss();
    return true;
  }
  if (op === "imageSize") {
    const { Image } = require("react-native");
    const uri = String(args.uri || "");
    if (/^https?:/i.test(uri) && !(await ctx.allowInternet?.())) throw new Error(t("לאפליקציה הזו אין גישה לאינטרנט"));
    return new Promise((ok, bad) => Image.getSize(uri, (width, height) => ok({ width, height }), bad));
  }
  if (!OPS.includes(op)) throw new Error(t("פעולה לא מוכרת: {0}", op));
  const v = await partOf(views, Number(args.id));
  if (!v) throw new Error(t("החלק הזה כבר לא על המסך"));
  switch (op) {
    case "focus":
    case "blur":
    case "clear":
      v[op]?.();
      return true;
    case "scrollTo":
      v.scrollTo?.({ x: Number(args.x) || 0, y: Number(args.y) || 0, animated: args.animated !== false });
      return true;
    case "scrollToEnd":
      v.scrollToEnd?.({ animated: args.animated !== false });
      return true;
    case "measure":
      return new Promise((ok, bad) => {
        if (!v.measureInWindow) return bad(new Error("measure"));
        v.measureInWindow((x, y, width, height) => ok({ x, y, width, height }));
      });
    case "capture": {
      const { captureRef } = require("react-native-view-shot");
      const format = args.format === "jpg" ? "jpg" : "png";
      const size = {};
      if (Number(args.width) > 0) size.width = Number(args.width);
      if (Number(args.height) > 0) size.height = Number(args.height);
      const how = args.result === "base64" ? "base64" : args.result === "data-uri" ? "data-uri" : "tmpfile";
      const r = await captureRef(v, { format, quality: args.quality ? Number(args.quality) : 1, result: how, ...size });
      if (how !== "tmpfile") return r;
      const { keepImage } = require("../miniAppFiles.js");
      return ctx.appId ? keepImage(ctx.appId, /^\w+:/.test(r) ? r : `file://${r}`) : r;
    }
    case "cameraPhoto": {
      const p = await v.takePictureAsync({ quality: args.quality ? Number(args.quality) : 0.8, base64: args.base64 === true });
      const { keepImage } = require("../miniAppFiles.js");
      return { uri: await keepImage(ctx.appId, p.uri), width: p.width, height: p.height, format: p.format || "jpg", ...(args.base64 ? { base64: p.base64 } : {}) };
    }
    case "cameraRecord": {
      const { allowedFor } = require("../phoneKit.js");
      if (!(await allowedFor("microphone", ctx))) throw new Error(t("לא ניתנה הרשאה"));
      const r = await v.recordAsync({ maxDuration: Math.min(Number(args.maxDuration) || 300, 600) });
      const { keepImage } = require("../miniAppFiles.js");
      return r ? { uri: await keepImage(ctx.appId, r.uri) } : null;
    }
    case "cameraStop":
      v.stopRecording?.();
      return true;
    case "cameraPause":
      await (args.on ? v.resumePreview?.() : v.pausePreview?.());
      return true;
  }
  return null;
}
