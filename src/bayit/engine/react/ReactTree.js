/**
 * Draws a React mini app's tree (built in the sandbox, see the "jsx"
 * language in scripts/langs/adapters.js) with real native components.
 *
 * Node: { id, type, props, events?: [propName], children?: [node | string] }.
 * A function prop arrives as a name in `events`; calling it sends
 * { type: "event", h: "<id>:<prop>", args } back to the sandbox.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  View,
  Image,
  ScrollView,
  TextInput,
  Switch,
  Pressable,
  TouchableOpacity,
  Button,
  ActivityIndicator,
  KeyboardAvoidingView,
  RefreshControl,
  Text as RNText,
} from "react-native";
import Text from "../../../shared/i18n/Text";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import AppMap from "./MapPart.js";
import AppWebView from "./WebPart.js";
import AppVideo from "./VideoPart.js";
import Svg, { Path, Circle, Rect, Line, Polyline, Polygon, G, Text as SvgTextBase, Ellipse } from "react-native-svg";
import Animated, { FadeIn, FadeInUp, FadeInDown, SlideInRight, SlideInLeft, ZoomIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { isRTL, t } from "../../../shared/i18n";
import { nativeComponent, toPlain } from "../native/nativeBridge.js";
import { StatusBar } from "expo-status-bar";
import { edgeColors, isDark } from "./edgeColors.js";
import { nativeHostView } from "../native/hostView.js";
import { scrollProps } from "./scrollStyle.js";
import { iconName } from "./iconNames.js";
import { AppBottomSheet, AppDatePicker, AppSwipeRow, AppStackHost, AppStackScreen, AppDrawPad, AppTouchArea, AppFollow, AppSwipeArea, GestureRefsContext } from "./AppParts.js";

const SVG_PARTS = { Svg, Path, Circle, Rect, Line, Polyline, Polygon, G, Ellipse };
const ENTERING = {
  fade: () => FadeIn.duration(220),
  up: () => FadeInUp.duration(260),
  down: () => FadeInDown.duration(260),
  zoom: () => ZoomIn.duration(220),
  // A new screen comes in from where "forward" is.
  slide: () => (isRTL() ? SlideInLeft : SlideInRight).duration(260),
  // Going back: from the other side.
  slideBack: () => (isRTL() ? SlideInRight : SlideInLeft).duration(260),
};

const NetContext = React.createContext(false);
const DirContext = React.createContext("ltr");
// What a ref in the app's code reaches (viewRefs.js), and values that move
// without the whole screen being drawn again (liveParts below).
const PartsContext = React.createContext({ views: null, live: null });
const PermissionsContext = React.createContext(null);

/**
 * Props that changed on their own since the last whole tree (animations):
 * take(list) sets them, and only those parts are drawn again. A new tree has
 * them in it already, so it starts empty: clear().
 */
export function liveParts() {
  const now = new Map();
  const heard = new Map();
  return {
    take(list) {
      for (const [id, props] of list || []) {
        now.set(id, { ...(now.get(id) || {}), ...props });
        heard.get(id)?.();
      }
    },
    clear: () => now.clear(),
    get: (id) => now.get(id),
    hear(id, f) {
      heard.set(id, f);
      return () => heard.get(id) === f && heard.delete(id);
    },
  };
}

