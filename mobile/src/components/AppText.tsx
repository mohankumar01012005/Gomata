import { StyleSheet, Text, type TextProps } from 'react-native';
import { useAppStore } from '@/store/appStore';
import { colors, fontFamilies, fontSizes, MAX_FONT_SCALE, type ColorName } from '@/theme';

export type TextVariant =
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bold'
  | 'caption'
  | 'tiny'
  | 'number'
  | 'numberLg';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: ColorName;
  center?: boolean;
}

/** Noto Sans for the chosen language. */
export const useFontFamily = () => fontFamilies[useAppStore(s => s.language) ?? 'en'];

export function AppText({
  variant = 'body',
  color = variant === 'caption' ? 'textSecondary' : 'textPrimary',
  center,
  style,
  ...rest
}: AppTextProps) {
  const fontFamily = useFontFamily();
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...rest}
      style={[
        styles[variant],
        { fontFamily, color: colors[color] },
        center && styles.center,
        style,
      ]}
    />
  );
}

// Line heights leave room for the taller marks of Indian scripts.
const size = (fontSize: number, bold = false) =>
  ({ fontSize, lineHeight: Math.round(fontSize * 1.4), fontWeight: bold ? '700' : '400' } as const);

const styles = StyleSheet.create({
  title: size(fontSizes.xxl, true),
  heading: size(fontSizes.xl, true),
  subheading: size(fontSizes.lg, true),
  body: size(fontSizes.md),
  bold: size(fontSizes.md, true),
  caption: size(fontSizes.sm),
  tiny: size(fontSizes.tiny, true),
  number: size(fontSizes.number, true),
  numberLg: size(fontSizes.numberLg, true),
  center: { textAlign: 'center' },
});
