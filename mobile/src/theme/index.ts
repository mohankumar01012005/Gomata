/**
 * Gomata theme. Designed for low-end phones in bright sunlight and for users with basic
 * smartphone skills: high contrast, big text, big touch targets (min 48dp, we use 56+).
 */
export const colors = {
  primary: '#2E7D32', // leaf green
  primaryDark: '#1B5E20',
  primaryLight: '#E8F5E9',
  accent: '#F9A825', // turmeric
  background: '#FAF7F0', // warm off-white
  surface: '#FFFFFF',
  text: '#1B1B1B',
  textMuted: '#5F5F5F',
  textOnPrimary: '#FFFFFF',
  border: '#D9D4C7',
  danger: '#C62828',
  success: '#2E7D32',
  tabInactive: '#6D6D6D',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const fontSizes = {
  sm: 16,
  md: 18,
  lg: 22,
  xl: 28,
  xxl: 34,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
} as const;

export const touch = {
  /** Android accessibility minimum */
  min: 48,
  /** Default height for primary buttons and inputs */
  button: 60,
  tabBar: 72,
} as const;

export const theme = { colors, spacing, fontSizes, radius, touch };
export type Theme = typeof theme;
