import {
  DefaultTheme,
  NavigationContainer,
  type NavigationState,
  type Theme,
} from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/api/queryClient';
import { AppButton } from '@/components/AppButton';
import { AppText } from '@/components/AppText';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Logo, LOGO_SPLASH_SCALE } from '@/components/Logo';
import { hideToast, ToastHost } from '@/components/Toast';
import { initDb } from '@/db';
import { usePhotoFiles } from '@/media/photos';
import i18n from '@/i18n';
import { navigationRef } from '@/navigation/navigationRef';
import { RootNavigator } from '@/navigation/RootNavigator';
import { useAppStore } from '@/store/appStore';
import { pageOpened } from '@/reports/reports';
import { useNewDayRefresh } from '@/repositories/hooks';
import { useConnectionWatcher } from '@/store/connection';
import { colors, spacing } from '@/theme';

const navTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.textPrimary,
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
      await Promise.all([useAppStore.persist.rehydrate(), usePhotoFiles.persist.rehydrate()]);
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
      {/* Exactly in the middle: the login screen picks the logo up from this spot. */}
      <View style={styles.splashLogo}>
        <Logo />
      </View>
      <View style={styles.splashBelow}>
        {error ? (
          <>
            <AppText style={styles.splashError}>{error}</AppText>
            {onRetry ? <AppButton label={i18n.t('common.retry')} onPress={onRetry} /> : null}
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.onBrand} />
        )}
      </View>
    </View>
  );
}

let depth = 0;
/** Opening a new screen puts away the old message. Going back keeps it, so Undo can still be used. */
function onNavigate(state: NavigationState | undefined) {
  const next = state?.routes.length ?? 0;
  if (next > depth) hideToast();
  depth = next;
  const page = navigationRef.getCurrentRoute()?.name;
  if (page) void pageOpened(page);
}

export default function App() {
  const { state, retry } = useBootstrap();
  useConnectionWatcher();
  useNewDayRefresh();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      {state.status === 'ready' ? (
        <QueryClientProvider client={queryClient}>
          <NavigationContainer
            ref={navigationRef}
            theme={navTheme}
            onReady={() => onNavigate(navigationRef.getRootState())}
            onStateChange={onNavigate}
          >
            <ErrorBoundary>
              <RootNavigator />
            </ErrorBoundary>
          </NavigationContainer>
          <ToastHost />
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
    backgroundColor: colors.brand,
  },
  splashLogo: { transform: [{ scale: LOGO_SPLASH_SCALE }] },
  splashBelow: {
    position: 'absolute',
    top: '58%',
    left: spacing.lg,
    right: spacing.lg,
    gap: spacing.lg,
  },
  splashError: { color: colors.onBrand, textAlign: 'center' },
});
