import { createContext, type Accessor } from 'solid-js';

import type { InstallStyle } from './world';

/** How installs are shown. */
export interface WorldInstall {
  /** The order the blocks come in. */
  style: InstallStyle;
  /** Whether the cubes and the islands are seen being built. */
  isAnimated: boolean;
  /** `false` while the window is not to be seen: nothing is drawn then. */
  isSeen: boolean;
}

const STILL_INSTALL: WorldInstall = {
  style: 'fall',
  isAnimated: false,
  isSeen: true,
};

/** Installs stand still unless the app says otherwise. */
export const WorldInstallContext = createContext<Accessor<WorldInstall>>(
  () => STILL_INSTALL,
);
