import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootParamList } from './types';

/** For opening a screen from outside the screens, such as a tapped notification. */
export const navigationRef = createNavigationContainerRef<RootParamList>();
