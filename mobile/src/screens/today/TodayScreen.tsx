import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  DarkWidget,
  Divider,
  EmptyState,
  HeaderButton,
  Icon,
  Notice,
  ProgressBar,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  Stack,
  SyncStatus,
  type IconName,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAnimalName, useLedger } from '@/repositories/farm';
import { usePendingCount, useRows } from '@/repositories/hooks';
import type { MilkEntry, MilkSession } from '@/repositories/types';
import { MoneySummary } from '@/screens/khata/MoneySummary';
import { NotifyNotice } from '@/notifications/NotifyNotice';
import { useClock, useTasks } from '@/repositories/tasks';
import { ReminderRow } from '@/screens/more/ReminderRow';
import { useAppStore } from '@/store/appStore';
import { colors, radius, spacing } from '@/theme';
import { isActive, milkDrop } from '@/utils/animals';
import { formatDate, formatMonth, monthOf } from '@/utils/date';
import { useFeedUnit } from '@/screens/dhaana/units';
import { feedStatus } from '@/utils/feed';
import { litres } from '@/utils/format';
import { monthRange, totals, type LedgerItem } from '@/utils/money';
import type { Clock } from '@/utils/tasks';
import { milkToday, partOfDay, type SessionMilk } from '@/utils/today';

/** More than this and the page gets too long to find anything. */
const MAX_REMINDERS = 4;
const MAX_DROPS = 2;

export function TodayScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const profile = useAppStore(s => s.profile);
  const pending = usePendingCount();
  const animals = useRows('animals');
  const { due, queries: taskQueries } = useTasks();
  const { ledger, milk, queries } = useLedger();
  const animalName = useAnimalName();
  const clock = useClock();
  const now = clock.date;
  const month = monthOf(now);

  const herd = animals.rows.filter(isActive);
  const drops = useMemo(
    () =>
      animals.rows
        .flatMap(animal => {
          const percent = animal.status === 'milking' ? milkDrop(milk, animal.id, now) : null;
          return percent ? [{ animal, percent }] : [];
        })
        .sort((a, b) => b.percent - a.percent),
    [animals.rows, milk, now],
  );
  const { from, to } = monthRange(month, now);
  const part = partOfDay(clock.hour);
  const name = profile.name.trim();

  return (
    <Screen
      tab
      testID="today-screen"
      title={name ? t(`today.greet_${part}`, { name }) : t(`today.hello_${part}`)}
      headerRight={
        <HeaderButton
          testID="header-more-button"
          icon="menu"
          label={t('more.title')}
          onPress={() => nav.navigate('More')}
        />
      }
      headerExtra={
        <Row wrap style={styles.headerExtra}>
          <AppText color="onBrandSecondary">
            {[profile.farmName || profile.village, formatDate(now)].filter(Boolean).join(' · ')}
          </AppText>
          <SyncStatus pending={pending} onPress={() => nav.navigate('Backup')} />
        </Row>
      }
    >
      <QueryBoundary queries={[animals.query, ...taskQueries, ...queries]}>
        {herd.length ? (
          <>
            <MilkCard now={clock} entries={milk} />
            {drops.slice(0, MAX_DROPS).map(({ animal, percent }) => (
              <Notice
                key={animal.id}
                tone="warning"
                icon="alert"
                title={t('milk.dropTitle')}
                text={t('milk.dropText', { name: animalName(animal), percent })}
              >
                <AppButton
                  compact
                  variant="secondary"
                  label={t('milk.checkAnimal', { name: animalName(animal) })}
                  onPress={() => nav.navigate('AnimalDetail', { id: animal.id })}
                />
              </Notice>
            ))}
            {drops.length > MAX_DROPS ? (
              <AppText variant="caption">
                {t('today.moreDrops', { n: drops.length - MAX_DROPS })}
              </AppText>
            ) : null}
            <FeedCard now={now} />
          </>
        ) : (
          <EmptyState
            art="animals"
            text={t('animals.empty')}
            action={t('animals.add')}
            actionIcon="plus"
            onAction={() => nav.navigate('AnimalForm')}
          />
        )}

        <SectionHeader
          title={t('today.reminders')}
          action={t('common.seeAll')}
          onAction={() => nav.navigate('Reminders')}
        />
        <NotifyNotice canHide />
        <Card testID="today-tasks">
          {/* Late milk and low feed are shown on their own cards above. */}
          {due.slice(0, MAX_REMINDERS).map((r, i) => (
            <Stack key={r.id}>
              {i ? <Divider /> : null}
              <ReminderRow reminder={r} />
            </Stack>
          ))}
          {due.length > MAX_REMINDERS ? (
            <AppButton
              testID="all-reminders"
              variant="secondary"
              label={t('today.showAll', { n: due.length })}
              onPress={() => nav.navigate('Reminders')}
            />
          ) : null}
          {due.length ? null : (
            <Row>
              <Icon name="check-circle-outline" size={26} color={colors.positive} />
              <AppText style={styles.flex}>{t('today.noReminders')}</AppText>
            </Row>
          )}
        </Card>

        <MonthWidget items={ledger(from, to)} month={month} />

        <SectionHeader title={t('today.quick')} />
        <View style={styles.quick}>
          <Quick
            icon="moped"
            label={t('khata.todayDelivery')}
            onPress={() => nav.navigate('Deliveries')}
          />
          <Quick
            icon="cash-minus"
            label={t('today.quickExpense')}
            onPress={() => nav.navigate('TransactionForm', { type: 'expense' })}
          />
          <Quick
            icon="cow"
            label={t('today.quickAnimal')}
            onPress={() => nav.navigate('AnimalForm')}
          />
          <Quick
            icon="cash-plus"
            label={t('today.quickPayment')}
            onPress={() => nav.navigate('Payment')}
          />
        </View>
      </QueryBoundary>
    </Screen>
  );
}

