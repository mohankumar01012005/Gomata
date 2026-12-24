/** The real Mandi screens on a real SQLite database; only the server's answers are made up. */
import { QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import * as server from '@/api/mandi';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { sqliteRepository as repo } from '@/repositories/sqliteRepository';
import { insert } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { migrations, testDb } from '@/testing/nodeSqlite';
import { ChatScreen } from '../ChatScreen';
import { ChatsScreen } from '../ChatsScreen';
import { ListingDetailScreen } from '../ListingDetailScreen';
import { MandiScreen } from '../MandiScreen';
import { MyListingsScreen } from '../MyListingsScreen';

const mockNavigate = jest.fn();
const mockToast = jest.fn();
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/navigation/useNav', () => ({ useNav: () => ({ navigate: mockNavigate }) }));
let mockFocus = () => {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: () => {} }),
  useFocusEffect: (run: () => void) => {
    mockFocus = run;
    require('react').useEffect(run, [run]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-vector-icons/material-design-icons/static', () => ({
  MaterialDesignIcons: () => null,
}));
jest.mock('@/components/Toast', () => ({ showToast: (m: object) => mockToast(m) }));
jest.mock('react-native-share', () => ({}));
jest.mock('react-native-image-picker', () => ({}));
jest.mock('react-native-video', () => 'Video');
jest.mock('@/api/mandi', () => ({
  ...jest.requireActual('@/api/mandi'),
  fetchListings: jest.fn(),
  fetchListing: jest.fn(),
  fetchMine: jest.fn(),
  fetchChats: jest.fn(),
  fetchMessages: jest.fn(),
  sendMessage: jest.fn(),
  sellListing: jest.fn(),
  acceptRecord: jest.fn(),
}));
const api = server as jest.Mocked<typeof server>;
jest.setTimeout(60_000);

let screen: ReactTestRenderer;
const textOf = (n: ReactTestInstance | string): string =>
  typeof n === 'string' ? n : n.children.map(textOf).join(typeof n.type === 'string' ? '' : ' ');
