import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useConnection } from '@/store/connection';
import { colors, radius, spacing, type ColorName } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

/** Small pill on Today: Synced / Offline, will sync / Syncing. */
export function SyncStatus({ pending, onPress }: { pending: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { online, syncing } = useConnection();
  const [icon, label, color]: [IconName, string, ColorName] = syncing
    ? ['sync', t('sync.syncing'), 'onDark']
    : online && pending
    ? ['cloud-upload-outline', t('sync.waiting', { n: pending }), 'onDark']
    : online
    ? ['cloud-check-outline', t('sync.online'), 'positiveOnDark']
    : ['cloud-off-outline', t('sync.offline'), 'warningOnDark'];
  return (
    <Pressable
      testID="sync-status"
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${t('sync.title')}`}
      hitSlop={8}
      onPress={onPress}
      style={styles.pill}
    >
      <Icon name={icon} size={20} color={colors[color]} />
      <AppText variant="tiny" color="onDark" style={styles.shrink}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Thin strip under the header while there is no connection. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useConnection(s => s.online);
  if (online) return null;
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Icon name="cloud-off-outline" size={20} color={colors.warning} />
      <AppText variant="caption" color="textPrimary" style={styles.shrink}>
        {t('sync.offlineBanner')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    minHeight: 32,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.dark,
  },
  shrink: { flexShrink: 1 },
  banner: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.warningTint,
  },
});
