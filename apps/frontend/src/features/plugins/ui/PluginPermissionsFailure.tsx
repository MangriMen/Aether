import { Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';

import { isStalePreviewError } from '../api/pluginImportQueries';

/** Why the answer about a plugin's permissions did not go through. */
export const PluginPermissionsFailure: Component<{
  error: unknown;
  /** The user wanted the plugin without the new access. */
  isDecline: boolean;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <Show
      when={isStalePreviewError(props.error)}
      fallback={
        <>
          <Show when={props.isDecline}>
            <p role='alert' class='text-sm text-destructive-soft-foreground'>
              {t('plugins.permissionsDialog.declineError')}
            </p>
          </Show>
          <InlineError
            // One alert: a second at the same moment would cut the first one off.
            role={props.isDecline ? undefined : 'alert'}
            error={props.error}
            fallback={
              props.isDecline
                ? undefined
                : t('plugins.permissionsDialog.saveError')
            }
          />
        </>
      }
    >
      <p role='alert' class='text-sm text-warning-soft-foreground'>
        {t('plugins.permissionsDialog.stale')}
      </p>
    </Show>
  );
};
