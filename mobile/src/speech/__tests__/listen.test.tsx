/// <reference types="node" />
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { useState } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { FormField, listenNameOf, Screen } from '@/components';
import i18n, { LANGUAGES, resources } from '@/i18n';

const mockSpeak = jest.fn((..._: string[]) => Promise.resolve());
const mockDictate = jest.fn((..._: string[]): Promise<string | null> => Promise.resolve(null));
const mockToast = jest.fn();
jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: () => {} }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-vector-icons/material-design-icons/static', () => ({
  MaterialDesignIcons: () => null,
}));
jest.mock('react-native-share', () => ({}));
jest.mock('react-native-image-picker', () => ({}));
jest.mock('react-native-video', () => 'Video');
jest.mock('@/components/Toast', () => ({ showToast: (m: object) => mockToast(m) }));
jest.mock('@/specs/NativeSpeech', () => ({
  __esModule: true,
  default: {
    speak: (...a: string[]) => mockSpeak(...a),
    dictate: (...a: string[]) => mockDictate(...a),
    stop: () => {},
  },
}));

let view: ReactTestRenderer;
const press = (id: string) =>
  act(async () => {
    view.root.findAll(n => n.props.testID === id && n.props.onPress)[0]!.props.onPress();
  });
afterEach(async () => {
  await act(async () => view?.unmount());
  await i18n.changeLanguage('en');
  jest.clearAllMocks();
});

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.name === '__tests__' ? [] : e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );

it('has something to listen to on every page', () => {
  const ids = files(join(__dirname, '../../screens')).flatMap(f =>
    [...readFileSync(f, 'utf8').matchAll(/testID="([a-z-]+-screen)"/g)].map(m => m[1]!),
  );
  expect(ids.length).toBeGreaterThan(40);
  // The guide reads its own steps. The code page is not used yet.
  const without = ['guide-screen', 'otp-screen', 'phone-screen'];
  expect(ids.filter(id => !listenNameOf(id) && !without.includes(id))).toEqual([]);
});

it.each(LANGUAGES.map(l => l.code))('names only real buttons in %s', lng => {
  const t = i18n.getFixedT(lng);
  for (const name of Object.keys(resources.en.translation.listen)) {
    const words = t(`listen.${name}` as 'listen.today');
    expect(words.length).toBeGreaterThan(15);
    expect(words).not.toMatch(/\$t|\{\{|""|"[a-z]+\.[a-zA-Z_]+"/);
  }
});

it('reads the text of the page with the voice of the chosen language', async () => {
  await act(async () => {
    view = create(
      <Screen title="x" testID="milk-entry-screen">
        {null}
      </Screen>,
    );
  });
  await press('voice-help');
  expect(mockSpeak).toHaveBeenLastCalledWith(i18n.t('listen.milk_entry'), 'en-IN');
  await act(async () => {
    await i18n.changeLanguage('te');
  });
  await press('voice-help');
  expect(mockSpeak).toHaveBeenLastCalledWith(i18n.t('listen.milk_entry'), 'te-IN');
});

describe('speaking instead of typing', () => {
  let value = '';
  function Form() {
    const [text, setText] = useState('Good');
    value = text;
    return <FormField voice testID="note" label="Note" value={text} onChangeText={setText} />;
  }
  beforeEach(async () => {
    await act(async () => {
      view = create(<Form />);
    });
  });

  it('adds what was said to what is there', async () => {
    mockDictate.mockResolvedValueOnce(' calm cow ');
    await press('note-speak');
    expect(mockDictate).toHaveBeenCalledWith('en-IN', 'Note');
    expect(value).toBe('Good calm cow');
  });
  it('changes nothing when nothing was said', async () => {
    await press('note-speak');
    expect(value).toBe('Good');
    expect(mockToast).not.toHaveBeenCalled();
  });
  it('says so when the phone cannot do it', async () => {
    mockDictate.mockRejectedValueOnce(new Error('no_dictation'));
    await press('note-speak');
    expect(mockToast).toHaveBeenCalledWith({ message: i18n.t('common.speakNone'), tone: 'danger' });
  });
});
