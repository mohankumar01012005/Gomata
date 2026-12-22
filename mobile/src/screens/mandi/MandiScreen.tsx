import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BottomSheet,
  ChipGroup,
  EmptyState,
  HeaderButton,
  Icon,
  listContent,
  QueryBoundary,
  Row,
  Screen,
  SearchBar,
  Stack,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useRows } from '@/repositories/hooks';
import type { Species } from '@/repositories/types';
import { BREEDS, SPECIES } from '@/screens/animals/options';
import { colors, radius, spacing, touch } from '@/theme';
import { groupIndian } from '@/utils/format';
import { ListingCard } from './ListingCard';

type Sort = 'near' | 'new' | 'cheap' | 'costly';
interface Filters {
  breeds: string[];
  maxPrice: number | null;
  maxKm: number | null;
  minMilk: number | null;
  pregnant: 'any' | 'yes' | 'no';
}
const NO_FILTERS: Filters = {
  breeds: [],
  maxPrice: null,
  maxKm: null,
  minMilk: null,
  pregnant: 'any',
};
const PRICES = [25000, 50000, 75000, 100000];
const DISTANCES = [15, 25, 50, 100];
const MILKS = [5, 8, 10, 12];

export function MandiScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const { rows, query } = useRows('listings');
  const chats = useRows('chats').rows;
  const [search, setSearch] = useState('');
  const [species, setSpecies] = useState<Species | 'all'>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('near');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [open, setOpen] = useState(false);
  const active =
    (filters.breeds.length ? 1 : 0) +
    [filters.maxPrice, filters.maxKm, filters.minMilk].filter(Boolean).length +
    (filters.pregnant === 'any' ? 0 : 1);
  const unread = chats.reduce((n, c) => n + c.unread, 0);

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    const f = filters;
    return rows
      .filter(
        l =>
          l.status === 'active' &&
          !l.mine &&
          (species === 'all' || l.species === species) &&
          (!verifiedOnly || l.listing_type === 'verified') &&
          (!f.breeds.length || f.breeds.includes(l.breed ?? '')) &&
          (!f.maxPrice || l.price <= f.maxPrice) &&
          (!f.maxKm || l.distance_km <= f.maxKm) &&
          (!f.minMilk || (l.milk_per_day ?? 0) >= f.minMilk) &&
          (f.pregnant === 'any' || l.pregnant === (f.pregnant === 'yes')) &&
          (!words ||
            `${l.breed} ${t(`species.${l.species}`)} ${l.location}`.toLowerCase().includes(words)),
      )
      .sort((a, b) =>
        sort === 'near'
          ? a.distance_km - b.distance_km
          : sort === 'new'
          ? b.created_at.localeCompare(a.created_at)
          : sort === 'cheap'
          ? a.price - b.price
          : b.price - a.price,
      );
  }, [rows, search, species, verifiedOnly, filters, sort, t]);

  const show = useCallback((id: string) => nav.navigate('ListingDetail', { id }), [nav]);
  const reset = () => {
    setFilters(NO_FILTERS);
    setVerifiedOnly(false);
    setSpecies('all');
    setSearch('');
  };
  const pickSpecies = (s: Species | 'all') => {
    setSpecies(s);
    setFilters(f => ({ ...f, breeds: [] })); // breeds belong to one species
  };
  const speciesOptions = [
    { value: 'all' as const, label: t('common.all') },
    ...SPECIES.map(s => ({ value: s, label: t(`species.${s}`) })),
  ];
  const numberChips = (
    key: 'maxPrice' | 'maxKm' | 'minMilk',
    label: string,
    values: number[],
    text: (n: number) => string,
  ) => (
    <ChipGroup
      label={label}
      options={[
        { value: '0', label: t('mandi.any') },
        ...values.map(v => ({ value: String(v), label: text(v) })),
      ]}
      selected={[String(filters[key] ?? 0)]}
      onPress={v => setFilters(f => ({ ...f, [key]: Number(v) || null }))}
    />
  );

  return (
    <Screen
      tab
      scroll={false}
      testID="mandi-screen"
      title={t('tabs.mandi')}
      headerRight={
        <>
          <HeaderButton
            testID="open-chats"
            icon={unread ? 'message-badge' : 'message-text-outline'}
            label={unread ? t('chat.chatsNew', { n: unread }) : t('chat.title')}
            onPress={() => nav.navigate('Chats')}
          />
          <HeaderButton icon="menu" label={t('more.title')} onPress={() => nav.navigate('More')} />
        </>
      }
      footer={
        <Row wrap>
          <AppButton
            flex
            testID="sell-animal"
            icon="plus"
            label={t('mandi.sell')}
            onPress={() => nav.navigate('CreateListing')}
          />
          <AppButton
            flex
            variant="secondary"
            label={t('mandi.mine')}
            onPress={() => nav.navigate('MyListings')}
          />
        </Row>
      }
    >
      <FlatList
        data={shown}
        keyExtractor={l => l.id}
        contentContainerStyle={listContent}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={4}
        ListHeaderComponent={
          <Stack gap="md">
            <SearchBar value={search} onChange={setSearch} placeholder={t('mandi.search')} />
            <Row style={styles.stretch}>
              <Toggle
                icon="check-decagram"
                label={t('mandi.verifiedOnly')}
                on={verifiedOnly}
                onPress={() => setVerifiedOnly(!verifiedOnly)}
              />
              <Toggle
                icon="tune-variant"
                label={active ? t('mandi.filterCount', { n: active }) : t('mandi.filter')}
                on={active > 0}
                onPress={() => setOpen(true)}
              />
            </Row>
            <ChipGroup scroll options={speciesOptions} selected={[species]} onPress={pickSpecies} />
            <ChipGroup
              scroll
              options={(['near', 'new', 'cheap', 'costly'] as const).map(s => ({
                value: s,
                label: t(`sort.${s}`),
              }))}
              selected={[sort]}
              onPress={setSort}
            />
          </Stack>
        }
        ListEmptyComponent={
          <QueryBoundary queries={[query]}>
            <EmptyState
              art="mandi"
              text={t('mandi.noneFound')}
              action={t('common.showAll')}
              onAction={reset}
            />
          </QueryBoundary>
        }
        renderItem={({ item }) => <ListingCard listing={item} onPress={show} />}
      />
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('mandi.filter')}
        footer={
          <Row wrap>
            <AppButton flex variant="secondary" label={t('common.clear')} onPress={reset} />
            <AppButton
              flex
              label={t('mandi.showN', { n: shown.length })}
              onPress={() => setOpen(false)}
            />
          </Row>
        }
      >
        <ChipGroup
          label={t('mandi.animalType')}
          options={speciesOptions}
          selected={[species]}
          onPress={pickSpecies}
        />
        {species === 'all' ? null : (
          <ChipGroup
            label={t('animalStep.breed')}
            options={BREEDS[species].map(b => ({ value: b, label: b }))}
            selected={filters.breeds}
            onPress={b =>
              setFilters(f => ({
                ...f,
                breeds: f.breeds.includes(b) ? f.breeds.filter(x => x !== b) : [...f.breeds, b],
              }))
            }
          />
        )}
        {numberChips('maxPrice', t('mandi.priceUpTo'), PRICES, n => `₹${groupIndian(n)}`)}
        {numberChips('maxKm', t('mandi.within'), DISTANCES, n => `${n} km`)}
        {numberChips('minMilk', t('mandi.milkAtLeast'), MILKS, n => `${n} L`)}
        <ChipGroup
          label={t('status.pregnant')}
          options={[
            { value: 'any', label: t('mandi.any') },
            { value: 'yes', label: t('common.yes') },
            { value: 'no', label: t('common.no') },
          ]}
          selected={[filters.pregnant]}
          onPress={pregnant => setFilters(f => ({ ...f, pregnant }))}
        />
        <ChipGroup
          label={t('mandi.listingType')}
          options={[
            { value: 'all', label: t('common.all') },
            { value: 'verified', label: t('mandi.verifiedOnly'), icon: 'check-decagram' },
          ]}
          selected={[verifiedOnly ? 'verified' : 'all']}
          onPress={v => setVerifiedOnly(v === 'verified')}
        />
      </BottomSheet>
    </Screen>
  );
}

function Toggle({
  icon,
  label,
  on,
  onPress,
}: {
  icon: 'check-decagram' | 'tune-variant';
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={`toggle-${icon}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.toggle, on && styles.toggleOn]}
    >
      <Icon
        name={icon}
        size={24}
        color={icon === 'check-decagram' ? colors.positive : colors.textPrimary}
      />
      <AppText variant="bold" style={styles.shrink}>
        {label}
      </AppText>
      {on ? <Icon name="check" size={20} color={colors.primaryPressed} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  stretch: { alignItems: 'stretch' },
  toggle: {
    flex: 1,
    minHeight: touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  toggleOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
});
