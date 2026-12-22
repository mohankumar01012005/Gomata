import { useTranslation } from 'react-i18next';
import { LanguageList, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';

export function LanguageSettingsScreen() {
  const { t } = useTranslation();
  const { language, setLanguage } = useAppStore();
  return (
    <Screen title={t('more.language')} testID="language-settings-screen">
      <LanguageList selected={language} onSelect={setLanguage} />
    </Screen>
  );
}
