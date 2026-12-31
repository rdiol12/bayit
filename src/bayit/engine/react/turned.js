/**
 * How the phone is held, for a video that fills the screen when the phone is
 * turned sideways. בית itself stays upright, so iOS and Android don't say it:
 * it is read from the motion sensor, also while the phone's rotation is locked.
 */
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";

/**
 * How far what is on screen has to be turned to stand up straight: 90 (the
 * phone's top points left), -90 (right) or 0 (upright). `was` stays while the
 * phone lies flat or is somewhere in between. In g, as the iPhone gives it:
 * a phone held upright has y = -1.
 */
export function turnOf({ x, y } = {}, was = 0) {
  if (Math.abs(x) > 0.75 && Math.abs(y) < 0.45) return x < 0 ? 90 : -90;
  if (y < -0.7 && Math.abs(x) < 0.45) return 0;
  return was;
}

/**
 * The turn of the phone. It starts to listen when `may` and `start` are both
 * true, and then goes on until the phone is upright again. Two readings in a
 * row have to agree.
 */
export function useTurn(may, start) {
  const [turn, setTurn] = useState(0);
  const on = may && (start || turn !== 0);
  useEffect(() => {
    if (!on) return setTurn(0);
    let sub;
    let now = 0;
    let next = 0;
    try {
      const { Accelerometer } = require("expo-sensors");
      const sign = Platform.OS === "android" ? -1 : 1; // Android gives the push of the table, not the pull of the earth
      Accelerometer.setUpdateInterval(200);
      sub = Accelerometer.addListener(({ x, y }) => {
        if (AppState.currentState !== "active") return;
        const seen = turnOf({ x: x * sign, y: y * sign }, now);
        if (seen === next && seen !== now) setTurn((now = seen));
        next = seen;
      });
    } catch {
      // No sensor here: the video stays where it is.
    }
    return () => sub?.remove();
  }, [on]);
  return turn;
}

/**
 * Whether a finger that went from one place to another swiped the picture
 * down. `turn`: how far the picture itself is turned (see turnOf).
 */
export function swipedDown(from, to, turn = 0) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const down = turn === 90 ? -dx : turn === -90 ? dx : dy;
  const across = turn ? dy : dx;
  return down > 70 && down > Math.abs(across) * 1.5 && to.at - from.at < 900;
}
