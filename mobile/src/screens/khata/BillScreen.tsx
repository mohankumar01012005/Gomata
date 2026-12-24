import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Share, { Social } from 'react-native-share';
import { captureRef } from 'react-native-view-shot';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BottomSheet,
  ChipGroup,
  DatePickerField,
  Divider,
  EmptyState,
  Row,
  Screen,
  showToast,
  Stack,
  UpiQr,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useNav } from '@/navigation/useNav';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Change, type Customer, type Payment } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { colors, radius, spacing } from '@/theme';
import { addDays, addMonths, formatDate, monthEnd, monthOf, monthStart, today } from '@/utils/date';
import { inr, inrRate, litres } from '@/utils/format';
import { billFor, billState, outdatedBills } from '@/utils/money';
import { formatPhone } from '@/utils/phone';
import { upiLink } from '@/utils/upi';

type Props = NativeStackScreenProps<AppStackParamList, 'Bill'>;
type Period = 'this' | 'last' | 'custom';
/** Also listed under <queries> in AndroidManifest.xml, or Android hides it from us. */
const WHATSAPP = 'com.whatsapp';
const PAY_WITHIN_DAYS = 5;

export function BillScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const payments = useRows('customer_payments');
  const bills = useRows('bills');
  const reminders = useRows('reminders');
  const customer = customers.rows.find(c => c.id === route.params.customerId);
  return (
    <WaitFor
      title={t('bill.title')}
      queries={[customers.query, deliveries.query, payments.query, bills.query, reminders.query]}
    >
      {customer ? (
        <BillPage customer={customer} />
      ) : (
        <Screen title={t('bill.title')}>
          <EmptyState
            art="khata"
            text={t('khata.notFound')}
            action={t('common.back')}
            onAction={navigation.goBack}
          />
        </Screen>
      )}
    </WaitFor>
  );
}