// Only pictures already on the phone, or inside the code: no network.
// Pictures from the internet only for apps the user allowed it.
export const safeImageUri = (uri, allowNet = false) =>
  typeof uri === "string" &&
  (/^(data:image\/|file:|content:|ph:|assets-library:|blob:)/i.test(uri) || (allowNet && /^https:\/\//i.test(uri)))
    ? uri
    : null;

// What each event sends back: only plain values, never native event objects.
// Touches give where the finger is, so apps can drag, draw and play.
const touch = (e) => {
  const ne = e?.nativeEvent || {};
  // The web gives raw touch events: the finger is in touches[0].
  const n = ne.pageX === undefined ? ne.touches?.[0] || ne.changedTouches?.[0] || ne : ne;
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10) / 10 : 0);
  let lx = n.locationX;
  let ly = n.locationY;
  // Raw web touches have no position inside the view: work it out from the box.
  const box = lx === undefined && typeof e?.currentTarget?.getBoundingClientRect === "function" ? e.currentTarget.getBoundingClientRect() : null;
  if (box && typeof n.clientX === "number") {
    lx = n.clientX - box.left;
    ly = n.clientY - box.top;
  }
  const at = { locationX: num(lx), locationY: num(ly), pageX: num(n.pageX), pageY: num(n.pageY) };
  // More than one finger: where each of them is.
  const all = ne.touches && ne.touches.length > 1 ? Array.from(ne.touches).slice(0, 5) : null;
  if (all) at.touches = all.map((f) => ({ pageX: num(f.pageX), pageY: num(f.pageY), locationX: num(f.locationX), locationY: num(f.locationY), identifier: f.identifier }));
  return [at];
};
const scrolled = (e) => {
  const ne = e?.nativeEvent || {};
  const o = ne.contentOffset || {};
  const box = (b) => ({ width: b?.width || 0, height: b?.height || 0 });
  return [{ x: o.x || 0, y: o.y || 0, content: box(ne.contentSize), size: box(ne.layoutMeasurement) }];
};
const EVENT_ARGS = {
  onPress: touch,
  onPressIn: touch,
  onPressOut: touch,
  onLongPress: touch,
  onTouchStart: touch,
  onTouchMove: touch,
  // The fingers still down come with it: with one left, a pinch isn't over.
  onTouchEnd: (e) => {
    const [at] = touch(e);
    const left = e?.nativeEvent?.touches?.length || 0;
    return [left && !at.touches ? { ...at, touches: Array.from(e.nativeEvent.touches).slice(0, 5).map((f) => ({ pageX: f.pageX || 0, pageY: f.pageY || 0 })) } : at];
  },
  onTouchCancel: touch,
  onLayout: (e) => {
    const l = e?.nativeEvent?.layout || {};
    return [{ x: l.x || 0, y: l.y || 0, width: l.width || 0, height: l.height || 0 }];
  },
  onScroll: scrolled,
  onScrollBeginDrag: scrolled,
  onScrollEndDrag: scrolled,
  onMomentumScrollBegin: scrolled,
  onMomentumScrollEnd: scrolled,
  onContentSizeChange: (w, h) => (typeof w === "number" ? [w, h] : [{ contentSize: { width: w?.nativeEvent?.contentSize?.width || 0, height: w?.nativeEvent?.contentSize?.height || 0 } }]),
  onKeyPress: (e) => [{ key: String(e?.nativeEvent?.key ?? "") }],
  onSelectionChange: (e) => [{ selection: toPlain(e?.nativeEvent?.selection) ?? null }],
  onChangeText: (text) => [String(text)],
  onChange: (v) => [toPlain(v?.nativeEvent ?? v) ?? null],
  onAction: (key) => [String(key)],
  onBack: () => [],
  onStroke: (s) => [toPlain(s) ?? null],
  onMove: (p) => [toPlain(p) ?? null],
  onDrop: (p) => [toPlain(p) ?? null],
  onValueChange: (v) => [v],
  onSubmitEditing: (e) => [{ text: e?.nativeEvent?.text ?? "" }],
  onEndEditing: (e) => [{ text: e?.nativeEvent?.text ?? "" }],
};
// A native package's own events (a map moved, a marker pressed): what they
// carry, as plain values.
const plainArgs = (args) => args.slice(0, 3).map((a) => toPlain(a?.nativeEvent ?? a) ?? null);
const argsOf = (name, args, isNative) => (EVENT_ARGS[name] && !isNative ? EVENT_ARGS[name](...args) : isNative ? plainArgs(args) : []);

function eventProps(node, send) {
  const out = {};
  const isNative = String(node.type).startsWith("Native:");
  for (const name of node.events || []) {
    out[name] = (...args) => send({ type: "event", h: `${node.id}:${name}`, args: argsOf(name, args, isNative) });
  }
  return out;
}

// A text field keeps its own text while typing, so the round trip to the
// sandbox never moves the cursor; it takes the app's value when it changes.
function MiniTextInput({ node, send, partRef }) {
  const { value, ...rest } = node.props;
  const [text, setText] = useState(value ?? rest.defaultValue ?? "");
  const last = useRef(value);
  // What was typed but not yet answered: the app's value comes back a moment
  // after each key, so an older answer must not wipe the keys typed since.
  const typed = useRef([]);
  useEffect(() => {
    if (value !== undefined && value !== last.current) {
      const v = String(value);
      const i = typed.current.indexOf(v);
      if (i >= 0) {
        // An answer to typing: keep the text unless nothing newer is on its way.
        typed.current = typed.current.slice(i + 1);
      } else {
        // The app set the value itself.
        typed.current = [];
        setText(v);
      }
    }
    last.current = value;
  }, [value]);
  const events = eventProps(node, send);
  return (
    <TextInput
      {...rest}
      {...events}
      ref={partRef}
      value={String(text)}
      onChangeText={(v) => {
        setText(v);
        if (value !== undefined) typed.current = [...typed.current.slice(-20), v];
        events.onChangeText?.(v);
      }}
      onBlur={(e) => {
        typed.current = [];
        events.onBlur?.(e);
      }}
    />
  );
}

