/**
 * A big farm for speed tests: node .maestro/bigFarm.mjs [url]
 * 20 animals with milk twice a day for two years, 15 customers with milk every day: about
 * 50,000 rows. Only for the throwaway server (npx tsx test/serve.ts 4100). Prints the login.
 */
import { randomUUID as id } from 'node:crypto';

const url = process.argv[2] ?? 'http://127.0.0.1:4100';
if (!/^http:\/\/(127\.0\.0\.1|localhost):4100$/.test(url))
  throw new Error('Only for the test server');
const DAYS = 730;
let token = '';
const post = async (path, body) => {
  const res = await fetch(url + path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} ${res.status} ${await res.text()}`);
  return res.json();
};
const email = `big${Date.now()}@example.com`;
const password = 'gaushala-2026';
const session = await post('/auth/register', { name: 'Big Farm', email, password });
token = session.token;
const farm_id = session.farm.id;
const day = n => new Date(Date.now() + 5.5 * 3600_000 - n * 86_400_000).toISOString().slice(0, 10);
const row = (date, more) => ({
  id: id(),
  farm_id,
  created_at: `${date}T02:00:00.000Z`,
  updated_at: `${date}T02:00:00.000Z`,
  deleted_at: null,
  ...more,
});

const animals = Array.from({ length: 20 }, (_, i) =>
  row(day(DAYS), {
    species: i % 3 ? 'cow' : 'buffalo',
    name: `Gauri ${i + 1}`,
    breed: i % 3 ? 'Gir' : 'Murrah',
    status: 'milking',
  }),
);
const customers = Array.from({ length: 15 }, (_, i) =>
  row(day(DAYS), {
    name: `Customer ${i + 1}`,
    default_litres: 2,
    rate: 60,
    advance_balance: 0,
    sessions: ['morning'],
    sort_order: i,
  }),
);
const milk = [];
const deliveries = [];
for (let d = DAYS; d >= 1; d--) {
  const date = day(d);
  for (const [i, a] of animals.entries()) {
    for (const session of ['morning', 'evening']) {
      milk.push(
        row(date, {
          animal_id: a.id,
          date,
          session,
          litres: 5 + ((i + d) % 5) / 2,
          destination: 'dairy',
          rate: 45,
        }),
      );
    }
  }
  for (const c of customers) {
    deliveries.push(
      row(date, {
        customer_id: c.id,
        date,
        session: 'morning',
        litres: 2,
        rate: 60,
        skipped: false,
      }),
    );
  }
}
await post('/sync/push', { changes: { animals, milk_customers: customers } });
for (let i = 0; i < milk.length; i += 500) {
  const { rejected } = await post('/sync/push', {
    changes: {
      milk_entries: milk.slice(i, i + 500),
      milk_deliveries: deliveries.slice(i, i + 500),
    },
  });
  if (rejected.length) throw new Error(JSON.stringify(rejected[0]));
}
console.log(JSON.stringify({ email, password, milk: milk.length, deliveries: deliveries.length }));
