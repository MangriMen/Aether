import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import IconMdiDotsHorizontal from '~icons/mdi/dots-horizontal';
import { Show } from 'solid-js';

import {
  INSTANCE_ROUTES,
  InstanceLaunchTextButton,
  InstanceMenu,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTooltip,
  DropdownMenuTrigger,
  IconButton,
} from '@/shared/ui-kit';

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
    <div class='gap-2 flex items-center'>
      <Show when={!isMissing()}>
        <InstanceLaunchTextButton instance={props.instance} />
      </Show>
      <Button
        size='sm'
        variant={isMissing() ? 'default' : 'secondary'}
        onClick={() => navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id))}
      >
        {t('home.hero.open')}
      </Button>
      <InstanceMenu
        isDropdown
        instance={props.instance}
        onOpenChange={props.onMenuOpenChange}
        onRemoveDialogOpenChange={props.onDialogOpenChange}
      >
        {/* A function: both the trigger and the tooltip take `as`. */}
        <DropdownMenuTrigger
          as={(triggerProps: object) => (
            <CombinedTooltip
              {...triggerProps}
              {...{ [HERO_MENU_ATTRIBUTE]: '' }}
              label={t('home.hero.more')}
              as={IconButton}
              variant='ghost'
              icon={IconMdiDotsHorizontal}
              class='size-8'
            />
          )}
        />
      </InstanceMenu>
    </div>
  );
};
