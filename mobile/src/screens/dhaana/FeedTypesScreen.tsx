import { useState } from 'react';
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
import { insert, remove, update } from '@/repositories/types';
import { inrRate } from '@/utils/format';
import { toNumber, toText } from '@/utils/numberInput';

const COMMON = ['Dhaana', 'Khal', 'Choker', 'Mineral mixture', 'Chuni', 'Silage'];
interface Form {
  id: string | null;
  name: string;
  price: string;
}

export function FeedTypesScreen() {
  const { t } = useTranslation();
  const commit = useCommit();
  const { rows, query } = useRows('feed_types');
  const [form, setForm] = useState<Form | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const add = () => setForm({ id: null, name: '', price: '' });
  const taken = rows.map(r => r.name.toLowerCase());
  const duplicate =
    !!form &&
    rows.some(r => r.id !== form.id && r.name.toLowerCase() === form.name.trim().toLowerCase());

  const save = () => {
    if (!form) return;
    const row = {
      name: form.name.trim(),
      unit: 'kg',
      price_per_unit: toNumber(form.price) || null,
    };
    void commit(
      [form.id ? update('feed_types', form.id, row) : insert('feed_types', row)],
      t('common.saved'),
    );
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
      <QueryBoundary queries={[query]}>
        {rows.length ? (
          rows.map(f => (
            <Card key={f.id}>
              <ListItem
                icon="sack"
                title={f.name}
                subtitle={
                  f.price_per_unit
                    ? t('feed.pricePerKg', { price: inrRate(f.price_per_unit) })
                    : t('feed.noPrice')
                }
                right={
                  <AppButton
                    compact
                    variant="text"
                    icon="pencil"
                    label={t('common.edit')}
                    onPress={() =>
                      setForm({ id: f.id, name: f.name, price: toText(f.price_per_unit) })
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
            options={COMMON.filter(c => !taken.includes(c.toLowerCase())).map(c => ({
              value: c,
              label: c,
            }))}
            selected={[form.name]}
            onPress={name => setForm({ ...form, name })}
          />
        ) : null}
        <FormField
          label={t('feed.typeName')}
          value={form?.name ?? ''}
          error={duplicate ? t('feed.duplicate') : null}
          onChangeText={name => setForm(f => f && { ...f, name })}
        />
        <NumberField
          label={t('feed.pricePerKgLabel')}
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
