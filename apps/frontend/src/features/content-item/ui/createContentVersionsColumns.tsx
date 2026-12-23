import { createMemo } from 'solid-js';

import {
  createContentVersionHref,
  useContentContext,
} from '@/features/content';
import { dayjs, formatRelativeTime, formatTime } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

import { contentVersionsColumnHelper } from '../model/contentVersionsColumnHelper';
import { formatDownloads } from '../model/formatDownloads';
import { ContentVersionBadgeList } from './ContentVersionBadgeList';
import { ContentVersionTypeBadge } from './ContentVersionTypeBadge';

export const createContentVersionsColumns = () =>
  contentVersionsColumnHelper.columns([
    contentVersionsColumnHelper.display({
      id: 'versionType',
      size: 52,
      minSize: 52,
      maxSize: 52,
      cell: (props) => (
        <ContentVersionTypeBadge type={props.row.original.versionType} />
      ),
    }),

    contentVersionsColumnHelper.accessor('name', {
      header: () => {
        const [{ t }] = useTranslation();

        return t(`contentVersion.name`);
      },
      cell: (props) => {
        const versionNumber = createMemo(
          () => props.row.original.versionNumber,
        );

        const [context] = useContentContext();
        const href = () =>
          createContentVersionHref(
            props.row.original.contentId,
            props.row.original.id,
            {
              instanceId: context.instanceId,
              providerId: context.providerId,
              contentType: context.filters?.contentType,
            },
          );

        return (
          <div class='flex flex-col'>
            <a href={href()} class='text-base font-medium hover:underline'>
              {versionNumber()}
            </a>
            <span class='text-muted-foreground'>{props.cell.getValue()}</span>
          </div>
        );
      },
    }),

    contentVersionsColumnHelper.accessor('gameVersions', {
      header: () => {
        const [{ t }] = useTranslation();
        return t(`contentVersion.gameVersion`);
      },
      cell: (info) => <ContentVersionBadgeList items={info.getValue()} />,
    }),

    contentVersionsColumnHelper.accessor('loaders', {
      header: () => {
        const [{ t }] = useTranslation();
        return t(`contentVersion.platforms`);
      },
      cell: (info) => <ContentVersionBadgeList items={info.getValue()} />,
    }),

    contentVersionsColumnHelper.accessor('datePublished', {
      header: () => {
        const [{ t }] = useTranslation();
        return t(`contentVersion.published`);
      },
      cell: (info) => {
        const time = createMemo(() => {
          const date = dayjs(info.getValue());

          return {
            time: formatTime(date),
            relative: formatRelativeTime(date),
          };
        });

        return (
          <CombinedTooltip label={time().time} as='span'>
            {time().relative}
          </CombinedTooltip>
        );
      },
    }),

    contentVersionsColumnHelper.accessor('downloads', {
      header: () => {
        const [{ t }] = useTranslation();
        return t(`contentVersion.downloads`);
      },
      cell: (info) => {
        const [{ locale }] = useTranslation();
        const formatted = createMemo(() =>
          formatDownloads(info.getValue(), locale()),
        );

        return <span>{formatted()}</span>;
      },
    }),
  ]);
