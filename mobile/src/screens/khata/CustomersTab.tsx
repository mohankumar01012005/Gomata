import { memo, useCallback, useMemo } from 'react';
import { FlatList, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  DarkWidget,
  EmptyState,
  Icon,
  listContent,
  QueryBoundary,
  Row,
  Stack,
  Stat,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useRows } from '@/repositories/hooks';
import type { Customer } from '@/repositories/types';
import { colors, radius, spacing, touch } from '@/theme';
import { callPhone } from '@/utils/contact';
import { today } from '@/utils/date';
import { inr, litres } from '@/utils/format';
import { customerDues } from '@/utils/money';

export function CustomersTab() {
  const { t } = useTranslation();
  const nav = useNav();
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const payments = useRows('customer_payments');
  const queries = [customers.query, deliveries.query, payments.query];

  const { list, totalDue } = useMemo(() => {
    const now = today();
    const rows = customers.rows
      .map(c => ({ customer: c, ...customerDues(c, deliveries.rows, payments.rows, now) }))
      .sort((a, b) => b.overdue - a.overdue || a.customer.sort_order - b.customer.sort_order);
    return { list: rows, totalDue: rows.reduce((n, r) => n + Math.max(0, r.balance), 0) };
  }, [customers.rows, deliveries.rows, payments.rows]);

  const open = useCallback((id: string) => nav.navigate('CustomerDetail', { id }), [nav]);
  const add = () => nav.navigate('CustomerForm');

  return (
    <FlatList
      data={list}
      keyExtractor={r => r.customer.id}
      contentContainerStyle={listContent}
      ListHeaderComponent={
        list.length ? (
          <Stack gap="md">
            <DarkWidget>
              <Row top gap="md">
                <Stat dark icon="cash-clock" label={t('khata.toCollect')} value={inr(totalDue)} />
                <Stat
                  dark
                  icon="account-group"
                  label={t('khata.customers')}
                  value={String(list.length)}
                />
              </Row>
            </DarkWidget>
            <AppButton
              testID="open-deliveries"
              icon="truck-delivery-outline"
              label={t('khata.todayDelivery')}
              onPress={() => nav.navigate('Deliveries')}
            />
            <Row wrap>
              <AppButton
                flex
                compact
                variant="secondary"
                icon="cash-plus"
                label={t('khata.payment')}
                onPress={() => nav.navigate('Payment')}
              />
              <AppButton
                flex
                compact
                variant="secondary"
                icon="account-plus"
                label={t('khata.addCustomerShort')}
                onPress={add}
              />
            </Row>
          </Stack>
        ) : undefined
      }
      ListEmptyComponent={
        <QueryBoundary queries={queries}>
          <EmptyState
            art="khata"
            text={t('khata.noCustomers')}
            action={t('khata.addCustomer')}
            actionIcon="account-plus"
            onAction={add}
          />
        </QueryBoundary>
      }
      renderItem={({ item }) => (
        <CustomerCard
          customer={item.customer}
          balance={item.balance}
          overdue={item.overdue}
          onPress={open}
        />
      )}
    />
  );
}

/** "₹450 due", "Overdue ₹900" or "Advance ₹200": word, icon and colour together. */
export function DuesText({ balance, overdue }: { balance: number; overdue: number }) {
  const { t } = useTranslation();
  const amount = inr(Math.abs(balance));
  const [icon, color, text] =
    Math.round(balance) <= 0
      ? ([
          'check-circle',
          'positive',
          Math.round(balance) < 0 ? t('khata.advance', { amount }) : t('khata.noDues'),
        ] as const)
      : overdue >= 1
      ? (['alert-circle', 'danger', t('khata.overdue', { amount, late: inr(overdue) })] as const)
      : (['clock-outline', 'textPrimary', t('khata.due', { amount })] as const);
  return (
    <Row gap="xs">
      <Icon name={icon} size={20} color={colors[color]} />
      <AppText variant="bold" color={color} style={styles.shrink}>
        {text}
      </AppText>
    </Row>
  );
}

const CustomerCard = memo(function CustomerCardView({
  customer,
  balance,
  overdue,
  onPress,
}: {
  customer: Customer;
  balance: number;
  overdue: number;
  onPress: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { phone } = customer;
  return (
    <Card>
      <Row gap="md">
        <Pressable
          testID={`customer-${customer.id}`}
          accessibilityRole="button"
          onPress={() => onPress(customer.id)}
          style={styles.open}
        >
          <AppText variant="subheading">{customer.name}</AppText>
          <AppText variant="caption">
            {t('khata.usual', {
              litres: litres(customer.default_litres ?? 0),
              when: customer.sessions.map(s => t(`session.${s}`)).join(' + '),
            })}
          </AppText>
          <DuesText balance={balance} overdue={overdue} />
        </Pressable>
        {phone ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('khata.callName', { name: customer.name })}
            onPress={() => callPhone(phone)}
            style={styles.call}
          >
            <Icon name="phone" size={26} color={colors.primaryPressed} />
            <AppText variant="tiny" color="primaryPressed">
              {t('common.call')}
            </AppText>
          </Pressable>
        ) : null}
      </Row>
    </Card>
  );
});

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  open: { flex: 1, gap: spacing.xs },
  call: {
    minWidth: 68,
    minHeight: touch.button + 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.primary,
  },
});
