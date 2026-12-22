import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, type TextInputInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PASSWORD_MIN } from '@/api/auth';
import { AppButton, AppText, FieldError, FormField, Stack } from '@/components';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { isValidEmail } from '@/utils/email';
import { authErrorText } from './authErrors';
import { OnboardingPage } from './OnboardingPage';
import { PasswordField } from './PasswordField';
import { signUp } from './session';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'SignUp'>;

export function SignUpScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const language = useAppStore(s => s.language) ?? 'en';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  // Saving the session swaps the navigator to the farm setup screens.
  const submit = useMutation({ mutationFn: () => signUp({ name, email, password, language }) });

  const problems = {
    name: !name.trim() ? t('auth.nameRequired') : null,
    email: !isValidEmail(email) ? t('auth.emailInvalid') : null,
    password:
      password.length < PASSWORD_MIN ? t('auth.passwordShort', { min: PASSWORD_MIN }) : null,
  };
  const go = () => {
    setTried(true);
    if (problems.name || problems.email || problems.password) return;
    submit.mutate();
  };
  const edit = (setter: (v: string) => void) => (v: string) => {
    submit.reset();
    setter(v);
  };

  return (
    <OnboardingPage
      testID="signup-screen"
      title={t('auth.signupTitle')}
      hint={t('auth.signupHint')}
      onBack={navigation.goBack}
      footer={
        <AppButton
          testID="signup-button"
          icon="account-check-outline"
          label={t('auth.signup')}
          onPress={go}
          disabled={!name.trim() || !email.trim() || !password}
          loading={submit.isPending}
        />
      }
    >
      <FormField
        testID="name-input"
        label={t('auth.name')}
        value={name}
        onChangeText={edit(setName)}
        error={tried ? problems.name : null}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <FormField
        ref={emailRef}
        testID="email-input"
        label={t('auth.email')}
        placeholder={t('auth.emailPlaceholder')}
        value={email}
        onChangeText={edit(setEmail)}
        error={tried ? problems.email : null}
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
        hint={t('auth.passwordHint', { min: PASSWORD_MIN })}
        value={password}
        onChangeText={edit(setPassword)}
        error={tried ? problems.password : null}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={go}
      />
      {submit.isError ? <FieldError text={authErrorText(submit.error, t)} /> : null}
      <Stack gap="xs">
        <AppText color="textSecondary" style={styles.center}>
          {t('auth.haveAccount')}
        </AppText>
        <AppButton
          testID="go-login"
          variant="text"
          icon="login"
          label={t('auth.loginInstead')}
          onPress={navigation.goBack}
        />
      </Stack>
    </OnboardingPage>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
});
