import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';

import type { PluginUpdatePreview } from '../model/plugin';

import { getSettingsAccess } from '../model/pluginAccess';
import { getPreviousSource } from '../model/pluginUpdateSource';
import { PluginAccessList } from './PluginAccessList';
import { TechnicalText } from './TechnicalText';

/**
 * Where an update is downloaded from: whoever confirms the update confirms that too. A source
 * other than the one the plugin was installed from is a warning, with the access the code from
 * there would get.
 */
export const PluginUpdateSource: Component<{
  source: PluginUpdatePreview['source'];
  settings: PluginUpdatePreview['settings'];
}> = (props) => {
  const [{ t }] = useTranslation();

  const access = () => getSettingsAccess(props.settings, t);

  const repository = () => (
    <div class='gap-1 flex flex-col'>
      <FieldLabel>{t('plugins.updateDialog.source')}</FieldLabel>
      <TechnicalText class='font-bold' value={props.source.identifier} />
    </div>
  );

  return (
    <div
      class='text-sm flex shrink-0 flex-col'
      data-testid='plugin-update-source'
    >
      <Show
        when={getPreviousSource(props.source)}
        fallback={
          <>
            {repository()}
            <Show when={props.source.status.type === 'unconfirmed'}>
              <p class='mt-1 text-muted-foreground'>
                {t('plugins.updateDialog.sourceUnconfirmed')}
              </p>
            </Show>
          </>
        }
      >
        {(previous) => (
          <div
            role='alert'
            class='gap-3 rounded-md p-3 flex flex-col border border-warning'
          >
            <span class='font-medium text-warning-soft-foreground'>
              {t('plugins.updateDialog.sourceChanged')}
            </span>
            {repository()}
            {/* Under one another in the same letters: a look-alike name stands out. */}
            <div class='gap-1 flex flex-col'>
              <FieldLabel>
                {t('plugins.updateDialog.previousSource')}
              </FieldLabel>
              <TechnicalText class='font-bold' value={previous()} />
            </div>
            <Show when={access().length > 0}>
              <PluginAccessList
                label={t('plugins.replacement.kept')}
                access={access()}
              />
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
};
