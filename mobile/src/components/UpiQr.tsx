import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';
import { qrPath } from '@/utils/upi';

/** Empty squares around the code; scanners need at least 4. */
const QUIET = 4;

export function UpiQr({ link, size, label }: { link: string; size: number; label: string }) {
  const { size: squares, d } = useMemo(() => qrPath(link), [link]);
  const box = squares + QUIET * 2;
  return (
    <Svg
      testID="upi-qr"
      accessible
      accessibilityLabel={label}
      width={size}
      height={size}
      viewBox={`${-QUIET} ${-QUIET} ${box} ${box}`}
    >
      <Rect x={-QUIET} y={-QUIET} width={box} height={box} fill={colors.surface} />
      <Path d={d} fill={colors.dark} />
    </Svg>
  );
}
