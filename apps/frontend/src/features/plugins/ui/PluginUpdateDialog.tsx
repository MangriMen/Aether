import { createMemo, Show, type Component } from 'solid-js';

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
import { getPluginLabel } from '../model/plugin';
import { PluginAllowedHostsSection } from './PluginAllowedHostsSection';
import { PluginCapabilitiesSection } from './PluginCapabilitiesSection';
import { PluginHostFunctionsSection } from './PluginHostFunctionsSection';
import { PluginUpdateDiffView } from './PluginUpdateDiffView';

const PluginUpdateBody: Component<{
  plugin: Plugin;
  tag: string;
  onClose: () => void;
}> = (props) => {
  const [{ t }] = useTranslation();

  const pluginId = () => props.plugin.manifest.metadata.id;
  const preview = usePluginUpdatePreview(pluginId, () => props.tag);
  const updatePlugin = useUpdatePlugin();

  // Only a preview of this tag, read to the end, can be confirmed: the update is given the hash
  // of the archive it shows and installs that archive or nothing. A read that failed leaves the
  // previous answer in `data`, which may no longer be what the release holds.
  const { isFetching } = preview;

  const ready = createMemo(() => {
    const data = preview.data();

    return data &&
      data.release.tag === props.tag &&
      !isFetching() &&
      !preview.error()
      ? data
      : undefined;
  });

  const handleUpdate = async () => {
    const data = ready();

    if (!data) {
      return;
    }

    try {
      await updatePlugin.mutate({
        id: pluginId(),
        tag: data.release.tag,
        archiveSha256: data.release.archiveSha256,
      });
      props.onClose();
    } catch {
      // The mutation shows the error. The release may have changed since the preview: what it
      // asks for now is shown again before another try.
      preview.refetch();
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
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

      <Show
        when={ready()}
        fallback={
          <Show
            when={!isFetching() && preview.error()}
            fallback={
              <p class='text-sm text-muted-foreground'>{t('common.loading')}</p>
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
            <details class='text-sm'>
              <summary class='cursor-pointer text-muted-foreground'>
                {t('plugins.updateDialog.allPermissions')}
              </summary>
              <div class='mt-3 gap-4 flex flex-col'>
                <Show when={data().release.capabilities}>
                  {(capabilities) => (
                    <PluginCapabilitiesSection capabilities={capabilities()} />
                  )}
                </Show>
                <PluginAllowedHostsSection
                  allowedHosts={data().release.manifest.allowedHosts}
                  wideHosts={data().release.manifest.wideAllowedHosts}
                />
                <PluginHostFunctionsSection
                  hostFunctions={data().release.manifest.hostFunctions}
                  risks={data().release.manifest.hostFunctionRisks}
                />
              </div>
            </details>
          </>
        )}
      </Show>

      <DialogFooter>
        <Button
          variant='outline'
          disabled={updatePlugin.isPending}
          onClick={() => props.onClose()}
        >
          {t('common.cancel')}
        </Button>
        <Button
          variant={ready()?.diff.addsRisk ? 'warning' : 'default'}
          disabled={!ready() || updatePlugin.isPending}
          loading={updatePlugin.isPending}
          onClick={() => void handleUpdate()}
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
      <DialogContent>
        <Show when={props.tag} keyed>
          {(tag) => (
            <PluginUpdateBody
              plugin={props.plugin}
              tag={tag}
              onClose={props.onClose}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
