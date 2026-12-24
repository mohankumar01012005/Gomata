import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  ConfirmSheet,
  DarkWidget,
  DatePickerField,
  NumberField,
  Row,
  Screen,
  SectionHeader,
  SegmentedToggle,
  Stack,
  Stat,
  Tag,
  WaitFor,
} from '@/components';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, remove, type MilkBuyer } from '@/repositories/types';
import { addDays, formatDate, monthOf, monthStart, today } from '@/utils/date';
import { inr, litres } from '@/utils/format';
import { DEFAULT_MILK_RATE, milkSoldTo } from '@/utils/money';
import { toNumber } from '@/utils/numberInput';

/** Did the dairy or collector pay for all the milk it took? */
export function DairyCheckScreen() {
  const { t } = useTranslation();
  const commit = useCommit();
  const milk = useRows('milk_entries');
  const checks = useRows('dairy_payments');
  const now = today();
  const [buyer, setBuyer] = useState<MilkBuyer>('dairy');
  const [picked, setPicked] = useState<{ from: string; to: string } | null>(null);
  const [received, setReceived] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const past = checks.rows
    .filter(c => c.buyer === buyer)
    .sort((a, b) => b.period_end.localeCompare(a.period_end));
  // Carry on from the day after the last check, so no day is missed or counted twice.
  const last = past[0]?.period_end;
  const next = last ? addDays(last, 1) : monthStart(monthOf(now));
  const { from, to } = picked ?? { from: next > now ? now : next, to: now };
  const sold = milkSoldTo(buyer, milk.rows, from, to);
  const got = toNumber(received);
  const overlaps = past.some(c => c.period_start <= to && c.period_end >= from);

  const save = async () => {
    setSaving(true);
    const ok = await commit(
      [
        insert('dairy_payments', {
          buyer,
          period_start: from,
          period_end: to,
          expected: Math.round(sold.amount * 100) / 100,
          received: got,
        }),
      ],
      t('dairy.saved'),
    );
    setSaving(false);
    if (ok) {
      setReceived('');
      setPicked(null);
    }
  };

  return (
    <WaitFor title={t('dairy.title')} queries={[milk.query, checks.query]}>
      <Screen
        title={t('dairy.title')}
        testID="dairy-check-screen"
        footer={
          <AppButton
            testID="save-dairy"
            icon="check"
            label={t('common.save')}
            loading={saving}
            disabled={!sold.amount || !got || overlaps}
            onPress={() => save()}
          />
        }
      >
        <SegmentedToggle
          options={[
            { value: 'dairy', label: t('destination.dairy') },
            { value: 'doodhiya', label: t('destination.doodhiya') },
          ]}
          value={buyer}
          onChange={b => {
            setBuyer(b);
            setPicked(null);
            setReceived('');
          }}
        />
        <Row top wrap gap="md">
          <DatePickerField
            noQuick
            label={t('bill.from')}
            value={from}
            onChange={f => setPicked({ from: f, to: f > to ? f : to })}
          />
          <DatePickerField
            noQuick
            label={t('bill.to')}
            value={to}
            onChange={d => setPicked({ from: d < from ? d : from, to: d })}
          />
        </Row>
        <DarkWidget testID="dairy-expected">
          <Row top gap="md">
            <Stat dark icon="cup-water" label={t('dairy.milk')} value={litres(sold.litres)} />
            <Stat dark icon="currency-inr" label={t('dairy.shouldPay')} value={inr(sold.amount)} />
          </Row>
        </DarkWidget>
        {!picked && next > now ? (
          <Tag icon="check-circle" tone="positive" label={t('dairy.upToDate')} />
        ) : overlaps ? (
          <Tag icon="alert" tone="warning" label={t('dairy.overlap')} />
        ) : !sold.litres ? (
          <AppText color="textSecondary">{t('dairy.nothing')}</AppText>
        ) : sold.litresNoRate ? (
          <AppText color="textSecondary">
            {t('dairy.noRate', {
              litres: litres(sold.litresNoRate),
              rate: inr(DEFAULT_MILK_RATE),
            })}
          </AppText>
        ) : null}
        <NumberField
          testID="dairy-received"
          label={t('dairy.received')}
          prefix="₹"
          value={received}
          onChange={setReceived}
        />
        {got && sold.amount ? <Difference expected={sold.amount} received={got} /> : null}

        {past.length ? <SectionHeader title={t('dairy.past')} /> : null}
        {past.map(c => (
          <Card key={c.id}>
            <Row between top>
              <Stack flex gap="xs">
                <AppText variant="bold">
                  {t('bill.period', {
                    from: formatDate(c.period_start),
                    to: formatDate(c.period_end),
                  })}
                </AppText>
                <AppText variant="caption">
                  {t('dairy.gotOf', { received: inr(c.received), expected: inr(c.expected) })}
                </AppText>
              </Stack>
              <AppButton
                compact
                variant="text"
                label={t('common.delete')}
                onPress={() => setDeleting(c.id)}
              />
            </Row>
            <Difference expected={c.expected} received={c.received} />
          </Card>
        ))}
        <ConfirmSheet
          danger
          visible={!!deleting}
          onClose={() => setDeleting(null)}
          title={t('dairy.askDelete')}
          message={t('common.undoLater')}
          confirmLabel={t('common.delete')}
          onConfirm={() =>
            deleting && commit([remove('dairy_payments', deleting)], t('common.deleted'))
          }
        />
      </Screen>
    </WaitFor>
  );
}

function Difference({ expected, received }: { expected: number; received: number }) {
  const { t } = useTranslation();
  const diff = Math.round(received - expected);
  const amount = inr(Math.abs(diff));
  return diff < 0 ? (
    <Tag icon="alert" tone="danger" label={t('dairy.less', { amount })} />
  ) : diff > 0 ? (
    <Tag icon="arrow-up-bold" tone="positive" label={t('dairy.more', { amount })} />
  ) : (
    <Tag icon="check-circle" tone="positive" label={t('dairy.match')} />
  );
}
