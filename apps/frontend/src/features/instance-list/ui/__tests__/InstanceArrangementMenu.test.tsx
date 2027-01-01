import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { waitUntil } from '@/test/waitUntil';

import { DEFAULT_ARRANGEMENT } from '../../model/instanceOrder';
import { InstanceArrangementMenu } from '../InstanceArrangementMenu';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

const press = (element: Element, key: string) => {
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
  flush();
};

describe('InstanceArrangementMenu', () => {
  // What is shown may stand in for what is stored, which is then not to be written over.
  it('should_send_the_view_alone_when_the_view_is_changed', async () => {
    // jsdom has no scrolling; the menu calls it on its trigger.
    Element.prototype.scrollIntoView = () => {};
    const onChange = vi.fn();
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <InstanceArrangementMenu
            arrangement={DEFAULT_ARRANGEMENT}
            onChange={onChange}
            hasGroups={false}
            onNewGroup={() => {}}
          />
        </I18nProvider>
      ),
      container,
    );
    flush();

    press(container.querySelector('button')!, 'Enter');
    const item = () =>
      [...document.querySelectorAll('[role="menuitemradio"]')].find((element) =>
        element.textContent.includes('Rows'),
      )!;
    await waitUntil(() => expect(item()).toBeDefined());
    press(item(), 'Enter');

    expect(onChange.mock.calls).toEqual([[{ view: 'rows' }]]);
  });

  // The menu is not modal, so it neither moves the focus back nor tells that it is gone.
  it('should_focus_the_button_and_start_a_new_group_when_it_is_chosen', async () => {
    Element.prototype.scrollIntoView = () => {};
    // What has the focus as the dialog opens is what it gives the focus back to.
    let focused: Element | null = null;
    const onNewGroup = vi.fn(() => (focused = document.activeElement));
    const container = document.createElement('div');
    document.body.append(container);
    dispose = render(
      () => (
        <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
          <InstanceArrangementMenu
            arrangement={DEFAULT_ARRANGEMENT}
            onChange={() => {}}
            hasGroups={false}
            onNewGroup={onNewGroup}
          />
        </I18nProvider>
      ),
      container,
    );
    flush();
    const button = container.querySelector('button')!;

    press(button, 'Enter');
    const item = () => document.querySelector('[role="menuitem"]')!;
    await waitUntil(() => expect(item()).not.toBeNull());
    press(item(), 'Enter');

    await waitUntil(() => expect(onNewGroup).toHaveBeenCalledOnce());
    expect(focused).toBe(button);
  });
});
