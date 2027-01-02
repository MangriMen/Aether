import type { Component } from 'solid-js';

import { platform } from '@tauri-apps/plugin-os';
import IconMdiHelpCircleOutline from '~icons/mdi/help-circle-outline';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip } from '@/shared/ui-kit';

import { getExampleKeys } from '../model/platformExamples';

/** The two things about a command that cannot be guessed, behind a "?". */
export const HooksHelp: Component = () => {
  const [{ t }] = useTranslation();

  const { commandHelp } = getExampleKeys(platform());

  return (
    <CombinedTooltip
      label={<div class='max-w-64 whitespace-pre-line'>{t(commandHelp)}</div>}
      // Beside the heading: below it the text would cover the fields.
      placement='right'
      as='span'
      role='img'
      tabindex={0}
      class='
        flex rounded-sm text-muted-foreground
        focus-visible:ring-ring focus-visible:ring-2
        focus-visible:outline-none focus-visible:ring-inset
      '
      aria-label={t('instanceSettings.hookSettings.helpLabel')}
    >
      <IconMdiHelpCircleOutline class='size-4' />
    </CombinedTooltip>
  );
};
