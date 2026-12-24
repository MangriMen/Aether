import type { ParentProps } from 'solid-js';

import { Errored, type Component } from 'solid-js';

import { setFallbackAttributes } from '@/features/appearance';
import { showWindow } from '@/platform/window';
import { logError } from '@/shared/log';

import { BaseTitleBar } from '../titlebar/BaseTitleBar';
import { AppInitializeError } from './AppInitializeError';
import { AppLayout } from './AppLayout';

export type RootErrorBoundaryProps = ParentProps;

export const RootErrorBoundary: Component<RootErrorBoundaryProps> = (props) => {
  const showWindowFallback = () => {
    setFallbackAttributes();
    // The window starts hidden, and what would have shown it has failed with the app.
    setTimeout(() => {
      showWindow().catch(logError);
    }, 2000);
  };

  return (
    <Errored
      fallback={(errorAccessor) => {
        showWindowFallback();

        logError(errorAccessor());

        return (
          <AppLayout titleBar={BaseTitleBar}>
            <AppInitializeError cause={errorAccessor()} />
          </AppLayout>
        );
      }}
    >
      {props.children}
    </Errored>
  );
};
