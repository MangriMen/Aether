import type { ComponentProps } from '@solidjs/web';

import { useNavigate } from '@solidjs/router';
import IconMdiArrowLeft from '~icons/mdi/arrow-left';
import { type Component, omit } from 'solid-js';

import type { Instance } from '@/features/instance';

import {
  getInstanceIconProps,
  InstanceHeaderInfo,
  InstanceIcon,
  INSTANCE_ROUTES,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type ContentPageInstanceInfoProps = ComponentProps<'div'> & {
  instance?: Instance;
};

export const ContentPageInstanceInfo: Component<
  ContentPageInstanceInfoProps
> = (props) => {
  const others = omit(props, 'instance', 'class');

  const navigate = useNavigate();

  const [{ t }] = useTranslation();

  const handleBackToInstance = () => {
    if (!props.instance?.id) {
      return;
    }

    navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id));
  };

  return (
    <div class={cn('gap-3 flex', props.class)} {...others}>
      <InstanceIcon {...getInstanceIconProps(props.instance)} />
      <InstanceHeaderInfo instance={props.instance} showTimePlayed={false} />
      <div class='ml-auto flex items-center'>
        <Button
          class='ml-auto min-w-max'
          leadingIcon={IconMdiArrowLeft}
          variant='secondary'
          onClick={handleBackToInstance}
          loading={!props.instance}
        >
          {t('content.backToInstance')}
        </Button>
      </div>
    </div>
  );
};
