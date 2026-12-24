import i18n from '@/i18n';
import { todayLocal } from './id';

/** All dates in the app are local calendar dates as 'YYYY-MM-DD' text. */
export const today = (): string => todayLocal();

const parse = (ymd: string): Date => {
  const [y = 1970, m = 1, d = 1] = ymd.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function addDays(ymd: string, days: number): string {
  const d = parse(ymd);
  d.setDate(d.getDate() + days);
  return todayLocal(d);
}

/** Whole days from a to b (positive when b is later). */
export const daysBetween = (a: string, b: string): number =>
  Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);

export const monthOf = (ymd: string): string => ymd.slice(0, 7);

export function addMonths(month: string, delta: number): string {
  const [y = 1970, m = 1] = month.split('-').map(Number);
  return todayLocal(new Date(y, m - 1 + delta, 1, 12)).slice(0, 7);
}

export function daysInMonth(month: string): number {
  const [y = 1970, m = 1] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export const monthStart = (month: string): string => `${month}-01`;
export const monthEnd = (month: string): string =>
  `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;

/** 0 = Sunday */
export const weekday = (ymd: string): number => parse(ymd).getDay();
export const dayNumber = (ymd: string): number => Number(ymd.slice(8, 10));

const MONTHS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'm12'] as const;
const monthName = (month: string) =>
  i18n.t(`months.${MONTHS[Number(month.slice(5, 7)) - 1] ?? 'm1'}`);

/** "21 Dec", or "21 Dec 2025" when it is not this year. */
export function formatDate(ymd: string): string {
  const base = `${dayNumber(ymd)} ${monthName(ymd)}`;
  return ymd.slice(0, 4) === today().slice(0, 4) ? base : `${base} ${ymd.slice(0, 4)}`;
}

/** "7 am", "8 pm" */
export const formatHour = (hour: number): string =>
  i18n.t(hour < 12 ? 'common.am' : 'common.pm', { hour: hour % 12 || 12 });

/** "Dec 2026" */
export const formatMonth = (month: string): string => `${monthName(month)} ${month.slice(0, 4)}`;

/** "Today", "Yesterday", "Tomorrow" or "21 Dec". */
export function formatDay(ymd: string): string {
  const diff = daysBetween(today(), ymd);
  if (diff === 0) return i18n.t('common.today');
  if (diff === -1) return i18n.t('common.yesterday');
  if (diff === 1) return i18n.t('common.tomorrow');
  return formatDate(ymd);
}

/** "3 yr 2 mo" or "5 mo" */
export function formatAge(birthDate: string | null): string | null {
  if (!birthDate) return null;
  const months = Math.max(0, Math.floor(daysBetween(birthDate, today()) / 30.44));
  const years = Math.floor(months / 12);
  if (years === 0) return i18n.t('common.ageMonths', { months });
  return i18n.t('common.ageYears', { years, months: months % 12 });
}
