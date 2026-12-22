import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

export function AnimalsScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      testID="animals-screen"
      icon="cow"
      title={t('animals.title')}
      subtitle={t('animals.subtitle')}
    />
  );
}
