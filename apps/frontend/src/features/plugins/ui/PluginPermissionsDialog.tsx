import type { DialogRootProps } from '@kobalte/core/dialog';

import { omit, Show, type Component } from 'solid-js';

import { InlineError } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogScrollArea,
  DialogTitle,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { PluginId } from '../model/pluginManifest';

import { isStalePreviewError } from '../api/pluginImportQueries';
import {
  useConfirmPluginPermissions,
  usePluginPermissionsPreview,
} from '../api/pluginPermissionsQueries';
import { useCancelFocus } from '../lib/useCancelFocus';
import { usePreviewConfirmation } from '../lib/usePreviewConfirmation';
import {
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
} from '../model/dialogLayout';
import { PluginPermissionsReview } from './PluginPermissionsReview';
import { PreviewPending } from './PreviewPending';

type PluginPermissionsQuestion = {
  pluginId: PluginId;
  /** The plugin's name with its id. */
  pluginLabel: string;
  /** The core knows the user agreed; the plugin is still to be enabled. */
  onConfirmed: () => void;
};

const PluginPermissionsBody: Component<
  PluginPermissionsQuestion & {
    confirmPermissions: ReturnType<typeof useConfirmPluginPermissions>;
    cancelRef: (button: HTMLButtonElement) => void;
    onCancel: () => void;
  }
> = (props) => {
  const [{ t }] = useTranslation();

  const preview = usePluginPermissionsPreview(() => props.pluginId);
  const { isFetching } = preview;

  // The core is given back what stands for the files shown, and takes the agreement for them alone.
  const { ready, canConfirm, confirm, failure } = usePreviewConfirmation(
    preview,
    {
      isHeldAtFirst: true,
      onConfirm: async ({ token }) => {
        await props.confirmPermissions.mutate({ id: props.pluginId, token });
        props.onConfirmed();
      },
    },
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle class={PLUGIN_DIALOG_TITLE_CLASS}>
          {t('plugins.permissionsDialog.title', { name: props.pluginLabel })}
        </DialogTitle>
        <DialogDescription>
          {t(
            ready()?.diff
              ? 'plugins.permissionsDialog.changed'
              : 'plugins.permissionsDialog.description',
          )}
        </DialogDescription>
      </DialogHeader>

      <DialogScrollArea class='gap-4'>
        {/* Here and not in a toast: those are out of reach under this question. */}
        <Show when={failure()}>
          {(error) => (
            <Show
              when={isStalePreviewError(error())}
              fallback={
                <InlineError
                  role='alert'
                  error={error()}
                  fallback={t('plugins.permissionsDialog.saveError')}
                />
              }
            >
              <p role='alert' class='text-sm text-warning-soft-foreground'>
                {t('plugins.permissionsDialog.stale')}
              </p>
            </Show>
          )}
        </Show>

        {/* keyed: the preview goes away while its sections still read it */}
        <Show
          when={ready()}
          keyed
          fallback={
            <PreviewPending
              isFetching={isFetching()}
              error={preview.error()}
              errorText={t('plugins.permissionsDialog.previewError')}
            />
          }
        >
          {(data) => <PluginPermissionsReview preview={data} />}
        </Show>
      </DialogScrollArea>

      <DialogFooter>
        <Button
          ref={props.cancelRef}
          variant='outline'
          disabled={props.confirmPermissions.isPending}
          onClick={() => props.onCancel()}
        >
          {t('plugins.permissionsDialog.cancel')}
        </Button>
        <Button
          disabled={!canConfirm() || props.confirmPermissions.isPending}
          loading={props.confirmPermissions.isPending}
          onClick={() => void confirm()}
        >
          {t('plugins.permissionsDialog.confirm')}
        </Button>
      </DialogFooter>
    </>
  );
};

export type PluginPermissionsDialogProps = DialogRootProps &
  PluginPermissionsQuestion;

/**
 * Asks about a plugin whose permissions the user has not agreed to, such as one copied into the
 * plugins folder by hand, before it is enabled.
 */
export const PluginPermissionsDialog: Component<
  PluginPermissionsDialogProps
> = (props) => {
  const others = omit(
    props,
    'pluginId',
    'pluginLabel',
    'onConfirmed',
    'onOpenChange',
  );

  const confirmPermissions = useConfirmPluginPermissions();
  const { cancelRef, onOpenAutoFocus } = useCancelFocus();

  const handleOpenChange = (open: boolean) => {
    // Closed while the answer is being saved, the dialog would read as a refusal.
    if (open || !confirmPermissions.isPending) {
      props.onOpenChange?.(open);
    }
  };

  return (
    <Dialog {...others} coversToasts onOpenChange={handleOpenChange}>
      <DialogContent
        class={cn(PLUGIN_DIALOG_CLASS, 'max-h-[85vh]')}
        onOpenAutoFocus={onOpenAutoFocus}
      >
        <PluginPermissionsBody
          pluginId={props.pluginId}
          pluginLabel={props.pluginLabel}
          onConfirmed={props.onConfirmed}
          confirmPermissions={confirmPermissions}
          cancelRef={cancelRef}
          onCancel={() => handleOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
};
