import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import type { ProgressEvent } from '../../model/progressEvent';

import { useProgressStore } from '../../model/progressStore';
import { ProgressMenuButton } from '../ProgressMenuButton';
import { ProgressPopover } from '../ProgressPopover';

const runningBar = (id: string): ProgressEvent =>
  ({
    event: { type: 'minecraft_download' },
    progressBarId: id,
    message: '',
    fraction: 0,
    stage: null,
    status: { type: 'running' },
    parentId: null,
    mirrorOf: null,
    bytesDone: null,
    bytesTotal: null,
    speed: null,
    cancel: null,
  }) as unknown as ProgressEvent;

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ProgressMenuButton', () => {
  it('should_be_named_after_the_ongoing_tasks_when_rendered', () => {
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton popoverComponent={ProgressPopover} />
        </I18nProvider>
      ),
      document.body,
    );

    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Ongoing tasks',
    );
  });

  it('should_show_the_popover_component_inside_the_menu_when_it_opens', async () => {
    const [, setStore] = useProgressStore();
    setStore((draft) => {
      draft.payloads = { bar: runningBar('bar') };
    });

    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <ProgressMenuButton
            popoverComponent={(props) => (
              <div data-testid='popover-body'>{props.payloads().length}</div>
            )}
          />
        </I18nProvider>
      ),
      document.body,
    );
    flush();

    // A new bar opens the menu by itself.
    await vi.waitFor(() =>
      expect(
        document.querySelector('[role=dialog] [data-testid=popover-body]')
          ?.textContent,
      ).toBe('1'),
    );

    setStore((draft) => {
      draft.payloads = {};
    });
  });
});
