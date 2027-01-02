import type { DialogRootProps } from '@kobalte/core/dialog';

import { omit, Show, type Component } from 'solid-js';

import type { PluginPermissionsPreviewDto } from '@/platform/bindings/plugin';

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

import {
  useAnswerPluginPermissions,
  usePluginPermissionsPreview,
} from '../api/pluginPermissionsQueries';
import { useCancelFocus } from '../lib/useCancelFocus';
import { usePreviewConfirmation } from '../lib/usePreviewConfirmation';
import {
  PLUGIN_DIALOG_CLASS,
  PLUGIN_DIALOG_TITLE_CLASS,
} from '../model/dialogLayout';
import { PluginPermissionsFailure } from './PluginPermissionsFailure';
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
    answerPermissions: ReturnType<typeof useAnswerPluginPermissions>;
    cancelRef: (button: HTMLButtonElement) => void;
    onCancel: () => void;
  }
> = (props) => {
  const [{ t }] = useTranslation();

  const preview = usePluginPermissionsPreview(() => props.pluginId);
  const { isFetching } = preview;

  // The core is given back what stands for the files shown, and takes the answer for them alone.
  const answer =
    (declinesNewAccess: boolean) =>
    async ({ token }: PluginPermissionsPreviewDto) => {
      await props.answerPermissions.mutate({
        id: props.pluginId,
        token,
        declinesNewAccess,
      });
      props.onConfirmed();
    };

  const { ready, canConfirm, confirm, confirmWith, failure } =
    usePreviewConfirmation(preview, {
      isHeldAtFirst: true,
      onConfirm: answer(false),
    });

  const isPending = () => props.answerPermissions.isPending;
  // Of the last answer read, so that the buttons stay in place while it is read again.
  const canDecline = () => preview.data()?.canDeclineNewAccess ?? false;
  // The answer being saved, or the last one that could not be.
  const isDecline = () =>
    props.answerPermissions.variables?.declinesNewAccess ?? false;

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
            <PluginPermissionsFailure error={error()} isDecline={isDecline()} />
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
          disabled={isPending()}
          onClick={() => props.onCancel()}
        >
          {t('plugins.permissionsDialog.cancel')}
        </Button>
        <Show when={canDecline()}>
          <Button
            variant='secondary'
            disabled={!canConfirm() || (isPending() && !isDecline())}
            loading={isPending() && isDecline()}
            onClick={() => void confirmWith(answer(true))}
          >
            {t('plugins.permissionsDialog.decline')}
          </Button>
        </Show>
        {/* Beside the narrower way to say yes, the wider one does not stand out. */}
        <Button
          variant={canDecline() ? 'secondary' : 'default'}
          disabled={!canConfirm() || (isPending() && isDecline())}
          loading={isPending() && !isDecline()}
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

  const answerPermissions = useAnswerPluginPermissions();
  const { cancelRef, onOpenAutoFocus } = useCancelFocus();

  const handleOpenChange = (open: boolean) => {
    // Closed while the answer is being saved, the dialog would read as a refusal.
    if (open || !answerPermissions.isPending) {
      props.onOpenChange?.(open);
    }
  };

  return (
    <Dialog {...others} coversToasts onOpenChange={handleOpenChange}>
      <DialogContent
        // Wide enough for three buttons in a row in either language.
        class={cn(PLUGIN_DIALOG_CLASS, 'max-w-160 max-h-[85vh]')}
        onOpenAutoFocus={onOpenAutoFocus}
      >
        <PluginPermissionsBody
          pluginId={props.pluginId}
          pluginLabel={props.pluginLabel}
          onConfirmed={props.onConfirmed}
          answerPermissions={answerPermissions}
          cancelRef={cancelRef}
          onCancel={() => handleOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
};
