import i18n, { LANGUAGES, resources } from '..';
import { shownName, storedName } from '../names';

type Texts = Record<string, Record<string, string>>;
const all = (lng: keyof typeof resources) =>
  Object.entries(resources[lng].translation as Texts).flatMap(([group, texts]) =>
    Object.entries(texts).map(([key, text]) => [`${group}.${key}`, text] as const),
  );
/** What the app fills in, the buttons named in the text and the number of steps. */
const marks = (text: string) =>
  [...(text.match(/\{\{\w+\}\}/g) ?? []), `${text.split('\n').length} lines`].sort().join(' ');
const buttons = (text: string) => (text.match(/\$t\([\w.]+\)/g) ?? []).sort().join(' ');

const LETTERS = {
  hi: /[ऀ-ॣ०-ॿ]/,
  te: /[ఀ-౿]/,
  ta: /[஀-௿]/,
  kn: /[ಀ-೿]/,
};
const english = all('en');
/** The same in every language: names, units and signs. */
const SAME =
  /^(common\.appName|milk\.snf|payment\.upi|category\.ai|auth\.emailPlaceholder|bill\.share|feed\.(group|corrected|pricePerUnit)|khata\.usual)$/;

afterEach(() => i18n.changeLanguage('en'));

describe.each(['hi', 'te', 'ta', 'kn'] as const)('%s', lng => {
  const texts = new Map(all(lng));

  it('has every text, with the same placeholders, buttons and steps', () => {
    expect([...texts.keys()]).toEqual(english.map(([key]) => key));
    for (const [key, text] of english) {
      const own = texts.get(key)!;
      expect(`${key} ${marks(own)}`).toBe(`${key} ${marks(text)}`);
      if (key !== 'family.inviteText') {
        expect(`${key} ${buttons(own)}`).toBe(`${key} ${buttons(text)}`);
      }
    }
  });

  it('is really translated, in its own letters only', () => {
    for (const [key, text] of texts) {
      if (!SAME.test(key)) expect(`${key} ${LETTERS[lng].test(text)}`).toBe(`${key} true`);
      for (const [other, letters] of Object.entries(LETTERS)) {
        if (other !== lng)
          expect(`${key} ${other} ${letters.test(text)}`).toBe(`${key} ${other} false`);
      }
    }
  });

  it('gives every breed its own name, so a search can find it again', async () => {
    await i18n.changeLanguage(lng);
    const names = Object.keys(resources.en.translation.names);
    expect(new Set(names.map(shownName)).size).toBe(names.length);
    for (const name of names) expect(storedName(` ${shownName(name)} `)).toBe(name);
  });
});

it('leaves names alone that the farmer made up', () => {
  expect(shownName('Gauri special')).toBe('Gauri special');
  expect(storedName('Gauri special')).toBe('Gauri special');
  expect(shownName('')).toBe('');
});

it('has a native name for every language in the picker', () => {
  expect(LANGUAGES.map(l => l.code)).toEqual(Object.keys(resources));
});
