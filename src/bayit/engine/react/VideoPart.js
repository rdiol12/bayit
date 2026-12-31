/**
 * <VideoView> of expo-video, for the apps inside בית: the phone's own player
 * (AVPlayer on the iPhone, ExoPlayer on Android), with its own controls.
 *
 * The app's code holds a stand-in player (VideoPlayer in
 * scripts/langs/adapters.js); the real one is here, while the view shows. A
 * video comes from the internet, so it needs the app's internet permission,
 * and loads only over https.
 *
 * Props: source; load (goes up with each new video); startAt and autoPlay
 * (where that video begins); commands, [{ n, op, value }], each run once, in
 * order; the player's settings; and onEvent({ load, event, ... }) for what it
 * reports: status, time, playing, end, fullscreen, pip, swipeDown.
 *
 * Three things on top of the phone's player:
 *  - the floating window (picture in picture) also when the user leaves the
 *    app for another one inside בית, not only when בית itself is left;
 *  - fullscreenOptions.autoEnterOnRotate: turning the phone sideways fills the
 *    screen, and turning it back returns. בית never rotates, so the picture
 *    is turned instead;
 *  - swipeDown: a finger that swipes down on the video is an event.
 */
import React, { useContext, useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "../../../shared/i18n/Ionicons";
import Text from "../../../shared/i18n/Text";
import { t } from "../../../shared/i18n";
import { AppIdContext, activeAppId, bringApp, onActiveApp } from "../activeApp.js";
import { cleanVideoSettings, cleanVideoSource } from "./mediaSource.js";
import { swipedDown, useTurn } from "./turned.js";

let lib;
/** expo-video, or null in a build from before it was added. */
function videoLib() {
  if (lib !== undefined) return lib;
  try {
    lib = require("expo-video");
    if (!lib?.useVideoPlayer || !lib?.VideoView) lib = null;
  } catch {
    lib = null;
  }
  return lib;
}

const Note = ({ style, children }) => (
  <View style={[{ alignItems: "center", justifyContent: "center", backgroundColor: "#000", padding: 16 }, style]}>
    <Text style={{ color: "#ddd", textAlign: "center" }}>{children}</Text>
  </View>
);

export default function AppVideo(props) {
  if (!props.allowNet) return <Note style={props.style}>{t("הווידאו צריך אינטרנט. אפשר לאשר לאפליקציה הזו גישה לאינטרנט ב\"האפליקציות שלי\".")}</Note>;
  const player = videoLib();
  if (!player) return <Note style={props.style}>{t("צריך גרסה חדשה של בית פעם אחת, עם נגן הווידאו")}</Note>;
  const source = cleanVideoSource(props.source);
  if (!source) return <Note style={props.style}>{t("כתובת לא תקינה: {0}", String(props.source?.uri ?? props.source ?? "").slice(0, 80))}</Note>;
  return <Player key={props.load} {...props} source={source} lib={player} />;
}

const ORIENTATIONS = ["default", "portrait", "portraitUp", "portraitDown", "landscape", "landscapeLeft", "landscapeRight"];
const seconds = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0);

const PIP_WAIT = 1500; // how long the floating window may take to open

