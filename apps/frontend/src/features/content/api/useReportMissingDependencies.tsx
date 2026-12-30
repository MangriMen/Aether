import { useQueryClient } from '@tanstack/solid-query';

import type {
  ContentInstallEventKindDto,
  MissingDependencyDto,
  ProviderIdDto,
} from '@/platform/bindings/instance';

import { useInstanceName } from '@/features/instance';
import { cleanPluginText } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { showToast } from '@/shared/ui-kit';

import { ToastEnableButton } from '../ui/ToastEnableButton';
import { contentQuery } from './contentQueries';

/** A toast holds a few names; the rest are counted. */
const NAMED_AT_ONCE = 3;

type FinishedInstall = Extract<
  ContentInstallEventKindDto,
  { type: 'finished' }
>;

type Named = Pick<MissingDependencyDto, 'contentId' | 'fileName'>;

/**
 * Says what an install went without: what was not found, and what is there but disabled. The end
 * of an install tells it, whichever page started it, even one from before a reload.
 */
export const useReportMissingDependencies = () => {
  const queryClient = useQueryClient();
  const instanceName = useInstanceName();
  const [{ t }] = useTranslation();

  const nameOf = async (
    providerId: ProviderIdDto,
    { contentId, fileName }: Partial<Named>,
  ) => {
    let name: string | undefined;

    if (contentId) {
      try {
        const content = await queryClient.fetchQuery({
          ...contentQuery({ providerId, contentId }),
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

  const namesOf = async (providerId: ProviderIdDto, dependencies: Named[]) => {
    const names = await Promise.all(
      dependencies
        .slice(0, NAMED_AT_ONCE)
        .map((dependency) => nameOf(providerId, dependency)),
    );
    const more = dependencies.length - names.length;

    return [
      ...names,
      ...(more > 0 ? [t('content.dependencies.more', { count: more })] : []),
    ].join(', ');
  };

  return async ({
    providerId,
    contentId,
    instanceId,
    missingDependencies,
    disabledDependencies,
  }: FinishedInstall) => {
    if (
      !instanceId ||
      (missingDependencies.length === 0 && disabledDependencies.length === 0)
    ) {
      return;
    }

    const [name, instance, missing, disabled] = await Promise.all([
      nameOf(providerId, { contentId }),
      instanceName(instanceId),
      namesOf(providerId, missingDependencies),
      namesOf(providerId, disabledDependencies),
    ]);

    const describe = () => {
      if (!missing) {
        return t('content.dependencies.disabledText', {
          instance,
          names: disabled,
        });
      }

      return disabled
        ? t('content.dependencies.missingAndDisabledText', {
            instance,
            missing,
            disabled,
          })
        : t('content.dependencies.missingText', { instance, names: missing });
    };

    showToast({
      title: missing
        ? t('content.dependencies.missingTitle', { name })
        : t('content.dependencies.disabledTitle', { name }),
      description: describe(),
      action:
        disabledDependencies.length > 0
          ? () => (
              <ToastEnableButton
                instanceId={instanceId}
                contentPaths={disabledDependencies.flatMap(
                  ({ contentPath }) => contentPath ?? [],
                )}
              />
            )
          : undefined,
      variant: 'warning',
    });
  };
};
