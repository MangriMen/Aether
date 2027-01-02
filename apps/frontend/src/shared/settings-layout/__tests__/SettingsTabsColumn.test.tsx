import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dialog, DialogContent, Tabs } from '@/shared/ui-kit';
import { button } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import { SettingsTabsTrigger } from '../SettingsTabs';
import { SettingsTabsColumn } from '../SettingsTabsColumn';
import {
  SETTINGS_TABS_EXPANDED_KEY,
  SettingsTabsProvider,
} from '../SettingsTabsProvider';
import { SettingsTabsToggle } from '../SettingsTabsToggle';

const { mount, unmountAll } = setupQueryTest();

const EXPAND = 'Expand tabs';
const COLLAPSE = 'Collapse tabs';

let width = 1024;

// jsdom has no media queries.
const stubWindowWidth = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width <= Number(/max-width: (\d+)px/.exec(query)?.[1] ?? 0),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

const Icon = () => <svg />;

const onOpenChange = vi.fn();

const render = async () => {
  mount(() => (
    <>
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <SettingsTabsProvider>
            <SettingsTabsToggle />
            <Tabs defaultValue='one' orientation='vertical'>
              <SettingsTabsColumn>
                <SettingsTabsTrigger value='one' icon={Icon} label='One' />
                <SettingsTabsTrigger value='two' icon={Icon} label='Two' />
              </SettingsTabsColumn>
            </Tabs>
          </SettingsTabsProvider>
        </DialogContent>
      </Dialog>
      {/* Stands for a question asked over the dialog. */}
      <div role='alertdialog'>
        <button data-testid='above' />
      </div>
    </>
  ));

  await waitUntil(() => expect(tabs()).toHaveLength(2));
};

const tabs = () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')];

const isExpanded = () => !!button(document.body, COLLAPSE);

const click = (element: HTMLElement) => {
  element.click();
  flush();
};

const press = (init: KeyboardEventInit, target: EventTarget) => {
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  );
  flush();
};

const pressShortcut = (target: EventTarget) =>
  press({ code: 'KeyB', ctrlKey: true }, target);

beforeEach(() => {
  width = 1024;
  localStorage.clear();
  onOpenChange.mockClear();
  stubWindowWidth();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SettingsTabsColumn', () => {
  it('should_toggle_and_remember_the_choice_when_the_button_is_pressed', async () => {
    await render();
    expect(isExpanded()).toBe(true);

    click(button(document.body, COLLAPSE)!);
    expect(isExpanded()).toBe(false);

    unmountAll();
    document.body.innerHTML = '';
    await render();

    expect(isExpanded()).toBe(false);
  });

  it('should_toggle_by_ctrl_b_when_the_key_comes_from_its_own_dialog', async () => {
    await render();

    pressShortcut(tabs()[0]!);
    expect(isExpanded()).toBe(false);

    pressShortcut(document.querySelector('[data-testid="above"]')!);
    expect(isExpanded()).toBe(false);

    pressShortcut(tabs()[0]!);
    expect(isExpanded()).toBe(true);
  });

  it('should_close_only_the_list_on_escape_when_opened_over_the_pane', async () => {
    width = 768;
    await render();
    click(button(document.body, EXPAND)!);
    expect(isExpanded()).toBe(true);
    const tab = tabs()[0]!;
    tab.focus();

    press({ key: 'Escape' }, tab);

    expect(isExpanded()).toBe(false);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(localStorage.getItem(SETTINGS_TABS_EXPANDED_KEY)).toBeNull();
    expect(document.activeElement).toBe(tab);
  });

  it('should_name_every_tab_when_collapsed', async () => {
    await render();

    click(button(document.body, COLLAPSE)!);

    expect(tabs().map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'One',
      'Two',
    ]);
  });
});
