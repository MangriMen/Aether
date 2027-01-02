import { Show, type ParentComponent } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, Skeleton } from '@/shared/ui-kit';

import { ModpackSummaryAction } from './ModpackSummaryAction';

export type ModpackSummaryProps = {
  name: string;
  isNameLoading: boolean;
  version: string;
  /** What the update check found. */
  status?: string;
  isCheckFailed: boolean;
  onRetryCheck: () => void;
  packFilesCount?: number;
  onShowPackFiles: () => void;
};

/**
 * The texts about the pack: what is installed and what is new about it. The children are more of
 * what can be done about it, under the texts.
 */
export const ModpackSummary: ParentComponent<ModpackSummaryProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <div class='min-w-40 flex flex-1 flex-col'>
      <span class='font-medium wrap-anywhere capitalize'>
        <Show
          when={!props.isNameLoading}
          fallback={
            <Skeleton class='rounded-sm w-full' height={18} width={128} />
          }
        >
          {props.name}
        </Show>
      </span>
      <span class='text-muted-foreground'>{props.version}</span>
      <Show when={props.status}>
        {(text) => <span class='text-muted-foreground'>{text()}</span>}
      </Show>
      <Show when={props.isCheckFailed}>
        <span class='gap-1 text-muted-foreground flex items-center'>
          {t('instance.instanceSettings.updateCheckFailed')}
          <Button size='sm' variant='link' onClick={() => props.onRetryCheck()}>
            {t('common.retry')}
          </Button>
        </span>
      </Show>
      <Show when={props.packFilesCount}>
        {(count) => (
          <ModpackSummaryAction onClick={() => props.onShowPackFiles()}>
            {t('instance.packFiles.available', { count: count() })}
          </ModpackSummaryAction>
        )}
      </Show>
      {props.children}
    </div>
  );
};
