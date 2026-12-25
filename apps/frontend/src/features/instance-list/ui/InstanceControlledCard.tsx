import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createMemo, createSignal, Show } from 'solid-js';

import type { InstanceCardProps } from '@/features/instance';

import {
  InstanceActionButton,
  InstanceCard,
  InstanceContextMenu,
  useInstanceActions,
  useRevealInstanceDir,
  useRunningInstancesContext,
  INSTANCE_ROUTES,
  getLaunchControl,
  isInstalled,
} from '@/features/instance';
import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import {
  CombinedDialog,
  CombinedTooltip,
  ContextMenuTrigger,
} from '@/shared/ui-kit';

export type InstanceControlledCardProps = Pick<InstanceCardProps, 'instance'>;

export const InstanceControlledCard: Component<InstanceControlledCardProps> = (
  props,
) => {
  const navigate = useNavigate();

  const id = createMemo(() => props.instance.id);

  const [{ t }] = useTranslation();

  const [showRemoveModal, setShowRemoveModal] = createSignal(false);

  const closeRemoveModal = () => {
    setShowRemoveModal(false);
  };

  const {
    launch: launchInstance,
    stop: stopInstance,
    remove: removeInstance,
    notifyRemovalBlocked,
  } = useInstanceActions();

  const openRemoveModal = () => {
    if (!notifyRemovalBlocked(props.instance)) {
      setShowRemoveModal(true);
    }
  };

  const handleLaunch = () => {
    launchInstance(props.instance);
  };

  const handleStop = () => {
    void stopInstance(props.instance);
  };

  const handleRemove = () => {
    // First: a removal may take a while, and a second press would take it for a launch.
    closeRemoveModal();
    void removeInstance(props.instance).catch(logError);
  };

  const { mutate: revealInstanceDir } = useRevealInstanceDir();

  const handleOpenFolder = () => {
    void revealInstanceDir(props.instance.id);
  };

  const handleOpenSettings = () => {
    navigate(INSTANCE_ROUTES.INSTANCE_DIALOG(props.instance.id), {
      state: OPENED_IN_APP_STATE,
    });
  };

  const goToInstancePage = () => {
    navigate(INSTANCE_ROUTES.INSTANCE(props.instance.id));
  };

  const [, { get }] = useRunningInstancesContext();
  const runningInstanceData = createMemo(() => get(id()));

  return (
    <>
      <div class='group p-0.5 relative'>
        <InstanceContextMenu
          isLoading={runningInstanceData()?.isLoading}
          isLaunching={runningInstanceData()?.isLaunching}
          launchControl={getLaunchControl(
            props.instance.installStage,
            runningInstanceData(),
          )}
          onPlay={handleLaunch}
          onStop={handleStop}
          onOpenFolder={handleOpenFolder}
          onOpenSettings={handleOpenSettings}
          onRemove={openRemoveModal}
        >
          <ContextMenuTrigger
            as={InstanceCard}
            data-context-menu-safe='true'
            data-arrow-nav-item=''
            onClick={goToInstancePage}
            isLoading={runningInstanceData()?.isLoading}
            isRunning={runningInstanceData()?.isRunning}
            overrideIcon={props.instance.iconPath ?? undefined}
            {...props}
          />
        </InstanceContextMenu>

        <InstanceActionButton
          class='
            top-18 right-4 p-0 absolute z-50 opacity-0
            transition-[bottom,opacity]
            group-hover:bottom-1/4 group-hover:opacity-100
            focus-within:bottom-1/4 focus-within:opacity-100
            disabled:opacity-90
          '
          instance={props.instance}
        />
      </div>

      <CombinedDialog
        variant='destructive'
        open={showRemoveModal()}
        onOpenChange={setShowRemoveModal}
        header={
          <CombinedTooltip
            label={props.instance.name}
            as='span'
            class='line-clamp-2'
          >
            {t('instance.removeTitle', { name: props.instance.name })}
          </CombinedTooltip>
        }
        description={
          <>
            {t('instance.removeDescription')}
            <Show when={!isInstalled(props.instance.installStage)}>
              <span class='mt-2 block'>{t('instance.removeUnfinished')}</span>
            </Show>
          </>
        }
        buttonOkVariant='destructive'
        buttonOkText={t('common.remove')}
        onOk={handleRemove}
        onCancel={closeRemoveModal}
      />
    </>
  );
};
