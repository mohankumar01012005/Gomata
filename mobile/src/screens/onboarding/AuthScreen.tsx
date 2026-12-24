import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PASSWORD_MIN } from '@/api/auth';
import {
  AppButton,
  AppText,
  FieldError,
  FormField,
  Icon,
  Logo,
  LOGO,
  LOGO_SPLASH_SCALE,
  VoiceHelpButton,
} from '@/components';
import { useAppStore } from '@/store/appStore';
import { colors, spacing, touch } from '@/theme';
import { isValidEmail } from '@/utils/email';
import { authErrorText } from './authErrors';
import { useAuthMotion, type AuthMode } from './authMotion';
import { AuthWaves, EDGE, SheetEdge } from './AuthWaves';
import { PasswordField } from './PasswordField';
import { logIn, signUp } from './session';

const SHEET_RADIUS = 28;
/** Label, input and gap: used only until the real height of the name field is known. */
const NAME_HEIGHT = 100;

/** The hidden half of the screen cannot be touched, focused or read aloud. */
const shownWhen = (shown: boolean) =>
  ({
    pointerEvents: shown ? 'auto' : 'none',
    importantForAccessibility: shown ? 'auto' : 'no-hide-descendants',
    accessibilityElementsHidden: !shown,
  } as const);

/** Two versions of the same spot, one for each mode. The taller one sets the height. */
function Swap({
  mode,
  progress,
  solid,
  login,
  signup,
}: {
  mode: AuthMode;
  progress: Animated.Value;
  /** Same shape in both modes: the second one fades in on top, so the background never blinks. */
  solid?: boolean;
  login: ReactNode;
  signup: ReactNode;
}) {
  const opacity = useMemo(
    () => ({
      login: solid ? 1 : progress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 0, 0] }),
      signup: solid
        ? progress.interpolate({ inputRange: [0, 0.35, 0.65, 1], outputRange: [0, 0, 1, 1] })
        : progress.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0, 1] }),
    }),
    [progress, solid],
  );
  return (
    <View>
      <Animated.View style={{ opacity: opacity.login }} {...shownWhen(mode === 'login')}>
        {login}
      </Animated.View>
      <Animated.View
        style={[styles.onTop, { opacity: opacity.signup }]}
        {...shownWhen(mode === 'signup')}
      >
        {signup}
      </Animated.View>
    </View>
  );
}

function Heading({
  title,
  hint,
  color,
}: {
  title: string;
  hint: string;
  color: 'onBrand' | 'onPrimary';
}) {
  return (
    <>
      <AppText variant="title" color={color} accessibilityRole="header">
        {title}
      </AppText>
      <AppText color={color}>{hint}</AppText>
    </>
  );
}

