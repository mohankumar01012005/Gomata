import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { HeaderButton, Screen, SegmentedToggle } from '@/components';
import type { MainTabParamList } from '@/navigation/types';
import { useNav } from '@/navigation/useNav';
import { spacing } from '@/theme';
import { CustomersTab } from './CustomersTab';
import { MoneyTab } from './MoneyTab';
import { UdhaarTab } from './UdhaarTab';

type Props = BottomTabScreenProps<MainTabParamList, 'Khata'>;

export function KhataScreen({ route }: Props) {
  const { t } = useTranslation();
  const nav = useNav();
  const [tab, setTab] = useState<'customers' | 'money' | 'udhaar'>('customers');
  // Another screen can ask for one part, such as the money card on Today.
  useEffect(() => {
    if (route.params?.tab) setTab(route.params.tab);
  }, [route.params]);
  return (
    <Screen
      tab
      scroll={false}
      testID="khata-screen"
      title={t('tabs.khata')}
      headerRight={
        <HeaderButton icon="menu" label={t('more.title')} onPress={() => nav.navigate('More')} />
      }
    >
      <View style={styles.toggle}>
        <SegmentedToggle
          options={[
            { value: 'customers', label: t('khata.customers') },
            { value: 'money', label: t('khata.money') },
            { value: 'udhaar', label: t('khata.udhaar') },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === 'customers' ? <CustomersTab /> : tab === 'money' ? <MoneyTab /> : <UdhaarTab />}
    </Screen>
  );
}

const styles = StyleSheet.create({ toggle: { padding: spacing.md, paddingBottom: 0 } });
