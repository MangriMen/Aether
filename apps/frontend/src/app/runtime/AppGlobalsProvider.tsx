import type { JSX } from '@solidjs/web';

import { onMount } from 'solid-js';

import { CloseWithGamesDialog } from '@/features/process';
import { getOrCreateFeatureFlagsStore } from '@/features/settings';

import { useSetupListeners } from './useSetupListeners';

export type AppGlobalsProviderProps = { children?: JSX.Element };

export const AppGlobalsProvider = (props: AppGlobalsProviderProps) => {
  useSetupListeners();

  onMount(() => {
    getOrCreateFeatureFlagsStore();
  });

  return (
    <>
      {props.children}
      <CloseWithGamesDialog />
    </>
  );
};
