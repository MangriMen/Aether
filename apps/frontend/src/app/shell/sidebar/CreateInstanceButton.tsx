import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';

import type { IconButtonProps } from '@/shared/ui-kit';

import { CreateInstanceDialog } from '@/features/instance-create';
import { showDialog } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

const CreateInstanceButton: Component<IconButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  const handleClick = () => showDialog('createInstance', CreateInstanceDialog);

  return (
    <CombinedTooltip
      label={t('common.createInstance')}
      placement='right'
      as={IconButton}
      size='lg'
      onClick={handleClick}
      icon={IconMdiPlus}
      {...props}
    />
  );
};

export default CreateInstanceButton;
