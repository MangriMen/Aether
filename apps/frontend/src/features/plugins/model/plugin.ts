import type {
  HostFunctionRiskDto,
  PluginDto,
  PluginUpdateDiffDto,
  PluginUpdatePreviewDto,
} from '@/platform/bindings/plugin';

export type Plugin = PluginDto;

/**
 * How a question of consent names a plugin. The id stays in sight: the name is whatever the
 * plugin's manifest says, and may copy another's.
 */
export const getPluginLabel = (id: string, name: string | undefined): string =>
  name && name !== id ? `${name} (${id})` : id;

/** What a plugin can do through a host function it declares that the user is warned about. */
export type HostFunctionRisk = HostFunctionRiskDto;

/** A release of an installed plugin as shown before the update to it. */
export type PluginUpdatePreview = PluginUpdatePreviewDto;

/** What a release asks for against the installed version, as the core compared it. */
export type PluginUpdateDiff = PluginUpdateDiffDto;
