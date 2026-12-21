import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { useLocation, useNavigate } from '@solidjs/router';
import { Errored, Loading, omit } from 'solid-js';

import { CreateOfflineAccountDialog } from '@/features/account';
import { CreateInstanceDialog } from '@/features/instance-create';
import { logError } from '@/shared/log';

import { APP_ROUTES } from '../appRoutes';
import { AppSidebar } from '../sidebar/AppSidebar';
import { AppErrorBoundary } from './AppErrorBoundary';
import { DelayedPageFallback } from './DelayedPageFallback';

export type MainLayoutProps = ComponentProps<'div'>;

export const MainLayout: Component<MainLayoutProps> = (props) => {
  const others = omit(props, 'children');

  const location = useLocation();
  const navigate = useNavigate();

  let resetBoundary: (() => void) | undefined;

  // Resetting in place would render the broken route again, so go home first: a
  // new route renders new children, which clears the boundary by itself.
  const handleReset = () => {
    if (location.pathname === APP_ROUTES.HOME) {
      resetBoundary?.();
    } else {
      navigate(APP_ROUTES.HOME);
    }
  };

  return (
    <div id='main-layout' class='flex h-full' {...others}>
      {/* Its own boundary: the sidebar waiting on data does not hold the page, and the reverse. */}
      <Loading>
        <AppSidebar
          createInstanceDialog={CreateInstanceDialog}
          createOfflineAccountDialog={CreateOfflineAccountDialog}
        />
      </Loading>
      <div class='size-full overflow-hidden'>
        {/* A render error in a page keeps the sidebar; leaving the route clears it. */}
        <Errored
          fallback={(err, reset) => {
            logError(err());
            resetBoundary = reset;
            return <AppErrorBoundary reset={handleReset} />;
          }}
        >
          {/* Re-armed on every route change: a page still loading shows the fallback
              instead of holding the old page, so a click never looks ignored. */}
          <Loading on={location.pathname} fallback={<DelayedPageFallback />}>
            {props.children}
          </Loading>
        </Errored>
      </div>
    </div>
  );
};
