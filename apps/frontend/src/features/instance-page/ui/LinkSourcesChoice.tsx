import { Show, type Component } from 'solid-js';

import type { ContentProviderSelectProps } from '@/features/content-browser';

import { ContentProviderSelect } from '@/features/content-browser';
import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  DialogDescription,
  DialogFooter,
  LoadError,
} from '@/shared/ui-kit';

export type LinkSourcesChoiceProps = Pick<
  ContentProviderSelectProps,
  'options' | 'isLoading'
> & {
  filesCount: number;
  /** The names of the sources that cannot look files up. */
  unable: string[];
  provider: ContentProviderSelectProps['value'];
  onProviderChange: ContentProviderSelectProps['onChange'];
  /** The sources could not be listed. */
  isFailed: boolean;
  onReload: () => void;
  /** Why the search before this one failed. */
  error: unknown;
  mainRef: (button: HTMLButtonElement) => void;
  onStart: () => void;
  onClose: () => void;
};

/** What will be done, and by which source; after a failure also why it failed. */
export const LinkSourcesChoice: Component<LinkSourcesChoiceProps> = (props) => {
  const [{ t }] = useTranslation();

  const canStart = () => Boolean(props.provider);

  return (
    <>
      <div class='min-h-0 gap-4 flex flex-col overflow-y-auto'>
        <DialogDescription>
          {t('instance.linkSources.description', { count: props.filesCount })}
        </DialogDescription>
        <Show
          when={!props.isFailed}
          fallback={<LoadError variant='inline' onRetry={props.onReload} />}
        >
          <ContentProviderSelect
            label={t('instance.linkSources.searchIn')}
            options={props.options}
            value={props.provider}
            onChange={props.onProviderChange}
            isLoading={props.isLoading}
          />
        </Show>
        <Show when={props.unable.length > 0}>
          <p class='text-sm text-muted-foreground wrap-anywhere'>
            {t('instance.linkSources.cannotSearch', {
              names: props.unable.join(', '),
            })}
          </p>
        </Show>
        <Show when={props.error}>
          {(error) => (
            <div class='gap-1 flex flex-col' role='alert'>
              <p class='text-sm font-medium'>
                {t('instance.linkSources.failed')}
              </p>
              <InlineError error={error()} fallback={undefined} />
            </div>
          )}
        </Show>
      </div>
      <DialogFooter class='shrink-0'>
        {/* `aria-disabled`: the dialog puts the focus here before the sources are known. */}
        <Button
          ref={props.mainRef}
          class='aria-disabled:cursor-not-allowed aria-disabled:opacity-50'
          aria-disabled={canStart() ? undefined : 'true'}
          onClick={props.onStart}
        >
          {props.error ? t('common.retry') : t('instance.linkSources.start')}
        </Button>
        <Button variant='secondary' onClick={props.onClose}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </>
  );
};
