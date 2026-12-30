import type { Component } from 'solid-js';

import IconMdiDeleteOutline from '~icons/mdi/delete-outline';
import { createSignal, createUniqueId, Show } from 'solid-js';

import { InstanceRemoveDialog, type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry, SettingsGroup } from '@/shared/settings-layout';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useInstanceRemoval } from '../lib/useInstanceRemoval';

export type RemoveInstanceGroupProps = { instance: Instance; class?: string };

/** The deletion of the instance, with the reason when it cannot be asked for. */
export const RemoveInstanceGroup: Component<RemoveInstanceGroupProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const removal = useInstanceRemoval(() => props.instance);
  const reasonId = createUniqueId();

  const [button, setButton] = createSignal<HTMLButtonElement>();

  // The question has no trigger, so the focus would fall to the page. A button that is now
  // disabled takes none: the window around it does.
  const returnFocus = (event: Event) => {
    event.preventDefault();

    const trigger = button();

    (trigger?.disabled
      ? trigger.closest<HTMLElement>('[role="dialog"]')
      : trigger
    )?.focus();
  };

  return (
    <SettingsGroup class={cn('shrink-0', props.class)}>
      <SettingsEntry
        title={t('instance.instanceSettings.removeTitle')}
        description={
          <>
            {t('instance.instanceSettings.removeDescription')}
            <Show when={removal.reason()}>
              {(reason) => (
                <span id={reasonId} class='block text-warning-soft-foreground'>
                  {t(`instance.instanceSettings.removeBlocked.${reason()}`)}
                </span>
              )}
            </Show>
          </>
        }
      >
        <Button
          ref={setButton}
          variant='destructive'
          size='sm'
          leadingIcon={IconMdiDeleteOutline}
          disabled={!!removal.reason()}
          aria-describedby={removal.reason() ? reasonId : undefined}
          onClick={() => removal.setIsAsking(true)}
        >
          {t('common.remove')}
        </Button>
      </SettingsEntry>
      <InstanceRemoveDialog
        instance={props.instance}
        open={removal.isAsking()}
        onOpenChange={removal.setIsAsking}
        onConfirm={removal.confirm}
        onCloseAutoFocus={returnFocus}
      />
    </SettingsGroup>
  );
};
