import type {
  HostFunctionRiskDto,
  PluginDto,
  PluginUpdateDiffDto,
  PluginUpdatePreviewDto,
} from '@/platform/bindings/plugin';

import { cleanPluginText } from './pluginText';

export type Plugin = PluginDto;

const MAX_LABEL_NAME_LENGTH = 60;

const toLabelName = (name: string) => {
  const chars = Array.from(cleanPluginText(name));

  return chars.length > MAX_LABEL_NAME_LENGTH
    ? `${chars.slice(0, MAX_LABEL_NAME_LENGTH).join('')}…`
    : chars.join('');
};

/**
 * How a question of consent names a plugin. The id stays in sight: the name is whatever the
 * plugin's manifest says, and may copy another's. It is also cut short and stripped of what
 * would reorder or break the sentence, so that it cannot push the id away.
 */
export const getPluginLabel = (
  id: string,
  name: string | undefined,
): string => {
  const shown = toLabelName(name ?? '');

  return shown && shown !== id ? `${shown} (${id})` : id;
};

/** What a plugin can do through a host function it declares that the user is warned about. */
export type HostFunctionRisk = HostFunctionRiskDto;

/** A release of an installed plugin as shown before the update to it. */
export type PluginUpdatePreview = PluginUpdatePreviewDto;

/** What a release asks for against the installed version, as the core compared it. */
export type PluginUpdateDiff = PluginUpdateDiffDto;
