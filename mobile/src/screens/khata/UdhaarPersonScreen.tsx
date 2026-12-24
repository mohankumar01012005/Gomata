import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  AppText,
  Card,
  ConfirmSheet,
  DarkWidget,
  EmptyState,
  QueryBoundary,
  Row,
  Screen,
  Stack,
  Tag,
} from '@/components';
import type { AppStackParamList } from '@/navigation/types';
import { useCommit, useRows } from '@/repositories/hooks';
import { remove, update } from '@/repositories/types';
import { formatDate } from '@/utils/date';
import { inr } from '@/utils/format';
import { udhaarByPerson } from '@/utils/money';

type Props = NativeStackScreenProps<AppStackParamList, 'UdhaarPerson'>;

export function UdhaarPersonScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const commit = useCommit();
  const { rows, query } = useRows('udhaar');
  const [asking, setAsking] = useState<{ settleAll: true } | { deleteId: string } | null>(null);
  const { name } = route.params;
  const person = udhaarByPerson(rows).find(p => p.name.toLowerCase() === name.toLowerCase());
  const open = person?.entries.filter(e => !e.settled) ?? [];
  const settling = !!asking && 'settleAll' in asking;

  return (
    <Screen
      title={name}
      testID="udhaar-person-screen"
      footer={
        <Row wrap>
          <AppButton
            flex
            icon="plus"
            label={t('udhaar.addShort')}
            onPress={() => navigation.navigate('UdhaarForm', { name })}
          />
          {open.length ? (
            <AppButton
              flex
              testID="settle-all"
              variant="secondary"
              icon="check-circle"
              label={t('udhaar.settleAll')}
              onPress={() => setAsking({ settleAll: true })}
            />
          ) : null}
        </Row>
      }
    >
      <QueryBoundary queries={[query]}>
        {person ? (
          <>
            <DarkWidget>
              <AppText color="onBrandSecondary">
                {person.net > 0
                  ? t('udhaar.youGet')
                  : person.net < 0
                  ? t('udhaar.youOwe')
                  : t('udhaar.settled')}
              </AppText>
              <AppText variant="numberLg" color="onBrand">
                {inr(Math.abs(person.net))}
              </AppText>
            </DarkWidget>
            {person.entries.map(e => (
              <Card key={e.id}>
                <Row between top>
                  <Stack flex gap="xs">
                    <AppText variant="bold">{t(`udhaar.${e.direction}`)}</AppText>
                    <AppText variant="caption">
                      {[formatDate(e.date), e.note].filter(Boolean).join(' · ')}
                    </AppText>
                  </Stack>
                  <AppText variant="heading">{inr(e.amount)}</AppText>
                </Row>
                <Row between>
                  {e.settled ? (
                    <Tag icon="check-circle" tone="positive" label={t('udhaar.settled')} />
                  ) : (
                    <AppButton
                      compact
                      variant="secondary"
                      icon="check"
                      label={t('udhaar.settle')}
                      onPress={() =>
                        commit(
                          [update('udhaar', e.id, { settled: true })],
                          t('udhaar.markedSettled'),
                        )
                      }
                    />
                  )}
                  <AppButton
                    compact
                    variant="text"
                    label={t('common.delete')}
                    onPress={() => setAsking({ deleteId: e.id })}
                  />
                </Row>
              </Card>
            ))}
          </>
        ) : (
          <EmptyState art="khata" text={t('udhaar.empty')} />
        )}
      </QueryBoundary>
      <ConfirmSheet
        danger={!settling}
        visible={!!asking}
        onClose={() => setAsking(null)}
        title={settling ? t('udhaar.askSettle', { name }) : t('udhaar.askDelete')}
        message={t('common.undoLater')}
        confirmLabel={settling ? t('udhaar.settleAll') : t('common.delete')}
        onConfirm={() => {
          if (!asking) return;
          if ('deleteId' in asking)
            void commit([remove('udhaar', asking.deleteId)], t('common.deleted'));
          else
            void commit(
              open.map(e => update('udhaar', e.id, { settled: true })),
              t('udhaar.markedSettled'),
            );
        }}
      />
    </Screen>
  );
}
