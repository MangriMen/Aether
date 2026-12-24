import type { SearchParams } from '@solidjs/router';

import { isNil } from '@/shared/utils';

export const searchParamsToQueryString = (params: SearchParams): string => {
  const search = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (isNil(value)) {
      return;
    }

    if (Array.isArray(value)) {
      value.forEach((v) => search.append(key, v));
    } else {
      search.set(key, String(value));
    }
  });

  return search.toString();
};
