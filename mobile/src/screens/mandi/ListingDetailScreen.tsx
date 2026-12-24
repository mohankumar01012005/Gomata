import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Image, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BarChart,
  Card,
  ChipGroup,
  ConfirmSheet,
  Divider,
  EmptyState,
  Icon,
  ListItem,
  Notice,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  showToast,
  SpeciesIcon,
  Stack,
  Tag,
  VerifiedBadge,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, type Listing } from '@/repositories/types';
import { colors, radius, spacing } from '@/theme';
import { callPhone } from '@/utils/contact';
import { formatDate } from '@/utils/date';
import { inr, litres } from '@/utils/format';
import { newId } from '@/utils/id';
import { MilkYield } from './ListingCard';

type Props = NativeStackScreenProps<AppStackParamList, 'ListingDetail'>;
const REPORT_REASONS = ['wrongDetails', 'notReal', 'askedMoney', 'other'] as const;

export function ListingDetailScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const listings = useRows('listings');
  const chats = useRows('chats');
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number]>('wrongDetails');
  const listing = listings.rows.find(l => l.id === route.params.id);

  const openChat = async (l: Listing) => {
    const old = chats.rows.find(c => c.listing_id === l.id);
    if (old) return navigation.navigate('Chat', { id: old.id });
    const id = newId();
    if (
      await commit([
        insert('chats', { id, listing_id: l.id, person_name: l.seller_name, unread: 0 }),
      ])
    ) {
      navigation.navigate('Chat', { id });
    }
  };
  const share = (l: Listing) =>
    Share.share({
      message: t('mandi.shareText', {
        name: [l.breed, t(`species.${l.species}`)].filter(Boolean).join(' '),
        price: inr(l.price),
        place: l.location ?? '',
      }),
    }).catch(() => showToast({ message: t('common.error'), tone: 'danger' }));

  const name = listing
    ? [listing.breed, t(`species.${listing.species}`)].filter(Boolean).join(' ')
    : t('tabs.mandi');
  return (
    <Screen
      title={name}
      testID="listing-detail-screen"
      footer={
        listing && !listing.mine ? (
          <Row wrap>
            <AppButton
              flex
              icon="phone"
              label={t('common.call')}
              onPress={() => callPhone(listing.seller_phone)}
            />
            <AppButton
              flex
              testID="chat-seller"
              variant="secondary"
              icon="message-text"
              label={t('chat.chat')}
              onPress={() => openChat(listing)}
            />
          </Row>
        ) : listing ? (
          <AppButton label={t('mandi.mine')} onPress={() => navigation.navigate('MyListings')} />
        ) : null
      }
    >
      <QueryBoundary queries={[listings.query, chats.query]}>
        {listing ? (
          <>
            <Carousel listing={listing} />
            <Row between wrap>
              <AppText variant="numberLg">{inr(listing.price)}</AppText>
              {listing.listing_type === 'verified' ? <VerifiedBadge /> : null}
            </Row>
            <MilkYield listing={listing} />
            <Card>
              <ListItem
                icon="account-circle"
                title={listing.mine ? t('mandi.you') : listing.seller_name}
                subtitle={[
                  listing.location,
                  listing.mine ? null : t('mandi.away', { km: listing.distance_km }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            </Card>

            {listing.listing_type === 'verified' ? (
              <VerifiedCard listing={listing} />
            ) : (
              <Notice
                tone="warning"
                icon="alert"
                title={t('mandi.generalTitle')}
                text={t('mandi.generalText')}
              />
            )}

            <SectionHeader title={t('mandi.details')} />
            <Card>
              <Detail label={t('mandi.age')} value={age(listing.age_months, t)} />
              <Divider />
              <Detail
                label={t('mandi.calvings')}
                value={listing.calvings === null ? t('mandi.notGiven') : String(listing.calvings)}
              />
              <Divider />
              <Detail
                label={t('status.pregnant')}
                value={listing.pregnant ? t('common.yes') : t('common.no')}
              />
              {listing.description ? (
                <>
                  <Divider />
                  <AppText>{listing.description}</AppText>
                </>
              ) : null}
            </Card>

            {listing.mine ? null : <BuyerChecklist />}
            <CowNotice species={listing.species} />
            <AppButton
              variant="secondary"
              icon="share-variant"
              label={t('mandi.share')}
              onPress={() => share(listing)}
            />
            {listing.mine ? null : (
              <AppButton
                variant="text"
                icon="flag-outline"
                label={t('mandi.report')}
                onPress={() => setReporting(true)}
              />
            )}
          </>
        ) : (
          <EmptyState
            art="mandi"
            text={t('mandi.gone')}
            action={t('common.back')}
            onAction={navigation.goBack}
          />
        )}
      </QueryBoundary>
      <ConfirmSheet
        danger
        visible={reporting}
        onClose={() => setReporting(false)}
        title={t('mandi.report')}
        message={t('mandi.reportText')}
        confirmLabel={t('mandi.reportSend')}
        onConfirm={() => showToast({ message: t('mandi.reportSoon') })}
      >
        <ChipGroup
          options={REPORT_REASONS.map(r => ({ value: r, label: t(`report.${r}`) }))}
          selected={[reason]}
          onPress={setReason}
        />
      </ConfirmSheet>
    </Screen>
  );
}

const age = (months: number | null, t: TFunction) =>
  months === null
    ? t('mandi.notGiven')
    : months < 12
    ? t('common.ageMonths', { months })
    : t('common.ageYears', { years: Math.floor(months / 12), months: months % 12 });

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <Row between top>
      <AppText color="textSecondary" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bold">{value}</AppText>
    </Row>
  );
}

