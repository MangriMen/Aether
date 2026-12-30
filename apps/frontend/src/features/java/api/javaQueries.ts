import { useMutation, useQueryClient } from '@tanstack/solid-query';

import {
  showError,
  isCancelledError,
  isLauncherError,
} from '@/features/errors';
import { javaCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { logDebug } from '@/shared/log';
import { useAnsweredQuery } from '@/shared/query';

import { javaCache } from './javaCache';
import { javaKeys } from './javaQueryKeys';

export const useJavaList = () =>
  useAnsweredQuery(() => ({
    queryKey: javaKeys.list(),
    queryFn: javaCommands.list,
  }));

export const useInstallJava = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: javaCommands.install,
    onSuccess: () => javaCache.invalidate.list(queryClient),
    onError: (err) => {
      if (isCancelledError(err)) {
        return;
      }

      showError({
        title: t('java.installError'),
        err,
        t,
      });
    },
  }));
};

export const useTestJre = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: javaCommands.testJre,
    onError: (err) => {
      showError({
        title: t('java.testError'),
        err,
        t,
        persistent: false,
      });
    },
  }));
};

export const useEditJava = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: javaCommands.edit,
    onSuccess: () => javaCache.invalidate.list(queryClient),
    onError: (err) => {
      showError({
        title: t('java.editError'),
        err,
        t,
      });
    },
  }));
};

export const useRemoveJava = () => {
  const queryClient = useQueryClient();
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: javaCommands.remove,
    onSuccess: () => javaCache.invalidate.list(queryClient),
    onError: (err) => {
      if (
        isLauncherError(err) &&
        err.type === 'java' &&
        err.payload.code === 'NOT_FOUND'
      ) {
        logDebug(err);
        return;
      }

      showError({
        title: t('java.removeError'),
        err,
        t,
      });
    },
  }));
};

export const useDiscoverJava = () => {
  const [{ t }] = useTranslation();

  return useMutation(() => ({
    mutationFn: javaCommands.discover,
    onError: (err) => {
      showError({
        title: t('java.discoverError'),
        err,
        t,
        persistent: false,
      });
    },
  }));
};

export const useActiveJavaInstallations = () =>
  useAnsweredQuery(() => ({
    queryKey: javaKeys.activeInstallations(),
    queryFn: javaCommands.getActiveInstallations,
  }));
