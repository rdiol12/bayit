/**
 * The colours of an app at the edges of the screen.
 *
 * An app is drawn under the clock and the battery, so nothing it shows is
 * hidden by them (or by the camera). That strip belongs to the app too: it
 * takes the colour the app has right under it, its background or its header,
 * so the app reaches the top of the phone without having to know about it.
 *
 * Read from what the app drew (the plain tree from the sandbox). Pure.
 */
import React from "react";
import { processColor } from "react-native";

/** MiniAppScreen gives it: `report(colors)` from the app, and `bottom` for what is under the tab bar. */
export const EdgeContext = React.createContext(null);

const flat = (style) => {
  if (Array.isArray(style)) return style.reduce((a, s) => Object.assign(a, flat(s)), {});
  return style && typeof style === "object" ? { ...style } : {};
};

/** 0xAARRGGBB of a colour, or null. */
function argb(color) {
  if (typeof color !== "string" && typeof color !== "number") return null;
  const n = processColor(color);
  return typeof n === "number" ? n >>> 0 : null;
}
const isSolid = (color) => {
  const n = argb(color);
  return n !== null && n >>> 24 === 255;
};
/** Whether white is what reads well on a colour (the clock, the battery, the handle). */
export function isDark(color) {
  const n = argb(color);
  if (n === null) return false;
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 153;
}

// What only holds other things. A list scrolls away from the top, so it isn't one.
const BOXES = new Set(["View", "SafeAreaView", "KeyboardAvoidingView", "Pressable", "TouchableOpacity", "AnimatedView", "LinearGradient", "SwipeArea", "TouchArea", "StackHost", "StackScreen"]);

const zero = (...values) => {
  const v = values.find((x) => x !== undefined && x !== null);
  return v === undefined || parseFloat(v) === 0;
};

function ownColor(node, style, edge) {
  if (node.type === "LinearGradient") {
    const list = Array.isArray(node.props?.colors) ? node.props.colors : [];
    const y = (p, other) => (Array.isArray(p) ? p[1] : p?.y) ?? other;
    const upward = y(node.props?.start, 0) > y(node.props?.end, 1);
    const color = list[(edge === "top") === upward ? list.length - 1 : 0];
    return isSolid(color) ? color : null;
  }
  const color = style.backgroundColor ?? (node.type === "ScrollView" ? flat(node.props?.contentContainerStyle).backgroundColor : null);
  return isSolid(color) ? color : null;
}

/** Whether a child lies along the whole top of the box it is in. */
function alongTop(style, box, isFirst) {
  if (parseFloat(style.borderRadius) > 0 || parseFloat(style.borderTopLeftRadius) > 0 || style.transform) return false;
  if (style.position === "absolute") {
    const across = (zero(style.left ?? style.start ?? "x") && zero(style.right ?? style.end ?? "x")) || style.width === "100%";
    return zero(style.top ?? style.inset ?? "x") && (across || (style.inset !== undefined && zero(style.inset)));
  }
  if (!isFirst || !zero(style.marginTop, style.marginVertical, style.margin) || !zero(style.marginHorizontal, style.margin)) return false;
  if (!zero(box.paddingTop, box.paddingVertical, box.padding) || !zero(box.paddingHorizontal, box.padding)) return false;
  if (/^(row|column-reverse)/.test(box.flexDirection || "")) return false;
  if (box.justifyContent && !/^(flex-start|start|space-between|normal)$/.test(box.justifyContent)) return false;
  const align = style.alignSelf && style.alignSelf !== "auto" ? style.alignSelf : box.alignItems;
  return !align || align === "stretch" || style.width === "100%";
}

function look(nodes, box, color) {
  let found = color;
  let isFirst = true;
  for (const node of nodes || []) {
    if (!node || typeof node !== "object") {
      isFirst = false;
      continue;
    }
    const style = flat(node.props?.style);
    if (node.type === "Modal" || node.type === "BottomSheet" || style.display === "none") continue;
    const away = node.type === "StackScreen" && (node.props?.role || "top") !== "top";
    const covers = node.type === "StackScreen" ? !away : alongTop(style, box, isFirst);
    if (style.position !== "absolute") isFirst = false;
    if (!covers || (style.opacity !== undefined && Number(style.opacity) < 1)) continue;
    // What comes later is drawn above what came before.
    found = ownColor(node, style, "top") || found;
    if (BOXES.has(node.type)) found = look(node.children, style, found);
  }
  return found;
}

/** The app's own background: the first box that fills the screen and has a colour. */
function background(nodes) {
  for (const node of nodes || []) {
    if (!node || typeof node !== "object" || node.type === "Modal" || node.type === "BottomSheet") continue;
    if (node.type === "StackScreen" && (node.props?.role || "top") !== "top") continue;
    const color = ownColor(node, flat(node.props?.style), "bottom");
    if (color) return color;
    return BOXES.has(node.type) ? background(node.children.length > 1 && node.type === "StackHost" ? [...node.children].reverse() : node.children) : null;
  }
  return null;
}

/** { top, bottom } of what an app drew; null where it has no colour of its own there. */
export function edgeColors(tree) {
  return { top: look(tree, {}, null), bottom: background(tree) };
}
