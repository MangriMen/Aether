import type { Component } from 'solid-js';

import IconMdiDockLeft from '~icons/mdi/dock-left';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

import { SIDEBAR_ID, useSidebar } from './SidebarProvider';

export const SidebarToggle: Component = () => {
  const [{ t }] = useTranslation();

  const sidebar = useSidebar();

  const label = () =>
    sidebar.isExpanded()
      ? t('navigation.collapseSidebar')
      : t('navigation.expandSidebar');

  return (
    <CombinedTooltip
      label={`${label()} (Ctrl+B)`}
      as={IconButton}
      // Not an `id`: the tooltip keeps that for itself.
      data-sidebar-toggle
      size='sm'
      variant='ghost'
      icon={IconMdiDockLeft}
      aria-label={label()}
      aria-controls={SIDEBAR_ID}
      aria-expanded={sidebar.isExpanded() ? 'true' : 'false'}
      aria-keyshortcuts='Control+B'
      onClick={() => sidebar.toggle()}
    />
  );
};
