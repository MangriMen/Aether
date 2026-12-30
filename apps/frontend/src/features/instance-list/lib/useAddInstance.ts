import { useNavigate } from '@solidjs/router';

import { CONTENT_ROUTES } from '@/features/content';
import { CREATE_INSTANCE_MODAL } from '@/features/instance-create';
import { useModalDialogUrl } from '@/shared/dialogs';

/** The two ways to one more instance that the page offers while there are few. */
export const useAddInstance = () => {
  const navigate = useNavigate();
  const { open } = useModalDialogUrl(CREATE_INSTANCE_MODAL);

  return {
    // The tab of a dialog this one opens over must not stay in the URL.
    create: () => open({ tab: undefined }),
    openCatalog: () => void navigate(CONTENT_ROUTES.CONTENT),
  };
};
