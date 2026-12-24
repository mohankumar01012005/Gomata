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
  NumberStepper,
  Row,
  Screen,
  Stack,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import type { Animal, BreedingType } from '@/repositories/types';
import { colors } from '@/theme';
import { addBreeding, breedingPlan } from '@/utils/breeding';
import { formatDate, today } from '@/utils/date';
import { BREEDING_ICONS, REMINDER_ICONS } from './options';

type Props = NativeStackScreenProps<AppStackParamList, 'BreedingForm'>;
const TYPES: BreedingType[] = ['heat', 'ai', 'pd', 'calving', 'dry_off'];

export function BreedingFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { rows, query } = useRows('animals');
  const events = useRows('breeding_events');
  const reminders = useRows('reminders');
  const commit = useCommit();
  const animalName = useAnimalName();
  const [type, setType] = useState<BreedingType>(route.params.type ?? 'heat');
  const [date, setDate] = useState(today());
  const [bull, setBull] = useState('');
  const [result, setResult] = useState<'pregnant' | 'not_pregnant' | null>(null);
  const [calves, setCalves] = useState(1);
  const [calfName, setCalfName] = useState('');
  const [saving, setSaving] = useState(false);
  const animal = rows.find(a => a.id === route.params.animalId);
  const mine = events.rows.filter(e => e.animal_id === route.params.animalId);
  const next = animal
    ? breedingPlan(animal.species, [...mine, { type, date, result }]).filter(n => n.due >= today())
    : [];

  const save = async (a: Animal) => {
    setSaving(true);
    const names = Array.from({ length: calves }, (_, i) => {
      const own = calves === 1 ? calfName.trim() : '';
      const usual = t('breeding.calfOf', { name: animalName(a) });
      return own || (calves > 1 ? `${usual} ${i + 1}` : usual);
    });
    const ok = await commit(
      addBreeding(
        a,
        { type, date, bull: bull.trim() || null, result, calves: names },
        events.rows,
        reminders.rows,
        today(),
      ),
      t('breeding.saved'),
    );
    setSaving(false);
    if (ok) navigation.goBack();
  };

  return (
    <WaitFor title={t('breeding.add')} queries={[query, events.query, reminders.query]}>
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
        {type === 'pd' && result === 'pregnant' && !next.length ? (
          <AppText color="textSecondary">{t('breeding.noAiDate')}</AppText>
        ) : null}
        {type === 'calving' ? (
          <Card testID="calf-card">
            <NumberStepper
              label={t('breeding.howManyCalves')}
              value={calves}
              min={0}
              max={5}
              onChange={setCalves}
            />
            {calves === 1 ? (
              <FormField
                testID="calf-name"
                label={t('breeding.calfName')}
                placeholder={t('breeding.calfOf', { name: animalName(animal) })}
                value={calfName}
                onChangeText={setCalfName}
                voice
              />
            ) : null}
            <AppText variant="caption">
              {t(calves ? 'breeding.calfNote' : 'breeding.noCalfNote')}
            </AppText>
          </Card>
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
