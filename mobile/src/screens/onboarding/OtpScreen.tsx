import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { verifyOtp } from '@/api/auth';
import { apiErrorCode } from '@/api/client';
import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { BigInput } from '@/components/BigInput';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { colors, fontSizes, spacing } from '@/theme';
import { formatPhone } from '@/utils/phone';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Otp'>;

const DEV_OTP = '123456'; // matches the server's development stub

export function OtpScreen({ navigation, route }: Props) {
  const { phone } = route.params;
  const { t } = useTranslation();
  const [otp, setOtp] = useState('');
  const language = useAppStore(s => s.language);
  const setSession = useAppStore(s => s.setSession);

  const mutation = useMutation({
    mutationFn: (code: string) => verifyOtp({ phone, otp: code, language: language ?? 'en' }),
    // Setting the token swaps the navigator to the main tabs (opens on Today).
    onSuccess: data => setSession(data),
  });

  const onChange = (value: string) => {
    const code = value.replace(/\D/g, '').slice(0, 6);
    setOtp(code);
    if (code.length === 6 && !mutation.isPending) mutation.mutate(code);
  };

  const code = mutation.isError ? apiErrorCode(mutation.error) : null;
  const error =
    code === null
      ? null
      : code === 'otp_invalid'
      ? t('onboarding.otpInvalid')
      : code === 'otp_expired' || code === 'too_many_attempts'
      ? t('onboarding.otpExpired')
      : code === 'network'
      ? t('common.networkError')
      : t('common.error');

  return (
    <Screen scroll>
      <View style={styles.header} testID="otp-screen">
        <Icon name="message-processing-outline" size={56} color={colors.primary} />
        <AppText variant="heading">{t('onboarding.otpTitle')}</AppText>
        <AppText variant="caption">
          {t('onboarding.otpHint', { phone: formatPhone(phone) })}
        </AppText>
      </View>

      <BigInput
        testID="otp-input"
        style={[styles.input, otp ? styles.inputFilled : null]}
        value={otp}
        onChangeText={onChange}
        placeholder={t('onboarding.otpPlaceholder')}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        autoFocus
      />

      {__DEV__ ? (
        <AppText style={styles.devHint}>{t('onboarding.devOtpHint', { otp: DEV_OTP })}</AppText>
      ) : null}
      {error ? <AppText style={styles.error}>{error}</AppText> : null}

      <BigButton
        testID="verify-otp-button"
        label={t('onboarding.verify')}
        onPress={() => mutation.mutate(otp)}
        disabled={otp.length !== 6}
        loading={mutation.isPending}
      />
      <BigButton
        variant="ghost"
        icon="arrow-left"
        label={t('onboarding.changeNumber')}
        onPress={() => navigation.goBack()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xl },
  input: { textAlign: 'center' },
  inputFilled: { letterSpacing: 12, fontSize: fontSizes.xxl },
  devHint: {
    textAlign: 'center',
    color: colors.primaryDark,
    backgroundColor: colors.primaryLight,
    padding: spacing.sm,
    borderRadius: 8,
  },
  error: { color: colors.danger, fontSize: fontSizes.md, textAlign: 'center' },
});
