import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  ConfirmSheet,
  DarkWidget,
  Divider,
  EmptyState,
  Icon,
  ListItem,
  MonthGrid,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  Stack,
  Stat,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { remove } from '@/repositories/types';
import { colors } from '@/theme';
import { callPhone } from '@/utils/contact';
import { formatDate, monthEnd, monthOf, monthStart, today } from '@/utils/date';
import { inr, litres, oneDecimal } from '@/utils/format';
import { billFor, customerDues } from '@/utils/money';
import { DuesText } from './CustomersTab';

type Props = NativeStackScreenProps<AppStackParamList, 'CustomerDetail'>;

export function CustomerDetailScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const payments = useRows('customer_payments');
  const [month, setMonth] = useState(monthOf(today()));
  const [deleting, setDeleting] = useState(false);
  const customer = customers.rows.find(c => c.id === route.params.id);

  const data = useMemo(() => {
    if (!customer) return null;
    const from = monthStart(month);
    const to = monthEnd(month);
    const bill = billFor(customer, deliveries.rows, payments.rows, from, to);
    const paidRows = payments.rows
      .filter(p => p.customer_id === customer.id && p.date >= from && p.date <= to)
      .sort((a, b) => b.date.localeCompare(a.date));
    return {
      bill,
      paidRows,
      paid: paidRows.reduce((n, p) => n + p.amount, 0),
      byDay: new Map(bill.days.map(d => [d.date, d])),
      dues: customerDues(customer, deliveries.rows, payments.rows, today()),
    };
  }, [customer, deliveries.rows, payments.rows, month]);

  const phone = customer?.phone;
  return (
    <Screen title={customer?.name ?? t('khata.customers')} testID="customer-detail-screen">
      <QueryBoundary queries={[customers.query, deliveries.query, payments.query]}>
        {customer && data ? (
          <>
            <Card>
              <DuesText {...data.dues} />
              <Row wrap>
                <AppButton
                  flex
                  icon="receipt"
                  label={t('bill.make')}
                  testID="make-bill"
                  onPress={() => navigation.navigate('Bill', { customerId: customer.id })}
                />
                <AppButton
                  flex
                  variant="secondary"
                  icon="cash-plus"
                  label={t('khata.payment')}
                  onPress={() => navigation.navigate('Payment', { customerId: customer.id })}
                />
              </Row>
              {phone ? (
                <AppButton
                  compact
                  variant="text"
                  icon="phone"
                  label={t('khata.callName', { name: customer.name })}
                  onPress={() => callPhone(phone)}
                />
              ) : null}
            </Card>

            <Card>
              <MonthGrid
                month={month}
                onMonth={setMonth}
                renderDay={date => {
                  const day = data.byDay.get(date);
                  if (!day) return null;
                  return day.skipped ? (
                    <Icon name="close" size={16} color={colors.danger} />
                  ) : (
                    <AppText variant="tiny" color="primaryPressed">
                      {oneDecimal(day.litres)}
                    </AppText>
                  );
                }}
              />
              <Row gap="md" wrap>
                <Row gap="xs">
                  <AppText variant="tiny" color="primaryPressed">
                    2
                  </AppText>
                  <AppText variant="caption">{t('khata.litresGiven')}</AppText>
                </Row>
                <Row gap="xs">
                  <Icon name="close" size={16} color={colors.danger} />
                  <AppText variant="caption">{t('khata.noMilkDay')}</AppText>
                </Row>
              </Row>
            </Card>

            <DarkWidget>
              <Row top gap="md">
                <Stat
                  dark
                  icon="cup-water"
                  label={t('khata.totalMilk')}
                  value={litres(data.bill.litres)}
                />
                <Stat
                  dark
                  icon="currency-inr"
                  label={t('khata.amount')}
                  value={inr(data.bill.amount)}
                />
              </Row>
              <Row top gap="md">
                <Stat dark icon="check-circle" label={t('khata.paid')} value={inr(data.paid)} />
                <Stat
                  dark
                  icon="scale-balance"
                  label={data.dues.balance < 0 ? t('khata.advanceLabel') : t('khata.balance')}
                  value={inr(Math.abs(data.dues.balance))}
                />
              </Row>
            </DarkWidget>

            <SectionHeader title={t('khata.payments')} />
            <Card>
              {data.paidRows.length ? (
                data.paidRows.map((p, i) => (
                  <Stack key={p.id}>
                    {i ? <Divider /> : null}
                    <ListItem
                      icon={p.method === 'upi' ? 'cellphone' : 'cash'}
                      title={formatDate(p.date)}
                      subtitle={t(`payment.${p.method}`)}
                      value={inr(p.amount)}
                    />
                  </Stack>
                ))
              ) : (
                <AppText color="textSecondary">{t('khata.noPayments')}</AppText>
              )}
            </Card>
            <AppButton
              variant="secondary"
              icon="pencil"
              label={t('khata.editCustomer')}
              onPress={() => navigation.navigate('CustomerForm', { id: customer.id })}
            />
            <AppButton
              variant="text"
              icon="delete-outline"
              label={t('khata.deleteCustomer')}
              onPress={() => setDeleting(true)}
            />
            <ConfirmSheet
              danger
              visible={deleting}
              onClose={() => setDeleting(false)}
              title={t('khata.askDelete', { name: customer.name })}
              message={t('khata.deleteText')}
              confirmLabel={t('common.delete')}
              onConfirm={() =>
                commit([remove('milk_customers', customer.id)], t('common.deleted')).then(
                  ok => ok && navigation.goBack(),
                )
              }
            />
          </>
        ) : (
          <EmptyState
            art="khata"
            text={t('khata.notFound')}
            action={t('common.back')}
            onAction={navigation.goBack}
          />
        )}
      </QueryBoundary>
    </Screen>
  );
}
