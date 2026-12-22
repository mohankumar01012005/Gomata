import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BottomSheet,
  Card,
  DarkWidget,
  EmptyState,
  Icon,
  NumberStepper,
  ProgressBar,
  QueryBoundary,
  Row,
  Screen,
  Stack,
  Stat,
  Tag,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type FeedType } from '@/repositories/types';
import { colors } from '@/theme';
import { averageLitres } from '@/utils/animals';
import { addDays, formatDate, today } from '@/utils/date';
import { consumeRow, feedCostPerDay, feedStatus, type FeedStatus } from '@/utils/feed';
import { inr, inrRate, kg } from '@/utils/format';

export function DhaanaScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const types = useRows('feed_types');
  const txns = useRows('feed_stock_txns');
  const plans = useRows('feed_plans');
  const animals = useRows('animals');
  const milk = useRows('milk_entries');
  const [correcting, setCorrecting] = useState<FeedType | null>(null);
  const [used, setUsed] = useState(0);
  const now = today();

  const perDay = feedCostPerDay(types.rows, plans.rows, animals.rows);
  const milkPerDay = averageLitres(milk.rows, addDays(now, -7), addDays(now, -1));
  const usedToday = (id: string) =>
    txns.rows.find(x => x.feed_type_id === id && x.type === 'consume' && x.date === now);

  const saveCorrection = () => {
    if (!correcting) return;
    const row = usedToday(correcting.id);
    void commit(
      [
        row
          ? update('feed_stock_txns', row.id, { qty: used })
          : insert('feed_stock_txns', consumeRow(correcting.id, used, now)),
      ],
      t('feed.corrected', { name: correcting.name, qty: kg(used) }),
    );
    setCorrecting(null);
  };

  return (
    <Screen title={t('feed.title')} testID="dhaana-screen">
      <QueryBoundary queries={[types.query, txns.query, plans.query, animals.query, milk.query]}>
        {types.rows.length ? (
          <>
            <DarkWidget>
              <Row top gap="md">
                <Stat dark icon="calendar-today" label={t('feed.costDay')} value={inr(perDay)} />
                <Stat
                  dark
                  icon="water"
                  label={t('feed.costLitre')}
                  value={milkPerDay ? inrRate(perDay / milkPerDay) : '–'}
                />
              </Row>
            </DarkWidget>
            {types.rows.map(type => (
              <FeedCard
                key={type.id}
                type={type}
                status={feedStatus(type.id, txns.rows, plans.rows, animals.rows, now)}
                onCorrect={() => {
                  const status = feedStatus(type.id, txns.rows, plans.rows, animals.rows, now);
                  setUsed(usedToday(type.id)?.qty ?? status.perDay);
                  setCorrecting(type);
                }}
              />
            ))}
            <AppButton
              variant="secondary"
              icon="clipboard-list-outline"
              label={t('feed.plan')}
              onPress={() => nav.navigate('FeedPlan')}
            />
            <AppButton
              variant="text"
              icon="pencil"
              label={t('feed.manage')}
              onPress={() => nav.navigate('FeedTypes')}
            />
          </>
        ) : (
          <EmptyState
            art="feed"
            text={t('feed.empty')}
            action={t('feed.addType')}
            actionIcon="plus"
            onAction={() => nav.navigate('FeedTypes')}
          />
        )}
      </QueryBoundary>
      <BottomSheet
        visible={!!correcting}
        onClose={() => setCorrecting(null)}
        title={t('feed.correct')}
        subtitle={correcting?.name}
        footer={
          <AppButton
            testID="save-correction"
            label={t('common.save')}
            icon="check"
            onPress={saveCorrection}
          />
        }
      >
        <NumberStepper
          label={t('feed.usedToday')}
          unit="kg"
          step={correcting && used < 2 ? 0.1 : 1}
          max={9999}
          value={used}
          onChange={setUsed}
        />
      </BottomSheet>
    </Screen>
  );
}

function FeedCard({
  type,
  status,
  onCorrect,
}: {
  type: FeedType;
  status: FeedStatus;
  onCorrect: () => void;
}) {
  const { t } = useTranslation();
  const nav = useNav();
  const { level, daysLeft, runsOut, stock, perDay } = status;
  const tone = level === 'critical' ? 'danger' : level === 'low' ? 'warning' : null;
  return (
    <Card testID={`feed-${type.id}`}>
      <Row between wrap>
        <Row>
          <Icon name="sack" size={28} color={colors.primaryPressed} />
          <AppText variant="heading">{type.name}</AppText>
        </Row>
        {tone ? (
          <Tag
            icon="alert"
            tone={tone}
            label={t(level === 'critical' ? 'feed.critical' : 'feed.low')}
          />
        ) : null}
      </Row>
      <Row between top>
        <Stack gap="xs" flex>
          <AppText variant="number">{kg(stock)}</AppText>
          <AppText variant="caption">{t('feed.left')}</AppText>
        </Stack>
        <Stack gap="xs" flex>
          <AppText variant="number" color={tone ?? 'textPrimary'}>
            {daysLeft ?? '–'}
          </AppText>
          <AppText variant="caption">{t('feed.daysLeft')}</AppText>
        </Stack>
      </Row>
      <ProgressBar value={(daysLeft ?? 0) / 30} tone={tone ?? 'primary'} />
      <AppText style={styles.line}>
        {runsOut
          ? t('feed.usesRunsOut', { qty: kg(perDay), date: formatDate(runsOut) })
          : t('feed.noPlan')}
      </AppText>
      <Row wrap>
        <AppButton
          flex
          compact
          icon="plus"
          label={t('feed.addStock')}
          onPress={() => nav.navigate('FeedPurchase', { feedId: type.id })}
        />
        <AppButton
          flex
          compact
          variant="secondary"
          label={runsOut ? t('feed.correctShort') : t('feed.setPlan')}
          onPress={runsOut ? onCorrect : () => nav.navigate('FeedPlan', { feedId: type.id })}
        />
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({ line: { flexShrink: 1 } });
