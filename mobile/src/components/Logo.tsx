import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { colors, fontSizes, spacing } from '@/theme';
import { AppText } from './AppText';

const MARK = 44;

/** Fixed size, so the login screen can move the logo from the splash position without measuring. */
export const LOGO = { width: MARK + spacing.sm + 104, height: 48 } as const;

/** How much bigger the logo is in the middle of the splash screen. */
export const LOGO_SPLASH_SCALE = 1.5;

/** Cream cow, for tangerine backgrounds. Same drawing as the app icon. */
function CowMark() {
  const { background: cream, brand, brandSoft, dark } = colors;
  return (
    <Svg width={MARK} height={MARK} viewBox="0 0 64 64">
      <Path
        d="M20 17C15 15 13 10 14 6c4 2 9 5 10 9zM44 17c5-2 7-7 6-11-4 2-9 5-10 9z"
        fill={dark}
      />
      <Ellipse cx="10" cy="25" rx="9" ry="5" fill={cream} transform="rotate(18 10 25)" />
      <Ellipse cx="54" cy="25" rx="9" ry="5" fill={cream} transform="rotate(-18 54 25)" />
      <Path d="M18 22c0-7 6-10 14-10s14 3 14 10v14c0 12-5 20-14 20s-14-8-14-20z" fill={cream} />
      <Path d="M32 12c4 0 6 6 5 14l-5 14-5-14c-1-8 1-14 5-14z" fill={brand} />
      <Ellipse cx="32" cy="48" rx="13" ry="9" fill={brandSoft} />
      <Circle cx="23" cy="29" r="2.6" fill={dark} />
      <Circle cx="41" cy="29" r="2.6" fill={dark} />
      <Circle cx="27" cy="48" r="2" fill={dark} />
      <Circle cx="37" cy="48" r="2" fill={dark} />
    </Svg>
  );
}

/** Cow mark and app name, for tangerine backgrounds. */
export function Logo() {
  return (
    <View style={styles.logo} accessible accessibilityLabel="Gomata">
      <CowMark />
      <AppText color="onBrand" numberOfLines={1} maxFontSizeMultiplier={1} style={styles.name}>
        Gomata
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { ...LOGO, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, fontSize: fontSizes.xxl, lineHeight: 36, fontWeight: '700' },
});
