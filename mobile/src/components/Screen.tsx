import { useNavigation } from '@react-navigation/native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors, spacing, touch } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { listenNameOf, VoiceHelpButton } from './states';
import { OfflineBanner } from './SyncStatus';

interface Props {
  title: string;
  /** Extra line in the header, e.g. farm name and sync status. */
  headerExtra?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
  /** Buttons that stay visible at the bottom. */
  footer?: ReactNode;
  /** false when the child is a FlatList. */
  scroll?: boolean;
  /** Bottom-tab screen: no back button, and the tab bar covers the bottom edge. */
  tab?: boolean;
  /** Runs instead of going back (multi-step forms). */
  onBack?: () => void;
  /** What "Listen" reads. Otherwise the text of the page, found by its testID. */
  listenText?: string;
  testID?: string;
}

/** Icon with a word under it. */
export function HeaderButton({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.headerButton}
    >
      <Icon name={icon} size={26} color={colors.onBrand} />
      <AppText variant="tiny" color="onBrand">
        {label}
      </AppText>
    </Pressable>
  );
}

/** Standard page: tangerine header with voice help, offline banner, light content, fixed footer. */
export function Screen({
  title,
  headerExtra,
  headerRight,
  children,
  footer,
  scroll = true,
  tab,
  onBack,
  listenText,
  testID,
}: Props) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { t } = useTranslation();
  return (
    <View style={styles.root} testID={testID}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.xs }]}>
        <View style={styles.headerRow}>
          {tab ? null : (
            <HeaderButton
              testID="header-back"
              icon="arrow-left"
              label={t('common.back')}
              onPress={onBack ?? navigation.goBack}
            />
          )}
          <AppText
            variant="heading"
            color="onBrand"
            accessibilityRole="header"
            style={[styles.title, tab && styles.tabTitle]}
          >
            {title}
          </AppText>
          <VoiceHelpButton dark page={listenNameOf(testID)} text={listenText} />
          {headerRight}
        </View>
        {headerExtra}
      </View>
      <OfflineBanner />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={styles.flex}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
      {tab ? null : <View style={[styles.systemBar, { height: insets.bottom }]} />}
    </View>
  );
}

export const listContent = {
  padding: spacing.md,
  gap: spacing.md,
  paddingBottom: spacing.xxl,
} as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    backgroundColor: colors.brand,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  headerRow: { minHeight: touch.button, flexDirection: 'row', alignItems: 'center' },
  headerButton: {
    minWidth: touch.min + 8,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  title: { flex: 1, paddingHorizontal: spacing.sm },
  tabTitle: { paddingLeft: spacing.sm },
  content: listContent,
  footer: {
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  systemBar: { backgroundColor: colors.background },
});
