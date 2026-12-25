import type { ModLoaderDto } from '@/platform/bindings/minecraft';

export type ModLoader = ModLoaderDto;

// A record, so that a loader added to the bindings is a type error here until it is named.
export const MOD_LOADER_NAMES: Record<ModLoader, string> = {
  vanilla: 'Vanilla',
  forge: 'Forge',
  fabric: 'Fabric',
  quilt: 'Quilt',
  neoforge: 'NeoForge',
};

export const MOD_LOADERS = Object.keys(
  MOD_LOADER_NAMES,
) as readonly ModLoader[];

export const isModLoader = (value: unknown): value is ModLoader =>
  typeof value === 'string' && MOD_LOADERS.includes(value as ModLoader);
