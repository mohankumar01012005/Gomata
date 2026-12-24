/** The real More pages on a real SQLite database. Only the phone itself and the network are replaced. */
import { QueryClientProvider } from '@tanstack/react-query';
import type { ComponentType } from 'react';
import { AppState, Linking } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import * as farmApi from '@/api/farm';
import { queryClient } from '@/api/queryClient';
import { config } from '@/config';
import i18n from '@/i18n';
import { sqliteRepository as repo } from '@/repositories/sqliteRepository';
import { insert } from '@/repositories/types';
import { useAppStore } from '@/store/appStore';
import { useConnection } from '@/store/connection';
import { onSyncSoon } from '@/sync/soon';
import { migrations, testDb } from '@/testing/nodeSqlite';
import { FamilyScreen } from '../FamilyScreen';
import { GuideScreen } from '../GuideScreen';
import { GUIDE_NAMES, GUIDES } from '../guides';
import { HelpScreen } from '../HelpScreen';
import { LanguageSettingsScreen } from '../LanguageSettingsScreen';
import { MoreScreen } from '../MoreScreen';
import { ProfileScreen } from '../ProfileScreen';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockToast = jest.fn();
const mockSpeak = jest.fn();
const mockStop = jest.fn();
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/navigation/useNav', () => ({
  useNav: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
}));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: () => {} }) }));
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
jest.mock('@/specs/NativeSpeech', () => ({
  __esModule: true,
  default: {
    speak: (text: string, voice: string) => mockSpeak(text, voice),
    stop: () => mockStop(),
  },
}));
jest.mock('@/api/farm', () => ({ ...jest.requireActual('@/api/farm'), fetchPeople: jest.fn() }));
const api = farmApi as jest.Mocked<typeof farmApi>;
jest.setTimeout(60_000);

let screen: ReactTestRenderer | null;
const textOf = (n: ReactTestInstance | string): string =>
  typeof n === 'string' ? n : n.children.map(textOf).join(typeof n.type === 'string' ? '' : ' ');
const page = () => textOf(screen!.root).replace(/\s+/g, ' ');
const settle = async () => {
  for (let quiet = 0; quiet < 3; ) {
    await act(async () => {
      await new Promise(r => setTimeout(r, 5));
    });
    quiet = queryClient.isFetching() ? 0 : quiet + 1;
  }
};
const button = (id: string) =>
  screen!.root.findAll(n => typeof n.props.onPress === 'function' && n.props.testID === id)[0];
const tap = async (id: string) => {
  const found = button(id);
  if (!found || found.props.disabled) throw new Error(`Cannot press ${id} on: ${page()}`);
  await act(async () => {
    found.props.onPress(); // not awaited: reading aloud takes as long as it takes
  });
  await settle();
};
const type = async (value: string, text: string) => {
  const field = screen!.root.findAll(
    n => n.props.value === value && typeof n.props.onChangeText === 'function',
  )[0];
  await act(async () => field!.props.onChangeText(text));
};
const close = () =>
  act(async () => {
    screen?.unmount();
    screen = null;
  });
