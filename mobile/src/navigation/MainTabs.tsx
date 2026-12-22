import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/Icon';
import { AnimalsScreen } from '@/screens/tabs/AnimalsScreen';
import { KhataScreen } from '@/screens/tabs/KhataScreen';
import { MandiScreen } from '@/screens/tabs/MandiScreen';
import { TodayScreen } from '@/screens/tabs/TodayScreen';
import { colors, fontSizes, touch } from '@/theme';
import type { AppStackParamList, MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<keyof MainTabParamList, IconName> = {
  Today: 'white-balance-sunny',
  Animals: 'cow',
  Khata: 'notebook-outline',
  Mandi: 'storefront-outline',
};

function MoreButton() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { t } = useTranslation();
  return (
    <Pressable
      testID="header-more-button"
      accessibilityRole="button"
      accessibilityLabel={t('more.openMore')}
      onPress={() => navigation.navigate('More')}
      android_ripple={{ color: 'rgba(255,255,255,0.3)', borderless: true }}
      hitSlop={8}
      style={styles.moreButton}
    >
      <Icon name="dots-vertical" size={30} color={colors.textOnPrimary} />
    </Pressable>
  );
}

const renderMoreButton = () => <MoreButton />;

const tabIcon =
  (name: keyof MainTabParamList) =>
  ({ color }: { color: string }) =>
    <Icon name={TAB_ICONS[name]} size={30} color={color} />;

export function MainTabs() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: colors.textOnPrimary,
        headerTitleStyle: { fontSize: fontSizes.xl, fontWeight: '700' },
        headerRight: renderMoreButton,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: {
          height: touch.tabBar + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 6,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: fontSizes.sm, fontWeight: '700' },
        tabBarIcon: tabIcon(route.name),
        tabBarButtonTestID: `tab-${route.name}`,
      })}
    >
      <Tab.Screen name="Today" component={TodayScreen} options={{ title: t('tabs.today') }} />
      <Tab.Screen name="Animals" component={AnimalsScreen} options={{ title: t('tabs.animals') }} />
      <Tab.Screen name="Khata" component={KhataScreen} options={{ title: t('tabs.khata') }} />
      <Tab.Screen name="Mandi" component={MandiScreen} options={{ title: t('tabs.mandi') }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  moreButton: {
    width: touch.min + 8,
    height: touch.min + 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
});