function renderChildren(children, send, inText) {
  return (children || []).map((child, i) =>
    typeof child === "string" ? (
      inText ? (
        child
      ) : (
        // Plain text outside <Text> would crash React Native.
        <Text key={`t${i}`}>{child}</Text>
      )
    ) : (
      <MiniNode key={child.id} node={child} send={send} inText={inText} />
    ),
  );
}

// A pop-up window is a new root: it gets the app's direction again.
function ModalBody({ style, children }) {
  const dir = React.useContext(DirContext);
  return <View style={[{ flex: 1, direction: dir }, style]}>{children}</View>;
}

/** A screen that covers the whole phone may have another colour than the app: the clock is read on it. */
function ModalClock({ node }) {
  const { visible, transparent, presentationStyle, style } = node.props || {};
  if (!visible || transparent || (presentationStyle && presentationStyle !== "fullScreen")) return null;
  const { top } = edgeColors([{ type: "View", props: { style }, children: node.children }]);
  return top ? <StatusBar style={isDark(top) ? "light" : "dark"} /> : null;
}

// A native package's view (Expo UI's SwiftUI / Jetpack Compose, a map...),
// made directly: Expo UI looks at its children's own types (Text inside Text,
// Picker items), so they can't be wrapped in MiniNode.
function nativeElement(node, send, key) {
  const [, pkg, name] = String(node.type).split(":");
  const Comp = nativeComponent(pkg, name);
  if (!Comp) return <MiniNode key={key} node={node} send={send} />;
  const { __text, ...props } = node.props || {};
  const events = {};
  for (const ev of node.events || []) {
    const h = `${node.id}:${ev}`;
    const m = /^modifiers\.(\d+)$/.exec(ev);
    if (m) {
      // A modifier that reports back: Expo UI calls its eventListener.
      const i = Number(m[1]);
      if (Array.isArray(props.modifiers) && props.modifiers[i]) {
        props.modifiers = props.modifiers.slice();
        props.modifiers[i] = { ...props.modifiers[i], eventListener: (p) => send({ type: "event", h, args: [toPlain(p) ?? null] }) };
      }
    } else events[ev] = (...args) => send({ type: "event", h, args: argsOf(ev, args, true) });
  }
  const kids = (node.children || []).map((child, i) =>
    typeof child === "string"
      ? child
      : String(child.type).startsWith("Native:")
        ? nativeElement(child, send, child.id)
        : <MiniNode key={child.id} node={child} send={send} />,
  );
  return React.createElement(Comp, { key, ...props, ...events }, ...(kids.length ? kids : __text !== undefined ? [__text] : []));
}

const CAMERA = {
  load() {
    try {
      return require("expo-camera").CameraView;
    } catch {
      return null;
    }
  },
};
// The camera on the app's screen: only once the user allowed this app the camera.
function MiniCamera({ node, send, partRef }) {
  const allowed = React.useContext(PermissionsContext)?.camera === true;
  const { barcodeScannerSettings, ...props } = node.props || {};
  const Camera = allowed ? CAMERA.load() : null;
  const on = (name, pick) => ((node.events || []).includes(name) ? (e) => send({ type: "event", h: `${node.id}:${name}`, args: [pick(e)] }) : undefined);
  const last = useRef({ data: null, at: 0 });
  if (!Camera) return <View style={[{ backgroundColor: "#000" }, props.style]}>{renderChildren(node.children, send)}</View>;
  const scanned = on("onBarcodeScanned", (e) => e);
  return (
    <View style={props.style}>
      <Camera
        {...props}
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
        ref={partRef}
        barcodeScannerSettings={barcodeScannerSettings}
        onCameraReady={on("onCameraReady", () => null)}
        onMountError={on("onMountError", (e) => ({ message: String(e?.message || "") }))}
        onBarcodeScanned={
          scanned
            ? (e) => {
                // The same code is seen many times a second: told once a second.
                const now = Date.now();
                if (last.current.data === e?.data && now - last.current.at < 1000) return;
                last.current = { data: e?.data, at: now };
                scanned({ data: String(e?.data ?? ""), type: String(e?.type ?? ""), bounds: toPlain(e?.bounds) ?? null, cornerPoints: toPlain(e?.cornerPoints) ?? [] });
              }
            : undefined
        }
      />
      {renderChildren(node.children, send)}
    </View>
  );
}

