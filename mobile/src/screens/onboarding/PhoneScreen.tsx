import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { AppButton, AppText, BigNumberPad, FieldError } from '@/components';
import type { OnboardingStackParamList } from '@/navigation/types';
import { colors, radius, spacing } from '@/theme';
import { isValidIndianPhone, normalizeIndianPhone } from '@/utils/phone';
import { OnboardingPage } from './OnboardingPage';
import { sendOtp } from './session';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Phone'>;

export function PhoneScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const [digits, setDigits] = useState('');
  const valid = isValidIndianPhone(digits);
  const send = useMutation({
    mutationFn: () => sendOtp(normalizeIndianPhone(digits) ?? digits),
    onSuccess: phone => navigation.navigate('Otp', { phone }),
  });
  const code = send.isError ? apiErrorCode(send.error) : null;
  const error =
    code === 'network'
      ? t('common.networkError')
      : code && code !== 'invalid_phone'
      ? t('common.error')
      : code || (digits.length === 10 && !valid)
      ? t('onboarding.phoneInvalid')
      : null;

  return (
    <OnboardingPage
      testID="phone-screen"
      title={t('onboarding.phoneTitle')}
      hint={t('onboarding.phoneHint')}
      footer={
        <AppButton
          testID="send-otp-button"
          label={t('onboarding.sendOtp')}
          onPress={() => send.mutate()}
          disabled={!valid}
          loading={send.isPending}
        />
      }
    >
      <View
        style={styles.number}
        accessible
        accessibilityLabel={`${t('onboarding.phonePlaceholder')}: +91 ${digits}`}
      >
        <AppText variant="title" color="textSecondary">
          +91
        </AppText>
        <AppText
          variant="title"
          color={digits ? 'textPrimary' : 'onDarkSecondary'}
          style={styles.digits}
        >
          {digits ? `${digits.slice(0, 5)} ${digits.slice(5)}` : '00000 00000'}
        </AppText>
      </View>
      {error ? <FieldError text={error} /> : null}
      <BigNumberPad value={digits} onChange={setDigits} maxLength={10} keepZeros />
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  number: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  digits: { flex: 1, letterSpacing: 1 },
});
