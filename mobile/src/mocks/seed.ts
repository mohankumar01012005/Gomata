import type { BaseRow, NewRow, Species, TableName, Tables } from '@/repositories/types';
import { addDays, daysBetween, today } from '@/utils/date';
import { GESTATION_DAYS } from '@/utils/breeding';

export type Data = { [K in TableName]: Tables[K][] };

export const emptyData = (): Data => ({
  animals: [],
  milk_entries: [],
  feed_types: [],
  feed_plans: [],
  feed_stock_txns: [],
  milk_customers: [],
  milk_deliveries: [],
  customer_payments: [],
  bills: [],
  dairy_payments: [],
  transactions: [],
  udhaar: [],
  breeding_events: [],
  health_events: [],
  reminders: [],
  listings: [],
  chats: [],
  messages: [],
  farm_members: [],
});

/** Repeatable "random" number from 0 to 1, so the sample farm looks the same every time. */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const half = (n: number) => Math.round(n * 2) / 2;

/** A small dairy farm near Karnal, with dates counted back from today. */
export function buildSeed(): Data {
  const data = emptyData();
  const now = today();
  const ago = (days: number) => addDays(now, -days);
  let n = 0;
  const add = <K extends TableName>(table: K, row: NewRow<Tables[K]>, daysAgo = 0): string => {
    const id = row.id ?? `seed-${table}-${n++}`;
    const stamp = `${ago(daysAgo + 1)}T06:30:00.000Z`;
    const base: BaseRow = {
      id,
      farm_id: 'mock-farm',
      created_at: stamp,
      updated_at: stamp,
      deleted_at: null,
    };
    (data[table] as BaseRow[]).push({ ...row, ...base });
    return id;
  };

  // ---- Animals
  const animal = (
    id: string,
    species: Species,
    name: string,
    breed: string,
    tag: string,
    ageDays: number,
    status: Tables['animals']['status'],
    extra: Partial<Tables['animals']> = {},
  ) =>
    add('animals', {
      id,
      species,
      name,
      breed,
      tag_no: tag,
      birth_date: ago(ageDays),
      photo_url: null,
      status,
      mother_id: extra.mother_id ?? null,
      purchase_price: extra.purchase_price ?? null,
      purchase_date: extra.purchase_date ?? null,
    });
  animal('gauri', 'cow', 'Gauri', 'HF Cross', '1042', 1900, 'milking', {
    purchase_price: 62000,
    purchase_date: ago(700),
  });
  animal('lakshmi', 'cow', 'Lakshmi', 'Sahiwal', '1043', 2300, 'milking');
  animal('radha', 'cow', 'Radha', 'Jersey', '1047', 1500, 'milking');
  animal('kaveri', 'cow', 'Kaveri', 'Gir', '1051', 2050, 'pregnant');
  animal('kali', 'buffalo', 'Kali', 'Murrah', '2011', 2500, 'milking', {
    purchase_price: 95000,
    purchase_date: ago(400),
  });
  animal('moti', 'buffalo', 'Moti', 'Murrah', '2014', 2800, 'dry');
  animal('chutki', 'cow', 'Chutki', 'HF Cross', '1060', 150, 'calf', { mother_id: 'gauri' });
  animal('heera', 'goat', 'Heera', 'Jamunapari', '3003', 800, 'milking');
  animal('bijli', 'goat', 'Bijli', 'Sirohi', '3005', 600, 'pregnant');
  animal('dholi', 'sheep', 'Dholi', 'Marwari', '4001', 700, 'dry');

  // ---- Milk diary. Gauri falls about 25% in the last 3 days; Radha is only 18 days in.
  const yields: [string, number, number, 'dairy' | 'household' | 'home', number | null][] = [
    ['gauri', 14, 60, 'dairy', 36],
    ['lakshmi', 11, 60, 'dairy', 42],
    ['radha', 12, 19, 'dairy', 40],
    ['kali', 11, 60, 'household', 60],
    ['heera', 1.8, 45, 'home', null],
  ];
  yields.forEach(([id, perDay, days, destination, rate], a) => {
    for (let d = days; d >= 0; d--) {
      if (id === 'lakshmi' && d === 12) continue; // one missed day
      if (id === 'radha' && d === 9) continue;
      const fall = id === 'gauri' && d <= 3 ? 0.74 : 1;
      (['morning', 'evening'] as const).forEach((session, s) => {
        if (d === 0 && (s === 1 || id === 'radha' || id === 'heera')) return; // today is not finished
        const share = s === 0 ? 0.55 : 0.45;
        const litres =
          half(perDay * share * fall * (0.95 + noise(a * 1000 + d * 2 + s) * 0.1) * 2) / 2;
        add(
          'milk_entries',
          { animal_id: id, date: ago(d), session, litres, fat: null, snf: null, rate, destination },
          d,
        );
      });
    }
  });

  // ---- Feed: [name, price per kg, kg bought, days since purchase]
  const plans: Record<string, [Tables['animals']['status'], number][]> = {
    dhaana: [
      ['milking', 4],
      ['pregnant', 2.5],
      ['dry', 1.5],
      ['calf', 1],
    ],
    khal: [
      ['milking', 1.5],
      ['pregnant', 1],
    ],
    choker: [
      ['milking', 2],
      ['dry', 1.5],
    ],
    mineral: [
      ['milking', 0.05],
      ['pregnant', 0.05],
    ],
  };
  /** Cows and buffaloes in each group. */
  const head: Record<string, number> = { milking: 4, pregnant: 1, dry: 1, calf: 1 };
  /** Goats and sheep eat much less, so each has its own plan. */
  const smallHerd: Record<string, Record<string, number>> = {
    dhaana: { heera: 0.5, bijli: 0.4, dholi: 0.3 },
    khal: { heera: 0, bijli: 0, dholi: 0 },
    choker: { heera: 0.2, bijli: 0.2, dholi: 0.2 },
    mineral: { heera: 0.01, bijli: 0.01, dholi: 0.01 },
  };
  const feeds: [string, string, number, number, number, string, boolean][] = [
    ['dhaana', 'Dhaana', 28, 600, 13, 'Sharma Pashu Aahar', true],
    ['khal', 'Khal', 36, 120, 10, 'Sharma Pashu Aahar', false],
    ['choker', 'Choker', 24, 150, 12, 'Gupta Traders', true],
    ['mineral', 'Mineral mixture', 95, 12, 20, 'Pashu Seva Kendra', true],
  ];
  for (const [id, name, price, bought, days, shop, paid] of feeds) {
    add('feed_types', { id, name, unit: 'kg', price_per_unit: price });
    const plan = plans[id] ?? [];
    for (const [group_status, qty_per_day] of plan) {
      add('feed_plans', { feed_type_id: id, animal_id: null, group_status, qty_per_day });
    }
    const small = smallHerd[id] ?? {};
    for (const [animal_id, qty_per_day] of Object.entries(small)) {
      add('feed_plans', { feed_type_id: id, animal_id, group_status: null, qty_per_day });
    }
    const perDay =
      Math.round(
        (plan.reduce((sum, [g, q]) => sum + q * (head[g] ?? 0), 0) +
          Object.values(small).reduce((sum, q) => sum + q, 0)) *
          100,
      ) / 100;
    add(
      'feed_stock_txns',
      {
        feed_type_id: id,
        type: 'purchase',
        qty: bought,
        amount: bought * price,
        date: ago(days),
        shop_name: shop,
        paid,
      },
      days,
    );
    for (let d = days; d >= 0; d--) {
      add(
        'feed_stock_txns',
        {
          feed_type_id: id,
          type: 'consume',
          qty: perDay,
          amount: null,
          date: ago(d),
          shop_name: null,
          paid: true,
        },
        d,
      );
    }
  }

  // ---- Milk customers, deliveries and payments
  const customers: [string, string, string, number, number, ('morning' | 'evening')[], number][] = [
    ['sunita', 'Sunita Sharma', '9812045671', 2, 60, ['morning', 'evening'], 0],
    ['verma', 'Verma ji', '9896012345', 1.5, 60, ['morning'], 1],
    ['teashop', 'Raju Tea Stall', '9729011223', 5, 55, ['morning'], 0.4],
    ['anita', 'Anita Devi', '9991234560', 1, 60, ['evening'], 1],
    ['school', 'Saraswati School', '9813377889', 3, 58, ['morning'], 1],
  ];
  customers.forEach(([id, name, phone, default_litres, rate, sessions, paidShare], i) => {
    add('milk_customers', {
      id,
      name,
      phone: `+91${phone}`,
      default_litres,
      rate,
      advance_balance: 0,
      sessions,
      sort_order: i,
    });
    const dayOfMonth = Number(now.slice(8, 10));
    let lastMonth = 0;
    for (let d = dayOfMonth + 29; d >= 1; d--) {
      for (const session of sessions) {
        const skipped = noise(i * 500 + d) > 0.93;
        add(
          'milk_deliveries',
          {
            customer_id: id,
            date: ago(d),
            session,
            litres: skipped ? 0 : default_litres,
            rate,
            skipped,
          },
          d,
        );
        if (d >= dayOfMonth && !skipped) lastMonth += default_litres * rate;
      }
    }
    if (paidShare) {
      const paidOn = Math.max(0, dayOfMonth - 4);
      add(
        'customer_payments',
        {
          customer_id: id,
          amount: Math.round(lastMonth * paidShare),
          method: i % 2 ? 'upi' : 'cash',
          date: ago(paidOn),
        },
        paidOn,
      );
    }
  });

  // ---- Other income and expenses
  const money: [
    Tables['transactions']['type'],
    string,
    number,
    number,
    string | null,
    string | null,
  ][] = [
    ['expense', 'labour', 3500, 6, null, 'Ramu, half month'],
    ['expense', 'fodder', 3200, 4, null, 'Green fodder, 8 quintal'],
    ['expense', 'electricity', 850, 9, null, null],
    ['expense', 'ai', 600, 15, 'lakshmi', null],
    ['income', 'dung', 1200, 7, null, null],
    ['income', 'ghee', 1950, 3, null, '3 kg ghee'],
    ['expense', 'emi', 3500, 12, null, 'Buffalo loan'],
    ['income', 'animal_sale', 14000, 38, null, 'Male calf'],
    ['expense', 'labour', 8000, 35, null, null],
    ['expense', 'fodder', 6100, 40, null, null],
  ];
  for (const [type, category, amount, days, animal_id, note] of money) {
    add('transactions', { type, category, amount, date: ago(days), animal_id, note }, days);
  }

  const udhaar: [string, 'given' | 'taken', number, number, string | null, boolean][] = [
    ['Mahesh', 'given', 2000, 20, 'For seeds', false],
    ['Sharma Pashu Aahar', 'taken', 5400, 10, 'Khal, 3 bags', false],
    ['Balwinder', 'given', 1500, 45, null, false],
    ['Balwinder', 'taken', 700, 12, 'Diesel', false],
    ['Dr. Yadav', 'taken', 500, 60, null, true],
  ];
  for (const [person_name, direction, amount, days, note, settled] of udhaar) {
    add(
      'udhaar',
      { person_name, phone: null, direction, amount, settled, date: ago(days), note },
      days,
    );
  }

  // ---- Breeding, health and reminders
  const breed = (
    animal_id: string,
    type: Tables['breeding_events']['type'],
    days: number,
    bull: string | null,
    result: string | null,
    species: Species = 'cow',
  ) =>
    add(
      'breeding_events',
      {
        animal_id,
        type,
        date: ago(days),
        bull_or_semen: bull,
        result,
        expected_date: type === 'ai' ? addDays(ago(days), GESTATION_DAYS[species]) : null,
      },
      days,
    );
  breed('gauri', 'calving', 150, null, null);
  breed('lakshmi', 'calving', 120, null, null);
  breed('lakshmi', 'heat', 16, null, null);
  breed('lakshmi', 'ai', 15, 'Sahiwal Raja 204', null);
  breed('radha', 'calving', 40, null, null);
  breed('kali', 'calving', 95, null, null, 'buffalo');
  breed('kaveri', 'ai', 210, 'Gir Kesari', null);
  breed('kaveri', 'pd', 145, null, 'pregnant');
  breed('kaveri', 'dry_off', 20, null, null);
  breed('moti', 'ai', 61, 'Murrah Bheem', null, 'buffalo');
  breed('bijli', 'ai', 80, 'Sirohi buck', null, 'goat');

  const vet = (
    animal_id: string,
    type: Tables['health_events']['type'],
    name: string,
    days: number,
    next: number | null,
    cost: number,
    vet_name: string | null,
  ) =>
    add(
      'health_events',
      {
        animal_id,
        type,
        name,
        date: ago(days),
        next_due_date: next === null ? null : addDays(now, next),
        cost,
        vet_name,
        withdrawal_until: null,
      },
      days,
    );
  vet('gauri', 'vaccination', 'FMD', 180, 0, 50, 'Dr. Yadav');
  vet('lakshmi', 'vaccination', 'FMD', 170, 12, 50, 'Dr. Yadav');
  vet('kali', 'vaccination', 'HS', 120, 240, 60, 'Dr. Yadav');
  vet('kali', 'deworming', 'Albendazole', 85, 5, 90, null);
  vet('gauri', 'treatment', 'Mastitis', 48, null, 850, 'Dr. Yadav');
  vet('radha', 'treatment', 'Fever', 8, null, 400, 'Dr. Yadav');

  const remind = (
    type: Tables['reminders']['type'],
    ref_id: string,
    inDays: number,
    label: string | null = null,
  ) => add('reminders', { type, ref_id, due_date: addDays(now, inDays), done: false, label });
  remind('vaccination', 'gauri', 0, 'FMD');
  remind('pregnancy_check', 'moti', -1);
  remind('payment', 'sunita', 0);
  remind('deworming', 'kali', 5, 'Albendazole');
  remind('heat_check', 'lakshmi', 6);
  remind('vaccination', 'lakshmi', 12, 'FMD');
  remind('calving', 'kaveri', 73);
  remind('calving', 'bijli', 70);

  // ---- Mandi
  const curve = (avg: number, seed: number) =>
    Array.from(
      { length: 30 },
      (_, i) => Math.round(avg * (0.93 + noise(seed + i) * 0.14) * 10) / 10,
    );
  const sell = (
    row: Partial<Tables['listings']> & Pick<Tables['listings'], 'species' | 'price'>,
    days: number,
  ) =>
    add(
      'listings',
      {
        animal_id: null,
        location: null,
        description: null,
        listing_type: 'general',
        verified_at: null,
        status: 'active',
        mine: false,
        breed: null,
        age_months: null,
        calvings: null,
        pregnant: false,
        milk_per_day: null,
        seller_name: '',
        seller_phone: '+919800000000',
        distance_km: 0,
        photos: [],
        video: null,
        daily_milk: [],
        tracked_since: null,
        vaccinations: [],
        last_calving: null,
        ...row,
      },
      days,
    );
  sell(
    {
      id: 'l1',
      species: 'buffalo',
      breed: 'Murrah',
      price: 115000,
      location: 'Nilokheri, Karnal',
      distance_km: 12,
      listing_type: 'verified',
      verified_at: ago(2),
      milk_per_day: 11.4,
      age_months: 62,
      calvings: 2,
      seller_name: 'Harpal Singh',
      daily_milk: curve(11.4, 1),
      tracked_since: ago(74),
      vaccinations: ['FMD', 'HS'],
      last_calving: ago(70),
      video: 'sample',
      description: 'Calm buffalo, easy to milk by hand. Selling because I have less space.',
    },
    2,
  );
  sell(
    {
      id: 'l2',
      species: 'cow',
      breed: 'HF Cross',
      price: 68000,
      location: 'Gharaunda, Karnal',
      distance_km: 18,
      milk_per_day: 14,
      age_months: 50,
      calvings: 2,
      seller_name: 'Suresh Kumar',
      description: 'Gives good milk. Come and see.',
    },
    1,
  );
  sell(
    {
      id: 'l3',
      species: 'cow',
      breed: 'Sahiwal',
      price: 82000,
      location: 'Indri, Karnal',
      distance_km: 24,
      listing_type: 'verified',
      verified_at: ago(5),
      milk_per_day: 9.2,
      age_months: 55,
      calvings: 2,
      pregnant: true,
      seller_name: 'Kamla Devi',
      daily_milk: curve(9.2, 60),
      tracked_since: ago(120),
      vaccinations: ['FMD', 'BQ'],
      last_calving: ago(230),
      video: 'sample',
      description: 'Desi cow, 3 months pregnant.',
    },
    5,
  );
  sell(
    {
      id: 'l4',
      species: 'goat',
      breed: 'Jamunapari',
      price: 14500,
      location: 'Assandh, Karnal',
      distance_km: 38,
      milk_per_day: 2,
      age_months: 22,
      calvings: 1,
      seller_name: 'Imran Khan',
    },
    3,
  );
  sell(
    {
      id: 'l5',
      species: 'cow',
      breed: 'Gir',
      price: 75000,
      location: 'Shahabad, Kurukshetra',
      distance_km: 46,
      age_months: 34,
      calvings: 0,
      pregnant: true,
      seller_name: 'Ram Niwas',
      description: 'First pregnancy, 6 months.',
    },
    8,
  );
  sell(
    {
      id: 'l6',
      species: 'sheep',
      breed: 'Marwari',
      price: 9000,
      location: 'Pundri, Kaithal',
      distance_km: 52,
      age_months: 18,
      seller_name: 'Bhola Ram',
    },
    10,
  );
  sell(
    {
      id: 'mine1',
      mine: true,
      animal_id: 'moti',
      species: 'buffalo',
      breed: 'Murrah',
      price: 88000,
      location: 'Taraori, Karnal',
      age_months: 92,
      calvings: 4,
      seller_name: 'Me',
      description: 'Dry now, AI done.',
    },
    4,
  );

  const chat = (
    id: string,
    listing_id: string,
    person_name: string,
    unread: number,
    texts: [boolean, string][],
  ) => {
    add('chats', { id, listing_id, person_name, unread });
    texts.forEach(([mine, text]) => add('messages', { chat_id: id, mine, text }));
  };
  chat('c1', 'l1', 'Harpal Singh', 1, [
    [true, 'Is it available?'],
    [false, 'Yes, available. You can come any morning to see the milking.'],
  ]);
  chat('c2', 'mine1', 'Naresh', 0, [
    [false, 'Final price?'],
    [true, 'Rs 85,000 final.'],
  ]);

  add('farm_members', { name: 'Savita', phone: '+919812000111', role: 'member', status: 'active' });
  add('farm_members', { name: 'Rohit', phone: '+919812000222', role: 'member', status: 'invited' });

  // Nothing in the sample is dated in the future by mistake.
  data.milk_entries = data.milk_entries.filter(e => daysBetween(e.date, now) >= 0);
  return data;
}
