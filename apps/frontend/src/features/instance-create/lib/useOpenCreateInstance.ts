import { useModalDialogUrl } from '@/shared/dialogs';

import { CREATE_INSTANCE_MODAL } from '../model/createInstanceModal';

export const useOpenCreateInstance = () => {
  const { open } = useModalDialogUrl(CREATE_INSTANCE_MODAL);

  // The tab of a dialog this one opens over must not stay in the URL.
  return () => open({ tab: undefined });
};
