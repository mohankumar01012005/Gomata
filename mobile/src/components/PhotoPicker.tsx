import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
  type ImagePickerResponse,
} from 'react-native-image-picker';
import { useTranslation } from 'react-i18next';
import { MAX_VIDEO_BYTES } from '@/media/photos';
import { colors, radius, spacing } from '@/theme';
import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { Row, Stack } from './layout';
import { Photo } from './Photo';
import { showToast } from './Toast';

/** Photos are shrunk before saving, for small phones and slow internet. */
const PHOTO = { mediaType: 'photo', maxWidth: 1024, maxHeight: 1024, quality: 0.6 } as const;
const VIDEO = { mediaType: 'video', videoQuality: 'low', durationLimit: 60 } as const;

export function PhotoPicker({
  label,
  uris,
  onChange,
  max = 1,
  video,
}: {
  label: string;
  uris: string[];
  onChange: (uris: string[]) => void;
  max?: number;
  video?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const pick = async (source: 'camera' | 'gallery') => {
    setOpen(false);
    try {
      const options = video ? VIDEO : PHOTO;
      const result: ImagePickerResponse =
        source === 'camera'
          ? await launchCamera(options)
          : await launchImageLibrary({ ...options, selectionLimit: max - uris.length });
      if (result.errorCode) throw new Error(result.errorCode);
      if (video && result.assets?.some(a => (a.fileSize ?? 0) > MAX_VIDEO_BYTES)) {
        showToast({ message: t('common.videoTooBig'), tone: 'danger' });
        return;
      }
      const added = (result.assets ?? []).flatMap(a => (a.uri ? [a.uri] : []));
      if (added.length) onChange([...uris, ...added].slice(0, max));
    } catch {
      showToast({ message: t('common.photoFailed'), tone: 'danger' });
    }
  };

  return (
    <Stack>
      <AppText variant="bold">{label}</AppText>
      <Row wrap>
        {uris.map(uri => (
          <View key={uri} style={styles.tile}>
            {video ? (
              <Icon name="video-check" size={44} color={colors.positive} />
            ) : (
              <Photo uri={uri} style={styles.image} />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.remove')}
              onPress={() => onChange(uris.filter(u => u !== uri))}
              style={styles.remove}
            >
              <Icon name="close" size={18} color={colors.onDark} />
              <AppText variant="tiny" color="onDark">
                {t('common.remove')}
              </AppText>
            </Pressable>
          </View>
        ))}
        {uris.length < max ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => setOpen(true)}
            style={[styles.tile, styles.add]}
          >
            <Icon
              name={video ? 'video-plus' : 'camera-plus'}
              size={36}
              color={colors.primaryPressed}
            />
            <AppText variant="tiny" color="primaryPressed" center>
              {video ? t('common.addVideo') : t('common.addPhoto')}
            </AppText>
          </Pressable>
        ) : null}
      </Row>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label}>
        <AppButton
          icon={video ? 'video' : 'camera'}
          label={video ? t('common.recordVideo') : t('common.takePhoto')}
          onPress={() => pick('camera')}
        />
        <AppButton
          icon="image-multiple"
          variant="secondary"
          label={t('common.fromGallery')}
          onPress={() => pick('gallery')}
        />
      </BottomSheet>
    </Stack>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: 112,
    height: 112,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryTint,
  },
  image: { width: 112, height: 112 },
  add: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary, padding: spacing.xs },
  remove: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 48,
    flexDirection: 'row',
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dark,
  },
});
