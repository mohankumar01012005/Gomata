import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { shownName } from '@/i18n/names';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  Card,
  ChipGroup,
  EmptyState,
  HeaderButton,
  listContent,
  QueryBoundary,
  Row,
  Screen,
  SearchBar,
  Stack,
  StatusChip,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAnimalName } from '@/repositories/farm';
import { useRows } from '@/repositories/hooks';
import type { Animal, Species } from '@/repositories/types';
import { isActive } from '@/utils/animals';
import { today } from '@/utils/date';
import { litres } from '@/utils/format';
import { FARM_STATUSES, SPECIES } from './options';

type StatusFilter = (typeof FARM_STATUSES)[number] | 'gone';

export function AnimalsScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const animals = useRows('animals');
  const milk = useRows('milk_entries');
  const animalName = useAnimalName();
  const [search, setSearch] = useState('');
  const [species, setSpecies] = useState<Species | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter | 'any'>('any');

  const todayMilk = useMemo(() => {
    const now = today();
    const map = new Map<string, number>();
    for (const e of milk.rows) {
      if (e.date === now && e.animal_id)
        map.set(e.animal_id, (map.get(e.animal_id) ?? 0) + e.litres);
    }
    return map;
  }, [milk.rows]);

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return animals.rows.filter(
      a =>
        (status === 'gone'
          ? !isActive(a)
          : isActive(a) && (status === 'any' || a.status === status)) &&
        (species === 'all' || a.species === species) &&
        (!words ||
          `${animalName(a)} ${a.tag_no ?? ''} ${a.breed ?? ''} ${shownName(a.breed ?? '')}`
            .toLowerCase()
            .includes(words)),
    );
  }, [animals.rows, search, species, status, animalName]);

  const open = useCallback((id: string) => nav.navigate('AnimalDetail', { id }), [nav]);
  const add = () => nav.navigate('AnimalForm');
  const none = !animals.rows.length;
  const clear = () => {
    setSearch('');
    setSpecies('all');
    setStatus('any');
  };

  return (
    <Screen
      tab
      scroll={false}
      testID="animals-screen"
      title={t('tabs.animals')}
      headerRight={
        <HeaderButton icon="menu" label={t('more.title')} onPress={() => nav.navigate('More')} />
      }
      footer={
        none ? null : (
          <AppButton testID="add-animal" icon="plus" label={t('animals.add')} onPress={add} />
        )
      }
    >
      <FlatList
        data={shown}
        keyExtractor={a => a.id}
        contentContainerStyle={listContent}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          none ? undefined : (
            <Stack gap="md">
              <AppButton
                testID="open-vaccination"
                variant="secondary"
                icon="needle"
                label={t('vaccine.title')}
                onPress={() => nav.navigate('Vaccination')}
              />
              <SearchBar value={search} onChange={setSearch} placeholder={t('animals.search')} />
              <ChipGroup
                scroll
                options={[
                  { value: 'all', label: t('common.all') },
                  ...SPECIES.map(s => ({ value: s, label: t(`species.${s}`) })),
                ]}
                selected={[species]}
                onPress={setSpecies}
              />
              <ChipGroup
                scroll
                options={[
                  { value: 'any', label: t('animals.anyStatus') },
                  ...FARM_STATUSES.map(s => ({ value: s, label: t(`status.${s}`) })),
                  { value: 'gone', label: t('animals.gone') },
                ]}
                selected={[status]}
                onPress={setStatus}
              />
              <AppText variant="caption">{t('animals.count', { n: shown.length })}</AppText>
            </Stack>
          )
        }
        ListEmptyComponent={
          animals.query.isPending || animals.query.isError ? (
            <QueryBoundary queries={[animals.query]}>{null}</QueryBoundary>
          ) : none ? (
            <EmptyState
              art="animals"
              text={t('animals.empty')}
              action={t('animals.add')}
              actionIcon="plus"
              onAction={add}
            />
          ) : (
            <EmptyState
              art="animals"
              text={t('common.noMatch')}
              action={t('common.showAll')}
              onAction={clear}
            />
          )
        }
        renderItem={({ item }) => (
          <AnimalCard
            animal={item}
            name={animalName(item)}
            milk={todayMilk.get(item.id)}
            onPress={open}
          />
        )}
      />
    </Screen>
  );
}

const AnimalCard = memo(function AnimalCardView({
  animal,
  name,
  milk,
  onPress,
}: {
  animal: Animal;
  name: string;
  milk?: number;
  onPress: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Card
      testID={`animal-${animal.id}`}
      accessibilityLabel={`${name}, ${t(`species.${animal.species}`)}, ${t(
        `status.${animal.status}`,
      )}`}
      onPress={() => onPress(animal.id)}
    >
      <Row gap="md">
        <AnimalAvatar species={animal.species} photo={animal.photo_url} size={72} />
        <Stack flex gap="xs">
          <Row between>
            <AppText variant="heading">{name}</AppText>
            {milk ? <AppText variant="heading">{litres(milk)}</AppText> : null}
          </Row>
          <Row between top>
            <AppText variant="caption" style={styles.flex}>
              {[
                (animal.breed && shownName(animal.breed)) || t(`species.${animal.species}`),
                animal.tag_no && t('animals.tag', { tag: animal.tag_no }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
            {milk ? <AppText variant="caption">{t('animals.milkToday')}</AppText> : null}
          </Row>
          <StatusChip status={animal.status} />
        </Stack>
      </Row>
    </Card>
  );
});

const styles = StyleSheet.create({ flex: { flex: 1 } });
