import { useMemo, useState } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  BarChart,
  Card,
  DarkWidget,
  EmptyState,
  listContent,
  ListItem,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  SegmentedToggle,
  Stack,
  Stat,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useRows } from '@/repositories/hooks';
import { dailyLitres, sumLitres } from '@/utils/animals';
import { addDays, dayNumber, formatDay, today, weekday } from '@/utils/date';
import { litres } from '@/utils/format';

const WEEKDAYS = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'] as const;

export function MilkHistoryScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const { rows, query } = useRows('milk_entries');
  const [range, setRange] = useState<'week' | 'month'>('week');

  const { days, list, total, average, sessions } = useMemo(() => {
    const now = today();
    const all = dailyLitres(rows, addDays(now, range === 'week' ? -6 : -29), now);
    const filled = all.filter(d => d.litres > 0);
    const sum = sumLitres(filled);
    const bySession = new Map<string, number>();
    for (const e of rows) {
      const key = e.date + e.session;
      bySession.set(key, (bySession.get(key) ?? 0) + e.litres);
    }
    return {
      days: all,
      list: [...filled].reverse(),
      total: sum,
      average: filled.length ? sum / filled.length : 0,
      sessions: bySession,
    };
  }, [rows, range]);

  return (
    <Screen title={t('milk.history')} scroll={false} testID="milk-history-screen">
      <FlatList
        data={list}
        keyExtractor={d => d.date}
        contentContainerStyle={listContent}
        ListEmptyComponent={
          query.isPending || query.isError ? (
            <QueryBoundary queries={[query]}>{null}</QueryBoundary>
          ) : (
            <EmptyState
              art="milk"
              text={t('milk.empty')}
              action={t('milk.add')}
              actionIcon="plus"
              onAction={() => nav.navigate('MilkEntry')}
            />
          )
        }
        ListHeaderComponent={
          list.length ? (
            <Stack gap="md">
              <SegmentedToggle
                options={[
                  { value: 'week', label: t('common.days7') },
                  { value: 'month', label: t('common.days30') },
                ]}
                value={range}
                onChange={setRange}
              />
              <DarkWidget>
                <Row top gap="md">
                  <Stat dark icon="cup-water" label={t('common.total')} value={litres(total)} />
                  <Stat
                    dark
                    icon="chart-line"
                    label={t('milk.averageDay')}
                    value={litres(average)}
                  />
                </Row>
              </DarkWidget>
              <Card>
                <BarChart
                  data={days.map(d => ({
                    label:
                      range === 'week'
                        ? t(`weekdays.${WEEKDAYS[weekday(d.date)] ?? 'd0'}`)
                        : String(dayNumber(d.date)),
                    value: d.litres,
                  }))}
                  format={litres}
                  summary={t('milk.chartSummary', {
                    total: litres(total),
                    average: litres(average),
                  })}
                />
              </Card>
              <SectionHeader title={t('milk.byDay')} />
            </Stack>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Card>
            <ListItem
              title={formatDay(item.date)}
              subtitle={t('milk.sessions', {
                morning: litres(sessions.get(`${item.date}morning`) ?? 0),
                evening: litres(sessions.get(`${item.date}evening`) ?? 0),
              })}
              value={litres(item.litres)}
            />
          </Card>
        )}
      />
    </Screen>
  );
}