function MilkCard({ now, entries }: { now: Clock; entries: MilkEntry[] }) {
  const { t } = useTranslation();
  const nav = useNav();
  const settings = useAppStore(s => s.notify);
  const { sessions, next, total, yesterday } = useMemo(
    () => milkToday(entries, now, settings),
    [entries, now, settings],
  );
  const open = (session: MilkSession) => nav.navigate('MilkEntry', { session });
  return (
    <Card testID="milk-card">
      <Row between>
        <AppText variant="heading" style={styles.shrink}>
          {t('milk.today')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('milk.history')}
          onPress={() => nav.navigate('MilkHistory')}
          style={styles.link}
        >
          <Icon name="chart-bar" size={22} color={colors.primaryPressed} />
          <AppText variant="bold" color="primaryPressed">
            {t('milk.history')}
          </AppText>
        </Pressable>
      </Row>
      <Row style={styles.stretch}>
        {sessions.map(m => (
          <SessionTile key={m.session} milk={m} onPress={() => open(m.session)} />
        ))}
      </Row>
      {total || yesterday !== null ? (
        <AppText variant="caption" testID="milk-totals">
          {[
            total ? t('today.milkTotal', { litres: litres(total) }) : null,
            yesterday !== null ? t('today.milkYesterday', { litres: litres(yesterday) }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </AppText>
      ) : null}
      <AppButton
        testID="add-milk"
        variant={next.written ? 'secondary' : 'primary'}
        icon={next.written ? 'pencil' : 'plus'}
        label={next.written ? t('today.changeMilk') : t('milk.add')}
        onPress={() => open(next.session)}
      />
    </Card>
  );
}

/** Morning or evening: litres when written, a clear warning when it is late. */
function SessionTile({ milk, onPress }: { milk: SessionMilk; onPress: () => void }) {
  const { t } = useTranslation();
  const { session, written, late } = milk;
  const text = written ? litres(milk.litres) : t(late ? 'today.milkLate' : 'milk.notYet');
  return (
    <Pressable
      testID={`milk-${session}`}
      accessibilityRole="button"
      accessibilityLabel={`${t(`session.${session}`)}: ${text}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.session,
        written && styles.sessionDone,
        late && styles.sessionLate,
        pressed && styles.quickPressed,
      ]}
    >
      <Row gap="xs">
        <Icon
          name={written ? 'checkbox-marked' : late ? 'alert' : 'checkbox-blank-outline'}
          size={24}
          color={written ? colors.primaryPressed : late ? colors.warning : colors.borderStrong}
        />
        <AppText variant="bold" style={styles.shrink}>
          {t(`session.${session}`)}
        </AppText>
      </Row>
      <AppText
        variant={written ? 'number' : 'body'}
        color={written ? 'textPrimary' : late ? 'warning' : 'textSecondary'}
      >
        {text}
      </AppText>
    </Pressable>
  );
}

/** Shows the feed that will finish first. */
function FeedCard({ now }: { now: string }) {
  const { t } = useTranslation();
  const unit = useFeedUnit();
  const nav = useNav();
  const types = useRows('feed_types').rows;
  const txns = useRows('feed_stock_txns').rows;
  const plans = useRows('feed_plans').rows;
  const animals = useRows('animals').rows;
  const feeds = types
    .map(type => ({ type, ...feedStatus(type.id, txns, plans, animals, now) }))
    .sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999));
  const first = feeds[0];
  const others = feeds.slice(1).filter(f => f.level !== 'ok').length;
  const tone =
    first?.level === 'critical' ? 'danger' : first?.level === 'low' ? 'warning' : 'plain';
  return (
    <Card tone={tone} testID="feed-card">
      <Row between>
        <AppText variant="heading" style={styles.shrink}>
          {t('feed.title')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('common.seeAll')}, ${t('feed.title')}`}
          onPress={() => nav.navigate('Dhaana')}
          style={styles.link}
        >
          <AppText variant="bold" color="primaryPressed">
            {t('common.seeAll')}
          </AppText>
          <Icon name="chevron-right" size={22} color={colors.primaryPressed} />
        </Pressable>
      </Row>
      {first ? (
        <Stack>
          <Row gap="xs">
            {tone === 'plain' ? null : <Icon name="alert" size={24} color={colors[tone]} />}
            <AppText variant="subheading" style={styles.shrink}>
              {t('feed.leftOf', { name: first.type.name, qty: unit.qty(first.stock, first.type) })}
            </AppText>
          </Row>
          {first.daysLeft !== null && first.runsOut ? (
            <>
              <ProgressBar value={first.daysLeft / 30} tone={tone === 'plain' ? 'primary' : tone} />
              <AppText variant="bold" color={tone === 'plain' ? 'textPrimary' : tone}>
                {t('feed.daysRunsOut', { days: first.daysLeft, date: formatDate(first.runsOut) })}
              </AppText>
            </>
          ) : null}
          {others ? (
            <AppText variant="caption">{t('feed.othersLow', { n: others })}</AppText>
          ) : null}
        </Stack>
      ) : (
        <AppText color="textSecondary">{t('feed.empty')}</AppText>
      )}
      <AppButton
        variant="secondary"
        icon="plus"
        label={t('feed.addStock')}
        onPress={() => nav.navigate('FeedPurchase', { feedId: first?.type.id })}
      />
    </Card>
  );
}

/** Profit of this month so far. Opens the money list. */
function MonthWidget({ items, month }: { items: LedgerItem[]; month: string }) {
  const { t } = useTranslation();
  const nav = useNav();
  return (
    <Pressable
      testID="open-money"
      accessibilityRole="button"
      accessibilityLabel={`${t('today.thisMonth', { month: formatMonth(month) })}, ${t(
        'common.seeAll',
      )}`}
      onPress={() => nav.navigate('Tabs', { screen: 'Khata', params: { tab: 'money' } })}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <DarkWidget testID="month-widget">
        <Row between>
          <AppText variant="subheading" color="onBrand" style={styles.shrink}>
            {t('today.thisMonth', { month: formatMonth(month) })}
          </AppText>
          <Icon name="chevron-right" size={26} color={colors.onBrand} />
        </Row>
        {items.length ? (
          <MoneySummary {...totals(items)} />
        ) : (
          <AppText color="onBrand">{t('today.monthEmpty')}</AppText>
        )}
      </DarkWidget>
    </Pressable>
  );
}

function Quick({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quickItem, pressed && styles.quickPressed]}
    >
      <Icon name={icon} size={32} color={colors.primary} />
      <AppText variant="bold" center>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  pressed: { opacity: 0.85 },
  stretch: { alignItems: 'stretch' },
  headerExtra: { paddingHorizontal: spacing.sm, paddingBottom: spacing.sm, columnGap: spacing.md },
  link: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  session: {
    flex: 1,
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sessionLate: { backgroundColor: colors.warningTint, borderColor: colors.warning },
  sessionDone: { backgroundColor: colors.primaryTint, borderColor: colors.primary },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickItem: {
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  quickPressed: { backgroundColor: colors.primaryTint },
});
