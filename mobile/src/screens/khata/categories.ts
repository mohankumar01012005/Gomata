import type { IconName } from '@/components';
import type { Category } from '@/utils/money';

export const CATEGORY_ICONS: Record<Category, IconName> = {
  milk: 'cup-water',
  animal_sale: 'cow',
  dung: 'fire',
  ghee: 'pot',
  subsidy: 'bank',
  other_income: 'cash-plus',
  feed: 'sack',
  fodder: 'corn',
  vet: 'stethoscope',
  ai: 'needle',
  medicine: 'pill',
  labour: 'account-hard-hat',
  emi: 'bank-transfer',
  electricity: 'flash',
  other_expense: 'dots-horizontal-circle-outline',
};
