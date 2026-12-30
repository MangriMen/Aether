import { createSignal, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useCheckedEnable } from '../lib/useCheckedEnable';

export type ToastEnableButtonProps = {
  instanceId: string;
  /** The files of the needed mods, all of them enabled by one press. */
  contentPaths: string[];
};

/** The button of a notice about disabled needed mods; it says what came of the press. */
export const ToastEnableButton: Component<ToastEnableButtonProps> = (props) => {
  const [{ t }] = useTranslation();
  const { enable, isPending } = useCheckedEnable();
  // How many of the files turned out not to be there.
  const [gone, setGone] = createSignal<number>();

  const isDone = () => gone() !== undefined;

  const label = () => {
    const count = gone();

    if (count === undefined) {
      return props.contentPaths.length > 1
        ? t('content.dependencies.enableAll')
        : t('common.enable');
    }

    return count === 0
      ? t('content.dependencies.enabled')
      : t('content.dependencies.notFound', { count });
  };

  const handleClick = async () => {
    if (isPending() || isDone()) {
      return;
    }

    setGone(await enable(props.instanceId, props.contentPaths));
  };

  return (
    <>
      <Button
        variant='secondary'
        size='sm'
        class={cn('self-start justify-self-start', {
          'opacity-50': isPending() || isDone(),
        })}
        // Not `disabled`: that would drop the focus of the keyboard.
        aria-disabled={isPending() || isDone() ? 'true' : undefined}
        onClick={() => void handleClick()}
      >
        {label()}
      </Button>
      <span role='status' class='sr-only'>
        {isDone() ? label() : ''}
      </span>
    </>
  );
};
