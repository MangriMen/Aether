import type { ComponentProps } from '@solidjs/web';
import type { RowModel } from '@tanstack/table-core';

import IconMdiCancel from '~icons/mdi/cancel';
import IconMdiCheck from '~icons/mdi/check';
import IconMdiDelete from '~icons/mdi/delete';
import IconMdiFileSearch from '~icons/mdi/file-search-outline';
import { createMemo, Show, type Component, omit } from 'solid-js';

import type { AppTableFeatures } from '@/shared/ui-kit';

import {
  useDisableContents,
  useEnableContents,
  useRemoveContents,
  type ContentFile,
} from '@/features/content';
import { type Instance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useConfirmRemoveContents } from '../lib/useConfirmRemoveContents';
import { useFindSources } from '../lib/useFindSources';

export type SelectedRowsActionsProps = ComponentProps<'div'> & {
  instanceId: Instance['id'];
  selectedRows: RowModel<AppTableFeatures, ContentFile>;
  /** Called after the files are removed, so the selection does not point at them. */
  onRemoved?: () => void;
};

export const SelectedRowsActions: Component<SelectedRowsActionsProps> = (
  props,
) => {
  const others = omit(
    props,
    'instanceId',
    'selectedRows',
    'onRemoved',
    'class',
  );

  const [{ t }] = useTranslation();

  const selectedContents = createMemo(() =>
    props.selectedRows.rows.map((row) => row.original),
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

  const { mutate: enableInstanceContents } = useEnableContents();
  const { mutate: disableInstanceContents } = useDisableContents();
  const { mutate: removeInstanceContents } = useRemoveContents();

  const handleEnableContents = () => {
    void enableInstanceContents({
      id: props.instanceId,
      paths: getContentIds(),
    });
  };

  const handleDisableContents = () => {
    void disableInstanceContents({
      id: props.instanceId,
      paths: getContentIds(),
    });
  };

  const sources = useFindSources(() => props.instanceId, selectedContents);

  const confirmRemove = useConfirmRemoveContents();

  const handleDeleteContents = async () => {
    // As asked about: the selection may change while the question is open.
    const id = props.instanceId;
    const paths = getContentIds();

    const choice = await confirmRemove(id, selectedContents());

    if (!choice) {
      return;
    }

    removeInstanceContents({ id, paths, ...choice })
      // The selection stays after a failed removal; the mutation shows the error.
      .then(
        () => props.onRemoved?.(),
        () => {},
      );
  };

  return (
    <div
      class={cn('gap-2 text-foreground flex items-center', props.class)}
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
      <Show when={sources.hasFiles()}>
        {/* `aria-disabled`, not `disabled`: the keyboard reaches it and hears why. */}
        <CombinedTooltip
          label={sources.blockedReason() ?? t('instance.linkSources.action')}
          as={IconButton}
          class='
            size-8 p-0 text-lg
            aria-disabled:cursor-not-allowed aria-disabled:opacity-50
          '
          variant='ghost'
          size='sm'
          icon={IconMdiFileSearch}
          aria-label={t('instance.linkSources.action')}
          aria-disabled={sources.blockedReason() ? 'true' : undefined}
          onClick={sources.open}
        />
      </Show>
      <CombinedTooltip
        label={t('common.delete')}
        as={IconButton}
        class='size-8 p-0 text-lg'
        variant='destructive'
        data-destructive=''
        size='sm'
        icon={IconMdiDelete}
        onClick={() => void handleDeleteContents()}
      />
    </div>
  );
};
