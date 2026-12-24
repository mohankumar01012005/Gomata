import { useState } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { acceptRecord, declineRecord, type Offer } from '@/api/mandi';
import {
  AppButton,
  AppText,
  Card,
  EmptyState,
  listContent,
  ListItem,
  Notice,
  QueryBoundary,
  Row,
  Screen,
  showToast,
  Stack,
  Tag,
} from '@/components';
import { refreshMandi, useChats } from '@/mandi/hooks';
import { takeOver } from '@/mandi/sale';
import { useNav } from '@/navigation/useNav';
import { useCommit } from '@/repositories/hooks';
import { today } from '@/utils/date';
import { inr } from '@/utils/format';
import { takenOverId } from '@/utils/id';
import { ListingThumb, useListingName } from './ListingCard';

export function ChatsScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const nameOf = useListingName();
  const query = useChats();
  const { chats = [], offers = [], old } = query.data ?? {};
  return (
    <Screen title={t('chat.title')} scroll={false} testID="chats-screen">
      <FlatList
        data={chats}
        keyExtractor={c => c.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          old || offers.length ? (
            <Stack gap="md">
              {old ? (
                <Notice tone="warning" icon="cloud-off-outline" text={t('mandi.offline')} />
              ) : null}
              {offers.map(o => (
                <OfferCard key={o.id} offer={o} />
              ))}
            </Stack>
          ) : undefined
        }
        ListEmptyComponent={
          <QueryBoundary queries={[query]}>
            {offers.length ? null : (
              <EmptyState
                art="chat"
                text={t('chat.empty')}
                action={t('chat.seeAnimals')}
                onAction={() => nav.navigate('Tabs', { screen: 'Mandi' })}
              />
            )}
          </QueryBoundary>
        }
        renderItem={({ item }) => (
          <Card>
            <ListItem
              testID={`chat-${item.id}`}
              left={<ListingThumb listing={item.listing} />}
              title={item.person_name}
              subtitle={[
                [
                  nameOf(item.listing),
                  inr(item.listing.price),
                  item.listing.status === 'sold' && t('chat.sold'),
                ]
                  .filter(Boolean)
                  .join(' · '),
                item.last,
              ]
                .filter(Boolean)
                .join('\n')}
              right={
                item.unread ? (
                  <Tag icon="message" tone="brand" label={t('chat.new', { n: item.unread })} />
                ) : undefined
              }
              onPress={() => nav.navigate('Chat', { id: item.id })}
            />
          </Card>
        )}
      />
    </Screen>
  );
}

/** The seller hands over the record of the animal we bought. */
function OfferCard({ offer }: { offer: Offer }) {
  const { t } = useTranslation();
  const nav = useNav();
  const commit = useCommit();
  const nameOf = useListingName();
  const [busy, setBusy] = useState(false);

  const answer = async (take: boolean) => {
    setBusy(true);
    try {
      if (take) {
        const record = await acceptRecord(offer.id);
        // If saving fails here, the offer must stay: the server gives the record again.
        if (!(await commit(takeOver(record, today())))) return;
        showToast({ message: t('chat.taken'), tone: 'success' });
        nav.navigate('AnimalDetail', { id: takenOverId(record.transfer_id, 'animal') });
      } else {
        await declineRecord(offer.id);
      }
      void refreshMandi();
    } catch (err) {
      const code = apiErrorCode(err);
      showToast({
        message: t(
          code === 'network'
            ? 'mandi.needInternet'
            : code === 'other_farm'
            ? 'chat.otherFarm'
            : 'common.error',
        ),
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card tone="selected" testID={`offer-${offer.id}`}>
      <Row gap="md">
        <ListingThumb listing={offer.listing} />
        <Stack flex gap="xs">
          <AppText variant="subheading">
            {t('chat.offerTitle', { name: offer.seller_name })}
          </AppText>
          <AppText variant="caption">{nameOf(offer.listing)}</AppText>
        </Stack>
      </Row>
      <AppText>{t('chat.offerText', { price: inr(offer.price) })}</AppText>
      <AppButton
        testID="take-record"
        icon="plus"
        label={t('chat.take')}
        loading={busy}
        onPress={() => answer(true)}
      />
      <AppButton
        compact
        variant="text"
        label={t('chat.notMe')}
        disabled={busy}
        onPress={() => answer(false)}
      />
    </Card>
  );
}
