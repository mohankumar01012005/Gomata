const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/** Indian grouping: 125000 -> "1,25,000". Works without Intl on every phone. */
export function groupIndian(n: number): string {
  const [int = '0', dec] = String(Math.abs(n)).split('.');
  const head = int.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return `${n < 0 ? '-' : ''}${head ? `${head},` : ''}${int.slice(-3)}${dec ? `.${dec}` : ''}`;
}

/** ₹1,25,000 (whole rupees) */
export const inr = (n: number): string => {
  const r = Math.round(n);
  return `${r < 0 ? '-' : ''}₹${groupIndian(Math.abs(r))}`;
};

/** ₹34.50 for small rates such as cost per litre. */
export const inrRate = (n: number): string => `₹${groupIndian(round(n, 1))}`;

export const litres = (n: number): string => `${groupIndian(round(n, 1))} L`;
/** Whole kilos from 100 up, where 0.2 kg does not matter. */
export const kg = (n: number): string => `${groupIndian(round(n, n >= 100 ? 0 : 1))} kg`;
export const oneDecimal = (n: number): number => round(n, 1);
