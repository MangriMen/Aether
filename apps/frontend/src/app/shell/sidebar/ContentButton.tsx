import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import IconMdiPackage from '~icons/mdi/package-variant';

import { CONTENT_ROUTES } from '@/features/content';
import { useTranslation } from '@/shared/i18n';

import { SidebarButton } from './SidebarButton';

export const ContentButton: Component = () => {
  const navigate = useNavigate();
  const [{ t }] = useTranslation();

  return (
    <SidebarButton
      label={t('content.title')}
      onClick={() => void navigate(CONTENT_ROUTES.CONTENT)}
    >
      <IconMdiPackage />
    </SidebarButton>
  );
};
