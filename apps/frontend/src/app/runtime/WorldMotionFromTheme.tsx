import type { JSX } from '@solidjs/web';

import {
  isIslandMotionAllowed,
  isIslandTurnAllowed,
  isMotionForbidden,
  useThemeContext,
} from '@/features/appearance';
import {
  WorldInstallContext,
  WorldMotionContext,
  WorldTurnContext,
} from '@/features/world';
import { useMinimizeObserver } from '@/platform/window';

import { useDocumentHidden } from './useDocumentHidden';

export type WorldMotionFromThemeProps = { children?: JSX.Element };

/** Tells the worlds whether they may move: by the settings, the system and the window. */
export const WorldMotionFromTheme = (props: WorldMotionFromThemeProps) => {
  const [themeContext] = useThemeContext();
  const isMinimized = useMinimizeObserver();
  const isHidden = useDocumentHidden();
  const isSeen = () => !isMinimized() && !isHidden();

  return (
    <WorldMotionContext
      value={() => !isMinimized() && isIslandMotionAllowed(themeContext)}
    >
      <WorldTurnContext
        value={() => !isMinimized() && isIslandTurnAllowed(themeContext)}
      >
        <WorldInstallContext
          value={() => ({
            style: themeContext.installStyle,
            isCubeAnimated: !isMotionForbidden(themeContext),
            // The island is built in motion only where all of its motion was asked for.
            isIslandAnimated: isIslandTurnAllowed(themeContext),
            isSeen: isSeen(),
          })}
        >
          {props.children}
        </WorldInstallContext>
      </WorldTurnContext>
    </WorldMotionContext>
  );
};