const page = () => textOf(screen.root).replace(/\s+/g, ' ');
const settle = async () => {
  for (let quiet = 0; quiet < 3; ) {
    await act(async () => {
      await new Promise(r => setTimeout(r, 5));
    });
    quiet = queryClient.isFetching() ? 0 : quiet + 1;
  }
};
const press = async (match: (n: ReactTestInstance) => boolean) => {
  const button = screen.root.findAll(n => typeof n.props.onPress === 'function' && match(n))[0];
  if (!button) throw new Error(`Nothing to press on: ${page()}`);
  await act(async () => button.props.onPress());
  await settle();
};
const tap = (id: string) => press(n => n.props.testID === id);
const show = async (Screen: unknown, params?: object) => {
  const Any = Screen as ComponentType<any>;
  await act(async () => {
    screen = create(
      <QueryClientProvider client={queryClient}>
        <Any navigation={{ navigate: mockNavigate, goBack: () => {} }} route={{ params }} />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const offline = Object.assign(new Error('Network Error'), { isAxiosError: true });

const card = (id: string, more: Partial<server.ListingCardData> = {}): server.ListingCardData => ({
  id,
  species: 'cow',
  breed: 'Gir',
  price: 60000,
  location: 'Taraori',
  district: 'Karnal',
  listing_type: 'general',
  status: 'active',
  pregnant: false,
  milk_per_day: 9,
  photo: null,
  near: 'district',
  mine: false,
  created_at: '2026-12-24T00:00:00Z',
  ...more,
});
const full = (id: string, more: Partial<server.MyListing & server.ListingDetail> = {}) => ({
  ...card(id),
  photos: [],
  video: null,
  description: null,
  age_months: 40,
  calvings: null,
  last_calving: null,
  seller_name: 'Harpal',
  seller_phone: null,
  proof: null,
  chat_id: null,
  reported: false,
  animal_id: 'gauri',
  asked_type: 'general' as const,
  tick_lost: null,
  hidden: false,
  transfer: null,
  ...more,
});
const chat = (id: string, listing: server.ListingCardData, unread = 0): server.Chat => ({
  id,
  as: 'seller',
  person_name: 'Naresh',
  listing,
  last: 'Final price?',
  unread,
});

beforeAll(async () => {
  await i18n.changeLanguage('en');
  migrations().forEach(sql => testDb.exec(sql));
});
beforeEach(() => {
  for (const t of ['animals', 'transactions', 'health_events', 'reminders', 'kv', 'outbox'])
    testDb.exec(`DELETE FROM ${t}`);
  jest.clearAllMocks();
  queryClient.clear();
  api.fetchChats.mockResolvedValue({ chats: [], offers: [] });
  api.fetchMine.mockResolvedValue({ listings: [] });
  useAppStore.setState({
    token: 'x',
    user: { id: 'u1' } as never,
    farm: { id: 'farm-1', name: 'Farm' },
    profile: { ...useAppStore.getState().profile, district: 'Karnal' },
  });
});
afterEach(async () => {
  await act(async () => screen.unmount());
});
afterAll(() => queryClient.clear());

it('shows what is for sale, filters on the server, and keeps the last list without internet', async () => {
  api.fetchListings.mockResolvedValue({
    listings: [card('l1', { listing_type: 'verified' })],
    total: 1,
    next: null,
  });
  api.fetchChats.mockResolvedValue({ chats: [chat('c1', card('l9'), 2)], offers: [] });
  await show(MandiScreen);
  expect(page()).toContain('₹60,000');
  expect(page()).toContain('Average 9 L/day over 30 days');
  expect(page()).toContain('Taraori, Karnal · In your district');
  expect(page()).toContain('Chats (2)');
  await tap('listing-l1');
  expect(mockNavigate).toHaveBeenLastCalledWith('ListingDetail', { id: 'l1' });

  await tap('toggle-check-decagram');
  expect(api.fetchListings).toHaveBeenLastCalledWith(
    expect.objectContaining({ verified: true }),
    0,
  );
  await tap('toggle-check-decagram');

  // Another day, no internet, the app starts again.
  await act(async () => screen.unmount());
  queryClient.clear();
  api.fetchListings.mockRejectedValue(offline);
  await show(MandiScreen);
  expect(page()).toContain('No internet. This is the last list we got.');
  expect(page()).toContain('₹60,000');
});

it('says when the market is empty, and when only the filters are too strict', async () => {
  api.fetchListings.mockResolvedValue({ listings: [], total: 0, next: null });
  await show(MandiScreen);
  expect(page()).toContain('No animals for sale yet');
  // Somebody posts while the farmer is on another tab.
  api.fetchListings.mockResolvedValue({ listings: [card('l1')], total: 1, next: null });
  await act(async () => mockFocus());
  await settle();
  expect(page()).toContain('₹60,000');

  api.fetchListings.mockResolvedValue({ listings: [], total: 0, next: null });
  await tap('chip-goat');
  expect(page()).toContain('No animals found. Try fewer filters.');
});

it('warns about unchecked details, and shows the proof of a verified animal', async () => {
  api.fetchListing.mockResolvedValue(full('l1'));
  await show(ListingDetailScreen, { id: 'l1' });
  expect(page()).toContain('Details not verified');
  expect(page()).toContain('This seller has not given a phone number');
  await tap('chat-seller');
  expect(mockNavigate).toHaveBeenLastCalledWith('Chat', { listingId: 'l1' });
  await act(async () => screen.unmount());

  api.fetchListing.mockResolvedValue(
    full('l2', {
      listing_type: 'verified',
      seller_phone: '+919876543210',
      video: 'media:f/v.mp4',
      proof: {
        average: 9.4,
        daily: Array(30).fill(9.4),
        tracked_since: '2026-10-01',
        vaccinations: ['FMD', 'HS'],
      },
    }),
  );
  await show(ListingDetailScreen, { id: 'l2' });
  expect(page()).toContain('9.4 Laverage per day over 30 days');
  expect(page()).toContain('Vaccinated: Foot and mouth (FMD), Galghotu (HS)');
  expect(page()).toContain('Cows are for dairy and breeding only');
  // The video costs data, so it loads only after a tap.
  const videos = () => screen.root.findAll(n => (n.type as string) === 'Video').length;
  expect(videos()).toBe(0);
  await tap('play-video');
  expect(videos()).toBe(1);
});

it('says when a listing is gone', async () => {
  api.fetchListing.mockRejectedValue(
    Object.assign(new Error(), {
      isAxiosError: true,
      response: { status: 404, data: { error: 'not_found' } },
    }),
  );
  await show(ListingDetailScreen, { id: 'x' });
  expect(page()).toContain('This listing is no longer here');
});

it('keeps a message that could not be sent and sends the same one again', async () => {
  api.fetchListing.mockResolvedValue(full('l1'));
  api.sendMessage.mockRejectedValueOnce(offline);
  await show(ChatScreen, { listingId: 'l1' });
  await tap('chip-available');
  expect(page()).toContain('Not sent. Tap to try again.');
  const first = api.sendMessage.mock.calls[0]!;

  api.sendMessage.mockResolvedValueOnce('c1');
  api.fetchMessages.mockResolvedValue({
    messages: [
      { id: first[1].id, mine: true, text: 'Is it available?', created_at: '2026-12-24T00:00:00Z' },
    ],
  });
  await press(
    n =>
      n.props.accessibilityRole === 'button' && !n.props.disabled && textOf(n).includes('Not sent'),
  );
  expect(api.sendMessage.mock.calls[1]).toEqual(first); // same id: never two messages
  expect(page()).not.toContain('Not sent');
  expect(page().split('Is it available?')).toHaveLength(3); // the message and the quick question
});

const gauri = insert('animals', {
  id: 'gauri',
  name: 'Gauri',
  species: 'cow',
  breed: 'Gir',
  tag_no: null,
  birth_date: null,
  photo_url: null,
  status: 'milking',
  mother_id: null,
  purchase_price: null,
  purchase_date: null,
});

it('marks sold to a buyer from the chats, on the farm and in the money too', async () => {
  await repo.commit([gauri]);
  api.fetchMine.mockResolvedValue({
    listings: [full('l1', { mine: true, asked_type: 'verified', tick_lost: 'tracking' })],
  });
  api.fetchChats.mockResolvedValue({
    chats: [chat('c1', card('l1')), chat('c2', card('other'))],
    offers: [],
  });
  await show(MyListingsScreen);
  expect(page()).toContain('Blue tick paused: more than 2 days without milk entries');
  await tap('sold-l1');
  expect(page()).toContain('Who bought it?');
  await tap('chip-c1');
  expect(page()).toContain('Naresh can then add the health and breeding record');
  await tap('confirm-button');
  expect(api.sellListing).toHaveBeenCalledWith('l1', { price: 60000, chat_id: 'c1' });
  expect(await repo.list('animals')).toMatchObject([{ status: 'sold' }]);
  expect(await repo.list('transactions')).toMatchObject([
    { category: 'animal_sale', amount: 60000 },
  ]);
});

it('changes nothing on the farm when the server could not be reached', async () => {
  await repo.commit([gauri]);
  api.fetchMine.mockResolvedValue({ listings: [full('l1', { mine: true })] });
  api.sellListing.mockRejectedValue(offline);
  await show(MyListingsScreen);
  await tap('sold-l1');
  await tap('confirm-button');
  expect(mockToast).toHaveBeenLastCalledWith(expect.objectContaining({ tone: 'danger' }));
  expect(await repo.list('animals')).toMatchObject([{ status: 'milking' }]);
  expect(await repo.list('transactions')).toEqual([]);
});

it('adds a bought animal to the farm', async () => {
  api.fetchChats.mockResolvedValue({
    chats: [],
    offers: [
      { id: 't1', price: 55000, seller_name: 'Harpal', listing: card('l1', { status: 'sold' }) },
    ],
  });
  api.acceptRecord.mockResolvedValue({
    transfer_id: 't1',
    price: 55000,
    sold_on: '2026-12-20',
    breeding: [],
    animal: {
      species: 'cow',
      name: 'Gauri',
      breed: 'Gir',
      tag_no: null,
      birth_date: null,
      photo_url: null,
      status: 'milking',
    },
    health: [
      {
        id: 'h',
        type: 'vaccination',
        name: 'FMD',
        date: '2026-10-01',
        next_due_date: '2027-04-01',
        withdrawal_until: null,
      },
    ],
  });
  await show(ChatsScreen);
  expect(page()).toContain('Harpal sold you this animal');
  await tap('take-record');
  const [animal] = await repo.list('animals');
  expect(animal).toMatchObject({ name: 'Gauri', purchase_price: 55000 });
  expect(await repo.list('health_events')).toMatchObject([{ name: 'FMD' }]);
  expect(await repo.list('reminders')).toMatchObject([{ due_date: '2027-04-01' }]);
  expect(mockNavigate).toHaveBeenLastCalledWith('AnimalDetail', { id: animal!.id });
});
