import { useTranslation } from 'react-i18next';
import { Tag, type IconName } from '@/components';
import { formatDate } from '@/utils/date';
import type { VaccineState } from '@/utils/health';

const LOOK: Record<
  VaccineState,
  { icon: IconName; tone: 'danger' | 'warning' | 'neutral' | 'positive' }
> = {
  late: { icon: 'alert', tone: 'danger' },
  soon: { icon: 'calendar-clock', tone: 'warning' },
  none: { icon: 'help-circle-outline', tone: 'neutral' },
  young: { icon: 'calendar', tone: 'neutral' },
  ok: { icon: 'check-circle', tone: 'positive' },
  done: { icon: 'check-all', tone: 'positive' },
};

export function VaccineTag({ state, due }: { state: VaccineState; due: string | null }) {
  const { t } = useTranslation();
  return (
    <Tag
      {...LOOK[state]}
      label={t(`vaccine.state_${state}`, { date: due ? formatDate(due) : '' })}
    />
  );
}
