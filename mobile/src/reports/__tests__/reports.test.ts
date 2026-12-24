/** Crash reports and counts: from the phone's own database to the real server. */
import { account, cow, newPhone, net, withServer, type Phone } from '@/testing/phones';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/components/Toast', () => ({ showToast: () => {} }));
jest.setTimeout(60_000);
withServer();

let phone: Phone;
beforeEach(async () => {
  phone = await newPhone(await account('Ramesh'), 'Rampur');
});
const kv = (key: string) =>
  JSON.parse(
    (phone.sqlite.testDb.prepare('SELECT value FROM kv WHERE key = ?').get(key)?.value as string) ??
      'null',
  );

it('takes out what could point to a person', () => {
  expect(
    phone.reports.withoutPersonal('no row "9876543210" for ramesh@example.com on line 1234'),
  ).toBe('no row "<number>" for <email> on line 1234');
});

it('keeps counts and errors while offline and sends them once', async () => {
  const { reports } = phone;
  await Promise.all([
    reports.pageOpened('Today'),
    reports.pageOpened('Khata'),
    reports.pageOpened('Today'),
  ]);
  reports.saveError(new TypeError('customer 9876543210 is undefined'), true);
  const day = Object.keys(kv('reports.usage'))[0]!;
  expect(kv('reports.usage')[day]).toEqual({ open: 1, Today: 2, Khata: 1 });
  expect(kv('reports.errors')).toMatchObject([
    { message: 'TypeError: customer <number> is undefined', fatal: true },
  ]);

  net.offline = true;
  await reports.sendReports();
  net.offline = false;
  expect(kv('reports.errors')).toHaveLength(1);

  await reports.sendReports();
  expect(kv('reports.usage')).toEqual({});
  expect(kv('reports.errors')).toEqual([]);

  // The phone itself is counted once a day.
  await reports.pageOpened('Milk');
  expect(kv('reports.usage')[day]).toEqual({ Milk: 1 });
});

it('keeps only the last errors', async () => {
  for (let i = 0; i < 15; i++) phone.reports.saveError(new Error(`e${i}`), false);
  expect(kv('reports.errors')).toHaveLength(10);
  expect(kv('reports.errors')[9].message).toBe('Error: e14');
});

it('keeps and sends nothing after it was turned off', async () => {
  await phone.reports.pageOpened('Today');
  phone.reports.saveError(new Error('x'), false);
  await phone.reports.setShareUsage(false);
  expect(kv('reports.usage')).toEqual({});
  await phone.reports.pageOpened('Khata');
  phone.reports.saveError(new Error('y'), true);
  expect(kv('reports.usage')).toEqual({});
  expect(kv('reports.errors')).toEqual([]);
});

it('never keeps what the farmer wrote when the database fails', async () => {
  phone.sqlite.testDb.exec('ALTER TABLE animals RENAME TO elsewhere');
  const err = await phone.save(cow('Gauri-secret')).catch(e => e);
  phone.reports.saveError(err, false);
  const drizzle = new Error('Failed query: insert into "kv" values (?)\nparams: eyJhbGciOi.secret');
  drizzle.cause = new Error('no such table: kv');
  phone.reports.saveError(drizzle, true);
  expect(JSON.stringify(kv('reports.errors'))).not.toMatch(/secret|eyJ/);
  expect(kv('reports.errors')[1].message).toBe(
    'Error: Failed query: insert into "kv" values (?) | Error: no such table: kv',
  );
  expect(kv('reports.errors')[1].stack).toMatch(/^\s+at /);
});

it('never makes a crash worse', () => {
  phone.reports.saveError(undefined, true);
  phone.sqlite.testDb.exec('DROP TABLE kv');
  expect(() => phone.reports.saveError(new Error('x'), true)).not.toThrow();
});
