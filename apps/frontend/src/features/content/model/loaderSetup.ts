import type { Instance } from '@/features/instance';

import { MOD_LOADER_NAMES } from '@/features/minecraft';

/** `Fabric 1.21.4`: what an instance with a loader runs. */
export const loaderSetup = ({
  loader,
  gameVersion,
}: Pick<Instance, 'gameVersion' | 'loader'>): string =>
  `${MOD_LOADER_NAMES[loader]} ${gameVersion}`;
