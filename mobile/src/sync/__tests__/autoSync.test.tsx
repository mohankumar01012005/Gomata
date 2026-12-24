import { AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useConnection } from '@/store/connection';
import { AFTER_SAVE_MS, EVERY_MS, useAutoSync } from '../autoSync';
import { syncSoon } from '../soon';

const mockRun = jest.fn(async () => true);
jest.mock('../run', () => ({ runSync: () => mockRun() }));
jest.mock('@/store/appStore', () => ({
  useAppStore: (pick: (s: object) => unknown) => pick({ farm: { id: 'f1' } }),
}));

let onState: (s: string) => void = () => {};
let screen: ReactTestRenderer;
const Probe = () => {
  useAutoSync();
  return null;
};
beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: typeof onState) => {
    onState = fn;
    return { remove: () => {} };
  }) as never);
  AppState.currentState = 'active';
  useConnection.setState({ online: true, syncing: false });
  await act(async () => {
    screen = create(<Probe />);
  });
  expect(mockRun).toHaveBeenCalledTimes(1); // when the app opens
  mockRun.mockClear();
});
afterEach(async () => {
  await act(async () => screen.unmount());
  mockRun.mockClear();
  jest.useRealTimers();
});

it('sends several saves together, shortly after the last one', () => {
  syncSoon();
  jest.advanceTimersByTime(AFTER_SAVE_MS - 1);
  syncSoon();
  jest.advanceTimersByTime(AFTER_SAVE_MS - 1);
  expect(mockRun).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(mockRun).toHaveBeenCalledTimes(1);
});
it('does not wait when the farmer leaves the app', () => {
  onState('background');
  expect(mockRun).not.toHaveBeenCalled(); // nothing was saved
  syncSoon();
  onState('background');
  expect(mockRun).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(AFTER_SAVE_MS);
  expect(mockRun).toHaveBeenCalledTimes(1);
});
it('syncs when the internet returns, but not because of its own run', () => {
  useConnection.setState({ online: false });
  useConnection.setState({ online: true, syncing: true });
  expect(mockRun).not.toHaveBeenCalled();
  useConnection.setState({ online: false, syncing: false });
  useConnection.setState({ online: true });
  expect(mockRun).toHaveBeenCalledTimes(1);
});
it('looks for news every few minutes, and stops after logging out', async () => {
  jest.advanceTimersByTime(EVERY_MS);
  expect(mockRun).toHaveBeenCalledTimes(1);
  await act(async () => screen.unmount());
  syncSoon();
  jest.advanceTimersByTime(EVERY_MS * 3);
  expect(mockRun).toHaveBeenCalledTimes(1);
});
