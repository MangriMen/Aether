import type { PluginUpdatePreview } from './plugin';

/** Where the launcher installed the plugin from, when the update comes from another place. */
export const getPreviousSource = ({
  status,
}: PluginUpdatePreview['source']): string | undefined =>
  status.type === 'changed' ? status.installedFrom : undefined;
