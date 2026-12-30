import IconMdiDownload from '~icons/mdi/download';
import { Show, type Component } from 'solid-js';

import type { ContentItem } from '@/features/content';

import {
  formatCompactNumber,
  formatRelativeTime,
  formatTime,
} from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

export type ContentCardStatsProps = {
  item: ContentItem;
};

export const ContentCardStats: Component<ContentCardStatsProps> = (props) => {
  const [{ t, locale }] = useTranslation();

  return (
    <div class='text-sm text-muted-foreground flex flex-col items-end'>
      <Show when={props.item.downloads}>
        {(downloads) => (
          <span class='gap-1 flex items-center'>
            <IconMdiDownload aria-hidden='true' />
            <span class='sr-only'>{t('content.downloads')}</span>
            {formatCompactNumber(Number(downloads()), locale())}
          </span>
        )}
      </Show>
      <Show when={props.item.dateUpdated}>
        {(date) => (
          <CombinedTooltip
            label={t('content.updatedOn', {
              date: formatTime(date(), locale()),
            })}
            as='span'
            class='relative z-20'
          >
            {formatRelativeTime(date(), locale())}
          </CombinedTooltip>
        )}
      </Show>
    </div>
  );
};
