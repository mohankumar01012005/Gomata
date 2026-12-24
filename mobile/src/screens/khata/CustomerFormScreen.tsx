import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppButton, ChipGroup, FormField, NumberField, Screen, WaitFor } from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Customer, type MilkSession } from '@/repositories/types';
import { toNumber, toText } from '@/utils/numberInput';
import { normalizeIndianPhone } from '@/utils/phone';

type Props = NativeStackScreenProps<AppStackParamList, 'CustomerForm'>;
const SESSIONS: MilkSession[] = ['morning', 'evening'];

export function CustomerFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { rows, query } = useRows('milk_customers');
  const id = route.params?.id;
  const title = id ? t('khata.editCustomer') : t('khata.addCustomer');
  return (
    <WaitFor title={title} queries={[query]}>
      <CustomerForm
        title={title}
        customers={rows}
        initial={rows.find(c => c.id === id)}
        onDone={navigation.goBack}
      />
    </WaitFor>
  );
}

function CustomerForm({
  title,
  customers,
  initial,
  onDone,
}: {
  title: string;
  customers: Customer[];
  initial?: Customer;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const commit = useCommit();
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone?.replace('+91', '') ?? '');
  const [litres, setLitres] = useState(toText(initial?.default_litres ?? 1));
  const [rate, setRate] = useState(toText(initial?.rate ?? customers.at(-1)?.rate ?? 60));
  const [sessions, setSessions] = useState<MilkSession[]>(initial?.sessions ?? ['morning']);
  const [saving, setSaving] = useState(false);
  const badPhone = !!phone && !normalizeIndianPhone(phone);

  const save = async () => {
    setSaving(true);
    const row = {
      name: name.trim(),
      phone: normalizeIndianPhone(phone),
      default_litres: toNumber(litres),
      rate: toNumber(rate),
      sessions: SESSIONS.filter(s => sessions.includes(s)),
    };
    const order = Math.max(-1, ...customers.map(c => c.sort_order)) + 1;
    const ok = await commit(
      [
        initial
          ? update('milk_customers', initial.id, row)
          : insert('milk_customers', { ...row, advance_balance: 0, sort_order: order }),
      ],
      t('common.saved'),
    );
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <Screen
      title={title}
      testID="customer-form-screen"
      footer={
        <AppButton
          testID="save-customer"
          icon="check"
          label={t('common.save')}
          loading={saving}
          disabled={
            !name.trim() || badPhone || !sessions.length || !toNumber(litres) || !toNumber(rate)
          }
          onPress={() => save()}
        />
      }
    >
      <FormField
        testID="customer-name"
        label={t('khata.name')}
        value={name}
        onChangeText={setName}
        voice
      />
      <NumberField
        testID="customer-phone"
        label={t('khata.phoneOptional')}
        prefix="+91 "
        placeholder="–"
        maxLength={10}
        value={phone}
        onChange={setPhone}
        error={badPhone ? t('onboarding.phoneInvalid') : null}
      />
      <ChipGroup
        label={t('khata.whenMilk')}
        options={[
          { value: 'morning', label: t('session.morning'), icon: 'weather-sunset-up' },
          { value: 'evening', label: t('session.evening'), icon: 'weather-sunset-down' },
        ]}
        selected={sessions}
        onPress={s =>
          setSessions(old => (old.includes(s) ? old.filter(x => x !== s) : [...old, s]))
        }
      />
      <NumberField
        testID="customer-litres"
        label={t('khata.eachTime')}
        unit="L"
        decimal
        maxLength={5}
        value={litres}
        onChange={setLitres}
      />
      <NumberField
        label={t('khata.ratePerLitre')}
        prefix="₹"
        decimal
        maxLength={6}
        value={rate}
        onChange={setRate}
      />
    </Screen>
  );
}
