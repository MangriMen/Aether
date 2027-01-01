import { flush } from 'solid-js';

import {
  showInstanceGroupDialog,
  useAskToRemoveGroup,
  useMoveInstanceGroup,
  type InstanceGroup,
} from '@/features/instance-groups';

/** Marks the heading of a group with its key: the focus goes there when its control is gone. */
export const GROUP_HEADING_ATTRIBUTE = 'data-group-heading';

/** What the header of a group of the user does, and where the focus goes after it. */
export const useGroupActions = (
  getGrid: () => HTMLElement | undefined,
  getFallback: () => HTMLElement | undefined,
) => {
  const askToRemove = useAskToRemoveGroup();
  const moveGroup = useMoveInstanceGroup();

  const headings = () =>
    [
      ...(getGrid()?.querySelectorAll<HTMLElement>(
        `[${GROUP_HEADING_ATTRIBUTE}]`,
      ) ?? []),
    ].filter((heading) => !heading.closest('[hidden]'));

  const placeOf = ({ id }: InstanceGroup) =>
    headings().findIndex(
      (heading) =>
        heading.getAttribute(GROUP_HEADING_ATTRIBUTE) === `custom:${id}`,
    );

  const edit = (group: InstanceGroup) =>
    showInstanceGroupDialog({
      group,
      // What opened the dialog may be gone: the button of an empty group, or the whole header
      // of a group with nothing left in sight. What is still there takes the focus back.
      onSaved: () => {
        flush();

        const active = document.activeElement;

        // A dialog on its way out still holds the focus, and may have nowhere to give it.
        if (
          active === document.body ||
          active?.closest('[role="dialog"][data-closed]')
        ) {
          (headings()[placeOf(group)] ?? getFallback())?.focus();
        }
      },
    });

  const remove = async (group: InstanceGroup) => {
    const place = placeOf(group);

    if (!(await askToRemove(group))) {
      return;
    }

    flush();
    // The heading that has taken its place is that of the next group.
    (headings()[place] ?? getFallback())?.focus();
  };

  // The menu that was chosen in gives the focus back to its button, which moves with the group.
  const move = async ({ id }: InstanceGroup, beforeId: string | null) => {
    try {
      await moveGroup.mutate({ id, beforeId });
    } catch {
      // Told by the mutation.
    }
  };

  return { edit, remove, move };
};
