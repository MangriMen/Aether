import type { JSX } from '@solidjs/web';

import { isIslandMotionAllowed, useThemeContext } from '@/features/appearance';
import { WorldMotionContext } from '@/features/world';
import { useMinimizeObserver } from '@/platform/window';

export type WorldMotionFromThemeProps = { children?: JSX.Element };

/** Tells the worlds whether they may move: by the settings, the system and the window. */
export const WorldMotionFromTheme = (props: WorldMotionFromThemeProps) => {
  const [themeContext] = useThemeContext();
  const isMinimized = useMinimizeObserver();

  return (
    <WorldMotionContext
      value={() => !isMinimized() && isIslandMotionAllowed(themeContext)}
    >
      {props.children}
    </WorldMotionContext>
  );
};
