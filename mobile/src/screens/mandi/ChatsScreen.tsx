import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  Card,
  EmptyState,
  listContent,
  ListItem,
  QueryBoundary,
  Screen,
  SpeciesIcon,
  Tag,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useRows } from '@/repositories/hooks';
import { inr } from '@/utils/format';

export function ChatsScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const chats = useRows('chats');
  const messages = useRows('messages');
  const listings = useRows('listings').rows;
  return (
    <Screen title={t('chat.title')} scroll={false} testID="chats-screen">
      <FlatList
        data={chats.rows}
        keyExtractor={c => c.id}
        contentContainerStyle={listContent}
        ListEmptyComponent={
          <QueryBoundary queries={[chats.query, messages.query]}>
            <EmptyState
              art="chat"
              text={t('chat.empty')}
              action={t('chat.seeAnimals')}
              onAction={() => nav.navigate('Tabs', { screen: 'Mandi' })}
            />
          </QueryBoundary>
        }
        renderItem={({ item }) => {
          const last = messages.rows.filter(m => m.chat_id === item.id).at(-1);
          const listing = listings.find(l => l.id === item.listing_id);
          return (
            <Card>
              <ListItem
                testID={`chat-${item.id}`}
                left={listing ? <SpeciesIcon species={listing.species} size={48} /> : undefined}
                title={item.person_name}
                subtitle={[
                  listing && `${listing.breed ?? ''} ${inr(listing.price)}`.trim(),
                  last?.text,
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
          );
        }}
      />
    </Screen>
  );
}
