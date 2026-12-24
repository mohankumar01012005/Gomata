import type { NavigatorScreenParams } from '@react-navigation/native';
import type { GuideName } from '@/screens/more/guides';
import type { BreedingType, HealthType, MilkSession } from '@/repositories/types';

export type OnboardingStackParamList = {
  Language: undefined;
  /** Log in and sign up are one screen. */
  Auth: undefined;
  // Phone + OTP login comes later; these screens are not in the navigator right now.
  Phone: undefined;
  Otp: { phone: string };
  FarmSetup: undefined;
  JoinFarm: undefined;
  AnimalCount: undefined;
};

export type MainTabParamList = {
  Today: undefined;
  Animals: undefined;
  Khata: { tab?: 'customers' | 'money' | 'udhaar' } | undefined;
  Mandi: undefined;
};

export type AppStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  // Milk
  MilkEntry: { session?: MilkSession } | undefined;
  MilkHistory: undefined;
  // Animals
  AnimalForm: { id?: string } | undefined;
  AnimalDetail: { id: string };
  BreedingForm: { animalId: string; type?: BreedingType };
  HealthForm: { animalId: string; type?: HealthType; name?: string };
  Vaccination: undefined;
  // Dhaana
  Dhaana: undefined;
  FeedPlan: { feedId?: string } | undefined;
  FeedPurchase: { feedId?: string } | undefined;
  FeedTypes: undefined;
  // Khata
  Deliveries: undefined;
  CustomerDetail: { id: string };
  CustomerForm: { id?: string } | undefined;
  Bill: { customerId: string };
  Payment: { customerId?: string } | undefined;
  TransactionForm: { id?: string; type?: 'income' | 'expense' } | undefined;
  AnimalProfit: undefined;
  DairyCheck: undefined;
  UdhaarForm: { name?: string } | undefined;
  UdhaarPerson: { name: string };
  // Mandi
  ListingDetail: { id: string };
  CreateListing: { animalId?: string; listingId?: string } | undefined;
  MyListings: undefined;
  Chats: undefined;
  /** An existing chat, or the listing to start one about. */
  Chat: { id: string } | { listingId: string };
  // More
  More: undefined;
  Profile: undefined;
  Family: undefined;
  JoinFarm: undefined;
  LanguageSettings: undefined;
  Reminders: undefined;
  NotifySettings: undefined;
  Backup: undefined;
  Help: undefined;
  DeleteAccount: undefined;
  Guide: { name: GuideName };
};

export type RootParamList = OnboardingStackParamList & AppStackParamList;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends OnboardingStackParamList, AppStackParamList {}
  }
}
