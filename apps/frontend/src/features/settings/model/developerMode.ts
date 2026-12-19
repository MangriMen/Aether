import type { Accessor, Setter } from 'solid-js';

import { createContext, useContext } from 'solid-js';

export const IS_DEVELOPER_MODE_KEY = 'aether:developer-mode';

export type DeveloperModeContextValue = [Accessor<boolean>, Setter<boolean>];

export const DeveloperModeContext = createContext<DeveloperModeContextValue>();

export const useDeveloperMode = () => {
  const value = useContext(DeveloperModeContext);

  if (!value) {
    throw new Error('Missing DeveloperModeProvider');
  }

  return value;
};
