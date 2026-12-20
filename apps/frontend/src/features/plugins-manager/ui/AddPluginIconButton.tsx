import type { Component } from 'solid-js';

import IconMdiWebPlus from '~icons/mdi/web-plus';

import type { KobalteDomProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type AddPluginIconButtonProps = KobalteDomProps<'button'>;

export const AddPluginIconButton: Component<AddPluginIconButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={t('plugins.addPlugin')}
      as={IconButton}
      variant='secondary'
      icon={IconMdiWebPlus}
      {...props}
    />
  );
};