/** Swipe through photos; the milking video comes last. */
function Carousel({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const width = useWindowDimensions().width - spacing.md * 2;
  const [page, setPage] = useState(0);
  const slides = [
    ...(listing.photos.length ? listing.photos : [null]),
    ...(listing.video ? ['video'] : []),
  ];
  return (
    <View>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={e => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={styles.carousel}
      >
        {slides.map((s, i) => (
          <View key={i} style={[styles.slide, { width }]}>
            {s === 'video' ? (
              <Stack center>
                <Icon name="play-circle" size={72} color={colors.primary} />
                <AppText variant="bold">{t('mandi.milkingVideo')}</AppText>
                <AppText variant="caption">{t('mandi.videoSoon')}</AppText>
              </Stack>
            ) : s ? (
              <Image
                source={{ uri: s }}
                style={styles.image}
                resizeMode="cover"
                resizeMethod="resize"
              />
            ) : (
              <SpeciesIcon species={listing.species} size={170} />
            )}
          </View>
        ))}
      </ScrollView>
      {slides.length > 1 ? (
        <View style={styles.counter}>
          <AppText variant="tiny" color="onDark">
            {page + 1} / {slides.length}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function VerifiedCard({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const average = litres(listing.milk_per_day ?? 0);
  return (
    <Card testID="verified-card">
      <Row gap="xs">
        <Icon name="check-decagram" size={28} color={colors.positive} />
        <AppText variant="subheading" color="positive" style={styles.flex}>
          {t('mandi.verifiedTitle')}
        </AppText>
      </Row>
      <Stack gap="xs">
        <AppText variant="number">{average}</AppText>
        <AppText>{t('mandi.verifiedAverage')}</AppText>
      </Stack>
      <BarChart
        data={listing.daily_milk.map((value, i) => ({ label: String(i + 1), value }))}
        format={litres}
        summary={t('mandi.chartSummary', { average })}
      />
      <AppText variant="caption">{t('mandi.chartDays')}</AppText>
      {listing.tracked_since ? (
        <Tag
          icon="calendar-check"
          label={t('mandi.trackedSince', { date: formatDate(listing.tracked_since) })}
        />
      ) : null}
      {listing.vaccinations.length ? (
        <Tag
          icon="needle"
          label={t('mandi.vaccinated', { names: listing.vaccinations.join(', ') })}
        />
      ) : null}
      {listing.last_calving ? (
        <Tag
          icon="baby-carriage"
          label={t('mandi.lastCalving', { date: formatDate(listing.last_calving) })}
        />
      ) : null}
    </Card>
  );
}

function BuyerChecklist() {
  const { t } = useTranslation();
  const [done, setDone] = useState<string[]>([]);
  const items = ['milking', 'teats', 'teeth', 'walk', 'papers', 'advance'] as const;
  return (
    <>
      <SectionHeader title={t('buyer.title')} />
      <Card>
        <AppText variant="caption">{t('buyer.hint')}</AppText>
        <ChipGroup
          options={items.map(i => ({
            value: i,
            label: t(`buyer.${i}`),
            icon: done.includes(i) ? 'checkbox-marked' : 'checkbox-blank-outline',
          }))}
          selected={done}
          onPress={i => setDone(d => (d.includes(i) ? d.filter(x => x !== i) : [...d, i]))}
        />
      </Card>
    </>
  );
}

/** Cattle are sold for dairy and breeding only. */
export function CowNotice({ species }: { species: Listing['species'] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (species !== 'cow') return null;
  return (
    <>
      <Card>
        <AppText>{t('mandi.cowNotice')}</AppText>
        <AppButton
          compact
          variant="text"
          icon="information-outline"
          label={t('common.learnMore')}
          onPress={() => setOpen(true)}
        />
      </Card>
      <ConfirmSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('mandi.cowTitle')}
        message={t('mandi.cowInfo')}
        confirmLabel={t('common.ok')}
        onConfirm={() => undefined}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  carousel: { borderRadius: radius.lg, backgroundColor: colors.brandTint },
  slide: { height: 240, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
  counter: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.dark,
  },
});
