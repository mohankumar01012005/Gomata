import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton, AppText, Card, Row, Screen, VoiceHelpButton } from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useNav } from '@/navigation/useNav';
import { colors, radius } from '@/theme';
import { GUIDES } from './guides';

/** One help topic: numbered steps, read aloud by the phone, and a button to do it now. */
export function GuideScreen({ route }: NativeStackScreenProps<AppStackParamList, 'Guide'>) {
  const { t } = useTranslation();
  const nav = useNav();
  const { name } = route.params;
  const title = t(`help.clip_${name}`);
  const steps = t(`help.steps_${name}`).split('\n');
  const { to } = GUIDES[name];

  const words = [title, ...steps].join('.\n');
  return (
    <Screen
      title={title}
      testID="guide-screen"
      listenText={words}
      footer={
        <AppButton
          testID="guide-open"
          label={t('help.tryNow')}
          onPress={() => {
            // Typed per entry in guides.ts; navigate itself cannot follow the pair.
            (nav.navigate as (screen: string, params?: object) => void)(
              to.screen,
              'params' in to ? to.params : undefined,
            );
          }}
        />
      }
    >
      <VoiceHelpButton wide text={words} />
      <Card>
        {steps.map((step, i) => (
          <Row key={step} gap="md" top>
            <View style={styles.number}>
              <AppText variant="bold" color="onBrand">
                {i + 1}
              </AppText>
            </View>
            <AppText style={styles.step}>{step}</AppText>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  number: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand,
  },
  step: { flex: 1 },
});
