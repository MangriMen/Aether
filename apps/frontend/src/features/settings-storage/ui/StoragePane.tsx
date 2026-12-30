import type { Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { useStorageUsage } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { SettingsGroup, SettingsPane } from '@/shared/settings-layout';
import { QueryBoundary, Skeleton } from '@/shared/ui-kit';

import { ClearCacheEntry } from './ClearCacheEntry';
import { DiskUsage } from './DiskUsage';

export type StoragePaneProps = SettingsPaneProps;

export const StoragePane: Component<StoragePaneProps> = (props) => {
  const [{ t }] = useTranslation();

  const disk = useStorageUsage();

  return (
    <SettingsPane label={t('settings.tab.storage')} {...props}>
      <SettingsGroup>
        <QueryBoundary
          query={disk}
          fallback={<Skeleton class='m-4 h-24 rounded-lg' />}
          errorVariant='inline'
          errorClass='px-4 py-3'
          errorMessage={t('settings.storage.diskLoadFailed')}
        >
          {(data) => <DiskUsage usage={data()} />}
        </QueryBoundary>
        <ClearCacheEntry />
      </SettingsGroup>
    </SettingsPane>
  );
};
