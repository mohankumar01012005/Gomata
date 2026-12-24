import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  Card,
  EmptyState,
  FormField,
  Icon,
  NumberField,
  PhotoPicker,
  ProgressBar,
  Row,
  Screen,
  Stack,
  StatusChip,
  WaitFor,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, update, type Animal, type Listing } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { colors } from '@/theme';
import { dailyLitres, eligibility, isActive } from '@/utils/animals';
import { expectedCalving } from '@/utils/breeding';
import { addDays, daysBetween, today } from '@/utils/date';
import { nowIso } from '@/utils/id';
import { oneDecimal } from '@/utils/format';
import { toNumber, toText } from '@/utils/numberInput';
import { EligibilityCard } from './EligibilityCard';
import { ListingCard } from './ListingCard';
import { CowNotice } from './ListingDetailScreen';

type Props = NativeStackScreenProps<AppStackParamList, 'CreateListing'>;
const STEPS = ['animal', 'type', 'photos', 'price', 'preview'] as const;
const MIN_PHOTOS = 3;

export function CreateListingScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const animals = useRows('animals');
  const listings = useRows('listings');
  const milk = useRows('milk_entries');
  const health = useRows('health_events');
  const breeding = useRows('breeding_events');
  const old = listings.rows.find(l => l.id === route.params?.listingId);
  return (
    <WaitFor
      title={t('sell.title')}
      queries={[animals.query, listings.query, milk.query, health.query, breeding.query]}
    >
      <ListingWizard
        old={old}
        animalId={old?.animal_id ?? route.params?.animalId ?? null}
        navigation={navigation}
      />
    </WaitFor>
  );
}

