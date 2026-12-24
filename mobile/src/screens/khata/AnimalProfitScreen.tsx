import { useState } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppText,
  Card,
  Divider,
  EmptyState,
  listContent,
  ListItem,
  MonthSelector,
  Notice,
  QueryBoundary,
  Row,
  Screen,
  Stack,
  Tag,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAnimalName, useFarmProfit } from '@/repositories/farm';
import { monthOf, today } from '@/utils/date';
import { inr, inrRate, litres } from '@/utils/format';

/** Best animal first, loss-making animals clearly marked. */
export function AnimalProfitScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const animalName = useAnimalName();
  const [month, setMonth] = useState(monthOf(today()));
  const { profit, queries } = useFarmProfit(month);

  return (
    <Screen title={t('money.perAnimal')} scroll={false} testID="animal-profit-screen">
      <FlatList
        data={profit.animals}
        keyExtractor={r => r.animal.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <Stack>
            <MonthSelector month={month} maxMonth={monthOf(today())} onChange={setMonth} />
            <AppText variant="caption">{t('money.perAnimalHint')}</AppText>
            {profit.canLitres ? (
              <Notice
                tone="plain"
                icon="information-outline"
                title={t('money.canTitle', { litres: litres(profit.canLitres) })}
                text={t('money.canText')}
              />
            ) : null}
          </Stack>
        }
        ListFooterComponent={
          profit.animals.length ? (
            <Card testID="farm-total">
              <ListItem
                icon="barn"
                title={t('money.rest')}
                subtitle={t('money.restHint')}
                value={inr(profit.rest)}
              />
              <Divider />
              <ListItem
                icon="sigma"
                title={t('money.farmProfit')}
                value={inr(profit.total.profit)}
              />
            </Card>
          ) : undefined
        }
        ListEmptyComponent={
          <QueryBoundary queries={queries}>
            <EmptyState
              art="animals"
              text={t('animals.empty')}
              action={t('animals.add')}
              onAction={() => nav.navigate('AnimalForm')}
            />
          </QueryBoundary>
        }
        renderItem={({ item }) => {
          const loss = item.profit < 0 && !item.milkUnknown;
          const name = animalName(item.animal);
          return (
            <Card
              tone={loss ? 'danger' : 'plain'}
              accessibilityLabel={
                item.milkUnknown
                  ? `${name}, ${t('money.milkUnknown')}`
                  : `${name}, ${loss ? t('money.loss') : t('money.profit')} ${inr(
                      Math.abs(item.profit),
                    )}`
              }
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
                  {item.costPerLitre ? (
                    <AppText variant="caption">
                      {t('money.costLitre', { rate: inrRate(item.costPerLitre) })}
                    </AppText>
                  ) : null}
                </Stack>
                <Stack gap="xs">
                  {item.milkUnknown ? (
                    <Tag icon="help-circle-outline" label={t('money.milkUnknown')} />
                  ) : (
                    <>
                      <AppText variant="heading" color={loss ? 'danger' : 'positive'}>
                        {inr(Math.abs(item.profit))}
                      </AppText>
                      <Tag
                        icon={loss ? 'arrow-down-bold' : 'arrow-up-bold'}
                        tone={loss ? 'danger' : 'positive'}
                        label={loss ? t('money.loss') : t('money.profit')}
                      />
                    </>
                  )}
                </Stack>
              </Row>
            </Card>
          );
        }}
      />
    </Screen>
  );
}
