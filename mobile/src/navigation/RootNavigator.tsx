import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LanguageScreen } from '@/screens/onboarding/LanguageScreen';
import { OtpScreen } from '@/screens/onboarding/OtpScreen';
import { PhoneScreen } from '@/screens/onboarding/PhoneScreen';
import { MoreScreen } from '@/screens/MoreScreen';
import { useAppStore } from '@/store/appStore';
import { colors, fontSizes } from '@/theme';
import { MainTabs } from './MainTabs';
import type { RootParamList } from './types';

const Stack = createNativeStackNavigator<RootParamList>();

/**
 * First run: Language -> Phone -> OTP. Once a session token exists the onboarding screens
 * are removed and the app opens on the Today tab (React Navigation's auth-flow pattern).
 */
export function RootNavigator() {
  const { t } = useTranslation();
  const token = useAppStore(s => s.token);
  const language = useAppStore(s => s.language);

  return (
    <>
      {/* light icons on the green headers, dark icons on the light onboarding screens */}
      <StatusBar barStyle={token ? 'light-content' : 'dark-content'} />
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: colors.textOnPrimary,
          headerTitleStyle: { fontSize: fontSizes.xl, fontWeight: '700' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        {token ? (
          <Stack.Group>
            <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="More" component={MoreScreen} options={{ title: t('more.title') }} />
          </Stack.Group>
        ) : (
          <Stack.Group
            navigationKey="onboarding"
            screenOptions={{ headerShown: false, animation: 'slide_from_right' }}
          >
            {language ? null : <Stack.Screen name="Language" component={LanguageScreen} />}
            <Stack.Screen name="Phone" component={PhoneScreen} />
            <Stack.Screen name="Otp" component={OtpScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </>
  );
}
