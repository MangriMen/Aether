import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { instanceKeys } from '@/features/instance';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { invalidateAnew, useAnsweredQuery } from '@/shared/query';

import {
  isGroupNameRefusal,
  type InstanceGroup,
  type InstanceGroupEdit,
} from '../model/instanceGroup';

/** The groups in their order; `undefined` until they are read. */
export const useInstanceGroups = () =>
  useAnsweredQuery(() => ({
    queryKey: instanceKeys.groups(),
    queryFn: instanceCommands.listGroups,
    // Only the home page reads them and waits for them: kept while away.
    gcTime: Infinity,
  }));

/** Reads the groups anew; a command is over only once they are read. */
const useRefreshGroups = () => {
  const queryClient = useQueryClient();

  return () => invalidateAnew(queryClient, { queryKey: instanceKeys.groups() });
};

/** The toast of a failed save; a refusal of the name is shown under its field instead. */
const useReportSaveError = () => {
  const [{ t }] = useTranslation();

  return (
    err: unknown,
    title: 'home.groups.createError' | 'home.groups.editError',
  ) => {
    if (!isGroupNameRefusal(err)) {
      showError({ title: t(title), err, t });
    }
  };
};

export const useCreateInstanceGroup = () => {
  const report = useReportSaveError();
  const refresh = useRefreshGroups();

  return useMutation(() => ({
    mutationFn: ({ name, instanceIds }: Omit<InstanceGroup, 'id'>) =>
      instanceCommands.createGroup(name, instanceIds),
    onSettled: refresh,
    onError: (err) => report(err, 'home.groups.createError'),
  }));
};

export const useEditInstanceGroup = () => {
  const report = useReportSaveError();
  const refresh = useRefreshGroups();

  return useMutation(() => ({
    mutationFn: ({ id, edit }: { id: string; edit: InstanceGroupEdit }) =>
      instanceCommands.editGroup(id, edit),
    onSettled: refresh,
    onError: (err) => report(err, 'home.groups.editError'),
  }));
};

/** Puts a group before another one; `null` is the end. */
export const useMoveInstanceGroup = () => {
  const [{ t }] = useTranslation();
  const refresh = useRefreshGroups();

  return useMutation(() => ({
    mutationFn: ({ id, beforeId }: { id: string; beforeId: string | null }) =>
      instanceCommands.moveGroup(id, beforeId),
    onSettled: refresh,
    onError: (err) => {
      showError({ title: t('home.groups.moveError'), err, t });
    },
  }));
};

export const useRemoveInstanceGroup = () => {
  const [{ t }] = useTranslation();
  const refresh = useRefreshGroups();

  return useMutation(() => ({
    mutationFn: (id: string) => instanceCommands.removeGroup(id),
    onSettled: refresh,
    onError: (err) => {
      showError({ title: t('home.groups.removeError'), err, t });
    },
  }));
};
