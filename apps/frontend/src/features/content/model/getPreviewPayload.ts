import type { InstallContentParams } from './contentItem';

import { getInstallPayload, type InstallRequest } from './getInstallPayload';
import { previewsDependencies } from './installPreview';

/** What to ask the preview about, where the install has an instance and something to tell. */
export const getPreviewPayload = ({
  item,
  ...request
}: Omit<InstallRequest, 'item' | 'filters'> & {
  item: InstallRequest['item'] | undefined;
}): InstallContentParams | undefined => {
  if (!item || !previewsDependencies(item.contentType) || !request.instance) {
    return undefined;
  }

  return getInstallPayload({
    ...request,
    item: { id: item.id, contentType: item.contentType },
    filters: undefined,
  });
};
