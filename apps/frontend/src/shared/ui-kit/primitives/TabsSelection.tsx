import { useTabsContext } from '@kobalte/core/tabs';

import { SelectionStripe } from './SelectionStripe';

/**
 * The accent stripe of the selected tab. Not Kobalte's `Indicator`: that one watches only the
 * selected tab, so it stays behind when a tab is added before it, and it slides in from the
 * first tab when it appears.
 */
export const TabsSelection = () => {
  const tabs = useTabsContext();

  return (
    <SelectionStripe
      item={tabs.selectedTab()}
      isVertical={tabs.orientation() === 'vertical'}
      // A tab added or removed before the selected one moves it without resizing it
      revision={tabs.listState().collection()}
    />
  );
};
