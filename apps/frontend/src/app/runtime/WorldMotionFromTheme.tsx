import type { JSX } from '@solidjs/web';

import {
  isFullMotionAllowed,
  isIslandMotionAllowed,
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
        value={() => !isMinimized() && isFullMotionAllowed(themeContext)}
      >
        <WorldInstallContext
          value={() => ({
            style: themeContext.installStyle,
            // Cubes and islands are built in motion only where all of it was asked for.
            isAnimated: isFullMotionAllowed(themeContext),
            isSeen: isSeen(),
          })}
        >
          {props.children}
        </WorldInstallContext>
      </WorldTurnContext>
    </WorldMotionContext>
  );
};
