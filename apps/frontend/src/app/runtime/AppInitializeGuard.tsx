import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createSignal, onSettled, Show } from 'solid-js';

import { AppInitializeError, AppLayout, BaseTitleBar } from '@/app/shell';

import { setupApp } from './initialize';

export type AppInitializeGuardProps = { children?: JSX.Element };

export const AppInitializeGuard: Component<AppInitializeGuardProps> = (
  props,
) => {
  const [isReady, setIsReady] = createSignal(false);
  // Wrapped, so that a failure is told apart from success whatever was thrown.
  const [failure, setFailure] = createSignal<{ cause: unknown } | undefined>();

  const handleSetup = async () => {
    setIsReady(false);
    setFailure(undefined);

    try {
      await setupApp();
    } catch (err) {
      setFailure({ cause: err });
    } finally {
      setIsReady(true);
    }
  };

  onSettled(() => {
    void handleSetup();
  });

  return (
    <Show when={isReady()}>
      <Show
        when={!failure()}
        fallback={
          <AppLayout titleBar={BaseTitleBar}>
            <AppInitializeError cause={failure()?.cause} />
          </AppLayout>
        }
      >
        {props.children}
      </Show>
    </Show>
  );
};
