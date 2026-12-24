import { useMemo } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  DarkWidget,
  EmptyState,
  listContent,
  ListItem,
  QueryBoundary,
  Row,
  Stack,
  Stat,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useRows } from '@/repositories/hooks';
import { inr } from '@/utils/format';
import { udhaarByPerson } from '@/utils/money';

export function UdhaarTab() {
  const { t } = useTranslation();
  const nav = useNav();
  const { rows, query } = useRows('udhaar');
  const people = useMemo(() => udhaarByPerson(rows), [rows]);
  const add = () => nav.navigate('UdhaarForm');
  const sum = (sign: 1 | -1) => people.reduce((n, p) => n + Math.max(0, p.net * sign), 0);

  return (
    <FlatList
      data={people}
      keyExtractor={p => p.name}
      contentContainerStyle={listContent}
      ListHeaderComponent={
        people.length ? (
          <Stack gap="md">
            <DarkWidget>
              <Row top gap="md">
                <Stat
                  dark
                  icon="arrow-down-bold"
                  color="positiveOnBrand"
                  label={t('udhaar.youGet')}
                  value={inr(sum(1))}
                />
                <Stat
                  dark
                  icon="arrow-up-bold"
                  color="dangerOnBrand"
                  label={t('udhaar.youOwe')}
                  value={inr(sum(-1))}
                />
              </Row>
            </DarkWidget>
            <AppButton testID="add-udhaar" icon="plus" label={t('udhaar.add')} onPress={add} />
          </Stack>
        ) : undefined
      }
      ListEmptyComponent={
        <QueryBoundary queries={[query]}>
          <EmptyState
            art="khata"
            text={t('udhaar.empty')}
            action={t('udhaar.add')}
            actionIcon="plus"
            onAction={add}
          />
        </QueryBoundary>
      }
      renderItem={({ item }) => (
        <Card>
          <ListItem
            icon="account"
            title={item.name}
            subtitle={
              item.net > 0
                ? t('udhaar.willGet', { amount: inr(item.net) })
                : item.net < 0
                ? t('udhaar.willGive', { amount: inr(-item.net) })
                : t('udhaar.settled')
            }
            right={
              <AppText
                variant="heading"
                color={item.net > 0 ? 'positive' : item.net < 0 ? 'danger' : 'textSecondary'}
              >
                {item.net > 0 ? '+ ' : item.net < 0 ? '- ' : ''}
                {inr(Math.abs(item.net))}
              </AppText>
            }
            onPress={() => nav.navigate('UdhaarPerson', { name: item.name })}
          />
        </Card>
      )}
    />
  );
}