function MiniPicker({ node, send }) {
  const { items = [], index = 0, enabled, style, itemStyle } = node.props || {};
  let Picker = null;
  try {
    Picker = require("@react-native-picker/picker").Picker;
  } catch {}
  if (!Picker) return null;
  return (
    <Picker selectedValue={String(index)} enabled={enabled !== false} style={style} itemStyle={itemStyle} onValueChange={(v) => send({ type: "event", h: `${node.id}:onAction`, args: [String(v)] })}>
      {items.map((x, i) => (
        <Picker.Item key={i} label={String(x?.label ?? "")} value={String(i)} color={x?.color} />
      ))}
    </Picker>
  );
}

// A blurred or glass background, as this build has it; a plain see-through one otherwise.
function MiniGlass({ kind, props, children }) {
  const style = [{ overflow: "hidden" }, props.style];
  try {
    if (kind === "Blur") {
      const { BlurView } = require("expo-blur");
      return <BlurView intensity={Number(props.intensity ?? 50)} tint={props.tint} style={style}>{children}</BlurView>;
    }
    const { GlassView, isLiquidGlassAvailable } = require("expo-glass-effect");
    if (isLiquidGlassAvailable()) return <GlassView glassEffectStyle={props.glassEffectStyle || "regular"} tintColor={props.tintColor} isInteractive={!!props.isInteractive} style={style}>{children}</GlassView>;
  } catch {}
  return <View style={[{ backgroundColor: "rgba(255,255,255,0.6)" }, ...style]}>{children}</View>;
}

const hasIcon = (name) => Object.prototype.hasOwnProperty.call(Ionicons.glyphMap || {}, name);

// A part a ref points at, or one that moves by itself (an animation).
export const MiniNode = React.memo(function MiniNode({ node, send, inText = false }) {
  return node.ref ? <LiveNode node={node} send={send} inText={inText} /> : <PlainNode node={node} send={send} inText={inText} />;
});

function LiveNode({ node, send, inText }) {
  const { views, live } = React.useContext(PartsContext);
  const [, draw] = useState(0);
  useEffect(() => live?.hear(node.id, () => draw((n) => n + 1)), [live, node.id]);
  const partRef = React.useCallback(
    (v) => {
      if (!views) return;
      if (v) views.set(node.id, v);
      else views.delete(node.id);
    },
    [views, node.id],
  );
  const now = live?.get(node.id);
  return <PlainNode node={now ? { ...node, props: { ...node.props, ...now } } : node} send={send} inText={inText} partRef={partRef} />;
}

