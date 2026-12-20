import { useMutation, useQuery, useQueryClient } from '@tanstack/solid-query';
import { createMemo, type Accessor } from 'solid-js';

import type { EditInstanceDto } from '@/platform/bindings/instance';

import {
  isCancelledError,
  isLauncherError,
  showError,
} from '@/features/errors';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { isQueryFetching, isQueryLoading, loadedData } from '@/shared/query';

import { instanceDtoToInstance } from '../model/instanceMappers';
import { invalidateInstanceData } from './instanceCache';
import { INSTANCE_QUERY_KEYS } from './instanceQueryKeys';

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
      showError({
        title: t('instance.importError'),
        err,
        t,
      });
    },
  }));
};

export const useInstances = () => {
  return useQuery(() => ({
    queryKey: INSTANCE_QUERY_KEYS.LIST(),
    queryFn: instanceCommands.list,
    reconcile: INSTANCE_RECONCILE,
    select: (data) => data.map(instanceDtoToInstance),
  }));
};

export const useBrokenInstances = () => {
  return useQuery(() => ({
    queryKey: INSTANCE_QUERY_KEYS.BROKEN(),
    queryFn: instanceCommands.listBroken,
    // A repair or a delete made outside the launcher sends no event.
    refetchOnWindowFocus: true,
  }));
};

export const useRemoveBrokenInstance = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: (id: string) => instanceCommands.removeBroken(id),
    // A record with no folder to name sends no event, so the lists are refreshed here.
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: INSTANCE_QUERY_KEYS.LIST(),
      });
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

  // Not read while the list loads: `shouldFetch` feeds the options of the query below, which
  // solid-query reads untracked when it builds the observer, and a pending read there throws.
  const instanceFromCache = createMemo(() =>
    loadedData(instances)?.find((instance) => instance.id === id()),
  );

  const shouldFetch = createMemo(
    () => !instanceFromCache() && !instances.isLoading && !!id(),
  );

  // Try to fetch instance if not found in cache
  const instanceQuery = useQuery(() => {
    const instanceId = id() ?? '';

    return {
      queryKey: INSTANCE_QUERY_KEYS.GET(instanceId),
      queryFn: () => instanceCommands.get(instanceId),
      enabled: shouldFetch(),
      reconcile: INSTANCE_RECONCILE,
      select: (data) => instanceDtoToInstance(data),
    };
  });

  // Combine query data and save reactivity
  const data = createMemo(
    () => instanceFromCache() ?? loadedData(instanceQuery),
  );
  const isLoading = createMemo(
    () => instances.isLoading || isQueryLoading(instanceQuery),
  );
  const isError = createMemo(() => instances.isError || instanceQuery.isError);

  const isNotFound = createMemo(() => {
    const err = instanceQuery.error;

    return (
      isLauncherError(err) &&
      err.type === 'instance' &&
      err.payload.code === 'NOT_FOUND'
    );
  });

  return {
    get data() {
      return data();
    },
    get isLoading() {
      return isLoading();
    },
    get isError() {
      return isError();
    },
    get isNotFound() {
      return isNotFound();
    },
    get isFetching() {
      return instances.isFetching || isQueryFetching(instanceQuery);
    },
    refetch: () => {
      if (instances.isError) {
        void instances.refetch();
      }

      if (instanceQuery.isError) {
        void instanceQuery.refetch();
      }
    },
  };
};

export const useEditInstance = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({ id, edit }: { id: string; edit: EditInstanceDto }) =>
      instanceCommands.edit(id, edit),
    // Read again after a failed edit too, so the forms show what is actually stored.
    onSettled: (_, __, { id }) => {
      invalidateInstanceData(queryClient, id);
    },
    onError: (err, values) => {
      showError({
        title: t('instance.editError', { id: values.id }),
        err,
        t,
      });
    },
  }));
};

export const useRemoveInstance = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: (id: string) => instanceCommands.remove(id),
    onSuccess: (_, id) => {
      invalidateInstanceData(queryClient, id);
    },
    onError: (err, id) => {
      showError({
        title: t('instance.removeError', { id }),
        err,
        t,
      });
    },
  }));
};

export const useInstanceDir = (id: Accessor<string | undefined>) => {
  return useQuery(() => {
    const instanceId = id() ?? '';

    return {
      queryKey: [...INSTANCE_QUERY_KEYS.DIR(instanceId)],
      queryFn: () => instanceCommands.getDir(instanceId),
      enabled: !!instanceId,
    };
  });
};

export const useEditInstanceIcon = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: instanceCommands.editIcon,
    onSuccess: (_, { instanceId }) => {
      invalidateInstanceData(queryClient, instanceId);
    },
    onError: (err, values) => {
      showError({
        title: t('instance.editError', { id: values.instanceId }),
        err,
        t,
      });
    },
  }));
};
