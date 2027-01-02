import type { ModLoaderDto } from '@/platform/bindings/minecraft';

export type ModLoader = ModLoaderDto;

// A record, so that a loader added to the bindings is a type error here until it is named.
// The order of the keys is the order in which the loaders are offered and grouped.
export const MOD_LOADER_NAMES: Record<ModLoader, string> = {
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt',
};

export const MOD_LOADERS = Object.keys(
  MOD_LOADER_NAMES,
) as readonly ModLoader[];

export const isModLoader = (value: unknown): value is ModLoader =>
  typeof value === 'string' && MOD_LOADERS.includes(value as ModLoader);
