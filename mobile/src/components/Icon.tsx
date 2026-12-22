import { MaterialDesignIcons } from '@react-native-vector-icons/material-design-icons/static';
import type { ComponentProps } from 'react';

export type IconName = ComponentProps<typeof MaterialDesignIcons>['name'];

/** Material Design Icons (static font, bundled into the APK; works offline). */
export function Icon(props: ComponentProps<typeof MaterialDesignIcons>) {
  return <MaterialDesignIcons {...props} />;
}
