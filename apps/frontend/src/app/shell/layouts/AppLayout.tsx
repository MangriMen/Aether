import type { JSX } from '@solidjs/web';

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
  return (
    <>
      <Dynamic component={props.titleBar} />
      <div class='mt-titlebar flex size-full flex-col overflow-hidden'>
        <Errored
          fallback={(err, reset) => {
            logError(err());
            return <ErrorFallback reset={reset} />;
          }}
        >
          {props.children}
        </Errored>
      </div>
    </>
  );
};
