import type { Component } from 'solid-js';

import { useLocation, useNavigate } from '@solidjs/router';
import IconMdiPackage from '~icons/mdi/package-variant';

import { CONTENT_ROUTES } from '@/features/content';
import { useTranslation } from '@/shared/i18n';

import { SidebarButton } from './SidebarButton';

export const ContentButton: Component = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [{ t }] = useTranslation();

  // The catalog and the pages inside it.
  const isCurrent = () =>
    location.pathname === CONTENT_ROUTES.CONTENT ||
    location.pathname.startsWith(`${CONTENT_ROUTES.CONTENT}/`);

  return (
    <SidebarButton
      label={t('content.title')}
      isCurrent={isCurrent()}
      onClick={() => void navigate(CONTENT_ROUTES.CONTENT)}
    >
      <IconMdiPackage />
    </SidebarButton>
  );
};