function BillPage({ customer }: { customer: Customer }) {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const profile = useAppStore(s => s.profile);
  const deliveries = useRows('milk_deliveries').rows;
  const payments = useRows('customer_payments').rows;
  const bills = useRows('bills').rows;
  const reminders = useRows('reminders').rows;
  const now = today();
  const month = monthOf(now);
  const [period, setPeriod] = useState<Period>('this');
  const [custom, setCustom] = useState({ from: monthStart(month), to: now });
  const [paying, setPaying] = useState(false);
  const [sharing, setSharing] = useState(false);
  const paper = useRef<ComponentRef<typeof View>>(null);

  const lastMonth = addMonths(month, -1);
  const { from, to } =
    period === 'this'
      ? { from: monthStart(month), to: now }
      : period === 'last'
      ? { from: monthStart(lastMonth), to: monthEnd(lastMonth) }
      : custom;
  const bill = useMemo(
    () => billFor(customer, deliveries, payments, from, to),
    [customer, deliveries, payments, from, to],
  );
  const owes = Math.round(bill.balance);

  // This month is still running: keep one bill for the whole month, not a new one each day.
  const periodEnd = period === 'this' ? monthEnd(month) : to;
  const old = bills.find(
    b => b.customer_id === customer.id && b.period_start === from && b.period_end === periodEnd,
  );
  const saveBill = (paidRows: Payment[]): Change => {
    const row = billState(billFor(customer, deliveries, paidRows, from, periodEnd));
    return old
      ? update('bills', old.id, row)
      : insert('bills', {
          customer_id: customer.id,
          period_start: from,
          period_end: periodEnd,
          ...row,
        });
  };
  const paymentReminders = reminders.filter(
    r => r.type === 'payment' && r.ref_id === customer.id && !r.done,
  );

  const share = async () => {
    setSharing(true);
    try {
      const url = await captureRef(paper, { format: 'png', quality: 1 });
      // Opens this customer's own chat (react-native-share supports it, its types do not list it).
      const toNumber = customer.phone ? { whatsAppNumber: customer.phone.replace('+', '') } : {};
      const file = { url, type: 'image/png', failOnCancel: false };
      const { isInstalled } = await Share.isPackageInstalled(WHATSAPP);
      if (isInstalled) await Share.shareSingle({ ...file, ...toNumber, social: Social.Whatsapp });
      else await Share.open(file); // no WhatsApp: show every other way to share
      await commit([
        saveBill(payments),
        ...(owes > 0 && !paymentReminders.length
          ? [
              insert('reminders', {
                type: 'payment',
                ref_id: customer.id,
                due_date: addDays(now, PAY_WITHIN_DAYS),
                done: false,
                label: null,
              }),
            ]
          : []),
      ]);
    } catch (err) {
      console.warn('Bill sharing failed', err);
      showToast({ message: t('bill.shareFailed'), tone: 'danger' });
    } finally {
      setSharing(false);
    }
  };

  const markPaid = (method: 'cash' | 'upi') => {
    setPaying(false);
    const row = { customer_id: customer.id, amount: owes, method, date: now };
    const after = [...payments, row as Payment];
    const others = bills.filter(b => b.id !== old?.id);
    void commit(
      [
        insert('customer_payments', row),
        saveBill(after),
        ...outdatedBills(customer, others, deliveries, after).map(b =>
          update('bills', b.id, b.state),
        ),
        ...paymentReminders.map(r => update('reminders', r.id, { done: true })),
      ],
      t('payment.saved', { name: customer.name, amount: inr(owes) }),
    );
  };

  return (
    <Screen
      title={t('bill.title')}
      testID="bill-screen"
      footer={
        <Row wrap>
          <AppButton
            flex
            testID="share-bill"
            icon="whatsapp"
            label={t('bill.share')}
            loading={sharing}
            disabled={!bill.days.length}
            onPress={() => share()}
          />
          <AppButton
            flex
            testID="mark-paid"
            variant="secondary"
            icon="check-circle"
            label={owes > 0 ? t('bill.markPaid') : t('bill.isPaid')}
            disabled={owes <= 0}
            onPress={() => setPaying(true)}
          />
        </Row>
      }
    >
      <ChipGroup
        options={[
          { value: 'this', label: t('common.thisMonth') },
          { value: 'last', label: t('common.lastMonth') },
          { value: 'custom', label: t('bill.custom') },
        ]}
        selected={[period]}
        onPress={setPeriod}
      />
      {period === 'custom' ? (
        <Row top wrap gap="md">
          <DatePickerField
            noQuick
            label={t('bill.from')}
            value={custom.from}
            onChange={f => setCustom(c => ({ from: f, to: f > c.to ? f : c.to }))}
          />
          <DatePickerField
            noQuick
            label={t('bill.to')}
            value={custom.to}
            onChange={d => setCustom(c => ({ from: d < c.from ? d : c.from, to: d }))}
          />
        </Row>
      ) : null}

      {/* Everything inside this View becomes the picture sent on WhatsApp. */}
      <View ref={paper} collapsable={false} style={styles.paper} testID="bill-paper">
        <Row between top>
          <Stack flex gap="xs">
            <AppText variant="heading">
              {profile.farmName || profile.name || t('common.appName')}
            </AppText>
            <AppText variant="caption">
              {[profile.village, profile.phone && formatPhone(profile.phone)]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </Stack>
          <AppText variant="subheading">{t('bill.heading')}</AppText>
        </Row>
        <Divider />
        <Stack gap="xs">
          <AppText variant="subheading">{customer.name}</AppText>
          <AppText variant="caption">
            {t('bill.period', { from: formatDate(from), to: formatDate(to) })} ·{' '}
            {t('bill.rate', {
              rate: (bill.rates.length ? bill.rates : [customer.rate ?? 0])
                .map(inrRate)
                .join(' / '),
            })}
          </AppText>
        </Stack>
        <Row style={styles.tableHead}>
          <AppText variant="bold" style={styles.flex}>
            {t('bill.day')}
          </AppText>
          <AppText variant="bold" style={styles.cell}>
            {t('bill.litres')}
          </AppText>
          <AppText variant="bold" style={styles.cell}>
            {t('common.amount')}
          </AppText>
        </Row>
        {bill.days.length ? (
          bill.days.map(d => (
            <Row key={d.date} style={styles.line}>
              <AppText variant="caption" color="textPrimary" style={styles.flex}>
                {formatDate(d.date)}
              </AppText>
              <AppText
                variant="caption"
                color={d.skipped ? 'danger' : 'textPrimary'}
                style={styles.cell}
              >
                {d.skipped ? t('bill.noMilk') : litres(d.litres)}
              </AppText>
              <AppText variant="caption" color="textPrimary" style={styles.cell}>
                {d.skipped ? '–' : inr(d.amount)}
              </AppText>
            </Row>
          ))
        ) : (
          <AppText color="textSecondary">{t('bill.nothing')}</AppText>
        )}
        <Divider />
        <Total
          label={t('bill.totalFor', { litres: litres(bill.litres) })}
          value={inr(bill.amount)}
        />
        {Math.round(bill.previous) ? (
          <Total
            label={bill.previous > 0 ? t('bill.oldDues') : t('khata.advanceLabel')}
            value={`${bill.previous < 0 ? '- ' : ''}${inr(Math.abs(bill.previous))}`}
          />
        ) : null}
        {bill.paid ? <Total label={t('khata.paid')} value={`- ${inr(bill.paid)}`} /> : null}
        <Row between style={styles.balance}>
          <AppText variant="subheading" color="onDark" style={styles.flex}>
            {owes < 0 ? t('khata.advanceLabel') : t('bill.toPay')}
          </AppText>
          <AppText variant="number" color="onDark">
            {inr(Math.abs(owes))}
          </AppText>
        </Row>
        {owes > 0 && profile.upiId ? (
          <Row gap="md">
            <UpiQr
              size={150}
              label={t('bill.scan', { amount: inr(owes) })}
              link={upiLink({
                upiId: profile.upiId,
                name: profile.name || profile.farmName,
                amount: owes,
                note: t('bill.heading'),
              })}
            />
            <Stack flex gap="xs">
              <AppText variant="bold">{t('bill.scan', { amount: inr(owes) })}</AppText>
              <AppText variant="caption">{profile.upiId}</AppText>
            </Stack>
          </Row>
        ) : null}
      </View>
      {owes > 0 && !profile.upiId ? (
        <AppButton
          testID="add-upi"
          variant="text"
          icon="qrcode"
          label={t('bill.addUpi')}
          onPress={() => nav.navigate('Profile')}
        />
      ) : null}

      <BottomSheet
        visible={paying}
        onClose={() => setPaying(false)}
        title={t('bill.howPaid', { amount: inr(owes) })}
      >
        <AppButton
          testID="paid-cash"
          icon="cash"
          label={t('payment.cash')}
          onPress={() => markPaid('cash')}
        />
        <AppButton
          variant="secondary"
          icon="cellphone"
          label={t('payment.upi')}
          onPress={() => markPaid('upi')}
        />
      </BottomSheet>
    </Screen>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <Row between top>
      <AppText style={styles.flex}>{label}</AppText>
      <AppText variant="bold">{value}</AppText>
    </Row>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  paper: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tableHead: { borderBottomWidth: 2, borderBottomColor: colors.dark, paddingBottom: spacing.xs },
  line: { marginVertical: -spacing.xs },
  cell: { width: 92, textAlign: 'right' },
  balance: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dark },
});
