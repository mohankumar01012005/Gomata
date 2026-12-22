import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { colors, radius, spacing, touch } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export interface Option<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

interface ChipGroupProps<T extends string> {
  options: readonly Option<T>[];
  /** Pass one value for single choice, several for multi choice. */
  selected: readonly (T | null | undefined)[];
  onPress: (value: T) => void;
  /** One scrolling line, for filters above a list. */
  scroll?: boolean;
  label?: string;
}

/** Tap to choose. Selected = light orange with an orange border and a tick. */
export function ChipGroup<T extends string>({
  options,
  selected,
  onPress,
  scroll,
  label,
}: ChipGroupProps<T>) {
  const chips = options.map(o => (
    <Chip
      key={o.value}
      option={o}
      active={selected.includes(o.value)}
      onPress={onPress as (v: string) => void}
    />
  ));
  return (
    <View style={styles.group}>
      {label ? <AppText variant="bold">{label}</AppText> : null}
      {scroll ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.line}
        >
          {chips}
        </ScrollView>
      ) : (
        <View style={styles.wrap}>{chips}</View>
      )}
    </View>
  );
}

const Chip = memo(function ChipView({
  option,
  active,
  onPress,
}: {
  option: Option<string>;
  active: boolean;
  onPress: (value: string) => void;
}) {
  const icon = option.icon ?? (active ? 'check' : undefined);
  return (
    <Pressable
      testID={`chip-${option.value}`}
      accessibilityRole="button"
      accessibilityLabel={option.label}
      accessibilityState={{ selected: active }}
      onPress={() => onPress(option.value)}
      style={[styles.chip, active && styles.chipActive]}
    >
      {icon ? (
        <Icon name={icon} size={22} color={active ? colors.primaryPressed : colors.textSecondary} />
      ) : null}
      <AppText variant={active ? 'bold' : 'body'} style={styles.shrink}>
        {option.label}
      </AppText>
    </Pressable>
  );
});

/** Two or three big side-by-side choices. */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {options.map(o => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={`segment-${o.value}`}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, active && styles.segmentActive]}
          >
            {o.icon ? (
              <Icon
                name={o.icon}
                size={22}
                color={active ? colors.primaryPressed : colors.textSecondary}
              />
            ) : null}
            <AppText variant={active ? 'bold' : 'body'} center style={styles.shrink}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  line: { gap: spacing.sm, paddingRight: spacing.md },
  chip: {
    maxWidth: '100%',
    paddingVertical: spacing.xs,
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  shrink: { flexShrink: 1 },
  segments: {
    flexDirection: 'row',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.neutralTint,
  },
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minHeight: touch.min,
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  segmentActive: { backgroundColor: colors.surface, borderColor: colors.primary },
});
