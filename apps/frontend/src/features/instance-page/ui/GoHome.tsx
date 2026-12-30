import type { Component } from 'solid-js';

import { useMatch, useNavigate } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { INSTANCE_ROUTE_PATTERNS } from '@/features/instance';

/** Shows nothing and takes the address back to the home page. */
export const GoHome: Component = () => {
  const navigate = useNavigate();
  // While the settings are over the page, their window closes first: going home from under it
  // would leave this page in the history.
  const overSettings = useMatch(
    () => INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS,
  );

  createEffect(
    () => !overSettings(),
    (canLeave) => {
      if (canLeave) {
        void navigate('/', { replace: true });
      }
    },
  );

  return null;
};
