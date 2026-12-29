import type { Accessor } from 'solid-js';

import { createMediaQuery } from '@/shared/utils';

export const createPrefersReducedMotion = (): Accessor<boolean> =>
  createMediaQuery('(prefers-reduced-motion: reduce)');
