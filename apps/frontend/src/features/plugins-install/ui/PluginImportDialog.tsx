import { createMemo, createSignal, Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import {
  isStalePreviewError,
  useImportPlugin,
  usePluginImportPreview,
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

  // Only a preview read to the end can be confirmed: a read that failed leaves the previous
  // answer in `data`, which may no longer be what the file holds.
  const ready = createMemo(() => {
    const data = preview.data();

    return data && !isFetching() && !preview.error() ? data : undefined;
  });

  // Not `isPending`: a second click can come before it is seen.
  let isImporting = false;

  const handleImport = async () => {
    const data = ready();

    if (!data || isImporting) {
      return;
    }

    isImporting = true;
    setStale(false);

    try {
      await props.importPlugin.mutate({
        id: data.manifest.id,
        name: data.manifest.name,
        path: props.path,
        archiveSha256: data.archiveSha256,
        replacesToken: data.replaces?.token ?? null,
      });

      props.onClose();
    } catch (error) {
      // What would be installed now is shown again before another try.
      setStale(isStalePreviewError(error));
      preview.refetch();
    } finally {
      isImporting = false;
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle class='break-all'>
          {t('plugins.importDialog.title', { name: fileName(props.path) })}
        </DialogTitle>
      </DialogHeader>

      <div class='min-h-0 gap-4 flex flex-col overflow-y-auto'>
        <Show when={isStale()}>
          <p role='alert' class='text-sm text-warning'>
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
          onClick={() => void handleImport()}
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
