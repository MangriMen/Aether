import type { JSX } from '@solidjs/web';

import { makePersisted } from '@solid-primitives/storage';
import { createSignal } from 'solid-js';

import {
  DeveloperModeContext,
  IS_DEVELOPER_MODE_KEY,
} from '../model/developerMode';

export type DeveloperModeProviderProps = { children?: JSX.Element };

export const DeveloperModeProvider = (props: DeveloperModeProviderProps) => {
  const [isDeveloperMode, setIsDeveloperMode] = makePersisted(
    createSignal(false),
    { name: IS_DEVELOPER_MODE_KEY },
  );

  return (
    <DeveloperModeContext.Provider
      value={[isDeveloperMode, setIsDeveloperMode]}
    >
      {props.children}
    </DeveloperModeContext.Provider>
  );
};
