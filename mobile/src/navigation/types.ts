import type { NavigatorScreenParams } from '@react-navigation/native';

export type OnboardingStackParamList = {
  Language: undefined;
  Phone: undefined;
  Otp: { phone: string };
};

export type MainTabParamList = {
  Today: undefined;
  Animals: undefined;
  Khata: undefined;
  Mandi: undefined;
};

export type AppStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList>;
  More: undefined;
};

export type RootParamList = OnboardingStackParamList & AppStackParamList;

declare global {
  namespace ReactNavigation {
    interface RootParamList extends OnboardingStackParamList, AppStackParamList {}
  }
}
