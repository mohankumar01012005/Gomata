import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppButton, Card, NumberStepper, SpeciesIcon } from '@/components';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useCommit } from '@/repositories/hooks';
import { insert, type Species } from '@/repositories/types';
import { SPECIES } from '@/screens/animals/options';
import { useAppStore } from '@/store/appStore';
import { OnboardingPage } from './OnboardingPage';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'AnimalCount'>;

export function AnimalCountScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const finish = useAppStore(s => s.finishOnboarding);
  const [count, setCount] = useState<Record<Species, number>>({
    cow: 0,
    buffalo: 0,
    goat: 0,
    sheep: 0,
  });
  const [saving, setSaving] = useState(false);

  const done = async () => {
    setSaving(true);
    // One simple card per animal ("Cow 1"). Names and details can be added any time.
    const rows = SPECIES.flatMap(species =>
      Array.from({ length: count[species] }, (_, i) =>
        insert('animals', {
          species,
          name: `${t(`species.${species}`)} ${i + 1}`,
          breed: null,
          tag_no: null,
          birth_date: null,
          photo_url: null,
          status: 'milking',
          mother_id: null,
          purchase_price: null,
          purchase_date: null,
        }),
      ),
    );
    const ok = !rows.length || (await commit(rows));
    setSaving(false);
    if (ok) finish();
  };

  return (
    <OnboardingPage
      testID="animal-count-screen"
      title={t('onboarding.countTitle')}
      hint={t('onboarding.countHint')}
      onBack={navigation.goBack}
      footer={
        <AppButton
          testID="count-done"
          label={t('onboarding.start')}
          loading={saving}
          onPress={() => done()}
        />
      }
    >
      {SPECIES.map(species => (
        <Card key={species}>
          <NumberStepper
            label={t(`speciesPlural.${species}`)}
            value={count[species]}
            max={50}
            onChange={n => setCount(c => ({ ...c, [species]: n }))}
            left={<SpeciesIcon species={species} size={44} />}
          />
        </Card>
      ))}
    </OnboardingPage>
  );
}
