import type { PolymorphicProps } from '@kobalte/core/polymorphic';

import IconMdiAlert from '~icons/mdi/alert';
import IconMdiCheck from '~icons/mdi/check';
import IconMdiDownload from '~icons/mdi/download';
import { createMemo, Match, Switch, type Component, omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type ContentInstallButtonProps = {
  isInstalling: boolean;
  isInstalled: boolean;
  isLoading?: boolean;
  /** Why the content does not fit where it goes: the button turns amber and says it. */
  misfit?: string;
};

export const ContentInstallButton: Component<
  Omit<PolymorphicProps<'button', ButtonProps<'button'>>, 'onClick'> &
    ContentInstallButtonProps & { onClick?: (e: MouseEvent) => void }
> = (props) => {
  const [{ t }] = useTranslation();

  const others = omit(
    props,
    'isInstalling',
    'isInstalled',
    'isLoading',
    'misfit',
    'class',
    'onClick',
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
  const isBlocked = createMemo(() => props.isInstalled || isLoading());

  const handleClick = (e: MouseEvent) => {
    if (!isBlocked()) {
      props.onClick?.(e);
    }
  };

  return (
    <Button
      class={cn(
        'px-3 aria-disabled:pointer-events-none aria-disabled:opacity-50',
        {
          'animate-pulse-border delay-200': isLoading(),
        },
      )}
      variant={props.misfit ? 'warning' : 'default'}
      aria-label={props.misfit && `${installButtonText()}. ${props.misfit}`}
      leadingIcon={() => (
        <Switch fallback={<IconMdiDownload />}>
          <Match when={props.isInstalled}>
            <IconMdiCheck />
          </Match>
          <Match when={props.misfit}>
            <IconMdiAlert />
          </Match>
        </Switch>
      )}
      // Not `disabled` or `loading`, which drop the focus: the dialog of an install gives it
      // back here, and it stays while the install runs.
      aria-disabled={isBlocked() ? 'true' : undefined}
      onClick={handleClick}
      {...others}
    >
      {installButtonText()}
    </Button>
  );
};
