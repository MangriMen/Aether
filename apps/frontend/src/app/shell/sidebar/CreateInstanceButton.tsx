import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';
import { createSignal } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { CreateInstanceDialog } from '@/features/instance-create';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

const CreateInstanceButton: Component<IconButtonProps> = (props) => {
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
        {...props}
      />
      <CreateInstanceDialog
        open={isCreateInstanceDialogOpen()}
        onOpenChange={setIsCreateInstanceDialogOpen}
      />
    </>
  );
};

export default CreateInstanceButton;
