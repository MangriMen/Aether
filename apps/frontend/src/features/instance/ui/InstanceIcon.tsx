import { type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Image, type ImageProps } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceIconProps = ImageProps;

export const InstanceIcon: Component<InstanceIconProps> = (props) => {
  const others = omit(props, 'class', 'alt');
  const [{ t }] = useTranslation();

  return (
    <Image
      alt={props.alt ?? t('instance.icon')}
      class={cn('aspect-square min-w-0 shrink-0 overflow-hidden', props.class)}
      imgClass='object-contain'
      {...others}
    />
  );
};
