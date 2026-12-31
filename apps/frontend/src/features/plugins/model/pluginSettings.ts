import type {
  AllowedPathRejectionDto,
  CommandApprovalDto,
  EditPluginSettingsDto,
  PluginSettingsDto,
  PluginSettingsViewDto,
} from '@/platform/bindings/plugin';

export type PluginSettings = PluginSettingsDto;

export type EditPluginSettings = EditPluginSettingsDto;

/** The saved settings as their screen shows them, with what of them was not agreed to. */
export type PluginSettingsView = PluginSettingsViewDto;

/** A program the user let the plugin run for good. */
export type CommandApproval = CommandApprovalDto;

/** Why a saved folder was not given to the plugin. */
export type AllowedPathRejection = AllowedPathRejectionDto;

export const ALLOWED_PATH_REJECTIONS = [
  'host_not_absolute',
  'host_not_a_folder',
  'host_is_root',
  'host_is_home',
  'plugin_not_absolute',
  'plugin_not_normalized',
  'plugin_is_root',
  'plugin_reserved',
  'host_overlaps_core',
  'host_link_replaceable',
] as const satisfies readonly AllowedPathRejection[];
