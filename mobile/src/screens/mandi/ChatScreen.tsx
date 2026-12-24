import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { sendMessage } from '@/api/mandi';
import {
  AppText,
  ChipGroup,
  EmptyState,
  Icon,
  ListItem,
  listContent,
  Notice,
  QueryBoundary,
  Row,
  Screen,
  showToast,
  Stack,
  useFontFamily,
} from '@/components';
import { refreshChats, useChats, useListing, useMessages } from '@/mandi/hooks';
import type { AppStackParamList } from '@/navigation/types';
import { colors, fontSizes, MAX_FONT_SCALE, radius, spacing, touch } from '@/theme';
import { inr } from '@/utils/format';
import { newId } from '@/utils/id';
import { ListingThumb, placeOf, useListingName } from './ListingCard';

type Props = NativeStackScreenProps<AppStackParamList, 'Chat'>;
const BUYER = ['available', 'finalPrice', 'video', 'visit'] as const;
const SELLER = ['yesAvailable', 'comeSee', 'priceFixed'] as const;

/** Written here, but not seen on the server yet. */
interface Outgoing {
  id: string;
  text: string;
  failed: boolean;
}

export function ChatScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const fontFamily = useFontFamily();
  const nameOf = useListingName();
  const { params } = route;
  // A chat starts with the first message; until then there is only the listing.
  const [chatId, setChatId] = useState('id' in params ? params.id : undefined);
  const chat = useChats().data?.chats.find(c => c.id === chatId);
  const fetched = useListing('listingId' in params ? params.listingId : undefined).data;
  const listing = chat?.listing ?? fetched;
  const query = useMessages(chatId);
  const [text, setText] = useState('');
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const received = query.data?.messages ?? [];
  const there = new Set(received.map(m => m.id));
  const messages = [
    ...outgoing.filter(o => !there.has(o.id)).reverse(),
    ...received.map(m => ({ ...m, failed: false })),
  ];

  // Opening the messages marks them as read on the server, so the counts change.
  const newest = received[0]?.id;
  useEffect(() => {
    if (newest) void refreshChats();
  }, [newest]);

  const deliver = async (m: { id: string; text: string }) => {
    setOutgoing(list => [...list.filter(o => o.id !== m.id), { ...m, failed: false }]);
    try {
      const id = await sendMessage(
        chatId ? { chatId } : { listingId: (params as { listingId: string }).listingId },
        m,
      );
      if (id === chatId) await query.refetch();
      else setChatId(id);
      void refreshChats();
    } catch (err) {
      setOutgoing(list => list.map(o => (o.id === m.id ? { ...o, failed: true } : o)));
      const code = apiErrorCode(err);
      if (code === 'too_many_messages') {
        showToast({ message: t('chat.tooMany'), tone: 'danger' });
      } else if (code === 'not_active') {
        showToast({ message: t('chat.closed'), tone: 'danger' });
      }
    }
  };
  const send = (value: string) => {
    if (!value.trim()) return;
    setText('');
    void deliver({ id: newId(), text: value.trim() });
  };
  const quick = listing?.mine ? SELLER : BUYER;

  return (
    <Screen
      title={chat?.person_name || fetched?.seller_name || t('chat.chat')}
      scroll={false}
      testID="chat-screen"
      footer={
        <Stack>
          <ChipGroup
            scroll
            options={quick.map(q => ({ value: q, label: t(`quick.${q}`) }))}
            selected={[]}
            onPress={q => send(t(`quick.${q}`))}
          />
          <Row>
            <TextInput
              testID="chat-input"
              accessibilityLabel={t('chat.write')}
              placeholder={t('chat.write')}
              placeholderTextColor={colors.textSecondary}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={1000}
              style={[styles.input, { fontFamily }]}
            />
            <Pressable
              testID="chat-send"
              accessibilityRole="button"
              accessibilityLabel={t('chat.send')}
              accessibilityState={{ disabled: !text.trim() }}
              disabled={!text.trim()}
              onPress={() => send(text)}
              style={[styles.send, !text.trim() && styles.sendOff]}
            >
              <Icon
                name="send"
                size={26}
                color={text.trim() ? colors.onPrimary : colors.textSecondary}
              />
              <AppText variant="tiny" color={text.trim() ? 'onPrimary' : 'textSecondary'}>
                {t('chat.send')}
              </AppText>
            </Pressable>
          </Row>
        </Stack>
      }
    >
      {listing ? (
        <View style={styles.listing}>
          <ListItem
            left={<ListingThumb listing={listing} />}
            title={nameOf(listing)}
            subtitle={[listing.status === 'sold' && t('chat.sold'), placeOf(listing)]
              .filter(Boolean)
              .join(' · ')}
            value={inr(listing.price)}
            onPress={() => navigation.navigate('ListingDetail', { id: listing.id })}
          />
        </View>
      ) : null}
      {query.data?.old ? (
        <Notice tone="warning" icon="cloud-off-outline" text={t('mandi.offline')} />
      ) : null}
      {messages.length ? (
        <FlatList
          inverted
          data={messages}
          keyExtractor={m => m.id}
          contentContainerStyle={listContent}
          renderItem={({ item }) => (
            <Pressable
              disabled={!item.failed}
              accessibilityRole={item.failed ? 'button' : 'text'}
              onPress={() => deliver({ id: item.id, text: item.text })}
              style={[styles.bubble, 'mine' in item && !item.mine ? styles.theirs : styles.mine]}
            >
              <AppText color={'mine' in item && !item.mine ? 'textPrimary' : 'onDark'}>
                {item.text}
              </AppText>
              {'mine' in item ? null : (
                <AppText variant="tiny" color="onDark">
                  {t(item.failed ? 'chat.notSent' : 'chat.sending')}
                </AppText>
              )}
            </Pressable>
          )}
        />
      ) : (
        <View style={styles.flex}>
          {chatId ? (
            <QueryBoundary queries={[query]}>{null}</QueryBoundary>
          ) : (
            <EmptyState art="chat" text={t('chat.start')} />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listing: {
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bubble: { maxWidth: '82%', gap: spacing.xs, padding: spacing.md, borderRadius: radius.lg },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.dark },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: touch.button,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    fontSize: fontSizes.md,
    color: colors.textPrimary,
  },
  send: {
    width: 68,
    minHeight: touch.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: colors.primary,
  },
  sendOff: { backgroundColor: colors.neutralTint },
});
