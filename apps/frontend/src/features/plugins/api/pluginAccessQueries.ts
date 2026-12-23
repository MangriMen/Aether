import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import type { PluginId } from '../model/pluginManifest';

import { pluginsCache } from './pluginsCache';

/** Shared shape of the access grants: a `dryRun` changes nothing and only tells if it is `needed`. */
const useGrantPluginAccess = <
  Variables extends { id: PluginId; dryRun: boolean },
  Access extends { type: string },
>(options: {
  grant: (variables: Variables) => Promise<Access>;
  onGranted: (
    access: Extract<Access, { type: 'granted' }>,
    id: PluginId,
    queryClient: ReturnType<typeof useQueryClient>,
  ) => Parameters<typeof showToast>[0];
  /** Read on failure, so the title follows a locale switched after the hook was set up. */
  failedTitle: () => string | undefined;
}) => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: options.grant,
    onSuccess: (access, variables) => {
      if (access.type !== 'granted') {
        return;
      }

      showToast(
        options.onGranted(
          access as Extract<Access, { type: 'granted' }>,
          variables.id,
          queryClient,
        ),
      );
    },
    onError: (err) => {
      showError({ title: options.failedTitle(), err, t });
    },
  }));
};

/**
 * Gives a plugin read access to the folder of a file the user named for it. With `dryRun` nothing
 * changes: the answer says whether the plugin lacks the folder (`needed`), so the user is asked
 * only then. The plugin restarts to see the folder, so a busy plugin refuses and the user retries
 * later.
 */
export const useGrantPluginFolderAccess = () => {
  const [{ t }] = useTranslation();

  return useGrantPluginAccess({
    grant: ({
      id,
      filePath,
      dryRun,
    }: {
      id: PluginId;
      filePath: string;
      dryRun: boolean;
    }) => pluginsCommands.grantFolderAccess(id, filePath, dryRun),
    onGranted: (access, id, queryClient) => {
      void pluginsCache.invalidate.state(queryClient, id);

      return {
        title: t('pluginSettings.folderAccessGranted'),
        description: access.folder,
      };
    },
    failedTitle: () => t('pluginSettings.folderAccessFailed'),
  });
};

/**
 * Lets a plugin reach the host of a URL the user gave it. With `dryRun` nothing changes: the
 * answer says whether the plugin lacks the host (`needed`), so the user is asked only then. No
 * restart: the plugin's requests read its hosts on every call.
 */
export const useGrantPluginHostAccess = () => {
  const [{ t }] = useTranslation();

  return useGrantPluginAccess({
    grant: ({
      id,
      url,
      dryRun,
    }: {
      id: PluginId;
      url: string;
      dryRun: boolean;
    }) => pluginsCommands.grantHostAccess(id, url, dryRun),
    onGranted: (access, id, queryClient) => {
      void pluginsCache.invalidate.settings(queryClient, id);

      return {
        title: t('pluginSettings.hostAccessGranted'),
        description: access.host,
      };
    },
    failedTitle: () => t('pluginSettings.hostAccessFailed'),
  });
};

/**
 * Lets a plugin reach the host and port of a URL at a local address (in the user's network or
 * on this computer), which its requests are refused otherwise. Only after the user confirmed
 * it. No restart: the plugin's requests read its hosts on every call.
 */
export const useGrantPluginLocalHostAccess = () => {
  const [{ t }] = useTranslation();

  return useGrantPluginAccess({
    grant: ({
      id,
      url,
      dryRun,
    }: {
      id: PluginId;
      url: string;
      dryRun: boolean;
    }) => pluginsCommands.grantLocalHostAccess(id, url, dryRun),
    onGranted: (access, id, queryClient) => {
      void pluginsCache.invalidate.settings(queryClient, id);

      return {
        title: t('pluginSettings.localHostAccessGranted'),
        description: access.host,
      };
    },
    failedTitle: () => t('pluginSettings.localHostAccessFailed'),
  });
};

/**
 * A dry run of the local grant that shows nothing: whether the plugin would need the host and
 * port of `url` as a local address. Rejects when the URL is no local address to grant (a public
 * address literal, say), which the caller reads as "ask for it as an ordinary host".
 */
export const checkPluginLocalHostAccess = (id: PluginId, url: string) =>
  pluginsCommands.grantLocalHostAccess(id, url, true);
