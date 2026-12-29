import type { Component } from 'solid-js';

import { useLocation, useNavigate } from '@solidjs/router';
import IconMdiHomeVariant from '~icons/mdi/home-variant';

import { useTranslation } from '@/shared/i18n';

import { APP_ROUTES } from '../appRoutes';
import { SidebarButton } from './SidebarButton';

export const HomeButton: Component = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [{ t }] = useTranslation();

  return (
    <SidebarButton
      label={t('home.title')}
      isCurrent={location.pathname === APP_ROUTES.HOME}
      onClick={() => void navigate(APP_ROUTES.HOME)}
    >
      <IconMdiHomeVariant />
    </SidebarButton>
  );
};
