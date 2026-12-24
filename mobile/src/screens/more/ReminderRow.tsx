import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppButton, AppText, Icon, Row, Stack, Tag } from '@/components';
import { useNav } from '@/navigation/useNav';
import { REMINDER_ICONS } from '@/screens/animals/options';
import { useReminderText } from '@/repositories/farm';
import { useCommit } from '@/repositories/hooks';
import { update, type Reminder } from '@/repositories/types';
import { colors, radius, touch } from '@/theme';
import { addDays, formatDay, today } from '@/utils/date';

/** Work far ahead has no button yet, to keep the list calm. */
const RECORD_DAYS = 14;

/** Opens the form that belongs to the reminder. Saving it also puts the reminder away. */
function useRecord() {
  const nav = useNav();
  return ({ type, ref_id, label }: Reminder): (() => void) | null => {
    if (!ref_id) return null;
    switch (type) {
      case 'payment':
        return () => nav.navigate('Payment', { customerId: ref_id });
      case 'vaccination':
      case 'deworming':
        return () =>
          nav.navigate('HealthForm', { animalId: ref_id, type, name: label ?? undefined });
      case 'heat_check':
        return () => nav.navigate('BreedingForm', { animalId: ref_id, type: 'heat' });
      case 'pregnancy_check':
        return () => nav.navigate('BreedingForm', { animalId: ref_id, type: 'pd' });
      case 'calving':
        return () => nav.navigate('BreedingForm', { animalId: ref_id, type: 'calving' });
      default:
        return null;
    }
  };
}

/** Big tick box, what to do, and when. */
export function ReminderRow({ reminder }: { reminder: Reminder }) {
  const { t } = useTranslation();
  const commit = useCommit();
  const text = useReminderText()(reminder);
  const record = useRecord()(reminder);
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
        {record && !reminder.done && reminder.due_date <= addDays(today(), RECORD_DAYS) ? (
          <AppButton
            compact
            testID={`record-${reminder.type}`}
            variant="text"
            icon="pencil"
            label={t(reminder.type === 'payment' ? 'reminders.addPayment' : 'reminders.record')}
            onPress={record}
          />
        ) : null}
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
