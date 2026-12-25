import type { Option } from '@/shared/ui-kit';

import {
  MOD_LOADER_NAMES,
  MOD_LOADERS,
  type ModLoader,
} from '@/features/minecraft';

export const LOADERS: Option<ModLoader>[] = MOD_LOADERS.map((value) => ({
  name: MOD_LOADER_NAMES[value],
  value,
}));

export const LOADER_VERSION_TYPES = [
  {
    name: 'Stable',
    value: 'stable',
  },
  {
    name: 'Latest',
    value: 'latest',
  },
  {
    name: 'Other',
    value: 'other',
  },
] as const satisfies Option<string>[];
