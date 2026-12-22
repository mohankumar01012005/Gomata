import { useState } from 'react';
import { FlatList } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  Card,
  ChipGroup,
  EmptyState,
  listContent,
  QueryBoundary,
  Screen,
  SegmentedToggle,
  Stack,
} from '@/components';
import { useRows } from '@/repositories/hooks';
import type { ReminderType } from '@/repositories/types';
import { REMINDER_ICONS } from '@/screens/animals/options';
import { ReminderRow } from './ReminderRow';

const TYPES = Object.keys(REMINDER_ICONS) as ReminderType[];

export function RemindersScreen() {
  const { t } = useTranslation();
  const { rows, query } = useRows('reminders');
  const [view, setView] = useState<'open' | 'done'>('open');
  const [type, setType] = useState<ReminderType | 'all'>('all');
  const shown = rows
    .filter(r => r.done === (view === 'done') && (type === 'all' || r.type === type))
    .sort((a, b) => a.due_date.localeCompare(b.due_date) * (view === 'done' ? -1 : 1));
  return (
    <Screen title={t('reminders.title')} scroll={false} testID="reminders-screen">
      <FlatList
        data={shown}
        keyExtractor={r => r.id}
        contentContainerStyle={listContent}
        ListHeaderComponent={
          <Stack gap="md">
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
          </Stack>
        }
        ListEmptyComponent={
          <QueryBoundary queries={[query]}>
            <EmptyState
              art="bell"
              text={t(view === 'open' ? 'reminders.none' : 'reminders.noneDone')}
            />
          </QueryBoundary>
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
