/**
 * Crashes and simple counts, sent to our own server: which pages are opened and what went wrong.
 * Never who, never what the farmer wrote. Can be turned off under Help. Kept on the phone until
 * there is internet.
 */
import { api } from '@/api/client';
import { getRawDb } from '@/db/client';
import { kvGet, kvSet } from '@/db/kv';
import { getAppState } from '@/store/appStore';
import { todayLocal } from '@/utils/id';
import appInfo from '../../package.json';

const USAGE = 'reports.usage';
const ERRORS = 'reports.errors';
const MAX_ERRORS = 10;
const MAX_DAYS = 14;

type Usage = Record<string, Record<string, number>>; // day -> page -> count
export interface ErrorReport {
  message: string;
  stack: string;
  page: string;
  fatal: boolean;
}

let page = 'start';
let usage: Usage | null = null;
let queue: Promise<unknown> = Promise.resolve();
/** One after the other, so two pages opened quickly are both counted. */
const inTurn = <T>(job: () => Promise<T>): Promise<T | void> => {
  const run = queue.then(job).catch(() => undefined); // counting must never disturb the farmer
  queue = run;
  return run;
};
const parse = <T>(text: string | null, empty: T): T => {
  try {
    return text ? (JSON.parse(text) as T) : empty;
  } catch {
    return empty;
  }
};

/** A page was opened. The first one of the day also counts the phone itself ("open"). */
export const pageOpened = (name: string) => {
  page = name;
  if (!getAppState().shareUsage) return Promise.resolve();
  return inTurn(async () => {
    usage ??= parse<Usage>(await kvGet(USAGE), {});
    const day = todayLocal();
    const opened = `opened.${day}`;
    const today = (usage[day] ??= {});
    if ((await kvGet('reports.opened')) !== opened) {
      today.open = 1;
      await kvSet('reports.opened', opened);
    }
    today[name] = (today[name] ?? 0) + 1;
    for (const old of Object.keys(usage).sort().slice(0, -MAX_DAYS)) delete usage[old];
    await kvSet(USAGE, JSON.stringify(usage));
  });
};

/**
 * Takes out what could say something about a person. The server does it once more.
 * Only the first line counts: after it, database errors list the values that were written,
 * even the login of the farmer.
 */
export const withoutPersonal = (text: string) =>
  text
    .split(/\n|params:/)[0]!
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+/g, '<email>')
    .replace(/\d(?:[ -]?\d){5,}/g, '<number>');

/** Only the places in the code. The text of the error is repeated in the stack: left out. */
const places = (stack: string) =>
  stack
    .split('\n')
    .filter(line => /^\s+at /.test(line))
    .join('\n');

/** Written at once: after a crash there is no "later" in this run of the app. */
export function saveError(err: unknown, fatal: boolean): void {
  try {
    if (!getAppState().shareUsage) return;
    const e = err instanceof Error ? err : new Error(String(err));
    const report: ErrorReport = {
      message: [e, e.cause]
        .filter(x => x instanceof Error)
        .map(x => withoutPersonal(`${x.name}: ${x.message}`))
        .join(' | ')
        .slice(0, 500),
      stack: places(e.stack ?? '').slice(0, 4000),
      page,
      fatal,
    };
    const db = getRawDb();
    const row = db.executeSync('SELECT value FROM kv WHERE key = ?', [ERRORS]).rows[0];
    const all = parse<ErrorReport[]>((row?.value as string) ?? null, []);
    const value = JSON.stringify([...all, report].slice(-MAX_ERRORS));
    db.executeSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', [ERRORS, value]);
  } catch {
    // The database itself may be what broke.
  }
}

/** Keeps what the app does after a crash, and writes it down first. */
export function watchCrashes(): void {
  const before = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((err, fatal) => {
    saveError(err, !!fatal);
    before(err, fatal);
  });
}

/** After a sync: we know that there is internet. */
export const sendReports = () =>
  inTurn(async () => {
    const counts = parse<Usage>(await kvGet(USAGE), {});
    const errors = parse<ErrorReport[]>(await kvGet(ERRORS), []);
    const list = Object.entries(counts).flatMap(([day, names]) =>
      Object.entries(names).map(([name, count]) => ({ day, name, count })),
    );
    if ((!list.length && !errors.length) || !getAppState().shareUsage) return;
    await api.post('/reports', { version: appInfo.version, usage: list, errors });
    usage = {};
    await kvSet(USAGE, '{}');
    await kvSet(ERRORS, '[]');
  });

export async function setShareUsage(on: boolean): Promise<void> {
  getAppState().setShareUsage(on);
  if (on) return;
  await inTurn(async () => {
    usage = {};
    await kvSet(USAGE, '{}');
    await kvSet(ERRORS, '[]');
  });
}
