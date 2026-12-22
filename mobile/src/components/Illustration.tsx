import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';
import { SpeciesIcon } from './SpeciesIcon';

export type IllustrationName =
  | 'animals'
  | 'milk'
  | 'feed'
  | 'khata'
  | 'mandi'
  | 'chat'
  | 'bell'
  | 'error';

const { primary, dark, primaryTint: tint, surface, border, borderStrong: grey } = colors;

const ART: Record<Exclude<IllustrationName, 'animals'>, ReactNode> = {
  milk: (
    <>
      <Rect x="66" y="30" width="28" height="12" rx="4" fill={dark} />
      <Path d="M68 42h24l8 16v56a8 8 0 0 1-8 8H68a8 8 0 0 1-8-8V58z" fill={grey} />
      <Rect x="60" y="74" width="40" height="16" fill={primary} />
      <Path
        d="M122 78c10 14 14 20 14 28a14 14 0 0 1-28 0c0-8 4-14 14-28z"
        fill={surface}
        stroke={dark}
        strokeWidth="3"
      />
    </>
  ),
  feed: (
    <>
      <Path d="M52 48c8-8 48-8 56 0 8 24 8 50 0 74H52c-8-24-8-50 0-74z" fill={primary} />
      <Path d="M54 48c8-10 44-10 52 0l-6 10H60z" fill={dark} />
      <Circle cx="80" cy="90" r="16" fill={tint} />
      <Path d="M80 80v20M80 88l-7-6M80 88l7-6M80 96l-7-6M80 96l7-6" stroke={dark} strokeWidth="3" />
      <Ellipse cx="124" cy="117" rx="16" ry="6" fill={grey} />
    </>
  ),
  khata: (
    <>
      <Rect x="48" y="28" width="68" height="92" rx="6" fill={primary} />
      <Rect
        x="58"
        y="28"
        width="58"
        height="92"
        rx="4"
        fill={surface}
        stroke={dark}
        strokeWidth="3"
      />
      <Path d="M68 48h38M68 62h38M68 76h24M68 90h30" stroke={grey} strokeWidth="4" />
      <Path d="M110 116l24-34 8 6-24 34-11 4z" fill={dark} />
    </>
  ),
  mandi: (
    <>
      <Rect x="42" y="62" width="76" height="58" fill={surface} stroke={dark} strokeWidth="3" />
      <Path d="M34 36h92l8 28H26z" fill={dark} />
      <Path d="M34 36h18l-4 28H26zM70 36h20l2 28H68zM108 36h18l8 28h-22z" fill={primary} />
      <Rect x="54" y="78" width="22" height="42" fill={grey} />
      <Rect x="86" y="78" width="22" height="18" fill={tint} stroke={dark} strokeWidth="2" />
    </>
  ),
  chat: (
    <>
      <Path
        d="M36 36h64a8 8 0 0 1 8 8v34a8 8 0 0 1-8 8H60l-16 14V86h-8a8 8 0 0 1-8-8V44a8 8 0 0 1 8-8z"
        fill={primary}
      />
      <Path
        d="M78 66h48a8 8 0 0 1 8 8v28a8 8 0 0 1-8 8h-4v12l-14-12H78a8 8 0 0 1-8-8V74a8 8 0 0 1 8-8z"
        fill={dark}
      />
      <G fill={surface}>
        <Circle cx="88" cy="88" r="4" />
        <Circle cx="102" cy="88" r="4" />
        <Circle cx="116" cy="88" r="4" />
      </G>
    </>
  ),
  bell: (
    <>
      <Path d="M80 26c22 0 30 16 30 36v22l12 16H38l12-16V62c0-20 8-36 30-36z" fill={primary} />
      <Rect x="36" y="100" width="88" height="8" rx="4" fill={dark} />
      <Path d="M68 108h24a12 12 0 0 1-24 0z" fill={grey} />
    </>
  ),
  error: (
    <>
      <Rect x="54" y="24" width="52" height="96" rx="8" fill={dark} />
      <Rect x="60" y="34" width="40" height="70" fill={tint} />
      <Path d="M70 58l20 22M90 58L70 80" stroke={primary} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
};

/** Flat drawings for empty states: cream, orange, dark grey and greys only. */
export function Illustration({ name }: { name: IllustrationName }) {
  if (name === 'animals') {
    return (
      <View style={styles.herd} importantForAccessibility="no-hide-descendants">
        <SpeciesIcon species="goat" size={64} />
        <SpeciesIcon species="cow" size={104} />
        <SpeciesIcon species="buffalo" size={80} />
      </View>
    );
  }
  return (
    <Svg
      width={176}
      height={150}
      viewBox="0 0 160 136"
      importantForAccessibility="no-hide-descendants"
    >
      <Ellipse cx="80" cy="120" rx="70" ry="8" fill={border} />
      {ART[name]}
    </Svg>
  );
}

const styles = StyleSheet.create({
  herd: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
});
