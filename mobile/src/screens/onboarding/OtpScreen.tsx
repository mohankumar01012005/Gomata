import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import { AppButton, AppText, BigNumberPad, FieldError, Icon, Row, showToast } from '@/components';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { colors, radius } from '@/theme';
import { formatPhone } from '@/utils/phone';
import { OnboardingPage } from './OnboardingPage';
import { DEV_OTP, sendOtp, signIn } from './session';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Otp'>;

const LENGTH = 6;
const RESEND_SECONDS = 30;

export function OtpScreen({ navigation, route }: Props) {
  const { phone } = route.params;
  const { t } = useTranslation();
  const language = useAppStore(s => s.language) ?? 'en';
  const [otp, setOtp] = useState('');
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Saving the session swaps the navigator to the farm setup screens.
  const verify = useMutation({ mutationFn: (code: string) => signIn(phone, code, language) });
  const resend = useMutation({
    mutationFn: () => sendOtp(phone),
    onSuccess: () => {
      setWait(RESEND_SECONDS);
      showToast({ message: t('onboarding.otpSentAgain'), tone: 'success' });
    },
    onError: () => showToast({ message: t('common.networkError'), tone: 'danger' }),
  });

  const type = (code: string) => {
    verify.reset();
    setOtp(code);
    if (code.length === LENGTH) verify.mutate(code);
  };

  const code = verify.isError ? apiErrorCode(verify.error) : null;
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
    <OnboardingPage
      testID="otp-screen"
      title={t('onboarding.otpTitle')}
      hint={t('onboarding.otpHint', { phone: formatPhone(phone) })}
      onBack={navigation.goBack}
      footer={
        <>
          <AppButton
            testID="verify-otp-button"
            label={t('onboarding.verify')}
            onPress={() => verify.mutate(otp)}
            disabled={otp.length !== LENGTH}
            loading={verify.isPending}
          />
          <AppButton
            variant="text"
            icon="refresh"
            label={wait > 0 ? t('onboarding.resendIn', { seconds: wait }) : t('onboarding.resend')}
            disabled={wait > 0}
            loading={resend.isPending}
            onPress={() => resend.mutate()}
          />
        </>
      }
    >
      <Row accessible accessibilityLabel={t('onboarding.otpDigits', { n: otp.length })}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <View key={i} style={[styles.box, i === otp.length && styles.boxNext]}>
            <AppText variant="title">{otp[i] ?? ''}</AppText>
          </View>
        ))}
      </Row>
      {error ? (
        <FieldError text={error} />
      ) : (
        <Row>
          <Icon name="message-processing-outline" size={22} color={colors.textSecondary} />
          <AppText variant="caption" style={styles.flex}>
            {__DEV__ ? t('onboarding.devOtpHint', { otp: DEV_OTP }) : t('onboarding.autoRead')}
          </AppText>
        </Row>
      )}
      <BigNumberPad value={otp} onChange={type} maxLength={LENGTH} keepZeros />
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  box: {
    flex: 1,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  boxNext: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
});