function SwitchLink({
  question,
  action,
  onPress,
  testID,
}: {
  question: string;
  action: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${question} ${action}`}
      onPress={onPress}
      style={styles.link}
    >
      <AppText color="textSecondary">{question}</AppText>
      <AppText variant="bold" color="primaryPressed">
        {action}
      </AppText>
    </Pressable>
  );
}

/**
 * Splash -> Log in <-> Sign up, as one continuous screen.
 *
 * Both modes share one form. The email and password fields never move: for sign-up the sheet
 * slides up by the height of the name field and uncovers it.
 */
export function AuthScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const language = useAppStore(s => s.language) ?? 'en';
  const { motion, mode, switchTo } = useAuthMotion();
  const isSignup = mode === 'signup';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [nameHeight, setNameHeight] = useState(NAME_HEIGHT);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [titleHeight, setTitleHeight] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY],
  );
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  // Saving the session swaps the navigator to the farm setup screens (or straight to Today).
  const submit = useMutation({
    mutationFn: () =>
      isSignup ? signUp({ name, email, password, language }) : logIn(email, password, language),
  });

  const problems = {
    name: isSignup && !name.trim() ? t('auth.nameRequired') : null,
    email: !isValidEmail(email) ? t('auth.emailInvalid') : null,
    password:
      isSignup && password.length < PASSWORD_MIN
        ? t('auth.passwordShort', { min: PASSWORD_MIN })
        : null,
  };
  const filled = !!email.trim() && !!password && (!isSignup || !!name.trim());
  const go = () => {
    setTried(true);
    if (!filled || problems.name || problems.email || problems.password) return;
    submit.mutate();
  };
  const edit = (setter: (v: string) => void) => (v: string) => {
    submit.reset();
    setter(v);
  };
  const change = (next: AuthMode) => {
    if (submit.isPending) return;
    Keyboard.dismiss();
    setTried(false);
    submit.reset();
    switchTo(next);
  };

  // The phone's Back button returns from sign-up to log in.
  const busy = submit.isPending;
  useEffect(() => {
    if (!isSignup) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) {
        setTried(false);
        switchTo('login');
      }
      return true;
    });
    return () => sub.remove();
  }, [isSignup, busy, switchTo]);

  const { width, height } = frame;
  // The log in title hangs below the header, over the place where the name field is hidden.
  const loginTitleBottom = EDGE.above + spacing.sm - nameHeight;
  const waveSpace =
    headerHeight && titleHeight ? headerHeight - loginTitleBottom - titleHeight : height;
  const moves = useMemo(() => {
    const { intro, mode: m } = motion;
    const between = (v: Animated.Value, from: number, to: number) =>
      v.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
    const sheet = (introValue: Animated.Value, modeValue: Animated.Value, extra = 0) => ({
      transform: [
        { translateY: between(introValue, height, 0) },
        { translateY: between(modeValue, nameHeight + extra, 0) },
      ],
    });
    const logoX = width / 2 - (spacing.md + LOGO.width / 2);
    const logoY = height / 2 - (insets.top + touch.button / 2);
    return {
      logo: {
        transform: [
          { translateX: between(intro.logo, logoX, 0) },
          { translateY: between(intro.logo, logoY, 0) },
          { scale: between(intro.logo, LOGO_SPLASH_SCALE, 1) },
        ],
      },
      // At rest in log in mode: just under the sheet edge, so no orange hairline shows.
      accent: sheet(intro.accent, m.accent, 3),
      sheet: sheet(intro.sheet, m.sheet),
      content: { opacity: intro.content },
      form: { transform: [{ translateY: between(intro.sheet, height, 0) }] },
      loginTitle: {
        opacity: m.content.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 0, 0] }),
        transform: [{ translateX: between(m.content, 0, -40) }],
      },
      signupTitle: {
        opacity: m.content.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0, 1] }),
        transform: [{ translateX: between(m.content, 40, 0) }],
      },
      // Follows the sheet, so the field is only seen once the sheet is behind it.
      name: {
        opacity: m.sheet.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0, 0, 1] }),
        transform: [{ translateY: between(m.sheet, 60, 0) }],
      },
      hint: { opacity: m.content },
    };
  }, [motion, width, height, insets.top, nameHeight]);

  return (
    <View style={styles.root} testID={isSignup ? 'signup-screen' : 'login-screen'}>
      <StatusBar barStyle={isSignup ? 'light-content' : 'dark-content'} />
      <KeyboardAvoidingView behavior="padding" style={styles.keyboard}>
        <View style={styles.page}>
          <AuthWaves
            motion={motion}
            width={width}
            height={height}
            space={waveSpace}
            scrollY={scrollY}
          />
          <Animated.ScrollView
            onScroll={onScroll}
            scrollEventThrottle={16}
            style={styles.flex}
            contentContainerStyle={{ minHeight: height }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
            overScrollMode="never"
          >
            <View
              style={[styles.header, { paddingTop: insets.top }]}
              onLayout={e => setHeaderHeight(Math.round(e.nativeEvent.layout.height))}
            >
              <View style={styles.top}>
                <Animated.View style={moves.logo}>
                  <Swap
                    mode={mode}
                    progress={motion.mode.content}
                    login={<Logo />}
                    signup={
                      <Pressable
                        testID="signup-back"
                        accessibilityRole="button"
                        accessibilityLabel={t('common.back')}
                        onPress={() => change('login')}
                        style={styles.back}
                      >
                        <Icon name="arrow-left" size={26} color={colors.onPrimary} />
                        <AppText variant="bold" color="onPrimary">
                          {t('common.back')}
                        </AppText>
                      </Pressable>
                    }
                  />
                </Animated.View>
                <Animated.View style={moves.content}>
                  <Swap
                    mode={mode}
                    progress={motion.mode.content}
                    login={<VoiceHelpButton dark page="login" />}
                    signup={<VoiceHelpButton blue page="signup" />}
                  />
                </Animated.View>
              </View>
              <Animated.View style={[styles.titles, moves.content]}>
                <Animated.View style={moves.signupTitle} {...shownWhen(isSignup)}>
                  <Heading
                    color="onPrimary"
                    title={t('auth.signupTitle')}
                    hint={t('auth.signupHint')}
                  />
                </Animated.View>
                <Animated.View
                  style={[styles.loginTitle, { bottom: loginTitleBottom }, moves.loginTitle]}
                  onLayout={e => setTitleHeight(Math.round(e.nativeEvent.layout.height))}
                  {...shownWhen(!isSignup)}
                >
                  <Heading
                    color="onBrand"
                    title={t('auth.loginTitle')}
                    hint={t('auth.loginHint')}
                  />
                </Animated.View>
              </Animated.View>
            </View>

            <View style={[styles.body, { paddingBottom: insets.bottom + spacing.md }]}>
              <Animated.View style={[styles.sheet, styles.accent, moves.accent]}>
                <SheetEdge progress={motion.mode.accent} width={width} color={colors.brandSoft} />
              </Animated.View>
              <Animated.View style={[styles.sheet, moves.sheet]}>
                <SheetEdge progress={motion.mode.sheet} width={width} color={colors.background} />
              </Animated.View>

              <Animated.View style={moves.form}>
                <Animated.View
                  style={[styles.field, moves.name]}
                  onLayout={e => setNameHeight(Math.round(e.nativeEvent.layout.height))}
                  {...shownWhen(isSignup)}
                >
                  <FormField
                    testID="name-input"
                    label={t('auth.name')}
                    value={name}
                    onChangeText={edit(setName)}
                    error={tried ? problems.name : null}
                    editable={isSignup}
                    autoCapitalize="words"
                    autoComplete="name"
                    textContentType="name"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </Animated.View>
                <View style={styles.field}>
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
                </View>
                <PasswordField
                  ref={passwordRef}
                  testID="password-input"
                  label={t('auth.password')}
                  value={password}
                  onChangeText={edit(setPassword)}
                  error={tried ? problems.password : null}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  textContentType={isSignup ? 'newPassword' : 'password'}
                  returnKeyType="go"
                  onSubmitEditing={go}
                />
                <Animated.View style={moves.hint} {...shownWhen(isSignup)}>
                  <AppText variant="caption">
                    {t('auth.passwordHint', { min: PASSWORD_MIN })}
                  </AppText>
                </Animated.View>
                {submit.isError ? <FieldError text={authErrorText(submit.error, t)} /> : null}
                <View style={styles.actions}>
                  <Swap
                    solid
                    mode={mode}
                    progress={motion.mode.content}
                    login={
                      <AppButton
                        testID="login-button"
                        icon="login"
                        label={t('auth.login')}
                        onPress={go}
                        disabled={!filled}
                        loading={busy}
                      />
                    }
                    signup={
                      <AppButton
                        testID="signup-button"
                        icon="account-check-outline"
                        label={t('auth.signup')}
                        onPress={go}
                        disabled={!filled}
                        loading={busy}
                      />
                    }
                  />
                  <Swap
                    mode={mode}
                    progress={motion.mode.content}
                    login={
                      <SwitchLink
                        testID="go-signup"
                        question={t('auth.noAccount')}
                        action={t('auth.createAccount')}
                        onPress={() => change('signup')}
                      />
                    }
                    signup={
                      <SwitchLink
                        testID="go-login"
                        question={t('auth.haveAccount')}
                        action={t('auth.loginInstead')}
                        onPress={() => change('login')}
                      />
                    }
                  />
                </View>
              </Animated.View>
            </View>
          </Animated.ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.brand },
  flex: { flex: 1 },
  // The sheet colour shows below the page while the keyboard opens and closes.
  keyboard: { flex: 1, backgroundColor: colors.background },
  page: { flex: 1, backgroundColor: colors.brand },
  onTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  header: { flexGrow: 1, justifyContent: 'space-between' },
  top: {
    minHeight: touch.button,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: { height: LOGO.height, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  titles: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.md },
  loginTitle: { position: 'absolute', left: spacing.md, right: spacing.md },
  body: { paddingHorizontal: spacing.md, paddingTop: spacing.lg },
  // Reaches far below the form: in log in mode it sits lower by the height of the name field.
  sheet: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    backgroundColor: colors.background,
  },
  accent: { backgroundColor: colors.brandSoft },
  field: { paddingBottom: spacing.md },
  actions: { paddingTop: spacing.md, gap: spacing.sm },
  link: {
    minHeight: touch.min,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.sm,
  },
});
