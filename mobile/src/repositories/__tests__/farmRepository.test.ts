import { insert, update } from '../types';

const mockSqliteCommit = jest.fn();
const mockSqliteUndo = jest.fn();
const mockSampleCommit = jest.fn();
const mockSampleUndo = jest.fn();
const mockSyncNow = jest.fn();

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
  },
}));
jest.mock('@/sync/syncService', () => ({ syncNow: () => mockSyncNow() }));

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

  it('looks at the feed again after a sync, also after a failed one', async () => {
    mockSyncNow.mockResolvedValueOnce({ pulled: 1 });
    expect(await repository.sync()).toEqual({ pulled: 1 });
    mockSyncNow.mockRejectedValueOnce(new Error('offline'));
    await expect(repository.sync()).rejects.toThrow('offline');
    const { sqliteRepository } = require('../sqliteRepository');
    expect(sqliteRepository.resetFeedCatchUp).toHaveBeenCalledTimes(2);
  });
});
