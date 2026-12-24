import { colors, type ColorName } from '../theme';

const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrast = (a: ColorName, b: ColorName) => {
  const [hi = 0, lo = 0] = [luminance(colors[a]), luminance(colors[b])].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const TEXT: [ColorName, ColorName[]][] = [
  [
    'textPrimary',
    ['background', 'surface', 'primaryTint', 'neutralTint', 'warningTint', 'dangerTint'],
  ],
  ['textSecondary', ['background', 'surface', 'primaryTint', 'neutralTint']],
  ['primaryPressed', ['background', 'surface', 'primaryTint']],
  ['onPrimary', ['primary', 'primaryPressed', 'danger']],
  ['onBrand', ['brand', 'brandDeep']],
  ['onBrandSecondary', ['brand', 'brandDeep']],
  ['onDark', ['dark', 'darkRaised']],
  ['positive', ['surface', 'background', 'positiveTint']],
  ['warning', ['surface', 'warningTint']],
  ['danger', ['surface', 'background', 'dangerTint']],
  ['positiveOnBrand', ['brand']],
  ['dangerOnBrand', ['brand']],
  ['positiveOnDark', ['dark']],
  ['warningOnDark', ['dark']],
  ['dangerOnDark', ['dark']],
];

describe('theme contrast (readable in sunlight)', () => {
  it.each(TEXT.flatMap(([fg, bgs]) => bgs.map(bg => [fg, bg] as const)))(
    '%s text on %s is at least 4.5:1',
    (fg, bg) => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('input outlines are at least 3:1', () => {
    expect(contrast('borderStrong', 'surface')).toBeGreaterThanOrEqual(3);
    expect(contrast('borderStrong', 'background')).toBeGreaterThanOrEqual(3);
  });
});
