import type { TFunction } from '@/shared/i18n';

import { Button, closeToast, showToast } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

export interface ShowGameCrashedParams {
  instanceName: string;
  exitCode: number | null | undefined;
  onOpenLogs: () => void;
  t: TFunction;
}

/** Stays until closed, as the user may be away; the texts are functions to follow the language. */
export const showGameCrashed = ({
  instanceName,
  exitCode,
  onOpenLogs,
  t,
}: ShowGameCrashedParams) => {
  const id = showToast({
    title: () =>
      isNil(exitCode)
        ? t('events.gameCrashed')
        : t('events.gameCrashedCode', { code: exitCode }),
    description: instanceName,
    action: () => (
      <Button
        size='sm'
        variant='secondary'
        class='w-fit'
        onClick={() => {
          closeToast(id);
          onOpenLogs();
        }}
      >
        {t('events.openLogs')}
      </Button>
    ),
    variant: 'destructive',
    persistent: true,
  });
};
