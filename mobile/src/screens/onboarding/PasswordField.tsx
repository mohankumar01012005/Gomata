import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, FormField, Icon, Stack, type FormFieldProps } from '@/components';
import { colors, spacing, touch } from '@/theme';

/**
 * Password input with a big "Show password" switch under it, so people can check what they
 * typed instead of typing it twice.
 */
export function PasswordField({ label, hint, error, ...rest }: Omit<FormFieldProps, 'voice'>) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Stack gap="xs">
      <FormField
        label={label}
        hint={hint}
        error={error}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        {...rest}
      />
      <Pressable
        testID="toggle-password"
        accessibilityRole="switch"
        accessibilityState={{ checked: visible }}
        accessibilityLabel={t('auth.showPassword')}
        onPress={() => setVisible(v => !v)}
        style={styles.toggle}
      >
        <Icon
          name={visible ? 'eye-off-outline' : 'eye-outline'}
          size={24}
          color={colors.primaryPressed}
        />
        <AppText variant="bold" color="primaryPressed">
          {visible ? t('auth.hidePassword') : t('auth.showPassword')}
        </AppText>
      </Pressable>
    </Stack>
  );
}

const styles = StyleSheet.create({
  toggle: {
    minHeight: touch.min,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
