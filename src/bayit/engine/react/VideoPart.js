/**
 * <Video> for the apps inside בית: the phone's own player (AVPlayer on the
 * iPhone, ExoPlayer on Android) through expo-video, with the phone's own
 * controls, AirPlay and full screen.
 *
 * The video comes from the internet, so it only plays in an app the user
 * allowed to use the internet, and only over https. בית itself stays offline.
 *
 * Props (from the app, see adapters.js Video):
 *   source: { uri, headers }   headers go with every request the player makes
 *   startAt                    seconds to start from
 *   paused, rate               rate: 0.5 to 2, the voice keeps its pitch
 *   wide                       fills the screen, turned sideways (בית itself stays upright)
 *   title                      shown by the phone where it names what plays
 *   onProgress({ position, duration, playing })   every few seconds, and on play / pause
 *   onEnd(), onError(message), onWideChange(false)
 */
import React, { useContext, useEffect, useRef } from "react";
import { Modal, Pressable, StatusBar, View, useWindowDimensions } from "react-native";
import Ionicons from "../../../shared/i18n/Ionicons";
import Text from "../../../shared/i18n/Text";
import { t } from "../../../shared/i18n";
import { AppIdContext, activeAppId, onActiveApp } from "../activeApp.js";
import { cleanVideoSource, cleanRate } from "./mediaSource.js";

const EVERY_SECONDS = 5;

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
  <View style={[{ aspectRatio: 16 / 9, alignItems: "center", justifyContent: "center", backgroundColor: "#000", padding: 16 }, style]}>
    <Text style={{ color: "#ddd", textAlign: "center" }}>{children}</Text>
  </View>
);

export default function AppVideo(props) {
  if (!props.allowNet) return <Note style={props.style}>{t("הווידאו צריך אינטרנט. אפשר לאשר לאפליקציה הזו גישה לאינטרנט ב\"האפליקציות שלי\".")}</Note>;
  const player = videoLib();
  if (!player) return <Note style={props.style}>{t("צריך גרסה חדשה של בית פעם אחת, עם נגן הווידאו")}</Note>;
  const source = cleanVideoSource(props.source, props.title);
  if (!source) return <Note style={props.style} />;
  // A new address is a new player, from its own start.
  return <Player key={source.uri} {...props} source={source} lib={player} />;
}

function Player({ lib: { useVideoPlayer, VideoView }, source, startAt, paused, rate, wide, style, onProgress, onEnd, onError, onWideChange }) {
  const player = useVideoPlayer(source, (p) => {
    p.timeUpdateEventInterval = EVERY_SECONDS;
    p.preservesPitch = true;
  });
  const live = useRef({});
  live.current = { startAt, paused, rate, onProgress, onEnd, onError };
  const started = useRef(false);

  useEffect(() => {
    const tell = (playing = player.playing) => {
      if (!started.current) return;
      const seconds = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v * 10) / 10 : 0);
      live.current.onProgress?.({ position: seconds(player.currentTime), duration: seconds(player.duration), playing: !!playing });
    };
    const begin = () => {
      if (started.current) return;
      started.current = true;
      const from = Number(live.current.startAt);
      if (from > 0) player.currentTime = from;
      player.playbackRate = cleanRate(live.current.rate);
      if (!live.current.paused) player.play();
    };
    const subs = [
      player.addListener("statusChange", ({ status, error }) => {
        if (status === "readyToPlay") begin();
        else if (status === "error") live.current.onError?.(String(error?.message || ""));
      }),
      player.addListener("timeUpdate", () => tell()),
      player.addListener("playingChange", ({ isPlaying }) => tell(isPlaying)),
      player.addListener("playToEnd", () => live.current.onEnd?.()),
    ];
    // Ready before the listener was there.
    if (player.status === "readyToPlay") begin();
    return () => subs.forEach((s) => s.remove());
  }, [player]);

  useEffect(() => {
    if (!started.current) return;
    if (paused) player.pause();
    else player.play();
  }, [player, paused]);
  useEffect(() => {
    if (started.current) player.playbackRate = cleanRate(rate);
  }, [player, rate]);

  // Several apps stay open at once: one that left the screen goes quiet.
  const appId = useContext(AppIdContext);
  useEffect(() => {
    if (!appId) return undefined;
    return onActiveApp(() => activeAppId() !== appId && player.pause());
  }, [player, appId]);

  const { width, height } = useWindowDimensions();
  if (wide) {
    // Turned by hand, since בית is locked upright: works whatever the phone's rotation lock says.
    const long = Math.max(width, height);
    const short = Math.min(width, height);
    return (
      <View style={[{ aspectRatio: 16 / 9, backgroundColor: "#000" }, style]}>
        <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => onWideChange?.(false)}>
          <StatusBar hidden />
          <View style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: long, height: short, transform: [{ rotate: "90deg" }] }}>
              <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls fullscreenOptions={{ enable: false }} />
              <Pressable
                onPress={() => onWideChange?.(false)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t("יציאה ממסך רחב")}
                style={{ position: "absolute", bottom: 18, left: 54, padding: 8, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.55)" }}
              >
                <Ionicons name="contract" size={22} color="#fff" />
              </Pressable>
            </View>
          </View>
        </Modal>
      </View>
    );
  }
  return (
    <VideoView
      player={player}
      style={[{ aspectRatio: 16 / 9, backgroundColor: "#000" }, style]}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: true }}
    />
  );
}
