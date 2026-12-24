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
import type { MilkSession } from '@/repositories/types';
import { MoneySummary } from '@/screens/khata/MoneySummary';
import { NotifyNotice } from '@/notifications/NotifyNotice';
import { useTasks } from '@/repositories/tasks';
import { AutoTaskRow } from '@/screens/more/AutoTaskRow';
import { ReminderRow } from '@/screens/more/ReminderRow';
import { useAppStore } from '@/store/appStore';
import { colors, radius, spacing } from '@/theme';
import { isActive, milkDrop, sumLitres } from '@/utils/animals';
import { formatDate, formatMonth, monthOf, today } from '@/utils/date';
import { useFeedUnit } from '@/screens/dhaana/units';
import { feedStatus } from '@/utils/feed';
import { litres } from '@/utils/format';
import { monthRange, totals } from '@/utils/money';

const greetingKey = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'today.goodMorning' : hour < 17 ? 'today.goodAfternoon' : 'today.goodEvening';
};

export function TodayScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const profile = useAppStore(s => s.profile);
  const pending = usePendingCount();
  const animals = useRows('animals');
  const { auto, due, queries: taskQueries } = useTasks();
  const { ledger, milk, queries } = useLedger();
  const animalName = useAnimalName();
  const now = today();

  const herd = animals.rows.filter(isActive);
  const drops = herd.flatMap(a => {
    const percent = a.status === 'milking' ? milkDrop(milk, a.id, now) : null;
    return percent ? [{ animal: a, percent }] : [];
  });

  return (
    <Screen
      tab
      testID="today-screen"
      title={t(greetingKey(), { name: profile.name })}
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
          <SyncStatus pending={pending} />
        </Row>
      }
    >
      <QueryBoundary queries={[animals.query, ...taskQueries, ...queries]}>
        {herd.length ? (
          <>
            <MilkCard />
            {drops.map(({ animal, percent }) => (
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
            <FeedCard />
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
          {auto.map((task, i) => (
            <Stack key={task.kind === 'milk' ? task.session : task.feed.id}>
              {i ? <Divider /> : null}
              <AutoTaskRow task={task} />
            </Stack>
          ))}
          {due.map((r, i) => (
            <Stack key={r.id}>
              {i || auto.length ? <Divider /> : null}
              <ReminderRow reminder={r} />
            </Stack>
          ))}
          {due.length || auto.length ? null : (
            <Row>
              <Icon name="check-circle-outline" size={26} color={colors.positive} />
              <AppText style={styles.flex}>{t('today.noReminders')}</AppText>
            </Row>
          )}
        </Card>

        <MonthWidget ledger={ledger} />

        <SectionHeader title={t('today.quick')} />
        <View style={styles.quick}>
          <Quick
            icon="water-plus"
            label={t('today.quickMilk')}
            onPress={() => nav.navigate('MilkEntry')}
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

function MilkCard() {
  const { t } = useTranslation();
  const nav = useNav();
  const now = today();
  const entries = useRows('milk_entries').rows.filter(e => e.date === now);
  const session = (s: MilkSession) => {
    const rows = entries.filter(e => e.session === s);
    const done = rows.length > 0;
    return (
      <View
        style={[styles.session, done && styles.sessionDone]}
        accessible
        accessibilityLabel={`${t(`session.${s}`)}: ${
          done ? litres(sumLitres(rows)) : t('milk.notYet')
        }`}
      >
        <Row gap="xs">
          <Icon
            name={done ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={24}
            color={done ? colors.primaryPressed : colors.borderStrong}
          />
          <AppText variant="bold" style={styles.shrink}>
            {t(`session.${s}`)}
          </AppText>
        </Row>
        {done ? (
          <AppText variant="number">{litres(sumLitres(rows))}</AppText>
        ) : (
          <AppText color="textSecondary">{t('milk.notYet')}</AppText>
        )}
      </View>
    );
  };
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
        {session('morning')}
        {session('evening')}
      </Row>
      <AppButton
        testID="add-milk"
        icon="plus"
        label={t('milk.add')}
        onPress={() => nav.navigate('MilkEntry')}
      />
    </Card>
  );
}

/** Shows the feed that will finish first. */
function FeedCard() {
  const { t } = useTranslation();
  const unit = useFeedUnit();
  const nav = useNav();
  const types = useRows('feed_types').rows;
  const txns = useRows('feed_stock_txns').rows;
  const plans = useRows('feed_plans').rows;
  const animals = useRows('animals').rows;
  const feeds = types
    .map(type => ({ type, ...feedStatus(type.id, txns, plans, animals, today()) }))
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

function MonthWidget({ ledger }: { ledger: ReturnType<typeof useLedger>['ledger'] }) {
  const { t } = useTranslation();
  const now = today();
  const { from, to } = monthRange(monthOf(now), now);
  const sum = totals(ledger(from, to));
  return (
    <DarkWidget testID="month-widget">
      <AppText variant="subheading" color="onBrand">
        {t('today.thisMonth', { month: formatMonth(monthOf(now)) })}
      </AppText>
      <MoneySummary {...sum} />
    </DarkWidget>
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
