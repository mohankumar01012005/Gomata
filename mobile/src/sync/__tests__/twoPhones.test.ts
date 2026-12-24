/// <reference types="node" />
/** Two phones and the real server (see src/testing/phones.ts). */
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import {
  account,
  at,
  cow,
  family,
  files,
  http,
  ID,
  login,
  net,
  newPhone,
  rename,
  withServer,
} from '@/testing/phones';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
// Messages on the screen are not part of this.
jest.mock('@/components/Toast', () => ({ showToast: () => {} }));
jest.setTimeout(60_000);
withServer();

it('shares a farm: both see and add, and nothing stays waiting', async () => {
  const { owner, member } = await family('Gauri', 'Radha');
  expect(await member.names()).toEqual(['Gauri', 'Radha']);
  expect(member.store.getState()).toMatchObject({
    onboarded: true,
    profile: { name: 'Savita', village: 'Rampur' },
  });

  await member.save(cow('Moti'));
  expect(await member.waiting()).toBe(1);
  await member.sync();
  await owner.sync();
  expect(await owner.names()).toEqual(['Gauri', 'Moti', 'Radha']);
  // What came from the other phone is not ours to send again.
  expect([await owner.waiting(), await member.waiting()]).toEqual([0, 0]);
  expect(await owner.sync()).toMatchObject({ pushed: 0, pulled: 0 });
});

it('delivers what was written offline, even when others were busy in the meantime', async () => {
  const { owner, member } = await family('Gauri');
  net.offline = true;
  await member.save(cow('Written offline'));
  await expect(member.sync()).rejects.toThrow();
  expect(await member.waiting()).toBe(1);
  net.offline = false;

  await owner.save(cow('Later'));
  await owner.sync(); // the owner is already past the time of the offline entry
  await member.sync();
  await owner.sync();
  expect(await owner.names()).toEqual(['Gauri', 'Later', 'Written offline']);
});

it('ends the same on both phones when both changed the same animal: the newest wins', async () => {
  const { owner, member } = await family('Gauri');
  const id = (await owner.animals())[0]!.id;
  await member.save(rename(id, 'older'));
  await new Promise(r => setTimeout(r, 15));
  await owner.save(rename(id, 'newest'));
  await owner.sync();
  await member.sync();
  await owner.sync();
  expect([await owner.names(), await member.names()]).toEqual([['newest'], ['newest']]);
  expect(await member.waiting()).toBe(0);
});

it('takes a change from a phone whose clock is a day behind', async () => {
  const { owner, member } = await family('Gauri');
  const id = (await member.animals())[0]!.id;
  at(new Date(Date.now() - 86_400_000).toISOString());
  await member.save(rename(id, 'fixed'));
  await member.sync();
  jest.useRealTimers();
  await owner.sync();
  expect(await owner.names()).toEqual(['fixed']);
});

it('recovers from a phone whose clock is years ahead', async () => {
  const { owner, member } = await family('Gauri');
  const id = (await member.animals())[0]!.id;
  at('2031-01-01T00:00:00.000Z');
  await member.save(rename(id, 'from 2031'));
  await member.sync();
  jest.useRealTimers();
  await owner.sync();
  await owner.save(rename(id, 'today'));
  await owner.sync();
  await member.sync();
  expect(await member.names()).toEqual(['today']);
});

it('deletes on both phones, and undo brings it back on both', async () => {
  const { owner, member } = await family('Gauri', 'Radha');
  const [gauri] = await owner.animals();
  const undo = await owner.save({
    kind: 'update',
    table: 'animals',
    id: gauri!.id,
    patch: { deleted_at: new Date().toISOString() },
  });
  await owner.sync();
  await member.sync();
  expect(await member.names()).toEqual(['Radha']);
  await undo();
  await owner.sync();
  await member.sync();
  expect(await member.names()).toEqual(['Gauri', 'Radha']);
});

it('ends the same when one deletes an animal while the other edits it offline', async () => {
  const { owner, member } = await family('Gauri', 'Radha');
  const [gauri, radha] = await owner.animals();
  const gone = (id: string) => ({
    kind: 'update' as const,
    table: 'animals' as const,
    id,
    patch: { deleted_at: new Date().toISOString() },
  });
  // Gauri: deleted first, edited later. Radha: edited first, deleted later.
  await owner.save(gone(gauri!.id));
  await member.save(rename(radha!.id, 'edited'));
  await new Promise(r => setTimeout(r, 15));
  await member.save(rename(gauri!.id, 'edited too'));
  await owner.save(gone(radha!.id));
  for (const phone of [owner, member, owner]) await phone.sync();
  // The newest wins as a whole: the later edit keeps Gauri, the later delete removes Radha.
  expect([await owner.names(), await member.names()]).toEqual([['edited too'], ['edited too']]);
  expect([await owner.waiting(), await member.waiting()]).toEqual([0, 0]);
});

