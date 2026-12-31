import { createColumnHelper } from '@tanstack/table-core';

import type { TFunction } from '@/shared/i18n';
import type { appTableFeatures } from '@/shared/ui-kit';

import type { JavaVersion } from '../model/javaVersion';

import { JavaVersionActions } from './JavaVersionActions';
import { JavaVersionPath } from './JavaVersionPath';
import { JavaVersionStatusButton } from './JavaVersionStatusButton';

const javaVersionsColumnHelper = createColumnHelper<
  typeof appTableFeatures,
  JavaVersion
>();

interface CreateJavaVersionsColumnsProps {
  t: TFunction;
  isInstalling?: (version: number) => boolean;
  onInstallRecommended?: (version: number) => void;
  onDetect?: (version: number) => void;
  onBrowse?: (version: number) => void;
}

export const createJavaVersionsColumns = ({
  t,
  isInstalling,
  onInstallRecommended,
  onDetect,
  onBrowse,
}: CreateJavaVersionsColumnsProps) => {
  return javaVersionsColumnHelper.columns([
    javaVersionsColumnHelper.accessor('majorVersion', {
      maxSize: 80,
      header: () => t('javaVersion.version'),
      cell: (cellProps) => {
        return (
          <span class='whitespace-nowrap'>
            {t('javaVersion.versionWithNumber', {
              majorVersion: cellProps.row.original.majorVersion,
            })}
          </span>
        );
      },
    }),

    javaVersionsColumnHelper.accessor('path', {
      header: () => t('javaVersion.path'),
      cell: (cellProps) => (
        <JavaVersionPath
          majorVersion={cellProps.row.original.majorVersion}
          value={cellProps.row.original.path}
          disabled={isInstalling?.(cellProps.row.original.majorVersion)}
        />
      ),
      meta: {
        stretch: true,
        // A narrow table gives the path a line of its own. The important mark beats the inline
        // width that stretches the column.
        class: '@max-lg:col-span-full @max-lg:row-start-2 @max-lg:max-w-none!',
      },
    }),

    javaVersionsColumnHelper.display({
      id: 'status',
      minSize: 160,
      header: () => t('javaVersion.status'),
      cell: (cellProps) => (
        // Names the button's row: every version has a "Test" button.
        <div
          class='w-full'
          role='group'
          aria-label={t('javaVersion.versionWithNumber', {
            majorVersion: cellProps.row.original.majorVersion,
          })}
        >
          <JavaVersionStatusButton
            class='w-full whitespace-nowrap'
            majorVersion={cellProps.row.original.majorVersion}
            path={cellProps.row.original.path}
            isInstalling={isInstalling?.(cellProps.row.original.majorVersion)}
          />
        </div>
      ),
      meta: {
        center: true,
      },
    }),

    javaVersionsColumnHelper.display({
      id: 'actions',
      maxSize: 80,
      cell: (cellProps) => {
        const majorVersion = () => cellProps.row.original.majorVersion;

        return (
          <JavaVersionActions
            majorVersion={majorVersion()}
            isInstalling={isInstalling?.(cellProps.row.original.majorVersion)}
            onInstallRecommended={() => onInstallRecommended?.(majorVersion())}
            onDetect={() => onDetect?.(majorVersion())}
            onBrowse={() => onBrowse?.(majorVersion())}
          />
        );
      },
    }),
  ]);
};