const show = async (Screen: unknown, params?: object) => {
  const Any = Screen as ComponentType<any>;
  await act(async () => {
    screen = create(
      <QueryClientProvider client={queryClient}>
        <Any route={{ params }} navigation={{ goBack: () => {} }} />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const asked = jest.fn();
let forget = () => {};

beforeAll(async () => {
  await i18n.changeLanguage('en');
  migrations().forEach(sql => testDb.exec(sql));
  forget = onSyncSoon(asked);
});
beforeEach(() => {
  for (const t of ['animals', 'kv', 'outbox']) testDb.exec(`DELETE FROM ${t}`);
  jest.clearAllMocks();
  mockSpeak.mockResolvedValue(undefined);
  queryClient.clear();
  useConnection.setState({ online: true, syncing: false, rejected: 0 });
  useAppStore.setState({
    token: 'x',
    language: 'en',
    user: { id: 'u1', name: 'Ramesh', email: 'r@example.com' } as never,
    farm: { id: 'farm-1', name: 'Farm', role: 'owner' },
    profile: {
      name: 'Ramesh',
      farmName: 'Ram Dairy',
      village: 'Rampur',
      district: 'Karnal',
      phone: '+919876543210',
      upiId: 'ram@upi',
      userId: 'u1',
      farmId: 'farm-1',
    },
  });
});
afterEach(close);
afterAll(() => {
  forget();
  queryClient.clear();
});

describe('More', () => {
  it('opens every page, and says what the coming ones will do', async () => {
    await show(MoreScreen);
    expect(page()).toContain('Ram Dairy · Rampur · +91 98765 43210');
    for (const to of [
      'Dhaana',
      'Reminders',
      'Profile',
      'Family',
      'LanguageSettings',
      'Backup',
      'Help',
    ]) {
      await tap(`more-${to}`);
      expect(mockNavigate).toHaveBeenLastCalledWith(to);
    }
    expect(page()).toContain('Vet servicesFind and call a vet near you');
    expect(page()).toContain('Market prices');
    const before = mockNavigate.mock.calls.length;
    const vet = screen!.root.findAll(n => n.props.title === 'Vet services')[0];
    expect(vet!.props.disabled).toBe(true);
    expect(mockNavigate).toHaveBeenCalledTimes(before);
  });

  it('warns before logging out when entries are still waiting, and only then logs out', async () => {
    await repo.commit([
      insert('animals', {
        name: 'Gauri',
        species: 'cow',
        breed: null,
        tag_no: null,
        birth_date: null,
        photo_url: null,
        status: 'milking',
        mother_id: null,
        purchase_price: null,
        purchase_date: null,
      }),
    ]);
    await show(MoreScreen);
    expect(page()).toContain('1 waiting to sync');
    await tap('logout');
    expect(page()).toContain('1 entries are not synced yet. They stay on this phone.');
    expect(useAppStore.getState().token).toBe('x');
    await tap('confirm-button');
    expect(useAppStore.getState().token).toBeNull();
    // Nobody is logged in, so the lists are empty, but the entry is still on the phone.
    expect(testDb.prepare('SELECT count(*) AS n FROM animals').get()).toEqual({ n: 1 });
    expect(testDb.prepare('SELECT count(*) AS n FROM outbox').get()).toEqual({ n: 1 });
  });
});

describe('Profile and farm details', () => {
  it('saves, asks for a sync, and Undo brings everything back', async () => {
    const before = useAppStore.getState().profile;
    await show(ProfileScreen);
    await type('Ram Dairy', 'Radha Dairy');
    await type('ram@upi', ' Radha@okaxis ');
    await tap('save-profile');
    expect(useAppStore.getState().profile).toMatchObject({
      farmName: 'Radha Dairy',
      upiId: 'radha@okaxis',
      phone: '+919876543210',
    });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(mockGoBack).toHaveBeenCalled();
    await act(async () => mockToast.mock.calls[0]![0].onUndo());
    expect(useAppStore.getState().profile).toEqual(before);
  });
  it('does not save a wrong UPI ID or an empty name', async () => {
    await show(ProfileScreen);
    await type('ram@upi', 'nonsense');
    expect(page()).toContain('A UPI ID looks like name@bank');
    expect(button('save-profile')!.props.disabled).toBe(true);
    await type('nonsense', '');
    expect(button('save-profile')!.props.disabled).toBe(false);
    await type('Ramesh', ' ');
    expect(button('save-profile')!.props.disabled).toBe(true);
  });
  it('lets a family member change only the own name', async () => {
    useAppStore.setState({ farm: { id: 'farm-1', name: 'Farm', role: 'member' } });
    await show(ProfileScreen);
    expect(page()).toContain('set by the owner of the farm');
    expect(screen!.root.findAll(n => n.props.value === 'ram@upi')).toHaveLength(0);
  });
});

it('changes the language at once and remembers it for the next sync', async () => {
  await show(LanguageSettingsScreen);
  await tap('language-te');
  expect(useAppStore.getState().language).toBe('te');
  expect(i18n.language).toBe('te');
  expect(asked).toHaveBeenCalledTimes(1);
  await act(async () => useAppStore.getState().setLanguage('en'));
});

describe('Family', () => {
  it('shows who is on the farm and who is invited', async () => {
    api.fetchPeople.mockResolvedValue({
      farm: { id: 'farm-1', name: 'Farm' },
      members: [
        { user_id: 'u1', name: 'Ramesh', role: 'owner', you: true },
        { user_id: 'u2', name: 'Sita', role: 'member', you: false },
      ],
      invites: [
        {
          id: 'i',
          name: 'Mohit',
          phone: '+919812345678',
          code: 'ABCDEFGH',
          expires_at: '2026-12-31T00:00:00Z',
        },
      ],
    });
    await show(FamilyScreen);
    expect(page()).toContain('Sita');
    expect(page()).toContain('Mohit');
    expect(page()).toContain('ABCD-EFGH');
  });
});

describe('Help', () => {
  it('has a page for every guide, and no phone number that does not exist', async () => {
    await show(HelpScreen);
    for (const name of GUIDE_NAMES) {
      await tap(`guide-${name}`);
      expect(mockNavigate).toHaveBeenLastCalledWith('Guide', { name });
    }
    expect(button('call-support')).toBeUndefined();
    expect(page()).toContain(`Version ${require('../../../../package.json').version}`);
    expect(page()).toContain('Only you and the family members you invite can see your farm.');
  });
  it('calls or writes to us once there is a number', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const number = jest.replaceProperty(config, 'supportPhone', '+919876543210' as never);
    await show(HelpScreen);
    await tap('call-support');
    expect(open).toHaveBeenLastCalledWith('tel:+919876543210');
    await tap('whatsapp-support');
    expect(open.mock.lastCall![0]).toContain('wa.me/919876543210');
    number.restore();
    open.mockRestore();
  });

  it.each(GUIDE_NAMES)('explains "%s" and goes to the page itself', async name => {
    await show(GuideScreen, { name });
    await tap('guide-open');
    expect(mockNavigate.mock.lastCall![0]).toBe(GUIDES[name].to.screen);
  });

  it('reads aloud, stops on a second tap, and becomes ready again at the end', async () => {
    let end = () => {};
    mockSpeak.mockImplementation(() => new Promise<void>(r => (end = r)));
    await show(GuideScreen, { name: 'milk' });
    await tap('guide-listen');
    expect(mockSpeak.mock.lastCall![0]).toMatch(/^How to add milk\.\nPress "Add milk"/);
    expect(mockSpeak.mock.lastCall![1]).toBe('en-IN');
    expect(page()).toContain('Stop');
    await tap('guide-listen');
    expect(mockStop).toHaveBeenCalled();
    expect(page()).not.toContain('Stop');
    await tap('voice-help'); // the button at the top does the same
    expect(page()).toContain('Stop');
    await act(async () => end());
    expect(page()).not.toContain('Stop');
    expect(mockToast).not.toHaveBeenCalled();
  });
  it('is quiet after leaving the page or the app', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    mockSpeak.mockImplementation(() => new Promise<void>(() => {}));
    await show(GuideScreen, { name: 'milk' });
    await tap('guide-listen');
    await act(async () => listen.mock.calls.at(-1)![1]('background'));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(page()).not.toContain('Stop');
    await tap('guide-listen');
    await close();
    expect(mockStop).toHaveBeenCalledTimes(2);
  });
  it('says how to get a voice when the phone has none', async () => {
    mockSpeak.mockRejectedValue(Object.assign(new Error(), { code: 'no_voice' }));
    await show(GuideScreen, { name: 'milk' });
    await tap('guide-listen');
    expect(mockToast).toHaveBeenCalledWith({
      message: expect.stringContaining('no voice for this language'),
      tone: 'danger',
    });
    expect(page()).not.toContain('Stop');
  });
});
