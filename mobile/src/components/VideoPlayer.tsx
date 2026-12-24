import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import Video from 'react-native-video';
import { isUploaded, remoteSource } from '@/media/photos';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Loads nothing until it is tapped, to save internet data. */
export function VideoPlayer({ uri, label }: { uri: string; label: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'playing' | 'failed'>('idle');
  if (state === 'playing') {
    return (
      <Video
        testID="video"
        source={isUploaded(uri) ? remoteSource(uri) : { uri }}
        style={styles.video}
        controls
        resizeMode="contain"
        onError={() => setState('failed')}
      />
    );
  }
  return (
    <Pressable
      testID="play-video"
      accessibilityRole="button"
      accessibilityLabel={`${t('mandi.playVideo')}: ${label}`}
      onPress={() => setState('playing')}
      style={styles.cover}
    >
      <Icon name="play-circle" size={72} color={colors.primary} />
      <AppText variant="bold">{label}</AppText>
      <AppText variant="caption" center color={state === 'failed' ? 'danger' : 'textSecondary'}>
        {t(state === 'failed' ? 'mandi.videoFailed' : 'mandi.videoData')}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  video: { width: '100%', height: '100%', backgroundColor: colors.dark },
  cover: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
});
