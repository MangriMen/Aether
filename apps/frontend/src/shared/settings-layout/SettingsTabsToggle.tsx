import type { Component } from 'solid-js';

import IconMdiMenu from '~icons/mdi/menu';
import IconMdiMenuOpen from '~icons/mdi/menu-open';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

import {
  SETTINGS_TABS_TOGGLE_ATTRIBUTE,
  useSettingsTabs,
} from './settingsTabsContext';

/** Collapses the tabs of `SettingsTabsColumn` to their icons. It stands over them. */
export const SettingsTabsToggle: Component = () => {
  const [{ t }] = useTranslation();

  const tabs = useSettingsTabs();

  const label = () =>
    tabs.isExpanded() ? t('settings.collapseTabs') : t('settings.expandTabs');

  return (
    <CombinedTooltip
      label={`${label()} (Ctrl+B)`}
      // The title is beside the button, and the first tab under it.
      placement='top'
      as={IconButton}
      size='sm'
      variant='ghost'
      class='h-8 w-10 aspect-auto shrink-0'
      icon={tabs.isExpanded() ? IconMdiMenuOpen : IconMdiMenu}
      aria-label={label()}
      aria-controls={tabs.id}
      aria-expanded={tabs.isExpanded() ? 'true' : 'false'}
      aria-keyshortcuts='Control+B'
      onClick={() => tabs.toggle()}
      {...{ [SETTINGS_TABS_TOGGLE_ATTRIBUTE]: '' }}
    />
  );
};
