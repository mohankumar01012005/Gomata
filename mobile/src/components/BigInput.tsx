import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { colors, fontSizes, radius, spacing, touch } from '@/theme';

/** Large numeric-friendly text input (phone, OTP, litres…). React 19: `ref` is a normal prop. */
export function BigInput({ style, ...rest }: TextInputProps) {
  return (
    <TextInput placeholderTextColor={colors.textMuted} {...rest} style={[styles.input, style]} />
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: touch.button + 4,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.xl,
    color: colors.text,
  },
});
