import type { Accessor } from 'solid-js';

import { useMutation, useQueryClient } from '@tanstack/solid-query';

import { showError } from '@/features/errors';
import { pluginsCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { useAnsweredQuery, useQuery } from '@/shared/query';

import type { PluginId } from '../model/pluginManifest';
import type { PluginSourceType } from '../model/pluginSource';

import { pluginsCache, pluginsQueries } from './pluginsCache';
import { warnIfRestartRequired } from './warnIfRestartRequired';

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
      repositoryId,
      tagName,
      archiveSha256,
      replacesToken,
    }: {
      id: PluginId;
      name: string;
      sourceType: PluginSourceType;
      identifier: string;
      repositoryId: string;
      tagName: string;
      archiveSha256: string;
      replacesToken: string | null;
    }) =>
      pluginsCommands.installPluginFromProvider(
        sourceType,
        identifier,
        repositoryId,
        tagName,
        archiveSha256,
        replacesToken,
      ),
    onSuccess: async (outcome, { id, name }) => {
      warnIfRestartRequired(outcome, name, t);
      await pluginsCache.invalidate.replaced(queryClient, id);
    },
    onError: (err) => {
      showError({
        title: t('plugins.installFromGithubError'),
        err,
        t,
      });
    },
  }));
};
