import type { Accessor } from 'solid-js';

import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery, useQuery } from '@/shared/query';

import type { PluginSourceType } from '../model/pluginSource';

import { pluginsCache, pluginsQueries } from './pluginsCache';

/** Suspends: read its data under a `QueryBoundary`. */
export const usePluginProviders = () => useQuery(pluginsQueries.providers);

/** The providers for what is on screen outside the boundary. */
export const useAnsweredPluginProviders = () =>
  useAnsweredQuery(pluginsQueries.providers);

export const usePluginReleases = (
  provider: PluginSourceType,
  url: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.releases(provider, url()));

export const usePluginPreview = (
  provider: PluginSourceType,
  url: Accessor<string>,
  tag: Accessor<string>,
) => useAnsweredQuery(() => pluginsQueries.preview(provider, url(), tag()));

export const useInstallPluginFromProvider = () => {
  const [{ t }] = useTranslation();
  const queryClient = useQueryClient();

  return useMutation(() => ({
    mutationFn: ({
      sourceType,
      identifier,
      tagName,
      archiveSha256,
    }: {
      sourceType: PluginSourceType;
      identifier: string;
      tagName: string;
      archiveSha256: string;
    }) =>
      pluginsCommands.installPluginFromProvider(
        sourceType,
        identifier,
        tagName,
        archiveSha256,
      ),
    onSuccess: () => pluginsCache.invalidate.all(queryClient),
    onError: (err) => {
      showError({
        title: t('plugins.installFromGithubError'),
        err,
        t,
      });
    },
  }));
};
