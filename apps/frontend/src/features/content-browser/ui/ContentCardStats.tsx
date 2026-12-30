import IconMdiDownload from '~icons/mdi/download';
import { Show, type Component } from 'solid-js';

import type { ContentItem } from '@/features/content';

import { formatCompactNumber, formatRelativeTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import { toKnownDate } from '../model/contentCardFacts';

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
      <Show when={toKnownDate(props.item.dateUpdated)}>
        {(date) => (
          <span>
            <span class='sr-only'>{t('content.updated')}</span>
            {formatRelativeTime(date(), locale())}
          </span>
        )}
      </Show>
    </div>
  );
};
