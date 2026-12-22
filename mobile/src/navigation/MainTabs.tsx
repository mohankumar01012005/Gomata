import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { AnimalsScreen } from '@/screens/animals/AnimalsScreen';
import { KhataScreen } from '@/screens/khata/KhataScreen';
import { MandiScreen } from '@/screens/mandi/MandiScreen';
import { TodayScreen } from '@/screens/today/TodayScreen';
import { colors, touch } from '@/theme';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<keyof MainTabParamList, IconName> = {
  Today: 'white-balance-sunny',
  Animals: 'cow',
  Khata: 'notebook-outline',
  Mandi: 'storefront-outline',
};

const tabIcon =
  (name: keyof MainTabParamList) =>
  ({ color }: { color: string }) =>
    <Icon name={TAB_ICONS[name]} size={28} color={color} />;

/** Shrinks a long word a little instead of cutting it off. */
const tabLabel = ({ focused, children }: { focused: boolean; children: string }) => (
  <AppText
    variant="caption"
    color={focused ? 'primary' : 'onDarkSecondary'}
    numberOfLines={1}
    adjustsFontSizeToFit
    maxFontSizeMultiplier={1.1}
    style={styles.label}
  >
    {children}
  </AppText>
);

export function MainTabs() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onDarkSecondary,
        tabBarStyle: {
          height: touch.tabBar + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 6,
          backgroundColor: colors.dark,
          borderTopWidth: 0,
        },
        tabBarIcon: tabIcon(route.name),
        tabBarLabel: tabLabel,
        tabBarButtonTestID: `tab-${route.name}`,
        tabBarHideOnKeyboard: true,
      })}
    >
      <Tab.Screen name="Today" component={TodayScreen} options={{ title: t('tabs.today') }} />
      <Tab.Screen name="Animals" component={AnimalsScreen} options={{ title: t('tabs.animals') }} />
      <Tab.Screen name="Khata" component={KhataScreen} options={{ title: t('tabs.khata') }} />
      <Tab.Screen name="Mandi" component={MandiScreen} options={{ title: t('tabs.mandi') }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({ label: { fontWeight: '700' } });
