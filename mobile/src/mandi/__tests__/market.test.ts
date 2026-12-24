/// <reference types="node" />
/** Seller and buyer on two phones with the real server: from posting to handing over. */
import { existsSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import type { NewListing } from '@/api/mandi';
import { insert, type Change } from '@/repositories/types';
import { account, cow, files, net, newPhone, withServer, type Phone } from '@/testing/phones';
import { addDays, today } from '@/utils/date';
import { newId } from '@/utils/id';
import { sellAnimal, takeOver } from '../sale';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
// Messages on the screen are not part of this.
jest.mock('@/components/Toast', () => ({ showToast: () => {} }));
jest.setTimeout(60_000);
withServer();

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(80, 1)]);
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from('ftypisom'),
  Buffer.alloc(80, 7),
]);
let n = 0;
const file = (ext: 'jpg' | 'mp4') => {
  const path = join(files, `m${n++}.${ext}`);
  writeFileSync(path, ext === 'jpg' ? JPG : MP4);
  return `file://${path}`;
};
const milk = (animal_id: string, days: number): Change[] =>
  Array.from({ length: days }, (_, i) =>
    insert('milk_entries', {
      animal_id,
      date: addDays(today(), -i - 1),
      session: 'morning',
      litres: 9,
      fat: null,
      snf: null,
      destination: 'dairy',
      rate: null,
    }),
  );
const listing = (animal_id: string, more: Partial<NewListing> = {}): NewListing => ({
  animal_id,
  listing_type: 'general',
  price: 60000,
  location: 'Rampur',
  district: 'Karnal',
  description: null,
  phone: '+919876543210',
  milk_per_day: null,
  photos: [file('jpg'), file('jpg'), file('jpg')],
  video: null,
  ...more,
});
const quiet = () => undefined;
const failure = (job: Promise<unknown>) =>
  job.then(
    () => 'no error',
    e => e.code ?? e.message,
  );
const NO_FILTERS = {
  species: null,
  breeds: [],
  maxPrice: null,
  minMilk: null,
  pregnant: 'any' as const,
  verified: false,
  myDistrict: false,
  search: '',
  sort: 'new' as const,
};
const inMarket = async (p: Phone, id: string) =>
  (await p.mandi.fetchListings(NO_FILTERS, 0)).listings.find(l => l.id === id);

it('posts straight from the phone, even when nothing was synced before', async () => {
  const seller = await newPhone(await account('Harpal'), 'Rampur');
  const buyer = await newPhone(await account('Naresh'), 'Rampur');
  const gauri = cow('Gauri', { breed: 'Gir' });
  await seller.save(gauri);
  const parts: number[] = [];
  const id = newId();
  await seller.post.postListing(id, listing(gauri.row.id!, { video: file('mp4') }), p =>
    parts.push(p.part),
  );
  expect(parts[0]).toBe(0);
  expect(parts.at(-1)).toBe(1);
  expect(await inMarket(buyer, id)).toMatchObject({ breed: 'Gir', listing_type: 'general' });
  const full = await buyer.mandi.fetchListing(id);
  expect(full.photos).toHaveLength(3);
  expect(full.video).toMatch(/^media:.*\.mp4$/);
});

it('goes on after a lost connection without sending photos twice', async () => {
  const seller = await newPhone(await account('Harpal'), 'Rampur');
  const gauri = cow('Gauri');
  await seller.save(gauri);
  const id = newId();
  const mine = listing(gauri.row.id!);
  net.offline = true;
  expect(await failure(seller.post.postListing(id, mine, quiet))).toBe('network');
  net.offline = false;
  // The internet goes away after the first photo.
  let count = 0;
  const cutOff = () => {
    if (++count === 2) net.offline = true;
  };
  expect(await failure(seller.post.postListing(id, mine, cutOff))).toBe('network');
  net.offline = false;
  // The first photo was sent, so its file is no longer needed.
  rmSync(mine.photos[0]!.replace('file://', ''));
  await seller.post.postListing(id, mine, quiet);
  expect((await seller.mandi.fetchMine()).listings).toMatchObject([{ id, status: 'active' }]);
  // A file that really is gone is said clearly.
  const lost = listing(gauri.row.id!);
  rmSync(lost.photos[2]!.replace('file://', ''));
  expect(existsSync(lost.photos[1]!.replace('file://', ''))).toBe(true);
  expect(await failure(seller.post.postListing(id, lost, quiet))).toBe('photo_gone');
});

