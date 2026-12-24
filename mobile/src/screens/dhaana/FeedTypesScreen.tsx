import { useState } from 'react';
import { shownName } from '@/i18n/names';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  BottomSheet,
  Card,
  ChipGroup,
  ConfirmSheet,
  EmptyState,
  FormField,
  ListItem,
  NumberField,
  QueryBoundary,
  Screen,
} from '@/components';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, remove, update, type Change } from '@/repositories/types';
import { today } from '@/utils/date';
import { inrRate } from '@/utils/format';
import { newId } from '@/utils/id';
import { toNumber, toText } from '@/utils/numberInput';
import { FEED_UNITS, useFeedUnit } from './units';

const COMMON = ['Dhaana', 'Khal', 'Choker', 'Mineral mixture', 'Chuni', 'Silage'];
interface Form {
  id: string | null;
  name: string;
  price: string;
  unit: string;
  /** Only for a new feed: what is in the store now. */
  stock: string;
}

export function FeedTypesScreen() {
  const { t } = useTranslation();
  const commit = useCommit();
  const unit = useFeedUnit();
  const { rows, query } = useRows('feed_types');
  const txns = useRows('feed_stock_txns');
  const plans = useRows('feed_plans');
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const add = () => setForm({ id: null, name: '', price: '', unit: 'kg', stock: '' });
  const taken = rows.map(r => r.name.toLowerCase());
  // Changing kg to bundles would turn 100 kg in stock into 100 bundles.
  const unitLocked =
    !!form?.id &&
    (txns.rows.some(x => x.feed_type_id === form.id) ||
      plans.rows.some(p => p.feed_type_id === form.id));
  const duplicate =
    !!form &&
    rows.some(r => r.id !== form.id && r.name.toLowerCase() === form.name.trim().toLowerCase());

  const save = () => {
    if (!form) return;
    const row = {
      name: form.name.trim(),
      unit: form.unit,
      price_per_unit: toNumber(form.price) || null,
    };
    const changes: Change[] = [];
    if (form.id) changes.push(update('feed_types', form.id, row));
    else {
      const id = newId();
      changes.push(insert('feed_types', { id, ...row }));
      // Opening stock was bought before the farmer used the app, so it is not an expense now.
      if (toNumber(form.stock)) {
        changes.push(
          insert('feed_stock_txns', {
            feed_type_id: id,
            type: 'adjust',
            qty: toNumber(form.stock),
            amount: null,
            date: today(),
            shop_name: null,
            paid: true,
          }),
        );
      }
    }
    void commit(changes, t('common.saved'));
    setForm(null);
  };

  return (
    <Screen
      title={t('feed.manage')}
      testID="feed-types-screen"
      footer={
        rows.length ? <AppButton icon="plus" label={t('feed.addType')} onPress={add} /> : null
      }
    >
      <QueryBoundary queries={[query, txns.query, plans.query]}>
        {rows.length ? (
          rows.map(f => (
            <Card key={f.id}>
              <ListItem
                icon="sack"
                title={f.name}
                subtitle={
                  f.price_per_unit
                    ? t('feed.pricePerUnit', {
                        price: inrRate(f.price_per_unit),
                        unit: unit.one(f),
                      })
                    : t('feed.noPrice')
                }
                right={
                  <AppButton
                    compact
                    variant="text"
                    icon="pencil"
                    label={t('common.edit')}
                    onPress={() =>
                      setForm({
                        id: f.id,
                        name: f.name,
                        price: toText(f.price_per_unit),
                        unit: f.unit,
                        stock: '',
                      })
                    }
                  />
                }
              />
            </Card>
          ))
        ) : (
          <EmptyState
            art="feed"
            text={t('feed.empty')}
            action={t('feed.addType')}
            actionIcon="plus"
            onAction={add}
          />
        )}
      </QueryBoundary>

      <BottomSheet
        visible={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? t('feed.editType') : t('feed.addType')}
        footer={
          <>
            <AppButton
              testID="save-feed"
              label={t('common.save')}
              icon="check"
              disabled={!form?.name.trim() || duplicate}
              onPress={save}
            />
            {form?.id ? (
              <AppButton
                variant="text"
                icon="delete-outline"
                label={t('common.delete')}
                onPress={() => {
                  setDeleting({ id: form.id ?? '', name: form.name });
                  setForm(null);
                }}
              />
            ) : null}
          </>
        }
      >
        {form && !form.id ? (
          <ChipGroup
            options={COMMON.map(shownName)
              .filter(c => !taken.includes(c.toLowerCase()))
              .map(c => ({
                value: c,
                label: c,
              }))}
            selected={[form.name]}
            onPress={name => setForm({ ...form, name })}
          />
        ) : null}
        <FormField
          testID="feed-name"
          label={t('feed.typeName')}
          value={form?.name ?? ''}
          error={duplicate ? t('feed.duplicate') : null}
          onChangeText={name => setForm(f => f && { ...f, name })}
        />
        {unitLocked ? null : (
          <ChipGroup
            label={t('feed.unit')}
            options={FEED_UNITS.map(u => ({ value: u as string, label: unit.many({ unit: u }) }))}
            selected={[form?.unit ?? 'kg']}
            onPress={u => setForm(f => f && { ...f, unit: u })}
          />
        )}
        {form && !form.id ? (
          <NumberField
            testID="opening-stock"
            label={t('feed.openingStock')}
            unit={unit.many(form)}
            decimal
            value={form.stock}
            onChange={stock => setForm(f => f && { ...f, stock })}
          />
        ) : null}
        <NumberField
          testID="feed-price"
          label={t('feed.pricePerUnitLabel', { unit: unit.one(form ?? undefined) })}
          prefix="₹"
          decimal
          value={form?.price ?? ''}
          onChange={price => setForm(f => f && { ...f, price })}
        />
      </BottomSheet>
      <ConfirmSheet
        danger
        visible={!!deleting}
        onClose={() => setDeleting(null)}
        title={t('feed.askDelete', { name: deleting?.name ?? '' })}
        message={t('feed.deleteText')}
        confirmLabel={t('common.delete')}
        onConfirm={() =>
          deleting && commit([remove('feed_types', deleting.id)], t('common.deleted'))
        }
      />
    </Screen>
  );
}
