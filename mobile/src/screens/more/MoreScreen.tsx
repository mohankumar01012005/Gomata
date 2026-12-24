import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppText,
  Card,
  ConfirmSheet,
  Divider,
  ListItem,
  Screen,
  SectionHeader,
  Stack,
  type IconName,
} from '@/components';
import { LANGUAGES } from '@/i18n';
import type { AppStackParamList } from '@/navigation/types';
import { useNav } from '@/navigation/useNav';
import { usePendingCount } from '@/repositories/hooks';
import { useTasks } from '@/repositories/tasks';
import { useAppStore } from '@/store/appStore';
import { formatPhone } from '@/utils/phone';

type Simple = {
  [K in keyof AppStackParamList]: undefined extends AppStackParamList[K] ? K : never;
}[keyof AppStackParamList];
interface Item {
  icon: IconName;
  title: string;
  /** Rows without `to` are still to come: there it says what they will do. */
  subtitle?: string;
  to?: Simple;
}

export function MoreScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const { profile, language, logout } = useAppStore();
  const pending = usePendingCount();
  const tasks = useTasks();
  const open = tasks.open.length + tasks.auto.length;
  const [leaving, setLeaving] = useState(false);

  const group = (items: Item[]) => (
    <Card>
      {items.map((item, i) => (
        <Stack key={item.title}>
          {i ? <Divider /> : null}
          <ListItem
            testID={item.to ? `more-${item.to}` : undefined}
            icon={item.icon}
            title={item.title}
            subtitle={item.subtitle}
            disabled={!item.to}
            onPress={() => item.to && nav.navigate(item.to as 'Profile')}
          />
        </Stack>
      ))}
    </Card>
  );

  return (
    <Screen title={t('more.title')} testID="more-screen">
      <Card onPress={() => nav.navigate('Profile')} accessibilityLabel={t('profile.title')}>
        <Stack gap="xs">
          <AppText variant="heading">{profile.name || t('profile.title')}</AppText>
          <AppText variant="caption">
            {[profile.farmName, profile.village, profile.phone && formatPhone(profile.phone)]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </Stack>
      </Card>
      {group([
        { icon: 'sack', title: t('feed.title'), subtitle: t('more.feedHint'), to: 'Dhaana' },
        {
          icon: 'bell-outline',
          title: t('reminders.title'),
          subtitle: t('reminders.openCount', { n: open }),
          to: 'Reminders',
        },
      ])}
      {group([
        {
          icon: 'account-edit',
          title: t('profile.title'),
          subtitle: t('more.profileHint'),
          to: 'Profile',
        },
        {
          icon: 'account-group',
          title: t('family.title'),
          subtitle: t('family.hint'),
          to: 'Family',
        },
        {
          icon: 'translate',
          title: t('more.language'),
          subtitle: LANGUAGES.find(l => l.code === language)?.nativeName,
          to: 'LanguageSettings',
        },
        {
          icon: 'cloud-sync-outline',
          title: t('sync.title'),
          subtitle: pending ? t('sync.waiting', { n: pending }) : t('sync.allSaved'),
          to: 'Backup',
        },
        { icon: 'help-circle-outline', title: t('help.title'), to: 'Help' },
      ])}
      <SectionHeader title={t('common.comingSoon')} />
      {group([
        { icon: 'medical-bag', title: t('soon.vet'), subtitle: t('soon.vetHint') },
        { icon: 'bank', title: t('soon.schemes'), subtitle: t('soon.schemesHint') },
        { icon: 'chart-line', title: t('soon.prices'), subtitle: t('soon.pricesHint') },
        { icon: 'forum-outline', title: t('soon.community'), subtitle: t('soon.communityHint') },
      ])}
      <Card>
        <ListItem
          testID="logout"
          icon="logout"
          title={t('more.logout')}
          onPress={() => setLeaving(true)}
        />
      </Card>
      <ConfirmSheet
        danger
        visible={leaving}
        onClose={() => setLeaving(false)}
        title={t('more.askLogout')}
        message={pending ? t('more.logoutPending', { n: pending }) : t('more.logoutText')}
        confirmLabel={t('more.logout')}
        onConfirm={logout}
      />
    </Screen>
  );
}
