import { createForm, setErrors } from '@formisch/solid/v2';
import { createSignal, untrack } from 'solid-js';

import { getTranslatedError, showError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import { createIsDisposed } from '@/shared/utils';

import {
  useCreateInstanceGroup,
  useEditInstanceGroup,
} from '../api/instanceGroups';
import {
  GroupFormSchema,
  type GroupFormValues,
} from '../model/groupFormSchema';
import {
  getGroupEdit,
  isGroupNameRefusal,
  type InstanceGroup,
} from '../model/instanceGroup';

/** The name and the members of the dialog of a group, and what saving it sends. */
export const useGroupForm = ({
  group,
  initialInstanceIds,
  isOpen,
  onSaved,
}: {
  /** The group being edited; none makes a new one. Read once. */
  group: InstanceGroup | undefined;
  initialInstanceIds: readonly string[];
  isOpen: () => boolean;
  onSaved: () => void;
}) => {
  const [{ t }] = useTranslation();

  const createGroup = useCreateInstanceGroup();
  const editGroup = useEditInstanceGroup();

  const form = createForm({
    schema: GroupFormSchema,
    initialInput: { name: untrack(() => group?.name) ?? '' },
  });

  // The initial checks only: a later change of the store must not overwrite the user's.
  const [checkedIds, setCheckedIds] = createSignal<ReadonlySet<string>>(
    untrack(() => new Set(group?.instanceIds ?? initialInstanceIds)),
  );

  const toggle = (id: string, isChecked: boolean) => {
    setCheckedIds((ids) => {
      const next = new Set(ids);

      if (isChecked) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  };

  const isPending = () => createGroup.isPending || editGroup.isPending;

  // A closed dialog is removed: what answers after that is no longer its business.
  const isRemoved = createIsDisposed();

  const send = async (name: string) => {
    const checked = untrack(checkedIds);

    if (!group) {
      await createGroup.mutate({ name, instanceIds: [...checked] });
      return;
    }

    const edit = getGroupEdit(group, name, checked);

    if (edit) {
      await editGroup.mutate({ id: group.id, edit });
    }
  };

  const submit = async ({ name }: GroupFormValues) => {
    if (untrack(isPending)) {
      return;
    }

    try {
      await send(name);
    } catch (err) {
      if (!isGroupNameRefusal(err)) {
        return;
      }

      // With the dialog closed there is no field to show it under.
      if (untrack(isOpen)) {
        setErrors(form, {
          path: ['name'],
          errors: [getTranslatedError(err, t)],
        });
      } else {
        showError({
          title: t(group ? 'home.groups.editError' : 'home.groups.createError'),
          err,
          t,
        });
      }

      return;
    }

    if (!isRemoved()) {
      onSaved();
    }
  };

  return { form, checkedIds, toggle, submit, isPending };
};
