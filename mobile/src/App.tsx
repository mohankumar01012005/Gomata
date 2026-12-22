import { DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { AppText } from '@/components/AppText';
import { BigButton } from '@/components/BigButton';
import { initDb } from '@/db';
import i18n from '@/i18n';
import { RootNavigator } from '@/navigation/RootNavigator';
import { useAppStore } from '@/store/appStore';
import { colors, spacing } from '@/theme';

const navTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
};

type BootState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

/** Open + migrate the local DB, then restore the persisted session from it. */
function useBootstrap() {
  const [state, setState] = useState<BootState>({ status: 'loading' });
  const boot = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      await initDb();
      await useAppStore.persist.rehydrate();
      setState({ status: 'ready' });
    } catch (err) {
      console.error('Bootstrap failed', err);
      setState({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, []);
  useEffect(() => {
    void boot();
  }, [boot]);
  return { state, retry: boot };
}

function Splash({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <View style={styles.splash}>
      <AppText variant="title" style={styles.splashTitle}>
        Gomata
      </AppText>
      {error ? (
        <>
          <AppText style={styles.splashError}>{error}</AppText>
          {onRetry ? <BigButton label={i18n.t('common.retry')} onPress={onRetry} /> : null}
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.textOnPrimary} />
      )}
    </View>
  );
}

export default function App() {
  const { state, retry } = useBootstrap();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      {state.status === 'ready' ? (
        <QueryClientProvider client={queryClient}>
          <NavigationContainer theme={navTheme}>
            <RootNavigator />
          </NavigationContainer>
        </QueryClientProvider>
      ) : (
        <Splash error={state.status === 'error' ? state.message : undefined} onRetry={retry} />
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.primary,
  },
  splashTitle: { color: colors.textOnPrimary },
  splashError: { color: colors.textOnPrimary, textAlign: 'center' },
});
