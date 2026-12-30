import type { WorldState } from '@/features/world';

import {
  isInstalled,
  isInstallRunning,
  type InstanceInstallStage,
} from './installStage';

/** What the cube of an instance shows; without a stage it is taken to be installed. */
export const getCubeState = (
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