function Player({ lib, source, load, startAt, autoPlay, commands, onEvent, style, nativeControls, contentFit, allowsPictureInPicture, startsPictureInPictureAutomatically, swipeDown, fullscreenOptions, ...rest }) {
  const settings = cleanVideoSettings(rest);
  const player = lib.useVideoPlayer(source, (p) => Object.assign(p, settings));
  const view = useRef(null);
  const ready = useRef(false);
  const done = useRef(0);
  const inPip = useRef(false);
  const live = useRef({});
  const appId = useContext(AppIdContext);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isNativeFull, setIsNativeFull] = useState(false); // the phone's own full screen, from the player's button
  const [isClosed, setIsClosed] = useState(false); // the user closed the turned picture, and still holds the phone sideways
  const [, setPips] = useState(0);
  live.current = { onEvent, commands, settings, floats: !!allowsPictureInPicture && !!startsPictureInPictureAutomatically };

  const tell = (event, more) => live.current.onEvent?.({ load, event, currentTime: seconds(player.currentTime), duration: seconds(player.duration), ...more });
  const call = (name) => Promise.resolve().then(() => view.current?.[name]?.());
  const runCommands = () => {
    if (!ready.current) return; // a place to go to means nothing before the video is known
    for (const { n, op, value } of live.current.commands || []) {
      if (n <= done.current) continue;
      done.current = n;
      if (op === "play") player.play();
      else if (op === "pause") player.pause();
      else if (op === "seek") player.currentTime = seconds(value);
      else if (op === "fullscreen") call(value ? "enterFullscreen" : "exitFullscreen").catch(() => {});
      else if (op === "pip") call(value ? "startPictureInPicture" : "stopPictureInPicture").catch(() => {});
    }
  };

  useEffect(() => {
    const begin = () => {
      if (ready.current) return;
      ready.current = true;
      if (startAt > 0) player.currentTime = seconds(startAt);
      if (autoPlay) player.play();
      // Starting to play can put the speed back to 1.
      player.playbackRate = live.current.settings.playbackRate;
      runCommands();
    };
    const onStatus = ({ status, error }) => {
      if (status === "readyToPlay") begin();
      tell("status", { status, error: error ? String(error.message || error) : null });
    };
    const subs = [
      player.addListener("statusChange", onStatus),
      player.addListener("timeUpdate", (e) => ready.current && tell("time", { bufferedPosition: seconds(e?.bufferedPosition) })),
      player.addListener("playingChange", (e) => {
        setIsPlaying(!!e.isPlaying);
        if (ready.current) tell("playing", { isPlaying: !!e.isPlaying });
      }),
      player.addListener("playToEnd", () => tell("end")),
    ];
    // Ready before anyone listened.
    if (player.status === "readyToPlay") onStatus({ status: player.status });
    return () => subs.forEach((s) => s.remove());
  }, [player]);

  useEffect(runCommands, [commands]);
  useEffect(() => {
    Object.assign(player, settings);
  }, [player, JSON.stringify(settings)]);

  // Several apps stay open at once: one that left the screen goes quiet, or
  // goes on in the floating window if its video asked for that. (On Android
  // that window is the whole of בית, so there it only opens when בית is left.)
  const [isOnScreen, setIsOnScreen] = useState(() => !appId || activeAppId() === appId);
  useEffect(() => {
    if (!appId) return undefined;
    let timer;
    const stop = onActiveApp(() => {
      clearTimeout(timer);
      const isHere = activeAppId() === appId;
      setIsOnScreen(isHere);
      if (isHere) {
        if (inPip.current) call("stopPictureInPicture").catch(() => {});
        return;
      }
      if (inPip.current) return;
      if (!live.current.floats || Platform.OS !== "ios" || !player.playing) return player.pause();
      call("startPictureInPicture").catch(() => {});
      // It didn't open: nothing plays where the user can't see or stop it.
      timer = setTimeout(() => !inPip.current && activeAppId() !== appId && player.pause(), PIP_WAIT);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [player, appId]);
  const onPip = (on) => {
    inPip.current = on;
    setPips((n) => n + 1); // drawn again: the phone may have been turned meanwhile
    tell("pip", { on });
    if (on || !appId || activeAppId() === appId) return;
    // The window closed while its app is behind another one. Its ✕ stops the
    // video; the button that returns to the app leaves it playing.
    setTimeout(() => {
      if (inPip.current || activeAppId() === appId) return;
      if (!player.playing || !bringApp(appId)) player.pause();
    }, 300);
  };

  // Full screen by turning the phone.
  const turns = !!fullscreenOptions?.autoEnterOnRotate && fullscreenOptions?.enable !== false;
  const turn = useTurn(turns && isOnScreen, isPlaying);
  useEffect(() => {
    if (!turn) setIsClosed(false);
    else if (isNativeFull && !isClosed) call("exitFullscreen").catch(() => {}); // then the turned one takes its place
  }, [turn, isNativeFull]);
  // While the floating window is open the view it came from has to stay.
  const angle = useRef(0);
  if (!inPip.current) angle.current = isNativeFull || isClosed ? 0 : turn;
  const wide = angle.current;
  const wasWide = useRef(false);
  useEffect(() => {
    if (wasWide.current === !!wide) return;
    wasWide.current = !!wide;
    tell("fullscreen", { on: !!wide });
  }, [wide]);

  // A swipe down, heard without taking the touch away from the player's own controls.
  const finger = useRef(null);
  const place = (e) => ({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() });
  const onSwipeDown = (then, angle) => ({
    onTouchStart: (e) => {
      finger.current = (e.nativeEvent.touches?.length ?? 1) > 1 ? null : place(e);
    },
    onTouchEnd: (e) => {
      const from = finger.current;
      finger.current = null;
      if (from && swipedDown(from, place(e), angle)) then();
    },
    onTouchCancel: () => {
      finger.current = null;
    },
  });

  // One view at a time shows the player (Android can't have two).
  const video = (inWide) => (
    <lib.VideoView
      ref={view}
      player={player}
      style={{ flex: 1 }}
      nativeControls={nativeControls !== false}
      contentFit={!inWide && ["contain", "cover", "fill"].includes(contentFit) ? contentFit : "contain"}
      allowsPictureInPicture={!!allowsPictureInPicture}
      startsPictureInPictureAutomatically={live.current.floats}
      fullscreenOptions={{
        enable: !inWide && fullscreenOptions?.enable !== false,
        autoExitOnRotate: !!fullscreenOptions?.autoExitOnRotate,
        ...(ORIENTATIONS.includes(fullscreenOptions?.orientation) ? { orientation: fullscreenOptions.orientation } : {}),
      }}
      onFullscreenEnter={() => {
        setIsNativeFull(true);
        tell("fullscreen", { on: true });
      }}
      onFullscreenExit={() => {
        setIsNativeFull(false);
        tell("fullscreen", { on: false });
      }}
      onPictureInPictureStart={() => onPip(true)}
      onPictureInPictureStop={() => onPip(false)}
    />
  );
  return (
    <View style={[{ overflow: "hidden" }, style]} collapsable={false} {...(swipeDown ? onSwipeDown(() => tell("swipeDown"), 0) : null)}>
      {wide ? null : video(false)}
      {wide ? (
        <TurnedScreen turn={wide} onClose={() => setIsClosed(true)} touches={onSwipeDown(() => setIsClosed(true), wide)}>
          {video(true)}
        </TurnedScreen>
      ) : null}
    </View>
  );
}

/** The whole screen, lying on its side: as wide as the phone is tall, around the same middle. */
function TurnedScreen({ turn, onClose, touches, children }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const side = Math.max(insets.top, 48); // clear of the camera, and the room of the button
  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <StatusBar hidden />
      <View style={{ flex: 1, backgroundColor: "#000", overflow: "hidden" }} collapsable={false} {...touches}>
        <View
          style={{
            position: "absolute",
            width: height,
            height: width,
            left: (width - height) / 2,
            top: (height - width) / 2,
            paddingHorizontal: side,
            transform: [{ rotate: `${turn}deg` }],
          }}
        >
          {children}
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("יציאה ממסך מלא")}
            style={{ position: "absolute", top: 12, right: 0, width: side, height: 48, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="contract" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
