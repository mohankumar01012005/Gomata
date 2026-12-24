import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { joinFarm } from '@/api/farm';
import { AppButton, AppText, FormField, Screen, showToast } from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAppStore } from '@/store/appStore';
import { canSync, runSync } from '@/sync/run';

const CODE_LENGTH = 8;
const clean = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Enter the code a family member sent. Opened from Family, and by new users at first start. */
export function JoinFarmScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      // Put the own farm safely on the server before this phone switches to the other one.
      const hadFarm = canSync();
      if (hadFarm && !(await runSync())) {
        setError(t('common.networkError'));
        return;
      }
      const farm = await joinFarm(clean(code));
      const { token, user, setSession } = useAppStore.getState();
      if (!token || !user) return;
      setSession({ token, user: { ...user, farm_id: farm.id }, farm });
      showToast({ message: t('family.joined'), tone: 'success' });
      if (hadFarm) nav.popToTop();
    } catch (err) {
      const why = apiErrorCode(err);
      setError(
        t(
          why === 'network'
            ? 'common.networkError'
            : why === 'already_member'
            ? 'family.alreadyMember'
            : why === 'too_many_attempts'
            ? 'family.tooMany'
            : 'family.badCode',
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('family.joinTitle')}
      testID="join-screen"
      footer={
        <AppButton
          testID="join-done"
          icon="check"
          label={t('family.join')}
          loading={busy}
          disabled={clean(code).length !== CODE_LENGTH}
          onPress={() => join()}
        />
      }
    >
      <AppText color="textSecondary">{t('family.joinHint')}</AppText>
      <FormField
        testID="join-code"
        label={t('family.code')}
        placeholder="ABCD-EFGH"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        value={code}
        onChangeText={setCode}
        error={error}
      />
      <AppText variant="caption">{t('family.ownFarmStays')}</AppText>
    </Screen>
  );
}
