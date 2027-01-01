import type { Accessor } from 'solid-js';

import { createRequiredContext } from '@/shared/utils';

export type SettingsTabsState = {
  isExpanded: Accessor<boolean>;
  /** For a choice made in the list: it has nothing more to do over the pane. */
  dismiss: () => void;
};

export const [SettingsTabsContext, useSettingsTabs] =
  createRequiredContext<SettingsTabsState>(
    'useSettingsTabs must be used within SettingsTabsColumn',
  );
