import type { Component } from 'solid-js';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import { For, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  returnFocus,
  showToast,
} from '@/shared/ui-kit';
import { createIsDisposed } from '@/shared/utils';

import type { InstanceGroup } from '../model/instanceGroup';

import { useEditInstanceGroup, useInstanceGroups } from '../api/instanceGroups';
import { InstanceGroupName } from './InstanceGroupName';
import { showInstanceGroupDialog } from './showInstanceGroupDialog';

export type AddToGroupButtonProps = {
  /** What is put into a group; with none the button is off. */
  instanceIds: readonly string[];
  /** They are in a group of the user now. */
  onAdded: () => void;
  /** They went into a new group, made in its dialog. */
  onNewGroupSaved: () => void;
};

/** "Add to group" of several instances: one of the groups of the user, or a new one. */
export const AddToGroupButton: Component<AddToGroupButtonProps> = (props) => {
  const [{ t }] = useTranslation();
  const groups = useInstanceGroups();
  const editGroup = useEditInstanceGroup();
  const isRemoved = createIsDisposed();

  // A menu that is not modal leaves the focus nowhere as it goes.
  let trigger: HTMLButtonElement | undefined;
  const focusTrigger = () => trigger && returnFocus(trigger);

  const addTo = (group: InstanceGroup) => {
    focusTrigger();

    const ids = [...props.instanceIds];
    const added = ids.filter((id) => !group.instanceIds.includes(id)).length;

    void editGroup
      .mutate({
        id: group.id,
        edit: { addInstanceIds: ids, removeInstanceIds: [] },
      })
      .then(() => {
        showToast({
          title:
            added > 0
              ? t('home.selection.added', { group: group.name, added })
              : t('home.selection.alreadyInGroup', { group: group.name }),
          variant: 'success',
        });

        // Removed with the selection: there is nothing left to end.
        if (!isRemoved()) {
          props.onAdded();
        }
      })
      // The toast is the mutation's.
      .catch(logError);
  };

  // The button has the focus first: the dialog gives it back there.
  const openNewGroup = () => {
    focusTrigger();
    showInstanceGroupDialog({
      initialInstanceIds: [...props.instanceIds],
      onSaved: props.onNewGroupSaved,
    });
  };

  return (
    // Not modal, as the other menus over the list: the page scrolls.
    <DropdownMenu modal={false} placement='top'>
      <DropdownMenuTrigger<typeof Button>
        ref={(element: HTMLButtonElement) => (trigger = element)}
        as={Button}
        variant='ghost'
        size='sm'
        trailingIcon={IconMdiChevronDown}
        disabled={props.instanceIds.length === 0}
      >
        {t('home.selection.addToGroup')}
      </DropdownMenuTrigger>
      {/* Later: an open menu takes the focus back. */}
      <DropdownMenuContent
        // Over the toasts (`z-100`): they stand just above the bar, where this menu opens.
        class='z-110 max-w-72'
        onEscapeKeyDown={() => setTimeout(focusTrigger)}
      >
        <For each={groups.data()}>
          {(group) => (
            <DropdownMenuItem onSelect={() => setTimeout(() => addTo(group))}>
              <InstanceGroupName name={group.name} />
            </DropdownMenuItem>
          )}
        </For>
        <Show when={groups.data()?.length}>
          <DropdownMenuSeparator />
        </Show>
        <DropdownMenuItem onSelect={() => setTimeout(openNewGroup)}>
          {t('home.arrange.groups.new')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
