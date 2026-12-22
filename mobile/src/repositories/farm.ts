import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPhone } from '@/utils/phone';
import { buildLedger, type LedgerItem } from '@/utils/money';
import { useRows } from './hooks';
import type { Animal, Reminder } from './types';

/** All money for a period, from every part of the app. */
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
