import { createEffect, createSignal, onCleanup } from 'solid-js';

import type { InstanceMenuProps } from '@/features/instance';

import { logError } from '@/shared/log';

import type { InstanceGroup } from '../model/instanceGroup';

import { useEditInstanceGroup } from '../api/instanceGroups';
import { InstanceGroupsSubmenu } from '../ui/InstanceGroupsSubmenu';
import { showInstanceGroupDialog } from '../ui/showInstanceGroupDialog';

/**
 * The "Groups" submenu of the menu of an instance. The checks are a draft, sent when both the
 * menu and the question before a removal are closed: they live inside the card, which may leave
 * with its group.
 */
export const useInstanceGroupsMenu = (
  getInstanceId: () => string,
  /** What the owner of the menu does on its own part. */
  outer: {
    onNewGroupSaved: () => void;
    onMenuOpenChange: (isOpen: boolean) => void;
    onDialogOpenChange: (isOpen: boolean) => void;
  },
) => {
  const editGroup = useEditInstanceGroup();

  // What was pressed, by the group; the signal only redraws the checks.
  const changes = new Map<string, { was: boolean; is: boolean }>();
  const [drawn, setDrawn] = createSignal(0);
  const redraw = () => setDrawn((count) => count + 1);

  // Of the instance the menu was opened for.
  let instanceId: string | undefined;
  let isUnsent = false;
  let isMenuOpen = false;
  let isDialogOpen = false;
  // "New group…" sends by itself, once the menu has gone: sent at the close, the card could
  // leave with its group and take the dialog that is still to open.
  let isOpeningGroup = false;

  // The checks stay as they are: a closing dropdown is still on screen.
  const send = () => {
    if (!isUnsent || !instanceId) {
      return;
    }

    isUnsent = false;

    for (const [id, { was, is }] of changes) {
      if (was !== is) {
        const edit = {
          addInstanceIds: is ? [instanceId] : [],
          removeInstanceIds: is ? [] : [instanceId],
        };

        // The toast is the mutation's.
        void editGroup.mutate({ id, edit }).catch(logError);
      }
    }
  };

  const sendWhenClosed = () => {
    if (!isMenuOpen && !isDialogOpen && !isOpeningGroup) {
      send();
    }
  };

  // The menu is now of another instance, and may have closed without telling.
  createEffect(getInstanceId, (id, previous) => {
    if (previous !== undefined && id !== previous) {
      send();
    }
  });

  // The page is left. Later: a mutation is not started while its owner is disposed of.
  onCleanup(() => queueMicrotask(send));

  const shownId = () => instanceId ?? getInstanceId();

  const isMember = (group: InstanceGroup) =>
    group.instanceIds.includes(shownId());

  const isChecked = (group: InstanceGroup) => {
    drawn();
    return changes.get(group.id)?.is ?? isMember(group);
  };

  const toggle = (group: InstanceGroup, is: boolean) => {
    const was = changes.get(group.id)?.was ?? isMember(group);

    changes.set(group.id, { was, is });
    isUnsent = true;
    redraw();
  };

  const extraItems: NonNullable<InstanceMenuProps['extraItems']> = (
    afterMenuClosed,
    isDisabled,
  ) => (
    <InstanceGroupsSubmenu
      isChecked={isChecked}
      onToggle={toggle}
      disabled={isDisabled()}
      onNewGroup={() => {
        const id = shownId();
        isOpeningGroup = true;

        afterMenuClosed(() => {
          isOpeningGroup = false;
          send();
          showInstanceGroupDialog({
            initialInstanceIds: [id],
            onSaved: outer.onNewGroupSaved,
          });
        });
      }}
    />
  );

  /** The props of `InstanceMenu`. */
  return {
    extraItems,
    onOpenChange: (isOpen: boolean) => {
      isMenuOpen = isOpen;

      if (isOpen) {
        // Still unsent if reopened before the dialog of "New group…" has come.
        send();
        instanceId = getInstanceId();
        isOpeningGroup = false;
        changes.clear();
        redraw();
      }

      sendWhenClosed();
      outer.onMenuOpenChange(isOpen);
    },
    onRemoveDialogOpenChange: (isOpen: boolean) => {
      isDialogOpen = isOpen;
      sendWhenClosed();
      outer.onDialogOpenChange(isOpen);
    },
  };
};
