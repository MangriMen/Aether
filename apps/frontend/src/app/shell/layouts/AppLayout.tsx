import type { JSX } from '@solidjs/web';

import { PopperBoundaryProvider } from '@kobalte/core/popper';
import { Dynamic } from '@solidjs/web';
import { Errored, type Component } from 'solid-js';

import { logError } from '@/shared/log';

import type { BaseTitleBarProps } from '../titlebar/BaseTitleBar';

import { ErrorFallback } from './ErrorFallback';

export type AppLayoutProps = {
  children?: JSX.Element;
  titleBar: Component<BaseTitleBarProps>;
};

export const AppLayout: Component<AppLayoutProps> = (props) => {
  let content: HTMLDivElement | undefined;

  return (
    <>
      <Dynamic component={props.titleBar} />
      <div
        ref={(element) => (content = element)}
        class='mt-titlebar flex size-full flex-col overflow-hidden'
      >
        {/* What opens over the page stays under the title bar, off the window controls. */}
        <PopperBoundaryProvider boundary={() => content}>
          <Errored
            fallback={(err, reset) => {
              logError(err());
              return <ErrorFallback reset={reset} />;
            }}
          >
            {props.children}
          </Errored>
        </PopperBoundaryProvider>
      </div>
    </>
  );
};
