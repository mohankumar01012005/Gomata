import { useState } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  AppButton,
  Card,
  ChipGroup,
  EmptyState,
  listContent,
  QueryBoundary,
  Screen,
  SegmentedToggle,
  Stack,
} from '@/components';
import { useNav } from '@/navigation/useNav';
import { NotifyNotice } from '@/notifications/NotifyNotice';
import { useRows } from '@/repositories/hooks';
import { useTasks } from '@/repositories/tasks';
import type { ReminderType } from '@/repositories/types';
import { REMINDER_ICONS } from '@/screens/animals/options';
import { AutoTaskRow } from './AutoTaskRow';
import { ReminderRow } from './ReminderRow';

const TYPES = Object.keys(REMINDER_ICONS) as ReminderType[];

export function RemindersScreen() {
  const { t } = useTranslation();
  const nav = useNav();
  const { auto, open } = useTasks();
  const { rows, query } = useRows('reminders');
  const [view, setView] = useState<'open' | 'done'>('open');
  const [type, setType] = useState<ReminderType | 'all'>('all');
  const done = () => rows.filter(r => r.done).sort((a, b) => b.due_date.localeCompare(a.due_date));
  const shown = (view === 'done' ? done() : open).filter(r => type === 'all' || r.type === type);
  const extra = view === 'open' && type === 'all' ? auto : [];
  return (
    <Screen title={t('reminders.title')} scroll={false} testID="reminders-screen">
      <FlatList
        data={shown}
        keyExtractor={r => r.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <Stack gap="md">
            <NotifyNotice />
            <AppButton
              testID="open-notify-settings"
              variant="secondary"
              icon="bell-cog-outline"
              label={t('notify.title')}
              onPress={() => nav.navigate('NotifySettings')}
            />
            <SegmentedToggle
              options={[
                { value: 'open', label: t('reminders.open') },
                { value: 'done', label: t('common.done') },
              ]}
              value={view}
              onChange={setView}
            />
            <ChipGroup
              scroll
              options={[
                { value: 'all', label: t('common.all') },
                ...TYPES.map(v => ({
                  value: v,
                  label: t(`reminderType.${v}`),
                  icon: REMINDER_ICONS[v],
                })),
              ]}
              selected={[type]}
              onPress={setType}
            />
            {extra.map(task => (
              <Card key={task.kind === 'milk' ? task.session : task.feed.id}>
                <AutoTaskRow task={task} />
              </Card>
            ))}
          </Stack>
        }
        ListEmptyComponent={
          extra.length ? undefined : (
            <QueryBoundary queries={[query]}>
              <EmptyState
                art="bell"
                text={t(view === 'open' ? 'reminders.none' : 'reminders.noneDone')}
              />
            </QueryBoundary>
          )
        }
        renderItem={({ item }) => (
          <Card>
            <ReminderRow reminder={item} />
          </Card>
        )}
      />
    </Screen>
  );
}
