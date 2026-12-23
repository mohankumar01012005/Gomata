import { StyleSheet, View } from 'react-native';
import { fontSizes, spacing } from '@/theme';
import { AppText } from './AppText';
import { SpeciesIcon } from './SpeciesIcon';

const MARK = 44;

/** Fixed size, so the login screen can move the logo from the splash position without measuring. */
export const LOGO = { width: MARK + spacing.sm + 104, height: 48 } as const;

/** How much bigger the logo is in the middle of the splash screen. */
export const LOGO_SPLASH_SCALE = 1.5;

/** Cow mark and app name, for dark backgrounds. */
export function Logo() {
  return (
    <View style={styles.logo} accessible accessibilityLabel="Gomata">
      <SpeciesIcon species="cow" size={MARK} />
      <AppText color="onDark" numberOfLines={1} maxFontSizeMultiplier={1} style={styles.name}>
        Gomata
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  logo: { ...LOGO, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, fontSize: fontSizes.xxl, lineHeight: 36, fontWeight: '700' },
});
