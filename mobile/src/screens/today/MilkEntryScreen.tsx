import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { memo, useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  Card,
  ChipGroup,
  DatePickerField,
  EmptyState,
  Icon,
  Notice,
  NumberField,
  NumberSheet,
  Row,
  Screen,
  SegmentedToggle,
  Stack,
  WaitFor,
  type IconName,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useNav } from '@/navigation/useNav';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import {
  insert,
  remove,
  update,
  type Animal,
  type Change,
  type MilkDestination,
  type MilkEntry,
  type MilkSession,
} from '@/repositories/types';
import { colors, radius, spacing, touch } from '@/theme';
import { averageLitres, sumLitres } from '@/utils/animals';
import { addDays, today } from '@/utils/date';
import { inrRate, litres } from '@/utils/format';
import { DEFAULT_MILK_RATE } from '@/utils/money';
import { EVENING_FROM } from '@/utils/today';
import { toNumber, toText } from '@/utils/numberInput';

const DESTINATIONS: { value: MilkDestination; icon: IconName }[] = [
  { value: 'dairy', icon: 'factory' },
  { value: 'doodhiya', icon: 'moped' },
  { value: 'household', icon: 'home-group' },
  { value: 'home', icon: 'home' },
];
const CAN = 'can';
type Mode = 'animal' | 'can';
type Values = Record<string, string>;

type Props = NativeStackScreenProps<AppStackParamList, 'MilkEntry'>;

export function MilkEntryScreen({ route }: Props) {
  const { t } = useTranslation();
  const entries = useRows('milk_entries');
  const animals = useRows('animals');
  const [session, setSession] = useState<MilkSession>(
    route.params?.session ?? (new Date().getHours() < EVENING_FROM ? 'morning' : 'evening'),
  );
  const [date, setDate] = useState(today());
  /** Litres typed before the user changed the session or day, so they are not lost. */
  const [draft, setDraft] = useState<Values>({});
  return (
    <WaitFor title={t('milk.add')} queries={[entries.query, animals.query]}>
      {/* A new key starts a clean form for each session and day. */}
      <MilkForm
        key={`${date}-${session}`}
        date={date}
        session={session}
        draft={draft}
        onChange={(next, typed) => {
          setDraft(typed);
          setDate(next.date);
          setSession(next.session);
        }}
        entries={entries.rows}
        milking={animals.rows.filter(a => a.status === 'milking')}
      />
    </WaitFor>
  );
}

