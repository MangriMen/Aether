import { createSignal, onFlush } from 'solid-js';

import { isLauncherError } from '@/features/errors';

import type { JavaTestStatus } from '../model/javaVersion';

import { useTestJre } from '../api/javaQueries';

const DEFAULT_STATUS: JavaTestStatus = 'idle';

export const useJavaVersionTesting = () => {
  const [testingStatus, setTestingStatus] =
    createSignal<JavaTestStatus>(DEFAULT_STATUS);

  const testJava = useTestJre();

  // The test whose answer may set the status: a reset or a newer test leaves an older one behind.
  let currentTest = 0;

  const resetStatus = () => {
    currentTest++;
    setTestingStatus(DEFAULT_STATUS);
  };

  const test = async (majorVersion: number, path: string) => {
    if (Number.isNaN(majorVersion)) {
      return;
    }

    const thisTest = ++currentTest;

    const finish = (status: JavaTestStatus) => {
      if (thisTest === currentTest) {
        setTestingStatus(status);
      }
    };

    // `mutate` holds writes queued before it: without onFlush the status reads 'testing' only
    // once the test ends, so the loader never shows and the button is not disabled.
    onFlush(() => setTestingStatus('testing'));

    try {
      const java = await testJava.mutate(path);

      if (majorVersion !== java.majorVersion) {
        finish('version-mismatch');
      } else {
        finish('valid');
      }
    } catch (e) {
      if (
        isLauncherError(e) &&
        e.type === 'java' &&
        e.payload.code === 'INVALID_VERSION'
      ) {
        finish('version-mismatch');
      } else {
        finish('error');
      }
    }

    // `false` tells the caller that the answer was dropped.
    return thisTest === currentTest;
  };

  return {
    test,
    testingStatus,
    resetStatus,
  };
};
