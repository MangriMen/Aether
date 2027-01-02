import type { Accessor } from 'solid-js';

import IconMdiPlay from '~icons/mdi/play';
import IconMdiReload from '~icons/mdi/reload';
import { createEffect, createMemo, Show, type Component, omit } from 'solid-js';

import type { ButtonProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { JavaTestStatus } from '../model/javaVersion';

import {
  SPIN_DURATION,
  useJavaVersionStatusUi,
} from '../lib/useJavaVersionStatusUi';
import { useJavaVersionTesting } from '../lib/useJavaVersionTesting';

export type JavaVersionStatusButtonProps = ButtonProps & {
  majorVersion: number;
  path?: string;
  isInstalling?: boolean;
};

const VARIANT_MAP = {
  idle: undefined,
  testing: 'secondary',
  error: 'destructive',
  valid: 'success',
  'version-mismatch': 'warning',
} as const satisfies Record<JavaTestStatus, ButtonProps['variant']>;

const TEXT_MAP = {
  idle: 'javaVersion.test',
  testing: 'javaVersion.testing',
  valid: 'javaVersion.valid',
  error: 'javaVersion.error',
  'version-mismatch': 'javaVersion.versionMismatch',
} as const satisfies Record<JavaTestStatus, string>;

export const JavaVersionStatusButton: Component<
  JavaVersionStatusButtonProps
> = (props) => {
  const others = omit(
    props,
    'majorVersion',
    'path',
    'isInstalling',
    'disabled',
    'class',
  );

  const [{ t }] = useTranslation();

  const { test, testingStatus, resetStatus } = useJavaVersionTesting();

  const ui = useJavaVersionStatusUi({
    testingStatus,
    onTest: () => {
      if (!props.majorVersion || !props.path) {
        return Promise.resolve();
      }

      return test(props.majorVersion, props.path);
    },
  });

  const isPathEmpty = createMemo(() => !props.path);

  // The status is of the path it was tested on.
  createEffect(
    createMemo(() => props.path),
    () => resetStatus(),
  );

  const variant = createMemo(() => VARIANT_MAP[ui.uiStatus()] || 'secondary');

  const isDisabled = createMemo(
    () => props.disabled || props.isInstalling || isPathEmpty(),
  );

  // After a press of the button itself, so not `disabled`: that would drop the focus.
  const isWaiting = createMemo(
    () => testingStatus() === 'testing' || ui.isCoolingDown(),
  );

  const handleClick = () => {
    if (!isWaiting()) {
      void ui.handleTriggerTest();
    }
  };

  const tooltipLabel = createMemo(() => {
    if (props.isInstalling) {
      return t('javaVersion.installing');
    } else if (isPathEmpty()) {
      return t('javaVersion.emptyPath');
    } else {
      return undefined;
    }
  });

  return (
    <CombinedTooltip
      label={tooltipLabel()}
      disableTooltip={!tooltipLabel()}
      as={Button}
      class={cn('w-full', props.class)}
      variant={variant()}
      onClick={handleClick}
      loading={ui.uiStatus() === 'testing'}
      disabled={isDisabled()}
      aria-disabled={isWaiting() ? 'true' : undefined}
      leadingIcon={() => (
        <StatusIcon
          status={ui.uiStatus()}
          isSuccessSpinning={ui.isSuccessSpinning}
        />
      )}
      {...others}
    >
      {t(TEXT_MAP[ui.uiStatus()])}
    </CombinedTooltip>
  );
};

type StatusIconProps = {
  status: JavaTestStatus;
  isSuccessSpinning: Accessor<boolean>;
};

const StatusIcon: Component<StatusIconProps> = (props) => {
  return (
    <Show
      when={props.status === 'idle'}
      fallback={
        <IconMdiReload
          class={cn({
            [`animate-spin`]: props.isSuccessSpinning(),
          })}
          style={{ 'animation-duration': `${SPIN_DURATION}ms` }}
        />
      }
    >
      <IconMdiPlay />
    </Show>
  );
};
