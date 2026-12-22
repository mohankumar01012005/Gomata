import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { create } from 'zustand';
import { colors, radius, spacing, touch } from '@/theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface ToastData {
  message: string;
  tone?: 'info' | 'success' | 'danger';
  onUndo?: () => void;
}

const useToast = create<{ toast: (ToastData & { id: number }) | null }>(() => ({ toast: null }));
let nextId = 1;

export const showToast = (toast: ToastData) =>
  useToast.setState({ toast: { ...toast, id: nextId++ } });
export const hideToast = () => useToast.setState({ toast: null });

/** Message at the bottom of the screen, with Undo after a save or delete. */
export function ToastHost() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const toast = useToast(s => s.toast);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, toast.onUndo ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);
  if (!toast) return null;
  const danger = toast.tone === 'danger';
  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { bottom: insets.bottom + touch.tabBar + spacing.md }]}
    >
      <View style={styles.toast} accessibilityLiveRegion="polite" testID="toast">
        <Icon
          name={danger ? 'alert-circle' : toast.tone === 'success' ? 'check-circle' : 'information'}
          size={26}
          color={
            danger
              ? colors.dangerOnDark
              : toast.tone === 'success'
              ? colors.positiveOnDark
              : colors.onDark
          }
        />
        <AppText color="onDark" style={styles.text}>
          {toast.message}
        </AppText>
        {toast.onUndo ? (
          <Pressable
            testID="toast-undo"
            accessibilityRole="button"
            accessibilityLabel={t('common.undo')}
            onPress={() => {
              hideToast();
              toast.onUndo?.();
            }}
            style={styles.undo}
          >
            <Icon name="undo" size={22} color={colors.onDark} />
            <AppText variant="bold" color="onDark">
              {t('common.undo')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.md, right: spacing.md },
  toast: {
    minHeight: touch.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.dark,
  },
  text: { flex: 1, paddingVertical: spacing.sm },
  undo: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.darkRaised,
  },
});
