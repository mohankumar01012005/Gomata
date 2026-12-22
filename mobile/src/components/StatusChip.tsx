import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AnimalStatus } from '@/repositories/types';
import { colors, radius, spacing, type ColorName } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type ChipTone = 'neutral' | 'brand' | 'positive' | 'warning' | 'danger';

const TONES: Record<ChipTone, { bg: ColorName; fg: ColorName }> = {
  neutral: { bg: 'neutralTint', fg: 'textPrimary' },
  brand: { bg: 'primaryTint', fg: 'primaryPressed' },
  positive: { bg: 'positiveTint', fg: 'positive' },
  warning: { bg: 'warningTint', fg: 'warning' },
  danger: { bg: 'dangerTint', fg: 'danger' },
};

/** Small read-only label: always an icon and a word. */
export function Tag({
  icon,
  label,
  tone = 'neutral',
}: {
  icon: IconName;
  label: string;
  tone?: ChipTone;
}) {
  const { bg, fg } = TONES[tone];
  return (
    <View style={[styles.tag, { backgroundColor: colors[bg] }]}>
      <Icon name={icon} size={18} color={colors[fg]} />
      <AppText variant="caption" color={fg} style={styles.label}>
        {label}
      </AppText>
    </View>
  );
}

const STATUS: Record<AnimalStatus, { icon: IconName; tone: ChipTone }> = {
  milking: { icon: 'water', tone: 'brand' },
  dry: { icon: 'water-off', tone: 'neutral' },
  pregnant: { icon: 'heart', tone: 'positive' },
  calf: { icon: 'baby-bottle-outline', tone: 'neutral' },
  sold: { icon: 'currency-inr', tone: 'neutral' },
  dead: { icon: 'close-circle-outline', tone: 'danger' },
};

export function StatusChip({ status }: { status: AnimalStatus }) {
  const { t } = useTranslation();
  return <Tag {...STATUS[status]} label={t(`status.${status}`)} />;
}

/** Blue tick. Only for animals with 30 days of records in Gomata. */
export function VerifiedBadge() {
  const { t } = useTranslation();
  return <Tag icon="check-decagram" tone="positive" label={t('mandi.verified')} />;
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    flexShrink: 1,
  },
  label: { fontWeight: '700', flexShrink: 1 },
});
