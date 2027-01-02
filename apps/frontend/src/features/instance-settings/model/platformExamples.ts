import type { Platform } from '@tauri-apps/plugin-os';

const WINDOWS = {
  variables: 'instanceSettings.enterVariables',
  command: 'instanceSettings.hookSettings.commandExample',
  commandHelp: 'instanceSettings.hookSettings.help',
} as const;

const UNIX = {
  variables: 'instanceSettings.enterVariablesUnix',
  command: 'instanceSettings.hookSettings.commandExampleUnix',
  commandHelp: 'instanceSettings.hookSettings.helpUnix',
} as const;

// macOS keeps Java elsewhere; its shell and its programs are those of Unix.
const MACOS = {
  variables: 'instanceSettings.enterVariablesMac',
  command: UNIX.command,
  commandHelp: UNIX.commandHelp,
} as const;

/** The texts of the game settings that show paths and commands of the system. */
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
