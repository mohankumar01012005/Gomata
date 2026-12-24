import i18n, { LANGUAGES } from '@/i18n';
import { voiceFor } from '@/speech/useSpeech';
import { resources } from '@/i18n';
import { GUIDE_NAMES } from '../guides';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@/components/Toast', () => ({ showToast: () => {} }));

it.each(LANGUAGES.map(l => l.code))('has complete guides with real button names in %s', lng => {
  const t = i18n.getFixedT(lng);
  for (const name of GUIDE_NAMES) {
    const steps = t(`help.steps_${name}`).split('\n');
    expect(steps.length).toBeGreaterThanOrEqual(3);
    for (const step of steps) {
      expect(step.trim()).toBe(step);
      expect(step).not.toMatch(/\$t|\{\{|""/);
      expect(step).not.toMatch(/"[a-z]+\.[a-zA-Z_]+"/); // a button name that does not exist
    }
  }
});

it('puts the name of the button into the text', () => {
  expect(i18n.t('help.steps_milk')).toContain('"Add milk"');
});

it('reads a text with the voice of the language it is written in', () => {
  expect(voiceFor('en', 'help', 'steps_milk')).toBe('en-IN');
  expect(voiceFor('te', 'help', 'steps_milk')).toBe('en-IN'); // not translated yet
  const telugu = resources.te.translation.help;
  const before = telugu.steps_milk;
  telugu.steps_milk = 'పాలు';
  expect(voiceFor('te', 'help', 'steps_milk')).toBe('te-IN');
  telugu.steps_milk = before;
});
