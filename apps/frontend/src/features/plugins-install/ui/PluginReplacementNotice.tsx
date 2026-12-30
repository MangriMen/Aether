import { For, Show, type Component } from 'solid-js';

import { PluginUpdateDiffView, TechnicalText } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';

import {
  getKeptAccess,
  type PluginReplacement,
} from '../model/pluginReplacement';

export type PluginReplacementNoticeProps = {
  replaces: PluginReplacement;
  /** Said when the plugin would no longer come from where it came. */
  sourceChange?: string;
};

/** What installing over an installed plugin replaces, and what the new build inherits. */
export const PluginReplacementNotice: Component<
  PluginReplacementNoticeProps
> = (props) => {
  const [{ t }] = useTranslation();

  const access = () => getKeptAccess(props.replaces.settings, t);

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
          <span class='text-sm text-warning-soft-foreground'>{warning()}</span>
        )}
      </Show>

      <Show when={props.replaces.enabled}>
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
        <div class='gap-1.5 flex flex-col'>
          <FieldLabel>{t('plugins.replacement.kept')}</FieldLabel>
          <ul class='text-sm'>
            <For each={access()}>
              {(entry) => (
                <li class='wrap-anywhere'>
                  <TechnicalText value={entry.target} />
                  <Show when={entry.mode}>{(mode) => ` (${mode()})`}</Show>
                </li>
              )}
            </For>
          </ul>
        </div>
      </Show>

      <Show when={props.replaces.installed}>
        {(installed) => <PluginUpdateDiffView diff={installed().diff} />}
      </Show>
    </div>
  );
};
