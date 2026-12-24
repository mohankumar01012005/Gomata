import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

export type AuthMode = 'login' | 'signup';

/**
 * Movement of the login / sign-up screen.
 *
 * Every value here drives only `transform` and `opacity` with the native driver, so the whole
 * animation runs on the UI thread and stays smooth while JavaScript is busy. Keep it that way:
 * never animate height, colour, or an SVG path.
 */

/** Slow start, long soft landing. */
const FLOW = Easing.bezier(0.3, 0, 0.1, 1);
const SETTLE = Easing.bezier(0.16, 1, 0.3, 1);

export const RIBBON_COUNT = 5;
const SPLASH_HOLD = 200;
const INTRO_MS = 1050;
const SWITCH_MS = 720;
const STAGGER = 45;

const makeValues = () => {
  const zero = () => new Animated.Value(0);
  return {
    // 0 = splash, 1 = login screen in place
    intro: {
      ribbons: Array.from({ length: RIBBON_COUNT }, zero),
      logo: zero(),
      sheet: zero(),
      accent: zero(),
      content: zero(),
    },
    // 0 = log in, 1 = sign up
    mode: {
      ribbons: Array.from({ length: RIBBON_COUNT }, zero),
      sheet: zero(),
      accent: zero(),
      content: zero(),
    },
  };
};

export type AuthMotion = ReturnType<typeof makeValues>;

const move = (value: Animated.Value, toValue: number, duration: number, delay = 0, easing = FLOW) =>
  Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: true });

const all = ({ intro, mode }: AuthMotion, part: 'intro' | 'mode') =>
  part === 'intro'
    ? [...intro.ribbons, intro.logo, intro.sheet, intro.accent, intro.content]
    : [...mode.ribbons, mode.sheet, mode.accent, mode.content];

export function useAuthMotion() {
  const [motion] = useState(makeValues);
  const [mode, setMode] = useState<AuthMode>('login');
  const reduced = useRef(false);

  useEffect(() => {
    let stopped = false;
    let frame = 0;
    const { intro } = motion;
    const run = Animated.parallel([
      ...intro.ribbons.map((v, i) => move(v, 1, INTRO_MS, SPLASH_HOLD + i * STAGGER)),
      move(intro.logo, 1, 800, SPLASH_HOLD + 60),
      move(intro.accent, 1, 900, SPLASH_HOLD + 260, SETTLE),
      move(intro.sheet, 1, 950, SPLASH_HOLD + 320, SETTLE),
      move(intro.content, 1, 500, SPLASH_HOLD + 700),
    ]);
    const jump = () => all(motion, 'intro').forEach(v => v.setValue(1));
    const start = () => {
      if (stopped) return;
      if (reduced.current) return jump();
      // Let the first frame reach the screen, so drawing it does not eat into the animation.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => run.start());
      });
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(on => {
        reduced.current = on;
      })
      .catch(() => undefined)
      .finally(start);
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', on => {
      reduced.current = on;
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      run.stop();
      listener.remove();
    };
  }, [motion]);

  /** Safe to call in the middle of a switch: everything turns around from where it is. */
  const switchTo = useCallback(
    (next: AuthMode) => {
      const to = next === 'signup' ? 1 : 0;
      const m = motion.mode;
      if (reduced.current) {
        all(motion, 'mode').forEach(v => v.setValue(to));
      } else {
        Animated.parallel([
          ...m.ribbons.map((v, i) => move(v, to, SWITCH_MS, i * STAGGER)),
          // The light orange edge runs ahead of the sheet going up, and hides behind it going down.
          move(m.accent, to, SWITCH_MS, to ? 0 : 70),
          move(m.sheet, to, SWITCH_MS, to ? 70 : 0),
          move(m.content, to, 520, 60),
        ]).start();
      }
      setMode(next);
    },
    [motion],
  );

  return { motion, mode, switchTo };
}
