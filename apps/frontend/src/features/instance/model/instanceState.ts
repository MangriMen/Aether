import {
  isInstalled,
  isInstallRunning,
  type InstanceInstallStage,
} from './installStage';

export type InstanceState =
  | 'installing'
  | 'launching'
  | 'running'
  | 'notInstalled';

/** What an instance is busy with or misses; nothing for one that is ready and idle. */
export const getInstanceState = (
  installStage: InstanceInstallStage,
  running: { isRunning: boolean; isLaunching?: boolean } | undefined,
): InstanceState | undefined => {
  // A launch may start an install: that is what goes on then.
  if (isInstallRunning(installStage)) {
    return 'installing';
  }

  if (running?.isRunning) {
    return 'running';
  }

  if (running?.isLaunching) {
    return 'launching';
  }

  return isInstalled(installStage) ? undefined : 'notInstalled';
};