function MilkForm({
  date,
  session,
  draft,
  onChange,
  entries,
  milking,
}: {
  date: string;
  session: MilkSession;
  draft: Values;
  onChange: (next: { date: string; session: MilkSession }, typed: Values) => void;
  entries: MilkEntry[];
  milking: Animal[];
}) {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const animalName = useAnimalName();
  const saved = entries.filter(e => e.date === date && e.session === session);
  const savedFor = (id: string) => saved.find(e => (e.animal_id ?? CAN) === id);
  const savedCan = savedFor(CAN);

  const [mode, setMode] = useState<Mode>(
    savedCan || !milking.length || (!saved.length && draft[CAN]) ? 'can' : 'animal',
  );
  const [values, setValues] = useState<Values>(() =>
    saved.length
      ? Object.fromEntries(saved.map(e => [e.animal_id ?? CAN, toText(e.litres)]))
      : draft,
  );
  const [typed, setTyped] = useState(!saved.length);
  const [editing, setEditing] = useState<string | null>(null);
  const [destination, setDestination] = useState<MilkDestination | null>(null);
  const [more, setMore] = useState(false);
  const [quality, setQuality] = useState({
    fat: toText(saved[0]?.fat),
    snf: toText(saved[0]?.snf),
    rate: '',
  });
  const [saving, setSaving] = useState(false);

  const shownDestination = destination ?? saved[0]?.destination ?? 'dairy';
  const lastRate = (d: MilkDestination, animalId: string | null) => {
    if (d === 'home') return null;
    const same = entries.filter(e => e.destination === d && e.rate);
    const latest = (rows: MilkEntry[]) =>
      rows.reduce<MilkEntry | null>((a, b) => (!a || b.date > a.date ? b : a), null);
    return (
      latest(same.filter(e => e.animal_id === animalId))?.rate ??
      latest(same)?.rate ??
      DEFAULT_MILK_RATE
    );
  };

  const ids = mode === 'can' ? [CAN] : milking.map(a => a.id);
  const total = ids.reduce((n, id) => n + toNumber(values[id] ?? ''), 0);
  const replaced = saved.filter(e => (mode === 'can' ? e.animal_id : !e.animal_id));

  const save = async () => {
    const touched = destination !== null || Object.values(quality).some(Boolean);
    const changes: Change[] = replaced.map(e => remove('milk_entries', e.id));
    for (const id of ids) {
      const amount = toNumber(values[id] ?? '');
      const old = savedFor(id);
      const animalId = id === CAN ? null : id;
      if (!amount) {
        if (old) changes.push(remove('milk_entries', old.id));
        continue;
      }
      if (old && old.litres === amount && !touched) continue;
      const to = destination ?? old?.destination ?? shownDestination;
      const row = {
        litres: amount,
        destination: to,
        fat: toNumber(quality.fat) || null,
        snf: toNumber(quality.snf) || null,
        rate:
          toNumber(quality.rate) ||
          (old && old.destination === to ? old.rate : lastRate(to, animalId)),
      };
      changes.push(
        old
          ? update('milk_entries', old.id, row)
          : insert('milk_entries', { ...row, animal_id: animalId, date, session }),
      );
    }
    if (!changes.length) return nav.goBack();
    setSaving(true);
    const ok = await commit(
      changes,
      t('milk.saved', { total: litres(total), session: t(`session.${session}`) }),
    );
    setSaving(false);
    if (ok) nav.goBack();
  };

  const setValue = (id: string, v: string) => {
    setTyped(true);
    setValues(old => ({ ...old, [id]: v }));
  };
  const carry = typed ? values : {};
  const edit = useCallback((id: string) => setEditing(id), []);
  const index = editing ? ids.indexOf(editing) : -1;
  const next = ids[index + 1];
  const editedAnimal = milking.find(a => a.id === editing);
  const usual = (a: Animal) =>
    averageLitres(
      entries.filter(e => e.animal_id === a.id && e.session === session),
      addDays(date, -7),
      addDays(date, -1),
    );

  return (
    <Screen
      title={t('milk.add')}
      testID="milk-entry-screen"
      footer={
        <>
          <Row between>
            <AppText variant="subheading">{t('common.total')}</AppText>
            <AppText variant="number">{litres(total)}</AppText>
          </Row>
          <AppButton
            testID="save-milk"
            icon="check"
            label={t('milk.save')}
            onPress={() => save()}
            loading={saving}
            disabled={!total && !saved.length}
          />
        </>
      }
    >
      <SegmentedToggle
        options={[
          { value: 'morning', label: t('session.morning'), icon: 'weather-sunset-up' },
          { value: 'evening', label: t('session.evening'), icon: 'weather-sunset-down' },
        ]}
        value={session}
        onChange={s => onChange({ date, session: s }, carry)}
      />
      <DatePickerField value={date} onChange={d => onChange({ date: d, session }, carry)} />
      <SegmentedToggle
        options={[
          { value: 'animal', label: t('milk.perAnimal'), icon: 'cow' },
          { value: 'can', label: t('milk.wholeCan'), icon: 'cup-water' },
        ]}
        value={mode}
        onChange={setMode}
      />

      {replaced.length && total ? (
        <Notice
          tone="warning"
          icon="alert"
          text={t('milk.replaces', { total: litres(sumLitres(replaced)) })}
        />
      ) : null}

      {mode === 'can' ? (
        <Pressable
          testID="milk-can"
          accessibilityRole="button"
          accessibilityLabel={`${t('milk.wholeCan')}: ${values[CAN] || 0} L`}
          onPress={() => setEditing(CAN)}
          style={styles.can}
        >
          <AppText variant="numberLg" color={values[CAN] ? 'textPrimary' : 'textSecondary'}>
            {values[CAN] || '0'} L
          </AppText>
          <AppText color="textSecondary">{t('milk.tapToEnter')}</AppText>
        </Pressable>
      ) : milking.length ? (
        <Stack>
          {milking.map(a => (
            <MilkRow
              key={a.id}
              animal={a}
              name={animalName(a)}
              usual={usual(a)}
              value={values[a.id] ?? ''}
              onPress={edit}
            />
          ))}
        </Stack>
      ) : (
        <EmptyState
          art="milk"
          text={t('milk.noMilking')}
          action={t('animals.add')}
          actionIcon="plus"
          onAction={() => nav.navigate('AnimalForm')}
        />
      )}

      <ChipGroup
        label={t('milk.whereTo')}
        options={DESTINATIONS.map(d => ({ ...d, label: t(`destination.${d.value}`) }))}
        selected={[shownDestination]}
        onPress={setDestination}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        onPress={() => setMore(!more)}
        style={styles.moreToggle}
      >
        <Icon name={more ? 'chevron-up' : 'chevron-down'} size={26} color={colors.primaryPressed} />
        <AppText variant="bold" color="primaryPressed" style={styles.shrink}>
          {t('milk.moreDetails')}
        </AppText>
      </Pressable>
      {more ? (
        <Card>
          <NumberField
            label={t('milk.fat')}
            unit="%"
            decimal
            value={quality.fat}
            onChange={fat => setQuality(q => ({ ...q, fat }))}
          />
          <NumberField
            label={t('milk.snf')}
            unit="%"
            decimal
            value={quality.snf}
            onChange={snf => setQuality(q => ({ ...q, snf }))}
          />
          {shownDestination === 'home' ? null : (
            <NumberField
              label={t('milk.rate')}
              hint={t('milk.rateHint', { rate: inrRate(lastRate(shownDestination, null) ?? 0) })}
              prefix="₹"
              decimal
              value={quality.rate}
              onChange={rate => setQuality(q => ({ ...q, rate }))}
            />
          )}
        </Card>
      ) : null}

      <NumberSheet
        visible={editing !== null}
        onClose={() => setEditing(null)}
        title={editedAnimal ? animalName(editedAnimal) : t('milk.wholeCan')}
        subtitle={
          editedAnimal && usual(editedAnimal)
            ? t('milk.usual', { litres: litres(usual(editedAnimal)) })
            : t('milk.litresOf', { session: t(`session.${session}`) })
        }
        unit="L"
        decimal
        maxLength={6}
        value={editing ? values[editing] ?? '' : ''}
        onChange={v => editing && setValue(editing, v)}
        doneLabel={next ? t('milk.nextAnimal') : t('common.done')}
        onDone={() => setEditing(next ?? null)}
      />
    </Screen>
  );
}

const MilkRow = memo(function MilkRowView({
  animal,
  name,
  usual,
  value,
  onPress,
}: {
  animal: Animal;
  name: string;
  usual: number;
  value: string;
  onPress: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      testID={`milk-row-${animal.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}: ${value || 0} L`}
      onPress={() => onPress(animal.id)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <AnimalAvatar species={animal.species} photo={animal.photo_url} size={52} />
      <Stack flex gap="xs">
        <AppText variant="subheading">{name}</AppText>
        {usual ? (
          <AppText variant="caption">{t('milk.usual', { litres: litres(usual) })}</AppText>
        ) : null}
      </Stack>
      <View style={[styles.value, !!value && styles.valueFilled]}>
        <AppText variant="heading" color={value ? 'textPrimary' : 'textSecondary'}>
          {value || '–'} L
        </AppText>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  can: {
    minHeight: 132,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm + spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  rowPressed: { backgroundColor: colors.primaryTint },
  value: {
    minWidth: 100,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
  },
  valueFilled: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  shrink: { flexShrink: 1 },
  moreToggle: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
