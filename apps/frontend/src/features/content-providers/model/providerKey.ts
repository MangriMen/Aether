import type { ProviderIdDto } from '@/platform/bindings/settings';

/** Identifies a provider among the options of a select. Never parsed back. */
export const providerKey = ({ pluginId, capabilityId }: ProviderIdDto) =>
  `${pluginId}#${capabilityId}`;
