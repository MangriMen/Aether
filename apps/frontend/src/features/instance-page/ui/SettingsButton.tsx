import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';

import { useNavigate } from '@solidjs/router';
import IconMdiSettings from '~icons/mdi/cog';
import { type Component, omit } from 'solid-js';

import type { Instance } from '@/features/instance';

import { INSTANCE_ROUTES } from '@/features/instance';
import { OPENED_IN_APP_STATE } from '@/shared/dialogs';
import { useTranslation } from '@/shared/i18n';
import {
  CombinedTooltip,
  IconButton,
  type IconButtonProps,
} from '@/shared/ui-kit';

export type SettingsButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, IconButtonProps<T>> & {
    instanceId: Instance['id'];
  };

export const SettingsButton: Component<SettingsButtonProps> = (props) => {
  const others = omit(props, 'instanceId');

  const navigate = useNavigate();
  const [{ t }] = useTranslation();

  const handleClick = () =>
    navigate(INSTANCE_ROUTES.INSTANCE_SETTINGS(props.instanceId), {
      state: OPENED_IN_APP_STATE,
    });

  return (
    <CombinedTooltip
      label={t('instance.settings')}
      as={IconButton}
      size='lg'
      variant='secondary'
      icon={IconMdiSettings}
      onClick={handleClick}
      {...others}
    />
  );
};
