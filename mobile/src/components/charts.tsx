import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing, type ColorName } from '@/theme';
import { AppText } from './AppText';
import { Row, Stack } from './layout';

export interface Bar {
  label: string;
  value: number;
}

const HEIGHT = 140;

/**
 * Simple column chart made of plain Views: no chart library, so nothing extra to download
 * and it stays fast on cheap phones.
 */
export const BarChart = memo(function BarChartView({
  data,
  format,
  summary,
}: {
  data: Bar[];
  format: (value: number) => string;
  /** Read aloud by TalkBack in place of the bars. */
  summary: string;
}) {
  const max = Math.max(...data.map(d => d.value), 1);
  const few = data.length <= 8;
  const every = few ? 1 : Math.ceil(data.length / 6);
  return (
    <View accessible accessibilityLabel={summary}>
      {few ? null : <AppText variant="caption">{format(max)}</AppText>}
      <View style={[styles.plot, few ? styles.gapFew : styles.gapMany]}>
        {data.map((d, i) => (
          <View key={i} style={styles.column}>
            {few ? (
              <AppText variant="tiny" color="textSecondary" center numberOfLines={1}>
                {d.value ? Math.round(d.value * 10) / 10 : '–'}
              </AppText>
            ) : null}
            <View style={[styles.bar, { height: Math.max(2, (d.value / max) * HEIGHT) }]} />
          </View>
        ))}
      </View>
      <View style={[styles.axis, few ? styles.gapFew : styles.gapMany]}>
        {data.map((d, i) => (
          <View key={i} style={styles.tick}>
            {i % every === 0 ? (
              <AppText
                variant="tiny"
                color="textSecondary"
                center
                style={few ? null : styles.wideTick}
              >
                {d.label}
              </AppText>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
});

const BAR_COLORS: ColorName[] = ['primary', 'dark', 'positive', 'borderStrong'];

/** Horizontal bars with the name and amount written above each one. */
export function BreakdownBars({
  data,
  format,
}: {
  data: Bar[];
  format: (value: number) => string;
}) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <Stack gap="md">
      {data.map((d, i) => (
        <Stack key={d.label} gap="xs">
          <Row between top>
            <AppText style={styles.name}>{d.label}</AppText>
            <AppText variant="bold">{format(d.value)}</AppText>
          </Row>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                {
                  width: `${(d.value / max) * 100}%`,
                  backgroundColor: colors[BAR_COLORS[i % BAR_COLORS.length] ?? 'primary'],
                },
              ]}
            />
          </View>
        </Stack>
      ))}
    </Stack>
  );
}

const styles = StyleSheet.create({
  plot: {
    height: HEIGHT + 22,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  gapFew: { gap: spacing.sm },
  gapMany: { gap: 2 },
  column: { flex: 1, justifyContent: 'flex-end' },
  bar: { backgroundColor: colors.primary, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  axis: { flexDirection: 'row', marginTop: spacing.xs, minHeight: 22 },
  tick: { flex: 1, alignItems: 'center' },
  wideTick: { width: 48 },
  name: { flex: 1 },
  track: { height: 14, borderRadius: 4, backgroundColor: colors.neutralTint },
  fill: { height: 14, borderRadius: 4 },
});
