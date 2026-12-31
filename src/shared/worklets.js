/**
 * The styles that Reanimated computes on the screen's own thread (worklets).
 * They need a build step (Babel's worklets plugin) that the phone doesn't
 * have, so they are kept together here: this is the one file of בית's own
 * code that can't be changed from inside the app (src/bayit/own/).
 */
import { interpolate, Extrapolation, useAnimatedStyle } from "react-native-reanimated";

/** Buttons behind a swiped row: invisible until that side is swiped. */
export const useShownWhileSwiped = (progress) =>
  useAnimatedStyle(() => ({ opacity: progress && progress.value > 0 ? 1 : 0 }));

/** A button that slides in with the swipe. */
export const useSlideWithSwipe = (dragX) =>
  useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(dragX.value, [-100, 0], [0, 100], Extrapolation.CLAMP) }],
  }));
