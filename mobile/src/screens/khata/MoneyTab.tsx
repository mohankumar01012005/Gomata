import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BreakdownBars,
  Card,
  ChipGroup,
  DarkWidget,
  EmptyState,
  listContent,
  ListItem,
  MonthSelector,
  QueryBoundary,
  Row,
  SectionHeader,
  SegmentedToggle,
  Stack,
  StatCard,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useFarmProfit, useLedger } from '@/repositories/farm';
import { formatDay, monthOf, today } from '@/utils/date';
import { inr, inrRate } from '@/utils/format';
import { byCategory, monthRange, totals, type Category, type LedgerItem } from '@/utils/money';
import { CATEGORY_ICONS } from './categories';
import { MoneySummary } from './MoneySummary';

export function MoneyTab() {
  const { t } = useTranslation();
  const nav = useNav();
  const now = today();
  const { ledger, queries } = useLedger();
  const [month, setMonth] = useState(monthOf(now));
  const { profit } = useFarmProfit(month);
  const [type, setType] = useState<'all' | 'income' | 'expense'>('all');
  const [chart, setChart] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState<Category | null>(null);

  const { from, to } = monthRange(month, now);
  const items = ledger(from, to);
  const sum = totals(items);
  const parts = byCategory(items, chart);
  const categories = useMemo(
    () => (type === 'all' ? [] : byCategory(items, type).map(c => c.category)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- items is rebuilt from these on every render
    [type, month, items.length],
  );
  const shown = items.filter(
    i => (type === 'all' || i.type === type) && (!category || i.category === category),
  );
  const edit = useCallback((id: string) => nav.navigate('TransactionForm', { id }), [nav]);

  return (
    <FlatList
      data={shown}
      keyExtractor={i => i.id}
      contentContainerStyle={listContent}
      ListHeaderComponent={
        <QueryBoundary queries={queries}>
          <Stack gap="md">
            <MonthSelector month={month} maxMonth={monthOf(now)} onChange={setMonth} />
            <DarkWidget testID="money-summary">
              <MoneySummary {...sum} />
            </DarkWidget>
            <Row wrap>
              <AppButton
                flex
                testID="add-income"
                icon="plus"
                label={t('money.income')}
                onPress={() => nav.navigate('TransactionForm', { type: 'income' })}
              />
              <AppButton
                flex
                testID="add-expense"
                variant="secondary"
                icon="plus"
                label={t('money.expense')}
                onPress={() => nav.navigate('TransactionForm', { type: 'expense' })}
              />
            </Row>
            {profit.costPerLitre !== null && profit.earnPerLitre !== null ? (
              <Row>
                <StatCard
                  icon="water"
                  label={t('money.costPerLitre')}
                  value={profit.costPerLitre ? inrRate(profit.costPerLitre) : '–'}
                />
                <StatCard
                  icon="water"
                  label={t('money.earnPerLitre')}
                  value={inrRate(profit.earnPerLitre)}
                />
              </Row>
            ) : null}
            {profit.costPerLitre !== null ? (
              <AppText variant="caption">{t('money.costHint')}</AppText>
            ) : null}
            <AppButton
              testID="open-animal-profit"
              variant="secondary"
              icon="cow"
              label={t('money.perAnimal')}
              onPress={() => nav.navigate('AnimalProfit')}
            />
            <AppButton
              testID="open-dairy-check"
              variant="secondary"
              icon="scale-balance"
              label={t('dairy.title')}
              onPress={() => nav.navigate('DairyCheck')}
            />
            <SectionHeader title={t('money.where')} />
            <Card>
              <SegmentedToggle
                options={[
                  { value: 'expense', label: t('money.expense') },
                  { value: 'income', label: t('money.income') },
                ]}
                value={chart}
                onChange={setChart}
              />
              {parts.length ? (
                <BreakdownBars
                  data={parts.map(p => ({ label: t(`category.${p.category}`), value: p.amount }))}
                  format={inr}
                />
              ) : (
                <AppText color="textSecondary">{t('money.nothing')}</AppText>
              )}
            </Card>
            <SectionHeader title={t('money.list')} />
            <ChipGroup
              options={[
                { value: 'all', label: t('common.all') },
                { value: 'income', label: t('money.income') },
                { value: 'expense', label: t('money.expense') },
              ]}
              selected={[type]}
              onPress={v => {
                setType(v);
                setCategory(null);
              }}
            />
            {categories.length ? (
              <ChipGroup
                scroll
                options={categories.map(c => ({
                  value: c,
                  label: t(`category.${c}`),
                  icon: CATEGORY_ICONS[c],
                }))}
                selected={[category]}
                onPress={c => setCategory(c === category ? null : c)}
              />
            ) : null}
          </Stack>
        </QueryBoundary>
      }
      ListEmptyComponent={
        queries.some(q => q.isPending || q.isError) ? (
          <View />
        ) : (
          <EmptyState art="khata" text={t('money.nothing')} />
        )
      }
      renderItem={({ item }) => <MoneyRow item={item} onPress={edit} />}
    />
  );
}

const MoneyRow = memo(function MoneyRowView({
  item,
  onPress,
}: {
  item: LedgerItem;
  onPress: (id: string) => void;
}) {
  const { t } = useTranslation();
  const income = item.type === 'income';
  return (
    <Card>
      <ListItem
        icon={CATEGORY_ICONS[item.category]}
        title={t(`category.${item.category}`)}
        subtitle={[formatDay(item.date), item.note, item.auto ? t('money.auto') : null]
          .filter(Boolean)
          .join(' · ')}
        value={`${income ? '+' : '-'} ${inr(item.amount)}`}
        valueColor={income ? 'positive' : 'textPrimary'}
        onPress={item.auto ? undefined : () => onPress(item.id)}
      />
    </Card>
  );
});
