import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  BarChart,
  Card,
  ChipGroup,
  ConfirmSheet,
  DarkWidget,
  Divider,
  EmptyState,
  Icon,
  ListItem,
  MonthSelector,
  Notice,
  NumberField,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  Stack,
  Stat,
  StatusChip,
  Tag,
  type IconName,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useNav } from '@/navigation/useNav';
import { useAnimalName, useFarmProfit } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, remove, update, type Animal, type Change } from '@/repositories/types';
import { EligibilityCard } from '@/screens/mandi/EligibilityCard';
import { MoneySummary } from '@/screens/khata/MoneySummary';
import { ReminderRow } from '@/screens/more/ReminderRow';
import { colors } from '@/theme';
import { averageLitres, dailyLitres, eligibility, isActive, milkDrop } from '@/utils/animals';
import { addDays, dayNumber, formatAge, formatDate, formatDay, monthOf, today } from '@/utils/date';
import { expectedCalving, removeBreeding } from '@/utils/breeding';
import { inr, inrRate, litres } from '@/utils/format';
import { removeHealth, vaccinesFor, vaccineState } from '@/utils/health';
import { toNumber } from '@/utils/numberInput';
import { BREEDING_ICONS, HEALTH_ICONS } from './options';
import { VaccineTag } from './VaccineTag';

type Props = NativeStackScreenProps<AppStackParamList, 'AnimalDetail'>;
type Section = 'overview' | 'milk' | 'breeding' | 'money';

export function AnimalDetailScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const animals = useRows('animals');
  const milk = useRows('milk_entries');
  const breeding = useRows('breeding_events');
  const health = useRows('health_events');
  const animalName = useAnimalName();
  const [tab, setTab] = useState<Section>('overview');
  const animal = animals.rows.find(a => a.id === route.params.id);

  return (
    <Screen title={animalName(animal) || t('tabs.animals')} testID="animal-detail-screen">
      <QueryBoundary queries={[animals.query, milk.query, breeding.query, health.query]}>
        {animal ? (
          <>
            <AnimalHeader animal={animal} />
            <ChipGroup
              scroll
              options={[
                { value: 'overview', label: t('animalTab.overview'), icon: 'information-outline' },
                { value: 'milk', label: t('animalTab.milk'), icon: 'water' },
                { value: 'breeding', label: t('animalTab.breeding'), icon: 'heart-pulse' },
                { value: 'money', label: t('animalTab.money'), icon: 'currency-inr' },
              ]}
              selected={[tab]}
              onPress={setTab}
            />
            {tab === 'overview' ? <Overview animal={animal} /> : null}
            {tab === 'milk' ? <MilkTab animal={animal} /> : null}
            {tab === 'breeding' ? <BreedingTab animal={animal} /> : null}
            {tab === 'money' ? <MoneyTab animal={animal} /> : null}
          </>
        ) : (
          <EmptyState
            art="animals"
            text={t('animals.notFound')}
            action={t('common.back')}
            onAction={navigation.goBack}
          />
        )}
      </QueryBoundary>
    </Screen>
  );
}

