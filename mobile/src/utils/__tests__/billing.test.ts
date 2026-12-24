import type { Bill, Customer, Delivery, MilkEntry, Payment } from '@/repositories/types';
import { deliveryId } from '../id';
import { billFor, billState, milkSoldTo, outdatedBills } from '../money';
import { normalizeUpiId, qrPath, upiLink } from '../upi';

const base = { farm_id: 'f', created_at: '', updated_at: '', deleted_at: null };
const customer = { ...base, id: 'c', name: 'Sunita', rate: 65, advance_balance: 0 } as Customer;
const give = (date: string, litres: number, rate: number | null = 60) =>
  ({ ...base, id: date, customer_id: 'c', date, litres, rate, skipped: false } as Delivery);
const pay = (amount: number, date = '2026-12-05') =>
  ({ ...base, id: `${date}${amount}`, customer_id: 'c', amount, date } as Payment);

describe('UPI', () => {
  it('accepts real UPI IDs only', () => {
    expect(normalizeUpiId(' Ramesh.K-1@OkSBI ')).toBe('ramesh.k-1@oksbi');
    for (const bad of ['', 'ramesh', '@ybl', 'a b@ybl', 'ramesh@gmail.com', '9812045671']) {
      expect(normalizeUpiId(bad)).toBeNull();
    }
  });
  it('builds a payment link with the exact amount', () => {
    expect(
      upiLink({ upiId: 'ramesh@oksbi', name: 'Ramesh & Sons', amount: 1250, note: 'Milk bill' }),
    ).toBe('upi://pay?pa=ramesh@oksbi&pn=Ramesh%20%26%20Sons&am=1250.00&cu=INR&tn=Milk%20bill');
  });
  it('keeps names in Indian scripts readable for UPI apps', () => {
    const link = upiLink({ upiId: 'r@ybl', name: 'रमेश', amount: 5 });
    expect(new URLSearchParams(link.split('?')[1]).get('pn')).toBe('रमेश');
    expect(link).not.toContain('tn=');
  });
  it('draws a square code with the three corner marks', () => {
    const { size, d } = qrPath('upi://pay?pa=r@ybl');
    expect((size - 17) % 4).toBe(0);
    for (const corner of [`M0 0h`, `M${size - 1} 0h`, `M0 ${size - 1}h`])
      expect(d).toContain(corner);
  });
});

describe('bill state', () => {
  const at = (payments: Payment[], deliveries = [give('2026-12-01', 2)]) =>
    billState(billFor(customer, deliveries, payments, '2026-12-01', '2026-12-31'));
  it('is sent, partly paid or paid', () => {
    expect(at([])).toEqual({ total: 120, paid: 0, status: 'sent' });
    expect(at([pay(50)])).toEqual({ total: 120, paid: 50, status: 'partial' });
    expect(at([pay(120)]).status).toBe('paid');
    expect(at([pay(500)]).status).toBe('paid');
  });
  it('is not paid while old dues are open', () => {
    expect(at([pay(120)], [give('2026-11-30', 1), give('2026-12-01', 2)]).status).toBe('partial');
  });
  it('rounds to paise', () => {
    expect(at([], [give('2026-12-01', 1.1, 33.3)]).total).toBe(36.63);
  });
  it('uses the price of the day and lists both prices after a change', () => {
    const bill = billFor(
      customer,
      [give('2026-12-01', 1, 60), give('2026-12-02', 1, null)],
      [],
      '2026-12-01',
      '2026-12-31',
    );
    expect(bill).toMatchObject({ amount: 125, rates: [60, 65] });
  });
  it('finds only the bills a payment changed', () => {
    const row = (id: string, customer_id: string, status: Bill['status'], paid: number) =>
      ({
        ...base,
        id,
        customer_id,
        period_start: '2026-12-01',
        period_end: '2026-12-31',
        total: 120,
        paid,
        status,
      } as Bill);
    const bills = [
      row('old', 'c', 'sent', 0),
      row('ok', 'c', 'paid', 120),
      row('x', 'z', 'sent', 0),
    ];
    expect(outdatedBills(customer, bills, [give('2026-12-01', 2)], [pay(120)])).toEqual([
      { id: 'old', state: { total: 120, paid: 120, status: 'paid' } },
    ]);
  });
});

describe('deliveries and dairy', () => {
  it('has one id for a customer, day and session', () => {
    expect(deliveryId('c', '2026-12-01', 'morning')).toBe(deliveryId('c', '2026-12-01', 'morning'));
    expect(deliveryId('c', '2026-12-01', 'evening')).not.toBe(
      deliveryId('c', '2026-12-01', 'morning'),
    );
  });
  it('adds up only the milk this buyer took in the period', () => {
    const milk = (date: string, litres: number, rate: number | null, destination = 'dairy') =>
      ({ ...base, id: date + destination, date, litres, rate, destination } as MilkEntry);
    expect(
      milkSoldTo(
        'dairy',
        [
          milk('2026-11-30', 50, 40),
          milk('2026-12-01', 10, 40),
          milk('2026-12-02', 5, null),
          milk('2026-12-02', 7, 45, 'doodhiya'),
          milk('2026-12-03', 3, 45, 'home'),
        ],
        '2026-12-01',
        '2026-12-10',
      ),
    ).toEqual({ litres: 15, litresNoRate: 5, amount: 590, days: 2 });
  });
});
