import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { Show } from 'solid-js';

import {
  INSTANCE_ROUTES,
  InstanceLaunchTextButton,
  InstanceMoreButton,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

/** Marks the button of the menu: the focus comes back to it. */
export const HERO_MENU_ATTRIBUTE = 'data-hero-menu';

export type InstanceHeroActionsProps = {
  instance: Instance;
  onMenuOpenChange: (isOpen: boolean) => void;
  onDialogOpenChange: (isOpen: boolean) => void;
};

export const InstanceHeroActions: Component<
  InstanceHeroActionsProps & {
    /** Larger buttons, and larger still in a wider window. */
    isEnlarged?: boolean;
  }
> = (props) => {
  const [{ t }] = useTranslation();
  const navigate = useNavigate();
  const [, { get }] = useRunningInstancesContext();

  // Nothing to play: the page of the instance is where it is put right.
  const isMissing = () =>
    props.instance.installStage === 'not_installed' &&
    !get(props.instance.id)?.isLaunching;

  return (
    <div
      class={cn('gap-2 flex items-center', {
        '[--action-size:--spacing(10)] min-[900px]:[--action-size:--spacing(11)] min-[1500px]:[--action-size:--spacing(13)]':
          props.isEnlarged,
      })}
    >
      <Show when={!isMissing()}>
        <InstanceLaunchTextButton
          class={cn({
            'h-(--action-size) px-4 min-[900px]:text-base min-[1500px]:text-lg':
              props.isEnlarged,
          })}
          instance={props.instance}
        />
      </Show>
      <Button
        size='sm'
        class={cn({ 'h-(--action-size) px-4': props.isEnlarged })}
        variant={isMissing() ? 'default' : 'secondary'}
        onClick={() => navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id))}
      >
        {t('home.hero.open')}
      </Button>
      <InstanceMoreButton
        hasNoLaunch
        instance={props.instance}
        label={t('home.hero.more')}
        buttonProps={{
          variant: props.isEnlarged ? 'secondary' : 'ghost',
          class: props.isEnlarged ? 'size-(--action-size)' : 'size-8',
          [HERO_MENU_ATTRIBUTE]: '',
        }}
        onOpenChange={props.onMenuOpenChange}
        onRemoveDialogOpenChange={props.onDialogOpenChange}
      />
    </div>
  );
};
