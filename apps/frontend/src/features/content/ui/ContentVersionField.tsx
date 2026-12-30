import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { LoadError, Skeleton } from '@/shared/ui-kit';

import type { useVersionChoice } from '../lib/useVersionChoice';

import { ContentVersionSelect } from './ContentVersionSelect';

/** The labelled choice of a version, with the states of its list. */
export const ContentVersionField: Component<{
  choice: ReturnType<typeof useVersionChoice>;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Show when={!props.choice.isUnlisted()}>
      <Show
        when={!props.choice.list.isFailed()}
        fallback={
          <LoadError
            variant='inline'
            message={t('content.unsuitable.versionsFailed')}
            onRetry={props.choice.list.refetch}
          />
        }
      >
        <div class='gap-1 flex min-w-0 flex-col'>
          <span class='text-sm font-medium'>
            {t('content.unsuitable.version')}
          </span>
          <Show
            when={props.choice.list.data()}
            fallback={<Skeleton height={36} />}
          >
            <ContentVersionSelect
              versions={props.choice.versions()}
              value={props.choice.selected()}
              onChange={props.choice.choose}
              label={t('content.unsuitable.version')}
            />
          </Show>
        </div>
      </Show>
    </Show>
  );
};
