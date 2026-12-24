import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import IconMdiHomeVariant from '~icons/mdi/home-variant';

import { useTranslation } from '@/shared/i18n';

import { APP_ROUTES } from '../appRoutes';
import { SidebarButton } from './SidebarButton';

export const HomeButton: Component = () => {
  const navigate = useNavigate();
  const [{ t }] = useTranslation();

  return (
    <SidebarButton
      label={t('home.title')}
      onClick={() => void navigate(APP_ROUTES.HOME)}
    >
      <IconMdiHomeVariant />
    </SidebarButton>
  );
};
