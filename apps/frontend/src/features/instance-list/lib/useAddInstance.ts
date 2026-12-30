import { useNavigate } from '@solidjs/router';

import { CONTENT_ROUTES } from '@/features/content';
import { useOpenCreateInstance } from '@/features/instance-create';

/** The two ways to one more instance that the page offers while there are few. */
export const useAddInstance = () => {
  const navigate = useNavigate();
  const create = useOpenCreateInstance();

  return {
    create,
    openCatalog: () => void navigate(CONTENT_ROUTES.CONTENT),
  };
};
