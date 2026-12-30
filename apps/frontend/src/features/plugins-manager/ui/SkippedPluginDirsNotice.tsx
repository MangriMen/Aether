import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import { For, Show, type Component } from 'solid-js';

import {
  ErrorDetails,
  getErrorDetails,
  getTranslatedError,
} from '@/features/errors';
import {
  TechnicalText,
  useSkippedPluginDirs,
  type SkippedPluginDir,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';

/** Tells why a folder in the plugins folder is not among the plugins. */
export const SkippedPluginDirsNotice: Component = () => {
  const [{ t }] = useTranslation();

  const dirs = useSkippedPluginDirs();

  const skippedDirs = () => {
    const loaded = dirs.data();

    return loaded?.length ? loaded : undefined;
  };

  const reason = (dir: SkippedPluginDir) =>
    dir.reason.code === 'INVALID_NAME'
      ? t('plugins.skippedDirs.invalidName')
      : `${t('plugins.skippedDirs.loadFailed')}: ${getTranslatedError(dir.reason.payload.error, t)}`;

  const details = (dir: SkippedPluginDir) =>
    dir.reason.code === 'LOAD_FAILED'
      ? getErrorDetails(dir.reason.payload.error)
      : undefined;

  return (
    <Show when={skippedDirs()}>
      {(skipped) => (
        <div
          role='alert'
          class={`
            mb-2 gap-2 p-3 flex items-start rounded-md border
            border-warning/50 text-sm
          `}
        >
          <IconMdiAlertOutline class='mt-0.5 shrink-0 text-warning-soft-foreground' />
          <div class='min-w-0 gap-1 flex flex-col'>
            <span>{t('plugins.skippedDirs.title')}</span>
            <ul class='list-disc pl-4'>
              <For each={skipped()}>
                {(dir) => (
                  <li class='wrap-anywhere'>
                    <TechnicalText class='font-bold' value={dir.dirName} />:{' '}
                    {reason(dir)}
                    <Show when={details(dir)}>
                      {(text) => <ErrorDetails details={text()} />}
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </div>
      )}
    </Show>
  );
};
