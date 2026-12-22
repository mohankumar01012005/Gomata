import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

export function TodayScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      testID="today-screen"
      icon="white-balance-sunny"
      title={t('today.title')}
      subtitle={t('today.subtitle')}
    />
  );
}
