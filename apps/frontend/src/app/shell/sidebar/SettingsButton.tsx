import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiCog from '~icons/mdi/cog';

import type { IconButtonProps } from '@/shared/ui-kit';

import { useSettingsSearchParams } from '@/features/settings';
import { UpdateBadge, useAvailableUpdate } from '@/features/update';
import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';

type SettingsButtonProps<T extends ValidComponent = 'button'> =
  PolymorphicProps<T, IconButtonProps<T>>;

const SettingsButton: Component<SettingsButtonProps> = (props) => {
  const [{ t }] = useTranslation();

  const { isUpdateAvailable } = useAvailableUpdate();

  const { open: openSettings } = useSettingsSearchParams();

  const handleClick = () => {
    openSettings();
  };

  return (
    <CombinedTooltip
      label={
        isUpdateAvailable()
          ? `${t('settings.title')} (${t('settings.updateAvailable')})`
          : `${t('settings.title')}`
      }
      placement='right'
      as={IconButton}
      class='relative'
      variant='ghost'
      size='lg'
      onClick={handleClick}
      {...props}
    >
      <UpdateBadge class='top-1 right-2 absolute' />
      <IconMdiCog />
    </CombinedTooltip>
  );
};

export default SettingsButton;
