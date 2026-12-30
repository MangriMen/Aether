import type { JSX } from '@solidjs/web';

import {
  isFullMotionAllowed,
  isIslandMotionAllowed,
  useThemeContext,
} from '@/features/appearance';
import {
  isGpuMissing,
  WorldInstallContext,
  WorldMotionContext,
  WorldTurnContext,
} from '@/features/world';
import { useMinimizeObserver } from '@/platform/window';

import { useDocumentHidden } from './useDocumentHidden';

export type WorldMotionFromThemeProps = { children?: JSX.Element };

/**
 * Tells the worlds whether they may move: by the settings, the system, the window and whether
 * there is a GPU to draw them.
 */
export const WorldMotionFromTheme = (props: WorldMotionFromThemeProps) => {
  const [themeContext] = useThemeContext();
  const isMinimized = useMinimizeObserver();
  const isHidden = useDocumentHidden();
  const isSeen = () => !isMinimized() && !isHidden();

  // Without a GPU the worlds stand as if the setting said so, whatever it says.
  const isAllMotion = () =>
    !isGpuMissing() && isFullMotionAllowed(themeContext);

  return (
    <WorldMotionContext
      value={() =>
        !isMinimized() && !isGpuMissing() && isIslandMotionAllowed(themeContext)
      }
    >
      <WorldTurnContext value={() => !isMinimized() && isAllMotion()}>
        <WorldInstallContext
          value={() => ({
            style: themeContext.installStyle,
            // Cubes and islands are built in motion only where all of it was asked for.
            isAnimated: isAllMotion(),
            isSeen: isSeen(),
          })}
        >
          {props.children}
        </WorldInstallContext>
      </WorldTurnContext>
    </WorldMotionContext>
  );
};
