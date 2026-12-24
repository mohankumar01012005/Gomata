import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  Card,
  FormField,
  ListItem,
  Notice,
  NumberField,
  Screen,
  SectionHeader,
  showToast,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAppStore } from '@/store/appStore';
import { normalizeIndianPhone } from '@/utils/phone';
import { syncSoon } from '@/sync/soon';
import { isMember } from '@/utils/session';
import { normalizeUpiId } from '@/utils/upi';

export function ProfileScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const { profile, setProfile } = useAppStore();
  const member = useAppStore(s => isMember(s.farm));
  const email = useAppStore(s => s.user?.email);
  const [phone, setPhone] = useState(profile.phone.replace(/^\+91/, ''));
  const badPhone = !!phone && !normalizeIndianPhone(phone);
  const [upi, setUpi] = useState(profile.upiId ?? '');
  const badUpi = !!upi.trim() && !normalizeUpiId(upi);
  const [form, setForm] = useState(profile);
  const set = (key: 'name' | 'farmName' | 'village' | 'district') => (value: string) =>
    setForm(f => ({ ...f, [key]: value }));
  return (
    <Screen
      title={t('profile.title')}
      testID="profile-screen"
      footer={
        <AppButton
          testID="save-profile"
          icon="check"
          label={t('common.save')}
          disabled={!form.name.trim() || !form.village.trim() || badPhone || badUpi}
          onPress={() => {
            setProfile({
              ...form,
              phone: normalizeIndianPhone(phone) ?? '',
              upiId: normalizeUpiId(upi) ?? '',
            });
            syncSoon();
            showToast({
              message: t('common.saved'),
              tone: 'success',
              onUndo: () => {
                setProfile(profile);
                syncSoon();
              },
            });
            nav.goBack();
          }}
        />
      }
    >
      <FormField label={t('profile.name')} value={form.name} onChangeText={set('name')} />
      {email ? (
        <Card>
          <ListItem icon="email-outline" title={email} subtitle={t('profile.emailHint')} />
        </Card>
      ) : null}
      {member ? (
        <Notice tone="plain" icon="account-group" text={t('family.ownerEdits')} />
      ) : (
        <>
          <NumberField
            label={t('profile.phoneOptional')}
            hint={t('profile.phoneUse')}
            prefix="+91 "
            placeholder="–"
            maxLength={10}
            value={phone}
            onChange={setPhone}
            error={badPhone ? t('onboarding.phoneInvalid') : null}
          />
          <FormField
            testID="upi-input"
            label={t('profile.upi')}
            hint={t('profile.upiHint')}
            placeholder="name@bank"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={upi}
            onChangeText={setUpi}
            error={badUpi ? t('profile.upiInvalid') : null}
          />
          <SectionHeader title={t('profile.farm')} />
          <FormField
            label={t('profile.farmNameOptional')}
            value={form.farmName}
            onChangeText={set('farmName')}
          />
          <FormField
            label={t('profile.village')}
            value={form.village}
            onChangeText={set('village')}
          />
          <FormField
            label={t('profile.districtOptional')}
            value={form.district}
            onChangeText={set('district')}
          />
        </>
      )}
      <AppButton
        testID="open-delete-account"
        variant="text"
        icon="account-remove-outline"
        label={t('account.title')}
        onPress={() => nav.navigate('DeleteAccount')}
      />
    </Screen>
  );
}
