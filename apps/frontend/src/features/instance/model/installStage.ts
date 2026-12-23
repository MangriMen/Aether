import type { InstanceInstallStageDto } from '@/platform/bindings/instance';

export type InstanceInstallStage = InstanceInstallStageDto;

export const isInstalled = (stage: InstanceInstallStage): boolean =>
  stage === 'installed';

/** An install of the game or of the pack is under way. */
export const isInstallRunning = (stage: InstanceInstallStage): boolean =>
  stage === 'installing' || stage === 'pack_installing';
