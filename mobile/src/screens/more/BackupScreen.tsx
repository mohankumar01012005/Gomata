import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  DarkWidget,
  Notice,
  Row,
  Screen,
  showToast,
  Stat,
} from '@/components';
import { mockRepository } from '@/mocks/mockRepository';
import { repository } from '@/repositories';
import { refreshTables, usePendingCount } from '@/repositories/hooks';
import { useAppStore } from '@/store/appStore';
import { useConnection } from '@/store/connection';
import { formatDay } from '@/utils/date';
import { nowIso, todayLocal } from '@/utils/id';

const time = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${formatDay(todayLocal(d))}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export function BackupScreen() {
  const { t } = useTranslation();
  const pending = usePendingCount();
  const online = useConnection(s => s.online);
  const { lastSyncAt, setLastSyncAt } = useAppStore();

  const sync = useMutation({
    mutationFn: async () => {
      useConnection.setState({ syncing: true });
      try {
        await repository.sync();
      } finally {
        useConnection.setState({ syncing: false });
      }
    },
    onSuccess: async () => {
      setLastSyncAt(nowIso());
      // Pulled rows may have changed any table.
      await refreshTables();
      showToast({ message: t('sync.done'), tone: 'success' });
    },
    onError: () => showToast({ message: t('common.networkError'), tone: 'danger' }),
  });
  const sample = async (withSample: boolean) => {
    await mockRepository.reset(withSample);
    await refreshTables();
    showToast({ message: t('common.saved'), tone: 'success' });
  };

  return (
    <Screen title={t('sync.title')} testID="backup-screen">
      <DarkWidget>
        <Row top gap="md">
          <Stat
            dark
            icon="cloud-check-outline"
            label={t('sync.last')}
            value={lastSyncAt ? time(lastSyncAt) : t('sync.never')}
          />
          <Stat
            dark
            icon="cloud-upload-outline"
            label={t('sync.pending')}
            value={String(pending)}
          />
        </Row>
      </DarkWidget>
      {online ? null : (
        <Notice tone="warning" icon="cloud-off-outline" text={t('sync.offlineBanner')} />
      )}
      <AppButton
        icon="sync"
        label={t('more.syncNow')}
        loading={sync.isPending}
        disabled={!online}
        onPress={() => sync.mutate()}
      />
      <AppText color="textSecondary">{t('sync.explain')}</AppText>
      {__DEV__ ? (
        <Card>
          <AppText variant="subheading">{t('dev.title')}</AppText>
          <AppText variant="caption">{t('dev.text')}</AppText>
          <AppButton
            variant="secondary"
            compact
            label={t('dev.load')}
            onPress={() => sample(true)}
          />
          <AppButton
            testID="dev-clear"
            variant="secondary"
            compact
            label={t('dev.clear')}
            onPress={() => sample(false)}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
