import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppButton, FormField, NumberField } from '@/components';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { normalizeIndianPhone } from '@/utils/phone';
import { OnboardingPage } from './OnboardingPage';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'FarmSetup'>;

export function FarmSetupScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { profile, setProfile } = useAppStore();
  const [form, setForm] = useState(profile);
  const set = (key: 'name' | 'farmName' | 'village' | 'district') => (value: string) =>
    setForm(f => ({ ...f, [key]: value }));
  const [phone, setPhone] = useState(profile.phone.replace(/^\+91/, ''));
  const badPhone = !!phone && !normalizeIndianPhone(phone);
  const ready = form.name.trim() && form.village.trim() && !badPhone;

  return (
    <OnboardingPage
      testID="farm-setup-screen"
      title={t('onboarding.farmTitle')}
      hint={t('onboarding.farmHint')}
      footer={
        <AppButton
          testID="farm-next"
          label={t('common.next')}
          disabled={!ready}
          onPress={() => {
            setProfile({ ...form, phone: normalizeIndianPhone(phone) ?? '' });
            navigation.navigate('AnimalCount');
          }}
        />
      }
    >
      <AppButton
        testID="open-join"
        icon="key-variant"
        variant="secondary"
        label={t('family.haveCode')}
        onPress={() => navigation.navigate('JoinFarm')}
      />
      <FormField
        testID="farm-name-input"
        label={t('profile.name')}
        value={form.name}
        onChangeText={set('name')}
        autoComplete="name"
      />
      <FormField
        testID="farm-village-input"
        label={t('profile.village')}
        value={form.village}
        onChangeText={set('village')}
      />
      <NumberField
        testID="farm-phone-input"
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
        label={t('profile.districtOptional')}
        value={form.district}
        onChangeText={set('district')}
      />
      <FormField
        label={t('profile.farmNameOptional')}
        value={form.farmName}
        onChangeText={set('farmName')}
      />
    </OnboardingPage>
  );
}
