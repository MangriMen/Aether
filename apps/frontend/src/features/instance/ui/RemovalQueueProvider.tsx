import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { useRemovalQueue } from '../lib/useRemovalQueue';
import { RemovalQueueContext } from '../model/removalQueueContext';

/** Above the pages: a removal of several goes on while they change. */
export const RemovalQueueProvider: Component<{ children?: JSX.Element }> = (
  props,
) => {
  const queue = useRemovalQueue();

  return (
    <RemovalQueueContext value={queue}>{props.children}</RemovalQueueContext>
  );
};
