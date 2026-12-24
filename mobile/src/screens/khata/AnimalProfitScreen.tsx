import { useMemo, useState } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppText,
  Card,
  EmptyState,
  listContent,
  MonthSelector,
  QueryBoundary,
  Row,
  Screen,
  Stack,
  Tag,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAnimalName, useMoneyRows } from '@/repositories/farm';
import { useRows } from '@/repositories/hooks';
import { animalMoney, isActive } from '@/utils/animals';
import { monthOf, today } from '@/utils/date';
import { inr } from '@/utils/format';
import { DEFAULT_MILK_RATE, monthRange } from '@/utils/money';

/** Best animal first, loss-making animals clearly marked. */
export function AnimalProfitScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const animalName = useAnimalName();
  const animals = useRows('animals');
  const milk = useRows('milk_entries');
  const health = useRows('health_events');
  const tx = useRows('transactions');
  const feedTypes = useMoneyRows('feed_types');
  const feedPlans = useMoneyRows('feed_plans');
  const feedTxns = useMoneyRows('feed_stock_txns');
  const [month, setMonth] = useState(monthOf(today()));

  const list = useMemo(() => {
    const { from, to } = monthRange(month, today());
    return animals.rows
      .filter(isActive)
      .map(animal => ({
        animal,
        ...animalMoney(animal, from, to, {
          milk: milk.rows,
          health: health.rows,
          transactions: tx.rows,
          feedTypes: feedTypes.rows,
          feedPlans: feedPlans.rows,
          feedTxns: feedTxns.rows,
          animals: animals.rows,
          defaultRate: DEFAULT_MILK_RATE,
        }),
      }))
      .sort((a, b) => b.profit - a.profit);
  }, [
    month,
    animals.rows,
    milk.rows,
    health.rows,
    tx.rows,
    feedTypes.rows,
    feedPlans.rows,
    feedTxns.rows,
  ]);

  return (
    <Screen title={t('money.perAnimal')} scroll={false} testID="animal-profit-screen">
      <FlatList
        data={list}
        keyExtractor={r => r.animal.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <Stack>
            <MonthSelector month={month} maxMonth={monthOf(today())} onChange={setMonth} />
            <AppText variant="caption">{t('money.perAnimalHint')}</AppText>
          </Stack>
        }
        ListEmptyComponent={
          <QueryBoundary queries={[animals.query]}>
            <EmptyState
              art="animals"
              text={t('animals.empty')}
              action={t('animals.add')}
              onAction={() => nav.navigate('AnimalForm')}
            />
          </QueryBoundary>
        }
        renderItem={({ item }) => {
          const loss = item.profit < 0;
          const name = animalName(item.animal);
          return (
            <Card
              tone={loss ? 'danger' : 'plain'}
              accessibilityLabel={`${name}, ${loss ? t('money.loss') : t('money.profit')} ${inr(
                Math.abs(item.profit),
              )}`}
              onPress={() => nav.navigate('AnimalDetail', { id: item.animal.id })}
            >
              <Row gap="md">
                <AnimalAvatar
                  species={item.animal.species}
                  photo={item.animal.photo_url}
                  size={56}
                />
                <Stack flex gap="xs">
                  <AppText variant="subheading">{name}</AppText>
                  <AppText variant="caption">
                    {t('money.inOut', {
                      income: inr(item.milk + item.otherIncome),
                      expense: inr(item.feed + item.vet + item.otherExpense),
                    })}
                  </AppText>
                </Stack>
                <Stack gap="xs">
                  <AppText variant="heading" color={loss ? 'danger' : 'positive'}>
                    {inr(Math.abs(item.profit))}
                  </AppText>
                  <Tag
                    icon={loss ? 'arrow-down-bold' : 'arrow-up-bold'}
                    tone={loss ? 'danger' : 'positive'}
                    label={loss ? t('money.loss') : t('money.profit')}
                  />
                </Stack>
              </Row>
            </Card>
          );
        }}
      />
    </Screen>
  );
}
