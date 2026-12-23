import type { Component } from 'solid-js';

import IconMdiPlus from '~icons/mdi/plus';

import type { IconButtonProps } from '@/shared/ui-kit';

import { URL_DIALOG_IDS, useModalDialogUrl } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

const CreateInstanceButton: Component<IconButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  const { open } = useModalDialogUrl(URL_DIALOG_IDS.createInstance);

  // The tab of a dialog this one opens over must not stay in the URL.
  const handleClick = () => open({ tab: undefined });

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
