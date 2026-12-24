import type { ParentProps } from 'solid-js';

import { createSignal, Errored, Show, type Component } from 'solid-js';

import { setFallbackAttributes } from '@/features/appearance';
import { showWindow, wasWindowShown } from '@/platform/window';
import { logError } from '@/shared/log';

import { BaseTitleBar } from '../titlebar/BaseTitleBar';
import { AppCrashScreen } from './AppCrashScreen';
import { AppLayout } from './AppLayout';

export type RootErrorBoundaryProps = ParentProps;

export const RootErrorBoundary: Component<RootErrorBoundaryProps> = (props) => {
  // Wrapped: what was thrown may be anything, `undefined` or a function included.
  const [crash, setCrash] = createSignal<{ cause: unknown }>();

  const showWindowFallback = () => {
    setFallbackAttributes();
    // The window starts hidden, and what would have shown it has failed with the app.
    // Once shown, only the backend hides it (while a game runs), so it stays as it is.
    setTimeout(() => {
      if (!wasWindowShown()) {
        showWindow().catch(logError);
      }
    }, 2000);
  };

  return (
    // `Errored` only hides what failed. The app is taken down instead, so that its
    // open dialogs stop blocking the page and its hold on closing the window ends.
    <Show
      when={crash()}
      fallback={
        <Errored
          fallback={(errorAccessor) => {
            const cause = errorAccessor();

            logError(cause);
            showWindowFallback();
            queueMicrotask(() => setCrash({ cause }));

            return null;
          }}
        >
          {props.children}
        </Errored>
      }
    >
      {(crashed) => (
        <AppLayout titleBar={BaseTitleBar}>
          <AppCrashScreen cause={crashed().cause} />
        </AppLayout>
      )}
    </Show>
  );
};
