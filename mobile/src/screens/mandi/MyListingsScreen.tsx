import { useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { sellListing, setListingStatus, type ListingStatus, type MyListing } from '@/api/mandi';
import {
  AppButton,
  AppText,
  ChipGroup,
  ConfirmSheet,
  EmptyState,
  listContent,
  Notice,
  NumberField,
  QueryBoundary,
  Row,
  Screen,
  SegmentedToggle,
  showToast,
  Stack,
  Tag,
} from '@/components';
import { refreshMandi, useChats, useMyListings } from '@/mandi/hooks';
import { sellAnimal } from '@/mandi/sale';
import { useNav } from '@/navigation/useNav';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import { spacing } from '@/theme';
import { isActive } from '@/utils/animals';
import { today } from '@/utils/date';
import { toNumber, toText } from '@/utils/numberInput';
import { ListingCard } from './ListingCard';

const NOBODY = 'nobody';
type Asking = { listing: MyListing; to: 'sold' | 'removed' | 'give' };

export function MyListingsScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const animalName = useAnimalName();
  const query = useMyListings();
  const chats = useChats().data?.chats ?? [];
  const animals = useRows('animals').rows;
  const reminders = useRows('reminders').rows;
  const [status, setStatus] = useState<ListingStatus>('active');
  const [asking, setAsking] = useState<Asking | null>(null);
  const [price, setPrice] = useState('');
  const [buyer, setBuyer] = useState(NOBODY);
  const [busy, setBusy] = useState(false);
  const shown = (query.data?.listings ?? []).filter(l => l.status === status);
  const animalOf = (l: MyListing) => animals.find(a => a.id === l.animal_id);
  const buyersOf = (l: MyListing) => chats.filter(c => c.as === 'seller' && c.listing.id === l.id);

  const ask = (listing: MyListing, to: Asking['to']) => {
    setPrice(toText(listing.price));
    setBuyer((to === 'give' && buyersOf(listing)[0]?.id) || NOBODY);
    setAsking({ listing, to });
  };
  /** One change on the server. Returns if it worked. */
  const change = async (work: () => Promise<void>, done: string): Promise<boolean> => {
    setBusy(true);
    try {
      await work();
      showToast({ message: done, tone: 'success' });
      return true;
    } catch (err) {
      const code = apiErrorCode(err);
      showToast({
        message: t(
          code === 'network'
            ? 'mandi.needInternet'
            : code === 'animal_not_found'
            ? 'sell.err_animal_not_found'
            : code === 'already_listed'
            ? 'sell.err_already_listed'
            : 'common.error',
        ),
        tone: 'danger',
      });
      return false;
    } finally {
      setBusy(false);
      void refreshMandi();
    }
  };

  const confirm = async () => {
    if (!asking) return;
    const { listing, to } = asking;
    if (to === 'removed') {
      await change(() => setListingStatus(listing.id, 'removed'), t('mandi.removed'));
      return;
    }
    const amount = toNumber(price) || listing.price;
    const sale = { price: amount, chat_id: buyer === NOBODY ? null : buyer };
    const ok = await change(
      () => sellListing(listing.id, sale),
      t(to === 'give' ? 'mandi.given' : 'mandi.markedSold'),
    );
    // Sold here means sold on the farm and in the money list too, but only once.
    const animal = animalOf(listing);
    if (ok && to === 'sold' && animal && isActive(animal)) {
      await commit(sellAnimal(animal, amount, reminders, animalName(animal), today()));
    }
  };

  const buyers = asking ? buyersOf(asking.listing) : [];
  const buyerName = buyers.find(b => b.id === buyer)?.person_name;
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
          <Stack gap="md">
            <SegmentedToggle
              options={(['active', 'sold', 'removed'] as const).map(s => ({
                value: s,
                label: t(`listingStatus.${s}`),
              }))}
              value={status}
              onChange={setStatus}
            />
            {query.data?.old ? (
              <Notice tone="warning" icon="cloud-off-outline" text={t('mandi.offline')} />
            ) : null}
          </Stack>
        }
        ListEmptyComponent={
          <QueryBoundary queries={[query]}>
            <EmptyState art="mandi" text={t('mandi.noneMine')} />
          </QueryBoundary>
        }
        renderItem={({ item }) => {
          const animal = animalOf(item);
          const canPost = !!animal && isActive(animal) && item.transfer !== 'accepted';
          return (
            <Stack style={styles.item}>
              <ListingCard listing={item} onPress={id => nav.navigate('ListingDetail', { id })} />
              {item.hidden ? (
                <Notice tone="danger" icon="eye-off" text={t('mandi.hidden')} />
              ) : item.tick_lost && item.status === 'active' ? (
                <Notice
                  tone="warning"
                  icon="check-decagram"
                  text={t(`mandi.tick_${item.tick_lost}`)}
                />
              ) : null}
              {item.status === 'active' ? (
                <>
                  {item.asked_type === 'general' ? (
                    <AppButton
                      compact
                      testID={`upgrade-${item.id}`}
                      icon="check-decagram"
                      label={t('mandi.upgrade')}
                      onPress={() => nav.navigate('CreateListing', { listingId: item.id })}
                    />
                  ) : null}
                  <Row wrap>
                    <AppButton
                      flex
                      compact
                      testID={`sold-${item.id}`}
                      variant="secondary"
                      label={t('mandi.markSold')}
                      disabled={busy}
                      onPress={() => ask(item, 'sold')}
                    />
                    <AppButton
                      flex
                      compact
                      testID={`edit-${item.id}`}
                      variant="secondary"
                      label={t('common.edit')}
                      onPress={() => nav.navigate('CreateListing', { listingId: item.id })}
                    />
                  </Row>
                  <AppButton
                    compact
                    variant="text"
                    label={t('mandi.remove')}
                    disabled={busy}
                    onPress={() => ask(item, 'removed')}
                  />
                </>
              ) : (
                <>
                  {item.transfer ? (
                    <Tag
                      icon="file-document-outline"
                      label={t(`mandi.transfer_${item.transfer}`)}
                    />
                  ) : null}
                  {item.status === 'sold' &&
                  item.transfer !== 'accepted' &&
                  item.transfer !== 'offered' &&
                  buyersOf(item).length ? (
                    <AppButton
                      compact
                      testID={`give-${item.id}`}
                      icon="file-document-outline"
                      label={t('mandi.giveRecord')}
                      disabled={busy}
                      onPress={() => ask(item, 'give')}
                    />
                  ) : null}
                  {canPost ? (
                    <AppButton
                      compact
                      testID={`again-${item.id}`}
                      variant="secondary"
                      label={t('mandi.postAgain')}
                      disabled={busy}
                      onPress={() =>
                        change(() => setListingStatus(item.id, 'active'), t('sell.published'))
                      }
                    />
                  ) : null}
                </>
              )}
            </Stack>
          );
        }}
      />
      <ConfirmSheet
        visible={!!asking}
        onClose={() => setAsking(null)}
        danger={asking?.to === 'removed'}
        title={t(
          asking?.to === 'removed'
            ? 'mandi.askRemove'
            : asking?.to === 'give'
            ? 'mandi.giveTitle'
            : 'mandi.askSold',
        )}
        message={t(
          asking?.to === 'removed'
            ? 'mandi.removeText'
            : asking?.to === 'give'
            ? 'mandi.giveText'
            : 'mandi.soldText',
        )}
        confirmLabel={t(
          asking?.to === 'removed'
            ? 'mandi.remove'
            : asking?.to === 'give'
            ? 'mandi.giveConfirm'
            : 'mandi.markSold',
        )}
        onConfirm={() => confirm()}
      >
        {asking?.to === 'sold' ? (
          <NumberField
            testID="sold-price"
            label={t('mandi.soldPrice')}
            prefix="₹"
            value={price}
            onChange={setPrice}
          />
        ) : null}
        {asking && asking.to !== 'removed' && buyers.length ? (
          <ChipGroup
            label={t('mandi.whoBought')}
            options={[
              ...buyers.map(b => ({ value: b.id, label: b.person_name })),
              ...(asking.to === 'sold' ? [{ value: NOBODY, label: t('mandi.someoneElse') }] : []),
            ]}
            selected={[buyer]}
            onPress={setBuyer}
          />
        ) : null}
        {asking?.to === 'sold' && buyerName ? (
          <AppText variant="caption">{t('mandi.handOver', { name: buyerName })}</AppText>
        ) : null}
      </ConfirmSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({ item: { marginBottom: spacing.md } });
