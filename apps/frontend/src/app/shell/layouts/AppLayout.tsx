import type { JSX } from '@solidjs/web';

import { Dynamic } from '@solidjs/web';
import { ErrorBoundary, type Component } from 'solid-js';

import { logError } from '@/shared/log';

import type { TitleBarProps } from '../titlebar/TitleBar';

import { AppErrorBoundary } from './AppErrorBoundary';

export type AppLayoutProps = {
  children?: JSX.Element;
  titleBar: Component<TitleBarProps>;
};

export const AppLayout: Component<AppLayoutProps> = (props) => {
  return (
    <>
      <Dynamic component={props.titleBar} />
      <div class='mt-titlebar flex size-full flex-col overflow-hidden'>
        <ErrorBoundary
          fallback={(err, reset) => {
            logError(err);
            return <AppErrorBoundary reset={reset} />;
          }}
        >
          {props.children}
        </ErrorBoundary>
      </div>
    </>
  );
};
