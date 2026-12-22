import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

export function MandiScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      testID="mandi-screen"
      icon="storefront-outline"
      title={t('mandi.title')}
      subtitle={t('mandi.subtitle')}
    />
  );
}
