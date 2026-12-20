import type { Plugin } from '@/features/plugins';
import type { TabConfig } from '@/shared/ui-kit';

import { PluginSettingsTab } from '@/features/plugins-settings';

import { PluginCapabilitiesTab } from '../ui/PluginCapabilitiesTab';
import { PluginDescriptionTab } from '../ui/PluginDescriptionTab';

export const PluginDetailsTabs = {
  Description: 'description',
  Capabilities: 'capabilities',
  Settings: 'settings',
} as const;

// A type alias, not an interface: only an alias is assignable to the `data-*` index signature
// of Solid 2's DOM attributes, which the tab components' own props extend.
export type PluginDetailsTabProps = {
  plugin: Plugin;
};

export const PLUGIN_DETAILS_TABS = [
  {
    value: PluginDetailsTabs.Description,
    label: 'description',
    component: PluginDescriptionTab,
  },
  {
    value: PluginDetailsTabs.Capabilities,
    label: 'capabilities',
    component: PluginCapabilitiesTab,
  },
  {
    value: PluginDetailsTabs.Settings,
    label: 'settings',
    component: PluginSettingsTab,
  },
] as const satisfies TabConfig<string, PluginDetailsTabProps>[];
