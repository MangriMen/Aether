import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

import type { ProgressStageDto } from '@/platform/bindings/events';

import { enDictionary, ruDictionary } from '@/shared/i18n';

import type { ProgressEvent } from '../progressEvent';

import { getProgressMessage } from '../progressCard';

const translatorOf = (raw: typeof ruDictionary) => {
  const dictionary = i18n.flatten(raw);
  return i18n.translator(() => dictionary, i18n.resolveTemplate);
};

const ru = translatorOf(ruDictionary);
const en = translatorOf(enDictionary);

/** A record, so a stage added to the core does not compile until it is here. */
const STAGES: Record<ProgressStageDto, true> = {
  preparing: true,
  downloading: true,
  verifying: true,
  identifying: true,
  installing: true,
  extracting: true,
  finishing: true,
  by_plugin: true,
  processing_loader: true,
};

const running = (payload: Partial<ProgressEvent>): ProgressEvent => ({
  event: { type: 'java_download', version: 21 },
  progressBarId: 'bar',
  fraction: 0,
  status: { type: 'running' },
  ...payload,
});

describe('the step of a task', () => {
  it.each(Object.keys(STAGES) as ProgressStageDto[])(
    'should_be_translated_when_the_stage_is_%s',
    (stage) => {
      expect(getProgressMessage(running({ stage }), ru)).toMatch(/[а-яё]/i);
      expect(getProgressMessage(running({ stage }), en)).toMatch(/^[a-z ]+$/i);
    },
  );

  it.each([
    ['ru', ru, 'Обработка файлов загрузчика: 3 из 12'],
    ['en', en, 'Processing loader files: 3 of 12'],
  ] as const)(
    'should_count_the_processors_when_the_language_is_%s',
    (_, t, text) => {
      const payload = running({
        stage: 'processing_loader',
        step: { current: 3, total: 12 },
      });

      expect(getProgressMessage(payload, t)).toBe(text);
    },
  );

  it('should_name_the_game_when_its_files_are_downloaded_for_an_instance', () => {
    const payload = running({
      event: {
        type: 'minecraft_download',
        instanceId: 'id',
        instanceName: 'Name',
      },
      stage: 'downloading',
    });

    expect(getProgressMessage(payload, ru)).toBe('Загрузка Minecraft');
  });
});
