import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { LanguageList } from '@/components/LanguageList';
import { Screen } from '@/components/Screen';
import { useAppStore } from '@/store/appStore';
import { colors, spacing } from '@/theme';

/**
 * First-launch language picker. Picking a language stores it; RootNavigator then drops
 * this screen and the stack moves on to the Phone screen automatically.
 */
export function LanguageScreen() {
  const { t } = useTranslation();
  const language = useAppStore(s => s.language);
  const setLanguage = useAppStore(s => s.setLanguage);

  return (
    <Screen scroll>
      <View style={styles.header} testID="language-screen">
        <Icon name="translate" size={56} color={colors.primary} />
        <AppText variant="title">{t('common.appName')}</AppText>
        <AppText variant="heading">{t('onboarding.chooseLanguage')}</AppText>
        <AppText variant="caption">{t('onboarding.chooseLanguageHint')}</AppText>
      </View>
      <LanguageList selected={language} onSelect={setLanguage} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.sm, marginVertical: spacing.lg },
});
