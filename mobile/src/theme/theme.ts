/**
 * Gomata theme (light only). Designed for cheap phones in bright sunlight and for people who
 * do not like typing: high contrast, big text, big touch targets.
 *
 * Rules: no green, no gradients, never use colour alone to show meaning (add an icon or a word).
 */
export const colors = {
  // Brand colours: FIXED, do not change.
  background: '#FFF8F0', // cream: main background of every screen
  primary: '#E8590C', // orange: primary buttons, active tab, selected chips, progress and chart fills
  dark: '#2B2B2B', // dark grey: summary widgets, headers, bottom navigation bar

  // Derived from the brand colours.
  primaryPressed: '#C2410C', // pressed orange button; also the only orange allowed for small text on cream
  primarySoft: '#F9A470', // decoration only (login waves), never behind or as text
  primaryTint: '#FFE8D9', // light orange: selected chip background, soft highlights
  surface: '#FFFFFF', // light cards for forms and lists on cream
  textPrimary: '#2B2B2B', // main text on light backgrounds
  textSecondary: '#5F5F5F', // helper text on light backgrounds
  border: '#EADFD3', // card outlines and dividers on light backgrounds
  borderStrong: '#8A7F75', // outline of inputs and unticked boxes (3:1 on white, visible in sunlight)
  onPrimary: '#FFFFFF', // text on orange: only bold and 18sp or larger
  onDark: '#FFFFFF', // main text on dark grey
  onDarkSecondary: '#BDBDBD', // helper text and inactive tabs on dark grey
  darkRaised: '#3D3D3D', // dividers, tracks and pressed state on dark grey
  neutralTint: '#F1ECE6', // neutral chips, skeletons and chart tracks

  // Status colours. `...OnDark` versions are for dark grey widgets.
  positive: '#1D4ED8', // paid, verified, profit: always with a tick or an up arrow
  positiveTint: '#DBE7FE', // background behind positive text
  positiveOnDark: '#60A5FA',
  warning: '#A16207', // low stock, due soon: always with a warning icon
  warningTint: '#FEF9C3', // background behind warning text
  warningOnDark: '#FACC15',
  danger: '#B91C1C', // loss, overdue, delete: always with a cross or a down arrow
  dangerTint: '#FEE2E2', // background behind danger text
  dangerOnDark: '#F87171',

  scrim: 'rgba(43,43,43,0.55)', // dims the screen behind a bottom sheet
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
  shadowColor: '#2B2B2B',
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
