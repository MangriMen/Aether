import type { PolymorphicProps } from '@kobalte/core/polymorphic';

import IconMdiCheck from '~icons/mdi/check';
import IconMdiDownload from '~icons/mdi/download';
import { createMemo, Show, type Component, omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type ContentInstallButtonProps = {
  isInstalling: boolean;
  isInstalled: boolean;
  isLoading?: boolean;
};

export const ContentInstallButton: Component<
  PolymorphicProps<'button', ButtonProps<'button'>> & ContentInstallButtonProps
> = (props) => {
  const [{ t }] = useTranslation();

  const others = omit(
    props,
    'isInstalling',
    'isInstalled',
    'isLoading',
    'class',
  );

  const installButtonText = createMemo(() => {
    if (props.isInstalling) {
      return t('common.installing');
    }

    if (props.isInstalled) {
      return t('common.installed');
    }

    return t('common.install');
  });

  const isLoading = createMemo(() => props.isInstalling || props.isLoading);
  const isDisabled = createMemo(() => props.isInstalled || props.isLoading);

  return (
    <Button
      class='px-3'
      leadingIcon={() => (
        <Show when={props.isInstalled} fallback={<IconMdiDownload />}>
          <IconMdiCheck />
        </Show>
      )}
      loading={isLoading()}
      disabled={isDisabled()}
      {...others}
    >
      {installButtonText()}
    </Button>
  );
};
