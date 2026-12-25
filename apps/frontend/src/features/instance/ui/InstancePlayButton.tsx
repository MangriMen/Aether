import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiPlay from '~icons/mdi/play';

import type { IconButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type InstancePlayButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, IconButtonProps<T>> & {
    /** The tooltip, when it has more to say than the action. */
    label?: string;
  };

export const InstancePlayButton: Component<InstancePlayButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={t('instance.launch')}
      as={IconButton}
      variant='success'
      size='lg'
      icon={IconMdiPlay}
      {...props}
    />
  );
};
