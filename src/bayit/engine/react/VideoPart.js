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
 * reports: status, time, playing, end, fullscreen.
 */
import React, { useContext, useEffect, useRef } from "react";
import { View } from "react-native";
import Text from "../../../shared/i18n/Text";
import { t } from "../../../shared/i18n";
import { AppIdContext, activeAppId, onActiveApp } from "../activeApp.js";
import { cleanVideoSettings, cleanVideoSource } from "./mediaSource.js";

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

function Player({ lib: { useVideoPlayer, VideoView }, source, load, startAt, autoPlay, commands, onEvent, style, nativeControls, contentFit, allowsPictureInPicture, fullscreenOptions, ...rest }) {
  const settings = cleanVideoSettings(rest);
  const player = useVideoPlayer(source, (p) => Object.assign(p, settings));
  const view = useRef(null);
  const ready = useRef(false);
  const done = useRef(0);
  const live = useRef({});
  live.current = { onEvent, commands, settings };

  const tell = (event, more) => live.current.onEvent?.({ load, event, currentTime: seconds(player.currentTime), duration: seconds(player.duration), ...more });
  const runCommands = () => {
    if (!ready.current) return; // a place to go to means nothing before the video is known
    for (const { n, op, value } of live.current.commands || []) {
      if (n <= done.current) continue;
      done.current = n;
      if (op === "play") player.play();
      else if (op === "pause") player.pause();
      else if (op === "seek") player.currentTime = seconds(value);
      else if (op === "fullscreen") Promise.resolve(value ? view.current?.enterFullscreen() : view.current?.exitFullscreen()).catch(() => {});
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
      player.addListener("playingChange", ({ isPlaying }) => ready.current && tell("playing", { isPlaying: !!isPlaying })),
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

  // Several apps stay open at once: one that left the screen goes quiet.
  const appId = useContext(AppIdContext);
  useEffect(() => {
    if (!appId) return undefined;
    return onActiveApp(() => activeAppId() !== appId && player.pause());
  }, [player, appId]);

  return (
    <VideoView
      ref={view}
      player={player}
      style={style}
      nativeControls={nativeControls !== false}
      contentFit={["contain", "cover", "fill"].includes(contentFit) ? contentFit : "contain"}
      allowsPictureInPicture={!!allowsPictureInPicture}
      fullscreenOptions={{ enable: fullscreenOptions?.enable !== false, ...(ORIENTATIONS.includes(fullscreenOptions?.orientation) ? { orientation: fullscreenOptions.orientation } : {}) }}
      onFullscreenEnter={() => tell("fullscreen", { on: true })}
      onFullscreenExit={() => tell("fullscreen", { on: false })}
    />
  );
}
