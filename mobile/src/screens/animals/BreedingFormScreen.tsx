import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  ChipGroup,
  DatePickerField,
  FormField,
  Icon,
  Row,
  Screen,
  Stack,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import {
  insert,
  remove,
  update,
  type Animal,
  type BreedingType,
  type Change,
} from '@/repositories/types';
import { colors } from '@/theme';
import { breedingReminders } from '@/utils/animals';
import { formatDate, today } from '@/utils/date';
import { BREEDING_ICONS, REMINDER_ICONS } from './options';

type Props = NativeStackScreenProps<AppStackParamList, 'BreedingForm'>;
const TYPES: BreedingType[] = ['heat', 'ai', 'pd', 'calving', 'dry_off'];
/** Reminders that a new breeding event replaces. */
const BREEDING_REMINDERS = ['heat_check', 'pregnancy_check', 'calving'];

export function BreedingFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { rows, query } = useRows('animals');
  const reminders = useRows('reminders');
  const commit = useCommit();
  const animalName = useAnimalName();
  const [type, setType] = useState<BreedingType>(route.params.type ?? 'heat');
  const [date, setDate] = useState(today());
  const [bull, setBull] = useState('');
  const [result, setResult] = useState<'pregnant' | 'not_pregnant' | null>(null);
  const [saving, setSaving] = useState(false);
  const animal = rows.find(a => a.id === route.params.animalId);
  const next = animal ? breedingReminders(animal.species, type, date, result) : [];

  const save = async (a: Animal) => {
    setSaving(true);
    const open = reminders.rows.filter(
      r => r.ref_id === a.id && !r.done && BREEDING_REMINDERS.includes(r.type),
    );
    // A positive check keeps the calving date. Every other event starts a new plan.
    const outdated =
      type === 'pd' && result === 'pregnant'
        ? open.filter(r => r.type !== 'calving')
        : type === 'dry_off'
        ? []
        : open;
    const changes: Change[] = [
      insert('breeding_events', {
        animal_id: a.id,
        type,
        date,
        bull_or_semen: type === 'ai' ? bull.trim() || null : null,
        result: type === 'pd' ? result : null,
        expected_date: next.find(n => n.type === 'calving')?.due ?? null,
      }),
      ...outdated.map(r => remove('reminders', r.id)),
      ...next
        .filter(n => n.due >= today())
        .map(n =>
          insert('reminders', {
            type: n.type,
            ref_id: a.id,
            due_date: n.due,
            done: false,
            label: null,
          }),
        ),
    ];
    if (type === 'calving') changes.push(update('animals', a.id, { status: 'milking' }));
    if (type === 'dry_off') changes.push(update('animals', a.id, { status: 'dry' }));
    if (type === 'pd' && result === 'pregnant' && a.status === 'dry') {
      changes.push(update('animals', a.id, { status: 'pregnant' }));
    }
    const ok = await commit(changes, t('breeding.saved'));
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <WaitFor title={t('breeding.add')} queries={[query, reminders.query]}>
      <Screen
        title={t('breeding.add')}
        testID="breeding-form-screen"
        footer={
          <AppButton
            testID="save-breeding"
            icon="check"
            label={t('common.save')}
            loading={saving}
            disabled={!animal || (type === 'pd' && !result)}
            onPress={() => animal && save(animal)}
          />
        }
      >
        <AppText variant="heading">{animalName(animal)}</AppText>
        <ChipGroup
          label={t('breeding.what')}
          options={TYPES.map(v => ({
            value: v,
            label: t(`breeding.${v}`),
            icon: BREEDING_ICONS[v],
          }))}
          selected={[type]}
          onPress={setType}
        />
        <DatePickerField label={t('common.when')} value={date} onChange={setDate} />
        {type === 'ai' ? (
          <FormField label={t('breeding.bull')} value={bull} onChangeText={setBull} voice />
        ) : null}
        {type === 'pd' ? (
          <ChipGroup
            label={t('breeding.result')}
            options={[
              { value: 'pregnant', label: t('breeding.pregnant'), icon: 'check-circle' },
              { value: 'not_pregnant', label: t('breeding.not_pregnant'), icon: 'close-circle' },
            ]}
            selected={[result]}
            onPress={setResult}
          />
        ) : null}
        {type === 'calving' || type === 'dry_off' ? (
          <AppText color="textSecondary">
            {t(type === 'calving' ? 'breeding.calvingNote' : 'breeding.dryNote')}
          </AppText>
        ) : null}
        {next.length ? (
          <Card tone="selected" testID="next-dates">
            <AppText variant="subheading">{t('breeding.weWillRemind')}</AppText>
            {next.map(n => (
              <Row key={n.type} gap="md">
                <Icon name={REMINDER_ICONS[n.type]} size={26} color={colors.primaryPressed} />
                <Stack flex gap="xs">
                  <AppText>
                    {t(`breeding.next_${n.type as 'heat_check' | 'pregnancy_check' | 'calving'}`)}
                  </AppText>
                  <AppText variant="subheading">{formatDate(n.due)}</AppText>
                </Stack>
              </Row>
            ))}
          </Card>
        ) : null}
      </Screen>
    </WaitFor>
  );
}
