import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  ChipGroup,
  DatePickerField,
  FormField,
  NumberField,
  Screen,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, remove, type Change, type HealthType } from '@/repositories/types';
import { addDays, today } from '@/utils/date';
import { toNumber } from '@/utils/numberInput';
import { HEALTH_ICONS, HEALTH_NAMES } from './options';

type Props = NativeStackScreenProps<AppStackParamList, 'HealthForm'>;
const TYPES: HealthType[] = ['vaccination', 'deworming', 'treatment'];
const NEXT = { m3: 91, m6: 182, y1: 365 } as const;
type NextChoice = keyof typeof NEXT;

export function HealthFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { rows, query } = useRows('animals');
  const reminders = useRows('reminders');
  const commit = useCommit();
  const animalName = useAnimalName();
  const [type, setType] = useState<HealthType>(route.params.type ?? 'vaccination');
  const [name, setName] = useState('');
  const [other, setOther] = useState(false);
  const [date, setDate] = useState(today());
  const [due, setDue] = useState<string | null>(null);
  const [cost, setCost] = useState('');
  const [vet, setVet] = useState('');
  const [saving, setSaving] = useState(false);
  const animal = rows.find(a => a.id === route.params.animalId);

  const save = async () => {
    if (!animal) return;
    setSaving(true);
    const label = name.trim();
    const changes: Change[] = [
      insert('health_events', {
        animal_id: animal.id,
        type,
        name: label,
        date,
        next_due_date: due,
        cost: toNumber(cost) || null,
        vet_name: vet.trim() || null,
        withdrawal_until: null,
      }),
    ];
    if (type !== 'treatment') {
      // This dose is given, so its old reminder is finished.
      changes.push(
        ...reminders.rows
          .filter(r => r.ref_id === animal.id && r.type === type && !r.done && r.label === label)
          .map(r => remove('reminders', r.id)),
      );
      if (due)
        changes.push(
          insert('reminders', { type, ref_id: animal.id, due_date: due, done: false, label }),
        );
    }
    const ok = await commit(changes, t('health.saved'));
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <WaitFor title={t('health.add')} queries={[query, reminders.query]}>
      <Screen
        title={t('health.add')}
        testID="health-form-screen"
        footer={
          <AppButton
            testID="save-health"
            icon="check"
            label={t('common.save')}
            loading={saving}
            disabled={!name.trim() || !animal}
            onPress={() => save()}
          />
        }
      >
        <AppText variant="heading">{animalName(animal)}</AppText>
        <ChipGroup
          label={t('health.what')}
          options={TYPES.map(v => ({ value: v, label: t(`health.${v}`), icon: HEALTH_ICONS[v] }))}
          selected={[type]}
          onPress={v => {
            setType(v);
            setName('');
            setOther(false);
            setDue(null);
          }}
        />
        <ChipGroup
          label={t('health.name')}
          options={[
            ...HEALTH_NAMES[type].map(n => ({ value: n, label: n })),
            { value: 'other', label: t('common.other') },
          ]}
          selected={[other ? 'other' : name]}
          onPress={v => {
            setOther(v === 'other');
            setName(v === 'other' ? '' : v);
          }}
        />
        {other ? (
          <FormField label={t('health.typeName')} value={name} onChangeText={setName} voice />
        ) : null}
        <DatePickerField label={t('health.givenOn')} value={date} onChange={setDate} />
        {type === 'treatment' ? null : (
          <>
            <ChipGroup
              label={t('health.nextDue')}
              options={(Object.keys(NEXT) as NextChoice[]).map(k => ({
                value: k,
                label: t(`health.${k}`),
              }))}
              selected={(Object.keys(NEXT) as NextChoice[]).filter(
                k => due === addDays(date, NEXT[k]),
              )}
              onPress={k => setDue(addDays(date, NEXT[k]))}
            />
            <DatePickerField noQuick future value={due} onChange={setDue} />
          </>
        )}
        <NumberField label={t('health.cost')} prefix="₹" value={cost} onChange={setCost} />
        <FormField label={t('health.vet')} value={vet} onChangeText={setVet} />
      </Screen>
    </WaitFor>
  );
}
