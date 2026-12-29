import { createSignal, Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import {
  isStalePreviewError,
  useImportPlugin,
  usePluginImportPreview,
  usePreviewConfirmation,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

import { PluginInstallDetails } from './PluginInstallDetails';

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

const PluginImportBody: Component<{
  path: string;
  importPlugin: ReturnType<typeof useImportPlugin>;
  onClose: () => void;
}> = (props) => {
  const [{ t }] = useTranslation();

  const preview = usePluginImportPreview(() => props.path);
  const [isStale, setStale] = createSignal(false);
  const { isFetching } = preview;

  const { ready, confirm } = usePreviewConfirmation(preview, {
    onConfirm: async (shown) => {
      setStale(false);

      try {
        await props.importPlugin.mutate({
          id: shown.manifest.id,
          name: shown.manifest.name,
          path: props.path,
          archiveSha256: shown.archiveSha256,
          replacesToken: shown.replaces?.token ?? null,
        });
      } catch (error) {
        setStale(isStalePreviewError(error));
        throw error;
      }

      props.onClose();
    },
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle class='break-all'>
          {t('plugins.importDialog.title', { name: fileName(props.path) })}
        </DialogTitle>
      </DialogHeader>

      <div class='min-h-0 gap-4 flex flex-col overflow-y-auto'>
        <Show when={isStale()}>
          <p role='alert' class='text-sm text-warning-soft-foreground'>
            {t('plugins.importDialog.changed')}
          </p>
        </Show>

        {/* keyed: the preview goes away while its sections still read it */}
        <Show
          when={ready()}
          keyed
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
                  fallback={t('plugins.importDialog.previewError')}
                />
              )}
            </Show>
          }
        >
          {(data) => (
            <PluginInstallDetails
              preview={data}
              fallbackName={data.manifest.id}
            />
          )}
        </Show>
      </div>

      <DialogFooter>
        <Button
          variant='outline'
          disabled={props.importPlugin.isPending}
          onClick={() => props.onClose()}
        >
          {t('common.cancel')}
        </Button>
        <Button
          disabled={!ready() || props.importPlugin.isPending}
          loading={props.importPlugin.isPending}
          onClick={() => void confirm()}
        >
          {t('plugins.install')}
        </Button>
      </DialogFooter>
    </>
  );
};

export type PluginImportDialogProps = {
  /** The archive to import; `null` keeps the dialog closed. */
  path: string | null;
  onClose: () => void;
};

/**
 * Shows what a local plugin archive asks for and what it would replace, and imports it once the
 * user confirms. The import installs exactly what is shown, or nothing.
 */
export const PluginImportDialog: Component<PluginImportDialogProps> = (
  props,
) => {
  const importPlugin = useImportPlugin();

  return (
    <Dialog
      open={props.path !== null}
      onOpenChange={(open) => {
        // Closed while the import runs, the dialog would read as a declined import.
        if (!open && !importPlugin.isPending) {
          props.onClose();
        }
      }}
    >
      <DialogContent class='max-h-[85vh] grid-rows-[auto_minmax(0,1fr)_auto]'>
        <Show when={props.path} keyed>
          {(path) => (
            <PluginImportBody
              path={path}
              importPlugin={importPlugin}
              onClose={props.onClose}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
