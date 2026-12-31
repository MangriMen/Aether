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
 * other than the one the plugin was installed from is a warning. Unless the launcher knows the
 * source, it may be another one than the user gave access to: that access is shown.
 */
export const PluginUpdateSource: Component<{
  source: PluginUpdatePreview['source'];
  settings: PluginUpdatePreview['settings'];
  /** Another alert beside it is read out: a second at the same moment would cut it off. */
  isQuiet?: boolean;
}> = (props) => {
  const [{ t }] = useTranslation();

  const access = () => getSettingsAccess(props.settings, t);

  const repository = () => (
    <div class='gap-1 flex flex-col'>
      <FieldLabel>{t('plugins.updateDialog.source')}</FieldLabel>
      <TechnicalText class='font-bold' value={props.source.identifier} />
    </div>
  );

  const inheritedAccess = () => (
    <PluginAccessList label={t('plugins.replacement.kept')} access={access()} />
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
              <Show when={access().length > 0}>
                <div class='mt-3'>{inheritedAccess()}</div>
              </Show>
            </Show>
          </>
        }
      >
        {(previous) => (
          <div
            role={props.isQuiet ? undefined : 'alert'}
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
            <Show
              when={access().length > 0}
              fallback={<span>{t('plugins.replacement.keptCache')}</span>}
            >
              {inheritedAccess()}
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
};
