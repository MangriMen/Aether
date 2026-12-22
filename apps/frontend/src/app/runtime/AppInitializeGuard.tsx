import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, onSettled, Show } from 'solid-js';

import { showWindow } from '@/platform/window';
import { logError } from '@/shared/log';

import { exposeWindowMethods } from './exposeWindowMethods';

export type AppInitializeGuardProps = { children?: JSX.Element };

export const AppInitializeGuard: Component<AppInitializeGuardProps> = (
  props,
) => {
  const [isReady, setIsReady] = createSignal(false);

  const handleSetup = async () => {
    exposeWindowMethods();

    try {
      await showWindow();
    } catch (e) {
      logError(e);
    }

    setIsReady(true);
  };

  onSettled(() => {
    void handleSetup();
  });

  return <Show when={isReady()}>{props.children}</Show>;
};
