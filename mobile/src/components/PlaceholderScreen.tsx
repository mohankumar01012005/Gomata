import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Screen } from './Screen';

export function PlaceholderScreen({
  icon,
  title,
  subtitle,
  testID,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  testID?: string;
}) {
  return (
    <Screen edges={[]}>
      <View style={styles.center} testID={testID}>
        <Icon name={icon} size={88} color={colors.primary} />
        <AppText variant="heading">{title}</AppText>
        <AppText style={styles.subtitle}>{subtitle}</AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  subtitle: { textAlign: 'center', color: colors.textMuted, maxWidth: 320 },
});
