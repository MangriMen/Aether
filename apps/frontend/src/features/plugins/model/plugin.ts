import type {
  HostFunctionRiskDto,
  PluginDto,
  PluginUpdateDiffDto,
  PluginUpdatePreviewDto,
} from '@/platform/bindings/plugin';

export type Plugin = PluginDto;

const MAX_LABEL_NAME_LENGTH = 60;

/** Control characters, bidi marks and other invisible formatting, line separators, spaces. */
const UNSAFE_OR_SPACE = /[\p{Cc}\p{Cf}\p{Z}]+/gu;

const toLabelName = (name: string) => {
  const chars = Array.from(name.replace(UNSAFE_OR_SPACE, ' ').trim());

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
