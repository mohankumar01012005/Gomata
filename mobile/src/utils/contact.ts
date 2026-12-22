import { Linking } from 'react-native';
import { showToast } from '@/components/Toast';
import i18n from '@/i18n';

/** Opens the phone's dialler with the number filled in. */
export function callPhone(phone: string): void {
  Linking.openURL(`tel:${phone}`).catch(() =>
    showToast({ message: i18n.t('common.callFailed'), tone: 'danger' }),
  );
}
