import { onFlush, Show } from 'solid-js';

import { showError } from '@/features/errors';
import { type TFunction } from '@/shared/i18n';
import { Button, closeToast } from '@/shared/ui-kit';

import { ChooseProviderButton } from './ChooseProviderButton';
import { InstallAloneButton, type InstallAlone } from './InstallAloneButton';

/** The instance is there and the content is not: says so, and offers to try again. */
export const showContentNotInstalled = ({
  title,
  err,
  t,
  onRetry,
  onChooseProvider,
  installAlone,
}: {
  title: string | undefined;
  err: unknown;
  t: TFunction;
  onRetry: () => void;
  /** Where a retry alone would fail the same way. */
  onChooseProvider?: () => void;
  /** Where something the content needs may be what failed. */
  installAlone?: InstallAlone;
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
            // A mutation holds the writes queued before it, the closing among them.
            onFlush(() => onRetry());
          }}
        >
          {t('common.retry')}
        </Button>
        <Show when={installAlone}>
          {(alone) => (
            <InstallAloneButton
              offered={alone().offered}
              onClick={() => {
                closeToast(toast);
                onFlush(() => installAlone?.onClick());
              }}
            />
          )}
        </Show>
        <Show when={onChooseProvider}>
          <ChooseProviderButton
            variant='secondary'
            onClick={() => onChooseProvider?.()}
          />
        </Show>
      </div>
    ),
  });
};
