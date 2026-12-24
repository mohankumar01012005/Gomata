import { useTranslation } from 'react-i18next';
import { AppText, Card, ChipGroup, Screen, SegmentedToggle } from '@/components';
import { NotifyNotice } from '@/notifications/NotifyNotice';
import { useAppStore } from '@/store/appStore';
import { formatHour } from '@/utils/date';

const HOURS = {
  tasksHour: [6, 7, 8, 9],
  morningHour: [8, 9, 10, 11],
  eveningHour: [18, 19, 20, 21],
};

export function NotifySettingsScreen() {
  const { t } = useTranslation();
  const notify = useAppStore(s => s.notify);
  const setNotify = useAppStore(s => s.setNotify);
  const onOff = (value: boolean, change: (on: boolean) => void) => (
    <SegmentedToggle
      options={[
        { value: 'on', label: t('notify.on') },
        { value: 'off', label: t('notify.off') },
      ]}
      value={value ? 'on' : 'off'}
      onChange={v => change(v === 'on')}
    />
  );
  const hours = (key: keyof typeof HOURS, label: string) => (
    <ChipGroup
      label={label}
      options={HOURS[key].map(h => ({ value: String(h), label: formatHour(h) }))}
      selected={[String(notify[key])]}
      onPress={h => setNotify({ [key]: Number(h) })}
    />
  );
  return (
    <Screen title={t('notify.title')} testID="notify-settings-screen">
      <NotifyNotice />
      <Card>
        <AppText variant="subheading">{t('notify.tasksTitle')}</AppText>
        <AppText variant="caption">{t('notify.tasksHint')}</AppText>
        {onOff(notify.on, on => setNotify({ on }))}
        {notify.on ? hours('tasksHour', t('notify.when')) : null}
      </Card>
      {notify.on ? (
        <Card>
          <AppText variant="subheading">{t('notify.milkChannel')}</AppText>
          <AppText variant="caption">{t('notify.milkHint')}</AppText>
          {onOff(notify.milk, milk => setNotify({ milk }))}
          {notify.milk ? (
            <>
              {hours('morningHour', t('notify.morningAfter'))}
              {hours('eveningHour', t('notify.eveningAfter'))}
            </>
          ) : null}
        </Card>
      ) : null}
      <AppText variant="caption">{t('notify.battery')}</AppText>
    </Screen>
  );
}