function AnimalHeader({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const age = formatAge(animal.birth_date);
  return (
    <Row gap="md" top>
      <AnimalAvatar species={animal.species} photo={animal.photo_url} size={104} />
      <Stack flex>
        <AppText variant="subheading">
          {[t(`species.${animal.species}`), animal.breed].filter(Boolean).join(' · ')}
        </AppText>
        <AppText color="textSecondary">
          {[age, animal.tag_no && t('animals.tag', { tag: animal.tag_no })]
            .filter(Boolean)
            .join(' · ') || t('animals.noDetails')}
        </AppText>
        <StatusChip status={animal.status} />
      </Stack>
    </Row>
  );
}

function useAnimalData(animal: Animal) {
  const milk = useRows('milk_entries').rows.filter(e => e.animal_id === animal.id);
  const breeding = useRows('breeding_events').rows.filter(e => e.animal_id === animal.id);
  const health = useRows('health_events').rows.filter(e => e.animal_id === animal.id);
  return { milk, breeding, health };
}

function Overview({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const nav = useNav();
  const { milk, breeding, health } = useAnimalData(animal);
  const reminders = useRows('reminders').rows;
  const listings = useRows('listings').rows;
  const animalName = useAnimalName();
  const now = today();
  const active = isActive(animal);
  const average = averageLitres(milk, addDays(now, -30), addDays(now, -1));
  const drop = animal.status === 'milking' ? milkDrop(milk, animal.id, now) : null;
  const calved = breeding
    .filter(e => e.type === 'calving')
    .map(e => e.date)
    .sort()
    .at(-1);
  const due = expectedCalving(animal, breeding);
  const upcoming = reminders
    .filter(r => r.ref_id === animal.id && !r.done)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const listed = listings.find(l => l.animal_id === animal.id && l.status === 'active');

  return (
    <>
      {drop ? (
        <Notice
          tone="warning"
          icon="alert"
          title={t('milk.dropTitle')}
          text={t('milk.dropText', { name: animalName(animal), percent: drop })}
        />
      ) : null}
      <DarkWidget>
        <Row top gap="md">
          <Stat
            dark
            icon="water"
            label={t('animals.avgMilk')}
            value={average ? litres(average) : '–'}
          />
          <Stat
            dark
            icon="baby-carriage"
            label={t('animals.lastCalving')}
            value={calved ? formatDate(calved) : '–'}
          />
        </Row>
        {due ? (
          <Row top gap="md">
            <Stat
              dark
              icon="calendar-heart"
              label={t('animals.calvingDue')}
              value={formatDate(due)}
            />
          </Row>
        ) : null}
      </DarkWidget>

      {upcoming.length ? (
        <>
          <SectionHeader title={t('animals.nextDue')} />
          <Card>
            {upcoming.map((r, i) => (
              <Stack key={r.id}>
                {i ? <Divider /> : null}
                <ReminderRow reminder={r} />
              </Stack>
            ))}
          </Card>
        </>
      ) : null}

      {active && animal.status === 'milking' ? (
        <EligibilityCard value={eligibility(animal.id, milk, health, breeding, now)} />
      ) : null}

      {active ? (
        <AppButton
          icon="storefront-outline"
          label={listed ? t('mandi.seeListing') : t('animals.sell')}
          onPress={() =>
            listed
              ? nav.navigate('ListingDetail', { id: listed.id })
              : nav.navigate('CreateListing', { animalId: animal.id })
          }
        />
      ) : null}
      <AppButton
        variant="secondary"
        icon="pencil"
        label={t('animals.edit')}
        onPress={() => nav.navigate('AnimalForm', { id: animal.id })}
      />

      <SectionHeader title={t('animals.timeline')} />
      <Timeline animal={animal} />
      <GoneActions animal={animal} />
    </>
  );
}

/** Mark sold / dead / delete, each with a confirm sheet and Undo. */
function GoneActions({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const animalName = useAnimalName();
  const reminders = useRows('reminders').rows;
  const listings = useRows('listings').rows;
  const [asking, setAsking] = useState<'sold' | 'dead' | 'delete' | null>(null);
  const [price, setPrice] = useState('');
  const name = animalName(animal);

  if (!isActive(animal)) {
    return (
      <AppButton
        variant="secondary"
        icon="undo"
        label={t('animals.bringBack')}
        onPress={() =>
          commit([update('animals', animal.id, { status: 'dry' })], t('animals.saved'))
        }
      />
    );
  }
  const confirm = async () => {
    if (!asking) return;
    const changes: Change[] = [
      ...reminders
        .filter(r => r.ref_id === animal.id && !r.done)
        .map(r => remove('reminders', r.id)),
      ...listings
        .filter(l => l.animal_id === animal.id && l.status === 'active')
        .map(l => update('listings', l.id, { status: asking === 'sold' ? 'sold' : 'removed' })),
    ];
    if (asking === 'delete') changes.push(remove('animals', animal.id));
    else changes.push(update('animals', animal.id, { status: asking }));
    if (asking === 'sold' && toNumber(price)) {
      changes.push(
        insert('transactions', {
          type: 'income',
          category: 'animal_sale',
          amount: toNumber(price),
          date: today(),
          animal_id: animal.id,
          note: name,
        }),
      );
    }
    if (await commit(changes, t(`animals.done_${asking}`, { name }))) nav.goBack();
  };
  return (
    <>
      <Row wrap>
        <AppButton
          flex
          variant="secondary"
          icon="currency-inr"
          label={t('animals.markSold')}
          onPress={() => setAsking('sold')}
        />
        <AppButton
          flex
          variant="secondary"
          icon="close-circle-outline"
          label={t('animals.markDead')}
          onPress={() => setAsking('dead')}
        />
      </Row>
      <AppButton
        variant="text"
        icon="delete-outline"
        label={t('animals.delete')}
        onPress={() => setAsking('delete')}
      />
      <ConfirmSheet
        visible={asking !== null}
        onClose={() => setAsking(null)}
        danger={asking !== 'sold'}
        title={t(`animals.ask_${asking ?? 'sold'}`, { name })}
        message={t(`animals.explain_${asking ?? 'sold'}`)}
        confirmLabel={t(`animals.confirm_${asking ?? 'sold'}`)}
        onConfirm={() => confirm()}
      >
        {asking === 'sold' ? (
          <NumberField label={t('animals.soldFor')} prefix="₹" value={price} onChange={setPrice} />
        ) : null}
      </ConfirmSheet>
    </>
  );
}

function Timeline({ animal, only }: { animal: Animal; only?: 'events' }) {
  const { t } = useTranslation();
  const { milk, breeding, health } = useAnimalData(animal);
  const commit = useCommit();
  const reminders = useRows('reminders').rows;
  const [deleting, setDeleting] = useState<Change[] | null>(null);
  const firstMilk = milk.map(e => e.date).sort()[0];
  const items: {
    id: string;
    date: string;
    icon: IconName;
    title: string;
    detail?: string;
    del?: Change[];
  }[] = [
    ...breeding.map(e => ({
      id: e.id,
      date: e.date,
      icon: BREEDING_ICONS[e.type],
      title: t(`breeding.${e.type}`),
      detail: [
        e.bull_or_semen,
        e.result === 'pregnant' || e.result === 'not_pregnant'
          ? t(`breeding.${e.result}`)
          : e.result,
      ]
        .filter(Boolean)
        .join(' · '),
      del: removeBreeding(animal, e.id, breeding, reminders, today()),
    })),
    ...health.map(e => ({
      id: e.id,
      date: e.date,
      icon: HEALTH_ICONS[e.type],
      title: `${t(`health.${e.type}`)}: ${e.name}`,
      detail: [e.cost ? inr(e.cost) : null, e.vet_name].filter(Boolean).join(' · '),
      del: removeHealth(animal, e.id, health, reminders),
    })),
    ...(only
      ? []
      : [
          ...(firstMilk
            ? [
                {
                  id: 'milk',
                  date: firstMilk,
                  icon: 'water' as const,
                  title: t('animals.trackingStarted'),
                },
              ]
            : []),
          ...(animal.purchase_date
            ? [
                {
                  id: 'bought',
                  date: animal.purchase_date,
                  icon: 'cart' as const,
                  title: t('animals.bought'),
                  detail: animal.purchase_price ? inr(animal.purchase_price) : undefined,
                },
              ]
            : []),
          ...(animal.birth_date
            ? [
                {
                  id: 'born',
                  date: animal.birth_date,
                  icon: 'star' as const,
                  title: t('animals.born'),
                },
              ]
            : []),
        ]),
  ].sort((a, b) => b.date.localeCompare(a.date));

  if (!items.length) {
    return (
      <Card>
        <AppText color="textSecondary">{t('animals.noEvents')}</AppText>
      </Card>
    );
  }
  return (
    <Card>
      {items.map((e, i) => (
        <Stack key={e.id}>
          {i ? <Divider /> : null}
          <Row gap="md">
            <Icon name={e.icon} size={28} color={colors.primaryPressed} />
            <Stack flex gap="xs">
              <AppText variant="bold">{e.title}</AppText>
              <AppText variant="caption">
                {[formatDate(e.date), e.detail].filter(Boolean).join(' · ')}
              </AppText>
            </Stack>
            {only && e.del ? (
              <AppButton
                compact
                variant="text"
                label={t('common.delete')}
                onPress={() => setDeleting(e.del ?? null)}
              />
            ) : null}
          </Row>
        </Stack>
      ))}
      <ConfirmSheet
        danger
        visible={!!deleting}
        onClose={() => setDeleting(null)}
        title={t('animals.deleteEvent')}
        message={t('common.undoLater')}
        confirmLabel={t('common.delete')}
        onConfirm={() => deleting && commit(deleting, t('common.deleted'))}
      />
    </Card>
  );
}

function MilkTab({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const nav = useNav();
  const { milk } = useAnimalData(animal);
  const now = today();
  const days = dailyLitres(milk, addDays(now, -29), now);
  const filled = days.filter(d => d.litres > 0);
  if (!filled.length) {
    return (
      <EmptyState
        art="milk"
        text={t('milk.empty')}
        action={t('milk.add')}
        actionIcon="plus"
        onAction={() => nav.navigate('MilkEntry')}
      />
    );
  }
  const total = filled.reduce((n, d) => n + d.litres, 0);
  const average = total / filled.length;
  return (
    <>
      <DarkWidget>
        <Row top gap="md">
          <Stat dark icon="cup-water" label={t('common.days30')} value={litres(total)} />
          <Stat dark icon="chart-line" label={t('milk.averageDay')} value={litres(average)} />
        </Row>
      </DarkWidget>
      <Card>
        <BarChart
          data={days.map(d => ({ label: String(dayNumber(d.date)), value: d.litres }))}
          format={litres}
          summary={t('milk.chartSummary', { total: litres(total), average: litres(average) })}
        />
      </Card>
      <Card>
        {[...filled]
          .reverse()
          .slice(0, 10)
          .map(d => (
            <ListItem key={d.date} title={formatDay(d.date)} value={litres(d.litres)} />
          ))}
      </Card>
    </>
  );
}

function BreedingTab({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const nav = useNav();
  return (
    <>
      <AppButton
        testID="add-breeding"
        icon="heart-plus"
        label={t('breeding.add')}
        onPress={() => nav.navigate('BreedingForm', { animalId: animal.id })}
      />
      <AppButton
        testID="add-health"
        variant="secondary"
        icon="needle"
        label={t('health.add')}
        onPress={() => nav.navigate('HealthForm', { animalId: animal.id })}
      />
      <VaccineList animal={animal} />
      <SectionHeader title={t('animals.records')} />
      <Timeline animal={animal} only="events" />
    </>
  );
}

/** Every vaccine for this kind of animal and where it stands. Tap one to record a dose. */
function VaccineList({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const nav = useNav();
  const { health } = useAnimalData(animal);
  const now = today();
  const rows = vaccinesFor(animal.species).flatMap(v => {
    const at = vaccineState(v, animal, health, now);
    return at ? [{ v, at }] : [];
  });
  if (!rows.length) return null;
  return (
    <>
      <SectionHeader
        title={t('vaccine.title')}
        action={t('common.seeAll')}
        onAction={() => nav.navigate('Vaccination')}
      />
      <Card>
        {rows.map(({ v, at }, i) => (
          <Stack key={v.name}>
            {i ? <Divider /> : null}
            <ListItem
              testID={`vaccine-${v.name}`}
              icon="needle"
              title={t(`vaccine.${v.name}`)}
              subtitle={v.ask ? t(`vaccine.ask_${v.ask}`) : undefined}
              onPress={() =>
                nav.navigate('HealthForm', {
                  animalId: animal.id,
                  type: 'vaccination',
                  name: v.name,
                })
              }
            />
            <VaccineTag {...at} />
          </Stack>
        ))}
      </Card>
    </>
  );
}

const minus = (amount: number) => (amount ? `- ${inr(amount)}` : inr(0));

function MoneyTab({ animal }: { animal: Animal }) {
  const { t } = useTranslation();
  const nav = useNav();
  const now = today();
  const [month, setMonth] = useState(monthOf(now));
  const { profit } = useFarmProfit(month);
  const row = profit.animals.find(p => p.animal.id === animal.id);
  const m = row ?? { milk: 0, otherIncome: 0, feed: 0, vet: 0, otherExpense: 0, profit: 0 };
  return (
    <>
      <MonthSelector month={month} maxMonth={monthOf(now)} onChange={setMonth} />
      {row?.milkUnknown ? (
        <Notice
          tone="plain"
          icon="information-outline"
          title={t('money.milkUnknown')}
          text={t('money.canText')}
        />
      ) : null}
      <DarkWidget testID="animal-money">
        <MoneySummary
          income={m.milk + m.otherIncome}
          expense={m.feed + m.vet + m.otherExpense}
          profit={m.profit}
        />
      </DarkWidget>
      <Card>
        <ListItem icon="water" title={t('money.milkValue')} value={inr(m.milk)} />
        {m.otherIncome ? (
          <ListItem icon="cash-plus" title={t('money.otherIncome')} value={inr(m.otherIncome)} />
        ) : null}
        <Divider />
        <ListItem icon="sack" title={t('money.feedCost')} value={minus(m.feed)} />
        <ListItem icon="medical-bag" title={t('money.vetCost')} value={minus(m.vet)} />
        {m.otherExpense ? (
          <ListItem
            icon="cash-minus"
            title={t('money.otherExpense')}
            value={minus(m.otherExpense)}
          />
        ) : null}
      </Card>
      {row?.costPerLitre ? (
        <Card>
          <ListItem icon="cup-water" title={t('animalTab.milk')} value={litres(row.litres)} />
          <ListItem
            icon="water"
            title={t('money.costPerLitre')}
            value={inrRate(row.costPerLitre)}
          />
        </Card>
      ) : null}
      <Tag icon="information-outline" label={t('money.feedNote')} />
      <AppButton
        variant="secondary"
        icon="chart-bar"
        label={t('money.perAnimal')}
        onPress={() => nav.navigate('AnimalProfit')}
      />
    </>
  );
}
