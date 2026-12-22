import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton, AppText, FieldError, FormField, Stack } from '@/components';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { isValidEmail } from '@/utils/email';
import { authErrorText } from './authErrors';
import { OnboardingPage } from './OnboardingPage';
import { PasswordField } from './PasswordField';
import { logIn } from './session';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const language = useAppStore(s => s.language) ?? 'en';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  // Saving the session swaps the navigator to the farm setup screens (or straight to Today).
  const submit = useMutation({ mutationFn: () => logIn(email, password, language) });

  const emailError = tried && !isValidEmail(email) ? t('auth.emailInvalid') : null;
  const go = () => {
    setTried(true);
    if (!isValidEmail(email) || !password) return;
    submit.mutate();
  };
  const edit = (setter: (v: string) => void) => (v: string) => {
    submit.reset();
    setter(v);
  };

  return (
    <OnboardingPage
      testID="login-screen"
      title={t('auth.loginTitle')}
      hint={t('auth.loginHint')}
      footer={
        <AppButton
          testID="login-button"
          icon="login"
          label={t('auth.login')}
          onPress={go}
          disabled={!email.trim() || !password}
          loading={submit.isPending}
        />
      }
    >
      <FormField
        testID="email-input"
        label={t('auth.email')}
        placeholder={t('auth.emailPlaceholder')}
        value={email}
        onChangeText={edit(setEmail)}
        error={emailError}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordField
        ref={passwordRef}
        testID="password-input"
        label={t('auth.password')}
        value={password}
        onChangeText={edit(setPassword)}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={go}
      />
      {submit.isError ? <FieldError text={authErrorText(submit.error, t)} /> : null}
      <Stack gap="xs">
        <AppText color="textSecondary" style={styles.center}>
          {t('auth.noAccount')}
        </AppText>
        <AppButton
          testID="go-signup"
          variant="text"
          icon="account-plus-outline"
          label={t('auth.createAccount')}
          onPress={() => navigation.navigate('SignUp')}
        />
      </Stack>
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
