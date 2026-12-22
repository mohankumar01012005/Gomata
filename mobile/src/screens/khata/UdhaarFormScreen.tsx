import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  ChipGroup,
  DatePickerField,
  FormField,
  NumberField,
  Screen,
  SegmentedToggle,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert } from '@/repositories/types';
import { today } from '@/utils/date';
import { inr } from '@/utils/format';
import { udhaarByPerson } from '@/utils/money';
import { toNumber } from '@/utils/numberInput';

type Props = NativeStackScreenProps<AppStackParamList, 'UdhaarForm'>;

export function UdhaarFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const people = udhaarByPerson(useRows('udhaar').rows).slice(0, 6);
  const [direction, setDirection] = useState<'given' | 'taken'>('given');
  const [name, setName] = useState(route.params?.name ?? '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const row = {
      person_name: name.trim(),
      phone: null,
      direction,
      amount: toNumber(amount),
      settled: false,
      date,
      note: note.trim() || null,
    };
    const ok = await commit(
      [insert('udhaar', row)],
      t('udhaar.saved', { name: row.person_name, amount: inr(row.amount) }),
    );
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <Screen
      title={t('udhaar.add')}
      testID="udhaar-form-screen"
      footer={
        <AppButton
          testID="save-udhaar"
          icon="check"
          label={t('common.save')}
          loading={saving}
          disabled={!name.trim() || !toNumber(amount)}
          onPress={() => save()}
        />
      }
    >
      <SegmentedToggle
        options={[
          { value: 'given', label: t('udhaar.given'), icon: 'arrow-up-bold' },
          { value: 'taken', label: t('udhaar.taken'), icon: 'arrow-down-bold' },
        ]}
        value={direction}
        onChange={setDirection}
      />
      {people.length ? (
        <ChipGroup
          label={t('udhaar.who')}
          options={people.map(p => ({ value: p.name, label: p.name }))}
          selected={[name]}
          onPress={setName}
        />
      ) : null}
      <FormField
        testID="udhaar-name"
        label={t('udhaar.person')}
        value={name}
        onChangeText={setName}
        voice
      />
      <NumberField
        testID="amount"
        label={t('common.amount')}
        prefix="₹"
        value={amount}
        onChange={setAmount}
      />
      <DatePickerField label={t('common.when')} value={date} onChange={setDate} />
      <FormField label={t('common.noteOptional')} value={note} onChangeText={setNote} voice />
    </Screen>
  );
}
