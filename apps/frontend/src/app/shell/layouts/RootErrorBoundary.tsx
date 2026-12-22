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
  let timer: ReturnType<typeof setTimeout> | undefined;

  const showWindowFallback = () => {
    setFallbackAttributes();
    timer = setTimeout(() => {
      showWindow().catch(() => {});
    }, 2000);
    return () => clearTimeout(timer);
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
