import type { TFunction } from '@/shared/i18n';

import type { PluginSettings } from './pluginSettings';

/** One thing a plugin's settings give it. */
export type PluginAccessEntry = { target: string; mode?: string };

/**
 * The access a plugin's settings give it, beside what its manifest asks for: sites, folders and
 * the programs it runs without asking.
 */
export const getSettingsAccess = (
  settings: PluginSettings | null | undefined,
  t: TFunction,
): PluginAccessEntry[] => [
  ...[...(settings?.allowedHosts ?? []), ...(settings?.localHosts ?? [])].map(
    (target) => ({ target }),
  ),
  ...(settings?.allowedPaths ?? []).map((path) => ({
    target: path.hostPath,
    mode: t(
      path.readOnly ? 'pluginSettings.readOnly' : 'pluginSettings.readWrite',
    ),
  })),
  ...(settings?.commandApprovals ?? []).map((approval) => ({
    target: approval.jar,
    mode: t('plugin.accessRunsProgram'),
  })),
];
