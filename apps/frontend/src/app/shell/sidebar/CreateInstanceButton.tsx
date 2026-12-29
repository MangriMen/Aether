import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';

import { CREATE_INSTANCE_MODAL } from '@/features/instance-create';
import { useModalDialogUrl } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import { SidebarButton } from './SidebarButton';

export const CreateInstanceButton: Component = () => {
  const [{ t }] = useTranslation();

  const { open } = useModalDialogUrl(CREATE_INSTANCE_MODAL);

  return (
    <SidebarButton
      label={t('common.createInstance')}
      // Grey: a screen has one main button, and it is not this one.
      variant='secondary'
      // The tab of a dialog this one opens over must not stay in the URL.
      onClick={() => open({ tab: undefined })}
    >
      <IconMdiPlus />
    </SidebarButton>
  );
};
