import { beforeEach, describe, expect, it, vi } from 'vitest';

const opener = vi.hoisted(() => ({ openUrl: vi.fn() }));

vi.mock('@tauri-apps/plugin-opener', () => opener);

import type { TFunction } from '@/shared/i18n';

import { openTranslationInBrowser } from '../openTranslationInBrowser';

const t = ((key: string) => key) as unknown as TFunction;

const openedUrl = () => new URL(opener.openUrl.mock.calls[0]![0] as string);

describe('openTranslationInBrowser', () => {
  beforeEach(() => {
    opener.openUrl.mockReset();
  });

  it('translates into the language of the launcher', async () => {
    await openTranslationInBrowser('Fixes & more', 'ru', t);

    expect(openedUrl().searchParams.get('sl')).toBe('en');
    expect(openedUrl().searchParams.get('tl')).toBe('ru');
    expect(openedUrl().searchParams.get('text')).toBe('Fixes & more');
  });

  it('leaves the language to the translator when the launcher is in English', async () => {
    await openTranslationInBrowser('Fixes', 'en', t);

    expect(openedUrl().searchParams.has('tl')).toBe(false);
  });
});
