import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import { Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

import type { Plugin } from '../model/plugin';

import {
  useIsUpdatingPlugin,
  usePluginUpdatePreview,
  useUpdatePlugin,
} from '../api/pluginUpdateQueries';
import { usePreviewConfirmation } from '../lib/usePreviewConfirmation';
import {
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
} from '../model/dialogLayout';
import { getPluginLabel } from '../model/plugin';
import { DialogScrollArea } from './DialogScrollArea';
import { PluginPermissionSections } from './PluginPermissionSections';
import { PluginUpdateDiffView } from './PluginUpdateDiffView';

const PluginUpdateBody: Component<{
  plugin: Plugin;
  tag: string;
  cancelRef: (button: HTMLButtonElement) => void;
  onClose: () => void;
}> = (props) => {
  const [{ t }] = useTranslation();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const preview = usePluginUpdatePreview(pluginId, () => props.tag);
  const updatePlugin = useUpdatePlugin();

  const { isFetching } = preview;

  // The update is given the hash of the archive shown and installs that archive or nothing.
  const { ready, confirm } = usePreviewConfirmation(preview, {
    isCurrent: ({ release }) => release.tag === props.tag,
    onConfirm: async ({ release }) => {
      await updatePlugin.mutate({
        id: pluginId(),
        tag: release.tag,
        archiveSha256: release.archiveSha256,
      });
      props.onClose();
    },
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle class={PLUGIN_DIALOG_TITLE_CLASS}>
          {t('plugins.updateDialog.title', {
            name: getPluginLabel(
              pluginId(),
              props.plugin.manifest.metadata.name,
            ),
          })}
        </DialogTitle>
        <Show when={ready()}>
          {(data) => (
            <DialogDescription>
              {t('plugins.updateDialog.description', {
                from: data().installedVersion,
                to: data().release.manifest.version,
              })}
            </DialogDescription>
          )}
        </Show>
      </DialogHeader>

      <DialogScrollArea>
        <Show
          when={ready()}
          fallback={
            <Show
              when={!isFetching() && preview.error()}
              fallback={
                <p class='text-sm text-muted-foreground'>
                  {t('common.loading')}
                </p>
              }
            >
              {(err) => (
                <InlineError
                  error={err()}
                  fallback={t('plugins.updateDialog.previewError')}
                />
              )}
            </Show>
          }
        >
          {(data) => (
            <>
              <PluginUpdateDiffView diff={data().diff} />
              <details class='text-sm shrink-0'>
                <summary
                  class='
                    rounded-sm cursor-pointer text-muted-foreground
                    focus-visible:ring-ring focus-visible:ring-2
                    focus-visible:outline-none focus-visible:ring-inset
                  '
                >
                  {t('plugins.updateDialog.allPermissions')}
                </summary>
                <div class='mt-3 gap-4 flex flex-col'>
                  <PluginPermissionSections
                    manifest={data().release.manifest}
                    capabilities={data().release.capabilities}
                  />
                </div>
              </details>
            </>
          )}
        </Show>
      </DialogScrollArea>

      <DialogFooter>
        <Button
          ref={props.cancelRef}
          variant='outline'
          disabled={updatePlugin.isPending}
          onClick={() => props.onClose()}
        >
          {t('common.cancel')}
        </Button>
        <Button
          variant={ready()?.diff.addsRisk ? 'warning' : 'default'}
          leadingIcon={ready()?.diff.addsRisk ? IconMdiAlertOutline : undefined}
          disabled={!ready() || updatePlugin.isPending}
          loading={updatePlugin.isPending}
          onClick={() => void confirm()}
        >
          {t('plugins.updateDialog.confirm')}
        </Button>
      </DialogFooter>
    </>
  );
};

export type PluginUpdateDialogProps = {
  plugin: Plugin;
  /** The release to update to, one the update check listed; `null` keeps the dialog closed. */
  tag: string | null;
  onClose: () => void;
};

/**
 * Shows what a release of the plugin asks for against the installed version and updates to it
 * once the user confirms. The update installs exactly the archive shown, or nothing.
 */
export const PluginUpdateDialog: Component<PluginUpdateDialogProps> = (
  props,
) => {
  const isUpdating = useIsUpdatingPlugin(
    () => props.plugin.manifest.metadata.id,
  );

  let cancelButton: HTMLButtonElement | undefined;

  // The refusal holds the focus, not the scrolling part that comes before it.
  const focusCancel = (event: Event) => {
    event.preventDefault();
    cancelButton?.focus();
  };

  return (
    <Dialog
      open={props.tag !== null}
      onOpenChange={(open) => {
        // Closed while the update runs, the dialog would read as a declined update: it stays
        // until the update is done.
        if (!open && !isUpdating()) {
          props.onClose();
        }
      }}
    >
      <DialogContent class={PLUGIN_DIALOG_CLASS} onOpenAutoFocus={focusCancel}>
        <Show when={props.tag} keyed>
          {(tag) => (
            <PluginUpdateBody
              plugin={props.plugin}
              tag={tag}
              cancelRef={(button) => (cancelButton = button)}
              onClose={props.onClose}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
