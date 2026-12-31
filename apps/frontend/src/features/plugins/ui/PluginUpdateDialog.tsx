import IconMdiAlertOutline from '~icons/mdi/alert-outline';
import { createEffect, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogDisclosure,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';

import type { Plugin } from '../model/plugin';

import { isStalePreviewError } from '../api/pluginImportQueries';
import {
  useIsUpdatingPlugin,
  usePluginUpdatePreview,
  useUpdatePlugin,
} from '../api/pluginUpdateQueries';
import { useCancelFocus } from '../lib/useCancelFocus';
import { usePreviewConfirmation } from '../lib/usePreviewConfirmation';
import {
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
} from '../model/dialogLayout';
import { getPluginLabel } from '../model/plugin';
import { getUpdateSourceWarning } from '../model/pluginUpdateSource';
import { PluginPermissionSections } from './PluginPermissionSections';
import { PluginUpdateDiffView } from './PluginUpdateDiffView';
import { PluginUpdateSource } from './PluginUpdateSource';
import { PreviewPending } from './PreviewPending';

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

  // The core is given back what was shown and installs that or nothing.
  const { ready, canConfirm, confirm, failure } = usePreviewConfirmation(
    preview,
    {
      // To update is to trust the source shown: a double click on the button that opened the
      // dialog must not do it.
      isHeldAtFirst: true,
      isCurrent: ({ release }) => release.tag === props.tag,
      onConfirm: async ({ release, source, token }) => {
        await updatePlugin.mutate({
          id: pluginId(),
          update: {
            sourceType: source.sourceType,
            identifier: source.identifier,
            repositoryId: source.repositoryId,
            tag: release.tag,
            archiveSha256: release.archiveSha256,
            token,
          },
        });
        props.onClose();
      },
    },
  );

  let cancelButton: HTMLButtonElement | undefined;

  // Both buttons were disabled for the update, so the focus is out of the dialog by now.
  createEffect(
    () => failure() !== undefined && !updatePlugin.isPending,
    (isAskedAgain) => {
      if (isAskedAgain) {
        cancelButton?.focus();
      }
    },
  );

  // Asks to check again, which takes something to check.
  const isStale = () => isStalePreviewError(failure()) && !preview.error();

  const isRisky = () => {
    const shown = ready();

    return (
      shown !== undefined &&
      (shown.diff.addsRisk ||
        getUpdateSourceWarning(shown.source, t) !== undefined)
    );
  };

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
            // The version is the plugin's and has no length limit: it must not push out the
            // warning and the buttons.
            <DialogDescription class='max-h-16 wrap-anywhere overflow-y-auto'>
              {t('plugins.updateDialog.description', {
                from: data().installedVersion,
                to: data().release.manifest.version,
              })}
            </DialogDescription>
          )}
        </Show>
      </DialogHeader>

      <DialogScrollArea class='gap-4'>
        <Show when={isStale()}>
          <p role='alert' class='text-sm text-warning-soft-foreground'>
            {t('plugins.updateDialog.stale')}
          </p>
        </Show>

        <Show
          when={ready()}
          fallback={
            <PreviewPending
              isFetching={isFetching()}
              error={preview.error()}
              errorText={t('plugins.updateDialog.previewError')}
            />
          }
        >
          {(data) => (
            <>
              <PluginUpdateSource
                source={data().source}
                settings={data().settings}
                isQuiet={isStale()}
              />
              <Show when={data().hasUnagreedAccess}>
                <p class='text-sm text-warning-soft-foreground'>
                  {t('plugins.replacement.unagreedAccess')}
                </p>
              </Show>
              <PluginUpdateDiffView diff={data().diff} />
              <DialogDisclosure
                label={t('plugins.updateDialog.allPermissions')}
              >
                <div class='mt-3 gap-4 flex flex-col'>
                  <PluginPermissionSections
                    manifest={data().release.manifest}
                    capabilities={data().release.capabilities}
                  />
                </div>
              </DialogDisclosure>
            </>
          )}
        </Show>
      </DialogScrollArea>

      <DialogFooter>
        <Button
          ref={(button: HTMLButtonElement) => {
            cancelButton = button;
            props.cancelRef(button);
          }}
          variant='outline'
          disabled={updatePlugin.isPending}
          onClick={() => props.onClose()}
        >
          {t('common.cancel')}
        </Button>
        <Button
          variant={isRisky() ? 'warning' : 'default'}
          leadingIcon={isRisky() ? IconMdiAlertOutline : undefined}
          disabled={!canConfirm() || updatePlugin.isPending}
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
 * Shows where a release of the plugin comes from and what it asks for against the installed
 * version, and updates to it once the user confirms. The update installs exactly what is shown,
 * or nothing.
 */
export const PluginUpdateDialog: Component<PluginUpdateDialogProps> = (
  props,
) => {
  const isUpdating = useIsUpdatingPlugin(
    () => props.plugin.manifest.metadata.id,
  );

  const { cancelRef, onOpenAutoFocus } = useCancelFocus();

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
      <DialogContent
        class={PLUGIN_DIALOG_CLASS}
        onOpenAutoFocus={onOpenAutoFocus}
      >
        <Show when={props.tag} keyed>
          {(tag) => (
            <PluginUpdateBody
              plugin={props.plugin}
              tag={tag}
              cancelRef={cancelRef}
              onClose={props.onClose}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
