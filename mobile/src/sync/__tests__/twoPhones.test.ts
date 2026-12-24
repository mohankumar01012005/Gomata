/// <reference types="node" />
/**
 * Two phones and the real server. Each phone runs the app's own code on its own SQLite; the
 * server runs from ../server on a throwaway Postgres. Nothing in between is made up.
 */
import { spawn, type ChildProcess } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { request } from 'http';
import { tmpdir } from 'os';
import { join } from 'path';
import type { AxiosAdapter } from 'axios';
import type { Change } from '@/repositories/types';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.setTimeout(60_000);
type FakeTimersConfig = Extract<Parameters<typeof jest.useFakeTimers>[0], { doNotFake?: unknown }>;

const SERVER = join(__dirname, '../../../../server');
let server: ChildProcess;
let base = '';
const files = mkdtempSync(join(tmpdir(), 'gomata-photos-'));

type Answer = { status: number; body: Buffer };
let offline = false;
/** Runs after the server got a request but before the phone sees the answer. */
let meanwhile: (() => Promise<unknown>) | null = null;
async function http(method: string, path: string, headers: object, body?: Buffer | string) {
  if (offline) throw Object.assign(new Error('Network Error'), { isAxiosError: true });
  const answer = await new Promise<Answer>((resolve, reject) => {
    const req = request(base + path, { method, headers: { ...headers } }, res => {
      const parts: Buffer[] = [];
      res.on('data', p => parts.push(p));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(parts) }));
    });
    req.on('error', reject);
    req.end(body);
  });
  if (path.startsWith('/sync/push') && meanwhile) {
    const job = meanwhile;
    meanwhile = null;
    await job();
  }
  return answer;
}

const adapter: AxiosAdapter = async config => {
  const query = config.params ? `?${new URLSearchParams(config.params)}` : '';
  // Like axios itself: no content type without content.
  if (config.data === undefined) config.headers.setContentType(null);
  const { status, body } = await http(
    (config.method ?? 'get').toUpperCase(),
    config.url + query,
    config.headers.toJSON(),
    config.data,
  );
  const response = {
    data: JSON.parse(body.toString() || 'null'),
    status,
    statusText: '',
    headers: {},
    config,
  };
  if (status < 300) return response;
  throw Object.assign(new Error(`status ${status}`), { isAxiosError: true, response });
};

/** React Native's file upload: send({ uri }). */
class FakeXhr {
  status = 0;
  responseText = '';
  onload?: () => void;
  onerror?: () => void;
  private path = '';
  private headers: Record<string, string> = {};
  open(_method: string, url: string) {
    this.path = url.replace(/^http:\/\/[^/]+/, '');
  }
  setRequestHeader(k: string, v: string) {
    this.headers[k] = v;
  }
  send({ uri }: { uri: string }) {
    const file = uri.replace('file://', '');
    if (!existsSync(file)) {
      this.responseText = `Could not retrieve file for uri ${uri}`;
      this.onerror?.();
      return;
    }
    http('PUT', this.path, this.headers, readFileSync(file)).then(
      a => {
        this.status = a.status;
        this.onload?.();
      },
      () => this.onerror?.(),
    );
  }
}

type Session = import('@/api/auth').SessionResponse;
const post = async (path: string, body: object, token?: string) => {
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
  };
  return JSON.parse((await http('POST', path, headers, JSON.stringify(body))).body.toString());
};

