import type { ParentComponent } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createMemo, createSignal, Show, untrack } from 'solid-js';

import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedDialog, CombinedTooltip } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { useRevealInstanceDir } from '../api/revealInExplorer';
import { useInstanceActions } from '../lib/useInstanceActions';
import { isInstalled } from '../model/installStage';
import { INSTANCE_ROUTES } from '../model/instanceRoutes';
import { getLaunchControl } from '../model/runningInstances';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import { InstanceContextMenu } from './InstanceContextMenu';
import { InstanceDropdownMenu } from './InstanceDropdownMenu';

export type InstanceMenuProps = {
  instance: Instance;
  onOpenChange?: (isOpen: boolean) => void;
  /** The question before a removal outlives the menu. */
  onRemoveDialogOpenChange?: (isOpen: boolean) => void;
  /** Where the settings open; over the home page when absent. */
  settingsHref?: string;
  /** Under a button, not on a right click: the children are a trigger of a dropdown. */
  isDropdown?: boolean;
};

/**
 * The context menu of an instance with all it does, the question before a removal included.
 * The children are the trigger of the menu.
 */
export const InstanceMenu: ParentComponent<InstanceMenuProps> = (props) => {
  const navigate = useNavigate();

  const [{ t }] = useTranslation();

  const [showRemoveModal, setShowRemoveModal] = createSignal(false);

  const setRemoveModalOpen = (isOpen: boolean) => {
    setShowRemoveModal(isOpen);
    props.onRemoveDialogOpenChange?.(isOpen);
  };

  const closeRemoveModal = () => {
    setRemoveModalOpen(false);
  };

  const { launch, stop, remove, notifyRemovalBlocked } = useInstanceActions();

  // A dropdown gives the focus to its button as it goes, and would take it from a question
  // that is already open. The question waits for it.
  let isRemovalAsked = false;

  const openRemoveModal = () => {
    if (notifyRemovalBlocked(props.instance)) {
      return;
    }

    if (props.isDropdown) {
      isRemovalAsked = true;
      // Told at once: the instance asked about is not to change in between.
      props.onRemoveDialogOpenChange?.(true);
    } else {
      setRemoveModalOpen(true);
    }
  };

  const openAskedRemoval = () => {
    if (isRemovalAsked) {
      isRemovalAsked = false;
      // After the button has the focus: the dialog gives it back there.
      setTimeout(() => setRemoveModalOpen(true));
    }
  };

  const handleLaunch = () => {
    launch(props.instance);
  };

  const handleStop = () => {
    void stop(props.instance);
  };

  const handleRemove = () => {
    // First: a removal may take a while, and a second press would take it for a launch.
    closeRemoveModal();
    void remove(props.instance).catch(logError);
  };

  const { mutate: revealInstanceDir } = useRevealInstanceDir();

  const handleOpenFolder = () => {
    void revealInstanceDir(props.instance.id);
  };

  const handleOpenSettings = () => {
    navigate(
      props.settingsHref ?? INSTANCE_ROUTES.INSTANCE_DIALOG(props.instance.id),
      { state: OPENED_IN_APP_STATE },
    );
  };

  const [, { get }] = useRunningInstancesContext();
  const runningInstance = createMemo(() => get(props.instance.id));

  // Of the call site, and never changes.
  const Menu = untrack(() =>
    props.isDropdown ? InstanceDropdownMenu : InstanceContextMenu,
  );

  return (
    <>
      <Menu
        onOpenChange={props.onOpenChange}
        onClosed={openAskedRemoval}
        isLoading={runningInstance()?.isLoading}
        isLaunching={runningInstance()?.isLaunching}
        launchControl={getLaunchControl(
          props.instance.installStage,
          runningInstance(),
        )}
        onPlay={handleLaunch}
        onStop={handleStop}
        onOpenFolder={handleOpenFolder}
        onOpenSettings={handleOpenSettings}
        onRemove={openRemoveModal}
      >
        {props.children}
      </Menu>

      <CombinedDialog
        variant='destructive'
        open={showRemoveModal()}
        onOpenChange={setRemoveModalOpen}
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
