import { mockRepository } from '@/mocks/mockRepository';
import type { FarmRepository } from './types';

/** The one place to change when the op-sqlite repository is ready. Screens stay the same. */
export const repository: FarmRepository = mockRepository;
