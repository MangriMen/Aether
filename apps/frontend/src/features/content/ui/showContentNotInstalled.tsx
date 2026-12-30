import { showError } from '@/features/errors';
import { type TFunction } from '@/shared/i18n';
import { Button, closeToast } from '@/shared/ui-kit';

/** The instance is there and the content is not: says so, and offers to try again. */
export const showContentNotInstalled = ({
  title,
  err,
  t,
  onRetry,
}: {
  title: string | undefined;
  err: unknown;
  t: TFunction;
  onRetry: () => void;
}) => {
  const toast = showError({
    title,
    err,
    t,
    action: (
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
    ),
  });
};
