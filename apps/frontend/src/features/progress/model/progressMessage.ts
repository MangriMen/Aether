import type { TFunction } from '@/shared/i18n';

/**
 * The core words a step of a bar as a ready English sentence, not as a code, so a sentence is
 * known by its exact text. An unknown one is shown as it came.
 */
export const CORE_MESSAGE_KEYS = {
  Preparing: 'events.stage.preparing',
  Downloading: 'events.stage.downloading',
  Verifying: 'events.stage.verifying',
  Installing: 'events.stage.installing',
  Complete: 'events.completed',
  'Downloading Minecraft': 'events.step.downloadingMinecraft',
  'Finished installing': 'events.step.finishedInstalling',
  'Running forge processors': 'events.step.processingLoader',
  'Downloading java version': 'events.step.downloadingJava',
  'Fetching java version': 'events.step.findingJava',
  'Extracting java': 'events.step.extractingJava',
  'Done extracting java': 'events.step.extractedJava',
} as const;

const PROCESSOR_STEP = /^Running forge processor (\d+)\/(\d+)$/;

export const translateCoreMessage = (message: string, t: TFunction) => {
  const [, current, total] = PROCESSOR_STEP.exec(message) ?? [];

  if (current && total) {
    return t('events.step.processingLoaderStep', { current, total });
  }

  return Object.hasOwn(CORE_MESSAGE_KEYS, message)
    ? t(CORE_MESSAGE_KEYS[message as keyof typeof CORE_MESSAGE_KEYS])
    : message;
};
