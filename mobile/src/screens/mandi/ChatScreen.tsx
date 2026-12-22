import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppText,
  ChipGroup,
  EmptyState,
  Icon,
  ListItem,
  listContent,
  Row,
  Screen,
  SpeciesIcon,
  Stack,
  useFontFamily,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update } from '@/repositories/types';
import { colors, fontSizes, MAX_FONT_SCALE, radius, spacing, touch } from '@/theme';
import { inr } from '@/utils/format';

type Props = NativeStackScreenProps<AppStackParamList, 'Chat'>;
const BUYER = ['available', 'finalPrice', 'video', 'visit'] as const;
const SELLER = ['yesAvailable', 'comeSee', 'priceFixed'] as const;

export function ChatScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const fontFamily = useFontFamily();
  const commit = useCommit();
  const chat = useRows('chats').rows.find(c => c.id === route.params.id);
  const all = useRows('messages').rows;
  const listing = useRows('listings').rows.find(l => l.id === chat?.listing_id);
  const [text, setText] = useState('');
  const messages = useMemo(
    () => all.filter(m => m.chat_id === route.params.id).reverse(),
    [all, route.params.id],
  );

  const unread = chat?.unread ?? 0;
  useEffect(() => {
    if (unread) void commit([update('chats', route.params.id, { unread: 0 })]);
  }, [unread, commit, route.params.id]);

  const send = (value: string) => {
    if (!value.trim()) return;
    setText('');
    void commit([insert('messages', { chat_id: route.params.id, mine: true, text: value.trim() })]);
  };
  const quick = listing?.mine ? SELLER : BUYER;

  return (
    <Screen
      title={chat?.person_name ?? t('chat.chat')}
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
            left={<SpeciesIcon species={listing.species} size={44} />}
            title={[listing.breed, t(`species.${listing.species}`)].filter(Boolean).join(' ')}
            subtitle={listing.location ?? undefined}
            value={inr(listing.price)}
            onPress={() => navigation.navigate('ListingDetail', { id: listing.id })}
          />
        </View>
      ) : null}
      {messages.length ? (
        <FlatList
          inverted
          data={messages}
          keyExtractor={m => m.id}
          contentContainerStyle={listContent}
          renderItem={({ item }) => (
            <View style={[styles.bubble, item.mine ? styles.mine : styles.theirs]}>
              <AppText color={item.mine ? 'onDark' : 'textPrimary'}>{item.text}</AppText>
            </View>
          )}
        />
      ) : (
        <View style={styles.flex}>
          <EmptyState art="chat" text={t('chat.start')} />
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
  bubble: { maxWidth: '82%', padding: spacing.md, borderRadius: radius.lg },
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
