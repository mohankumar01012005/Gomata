import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  ChipGroup,
  ConfirmSheet,
  DatePickerField,
  FormField,
  NumberField,
  Screen,
  SegmentedToggle,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, remove, update, type Animal, type Transaction } from '@/repositories/types';
import { today } from '@/utils/date';
import { inr } from '@/utils/format';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type Category } from '@/utils/money';
import { toNumber, toText } from '@/utils/numberInput';
import { CATEGORY_ICONS } from './categories';

type Props = NativeStackScreenProps<AppStackParamList, 'TransactionForm'>;

export function TransactionFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const tx = useRows('transactions');
  const animals = useRows('animals');
  const id = route.params?.id;
  const title = id ? t('money.edit') : t('money.add');
  return (
    <WaitFor title={title} queries={[tx.query, animals.query]}>
      <TransactionForm
        title={title}
        initial={tx.rows.find(x => x.id === id)}
        firstType={route.params?.type ?? 'expense'}
        animals={animals.rows}
        onDone={navigation.goBack}
      />
    </WaitFor>
  );
}

function TransactionForm({
  title,
  initial,
  firstType,
  animals,
  onDone,
}: {
  title: string;
  initial?: Transaction;
  firstType: 'income' | 'expense';
  animals: Animal[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const commit = useCommit();
  const animalName = useAnimalName();
  const [type, setType] = useState(initial?.type ?? firstType);
  const [category, setCategory] = useState<Category | null>(
    (initial?.category as Category | undefined) ?? null,
  );
  const [amount, setAmount] = useState(toText(initial?.amount));
  const [date, setDate] = useState(initial?.date ?? today());
  const [animalId, setAnimalId] = useState(initial?.animal_id ?? null);
  const [note, setNote] = useState(initial?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const categories: readonly Category[] =
    type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const save = async () => {
    if (!category) return;
    setSaving(true);
    const row = {
      type,
      category,
      amount: toNumber(amount),
      date,
      animal_id: animalId,
      note: note.trim() || null,
    };
    const ok = await commit(
      [initial ? update('transactions', initial.id, row) : insert('transactions', row)],
      t('money.saved', { name: t(`category.${category}`), amount: inr(row.amount) }),
    );
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <Screen
      title={title}
      testID="transaction-form-screen"
      footer={
        <AppButton
          testID="save-transaction"
          icon="check"
          label={t('common.save')}
          loading={saving}
          disabled={!category || !toNumber(amount)}
          onPress={() => save()}
        />
      }
    >
      <SegmentedToggle
        options={[
          { value: 'income', label: t('money.income'), icon: 'cash-plus' },
          { value: 'expense', label: t('money.expense'), icon: 'cash-minus' },
        ]}
        value={type}
        onChange={v => {
          setType(v);
          setCategory(null);
        }}
      />
      <ChipGroup
        label={t('money.forWhat')}
        options={categories.map(c => ({
          value: c,
          label: t(`category.${c}`),
          icon: CATEGORY_ICONS[c],
        }))}
        selected={[category]}
        onPress={setCategory}
      />
      <NumberField
        testID="amount"
        label={t('common.amount')}
        prefix="₹"
        value={amount}
        onChange={setAmount}
      />
      <DatePickerField label={t('common.when')} value={date} onChange={setDate} />
      {animals.length ? (
        <ChipGroup
          scroll
          label={t('money.forAnimal')}
          options={[
            { value: 'none', label: t('money.wholeFarm') },
            ...animals.map(a => ({ value: a.id, label: animalName(a) })),
          ]}
          selected={[animalId ?? 'none']}
          onPress={v => setAnimalId(v === 'none' ? null : v)}
        />
      ) : null}
      <FormField label={t('common.noteOptional')} value={note} onChangeText={setNote} voice />
      {initial ? (
        <>
          <AppButton
            variant="text"
            icon="delete-outline"
            label={t('common.delete')}
            onPress={() => setDeleting(true)}
          />
          <ConfirmSheet
            danger
            visible={deleting}
            onClose={() => setDeleting(false)}
            title={t('money.askDelete')}
            message={t('common.undoLater')}
            confirmLabel={t('common.delete')}
            onConfirm={() =>
              commit([remove('transactions', initial.id)], t('common.deleted')).then(
                ok => ok && onDone(),
              )
            }
          />
        </>
      ) : null}
    </Screen>
  );
}
