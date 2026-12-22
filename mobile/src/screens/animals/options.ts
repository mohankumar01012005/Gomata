import type { IconName } from '@/components';
import type {
  AnimalStatus,
  BreedingType,
  HealthType,
  ReminderType,
  Species,
} from '@/repositories/types';

export const SPECIES: Species[] = ['cow', 'buffalo', 'goat', 'sheep'];
/** States an animal on the farm can be in ("sold" and "dead" have their own buttons). */
export const FARM_STATUSES = [
  'milking',
  'dry',
  'pregnant',
  'calf',
] as const satisfies readonly AnimalStatus[];

export const BREEDS: Record<Species, string[]> = {
  cow: [
    'HF',
    'HF Cross',
    'Jersey',
    'Jersey Cross',
    'Gir',
    'Sahiwal',
    'Red Sindhi',
    'Tharparkar',
    'Kankrej',
    'Rathi',
    'Ongole',
    'Hallikar',
    'Deoni',
    'Punganur',
    'Kangayam',
    'Desi',
  ],
  buffalo: [
    'Murrah',
    'Nili Ravi',
    'Jaffarabadi',
    'Mehsana',
    'Surti',
    'Banni',
    'Bhadawari',
    'Pandharpuri',
    'Toda',
    'Desi',
  ],
  goat: [
    'Jamunapari',
    'Sirohi',
    'Barbari',
    'Beetal',
    'Black Bengal',
    'Osmanabadi',
    'Tellicherry',
    'Boer Cross',
    'Desi',
  ],
  sheep: ['Marwari', 'Deccani', 'Nellore', 'Mandya', 'Madras Red', 'Chokla', 'Malpura', 'Desi'],
};

export const BREEDING_ICONS: Record<BreedingType, IconName> = {
  heat: 'fire',
  ai: 'needle',
  pd: 'stethoscope',
  calving: 'baby-carriage',
  dry_off: 'water-off',
};
export const HEALTH_ICONS: Record<HealthType, IconName> = {
  vaccination: 'needle',
  deworming: 'pill',
  treatment: 'medical-bag',
};
export const REMINDER_ICONS: Record<ReminderType, IconName> = {
  vaccination: 'needle',
  deworming: 'pill',
  heat_check: 'fire',
  pregnancy_check: 'stethoscope',
  calving: 'baby-carriage',
  payment: 'currency-inr',
};
/** Common names shown as chips, so nobody has to type them. */
export const HEALTH_NAMES: Record<HealthType, string[]> = {
  vaccination: ['FMD', 'HS', 'BQ', 'LSD', 'Brucella', 'PPR', 'Anthrax'],
  deworming: ['Albendazole', 'Fenbendazole', 'Ivermectin'],
  treatment: ['Mastitis', 'Fever', 'Bloat', 'Diarrhoea', 'Lameness', 'Tick fever'],
};
