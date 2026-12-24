import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { AnimalsScreen } from '@/screens/animals/AnimalsScreen';
import { KhataScreen } from '@/screens/khata/KhataScreen';
import { MandiScreen } from '@/screens/mandi/MandiScreen';
import { TodayScreen } from '@/screens/today/TodayScreen';
import { useWaiting } from '@/mandi/hooks';
import { colors, radius, touch } from '@/theme';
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
  ({ color, focused }: { color: string; focused: boolean }) =>
    (
      <View style={[styles.icon, focused && styles.iconActive]}>
        <Icon name={TAB_ICONS[name]} size={26} color={color} />
      </View>
    );

/** Shrinks a long word a little instead of cutting it off. */
const tabLabel = ({ focused, children }: { focused: boolean; children: string }) => (
  <AppText
    variant="caption"
    color={focused ? 'textPrimary' : 'textSecondary'}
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
  const waiting = useWaiting(); // new messages from buyers and sellers

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.onBrand,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          height: touch.tabBar + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 6,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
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
      <Tab.Screen
        name="Mandi"
        component={MandiScreen}
        options={{
          title: t('tabs.mandi'),
          tabBarBadge: waiting || undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, color: colors.onPrimary },
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '700' },
  icon: {
    width: 56,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  iconActive: { backgroundColor: colors.brand },
});
