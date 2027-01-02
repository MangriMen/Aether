import type { Component } from 'solid-js';

import IconMdiAlertCircle from '~icons/mdi/alert-circle';
import { createSignal, Show } from 'solid-js';

import {
  BrokenInstanceExplanation,
  BrokenInstanceRemoveDialog,
  InstanceIsland,
  useBrokenInstanceActions,
  useLeaveRemovedInstance,
  type BrokenInstance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

export type BrokenInstanceViewProps = {
  instance: BrokenInstance;
};

/** The page of a damaged instance: it has nothing to show of it but what happened. */
export const BrokenInstanceView: Component<BrokenInstanceViewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const leave = useLeaveRemovedInstance();
  const actions = useBrokenInstanceActions(
    () => props.instance,
    () => leave(true),
  );

  const [removeButton, setRemoveButton] = createSignal<HTMLButtonElement>();

  // The question has no trigger, so the focus would fall to the page.
  const returnFocus = (event: Event) => {
    event.preventDefault();
    removeButton()?.focus();
  };

  return (
    <div class='page-end min-h-0 flex grow flex-col overflow-y-auto'>
      <div class='max-w-md gap-4 m-auto flex w-full flex-col'>
        <div class='gap-4 flex items-center'>
          <InstanceIsland
            class='h-16'
            id={props.instance.id}
            cubeSeed={props.instance.cubeSeed}
            isBroken
          />
          <div class='min-w-0 flex flex-col'>
            <h1 class='text-xl font-semibold wrap-break-word'>
              {props.instance.id}
            </h1>
            <span class='gap-1 text-sm text-muted-foreground flex items-center'>
              <IconMdiAlertCircle
                class='text-destructive-soft-foreground size-4'
                aria-hidden='true'
              />
              {t('instance.broken.label')}
            </span>
          </div>
        </div>
        <BrokenInstanceExplanation instance={props.instance} />
        <div class='gap-2 flex flex-wrap'>
          <Show when={!isNil(props.instance.dir)}>
            <Button variant='secondary' onClick={actions.openFolder}>
              {t('instance.openFolder')}
            </Button>
          </Show>
          <Button
            ref={setRemoveButton}
            variant='destructive'
            onClick={() => actions.setIsAsking(true)}
          >
            {t('common.remove')}
          </Button>
        </div>
      </div>
      <BrokenInstanceRemoveDialog
        instance={props.instance}
        open={actions.isAsking()}
        onOpenChange={actions.setIsAsking}
        onConfirm={actions.remove}
        onCloseAutoFocus={returnFocus}
      />
    </div>
  );
};
