import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorCode } from '@/api/client';
import {
  cancelInvite,
  fetchPeople,
  invitePerson,
  removePerson,
  type FarmInvite,
  type FarmPerson,
} from '@/api/farm';
import {
  AppButton,
  AppText,
  BottomSheet,
  Card,
  ConfirmSheet,
  FormField,
  Notice,
  NumberField,
  QueryBoundary,
  Row,
  Screen,
  SectionHeader,
  showToast,
  Stack,
  Tag,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { useAppStore } from '@/store/appStore';
import { runSync } from '@/sync/run';
import { openWhatsApp } from '@/utils/contact';
import { formatDay } from '@/utils/date';
import { todayLocal } from '@/utils/id';
import { formatPhone, normalizeIndianPhone } from '@/utils/phone';
import { isMember } from '@/utils/session';

/** "ABCD-EFGH" is easier to read out than eight letters. */
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Everyone on the farm. Needs internet: the server decides who belongs to it. */
export function FamilyScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const farm = useAppStore(s => s.farm);
  const owner = !isMember(farm);
  const query = useQuery({ queryKey: ['people', farm?.id], queryFn: fetchPeople, staleTime: 0 });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<FarmPerson | null>(null);
  const { members = [], invites = [] } = query.data ?? {};

  /** Runs one change on the server, then shows the list as it is now. */
  const change = async (work: () => Promise<unknown>, done: string) => {
    try {
      await work();
      showToast({ message: done, tone: 'success' });
    } catch (err) {
      showToast({
        message: t(apiErrorCode(err) === 'network' ? 'common.networkError' : 'common.error'),
        tone: 'danger',
      });
    }
    await query.refetch();
  };
  const send = (invite: FarmInvite) =>
    openWhatsApp(
      invite.phone,
      t('family.inviteText', { name: invite.name, code: showCode(invite.code) }),
    );
  const remove = async (person: FarmPerson) => {
    if (!person.you) {
      await change(() => removePerson(person.user_id), t('family.removed'));
      return;
    }
    // Leaving: first send what is still on this phone, afterwards the farm is closed to us.
    if (!(await runSync())) {
      showToast({ message: t('common.networkError'), tone: 'danger' });
      return;
    }
    try {
      await removePerson(person.user_id);
      nav.popToTop();
      await runSync(); // moves this phone to the own farm
    } catch {
      showToast({ message: t('common.networkError'), tone: 'danger' });
    }
  };

  return (
    <Screen
      title={t('family.title')}
      testID="family-screen"
      footer={
        owner ? (
          <AppButton
            testID="invite"
            icon="account-plus"
            label={t('family.invite')}
            disabled={!query.data}
            onPress={() => setAdding(true)}
          />
        ) : undefined
      }
    >
      <AppText color="textSecondary">{t('family.explain')}</AppText>
      {query.isError && !query.data ? (
        <Notice tone="warning" icon="cloud-off-outline" text={t('family.needsInternet')}>
          <AppButton
            compact
            variant="secondary"
            label={t('common.retry')}
            onPress={() => query.refetch()}
          />
        </Notice>
      ) : (
        <QueryBoundary queries={[query]}>
          {members.map(m => (
            <Card key={m.user_id}>
              <Row gap="md">
                <Stack flex gap="xs">
                  <AppText variant="bold">
                    {m.you ? `${m.name ?? ''} (${t('mandi.you')})` : m.name}
                  </AppText>
                  {m.role === 'owner' ? (
                    <Tag icon="crown" tone="brand" label={t('family.owner')} />
                  ) : (
                    <Tag icon="account" label={t('family.member')} />
                  )}
                </Stack>
                {m.role !== 'owner' && (owner || m.you) ? (
                  <AppButton
                    testID={`remove-${m.user_id}`}
                    compact
                    variant="text"
                    label={t(m.you ? 'family.leave' : 'common.remove')}
                    onPress={() => setRemoving(m)}
                  />
                ) : null}
              </Row>
            </Card>
          ))}
          {invites.map(i => (
            <Card key={i.id}>
              <Row between>
                <Stack flex gap="xs">
                  <AppText variant="bold">{i.name}</AppText>
                  <AppText variant="caption">{formatPhone(i.phone)}</AppText>
                </Stack>
                <Tag icon="clock-outline" tone="warning" label={t('family.waiting')} />
              </Row>
              <Stack gap="xs">
                <AppText variant="caption">{t('family.code')}</AppText>
                <AppText variant="number" selectable testID="invite-code">
                  {showCode(i.code)}
                </AppText>
                <AppText variant="caption">
                  {t('family.codeUntil', { date: formatDay(todayLocal(new Date(i.expires_at))) })}
                </AppText>
              </Stack>
              <AppButton
                icon="whatsapp"
                variant="secondary"
                label={t('family.sendCode')}
                onPress={() => send(i)}
              />
              <AppButton
                compact
                variant="text"
                label={t('family.cancelInvite')}
                onPress={() => change(() => cancelInvite(i.id), t('family.removed'))}
              />
            </Card>
          ))}
        </QueryBoundary>
      )}
      {owner ? (
        <>
          <SectionHeader title={t('family.otherFarm')} />
          <AppButton
            testID="open-join"
            icon="key-variant"
            variant="secondary"
            label={t('family.haveCode')}
            onPress={() => nav.navigate('JoinFarm')}
          />
        </>
      ) : null}
      <InviteSheet
        visible={adding}
        taken={invites.map(i => i.phone)}
        onClose={() => setAdding(false)}
        onInvite={async who => {
          setAdding(false);
          await change(() => invitePerson(who), t('family.invited', { name: who.name }));
        }}
      />
      <ConfirmSheet
        danger
        visible={!!removing}
        onClose={() => setRemoving(null)}
        title={
          removing?.you
            ? t('family.askLeave')
            : t('family.askRemove', { name: removing?.name ?? '' })
        }
        message={t(removing?.you ? 'family.leaveText' : 'family.removeText')}
        confirmLabel={t(removing?.you ? 'family.leave' : 'common.remove')}
        onConfirm={() => {
          if (removing) void remove(removing);
        }}
      />
    </Screen>
  );
}

function InviteSheet({
  visible,
  taken,
  onClose,
  onInvite,
}: {
  visible: boolean;
  taken: string[];
  onClose: () => void;
  onInvite: (who: { name: string; phone: string }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const full = normalizeIndianPhone(phone);
  const exists = !!full && taken.includes(full);
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('family.invite')}
      footer={
        <AppButton
          testID="invite-done"
          icon="check"
          label={t('family.makeCode')}
          disabled={!name.trim() || !full || exists}
          onPress={() => {
            if (!full) return;
            void onInvite({ name: name.trim(), phone: full });
            setName('');
            setPhone('');
          }}
        />
      }
    >
      <FormField testID="invite-name" label={t('khata.name')} value={name} onChangeText={setName} />
      <NumberField
        testID="invite-phone"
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
  );
}
