import type { Component } from 'solid-js';

import type { SourceSearch } from '@/features/progress';

import { useTranslation } from '@/shared/i18n';
import { Button, DialogFooter, Progress } from '@/shared/ui-kit';

export type LinkSourcesSearchProps = {
  filesCount: number;
  providerName: string;
  /** Nothing until the bar of the search comes. */
  progress: SourceSearch | undefined;
  isCancelling: boolean;
  isCancelBlocked: boolean;
  mainRef: (button: HTMLButtonElement) => void;
  onCancel: () => void;
};

/** The search going on, and the way to call it off. */
export const LinkSourcesSearch: Component<LinkSourcesSearchProps> = (props) => {
  const [{ t }] = useTranslation();

  const checked = () => props.progress?.checked ?? 0;
  const total = () => props.progress?.total ?? props.filesCount;

  const message = () => {
    if (props.isCancelling) {
      return t('instance.linkSources.cancelling');
    }

    return props.progress?.isAsking
      ? t('instance.linkSources.asking', { provider: props.providerName })
      : t('instance.linkSources.checked', { done: checked(), total: total() });
  };

  return (
    <>
      <div class='min-h-0 gap-2 flex flex-col overflow-y-auto'>
        <p class='text-sm text-muted-foreground wrap-anywhere tabular-nums'>
          {message()}
        </p>
        <Progress
          aria-label={t('instance.linkSources.title')}
          value={checked()}
          minValue={0}
          // One step more than the files: the source is still to answer.
          maxValue={total() + 1}
        />
      </div>
      <DialogFooter class='shrink-0'>
        {/* `aria-disabled`, not `disabled`: the focus is here and has nowhere else to go. */}
        <Button
          ref={props.mainRef}
          variant='secondary'
          class='aria-disabled:cursor-not-allowed aria-disabled:opacity-50'
          aria-disabled={props.isCancelBlocked ? 'true' : undefined}
          onClick={props.onCancel}
        >
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </>
  );
};
