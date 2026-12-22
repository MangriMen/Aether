import type { Accessor, Setter } from 'solid-js';

import { createRequiredContext } from '@/shared/utils';

export const IS_DEVELOPER_MODE_KEY = 'aether:developer-mode';

export type DeveloperModeContextValue = [Accessor<boolean>, Setter<boolean>];

export const [DeveloperModeContext, useDeveloperMode] =
  createRequiredContext<DeveloperModeContextValue>(
    'Missing DeveloperModeProvider',
  );
