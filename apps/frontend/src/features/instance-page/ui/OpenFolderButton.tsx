import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import IconMdiFolder from '~icons/mdi/folder';
import { type Component, omit } from 'solid-js';

import type { IconButtonProps } from '@/shared/ui-kit';

import { useRevealInExplorer } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type OpenFolderButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, IconButtonProps<T>> & {
    instancePath?: string;
  };

export const OpenFolderButton: Component<OpenFolderButtonProps> = (props) => {
  const others = omit(props, 'instancePath');

  const [{ t }] = useTranslation();

  const { mutateAsync: revealInExplorer } = useRevealInExplorer();

  const handleClick = () => {
    if (!props.instancePath) {
      return;
    }

    revealInExplorer({ path: props.instancePath }).catch(logError);
  };

  return (
    <CombinedTooltip
      label={t('instance.openFolder')}
      as={IconButton}
      size='lg'
      variant='secondary'
      icon={IconMdiFolder}
      onClick={handleClick}
      disabled={!props.instancePath}
      {...others}
    />
  );
};
