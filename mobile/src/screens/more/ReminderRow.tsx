import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Icon, Row, Stack, Tag } from '@/components';
import { REMINDER_ICONS } from '@/screens/animals/options';
import { useReminderText } from '@/repositories/farm';
import { useCommit } from '@/repositories/hooks';
import { update, type Reminder } from '@/repositories/types';
import { colors, radius, touch } from '@/theme';
import { formatDay, today } from '@/utils/date';

/** Big tick box, what to do, and when. */
export function ReminderRow({ reminder }: { reminder: Reminder }) {
  const { t } = useTranslation();
  const commit = useCommit();
  const text = useReminderText()(reminder);
  const late = !reminder.done && reminder.due_date < today();
  return (
    <Row gap="md" style={styles.row}>
      <Pressable
        testID={`reminder-${reminder.id}`}
        accessibilityRole="checkbox"
        accessibilityLabel={`${text.title}, ${text.subtitle}`}
        accessibilityState={{ checked: reminder.done }}
        onPress={() =>
          commit(
            [update('reminders', reminder.id, { done: !reminder.done })],
            reminder.done ? t('reminders.notDone') : t('reminders.markedDone'),
          )
        }
        style={styles.tick}
      >
        <Icon
          name={reminder.done ? 'checkbox-marked' : 'checkbox-blank-outline'}
          size={34}
          color={reminder.done ? colors.positive : colors.borderStrong}
        />
        <AppText variant="tiny" color="textSecondary">
          {t('common.done')}
        </AppText>
      </Pressable>
      <Stack flex gap="xs">
        <AppText variant="bold">{text.title}</AppText>
        <Row gap="xs">
          <Icon name={REMINDER_ICONS[reminder.type]} size={20} color={colors.textSecondary} />
          <AppText variant="caption" style={styles.shrink}>
            {text.subtitle}
          </AppText>
        </Row>
        <Tag
          icon={late ? 'alert' : 'calendar'}
          tone={late ? 'danger' : 'neutral'}
          label={
            late
              ? t('reminders.late', { date: formatDay(reminder.due_date) })
              : formatDay(reminder.due_date)
          }
        />
      </Stack>
    </Row>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64 },
  shrink: { flexShrink: 1 },
  tick: {
    minWidth: touch.min,
    minHeight: touch.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
  },
});
