import { Match, Switch, type Component } from 'solid-js';

import type { ContentInstallParamsDto } from '@/platform/bindings/instance';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { useContentHrefParams } from '../lib/useContentHrefParams';
import type { ProviderId } from '../model/contentItem';

import { useInstallPreviewQuery } from '../api/installPreviewQueries';
import { DependencyGroups } from './DependencyGroups';

export type InstallPreviewSummaryProps = {
  /** `undefined` shows nothing. */
  payload: ContentInstallParamsDto | undefined;
  providerId: ProviderId;
  linkParams?: ReturnType<ReturnType<typeof useContentHrefParams>>;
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
      <Match when={props.payload && preview.data()?.dependencies.length}>
        <div class={cn('gap-1 text-sm flex min-w-0 flex-col', props.class)}>
          <DependencyGroups
            preview={preview.data()!}
            providerId={props.providerId}
            linkParams={props.linkParams}
          />
        </div>
      </Match>
    </Switch>
  );
};
