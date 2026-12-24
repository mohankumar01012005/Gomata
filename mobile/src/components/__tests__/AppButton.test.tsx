import { Keyboard } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppButton } from '../AppButton';

jest.mock('@op-engineering/op-sqlite', () => require('@/testing/nodeSqlite').opSqlite);
jest.mock('@react-native-vector-icons/material-design-icons/static', () => ({
  MaterialDesignIcons: () => null,
}));

it('closes the keyboard, so the farmer sees the message that follows', () => {
  const steps: string[] = [];
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {
    steps.push('keyboard closed');
  });
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<AppButton testID="b" label="Save" onPress={() => steps.push('saved')} />);
  });
  // The last one is the button on the screen, inside AppButton.
  const [button] = tree.root.findAll(n => n.props.testID === 'b' && n.props.onPress).slice(-1);
  act(() => button!.props.onPress());
  expect(steps).toEqual(['keyboard closed', 'saved']);
  act(() => tree.unmount());
  dismiss.mockRestore();
});
