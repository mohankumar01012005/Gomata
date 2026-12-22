import { memo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Card, Icon, Row, SpeciesIcon, Stack, Tag, VerifiedBadge } from '@/components';
import type { Listing } from '@/repositories/types';
import { colors, radius } from '@/theme';
import { inr, litres } from '@/utils/format';

/** Big photo, or the animal icon when the seller added none. */
export function ListingPhoto({ listing, height = 160 }: { listing: Listing; height?: number }) {
  const uri = listing.photos[0];
  return (
    <View style={[styles.photo, { height }]}>
      {uri ? (
        <Image source={{ uri }} style={styles.image} resizeMode="cover" resizeMethod="resize" />
      ) : (
        <SpeciesIcon species={listing.species} size={height * 0.7} />
      )}
    </View>
  );
}

export function MilkYield({ listing }: { listing: Listing }) {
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

export const ListingCard = memo(function ListingCardView({
  listing,
  onPress,
}: {
  listing: Listing;
  onPress: (id: string) => void;
}) {
  const { t } = useTranslation();
  const verified = listing.listing_type === 'verified';
  const name = [listing.breed, t(`species.${listing.species}`)].filter(Boolean).join(' ');
  return (
    <Card
      testID={`listing-${listing.id}`}
      accessibilityLabel={`${name}, ${inr(listing.price)}, ${
        verified ? t('mandi.verified') : t('mandi.general')
      }`}
      onPress={() => onPress(listing.id)}
    >
      <ListingPhoto listing={listing} />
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
        <Row gap="xs">
          <Icon name="map-marker" size={20} color={colors.textSecondary} />
          <AppText variant="caption" style={styles.shrink}>
            {[listing.location, listing.mine ? null : t('mandi.away', { km: listing.distance_km })]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </Row>
      </Stack>
    </Card>
  );
});

const styles = StyleSheet.create({
  photo: {
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryTint,
  },
  image: { width: '100%', height: '100%' },
  shrink: { flexShrink: 1 },
});