it('does not give a tick for a diary that was filled in on one evening', async () => {
  const seller = await newPhone(await account('Harpal'), 'Rampur');
  const gauri = cow('Gauri');
  const id = gauri.row.id!;
  await seller.save(gauri, ...milk(id, 30));
  await seller.save(
    insert('health_events', {
      animal_id: id,
      type: 'vaccination',
      name: 'FMD',
      date: today(),
      next_due_date: null,
      cost: null,
      vet_name: null,
      withdrawal_until: null,
    }),
    insert('breeding_events', {
      animal_id: id,
      type: 'heat',
      date: today(),
      bull_or_semen: null,
      result: null,
      expected_date: null,
    }),
  );
  const ask = listing(id, { listing_type: 'verified', video: file('mp4') });
  expect(await failure(seller.post.postListing(newId(), ask, quiet))).toBe('not_ready');
});

it('chats, sells and hands the record over to the farm of the buyer', async () => {
  const seller = await newPhone(await account('Harpal'), 'Rampur');
  const buyer = await newPhone(await account('Naresh'), 'Taraori');
  const gauri = cow('Gauri', { breed: 'Gir', tag_no: '7' });
  const animalId = gauri.row.id!;
  await seller.save(
    gauri,
    insert('health_events', {
      animal_id: animalId,
      type: 'vaccination',
      name: 'FMD',
      date: today(),
      next_due_date: addDays(today(), 180),
      cost: 90,
      vet_name: 'Dr X',
      withdrawal_until: null,
    }),
  );
  const id = newId();
  await seller.post.postListing(id, listing(animalId), quiet);

  const message = { id: newId(), text: 'Is it available?' };
  const chatId = await buyer.mandi.sendMessage({ listingId: id }, message);
  expect(await buyer.mandi.sendMessage({ listingId: id }, message)).toBe(chatId); // sent again
  const [chat] = (await seller.mandi.fetchChats()).chats;
  expect(chat).toMatchObject({ id: chatId, as: 'seller', person_name: 'Naresh', unread: 1 });
  await seller.mandi.sendMessage({ chatId }, { id: newId(), text: 'Yes' });
  expect((await buyer.mandi.fetchMessages(chatId)).messages.map(m => m.text)).toEqual([
    'Yes',
    'Is it available?',
  ]);

  await seller.mandi.sellListing(id, { price: 55000, chat_id: chatId });
  const [animal] = await seller.animals();
  await seller.save(
    ...sellAnimal(animal!, 55000, await seller.repo.list('reminders'), 'Gauri', today()),
  );
  await seller.sync();
  expect(await inMarket(buyer, id)).toBeUndefined();

  const [offer] = (await buyer.mandi.fetchChats()).offers;
  // Taken twice, as after a lost answer.
  await buyer.save(...takeOver(await buyer.mandi.acceptRecord(offer!.id), today()));
  await buyer.save(...takeOver(await buyer.mandi.acceptRecord(offer!.id), today()));
  await buyer.sync();
  expect(await buyer.sync()).toMatchObject({ rejected: 0 });
  const bought = await buyer.animals();
  expect(bought).toMatchObject([
    { name: 'Gauri', breed: 'Gir', tag_no: '7', purchase_price: 55000 },
  ]);
  expect(await buyer.repo.list('health_events')).toMatchObject([
    { name: 'FMD', cost: null, vet_name: null, animal_id: bought[0]!.id },
  ]);
  expect(await buyer.repo.list('reminders')).toHaveLength(1);
  // The seller keeps an own record of the sold animal, and the money.
  expect(await seller.animals()).toMatchObject([{ status: 'sold' }]);
  expect(await seller.repo.list('transactions')).toMatchObject([{ amount: 55000 }]);
  expect((await seller.mandi.fetchMine()).listings).toMatchObject([
    { status: 'sold', transfer: 'accepted' },
  ]);
});

it('takes the listing down when the animal is marked sold on its own page, also offline', async () => {
  const seller = await newPhone(await account('Harpal'), 'Rampur');
  const buyer = await newPhone(await account('Naresh'), 'Rampur');
  const gauri = cow('Gauri');
  await seller.save(gauri);
  const id = newId();
  await seller.post.postListing(id, listing(gauri.row.id!), quiet);
  expect(await inMarket(buyer, id)).toBeDefined();
  net.offline = true;
  await seller.save(...sellAnimal((await seller.animals())[0]!, 100, [], 'Gauri', today()));
  net.offline = false;
  await seller.sync();
  expect(await inMarket(buyer, id)).toBeUndefined();
});
