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
  FormField,
  NumberField,
  Row,
  Screen,
  SegmentedToggle,
  Stack,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Change } from '@/repositories/types';
import { formatDate, today } from '@/utils/date';
import { dailyNeed, feedForecast, stockOf } from '@/utils/feed';
import { toNumber } from '@/utils/numberInput';
import { useFeedUnit } from './units';

type Props = NativeStackScreenProps<AppStackParamList, 'FeedPurchase'>;
const BAG_SIZES = ['25', '40', '50'];

export function FeedPurchaseScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const unit = useFeedUnit();
  const types = useRows('feed_types');
  const txns = useRows('feed_stock_txns');
  const plans = useRows('feed_plans');
  const animals = useRows('animals');
  const [picked, setPicked] = useState(route.params?.feedId);
  const [mode, setMode] = useState<'bags' | 'kg'>('bags');
  const [bags, setBags] = useState('');
  const [bagKg, setBagKg] = useState('50');
  const [total, setTotal] = useState('');
  const [price, setPrice] = useState('');
  const [shop, setShop] = useState('');
  const [paid, setPaid] = useState<'paid' | 'owed'>('paid');
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);

  const feed = types.rows.find(f => f.id === picked) ?? types.rows[0];
  // Bags are weighed in kg. Litres and bundles are typed as one total.
  const byBag = mode === 'bags' && feed?.unit === 'kg';
  const qty = byBag ? toNumber(bags) * toNumber(bagKg) : toNumber(total);
  const shops = [...new Set(txns.rows.map(x => x.shop_name).filter((s): s is string => !!s))].slice(
    0,
    5,
  );
  const status = feed
    ? feedForecast(
        stockOf(feed.id, txns.rows) + qty,
        dailyNeed(feed.id, plans.rows, animals.rows),
        today(),
      )
    : null;

  const save = async () => {
    if (!feed) return;
    setSaving(true);
    const amount = toNumber(price) || null;
    const shop_name = shop.trim() || null;
    const changes: Change[] = [
      insert('feed_stock_txns', {
        feed_type_id: feed.id,
        type: 'purchase',
        qty,
        amount,
        date,
        shop_name,
        paid: paid === 'paid',
      }),
    ];
    if (amount)
      changes.push(
        update('feed_types', feed.id, { price_per_unit: Math.round((amount / qty) * 100) / 100 }),
      );
    // Bought on credit: it also shows under Udhaar as money we owe.
    if (paid === 'owed' && amount) {
      changes.push(
        insert('udhaar', {
          person_name: shop_name ?? t('feed.shop'),
          phone: null,
          direction: 'taken',
          amount,
          settled: false,
          date,
          note: `${feed.name}, ${unit.qty(qty, feed)}`,
        }),
      );
    }
    const ok = await commit(
      changes,
      t('feed.added', { name: feed.name, qty: unit.qty(qty, feed) }),
    );
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <WaitFor
      title={t('feed.addStock')}
      queries={[types.query, txns.query, plans.query, animals.query]}
    >
      <Screen
        title={t('feed.addStock')}
        testID="feed-purchase-screen"
        footer={
          feed ? (
            <AppButton
              testID="save-purchase"
              icon="check"
              label={t('common.save')}
              loading={saving}
              // Without a price there is nothing to write under Udhaar.
              disabled={!qty || (paid === 'owed' && !toNumber(price))}
              onPress={() => save()}
            />
          ) : null
        }
      >
        {feed ? (
          <>
            <ChipGroup
              label={t('feed.which')}
              options={types.rows.map(f => ({ value: f.id, label: f.name }))}
              selected={[feed.id]}
              onPress={setPicked}
            />
            {feed.unit === 'kg' ? (
              <SegmentedToggle
                options={[
                  { value: 'bags', label: t('feed.bags'), icon: 'sack' },
                  { value: 'kg', label: t('feed.totalKg'), icon: 'scale' },
                ]}
                value={mode}
                onChange={setMode}
              />
            ) : null}
            {byBag ? (
              <>
                <NumberField
                  testID="bags"
                  label={t('feed.howManyBags')}
                  value={bags}
                  onChange={setBags}
                  maxLength={4}
                />
                <ChipGroup
                  label={t('feed.kgPerBag')}
                  options={BAG_SIZES.map(v => ({ value: v, label: `${v} kg` }))}
                  selected={[bagKg]}
                  onPress={setBagKg}
                />
                <NumberField
                  label={t('feed.otherBag')}
                  unit="kg"
                  value={bagKg}
                  onChange={setBagKg}
                  maxLength={4}
                />
              </>
            ) : (
              <NumberField
                testID="total-qty"
                label={t('feed.totalQty')}
                unit={unit.many(feed)}
                decimal
                value={total}
                onChange={setTotal}
              />
            )}
            {qty && status ? (
              <Card tone="selected" testID="new-stock">
                <AppText variant="subheading">{t('feed.afterSaving')}</AppText>
                <Row top gap="md">
                  <Stack flex gap="xs">
                    <AppText variant="number">{unit.qty(status.stock, feed)}</AppText>
                    <AppText variant="caption">{t('feed.left')}</AppText>
                  </Stack>
                  <Stack flex gap="xs">
                    <AppText variant="number">{status.daysLeft ?? '–'}</AppText>
                    <AppText variant="caption">
                      {status.runsOut
                        ? t('feed.daysUntil', { date: formatDate(status.runsOut) })
                        : t('feed.daysLeft')}
                    </AppText>
                  </Stack>
                </Row>
              </Card>
            ) : null}
            <NumberField
              testID="total-price"
              label={t('feed.totalPrice')}
              prefix="₹"
              value={price}
              onChange={setPrice}
            />
            <SegmentedToggle
              options={[
                { value: 'paid', label: t('feed.paidNow'), icon: 'check-circle' },
                { value: 'owed', label: t('feed.payLater'), icon: 'clock-outline' },
              ]}
              value={paid}
              onChange={setPaid}
            />
            {shops.length ? (
              <ChipGroup
                label={t('feed.shop')}
                options={shops.map(s => ({ value: s, label: s }))}
                selected={[shop]}
                onPress={setShop}
              />
            ) : null}
            <FormField label={t('feed.shopName')} value={shop} onChangeText={setShop} />
            <DatePickerField label={t('common.when')} value={date} onChange={setDate} />
          </>
        ) : (
          <EmptyState
            art="feed"
            text={t('feed.empty')}
            action={t('feed.addType')}
            onAction={() => navigation.replace('FeedTypes')}
          />
        )}
      </Screen>
    </WaitFor>
  );
}
