import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { requestOtp } from '@/api/auth';
import { apiErrorCode } from '@/api/client';
import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { BigInput } from '@/components/BigInput';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import type { OnboardingStackParamList } from '@/navigation/types';
import { colors, fontSizes, radius, spacing, touch } from '@/theme';
import { isValidIndianPhone, sanitizePhoneInput } from '@/utils/phone';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Phone'>;

export function PhoneScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const [digits, setDigits] = useState('');
  const valid = isValidIndianPhone(digits);

  const mutation = useMutation({
    mutationFn: () => requestOtp(digits),
    onSuccess: data => navigation.navigate('Otp', { phone: data.phone }),
  });

  const error = mutation.isError
    ? apiErrorCode(mutation.error) === 'network'
      ? t('common.networkError')
      : apiErrorCode(mutation.error) === 'invalid_phone'
      ? t('onboarding.phoneInvalid')
      : t('common.error')
    : digits.length === 10 && !valid
    ? t('onboarding.phoneInvalid')
    : null;

  return (
    <Screen scroll>
      <View style={styles.header} testID="phone-screen">
        <Icon name="phone-outline" size={56} color={colors.primary} />
        <AppText variant="heading" style={styles.center}>
          {t('onboarding.phoneTitle')}
        </AppText>
        <AppText variant="caption" style={styles.center}>
          {t('onboarding.phoneHint')}
        </AppText>
      </View>

      <View style={styles.row}>
        <View style={styles.prefix}>
          <AppText style={styles.prefixText}>+91</AppText>
        </View>
        <BigInput
          testID="phone-input"
          style={styles.input}
          value={digits}
          onChangeText={v => setDigits(sanitizePhoneInput(v))}
          placeholder={t('onboarding.phonePlaceholder')}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={10}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={() => valid && mutation.mutate()}
        />
      </View>

      {error ? <AppText style={styles.error}>{error}</AppText> : null}

      <BigButton
        testID="send-otp-button"
        label={t('onboarding.sendOtp')}
        icon="message-processing-outline"
        onPress={() => mutation.mutate()}
        disabled={!valid}
        loading={mutation.isPending}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.sm, marginVertical: spacing.xl },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  prefix: {
    minHeight: touch.button + 4,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.primaryLight,
  },
  prefixText: { fontSize: fontSizes.xl, fontWeight: '700' },
  input: { flex: 1, letterSpacing: 2 },
  error: { color: colors.danger, fontSize: fontSizes.md },
});
