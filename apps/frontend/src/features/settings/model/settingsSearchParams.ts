import type { SettingsTab } from './settingsTabs';

/** The value of `?modal=` that opens the settings. */
export const SETTINGS_MODAL = 'settings';

export interface SettingsSearchParams {
  modal?: typeof SETTINGS_MODAL;
  tab?: SettingsTab;
}
