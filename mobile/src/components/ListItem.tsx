import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, spacing, type ColorName } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Stack } from './layout';

interface Props {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: ColorName;
  left?: ReactNode;
  right?: ReactNode;
  value?: string;
  valueColor?: ColorName;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

/** One row in a list: icon, words, optional value. */
export const ListItem = memo(function ListItemView({
  title,
  subtitle,
  icon,
  iconColor = 'primaryPressed',
  left,
  right,
  value,
  valueColor = 'textPrimary',
  onPress,
  disabled,
  testID,
}: Props) {
  const body = (
    <>
      {left ??
        (icon ? (
          <Icon name={icon} size={28} color={colors[disabled ? 'textSecondary' : iconColor]} />
        ) : null)}
      <Stack flex gap="xs">
        <AppText variant="bold" color={disabled ? 'textSecondary' : 'textPrimary'}>
          {title}
        </AppText>
        {subtitle ? <AppText variant="caption">{subtitle}</AppText> : null}
      </Stack>
      {value ? (
        <AppText variant="subheading" color={valueColor} style={styles.value}>
          {value}
        </AppText>
      ) : null}
      {right}
      {onPress && !right && !disabled ? (
        <Icon name="chevron-right" size={26} color={colors.textSecondary} />
      ) : null}
    </>
  );
  if (!onPress) return <View style={styles.row}>{body}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { backgroundColor: colors.primaryTint },
  value: { maxWidth: '45%', textAlign: 'right' },
});
