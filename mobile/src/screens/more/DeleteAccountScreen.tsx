import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteAccount } from '@/api/auth';
import { apiErrorCode } from '@/api/client';
import { AppButton, AppText, Card, ConfirmSheet, Notice, Screen, showToast } from '@/components';
import { PasswordField } from '@/screens/onboarding/PasswordField';
import { getAppState, useAppStore } from '@/store/appStore';
import { forgetFarm } from '@/sync/syncService';
import { isMember } from '@/utils/session';

/** Google Play asks for this, and it is the farmer's right. Needs internet and the password. */
export function DeleteAccountScreen() {
  const { t } = useTranslation();
  const member = useAppStore(s => isMember(s.farm));
  const [password, setPassword] = useState('');
  const [wrong, setWrong] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    const farm = getAppState().farm;
    setBusy(true);
    try {
      await deleteAccount(password);
    } catch (err) {
      const code = apiErrorCode(err);
      if (code === 'wrong_password') setWrong(true);
      else {
        showToast({
          message: t(
            code === 'network'
              ? 'common.networkError'
              : code === 'too_many_attempts'
              ? 'auth.tooMany'
              : 'common.error',
          ),
          tone: 'danger',
        });
      }
      setBusy(false);
      return;
    }
    // Gone on the server: now also from this phone.
    if (farm) await forgetFarm(farm.id).catch(() => undefined);
    getAppState().forgetAccount();
    showToast({ message: t('account.deleted'), tone: 'success' });
  };

  return (
    <Screen
      title={t('account.title')}
      testID="delete-account-screen"
      footer={
        <AppButton
          testID="delete-account"
          variant="danger"
          label={t('account.title')}
          loading={busy}
          disabled={!password}
          onPress={() => setSure(true)}
        />
      }
    >
      <Notice tone="danger" icon="alert" text={t('account.warning')} />
      <Card>
        <AppText>{t('account.what')}</AppText>
        <AppText>{t(member ? 'account.asMember' : 'account.asOwner')}</AppText>
      </Card>
      <PasswordField
        testID="delete-password"
        label={t('account.password')}
        value={password}
        onChangeText={text => {
          setPassword(text);
          setWrong(false);
        }}
        error={wrong ? t('account.wrongPassword') : null}
      />
      <ConfirmSheet
        danger
        visible={sure}
        onClose={() => setSure(false)}
        title={t('account.ask')}
        message={t('account.warning')}
        confirmLabel={t('account.confirm')}
        onConfirm={() => remove()}
      />
    </Screen>
  );
}
