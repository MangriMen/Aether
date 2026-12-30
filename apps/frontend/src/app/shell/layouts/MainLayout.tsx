import type { Component, ParentProps } from 'solid-js';

import { useLocation, useNavigate } from '@solidjs/router';
import { Errored, Loading } from 'solid-js';

import { logError } from '@/shared/log';

import { APP_ROUTES } from '../appRoutes';
import { AppSidebar } from '../sidebar/AppSidebar';
import { DelayedPageFallback } from './DelayedPageFallback';
import { ErrorFallback } from './ErrorFallback';

export type MainLayoutProps = ParentProps;

export const MainLayout: Component<MainLayoutProps> = (props) => {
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
    <div class='flex h-full'>
      {/* Its own boundary: the sidebar waiting on data does not hold the page, and the reverse. */}
      <Loading>
        <AppSidebar />
      </Loading>
      {/* `isolate`: nothing in a page is drawn over the sidebar, whatever its `z-index`. */}
      <div data-page='' class='isolate size-full overflow-hidden'>
        {/* A render error in a page keeps the sidebar; leaving the route clears it. */}
        <Errored
          fallback={(err, reset) => {
            logError(err());
            resetBoundary = reset;
            return <ErrorFallback reset={handleReset} />;
          }}
        >
          {/* Re-armed per route: a page still loading shows the fallback, not the old page. */}
          <Loading on={location.pathname} fallback={<DelayedPageFallback />}>
            {props.children}
          </Loading>
        </Errored>
      </div>
    </div>
  );
};
