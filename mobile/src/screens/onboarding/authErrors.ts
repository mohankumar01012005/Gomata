import type { TFunction } from 'i18next';
import { PASSWORD_MIN } from '@/api/auth';
import { apiErrorCode } from '@/api/client';

/** Server error -> sentence for the farmer. */
export function authErrorText(err: unknown, t: TFunction): string {
  switch (apiErrorCode(err)) {
    case 'invalid_credentials':
      return t('auth.wrongDetails');
    case 'email_taken':
      return t('auth.emailTaken');
    case 'invalid_email':
      return t('auth.emailInvalid');
    case 'weak_password':
      return t('auth.passwordShort', { min: PASSWORD_MIN });
    case 'too_many_attempts':
      return t('auth.tooMany');
    case 'network':
      return t('common.networkError');
    default:
      return t('common.error');
  }
}
