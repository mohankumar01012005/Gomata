import { useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  ConfirmSheet,
  EmptyState,
  listContent,
  QueryBoundary,
  Row,
  Screen,
  SegmentedToggle,
  Stack,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Change, type Listing } from '@/repositories/types';
import { spacing } from '@/theme';
import { today } from '@/utils/date';
import { inr } from '@/utils/format';
import { ListingCard } from './ListingCard';

export function MyListingsScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const { rows, query } = useRows('listings');
  const animals = useRows('animals').rows;
  const [status, setStatus] = useState<Listing['status']>('active');
  const [asking, setAsking] = useState<{ listing: Listing; to: 'sold' | 'removed' } | null>(null);
  const shown = rows.filter(l => l.mine && l.status === status);

  const confirm = () => {
    if (!asking) return;
    const { listing, to } = asking;
    const changes: Change[] = [update('listings', listing.id, { status: to })];
    // Sold here means sold on the farm and in the money list too.
    if (to === 'sold') {
      // A listing can point at an animal that is not on this farm (sample data).
      const animal = animals.find(a => a.id === listing.animal_id);
      if (animal) changes.push(update('animals', animal.id, { status: 'sold' }));
      changes.push(
        insert('transactions', {
          type: 'income',
          category: 'animal_sale',
          amount: listing.price,
          date: today(),
          animal_id: animal?.id ?? null,
          note: null,
        }),
      );
    }
    void commit(changes, t(to === 'sold' ? 'mandi.markedSold' : 'mandi.removed'));
  };

  return (
    <Screen
      title={t('mandi.mine')}
      scroll={false}
      testID="my-listings-screen"
      footer={
        <AppButton
          icon="plus"
          label={t('mandi.sell')}
          onPress={() => nav.navigate('CreateListing')}
        />
      }
    >
      <FlatList
        data={shown}
        keyExtractor={l => l.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <SegmentedToggle
            options={(['active', 'sold', 'removed'] as const).map(s => ({
              value: s,
              label: t(`listingStatus.${s}`),
            }))}
            value={status}
            onChange={setStatus}
          />
        }
        ListEmptyComponent={
          <QueryBoundary queries={[query]}>
            <EmptyState art="mandi" text={t('mandi.noneMine')} />
          </QueryBoundary>
        }
        renderItem={({ item }) => (
          <Stack style={styles.item}>
            <ListingCard listing={item} onPress={id => nav.navigate('ListingDetail', { id })} />
            {item.status === 'active' ? (
              <>
                {item.listing_type === 'general' ? (
                  <AppButton
                    compact
                    icon="check-decagram"
                    label={t('mandi.upgrade')}
                    onPress={() => nav.navigate('CreateListing', { listingId: item.id })}
                  />
                ) : null}
                <Row wrap>
                  <AppButton
                    flex
                    compact
                    variant="secondary"
                    label={t('mandi.markSold')}
                    onPress={() => setAsking({ listing: item, to: 'sold' })}
                  />
                  <AppButton
                    flex
                    compact
                    variant="secondary"
                    label={t('common.edit')}
                    onPress={() => nav.navigate('CreateListing', { listingId: item.id })}
                  />
                </Row>
                <AppButton
                  compact
                  variant="text"
                  label={t('mandi.remove')}
                  onPress={() => setAsking({ listing: item, to: 'removed' })}
                />
              </>
            ) : item.status === 'removed' ? (
              <AppButton
                compact
                variant="secondary"
                label={t('mandi.postAgain')}
                onPress={() =>
                  commit([update('listings', item.id, { status: 'active' })], t('sell.published'))
                }
              />
            ) : null}
          </Stack>
        )}
      />
      <ConfirmSheet
        visible={!!asking}
        onClose={() => setAsking(null)}
        danger={asking?.to === 'removed'}
        title={t(asking?.to === 'removed' ? 'mandi.askRemove' : 'mandi.askSold')}
        message={
          asking?.to === 'removed'
            ? t('mandi.removeText')
            : t('mandi.soldText', { price: inr(asking?.listing.price ?? 0) })
        }
        confirmLabel={t(asking?.to === 'removed' ? 'mandi.remove' : 'mandi.markSold')}
        onConfirm={confirm}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ item: { marginBottom: spacing.md } });
