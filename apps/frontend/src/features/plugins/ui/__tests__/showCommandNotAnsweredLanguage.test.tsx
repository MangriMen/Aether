import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';

import { Toaster } from '@/shared/ui-kit';

import {
  closeCommandNotAnswered,
  showCommandNotAnswered,
} from '../showCommandNotAnswered';

let dispose: (() => void) | undefined;

afterEach(() => {
  closeCommandNotAnswered('packwiz');
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('a shown message about an unanswered command', () => {
  it('should_change_its_text_when_what_the_text_reads_changes', async () => {
    const [language, setLanguage] = createSignal('en');
    dispose = render(() => <Toaster />, document.body);

    showCommandNotAnswered('packwiz', {
      title: () => `title ${language()}`,
      description: () => `description ${language()}`,
    });
    await expect
      .poll(() => document.body.textContent)
      .toContain('description en');

    setLanguage('ru');
    flush();

    expect(document.body.textContent).toContain('title ru');
    expect(document.body.textContent).toContain('description ru');
  });
});
