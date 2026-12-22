import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { colors, spacing, type SpacingName } from '@/theme';

interface BoxProps extends ViewProps {
  children?: ReactNode;
  gap?: SpacingName;
  /** Fill the free space of the parent row or column. */
  flex?: boolean;
}

export function Row({
  gap = 'sm',
  flex,
  wrap,
  between,
  top,
  style,
  ...rest
}: BoxProps & { wrap?: boolean; between?: boolean; top?: boolean }) {
  return (
    <View
      {...rest}
      style={[
        styles.row,
        { gap: spacing[gap] },
        flex && styles.flex,
        wrap && styles.wrap,
        between && styles.between,
        top && styles.top,
        style,
      ]}
    />
  );
}

export function Stack({
  gap = 'sm',
  flex,
  center,
  style,
  ...rest
}: BoxProps & { center?: boolean }) {
  return (
    <View
      {...rest}
      style={[{ gap: spacing[gap] }, flex && styles.flex, center && styles.center, style]}
    />
  );
}

export function Divider({ dark }: { dark?: boolean }) {
  return <View style={[styles.divider, dark && styles.dividerDark]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between' },
  top: { alignItems: 'flex-start' },
  center: { alignItems: 'center' },
  divider: { height: 1, backgroundColor: colors.border },
  dividerDark: { backgroundColor: colors.darkRaised },
});
