import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BottomSheet,
  Card,
  ChipGroup,
  DatePickerField,
  Divider,
  EmptyState,
  Row,
  Screen,
  Stack,
  Tag,
  WaitFor,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import type { Species } from '@/repositories/types';
import { isActive } from '@/utils/animals';
import { today } from '@/utils/date';
import { vaccinateHerd, vaccinesFor, vaccineState, type Vaccine } from '@/utils/health';
import { SPECIES } from './options';
import { VaccineTag } from './VaccineTag';

/** Which vaccine is due for which animal, and one form for a whole vaccination camp. */
export function VaccinationScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const animalName = useAnimalName();
  const animals = useRows('animals');
  const health = useRows('health_events');
  const reminders = useRows('reminders');
  const [picked, setPicked] = useState<Species | null>(null);
  const [giving, setGiving] = useState<Vaccine | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [date, setDate] = useState(today());

  const now = today();
  const herd = animals.rows.filter(isActive);
  const kinds = SPECIES.filter(s => herd.some(a => a.species === s));
  const species = picked && kinds.includes(picked) ? picked : kinds[0];
  const vaccines = (species ? vaccinesFor(species) : []).map(vaccine => ({
    vaccine,
    rows: herd
      .filter(a => a.species === species)
      .flatMap(animal => {
        const at = vaccineState(vaccine, animal, health.rows, now);
        return at ? [{ animal, at }] : [];
      }),
  }));
  const givingRows = vaccines.find(v => v.vaccine === giving)?.rows ?? [];

  const start = (vaccine: Vaccine, rows: (typeof vaccines)[number]['rows']) => {
    setChosen(
      rows.filter(r => ['late', 'soon', 'none'].includes(r.at.state)).map(r => r.animal.id),
    );
    setDate(now);
    setGiving(vaccine);
  };
  const save = () => {
    if (!giving) return;
    const changes = vaccinateHerd(
      giving,
      herd.filter(a => chosen.includes(a.id)),
      date,
      health.rows,
      reminders.rows,
    );
    setGiving(null);
    if (changes.length) void commit(changes, t('vaccine.saved', { n: chosen.length }));
  };

  return (
    <WaitFor title={t('vaccine.title')} queries={[animals.query, health.query, reminders.query]}>
      <Screen title={t('vaccine.title')} testID="vaccination-screen">
        {!species ? (
          <EmptyState
            art="animals"
            text={t('animals.empty')}
            action={t('animals.add')}
            onAction={() => nav.navigate('AnimalForm')}
          />
        ) : (
          <>
            {kinds.length > 1 ? (
              <ChipGroup
                options={kinds.map(s => ({ value: s, label: t(`species.${s}`) }))}
                selected={[species]}
                onPress={setPicked}
              />
            ) : null}
            <AppText variant="caption">{t('vaccine.hint')}</AppText>
            {vaccines.map(({ vaccine: v, rows }) => (
              <Card key={v.name} testID={`calendar-${v.name}`}>
                <AppText variant="subheading">{t(`vaccine.${v.name}`)}</AppText>
                <AppText variant="caption">
                  {[
                    v.until
                      ? t('vaccine.between', { from: v.from, to: v.until })
                      : t('vaccine.from', { months: v.from }),
                    v.booster ? t('vaccine.booster') : null,
                    v.every === null
                      ? t('vaccine.once')
                      : t('vaccine.every', { months: Math.round(v.every / 30.44) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
                {v.ask ? <Tag icon="stethoscope" label={t(`vaccine.ask_${v.ask}`)} /> : null}
                {rows.map(({ animal, at }) => (
                  <Stack key={animal.id} gap="xs">
                    <Divider />
                    <Row between wrap>
                      <AppText variant="bold">{animalName(animal)}</AppText>
                      <VaccineTag {...at} />
                    </Row>
                  </Stack>
                ))}
                {rows.length ? (
                  <AppButton
                    testID={`give-${v.name}`}
                    variant="secondary"
                    icon="needle"
                    label={t('vaccine.give')}
                    onPress={() => start(v, rows)}
                  />
                ) : (
                  <AppText color="textSecondary">{t('vaccine.nobody')}</AppText>
                )}
              </Card>
            ))}
          </>
        )}
        <BottomSheet
          visible={!!giving}
          onClose={() => setGiving(null)}
          title={giving ? t(`vaccine.${giving.name}`) : ''}
          subtitle={t('vaccine.whichAnimals')}
          footer={
            <AppButton
              testID="save-vaccines"
              icon="check"
              label={t('vaccine.saveFor', { n: chosen.length })}
              disabled={!chosen.length}
              onPress={save}
            />
          }
        >
          <ChipGroup
            options={givingRows.map(r => ({ value: r.animal.id, label: animalName(r.animal) }))}
            selected={chosen}
            onPress={id => setChosen(c => (c.includes(id) ? c.filter(x => x !== id) : [...c, id]))}
          />
          <DatePickerField label={t('health.givenOn')} value={date} onChange={setDate} />
        </BottomSheet>
      </Screen>
    </WaitFor>
  );
}
