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
import type { HealthType } from '@/repositories/types';
import { addDays, today } from '@/utils/date';
import { shownHealth } from '@/i18n/names';
import { addHealth, nextDose, VACCINES, vaccinesFor } from '@/utils/health';
import { toNumber } from '@/utils/numberInput';
import { HEALTH_ICONS, HEALTH_NAMES } from './options';

type Props = NativeStackScreenProps<AppStackParamList, 'HealthForm'>;
const TYPES: HealthType[] = ['vaccination', 'deworming', 'treatment'];
const NEXT = { m3: 91, m6: 182, y1: 365 } as const;
type NextChoice = keyof typeof NEXT;
const knownName = (type: HealthType, name: string) =>
  type === 'vaccination' ? VACCINES.some(v => v.name === name) : HEALTH_NAMES[type].includes(name);

export function HealthFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { rows, query } = useRows('animals');
  const health = useRows('health_events');
  const reminders = useRows('reminders');
  const commit = useCommit();
  const animalName = useAnimalName();
  const [type, setType] = useState<HealthType>(route.params.type ?? 'vaccination');
  const [name, setName] = useState(route.params.name ?? '');
  const [other, setOther] = useState(() => {
    const { name: given, type: kind } = route.params;
    // A name the farmer typed last time has no chip of its own.
    return !!given && !!kind && !knownName(kind, given);
  });
  const [date, setDate] = useState(today());
  /** undefined: not chosen by the farmer, so the usual date for this vaccine is used. */
  const [chosenDue, setDue] = useState<string | null | undefined>(undefined);
  const [cost, setCost] = useState('');
  const [vet, setVet] = useState('');
  const [saving, setSaving] = useState(false);
  const animal = rows.find(a => a.id === route.params.animalId);
  const vaccines = animal && type === 'vaccination' ? vaccinesFor(animal.species) : [];
  const vaccine = vaccines.find(v => v.name === name);
  const usual = vaccine && animal ? nextDose(vaccine, animal, date, health.rows) : null;
  const due = chosenDue === undefined ? usual : chosenDue;
  const names =
    type === 'vaccination'
      ? vaccines.map(v => ({ value: v.name as string, label: t(`vaccine.${v.name}`) }))
      : HEALTH_NAMES[type].map(n => ({ value: n, label: shownHealth(n) }));

  const save = async () => {
    if (!animal) return;
    setSaving(true);
    const ok = await commit(
      addHealth(
        animal,
        {
          type,
          name: name.trim(),
          date,
          next_due_date: due,
          cost: toNumber(cost) || null,
          vet_name: vet.trim() || null,
        },
        health.rows,
        reminders.rows,
      ),
      t('health.saved'),
    );
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <WaitFor title={t('health.add')} queries={[query, health.query, reminders.query]}>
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
            setDue(undefined);
          }}
        />
        <ChipGroup
          label={t('health.name')}
          options={[...names, { value: 'other', label: t('common.other') }]}
          selected={[other ? 'other' : name]}
          onPress={v => {
            setOther(v === 'other');
            setName(v === 'other' ? '' : v);
            setDue(undefined);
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
              onPress={k => {
                const d = addDays(date, NEXT[k]);
                setDue(due === d ? null : d);
              }}
            />
            {vaccine ? (
              <AppText variant="caption">
                {t(vaccine.every === null ? 'vaccine.onceNote' : 'vaccine.usualDate')}
              </AppText>
            ) : null}
            <DatePickerField noQuick future value={due} onChange={setDue} />
          </>
        )}
        <NumberField label={t('health.cost')} prefix="₹" value={cost} onChange={setCost} />
        <FormField label={t('health.vet')} value={vet} onChangeText={setVet} />
      </Screen>
    </WaitFor>
  );
}
