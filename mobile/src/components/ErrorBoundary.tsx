import { Component, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import i18n from '@/i18n';
import { saveError } from '@/reports/reports';
import { colors, spacing } from '@/theme';
import { AppButton } from './AppButton';
import { AppText } from './AppText';
import { Illustration } from './Illustration';

/** Without this, one mistake on one page closes the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(err: unknown) {
    saveError(err, false);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={styles.root} testID="error-screen">
        <Illustration name="error" />
        <AppText variant="heading" center>
          {i18n.t('common.crashTitle')}
        </AppText>
        <AppText center>{i18n.t('common.crashText')}</AppText>
        <AppButton
          testID="error-retry"
          label={i18n.t('common.crashBack')}
          onPress={() => this.setState({ failed: false })}
        />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
});
