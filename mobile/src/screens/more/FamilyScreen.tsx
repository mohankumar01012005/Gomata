import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  BottomSheet,
  Card,
  ConfirmSheet,
  FormField,
  ListItem,
  NumberField,
  QueryBoundary,
  Row,
  Screen,
  Stack,
  Tag,
} from '@/components';
import { useCommit, useRows } from '@/repositories/hooks';
import { insert, remove, type Member } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { formatPhone, normalizeIndianPhone } from '@/utils/phone';

export function FamilyScreen() {
  const { t } = useTranslation();
  const commit = useCommit();
  const profile = useAppStore(s => s.profile);
  const { rows, query } = useRows('farm_members');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [removing, setRemoving] = useState<Member | null>(null);
  const full = normalizeIndianPhone(phone);
  const exists = !!full && (full === profile.phone || rows.some(m => m.phone === full));

  const invite = () => {
    if (!full) return;
    void commit(
      [
        insert('farm_members', {
          name: name.trim(),
          phone: full,
          role: 'member',
          status: 'invited',
        }),
      ],
      t('family.invited', { name: name.trim() }),
    );
    setAdding(false);
    setName('');
    setPhone('');
  };

  return (
    <Screen
      title={t('family.title')}
      testID="family-screen"
      footer={
        <AppButton icon="account-plus" label={t('family.invite')} onPress={() => setAdding(true)} />
      }
    >
      <AppText color="textSecondary">{t('family.explain')}</AppText>
      <Card>
        <ListItem
          icon="account-star"
          title={`${profile.name} (${t('mandi.you')})`}
          subtitle={formatPhone(profile.phone)}
          right={<Tag icon="crown" tone="brand" label={t('family.owner')} />}
        />
      </Card>
      <QueryBoundary queries={[query]}>
        {rows.map(m => (
          <Card key={m.id}>
            <Row gap="md">
              <Stack flex gap="xs">
                <AppText variant="bold">{m.name}</AppText>
                <AppText variant="caption">{formatPhone(m.phone)}</AppText>
                {m.status === 'invited' ? (
                  <Tag icon="clock-outline" tone="warning" label={t('family.waiting')} />
                ) : (
                  <Tag icon="account" label={t('family.member')} />
                )}
              </Stack>
              <AppButton
                compact
                variant="text"
                label={t('common.remove')}
                onPress={() => setRemoving(m)}
              />
            </Row>
          </Card>
        ))}
      </QueryBoundary>
      <BottomSheet
        visible={adding}
        onClose={() => setAdding(false)}
        title={t('family.invite')}
        footer={
          <AppButton
            icon="check"
            label={t('family.invite')}
            disabled={!name.trim() || !full || exists}
            onPress={invite}
          />
        }
      >
        <FormField label={t('khata.name')} value={name} onChangeText={setName} />
        <NumberField
          label={t('onboarding.phonePlaceholder')}
          prefix="+91 "
          placeholder="–"
          maxLength={10}
          value={phone}
          onChange={setPhone}
          error={
            exists
              ? t('family.exists')
              : phone.length === 10 && !full
              ? t('onboarding.phoneInvalid')
              : null
          }
        />
      </BottomSheet>
      <ConfirmSheet
        danger
        visible={!!removing}
        onClose={() => setRemoving(null)}
        title={t('family.askRemove', { name: removing?.name ?? '' })}
        message={t('family.removeText')}
        confirmLabel={t('common.remove')}
        onConfirm={() =>
          removing && commit([remove('farm_members', removing.id)], t('family.removed'))
        }
      />
    </Screen>
  );
}
