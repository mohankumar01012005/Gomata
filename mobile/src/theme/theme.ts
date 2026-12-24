/**
 * Gomata theme (light only): tangerine, cream and electric blue. Designed for cheap phones in
 * bright sunlight and for people who do not like typing: high contrast, big text and touch targets.
 *
 * Rules:
 * - Tangerine is for headers, summary cards and charts. Text on it is dark brown, never white.
 * - Electric blue is only for things to tap, so the next step is always easy to find.
 * - Tangerine is never text or a lone icon on cream or white: it cannot be read there.
 * - No green, no gradients, never use colour alone to show meaning (add an icon or a word).
 * Contrast is checked in __tests__/theme.test.ts.
 */
export const colors = {
  // Brand colours.
  brand: '#FF7A1A', // tangerine: headers, summary cards, active tab, charts, logo
  background: '#FFF1DC', // cream: main background of every screen
  primary: '#1F4BFF', // electric blue: primary buttons and selected chips
  dark: '#2A1505', // near-black brown: toasts, chat bubbles, bill total

  // Derived from the brand colours.
  brandDeep: '#F26500', // shapes, dividers and tracks on tangerine
  brandSoft: '#FFB067', // decoration and chart fills only
  brandTint: '#FFE0BF', // light tangerine: soft decoration
  onBrand: '#2A1505', // text and icons on tangerine
  onBrandSecondary: '#43210A', // helper text on tangerine
  primaryPressed: '#1537D1', // pressed blue button; links and icons on light backgrounds
  primaryTint: '#E4EAFF', // light blue: selected chip background, soft highlights
  onPrimary: '#FFFFFF', // text on blue
  surface: '#FFFFFF', // white cards for forms and lists on cream
  textPrimary: '#2A1505', // main text on light backgrounds
  textSecondary: '#664A33', // helper text on light backgrounds
  border: '#F0DABB', // card outlines and dividers on light backgrounds
  borderStrong: '#8F7257', // outline of inputs and unticked boxes (3:1 on white, visible in sunlight)
  neutralTint: '#FBE6C8', // neutral chips, skeletons and chart tracks
  onDark: '#FFF1DC', // main text on dark brown
  onDarkSecondary: '#DCC3A6', // soft beige on dark brown; light parts of animal drawings
  darkRaised: '#4A2B14', // buttons on dark brown

  // Status colours. `...OnBrand` is for tangerine, `...OnDark` for dark brown.
  positive: '#0B6187', // paid, verified, profit: always with a tick or an up arrow
  positiveTint: '#D8F1FC', // background behind positive text
  positiveOnBrand: '#0A2A7A',
  positiveOnDark: '#8AD8FF',
  warning: '#7A4B00', // low stock, due soon: always with a warning icon
  warningTint: '#FFE7A3', // background behind warning text
  warningOnDark: '#FFC94D',
  danger: '#B3161B', // loss, overdue, delete: always with a cross or a down arrow
  dangerTint: '#FFE1DE', // background behind danger text
  dangerOnBrand: '#6E0A0A',
  dangerOnDark: '#FFB0A8',

  scrim: 'rgba(42,21,5,0.55)', // dims the screen behind a bottom sheet
} as const;

/** 8dp grid (4 only for tight icon gaps). */
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;

/** Sizes in sp. Body is 17; key numbers (litres, rupees, kg) are 28 to 40 and bold. */
export const fontSizes = {
  tiny: 13, // labels under header and tab icons only
  sm: 15,
  md: 17,
  lg: 19,
  xl: 22,
  xxl: 26,
  number: 30,
  numberLg: 38,
} as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const touch = {
  min: 48, // smallest allowed touch target
  button: 56, // primary buttons and inputs
  key: 60, // number pad keys
  tabBar: 68,
} as const;

/** One soft shadow, used on light cards only. */
export const shadow = {
  elevation: 2,
  shadowColor: '#2A1505',
  shadowOpacity: 0.08,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
} as const;

/** System font scaling is supported up to 1.3x. */
export const MAX_FONT_SCALE = 1.3;

/**
 * Bundled Noto Sans per script (android/app/src/main/assets/fonts). Android picks the `_bold`
 * file by itself when fontWeight is 700, and falls back to system Noto for other scripts.
 */
export const fontFamilies = {
  en: 'NotoSans',
  hi: 'NotoSansDevanagari',
  te: 'NotoSansTelugu',
  ta: 'NotoSansTamil',
  kn: 'NotoSansKannada',
} as const;

export type ColorName = keyof typeof colors;
export type SpacingName = keyof typeof spacing;
