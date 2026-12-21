import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  QueryBoundary,
  SkeletonList,
  type QueryBoundaryQuery,
} from '@/shared/ui-kit';

import type { DefaultInstanceSettings } from '../model/defaultInstanceSettings';

export type DefaultInstanceSettingsBoundaryProps = {
  /** `useDefaultInstanceSettings()` of the caller, called outside the boundary. */
  query: QueryBoundaryQuery<DefaultInstanceSettings>;
  /** How many form cards the skeleton stands for. */
  skeletonCount?: number;
  /** Rendered once the settings are loaded; they get them to pass down as props. */
  children: (settings: Accessor<DefaultInstanceSettings>) => JSX.Element;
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
      {/* Declares its parameter, so the boundary passes the settings whatever form the
          caller's function takes (defaults, rest parameters). */}
      {(settings: Accessor<DefaultInstanceSettings>) =>
        props.children(settings)
      }
    </QueryBoundary>
  );
};
