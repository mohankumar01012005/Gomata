import { Linking } from 'react-native';
import { showToast } from '@/components/Toast';
import i18n from '@/i18n';

/** Opens a WhatsApp chat with the text filled in; the farmer presses send. */
export function openWhatsApp(phone: string, text: string): void {
  Linking.openURL(
    `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`,
  ).catch(() => showToast({ message: i18n.t('khata.remindFailed'), tone: 'danger' }));
}

/** Opens the phone's dialler with the number filled in. */
export function callPhone(phone: string): void {
  Linking.openURL(`tel:${phone}`).catch(() =>
    showToast({ message: i18n.t('common.callFailed'), tone: 'danger' }),
  );
}

export function openPage(url: string): void {
  Linking.openURL(url).catch(() => showToast({ message: i18n.t('common.error'), tone: 'danger' }));
}
