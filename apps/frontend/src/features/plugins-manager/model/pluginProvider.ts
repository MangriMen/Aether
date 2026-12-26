import type {
  PluginImportPreviewDto,
  PluginInstallPreviewDto,
} from '@/platform/bindings/plugin';

export type { PluginProvider, PluginSourceType } from '@/features/plugins';

/** A provider's release as shown before it is installed. */
export type ProviderPluginPreview = PluginInstallPreviewDto;

/** A local archive as shown before it is imported. */
export type PluginImportPreview = PluginImportPreviewDto;
