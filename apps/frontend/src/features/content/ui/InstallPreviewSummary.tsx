import { Match, Switch, type Component } from 'solid-js';

import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { ProviderId } from '../model/contentItem';
import type { ContentHrefParams } from '../model/contentSearchParams';

import { useInstallPreviewQuery } from '../api/installPreviewQueries';
import { DependencyGroups } from './DependencyGroups';

export type InstallPreviewSummaryProps = {
  /** `undefined` shows nothing. */
  payload: ContentInstallParamsDto | undefined;
  providerId: ProviderId;
  linkParams?: ContentHrefParams;
  class?: string;
};

/**
 * Told beside an install button, and never in its way: nothing while it loads, a quiet line
 * when it fails, nothing where the content needs nothing.
 */
export const InstallPreviewSummary: Component<InstallPreviewSummaryProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const preview = useInstallPreviewQuery(() => props.payload);

  return (
    <Switch>
      <Match when={props.payload && preview.isFailed()}>
        <p class={cn('text-sm text-muted-foreground', props.class)}>
          {t('content.dependencies.previewFailed')}
        </p>
      </Match>
      <Match
        when={
          preview.data()?.dependencies.length &&
          props.payload?.type === 'atomic'
            ? props.payload.data.instanceId
            : undefined
        }
      >
        {(instanceId) => (
          // Capped: a long list must not push what stands below it out of a low window.
          <div
            class={cn(
              `
                max-h-32 [@media(min-height:600px)]:max-h-56
                [@media(min-height:900px)]:max-h-96 -mx-1 text-sm flex min-w-0
                shrink-0 flex-col overflow-y-auto pb-2.5
              `,
              props.class,
            )}
          >
            <DependencyGroups
              class='gap-1'
              preview={preview.data()!}
              instanceId={instanceId()}
              providerId={props.providerId}
              linkParams={props.linkParams}
            />
          </div>
        )}
      </Match>
    </Switch>
  );
};
