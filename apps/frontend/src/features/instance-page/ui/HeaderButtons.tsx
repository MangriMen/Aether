import type { Component } from 'solid-js';

import { useNavigate } from '@solidjs/router';
import IconMdiCogOutline from '~icons/mdi/cog-outline';
import IconMdiFolderOpenOutline from '~icons/mdi/folder-open-outline';

import {
  INSTANCE_ROUTES,
  InstanceLaunchTextButton,
  useRevealInstanceDir,
  useRunningInstancesContext,
  type Instance,
} from '@/features/instance';
import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

export type HeaderButtonsProps = { instance: Instance };

/** What can be done with the instance of the page: play it, open its folder and its settings. */
export const HeaderButtons: Component<HeaderButtonsProps> = (props) => {
  const [{ t }] = useTranslation();
  const navigate = useNavigate();
  const [, { get }] = useRunningInstancesContext();
  const { mutate: revealInstanceDir } = useRevealInstanceDir();

  // As in the menus: a launch leaves the folder and the settings at hand.
  const isRemoving = () => {
    const running = get(props.instance.id);

    return running?.isLoading === true && !running.isLaunching;
  };

  return (
    <div class='gap-2 flex shrink-0 items-center'>
      <InstanceLaunchTextButton class='h-10 px-4' instance={props.instance} />
      <CombinedTooltip
        label={t('instance.openFolder')}
        as={IconButton}
        variant='secondary'
        size='lg'
        icon={IconMdiFolderOpenOutline}
        disabled={isRemoving()}
        onClick={() => void revealInstanceDir(props.instance.id)}
      />
      <CombinedTooltip
        label={t('instance.settings')}
        as={IconButton}
        variant='secondary'
        size='lg'
        icon={IconMdiCogOutline}
        disabled={isRemoving()}
        onClick={() =>
          navigate(INSTANCE_ROUTES.INSTANCE_SETTINGS(props.instance.id), {
            state: OPENED_IN_APP_STATE,
          })
        }
      />
    </div>
  );
};
