import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  ChipGroup,
  DatePickerField,
  EmptyState,
  NumberField,
  Screen,
  SegmentedToggle,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Payment } from '@/repositories/types';
import { today } from '@/utils/date';
import { inr } from '@/utils/format';
import { customerDues, outdatedBills } from '@/utils/money';
import { toNumber } from '@/utils/numberInput';
import { DuesText } from './CustomersTab';

type Props = NativeStackScreenProps<AppStackParamList, 'Payment'>;

export function PaymentScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const payments = useRows('customer_payments');
  const bills = useRows('bills');
  const reminders = useRows('reminders');
  const [customerId, setCustomerId] = useState(route.params?.customerId ?? null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi'>('cash');
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const customer = customers.rows.find(c => c.id === customerId);
  const dues = customer ? customerDues(customer, deliveries.rows, payments.rows, today()) : null;
  const full = Math.max(0, Math.round(dues?.balance ?? 0));

  const save = async () => {
    if (!customer) return;
    setSaving(true);
    const paid = toNumber(amount);
    const row = { customer_id: customer.id, amount: paid, method, date };
    const after = [...payments.rows, row as Payment];
    const ok = await commit(
      [
        insert('customer_payments', row),
        ...outdatedBills(customer, bills.rows, deliveries.rows, after).map(b =>
          update('bills', b.id, b.state),
        ),
        // Everything is paid: tick off the payment reminder too.
        ...(paid >= full
          ? reminders.rows
              .filter(r => r.type === 'payment' && r.ref_id === customer.id && !r.done)
              .map(r => update('reminders', r.id, { done: true }))
          : []),
      ],
      t('payment.saved', { name: customer.name, amount: inr(paid) }),
    );
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <WaitFor
      title={t('payment.title')}
      queries={[customers.query, deliveries.query, payments.query, bills.query, reminders.query]}
    >
      <Screen
        title={t('payment.title')}
        testID="payment-screen"
        footer={
          customers.rows.length ? (
            <AppButton
              testID="save-payment"
              icon="check"
              label={t('common.save')}
              loading={saving}
              disabled={!customer || !toNumber(amount)}
              onPress={() => save()}
            />
          ) : null
        }
      >
        {customers.rows.length ? (
          <>
            <ChipGroup
              label={t('payment.who')}
              options={customers.rows.map(c => ({ value: c.id, label: c.name }))}
              selected={[customerId]}
              onPress={id => {
                setCustomerId(id);
                setAmount('');
              }}
            />
            {dues ? (
              <Card>
                <DuesText {...dues} />
              </Card>
            ) : (
              <AppText color="textSecondary">{t('payment.pickFirst')}</AppText>
            )}
            <NumberField
              testID="payment-amount"
              label={t('common.amount')}
              prefix="₹"
              value={amount}
              onChange={setAmount}
            />
            {full ? (
              <AppButton
                compact
                variant="secondary"
                label={t('payment.full', { amount: inr(full) })}
                onPress={() => setAmount(String(full))}
              />
            ) : null}
            {customer && toNumber(amount) > full ? (
              <AppText color="textSecondary">
                {t('payment.asAdvance', { amount: inr(toNumber(amount) - full) })}
              </AppText>
            ) : null}
            <SegmentedToggle
              options={[
                { value: 'cash', label: t('payment.cash'), icon: 'cash' },
                { value: 'upi', label: t('payment.upi'), icon: 'cellphone' },
              ]}
              value={method}
              onChange={setMethod}
            />
            <DatePickerField label={t('common.when')} value={date} onChange={setDate} />
          </>
        ) : (
          <EmptyState
            art="khata"
            text={t('khata.noCustomers')}
            action={t('khata.addCustomer')}
            actionIcon="account-plus"
            onAction={() => navigation.replace('CustomerForm')}
          />
        )}
      </Screen>
    </WaitFor>
  );
}
