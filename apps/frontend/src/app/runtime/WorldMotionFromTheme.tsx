import type { JSX } from '@solidjs/web';

import { isIslandMotionAllowed, useThemeContext } from '@/features/appearance';
import { WorldMotionContext } from '@/features/world';

export type WorldMotionFromThemeProps = { children?: JSX.Element };

/** Tells the worlds whether they may move, by the settings and the system. */
export const WorldMotionFromTheme = (props: WorldMotionFromThemeProps) => {
  const [themeContext] = useThemeContext();

  return (
    <WorldMotionContext value={() => isIslandMotionAllowed(themeContext)}>
      {props.children}
    </WorldMotionContext>
  );
};
