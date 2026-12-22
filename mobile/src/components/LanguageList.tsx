import { Pressable, StyleSheet, View } from 'react-native';
import { LANGUAGES, type LanguageCode } from '@/i18n';
import { colors, fontSizes, radius, spacing } from '@/theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Each language shown in its own script, large, so users can find theirs without reading English. */
export function LanguageList({
  selected,
  onSelect,
}: {
  selected: LanguageCode | null;
  onSelect: (code: LanguageCode) => void;
}) {
  return (
    <View style={styles.list}>
      {LANGUAGES.map(lang => {
        const active = lang.code === selected;
        return (
          <Pressable
            key={lang.code}
            testID={`language-${lang.code}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${lang.nativeName} (${lang.englishName})`}
            onPress={() => onSelect(lang.code)}
            android_ripple={{ color: 'rgba(0,0,0,0.08)' }}
            style={[styles.item, active && styles.itemActive]}
          >
            <View style={styles.texts}>
              <AppText style={styles.native}>{lang.nativeName}</AppText>
              {lang.code !== 'en' ? <AppText variant="caption">{lang.englishName}</AppText> : null}
            </View>
            {active ? <Icon name="check-circle" size={32} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  item: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  itemActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  texts: { flex: 1 },
  native: { fontSize: fontSizes.xl, fontWeight: '700' },
});
