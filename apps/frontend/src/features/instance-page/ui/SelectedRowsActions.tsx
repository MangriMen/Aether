import type { ComponentProps } from '@solidjs/web';
import type { RowModel } from '@tanstack/table-core';

import IconMdiCancel from '~icons/mdi/cancel';
import IconMdiCheck from '~icons/mdi/check';
import IconMdiDelete from '~icons/mdi/delete';
import {
  createMemo,
  createSignal,
  Show,
  splitProps,
  type Component,
} from 'solid-js';

import type { AppTableFeatures } from '@/shared/ui-kit';

import {
  useDisableContents,
  useEnableContents,
  useRemoveContents,
  type ContentFile,
} from '@/features/content';
import { type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { RemoveContentsDialog } from './RemoveContentsDialog';

export type SelectedRowsActionsProps = ComponentProps<'div'> & {
  instanceId: Instance['id'];
  selectedRows: RowModel<AppTableFeatures, ContentFile>;
  /** Called after the files are removed, so the selection does not point at them. */
  onRemoved?: () => void;
};

export const SelectedRowsActions: Component<SelectedRowsActionsProps> = (
  props,
) => {
  const [local, others] = splitProps(props, [
    'instanceId',
    'selectedRows',
    'onRemoved',
    'class',
  ]);

  const [{ t }] = useTranslation();

  const selectedContents = createMemo(() =>
    local.selectedRows.rows.map((row) => row.original),
  );

  const selectionDisableStatus = createMemo(() =>
    selectedContents().reduce(
      (acc, item) => {
        acc[item.disabled ? 'disabled' : 'enabled']++;
        return acc;
      },
      { disabled: 0, enabled: 0 },
    ),
  );

  const getContentIds = () =>
    selectedContents().map((content) => content.contentPath);

  const { mutateAsync: enableInstanceContents } = useEnableContents();
  const { mutateAsync: disableInstanceContents } = useDisableContents();
  const { mutateAsync: removeInstanceContents } = useRemoveContents();

  const handleEnableContents = () => {
    enableInstanceContents({
      id: local.instanceId,
      paths: getContentIds(),
    }).catch(logError);
  };

  const handleDisableContents = () => {
    disableInstanceContents({
      id: local.instanceId,
      paths: getContentIds(),
    }).catch(logError);
  };

  const [confirmingRemove, setConfirmingRemove] = createSignal(false);

  const handleDeleteContents = () => {
    setConfirmingRemove(false);
    removeInstanceContents({
      id: local.instanceId,
      paths: getContentIds(),
    })
      .then(() => local.onRemoved?.())
      .catch(logError);
  };

  return (
    <div
      class={cn('gap-2 text-foreground flex items-center', local.class)}
      {...others}
    >
      <Show when={selectionDisableStatus().enabled > 0}>
        <CombinedTooltip
          label={t('common.disable')}
          as={IconButton}
          class='size-8 p-0 text-lg'
          variant='ghost'
          size='sm'
          icon={IconMdiCancel}
          onClick={handleDisableContents}
        />
      </Show>
      <Show when={selectionDisableStatus().disabled > 0}>
        <CombinedTooltip
          label={t('common.enable')}
          as={IconButton}
          class='size-8 p-0 text-lg'
          variant='ghost'
          size='sm'
          icon={IconMdiCheck}
          onClick={handleEnableContents}
        />
      </Show>
      <CombinedTooltip
        label={t('common.delete')}
        as={IconButton}
        class='size-8 p-0 text-lg'
        variant='destructive'
        size='sm'
        icon={IconMdiDelete}
        onClick={() => setConfirmingRemove(true)}
      />
      <RemoveContentsDialog
        open={confirmingRemove()}
        onOpenChange={setConfirmingRemove}
        files={selectedContents()}
        onConfirm={handleDeleteContents}
      />
    </div>
  );
};