// Drawn again only when its own node changed: the tree keeps the same
// objects for the parts a change didn't touch (see treePatch.js).
const PlainNode = React.memo(function PlainNode({ node, send, inText = false, partRef }) {
  const allowNet = React.useContext(NetContext);
  const dir = React.useContext(DirContext);
  // On the phone, text starts at the right in a right-to-left app; the web
  // decides by the first letter, so "₪210" would start at the left there.
  const webRtlText = (style) => (Platform.OS === "web" && dir === "rtl" ? [{ textAlign: "right" }, style] : style);
  const { __text, ...props } = node.props || {};
  const events = eventProps(node, send);
  if (String(node.type).startsWith("Native:")) {
    // A component from a native package compiled into this build.
    const [, pkg, name] = node.type.split(":");
    const Comp = nativeComponent(pkg, name);
    if (!Comp) {
      return (
        <View style={[{ padding: 12, borderRadius: 10, backgroundColor: "#FFF3CD" }, props.style]}>
          <RNText style={{ color: "#7A5A00" }}>{t("{0} לא נמצאת בגרסה הזו של בית. מוסיפים אותה לבנייה הבאה.", pkg)}</RNText>
        </View>
      );
    }
    return nativeElement(node, send);
  }
  if (node.type === "NativeObjectView") {
    // A native view the app made through the bridge (objc / java).
    const Host = nativeHostView();
    if (!Host) {
      return (
        <View style={[{ padding: 12, borderRadius: 10, backgroundColor: "#FFF3CD" }, props.style]}>
          <RNText style={{ color: "#7A5A00" }}>{t("צריך גרסה חדשה של בית פעם אחת, עם תצוגות של הטלפון")}</RNText>
        </View>
      );
    }
    return <Host refId={props.refId || null} style={props.style} />;
  }
  switch (node.type) {
    case "Text":
      return inText ? (
        <RNText {...props} {...events} ref={partRef}>
          {node.children ? renderChildren(node.children, send, true) : __text}
        </RNText>
      ) : (
        <Text {...props} style={webRtlText(props.style)} {...events} ref={partRef}>
          {node.children ? renderChildren(node.children, send, true) : __text}
        </Text>
      );
    case "Image": {
      const uri = safeImageUri(props.source?.uri ?? props.src, allowNet);
      return uri ? <Image {...props} {...events} source={{ uri }} ref={partRef} /> : <View style={props.style} />;
    }
    case "ScrollView": {
      const { refreshing, refreshTint, ...rest } = props;
      const { onRefresh, ...on } = events;
      return (
        <ScrollView {...scrollProps(rest)} {...on} ref={partRef} refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={refreshTint} /> : undefined}>
          {renderChildren(node.children, send)}
        </ScrollView>
      );
    }
    case "KeyboardAvoidingView":
      return (
        <KeyboardAvoidingView {...props} {...events} behavior={props.behavior || (Platform.OS === "ios" ? "padding" : undefined)} ref={partRef}>
          {renderChildren(node.children, send)}
        </KeyboardAvoidingView>
      );
    case "Camera":
      return <MiniCamera node={node} send={send} partRef={partRef} />;
    case "Picker":
      return <MiniPicker node={node} send={send} />;
    case "Blur":
    case "Glass":
      return <MiniGlass kind={node.type} props={props}>{renderChildren(node.children, send)}</MiniGlass>;
    case "TextInput":
      return <MiniTextInput node={node} send={send} partRef={partRef} />;
    case "Switch":
      return <Switch {...props} {...events} />;
    case "Pressable":
      return (
        <Pressable {...props} {...events} ref={partRef}>
          {renderChildren(node.children, send)}
        </Pressable>
      );
    case "TouchableOpacity":
      return (
        <TouchableOpacity {...props} {...events} ref={partRef}>
          {renderChildren(node.children, send)}
        </TouchableOpacity>
      );
    case "Button":
      return <Button title={String(props.title ?? "")} color={props.color} disabled={props.disabled} onPress={events.onPress || (() => {})} />;
    case "ActivityIndicator":
      return <ActivityIndicator {...props} />;
    case "Icon":
      return <Ionicons name={iconName(props.name, props.family, hasIcon)} size={Number(props.size) || 22} color={props.color} style={props.style} {...events} />;
    case "LinearGradient":
      return (
        <LinearGradient
          {...props}
          colors={Array.isArray(props.colors) && props.colors.length >= 2 ? props.colors : ["#000", "#000"]}
        >
          {renderChildren(node.children, send)}
        </LinearGradient>
      );
    case "Modal":
      return (
        <Modal
          visible={!!props.visible}
          transparent={!!props.transparent}
          animationType={props.animationType || "slide"}
          presentationStyle={props.presentationStyle}
          onRequestClose={events.onRequestClose || (() => {})}
        >
          <ModalClock node={node} />
          <ModalBody style={props.style}>{renderChildren(node.children, send)}</ModalBody>
        </Modal>
      );
    case "BottomSheet": {
      // <SheetHeader> children stay at the top; the rest scrolls.
      const isHead = (c) => c && typeof c === "object" && c.type === "SheetHeader";
      const kids = node.children || [];
      const head = kids.filter(isHead);
      return (
        <AppBottomSheet
          {...props}
          onClose={events.onClose}
          header={head.length ? head.map((c, i) => <View key={c.id ?? i} style={c.props?.style}>{renderChildren(c.children, send)}</View>) : null}
        >
          <ModalBody style={{ flex: 0 }}>{renderChildren(kids.filter((c) => !isHead(c)), send)}</ModalBody>
        </AppBottomSheet>
      );
    }
    case "SheetHeader":
      // Outside a <BottomSheet> it is a plain view.
      return <View style={props.style}>{renderChildren(node.children, send)}</View>;
    case "DatePicker":
      return <AppDatePicker {...props} onChange={events.onChange} />;
    case "Map": {
      // A real map (OpenStreetMap, no Google key): only with the app's internet permission.
      // Its events carry places, not finger positions.
      const mapEvent = (name) =>
        (node.events || []).includes(name) ? (arg) => send({ type: "event", h: `${node.id}:${name}`, args: [toPlain(arg) ?? null] }) : undefined;
      return (
        <AppMap
          {...props}
          allowNet={allowNet}
          rtl={dir === "rtl"}
          onPress={mapEvent("onPress")}
          onMarkerPress={mapEvent("onMarkerPress")}
          onRegionChange={mapEvent("onRegionChange")}
        />
      );
    }
    case "WebView":
    case "Video": {
      // From the internet: only with the app's internet permission. Their
      // events carry words and numbers, sent as they are.
      const Part = node.type === "WebView" ? AppWebView : AppVideo;
      const heard = {};
      for (const name of node.events || []) heard[name] = (arg) => send({ type: "event", h: `${node.id}:${name}`, args: [toPlain(arg) ?? null] });
      return <Part {...props} {...heard} allowNet={allowNet} />;
    }
    case "SwipeRow":
      return (
        <AppSwipeRow {...props} onAction={events.onAction}>
          {renderChildren(node.children, send)}
        </AppSwipeRow>
      );
    case "StackHost":
      return <AppStackHost style={props.style}>{renderChildren(node.children, send)}</AppStackHost>;
    case "StackScreen":
      return (
        <AppStackScreen {...props} rtl={dir === "rtl"} onBack={events.onBack}>
          {renderChildren(node.children, send)}
        </AppStackScreen>
      );
    case "DrawPad":
      return <AppDrawPad {...props} onStroke={events.onStroke} />;
    case "TouchArea":
      return (
        <AppTouchArea {...props} onMove={events.onMove} onDrop={events.onDrop}>
          {renderChildren(node.children, send)}
        </AppTouchArea>
      );
    case "SwipeArea":
      return (
        <AppSwipeArea {...props} onSwipe={events.onSwipe}>
          {renderChildren(node.children, send)}
        </AppSwipeArea>
      );
    case "Follow":
      return <AppFollow {...props}>{renderChildren(node.children, send)}</AppFollow>;
    case "AnimatedView": {
      const { entering, layout, ...rest } = props;
      return (
        <Animated.View
          {...rest}
          {...events}
          ref={partRef}
          entering={ENTERING[entering] ? ENTERING[entering]() : undefined}
          exiting={entering ? FadeOut.duration(150) : undefined}
          layout={layout ? LinearTransition : undefined}
        >
          {renderChildren(node.children, send)}
        </Animated.View>
      );
    }
    case "SvgText":
      return (
        <SvgTextBase {...props} {...events}>
          {(node.children || []).filter((c) => typeof c === "string").join("")}
        </SvgTextBase>
      );
    default:
      if (SVG_PARTS[node.type]) {
        const Part = SVG_PARTS[node.type];
        return (
          <Part {...props} {...events}>
            {(node.children || []).filter((c) => typeof c !== "string").map((c) => <MiniNode key={c.id} node={c} send={send} />)}
          </Part>
        );
      }
      // View, SafeAreaView.
      return (
        <View {...props} {...events} ref={partRef}>
          {renderChildren(node.children, send)}
        </View>
      );
  }
});

/**
 * In Hebrew the app's own screens are laid out by hand, but a user's app
 * gets real right-to-left layout, like any Hebrew app: rows start at the
 * right and the back arrow points right.
 */
export default function ReactTree({ tree, send, allowNet = false, rtl = false, gestureRefs = null, permissions = null, parts = null }) {
  const own = useRef(null);
  const reach = parts || (own.current = own.current || { views: null, live: null });
  return (
    <PartsContext.Provider value={reach}>
    <PermissionsContext.Provider value={permissions}>
    <NetContext.Provider value={allowNet}>
      <DirContext.Provider value={rtl ? "rtl" : "ltr"}>
        <GestureRefsContext.Provider value={gestureRefs}>
          <View style={{ flex: 1, direction: rtl ? "rtl" : "ltr" }}>{renderChildren(tree, send)}</View>
        </GestureRefsContext.Provider>
      </DirContext.Provider>
    </NetContext.Provider>
    </PermissionsContext.Provider>
    </PartsContext.Provider>
  );
}
