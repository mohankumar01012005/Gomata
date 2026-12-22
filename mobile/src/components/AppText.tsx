import { StyleSheet, Text, type TextProps } from 'react-native';
import { colors, fontSizes } from '@/theme';

type Variant = 'title' | 'heading' | 'body' | 'caption';

export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text {...rest} style={[styles.base, styles[variant], style]} />;
}

const styles = StyleSheet.create({
  base: { color: colors.text },
  title: { fontSize: fontSizes.xxl, fontWeight: '700' },
  heading: { fontSize: fontSizes.xl, fontWeight: '700' },
  body: { fontSize: fontSizes.md, lineHeight: fontSizes.md * 1.4 },
  caption: { fontSize: fontSizes.sm, color: colors.textMuted },
});
