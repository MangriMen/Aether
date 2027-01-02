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
import { useInstanceGroupsMenu } from '@/features/instance-groups';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import { HERO_PLACE } from '../model/selection';
import { useCardSelection } from '../model/selectionContext';
import { InstanceSelectMenuItem } from './InstanceSelectMenuItem';

/** Marks the button of the menu: the focus comes back to it. */
export const HERO_MENU_ATTRIBUTE = 'data-hero-menu';

export type InstanceHeroActionsProps = {
  instance: Instance;
  onMenuOpenChange: (isOpen: boolean) => void;
  onDialogOpenChange: (isOpen: boolean) => void;
  /** Not with only a few instances: no groups are on the page. */
  hasGroupsMenu?: boolean;
  /** A group was created from the menu of the block. */
  onNewGroupSaved?: () => void;
};

export const InstanceHeroActions: Component<InstanceHeroActionsProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const navigate = useNavigate();
  const [, { get }] = useRunningInstancesContext();
  const selection = useCardSelection();

  const groupsMenu = useInstanceGroupsMenu(() => props.instance.id, {
    onNewGroupSaved: () => props.onNewGroupSaved?.(),
    onMenuOpenChange: (isOpen) => props.onMenuOpenChange(isOpen),
    onDialogOpenChange: (isOpen) => props.onDialogOpenChange(isOpen),
  });

  // Nothing to play: the page of the instance is where it is put right.
  const isMissing = () =>
    props.instance.installStage === 'not_installed' &&
    !get(props.instance.id)?.isLaunching;

  return (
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
        onOpenChange={groupsMenu.onOpenChange}
        onRemoveDialogOpenChange={groupsMenu.onRemoveDialogOpenChange}
        extraItems={
          props.hasGroupsMenu
            ? (afterMenuClosed, isDisabled) => (
                <>
                  <Show when={selection.isOnScreen(props.instance)}>
                    <InstanceSelectMenuItem
                      instance={props.instance}
                      place={HERO_PLACE}
                      afterMenuClosed={afterMenuClosed}
                      disabled={isDisabled()}
                    />
                  </Show>
                  {groupsMenu.extraItems(afterMenuClosed, isDisabled)}
                </>
              )
            : undefined
        }
      />
    </div>
  );
};
