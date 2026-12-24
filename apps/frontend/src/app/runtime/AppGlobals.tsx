import type { JSX } from '@solidjs/web';

import { onSettled } from 'solid-js';

import { CloseWithGamesDialog } from '@/features/process';
import { getOrCreateFeatureFlagsStore } from '@/features/settings';

import { useSetupListeners } from './useSetupListeners';

export type AppGlobalsProps = { children?: JSX.Element };

export const AppGlobals = (props: AppGlobalsProps) => {
  useSetupListeners();

  // No flags exist yet: a deliberate placeholder for when they do.
  onSettled(() => {
    getOrCreateFeatureFlagsStore();
  });

  return (
    <>
      {props.children}
      <CloseWithGamesDialog />
    </>
  );
};
