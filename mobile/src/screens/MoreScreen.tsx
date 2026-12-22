import { useMutation } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { LanguageList } from '@/components/LanguageList';
import { Screen } from '@/components/Screen';
import { useAppStore } from '@/store/appStore';
import { syncNow } from '@/sync/syncService';
import { colors, radius, spacing } from '@/theme';
import { formatPhone } from '@/utils/phone';
import appInfo from '../../package.json';

export function MoreScreen() {
  const { t } = useTranslation();
  const { user, farm, language, lastSyncAt, setLanguage, logout } = useAppStore();
  const sync = useMutation({ mutationFn: syncNow });

  return (
    <Screen scroll edges={['bottom']}>
      <View style={styles.card} testID="more-screen">
        {farm ? <AppText variant="heading">{farm.name}</AppText> : null}
        {user ? (
          <AppText variant="caption">
            {t('more.loggedInAs', { phone: formatPhone(user.phone) })}
          </AppText>
        ) : null}
      </View>

      <View style={styles.card}>
        <BigButton
          variant="secondary"
          icon="sync"
          label={sync.isPending ? t('more.syncing') : t('more.syncNow')}
          loading={sync.isPending}
          onPress={() => sync.mutate()}
        />
        <AppText variant="caption">
          {sync.isSuccess
            ? t('more.syncDone', { pushed: sync.data.pushed, pulled: sync.data.pulled })
            : sync.isError
            ? apiErrorCode(sync.error) === 'network'
              ? t('common.networkError')
              : t('common.error')
            : lastSyncAt
            ? t('more.lastSync', { time: new Date(lastSyncAt).toLocaleString() })
            : t('more.neverSynced')}
        </AppText>
      </View>

      <AppText variant="heading">{t('more.language')}</AppText>
      <LanguageList selected={language} onSelect={setLanguage} />

      <BigButton variant="ghost" icon="logout" label={t('more.logout')} onPress={logout} />
      <AppText variant="caption" style={styles.version}>
        {t('more.version', { version: appInfo.version })}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  version: { textAlign: 'center' },
});
