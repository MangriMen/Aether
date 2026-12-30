import {
  isInstallRunning,
  type InstanceInstallStage,
} from '@/features/instance';

/** Why the settings of an instance do not offer to delete it right now. */
export type RemovalReason = 'running' | 'launching' | 'installing' | 'removing';

export const getRemovalReason = (
  installStage: InstanceInstallStage,
  running:
    | { isLoading: boolean; isRunning: boolean; isLaunching?: boolean }
    | undefined,
): RemovalReason | undefined => {
  if (running?.isRunning) {
    return 'running';
  }

  // Before the install: a launch may install what it needs.
  if (running?.isLaunching) {
    return 'launching';
  }

  if (isInstallRunning(installStage)) {
    return 'installing';
  }

  return running?.isLoading ? 'removing' : undefined;
};
