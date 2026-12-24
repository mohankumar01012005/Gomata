import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { ListingType, MyListing } from '@/api/mandi';
import {
  AnimalAvatar,
  AppButton,
  AppText,
  Card,
  EmptyState,
  FormField,
  Icon,
  Notice,
  NumberField,
  PhotoPicker,
  ProgressBar,
  Row,
  Screen,
  showToast,
  Stack,
  StatusChip,
  WaitFor,
} from '@/components';
import { refreshMandi, useMyListings } from '@/mandi/hooks';
import { PostError, postListing, type Uploading } from '@/mandi/post';
import type { AppStackParamList } from '@/navigation/types';
import { useAnimalName } from '@/repositories/farm';
import { useRows } from '@/repositories/hooks';
import type { Animal } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { colors } from '@/theme';
import { eligibility, isActive } from '@/utils/animals';
import { expectedCalving } from '@/utils/breeding';
import { today } from '@/utils/date';
import { newId } from '@/utils/id';
import { oneDecimal } from '@/utils/format';
import { toNumber, toText } from '@/utils/numberInput';
import { normalizeIndianPhone } from '@/utils/phone';
import { EligibilityCard } from './EligibilityCard';
import { ListingCard } from './ListingCard';
import { CowNotice } from './ListingDetailScreen';

type Props = NativeStackScreenProps<AppStackParamList, 'CreateListing'>;
const STEPS = ['animal', 'type', 'photos', 'price', 'preview'] as const;
const MIN_PHOTOS = 3;
const MAX_PHOTOS = 6;
/** What the server can answer, with words of its own (sell.err_…). */
const KNOWN = [
  'not_ready',
  'reported',
  'already_listed',
  'animal_not_found',
  'photo_gone',
  'too_large',
  'not_active',
] as const;
type Known = (typeof KNOWN)[number];

export function CreateListingScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const animals = useRows('animals');
  const listings = useMyListings();
  const milk = useRows('milk_entries');
  const health = useRows('health_events');
  const breeding = useRows('breeding_events');
  const old = listings.data?.listings.find(l => l.id === route.params?.listingId);
  // Without internet a new listing can still be prepared; posting then asks for internet.
  const mine = {
    ...listings,
    isPending: listings.isPending,
    isError: listings.isError && !!route.params?.listingId,
  };
  return (
    <WaitFor
      title={t('sell.title')}
      queries={[animals.query, mine, milk.query, health.query, breeding.query]}
    >
      <ListingWizard
        old={old}
        listings={listings.data?.listings ?? []}
        animalId={old?.animal_id ?? route.params?.animalId ?? null}
        navigation={navigation}
      />
    </WaitFor>
  );
}

