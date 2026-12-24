const mockSyncNow = jest.fn();
jest.mock('../sqliteRepository', () => ({ sqliteRepository: { resetFeedCatchUp: jest.fn() } }));
jest.mock('@/sync/syncService', () => ({ syncNow: () => mockSyncNow() }));

// Imported after the mocks above.
const { repository } = require('../index') as typeof import('../index');

it('looks at the feed again after a sync, also after a failed one', async () => {
  mockSyncNow.mockResolvedValueOnce({ pulled: 1 });
  expect(await repository.sync()).toEqual({ pulled: 1 });
  mockSyncNow.mockRejectedValueOnce(new Error('offline'));
  await expect(repository.sync()).rejects.toThrow('offline');
  const { sqliteRepository } = require('../sqliteRepository');
  expect(sqliteRepository.resetFeedCatchUp).toHaveBeenCalledTimes(2);
});
