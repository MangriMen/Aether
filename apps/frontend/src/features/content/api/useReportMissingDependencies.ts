import { useQueryClient } from '@tanstack/solid-query';

import type {
  ContentInstallEventKindDto,
  MissingDependencyDto,
  ProviderIdDto,
} from '@/platform/bindings/instance';

import { useInstanceName } from '@/features/instance';
import { cleanPluginText } from '@/features/plugins';
import { instanceCommands } from '@/platform/ipc';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import { contentKeys } from './contentQueryKeys';

/** A toast holds a few names; the rest are counted. */
const NAMED_AT_ONCE = 3;

type FinishedInstall = Extract<
  ContentInstallEventKindDto,
  { type: 'finished' }
>;

/**
 * Says what an install went without. The end of an install tells it, whichever page started it,
 * even one from before a reload.
 */
export const useReportMissingDependencies = () => {
  const queryClient = useQueryClient();
  const instanceName = useInstanceName();
  const [{ t }] = useTranslation();

  const nameOf = async (
    providerId: ProviderIdDto,
    { contentId, fileName }: Partial<MissingDependencyDto>,
  ) => {
    let name: string | undefined;

    if (contentId) {
      const params = { providerId, contentId };

      try {
        const content = await queryClient.fetchQuery({
          queryKey: contentKeys.get(params),
          queryFn: () => instanceCommands.getContent(params),
          retry: false,
        });

        name = content.name;
      } catch {
        /* The source does not have it: the file name stands in. */
      }
    }

    return (
      cleanPluginText(name ?? fileName ?? '') ||
      t('content.dependencies.unnamed')
    );
  };

  return async ({
    providerId,
    contentId,
    instanceId,
    missingDependencies,
  }: FinishedInstall) => {
    if (!instanceId || !missingDependencies?.length) {
      return;
    }

    const named = missingDependencies.slice(0, NAMED_AT_ONCE);
    const [content, instance, ...missing] = await Promise.all([
      nameOf(providerId, { contentId }),
      instanceName(instanceId),
      ...named.map((dependency) => nameOf(providerId, dependency)),
    ]);
    const more = missingDependencies.length - named.length;
    const names = [
      ...missing,
      ...(more > 0 ? [t('content.dependencies.more', { count: more })] : []),
    ].join(', ');

    showToast({
      title: t('content.dependencies.missingTitle', { name: content }),
      description: t('content.dependencies.missingText', { instance, names }),
      variant: 'warning',
    });
  };
};
