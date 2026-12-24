import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, shadow, spacing, touch, type ColorName } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Row, Stack } from './layout';

type Tone = 'plain' | 'warning' | 'danger' | 'positive' | 'selected';

interface CardProps {
  children: ReactNode;
  tone?: Tone;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
}

/** Light card for forms and lists. */
export function Card({ children, tone = 'plain', onPress, accessibilityLabel, testID }: CardProps) {
  const style = [styles.card, tone !== 'plain' && styles[tone]];
  if (!onPress) {
    return (
      <View style={style} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

/** Tangerine card for summaries. Use onBrand text colours inside, and `dark` on Stat. */
export function DarkWidget({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <View style={styles.darkWidget} testID={testID}>
      <View style={[styles.shape, styles.shapeBig]} />
      <View style={[styles.shape, styles.shapeSmall]} />
      {children}
    </View>
  );
}

interface StatProps {
  label: string;
  value: string;
  icon?: IconName;
  color?: ColorName;
  /** Text and icon colours for a DarkWidget parent. */
  dark?: boolean;
}

/** One number with its icon and label. Sits inside a Card or DarkWidget. */
export function Stat({ label, value, icon, color, dark }: StatProps) {
  const main: ColorName = color ?? (dark ? 'onBrand' : 'textPrimary');
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Row gap="xs">
        {icon ? (
          <Icon
            name={icon}
            size={20}
            color={colors[color ?? (dark ? 'onBrand' : 'primaryPressed')]}
          />
        ) : null}
        <AppText
          variant="caption"
          color={dark ? 'onBrandSecondary' : 'textSecondary'}
          style={styles.shrink}
        >
          {label}
        </AppText>
      </Row>
      <AppText variant="heading" color={main}>
        {value}
      </AppText>
    </View>
  );
}

/** Stand-alone stat tile, light or dark. */
export function StatCard(props: StatProps) {
  return (
    <View style={[styles.statCard, props.dark ? styles.statCardDark : styles.statCardLight]}>
      <Stat {...props} />
    </View>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <Row between style={styles.section}>
      <Row style={styles.shrink}>
        <View style={styles.sectionMark} />
        <AppText variant="subheading" accessibilityRole="header" style={styles.shrink}>
          {title}
        </AppText>
      </Row>
      {action && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${action}, ${title}`}
          onPress={onAction}
          style={styles.sectionAction}
        >
          <AppText variant="bold" color="primaryPressed">
            {action}
          </AppText>
          <Icon name="chevron-right" size={22} color={colors.primaryPressed} />
        </Pressable>
      ) : null}
    </Row>
  );
}

/** Icon + message on a tinted card: alerts, notices, tips. */
export function Notice({
  tone = 'plain',
  icon,
  title,
  text,
  children,
}: {
  tone?: Exclude<Tone, 'selected'>;
  icon: IconName;
  title?: string;
  text: string;
  children?: ReactNode;
}) {
  const color: ColorName = tone === 'plain' ? 'textPrimary' : tone;
  return (
    <Card tone={tone}>
      <Row top gap="md">
        <Icon name={icon} size={28} color={colors[color]} />
        <Stack flex gap="xs">
          {title ? (
            <AppText variant="bold" color={color}>
              {title}
            </AppText>
          ) : null}
          <AppText>{text}</AppText>
          {children}
        </Stack>
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  pressed: { backgroundColor: colors.primaryTint },
  warning: { backgroundColor: colors.warningTint, borderColor: colors.warning },
  danger: { backgroundColor: colors.dangerTint, borderColor: colors.danger },
  positive: { backgroundColor: colors.positiveTint, borderColor: colors.positive },
  selected: { backgroundColor: colors.primaryTint, borderColor: colors.primary, borderWidth: 2 },
  darkWidget: {
    backgroundColor: colors.brand,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    overflow: 'hidden',
  },
  // Two quiet circles in the corner, only for looks.
  shape: { position: 'absolute', borderRadius: radius.pill, backgroundColor: colors.brandDeep },
  shapeBig: { width: 150, height: 150, right: -56, top: -72 },
  shapeSmall: { width: 64, height: 64, right: 70, top: -44, opacity: 0.6 },
  stat: { flex: 1, minWidth: 96, gap: spacing.xs },
  statCard: { flex: 1, minWidth: 140, borderRadius: radius.lg, padding: spacing.md },
  statCardLight: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  statCardDark: { backgroundColor: colors.brand },
  shrink: { flexShrink: 1 },
  section: { minHeight: touch.min, marginTop: spacing.sm },
  sectionMark: { width: 5, height: 22, borderRadius: radius.pill, backgroundColor: colors.brand },
  sectionAction: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center' },
});
