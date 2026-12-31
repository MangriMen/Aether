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

/** Marks the button of the menu: the focus comes back to it. */
export const HERO_MENU_ATTRIBUTE = 'data-hero-menu';

export type InstanceHeroActionsProps = {
  instance: Instance;
  onMenuOpenChange: (isOpen: boolean) => void;
  onDialogOpenChange: (isOpen: boolean) => void;
};

export const InstanceHeroActions: Component<InstanceHeroActionsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const navigate = useNavigate();
  const [, { get }] = useRunningInstancesContext();

  // Nothing to play: the page of the instance is where it is put right.
  const isMissing = () =>
    props.instance.installStage === 'not_installed' &&
    !get(props.instance.id)?.isLaunching;

  return (
    // Larger in a window of the usual width, and larger still in a wide one.
    <div class='gap-2 flex items-center [--action-size:--spacing(10)] min-[900px]:[--action-size:--spacing(11)] min-[1500px]:[--action-size:--spacing(13)]'>
      <Show when={!isMissing()}>
        <InstanceLaunchTextButton
          class='h-(--action-size) px-4 min-[900px]:text-base min-[1500px]:text-lg'
          instance={props.instance}
        />
      </Show>
      <Button
        size='sm'
        class='h-(--action-size) px-4'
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
          variant: 'secondary',
          class: 'size-(--action-size)',
          [HERO_MENU_ATTRIBUTE]: '',
        }}
        onOpenChange={props.onMenuOpenChange}
        onRemoveDialogOpenChange={props.onDialogOpenChange}
      />
    </div>
  );
};
