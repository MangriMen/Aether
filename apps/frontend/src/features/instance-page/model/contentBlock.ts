import {
  isInstalled,
  isInstallRunning,
  type InstanceInstallStage,
} from '@/features/instance';

/** Why content cannot be added to an instance, as a translation key. */
export const getContentBlockKey = (stage: InstanceInstallStage) => {
  if (isInstalled(stage)) {
    return undefined;
  }

  return isInstallRunning(stage)
    ? ('instance.installContentBlocked.installing' as const)
    : ('instance.installContentBlocked.notInstalled' as const);
};
