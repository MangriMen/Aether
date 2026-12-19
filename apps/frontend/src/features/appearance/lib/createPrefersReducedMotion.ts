import type { Accessor } from 'solid-js';

import { createMediaQuery } from './createMediaQuery';

export const createPrefersReducedMotion = (): Accessor<boolean> =>
  createMediaQuery('(prefers-reduced-motion: reduce)');
