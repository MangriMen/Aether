import type { WorldState } from '@/features/world';

import {
  isInstalled,
  isInstallRunning,
  type InstanceInstallStage,
} from './installStage';

/** What the world of an instance shows; without a stage it is taken to be installed. */
export const getWorldState = (
  installStage: InstanceInstallStage | undefined,
  isBroken: boolean,
): WorldState => {
  if (isBroken) {
    return 'broken';
  }

  if (!installStage || isInstalled(installStage)) {
    return 'ready';
  }

  return isInstallRunning(installStage) ? 'installing' : 'absent';
};
