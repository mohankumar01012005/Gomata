import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import type { BrowseFilters } from '@/api/mandi';
import {
  AppButton,
  AppText,
  BottomSheet,
  ChipGroup,
  EmptyState,
  HeaderButton,
  Icon,
  listContent,
  Notice,
  QueryBoundary,
  Row,
  Screen,
  SearchBar,
  Stack,
} from '@/components';
import { filterCount, NO_FILTERS, useListings, useWaiting } from '@/mandi/hooks';
import { useNav } from '@/navigation/useNav';
import type { Species } from '@/repositories/types';
import { BREEDS, SPECIES } from '@/screens/animals/options';
import { useAppStore } from '@/store/appStore';
import { shownName } from '@/i18n/names';
import { colors, radius, spacing, touch } from '@/theme';
import { groupIndian } from '@/utils/format';
import { ListingCard } from './ListingCard';

const PRICES = [25000, 50000, 75000, 100000];
const MILKS = [5, 8, 10, 12];

const SEARCH_WAIT_MS = 400;

export function MandiScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const waiting = useWaiting();
  const district = useAppStore(s => s.profile.district);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [words, setWords] = useState('');
  const [open, setOpen] = useState(false);
  const query = useListings(filters);
  const set = (patch: Partial<BrowseFilters>) => setFilters(f => ({ ...f, ...patch }));
  const active = filterCount(filters);
  const filtered = active > 0 || !!filters.species || filters.verified || !!filters.search;
  const pages = query.data?.pages ?? [];
  // An animal posted while scrolling moves the others down, so one can come twice.
  const shown = [...new Map(pages.flatMap(p => p.listings).map(l => [l.id, l])).values()];
  const total = pages[0]?.total ?? 0;
  const old = pages.some(p => 'old' in p);

  // Ask the server when the farmer stops typing, not for every letter.
  useEffect(() => {
    const timer = setTimeout(
      () => setFilters(f => (f.search === words.trim() ? f : { ...f, search: words.trim() })),
      SEARCH_WAIT_MS,
    );
    return () => clearTimeout(timer);
  }, [words]);

  // The tab stays open behind the others, so look again when the farmer comes back to it.
  const { refetch } = query;
  const visited = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (visited.current) void refetch();
      visited.current = true;
    }, [refetch]),
  );

  const show = useCallback((id: string) => nav.navigate('ListingDetail', { id }), [nav]);
  const reset = () => {
    setFilters(f => ({ ...NO_FILTERS, sort: f.sort }));
    setWords('');
  };
  const pickSpecies = (s: Species | 'all') => set({ species: s === 'all' ? null : s, breeds: [] }); // breeds belong to one species
  const speciesOptions = [
    { value: 'all' as const, label: t('common.all') },
    ...SPECIES.map(s => ({ value: s, label: t(`species.${s}`) })),
  ];
  const numberChips = (
    key: 'maxPrice' | 'minMilk',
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
      onPress={v => set({ [key]: Number(v) || null })}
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
            icon={waiting ? 'message-badge' : 'message-text-outline'}
            label={waiting ? t('chat.chatsNew', { n: waiting }) : t('chat.title')}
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
            testID="my-listings"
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
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => {
              void query.refetch();
            }}
            colors={[colors.primary]}
          />
        }
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : undefined
        }
        ListHeaderComponent={
          <Stack gap="md">
            <SearchBar value={words} onChange={setWords} placeholder={t('mandi.search')} />
            <Row style={styles.stretch}>
              <Toggle
                icon="check-decagram"
                label={t('mandi.verifiedOnly')}
                on={filters.verified}
                onPress={() => set({ verified: !filters.verified })}
              />
              <Toggle
                icon="tune-variant"
                label={active ? t('mandi.filterCount', { n: active }) : t('mandi.filter')}
                on={active > 0}
                onPress={() => setOpen(true)}
              />
            </Row>
            <ChipGroup
              scroll
              options={speciesOptions}
              selected={[filters.species ?? 'all']}
              onPress={pickSpecies}
            />
            <ChipGroup
              scroll
              options={(['near', 'new', 'cheap', 'costly'] as const).map(s => ({
                value: s,
                label: t(`sort.${s}`),
              }))}
              selected={[filters.sort]}
              onPress={sort => set({ sort })}
            />
            {old ? (
              <Notice tone="warning" icon="cloud-off-outline" text={t('mandi.offline')} />
            ) : filters.sort === 'near' && !district ? (
              <AppText variant="caption">{t('mandi.districtHint')}</AppText>
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          <QueryBoundary queries={[query]}>
            <EmptyState
              art="mandi"
              text={t(filtered ? 'mandi.noneFound' : 'mandi.emptyMarket')}
              action={filtered ? t('common.showAll') : undefined}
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
            <AppButton flex label={t('mandi.showN', { n: total })} onPress={() => setOpen(false)} />
          </Row>
        }
      >
        <ChipGroup
          label={t('mandi.animalType')}
          options={speciesOptions}
          selected={[filters.species ?? 'all']}
          onPress={pickSpecies}
        />
        {filters.species ? (
          <ChipGroup
            label={t('animalStep.breed')}
            options={BREEDS[filters.species].map(b => ({ value: b, label: shownName(b) }))}
            selected={filters.breeds}
            onPress={b =>
              set({
                breeds: filters.breeds.includes(b)
                  ? filters.breeds.filter(x => x !== b)
                  : [...filters.breeds, b],
              })
            }
          />
        ) : null}
        {numberChips('maxPrice', t('mandi.priceUpTo'), PRICES, n => `₹${groupIndian(n)}`)}
        {district ? (
          <ChipGroup
            label={t('mandi.where')}
            options={[
              { value: 'all', label: t('common.all') },
              { value: 'district', label: `${t('mandi.myDistrict')}: ${district}` },
            ]}
            selected={[filters.myDistrict ? 'district' : 'all']}
            onPress={v => set({ myDistrict: v === 'district' })}
          />
        ) : null}
        {numberChips('minMilk', t('mandi.milkAtLeast'), MILKS, n => `${n} L`)}
        <ChipGroup
          label={t('status.pregnant')}
          options={[
            { value: 'any', label: t('mandi.any') },
            { value: 'yes', label: t('common.yes') },
            { value: 'no', label: t('common.no') },
          ]}
          selected={[filters.pregnant]}
          onPress={pregnant => set({ pregnant })}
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
