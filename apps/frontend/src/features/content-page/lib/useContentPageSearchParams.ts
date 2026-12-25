import type { Accessor } from 'solid-js';

import { useLocation, useSearchParams } from '@solidjs/router';
import { createMemo } from 'solid-js';

import type {
  ContentPageSearchParams,
  FiltersChangeOptions,
} from '@/features/content';

import {
  decodeContentSearchParams,
  encodeContentSearchParams,
} from '@/features/content';

export const useContentPageSearchParams = (): [
  Accessor<ContentPageSearchParams>,
  (value: ContentPageSearchParams, options?: FiltersChangeOptions) => void,
] => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  const params = createMemo(() => decodeContentSearchParams(searchParams));

  const isInitialSetup = createMemo(
    () => !params().providerId?.pluginId || !params().providerId?.capabilityId,
  );

  const setParams = (
    params: ContentPageSearchParams,
    options?: FiltersChangeOptions,
  ) => {
    // A write under an open dialog is a correction by the page, not a step of the user. It replaces
    // the entry and keeps its state, which the dialog closes by.
    setSearchParams(
      encodeContentSearchParams(params),
      options?.replace || searchParams.modal !== undefined || isInitialSetup()
        ? { replace: true, state: location.state }
        : { replace: false },
    );
  };

  return [params, setParams];
};
