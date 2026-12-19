import type { JSX } from '@solidjs/web';

import { useMaximizeObserver } from './useMaximizeObserver';
import { WindowMaximizedContext } from './window';

export type WindowStateProviderProps = { children?: JSX.Element };

/** Observes the window once for every title bar under it, whichever layout shows it. */
export const WindowStateProvider = (props: WindowStateProviderProps) => {
  const isMaximized = useMaximizeObserver();

  return (
    <WindowMaximizedContext.Provider value={isMaximized}>
      {props.children}
    </WindowMaximizedContext.Provider>
  );
};
