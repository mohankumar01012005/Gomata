/** Changing a number that is already filled in. */
import { useState } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import '@/i18n';
import { NumberSheet } from '../numbers';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-vector-icons/material-design-icons/static', () => ({
  MaterialDesignIcons: () => null,
}));

let tree: ReactTestRenderer;
let values: Record<string, string>;
let show: (title: string | null) => void;

function Page({ start, maxLength }: { start: Record<string, string>; maxLength?: number }) {
  const [all, setAll] = useState(start);
  const [title, setTitle] = useState<string | null>('Gauri');
  values = all;
  show = setTitle;
  return (
    <NumberSheet
      visible={!!title}
      onClose={() => setTitle(null)}
      title={title ?? ''}
      value={all[title ?? ''] ?? ''}
      onChange={v => setAll(old => ({ ...old, [title!]: v }))}
      decimal
      maxLength={maxLength}
    />
  );
}
const open = (start: Record<string, string>, maxLength?: number) =>
  act(() => {
    tree = create(<Page start={start} maxLength={maxLength} />);
  });
const type = (keys: string) => {
  for (const key of keys.split(' ')) {
    act(() =>
      tree.root
        .findAll(n => n.props.testID === `key-${key}` && !!n.props.onPress)[0]!
        .props.onPress(),
    );
  }
};
const go = (title: string | null) => act(() => show(title));
afterEach(() => act(() => tree.unmount()));

it('starts a new number with the first digit, and then goes on typing', () => {
  open({ Gauri: '1' });
  type('2');
  expect(values.Gauri).toBe('2');
  type('5 . 5');
  expect(values.Gauri).toBe('25.5');
});

it('corrects one digit with delete', () => {
  open({ Gauri: '12.5' });
  type('del 7');
  expect(values.Gauri).toBe('12.7');
});

it('starts again for the next animal, and when it is opened again', () => {
  open({ Gauri: '', Radha: '6' });
  type('4 2');
  go('Radha');
  type('8');
  go(null);
  go('Gauri');
  type('9');
  expect(values).toEqual({ Gauri: '9', Radha: '8' });
});

it('does not wipe a complete phone number with one tap', () => {
  open({ Gauri: '9876543210' }, 10);
  type('5');
  expect(values.Gauri).toBe('9876543210');
});
