import { useTranslation } from 'react-i18next';
import { AppText, Card, Divider, ListItem, Screen, SectionHeader, Stack } from '@/components';
import { config } from '@/config';
import { useNav } from '@/navigation/useNav';
import { callPhone, openWhatsApp } from '@/utils/contact';
import { formatPhone } from '@/utils/phone';
import appInfo from '../../../package.json';
import { GUIDE_NAMES, GUIDES } from './guides';

export function HelpScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const phone: string = config.supportPhone;
  return (
    <Screen title={t('help.title')} testID="help-screen">
      <SectionHeader title={t('help.clips')} />
      <Card>
        {GUIDE_NAMES.map((name, i) => (
          <Stack key={name}>
            {i ? <Divider /> : null}
            <ListItem
              testID={`guide-${name}`}
              icon={GUIDES[name].icon}
              title={t(`help.clip_${name}`)}
              onPress={() => nav.navigate('Guide', { name })}
            />
          </Stack>
        ))}
      </Card>
      {phone ? (
        <Card>
          <ListItem
            testID="call-support"
            icon="phone"
            title={t('help.call')}
            subtitle={formatPhone(phone)}
            onPress={() => callPhone(phone)}
          />
          <Divider />
          <ListItem
            testID="whatsapp-support"
            icon="whatsapp"
            title={t('help.whatsapp')}
            onPress={() => openWhatsApp(phone, '')}
          />
        </Card>
      ) : null}
      <SectionHeader title={t('help.about')} />
      <Card>
        <AppText variant="subheading">{t('common.appName')}</AppText>
        <AppText>{t('help.aboutText')}</AppText>
        <AppText variant="caption">{t('more.version', { version: appInfo.version })}</AppText>
      </Card>
      <Card>
        <AppText variant="subheading">{t('help.dataTitle')}</AppText>
        <AppText>{t('help.dataSaved')}</AppText>
        <AppText>{t('help.dataFamily')}</AppText>
        <AppText>{t('help.dataMandi')}</AppText>
      </Card>
    </Screen>
  );
}
