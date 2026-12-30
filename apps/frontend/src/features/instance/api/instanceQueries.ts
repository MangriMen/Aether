import { useMutation, useQueryClient } from '@tanstack/solid-query';
import { createMemo, type Accessor } from 'solid-js';

import type { EditInstanceDto } from '@/platform/bindings/instance';

import {
  isCancelledError,
  isLauncherError,
  showError,
} from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery } from '@/shared/query';

import { instanceDtoToInstance } from '../model/instanceMappers';
import { markInstanceRemoved } from '../model/removedInstances';
import { instanceCache, instanceQueries } from './instanceCache';
import { instanceKeys } from './instanceQueryKeys';
import { useInstanceName } from './useInstanceName';

const INSTANCE_RECONCILE = 'id';

export const useCreateInstance = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: instanceCommands.create,
    onError: (err) => {
      if (isCancelledError(err)) {
        return;
      }

      showError({
        title: t('instance.createError'),
        err,
        t,
      });
    },
  }));
};

export const useImportInstance = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: instanceCommands.import,
    onError: (err) => {
      if (isCancelledError(err)) {
        return;
      }

      showError({
        title: t('instance.importError'),
        err,
        t,
      });
    },
  }));
};

export const useInstances = () => {
  return useAnsweredQuery(
    () => ({
      queryKey: instanceKeys.list(),
      queryFn: instanceCommands.list,
      select: (data) => data.map(instanceDtoToInstance),
    }),
    { reconcile: INSTANCE_RECONCILE },
  );
};

export const useBrokenInstances = () => {
  return useAnsweredQuery(
    () => ({
      queryKey: instanceKeys.broken(),
      queryFn: instanceCommands.listBroken,
      // A repair or a delete made outside the launcher sends no event.
      refetchOnWindowFocus: true,
    }),
    { reconcile: INSTANCE_RECONCILE },
  );
};

export const useRemoveBrokenInstance = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: (id: string) => instanceCommands.removeBroken(id),
    onSuccess: (_, id) => {
      markInstanceRemoved(id);
    },
    // A record with no folder to name sends no event, so the lists are refreshed here.
    onSettled: () => {
      instanceCache.invalidate.list(queryClient);
    },
    onError: (err, id) => {
      showError({
        title: t('instance.broken.removeError', { id }),
        err,
        t,
      });
    },
  }));
};

export const useInstance = (id: Accessor<string | undefined>) => {
  const instances = useInstances();

  // Callers read it from the URL, which changes while the id stays.
  const instanceId = createMemo(id);

  const instanceFromList = createMemo(() =>
    instances.data()?.find((instance) => instance.id === instanceId()),
  );

  // Not before the list has answered or failed: it most likely has the instance.
  const shouldFetch = createMemo(
    () =>
      !!instanceId() &&
      !instanceFromList() &&
      (instances.data() !== undefined || instances.error() !== null),
  );

  // Try to fetch instance if not found in the list
  const instanceQuery = useAnsweredQuery(
    () => {
      // Of this key: the request belongs to the id it is cached under.
      const staticId = instanceId() ?? '';

      return {
        queryKey: instanceKeys.get(staticId),
        queryFn: () => instanceCommands.get(staticId),
        enabled: shouldFetch(),
        select: (data) => instanceDtoToInstance(data),
      };
    },
    { reconcile: INSTANCE_RECONCILE },
  );

  const data = createMemo(() => instanceFromList() ?? instanceQuery.data());
  const isLoading = () => instances.isLoading() || instanceQuery.isLoading();
  const isFetching = () => instances.isFetching() || instanceQuery.isFetching();
  // The list may still hold an instance its own request no longer finds.
  const isNotFound = createMemo(() => {
    const err = instanceQuery.error();

    return (
      !data() &&
      isLauncherError(err) &&
      err.type === 'instance' &&
      err.payload.code === 'NOT_FOUND'
    );
  });

  // After a failed list the instance is still being fetched on its own.
  const isFailed = () =>
    !data() &&
    !isLoading() &&
    !isNotFound() &&
    (instances.error() !== null || instanceQuery.error() !== null);

  return {
    data,
    isLoading,
    isFetching,
    isFailed,
    isNotFound,
    refetch: () => {
      if (instances.error() !== null) {
        instances.refetch();
      }

      if (instanceQuery.error() !== null) {
        instanceQuery.refetch();
      }
    },
  };
};

export const useEditInstance = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationFn: ({ id, edit }: { id: string; edit: EditInstanceDto }) =>
      instanceCommands.edit(id, edit),
    // Read again after a failed edit too, so the forms show what is actually stored.
    onSettled: (_, __, { id }) => {
      instanceCache.invalidate.data(queryClient, id);
    },
    onError: (err, values) => {
      void nameOf(values.id).then((name) => {
        showError({
          title: t('instance.editError', { name }),
          err,
          t,
        });
      });
    },
  }));
};

export const useRemoveInstance = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationFn: (id: string) => instanceCommands.remove(id),
    onSuccess: (_, id) => {
      markInstanceRemoved(id);
      instanceCache.invalidate.data(queryClient, id);
    },
    onError: (err, id) => {
      void nameOf(id).then((name) => {
        showError({
          title: t('instance.removeError', { name }),
          err,
          t,
        });
      });
    },
  }));
};

export const useInstanceDir = (id: Accessor<string | undefined>) => {
  return useAnsweredQuery(() => {
    const instanceId = id() ?? '';

    return {
      ...instanceQueries.dir(instanceId),
      enabled: !!instanceId,
    };
  });
};

export const useEditInstanceIcon = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();
  const nameOf = useInstanceName();

  return useMutation(() => ({
    mutationFn: instanceCommands.editIcon,
    onSuccess: (_, { instanceId }) => {
      instanceCache.invalidate.data(queryClient, instanceId);
    },
    onError: (err, values) => {
      void nameOf(values.instanceId).then((name) => {
        showError({
          title: t('instance.editError', { name }),
          err,
          t,
        });
      });
    },
  }));
};
