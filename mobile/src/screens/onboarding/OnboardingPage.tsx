import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Icon, Row, Stack, listenNameOf, VoiceHelpButton } from '@/components';
import { colors, spacing, touch } from '@/theme';

/** Light page used by the first-run screens: title, one task, one big button. */
export function OnboardingPage({
  title,
  hint,
  onBack,
  children,
  footer,
  testID,
}: {
  title: string;
  hint?: string;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  testID: string;
}) {
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { paddingTop: insets.top }]}
      testID={testID}
    >
      <Row between style={styles.top}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={onBack}
            style={styles.back}
          >
            <Icon name="arrow-left" size={26} color={colors.textPrimary} />
            <AppText variant="bold">{t('common.back')}</AppText>
          </Pressable>
        ) : (
          <View />
        )}
        <VoiceHelpButton page={listenNameOf(testID)} />
      </Row>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Stack>
          <AppText variant="title" accessibilityRole="header">
            {title}
          </AppText>
          {hint ? <AppText color="textSecondary">{hint}</AppText> : null}
        </Stack>
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>{footer}</View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  top: { minHeight: touch.button, paddingHorizontal: spacing.md },
  back: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  content: { flexGrow: 1, padding: spacing.md, paddingTop: spacing.sm, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
});
