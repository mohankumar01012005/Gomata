import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPhone } from '@/utils/phone';
import { today } from '@/utils/date';
import { buildLedger, monthRange, type LedgerItem } from '@/utils/money';
import { farmProfit } from '@/utils/profit';
import { useRows } from './hooks';
import type { Animal, Reminder } from './types';

/** All money for a period. */
export function useLedger() {
  const tx = useRows('transactions');
  const milk = useRows('milk_entries');
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const feed = useRows('feed_stock_txns');
  const health = useRows('health_events');
  const ledger = (from: string, to: string): LedgerItem[] =>
    buildLedger(
      {
        transactions: tx.rows,
        milk: milk.rows,
        customers: customers.rows,
        deliveries: deliveries.rows,
        feedTxns: feed.rows,
        health: health.rows,
      },
      from,
      to,
    );
  return {
    ledger,
    milk: milk.rows,
    queries: [tx.query, milk.query, customers.query, deliveries.query, feed.query, health.query],
  };
}

/** Profit of the farm and of each animal in one month. */
export function useFarmProfit(month: string) {
  const animals = useRows('animals');
  const milk = useRows('milk_entries');
  const health = useRows('health_events');
  const transactions = useRows('transactions');
  const customers = useRows('milk_customers');
  const deliveries = useRows('milk_deliveries');
  const feedTypes = useRows('feed_types');
  const feedPlans = useRows('feed_plans');
  const feedTxns = useRows('feed_stock_txns');
  const { from, to } = monthRange(month, today());
  const profit = useMemo(
    () =>
      farmProfit(
        {
          animals: animals.rows,
          milk: milk.rows,
          health: health.rows,
          transactions: transactions.rows,
          customers: customers.rows,
          deliveries: deliveries.rows,
          feedTypes: feedTypes.rows,
          feedPlans: feedPlans.rows,
          feedTxns: feedTxns.rows,
        },
        from,
        to,
      ),
    [
      animals.rows,
      milk.rows,
      health.rows,
      transactions.rows,
      customers.rows,
      deliveries.rows,
      feedTypes.rows,
      feedPlans.rows,
      feedTxns.rows,
      from,
      to,
    ],
  );
  const queries = [
    animals,
    milk,
    health,
    transactions,
    customers,
    deliveries,
    feedTypes,
    feedPlans,
    feedTxns,
  ].map(r => r.query);
  return { profit, queries };
}

/** Name to show for an animal: its name, or type and tag number. */
export function useAnimalName() {
  const { t } = useTranslation();
  return useCallback(
    (a: Animal | undefined): string =>
      a ? a.name || `${t(`species.${a.species}`)}${a.tag_no ? ` ${a.tag_no}` : ''}` : '',
    [t],
  );
}

/** Words for a reminder, such as "Gauri: vaccination (FMD)". */
export function useReminderText() {
  const { t } = useTranslation();
  const animals = useRows('animals').rows;
  const customers = useRows('milk_customers').rows;
  const animalName = useAnimalName();
  return (r: Reminder): { title: string; subtitle: string } => {
    const customer = r.type === 'payment' ? customers.find(c => c.id === r.ref_id) : undefined;
    const kind = t(`reminderType.${r.type}`);
    return {
      title: customer ? customer.name : animalName(animals.find(a => a.id === r.ref_id)) || kind,
      subtitle: r.label
        ? `${kind}: ${r.label}`
        : customer?.phone
        ? `${kind}, ${formatPhone(customer.phone)}`
        : kind,
    };
  };
}
