import type { Platform } from '@tauri-apps/plugin-os';

const WINDOWS = {
  variables: 'instanceSettings.enterVariables',
} as const;

const UNIX = {
  variables: 'instanceSettings.enterVariablesUnix',
} as const;

// macOS keeps Java elsewhere.
const MACOS = {
  variables: 'instanceSettings.enterVariablesMac',
} as const;

/** The texts of the game settings that show paths of the system. */
export const getExampleKeys = (platform: Platform) => {
  switch (platform) {
    case 'windows': {
      return WINDOWS;
    }

    case 'macos': {
      return MACOS;
    }

    default: {
      return UNIX;
    }
  }
};
