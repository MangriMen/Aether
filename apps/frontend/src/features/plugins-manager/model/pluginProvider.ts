import type {
  PluginImportPreviewDto,
  ProviderPluginPreviewDto,
} from '@/platform/bindings/plugin';

export type { PluginProvider, PluginSourceType } from '@/features/plugins';

export type ProviderPluginPreview = ProviderPluginPreviewDto;

/** A local archive as shown before it is imported. */
export type PluginImportPreview = PluginImportPreviewDto;
