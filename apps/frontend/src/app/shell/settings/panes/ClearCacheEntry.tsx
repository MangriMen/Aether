import { latest, Show, type Component } from 'solid-js';

import type { SettingsEntryProps } from '@/shared/settings-layout';

import { CONTENT_QUERY_KEYS } from '@/features/content';
import {
  useCacheBusy,
  useCacheUsage,
  useClearCache,
} from '@/features/settings';
import { formatBytes, sumBytes } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { SettingsEntry } from '@/shared/settings-layout';
import { Button, QueryBoundary, Skeleton } from '@/shared/ui-kit';

export type ClearCacheEntryProps = SettingsEntryProps;

export const ClearCacheEntry: Component<ClearCacheEntryProps> = (props) => {
  const [{ t, locale }] = useTranslation();

  const usage = useCacheUsage();
  const busy = useCacheBusy();

  // What the content lists showed from the cache is fetched again.
  const clearCache = useClearCache((queryClient) => {
    void queryClient.invalidateQueries({ queryKey: CONTENT_QUERY_KEYS.SELF });
  });

  // Read without a boundary: the size waits under its own, the button does not. Before the
  // first answer the data suspends, so it is read only once there is one; `latest` keeps a
  // refetch on opening from holding the page.
  const isBusy = () =>
    (busy.isSuccess || busy.isRefetchError) && latest(() => busy.data);

  // Unknown while the answer is on its way. When it could not be had, the core refuses a clear
  // that is not allowed, so a failed question must not block the button for good.
  const isBlocked = () => clearCache.isPending || busy.isPending || isBusy();

  return (
    <SettingsEntry
      title={t('settings.storage.cache')}
      description={
        <>
          <span>{t('settings.storage.cacheDescription')}</span>
          <QueryBoundary
            query={usage}
            fallback={<Skeleton class='mt-1 h-5 w-32 rounded-sm' />}
            errorVariant='inline'
            errorClass='mt-2'
            errorMessage={t('settings.storage.loadFailed')}
            retryLabel={t('common.retry')}
          >
            {(data) => (
              <span class='font-medium block'>
                {t('settings.storage.size', {
                  size: formatBytes(sumBytes(data().entries), locale()),
                })}
              </span>
            )}
          </QueryBoundary>
          <Show when={isBusy()}>
            <span class='text-warning block'>{t('settings.storage.busy')}</span>
          </Show>
        </>
      }
      variant={props.variant}
    >
      <Button
        variant='default'
        disabled={isBlocked()}
        onClick={() => clearCache.mutate()}
      >
        {t('settings.storage.clear')}
      </Button>
    </SettingsEntry>
  );
};
