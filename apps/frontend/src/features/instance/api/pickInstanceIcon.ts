import { open } from '@tauri-apps/plugin-dialog';

import { logError } from '@/shared/log';

/** Asks for a picture of an instance. `null` when none was picked. */
export const pickInstanceIcon = async (
  filterName: string,
): Promise<string | null> => {
  try {
    return await open({
      multiple: false,
      directory: false,
      filters: [
        {
          name: filterName,
          extensions: ['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif'],
        },
      ],
    });
  } catch (error) {
    logError('Failed to pick an icon:', error);
    return null;
  }
};
