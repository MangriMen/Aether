import type { Accessor } from 'solid-js';

import {
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/solid-query';

import { showError, isLauncherError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';

import type { PluginId } from '../model/pluginManifest';

import { pluginKeys } from './pluginQueryKeys';
import { pluginsCache } from './pluginsCache';
import { useIsUpdatingPlugin } from './pluginUpdateQueries';

export const isIncompatibleApiVersionError = (err: unknown): boolean =>
  isLauncherError(err) &&
  err.type === 'plugin' &&
  err.payload.code === 'INCOMPATIBLE_API_VERSION';

/** The user has yet to agree to what the plugin may do. */
export const isUnconfirmedPermissionsError = (err: unknown): boolean =>
  isLauncherError(err) &&
  err.type === 'plugin' &&
  err.payload.code === 'PERMISSIONS_NOT_CONFIRMED';

/**
 * The core refuses to enable a plugin with a reason (hash mismatch, missing host function, id
 * clash...); it is shown here. A caller that asks the user about the refusals they can lift
 * (unconfirmed permissions, an incompatible API version) says so with `asksAboutRefusal`, and
 * those are left to its dialogs for as long as the answer is true.
 */
export const useEnablePlugin = (options?: {
  asksAboutRefusal?: () => boolean;
}) => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.toggleAll(),
    mutationFn: pluginsCommands.enable,
    // The refusal that opens the permissions question is not a failure for the log.
    meta: {
      isExpected: (err: unknown) =>
        !!options?.asksAboutRefusal?.() && isUnconfirmedPermissionsError(err),
    },
    onSuccess: (_, id) => pluginsCache.invalidate.full(queryClient, id),
    onError: (err) => {
      if (
        options?.asksAboutRefusal?.() &&
        (isIncompatibleApiVersionError(err) ||
          isUnconfirmedPermissionsError(err))
      ) {
        return;
      }

      showError({ title: t('plugin.enableError'), err, t });
    },
  }));
};

export const useForceEnablePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.toggleAll(),
    mutationFn: pluginsCommands.forceEnable,
    onSuccess: (_, id) => pluginsCache.invalidate.full(queryClient, id),
    onError: (err) => {
      showError({ title: t('plugin.enableError'), err, t });
    },
  }));
};

export const useDisablePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.toggleAll(),
    mutationFn: pluginsCommands.disable,
    onSuccess: (_, id) => pluginsCache.invalidate.full(queryClient, id),
    onError: (err) => {
      showError({ title: t('plugin.disableError'), err, t });
    },
  }));
};

/**
 * Restarts a running plugin, so that changed folders take effect. A busy plugin refuses
 * (`Busy`) and the refusal is shown, not retried. Attempts share one mutation key so that
 * {@link useLastPluginReload} can show a refusal from another button.
 */
export const useReloadPlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.reloadAll(),
    mutationFn: (id: PluginId) => pluginsCommands.reload(id),
    onSettled: (_, __, id) => pluginsCache.invalidate.state(queryClient, id),
    onError: (err) => {
      showError({ title: t('plugin.restartFailed'), err, t });
    },
  }));
};

/**
 * The last restart of the plugin, from whichever button asked for it: `undefined` before any.
 * `mutationId` tells attempts apart, so the caller can ignore one it has already dismissed.
 */
export const useLastPluginReload = (id: Accessor<PluginId>) => {
  const states = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.reloadAll() },
    select: (mutation) => ({
      id: mutation.state.variables,
      status: mutation.state.status,
      error: mutation.state.error,
      mutationId: mutation.mutationId,
    }),
  }));

  return () =>
    states()
      .filter((state) => state.id === id())
      .at(-1);
};

export const useRemovePlugin = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationKey: pluginKeys.removeAll(),
    mutationFn: pluginsCommands.remove,
    onSuccess: (_, id) => pluginsCache.remove.plugin(queryClient, id),
    onError: (err, id) => {
      showError({
        title: t('plugins.failedToRemove', {
          name: pluginsCache.getData.label(queryClient, id),
        }),
        err,
        t,
      });
    },
  }));
};

/**
 * Whether the plugin is being enabled, disabled, updated or removed, from whichever button
 * started it: no other of these may start meanwhile.
 */
export const useIsPluginBusy = (id: Accessor<PluginId>) => {
  // Each of these has the plugin itself as its variable.
  const toggling = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.toggleAll(), status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }));
  const removing = useMutationState(() => ({
    filters: { mutationKey: pluginKeys.removeAll(), status: 'pending' },
    select: (mutation) => mutation.state.variables,
  }));
  const isUpdating = useIsUpdatingPlugin(id);

  return () =>
    isUpdating() || toggling().includes(id()) || removing().includes(id());
};