function ListingWizard({
  old,
  listings,
  animalId,
  navigation,
}: {
  old?: MyListing;
  listings: MyListing[];
  animalId: string | null;
  navigation: Props['navigation'];
}) {
  const { t } = useTranslation();
  const animalName = useAnimalName();
  const profile = useAppStore(s => s.profile);
  const animals = useRows('animals').rows.filter(isActive);
  const milk = useRows('milk_entries').rows;
  const health = useRows('health_events').rows;
  const breeding = useRows('breeding_events').rows;

  // Fixed from the start: posting again after a lost answer never makes a second listing.
  const [listingId] = useState(() => old?.id ?? newId());
  const [id, setId] = useState(animalId);
  const firstStep = id ? 1 : 0;
  const [step, setStep] = useState(firstStep);
  const [type, setType] = useState<ListingType>(old?.asked_type ?? 'general');
  const [photos, setPhotos] = useState<string[]>(old?.photos ?? []);
  const [video, setVideo] = useState<string[]>(old?.video ? [old.video] : []);
  const [price, setPrice] = useState(toText(old?.price));
  const [description, setDescription] = useState(old?.description ?? '');
  const [village, setVillage] = useState(old?.location ?? profile.village);
  const [district, setDistrict] = useState(old ? old.district ?? '' : profile.district);
  const [phone, setPhone] = useState(
    ((old ? old.seller_phone : profile.phone) ?? '').replace(/^\+91/, ''),
  );
  const badPhone = !!phone && !normalizeIndianPhone(phone);
  // null: not touched, so the average of the diary is shown.
  const [milkText, setMilkText] = useState<string | null>(
    old?.asked_type === 'general' ? toText(old.milk_per_day) : null,
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<Uploading | null>(null);

  const now = today();
  const animal = animals.find(a => a.id === id);
  const check = animal ? eligibility(animal.id, milk, health, breeding, now) : null;
  const listed = (a: Animal) =>
    listings.some(l => l.animal_id === a.id && l.status === 'active' && l.id !== old?.id);
  const current = STEPS[step] ?? 'animal';
  const verified = type === 'verified';
  const average = check?.average ? oneDecimal(check.average) : null;
  const milkValue = milkText ?? toText(average);

  const back = () =>
    saving
      ? undefined
      : step > firstStep || (step && !animalId)
      ? setStep(step - 1)
      : navigation.goBack();
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving) return true;
      if (step <= (animalId ? 1 : 0)) return false;
      setStep(step - 1);
      return true;
    });
    return () => sub.remove();
  }, [step, animalId, saving]);

  const canGoOn = {
    animal: !!animal,
    type: !verified || !!check?.ready,
    photos: photos.length >= MIN_PHOTOS && (!verified || video.length > 0),
    price: toNumber(price) > 0 && !!village.trim() && !badPhone,
    preview: true,
  }[current];

  /** How buyers will see it. The server fills in the same from the synced records. */
  const preview = (a: Animal) => {
    const events = breeding.filter(e => e.animal_id === a.id);
    return {
      id: 'preview',
      species: a.species,
      breed: a.breed,
      price: toNumber(price),
      location: village.trim(),
      district: district.trim() || null,
      listing_type: type,
      status: 'active' as const,
      pregnant:
        a.status === 'pregnant' ||
        (!!expectedCalving(a, events) && events.some(e => e.result === 'pregnant')),
      milk_per_day: verified ? average : toNumber(milkValue) || null,
      photo: photos[0] ?? null,
      near: null,
      mine: true,
      created_at: '',
    };
  };

  const publish = async () => {
    if (!animal) return;
    setSaving(true);
    try {
      await postListing(
        listingId,
        {
          animal_id: animal.id,
          listing_type: type,
          price: toNumber(price),
          location: village.trim(),
          district: district.trim() || null,
          description: description.trim() || null,
          phone: normalizeIndianPhone(phone),
          milk_per_day: toNumber(milkValue) || null,
          photos,
          video: video[0] ?? null,
        },
        setUploading,
      );
    } catch (err) {
      const code = err instanceof PostError ? err.code : 'unknown';
      showToast({
        message: KNOWN.includes(code as Known)
          ? t(`sell.err_${code as Known}`)
          : t(code === 'network' ? 'mandi.needInternet' : 'common.error'),
        tone: 'danger',
      });
      return;
    } finally {
      setSaving(false);
      setUploading(null);
    }
    void refreshMandi();
    showToast({ message: t(old ? 'common.saved' : 'sell.published'), tone: 'success' });
    navigation.replace('MyListings');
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
            max={MAX_PHOTOS}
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
          {verified || animal?.status === 'calf' ? null : (
            <NumberField
              testID="sell-milk"
              label={t('sell.milk')}
              hint={t('sell.milkHint')}
              unit="L"
              decimal
              maxLength={4}
              placeholder="–"
              value={milkValue}
              onChange={setMilkText}
            />
          )}
          <FormField
            testID="sell-village"
            label={t('sell.village')}
            value={village}
            onChangeText={setVillage}
            maxLength={80}
          />
          <FormField
            testID="sell-district"
            label={t('sell.district')}
            value={district}
            onChangeText={setDistrict}
            maxLength={80}
          />
          <NumberField
            testID="sell-phone"
            label={t('sell.phone')}
            hint={t('sell.phoneHint')}
            prefix="+91 "
            placeholder="–"
            maxLength={10}
            value={phone}
            onChange={setPhone}
            error={badPhone ? t('onboarding.phoneInvalid') : null}
          />
          <FormField
            label={t('sell.description')}
            multiline
            voice
            value={description}
            onChangeText={setDescription}
            maxLength={1000}
          />
        </>
      ) : null}

      {current === 'preview' && animal ? (
        <>
          <AppText color="textSecondary">{t('sell.previewHint')}</AppText>
          <ListingCard listing={preview(animal)} />
          <CowNotice species={animal.species} />
          {saving ? (
            <Notice
              tone="plain"
              icon="cloud-upload-outline"
              title={
                uploading
                  ? t('sell.uploading', {
                      done: Math.min(uploading.done + 1, uploading.total),
                      total: uploading.total,
                    })
                  : t('sell.saving')
              }
              text={t('sell.stay')}
            >
              <ProgressBar value={uploading?.part ?? 0} />
            </Notice>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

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
