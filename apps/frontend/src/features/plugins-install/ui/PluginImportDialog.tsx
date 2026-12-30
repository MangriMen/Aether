import { createSignal, Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import {
  DialogScrollArea,
  isStalePreviewError,
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
  showInvisible,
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
import { cn } from '@/shared/utils';

import { PluginInstallDetails } from './PluginInstallDetails';

const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

const PluginImportBody: Component<{
  path: string;
  importPlugin: ReturnType<typeof useImportPlugin>;
  cancelRef: (button: HTMLButtonElement) => void;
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
        <DialogTitle class={PLUGIN_DIALOG_TITLE_CLASS}>
          {t('plugins.importDialog.title', {
            name: showInvisible(fileName(props.path)),
          })}
        </DialogTitle>
      </DialogHeader>

      <DialogScrollArea class='gap-4'>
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
      </DialogScrollArea>

      <DialogFooter>
        <Button
          ref={props.cancelRef}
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

  let cancelButton: HTMLButtonElement | undefined;

  // The refusal holds the focus, not the scrolling part that comes before it.
  const focusCancel = (event: Event) => {
    event.preventDefault();
    cancelButton?.focus();
  };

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
      <DialogContent
        class={cn(PLUGIN_DIALOG_CLASS, 'max-h-[85vh]')}
        onOpenAutoFocus={focusCancel}
      >
        <Show when={props.path} keyed>
          {(path) => (
            <PluginImportBody
              path={path}
              importPlugin={importPlugin}
              cancelRef={(button) => (cancelButton = button)}
              onClose={props.onClose}
            />
          )}
        </Show>
      </DialogContent>
    </Dialog>
  );
};
