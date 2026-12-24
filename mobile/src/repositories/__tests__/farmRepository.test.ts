import { insert, update } from '../types';

const mockSqliteCommit = jest.fn();
const mockSqliteUndo = jest.fn();
const mockSampleCommit = jest.fn();
const mockSampleUndo = jest.fn();
const mockSyncNow = jest.fn();
let mockToken: string | null = 'jwt';

jest.mock('../sqliteRepository', () => ({
  isSqliteTable: (t: string) => ['animals', 'milk_entries'].includes(t),
  sqliteRepository: {
    list: jest.fn(async () => [{ id: 'real-cow' }]),
    commit: (...args: unknown[]) => mockSqliteCommit(...args),
    pendingCount: jest.fn(async () => 2),
    resetFeedCatchUp: jest.fn(),
  },
}));
jest.mock('@/mocks/mockRepository', () => ({
  mockRepository: {
    list: jest.fn(async () => [{ id: 'sample' }]),
    commit: (...args: unknown[]) => mockSampleCommit(...args),
    pendingCount: jest.fn(async () => 3),
    sync: jest.fn(async () => {}),
  },
}));
jest.mock('@/sync/syncService', () => ({ syncNow: () => mockSyncNow() }));
jest.mock('@/store/appStore', () => ({ getAppState: () => ({ token: mockToken }) }));

// Imported after the mocks above.
const { repository } = require('../index') as typeof import('../index');

const cow = insert('animals', {
  species: 'cow',
  name: 'Gauri',
  breed: null,
  tag_no: null,
  birth_date: null,
  photo_url: null,
  status: 'milking',
  mother_id: null,
  purchase_price: null,
  purchase_date: null,
});
const listing = update('listings', 'l1', { status: 'sold' });

beforeEach(() => {
  jest.clearAllMocks();
  mockToken = 'jwt';
  mockSqliteCommit.mockResolvedValue(mockSqliteUndo);
  mockSampleCommit.mockResolvedValue(mockSampleUndo);
});

describe('FarmDataRepository', () => {
  it('reads SQLite tables from SQLite and the rest from sample data', async () => {
    expect(await repository.list('animals')).toEqual([{ id: 'real-cow' }]);
    expect(await repository.list('listings')).toEqual([{ id: 'sample' }]);
  });

  it('sends each change to its own store', async () => {
    await repository.commit([cow, listing]);
    expect(mockSqliteCommit).toHaveBeenCalledWith([cow]);
    expect(mockSampleCommit).toHaveBeenCalledWith([listing]);
  });

  it('takes the SQLite part back when the sample part fails', async () => {
    mockSampleCommit.mockRejectedValue(new Error('boom'));
    await expect(repository.commit([cow, listing])).rejects.toThrow('boom');
    expect(mockSqliteUndo).toHaveBeenCalledTimes(1);
  });

  it('undo reverts both stores', async () => {
    const undo = await repository.commit([cow, listing]);
    await undo();
    expect(mockSampleUndo).toHaveBeenCalledTimes(1);
    expect(mockSqliteUndo).toHaveBeenCalledTimes(1);
  });

  it('counts only real rows as waiting, sample data never goes to the server', async () => {
    expect(await repository.pendingCount()).toBe(2);
  });

  it('only syncs with the server when really logged in', async () => {
    await repository.sync();
    expect(mockSyncNow).toHaveBeenCalledTimes(1);
    mockToken = 'dev-offline';
    await repository.sync();
    expect(mockSyncNow).toHaveBeenCalledTimes(1);
  });
});
