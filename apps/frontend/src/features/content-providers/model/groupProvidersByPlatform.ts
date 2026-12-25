import type { ContentProviderCapabilityMetadata } from '@/features/instance';
import type { CapabilityEntryDto } from '@/platform/bindings/instance';
import type { ProviderIdDto } from '@/platform/bindings/settings';

export interface PlatformProvider {
  providerId: ProviderIdDto;
  name: string;
}

export interface PlatformProviders {
  platform: string;
  providers: PlatformProvider[];
}

export const groupProvidersByPlatform = (
  entries: CapabilityEntryDto<ContentProviderCapabilityMetadata>[],
): PlatformProviders[] => {
  const groups = new Map<string, PlatformProvider[]>();

  for (const { pluginId, capability } of entries) {
    if (!capability.platform) {
      continue;
    }

    const providers = groups.get(capability.platform) ?? [];
    providers.push({
      providerId: { pluginId, capabilityId: capability.id },
      name: `${capability.name} (${pluginId})`,
    });
    groups.set(capability.platform, providers);
  }

  return [...groups].map(([platform, providers]) => ({ platform, providers }));
};
