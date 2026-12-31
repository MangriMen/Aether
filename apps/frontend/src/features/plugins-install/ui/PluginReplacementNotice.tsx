import { Show, type Component } from 'solid-js';

import {
  getSettingsAccess,
  PluginAccessList,
  PluginUpdateDiffView,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';

import type { PluginReplacement } from '../model/pluginReplacement';

export type PluginReplacementNoticeProps = {
  replaces: PluginReplacement;
  /** Said when the plugin would no longer come from where it came. */
  sourceChange?: string;
  /** Said when it seems to come from the same place, and that is not certain. */
  sourceNote?: string;
};

/** What installing over an installed plugin replaces, and what the new build inherits. */
export const PluginReplacementNotice: Component<
  PluginReplacementNoticeProps
> = (props) => {
  const [{ t }] = useTranslation();

  // The access already given to the installed plugin, which the new build gets as it is.
  const access = () => getSettingsAccess(props.replaces.settings, t);

  return (
    <div
      class='gap-3 rounded-md p-3 flex shrink-0 flex-col border border-warning'
      data-testid='plugin-replacement'
    >
      <span class='text-sm font-medium'>
        <Show
          when={props.replaces.installed}
          fallback={t('plugins.replacement.replacesUnreadable')}
        >
          {(installed) => (
            <span>
              {t('plugins.replacement.replaces', {
                version: installed().version,
              })}
            </span>
          )}
        </Show>
      </span>

      <Show when={props.sourceChange}>
        {(warning) => (
          <span class='text-sm wrap-anywhere text-warning-soft-foreground'>
            {warning()}
          </span>
        )}
      </Show>
      <Show when={props.sourceNote}>
        {(note) => <span class='text-sm text-muted-foreground'>{note()}</span>}
      </Show>

      <Show when={props.replaces.enabled && !props.replaces.hasUnagreedAccess}>
        <span class='text-sm text-warning-soft-foreground'>
          {t('plugins.replacement.enabled')}
        </span>
      </Show>

      <Show
        when={access().length > 0}
        fallback={
          <span class='text-sm'>{t('plugins.replacement.keptCache')}</span>
        }
      >
        <PluginAccessList
          label={t('plugins.replacement.kept')}
          access={access()}
        />
      </Show>
      <Show when={props.replaces.hasUnagreedAccess}>
        <span class='text-sm text-warning-soft-foreground'>
          {t('plugins.replacement.unagreedAccess')}
        </span>
      </Show>

      <Show when={props.replaces.installed}>
        {(installed) => <PluginUpdateDiffView diff={installed().diff} />}
      </Show>
    </div>
  );
};
