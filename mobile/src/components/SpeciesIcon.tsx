import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { Species } from '@/repositories/types';
import { colors } from '@/theme';

const { primary, dark, primaryTint, surface, borderStrong, onDarkSecondary: grey } = colors;

const HEADS: Record<Species, React.ReactNode> = {
  cow: (
    <>
      <Path
        d="M20 17C15 15 13 10 14 6c4 2 9 5 10 9zM44 17c5-2 7-7 6-11-4 2-9 5-10 9z"
        fill={grey}
      />
      <Ellipse cx="10" cy="25" rx="9" ry="5" fill={primary} transform="rotate(18 10 25)" />
      <Ellipse cx="54" cy="25" rx="9" ry="5" fill={primary} transform="rotate(-18 54 25)" />
      <Path d="M18 22c0-7 6-10 14-10s14 3 14 10v14c0 12-5 20-14 20s-14-8-14-20z" fill={primary} />
      <Path d="M32 12c4 0 6 6 5 14l-5 14-5-14c-1-8 1-14 5-14z" fill={surface} />
      <Ellipse cx="32" cy="48" rx="13" ry="9" fill={primaryTint} />
      <Circle cx="23" cy="29" r="2.6" fill={dark} />
      <Circle cx="41" cy="29" r="2.6" fill={dark} />
      <Circle cx="27" cy="48" r="2" fill={dark} />
      <Circle cx="37" cy="48" r="2" fill={dark} />
    </>
  ),
  buffalo: (
    <>
      <Path
        d="M25 17C12 13 3 18 4 30c1 5 5 7 8 5-3-7 2-11 14-10zM39 17c13-4 22 1 21 13-1 5-5 7-8 5 3-7-2-11-14-10z"
        fill={borderStrong}
      />
      <Ellipse cx="14" cy="35" rx="7" ry="4" fill={dark} transform="rotate(-20 14 35)" />
      <Ellipse cx="50" cy="35" rx="7" ry="4" fill={dark} transform="rotate(20 50 35)" />
      <Path d="M19 24c0-7 6-10 13-10s13 3 13 10v13c0 12-5 20-13 20s-13-8-13-20z" fill={dark} />
      <Ellipse cx="32" cy="49" rx="12" ry="8" fill={borderStrong} />
      <Circle cx="25" cy="31" r="2.6" fill={surface} />
      <Circle cx="39" cy="31" r="2.6" fill={surface} />
      <Circle cx="28" cy="49" r="1.9" fill={dark} />
      <Circle cx="36" cy="49" r="1.9" fill={dark} />
    </>
  ),
  goat: (
    <>
      <Path
        d="M27 19C24 12 19 6 13 4c0 7 4 14 11 18zM37 19c3-7 8-13 14-15 0 7-4 14-11 18z"
        fill={dark}
      />
      <Ellipse cx="13" cy="30" rx="5" ry="11" fill={borderStrong} transform="rotate(28 13 30)" />
      <Ellipse cx="51" cy="30" rx="5" ry="11" fill={borderStrong} transform="rotate(-28 51 30)" />
      <Path d="M28 52h8l-4 10z" fill={dark} />
      <Path d="M20 24c0-6 5-9 12-9s12 3 12 9c0 14-3 31-12 31S20 38 20 24z" fill={grey} />
      <Ellipse cx="32" cy="47" rx="7" ry="6" fill={surface} />
      <Circle cx="25" cy="29" r="2.6" fill={dark} />
      <Circle cx="39" cy="29" r="2.6" fill={dark} />
      <Path d="M29 46h6l-3 3z" fill={dark} />
    </>
  ),
  sheep: (
    <>
      <Circle cx="20" cy="18" r="10" fill={grey} />
      <Circle cx="44" cy="18" r="10" fill={grey} />
      <Circle cx="32" cy="13" r="11" fill={grey} />
      <Circle cx="16" cy="32" r="10" fill={grey} />
      <Circle cx="48" cy="32" r="10" fill={grey} />
      <Circle cx="22" cy="46" r="9" fill={grey} />
      <Circle cx="42" cy="46" r="9" fill={grey} />
      <Ellipse cx="13" cy="31" rx="8" ry="4" fill={dark} transform="rotate(20 13 31)" />
      <Ellipse cx="51" cy="31" rx="8" ry="4" fill={dark} transform="rotate(-20 51 31)" />
      <Path d="M20 29c0-7 5-9 12-9s12 2 12 9c0 13-4 28-12 28S20 42 20 29z" fill={dark} />
      <Circle cx="26" cy="33" r="2.6" fill={surface} />
      <Circle cx="38" cy="33" r="2.6" fill={surface} />
      <Path d="M28 48h8l-4 4z" fill={borderStrong} />
    </>
  ),
};

/** Flat head icon for each animal type (Material icons have no buffalo or goat). */
export function SpeciesIcon({ species, size = 40 }: { species: Species; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      {HEADS[species]}
    </Svg>
  );
}
