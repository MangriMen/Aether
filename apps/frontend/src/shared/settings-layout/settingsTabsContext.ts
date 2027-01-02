import type { createCollapsibleList } from '@/shared/ui-kit';

import { createRequiredContext } from '@/shared/utils';

/** What the list of tabs and the button that collapses it share. */
export type SettingsTabsState = ReturnType<typeof createCollapsibleList> & {
  /** Of the list the button controls. */
  id: string;
};

export const [SettingsTabsContext, useSettingsTabs] =
  createRequiredContext<SettingsTabsState>(
    'useSettingsTabs must be used within SettingsTabsProvider',
  );

/** Marks the button: a press on it is not a press outside the list. */
export const SETTINGS_TABS_TOGGLE_ATTRIBUTE = 'data-settings-tabs-toggle';