function ListingWizard({
  old,
  animalId,
  navigation,
}: {
  old?: Listing;
  animalId: string | null;
  navigation: Props['navigation'];
}) {
  const { t } = useTranslation();
  const commit = useCommit();
  const animalName = useAnimalName();
  const profile = useAppStore(s => s.profile);
  const animals = useRows('animals').rows.filter(isActive);
  const listings = useRows('listings').rows;
  const milk = useRows('milk_entries').rows;
  const health = useRows('health_events').rows;
  const breeding = useRows('breeding_events').rows;

  const [id, setId] = useState(animalId);
  const firstStep = id ? 1 : 0;
  const [step, setStep] = useState(firstStep);
  const [type, setType] = useState<Listing['listing_type']>(old?.listing_type ?? 'general');
  const [photos, setPhotos] = useState<string[]>(old?.photos ?? []);
  const [video, setVideo] = useState<string[]>(old?.video ? [old.video] : []);
  const [price, setPrice] = useState(toText(old?.price));
  const [description, setDescription] = useState(old?.description ?? '');
  const [location, setLocation] = useState(
    old?.location ?? [profile.village, profile.district].filter(Boolean).join(', '),
  );
  const [saving, setSaving] = useState(false);

  const now = today();
  const animal = animals.find(a => a.id === id);
  const check = animal ? eligibility(animal.id, milk, health, breeding, now) : null;
  const listed = (a: Animal) =>
    listings.some(l => l.animal_id === a.id && l.status === 'active' && l.id !== old?.id);
  const current = STEPS[step] ?? 'animal';
  const verified = type === 'verified';

  const back = () =>
    step > firstStep || (step && !animalId) ? setStep(step - 1) : navigation.goBack();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step <= (animalId ? 1 : 0)) return false;
      setStep(step - 1);
      return true;
    });
    return () => sub.remove();
  }, [step, animalId]);

  const canGoOn = {
    animal: !!animal,
    type: !verified || !!check?.ready,
    photos: photos.length >= MIN_PHOTOS && (!verified || video.length > 0),
    price: toNumber(price) > 0 && !!location.trim(),
    preview: true,
  }[current];

  const draft = (
    a: Animal,
  ): Omit<Listing, 'id' | 'farm_id' | 'created_at' | 'updated_at' | 'deleted_at'> => {
    const events = breeding.filter(e => e.animal_id === a.id);
    const calvings = events.filter(e => e.type === 'calving').map(e => e.date);
    return {
      animal_id: a.id,
      species: a.species,
      price: toNumber(price),
      location: location.trim(),
      description: description.trim() || null,
      listing_type: type,
      verified_at: verified ? old?.verified_at ?? nowIso() : null,
      status: 'active',
      mine: true,
      breed: a.breed,
      age_months: a.birth_date ? Math.floor(daysBetween(a.birth_date, now) / 30.44) : null,
      calvings: calvings.length || null,
      pregnant:
        a.status === 'pregnant' ||
        (!!expectedCalving(a, events) && events.some(e => e.result === 'pregnant')),
      milk_per_day: check?.average ? oneDecimal(check.average) : null,
      seller_name: profile.name,
      seller_phone: profile.phone,
      distance_km: 0,
      photos,
      video: video[0] ?? null,
      daily_milk: verified
        ? dailyLitres(
            milk.filter(e => e.animal_id === a.id),
            addDays(now, -30),
            addDays(now, -1),
          ).map(d => d.litres)
        : [],
      tracked_since: verified ? check?.trackedSince ?? null : null,
      vaccinations: verified
        ? [
            ...new Set(
              health.filter(h => h.animal_id === a.id && h.type === 'vaccination').map(h => h.name),
            ),
          ]
        : [],
      last_calving: calvings.sort().at(-1) ?? null,
    };
  };

  const publish = async () => {
    if (!animal) return;
    setSaving(true);
    const row = draft(animal);
    const ok = await commit(
      [old ? update('listings', old.id, row) : insert('listings', row)],
      old ? t('common.saved') : t('sell.published'),
    );
    setSaving(false);
    if (ok) navigation.replace('MyListings');
  };

  return (
    <Screen
      title={old ? t('sell.edit') : t('sell.title')}
      onBack={back}
      testID="create-listing-screen"
      footer={
        current === 'animal' && !animals.length ? null : (
          <AppButton
            testID="sell-next"
            icon={current === 'preview' ? 'check' : undefined}
            label={
              current === 'preview'
                ? old
                  ? t('common.save')
                  : t('sell.publish')
                : t('common.next')
            }
            loading={saving}
            disabled={!canGoOn}
            onPress={() => (current === 'preview' ? publish() : setStep(step + 1))}
          />
        )
      }
    >
      <Stack gap="xs">
        <AppText variant="caption">
          {t('common.step', { n: step + 1, total: STEPS.length })}
        </AppText>
        <ProgressBar value={(step + 1) / STEPS.length} />
      </Stack>
      <AppText variant="title">{t(`sell.step_${current}`)}</AppText>

      {current === 'animal' ? (
        animals.length ? (
          <>
            <AppText color="textSecondary">{t('sell.pickHint')}</AppText>
            {animals.map(a => {
              const already = listed(a);
              return (
                <Card
                  key={a.id}
                  testID={`pick-${a.id}`}
                  tone={a.id === id ? 'selected' : 'plain'}
                  accessibilityLabel={animalName(a)}
                  onPress={already ? undefined : () => setId(a.id)}
                >
                  <Row gap="md">
                    <AnimalAvatar species={a.species} photo={a.photo_url} size={56} />
                    <Stack flex gap="xs">
                      <AppText variant="subheading">{animalName(a)}</AppText>
                      {already ? (
                        <AppText variant="caption">{t('sell.already')}</AppText>
                      ) : (
                        <StatusChip status={a.status} />
                      )}
                    </Stack>
                    {a.id === id ? (
                      <Icon name="check-circle" size={30} color={colors.primaryPressed} />
                    ) : null}
                  </Row>
                </Card>
              );
            })}
            <AppButton
              variant="secondary"
              icon="plus"
              label={t('animals.add')}
              onPress={() => navigation.navigate('AnimalForm')}
            />
          </>
        ) : (
          <EmptyState
            art="animals"
            text={t('sell.needAnimal')}
            action={t('animals.add')}
            actionIcon="plus"
            onAction={() => navigation.navigate('AnimalForm')}
          />
        )
      ) : null}

      {current === 'type' && check ? (
        <>
          <TypeCard
            value="verified"
            selected={verified}
            icon="check-decagram"
            title={t('sell.verifiedTitle')}
            points={[t('sell.verified1'), t('sell.verified2'), t('sell.verified3')]}
            onPress={() => setType('verified')}
          />
          {verified ? (
            <>
              <EligibilityCard value={check} video={video.length > 0} />
              {check.ready ? null : (
                <Card tone="warning">
                  <AppText variant="bold">{t('sell.notReady')}</AppText>
                  <AppText>{t('sell.notReadyText')}</AppText>
                  <AppButton
                    testID="use-general"
                    variant="secondary"
                    label={t('sell.useGeneral')}
                    onPress={() => {
                      setType('general');
                      setStep(step + 1);
                    }}
                  />
                </Card>
              )}
            </>
          ) : null}
          <TypeCard
            value="general"
            selected={!verified}
            icon="flash"
            title={t('sell.generalTitle')}
            points={[t('sell.general1'), t('sell.general2')]}
            onPress={() => setType('general')}
          />
        </>
      ) : null}

      {current === 'photos' ? (
        <>
          <PhotoPicker
            label={t('sell.photos', { n: photos.length, min: MIN_PHOTOS })}
            uris={photos}
            onChange={setPhotos}
            max={6}
          />
          <AppText variant="caption">{t('sell.photoTips')}</AppText>
          <PhotoPicker
            video
            label={verified ? t('sell.videoNeeded') : t('sell.videoOptional')}
            uris={video}
            onChange={setVideo}
          />
        </>
      ) : null}

      {current === 'price' ? (
        <>
          <NumberField
            testID="sell-price"
            label={t('sell.price')}
            prefix="₹"
            value={price}
            onChange={setPrice}
          />
          <FormField
            testID="sell-location"
            label={t('sell.location')}
            value={location}
            onChangeText={setLocation}
          />
          <FormField
            label={t('sell.description')}
            multiline
            voice
            value={description}
            onChangeText={setDescription}
          />
        </>
      ) : null}

      {current === 'preview' && animal ? (
        <>
          <AppText color="textSecondary">{t('sell.previewHint')}</AppText>
          <ListingCard
            listing={{
              ...draft(animal),
              id: 'preview',
              farm_id: '',
              created_at: '',
              updated_at: '',
              deleted_at: null,
            }}
            onPress={ignore}
          />
          <CowNotice species={animal.species} />
        </>
      ) : null}
    </Screen>
  );
}

const ignore = () => undefined;

function TypeCard({
  value,
  selected,
  icon,
  title,
  points,
  onPress,
}: {
  value: string;
  selected: boolean;
  icon: 'flash' | 'check-decagram';
  title: string;
  points: string[];
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={`type-${value}`}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={[title, ...points].join('. ')}
      onPress={onPress}
    >
      <Card tone={selected ? 'selected' : 'plain'}>
        <Row>
          <Icon
            name={icon}
            size={30}
            color={icon === 'flash' ? colors.textPrimary : colors.positive}
          />
          <AppText variant="heading" style={styles.flex}>
            {title}
          </AppText>
          <Icon
            name={selected ? 'radiobox-marked' : 'radiobox-blank'}
            size={28}
            color={selected ? colors.primaryPressed : colors.borderStrong}
          />
        </Row>
        <Stack gap="xs">
          {points.map(p => (
            <Row key={p} top gap="xs">
              <AppText>•</AppText>
              <AppText style={styles.flex}>{p}</AppText>
            </Row>
          ))}
        </Stack>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
