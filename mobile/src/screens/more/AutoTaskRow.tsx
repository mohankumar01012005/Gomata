import { useTranslation } from 'react-i18next';
import { AppButton, AppText, Icon, Row, Stack } from '@/components';
import { useNav } from '@/navigation/useNav';
import { colors } from '@/theme';
import { formatDate } from '@/utils/date';
import type { AutoTask } from '@/utils/tasks';

/** Milk to write or feed to buy. Has no tick box: it goes away when the work is done. */
export function AutoTaskRow({ task }: { task: AutoTask }) {
  const { t } = useTranslation();
  const nav = useNav();
  const milk = task.kind === 'milk';
  return (
    <Row gap="md" top>
      <Icon name={milk ? 'cup-water' : 'sack'} size={32} color={colors.primaryPressed} />
      <Stack flex gap="xs">
        <AppText variant="bold">{milk ? t(`notify.milk_${task.session}`) : task.feed.name}</AppText>
        {milk ? null : (
          <AppText variant="caption">
            {task.daysLeft === 0
              ? t('notify.feedOut')
              : t('notify.feed', { date: formatDate(task.runsOut) })}
          </AppText>
        )}
        <AppButton
          compact
          testID={milk ? `task-milk-${task.session}` : `task-feed-${task.feed.id}`}
          variant="secondary"
          icon="plus"
          label={t(milk ? 'milk.add' : 'feed.addStock')}
          onPress={() =>
            milk
              ? nav.navigate('MilkEntry', { session: task.session })
              : nav.navigate('FeedPurchase', { feedId: task.feed.id })
          }
        />
      </Stack>
    </Row>
  );
}
