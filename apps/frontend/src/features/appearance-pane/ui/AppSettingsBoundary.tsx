import type { JSX } from '@solidjs/web';
import type { Accessor } from 'solid-js';

import { useAppSettings, type AppSettings } from '@/features/settings';
import { useTranslation } from '@/shared/i18n';
import { QueryBoundary } from '@/shared/ui-kit';

export type AppSettingsBoundaryProps = {
  /** Stands for the control until the settings answer. */
  fallback: JSX.Element;
  /** Rendered once the settings are loaded; they get them to pass down as props. */
  children: (settings: Accessor<AppSettings>) => JSX.Element;
};

/**
 * Waits for the app settings around a single control, so the rest of the pane does not wait,
 * with a retry if they fail to load. Observes them itself, outside its boundary.
 */
export const AppSettingsBoundary = (props: AppSettingsBoundaryProps) => {
  const [{ t }] = useTranslation();

  const appSettings = useAppSettings();

  return (
    <QueryBoundary
      query={appSettings}
      fallback={props.fallback}
      errorVariant='inline'
      errorMessage={t('common.loadFailed')}
      retryLabel={t('common.retry')}
    >
      {/* Declares its parameter, so the boundary passes the settings whatever form the
          caller's function takes. */}
      {(settings: Accessor<AppSettings>) => props.children(settings)}
    </QueryBoundary>
  );
};
