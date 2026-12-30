import { Show, type Component, type ComponentProps } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';

export type PreviewPendingProps = {
  isFetching: boolean;
  error: ComponentProps<typeof InlineError>['error'];
  /** What to say if the preview could not be read. */
  errorText: ComponentProps<typeof InlineError>['fallback'];
};

/** Stands in a dialog for the preview of a plugin that is being read, or could not be. */
export const PreviewPending: Component<PreviewPendingProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Show
      when={!props.isFetching && props.error}
      fallback={
        <p class='text-sm text-muted-foreground'>{t('common.loading')}</p>
      }
    >
      {(err) => <InlineError error={err()} fallback={props.errorText} />}
    </Show>
  );
};
