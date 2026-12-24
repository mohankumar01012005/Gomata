import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { REPORT_REASONS, reportListing, type Listing, type ReportReason } from '@/api/mandi';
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
  Photo,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  showToast,
  SpeciesIcon,
  Stack,
  Tag,
  VerifiedBadge,
  VideoPlayer,
} from '@/components';
import { refreshMandi, useListing } from '@/mandi/hooks';
import type { AppStackParamList } from '@/navigation/types';
import { shownHealth } from '@/i18n/names';
import { colors, radius, spacing } from '@/theme';
import { callPhone } from '@/utils/contact';
import { formatDate } from '@/utils/date';
import { inr, litres } from '@/utils/format';
import { MilkYield, PlaceLine, placeOf, useListingName } from './ListingCard';

type Props = NativeStackScreenProps<AppStackParamList, 'ListingDetail'>;

export function ListingDetailScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const nameOf = useListingName();
  const query = useListing(route.params.id);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>('wrongDetails');
  const listing = query.data;
  const gone = apiErrorCode(query.error) === 'not_found';

  const share = (l: Listing) =>
    Share.share({
      message: t('mandi.shareText', { name: nameOf(l), price: inr(l.price), place: placeOf(l) }),
    }).catch(() => showToast({ message: t('common.error'), tone: 'danger' }));
  const report = async () => {
    try {
      await reportListing(route.params.id, reason);
      showToast({ message: t('mandi.reportSent'), tone: 'success' });
      await refreshMandi();
    } catch (err) {
      showToast({
        message: t(apiErrorCode(err) === 'network' ? 'mandi.needInternet' : 'common.error'),
        tone: 'danger',
      });
    }
  };

  return (
    <Screen
      title={listing ? nameOf(listing) : t('tabs.mandi')}
      testID="listing-detail-screen"
      footer={
        !listing || gone ? null : listing.mine ? (
          <AppButton label={t('mandi.mine')} onPress={() => navigation.navigate('MyListings')} />
        ) : (
          <Row wrap>
            {listing.seller_phone && listing.status === 'active' ? (
              <AppButton
                flex
                testID="call-seller"
                icon="phone"
                label={t('common.call')}
                onPress={() => callPhone(listing.seller_phone!)}
              />
            ) : null}
            <AppButton
              flex
              testID="chat-seller"
              variant={listing.seller_phone ? 'secondary' : 'primary'}
              icon="message-text"
              label={t('chat.chat')}
              onPress={() =>
                navigation.navigate(
                  'Chat',
                  listing.chat_id ? { id: listing.chat_id } : { listingId: listing.id },
                )
              }
            />
          </Row>
        )
      }
    >
      {gone ? (
        <EmptyState
          art="mandi"
          text={t('mandi.gone')}
          action={t('common.back')}
          onAction={navigation.goBack}
        />
      ) : (
        <QueryBoundary
          // An older answer is better than an error page.
          queries={[{ ...query, isError: query.isError && !listing, refetch: query.refetch }]}
        >
          {listing ? (
            <>
              {listing.old ? (
                <Notice tone="warning" icon="cloud-off-outline" text={t('mandi.offline')} />
              ) : null}
              <Carousel listing={listing} />
              <Row between wrap>
                <AppText variant="numberLg">{inr(listing.price)}</AppText>
                {listing.status === 'sold' ? <Tag icon="check" label={t('chat.sold')} /> : null}
                {listing.listing_type === 'verified' ? <VerifiedBadge /> : null}
              </Row>
              <MilkYield listing={listing} />
              <Card>
                <ListItem
                  icon="account-circle"
                  title={listing.mine ? t('mandi.you') : listing.seller_name}
                />
                <PlaceLine listing={listing} />
                {listing.mine || listing.seller_phone ? null : (
                  <AppText variant="caption">{t('mandi.noPhone')}</AppText>
                )}
              </Card>

              {listing.proof ? (
                <VerifiedCard listing={listing} proof={listing.proof} />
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
              {listing.mine ? null : listing.reported ? (
                <AppText variant="caption" center>
                  {t('mandi.reported')}
                </AppText>
              ) : (
                <AppButton
                  testID="report"
                  variant="text"
                  icon="flag-outline"
                  label={t('mandi.report')}
                  onPress={() => setReporting(true)}
                />
              )}
            </>
          ) : null}
        </QueryBoundary>
      )}
      <ConfirmSheet
        danger
        visible={reporting}
        onClose={() => setReporting(false)}
        title={t('mandi.report')}
        message={t('mandi.reportText')}
        confirmLabel={t('mandi.reportSend')}
        onConfirm={() => report()}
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
  const slides: { uri: string | null; video?: boolean }[] = [
    ...(listing.photos.length ? listing.photos.map(uri => ({ uri })) : [{ uri: null }]),
    ...(listing.video ? [{ uri: listing.video, video: true }] : []),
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
            {s.uri && s.video ? (
              <VideoPlayer uri={s.uri} label={t('mandi.milkingVideo')} />
            ) : s.uri ? (
              <Photo uri={s.uri} style={styles.image} />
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

function VerifiedCard({
  listing,
  proof,
}: {
  listing: Listing;
  proof: NonNullable<Listing['proof']>;
}) {
  const { t } = useTranslation();
  const average = litres(proof.average);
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
        data={proof.daily.map((value, i) => ({ label: String(i + 1), value }))}
        format={litres}
        summary={t('mandi.chartSummary', { average })}
      />
      <AppText variant="caption">{t('mandi.chartDays')}</AppText>
      {proof.tracked_since ? (
        <Tag
          icon="calendar-check"
          label={t('mandi.trackedSince', { date: formatDate(proof.tracked_since) })}
        />
      ) : null}
      {proof.vaccinations.length ? (
        <Tag
          icon="needle"
          label={t('mandi.vaccinated', { names: proof.vaccinations.map(shownHealth).join(', ') })}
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
    top: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.dark,
  },
});
