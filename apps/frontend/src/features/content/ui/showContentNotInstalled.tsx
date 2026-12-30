import { Show } from 'solid-js';

import { showError } from '@/features/errors';
import { type TFunction } from '@/shared/i18n';
import { Button, closeToast } from '@/shared/ui-kit';

/** The instance is there and the content is not: says so, and offers to try again. */
export const showContentNotInstalled = ({
  title,
  err,
  t,
  onRetry,
  onChooseProvider,
}: {
  title: string | undefined;
  err: unknown;
  t: TFunction;
  onRetry: () => void;
  /** Where a retry alone would fail the same way. */
  onChooseProvider?: () => void;
}) => {
  const toast = showError({
    title,
    err,
    t,
    buttons: () => (
      <div class='gap-2 flex flex-wrap'>
        <Button
          size='sm'
          onClick={() => {
            // Before the retry: a second press would start another install.
            closeToast(toast);
            onRetry();
          }}
        >
          {t('common.retry')}
        </Button>
        <Show when={onChooseProvider}>
          <Button
            size='sm'
            variant='secondary'
            onClick={() => onChooseProvider?.()}
          >
            {t('settings.contentProviders.choose')}
          </Button>
        </Show>
      </div>
    ),
  });
};