it('tells the screens only about tables that another phone changed', async () => {
  const { owner, member } = await family('Gauri');
  owner.takeTouched();
  member.takeTouched();
  await member.save(cow('Moti'));
  await member.sync();
  expect(member.takeTouched()).toEqual([]); // our own save, already on the screen
  await owner.sync();
  expect(owner.takeTouched()).toEqual(['animals']);
  await owner.sync();
  expect(owner.takeTouched()).toEqual([]);
});

it('does not lose an edit made while the same row is being sent', async () => {
  const { owner, member } = await family('Gauri');
  const id = (await owner.animals())[0]!.id;
  await owner.save(rename(id, 'first'));
  net.meanwhile = () => owner.save(rename(id, 'second'));
  await owner.sync();
  expect(await owner.names()).toEqual(['second']);
  expect(await owner.waiting()).toBe(1);
  await owner.sync();
  await member.sync();
  expect(await member.names()).toEqual(['second']);
});

it('keeps a refused row and still sends the others', async () => {
  const { owner } = await family();
  await owner.save(cow('good'), cow('bad', { species: 'dragon' }));
  expect(await owner.sync()).toMatchObject({ pushed: 1, rejected: 1 });
  expect(await owner.waiting()).toBe(1);
  const bad = (await owner.animals())[0]!;
  await owner.save({ kind: 'update', table: 'animals', id: bad.id, patch: { species: 'cow' } });
  expect(await owner.sync()).toMatchObject({ pushed: 1, rejected: 0 });
  expect(await owner.waiting()).toBe(0);
});

it('sends a calf and its mother in any order, over several requests', async () => {
  const { owner, member } = await family();
  const mother = cow('Mother');
  const calves = Array.from({ length: 450 }, (_, i) =>
    cow(`calf ${i}`, { mother_id: mother.row.id }),
  );
  await owner.save(...calves, mother);
  expect(await owner.sync()).toMatchObject({ pushed: 451, rejected: 0 });
  await member.sync();
  expect(await member.names()).toHaveLength(451);
});

it('shows a photo on the other phone, and copes with a file Android removed', async () => {
  const { owner, member } = await family();
  const file = join(files, 'gauri.jpg');
  writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(999)]));
  await owner.save(
    cow('A with photo', { photo_url: `file://${file}` }),
    cow('B gone', { photo_url: 'file:///nowhere/x.jpg' }),
  );
  await owner.sync();
  await member.sync();
  const [a, b] = await member.animals();
  expect(a!.photo_url).toMatch(/^media:[0-9a-f-]+\/[0-9a-f-]+\.jpg$/);
  expect(b!.photo_url).toBeNull();
  expect(owner.photos.localFile(a!.photo_url!)).toBe(`file://${file}`); // still shows offline
  const { uri, headers } = member.photos.remoteSource(a!.photo_url!);
  const got = await http('GET', uri.replace(/^http:\/\/[^/]+/, ''), headers);
  expect(got.body.equals(readFileSync(file))).toBe(true);
  expect(await owner.waiting()).toBe(0);
});

it('sends the animal even when its photo cannot be uploaded yet', async () => {
  const { owner, member } = await family();
  const file = join(files, 'text.jpg');
  writeFileSync(file, 'this is not a photo at all');
  await owner.save(cow('Gauri', { photo_url: `file://${file}` }));
  expect(await owner.sync()).toMatchObject({ pushed: 1, rejected: 1 });
  await member.sync();
  expect(await member.animals()).toMatchObject([{ name: 'Gauri', photo_url: null }]);
  expect(await owner.animals()).toMatchObject([{ photo_url: `file://${file}` }]); // not lost here
});

it('gives a removed member their own farm back and takes the other one off the phone', async () => {
  const { owner, member } = await family('Gauri');
  const people = await owner.farm.fetchPeople();
  await owner.farm.removePerson(people.members.find(p => !p.you)!.user_id);
  await member.save(cow('too late'));
  const result = await member.sync();
  expect(result.movedTo).toMatchObject({ role: 'owner' });
  expect(await member.names()).toEqual([]);
  expect(member.sqlite.testDb.prepare('SELECT count(*) n FROM animals').get()).toEqual({ n: 0 });
  expect(member.store.getState()).toMatchObject({ onboarded: false, profile: { name: 'Savita' } });
  await owner.sync();
  expect(await owner.names()).toEqual(['Gauri']);
});