/** A phone of its own: separate database, separate session. */
async function newPhone(session: Session, village = '') {
  let m!: {
    sync: typeof import('@/sync/syncService');
    repo: typeof import('@/repositories/sqliteRepository').sqliteRepository;
    sqlite: typeof import('@/testing/nodeSqlite');
    store: typeof import('@/store/appStore').useAppStore;
    photos: typeof import('@/media/photos');
    farm: typeof import('@/api/farm');
  };
  jest.isolateModules(() => {
    m = {
      sync: require('@/sync/syncService'),
      repo: require('@/repositories/sqliteRepository').sqliteRepository,
      sqlite: require('@/testing/nodeSqlite'),
      store: require('@/store/appStore').useAppStore,
      photos: require('@/media/photos'),
      farm: require('@/api/farm'),
    };
    require('@/api/client').api.defaults.adapter = adapter;
  });
  m.sqlite.migrations().forEach(sql => m.sqlite.testDb.exec(sql));
  m.store.getState().setSession(session);
  if (village) m.store.getState().setProfile({ village, name: session.user.name ?? '' });
  return {
    ...m,
    sync: () => m.sync.syncNow(),
    save: (...changes: Change[]) => m.repo.commit(changes),
    waiting: () => m.repo.pendingCount(),
    animals: async () =>
      (await m.repo.list('animals')).sort((a, b) => (a.name! < b.name! ? -1 : 1)),
    names: async () => (await m.repo.list('animals')).map(a => a.name).sort(),
    async join(code: string) {
      const farm = await m.farm.joinFarm(code);
      const { token, user, setSession } = m.store.getState();
      setSession({ token: token!, user: user!, farm });
    },
  };
}
type Phone = Awaited<ReturnType<typeof newPhone>>;

let n = 0;
const account = (name: string): Promise<Session> =>
  post('/auth/register', { name, email: `p${++n}@example.com`, password: 'gaushala-2026' });
const login = (): Promise<Session> =>
  post('/auth/login', { email: `p${n}@example.com`, password: 'gaushala-2026' });

const ID = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
let row = 0;
const cow = (name: string, more: object = {}): Change & { kind: 'insert' } => ({
  kind: 'insert',
  table: 'animals',
  row: { id: ID(++row), species: 'cow', name, status: 'milking', photo_url: null, ...more },
});
const rename = (id: string, name: string): Change => ({
  kind: 'update',
  table: 'animals',
  id,
  patch: { name },
});

/** An owner and a family member, both up to date. */
async function family(...cows: string[]): Promise<{ owner: Phone; member: Phone }> {
  const owner = await newPhone(await account('Ramesh'), 'Rampur');
  if (cows.length) await owner.save(...cows.map(c => cow(c)));
  await owner.sync();
  const invite = await owner.farm.invitePerson({ name: 'Savita', phone: '9876543210' });
  const member = await newPhone(await account('Savita'));
  await member.join(invite.code);
  await member.sync();
  return { owner, member };
}
const at = (iso: string) => jest.useFakeTimers({ now: new Date(iso), doNotFake: REAL });
const REAL = [
  'nextTick',
  'setImmediate',
  'clearImmediate',
  'setTimeout',
  'clearTimeout',
  'setInterval',
  'clearInterval',
  'queueMicrotask',
  'performance',
  'hrtime',
] as FakeTimersConfig['doNotFake'];

beforeAll(async () => {
  (globalThis as { XMLHttpRequest: unknown }).XMLHttpRequest = FakeXhr;
  server = spawn(process.execPath, ['--import', 'tsx', 'test/serve.ts'], { cwd: SERVER });
  base = await new Promise((resolve, reject) => {
    let log = '';
    const read = (part: Buffer) => {
      log += part;
      const url = /READY (\S+)/.exec(log)?.[1];
      if (url) resolve(url);
    };
    server.stdout!.on('data', read);
    server.stderr!.on('data', read);
    server.on('exit', () => reject(new Error(`Server did not start: ${log}`)));
  });
});
afterEach(() => {
  jest.useRealTimers();
  offline = false;
  meanwhile = null;
});
afterAll(async () => {
  const gone = new Promise(r => server.once('exit', r));
  server.stdin!.end();
  await gone;
  rmSync(files, { recursive: true, force: true });
});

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
  offline = true;
  await member.save(cow('Written offline'));
  await expect(member.sync()).rejects.toThrow();
  expect(await member.waiting()).toBe(1);
  offline = false;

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

it('does not lose an edit made while the same row is being sent', async () => {
  const { owner, member } = await family('Gauri');
  const id = (await owner.animals())[0]!.id;
  await owner.save(rename(id, 'first'));
  meanwhile = () => owner.save(rename(id, 'second'));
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
      id: ID(++row),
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
