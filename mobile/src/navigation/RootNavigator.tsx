import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { AnimalDetailScreen } from '@/screens/animals/AnimalDetailScreen';
import { AnimalFormScreen } from '@/screens/animals/AnimalFormScreen';
import { BreedingFormScreen } from '@/screens/animals/BreedingFormScreen';
import { HealthFormScreen } from '@/screens/animals/HealthFormScreen';
import { VaccinationScreen } from '@/screens/animals/VaccinationScreen';
import { DhaanaScreen } from '@/screens/dhaana/DhaanaScreen';
import { FeedPlanScreen } from '@/screens/dhaana/FeedPlanScreen';
import { FeedPurchaseScreen } from '@/screens/dhaana/FeedPurchaseScreen';
import { FeedTypesScreen } from '@/screens/dhaana/FeedTypesScreen';
import { AnimalProfitScreen } from '@/screens/khata/AnimalProfitScreen';
import { DairyCheckScreen } from '@/screens/khata/DairyCheckScreen';
import { BillScreen } from '@/screens/khata/BillScreen';
import { CustomerDetailScreen } from '@/screens/khata/CustomerDetailScreen';
import { CustomerFormScreen } from '@/screens/khata/CustomerFormScreen';
import { DeliveriesScreen } from '@/screens/khata/DeliveriesScreen';
import { PaymentScreen } from '@/screens/khata/PaymentScreen';
import { TransactionFormScreen } from '@/screens/khata/TransactionFormScreen';
import { UdhaarFormScreen } from '@/screens/khata/UdhaarFormScreen';
import { UdhaarPersonScreen } from '@/screens/khata/UdhaarPersonScreen';
import { ChatScreen } from '@/screens/mandi/ChatScreen';
import { ChatsScreen } from '@/screens/mandi/ChatsScreen';
import { CreateListingScreen } from '@/screens/mandi/CreateListingScreen';
import { ListingDetailScreen } from '@/screens/mandi/ListingDetailScreen';
import { MyListingsScreen } from '@/screens/mandi/MyListingsScreen';
import { BackupScreen } from '@/screens/more/BackupScreen';
import { DeleteAccountScreen } from '@/screens/more/DeleteAccountScreen';
import { FamilyScreen } from '@/screens/more/FamilyScreen';
import { JoinFarmScreen } from '@/screens/more/JoinFarmScreen';
import { GuideScreen } from '@/screens/more/GuideScreen';
import { HelpScreen } from '@/screens/more/HelpScreen';
import { LanguageSettingsScreen } from '@/screens/more/LanguageSettingsScreen';
import { MoreScreen } from '@/screens/more/MoreScreen';
import { ProfileScreen } from '@/screens/more/ProfileScreen';
import { RemindersScreen } from '@/screens/more/RemindersScreen';
import { AnimalCountScreen } from '@/screens/onboarding/AnimalCountScreen';
import { AuthScreen } from '@/screens/onboarding/AuthScreen';
import { FarmSetupScreen } from '@/screens/onboarding/FarmSetupScreen';
import { LanguageScreen } from '@/screens/onboarding/LanguageScreen';
import { MilkEntryScreen } from '@/screens/today/MilkEntryScreen';
import { MilkHistoryScreen } from '@/screens/today/MilkHistoryScreen';
import { NotificationCenter } from '@/notifications/NotificationCenter';
import { NotifySettingsScreen } from '@/screens/more/NotifySettingsScreen';
import { useAppStore } from '@/store/appStore';
import { useAutoSync } from '@/sync/autoSync';
import { colors } from '@/theme';
import { MainTabs } from './MainTabs';
import type { RootParamList } from './types';

const Stack = createNativeStackNavigator<RootParamList>();

/** Only while logged in. */
function AutoSync() {
  useAutoSync();
  return null;
}

/**
 * First run: Language -> Log in / Sign up (email + password) -> Farm setup -> Animal count -> Today.
 * Finished steps are removed from the stack, so Back can never return to them.
 */