it('keeps the own farm safe while working on another one', async () => {
  const { owner } = await family('Theirs');
  const me = await newPhone(await account('Mahesh'), 'Sitapur');
  await me.save(cow('Mine'));
  await me.sync();
  await me.join((await owner.farm.invitePerson({ name: 'M', phone: '9876500000' })).code);
  await me.sync();
  expect(await me.names()).toEqual(['Theirs']);
  await me.farm.removePerson(me.store.getState().user!.id);
  await me.sync();
  expect(await me.names()).toEqual(['Mine']);
  expect(me.store.getState()).toMatchObject({ onboarded: true, profile: { village: 'Sitapur' } });
});

it('brings everything back on a new phone', async () => {
  const old = await newPhone(await account('Asha'), 'Devgarh');
  old.store.getState().setProfile({ farmName: 'Asha Dairy', upiId: 'asha@upi' });
  await old.save(cow('Gauri'), {
    kind: 'insert',
    table: 'milk_entries',
    row: {
      id: ID(900),
      animal_id: null,
      date: '2026-12-24',
      session: 'morning',
      litres: 6.5,
      destination: 'dairy',
      rate: 38,
    },
  });
  await old.sync();
  const fresh = await newPhone(await login());
  expect(fresh.store.getState()).toMatchObject({
    onboarded: true, // no first-run questions again
    profile: { farmName: 'Asha Dairy', village: 'Devgarh', upiId: 'asha@upi' },
  });
  await fresh.sync();
  expect(await fresh.names()).toEqual(['Gauri']);
  expect(await fresh.repo.list('milk_entries')).toMatchObject([
    { litres: 6.5, session: 'morning' },
  ]);
  // A change of the farm details on one phone reaches the other.
  fresh.store.getState().setProfile({ upiId: 'new@upi' });
  await fresh.sync();
  await old.sync();
  expect(old.store.getState().profile.upiId).toBe('new@upi');
});

it('never mixes two accounts on one phone', async () => {
  const phone = await newPhone(await account('First'), 'A');
  await phone.save(cow('of First')); // not synced
  phone.store.getState().logout();
  phone.store.getState().setSession(await account('Second'));
  expect(await phone.waiting()).toBe(0);
  expect(await phone.sync()).toMatchObject({ pushed: 0, rejected: 0 });
  expect(phone.sqlite.testDb.prepare('SELECT count(*) n FROM outbox').get()).toEqual({ n: 1 });
});

it('keeps name and language right on two phones with the same login', async () => {
  const session = await account('Asha');
  const first = await newPhone(session, 'Devgarh');
  await first.sync();
  const second = await newPhone(await login(), 'Devgarh');
  await second.sync();
  const me = async () =>
    JSON.parse(
      (
        await http('GET', '/auth/me', {
          Authorization: `Bearer ${first.store.getState().token}`,
        })
      ).body.toString(),
    ).user;
  const name = (p: typeof first) => p.store.getState().profile.name;

  first.store.getState().setProfile({ name: 'Asha Devi' });
  await first.sync();
  await second.sync(); // must take the new name, not send the old one back
  await first.sync();
  expect([name(first), name(second), (await me()).name]).toEqual(Array(3).fill('Asha Devi'));

  // Changed without internet on one phone, and earlier on the other: the last one to sync wins.
  net.offline = true;
  second.store.getState().setProfile({ name: 'A. Devi' });
  await expect(second.sync()).rejects.toThrow();
  net.offline = false;
  await second.sync();
  await first.sync();
  expect([name(first), name(second)]).toEqual(['A. Devi', 'A. Devi']);

  // The language belongs to the phone. The server knows the one that was chosen last.
  second.store.getState().setLanguage('te');
  await second.sync();
  await first.sync();
  expect((await me()).language).toBe('te');
  expect(first.store.getState().language).not.toBe('te');
});

describe('deleting the account', () => {
  it('needs the right password, then nothing is left on the server', async () => {
    const session = await account('Leaving');
    const phone = await newPhone(session, 'Rampur');
    await phone.save(cow('Gauri'));
    await phone.sync();
    await expect(phone.account.deleteAccount('wrong-password')).rejects.toMatchObject({
      response: { status: 403 },
    });
    await phone.account.deleteAccount('gaushala-2026');
    await phone.sync().catch(() => {});
    expect(await login()).toEqual({ error: 'invalid_credentials' });

    await phone.forgetFarm(session.farm!.id);
    phone.store.getState().forgetAccount();
    expect(await phone.names()).toEqual([]);
    expect(phone.store.getState()).toMatchObject({ token: null, farm: null, onboarded: false });
    expect(phone.store.getState().profile.village).toBe('');
  });
});
