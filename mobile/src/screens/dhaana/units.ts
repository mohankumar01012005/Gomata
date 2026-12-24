import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { FeedType } from '@/repositories/types';
import { feedAmount } from '@/utils/format';

export const FEED_UNITS = ['kg', 'litre', 'bundle'] as const;
export type FeedUnit = (typeof FEED_UNITS)[number];

const known = (unit: string): FeedUnit => FEED_UNITS.find(u => u === unit) ?? 'kg';

/** Words for feed amounts, such as "12.5 kg" or "3 bundles". */
export function useFeedUnit() {
  const { t } = useTranslation();
  /** One unit, as in "₹28 per kg". */
  const one = useCallback(
    (feed?: Pick<FeedType, 'unit'>) => t(`unit.${known(feed?.unit ?? 'kg')}`),
    [t],
  );
  const many = useCallback(
    (feed?: Pick<FeedType, 'unit'>) => t(`units.${known(feed?.unit ?? 'kg')}`),
    [t],
  );
  const qty = useCallback(
    (n: number, feed: Pick<FeedType, 'unit'>) =>
      `${feedAmount(n)} ${n === 1 ? one(feed) : many(feed)}`,
    [one, many],
  );
  return { one, many, qty };
}
