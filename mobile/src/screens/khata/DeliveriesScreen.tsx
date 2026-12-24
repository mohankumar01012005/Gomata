import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  DarkWidget,
  DatePickerField,
  EmptyState,
  Icon,
  listContent,
  NumberSheet,
  QueryBoundary,
  Row,
  Screen,
  SegmentedToggle,
  Stack,
  Stat,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useCommit, useRows } from '@/repositories/hooks';
import {
  insert,
  remove,
  update,
  type Customer,
  type Delivery,
  type MilkSession,
} from '@/repositories/types';
import { colors, radius, spacing, touch } from '@/theme';
import { today } from '@/utils/date';
import { litres } from '@/utils/format';
import { deliveryId } from '@/utils/id';
import { toNumber, toText } from '@/utils/numberInput';

type State = 'todo' | 'done' | 'skipped';
interface Line {
  customer: Customer;
  delivery?: Delivery;
  state: State;
  litres: number;
}

export function DeliveriesScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const [session, setSession] = useState<MilkSession>(
    new Date().getHours() < 14 ? 'morning' : 'evening',
  );
  const [editing, setEditing] = useState<{ line: Line; value: string } | null>(null);
  const [date, setDate] = useState(today());

  const lines = useMemo<Line[]>(
    () =>
      customers.rows
        .filter(c => c.sessions.includes(session))
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(customer => {
          const delivery = deliveries.rows.find(
            d => d.customer_id === customer.id && d.date === date && d.session === session,
          );
          return {
            customer,
            delivery,
            state: !delivery ? 'todo' : delivery.skipped ? 'skipped' : 'done',
            litres: delivery && !delivery.skipped ? delivery.litres : customer.default_litres ?? 0,
          };
        }),
    [customers.rows, deliveries.rows, session, date],
  );

  const setLine = useCallback(
    (line: Line, state: State, amount = line.litres) => {
      const { customer, delivery } = line;
      const values = { litres: state === 'skipped' ? 0 : amount, skipped: state === 'skipped' };
      const change =
        state === 'todo'
          ? delivery && remove('milk_deliveries', delivery.id)
          : delivery
          ? update('milk_deliveries', delivery.id, values)
          : insert('milk_deliveries', {
              id: deliveryId(customer.id, date, session),
              customer_id: customer.id,
              date,
              session,
              rate: customer.rate,
              ...values,
            });
      if (!change) return;
      const message =
        state === 'done'
          ? t('delivery.given', { name: customer.name, litres: litres(amount) })
          : state === 'skipped'
          ? t('delivery.skippedFor', { name: customer.name })
          : undefined;
      void commit([change], message);
    },
    [commit, date, session, t],
  );
  const edit = useCallback((line: Line) => setEditing({ line, value: toText(line.litres) }), []);

  const done = lines.filter(l => l.state !== 'todo').length;
  const given = lines.filter(l => l.state === 'done').reduce((n, l) => n + l.litres, 0);
  const rest = lines.filter(l => l.state === 'todo');

  const giveAll = () =>
    commit(
      rest.map(l =>
        insert('milk_deliveries', {
          id: deliveryId(l.customer.id, date, session),
          customer_id: l.customer.id,
          date,
          session,
          rate: l.customer.rate,
          litres: l.litres,
          skipped: false,
        }),
      ),
      t('delivery.allGiven', { n: rest.length }),
    );

  return (
    <Screen
      title={t('khata.todayDelivery')}
      scroll={false}
      testID="deliveries-screen"
      footer={
        rest.length > 1 ? (
          <AppButton
            testID="give-all"
            icon="check-all"
            label={t('delivery.markAll', { n: rest.length })}
            onPress={giveAll}
          />
        ) : null
      }
    >
      <FlatList
        data={lines}
        keyExtractor={l => l.customer.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <Stack gap="md">
            <DatePickerField value={date} onChange={setDate} />
            <SegmentedToggle
              options={[
                { value: 'morning', label: t('session.morning'), icon: 'weather-sunset-up' },
                { value: 'evening', label: t('session.evening'), icon: 'weather-sunset-down' },
              ]}
              value={session}
              onChange={setSession}
            />
            {lines.length ? (
              <DarkWidget>
                <Row top gap="md">
                  <Stat
                    dark
                    icon="check-circle"
                    label={t('delivery.done')}
                    value={`${done} / ${lines.length}`}
                  />
                  <Stat
                    dark
                    icon="cup-water"
                    label={t('delivery.givenTotal')}
                    value={litres(given)}
                  />
                </Row>
              </DarkWidget>
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          <QueryBoundary queries={[customers.query, deliveries.query]}>
            <EmptyState
              art="khata"
              text={t('delivery.empty')}
              action={t('khata.addCustomer')}
              actionIcon="account-plus"
              onAction={() => nav.navigate('CustomerForm')}
            />
          </QueryBoundary>
        }
        renderItem={({ item }) => <DeliveryRow line={item} onSet={setLine} onEdit={edit} />}
      />
      <NumberSheet
        visible={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.line.customer.name ?? ''}
        subtitle={t('delivery.howMuch')}
        unit="L"
        decimal
        maxLength={5}
        value={editing?.value ?? ''}
        onChange={value => setEditing(e => e && { ...e, value })}
        doneLabel={t('delivery.markGiven')}
        onDone={() => {
          if (editing) {
            const amount = toNumber(editing.value);
            setLine(editing.line, amount ? 'done' : 'skipped', amount);
          }
          setEditing(null);
        }}
      />
    </Screen>
  );
}

const DeliveryRow = memo(function DeliveryRowView({
  line,
  onSet,
  onEdit,
}: {
  line: Line;
  onSet: (line: Line, state: State) => void;
  onEdit: (line: Line) => void;
}) {
  const { t } = useTranslation();
  const { customer, state } = line;
  const isDone = state === 'done';
  const skipped = state === 'skipped';
  return (
    <Card tone={isDone ? 'selected' : 'plain'}>
      <Row>
        <Pressable
          testID={`deliver-${customer.id}`}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isDone }}
          accessibilityLabel={`${customer.name}, ${t('delivery.markGiven')}`}
          onPress={() => onSet(line, isDone ? 'todo' : 'done')}
          style={styles.tick}
        >
          <Icon
            name={isDone ? 'checkbox-marked' : 'checkbox-blank-outline'}
            size={36}
            color={isDone ? colors.primaryPressed : colors.borderStrong}
          />
          <AppText variant="tiny" color="textSecondary">
            {t('delivery.givenShort')}
          </AppText>
        </Pressable>
        <AppText variant="subheading" style={styles.flex}>
          {customer.name}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${customer.name}: ${litres(line.litres)}, ${t('common.change')}`}
          onPress={() => onEdit(line)}
          style={styles.litres}
        >
          <AppText variant="heading" color={skipped ? 'textSecondary' : 'textPrimary'}>
            {litres(skipped ? 0 : line.litres)}
          </AppText>
          <AppText variant="tiny" color="primaryPressed">
            {t('common.change')}
          </AppText>
        </Pressable>
      </Row>
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: skipped }}
        accessibilityLabel={`${customer.name}: ${t('delivery.noMilk')}`}
        onPress={() => onSet(line, skipped ? 'todo' : 'skipped')}
        style={[styles.skip, skipped && styles.skipActive]}
      >
        <Icon
          name={skipped ? 'close-circle' : 'close-circle-outline'}
          size={24}
          color={skipped ? colors.danger : colors.textSecondary}
        />
        <AppText variant={skipped ? 'bold' : 'body'} color={skipped ? 'danger' : 'textPrimary'}>
          {t('delivery.noMilk')}
        </AppText>
      </Pressable>
    </Card>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tick: {
    minWidth: touch.button,
    minHeight: touch.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  litres: {
    minWidth: 92,
    minHeight: touch.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  skip: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  skipActive: { borderColor: colors.danger, backgroundColor: colors.dangerTint },
});
