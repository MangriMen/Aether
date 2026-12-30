import type { ComponentProps } from '@solidjs/web';

import IconMdiGamepadSquare from '~icons/mdi/gamepad-square';
import { type Component, omit } from 'solid-js';

import { MOD_LOADER_NAMES, type ModLoader } from '@/features/minecraft';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type InstanceGameVersionProps = ComponentProps<'div'> & {
  loader: ModLoader;
  gameVersion: string;
};

export const InstanceGameVersion: Component<InstanceGameVersionProps> = (
  props,
) => {
  const others = omit(props, 'loader', 'gameVersion', 'class');

  const [{ t }] = useTranslation();

  return (
    <CombinedTooltip
      label={t('common.gameVersion')}
      as='span'
      class={cn('gap-1 inline-flex max-w-max items-center', props.class)}
      {...others}
    >
      <IconMdiGamepadSquare />
      {MOD_LOADER_NAMES[props.loader]} {props.gameVersion}
    </CombinedTooltip>
  );
};
