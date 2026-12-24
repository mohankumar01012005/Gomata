import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, radius } from '@/theme';
import { AppText } from './AppText';

const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function ProgressBar({
  value,
  tone = 'primary',
  dark,
}: {
  /** 0 to 1 */
  value: number;
  tone?: 'primary' | 'warning' | 'danger';
  dark?: boolean;
}) {
  return (
    <View
      style={[styles.track, dark && styles.trackDark]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamp(value) * 100) }}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${clamp(value) * 100}%`,
            backgroundColor: colors[tone === 'primary' ? (dark ? 'onBrand' : 'brand') : tone],
          },
        ]}
      />
    </View>
  );
}

export function ProgressRing({
  value,
  label,
  size = 72,
}: {
  value: number;
  label: string;
  size?: number;
}) {
  const r = (size - 10) / 2;
  const around = 2 * Math.PI * r;
  return (
    <View
      style={[styles.ring, { width: size, height: size }]}
      accessible
      accessibilityLabel={label}
    >
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.neutralTint}
          strokeWidth={8}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.brand}
          strokeWidth={8}
          fill="none"
          strokeDasharray={`${around * clamp(value)} ${around}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <AppText variant="bold" maxFontSizeMultiplier={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.neutralTint,
    overflow: 'hidden',
  },
  trackDark: { backgroundColor: colors.brandDeep },
  fill: { height: 12, borderRadius: radius.pill },
  ring: { alignItems: 'center', justifyContent: 'center' },
});
