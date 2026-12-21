import type { Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { useStorageUsage } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsPane } from '@/shared/settings-layout';
import { QueryBoundary, Skeleton } from '@/shared/ui-kit';

import { DiskUsage } from '../ui/DiskUsage';
import { ClearCacheEntry } from './ClearCacheEntry';

export type StoragePaneProps = SettingsPaneProps;

export const StoragePane: Component<StoragePaneProps> = (props) => {
  const [{ t }] = useTranslation();

  const disk = useStorageUsage();

  return (
    <SettingsPane label={t('settings.tab.storage')} {...props}>
      <QueryBoundary
        query={disk}
        fallback={<Skeleton class='h-24 w-full rounded-lg' />}
        errorVariant='inline'
        errorMessage={t('settings.storage.diskLoadFailed')}
        retryLabel={t('common.retry')}
      >
        {(data) => <DiskUsage usage={data()} />}
      </QueryBoundary>
      <ClearCacheEntry variant='card' />
    </SettingsPane>
  );
};
