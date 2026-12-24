import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  Card,
  ChipGroup,
  EmptyState,
  NumberStepper,
  Row,
  Screen,
  SegmentedToggle,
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
  type AnimalStatus,
  type Change,
  type FeedPlan,
  type FeedTxn,
  type FeedType,
} from '@/repositories/types';
import { FARM_STATUSES } from '@/screens/animals/options';
import { today } from '@/utils/date';
import { dailyNeed, isActive } from '@/utils/feed';
import { useFeedUnit } from './units';

type Props = NativeStackScreenProps<AppStackParamList, 'FeedPlan'>;

export function FeedPlanScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const types = useRows('feed_types');
  const plans = useRows('feed_plans');
  const animals = useRows('animals');
  const txns = useRows('feed_stock_txns');
  return (
    <WaitFor title={t('feed.plan')} queries={[types.query, plans.query, animals.query, txns.query]}>
      {types.rows[0] ? (
        <PlanForm
          types={types.rows}
          plans={plans.rows}
          animals={animals.rows.filter(isActive)}
          txns={txns.rows}
          firstFeed={route.params?.feedId ?? types.rows[0].id}
          onDone={navigation.goBack}
        />
      ) : (
        <Screen title={t('feed.plan')}>
          <EmptyState
            art="feed"
            text={t('feed.empty')}
            action={t('feed.addType')}
            onAction={() => navigation.replace('FeedTypes')}
          />
        </Screen>
      )}
    </WaitFor>
  );
}

/** Kilos per day, keyed by feed and then by group name or animal id. */
type Draft = Record<string, Record<string, number>>;
const keyOf = (p: FeedPlan) => p.animal_id ?? p.group_status ?? '';
const isGroup = (key: string): key is AnimalStatus =>
  (FARM_STATUSES as readonly string[]).includes(key);

function PlanForm({
  types,
  plans,
  animals,
  txns,
  firstFeed,
  onDone,
}: {
  types: FeedType[];
  plans: FeedPlan[];
  animals: Animal[];
  txns: FeedTxn[];
  firstFeed: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const commit = useCommit();
  const animalName = useAnimalName();
  const unit = useFeedUnit();
  const [feedId, setFeedId] = useState(firstFeed);
  const [by, setBy] = useState<'group' | 'animal'>('group');
  const [draft, setDraft] = useState<Draft>(() => {
    const d: Draft = {};
    for (const p of plans) (d[p.feed_type_id] ??= {})[keyOf(p)] = p.qty_per_day;
    return d;
  });
  const [saving, setSaving] = useState(false);
  const values = draft[feedId] ?? {};
  const set = (key: string, qty: number) =>
    setDraft(d => ({ ...d, [feedId]: { ...d[feedId], [key]: qty } }));

  const asPlans = useMemo<FeedPlan[]>(
    () =>
      Object.entries(draft).flatMap(([feed_type_id, rows]) =>
        Object.entries(rows).map(([key, qty_per_day]) => ({
          id: key,
          farm_id: '',
          created_at: '',
          updated_at: '',
          deleted_at: null,
          feed_type_id,
          animal_id: isGroup(key) ? null : key,
          group_status: isGroup(key) ? key : null,
          qty_per_day,
        })),
      ),
    [draft],
  );
  const feed = types.find(f => f.id === feedId) ?? { unit: 'kg' };
  const need = dailyNeed(feedId, asPlans, animals);
  const count = (s: AnimalStatus) => animals.filter(a => a.status === s).length;
  const step = values && Object.values(values).some(v => v > 0 && v < 0.5) ? 0.05 : 0.5;

  const save = async () => {
    const now = today();
    const changes: Change[] = [];
    for (const type of types) {
      const rows = draft[type.id] ?? {};
      for (const [key, qty_per_day] of Object.entries(rows)) {
        const old = plans.find(p => p.feed_type_id === type.id && keyOf(p) === key);
        // 0 kg for one animal is a real choice; 0 for a group just means "no plan".
        if (old && isGroup(key) && !qty_per_day) changes.push(remove('feed_plans', old.id));
        else if (old && old.qty_per_day !== qty_per_day)
          changes.push(update('feed_plans', old.id, { qty_per_day }));
        else if (!old && (qty_per_day || !isGroup(key))) {
          changes.push(
            insert('feed_plans', {
              feed_type_id: type.id,
              animal_id: isGroup(key) ? null : key,
              group_status: isGroup(key) ? key : null,
              qty_per_day,
            }),
          );
        }
      }
      // Today's use follows the new plan, unless it was corrected by hand.
      const before = dailyNeed(type.id, plans, animals);
      const after = dailyNeed(type.id, asPlans, animals);
      const used = txns.find(
        x => x.feed_type_id === type.id && x.type === 'consume' && x.date === now,
      );
      if (used && used.qty === before && before !== after) {
        changes.push(update('feed_stock_txns', used.id, { qty: after }));
      }
    }
    if (!changes.length) return onDone();
    setSaving(true);
    const ok = await commit(changes, t('feed.planSaved'));
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <Screen
      title={t('feed.plan')}
      testID="feed-plan-screen"
      footer={
        <>
          <Row between>
            <AppText variant="subheading">{t('feed.totalNeed')}</AppText>
            <AppText variant="number">{unit.qty(need, feed)}</AppText>
          </Row>
          <AppButton
            testID="save-plan"
            icon="check"
            label={t('common.save')}
            loading={saving}
            onPress={() => save()}
          />
        </>
      }
    >
      <ChipGroup
        scroll
        options={types.map(f => ({ value: f.id, label: f.name }))}
        selected={[feedId]}
        onPress={setFeedId}
      />
      <SegmentedToggle
        options={[
          { value: 'group', label: t('feed.byGroup'), icon: 'account-group' },
          { value: 'animal', label: t('feed.byAnimal'), icon: 'cow' },
        ]}
        value={by}
        onChange={setBy}
      />
      <AppText color="textSecondary">
        {by === 'group' ? t('feed.groupHint', { unit: unit.many(feed) }) : t('feed.animalHint')}
      </AppText>
      {by === 'group'
        ? FARM_STATUSES.map(s => (
            <Card key={s}>
              <NumberStepper
                label={t('feed.group', { group: t(`status.${s}`), n: count(s) })}
                unit={unit.many(feed)}
                step={step}
                max={50}
                value={values[s] ?? 0}
                onChange={v => set(s, v)}
              />
            </Card>
          ))
        : animals.map(a => (
            <Card key={a.id}>
              <Stack>
                <NumberStepper
                  label={animalName(a)}
                  left={<AnimalAvatar species={a.species} photo={a.photo_url} size={44} />}
                  unit={unit.many(feed)}
                  step={step}
                  max={50}
                  value={values[a.id] ?? values[a.status] ?? 0}
                  onChange={v => set(a.id, v)}
                />
              </Stack>
            </Card>
          ))}
    </Screen>
  );
}
