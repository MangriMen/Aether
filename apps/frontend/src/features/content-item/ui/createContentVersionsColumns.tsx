import { createMemo } from 'solid-js';

import {
  ContentVersionTypeBadge,
  createContentVersionHref,
  useContentHrefParams,
} from '@/features/content';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import {
  formatCompactNumber,
  formatRelativeTime,
  formatTime,
} from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

import { contentVersionsColumnHelper } from '../model/contentVersionsColumnHelper';
import { ContentVersionBadgeList } from './ContentVersionBadgeList';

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

        const hrefParams = useContentHrefParams();
        const href = () =>
          createContentVersionHref(
            props.row.original.contentId,
            props.row.original.id,
            hrefParams(),
          );

        return (
          <div class='flex flex-col'>
            <a href={href()} class='text-base font-medium hover:underline'>
              {versionNumber()}
            </a>
            {/* A low window has room for a row or two: the name is on the version's screen. */}
            <span class='text-muted-foreground line-clamp-1 [@media(min-height:600px)]:line-clamp-none'>
              {props.cell.getValue()}
            </span>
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
        return t(`contentVersion.loaders`);
      },
      cell: (info) => (
        <ContentVersionBadgeList
          items={info.getValue().map((loader) => MOD_LOADER_NAMES[loader])}
        />
      ),
    }),

    contentVersionsColumnHelper.accessor('datePublished', {
      header: () => {
        const [{ t }] = useTranslation();
        return t(`contentVersion.published`);
      },
      cell: (info) => {
        const [{ locale }] = useTranslation();
        const time = createMemo(() => ({
          time: formatTime(info.getValue(), locale()),
          relative: formatRelativeTime(info.getValue(), locale()),
        }));

        return (
          <CombinedTooltip label={time().time} as='span'>
            {time().relative}
          </CombinedTooltip>
        );
      },
    }),

    contentVersionsColumnHelper.accessor('downloads', {
      // Gives way in a narrow table, so the install button is in sight: the version's screen
      // tells the count too.
      meta: { class: '@max-3xl:hidden' },
      header: () => {
        const [{ t }] = useTranslation();
        return t(`contentVersion.downloads`);
      },
      cell: (info) => {
        const [{ locale }] = useTranslation();
        const formatted = createMemo(() =>
          formatCompactNumber(info.getValue(), locale()),
        );

        return <span>{formatted()}</span>;
      },
    }),
  ]);
