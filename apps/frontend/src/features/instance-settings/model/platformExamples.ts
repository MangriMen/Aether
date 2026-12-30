import type { Platform } from '@tauri-apps/plugin-os';

const WINDOWS = {
  variables: 'instanceSettings.enterVariables',
  hints: [
    'instanceSettings.hookSettings.hints.syntax',
    'instanceSettings.hookSettings.hints.quotes',
    'instanceSettings.hookSettings.hints.builtins',
    'instanceSettings.hookSettings.hints.wrapper',
    'instanceSettings.hookSettings.hints.postExit',
  ],
} as const;

const UNIX = {
  variables: 'instanceSettings.enterVariablesUnix',
  hints: [
    'instanceSettings.hookSettings.hints.syntax',
    'instanceSettings.hookSettings.hints.quotesUnix',
    'instanceSettings.hookSettings.hints.builtinsUnix',
    'instanceSettings.hookSettings.hints.wrapperUnix',
    'instanceSettings.hookSettings.hints.postExit',
  ],
} as const;

/** The texts of the game settings that show paths and commands of the system. */
export const getExampleKeys = (platform: Platform) =>
  platform === 'windows' ? WINDOWS : UNIX;
