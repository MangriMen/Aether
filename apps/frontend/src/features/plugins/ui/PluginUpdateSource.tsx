import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { PluginUpdatePreview } from '../model/plugin';

import { getSettingsAccess } from '../model/pluginAccess';
import {
  getUpdateSourceNote,
  getUpdateSourceWarning,
} from '../model/pluginUpdateSource';
import { PluginAccessList } from './PluginAccessList';
import { PluginRepository } from './PluginRepository';
import { PluginSourceWarning } from './PluginSourceWarning';

/**
 * Where an update is downloaded from: whoever confirms the update confirms that too. A source
 * other than the one the plugin was installed from, or its folder names, is a warning. Unless the
 * launcher knows the source, it may be another one than the user gave access to: that access is
 * shown.
 */
export const PluginUpdateSource: Component<{
  source: PluginUpdatePreview['source'];
  settings: PluginUpdatePreview['settings'];
  /** Another alert beside it is read out: a second at the same moment would cut it off. */
  isQuiet?: boolean;
}> = (props) => {
  const [{ t }] = useTranslation();

  const access = () => getSettingsAccess(props.settings, t);

  const inheritedAccess = () => (
    <PluginAccessList label={t('plugins.replacement.kept')} access={access()} />
  );

  return (
    <div
      class='text-sm flex shrink-0 flex-col'
      data-testid='plugin-update-source'
    >
      <Show
        when={getUpdateSourceWarning(props.source, t)}
        fallback={
          <>
            <PluginRepository
              label={t('plugins.updateDialog.source')}
              identifier={props.source.identifier}
            />
            <Show when={getUpdateSourceNote(props.source, t)}>
              {(note) => (
                <>
                  <p class='mt-1 text-muted-foreground'>{note()}</p>
                  <Show when={access().length > 0}>
                    <div class='mt-3'>{inheritedAccess()}</div>
                  </Show>
                </>
              )}
            </Show>
          </>
        }
      >
        {(warning) => (
          <PluginSourceWarning
            identifier={props.source.identifier}
            warning={warning()}
            isQuiet={props.isQuiet}
          >
            <Show
              when={access().length > 0}
              fallback={<span>{t('plugins.replacement.keptCache')}</span>}
            >
              {inheritedAccess()}
            </Show>
          </PluginSourceWarning>
        )}
      </Show>
    </div>
  );
};
