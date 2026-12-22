import {
  createEffect,
  createSignal,
  onCleanup,
  onFlush,
  type Accessor,
} from 'solid-js';

import type { JavaTestStatus } from '../model/javaVersion';

interface JavaVersionStatusUiProps {
  testingStatus: Accessor<JavaTestStatus>;
  /** Resolves to `false` when the test's answer was dropped. */
  onTest: () => Promise<boolean | void>;
}

const LOADER_DELAY = 250;
export const SPIN_DURATION = 500;
const COOL_DOWN_DURATION = 3000;

export const useJavaVersionStatusUi = (props: JavaVersionStatusUiProps) => {
  const [uiStatus, setUiStatus] = createSignal<JavaTestStatus>('idle');
  const [isCoolingDown, setIsCoolingDown] = createSignal(false);
  const [isSuccessSpinning, setIsSuccessSpinning] = createSignal(false);

  let loaderTimer: ReturnType<typeof setTimeout>;
  let spinTimer: ReturnType<typeof setTimeout>;
  let collDownTimer: ReturnType<typeof setTimeout>;

  createEffect(
    () => props.testingStatus(),
    (current) => {
      clearTimeout(loaderTimer);

      if (current === 'testing') {
        loaderTimer = setTimeout(() => setUiStatus('testing'), LOADER_DELAY);
      } else {
        setUiStatus(current || 'idle');
      }
    },
  );

  const handleTriggerTest = async () => {
    const previousStatus = props.testingStatus();

    clearTimeout(spinTimer);
    clearTimeout(collDownTimer);
    // The test is a mutation, which holds writes queued before it: without onFlush a spin left
    // from the last test would go on until this one ends.
    onFlush(() => setIsSuccessSpinning(false));

    if ((await props.onTest()) === false) {
      return;
    }

    setIsCoolingDown(true);
    collDownTimer = setTimeout(
      () => setIsCoolingDown(false),
      COOL_DOWN_DURATION,
    );

    if (props.testingStatus() === previousStatus && previousStatus !== 'idle') {
      setIsSuccessSpinning(true);
      spinTimer = setTimeout(() => setIsSuccessSpinning(false), SPIN_DURATION);
    }
  };

  onCleanup(() => {
    clearTimeout(loaderTimer);
    clearTimeout(spinTimer);
    clearTimeout(collDownTimer);
  });

  return {
    uiStatus,
    isCoolingDown,
    isSuccessSpinning,
    handleTriggerTest,
  };
};
