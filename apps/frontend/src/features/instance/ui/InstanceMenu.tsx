import type { JSX } from '@solidjs/web';
import type { ParentComponent } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import { createMemo, untrack } from 'solid-js';

import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { logError } from '@/shared/log';

import type { Instance } from '../model/instance';

import { useSetInstancePinned } from '../api/pinnedInstance';
import { useRevealInstanceDir } from '../api/revealInExplorer';
import { useAfterMenuClosed } from '../lib/useAfterMenuClosed';
import { useInstanceActions } from '../lib/useInstanceActions';
import { useLaunchControl } from '../lib/useLaunchControl';
import { useRemovalQuestion } from '../lib/useRemovalQuestion';
import { INSTANCE_ROUTES } from '../model/instanceRoutes';
import { useRunningInstancesContext } from '../model/runningInstancesContext';
import { InstanceContextMenu } from './InstanceContextMenu';
import { InstanceDropdownMenu } from './InstanceDropdownMenu';
import { InstanceRemoveDialog } from './InstanceRemoveDialog';

export type InstanceMenuProps = {
  instance: Instance;
  onOpenChange?: (isOpen: boolean) => void;
  /** The question before a removal outlives the menu. */
  onRemoveDialogOpenChange?: (isOpen: boolean) => void;
  /** Where the settings open; over the home page when absent. */
  settingsHref?: string;
  /** Under a button, not on a right click: the children are a trigger of a dropdown. */
  isDropdown?: boolean;
  /** Where Play and Stop stand as a button beside the menu. */
  hasNoLaunch?: boolean;
  /**
   * Items of another module, after "Pin". A dialog they open goes through `afterMenuClosed`;
   * `isDisabled` while the instance is being removed.
   */
  extraItems?: (
    afterMenuClosed: (action: () => void) => void,
    isDisabled: () => boolean,
  ) => JSX.Element;
};

/**
 * The context menu of an instance with all it does, the question before a removal included.
 * The children are the trigger of the menu.
 */
export const InstanceMenu: ParentComponent<InstanceMenuProps> = (props) => {
  const navigate = useNavigate();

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

  // A dropdown is still on screen as it closes; a context menu is gone from it at once.
  const whenMenuGone = (action: () => void) => {
    if (props.isDropdown) {
      afterMenu.defer(action);
    } else {
      action();
    }
  };

  // The item leaves with its menu: the accounts menu takes what the menu gives the focus back to.
  const handlePlay = () => launch(() => undefined);

  const handleOpenSettings = () => {
    // Of the instance as chosen: the menu may be another one's by the time it has gone.
    const href =
      props.settingsHref ?? INSTANCE_ROUTES.INSTANCE_DIALOG(props.instance.id);

    whenMenuGone(() => navigate(href, { state: OPENED_IN_APP_STATE }));
  };

  const { mutate: setPinned } = useSetInstancePinned();

  // A dropdown pins after it has gone, or the item would change its text while it closes.
  const handleTogglePin = (isPinned: boolean) => {
    const { id } = props.instance;

    whenMenuGone(() => setPinned({ id, isPinned }));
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
        instanceId={props.instance.id}
        onTogglePin={handleTogglePin}
        isLoading={runningInstance()?.isLoading}
        isLaunching={runningInstance()?.isLaunching}
        launchControl={control()}
        hasNoLaunch={props.hasNoLaunch}
        // Of a context menu too: it gives the focus back to the card as it goes, and would take
        // it from the field of a dialog opened at once.
        extraItems={
          props.extraItems &&
          ((isDisabled) => props.extraItems?.(afterMenu.defer, isDisabled))
        }
        onPlay={handlePlay}
        onStop={stop}
        onOpenFolder={handleOpenFolder}
        onOpenSettings={handleOpenSettings}
        onRemove={openRemoveModal}
      >
        {props.children}
      </Menu>

      <InstanceRemoveDialog
        instance={props.instance}
        open={removal.isOpen()}
        onOpenChange={removal.setOpen}
        onConfirm={handleRemove}
      />
    </>
  );
};
