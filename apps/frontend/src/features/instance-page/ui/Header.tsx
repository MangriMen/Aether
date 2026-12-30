import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

import {
  getInstanceIconProps,
  INSTANCE_ROUTES,
  InstanceIcon,
  InstanceLaunchTextButton,
  InstanceMetaLine,
  InstanceMoreButton,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import { HeaderName } from './HeaderName';

export type HeaderProps = ComponentProps<'div'> & {
  instance: Instance;
};

export const Header: Component<HeaderProps> = (props) => {
  const others = omit(props, 'instance', 'class');

  const [{ t }] = useTranslation();

  return (
    <div
      class={cn(
        'h-18 [@media(min-height:600px)]:h-21 gap-4 flex shrink-0 items-center',
        props.class,
      )}
      {...others}
    >
      <div class='min-w-0 gap-1 flex flex-1 flex-col'>
        <HeaderName name={props.instance.name} />
        <InstanceMetaLine instance={props.instance} />
      </div>
      <div class='gap-2 flex shrink-0 items-center'>
        <InstanceLaunchTextButton class='h-10 px-4' instance={props.instance} />
        <InstanceMoreButton
          instance={props.instance}
          label={t('common.moreActions')}
          settingsHref={INSTANCE_ROUTES.INSTANCE_SETTINGS(props.instance.id)}
          buttonProps={{ variant: 'secondary', size: 'lg' }}
        />
      </div>
      {/* The place of the island; the picture of the instance stands in until it is drawn. */}
      <InstanceIcon
        class='size-16'
        {...getInstanceIconProps(props.instance)}
        alt=''
      />
    </div>
  );
};
