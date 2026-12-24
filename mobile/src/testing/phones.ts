/// <reference types="node" />
/**
 * Phones and the real server, for tests. Each phone runs the app's own code on its own SQLite;
 * the server runs from ../server on a throwaway Postgres. Nothing in between is made up.
 *
 * The test file itself needs:
 *   jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
 */
import { spawn, type ChildProcess } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { request } from 'http';
import { tmpdir } from 'os';
import { join } from 'path';
import type { AxiosAdapter } from 'axios';
import type { Change } from '@/repositories/types';

type FakeTimersConfig = Extract<Parameters<typeof jest.useFakeTimers>[0], { doNotFake?: unknown }>;

const SERVER = join(__dirname, '../../../server');
let server: ChildProcess;
let base = '';
export const files = mkdtempSync(join(tmpdir(), 'gomata-photos-'));

type Answer = { status: number; body: Buffer };
export const net: { offline: boolean; meanwhile: (() => Promise<unknown>) | null } = {
  offline: false,
  /** Runs after the server got a push but before the phone sees the answer. */
  meanwhile: null,
};
export async function http(method: string, path: string, headers: object, body?: Buffer | string) {
  if (net.offline) throw Object.assign(new Error('Network Error'), { isAxiosError: true });
  const answer = await new Promise<Answer>((resolve, reject) => {
    const req = request(base + path, { method, headers: { ...headers } }, res => {
      const parts: Buffer[] = [];
      res.on('data', p => parts.push(p));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(parts) }));
    });
    req.on('error', reject);
    req.end(body);
  });
  if (path.startsWith('/sync/push') && net.meanwhile) {
    const job = net.meanwhile;
    net.meanwhile = null;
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
export async function newPhone(session: Session, village = '') {
  let m!: {
    sync: typeof import('@/sync/syncService');
    repo: typeof import('@/repositories/sqliteRepository').sqliteRepository;
    sqlite: typeof import('@/testing/nodeSqlite');
    store: typeof import('@/store/appStore').useAppStore;
    photos: typeof import('@/media/photos');
    farm: typeof import('@/api/farm');
    mandi: typeof import('@/api/mandi');
    post: typeof import('@/mandi/post');
    reports: typeof import('@/reports/reports');
    account: typeof import('@/api/auth');
  };
  jest.isolateModules(() => {
    m = {
      sync: require('@/sync/syncService'),
      repo: require('@/repositories/sqliteRepository').sqliteRepository,
      sqlite: require('@/testing/nodeSqlite'),
      store: require('@/store/appStore').useAppStore,
      photos: require('@/media/photos'),
      farm: require('@/api/farm'),
      mandi: require('@/api/mandi'),
      post: require('@/mandi/post'),
      reports: require('@/reports/reports'),
      account: require('@/api/auth'),
    };
    require('@/api/client').api.defaults.adapter = adapter;
  });
  m.sqlite.migrations().forEach(sql => m.sqlite.testDb.exec(sql));
  m.store.getState().setSession(session);
  if (village) {
    m.store.getState().setProfile({ village, name: session.user.name ?? '' });
    m.store.setState({ onboarded: true });
  }
  return {
    ...m,
    sync: () => m.sync.syncNow(),
    forgetFarm: (id: string) => m.sync.forgetFarm(id),
    takeTouched: () => m.sync.takeTouched(),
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
export type Phone = Awaited<ReturnType<typeof newPhone>>;

let n = 0;
export const account = (name: string): Promise<Session> =>
  post('/auth/register', { name, email: `p${++n}@example.com`, password: 'gaushala-2026' });
export const login = (): Promise<Session> =>
  post('/auth/login', { email: `p${n}@example.com`, password: 'gaushala-2026' });

export const ID = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
let row = 0;
export const cow = (name: string, more: object = {}): Change & { kind: 'insert' } => ({
  kind: 'insert',
  table: 'animals',
  row: { id: ID(++row), species: 'cow', name, status: 'milking', photo_url: null, ...more },
});
export const rename = (id: string, name: string): Change => ({
  kind: 'update',
  table: 'animals',
  id,
  patch: { name },
});

/** An owner and a family member, both up to date. */
export async function family(...cows: string[]): Promise<{ owner: Phone; member: Phone }> {
  const owner = await newPhone(await account('Ramesh'), 'Rampur');
  if (cows.length) await owner.save(...cows.map(c => cow(c)));
  await owner.sync();
  const invite = await owner.farm.invitePerson({ name: 'Savita', phone: '9876543210' });
  const member = await newPhone(await account('Savita'));
  await member.join(invite.code);
  await member.sync();
  return { owner, member };
}
export const at = (iso: string) => jest.useFakeTimers({ now: new Date(iso), doNotFake: REAL });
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

/** Starts the server for this test file and stops it afterwards. */
export function withServer() {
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
    net.offline = false;
    net.meanwhile = null;
  });
  afterAll(async () => {
    const gone = new Promise(r => server.once('exit', r));
    server.stdin!.end();
    await gone;
    rmSync(files, { recursive: true, force: true });
  });
}
