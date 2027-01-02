import { createUniqueId, type ParentComponent } from 'solid-js';

import { createCollapsibleList } from '@/shared/ui-kit';

import { SettingsTabsContext } from './settingsTabsContext';

export const SETTINGS_TABS_EXPANDED_KEY = 'settings.tabs.expanded';

/**
 * Holds what `SettingsTabsToggle` in the header of a settings dialog and `SettingsTabsColumn`
 * under it share. Put it inside the dialog: the list over the pane then closes with it.
 */
export const SettingsTabsProvider: ParentComponent = (props) => {
  const id = createUniqueId();
  const list = createCollapsibleList({
    storageKey: SETTINGS_TABS_EXPANDED_KEY,
    isExpandedByDefault: () => true,
  });

  return (
    <SettingsTabsContext value={{ ...list, id }}>
      {props.children}
    </SettingsTabsContext>
  );
};
