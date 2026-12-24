import { ActivityIndicator, Keyboard, Pressable, StyleSheet } from 'react-native';
import { colors, fontSizes, radius, spacing, touch, type ColorName } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'text' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  /** Share a row equally with a second button. */
  flex?: boolean;
  /** 48dp tall, for use inside cards. */
  compact?: boolean;
  testID?: string;
}

const FOREGROUND: Record<NonNullable<AppButtonProps['variant']>, ColorName> = {
  primary: 'onPrimary',
  secondary: 'textPrimary',
  text: 'primaryPressed',
  danger: 'onPrimary',
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  flex,
  compact,
  testID,
}: AppButtonProps) {
  const inactive = !!(disabled || loading);
  const fg: ColorName = disabled && variant !== 'text' ? 'textSecondary' : FOREGROUND[variant];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      onPress={() => {
        // Otherwise the keyboard can hide what comes next, such as why a password was refused.
        Keyboard.dismiss();
        onPress();
      }}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        flex && styles.flex,
        styles[variant],
        pressed && (variant === 'primary' ? styles.primaryPressed : styles.pressed),
        disabled && (variant === 'text' ? styles.faded : styles.disabled),
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[fg]} size="large" />
      ) : (
        <>
          {icon ? <Icon name={icon} size={24} color={colors[fg]} /> : null}
          <AppText color={fg} center style={styles.label}>
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touch.button,
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: touch.min, paddingVertical: spacing.xs },
  // Side by side when both fit; in a `wrap` row they stack instead of breaking words.
  flex: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', maxWidth: '100%' },
  primary: { backgroundColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  secondary: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.primary },
  text: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.danger },
  pressed: { opacity: 0.8 },
  disabled: { backgroundColor: colors.neutralTint, borderColor: colors.border },
  faded: { opacity: 0.5 },
  label: { flexShrink: 1, fontSize: fontSizes.lg, lineHeight: 26, fontWeight: '700' },
});
