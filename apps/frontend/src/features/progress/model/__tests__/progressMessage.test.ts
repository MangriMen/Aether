import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

import type { ProgressStageDto } from '@/platform/bindings/events';

import { ruDictionary } from '@/shared/i18n';

import { CORE_MESSAGE_KEYS, translateCoreMessage } from '../progressMessage';

const dictionary = i18n.flatten(ruDictionary);
const t = i18n.translator(() => dictionary, i18n.resolveTemplate);

/** A record, so a stage added to the core does not compile until it is here. */
const STAGES: Record<ProgressStageDto, true> = {
  preparing: true,
  downloading: true,
  verifying: true,
  installing: true,
  extracting: true,
  finishing: true,
  by_plugin: true,
};

describe('the step of a task', () => {
  it.each([...Object.keys(CORE_MESSAGE_KEYS), 'Running forge processor 3/12'])(
    'should_be_in_russian_when_the_core_says_%s',
    (message) => {
      expect(translateCoreMessage(message, t)).toMatch(/[а-яё]/i);
    },
  );

  it.each(Object.keys(STAGES) as ProgressStageDto[])(
    'should_be_in_russian_when_the_stage_is_%s',
    (stage) => {
      expect(t(`events.stage.${stage}`)).toMatch(/[а-яё]/i);
    },
  );
});
