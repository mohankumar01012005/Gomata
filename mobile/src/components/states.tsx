import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing, touch } from '@/theme';
import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Illustration, type IllustrationName } from './Illustration';
import { Row, Stack } from './layout';
import { showToast } from './Toast';

/** Plays a recorded help clip. Placeholder until the clips are recorded. */
/** `dark`: on a tangerine header. `blue`: on the blue sign-up header. */
export function VoiceHelpButton({
  dark,
  blue,
  wide,
  onPress,
}: {
  dark?: boolean;
  blue?: boolean;
  wide?: boolean;
  onPress?: () => void;
}) {
  const color = dark ? 'onBrand' : blue ? 'onPrimary' : 'primaryPressed';
  const { t } = useTranslation();
  return (
    <Pressable
      testID="voice-help"
      accessibilityRole="button"
      accessibilityLabel={t('common.listenHelp')}
      onPress={onPress ?? (() => showToast({ message: t('common.listenSoon') }))}
      style={wide ? styles.listenWide : [styles.listen, blue && styles.listenBlue]}
    >
      <Icon name="volume-high" size={26} color={colors[color]} />
      <AppText variant={wide ? 'bold' : 'tiny'} color={color}>
        {t('common.listen')}
      </AppText>
    </Pressable>
  );
}

export function EmptyState({
  art,
  text,
  action,
  actionIcon,
  onAction,
}: {
  art: IllustrationName;
  text: string;
  action?: string;
  actionIcon?: IconName;
  onAction?: () => void;
}) {
  return (
    <Stack center gap="md" style={styles.empty} testID="empty-state">
      <Illustration name={art} />
      <AppText variant="subheading" center>
        {text}
      </AppText>
      <VoiceHelpButton wide />
      {action && onAction ? (
        <View style={styles.full}>
          <AppButton label={action} icon={actionIcon} onPress={onAction} />
        </View>
      ) : null}
    </Stack>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      art="error"
      text={t('common.error')}
      action={t('common.retry')}
      actionIcon="refresh"
      onAction={onRetry}
    />
  );
}

/** Still, grey placeholder blocks while data loads (no animation, to save the phone). */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  const { t } = useTranslation();
  return (
    <Stack gap="md" accessible accessibilityLabel={t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <Row key={i} gap="md" style={styles.skeletonRow}>
          <View style={styles.skeletonIcon} />
          <Stack flex>
            <View style={styles.skeletonLine} />
            <View style={styles.skeletonShort} />
          </Stack>
        </Row>
      ))}
    </Stack>
  );
}

export interface QueryLike {
  isPending: boolean;
  isError: boolean;
  refetch: () => unknown;
}

/** Shows the skeleton, the error with Retry, or the content. */
export function QueryBoundary({
  queries,
  children,
}: {
  queries: QueryLike[];
  children: ReactNode;
}) {
  if (queries.some(q => q.isError))
    return <ErrorState onRetry={() => queries.forEach(q => q.refetch())} />;
  if (queries.some(q => q.isPending)) return <Skeleton />;
  return children;
}

const styles = StyleSheet.create({
  listen: {
    minWidth: touch.min + 8,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Ribbons pass behind this one, so it brings its own background.
  listenBlue: { borderRadius: radius.md, backgroundColor: colors.primaryPressed },
  listenWide: {
    minHeight: touch.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  empty: { paddingVertical: spacing.xl },
  full: { alignSelf: 'stretch' },
  skeletonRow: { padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  skeletonIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.neutralTint,
  },
  skeletonLine: { height: 18, borderRadius: 4, backgroundColor: colors.neutralTint },
  skeletonShort: { height: 14, width: '55%', borderRadius: 4, backgroundColor: colors.neutralTint },
});
