import { useQueryClient } from '@tanstack/solid-query';
import { onCleanup } from 'solid-js';

import { registerErrorAction } from '@/features/errors';
import { askConfirmation } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';

import { useGrantPluginHostAccess } from '../api/pluginAccessQueries';
import { pluginsCache } from '../api/pluginsCache';
import { AllowHostButton } from '../ui/AllowHostButton';

/**
 * The URL the grant is given for `host`, or `undefined` when that URL would not name exactly
 * `host` (a `/`, `?`, `#` or `\` in it, a port, a host not in punycode): the button would then
 * say one host and allow another.
 */
const grantUrlOf = (host: string): string | undefined => {
  const url = `https://${host}/`;

  try {
    // `hostname`, not `host`: `host` keeps a port, and an IPv6 host keeps its brackets in both.
    return new URL(url).hostname === host ? url : undefined;
  } catch {
    return undefined;
  }
};

/**
 * A plugin's call failed because a host it asked for is not among its allowed hosts: every
 * error toast that says so offers to allow that host. Nothing is given before the user confirms
 * a question that names the plugin and the host. The grant takes a URL and keeps only its host,
 * and the plugin reads its hosts on every request, so nothing restarts. Called once, inside the
 * app's providers: the toast that shows the button is outside them.
 */
export const useAllowRefusedHost = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();
  const grantHostAccess = useGrantPluginHostAccess();

  onCleanup(
    registerErrorAction((error) => {
      if (error.type !== 'plugin') {
        return undefined;
      }

      const { payload } = error;

      if (payload.code !== 'HOST_NOT_ALLOWED') {
        return undefined;
      }

      const { pluginId: id, host } = payload.payload;
      const url = grantUrlOf(host);

      if (!url) {
        return undefined;
      }

      const allow = async () => {
        const texts = {
          name: await pluginsCache.load.label(queryClient, id),
          host,
        };
        const confirmed = await askConfirmation({
          header: t('pluginSettings.hostAccessConfirmTitle', texts),
          description: t('pluginSettings.hostAccessConfirmDescription', texts),
          allow: t('pluginSettings.accessConfirmAllow'),
          deny: t('pluginSettings.accessConfirmDeny'),
          grantsAccess: true,
        });

        if (!confirmed) {
          throw new Error('The user did not allow the host');
        }

        return grantHostAccess.mutate({ id, url, dryRun: false });
      };

      return () => (
        <AllowHostButton
          label={t('pluginSettings.allowHost', { host }) ?? host}
          onAllow={allow}
        />
      );
    }),
  );
};
