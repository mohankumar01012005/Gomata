import { useTranslation } from 'react-i18next';
import { AppText, Divider, Icon, Row, Stack, Stat } from '@/components';
import { colors } from '@/theme';
import { inr } from '@/utils/format';

/** Profit big, with income and expense under it. For dark widgets. */
export function MoneySummary({
  income,
  expense,
  profit,
}: {
  income: number;
  expense: number;
  profit: number;
}) {
  const { t } = useTranslation();
  const loss = profit < 0;
  const color = loss ? 'dangerOnBrand' : 'positiveOnBrand';
  return (
    <>
      <Row
        gap="sm"
        accessible
        accessibilityLabel={`${loss ? t('money.loss') : t('money.profit')}: ${inr(
          Math.abs(profit),
        )}`}
      >
        <Icon name={loss ? 'arrow-down-bold' : 'arrow-up-bold'} size={34} color={colors[color]} />
        <Stack gap="xs">
          <AppText color={color} variant="bold">
            {loss ? t('money.loss') : t('money.profit')}
          </AppText>
          <AppText variant="numberLg" color="onBrand">
            {inr(Math.abs(profit))}
          </AppText>
        </Stack>
      </Row>
      <Divider dark />
      <Row top gap="md">
        <Stat dark icon="cash-plus" label={t('money.income')} value={inr(income)} />
        <Stat dark icon="cash-minus" label={t('money.expense')} value={inr(expense)} />
      </Row>
    </>
  );
}
