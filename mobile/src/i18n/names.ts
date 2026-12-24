import i18n, { resources } from '@/i18n';
import { VACCINES } from '@/utils/health';

const names = resources.en.translation.names;
type Name = keyof typeof names;
type VaccineName = (typeof VACCINES)[number]['name'];
const isKnown = (name: string): name is Name => name in names;

/** "Murrah" in the letters of the farmer. Stored in English, so all phones and Mandi filters agree. */
export const shownName = (name: string): string => (isKnown(name) ? i18n.t(`names.${name}`) : name);

/** The other way round: a breed typed in the letters of the farmer, for the search in Mandi. */
export const storedName = (typed: string): string => {
  const words = typed.trim().toLowerCase();
  return (Object.keys(names) as Name[]).find(n => shownName(n).toLowerCase() === words) ?? typed;
};

/** A vaccine, medicine or illness in the words of the farmer. */
export const shownHealth = (name: string): string =>
  VACCINES.some(v => v.name === name) ? i18n.t(`vaccine.${name as VaccineName}`) : shownName(name);
