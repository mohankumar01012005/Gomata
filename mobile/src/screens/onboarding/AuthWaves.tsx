import { memo, useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme';
import type { AuthMotion } from './authMotion';

interface Curve {
  /** All in % of the screen width. */
  mid: number;
  amp: number;
  phase: number;
  /** Rise from left to right. */
  rise: number;
}

/** Ribbons are wider than the screen, so their ends stay outside while they turn. */
const RIBBON_W = 170;
const RIBBON_H = 72;
const STEP = 2;

const yAt = (c: Curve, x: number, width: number) =>
  c.mid + c.amp * Math.sin((x / width) * Math.PI * 2 + c.phase) + c.rise * (0.5 - x / width);

const line = (c: Curve, width: number, back = false) => {
  const points: string[] = [];
  for (let x = 0; x <= width; x += STEP) {
    points.push(`${x} ${yAt(c, x, width).toFixed(2)}`);
  }
  return (back ? points.reverse() : points).join('L');
};

const band = (top: Curve, bottom: Curve) =>
  `M${line(top, RIBBON_W)}L${line(bottom, RIBBON_W, true)}Z`;

const edge = (i: number): Curve => ({
  mid: 17 + i * 8,
  amp: 8 + i * 0.6,
  phase: 2.5 - i * 0.22,
  rise: 14 - i * 3.5,
});

interface Pose {
  x: number;
  y: number;
  turn: number;
}

/** Back to front. `login` and `signup` are the centre of the ribbon, in % of the screen width. */
const RIBBONS: { color: string; path: string; login: Pose; signup: Pose }[] = [
  colors.darkRaised,
  colors.primaryPressed,
  colors.primary,
  colors.primarySoft,
  colors.primaryTint,
].map((color, i) => ({
  color,
  // Each ribbon reaches a little under the next one, so no gap can open between them.
  path: band(edge(i), { ...edge(i + 1), mid: edge(i + 1).mid + (i < 4 ? 2 : -2) }),
  login: { x: 50, y: 44, turn: -8 },
  signup: { x: 74 + i * 1.5, y: 26 - i * 1.5, turn: 48 + i * 2 },
}));

/** Lowest point of the ribbons in log in mode, as a part of the screen width. */
const LOWEST = 0.78;

/** The moving background behind the form. Drawn once; after that only moved, turned and faded. */
export const AuthWaves = memo(function AuthWavesView({
  motion,
  width,
  height,
  space,
  scrollY,
}: {
  motion: AuthMotion;
  width: number;
  height: number;
  /** Free height above the title. On short phones the ribbons are pressed flatter to fit it. */
  space: number;
  scrollY: Animated.Value;
}) {
  const unit = width / 100;
  const w = RIBBON_W * unit;
  const h = RIBBON_H * unit;
  const flat = Math.min(1, Math.max(0.5, space / (LOWEST * width)));
  const scroll = useMemo(() => Animated.multiply(scrollY, -1), [scrollY]);
  const ribbons = useMemo(
    () =>
      RIBBONS.map(({ login, signup }, i) => {
        const intro = motion.intro.ribbons[i]!;
        const mode = motion.mode.ribbons[i]!;
        const range = (from: number, to: number) => ({
          inputRange: [0, 1],
          outputRange: [from * unit, to * unit],
        });
        return {
          transform: [
            { translateX: mode.interpolate(range(login.x, signup.x)) },
            { translateY: mode.interpolate(range(login.y, signup.y)) },
            // Splash: waiting below the screen, steep and large.
            {
              translateY: intro.interpolate({
                inputRange: [0, 1],
                outputRange: [height + w * 0.5, 0],
              }),
            },
            {
              rotate: mode.interpolate({
                inputRange: [0, 1],
                outputRange: [`${login.turn}deg`, `${signup.turn}deg`],
              }),
            },
            {
              rotate: intro.interpolate({ inputRange: [0, 1], outputRange: ['62deg', '0deg'] }),
            },
            { scale: intro.interpolate({ inputRange: [0, 1], outputRange: [1.7, 1] }) },
          ],
        };
      }),
    [motion, unit, height, w],
  );
  return (
    <View
      style={styles.clip}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Animated.View style={[styles.signupColor, { opacity: motion.mode.ribbons[0] }]} />
      <Animated.View
        style={[styles.ribbons, { transform: [{ translateY: scroll }, { scaleY: flat }] }]}
      >
        {RIBBONS.map(({ color, path }, i) => (
          <Animated.View
            key={color}
            style={[styles.ribbon, { width: w, height: h, left: -w / 2, top: -h / 2 }, ribbons[i]]}
          >
            <Svg width={w} height={h} viewBox={`0 0 ${RIBBON_W} ${RIBBON_H}`}>
              <Path d={path} fill={color} />
            </Svg>
          </Animated.View>
        ))}
      </Animated.View>
    </View>
  );
});

/** Height of the wave above the sheet, and how far it reaches down over the round corners. */
export const EDGE = { above: 34, below: 30 } as const;
const EDGE_W = 200;
/** Extra width, so rounding to whole pixels cannot leave a gap at the side of the screen. */
const EDGE_SPARE = 8;

const edgePath = (() => {
  const total = EDGE.above + EDGE.below;
  const wave: Curve = { mid: EDGE.above / 2, amp: 14, phase: 0.4, rise: 0 };
  return `M${line(wave, EDGE_W)}L${EDGE_W} ${total}L0 ${total}Z`;
})();

/** Wavy top of the form sheet. For sign-up it sinks into the sheet and the round corners show. */
export const SheetEdge = memo(function SheetEdgeView({
  progress,
  width,
  color,
}: {
  progress: Animated.Value;
  width: number;
  color: string;
}) {
  const total = EDGE.above + EDGE.below;
  return (
    <Animated.View
      style={[
        styles.edge,
        { width: width * 2 + EDGE_SPARE, height: total },
        {
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-width, -EDGE_SPARE / 2],
              }),
            },
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, total] }) },
          ],
        },
      ]}
    >
      <Svg
        width={width * 2 + EDGE_SPARE}
        height={total}
        viewBox={`0 0 ${EDGE_W} ${total}`}
        preserveAspectRatio="none"
      >
        <Path d={edgePath} fill={color} />
      </Svg>
    </Animated.View>
  );
});

const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const styles = StyleSheet.create({
  clip: { ...fill, overflow: 'hidden' },
  signupColor: { ...fill, backgroundColor: colors.primaryPressed },
  ribbons: { ...fill, transformOrigin: 'top' },
  ribbon: { position: 'absolute' },
  edge: { position: 'absolute', left: 0, top: -EDGE.above },
});
