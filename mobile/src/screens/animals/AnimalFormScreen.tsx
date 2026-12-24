import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  Card,
  ChipGroup,
  DatePickerField,
  FormField,
  Icon,
  NumberField,
  NumberStepper,
  PhotoPicker,
  ProgressBar,
  Row,
  Screen,
  SearchBar,
  SpeciesIcon,
  Stack,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Animal, type NewRow } from '@/repositories/types';
import { shownName } from '@/i18n/names';
import { colors, radius, spacing } from '@/theme';
import { addDays, formatAge, today } from '@/utils/date';
import { newId } from '@/utils/id';
import { toNumber, toText } from '@/utils/numberInput';
import { BREEDS, FARM_STATUSES, SPECIES } from './options';

type Props = NativeStackScreenProps<AppStackParamList, 'AnimalForm'>;
type Form = NewRow<Animal>;

const BLANK: Form = {
  species: 'cow',
  name: null,
  breed: null,
  tag_no: null,
  birth_date: null,
  photo_url: null,
  status: 'milking',
  mother_id: null,
  purchase_price: null,
  purchase_date: null,
};
const STEPS = ['species', 'photo', 'name', 'breed', 'age', 'status', 'mother', 'price'] as const;

export function AnimalFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const id = route.params?.id;
  const { rows, query } = useRows('animals');
  const title = id ? t('animals.edit') : t('animals.add');
  return (
    <WaitFor title={title} queries={[query]}>
      <AnimalWizard
        title={title}
        animals={rows}
        initial={rows.find(a => a.id === id)}
        navigation={navigation}
      />
    </WaitFor>
  );
}

