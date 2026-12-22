import { useTranslation } from 'react-i18next';
import {
  AppText,
  Card,
  Divider,
  ListItem,
  Screen,
  SectionHeader,
  showToast,
  Stack,
} from '@/components';
import appInfo from '../../../package.json';

const CLIPS = ['milk', 'feed', 'bill', 'sell'] as const;

export function HelpScreen() {
  const { t } = useTranslation();
  return (
    <Screen title={t('help.title')} testID="help-screen">
      <SectionHeader title={t('help.clips')} />
      <Card>
        {CLIPS.map((c, i) => (
          <Stack key={c}>
            {i ? <Divider /> : null}
            <ListItem
              icon="play-circle"
              title={t(`help.clip_${c}`)}
              onPress={() => showToast({ message: t('common.listenSoon') })}
            />
          </Stack>
        ))}
      </Card>
      <Card>
        <ListItem
          icon="phone"
          title={t('help.call')}
          subtitle={t('common.comingSoon')}
          disabled
          onPress={() => undefined}
        />
      </Card>
      <SectionHeader title={t('help.about')} />
      <Card>
        <AppText variant="subheading">{t('common.appName')}</AppText>
        <AppText>{t('help.aboutText')}</AppText>
        <AppText variant="caption">{t('more.version', { version: appInfo.version })}</AppText>
      </Card>
    </Screen>
  );
}
