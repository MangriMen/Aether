import { createContext, useContext } from 'solid-js';

import type { RemovalTarget } from './removalPlan';

export type RemovalProgress = {
  /** The one being removed, counted from one. */
  current: number;
  total: number;
  isStopping: boolean;
};

export type RemovalQueue = {
  /** Nothing while no removal of several goes on. */
  progress: () => RemovalProgress | undefined;
  /** Waits for its removal: it is not to be launched or removed on its own. */
  isPending: (id: string) => boolean;
  /** Removes one after another; does nothing while a removal goes on. */
  start: (targets: readonly RemovalTarget[]) => void;
  /** Leaves out what has not begun. */
  stop: () => void;
  /**
   * `listener` is called at the end, with the progress still on screen, and what it returns
   * once that is gone. Returns the way to stop listening.
   */
  onEnd: (listener: () => () => void) => () => void;
};

// Idle by default: without the queue nothing waits for a removal.
export const RemovalQueueContext = createContext<RemovalQueue>({
  progress: () => undefined,
  isPending: () => false,
  start: () => {},
  stop: () => {},
  onEnd: () => () => {},
});

export const useRemovalQueueContext = () => useContext(RemovalQueueContext);
