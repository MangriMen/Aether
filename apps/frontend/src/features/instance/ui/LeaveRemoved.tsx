import type { Component } from 'solid-js';

import { useMatch } from '@solidjs/router';
import { createEffect } from 'solid-js';

import { useLeaveRemovedInstance } from '../lib/useLeaveRemovedInstance';
import { INSTANCE_ROUTE_PATTERNS } from '../model/instanceRoutes';

/** `toHome`: the instance was on screen until now. */
export type LeaveRemovedProps = { toHome: boolean };

/** Shows nothing and takes the address away from a deleted instance. */
export const LeaveRemoved: Component<LeaveRemovedProps> = (props) => {
  const leave = useLeaveRemovedInstance();
  // While the settings are over the page, their window closes first: leaving from under it
  // would keep this page as the current entry.
  const overSettings = useMatch(
    () => INSTANCE_ROUTE_PATTERNS.INSTANCE_SETTINGS,
  );

  createEffect(
    () => ({ canLeave: !overSettings(), toHome: props.toHome }),
    ({ canLeave, toHome }) => {
      if (canLeave) {
        leave(toHome);
      }
    },
  );

  return null;
};
