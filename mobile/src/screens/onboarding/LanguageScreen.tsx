import { useTranslation } from 'react-i18next';
import { LanguageList } from '@/components';
import { useAppStore } from '@/store/appStore';
import { OnboardingPage } from './OnboardingPage';

/** Picking a language saves it; RootNavigator then moves on to the phone number by itself. */
export function LanguageScreen() {
  const { t } = useTranslation();
  const { language, setLanguage } = useAppStore();
  return (
    <OnboardingPage
      testID="language-screen"
      title={t('onboarding.chooseLanguage')}
      hint={t('onboarding.chooseLanguageHint')}
    >
      <LanguageList selected={language} onSelect={setLanguage} />
    </OnboardingPage>
  );
}