export function RootNavigator() {
  const token = useAppStore(s => s.token);
  const language = useAppStore(s => s.language);
  const onboarded = useAppStore(s => s.onboarded);
  const inApp = !!token && onboarded;

  return (
    <>
      {/* Dark icons on tangerine and on cream. */}
      <StatusBar barStyle="dark-content" />
      <Stack.Navigator
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        {inApp ? (
          <Stack.Group>
            <Stack.Screen name="Tabs" component={MainTabs} />
            <Stack.Screen name="MilkEntry" component={MilkEntryScreen} />
            <Stack.Screen name="MilkHistory" component={MilkHistoryScreen} />
            <Stack.Screen name="AnimalForm" component={AnimalFormScreen} />
            <Stack.Screen name="AnimalDetail" component={AnimalDetailScreen} />
            <Stack.Screen name="BreedingForm" component={BreedingFormScreen} />
            <Stack.Screen name="HealthForm" component={HealthFormScreen} />
            <Stack.Screen name="Vaccination" component={VaccinationScreen} />
            <Stack.Screen name="Dhaana" component={DhaanaScreen} />
            <Stack.Screen name="FeedPlan" component={FeedPlanScreen} />
            <Stack.Screen name="FeedPurchase" component={FeedPurchaseScreen} />
            <Stack.Screen name="FeedTypes" component={FeedTypesScreen} />
            <Stack.Screen name="Deliveries" component={DeliveriesScreen} />
            <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} />
            <Stack.Screen name="CustomerForm" component={CustomerFormScreen} />
            <Stack.Screen name="Bill" component={BillScreen} />
            <Stack.Screen name="Payment" component={PaymentScreen} />
            <Stack.Screen name="TransactionForm" component={TransactionFormScreen} />
            <Stack.Screen name="AnimalProfit" component={AnimalProfitScreen} />
            <Stack.Screen name="DairyCheck" component={DairyCheckScreen} />
            <Stack.Screen name="UdhaarForm" component={UdhaarFormScreen} />
            <Stack.Screen name="UdhaarPerson" component={UdhaarPersonScreen} />
            <Stack.Screen name="ListingDetail" component={ListingDetailScreen} />
            <Stack.Screen name="CreateListing" component={CreateListingScreen} />
            <Stack.Screen name="MyListings" component={MyListingsScreen} />
            <Stack.Screen name="Chats" component={ChatsScreen} />
            <Stack.Screen name="Chat" component={ChatScreen} />
            <Stack.Screen name="More" component={MoreScreen} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="Family" component={FamilyScreen} />
            <Stack.Screen name="JoinFarm" component={JoinFarmScreen} />
            <Stack.Screen name="LanguageSettings" component={LanguageSettingsScreen} />
            <Stack.Screen name="Reminders" component={RemindersScreen} />
            <Stack.Screen name="NotifySettings" component={NotifySettingsScreen} />
            <Stack.Screen name="Backup" component={BackupScreen} />
            <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
            <Stack.Screen name="Help" component={HelpScreen} />
            <Stack.Screen name="Guide" component={GuideScreen} />
          </Stack.Group>
        ) : (
          <Stack.Group navigationKey="onboarding">
            {language ? null : <Stack.Screen name="Language" component={LanguageScreen} />}
            {token ? (
              <>
                <Stack.Screen name="FarmSetup" component={FarmSetupScreen} />
                <Stack.Screen name="AnimalCount" component={AnimalCountScreen} />
                <Stack.Screen name="JoinFarm" component={JoinFarmScreen} />
              </>
            ) : (
              <Stack.Screen
                name="Auth"
                component={AuthScreen}
                options={{ animation: 'fade', contentStyle: { backgroundColor: colors.brand } }}
              />
            )}
          </Stack.Group>
        )}
      </Stack.Navigator>
      {inApp ? (
        <>
          <NotificationCenter />
          <AutoSync />
        </>
      ) : null}
    </>
  );
}
