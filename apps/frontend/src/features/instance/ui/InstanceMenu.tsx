import type { ParentComponent } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createMemo, Show, untrack } from 'solid-js';

import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import { CombinedDialog, CombinedTooltip } from '@/shared/ui-kit';

import type { Instance } from '../model/instance';

import { useRevealInstanceDir } from '../api/revealInExplorer';
import { useAfterMenuClosed } from '../lib/useAfterMenuClosed';
import { useInstanceActions } from '../lib/useInstanceActions';
import { useLaunchControl } from '../lib/useLaunchControl';
import { useRemovalQuestion } from '../lib/useRemovalQuestion';
import { isInstalled } from '../model/installStage';
import { INSTANCE_ROUTES } from '../model/instanceRoutes';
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

  const removal = useRemovalQuestion(
    () => props.instance.id,
    () => props.isDropdown,
    (isOpen) => props.onRemoveDialogOpenChange?.(isOpen),
  );

  const closeRemoveModal = () => {
    removal.setOpen(false);
  };

  const { remove, notifyRemovalBlocked } = useInstanceActions();
  const { control, launch, stop } = useLaunchControl(() => props.instance);

  const openRemoveModal = () => {
    if (!notifyRemovalBlocked(props.instance)) {
      removal.ask();
    }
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

  const afterMenu = useAfterMenuClosed();

  const handlePlay = () => {
    // Only then is the focus on what the menu was opened from, for the accounts menu to return to.
    afterMenu.defer(() => {
      const focused = document.activeElement as HTMLElement | null;
      launch(() => focused ?? undefined);
    });
  };

  const handleOpenSettings = () => {
    // Of the instance as chosen: the menu may be another one's by the time it has gone.
    const href =
      props.settingsHref ?? INSTANCE_ROUTES.INSTANCE_DIALOG(props.instance.id);
    const open = () => navigate(href, { state: OPENED_IN_APP_STATE });

    if (props.isDropdown) {
      afterMenu.defer(open);
    } else {
      open();
    }
  };

  const handleMenuClosed = () => {
    removal.onMenuClosed();
    afterMenu.onMenuClosed();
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
        onClosed={handleMenuClosed}
        closeKey={props.instance.id}
        isLoading={runningInstance()?.isLoading}
        isLaunching={runningInstance()?.isLaunching}
        launchControl={control()}
        onPlay={handlePlay}
        onStop={stop}
        onOpenFolder={handleOpenFolder}
        onOpenSettings={handleOpenSettings}
        onRemove={openRemoveModal}
      >
        {props.children}
      </Menu>

      <CombinedDialog
        variant='destructive'
        open={removal.isOpen()}
        onOpenChange={removal.setOpen}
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
