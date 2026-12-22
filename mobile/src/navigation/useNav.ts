import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from './types';

export const useNav = () => useNavigation<NativeStackNavigationProp<AppStackParamList>>();
