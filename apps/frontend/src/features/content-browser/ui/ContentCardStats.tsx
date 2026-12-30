import IconMdiDownload from '~icons/mdi/download';
import { Show, type Component } from 'solid-js';

import { type ContentItem, toKnownDate } from '@/features/content';
import { formatCompactNumber } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';

import { ContentCardDate } from './ContentCardDate';

export type ContentCardStatsProps = {
  item: ContentItem;
  /** The page of the project, as the card links to it. */
  href: string;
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
        {(date) => <ContentCardDate date={date()} href={props.href} />}
      </Show>
    </div>
  );
};
