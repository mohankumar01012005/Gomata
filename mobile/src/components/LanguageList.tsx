import { Pressable, StyleSheet, View } from 'react-native';
import { LANGUAGES, type LanguageCode } from '@/i18n';
import { colors, fontFamilies, radius, spacing } from '@/theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

/** Each language in its own script, large, so people can find theirs without reading English. */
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
            style={({ pressed }) => [styles.item, (active || pressed) && styles.itemActive]}
          >
            <View style={styles.texts}>
              <AppText variant="title" style={{ fontFamily: fontFamilies[lang.code] }}>
                {lang.nativeName}
              </AppText>
              {lang.code !== 'en' ? <AppText variant="caption">{lang.englishName}</AppText> : null}
            </View>
            <Icon
              name={active ? 'check-circle' : 'chevron-right'}
              size={32}
              color={active ? colors.primary : colors.textSecondary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  item: {
    minHeight: 80,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  itemActive: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  texts: { flex: 1 },
});
