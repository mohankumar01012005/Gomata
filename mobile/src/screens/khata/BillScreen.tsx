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
  Icon,
  Row,
  Screen,
  showToast,
  Stack,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Bill, type Change, type Customer } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { colors, radius, spacing } from '@/theme';
import { addDays, addMonths, formatDate, monthEnd, monthOf, monthStart, today } from '@/utils/date';
import { inr, inrRate, litres } from '@/utils/format';
import { billFor } from '@/utils/money';
import { formatPhone } from '@/utils/phone';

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

  const billChange = (status: Bill['status'], paid: number): Change => {
    const old = bills.find(
      b => b.customer_id === customer.id && b.period_start === from && b.period_end === to,
    );
    const row = { total: bill.amount, paid, status };
    return old
      ? update('bills', old.id, row)
      : insert('bills', { customer_id: customer.id, period_start: from, period_end: to, ...row });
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
        billChange(owes > 0 ? 'sent' : 'paid', bill.paid),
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
    void commit(
      [
        insert('customer_payments', { customer_id: customer.id, amount: owes, method, date: now }),
        billChange('paid', bill.paid + owes),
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
            {t('bill.rate', { rate: inrRate(customer.rate ?? 0) })}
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
        {owes > 0 ? (
          <Row gap="md">
            <View style={styles.qr}>
              <Icon name="qrcode" size={64} color={colors.borderStrong} />
            </View>
            <AppText variant="caption" style={styles.flex}>
              {t('bill.qrSoon')}
            </AppText>
          </Row>
        ) : null}
      </View>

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
  qr: {
    width: 88,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
});
