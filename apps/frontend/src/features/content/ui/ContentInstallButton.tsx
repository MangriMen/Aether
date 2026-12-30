import type { PolymorphicProps } from '@kobalte/core/polymorphic';

import IconMdiAlert from '~icons/mdi/alert';
import IconMdiCheck from '~icons/mdi/check';
import IconMdiDownload from '~icons/mdi/download';
import { createMemo, Match, Switch, type Component, omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type ContentInstallButtonProps = {
  isInstalling: boolean;
  isInstalled: boolean;
  isLoading?: boolean;
  /** Why the content does not fit where it goes: the button turns amber and says it. */
  misfit?: string;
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
    'misfit',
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

  // Nothing is left to warn about once it is there, or on its way.
  const misfit = () =>
    props.isInstalled || props.isInstalling ? undefined : props.misfit;

  return (
    <Button
      class='px-3'
      variant={misfit() ? 'warning' : 'default'}
      aria-label={misfit() && `${installButtonText()}. ${misfit()}`}
      leadingIcon={() => (
        <Switch fallback={<IconMdiDownload />}>
          <Match when={props.isInstalled}>
            <IconMdiCheck />
          </Match>
          <Match when={misfit()}>
            <IconMdiAlert />
          </Match>
        </Switch>
      )}
      loading={isLoading()}
      disabled={isDisabled()}
      {...others}
    >
      {installButtonText()}
    </Button>
  );
};
