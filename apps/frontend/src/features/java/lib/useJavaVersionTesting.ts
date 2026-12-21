import { createSignal, onFlush } from 'solid-js';

import { isLauncherError } from '@/features/errors';

import type { JavaTestStatus } from '../model/javaVersion';

import { useTestJre } from '../api/javaQueries';

const DEFAULT_STATUS: JavaTestStatus = 'idle';

export const useJavaVersionTesting = () => {
  const [testingStatus, setTestingStatus] =
    createSignal<JavaTestStatus>(DEFAULT_STATUS);

  const testJava = useTestJre();

  const resetStatus = () => {
    setTestingStatus(DEFAULT_STATUS);
  };

  const test = async (majorVersion: number, path: string) => {
    if (Number.isNaN(majorVersion)) {
      return;
    }

    // `mutate` holds writes queued before it: without onFlush the status reads 'testing' only
    // once the test ends, so the loader never shows and the button is not disabled.
    onFlush(() => setTestingStatus('testing'));

    try {
      const java = await testJava.mutate(path);

      if (majorVersion !== java.majorVersion) {
        setTestingStatus('version-mismatch');
      } else {
        setTestingStatus('valid');
      }
    } catch (e) {
      if (
        isLauncherError(e) &&
        e.type === 'java' &&
        e.payload.code === 'INVALID_VERSION'
      ) {
        setTestingStatus('version-mismatch');
      } else {
        setTestingStatus('error');
      }
    }
  };

  return {
    test,
    testingStatus,
    resetStatus,
  };
};
