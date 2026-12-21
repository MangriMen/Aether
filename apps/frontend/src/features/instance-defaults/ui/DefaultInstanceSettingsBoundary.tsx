import type { JSX } from '@solidjs/web';

import { useTranslation } from '@/shared/i18n';
import {
  QueryBoundary,
  SkeletonList,
  type QueryBoundaryQuery,
} from '@/shared/ui-kit';

export type DefaultInstanceSettingsBoundaryProps = {
  /**
   * `useDefaultInstanceSettings()` of the caller. The children take the settings from it, as
   * props: a second observer of the query mounted under the boundary after a failed load and a
   * retry never settles (solid-query 6.0.0-rc.7).
   */
  query: QueryBoundaryQuery;
  /** How many form cards the skeleton stands for. */
  skeletonCount?: number;
  /** Rendered once the default settings are loaded; they may read them. */
  children: JSX.Element;
};

/** Waits for the default instance settings, with a skeleton and a retry if they fail to load. */
export const DefaultInstanceSettingsBoundary = (
  props: DefaultInstanceSettingsBoundaryProps,
) => {
  const [{ t }] = useTranslation();

  return (
    <QueryBoundary
      query={props.query}
      fallback={
        <div class='gap-4 flex flex-col'>
          <SkeletonList
            itemsCount={props.skeletonCount ?? 1}
            class='h-40 rounded-md'
          />
        </div>
      }
      errorVariant='inline'
      errorMessage={t('settings.defaultInstanceSettingsLoadFailed')}
      retryLabel={t('common.retry')}
    >
      {props.children}
    </QueryBoundary>
  );
};
