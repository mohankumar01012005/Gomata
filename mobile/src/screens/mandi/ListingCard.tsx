import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ListingCardData } from '@/api/mandi';
import {
  AppText,
  Card,
  Icon,
  Photo,
  Row,
  SpeciesIcon,
  Stack,
  Tag,
  VerifiedBadge,
} from '@/components';
import { shownName } from '@/i18n/names';
import { colors, radius } from '@/theme';
import { inr, litres } from '@/utils/format';

/** "Sahiwal Cow" */
export function useListingName() {
  const { t } = useTranslation();
  return (l: Pick<ListingCardData, 'breed' | 'species'>) =>
    [l.breed && shownName(l.breed), t(`species.${l.species}`)].filter(Boolean).join(' ');
}

export const placeOf = (l: Pick<ListingCardData, 'location' | 'district'>): string =>
  [...new Set([l.location, l.district])].filter(Boolean).join(', ');

/** "Taraori, Karnal · In your district" */
export function PlaceLine({ listing }: { listing: ListingCardData }) {
  const { t } = useTranslation();
  const near =
    listing.mine || !listing.near
      ? null
      : t(listing.near === 'village' ? 'mandi.sameVillage' : 'mandi.sameDistrict');
  return (
    <Row gap="xs">
      <Icon name="map-marker" size={20} color={colors.textSecondary} />
      <AppText variant="caption" style={styles.shrink}>
        {[placeOf(listing), near].filter(Boolean).join(' · ')}
      </AppText>
    </Row>
  );
}

export function MilkYield({ listing }: { listing: ListingCardData }) {
  const { t } = useTranslation();
  if (!listing.milk_per_day) return null;
  const verified = listing.listing_type === 'verified';
  return (
    <Row gap="xs">
      <Icon
        name={verified ? 'check-decagram' : 'water'}
        size={22}
        color={verified ? colors.positive : colors.textSecondary}
      />
      <AppText variant="bold" color={verified ? 'positive' : 'textPrimary'} style={styles.shrink}>
        {t(verified ? 'mandi.verifiedMilk' : 'mandi.sellerSaysMilk', {
          litres: litres(listing.milk_per_day),
        })}
      </AppText>
    </Row>
  );
}

/** Small picture for chats and offers. */
export function ListingThumb({ listing }: { listing: ListingCardData }) {
  return (
    <View style={styles.thumb}>
      {listing.photo ? (
        <Photo uri={listing.photo} style={styles.image} />
      ) : (
        <SpeciesIcon species={listing.species} size={44} />
      )}
    </View>
  );
}

export const ListingCard = memo(function ListingCardView({
  listing,
  onPress,
}: {
  listing: ListingCardData;
  onPress?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const verified = listing.listing_type === 'verified';
  const name = useListingName()(listing);
  return (
    <Card
      testID={`listing-${listing.id}`}
      accessibilityLabel={`${name}, ${inr(listing.price)}, ${
        verified ? t('mandi.verified') : t('mandi.general')
      }, ${placeOf(listing)}`}
      onPress={onPress && (() => onPress(listing.id))}
    >
      <View style={styles.photo}>
        {listing.photo ? (
          <Photo uri={listing.photo} style={styles.image} />
        ) : (
          <SpeciesIcon species={listing.species} size={112} />
        )}
      </View>
      <Stack gap="xs">
        <Row between wrap>
          <AppText variant="number">{inr(listing.price)}</AppText>
          {verified ? <VerifiedBadge /> : null}
        </Row>
        <Row wrap>
          <AppText variant="subheading">{name}</AppText>
          {listing.pregnant ? <Tag icon="heart" label={t('status.pregnant')} /> : null}
        </Row>
        <MilkYield listing={listing} />
        <PlaceLine listing={listing} />
      </Stack>
    </Card>
  );
});

const styles = StyleSheet.create({
  photo: {
    height: 160,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  image: { width: '100%', height: '100%' },
  shrink: { flexShrink: 1 },
});