/** One question per page. Everything after the animal type can be skipped. */
function AnimalWizard({
  title,
  animals,
  initial,
  navigation,
}: {
  title: string;
  animals: Animal[];
  initial?: Animal;
  navigation: Props['navigation'];
}) {
  const { t } = useTranslation();
  const commit = useCommit();
  const animalName = useAnimalName();
  const [form, setForm] = useState<Form>(() =>
    initial
      ? (Object.fromEntries(
          Object.keys(BLANK).map(k => [k, initial[k as keyof Form & keyof Animal]]),
        ) as unknown as Form)
      : BLANK,
  );
  const [step, setStep] = useState(0);
  const [search, setSearch] = useState('');
  const [ageMode, setAgeMode] = useState<'age' | 'date'>(initial?.birth_date ? 'date' : 'age');
  const [age, setAge] = useState({ years: 0, months: 0 });
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<Form>) => setForm(f => ({ ...f, ...patch }));

  const current = STEPS[step] ?? 'species';
  const last = step === STEPS.length - 1;
  const mothers = animals.filter(
    a => a.species === form.species && a.id !== initial?.id && a.status !== 'calf',
  );
  const breeds = useMemo(() => {
    const words = search.trim().toLowerCase();
    const list = BREEDS[form.species].filter(
      b => b.toLowerCase().includes(words) || shownName(b).toLowerCase().includes(words),
    );
    const typed = search.trim();
    return typed && !list.some(b => [b, shownName(b)].some(n => n.toLowerCase() === words))
      ? [...list, typed]
      : list;
  }, [form.species, search]);

  const back = () => (step ? setStep(step - 1) : navigation.goBack());
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!step) return false;
      setStep(step - 1);
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const pickAge = (next: { years: number; months: number }) => {
    setAge(next);
    const days = Math.round(next.years * 365.25 + next.months * 30.44);
    set({ birth_date: days ? addDays(today(), -days) : null });
  };

  const save = async () => {
    setSaving(true);
    const id = initial?.id ?? newId();
    const row = { ...form, name: form.name?.trim() || null, tag_no: form.tag_no?.trim() || null };
    const ok = await commit(
      [initial ? update('animals', id, row) : insert('animals', { ...row, id })],
      t('animals.saved'),
    );
    setSaving(false);
    if (!ok) return;
    if (initial) navigation.goBack();
    else navigation.replace('AnimalDetail', { id });
  };

  return (
    <Screen
      title={title}
      onBack={back}
      testID="animal-form-screen"
      footer={
        <>
          <AppButton
            testID="wizard-next"
            label={last ? t('common.save') : t('common.next')}
            icon={last ? 'check' : undefined}
            loading={saving}
            onPress={() => (last ? save() : setStep(step + 1))}
          />
          {last ? null : (
            <AppButton
              variant="text"
              label={step ? t('common.saveNow') : t('common.cancel')}
              onPress={() => (step ? save() : navigation.goBack())}
            />
          )}
        </>
      }
    >
      <Stack gap="xs">
        <AppText variant="caption">
          {t('common.step', { n: step + 1, total: STEPS.length })}
        </AppText>
        <ProgressBar value={(step + 1) / STEPS.length} />
      </Stack>
      <Row gap="md">
        <AnimalAvatar species={form.species} photo={form.photo_url} size={56} />
        <AppText variant="title" style={styles.flex}>
          {t(`animalStep.${current}`)}
        </AppText>
      </Row>

      {current === 'species' ? (
        <View style={styles.grid}>
          {SPECIES.map(s => (
            <Pressable
              key={s}
              testID={`species-${s}`}
              accessibilityRole="radio"
              accessibilityState={{ selected: form.species === s }}
              accessibilityLabel={t(`species.${s}`)}
              onPress={() =>
                set(s === form.species ? {} : { species: s, breed: null, mother_id: null })
              }
              style={[styles.tile, form.species === s && styles.tileActive]}
            >
              <SpeciesIcon species={s} size={80} />
              <Row gap="xs">
                {form.species === s ? (
                  <Icon name="check-circle" size={24} color={colors.primaryPressed} />
                ) : null}
                <AppText variant="subheading">{t(`species.${s}`)}</AppText>
              </Row>
            </Pressable>
          ))}
        </View>
      ) : null}

      {current === 'photo' ? (
        <PhotoPicker
          label={t('animals.photo')}
          uris={form.photo_url ? [form.photo_url] : []}
          onChange={uris => set({ photo_url: uris[0] ?? null })}
        />
      ) : null}

      {current === 'name' ? (
        <>
          <FormField
            testID="animal-name"
            label={t('animals.name')}
            placeholder={t('animals.namePlaceholder')}
            value={form.name ?? ''}
            onChangeText={name => set({ name })}
            voice
          />
          <NumberField
            label={t('animals.tagNumber')}
            hint={t('animals.tagHint')}
            placeholder="–"
            maxLength={12}
            value={form.tag_no ?? ''}
            onChange={tag_no => set({ tag_no })}
          />
        </>
      ) : null}

      {current === 'breed' ? (
        <>
          <SearchBar value={search} onChange={setSearch} placeholder={t('animals.breedSearch')} />
          <ChipGroup
            options={breeds.map(b => ({ value: b, label: shownName(b) }))}
            selected={[form.breed]}
            onPress={breed => set({ breed: breed === form.breed ? null : breed })}
          />
        </>
      ) : null}

      {current === 'age' ? (
        <>
          <ChipGroup
            options={[
              { value: 'age', label: t('animals.knowAge') },
              { value: 'date', label: t('animals.knowBirth') },
            ]}
            selected={[ageMode]}
            onPress={setAgeMode}
          />
          {ageMode === 'age' ? (
            <Card>
              <NumberStepper
                label={t('common.years')}
                value={age.years}
                max={25}
                onChange={years => pickAge({ ...age, years })}
              />
              <NumberStepper
                label={t('common.months')}
                value={age.months}
                max={11}
                onChange={months => pickAge({ ...age, months })}
              />
            </Card>
          ) : (
            <DatePickerField
              noQuick
              label={t('animals.birthDate')}
              value={form.birth_date}
              onChange={birth_date => set({ birth_date })}
            />
          )}
          {form.birth_date ? (
            <AppText variant="subheading">
              {t('animals.ageIs', { age: formatAge(form.birth_date) })}
            </AppText>
          ) : null}
        </>
      ) : null}

      {current === 'status' ? (
        <ChipGroup
          options={FARM_STATUSES.map(s => ({ value: s, label: t(`status.${s}`) }))}
          selected={[form.status]}
          onPress={status => set({ status })}
        />
      ) : null}

      {current === 'mother' ? (
        mothers.length ? (
          <ChipGroup
            options={[
              { value: 'none', label: t('animals.motherUnknown') },
              ...mothers.map(a => ({ value: a.id, label: animalName(a) })),
            ]}
            selected={[form.mother_id ?? 'none']}
            onPress={v => set({ mother_id: v === 'none' ? null : v })}
          />
        ) : (
          <AppText color="textSecondary">{t('animals.noMothers')}</AppText>
        )
      ) : null}

      {current === 'price' ? (
        <>
          <NumberField
            label={t('animals.price')}
            prefix="₹"
            value={toText(form.purchase_price)}
            onChange={v => set({ purchase_price: toNumber(v) || null })}
          />
          <DatePickerField
            optional
            label={t('animals.priceDate')}
            value={form.purchase_date}
            onChange={purchase_date => set({ purchase_date })}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: '44%',
    minHeight: 148,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileActive: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
});
