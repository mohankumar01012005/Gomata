import { useTranslation } from 'react-i18next';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';

export function KhataScreen() {
  const { t } = useTranslation();
  return (
    <PlaceholderScreen
      testID="khata-screen"
      icon="notebook-outline"
      title={t('khata.title')}
      subtitle={t('khata.subtitle')}
    />
  );
}
