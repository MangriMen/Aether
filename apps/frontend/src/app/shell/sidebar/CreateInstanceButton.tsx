import type { DialogRootProps } from '@kobalte/core/dialog';
import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';
import { createSignal, splitProps } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type CreateInstanceButtonProps = IconButtonProps & {
  createInstanceDialog: Component<ComponentProps<'div'> & DialogRootProps>;
};

const CreateInstanceButton: Component<CreateInstanceButtonProps> = (props) => {
  const [local, others] = splitProps(props, ['createInstanceDialog']);
  const [{ t }] = useTranslation();

  const [isCreateInstanceDialogOpen, setIsCreateInstanceDialogOpen] =
    createSignal(false);

  const handleClick = () => setIsCreateInstanceDialogOpen(true);

  return (
    <>
      <CombinedTooltip
        label={t('common.createInstance')}
        placement='right'
        as={IconButton}
        size='lg'
        onClick={handleClick}
        icon={IconMdiPlus}
        {...others}
      />
      <local.createInstanceDialog
        open={isCreateInstanceDialogOpen()}
        onOpenChange={setIsCreateInstanceDialogOpen}
      />
    </>
  );
};

export default CreateInstanceButton;
