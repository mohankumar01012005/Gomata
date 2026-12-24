import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { AppText, Card, Icon, ProgressRing, Row, Stack } from '@/components';
import { colors } from '@/theme';
import { LATE_DAYS, MISSED_ALLOWED, TRACK_DAYS, type Eligibility } from '@/utils/animals';
import { litres } from '@/utils/format';

/** "Day 18 of 30 · 2 missed days allowed", with what is done and what is missing. */
export function EligibilityCard({ value, video }: { value: Eligibility; video?: boolean }) {
  const { t } = useTranslation();
  const { days, missed, average, milkOk, vaccineOk, breedingOk } = value;
  const items: [boolean, string][] = [
    [milkOk, t('verify.milk', { n: TRACK_DAYS })],
    [vaccineOk, t('verify.vaccine')],
    [breedingOk, t('verify.breeding')],
    ...(video === undefined ? [] : ([[video, t('verify.video')]] as [boolean, string][])),
  ];
  return (
    <Card testID="eligibility">
      <Row gap="xs">
        <Icon name="check-decagram" size={26} color={colors.positive} />
        <AppText variant="subheading" style={styles.flex}>
          {value.ready ? t('verify.ready') : t('verify.title')}
        </AppText>
      </Row>
      <Row gap="md">
        <ProgressRing value={days / TRACK_DAYS} label={`${days}/${TRACK_DAYS}`} />
        <Stack flex gap="xs">
          <AppText variant="bold">{t('verify.progress', { day: days, total: TRACK_DAYS })}</AppText>
          <AppText variant="caption">
            {t('verify.missed', { missed, allowed: MISSED_ALLOWED })}
          </AppText>
          {value.late ? (
            <AppText variant="caption" color="warning">
              {t('verify.late', { n: value.late, days: LATE_DAYS })}
            </AppText>
          ) : null}
          {average ? (
            <AppText variant="caption">{t('verify.average', { litres: litres(average) })}</AppText>
          ) : null}
        </Stack>
      </Row>
      {items.map(([ok, label]) => (
        <Row
          key={label}
          accessible
          accessibilityLabel={`${label}: ${ok ? t('common.done') : t('verify.missing')}`}
        >
          <Icon
            name={ok ? 'check-circle' : 'circle-outline'}
            size={24}
            color={ok ? colors.positive : colors.borderStrong}
          />
          <AppText style={styles.flex}>{label}</AppText>
          <AppText variant="bold" color={ok ? 'positive' : 'warning'}>
            {ok ? t('common.done') : t('verify.missing')}
          </AppText>
        </Row>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
