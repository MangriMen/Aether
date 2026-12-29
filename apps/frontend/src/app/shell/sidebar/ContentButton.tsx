import type { Component } from 'solid-js';

import { useMatch, useNavigate } from '@solidjs/router';
import IconMdiPackage from '~icons/mdi/package-variant';

import { CONTENT_ROUTES } from '@/features/content';
import { useTranslation } from '@/shared/i18n';

import { SidebarButton } from './SidebarButton';

export const ContentButton: Component = () => {
  const navigate = useNavigate();
  const [{ t }] = useTranslation();

  // The catalog and the pages inside it.
  const match = useMatch(() => `${CONTENT_ROUTES.CONTENT}/*rest`);

  return (
    <SidebarButton
      label={t('content.title')}
      isCurrent={!!match()}
      onClick={() => void navigate(CONTENT_ROUTES.CONTENT)}
    >
      <IconMdiPackage />
    </SidebarButton>
  );
};
